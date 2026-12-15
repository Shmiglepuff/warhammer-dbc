// module/helpers/hacking/core/signal-lockpick.mjs
// Базовые движки №6 (Маршрут сигнала / Pipeline) и №7 (Механические замки / Отмычки и тайминг).

import { clamp, makeRng, pickOne, randInt, shuffle } from "../rng.mjs";
import { applyTimeCustom, sanitizeHackCustom } from "./custom.mjs";

// ── 6. МАРШРУТ СИГНАЛА (Helldivers 2 Pipeline) ───────────────────────────────

export const PIPE_N = 1;
export const PIPE_E = 2;
export const PIPE_S = 4;
export const PIPE_W = 8;

const PIPE_DIRS = [
  { bit: PIPE_N, opp: PIPE_S, dr: -1, dc: 0 },
  { bit: PIPE_E, opp: PIPE_W, dr: 0, dc: 1 },
  { bit: PIPE_S, opp: PIPE_N, dr: 1, dc: 0 },
  { bit: PIPE_W, opp: PIPE_E, dr: 0, dc: -1 }
];

export function rotatePipeMask(mask, times = 1) {
  let m = mask & 15;
  const k = ((times % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    let next = 0;
    if (m & PIPE_N) next |= PIPE_E;
    if (m & PIPE_E) next |= PIPE_S;
    if (m & PIPE_S) next |= PIPE_W;
    if (m & PIPE_W) next |= PIPE_N;
    m = next;
  }
  return m;
}

const DECOY_PIPES = [
  PIPE_E | PIPE_W,
  PIPE_N | PIPE_S,
  PIPE_N | PIPE_E,
  PIPE_E | PIPE_S,
  PIPE_S | PIPE_W,
  PIPE_W | PIPE_N,
  PIPE_N | PIPE_E | PIPE_S,
  PIPE_E | PIPE_S | PIPE_W,
  PIPE_N | PIPE_E | PIPE_S | PIPE_W
];

const TRAP_DECOY_PIPES = [
  PIPE_N | PIPE_W,
  PIPE_S | PIPE_W,
  PIPE_N | PIPE_E | PIPE_W,
  PIPE_E | PIPE_S | PIPE_W,
  PIPE_N | PIPE_S | PIPE_W,
  PIPE_N | PIPE_E,
  PIPE_E | PIPE_S,
  PIPE_N | PIPE_E | PIPE_S
];

export function generateSignalPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const dim = c.signalSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 7 ? 6 : lv === 8 ? 7 : 8);
  const cols = dim;
  const rows = dim;

  const entryRow = randInt(rng, 0, rows - 1);
  let curRow = entryRow;
  const path = [{ r: curRow, c: 0 }];
  let flatStreak = 0;
  for (let col = 0; col < cols - 1; col++) {
    const maxShift = lv <= 2 ? 1 : lv <= 5 ? Math.min(2, rows - 1) : lv <= 8 ? Math.min(3, rows - 1) : Math.min(4, rows - 1);
    const shiftProb = lv >= 7 ? 0.88 : (0.48 + lv * 0.05);
    let wantShift = rng() < shiftProb ? randInt(rng, -maxShift, maxShift) : 0;
    if (lv >= 7 && (wantShift === 0 && flatStreak >= 1)) {
      const canUp = curRow >= 2;
      const canDown = rows - 1 - curRow >= 2;
      const dir = (canUp && canDown) ? (rng() < 0.5 ? -1 : 1) : (canUp ? -1 : 1);
      wantShift = dir * randInt(rng, 1, Math.min(maxShift, dir < 0 ? curRow : rows - 1 - curRow));
    }
    const targetRow = clamp(curRow + wantShift, 0, rows - 1);
    flatStreak = targetRow === curRow ? flatStreak + 1 : 0;
    while (curRow !== targetRow) {
      curRow += targetRow > curRow ? 1 : -1;
      path.push({ r: curRow, c: col });
    }
    path.push({ r: curRow, c: col + 1 });
  }
  const exitRow = curRow;

  const solvedMasks = Array.from({ length: rows }, () => Array(cols).fill(0));
  const pathSet = new Set();
  for (let i = 0; i < path.length; i++) {
    const cur = path[i];
    pathSet.add(`${cur.r}:${cur.c}`);
    const prev = i > 0 ? path[i - 1] : null;
    const next = i < path.length - 1 ? path[i + 1] : null;
    let mask = 0;
    if (!prev) mask |= PIPE_W;
    else {
      if (prev.r < cur.r) mask |= PIPE_N;
      else if (prev.r > cur.r) mask |= PIPE_S;
      else if (prev.c < cur.c) mask |= PIPE_W;
      else if (prev.c > cur.c) mask |= PIPE_E;
    }
    if (!next) mask |= PIPE_E;
    else {
      if (next.r < cur.r) mask |= PIPE_N;
      else if (next.r > cur.r) mask |= PIPE_S;
      else if (next.c < cur.c) mask |= PIPE_W;
      else if (next.c > cur.c) mask |= PIPE_E;
    }
    solvedMasks[cur.r][cur.c] = mask;
  }

  const fillProb = lv >= 6 ? Math.min(0.93, 0.68 + (lv - 5) * 0.05) : (0.52 + lv * 0.03);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      if (solvedMasks[r][col] !== 0) continue;
      if (rng() < fillProb) {
        solvedMasks[r][col] = lv >= 7 && rng() < 0.7 ? pickOne(rng, TRAP_DECOY_PIPES) : pickOne(rng, DECOY_PIPES);
      }
    }
  }

  const autoActive = lv >= 8 ? cols : Math.min(cols, 1 + Math.ceil(lv * 0.72));
  const activeCount = clamp(c.signalEditableCols || autoActive, 2, cols);
  const editableCols = shuffle(rng, Array.from({ length: cols }, (_, i) => i)).slice(0, activeCount).sort((a, b) => a - b);
  const editableSet = new Set(editableCols);

  const grid = solvedMasks.map(row => [...row]);
  const colShifts = Array(cols).fill(0);
  const targetShifts = Array(cols).fill(0);

  for (const colIdx of editableCols) {
    const shift = randInt(rng, 1, rows - 1);
    colShifts[colIdx] = shift;
    const origCol = Array.from({ length: rows }, (_, r) => solvedMasks[r][colIdx]);
    for (let r = 0; r < rows; r++) {
      grid[(r + shift) % rows][colIdx] = origCol[r];
    }
  }

  const rotatableCells = new Set();
  const autoRelays = lv <= 5 ? 0 : lv === 6 ? 1 : lv === 7 ? 2 : lv === 8 ? 3 : lv === 9 ? 4 : 5;
  const rotTarget = c.signalRelays >= 0 ? c.signalRelays : autoRelays;
  if (rotTarget > 0) {
    const candidates = shuffle(rng, path.filter(p => editableSet.has(p.c) && solvedMasks[p.r][p.c] !== (PIPE_N | PIPE_E | PIPE_S | PIPE_W)));
    for (const p of candidates.slice(0, rotTarget)) {
      const shiftedR = (p.r + colShifts[p.c]) % rows;
      const curM = grid[shiftedR][p.c];
      const rot = rotatePipeMask(curM, randInt(rng, 1, 3));
      if (rot !== curM) {
        grid[shiftedR][p.c] = rot;
        rotatableCells.add(`${shiftedR}:${p.c}`);
      }
    }
  }

  if (c.signalRelays < 0 && lv >= 7) {
    const decoyRelays = lv === 7 ? 1 : lv === 8 ? 2 : lv === 9 ? 3 : 4;
    const decoyCands = [];
    for (let r = 0; r < rows; r++) {
      for (const colIdx of editableCols) {
        if (pathSet.has(`${r}:${colIdx}`)) continue;
        const m = solvedMasks[r][colIdx];
        if (!m || m === (PIPE_N | PIPE_E | PIPE_S | PIPE_W)) continue;
        decoyCands.push({ r, c: colIdx });
      }
    }
    for (const d of shuffle(rng, decoyCands).slice(0, decoyRelays)) {
      const shiftedR = (d.r + colShifts[d.c]) % rows;
      const curM = grid[shiftedR][d.c];
      const rot = rotatePipeMask(curM, randInt(rng, 1, 3));
      if (rot !== curM) {
        grid[shiftedR][d.c] = rot;
        rotatableCells.add(`${shiftedR}:${d.c}`);
      }
    }
  }

  let guardTries = 0;
  while (traceSignalFlow({ rows, cols, entryRow, exitRow, grid }).reachedExit && guardTries < 12) {
    guardTries++;
    const colIdx = editableCols[guardTries % editableCols.length];
    const origCol = Array.from({ length: rows }, (_, r) => grid[r][colIdx]);
    for (let r = 0; r < rows; r++) grid[(r + 1) % rows][colIdx] = origCol[r];
    colShifts[colIdx] = (colShifts[colIdx] + 1) % rows;
    if (rotatableCells.size) {
      const nextRot = new Set([...rotatableCells].filter(k => Number(k.split(":")[1]) !== colIdx));
      for (const k of rotatableCells) {
        const [rr, cc] = k.split(":").map(Number);
        if (cc === colIdx) nextRot.add(`${(rr + 1) % rows}:${colIdx}`);
      }
      rotatableCells.clear();
      for (const k of nextRot) rotatableCells.add(k);
    }
  }

  let minMoves = 0;
  for (const colIdx of editableCols) {
    const sh = colShifts[colIdx] % rows;
    minMoves += Math.min(sh, (rows - sh) % rows);
  }
  for (const p of path) {
    const sr = (p.r + colShifts[p.c]) % rows;
    if (!rotatableCells.has(`${sr}:${p.c}`)) continue;
    let cur = grid[sr][p.c];
    for (let k = 1; k <= 3; k++) {
      cur = rotatePipeMask(cur, 1);
      if (cur === solvedMasks[p.r][p.c]) { minMoves += k; break; }
    }
  }
  const moveSlack = lv === 7 ? 14 : lv === 8 ? 10 : lv === 9 ? 7 : 5;
  const maxMoves = lv >= 7 ? Math.max(minMoves + 3, minMoves + moveSlack + (assist?.extraAttempts || 0) * 3) : 0;

  const baseSec = lv <= 2 ? 48 : lv <= 4 ? 50 : lv <= 6 ? 48 : lv <= 8 ? 44 : lv === 9 ? 40 : 38;
  const timeSec = applyTimeCustom(Math.max(24, Math.round(baseSec * (assist?.timeMult || 1))), c);
  return {
    kind: "signal",
    level: lv,
    cols,
    rows,
    entryRow,
    exitRow,
    grid,
    editableCols,
    colShifts,
    targetShifts,
    rotatableCells: [...rotatableCells],
    solvedMasks,
    minMoves,
    maxMoves,
    timeSec
  };
}

/** Сдвигает все ячейки в колонке `col` вверх (`delta = -1`) или вниз (`delta = +1`). */
export function shiftSignalColumn(puzzle, col, delta) {
  if (!puzzle.editableCols.includes(col)) return puzzle;
  const { rows } = puzzle;
  const d = ((delta % rows) + rows) % rows;
  const nextGrid = puzzle.grid.map(r => [...r]);
  const prevCol = Array.from({ length: rows }, (_, r) => puzzle.grid[r][col]);
  const prevRot = new Set(puzzle.rotatableCells || []);
  const nextRot = new Set([...prevRot].filter(k => Number(k.split(":")[1]) !== col));
  for (let r = 0; r < rows; r++) {
    const nr = (r + d) % rows;
    nextGrid[nr][col] = prevCol[r];
    if (prevRot.has(`${r}:${col}`)) nextRot.add(`${nr}:${col}`);
  }
  const nextShifts = [...puzzle.colShifts];
  nextShifts[col] = (nextShifts[col] + d) % rows;
  return { ...puzzle, grid: nextGrid, colShifts: nextShifts, rotatableCells: [...nextRot] };
}

/** Поворачивает сегмент реле в ячейке `(r, c)` на 90° по часовой стрелке. */
export function rotateSignalCell(puzzle, r, c) {
  const nextGrid = puzzle.grid.map(row => [...row]);
  nextGrid[r][c] = rotatePipeMask(nextGrid[r][c], 1);
  return { ...puzzle, grid: nextGrid };
}

/** Трассировка энергии от входа A (слева) к выходу B (справа) по текущему состоянию сетки. */
export function traceSignalFlow(puzzle) {
  const { rows, cols, entryRow, exitRow, grid } = puzzle;
  const powered = new Set();
  const q = [];
  if (grid[entryRow]?.[0] & PIPE_W) {
    powered.add(`${entryRow}:0`);
    q.push({ r: entryRow, c: 0 });
  }
  let maxCol = -1;
  while (q.length) {
    const { r, c } = q.shift();
    if (c > maxCol) maxCol = c;
    const m = grid[r][c];
    for (const d of PIPE_DIRS) {
      if (!(m & d.bit)) continue;
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nm = grid[nr][nc];
      if (!(nm & d.opp)) continue;
      const k = `${nr}:${nc}`;
      if (!powered.has(k)) {
        powered.add(k);
        q.push({ r: nr, c: nc });
      }
    }
  }
  const reachedExit = powered.has(`${exitRow}:${cols - 1}`) && Boolean(grid[exitRow][cols - 1] & PIPE_E);
  return { powered, reachedExit, maxCol };
}

// ── 7. МЕХАНИЧЕСКИЕ ЗАМКИ / ОТМЫЧКИ И ТАЙМИНГ ────────────────────────────────

export function generateLockpickPuzzle({ level = 5, assist = null, seed = null, subMode = "timing", custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const zoneScale = (assist?.zoneScale || 1) * (c.lockpickZoneScale || 1);
  const speedScale = c.lockpickSpeedScale || 1;
  const pinsCount = c.lockpickPins || (lv <= 1 ? 2 : lv <= 3 ? 3 : lv <= 6 ? 4 : lv <= 8 ? 5 : 6);
  const skyrimPins = c.lockpickPins ? clamp(Math.ceil(c.lockpickPins / 2), 1, 4) : (lv <= 3 ? 1 : lv <= 7 ? 2 : 3);

  const baseHalfDeg = clamp(32 - lv * 2.1, 11, 32);
  const sweetHalfDeg = clamp(Math.round(baseHalfDeg * zoneScale), 7, 48);
  const baseSpeed = (105 + lv * 20) * speedScale;

  const pins = Array.from({ length: pinsCount }, (_, i) => ({
    idx: i,
    targetDeg: randInt(rng, 25, 335),
    halfDeg: clamp(sweetHalfDeg - Math.floor(i * 0.8), 7, 48),
    speedDegPerSec: Math.round(baseSpeed * (1 + i * 0.08)),
    dir: ((lv >= 5 || c.lockpickReverse) && i % 2 === 1) ? -1 : 1,
    locked: false
  }));

  const skyrimSweetTolerance = clamp(Math.round((22 - lv * 1.45) * zoneScale), 5, 30);
  const skyrimTumblers = Array.from({ length: skyrimPins }, (_, i) => ({
    idx: i,
    sweetAngle: randInt(rng, 18, 162),
    tolerance: skyrimSweetTolerance,
    unlocked: false
  }));

  const picksMax = c.lockpickPicks || c.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 4)) + (assist?.extraAttempts || 0), 2, 7);
  const timeSec = applyTimeCustom(Math.max(25, Math.round((35 + pinsCount * 8) * (assist?.timeMult || 1))), c);
  const effectiveSub = c.lockpickMode === "skyrim"
    ? "skyrim"
    : c.lockpickMode === "timing"
    ? "timing"
    : (subMode === "skyrim" ? "skyrim" : "timing");

  return {
    kind: "lockpick",
    subMode: effectiveSub,
    lockMode: c.lockpickMode,
    level: lv,
    pinsCount,
    pins,
    skyrimTumblers,
    picksMax,
    timeSec
  };
}

/** Оценка попадания иглы в зону штифта (с учётом круговой разницы 0°/360°). */
export function evaluateLockpickTiming(angleDeg, targetDeg, halfDeg) {
  const norm = (a) => ((a % 360) + 360) % 360;
  const rawDiff = Math.abs(norm(angleDeg) - norm(targetDeg));
  const diff = Math.min(rawDiff, 360 - rawDiff);
  if (diff <= halfDeg * 0.35) return { hit: true, perfect: true, diff };
  if (diff <= halfDeg) return { hit: true, perfect: false, diff };
  return { hit: false, perfect: false, diff };
}

/** Оценка максимального угла поворота цилиндра (0°..90°) в режиме «Скважина (Skyrim)». */
export function evaluateSkyrimTurn(pickAngle, sweetAngle, tolerance) {
  const dist = Math.abs(Number(pickAngle) - Number(sweetAngle));
  if (dist <= tolerance) return { unlocked: true, maxTurnDeg: 90, closeness: 1 };
  const falloff = clamp(1 - (dist - tolerance) / 70, 0, 0.92);
  const maxTurnDeg = Math.round(8 + falloff * 74);
  return { unlocked: false, maxTurnDeg, closeness: falloff };
}
