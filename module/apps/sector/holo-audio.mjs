// module/apps/sector/holo-audio.mjs
// Процедурный звуковой фон Когитатора мостика и тактических сигналов (Web Audio API, без внешних файлов).

const AUDIO_KEY = "wh-sector-audio";

let _ctx = null;
let _ambience = null;
let _visWired = false;
let _wantAmbience = false;

function readPref() {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(AUDIO_KEY) === "1";
  } catch {
    return false;
  }
}

let _enabled = readPref();

function ensureCtx() {
  if (!_enabled) return null;
  const AC = typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!AC) return null;
  if (!_ctx) {
    try {
      _ctx = new AC();
    } catch {
      return null;
    }
  }
  if (_ctx.state === "suspended" && typeof _ctx.resume === "function") {
    _ctx.resume().catch(() => {});
  }
  return _ctx;
}

function wireVisibilityPause() {
  if (_visWired || typeof document === "undefined") return;
  _visWired = true;
  document.addEventListener("visibilitychange", () => {
    _syncAmbienceGain();
  });
}

function _syncAmbienceGain() {
  if (!_ambience || !_ctx) return;
  const hidden = typeof document !== "undefined" && document.hidden;
  const on = _enabled && _wantAmbience && !hidden;
  const now = _ctx.currentTime;
  _ambience.gain.gain.cancelScheduledValues(now);
  _ambience.gain.gain.setTargetAtTime(on ? 0.024 : 0.0001, now, 0.25);
}

/** Возвращает текущее состояние звука мостика (по умолчанию выключен до клика пользователя). */
export function isHoloAudioEnabled() {
  return _enabled;
}

/** Переключает звук мостика с сохранением настройки в localStorage. */
export function toggleHoloAudio(force) {
  _enabled = typeof force === "boolean" ? force : !_enabled;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(AUDIO_KEY, _enabled ? "1" : "0");
  } catch { /* ignore */ }
  if (!_enabled && _ambience && _ctx) {
    try {
      const now = _ctx.currentTime;
      _ambience.gain.gain.cancelScheduledValues(now);
      _ambience.gain.gain.setTargetAtTime(0.0001, now, 0.08);
    } catch { /* ignore */ }
  } else if (_enabled) {
    setHoloAmbienceActive(_wantAmbience);
  }
  return _enabled;
}

/** Плавно включает или глушит низкий когитаторный гул гололита при открытии/закрытии шторки. */
export function setHoloAmbienceActive(active) {
  _wantAmbience = Boolean(active);
  wireVisibilityPause();
  if (!_enabled || (!_wantAmbience && !_ambience)) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  if (!_ambience) {
    try {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      o1.type = "sine";
      o1.frequency.value = 62;
      o2.type = "triangle";
      o2.frequency.value = 124;
      flt.type = "lowpass";
      flt.frequency.value = 180;
      flt.Q.value = 1.4;
      gain.gain.value = 0.0001;
      o1.connect(flt);
      o2.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      o1.start();
      o2.start();
      _ambience = { o1, o2, flt, gain };
    } catch {
      _ambience = null;
      return;
    }
  }
  _syncAmbienceGain();
}

/** Сухой механический щелчок латунного реле при выборе системы или переключении режима. */
export function playRelayClick() {
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1120, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.028);
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  } catch { /* ignore */ }
}

/** Двойной сонарный импульс ауспекса / тактического пинга. */
export function playAuspexPing() {
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    for (const [delay, f0, f1, amp] of [[0, 1180, 960, 0.048], [0.095, 1580, 1290, 0.032]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t + delay);
      osc.frequency.exponentialRampToValueAtTime(f1, t + delay + 0.24);
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.linearRampToValueAtTime(amp, t + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.30);
    }
  } catch { /* ignore */ }
}

/** Глубокий суб-бас варп-погружения / перелёта. */
export function playWarpCue(dir = "in") {
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    if (dir === "out") {
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.36);
    } else {
      osc.frequency.setValueAtTime(54, t);
      osc.frequency.exponentialRampToValueAtTime(185, t + 0.36);
    }
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(dir === "out" ? 420 : 180, t);
    flt.frequency.exponentialRampToValueAtTime(dir === "out" ? 140 : 620, t + 0.36);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    osc.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.40);
  } catch { /* ignore */ }
}
