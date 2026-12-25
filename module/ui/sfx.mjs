// module/ui/sfx.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Процедурный аудио-движок интерфейса (WebAudio DSP, без внешних файлов).
//  Три звуковых палитры под темы системы:
//   • Империум  — тяжёлые латунные тумблеры когитатора, реле, тёплый ламповый
//                 гул и сдержанный бронзовый аккорд в каменном своде.
//   • Скверна   — почерневшая бронза, камень, глухой ритуальный колокол и
//                 тёмное дыхание Варпа.
//   • Нострамо  — холодная сталь, сухой щелчок затвора/клинка, шифрованный
//                 вокс и далёкий ночной гром.
//
//  Архитектура равномерной громкости во всех браузерах:
//   • детерминированные RMS-нормализованные шумовые буферы и стерео-IR
//     (одинаковая громкость на 44.1 / 48 / 96 кГц в Chrome, Firefox, Edge, Safari);
//   • все синтезаторы работают на фиксированном номинальном уровне до сатурации
//     и лимитера, а пользовательская громкость применяется строго ПОСЛЕ лимитера
//     на выходной шине master (линейная громкость и стабильный тембр на любом уровне);
//   • безопасный lookahead 12 мс и атака ≥ 3 мс исключают срезание пиков и щелчки;
//   • при suspended AudioContext контекст мягко разблокируется без громкого выброса.
// ════════════════════════════════════════════════════════════════════════════
import {
  SAFE_LOOKAHEAD_SEC,
  MIN_ATTACK_SEC,
  MIN_BURST_DUR_SEC,
  createDeterministicNoiseData,
  createDeterministicIrData,
  getDeterministicNoiseOffset,
  isAudioContextReady,
  getSharedAudioContext,
  wireAudioContextUnlock
} from "./audio-dsp.mjs";

const NS = "warhammer-dbc";

let ctx = null;
let bus = null;       // { dry, room, hall, master }
let bufs = null;      // { white, pink, brown }
let _noiseSlot = 0;
let _unlockWired = false;

function readFoundryInterfaceVolume() {
  try {
    const v = globalThis.game?.settings?.get?.("core", "globalInterfaceVolume");
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.min(1, v));
  } catch (e) { /* core setting may be absent in tests */ }
  return 1;
}

function vol() {
  try {
    const base = Math.max(0, Math.min(1, Number(game.settings.get(NS, "uiSfx")) || 0));
    return base * readFoundryInterfaceVolume();
  } catch (e) { return 0.5 * readFoundryInterfaceVolume(); }
}
function activeTheme() {
  try {
    const t = game.settings.get(NS, "uiTheme");
    return (t === "chaos" || t === "night" || t === "aeldari" || t === "drukhari" || t === "haemonculi" || t === "harlequin" || t === "necron") ? t : "imperium";
  } catch (e) { return "imperium"; }
}

/** Сдержанная ±pct вариация высоты (не влияет на громкость клика). */
const jit = (v, pct = 0.025) => v * (1 + (Math.random() * 2 - 1) * pct);

/** Кривая мягкого лампового/ленточного насыщения (tanh). */
function makeSatCurve(amount = 1.35, n = 1024) {
  const c = new Float32Array(n);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    c[i] = Math.tanh(x * amount) / norm;
  }
  return c;
}

/** Три детерминированных RMS-нормализованных шумовых буфера. */
function buildNoiseBuffers(a) {
  const sr = a.sampleRate;
  const make = (kind, sec, seed) => {
    const data = createDeterministicNoiseData(kind, sec, sr, seed);
    const b = a.createBuffer(1, data.length, sr);
    b.getChannelData(0).set(data);
    return b;
  };
  return {
    white: make("white", 1.5, 0x57480101),
    pink:  make("pink",  2.0, 0x57480202),
    brown: make("brown", 2.5, 0x57480303)
  };
}

/** Детерминированный стерео-импульс реверберации с фиксированной энергией. */
function buildIR(a, opts) {
  const channels = createDeterministicIrData({ ...opts, sampleRate: a.sampleRate });
  const buf = a.createBuffer(2, channels[0].length, a.sampleRate);
  buf.getChannelData(0).set(channels[0]);
  buf.getChannelData(1).set(channels[1]);
  return buf;
}

function wireUnlockOnce() {
  if (_unlockWired || !globalThis.document) return;
  _unlockWired = true;
  wireAudioContextUnlock(() => vol() > 0, ac);
}
wireUnlockOnce();

function ac() {
  const shared = getSharedAudioContext();
  if (!shared) return null;
  if (ctx !== shared) {
    ctx = shared;
    bufs = buildNoiseBuffers(ctx);

    // Мастер-шина: мягкая сатурация → тёплый фильтр → предохранительный лимитер →
    // выходная громкость пользователя (master).
    const dry = ctx.createGain();
    const roomSend = ctx.createGain();
    const hallSend = ctx.createGain();

    const roomConv = ctx.createConvolver();
    roomConv.normalize = false;
    roomConv.buffer = buildIR(ctx, { dur: 0.34, decay: 3.6, dampStartHz: 6200, dampEndHz: 1400, preDelay: 0.003, early: 0.42, seed: 0x524F4F4D });
    const roomWet = ctx.createGain();
    roomWet.gain.value = 0.38;

    const hallConv = ctx.createConvolver();
    hallConv.normalize = false;
    hallConv.buffer = buildIR(ctx, { dur: 2.2, decay: 2.5, dampStartHz: 4800, dampEndHz: 750, preDelay: 0.014, early: 0.28, seed: 0x48414C4C });
    const hallWet = ctx.createGain();
    hallWet.gain.value = 0.46;

    const sat = ctx.createWaveShaper();
    sat.curve = makeSatCurve(1.35);
    sat.oversample = "2x";

    const warm = ctx.createBiquadFilter();
    warm.type = "lowshelf";
    warm.frequency.value = 180;
    warm.gain.value = 1.4;

    const silk = ctx.createBiquadFilter();
    silk.type = "lowpass";
    silk.frequency.value = 9600;
    silk.Q.value = 0.5;

    // Предохранительный лимитер: одиночные клики проходят без компрессии,
    // ограничиваются только наложения нескольких звуков.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 6;
    comp.ratio.value = 8;
    comp.attack.value = 0.002;
    comp.release.value = 0.06;

    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(1, vol() * 0.62));

    dry.connect(sat);
    roomSend.connect(roomConv); roomConv.connect(roomWet); roomWet.connect(sat);
    hallSend.connect(hallConv); hallConv.connect(hallWet); hallWet.connect(sat);
    sat.connect(warm); warm.connect(silk); silk.connect(comp); comp.connect(master); master.connect(ctx.destination);

    bus = { dry, room: roomSend, hall: hallSend, master };
  }
  return ctx;
}

/** Локальный выход одного звука на номинальном уровне до лимитера. */
function makeOut(a, nominalGain, { room = 0.16, hall = 0 } = {}) {
  const g = a.createGain();
  g.gain.value = nominalGain;
  g.connect(bus.dry);
  let r = null;
  let h = null;
  if (room > 0) {
    r = a.createGain(); r.gain.value = room;
    g.connect(r); r.connect(bus.room);
  }
  if (hall > 0) {
    h = a.createGain(); h.gain.value = hall;
    g.connect(h); h.connect(bus.hall);
  }
  g._whPending = 0;
  g._whDisconnect = () => {
    try { g.disconnect(); r?.disconnect(); h?.disconnect(); } catch { /* ignore */ }
  };
  return g;
}

function trackVoiceEnd(src, dst, nodes) {
  if (dst && typeof dst._whPending === "number") dst._whPending++;
  src.onended = () => {
    for (const n of nodes) {
      try { n?.disconnect?.(); } catch { /* ignore */ }
    }
    if (dst && typeof dst._whPending === "number") {
      dst._whPending = Math.max(0, dst._whPending - 1);
      if (dst._whPending === 0) dst._whDisconnect?.();
    }
  };
}

// ── Примитивы физического моделирования ──────────────────────────────────────

/** Упругий низкочастотный толчок (вес механического тумблера / затвора / камня). */
function thump(a, dst, { t = 0, f0 = 150, f1 = 55, dur = 0.055, gain = 0.35, attack = 0.003 }) {
  const now = a.currentTime + SAFE_LOOKAHEAD_SEC + t;
  const atk = Math.max(MIN_ATTACK_SEC, Math.min(attack, dur * 0.4));
  const o = a.createOscillator(), g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(Math.max(20, f0), now);
  o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  g.gain.setValueAtTime(0, now + dur + 0.004);
  o.connect(g); g.connect(dst);
  trackVoiceEnd(o, dst, [o, g]);
  o.start(now); o.stop(now + dur + 0.02);
}

/**
 * Короткий фильтрованный шумовой всплеск (щелчок контакта, трение латуни,
 * стальной затвор, шёпот, гром) с детерминированным слотом буфера.
 */
function noiseBurst(a, dst, {
  buf = "pink", t = 0, dur = 0.04, attack = 0.003,
  type = "bandpass", f0 = 1800, f1 = f0, q = 1.4, gain = 0.25, pan = 0
}) {
  const now = a.currentTime + SAFE_LOOKAHEAD_SEC + t;
  const safeDur = Math.max(MIN_BURST_DUR_SEC, dur);
  const b = bufs[buf] || bufs.pink;
  const src = a.createBufferSource();
  src.buffer = b;
  src.loop = true;
  const off = getDeterministicNoiseOffset(b.duration, safeDur, _noiseSlot++);

  const flt = a.createBiquadFilter();
  flt.type = type;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(Math.max(25, f0), now);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(25, f1), now + safeDur);

  const g = a.createGain();
  const atk = Math.max(MIN_ATTACK_SEC, Math.min(attack, safeDur * 0.42));
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
  g.gain.setValueAtTime(0, now + safeDur + 0.005);

  src.connect(flt); flt.connect(g);
  let p = null;
  if (pan && a.createStereoPanner) {
    p = a.createStereoPanner();
    p.pan.value = pan;
    g.connect(p); p.connect(dst);
  } else {
    g.connect(dst);
  }
  trackVoiceEnd(src, dst, [src, flt, g, p]);
  src.start(now, off);
  src.stop(now + safeDur + 0.02);
}

/**
 * Модальный синтез удара по металлу / бронзе / колоколу / стали:
 * набор негармонических обертонов, где верхние моды затухают быстрее нижних.
 */
function modalStrike(a, dst, {
  t = 0, base = 220, ratios = [1, 2.0, 2.76, 4.07, 5.4],
  amps = [1, 0.48, 0.30, 0.16, 0.08],
  decays = [0.6, 0.42, 0.26, 0.14, 0.08],
  gain = 0.22, drift = 1.0, attack = 0.003
}) {
  const now = a.currentTime + SAFE_LOOKAHEAD_SEC + t;
  for (let i = 0; i < ratios.length; i++) {
    const f = base * ratios[i];
    if (f > 9500) continue;
    const dur = Math.max(0.016, decays[i] ?? decays[decays.length - 1]);
    const amp = gain * (amps[i] ?? 0.1);
    if (amp < 0.0008) continue;

    const atk = Math.max(MIN_ATTACK_SEC, Math.min(attack, dur * 0.4));
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f, now);
    if (drift !== 1.0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * drift), now + dur);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    g.gain.setValueAtTime(0, now + dur + 0.005);

    o.connect(g); g.connect(dst);
    trackVoiceEnd(o, dst, [o, g]);
    o.start(now); o.stop(now + dur + 0.025);
  }
}

/** Мягкий фильтрованный тон (для лампового гула / тёплых гармоник без резкости). */
function warmTone(a, dst, {
  type = "triangle", f0 = 110, f1 = f0, t = 0, dur = 0.3,
  attack = 0.03, gain = 0.15, lp0 = 900, lp1 = lp0
}) {
  const now = a.currentTime + SAFE_LOOKAHEAD_SEC + t;
  const o = a.createOscillator(), flt = a.createBiquadFilter(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), now);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);

  flt.type = "lowpass";
  flt.Q.value = 0.8;
  flt.frequency.setValueAtTime(Math.max(40, lp0), now);
  if (lp1 !== lp0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, lp1), now + dur);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.max(MIN_ATTACK_SEC, Math.min(attack, dur * 0.45)));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  g.gain.setValueAtTime(0, now + dur + 0.005);

  o.connect(flt); flt.connect(g); g.connect(dst);
  trackVoiceEnd(o, dst, [o, flt, g]);
  o.start(now); o.stop(now + dur + 0.025);
}

// ════════════════════════════════════════════════════════════════════════════
//  ЗВУКИ ТЕМ (13 штатных + 3 тематических unpause)
// ════════════════════════════════════════════════════════════════════════════

const SOUNDS = {

  // ── ИМПЕРИУМ · КОГИТАТОР (латунные тумблеры, реле, ламповое тепло, бронза) ──

  // Клик: чёткий механический тумблер в латунном корпусе (ровный отклик на любых колонках).
  "click-imperium": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.14 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "white", dur: 0.016, attack: 0.003, type: "bandpass", f0: 2500 * k, f1: 1650 * k, q: 1.7, gain: 0.28 });
    thump(a, d, { f0: 175 * k, f1: 82 * k, dur: 0.036, gain: 0.28, attack: 0.003 });
    modalStrike(a, d, { base: 1120 * k, ratios: [1, 2.24, 3.65], amps: [0.55, 0.24, 0.09], decays: [0.030, 0.020, 0.016], gain: 0.085 });
  },

  // Вкладка: двухфазный щелчок поворотного селектора (расцепление → фиксация).
  "tab-imperium": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.20 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.018, attack: 0.003, type: "bandpass", f0: 1950 * k, f1: 1350 * k, q: 1.6, gain: 0.20, pan: -0.14 });
    thump(a, d, { t: 0, f0: 145 * k, f1: 90 * k, dur: 0.024, gain: 0.15 });
    noiseBurst(a, d, { buf: "white", t: 0.030, dur: 0.016, attack: 0.003, type: "bandpass", f0: 2400 * k, f1: 1500 * k, q: 1.8, gain: 0.26, pan: 0.14 });
    thump(a, d, { t: 0.030, f0: 195 * k, f1: 88 * k, dur: 0.044, gain: 0.28 });
    modalStrike(a, d, { t: 0.030, base: 920 * k, ratios: [1, 1.5, 2.74], amps: [0.58, 0.30, 0.12], decays: [0.052, 0.036, 0.022], gain: 0.088 });
  },

  // Открытие окна: мягкий щелчок защёлки + короткий тёплый прогрев экрана.
  "open-imperium": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.32, hall: 0.08 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.022, attack: 0.003, type: "bandpass", f0: 1700 * k, f1: 950 * k, q: 1.4, gain: 0.18 });
    thump(a, d, { t: 0, f0: 135 * k, f1: 68 * k, dur: 0.05, gain: 0.22 });
    warmTone(a, d, { type: "triangle", f0: 146.8 * k, f1: 146.8 * k, t: 0.015, dur: 0.26, attack: 0.05, gain: 0.11, lp0: 260, lp1: 1250 });
    warmTone(a, d, { type: "sine", f0: 220 * k, f1: 220 * k, t: 0.035, dur: 0.24, attack: 0.06, gain: 0.075, lp0: 400, lp1: 1600 });
    noiseBurst(a, d, { buf: "pink", t: 0.02, dur: 0.22, attack: 0.07, type: "bandpass", f0: 900, f1: 2600, q: 0.9, gain: 0.055 });
  },

  // Пауза Империума: тяжёлый рычаг + соборный бронзовый тон + затухание генератора.
  "pause-imperium": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.26, hall: 0.52 });
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.045, attack: 0.003, type: "bandpass", f0: 1450, f1: 520, q: 1.3, gain: 0.34 });
    thump(a, d, { t: 0, f0: 125, f1: 42, dur: 0.12, gain: 0.50 });
    noiseBurst(a, d, { buf: "white", t: 0.068, dur: 0.018, attack: 0.003, type: "bandpass", f0: 2300, f1: 1200, q: 1.8, gain: 0.20 });
    modalStrike(a, d, { t: 0.065, base: 146.83, ratios: [1, 1.5, 2.0, 2.98, 4.18], amps: [0.85, 0.52, 0.35, 0.16, 0.07], decays: [1.55, 1.25, 0.95, 0.55, 0.28], gain: 0.22, attack: 0.008 });
    warmTone(a, d, { type: "sawtooth", f0: 73.4, f1: 54, t: 0.05, dur: 1.45, attack: 0.18, gain: 0.15, lp0: 240, lp1: 95 });
    noiseBurst(a, d, { buf: "brown", t: 0.06, dur: 1.35, attack: 0.15, type: "lowpass", f0: 260, f1: 75, q: 0.7, gain: 0.18 });
  },

  // ── ХАОС · СКВЕРНА (почерневшая бронза, камень, ритуальный колокол, варп) ──

  // Клик: тяжёлый, сухой удар по почерневшей бронзе / обсидиану (сбалансированная середина).
  "click-chaos": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.18 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", dur: 0.018, attack: 0.003, type: "bandpass", f0: 1450 * k, f1: 780 * k, q: 1.5, gain: 0.30 });
    thump(a, d, { f0: 148 * k, f1: 62 * k, dur: 0.046, gain: 0.30, attack: 0.003 });
    modalStrike(a, d, { base: 440 * k, ratios: [1, 2.14, 3.31], amps: [0.48, 0.26, 0.12], decays: [0.052, 0.032, 0.020], gain: 0.095, drift: 0.975 });
  },

  // Вкладка: короткое трение металла по камню + глухой засов.
  "tab-chaos": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24, hall: 0.06 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.040, attack: 0.004, type: "bandpass", f0: 760 * k, f1: 1350 * k, q: 2.0, gain: 0.20, pan: -0.15 });
    thump(a, d, { t: 0.028, f0: 158 * k, f1: 62 * k, dur: 0.058, gain: 0.30 });
    modalStrike(a, d, { t: 0.028, base: 310 * k, ratios: [1, 2.34, 3.55], amps: [0.55, 0.26, 0.11], decays: [0.075, 0.044, 0.026], gain: 0.10, drift: 0.965 });
  },

  // Открытие окна: распечатывание тяжёлого тома / тихий выдох варпа.
  "open-chaos": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.22 });
    const k = jit(1, 0.02);
    thump(a, d, { t: 0, f0: 108 * k, f1: 46 * k, dur: 0.08, gain: 0.28 });
    noiseBurst(a, d, { buf: "brown", t: 0.01, dur: 0.34, attack: 0.08, type: "bandpass", f0: 220 * k, f1: 580 * k, q: 1.4, gain: 0.24 });
    noiseBurst(a, d, { buf: "pink", t: 0.04, dur: 0.28, attack: 0.09, type: "bandpass", f0: 1450 * k, f1: 780 * k, q: 3.2, gain: 0.06 });
    modalStrike(a, d, { t: 0.01, base: 110 * k, ratios: [1, 1.49, 2.41], amps: [0.6, 0.28, 0.12], decays: [0.34, 0.22, 0.12], gain: 0.12, attack: 0.02 });
  },

  // Пауза Скверны: удар треснувшего соборного гонга/колокола и низкий шёпот Бездны.
  "pause-chaos": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24, hall: 0.68 });
    thump(a, d, { t: 0, f0: 96, f1: 36, dur: 0.22, gain: 0.58, attack: 0.004 });
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.065, attack: 0.003, type: "bandpass", f0: 760, f1: 280, q: 1.2, gain: 0.32 });
    modalStrike(a, d, {
      t: 0.005, base: 65.4,
      ratios: [1, 1.5, 2.0, 2.41, 3.02, 4.19, 5.44],
      amps:   [0.95, 0.38, 0.52, 0.42, 0.22, 0.12, 0.06],
      decays: [2.2, 1.75, 1.55, 1.25, 0.85, 0.45, 0.24],
      gain: 0.28, drift: 0.985, attack: 0.006
    });
    noiseBurst(a, d, { buf: "brown", t: 0.08, dur: 2.0, attack: 0.35, type: "lowpass", f0: 190, f1: 58, q: 0.9, gain: 0.26 });
    noiseBurst(a, d, { buf: "pink", t: 0.28, dur: 1.45, attack: 0.32, type: "bandpass", f0: 1350, f1: 720, q: 5.5, gain: 0.055, pan: -0.25 });
    noiseBurst(a, d, { buf: "pink", t: 0.42, dur: 1.35, attack: 0.35, type: "bandpass", f0: 1950, f1: 1150, q: 6.5, gain: 0.038, pan: 0.28 });
  },

  // ── ПОВЕЛИТЕЛИ НОЧИ · НОСТРАМО (холодная сталь, затвор, вокс, далёкий гром) ──

  // Клик: холодный стальной фиксатор без резкого ВЧ-пика (равная громкость с Империумом/Скверной).
  "click-night": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.16 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "white", dur: 0.016, attack: 0.003, type: "bandpass", f0: 2900 * k, f1: 1850 * k, q: 1.5, gain: 0.26 });
    thump(a, d, { f0: 195 * k, f1: 86 * k, dur: 0.030, gain: 0.26, attack: 0.003 });
    modalStrike(a, d, { base: 1420 * k, ratios: [1, 1.76, 2.85], amps: [0.46, 0.26, 0.12], decays: [0.026, 0.018, 0.016], gain: 0.082 });
  },

  // Вкладка: короткий штрих клинка / переключение шифрованного вокс-канала.
  "tab-night": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.22 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.044, attack: 0.004, type: "bandpass", f0: 3000 * k, f1: 1550 * k, q: 2.0, gain: 0.19, pan: -0.18 });
    noiseBurst(a, d, { buf: "white", t: 0.026, dur: 0.016, attack: 0.003, type: "bandpass", f0: 3200 * k, f1: 2100 * k, q: 1.7, gain: 0.24, pan: 0.18 });
    thump(a, d, { t: 0.026, f0: 185 * k, f1: 84 * k, dur: 0.034, gain: 0.25 });
    modalStrike(a, d, { t: 0.026, base: 1260 * k, ratios: [1, 1.82, 3.05], amps: [0.44, 0.22, 0.10], decays: [0.044, 0.026, 0.016], gain: 0.082 });
  },

  // Открытие окна: теневой вздох + холодный стальной отблеск и замок.
  "open-night": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.16 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.25, attack: 0.04, type: "bandpass", f0: 520 * k, f1: 2100 * k, q: 1.5, gain: 0.16 });
    modalStrike(a, d, { t: 0.02, base: 880 * k, ratios: [1, 1.06, 2.0], amps: [0.35, 0.24, 0.15], decays: [0.22, 0.18, 0.12], gain: 0.08, attack: 0.015 });
    thump(a, d, { t: 0.005, f0: 140 * k, f1: 62 * k, dur: 0.045, gain: 0.20 });
  },

  // Пауза Нострамо: реалистичный раскат ночного грома + холодный звон клинка и шифрованный вокс.
  "pause-night": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24, hall: 0.66 });
    thump(a, d, { t: 0, f0: 78, f1: 28, dur: 0.34, gain: 0.56, attack: 0.012 });
    noiseBurst(a, d, { buf: "brown", t: 0, dur: 1.95, attack: 0.05, type: "lowpass", f0: 460, f1: 62, q: 0.85, gain: 0.48 });
    noiseBurst(a, d, { buf: "brown", t: 0.24, dur: 1.55, attack: 0.16, type: "lowpass", f0: 340, f1: 52, q: 1.1, gain: 0.32, pan: -0.35 });
    noiseBurst(a, d, { buf: "pink", t: 0.02, dur: 0.22, attack: 0.005, type: "bandpass", f0: 1400, f1: 320, q: 0.9, gain: 0.18, pan: 0.3 });
    modalStrike(a, d, { t: 0.08, base: 185, ratios: [1, 1.06, 2.75, 4.1], amps: [0.45, 0.32, 0.22, 0.1], decays: [1.35, 1.15, 0.65, 0.32], gain: 0.14, attack: 0.012 });
    noiseBurst(a, d, { buf: "pink", t: 0.16, dur: 0.055, attack: 0.003, type: "bandpass", f0: 2150, f1: 1850, q: 6.0, gain: 0.075, pan: 0.22 });
    noiseBurst(a, d, { buf: "pink", t: 0.27, dur: 0.085, attack: 0.003, type: "bandpass", f0: 1750, f1: 1450, q: 6.5, gain: 0.065, pan: -0.18 });
  },

  // ── СНЯТИЕ ПАУЗЫ (подстраивается под активную тему) ────────────────────────

  "unpause-imperium": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.28 });
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.016, attack: 0.003, type: "bandpass", f0: 2600, f1: 1650, q: 1.8, gain: 0.24 });
    thump(a, d, { t: 0, f0: 145, f1: 68, dur: 0.07, gain: 0.36 });
    warmTone(a, d, { type: "triangle", f0: 146.83, f1: 146.83, t: 0.03, dur: 0.45, attack: 0.05, gain: 0.16, lp0: 260, lp1: 1500 });
    modalStrike(a, d, { t: 0.04, base: 220, ratios: [1, 1.5, 2.0, 3.0], amps: [0.65, 0.42, 0.25, 0.1], decays: [0.55, 0.42, 0.28, 0.16], gain: 0.16, attack: 0.008 });
  },

  "unpause-chaos": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.38 });
    thump(a, d, { t: 0, f0: 115, f1: 48, dur: 0.12, gain: 0.46 });
    noiseBurst(a, d, { buf: "brown", t: 0.02, dur: 0.42, attack: 0.08, type: "bandpass", f0: 160, f1: 540, q: 1.3, gain: 0.26 });
    modalStrike(a, d, { t: 0.03, base: 98, ratios: [1, 1.5, 2.25, 3.1], amps: [0.7, 0.36, 0.22, 0.1], decays: [0.68, 0.48, 0.30, 0.16], gain: 0.20, attack: 0.01 });
  },

  "unpause-night": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.32 });
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.045, attack: 0.004, type: "bandpass", f0: 1800, f1: 3400, q: 2.0, gain: 0.20 });
    noiseBurst(a, d, { buf: "white", t: 0.048, dur: 0.016, attack: 0.003, type: "bandpass", f0: 2900, f1: 1850, q: 1.6, gain: 0.26 });
    thump(a, d, { t: 0.048, f0: 175, f1: 65, dur: 0.075, gain: 0.38 });
    modalStrike(a, d, { t: 0.048, base: 440, ratios: [1, 1.5, 2.75], amps: [0.5, 0.28, 0.15], decays: [0.42, 0.28, 0.16], gain: 0.13 });
  },

  // ── АЭЛЬДАРИ · МИР-КОРАБЛЬ (поющая призрачная кость, кристаллические камни душ) ──

  "click-aeldari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.22 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "white", dur: 0.014, attack: 0.003, type: "bandpass", f0: 3600 * k, f1: 2400 * k, q: 2.2, gain: 0.14 });
    modalStrike(a, d, { base: 880 * k, ratios: [1, 1.5, 2.0, 3.01], amps: [0.55, 0.34, 0.20, 0.08], decays: [0.065, 0.048, 0.032, 0.020], gain: 0.16 });
  },

  "tab-aeldari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.08 });
    const k = jit(1, 0.02);
    modalStrike(a, d, { t: 0, base: 659.25 * k, ratios: [1, 1.5, 2.0], amps: [0.46, 0.28, 0.14], decays: [0.070, 0.048, 0.028], gain: 0.14 });
    modalStrike(a, d, { t: 0.032, base: 987.77 * k, ratios: [1, 1.5, 2.5], amps: [0.52, 0.30, 0.12], decays: [0.095, 0.062, 0.036], gain: 0.15 });
  },

  "open-aeldari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.34, hall: 0.24 });
    const k = jit(1, 0.015);
    warmTone(a, d, { type: "sine", f0: 329.63 * k, f1: 329.63 * k, t: 0, dur: 0.34, attack: 0.04, gain: 0.12, lp0: 1400, lp1: 3200 });
    modalStrike(a, d, { t: 0.012, base: 493.88 * k, ratios: [1, 1.5, 2.0, 3.0], amps: [0.54, 0.34, 0.18, 0.08], decays: [0.30, 0.22, 0.14, 0.09], gain: 0.15, attack: 0.012 });
    noiseBurst(a, d, { buf: "pink", t: 0.01, dur: 0.22, attack: 0.06, type: "bandpass", f0: 2200, f1: 4200, q: 2.0, gain: 0.05 });
  },

  "pause-aeldari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.72 });
    modalStrike(a, d, {
      t: 0, base: 293.66,
      ratios: [1, 1.5, 2.0, 2.5, 3.0, 4.0],
      amps:   [0.82, 0.56, 0.40, 0.22, 0.16, 0.08],
      decays: [1.95, 1.55, 1.25, 0.90, 0.65, 0.38],
      gain: 0.22, attack: 0.018
    });
    warmTone(a, d, { type: "sine", f0: 146.83, f1: 146.83, t: 0.04, dur: 1.65, attack: 0.24, gain: 0.14, lp0: 700, lp1: 340 });
    noiseBurst(a, d, { buf: "pink", t: 0.06, dur: 1.45, attack: 0.28, type: "bandpass", f0: 2800, f1: 1200, q: 4.5, gain: 0.055 });
  },

  "unpause-aeldari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.38 });
    modalStrike(a, d, { t: 0, base: 440, ratios: [1, 1.5, 2.0, 3.0], amps: [0.60, 0.40, 0.26, 0.12], decays: [0.62, 0.46, 0.32, 0.18], gain: 0.18, attack: 0.01 });
    modalStrike(a, d, { t: 0.055, base: 659.25, ratios: [1, 1.5, 2.0], amps: [0.55, 0.32, 0.16], decays: [0.55, 0.38, 0.24], gain: 0.16, attack: 0.01 });
  },

  // ── ДРУКХАРИ · КОММОРРА (бритвенная сталь, шипение осколков, тень шпилей) ──

  "click-drukhari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.16 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "white", dur: 0.016, attack: 0.003, type: "bandpass", f0: 4200 * k, f1: 2100 * k, q: 2.0, gain: 0.26 });
    thump(a, d, { f0: 210 * k, f1: 72 * k, dur: 0.028, gain: 0.24, attack: 0.003 });
    modalStrike(a, d, { base: 1680 * k, ratios: [1, 1.62, 2.91], amps: [0.48, 0.28, 0.14], decays: [0.032, 0.020, 0.016], gain: 0.095, drift: 0.96 });
  },

  "tab-drukhari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.20 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.038, attack: 0.003, type: "bandpass", f0: 4600 * k, f1: 1900 * k, q: 2.6, gain: 0.20, pan: -0.2 });
    thump(a, d, { t: 0.024, f0: 200 * k, f1: 68 * k, dur: 0.032, gain: 0.24 });
    modalStrike(a, d, { t: 0.024, base: 1460 * k, ratios: [1, 1.58, 2.74], amps: [0.46, 0.26, 0.12], decays: [0.048, 0.030, 0.018], gain: 0.09, drift: 0.95 });
  },

  "open-drukhari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.20 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.18, attack: 0.02, type: "bandpass", f0: 1400 * k, f1: 3800 * k, q: 2.4, gain: 0.15 });
    thump(a, d, { t: 0.01, f0: 145 * k, f1: 52 * k, dur: 0.06, gain: 0.22 });
    modalStrike(a, d, { t: 0.02, base: 740 * k, ratios: [1, 1.414, 2.38], amps: [0.42, 0.28, 0.14], decays: [0.24, 0.17, 0.11], gain: 0.10, drift: 0.97 });
  },

  "pause-drukhari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24, hall: 0.66 });
    thump(a, d, { t: 0, f0: 92, f1: 30, dur: 0.26, gain: 0.52, attack: 0.005 });
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.14, attack: 0.004, type: "bandpass", f0: 4400, f1: 1100, q: 2.2, gain: 0.26 });
    modalStrike(a, d, {
      t: 0.015, base: 155.56,
      ratios: [1, 1.414, 2.0, 2.83, 4.12],
      amps:   [0.72, 0.46, 0.34, 0.20, 0.10],
      decays: [1.75, 1.35, 1.05, 0.65, 0.32],
      gain: 0.22, drift: 0.975, attack: 0.006
    });
    noiseBurst(a, d, { buf: "pink", t: 0.12, dur: 1.55, attack: 0.26, type: "bandpass", f0: 2400, f1: 950, q: 5.0, gain: 0.065, pan: -0.22 });
    noiseBurst(a, d, { buf: "brown", t: 0.04, dur: 1.65, attack: 0.22, type: "lowpass", f0: 210, f1: 55, q: 0.9, gain: 0.28 });
  },

  "unpause-drukhari": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.26, hall: 0.32 });
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.055, attack: 0.004, type: "bandpass", f0: 2200, f1: 4600, q: 2.4, gain: 0.22 });
    thump(a, d, { t: 0.036, f0: 185, f1: 58, dur: 0.08, gain: 0.38 });
    modalStrike(a, d, { t: 0.038, base: 523.25, ratios: [1, 1.414, 2.38], amps: [0.54, 0.30, 0.15], decays: [0.46, 0.32, 0.18], gain: 0.15 });
  },

  // ── ГЕМУНКУЛЫ · КОВЕН ПЛОТИ (хирургическое стекло, хруст кости, стазис Талоса) ──

  "click-haemonculi": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.20 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", dur: 0.015, attack: 0.003, type: "bandpass", f0: 2100 * k, f1: 1150 * k, q: 2.4, gain: 0.26 });
    thump(a, d, { f0: 162 * k, f1: 74 * k, dur: 0.034, gain: 0.26, attack: 0.003 });
    modalStrike(a, d, { base: 1820 * k, ratios: [1, 2.18, 3.45], amps: [0.42, 0.24, 0.11], decays: [0.042, 0.026, 0.016], gain: 0.09 });
  },

  "tab-haemonculi": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24, hall: 0.08 });
    const k = jit(1, 0.025);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.032, attack: 0.004, type: "bandpass", f0: 1400 * k, f1: 2400 * k, q: 2.8, gain: 0.18, pan: -0.14 });
    thump(a, d, { t: 0.026, f0: 168 * k, f1: 68 * k, dur: 0.044, gain: 0.27 });
    modalStrike(a, d, { t: 0.026, base: 1240 * k, ratios: [1, 1.92, 3.12], amps: [0.46, 0.26, 0.12], decays: [0.060, 0.038, 0.022], gain: 0.095, drift: 0.98 });
  },

  "open-haemonculi": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.22 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.22, attack: 0.03, type: "bandpass", f0: 1850 * k, f1: 620 * k, q: 2.8, gain: 0.16 });
    thump(a, d, { t: 0.015, f0: 118 * k, f1: 48 * k, dur: 0.075, gain: 0.25 });
    modalStrike(a, d, { t: 0.02, base: 587.33 * k, ratios: [1, 1.59, 2.66], amps: [0.44, 0.26, 0.13], decays: [0.28, 0.19, 0.12], gain: 0.11, drift: 0.985 });
  },

  "pause-haemonculi": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.26, hall: 0.68 });
    thump(a, d, { t: 0, f0: 88, f1: 32, dur: 0.28, gain: 0.54, attack: 0.008 });
    noiseBurst(a, d, { buf: "pink", t: 0.01, dur: 0.32, attack: 0.01, type: "bandpass", f0: 2600, f1: 640, q: 2.6, gain: 0.24 });
    modalStrike(a, d, {
      t: 0.03, base: 123.47,
      ratios: [1, 1.49, 2.12, 3.16, 4.42],
      amps:   [0.80, 0.44, 0.34, 0.20, 0.10],
      decays: [2.0, 1.55, 1.15, 0.72, 0.36],
      gain: 0.24, drift: 0.982, attack: 0.008
    });
    warmTone(a, d, { type: "sawtooth", f0: 61.7, f1: 48, t: 0.06, dur: 1.55, attack: 0.22, gain: 0.13, lp0: 200, lp1: 82 });
    noiseBurst(a, d, { buf: "brown", t: 0.08, dur: 1.75, attack: 0.28, type: "lowpass", f0: 220, f1: 58, q: 0.9, gain: 0.26 });
  },

  "unpause-haemonculi": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.34 });
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.08, attack: 0.005, type: "bandpass", f0: 950, f1: 2600, q: 2.4, gain: 0.20 });
    thump(a, d, { t: 0.035, f0: 138, f1: 54, dur: 0.09, gain: 0.40 });
    modalStrike(a, d, { t: 0.04, base: 369.99, ratios: [1, 1.5, 2.24, 3.18], amps: [0.58, 0.34, 0.20, 0.10], decays: [0.54, 0.38, 0.24, 0.14], gain: 0.16 });
  },

  // ── АРЛЕКИНЫ · МАСКА ЦЕГОРАХА (фарфоровый перезвон, шёлк занавеса, хрустальная арфа Домино-поля) ──

  "click-harlequin": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.24 });
    const k = jit(1, 0.022);
    noiseBurst(a, d, { buf: "white", dur: 0.014, attack: 0.003, type: "bandpass", f0: 4400 * k, f1: 2900 * k, q: 2.6, gain: 0.13 });
    modalStrike(a, d, { base: 1046.5 * k, ratios: [1, 1.5, 1.875, 2.5], amps: [0.52, 0.32, 0.20, 0.10], decays: [0.058, 0.042, 0.028, 0.018], gain: 0.15 });
  },

  "tab-harlequin": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.10 });
    const k = jit(1, 0.02);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.036, attack: 0.004, type: "bandpass", f0: 2600 * k, f1: 4800 * k, q: 2.2, gain: 0.10, pan: -0.15 });
    modalStrike(a, d, { t: 0, base: 783.99 * k, ratios: [1, 1.5, 2.0], amps: [0.46, 0.28, 0.14], decays: [0.068, 0.046, 0.026], gain: 0.14 });
    modalStrike(a, d, { t: 0.030, base: 1174.66 * k, ratios: [1, 1.5, 2.5], amps: [0.50, 0.30, 0.14], decays: [0.092, 0.060, 0.036], gain: 0.15 });
  },

  "open-harlequin": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.34, hall: 0.28 });
    const k = jit(1, 0.018);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.24, attack: 0.05, type: "bandpass", f0: 1800 * k, f1: 4600 * k, q: 2.2, gain: 0.09 });
    modalStrike(a, d, { t: 0.008, base: 587.33 * k, ratios: [1, 1.5, 2.0, 3.0], amps: [0.50, 0.34, 0.20, 0.09], decays: [0.28, 0.20, 0.14, 0.08], gain: 0.14, attack: 0.01 });
    modalStrike(a, d, { t: 0.048, base: 880.0 * k, ratios: [1, 1.5, 2.25], amps: [0.48, 0.30, 0.14], decays: [0.34, 0.24, 0.14], gain: 0.14, attack: 0.01 });
  },

  "pause-harlequin": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.32, hall: 0.74 });
    thump(a, d, { t: 0, f0: 118, f1: 42, dur: 0.24, gain: 0.34, attack: 0.01 });
    modalStrike(a, d, {
      t: 0.01, base: 261.63,
      ratios: [1, 1.5, 1.875, 2.25, 3.0, 4.0],
      amps:   [0.78, 0.54, 0.36, 0.26, 0.16, 0.09],
      decays: [2.05, 1.65, 1.25, 0.95, 0.65, 0.38],
      gain: 0.21, attack: 0.015
    });
    modalStrike(a, d, { t: 0.11, base: 783.99, ratios: [1, 1.5, 2.5], amps: [0.44, 0.26, 0.14], decays: [1.15, 0.80, 0.45], gain: 0.13, attack: 0.012 });
    noiseBurst(a, d, { buf: "pink", t: 0.04, dur: 1.5, attack: 0.25, type: "bandpass", f0: 3600, f1: 1400, q: 4.2, gain: 0.065 });
  },

  "unpause-harlequin": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.40 });
    modalStrike(a, d, { t: 0, base: 523.25, ratios: [1, 1.5, 2.0, 3.0], amps: [0.56, 0.38, 0.24, 0.10], decays: [0.55, 0.40, 0.28, 0.16], gain: 0.17, attack: 0.008 });
    modalStrike(a, d, { t: 0.045, base: 659.25, ratios: [1, 1.5, 2.0], amps: [0.52, 0.32, 0.16], decays: [0.50, 0.36, 0.22], gain: 0.16, attack: 0.008 });
    modalStrike(a, d, { t: 0.090, base: 987.77, ratios: [1, 1.5, 2.5], amps: [0.54, 0.34, 0.14], decays: [0.58, 0.40, 0.24], gain: 0.15, attack: 0.008 });
  },

  // ── НЕКРОНТИР · ГРОБНИЧНЫЙ МИР (ноктилитовый резонанс, тяжёлый металл, сухой импульс Гаусса) ──

  "click-necron": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.22 });
    const k = jit(1, 0.015);
    thump(a, d, { f0: 140 * k, f1: 58 * k, dur: 0.036, gain: 0.24 });
    modalStrike(a, d, { base: 440 * k, ratios: [1, 1.414, 2.0, 2.828], amps: [0.50, 0.34, 0.20, 0.10], decays: [0.065, 0.048, 0.032, 0.02], gain: 0.15 });
  },

  "tab-necron": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.28, hall: 0.12 });
    const k = jit(1, 0.014);
    thump(a, d, { f0: 120 * k, f1: 52 * k, dur: 0.048, gain: 0.26 });
    modalStrike(a, d, { t: 0, base: 329.63 * k, ratios: [1, 1.5, 2.0], amps: [0.48, 0.28, 0.14], decays: [0.09, 0.06, 0.036], gain: 0.14 });
    modalStrike(a, d, { t: 0.028, base: 493.88 * k, ratios: [1, 1.414, 2.0], amps: [0.46, 0.26, 0.12], decays: [0.11, 0.07, 0.04], gain: 0.14 });
  },

  "open-necron": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.34, hall: 0.34 });
    const k = jit(1, 0.012);
    thump(a, d, { t: 0, f0: 96 * k, f1: 38 * k, dur: 0.18, gain: 0.34, attack: 0.008 });
    modalStrike(a, d, { t: 0.012, base: 220 * k, ratios: [1, 1.414, 2.0, 3.0], amps: [0.56, 0.36, 0.22, 0.10], decays: [0.42, 0.30, 0.20, 0.12], gain: 0.16, attack: 0.012 });
    noiseBurst(a, d, { buf: "pink", t: 0.02, dur: 0.18, attack: 0.03, type: "bandpass", f0: 900 * k, f1: 2400 * k, q: 3.4, gain: 0.08 });
  },

  "pause-necron": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.80 });
    thump(a, d, { t: 0, f0: 88, f1: 32, dur: 0.32, gain: 0.38, attack: 0.014 });
    modalStrike(a, d, {
      t: 0.015, base: 146.83,
      ratios: [1, 1.414, 2.0, 2.828, 4.0],
      amps:   [0.80, 0.52, 0.34, 0.20, 0.10],
      decays: [2.20, 1.70, 1.25, 0.85, 0.45],
      gain: 0.22, attack: 0.018
    });
    noiseBurst(a, d, { buf: "brown", t: 0.05, dur: 1.6, attack: 0.28, type: "bandpass", f0: 760, f1: 240, q: 3.6, gain: 0.09 });
  },

  "unpause-necron": (a, nomGain) => {
    const d = makeOut(a, nomGain, { room: 0.30, hall: 0.42 });
    thump(a, d, { t: 0, f0: 110, f1: 48, dur: 0.12, gain: 0.32, attack: 0.006 });
    modalStrike(a, d, { t: 0.01, base: 293.66, ratios: [1, 1.5, 2.0, 2.828], amps: [0.58, 0.38, 0.22, 0.10], decays: [0.58, 0.42, 0.26, 0.14], gain: 0.17, attack: 0.008 });
    modalStrike(a, d, { t: 0.06, base: 440.0, ratios: [1, 1.5, 2.0], amps: [0.52, 0.32, 0.16], decays: [0.54, 0.38, 0.22], gain: 0.16, attack: 0.008 });
  },

  "unpause": (a, nomGain) => {
    const fn = SOUNDS[`unpause-${activeTheme()}`] || SOUNDS["unpause-imperium"];
    fn(a, nomGain);
  }
};

export const SFX_NAMES = Object.keys(SOUNDS);

/**
 * Выравнивание воспринимаемой громкости (K-weighted RMS, единая цель с cogitator-audio.mjs):
 * все три темы кликов, вкладки, открытия окон, паузы и снятия паузы звучат на одном уровне.
 */
export const SFX_LEVEL_TRIM = Object.freeze({
  "click-imperium":   0.72,
  "tab-imperium":     0.80,
  "open-imperium":    1.05,
  "pause-imperium":   0.46,
  "unpause-imperium": 0.70,
  "click-chaos":      0.68,
  "tab-chaos":        0.68,
  "open-chaos":       0.98,
  "pause-chaos":      0.34,
  "unpause-chaos":    0.54,
  "click-night":        0.74,
  "tab-night":          0.82,
  "open-night":         1.15,
  "pause-night":        0.34,
  "unpause-night":      0.66,
  "click-aeldari":      0.72,
  "tab-aeldari":        0.76,
  "open-aeldari":       1.02,
  "pause-aeldari":      0.40,
  "unpause-aeldari":    0.66,
  "click-drukhari":     0.72,
  "tab-drukhari":       0.78,
  "open-drukhari":      1.05,
  "pause-drukhari":     0.36,
  "unpause-drukhari":   0.64,
  "click-haemonculi":   0.72,
  "tab-haemonculi":     0.78,
  "open-haemonculi":    1.04,
  "pause-haemonculi":   0.36,
  "unpause-haemonculi": 0.64,
  "click-harlequin":    0.72,
  "tab-harlequin":      0.76,
  "open-harlequin":     1.02,
  "pause-harlequin":    0.38,
  "unpause-harlequin":  0.64,
  "click-necron":       0.72,
  "tab-necron":         0.78,
  "open-necron":        1.04,
  "pause-necron":       0.38,
  "unpause-necron":     0.64
});

/** Сыграть звук темы по имени (тихо пропускается при громкости 0 или без WebAudio). */
export function playSfx(name, gain = 1) {
  const v = vol();
  const resolved = name === "unpause" ? `unpause-${activeTheme()}` : name;
  const fn = SOUNDS[resolved] || SOUNDS[name];
  if (!v || !fn) return;
  const trim = SFX_LEVEL_TRIM[resolved] ?? 1;
  try {
    const a = ac();
    if (!a || !isAudioContextReady(a)) return;
    // Пользовательская громкость применяется строго ПОСЛЕ сатурации и лимитера
    // для идеально линейного уровня и неизменного тембра в любом браузере.
    const masterLevel = Math.max(0, Math.min(1, v * 0.62));
    if (bus?.master?.gain) {
      bus.master.gain.setTargetAtTime(masterLevel, a.currentTime, 0.004);
    }
    fn(a, Math.max(0.01, Math.min(2, trim * (Number(gain) || 1))));
  } catch (e) {
    console.debug("warhammer-dbc | playSfx:", e);
  }
}

// Не чаще раза в 55 мс на звук: двойные клики и всплытие не «трещат».
const _last = {};
/** Звук интерфейса с защитой от частых повторов. */
export function playUiSfx(name, gain = 1) {
  const now = performance.now();
  if (now - (_last[name] ?? -Infinity) < 55) return;
  _last[name] = now;
  playSfx(name, gain);
}
