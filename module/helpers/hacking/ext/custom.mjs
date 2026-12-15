// module/helpers/hacking/ext/custom.mjs
// Санитизация дополнительных полей custom для 11 расширенных механик взлома.

import { HACK_PAIRS_MEMORIZE_OPTIONS } from "../../../constants/hacking-extended.mjs";
import { optInt, optNonNeg } from "../rng.mjs";

/** Санитизация дополнительных полей custom для расширенных механик. */
export function sanitizeExtendedHackCustom(raw = {}) {
  const c = (raw && typeof raw === "object") ? raw : {};
  const cleanText = (v, max = 1400) => String(v ?? "").trim().slice(0, max);
  const cleanWord = (v) => String(v ?? "").trim().toUpperCase().replace(/[^А-ЯA-Z0-9Ё]/g, "").replace(/Ё/g, "Е").slice(0, 10);
  const netModeSet = new Set(["auto", "infiltrate", "duel"]);
  const pairModeSet = new Set(["memorize", "flip"]);
  const pairSetNames = new Set(["binary", "mechanicus", "runes"]);
  const dialModeSet = new Set(["drift", "manual"]);
  const driftSet = new Set(["low", "normal", "storm"]);
  const tuneModeSet = new Set(["sequential", "staged"]);
  const polPatSet = new Set(["cross", "diag", "line"]);
  const polGoalSet = new Set(["all", "zone"]);
  const shellModeSet = new Set(["hybrid", "typing"]);
  const shellStealthSet = new Set(["auto", "on", "off"]);
  const hwModeSet = new Set(["guided", "blind"]);
  const cipherAlphaSet = new Set(["auto", "morse", "aeldari", "ork", "mechanicus"]);

  const rawMem = optInt(c.pairsMemorizeSec, 2, 30);
  const pairsMemorizeSec = rawMem > 0
    ? HACK_PAIRS_MEMORIZE_OPTIONS.reduce((best, x) => Math.abs(x - rawMem) < Math.abs(best - rawMem) ? x : best, 10)
    : 0;

  return {
    netmapMode: netModeSet.has(String(c.netmapMode)) ? String(c.netmapMode) : "auto",
    netmapNodes: optInt(c.netmapNodes, 8, 22),
    netmapCandles: optInt(c.netmapCandles, 4, 30),
    netmapDaemons: optNonNeg(c.netmapDaemons, 0, 5),

    pocketsCount: optInt(c.pocketsCount, 6, 12),
    pocketsSeqLen: optInt(c.pocketsSeqLen, 3, 8),
    pocketsTtlSec: optInt(c.pocketsTtlSec, 2, 12),
    pocketsCustomSeq: cleanText(c.pocketsCustomSeq, 400),

    pairsMode: pairModeSet.has(String(c.pairsMode)) ? String(c.pairsMode) : "memorize",
    pairsMemorizeSec,
    pairsCount: optInt(c.pairsCount, 3, 10),
    pairsSymbolSet: pairSetNames.has(String(c.pairsSymbolSet)) ? String(c.pairsSymbolSet) : "binary",
    pairsCustomList: cleanText(c.pairsCustomList, 1000),

    dialsMode: dialModeSet.has(String(c.dialsMode)) ? String(c.dialsMode) : "drift",
    dialsLen: optInt(c.dialsLen, 4, 8),
    dialsCustomWord: cleanWord(c.dialsCustomWord),
    dialsCustomHint: cleanText(c.dialsCustomHint, 180),

    tuneMode: tuneModeSet.has(String(c.tuneMode)) ? String(c.tuneMode) : "sequential",
    tuneChannels: (Number(c.tuneChannels) === 2 || Number(c.tuneChannels) === 3) ? Number(c.tuneChannels) : 0,
    tuneHoldSec: optInt(c.tuneHoldSec, 3, 15),
    tuneDrift: driftSet.has(String(c.tuneDrift)) ? String(c.tuneDrift) : "normal",
    tuneCustomMessage: cleanText(c.tuneCustomMessage, 160),

    polaritySize: optInt(c.polaritySize, 3, 5),
    polarityPattern: polPatSet.has(String(c.polarityPattern)) ? String(c.polarityPattern) : "cross",
    polarityGoal: polGoalSet.has(String(c.polarityGoal)) ? String(c.polarityGoal) : "all",
    polaritySteps: optInt(c.polaritySteps, 2, 10),

    shellMode: shellModeSet.has(String(c.shellMode)) ? String(c.shellMode) : "hybrid",
    shellSteps: optInt(c.shellSteps, 2, 10),
    shellStealth: shellStealthSet.has(String(c.shellStealth)) ? String(c.shellStealth) : "auto",
    shellCustomScript: cleanText(c.shellCustomScript, 1600),

    hardwareMode: hwModeSet.has(String(c.hardwareMode)) ? String(c.hardwareMode) : "guided",
    hardwareStrict: c.hardwareStrict === true || c.hardwareStrict === "true",
    hardwareWires: optInt(c.hardwareWires, 3, 6),
    hardwareSwitches: optInt(c.hardwareSwitches, 3, 8),
    hardwareCandles: optInt(c.hardwareCandles, 3, 5),

    litanyCount: optInt(c.litanyCount, 1, 3),
    litanyDecoys: optNonNeg(c.litanyDecoys, 0, 4),
    litanyCustomList: cleanText(c.litanyCustomList, 1400),

    wiresSize: optInt(c.wiresSize, 5, 8),
    wiresCount: optInt(c.wiresCount, 3, 8),
    wiresFillAll: c.wiresFillAll === true || c.wiresFillAll === "true",

    cipherAlphabet: cipherAlphaSet.has(String(c.cipherAlphabet)) ? String(c.cipherAlphabet) : "auto",
    cipherMissingPct: optNonNeg(c.cipherMissingPct, 0, 50),
    cipherCustomText: cleanText(c.cipherCustomText, 80),
    cipherCustomHint: cleanText(c.cipherCustomHint, 160)
  };
}
