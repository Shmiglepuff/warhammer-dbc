// module/helpers/hacking/core/matrix-maze.mjs
// Базовые движки №4 (Матрица байтов / Breach Protocol) и №5 (Лабиринт с курсором).

import { HACK_MATRIX_ALPHABETS, HACK_MATRIX_BYTES } from "../../../constants/hacking-minigames.mjs";
import { clamp, makeRng, pickOne, randInt, shuffle } from "../rng.mjs";
import { applyTimeCustom, sanitizeHackCustom } from "./custom.mjs";

// ── 4. МАТРИЦА БАЙТОВ (Cyberpunk 2077 Breach Protocol) ───────────────────────

export function generateMatrixPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const size = c.matrixSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 7 ? 6 : lv <= 9 ? 7 : 8);
  const seqLen = clamp(c.matrixSeqLen || (lv <= 2 ? 3 : lv <= 5 ? 4 : lv <= 7 ? 5 : lv <= 9 ? 6 : 7), 2, Math.min(7, size + 1));
  const autoLead = lv <= 2 ? 0 : lv <= 5 ? 1 : 2;
  const freeSlack = lv <= 4 ? 1 : 0;
  const requestedBuf = c.matrixBuffer || (seqLen + autoLead + freeSlack + (assist?.extraBuffer || 0));
  const bufferSize = clamp(Math.max(seqLen, requestedBuf), seqLen, 10);
  const leadIn = clamp(Math.min(autoLead, bufferSize - seqLen), 0, 2);
  const alphaBank = HACK_MATRIX_ALPHABETS[c.matrixAlphabet] || HACK_MATRIX_BYTES;
  const alphabetCount = clamp(5 + lv, 6, alphaBank.length);
  const alphabet = alphaBank.slice(0, alphabetCount);

  const totalPathLen = seqLen + leadIn;
  let path = null;
  for (let attempt = 0; attempt < 40 && !path; attempt++) {
    const used = new Set();
    const curPath = [];
    let axis = "row";
    let fixedIdx = 0;
    let ok = true;
    for (let step = 0; step < totalPathLen; step++) {
      const options = [];
      for (let i = 0; i < size; i++) {
        const r = axis === "row" ? fixedIdx : i;
        const cl = axis === "row" ? i : fixedIdx;
        if (!used.has(`${r}:${cl}`)) options.push({ r, c: cl });
      }
      if (!options.length) { ok = false; break; }
      const pick = pickOne(rng, options);
      used.add(`${pick.r}:${pick.c}`);
      curPath.push(pick);
      fixedIdx = axis === "row" ? pick.c : pick.r;
      axis = axis === "row" ? "col" : "row";
    }
    if (ok) path = curPath;
  }

  const grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => pickOne(rng, alphabet))
  );
  const targetSeq = path.slice(leadIn).map(p => grid[p.r][p.c]);
  const seqPathKeys = new Set(path.slice(leadIn).map(p => `${p.r}:${p.c}`));
  const allPathKeys = new Set(path.map(p => `${p.r}:${p.c}`));

  if (leadIn >= 1 && alphabet.length > 2) {
    const firstByte = targetSeq[0];
    const altBytes = alphabet.filter(b => b !== firstByte);
    for (let cl = 0; cl < size; cl++) {
      if (!seqPathKeys.has(`0:${cl}`) && grid[0][cl] === firstByte) {
        grid[0][cl] = pickOne(rng, altBytes);
      }
    }
  }

  if (lv >= 7 && targetSeq.length >= 3 && alphabet.length > 3) {
    const decoyCount = lv >= 9 ? 3 : 2;
    const altNoThird = alphabet.filter(b => b !== targetSeq[2]);
    let planted = 0;
    for (let tries = 0; tries < 30 && planted < decoyCount; tries++) {
      const r1 = randInt(rng, 1, size - 1);
      const c1 = randInt(rng, 0, size - 1);
      if (allPathKeys.has(`${r1}:${c1}`)) continue;
      const r2 = randInt(rng, 0, size - 1);
      if (r2 === r1 || allPathKeys.has(`${r2}:${c1}`)) continue;
      grid[r1][c1] = targetSeq[0];
      grid[r2][c1] = targetSeq[1];
      for (let cl = 0; cl < size; cl++) {
        if (!allPathKeys.has(`${r2}:${cl}`) && grid[r2][cl] === targetSeq[2]) {
          grid[r2][cl] = pickOne(rng, altNoThird);
        }
      }
      planted++;
    }
  }

  const baseSec = lv <= 6 ? 46 : lv <= 8 ? 44 : lv === 9 ? 42 : 40;
  const timeSec = applyTimeCustom(Math.max(26, Math.round(baseSec * (assist?.timeMult || 1))), c);
  return {
    kind: "matrix",
    level: lv,
    size,
    alphabet: c.matrixAlphabet,
    grid,
    targetSeq,
    bufferSize,
    leadIn,
    solutionPath: path,
    timeSec
  };
}

/** Проверяет, содержится ли `target` как непрерывная подпоследовательность внутри `buffer`, и считает текущий прогресс. */
export function evaluateMatrixBuffer(buffer, targetSeq) {
  const bLen = buffer.length;
  const tLen = targetSeq.length;
  for (let i = 0; i <= bLen - tLen; i++) {
    let all = true;
    for (let j = 0; j < tLen; j++) {
      if (buffer[i + j] !== targetSeq[j]) { all = false; break; }
    }
    if (all) return { matched: true, prefixLen: tLen };
  }
  let best = 0;
  for (let k = Math.min(bLen, tLen - 1); k >= 1; k--) {
    let ok = true;
    for (let j = 0; j < k; j++) {
      if (buffer[bLen - k + j] !== targetSeq[j]) { ok = false; break; }
    }
    if (ok) { best = k; break; }
  }
  return { matched: false, prefixLen: best };
}

export function createMatrixState(puzzle) {
  return {
    axis: "row",
    activeIndex: 0,
    used: new Set(),
    buffer: [],
    moves: [],
    prefixLen: 0,
    status: "playing"
  };
}

export function stepMatrixState(puzzle, state, r, c) {
  if (state.status !== "playing") return { ok: false, reason: "finished" };
  if (state.axis === "row" && r !== state.activeIndex) return { ok: false, reason: "wrong-row" };
  if (state.axis === "col" && c !== state.activeIndex) return { ok: false, reason: "wrong-col" };
  const key = `${r}:${c}`;
  if (state.used.has(key)) return { ok: false, reason: "used" };

  const byte = puzzle.grid[r][c];
  const nextUsed = new Set(state.used);
  nextUsed.add(key);
  const nextBuffer = [...state.buffer, byte];
  const nextMoves = [...state.moves, { r, c, byte }];
  const nextAxis = state.axis === "row" ? "col" : "row";
  const nextIndex = state.axis === "row" ? c : r;

  const ev = evaluateMatrixBuffer(nextBuffer, puzzle.targetSeq);
  let status = "playing";
  if (ev.matched) {
    status = "won";
  } else if (nextBuffer.length >= puzzle.bufferSize) {
    status = "lost";
  } else {
    const remaining = puzzle.bufferSize - nextBuffer.length;
    const needed = puzzle.targetSeq.length - ev.prefixLen;
    let hasCell = false;
    for (let i = 0; i < puzzle.size; i++) {
      const nr = nextAxis === "row" ? nextIndex : i;
      const nc = nextAxis === "row" ? i : nextIndex;
      if (!nextUsed.has(`${nr}:${nc}`)) { hasCell = true; break; }
    }
    if (!hasCell || remaining < needed) status = "lost";
  }

  return {
    ok: true,
    state: {
      axis: nextAxis,
      activeIndex: nextIndex,
      used: nextUsed,
      buffer: nextBuffer,
      moves: nextMoves,
      prefixLen: ev.prefixLen,
      status
    }
  };
}

// ── 5. ЛАБИРИНТ С КУРСОРОМ («Канал Трассировки») ─────────────────────────────

export const MAZE_N = 1;
export const MAZE_E = 2;
export const MAZE_S = 4;
export const MAZE_W = 8;

const MAZE_DIRS = [
  { bit: MAZE_N, opp: MAZE_S, dr: -1, dc: 0 },
  { bit: MAZE_E, opp: MAZE_W, dr: 0, dc: 1 },
  { bit: MAZE_S, opp: MAZE_N, dr: 1, dc: 0 },
  { bit: MAZE_W, opp: MAZE_E, dr: 0, dc: -1 }
];

export function generateMazePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const dims = [
    [6, 4], [7, 5], [8, 5], [9, 6], [10, 6],
    [11, 7], [12, 8], [13, 8], [14, 9], [15, 10]
  ][lv - 1];
  const cols = c.mazeCols || dims[0];
  const rows = c.mazeRows || dims[1];

  const cells = Array.from({ length: rows }, () => Array(cols).fill(0));
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const stack = [{ r: 0, c: 0 }];
  visited[0][0] = true;

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const dirs = shuffle(rng, MAZE_DIRS);
    let moved = false;
    for (const d of dirs) {
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc]) {
        cells[cur.r][cur.c] |= d.bit;
        cells[nr][nc] |= d.opp;
        visited[nr][nc] = true;
        stack.push({ r: nr, c: nc });
        moved = true;
        break;
      }
    }
    if (!moved) stack.pop();
  }

  const parent = new Map();
  const q = [{ r: 0, c: 0 }];
  parent.set("0:0", null);
  while (q.length) {
    const cur = q.shift();
    if (cur.r === rows - 1 && cur.c === cols - 1) break;
    for (const d of MAZE_DIRS) {
      if (!(cells[cur.r][cur.c] & d.bit)) continue;
      const nr = cur.r + d.dr, nc = cur.c + d.dc;
      const k = `${nr}:${nc}`;
      if (!parent.has(k)) { parent.set(k, cur); q.push({ r: nr, c: nc }); }
    }
  }
  const solution = [];
  let ptr = { r: rows - 1, c: cols - 1 };
  while (ptr) {
    solution.unshift(ptr);
    ptr = parent.get(`${ptr.r}:${ptr.c}`) || null;
  }

  const width = 560;
  const height = 360;
  const pad = 12;
  const cellW = (width - pad * 2) / cols;
  const cellH = (height - pad * 2) / rows;
  const strictFactor = c.mazeStrictness === "wide" ? 0.78 : c.mazeStrictness === "tight" ? 1.24 : 1;
  const wallHalf = clamp(Math.min(cellW, cellH) * (0.11 + lv * 0.009) * strictFactor, 2.0, 7.2);
  const cursorRadius = clamp(Math.min(cellW, cellH) * 0.14 * strictFactor, 2.5, 6.8);
  const timeSec = applyTimeCustom(Math.max(20, Math.round((32 + lv * 3.5) * (assist?.timeMult || 1))), c);
  const shields = c.mazeShields >= 0 ? c.mazeShields : (assist?.mazeShield || 0);

  return {
    kind: "maze",
    level: lv,
    cols,
    rows,
    cells,
    solution,
    width,
    height,
    fog: Boolean(c.mazeFog),
    pad,
    cellW,
    cellH,
    wallHalf,
    cursorRadius,
    start: { r: 0, c: 0 },
    goal: { r: rows - 1, c: cols - 1 },
    shields,
    timeSec
  };
}

/** Точечный тест касания стенки лабиринта (и выхода за рамки поля). */
export function isMazePointBlocked(maze, x, y, radius = maze.cursorRadius) {
  const { pad, width, height, cols, rows, cellW, cellH, cells, wallHalf } = maze;
  const r = Math.max(1, Number(radius) || 2) + wallHalf;
  if (x - r < pad || x + r > width - pad || y - r < pad || y + r > height - pad) return true;

  const c = clamp(Math.floor((x - pad) / cellW), 0, cols - 1);
  const row = clamp(Math.floor((y - pad) / cellH), 0, rows - 1);
  const lx = x - (pad + c * cellW);
  const ly = y - (pad + row * cellH);
  const mask = cells[row][c];

  if (!(mask & MAZE_N) && ly < r) return true;
  if (!(mask & MAZE_S) && ly > cellH - r) return true;
  if (!(mask & MAZE_W) && lx < r) return true;
  if (!(mask & MAZE_E) && lx > cellW - r) return true;

  const corners = [
    [0, 0], [cellW, 0], [0, cellH], [cellW, cellH]
  ];
  for (const [cx, cy] of corners) {
    if (Math.hypot(lx - cx, ly - cy) < r * 0.92) return true;
  }
  return false;
}

/** Непрерывный хит-тест отрезка перемещения курсора (не позволяет «перепрыгнуть» стену). */
export function checkMazeSegmentCollision(maze, x0, y0, x1, y1, radius = maze.cursorRadius) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(1.5, (maze.wallHalf || 3) * 0.6);
  const n = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    if (isMazePointBlocked(maze, px, py, radius)) return { hit: true, x: px, y: py };
  }
  return { hit: false };
}
