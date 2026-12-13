// module/apps/hacking/audio.mjs
// Лёгкий процедурный Web Audio синтезатор тактильной обратной связи для мини-игр взлома.

let _ctx = null;
let _muted = false;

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

export function isHackAudioMuted() { return _muted; }
export function setHackAudioMuted(v) { _muted = Boolean(v); }

function tone(freq, dur = 0.06, type = "square", gainVal = 0.05, delay = 0) {
  const c = ctx();
  if (!c) return;
  try {
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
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
