// module/apps/hacking/audio.mjs
// Процедурный Web Audio синтезатор тактильной обратной связи для мини-игр взлома
// и тяжёлой индустриальной механики когитаторов Warhammer 40,000.

let _ctx = null;
let _muted = false;
let _noiseBuf = null;

function ctx() {
  if (_muted || typeof globalThis.window === "undefined") return null;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  try {
    if (!_ctx) _ctx = new AC();
    if (_ctx.state === "suspended") _ctx.resume().catch(() => {});
    return _ctx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(c) {
  if (_noiseBuf && _noiseBuf.sampleRate === c.sampleRate) return _noiseBuf;
  const len = Math.floor(c.sampleRate * 0.25);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  _noiseBuf = buf;
  return buf;
}

export function isHackAudioMuted() { return _muted; }
export function setHackAudioMuted(v) { _muted = Boolean(v); }

function tone(freq, dur = 0.06, type = "square", gainVal = 0.05, delay = 0, freqEnd = null) {
  const c = ctx();
  if (!c) return;
  try {
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch { /* ignore */ }
}

function noiseBurst(dur = 0.06, filterFreq = 900, gainVal = 0.08, delay = 0, filterType = "bandpass") {
  const c = ctx();
  if (!c) return;
  try {
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = getNoiseBuffer(c);
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, now);
    flt.Q.setValueAtTime(1.4, now);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(c.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  } catch { /* ignore */ }
}

export const hackSfx = {
  click()   { tone(680, 0.04, "triangle", 0.045); },
  shift()   { tone(440, 0.045, "sine", 0.04); tone(580, 0.04, "sine", 0.03, 0.025); },
  pinLock() { tone(880, 0.07, "triangle", 0.06); tone(1320, 0.09, "sine", 0.05, 0.045); },
  rattle()  { tone(155, 0.045, "sawtooth", 0.035); },
  good()    { tone(523, 0.07, "triangle", 0.05); tone(784, 0.09, "triangle", 0.05, 0.06); },
  bad()     { tone(190, 0.12, "sawtooth", 0.055); tone(140, 0.14, "sawtooth", 0.05, 0.08); },
  hint()    { tone(660, 0.06, "sine", 0.04); tone(990, 0.11, "sine", 0.045, 0.05); },

  /** Тяжёлый щелчок индустриального тумблера (удар металла + пружина). */
  heavySwitch(on = true) {
    noiseBurst(0.045, on ? 1400 : 950, 0.11, 0, "bandpass");
    tone(on ? 125 : 95, 0.085, "triangle", 0.11, 0, 42);
    tone(on ? 380 : 260, 0.04, "square", 0.045, 0.012, on ? 190 : 120);
  },

  /** Поворот тяжёлого латунного ключа зажигания в замке. */
  heavyKey() {
    noiseBurst(0.07, 1800, 0.09, 0, "bandpass");
    tone(140, 0.11, "sawtooth", 0.075, 0, 58);
    noiseBurst(0.05, 2400, 0.08, 0.055, "highpass");
    tone(310, 0.08, "triangle", 0.06, 0.055, 180);
  },

  /** Коммутация толстого силового провода (щелчок разъёма + искра). */
  heavyPlug() {
    tone(110, 0.09, "triangle", 0.1, 0, 48);
    noiseBurst(0.06, 2200, 0.09, 0.01, "bandpass");
    tone(620, 0.055, "sine", 0.045, 0.02, 880);
  },

  /** Поворот массивного латунного вентиля / храповика давления. */
  heavyValve() {
    noiseBurst(0.09, 650, 0.095, 0, "lowpass");
    tone(92, 0.12, "sawtooth", 0.075, 0, 52);
    noiseBurst(0.07, 1600, 0.065, 0.06, "bandpass");
  },

  /** Зажигание ритуальной свечи (кремень + тихое пламя). */
  heavyCandle() {
    noiseBurst(0.035, 3200, 0.08, 0, "highpass");
    noiseBurst(0.16, 480, 0.07, 0.025, "lowpass");
    tone(240, 0.14, "sine", 0.04, 0.03, 360);
  },

  /** Массивный главный рубильник (гидравлический удар + гул турбины). */
  heavyLever() {
    noiseBurst(0.11, 800, 0.14, 0, "lowpass");
    tone(72, 0.22, "triangle", 0.15, 0, 34);
    tone(180, 0.14, "sawtooth", 0.07, 0.04, 88);
    noiseBurst(0.08, 1900, 0.09, 0.08, "bandpass");
    tone(110, 0.34, "sawtooth", 0.06, 0.14, 220);
  },

  /** Короткое замыкание / тяжёлый отказ механизма. */
  heavyError() {
    noiseBurst(0.14, 1100, 0.12, 0, "bandpass");
    tone(125, 0.16, "sawtooth", 0.1, 0, 75);
    tone(88, 0.18, "sawtooth", 0.09, 0.09, 55);
  },

  /** Телеграфный сигнал Вокс-Морзе (точка / тире). */
  morseTone(isDash = false, delay = 0) {
    tone(740, isDash ? 0.19 : 0.07, "sine", 0.055, delay);
  },

  win() {
    tone(523, 0.09, "triangle", 0.055, 0.00);
    tone(659, 0.09, "triangle", 0.055, 0.08);
    tone(784, 0.11, "triangle", 0.06,  0.16);
    tone(1046, 0.22, "sine",    0.065, 0.25);
  },
  lose() {
    tone(280, 0.12, "sawtooth", 0.055, 0.00);
    tone(210, 0.14, "sawtooth", 0.055, 0.11);
    tone(135, 0.24, "sawtooth", 0.06,  0.23);
  }
};
