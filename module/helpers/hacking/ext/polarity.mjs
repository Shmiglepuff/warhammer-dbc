// module/helpers/hacking/ext/polarity.mjs
// Движок №13: Контур полярностей (+/- Lights Out, 100% решаемый).

import { applyTime, clamp, makeRng, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

export function polarityAffectedCells(size, r, c, pattern = "cross") {
  const out = [[r, c]];
  const push = (rr, cc) => { if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push([rr, cc]); };
  if (pattern === "diag") {
    push(r - 1, c - 1); push(r - 1, c + 1); push(r + 1, c - 1); push(r + 1, c + 1);
  } else if (pattern === "line") {
    for (let i = 0; i < size; i++) {
      if (i !== c) out.push([r, i]);
      if (i !== r) out.push([i, c]);
    }
  } else {
    push(r - 1, c); push(r + 1, c); push(r, c - 1); push(r, c + 1);
  }
  return out;
}

export function applyPolarityClick(grid, r, c, pattern = "cross") {
  const size = grid.length;
  const next = grid.map(row => [...row]);
  for (const [rr, cc] of polarityAffectedCells(size, r, c, pattern)) {
    next[rr][cc] = next[rr][cc] > 0 ? -1 : 1;
  }
  return next;
}

export function isPolaritySolved(puzzle, grid) {
  const size = puzzle.size;
  if (puzzle.goal === "zone" && Array.isArray(puzzle.zoneCells) && puzzle.zoneCells.length) {
    return puzzle.zoneCells.every(([r, c]) => grid[r]?.[c] > 0);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] <= 0) return false;
    }
  }
  return true;
}

export function getPolarityHint(puzzle, toggledSet) {
  const sol = new Set(puzzle.solutionClicks.map(([r, c]) => `${r}:${c}`));
  for (const k of sol) {
    if (!toggledSet.has(k)) {
      const [r, c] = k.split(":").map(Number);
      return { r, c };
    }
  }
  for (const k of toggledSet) {
    if (!sol.has(k)) {
      const [r, c] = k.split(":").map(Number);
      return { r, c };
    }
  }
  return null;
}

export function generatePolarityPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const size = ext.polaritySize || (lv <= 3 ? 3 : lv <= 7 ? 4 : 5);
  const pattern = ext.polarityPattern || "cross";
  const goal = ext.polarityGoal || (lv >= 5 && lv % 2 === 1 ? "zone" : "all");

  // Если цель — «zone», выделяем осмысленный центральный контур (ядро или крест)
  const zoneCells = [];
  if (goal === "zone") {
    const mid = Math.floor(size / 2);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (size === 3 ? (r === mid || c === mid) : (r >= 1 && r <= size - 2 && c >= 1 && c <= size - 2) || (r === 0 && c === 0) || (r === size - 1 && c === size - 1)) {
          zoneCells.push([r, c]);
        }
      }
    }
  }

  const allCoords = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) allCoords.push([r, c]);
  const wantSteps = clamp(ext.polaritySteps || (2 + Math.floor(lv * 0.7)), 2, Math.min(10, allCoords.length - 1));

  let grid = Array.from({ length: size }, () => Array(size).fill(1));
  const picked = shuffle(rng, allCoords).slice(0, wantSteps);
  const solutionClicks = [];
  for (const [r, c] of picked) {
    grid = applyPolarityClick(grid, r, c, pattern);
    solutionClicks.push([r, c]);
  }
  // Гарантируем, что поле не решено на старте (особенно для goal='zone')
  const tmpPuzzle = { size, goal, zoneCells };
  if (isPolaritySolved(tmpPuzzle, grid)) {
    const extra = (zoneCells.length ? zoneCells[0] : [0, 0]);
    const k = `${extra[0]}:${extra[1]}`;
    const exIdx = solutionClicks.findIndex(([r, c]) => `${r}:${c}` === k);
    grid = applyPolarityClick(grid, extra[0], extra[1], pattern);
    if (exIdx >= 0) solutionClicks.splice(exIdx, 1);
    else solutionClicks.push(extra);
  }

  const maxMoves = custom?.maxMistakes
    ? solutionClicks.length + custom.maxMistakes * 2
    : solutionClicks.length + clamp(Math.max(4, 10 - Math.floor(lv * 0.6)) + (assist?.extraAttempts || 0) * 2, 3, 14);
  const timeSec = applyTime(Math.round((34 + solutionClicks.length * 8 + size * 4) * (assist?.timeMult || 1)), custom);

  return {
    kind: "polarity",
    level: lv,
    size,
    pattern,
    goal,
    zoneCells,
    initialGrid: grid,
    solutionClicks,
    minMoves: solutionClicks.length,
    maxMoves,
    timeSec
  };
}
