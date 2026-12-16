// module/chat/languages-audio.mjs
// Лёгкий процедурный Web Audio синтезатор в стиле Переводчика Номаи (Outer Wilds):
// кристаллический перезвон-арпеджио при расшифровке рун, уникальный тембр под культуру.
// 0 внешних аудиофайлов; уважает системную громкость, mute и prefers-reduced-motion.

import { getLanguageScript } from "./languages-catalog.mjs";

const SYS = "warhammer-dbc";

let _ctx = null;

function getAudioCtx() {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  if (!_ctx || _ctx.state === "closed") _ctx = new Ctor();
  if (_ctx.state === "suspended") _ctx.resume?.().catch(() => {});
  return _ctx;
}

function getEffectiveGain() {
  try {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return 0;
    const g = globalThis.game;
    if (!g?.settings) return 0.08;
    const enabled = g.settings.get(SYS, "langAudioFx");
    if (enabled === false) return 0;
    const audioOn = g.settings.get(SYS, "cogAudioEnabled");
    if (audioOn === false) return 0;
    const master = Number(g.settings.get(SYS, "cogAudioMaster") ?? 50) / 100;
    const chatVol = Number(g.settings.get(SYS, "cogAudioVolAlertChat") ?? 100) / 100;
    const vol = Math.max(0, Math.min(1, master * chatVol));
    return vol * 0.14;
  } catch {
    return 0.06;
  }
}

const PROFILES = Object.freeze({
  eldar:    { type: "sine",     notes: [587.3, 739.9, 880.0, 1174.7], step: 0.065, decay: 0.24 },
  drukhari: { type: "triangle", notes: [466.2, 554.4, 622.3, 830.6],  step: 0.052, decay: 0.17 },
  necron:   { type: "sawtooth", notes: [164.8, 220.0, 246.9, 329.6],  step: 0.072, decay: 0.22 },
  binary:   { type: "square",   notes: [660.0, 880.0, 660.0, 1046.5, 1318.5], step: 0.036, decay: 0.07 },
  chaos:    { type: "sawtooth", notes: [196.0, 185.0, 233.1, 174.6],  step: 0.085, decay: 0.28 },
  ork:      { type: "triangle", notes: [146.8, 174.6, 130.8],         step: 0.075, decay: 0.16 },
  tau:      { type: "sine",     notes: [523.3, 659.3, 784.0, 1046.5], step: 0.058, decay: 0.20 },
  gothic:   { type: "triangle", notes: [329.6, 392.0, 493.9, 659.3],  step: 0.070, decay: 0.22 },
  fenris:   { type: "triangle", notes: [293.7, 349.2, 440.0, 587.3],  step: 0.068, decay: 0.22 }
});

/**
 * Проиграть короткий сигнал Переводчика Outer Wilds при расшифровке сообщения.
 * @param {string} langId
 * @param {"decode"|"lock"|"reveal"} mode
 */
export function playLanguageTranslatorFx(langId, mode = "decode") {
  const gainLevel = getEffectiveGain();
  if (gainLevel <= 0.001) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const script = getLanguageScript(langId);
  const prof = PROFILES[script.audioProfile] || PROFILES.eldar;
  const now = ctx.currentTime + 0.01;
  const notes = mode === "lock"
    ? [...prof.notes].reverse().slice(0, 2)
    : prof.notes;

  try {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(prof.type === "sawtooth" || prof.type === "square" ? 1350 : 3200, now);
    filter.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + idx * prof.step;
      osc.type = prof.type;
      osc.frequency.setValueAtTime(freq, t0);
      if (mode === "reveal") {
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t0 + prof.decay);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainLevel, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + prof.decay);
      osc.connect(g);
      g.connect(filter);
      osc.start(t0);
      osc.stop(t0 + prof.decay + 0.02);
    });
  } catch { /* безопасно игнорируем ограничения autoplay браузера */ }
}
