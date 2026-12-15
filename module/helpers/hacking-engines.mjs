// module/helpers/hacking-engines.mjs
// Тонкий маршрутизатор L1 для 7 базовых + 11 расширенных движков мини-игр взлома Warhammer DBC.

import { pickOne } from "./hacking/rng.mjs";
import { generateExtendedHackPuzzle } from "./hacking-engines-ext.mjs";
import {
  generateMathPuzzle,
  generateWordlePuzzle,
  generateWordsPuzzle
} from "./hacking/core/math-words-wordle.mjs";
import { generateMatrixPuzzle, generateMazePuzzle } from "./hacking/core/matrix-maze.mjs";
import { generateLockpickPuzzle, generateSignalPuzzle } from "./hacking/core/signal-lockpick.mjs";

export { makeRng } from "./hacking/rng.mjs";
export { sanitizeHackCustom } from "./hacking/core/custom.mjs";
export { computeHackAssist, resolveSkillEffectiveTotal } from "./hacking/core/assist.mjs";
export {
  generateMathPuzzle,
  generateWordsPuzzle,
  evaluateWordleGuess,
  generateWordlePuzzle
} from "./hacking/core/math-words-wordle.mjs";
export {
  generateMatrixPuzzle,
  evaluateMatrixBuffer,
  createMatrixState,
  stepMatrixState,
  MAZE_N,
  MAZE_E,
  MAZE_S,
  MAZE_W,
  generateMazePuzzle,
  isMazePointBlocked,
  checkMazeSegmentCollision
} from "./hacking/core/matrix-maze.mjs";
export {
  PIPE_N,
  PIPE_E,
  PIPE_S,
  PIPE_W,
  rotatePipeMask,
  generateSignalPuzzle,
  shiftSignalColumn,
  rotateSignalCell,
  traceSignalFlow,
  generateLockpickPuzzle,
  evaluateLockpickTiming,
  evaluateSkyrimTurn
} from "./hacking/core/signal-lockpick.mjs";

/** Единая точка создания головоломки по ключу механики. */
export function generateHackPuzzle(gameKey, opts = {}) {
  const ext = generateExtendedHackPuzzle(gameKey, opts);
  if (ext) return ext;
  switch (gameKey) {
    case "math":     return generateMathPuzzle(opts);
    case "words":    return generateWordsPuzzle(opts);
    case "wordle":   return generateWordlePuzzle(opts);
    case "matrix":   return generateMatrixPuzzle(opts);
    case "maze":     return generateMazePuzzle(opts);
    case "signal":   return generateSignalPuzzle(opts);
    case "lockpick": return generateLockpickPuzzle(opts);
    default:         return generateMatrixPuzzle(opts);
  }
}

/** Выбор подходящей мини-игры для объекта при режиме `"auto"`. */
export function pickAutoHackGame({ context = "cogitator", preset = "", level = 5, rng = Math.random } = {}) {
  if (context === "door_mech") return "lockpick";
  if (context === "door_elec") return pickOne(rng, ["signal", "matrix", "math", "maze", "polarity", "pairs", "hardware", "wires"]);
  if (context === "vox") return pickOne(rng, ["tune", "signal", "words", "math", "pockets", "cipher"]);
  if (context === "scrapcode") return pickOne(rng, ["netmap", "litany", "maze", "matrix", "wordle", "shell", "cipher"]);
  if (context === "cyber_item") return pickOne(rng, ["matrix", "signal", "math", "maze", "pockets", "polarity", "netmap", "wires"]);
  if (preset === "mechanicus") return pickOne(rng, ["netmap", "hardware", "litany", "matrix", "signal", "shell", "wires"]);
  if (preset === "admin" || preset === "imperial" || preset === "medical") return pickOne(rng, ["wordle", "words", "math", "pairs", "shell", "cipher"]);
  if (preset === "heretic") return pickOne(rng, ["netmap", "litany", "maze", "wordle", "matrix", "cipher"]);
  if (preset === "ship" || preset === "military") return pickOne(rng, ["tune", "signal", "matrix", "pockets", "hardware", "wires"]);
  const lv = Number(level) || 5;
  return lv >= 7
    ? pickOne(rng, ["netmap", "shell", "litany", "matrix", "maze", "wordle", "signal", "polarity", "wires", "cipher"])
    : pickOne(rng, ["math", "words", "wordle", "signal", "matrix", "pairs", "pockets", "tune", "hardware", "wires", "cipher"]);
}
