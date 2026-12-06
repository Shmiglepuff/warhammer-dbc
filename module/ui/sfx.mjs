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
//  Архитектура:
//   • три буфера шума (белый / розовый / коричневый) со случайным смещением;
//   • два стерео-конвольвера (камера корпуса 0.34 с + собор/трюм 2.2 с);
//   • мягкая аналоговая сатурация (tanh) + тёплый lowpass + мастер-лимитер;
//   • микро-вариативность высоты и фильтрации (±5%) на каждом клике, чтобы
//     повторные нажатия ощущались как живой механизм, а не синтезатор.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

let ctx = null;
let bus = null;       // { dry, room, hall, master }
let bufs = null;      // { white, pink, brown }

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
    return (t === "chaos" || t === "night") ? t : "imperium";
  } catch (e) { return "imperium"; }
}

/** ±pct случайная вариация (например, jit(1000, 0.05) → 950..1050). */
const jit = (v, pct = 0.05) => v * (1 + (Math.random() * 2 - 1) * pct);

/** Кривая мягкого лампового/ленточного насыщения (tanh). */
function makeSatCurve(amount = 1.6, n = 1024) {
  const c = new Float32Array(n);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    c[i] = Math.tanh(x * amount) / norm;
  }
  return c;
}

/** Три шумовых буфера: белый, розовый (Paul Kellet) и коричневый. */
function buildNoiseBuffers(a) {
  const sr = a.sampleRate;
  const make = (sec, fill) => {
    const b = a.createBuffer(1, Math.floor(sr * sec), sr);
    fill(b.getChannelData(0));
    return b;
  };
  const white = make(1.5, d => {
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  });
  const pink = make(2.0, d => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, peak = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
      d[i] = v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    const s = peak ? 0.9 / peak : 1;
    for (let i = 0; i < d.length; i++) d[i] *= s;
  });
  const brown = make(2.5, d => {
    let last = 0, peak = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.025 * w) / 1.025;
      d[i] = last;
      if (Math.abs(last) > peak) peak = Math.abs(last);
    }
    const s = peak ? 0.9 / peak : 1;
    for (let i = 0; i < d.length; i++) d[i] *= s;
  });
  return { white, pink, brown };
}

/**
 * Стерео-импульс реверберации с ранними отражениями и тёмным затуханием
 * (высокие гаснут быстрее низов — как в каменном зале или стальном корпусе).
 */
function buildIR(a, { dur = 1.6, decay = 2.8, damp = 0.72, preDelay = 0.008, early = 0.35 }) {
  const sr = a.sampleRate;
  const len = Math.floor(sr * dur);
  const pre = Math.floor(sr * preDelay);
  const buf = a.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    // Несколько плотных ранних отражений (разные по каналам → живой стерео-объём).
    for (let r = 0; r < 8; r++) {
      const idx = pre + Math.floor((0.005 + r * (0.007 + ch * 0.0017)) * sr);
      if (idx < len) d[idx] += (Math.random() * 2 - 1) * early * Math.pow(0.76, r);
    }
    for (let i = pre; i < len; i++) {
      const p = (i - pre) / (len - pre);
      const env = Math.pow(1 - p, decay);
      // Чем дальше хвост, тем сильнее срез ВЧ.
      const k = damp * (0.35 + 0.65 * p);
      const n = (Math.random() * 2 - 1) * env;
      lp = lp * k + n * (1 - k);
      d[i] += lp * 0.55;
    }
  }
  return buf;
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    bufs = buildNoiseBuffers(ctx);

    // Мастер-шина: мягкая сатурация → тёплый фильтр → компрессор-лимитер.
    const dry = ctx.createGain();
    const roomSend = ctx.createGain();
    const hallSend = ctx.createGain();

    const roomConv = ctx.createConvolver();
    roomConv.buffer = buildIR(ctx, { dur: 0.34, decay: 3.6, damp: 0.65, preDelay: 0.003, early: 0.45 });
    const roomWet = ctx.createGain();
    roomWet.gain.value = 0.42;

    const hallConv = ctx.createConvolver();
    hallConv.buffer = buildIR(ctx, { dur: 2.2, decay: 2.5, damp: 0.80, preDelay: 0.014, early: 0.28 });
    const hallWet = ctx.createGain();
    hallWet.gain.value = 0.52;

    const sat = ctx.createWaveShaper();
    sat.curve = makeSatCurve(1.45);
    sat.oversample = "2x";

    const warm = ctx.createBiquadFilter();
    warm.type = "lowshelf";
    warm.frequency.value = 180;
    warm.gain.value = 1.8;

    const silk = ctx.createBiquadFilter();
    silk.type = "lowpass";
    silk.frequency.value = 10500;
    silk.Q.value = 0.5;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.12;

    const master = ctx.createGain();
    master.gain.value = 1;

    dry.connect(sat);
    roomSend.connect(roomConv); roomConv.connect(roomWet); roomWet.connect(sat);
    hallSend.connect(hallConv); hallConv.connect(hallWet); hallWet.connect(sat);
    sat.connect(warm); warm.connect(silk); silk.connect(comp); comp.connect(master); master.connect(ctx.destination);

    bus = { dry, room: roomSend, hall: hallSend, master };
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/** Локальный выход одного звука: сухой сигнал + посылы в камеру и собор. */
function makeOut(a, gain, { room = 0.18, hall = 0 } = {}) {
  const g = a.createGain();
  g.gain.value = gain;
  g.connect(bus.dry);
  if (room > 0) {
    const r = a.createGain(); r.gain.value = room;
    g.connect(r); r.connect(bus.room);
  }
  if (hall > 0) {
    const h = a.createGain(); h.gain.value = hall;
    g.connect(h); h.connect(bus.hall);
  }
  return g;
}

// ── Примитивы физического моделирования ──────────────────────────────────────

/** Упругий низкочастотный толчок (вес механического тумблера / затвора / камня). */
function thump(a, dst, { t = 0, f0 = 150, f1 = 55, dur = 0.055, gain = 0.35, attack = 0.0015 }) {
  const now = a.currentTime + t;
  const o = a.createOscillator(), g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(Math.max(20, f0), now);
  o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  g.gain.setValueAtTime(0, now + dur + 0.004);
  o.connect(g); g.connect(dst);
  o.start(now); o.stop(now + dur + 0.02);
}

/**
 * Короткий фильтрованный шумовой всплеск (щелчок контакта, трение латуни,
 * стальной затвор, шёпот, гром) со случайным стартом в буфере.
 */
function noiseBurst(a, dst, {
  buf = "pink", t = 0, dur = 0.04, attack = 0.002,
  type = "bandpass", f0 = 1800, f1 = f0, q = 1.4, gain = 0.25, pan = 0
}) {
  const now = a.currentTime + t;
  const b = bufs[buf] || bufs.pink;
  const src = a.createBufferSource();
  src.buffer = b;
  src.loop = true;
  const off = Math.random() * Math.max(0.1, b.duration - 0.1);

  const flt = a.createBiquadFilter();
  flt.type = type;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(Math.max(25, f0), now);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(25, f1), now + dur);

  const g = a.createGain();
  const atk = Math.min(attack, dur * 0.45);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  g.gain.setValueAtTime(0, now + dur + 0.005);

  src.connect(flt); flt.connect(g);
  if (pan && a.createStereoPanner) {
    const p = a.createStereoPanner();
    p.pan.value = pan;
    g.connect(p); p.connect(dst);
  } else {
    g.connect(dst);
  }
  src.start(now, off);
  src.stop(now + dur + 0.02);
}

/**
 * Модальный синтез удара по металлу / бронзе / колоколу / стали:
 * набор негармонических обертонов, где верхние моды затухают быстрее нижних.
 */
function modalStrike(a, dst, {
  t = 0, base = 220, ratios = [1, 2.0, 2.76, 4.07, 5.4],
  amps = [1, 0.48, 0.30, 0.16, 0.08],
  decays = [0.6, 0.42, 0.26, 0.14, 0.08],
  gain = 0.22, drift = 1.0, attack = 0.0025
}) {
  const now = a.currentTime + t;
  for (let i = 0; i < ratios.length; i++) {
    const f = base * ratios[i];
    if (f > 11000) continue;
    const dur = decays[i] ?? decays[decays.length - 1];
    const amp = gain * (amps[i] ?? 0.1);
    if (amp < 0.0008) continue;

    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f, now);
    if (drift !== 1.0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * drift), now + dur);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    g.gain.setValueAtTime(0, now + dur + 0.005);

    o.connect(g); g.connect(dst);
    o.start(now); o.stop(now + dur + 0.025);
  }
}

/** Мягкий фильтрованный тон (для лампового гула / тёплых гармоник без резкости). */
function warmTone(a, dst, {
  type = "triangle", f0 = 110, f1 = f0, t = 0, dur = 0.3,
  attack = 0.03, gain = 0.15, lp0 = 900, lp1 = lp0
}) {
  const now = a.currentTime + t;
  const o = a.createOscillator(), flt = a.createBiquadFilter(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), now);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);

  flt.type = "lowpass";
  flt.Q.value = 0.8;
  flt.frequency.setValueAtTime(Math.max(40, lp0), now);
  if (lp1 !== lp0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, lp1), now + dur);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.min(attack, dur * 0.45));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  g.gain.setValueAtTime(0, now + dur + 0.005);

  o.connect(flt); flt.connect(g); g.connect(dst);
  o.start(now); o.stop(now + dur + 0.025);
}

// ════════════════════════════════════════════════════════════════════════════
//  ЗВУКИ ТЕМ (13 штатных + 3 тематических unpause)
// ════════════════════════════════════════════════════════════════════════════

const SOUNDS = {

  // ── ИМПЕРИУМ · КОГИТАТОР (латунные тумблеры, реле, ламповое тепло, бронза) ──

  // Клик: чёткий механический тумблер в латунном корпусе (без 8-бит писков).
  "click-imperium": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.16 });
    const k = jit(1, 0.055);
    // Сухой микровсплеск контакта (2–5 мс)
    noiseBurst(a, d, { buf: "white", dur: 0.006, attack: 0.0006, type: "bandpass", f0: 3100 * k, f1: 1900 * k, q: 1.8, gain: 0.28 });
    // Вес корпуса (тактильный стук кнопки)
    thump(a, d, { f0: 175 * k, f1: 78 * k, dur: 0.036, gain: 0.34, attack: 0.001 });
    // Едва заметный латунный отклик пружины
    modalStrike(a, d, { base: 1180 * k, ratios: [1, 2.32, 3.85], amps: [0.55, 0.25, 0.1], decays: [0.028, 0.018, 0.012], gain: 0.09 });
  },

  // Вкладка: двухфазный щелчок поворотного селектора (расцепление → фиксация).
  "tab-imperium": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.22 });
    const k = jit(1, 0.045);
    // Фаза 1: лёгкий отвод фиксатора
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.016, attack: 0.001, type: "bandpass", f0: 2100 * k, f1: 1400 * k, q: 1.6, gain: 0.20, pan: -0.14 });
    thump(a, d, { t: 0, f0: 140 * k, f1: 90 * k, dur: 0.022, gain: 0.16 });
    // Фаза 2: плотная посадка латунного контакта
    noiseBurst(a, d, { buf: "white", t: 0.030, dur: 0.008, attack: 0.0008, type: "bandpass", f0: 2800 * k, f1: 1600 * k, q: 2.0, gain: 0.26, pan: 0.14 });
    thump(a, d, { t: 0.030, f0: 205 * k, f1: 88 * k, dur: 0.046, gain: 0.32 });
    modalStrike(a, d, { t: 0.030, base: 920 * k, ratios: [1, 1.5, 2.74], amps: [0.6, 0.32, 0.14], decays: [0.055, 0.038, 0.022], gain: 0.095 });
  },

  // Открытие окна: мягкий щелчок защёлки + короткий тёплый прогрев экрана.
  "open-imperium": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.35, hall: 0.08 });
    const k = jit(1, 0.03);
    // Защёлка
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.022, attack: 0.002, type: "bandpass", f0: 1700 * k, f1: 950 * k, q: 1.4, gain: 0.18 });
    thump(a, d, { t: 0, f0: 135 * k, f1: 68 * k, dur: 0.05, gain: 0.22 });
    // Мягкий прогрев катодной трубки (тёплая квинта через подъём фильтра)
    warmTone(a, d, { type: "triangle", f0: 146.8 * k, f1: 146.8 * k, t: 0.015, dur: 0.26, attack: 0.05, gain: 0.11, lp0: 260, lp1: 1250 });
    warmTone(a, d, { type: "sine", f0: 220 * k, f1: 220 * k, t: 0.035, dur: 0.24, attack: 0.06, gain: 0.075, lp0: 400, lp1: 1600 });
    noiseBurst(a, d, { buf: "pink", t: 0.02, dur: 0.22, attack: 0.07, type: "bandpass", f0: 900, f1: 2600, q: 0.9, gain: 0.055 });
  },

  // Пауза Империума: тяжёлый рычаг + соборный бронзовый тон + затухание генератора.
  "pause-imperium": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.28, hall: 0.55 });
    // Тяжёлый механический рычаг
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.045, attack: 0.002, type: "bandpass", f0: 1450, f1: 520, q: 1.3, gain: 0.34 });
    thump(a, d, { t: 0, f0: 125, f1: 42, dur: 0.12, gain: 0.52 });
    // Второй доводчик реле
    noiseBurst(a, d, { buf: "white", t: 0.068, dur: 0.014, attack: 0.001, type: "bandpass", f0: 2400, f1: 1200, q: 1.8, gain: 0.20 });
    // Литургический бронзовый резонанс (D3 + A3 — строго и торжественно)
    modalStrike(a, d, { t: 0.065, base: 146.83, ratios: [1, 1.5, 2.0, 2.98, 4.18], amps: [0.85, 0.52, 0.35, 0.16, 0.07], decays: [1.55, 1.25, 0.95, 0.55, 0.28], gain: 0.22, attack: 0.008 });
    // Замедление трансформатора (мягкий низ, без жужжащей пилы)
    warmTone(a, d, { type: "sawtooth", f0: 73.4, f1: 54, t: 0.05, dur: 1.45, attack: 0.18, gain: 0.15, lp0: 240, lp1: 95 });
    noiseBurst(a, d, { buf: "brown", t: 0.06, dur: 1.35, attack: 0.15, type: "lowpass", f0: 260, f1: 75, q: 0.7, gain: 0.18 });
  },

  // ── ХАОС · СКВЕРНА (почерневшая бронза, камень, ритуальный колокол, варп) ──

  // Клик: тяжёлый, сухой удар по почерневшей бронзе / обсидиану.
  "click-chaos": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.24 });
    const k = jit(1, 0.06);
    // Сухой каменный/бронзовый щипок
    noiseBurst(a, d, { buf: "pink", dur: 0.012, attack: 0.001, type: "bandpass", f0: 1150 * k, f1: 580 * k, q: 1.5, gain: 0.26 });
    // Плотный низкий вес
    thump(a, d, { f0: 132 * k, f1: 52 * k, dur: 0.055, gain: 0.42, attack: 0.0015 });
    // Короткий тёмный бронзовый обертон
    modalStrike(a, d, { base: 340 * k, ratios: [1, 2.14, 3.31], amps: [0.45, 0.24, 0.12], decays: [0.06, 0.036, 0.02], gain: 0.11, drift: 0.97 });
  },

  // Вкладка: короткое трение металла по камню + глухой засов.
  "tab-chaos": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.28, hall: 0.08 });
    const k = jit(1, 0.05);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.042, attack: 0.004, type: "bandpass", f0: 680 * k, f1: 1250 * k, q: 2.2, gain: 0.18, pan: -0.15 });
    thump(a, d, { t: 0.028, f0: 155 * k, f1: 56 * k, dur: 0.068, gain: 0.36 });
    modalStrike(a, d, { t: 0.028, base: 265 * k, ratios: [1, 2.38, 3.62], amps: [0.55, 0.26, 0.11], decays: [0.085, 0.05, 0.028], gain: 0.11, drift: 0.96 });
  },

  // Открытие окна: распечатывание тяжёлого тома / тихий выдох варпа.
  "open-chaos": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.32, hall: 0.24 });
    const k = jit(1, 0.04);
    thump(a, d, { t: 0, f0: 108 * k, f1: 46 * k, dur: 0.08, gain: 0.28 });
    noiseBurst(a, d, { buf: "brown", t: 0.01, dur: 0.34, attack: 0.08, type: "bandpass", f0: 220 * k, f1: 580 * k, q: 1.4, gain: 0.24 });
    noiseBurst(a, d, { buf: "pink", t: 0.04, dur: 0.28, attack: 0.09, type: "bandpass", f0: 1450 * k, f1: 780 * k, q: 3.2, gain: 0.06 });
    modalStrike(a, d, { t: 0.01, base: 110 * k, ratios: [1, 1.49, 2.41], amps: [0.6, 0.28, 0.12], decays: [0.34, 0.22, 0.12], gain: 0.12, attack: 0.02 });
  },

  // Пауза Скверны: удар треснувшего соборного гонга/колокола и низкий шёпот Бездны.
  "pause-chaos": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.25, hall: 0.72 });
    // Глубокий удар молота по колоколу
    thump(a, d, { t: 0, f0: 96, f1: 36, dur: 0.22, gain: 0.62, attack: 0.004 });
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.065, attack: 0.002, type: "bandpass", f0: 760, f1: 280, q: 1.2, gain: 0.32 });
    // Настоящий колокольный спектр (C2 ~ 65.4 Гц с негармонической терцией 2.4 и унтертоном)
    modalStrike(a, d, {
      t: 0.005, base: 65.4,
      ratios: [1, 1.5, 2.0, 2.41, 3.02, 4.19, 5.44],
      amps:   [0.95, 0.38, 0.52, 0.42, 0.22, 0.12, 0.06],
      decays: [2.2, 1.75, 1.55, 1.25, 0.85, 0.45, 0.24],
      gain: 0.30, drift: 0.985, attack: 0.006
    });
    // Нижний гул варпа и призрачный формантный шёпот
    noiseBurst(a, d, { buf: "brown", t: 0.08, dur: 2.0, attack: 0.35, type: "lowpass", f0: 190, f1: 58, q: 0.9, gain: 0.28 });
    noiseBurst(a, d, { buf: "pink", t: 0.28, dur: 1.45, attack: 0.32, type: "bandpass", f0: 1350, f1: 720, q: 5.5, gain: 0.055, pan: -0.25 });
    noiseBurst(a, d, { buf: "pink", t: 0.42, dur: 1.35, attack: 0.35, type: "bandpass", f0: 1950, f1: 1150, q: 6.5, gain: 0.038, pan: 0.28 });
  },

  // ── ПОВЕЛИТЕЛИ НОЧИ · НОСТРАМО (холодная сталь, затвор, вокс, далёкий гром) ──

  // Клик: холодный, острый щелчок стального фиксатора / керамита.
  "click-night": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.20 });
    const k = jit(1, 0.055);
    // Острый сухой стальной контакт
    noiseBurst(a, d, { buf: "white", dur: 0.007, attack: 0.0005, type: "highpass", f0: 3600 * k, f1: 2200 * k, q: 0.9, gain: 0.24 });
    // Плотный глухой упор (без гула)
    thump(a, d, { f0: 210 * k, f1: 88 * k, dur: 0.024, gain: 0.26, attack: 0.0008 });
    // Холодный звон закалённой стали (сверхкороткий)
    modalStrike(a, d, { base: 1640 * k, ratios: [1, 1.76, 2.89], amps: [0.45, 0.28, 0.14], decays: [0.024, 0.016, 0.01], gain: 0.095 });
  },

  // Вкладка: короткий штрих клинка / переключение шифрованного вокс-канала.
  "tab-night": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.26 });
    const k = jit(1, 0.05);
    // Сухой шелест стали / вокс-импульс
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.048, attack: 0.003, type: "bandpass", f0: 3400 * k, f1: 1550 * k, q: 2.2, gain: 0.18, pan: -0.18 });
    // Двойной холодный затвор
    noiseBurst(a, d, { buf: "white", t: 0.026, dur: 0.008, attack: 0.0006, type: "bandpass", f0: 4100 * k, f1: 2600 * k, q: 1.8, gain: 0.22, pan: 0.18 });
    thump(a, d, { t: 0.026, f0: 190 * k, f1: 82 * k, dur: 0.032, gain: 0.24 });
    modalStrike(a, d, { t: 0.026, base: 1320 * k, ratios: [1, 1.84, 3.12], amps: [0.42, 0.22, 0.1], decays: [0.045, 0.026, 0.014], gain: 0.085 });
  },

  // Открытие окна: теневой вздох + холодный стальной отблеск и замок.
  "open-night": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.34, hall: 0.18 });
    const k = jit(1, 0.04);
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.25, attack: 0.04, type: "bandpass", f0: 520 * k, f1: 2100 * k, q: 1.5, gain: 0.14 });
    // Холодный минорный стальной отблеск
    modalStrike(a, d, { t: 0.02, base: 880 * k, ratios: [1, 1.06, 2.0], amps: [0.35, 0.24, 0.15], decays: [0.22, 0.18, 0.12], gain: 0.075, attack: 0.015 });
    thump(a, d, { t: 0.005, f0: 140 * k, f1: 62 * k, dur: 0.045, gain: 0.18 });
  },

  // Пауза Нострамо: реалистичный раскат ночного грома + холодный звон клинка и шифрованный вокс.
  "pause-night": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.25, hall: 0.70 });
    // Первый раскат молнии (далёкий, плотный, без «лазерного писка»)
    thump(a, d, { t: 0, f0: 78, f1: 28, dur: 0.34, gain: 0.58, attack: 0.012 });
    noiseBurst(a, d, { buf: "brown", t: 0, dur: 1.95, attack: 0.05, type: "lowpass", f0: 460, f1: 62, q: 0.85, gain: 0.52 });
    // Вторичный раскат грома в другом канале (стерео-перекат бури)
    noiseBurst(a, d, { buf: "brown", t: 0.24, dur: 1.55, attack: 0.16, type: "lowpass", f0: 340, f1: 52, q: 1.1, gain: 0.34, pan: -0.35 });
    noiseBurst(a, d, { buf: "pink", t: 0.02, dur: 0.22, attack: 0.005, type: "bandpass", f0: 1400, f1: 320, q: 0.9, gain: 0.18, pan: 0.3 });
    // Холодная стальная нота в темноте (F#3 / G3 — тревожный диссонанс, очень сдержанно)
    modalStrike(a, d, { t: 0.08, base: 185, ratios: [1, 1.06, 2.75, 4.1], amps: [0.45, 0.32, 0.22, 0.1], decays: [1.35, 1.15, 0.65, 0.32], gain: 0.14, attack: 0.012 });
    // Две короткие зашифрованные вокс-посылки на фоне (вместо визгливой пилы)
    noiseBurst(a, d, { buf: "pink", t: 0.16, dur: 0.055, attack: 0.003, type: "bandpass", f0: 2150, f1: 1850, q: 6.0, gain: 0.075, pan: 0.22 });
    noiseBurst(a, d, { buf: "pink", t: 0.27, dur: 0.085, attack: 0.003, type: "bandpass", f0: 1750, f1: 1450, q: 6.5, gain: 0.065, pan: -0.18 });
  },

  // ── СНЯТИЕ ПАУЗЫ (подстраивается под активную тему) ────────────────────────

  "unpause-imperium": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.32, hall: 0.30 });
    // Включение реле + тёплый разгон когитатора
    noiseBurst(a, d, { buf: "white", t: 0, dur: 0.010, attack: 0.001, type: "bandpass", f0: 2800, f1: 1700, q: 1.8, gain: 0.24 });
    thump(a, d, { t: 0, f0: 145, f1: 68, dur: 0.07, gain: 0.38 });
    warmTone(a, d, { type: "triangle", f0: 146.83, f1: 146.83, t: 0.03, dur: 0.45, attack: 0.05, gain: 0.16, lp0: 260, lp1: 1500 });
    modalStrike(a, d, { t: 0.04, base: 220, ratios: [1, 1.5, 2.0, 3.0], amps: [0.65, 0.42, 0.25, 0.1], decays: [0.55, 0.42, 0.28, 0.16], gain: 0.16, attack: 0.008 });
  },

  "unpause-chaos": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.30, hall: 0.42 });
    // Срыв печати: глухой толчок + тёмный восходящий бронзовый отклик
    thump(a, d, { t: 0, f0: 115, f1: 48, dur: 0.12, gain: 0.48 });
    noiseBurst(a, d, { buf: "brown", t: 0.02, dur: 0.42, attack: 0.08, type: "bandpass", f0: 160, f1: 540, q: 1.3, gain: 0.26 });
    modalStrike(a, d, { t: 0.03, base: 98, ratios: [1, 1.5, 2.25, 3.1], amps: [0.7, 0.36, 0.22, 0.1], decays: [0.68, 0.48, 0.30, 0.16], gain: 0.20, attack: 0.01 });
  },

  "unpause-night": (a, volGain) => {
    const d = makeOut(a, volGain, { room: 0.30, hall: 0.34 });
    // Досылание затвора / готовность к охоте
    noiseBurst(a, d, { buf: "pink", t: 0, dur: 0.045, attack: 0.004, type: "bandpass", f0: 1800, f1: 3600, q: 2.0, gain: 0.20 });
    noiseBurst(a, d, { buf: "white", t: 0.048, dur: 0.012, attack: 0.0008, type: "highpass", f0: 3200, f1: 2000, gain: 0.26 });
    thump(a, d, { t: 0.048, f0: 175, f1: 65, dur: 0.075, gain: 0.40 });
    modalStrike(a, d, { t: 0.048, base: 440, ratios: [1, 1.5, 2.75], amps: [0.5, 0.28, 0.15], decays: [0.42, 0.28, 0.16], gain: 0.13 });
  },

  "unpause": (a, volGain) => {
    const fn = SOUNDS[`unpause-${activeTheme()}`] || SOUNDS["unpause-imperium"];
    fn(a, volGain);
  }
};

export const SFX_NAMES = Object.keys(SOUNDS);

/**
 * Выравнивание воспринимаемой громкости (K-weighted RMS, единая цель с cogitator-audio.mjs):
 * все клики, вкладки, открытия окон, паузы и снятия паузы звучат на одном комфортном уровне.
 */
export const SFX_LEVEL_TRIM = Object.freeze({
  "click-imperium":   0.71,
  "tab-imperium":     0.93,
  "open-imperium":    1.23,
  "pause-imperium":   0.48,
  "unpause-imperium": 0.73,
  "click-chaos":      0.54,
  "tab-chaos":        0.60,
  "open-chaos":       1.01,
  "pause-chaos":      0.33,
  "unpause-chaos":    0.54,
  "click-night":      1.15,
  "tab-night":        1.02,
  "open-night":       1.74,
  "pause-night":      0.31,
  "unpause-night":    0.68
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
    if (a) fn(a, v * 0.72 * trim * gain);
  } catch (e) { /* звук не обязателен */ }
}

// Не чаще раза в 45 мс на звук: двойные клики и всплытие не «трещат».
const _last = {};
/** Звук интерфейса с защитой от частых повторов. */
export function playUiSfx(name, gain = 1) {
  const now = performance.now();
  if (now - (_last[name] || 0) < 45) return;
  _last[name] = now;
  playSfx(name, gain);
}
