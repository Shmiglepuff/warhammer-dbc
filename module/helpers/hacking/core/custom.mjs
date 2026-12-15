// module/helpers/hacking/core/custom.mjs
// Санитизация и нормализация объекта тонкой настройки мини-игр взлома.

import { applyTime, optFloat, optInt, optNonNeg } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "../ext/custom.mjs";

/** Санитизировать и нормализовать объект тонкой настройки мини-игры. */
export function sanitizeHackCustom(raw = {}) {
  const c = (raw && typeof raw === "object") ? raw : {};
  const opsSet = new Set(["auto", "addsub", "mul", "all", "twostep"]);
  const strictSet = new Set(["wide", "normal", "tight"]);
  const lpModeSet = new Set(["both", "timing", "skyrim"]);
  const alphaSet = new Set(["hex", "bin", "runes"]);
  const swSet = new Set(["off", "light", "normal", "strong"]);
  const cleanText = (v, max = 900) => String(v ?? "").trim().slice(0, max);
  const cleanWord = (v) => String(v ?? "").trim().toUpperCase().replace(/[^А-ЯA-Z0-9Ё]/g, "").replace(/Ё/g, "Е").slice(0, 10);
  const rawSeed = (c.seed === "" || c.seed === null || c.seed === undefined) ? null : Math.trunc(Number(c.seed));
  return {
    timeSec: optInt(c.timeSec, 10, 600),
    noTimer: Boolean(c.noTimer),
    timeScale: optFloat(c.timeScale, 0.5, 2.5) || 1,
    maxMistakes: optInt(c.maxMistakes, 1, 12),
    hints: optNonNeg(c.hints, 0, 5),
    hybrid: c.hybrid !== false && c.skillWeight !== "off",
    skillWeight: swSet.has(String(c.skillWeight)) ? String(c.skillWeight) : (c.hybrid === false ? "off" : "normal"),
    seed: Number.isFinite(rawSeed) && rawSeed > 0 ? rawSeed : null,
    mathCount: optInt(c.mathCount, 1, 20),
    mathOps: opsSet.has(String(c.mathOps)) ? String(c.mathOps) : "auto",
    mathCustomItems: cleanText(c.mathCustomItems, 900),
    wordsCols: (Number(c.wordsCols) === 2 || Number(c.wordsCols) === 3) ? Number(c.wordsCols) : 0,
    wordsCount: optInt(c.wordsCount, 2, 10),
    wordsCustomList: cleanText(c.wordsCustomList, 900),
    wordleLen: optInt(c.wordleLen, 4, 10),
    wordleCandidates: optInt(c.wordleCandidates, 4, 24),
    wordleDecoys: optNonNeg(c.wordleDecoys, 0, 8),
    wordleCustomPassword: cleanWord(c.wordleCustomPassword),
    wordleCustomPool: cleanText(c.wordleCustomPool, 900),
    matrixSize: optInt(c.matrixSize, 4, 8),
    matrixSeqLen: optInt(c.matrixSeqLen, 2, 7),
    matrixBuffer: optInt(c.matrixBuffer, 3, 10),
    matrixAlphabet: alphaSet.has(String(c.matrixAlphabet)) ? String(c.matrixAlphabet) : "hex",
    mazeCols: optInt(c.mazeCols, 5, 15),
    mazeRows: optInt(c.mazeRows, 4, 10),
    mazeShields: optNonNeg(c.mazeShields, 0, 3),
    mazeStrictness: strictSet.has(String(c.mazeStrictness)) ? String(c.mazeStrictness) : "normal",
    mazeFog: Boolean(c.mazeFog),
    signalSize: optInt(c.signalSize, 4, 8),
    signalEditableCols: optInt(c.signalEditableCols, 2, 8),
    signalRelays: optNonNeg(c.signalRelays, 0, 6),
    lockpickMode: lpModeSet.has(String(c.lockpickMode)) ? String(c.lockpickMode) : "both",
    lockpickPins: optInt(c.lockpickPins, 1, 7),
    lockpickZoneScale: optFloat(c.lockpickZoneScale, 0.5, 1.8),
    lockpickSpeedScale: optFloat(c.lockpickSpeedScale, 0.5, 1.8),
    lockpickPicks: optInt(c.lockpickPicks, 1, 10),
    lockpickReverse: Boolean(c.lockpickReverse),
    ...sanitizeExtendedHackCustom(c)
  };
}

export function applyTimeCustom(autoSec, custom) {
  const c = sanitizeHackCustom(custom);
  return applyTime(autoSec, c, 12);
}
