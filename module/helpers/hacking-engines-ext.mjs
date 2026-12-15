// module/helpers/hacking-engines-ext.mjs
// Тонкий маршрутизатор L1 для 11 расширенных мини-игр взлома и пробуждения когитаторов Warhammer DBC.

import { generateCipherPuzzle, generateWiresPuzzle } from "./hacking-engines-extra.mjs";
import { generateNetmapPuzzle } from "./hacking/ext/netmap.mjs";
import { generatePairsPuzzle, generatePocketsPuzzle } from "./hacking/ext/pockets-pairs.mjs";
import { generateDialsPuzzle, generateTunePuzzle } from "./hacking/ext/dials-tune.mjs";
import { generatePolarityPuzzle } from "./hacking/ext/polarity.mjs";
import { generateShellPuzzle } from "./hacking/ext/shell.mjs";
import { generateHardwarePuzzle, generateLitanyPuzzle } from "./hacking/ext/hardware-litany.mjs";

export { sanitizeExtendedHackCustom } from "./hacking/ext/custom.mjs";
export {
  generateNetmapPuzzle,
  createNetmapState,
  getNetmapNeighbors,
  canCaptureNetmapNode,
  stepNetmapCapture,
  stepNetmapIceTurn
} from "./hacking/ext/netmap.mjs";
export {
  generatePocketsPuzzle,
  createPocketsState,
  tickPocketsState,
  clickPocketCell,
  generatePairsPuzzle
} from "./hacking/ext/pockets-pairs.mjs";
export {
  generateDialsPuzzle,
  evaluateDialStop,
  generateTunePuzzle,
  computeTuneState,
  computeTuneTarget,
  evaluateTuneMatch
} from "./hacking/ext/dials-tune.mjs";
export {
  polarityAffectedCells,
  applyPolarityClick,
  isPolaritySolved,
  getPolarityHint,
  generatePolarityPuzzle
} from "./hacking/ext/polarity.mjs";
export { generateShellPuzzle, evaluateShellInput } from "./hacking/ext/shell.mjs";
export {
  generateHardwarePuzzle,
  checkHardwareStepAllowed,
  generateLitanyPuzzle,
  evaluateLitanySubmission
} from "./hacking/ext/hardware-litany.mjs";

/** Единый генератор для всех 11 расширенных механик. */
export function generateExtendedHackPuzzle(gameKey, opts = {}) {
  switch (gameKey) {
    case "netmap":   return generateNetmapPuzzle(opts);
    case "pockets":  return generatePocketsPuzzle(opts);
    case "pairs":    return generatePairsPuzzle(opts);
    case "dials":    return generateDialsPuzzle(opts);
    case "tune":     return generateTunePuzzle(opts);
    case "polarity": return generatePolarityPuzzle(opts);
    case "shell":    return generateShellPuzzle(opts);
    case "hardware": return generateHardwarePuzzle(opts);
    case "litany":   return generateLitanyPuzzle(opts);
    case "wires":    return generateWiresPuzzle(opts);
    case "cipher":   return generateCipherPuzzle(opts);
    default:         return null;
  }
}
