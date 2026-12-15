// module/helpers/hacking/rng.mjs
// Общие чистые утилиты генерации, перетасовки и расчёта таймера для всех 18 движков взлома.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const optInt = (v, lo, hi) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? clamp(n, lo, hi) : 0;
};

export const optNonNeg = (v, lo, hi) => {
  if (v === "" || v === null || v === undefined) return -1;
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= 0 ? clamp(n, lo, hi) : -1;
};

export const optFloat = (v, lo, hi) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? clamp(n, lo, hi) : 0;
};

/** Простой детерминированный PRNG (mulberry32) при передаче seed, иначе Math.random. */
export function makeRng(seed = null) {
  if (seed === null || seed === undefined) return Math.random;
  let t = (Number(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

export const pickOne = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function shuffle(rng, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function applyTime(autoSec, custom, minSec = 15) {
  if (custom?.noTimer) return 0;
  const explicit = Number(custom?.timeSec || custom?.timeLimit || 0);
  if (explicit > 0) return clamp(Math.round(explicit), 10, 600);
  const scale = Number(custom?.timeScale) > 0 ? Number(custom.timeScale) : 1;
  return clamp(Math.round(autoSec * scale), minSec, 600);
}
