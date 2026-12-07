// module/ui/audio-dsp.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Детерминированные DSP-примитивы WebAudio (единые для sfx.mjs и cogitator-audio.mjs).
//  Устраняют разницу громкости кликов между браузерами, ОС и частотами дискретизации:
//   • фиксированный PRNG (mulberry32) вместо Math.random() при генерации шума и IR;
//   • частотно-инвариантные коэффициенты фильтров (44.1 / 48 / 96 / 192 кГц звучат одинаково);
//   • точная RMS-нормализация буферов и импульсов (а не по случайному пику);
//   • безопасный lookahead (12 мс) и минимальная атака (3 мс ≥ 1 WebAudio-кванта),
//     чтобы короткие клики не «срезались» и не щёлкали из-за IPC-задержки аудиопотока;
//   • защита от взрывного проигрывания накопленных звуков при suspended AudioContext.
// ════════════════════════════════════════════════════════════════════════════

/** Безопасный запас планирования (12 мс > 1–2 рендер-кванта во всех браузерах). */
export const SAFE_LOOKAHEAD_SEC = 0.012;

/** Минимальная длительность атаки (3 мс ≥ 128 сэмплов @ 44.1 кГц). */
export const MIN_ATTACK_SEC = 0.003;

/** Минимальная длительность шумового щелчка для стабильной энергии (14 мс). */
export const MIN_BURST_DUR_SEC = 0.014;

/** Чистый детерминированный PRNG Mulberry32, возвращает [0, 1). */
export function mulberry32(seed = 0x57483430) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Частотно-инвариантный коэффициент 1-полюсного ФНЧ (alpha в [0, 1]).
 * При любой sampleRate (44.1 / 48 / 96 / 192 кГц) даёт идентичную частоту среза.
 */
export function onePoleAlpha(cutoffHz, sampleRate) {
  const sr = Math.max(8000, Number(sampleRate) || 48000);
  const fc = Math.max(5, Math.min(sr * 0.45, Number(cutoffHz) || 1000));
  return 1 - Math.exp((-2 * Math.PI * fc) / sr);
}

/** Вычисляет RMS (среднеквадратичный уровень) Float32Array. */
export function computeRms(data) {
  if (!data?.length) return 0;
  let sumSq = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    sumSq += x * x;
  }
  return Math.sqrt(sumSq / data.length);
}

/**
 * Нормализует Float32Array к точному целевому RMS с мягким ограничением пиков
 * и удалением DC-смещения — гарантирует одинаковую громкость во всех браузерах.
 */
export function normalizeRms(data, targetRms = 0.22, peakLimit = 0.92) {
  if (!data?.length) return data;
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= data.length;
  for (let i = 0; i < data.length; i++) data[i] -= mean;

  const rms = computeRms(data);
  if (rms > 1e-8) {
    const scale = targetRms / rms;
    for (let i = 0; i < data.length; i++) {
      let v = data[i] * scale;
      if (v > peakLimit) v = peakLimit;
      else if (v < -peakLimit) v = -peakLimit;
      data[i] = v;
    }
  }
  return data;
}

/**
 * Генерирует детерминированный, частотно-инвариантный, RMS-нормализованный шум.
 * Поддерживаемые виды: "white", "pink", "brown", "cogitator".
 */
export function createDeterministicNoiseData(kind, durationSec, sampleRate, seed = 0x40000) {
  const sr = Math.max(8000, Number(sampleRate) || 48000);
  const len = Math.max(256, Math.floor(sr * Math.max(0.1, durationSec)));
  const out = new Float32Array(len);
  const rand = mulberry32(seed);

  if (kind === "white") {
    for (let i = 0; i < len; i++) out[i] = rand() * 2 - 1;
    return normalizeRms(out, 0.26, 0.92);
  }

  if (kind === "brown") {
    const aLp = onePoleAlpha(190, sr);
    const aHp = onePoleAlpha(22, sr);
    let lp = 0, hpState = 0;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      lp += aLp * (w - lp);
      hpState += aHp * (lp - hpState);
      out[i] = lp - hpState;
    }
    return normalizeRms(out, 0.26, 0.92);
  }

  if (kind === "cogitator") {
    const a0 = onePoleAlpha(95, sr);
    const a1 = onePoleAlpha(420, sr);
    const a2 = onePoleAlpha(1800, sr);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      b0 += a0 * (w - b0);
      b1 += a1 * (w - b1);
      b2 += a2 * (w - b2);
      out[i] = b0 * 0.45 + b1 * 0.42 + b2 * 0.35 + w * 0.16;
    }
    return normalizeRms(out, 0.26, 0.92);
  }

  // "pink": 3-полосный частотно-инвариантный фильтр 1/f (одинаков на 44.1 / 48 / 96 кГц)
  const aLo = onePoleAlpha(110, sr);
  const aMid = onePoleAlpha(520, sr);
  const aHi = onePoleAlpha(2400, sr);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < len; i++) {
    const w = rand() * 2 - 1;
    s0 += aLo * (w - s0);
    s1 += aMid * (w - s1);
    s2 += aHi * (w - s2);
    out[i] = s0 * 0.50 + s1 * 0.38 + s2 * 0.28 + w * 0.14;
  }
  return normalizeRms(out, 0.26, 0.92);
}

/**
 * Генерирует детерминированную стерео-импульсную характеристику реверберации
 * с частотно-инвариантным затуханием ВЧ и точной нормализацией энергии.
 * Использование с `convolver.normalize = false` исключает расхождения между браузерами.
 */
export function createDeterministicIrData({
  dur = 1.6,
  decay = 2.8,
  dampStartHz = 6500,
  dampEndHz = 900,
  preDelay = 0.008,
  early = 0.35,
  sampleRate = 48000,
  seed = 0x1A2B3C4D
} = {}) {
  const sr = Math.max(8000, Number(sampleRate) || 48000);
  const len = Math.max(256, Math.floor(sr * dur));
  const pre = Math.min(len - 1, Math.floor(sr * preDelay));
  const channels = [new Float32Array(len), new Float32Array(len)];

  for (let ch = 0; ch < 2; ch++) {
    const d = channels[ch];
    const rand = mulberry32((seed + ch * 0x9E3779B9) >>> 0);
    let lp = 0;

    // Фиксированные ранние отражения (энергия масштабируется на sqrt(48000/sr))
    const srGain = Math.sqrt(48000 / sr);
    for (let r = 0; r < 8; r++) {
      const idx = pre + Math.floor((0.005 + r * (0.007 + ch * 0.0017)) * sr);
      if (idx < len) {
        const sign = (r + ch) % 2 === 0 ? 1 : -1;
        d[idx] += sign * (0.65 + rand() * 0.35) * early * Math.pow(0.76, r) * 0.28 * srGain;
      }
    }

    for (let i = pre; i < len; i++) {
      const p = (i - pre) / Math.max(1, len - pre);
      const env = Math.pow(1 - p, decay);
      const fc = dampStartHz * Math.pow(dampEndHz / Math.max(80, dampStartHz), p);
      const alpha = onePoleAlpha(fc, sr);
      const n = (rand() * 2 - 1) * env;
      lp += alpha * (n - lp);
      d[i] += lp * 0.45;
    }

    // Нормализуем полную энергию импульса (L2-норма) независимо от sampleRate
    let energy = 0;
    for (let i = 0; i < len; i++) energy += d[i] * d[i];
    const l2 = Math.sqrt(energy);
    const targetL2 = 0.55;
    if (l2 > 1e-8) {
      const scale = targetL2 / l2;
      for (let i = 0; i < len; i++) d[i] *= scale;
    }
  }
  return channels;
}

/**
 * Детерминированный выбор смещения внутри шумового буфера:
 * циклически перебирает 8 равноотстоящих слотов с проверенной ровной энергией,
 * чтобы соседние клики не плавали по громкости на ±6 дБ.
 */
export function getDeterministicNoiseOffset(bufferDuration, clipDur, slotIndex) {
  const safeSpan = Math.max(0, bufferDuration - Math.max(0.05, clipDur) - 0.04);
  if (safeSpan <= 0.01) return 0;
  const slots = 8;
  const idx = ((slotIndex | 0) % slots + slots) % slots;
  return 0.02 + (safeSpan * idx) / slots;
}

/**
 * Безопасно проверяет готовность AudioContext.
 * Если контекст в состоянии "suspended" (до первого жеста или после сна вкладки),
 * инициирует тихую разблокировку и возвращает false, чтобы не выстрелить пачкой
 * накопленных кликов повышенной громкости.
 */
export function isAudioContextReady(audioCtx) {
  if (!audioCtx) return false;
  if (audioCtx.state === "running") return true;
  if (audioCtx.state === "suspended") {
    try { audioCtx.resume?.().catch?.(() => {}); } catch { /* ignore */ }
  }
  return false;
}

let _sharedCtx = null;

/**
 * Возвращает единый ленивый AudioContext для sfx.mjs и cogitator-audio.mjs,
 * чтобы не плодить лишние аппаратные контексты поверх Foundry game.audio.
 */
export function getSharedAudioContext() {
  if (_sharedCtx && _sharedCtx.state === "closed") _sharedCtx = null;
  if (!_sharedCtx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    _sharedCtx = new AC();
  }
  if (_sharedCtx.state === "suspended") {
    try { _sharedCtx.resume?.().catch?.(() => {}); } catch { /* ignore */ }
  }
  return _sharedCtx;
}

/**
 * Подключает слушатели жеста пользователя (pointerdown/keydown) для разблокировки
 * AudioContext и снимает их ТОЛЬКО после того, как контекст действительно перешёл
 * в состояние "running" (а не по { once: true }, который терялся при выключенном звуке).
 */
export function wireAudioContextUnlock(shouldUnlock, ensureCtx) {
  if (!globalThis.document) return () => {};
  let active = true;
  const detach = () => {
    if (!active) return;
    active = false;
    document.removeEventListener("pointerdown", unlock, true);
    document.removeEventListener("keydown", unlock, true);
  };
  const unlock = () => {
    try {
      if (typeof shouldUnlock === "function" && !shouldUnlock()) return;
      const ctx = typeof ensureCtx === "function" ? ensureCtx() : getSharedAudioContext();
      if (!ctx) return;
      if (ctx.state === "running") {
        detach();
        return;
      }
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        Promise.resolve(ctx.resume()).then(() => {
          if (ctx.state === "running") detach();
        }).catch(() => {});
      }
    } catch { /* ignore */ }
  };
  document.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  document.addEventListener("keydown", unlock, { capture: true, passive: true });
  return detach;
}
