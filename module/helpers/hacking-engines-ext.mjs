// module/helpers/hacking-engines-ext.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистые движки (генераторы + валидаторы) для 9 расширенных мини-игр взлома
//  и пробуждения когитаторов Warhammer DBC. 100% Node-тестируемый слой L1.
// ═════════════════════════════════════════════════════════════════════════════

import {
  HACK_DIAL_WORDS,
  HACK_LITANIES,
  HACK_LITANY_DECOYS,
  HACK_NETMAP_NAMES,
  HACK_PAIRS_MEMORIZE_OPTIONS,
  HACK_PAIR_SETS,
  HACK_POCKET_TOKENS,
  HACK_SHELL_CATALOG,
  HACK_TUNE_MESSAGES,
  HACK_WIRE_COLORS
} from "../constants/hacking-extended.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const optInt = (v, lo, hi) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? clamp(n, lo, hi) : 0;
};
const optNonNeg = (v, lo, hi) => {
  if (v === "" || v === null || v === undefined) return -1;
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= 0 ? clamp(n, lo, hi) : -1;
};

function makeRng(seed = null) {
  if (seed === null || seed === undefined) return Math.random;
  let t = (Number(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const pickOne = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function applyTime(autoSec, custom) {
  if (custom?.noTimer) return 0;
  if (custom?.timeSec > 0) return custom.timeSec;
  const scale = Number(custom?.timeScale) > 0 ? Number(custom.timeScale) : 1;
  return clamp(Math.round(autoSec * scale), 15, 600);
}

/** Санитизация дополнительных полей custom для 9 расширенных механик. */
export function sanitizeExtendedHackCustom(raw = {}) {
  const c = (raw && typeof raw === "object") ? raw : {};
  const cleanText = (v, max = 1400) => String(v ?? "").trim().slice(0, max);
  const cleanWord = (v) => String(v ?? "").trim().toUpperCase().replace(/[^А-ЯA-Z0-9Ё]/g, "").replace(/Ё/g, "Е").slice(0, 10);
  const netModeSet = new Set(["auto", "infiltrate", "duel"]);
  const pairModeSet = new Set(["memorize", "flip"]);
  const pairSetNames = new Set(["binary", "mechanicus", "runes"]);
  const dialModeSet = new Set(["drift", "manual"]);
  const driftSet = new Set(["low", "normal", "storm"]);
  const polPatSet = new Set(["cross", "diag", "line"]);
  const polGoalSet = new Set(["all", "zone"]);
  const shellModeSet = new Set(["hybrid", "typing"]);

  const rawMem = optInt(c.pairsMemorizeSec, 2, 30);
  const pairsMemorizeSec = rawMem > 0
    ? HACK_PAIRS_MEMORIZE_OPTIONS.reduce((best, x) => Math.abs(x - rawMem) < Math.abs(best - rawMem) ? x : best, 10)
    : 0;

  return {
    netmapMode: netModeSet.has(String(c.netmapMode)) ? String(c.netmapMode) : "auto",
    netmapNodes: optInt(c.netmapNodes, 8, 18),
    netmapCandles: optInt(c.netmapCandles, 4, 24),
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

    tuneChannels: (Number(c.tuneChannels) === 2 || Number(c.tuneChannels) === 3) ? Number(c.tuneChannels) : 0,
    tuneHoldSec: optInt(c.tuneHoldSec, 3, 15),
    tuneDrift: driftSet.has(String(c.tuneDrift)) ? String(c.tuneDrift) : "normal",
    tuneCustomMessage: cleanText(c.tuneCustomMessage, 160),

    polaritySize: optInt(c.polaritySize, 3, 5),
    polarityPattern: polPatSet.has(String(c.polarityPattern)) ? String(c.polarityPattern) : "cross",
    polarityGoal: polGoalSet.has(String(c.polarityGoal)) ? String(c.polarityGoal) : "all",
    polaritySteps: optInt(c.polaritySteps, 2, 10),

    shellMode: shellModeSet.has(String(c.shellMode)) ? String(c.shellMode) : "hybrid",
    shellSteps: optInt(c.shellSteps, 2, 6),
    shellCustomScript: cleanText(c.shellCustomScript, 1400),

    hardwareStrict: c.hardwareStrict === true || c.hardwareStrict === "true",
    hardwareWires: optInt(c.hardwareWires, 3, 5),
    hardwareSwitches: optInt(c.hardwareSwitches, 3, 5),

    litanyCount: optInt(c.litanyCount, 1, 3),
    litanyDecoys: optNonNeg(c.litanyDecoys, 0, 4),
    litanyCustomList: cleanText(c.litanyCustomList, 1400)
  };
}

// ── 8. ТОПОЛОГИЯ НООСФЕРЫ (СЕТЬ УЗЛОВ + СВЕЧИ + ДЕМОНЫ + ДУЭЛЬ С ИСБ) ─────────

function dijkstraSafeCost(nodes, edges, startId, goalId, { avoidDaemon = true, avoidLocked = true } = {}) {
  const adj = new Map(nodes.map(n => [n.id, []]));
  for (const [u, v] of edges) {
    adj.get(u)?.push(v);
    adj.get(v)?.push(u);
  }
  const byId = new Map(nodes.map(n => [n.id, n]));
  const dist = new Map([[startId, 0]]);
  const prev = new Map();
  const visited = new Set();

  while (visited.size < nodes.length) {
    let cur = -1;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < best) { best = d; cur = id; }
    }
    if (cur < 0 || cur === goalId) break;
    visited.add(cur);
    for (const nb of (adj.get(cur) || [])) {
      const nd = byId.get(nb);
      if (!nd || visited.has(nb)) continue;
      if (avoidDaemon && nd.type === "daemon") continue;
      if (avoidLocked && nd.type === "locked") continue;
      const stepCost = nd.candleCost || 1;
      const alt = best + stepCost;
      if (alt < (dist.get(nb) ?? Infinity)) {
        dist.set(nb, alt);
        prev.set(nb, cur);
      }
    }
  }
  if (!dist.has(goalId)) return null;
  const path = [];
  let c = goalId;
  while (c !== undefined) {
    path.unshift(c);
    c = prev.get(c);
  }
  return { cost: dist.get(goalId), path };
}

export function generateNetmapPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.netmapMode === "auto"
    ? (lv >= 6 ? "duel" : "infiltrate")
    : ext.netmapMode;

  const targetNodes = ext.netmapNodes || clamp(9 + Math.floor(lv * 0.8), 9, 16);
  const cols = targetNodes <= 10 ? 4 : targetNodes <= 14 ? 5 : 6;
  const midCols = cols - 2;
  const rowsPerMid = Math.max(2, Math.min(4, Math.ceil((targetNodes - 2) / midCols)));

  const W = 680;
  const H = 385;
  const padX = 64;
  const padY = 44;
  const stepX = (W - padX * 2) / (cols - 1);

  const nodes = [];
  const colBuckets = Array.from({ length: cols }, () => []);
  const namesPool = shuffle(rng, HACK_NETMAP_NAMES);
  let nameIdx = 0;

  // Узел 0: Вход игрока слева
  nodes.push({
    id: 0, col: 0, row: 0,
    x: Math.round(padX), y: Math.round(H / 2),
    name: "/entry", type: "entry", sanctity: 1, candleCost: 0, detectRisk: 0, captureMs: 0
  });
  colBuckets[0].push(0);

  // Промежуточные слои
  for (let c = 1; c < cols - 1; c++) {
    const remainingCols = cols - 1 - c;
    const remainingNeed = Math.max(remainingCols * 2, targetNodes - 1 - nodes.length);
    const count = clamp(
      c === Math.floor(cols / 2) && mode === "duel" ? Math.max(3, rowsPerMid) : Math.min(rowsPerMid, Math.ceil(remainingNeed / remainingCols)),
      2,
      4
    );
    const spanY = H - padY * 2;
    for (let r = 0; r < count; r++) {
      const id = nodes.length;
      const frac = count === 1 ? 0.5 : r / (count - 1);
      const jitterX = randInt(rng, -12, 12);
      const jitterY = count >= 4 ? randInt(rng, -3, 3) : randInt(rng, -8, 8);
      const sanctity = clamp(1 + Math.floor((lv + randInt(rng, 0, 3)) / 4), 1, 3);
      nodes.push({
        id, col: c, row: r,
        x: Math.round(padX + c * stepX + jitterX),
        y: Math.round(padY + frac * spanY + jitterY),
        name: namesPool[nameIdx++ % namesPool.length],
        type: "normal",
        sanctity,
        candleCost: sanctity >= 3 ? 2 : 1,
        detectRisk: 5 + sanctity * 4 + Math.floor(lv * 0.8),
        captureMs: 280 + sanctity * 220
      });
      colBuckets[c].push(id);
    }
  }

  // Правый крайний узел: в infiltrate = CORE, в duel = база ИСБ (а CORE в центре!)
  const rightId = nodes.length;
  nodes.push({
    id: rightId, col: cols - 1, row: 0,
    x: Math.round(W - padX), y: Math.round(H / 2),
    name: mode === "duel" ? "/ice_root" : "/core",
    type: mode === "duel" ? "ice_base" : "core",
    sanctity: mode === "duel" ? 3 : clamp(2 + Math.floor(lv / 4), 2, 3),
    candleCost: mode === "duel" ? 2 : 1,
    detectRisk: mode === "duel" ? 20 : 12 + lv,
    captureMs: 550
  });
  colBuckets[cols - 1].push(rightId);

  let coreId = rightId;
  let iceStartId = -1;
  if (mode === "duel") {
    iceStartId = rightId;
    const midCol = Math.floor(cols / 2);
    const midList = colBuckets[midCol];
    coreId = midList[Math.floor(midList.length / 2)];
    const coreNode = nodes[coreId];
    coreNode.name = "/core";
    coreNode.type = "core";
    coreNode.sanctity = 2;
    coreNode.candleCost = 1;
    coreNode.detectRisk = 10;
  }

  // Строим плотную связную сеть рёбер между соседними слоями + вертикальные перемычки
  const edgeSet = new Set();
  const edges = [];
  const addEdge = (a, b) => {
    if (a === b) return;
    const k = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (edgeSet.has(k)) return;
    edgeSet.add(k);
    edges.push([Math.min(a, b), Math.max(a, b)]);
  };

  for (let c = 0; c < cols - 1; c++) {
    const left = colBuckets[c];
    const right = colBuckets[c + 1];
    for (let i = 0; i < left.length; i++) {
      const targetIdx = Math.min(right.length - 1, Math.round((i / Math.max(1, left.length - 1)) * (right.length - 1)));
      addEdge(left[i], right[targetIdx]);
      if (targetIdx + 1 < right.length && (left.length === 1 || rng() < 0.65)) addEdge(left[i], right[targetIdx + 1]);
      if (targetIdx - 1 >= 0 && (left.length === 1 || rng() < 0.5)) addEdge(left[i], right[targetIdx - 1]);
    }
    for (let j = 0; j < right.length; j++) {
      const hasIn = edges.some(([u, v]) => (u === right[j] && left.includes(v)) || (v === right[j] && left.includes(u)));
      if (!hasIn) addEdge(left[Math.min(left.length - 1, j)], right[j]);
    }
  }
  for (let c = 1; c < cols - 1; c++) {
    const colIds = colBuckets[c];
    for (let i = 0; i < colIds.length - 1; i++) {
      if (rng() < 0.55) addEdge(colIds[i], colIds[i + 1]);
    }
  }

  // Сначала резервируем гарантированный безопасный путь от 0 до coreId
  const guaranteed = dijkstraSafeCost(nodes, edges, 0, coreId, { avoidDaemon: false, avoidLocked: false });
  const safePathSet = new Set(guaranteed?.path || [0, coreId]);

  // Расставляем спец-узлы вне гарантированного пути (демоны, святилище-кэш, замок + ключ)
  const midNormals = shuffle(rng, nodes.filter(n => n.type === "normal" && n.id !== 0 && n.id !== coreId && n.id !== iceStartId));
  const offPath = midNormals.filter(n => !safePathSet.has(n.id));
  const wantDaemons = ext.netmapDaemons >= 0 ? ext.netmapDaemons : clamp(Math.floor((lv + 1) / 3), 1, 3);
  let placedDaemons = 0;
  for (const nd of offPath) {
    if (placedDaemons >= wantDaemons) break;
    nd.type = "daemon";
    nd.name = "/scrap_" + (placedDaemons + 1);
    nd.sanctity = 3;
    nd.candleCost = 3;
    nd.detectRisk = 26 + lv;
    placedDaemons++;
  }

  // Добавляем 1–2 кэш-святилища (+2 свечи, −15% тревоги)
  const sanctumCand = offPath.find(n => n.type === "normal");
  if (sanctumCand) {
    sanctumCand.type = "sanctum";
    sanctumCand.name = "/cache+";
    sanctumCand.sanctity = 1;
    sanctumCand.candleCost = 1;
    sanctumCand.detectRisk = 0;
  }

  // В режиме infiltrate на ур. 4+ ставим 1 запертый барьер вне безопасного пути + узел-ключ
  if (mode === "infiltrate" && lv >= 4) {
    const lockCand = offPath.find(n => n.type === "normal");
    const keyCand = midNormals.find(n => n.type === "normal" && n.id !== lockCand?.id && n.col <= (lockCand?.col ?? 2));
    if (lockCand && keyCand) {
      lockCand.type = "locked";
      lockCand.name = "/seal";
      lockCand.candleCost = 1;
      keyCand.type = "key";
      keyCand.name = "/key";
      keyCand.candleCost = 1;
      keyCand.detectRisk = 4;
    }
  }

  const verified = dijkstraSafeCost(nodes, edges, 0, coreId, { avoidDaemon: true, avoidLocked: true })
    || dijkstraSafeCost(nodes, edges, 0, coreId, { avoidDaemon: false, avoidLocked: false });
  const minCost = verified?.cost || 3;
  const slack = lv <= 3 ? 5 : lv <= 6 ? 4 : lv <= 8 ? 3 : 2;
  const candlesMax = ext.netmapCandles || clamp(minCost + slack + (assist?.extraAttempts || 0), minCost + 1, 20);
  const timeSec = applyTime(Math.round((50 + nodes.length * 3.5) * (assist?.timeMult || 1)), custom);

  return {
    kind: "netmap",
    mode,
    level: lv,
    width: W,
    height: H,
    nodes,
    edges,
    startId: 0,
    coreId,
    iceStartId,
    candlesMax,
    minSafeCost: minCost,
    solutionPath: verified?.path || [0, coreId],
    timeSec
  };
}

export function createNetmapState(puzzle) {
  return {
    playerOwned: new Set([puzzle.startId]),
    iceOwned: new Set(puzzle.iceStartId >= 0 ? [puzzle.iceStartId] : []),
    candles: puzzle.candlesMax,
    detection: 0,
    keyUnlocked: false,
    turn: "player",
    status: "playing", // playing | won | lost
    lastMsg: ""
  };
}

export function getNetmapNeighbors(puzzle, nodeId) {
  const out = [];
  for (const [u, v] of puzzle.edges) {
    if (u === nodeId) out.push(v);
    else if (v === nodeId) out.push(u);
  }
  return out;
}

export function canCaptureNetmapNode(puzzle, state, nodeId) {
  if (state.status !== "playing") return { ok: false, reason: "Сеанс завершён" };
  if (state.playerOwned.has(nodeId)) return { ok: false, reason: "Уже захвачен" };
  const nd = puzzle.nodes.find(n => n.id === nodeId);
  if (!nd) return { ok: false, reason: "Узел не найден" };
  if (nd.type === "locked" && !state.keyUnlocked) return { ok: false, reason: "Заблокирован — нужен узел /key" };
  if (puzzle.mode === "duel" && state.iceOwned.has(nodeId) && nd.id !== puzzle.coreId) {
    return { ok: false, reason: "Узел удерживается ИСБ" };
  }
  const adjToPlayer = getNetmapNeighbors(puzzle, nodeId).some(nb => state.playerOwned.has(nb));
  if (!adjToPlayer) return { ok: false, reason: "Не связан с вашими узлами" };
  if (state.candles < nd.candleCost) return { ok: false, reason: `Нужно свечей: ${nd.candleCost}` };
  return { ok: true, node: nd };
}

export function stepNetmapCapture(puzzle, state, nodeId) {
  const chk = canCaptureNetmapNode(puzzle, state, nodeId);
  if (!chk.ok) return { ok: false, reason: chk.reason, state };
  const nd = chk.node;
  const next = {
    playerOwned: new Set(state.playerOwned),
    iceOwned: new Set(state.iceOwned),
    candles: state.candles - nd.candleCost,
    detection: state.detection,
    keyUnlocked: state.keyUnlocked,
    turn: state.turn,
    status: "playing",
    lastMsg: ""
  };
  next.playerOwned.add(nodeId);
  next.iceOwned.delete(nodeId);

  if (nd.type === "sanctum") {
    next.candles = Math.min(puzzle.candlesMax + 2, next.candles + 2);
    next.detection = Math.max(0, next.detection - 18);
    next.lastMsg = `${nd.name}: кэш-святилище (+2 свечи, −18% тревоги).`;
  } else if (nd.type === "key") {
    next.keyUnlocked = true;
    next.lastMsg = `${nd.name}: ключ получен — заблокированные узлы открыты!`;
  } else if (nd.type === "daemon") {
    next.detection = Math.min(100, next.detection + nd.detectRisk);
    next.lastMsg = `${nd.name}: ДЕМОНИЧЕСКИЙ УЗЕЛ! Сгорело ${nd.candleCost} свечей, тревога +${nd.detectRisk}%.`;
  } else {
    next.detection = Math.min(100, next.detection + (puzzle.mode === "duel" ? Math.round(nd.detectRisk * 0.55) : nd.detectRisk));
    next.lastMsg = `Захвачен ${nd.name} (святость ${nd.sanctity}).`;
  }

  if (nodeId === puzzle.coreId) {
    next.status = "won";
    next.lastMsg = "Ядро /core захвачено!";
    return { ok: true, state: next };
  }
  if (next.detection >= 100) {
    next.status = "lost";
    next.lastMsg = "Диагностическая система обнаружила вторжение (100% тревоги)!";
    return { ok: true, state: next };
  }
  // Проверяем, остались ли хоть какие-то доступные ходы
  const anyMove = puzzle.nodes.some(n => canCaptureNetmapNode(puzzle, next, n.id).ok);
  if (!anyMove && puzzle.mode === "infiltrate") {
    next.status = "lost";
    next.lastMsg = "Запас ритуальных свечей исчерпан — путь к ядру оборван.";
  }
  return { ok: true, state: next };
}

export function stepNetmapIceTurn(puzzle, state, rng = Math.random) {
  if (puzzle.mode !== "duel" || state.status !== "playing") return { moved: false, state };
  const next = {
    ...state,
    playerOwned: new Set(state.playerOwned),
    iceOwned: new Set(state.iceOwned)
  };
  const frontier = [];
  for (const n of puzzle.nodes) {
    if (next.iceOwned.has(n.id) || next.playerOwned.has(n.id)) continue;
    if (n.type === "locked" && !next.keyUnlocked) continue;
    if (getNetmapNeighbors(puzzle, n.id).some(nb => next.iceOwned.has(nb))) frontier.push(n);
  }
  if (!frontier.length) {
    // ИСБ зажата — побеждает тот, у кого больше узлов, если и игрок не может ходить
    const playerCan = puzzle.nodes.some(n => canCaptureNetmapNode(puzzle, next, n.id).ok);
    if (!playerCan) {
      next.status = next.playerOwned.size >= next.iceOwned.size ? "won" : "lost";
      next.lastMsg = next.status === "won" ? "Сетка захвачена большинством узлов!" : "ИСБ захватила больше узлов.";
    }
    return { moved: false, state: next };
  }

  // BFS расстояния от каждого узла до CORE
  const distToCore = new Map([[puzzle.coreId, 0]]);
  const q = [puzzle.coreId];
  while (q.length) {
    const cur = q.shift();
    const d = distToCore.get(cur);
    for (const nb of getNetmapNeighbors(puzzle, cur)) {
      if (!distToCore.has(nb)) { distToCore.set(nb, d + 1); q.push(nb); }
    }
  }
  const scored = frontier.map(n => ({
    n,
    score: (n.id === puzzle.coreId ? -100 : (distToCore.get(n.id) ?? 9))
      + (n.type === "daemon" ? 2.5 : 0)
      + (puzzle.level <= 4 ? rng() * 2.2 : rng() * 0.4)
  })).sort((a, b) => a.score - b.score);

  const pick = scored[0].n;
  next.iceOwned.add(pick.id);
  next.lastMsg = `ИСБ захватила узел ${pick.name}!`;
  if (pick.id === puzzle.coreId) {
    next.status = "lost";
    next.lastMsg = "ИСБ первой захватила Ядро /core!";
    return { moved: true, nodeId: pick.id, state: next };
  }
  const playerCan = puzzle.nodes.some(n => canCaptureNetmapNode(puzzle, next, n.id).ok);
  if (!playerCan) {
    next.status = next.playerOwned.size > next.iceOwned.size ? "won" : "lost";
    next.lastMsg = next.status === "won" ? "Узлов захвачено больше, чем у ИСБ!" : "Путь перекрыт ИСБ!";
  }
  return { moved: true, nodeId: pick.id, state: next };
}

// ── 9. КАРМАНЫ ПАМЯТИ (ВРЕМЕННО АКТИВНЫЕ ФРАГМЕНТЫ КОДА) ─────────────────────

export function generatePocketsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const customSeq = ext.pocketsCustomSeq
    ? ext.pocketsCustomSeq.split(/[\s|,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 8)
    : [];
  const seqLen = customSeq.length >= 2 ? customSeq.length : (ext.pocketsSeqLen || clamp(3 + Math.floor(lv / 2), 3, 7));
  const pool = lv >= 6 ? [...HACK_POCKET_TOKENS.hex, ...HACK_POCKET_TOKENS.ops] : HACK_POCKET_TOKENS.ops;
  const targetSeq = customSeq.length >= 2 ? customSeq : shuffle(rng, pool).slice(0, seqLen);

  const pocketCount = ext.pocketsCount || (lv <= 3 ? 6 : lv <= 7 ? 9 : 12);
  const baseTtl = clamp(7.2 - lv * 0.42, 2.8, 7.2);
  const ttlSec = ext.pocketsTtlSec || Number(clamp(baseTtl * (assist?.timeMult || 1), 2.4, 11).toFixed(1));
  const maxActive = clamp(Math.min(pocketCount - 1, 3 + Math.floor(lv / 3)), 3, 6);
  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((34 + seqLen * 8) * (assist?.timeMult || 1)), custom);

  const pockets = Array.from({ length: pocketCount }, (_, i) => ({
    idx: i,
    addr: `0x${(0xA0 + i).toString(16).toUpperCase()}`
  }));

  return {
    kind: "pockets",
    level: lv,
    pocketCount,
    pockets,
    targetSeq,
    seqLen: targetSeq.length,
    ttlSec,
    maxActive,
    maxMistakes,
    timeSec,
    decoyChance: lv <= 3 ? 0.15 : lv <= 6 ? 0.32 : 0.45
  };
}

export function createPocketsState(puzzle, rng = Math.random) {
  const slots = Array.from({ length: puzzle.pocketCount }, () => null);
  const st = { slots, progress: 0, mistakes: 0, status: "playing", respawnCd: 0 };
  tickPocketsState(puzzle, st, 0, rng);
  return st;
}

export function tickPocketsState(puzzle, state, dtSec, rng = Math.random) {
  if (state.status !== "playing") return state;
  // Убывает TTL активных карманов
  for (let i = 0; i < state.slots.length; i++) {
    const sl = state.slots[i];
    if (!sl) continue;
    sl.ttl -= dtSec;
    if (sl.ttl <= 0) state.slots[i] = null;
  }

  const neededToken = puzzle.targetSeq[state.progress];
  const hasNeeded = state.slots.some(s => s && s.token === neededToken && !s.isDecoy);
  const freeIdx = [];
  for (let i = 0; i < state.slots.length; i++) if (!state.slots[i]) freeIdx.push(i);

  // Гарантируем, что следующий нужный фрагмент всегда быстро появляется в памяти (0 софтлоков!)
  if (!hasNeeded && freeIdx.length) {
    state.respawnCd -= dtSec;
    if (state.respawnCd <= 0) {
      const idx = pickOne(rng, freeIdx);
      state.slots[idx] = { token: neededToken, ttl: puzzle.ttlSec, maxTtl: puzzle.ttlSec, isDecoy: false };
      freeIdx.splice(freeIdx.indexOf(idx), 1);
      state.respawnCd = 0.4;
    }
  }

  // Заполняем ещё 2–4 кармана будущими фрагментами и скрап-ловушками
  let activeCount = state.slots.filter(Boolean).length;
  const activeTokens = new Set(state.slots.filter(Boolean).map(s => s.token));
  while (activeCount < puzzle.maxActive && freeIdx.length) {
    const idx = pickOne(rng, freeIdx);
    freeIdx.splice(freeIdx.indexOf(idx), 1);
    const futureTokens = puzzle.targetSeq.slice(state.progress + 1).filter(t => !activeTokens.has(t));
    const useDecoy = !futureTokens.length || rng() < puzzle.decoyChance;
    const token = useDecoy
      ? pickOne(rng, HACK_POCKET_TOKENS.decoys.filter(d => !activeTokens.has(d)) .concat(HACK_POCKET_TOKENS.decoys))
      : pickOne(rng, futureTokens);
    const life = Number((puzzle.ttlSec * (0.72 + rng() * 0.45)).toFixed(2));
    state.slots[idx] = { token, ttl: life, maxTtl: life, isDecoy: useDecoy };
    activeTokens.add(token);
    activeCount++;
  }
  return state;
}

export function clickPocketCell(puzzle, state, cellIdx, rng = Math.random) {
  if (state.status !== "playing") return { ok: false, reason: "ended" };
  const sl = state.slots[cellIdx];
  if (!sl) return { ok: false, reason: "empty" };
  const expected = puzzle.targetSeq[state.progress];
  state.slots[cellIdx] = null;
  if (!sl.isDecoy && sl.token === expected) {
    state.progress++;
    if (state.progress >= puzzle.seqLen) {
      state.status = "won";
      return { ok: true, won: true, token: sl.token };
    }
    state.respawnCd = 0;
    tickPocketsState(puzzle, state, 0, rng);
    return { ok: true, won: false, token: sl.token };
  }
  state.mistakes++;
  if (state.mistakes >= puzzle.maxMistakes) {
    state.status = "lost";
  }
  return { ok: false, mistake: true, token: sl.token, lost: state.status === "lost" };
}

// ── 10. БИНАРНЫЕ ПАРЫ (ЗАПОМИНАНИЕ 2–30 С И ЗАМЫКАНИЕ ЦЕПИ / СКРЫТЫЕ КАРТЫ) ──

function parseCustomPairs(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const sep = t.includes("=") ? "=" : (t.includes("|") ? "|" : "");
    if (!sep) continue;
    const [a, b] = t.split(sep).map(s => s.trim());
    if (a && b) out.push({ a: a.slice(0, 24), b: b.slice(0, 24), code: `C${out.length + 1}` });
  }
  return out.slice(0, 10);
}

export function generatePairsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.pairsMode || "memorize";

  const customPairs = parseCustomPairs(ext.pairsCustomList);
  const bank = HACK_PAIR_SETS[ext.pairsSymbolSet] || HACK_PAIR_SETS.binary;
  const autoCount = mode === "flip"
    ? (lv <= 2 ? 4 : lv <= 5 ? 6 : lv <= 8 ? 8 : 10)
    : (lv <= 2 ? 4 : lv <= 4 ? 5 : lv <= 6 ? 6 : lv <= 8 ? 7 : 8);
  const pairCount = customPairs.length >= 3
    ? customPairs.length
    : clamp(ext.pairsCount || autoCount, 3, Math.min(10, bank.length));

  const chosen = (customPairs.length >= 3 ? customPairs : shuffle(rng, bank).slice(0, pairCount))
    .map((p, idx) => ({ pairId: idx, a: p.a, b: p.b, code: p.code || `P${idx + 1}` }));

  const autoMem = lv <= 2 ? 15 : lv <= 4 ? 10 : lv <= 6 ? 10 : lv <= 8 ? 5 : 5;
  const memorizeSec = ext.pairsMemorizeSec || clamp(Math.round(autoMem * (assist?.timeMult || 1)), 2, 30);

  const left = chosen.map((p, idx) => ({ slot: idx, pairId: p.pairId, text: p.a, code: `L${idx + 1}` }));
  let right = shuffle(rng, chosen.map((p, idx) => ({ slot: idx, pairId: p.pairId, text: p.b, code: `R${idx + 1}` })));
  if (right.length > 1 && right.every((r, i) => r.pairId === left[i].pairId)) {
    [right[0], right[1]] = [right[1], right[0]];
  }
  right = right.map((r, i) => ({ ...r, slot: i, code: `R${i + 1}` }));

  // Для режима flip: 2*pairCount скрытых плиток
  const cards = shuffle(rng, chosen.flatMap(p => ([
    { cardId: `${p.pairId}_a`, pairId: p.pairId, text: p.a, side: "a" },
    { cardId: `${p.pairId}_b`, pairId: p.pairId, text: p.b, side: "b" }
  ])));

  const maxMistakes = custom?.maxMistakes || clamp(
    (mode === "flip" ? Math.max(4, pairCount + 3 - Math.floor(lv / 2)) : Math.max(2, 5 - Math.floor(lv / 3))) + (assist?.extraAttempts || 0),
    1,
    14
  );
  const timeSec = applyTime(Math.round((memorizeSec + 28 + pairCount * 6) * (assist?.timeMult || 1)), custom);

  return {
    kind: "pairs",
    mode,
    level: lv,
    pairCount: chosen.length,
    memorizeSec,
    pairs: chosen,
    left,
    right,
    cards,
    maxMistakes,
    timeSec
  };
}

// ── 11. КРИПТЕКС-РОТОРЫ (АНАЛОГОВЫЕ КОЛЁСИКИ С БУКВАМИ) ──────────────────────

const RU_ALPHA = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЫЭЮЯ";
const EN_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function generateDialsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.dialsMode || "drift";

  const customWord = ext.dialsCustomWord && ext.dialsCustomWord.length >= 3 ? ext.dialsCustomWord : "";
  const wantLen = customWord ? customWord.length : clamp(ext.dialsLen || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 8 ? 6 : 7), 4, 8);
  const pool = HACK_DIAL_WORDS[clamp(wantLen, 4, 8)] || HACK_DIAL_WORDS[5];
  const entry = customWord ? { word: customWord, hint: ext.dialsCustomHint || "Кодовое слово доступа" } : pickOne(rng, pool);
  const targetWord = entry.word;
  const isLatin = /[A-Z0-9]/.test(targetWord) && !/[А-Я]/.test(targetWord);
  const alpha = isLatin ? EN_ALPHA : RU_ALPHA;

  const wheelLen = clamp(8 + Math.floor(lv * 0.6), 8, 14);
  const stepDeg = 360 / wheelLen;
  const tolScale = assist?.zoneScale || 1;
  const toleranceDeg = clamp(Math.round((stepDeg * 0.46) * tolScale), 8, Math.round(stepDeg * 0.49));

  const rotors = [...targetWord].map((ch, i) => {
    const others = shuffle(rng, [...alpha].filter(c => c !== ch)).slice(0, wheelLen - 1);
    const targetIdx = randInt(rng, 0, wheelLen - 1);
    const wheel = [...others];
    wheel.splice(targetIdx, 0, ch);
    const targetDeg = Math.round(targetIdx * stepDeg);
    const startOffset = randInt(rng, 2, wheelLen - 2);
    const startDeg = ((targetIdx + startOffset) % wheelLen) * stepDeg;
    const baseSpeed = mode === "manual" ? 0 : Math.round((34 + lv * 10 + i * 7) * (i % 2 === 1 && lv >= 5 ? -1 : 1));
    return {
      idx: i,
      wheel,
      wheelLen,
      stepDeg,
      targetChar: ch,
      targetIdx,
      targetDeg,
      startDeg,
      driftSpeed: baseSpeed,
      toleranceDeg
    };
  });

  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((34 + rotors.length * 10) * (assist?.timeMult || 1)), custom);

  return {
    kind: "dials",
    mode,
    level: lv,
    targetWord,
    hintText: entry.hint,
    rotors,
    maxMistakes,
    timeSec
  };
}

export function evaluateDialStop(rotor, angleDeg) {
  const norm = ((Number(angleDeg) % 360) + 360) % 360;
  const rawDiff = Math.abs(norm - rotor.targetDeg);
  const diff = Math.min(rawDiff, 360 - rawDiff);
  const idx = Math.round(norm / rotor.stepDeg) % rotor.wheelLen;
  const closeness = clamp(1 - diff / 90, 0, 1);
  return {
    hit: diff <= rotor.toleranceDeg,
    closeness,
    diff,
    currentChar: rotor.wheel[idx] || rotor.wheel[0]
  };
}

// ── 12. ВОКС-ОСЦИЛЛОГРАФ (НАСТРОЙКА КАНАЛОВ И УДЕРЖАНИЕ НЕСТАБИЛЬНОГО СИГНАЛА) ─

export function generateTunePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const channelCount = ext.tuneChannels || (lv <= 4 ? 2 : 3);
  const holdSec = ext.tuneHoldSec || clamp(4 + Math.floor(lv * 0.45), 4, 9);
  const driftK = ext.tuneDrift === "low" ? 0.55 : ext.tuneDrift === "storm" ? 1.55 : 1;
  const names = [
    { key: "freq", label: "Частота (Hz)", unit: "Hz" },
    { key: "amp",  label: "Амплитуда (dB)", unit: "dB" },
    { key: "phase", label: "Фаза (φ)", unit: "°" }
  ];
  const baseTol = clamp(14 - lv * 0.75, 6.5, 14);
  const tolerance = Number(clamp(baseTol * (assist?.zoneScale || 1), 6, 19).toFixed(1));

  const channels = names.slice(0, channelCount).map((m, i) => ({
    ...m,
    idx: i,
    baseTarget: randInt(rng, 22, 78),
    startVal: randInt(rng, 10, 90),
    driftAmp: Number(((4 + lv * 1.15) * driftK).toFixed(1)),
    driftFreq: Number(((0.22 + i * 0.11 + lv * 0.028) * driftK).toFixed(3)),
    driftPhase: Number((rng() * Math.PI * 2).toFixed(2))
  }));

  const message = ext.tuneCustomMessage || pickOne(rng, HACK_TUNE_MESSAGES);
  const decayRate = lv <= 3 ? 0.12 : lv <= 6 ? 0.24 : 0.36;
  const timeSec = applyTime(Math.round((34 + holdSec * 4.5 + channelCount * 6) * (assist?.timeMult || 1)), custom);

  return {
    kind: "tune",
    level: lv,
    channelCount,
    channels,
    holdSec,
    tolerance,
    decayRate,
    message,
    timeSec
  };
}

export function computeTuneTarget(puzzle, elapsedSec) {
  return puzzle.channels.map(ch =>
    clamp(ch.baseTarget + Math.sin(elapsedSec * ch.driftFreq + ch.driftPhase) * ch.driftAmp, 6, 94)
  );
}

export function evaluateTuneMatch(puzzle, values, elapsedSec) {
  const targets = computeTuneTarget(puzzle, elapsedSec);
  const channelMatches = puzzle.channels.map((ch, i) => {
    const val = Number(values[i]) || 0;
    const diff = Math.abs(val - targets[i]);
    const inBand = diff <= puzzle.tolerance;
    const score = clamp(1 - diff / (puzzle.tolerance * 3.2), 0, 1);
    return { diff, inBand, score, target: targets[i] };
  });
  const avg = channelMatches.reduce((s, c) => s + c.score, 0) / Math.max(1, channelMatches.length);
  const locked = channelMatches.every(c => c.inBand);
  return { targets, channelMatches, match: avg, locked };
}

// ── 13. КОНТУР ПОЛЯРНОСТЕЙ (+/- LIGHTS OUT, 100% РЕШАЕМЫЙ) ───────────────────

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

// ── 14. КОМАНДНАЯ СТРОКА CLI (SUDO / DECRYPT / BYPASS / HELP / HINT) ─────────

function parseCustomShell(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const parts = t.split("|").map(s => s.trim());
    if (!parts[0]) continue;
    out.push({
      expected: parts[0],
      hint: parts[1] || `Выполните команду: ${parts[0].split(/\s+/)[0]}`,
      output: parts[2] ? parts[2].split(";") : [`[OK] Выполнено: ${parts[0]}`],
      chip: parts[0].split(/\s+/).slice(0, 2).join(" ")
    });
  }
  return out.slice(0, 6);
}

export function generateShellPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.shellMode || "hybrid";

  const hex4 = () => Array.from({ length: 4 }, () => "0123456789ABCDEF"[randInt(rng, 0, 15)]).join("");
  const nodeName = `NODE_${hex4().slice(0, 2)}`;
  const keyCode = hex4();
  const pidNum = String(randInt(rng, 104, 899));
  const sealHash = `${hex4().slice(0, 3)}X`;

  const customSteps = parseCustomShell(ext.shellCustomScript);
  let steps;
  if (customSteps.length >= 1) {
    steps = customSteps;
  } else {
    const fullChain = [
      {
        expected: "scan",
        cmd: "scan",
        hint: "Сначала просканируйте порты когитатора командой scan.",
        output: [
          `> СКАНИРОВАНИЕ ПОРТОВ... НАЙДЕН УЗЕЛ: ${nodeName}`,
          `> СТАТУС ЗАЩИТЫ: АКТИВНА · ДОСТУП ТРЕБУЕТ ПРОВЕРКИ УЗЛА`
        ],
        chip: "scan"
      },
      {
        expected: `probe ${nodeName}`,
        cmd: "probe",
        hint: `Снимите сигнатуру найденного узла: probe <узел> (из вывода scan).`,
        output: [
          `> ЗОНДИРОВАНИЕ ${nodeName}... УСПЕХ`,
          `> ОБНАРУЖЕН СТОРОЖЕВОЙ ПРОЦЕСС ИСБ: PID=${pidNum}`,
          `> ИЗВЛЕЧЁН КЛЮЧ ШИФРА: KEY=${keyCode}`
        ],
        chip: `probe ${nodeName}`
      },
      {
        expected: `purge --pid ${pidNum}`,
        cmd: "purge",
        hint: `Отключите сторожевой процесс ИСБ: purge --pid <PID> (указан в выводе probe).`,
        output: [
          `> ПРОЦЕСС PID=${pidNum} ОСТАНОВЛЕН`,
          `> ТРЕВОЖНЫЙ КОНТУР ДЕАКТИВИРОВАН`
        ],
        chip: `purge --pid ${pidNum}`
      },
      {
        expected: `decrypt --key ${keyCode}`,
        cmd: "decrypt",
        hint: `Расшифруйте буфер ключом из probe: decrypt --key <КЛЮЧ>.`,
        output: [
          `> ДЕШИФРОВКА KEY=${keyCode}... ПРИНЯТО`,
          `> КОНТРОЛЬНЫЙ ХЭШ ПЕЧАТИ: SEAL=${sealHash}`
        ],
        chip: `decrypt --key ${keyCode}`
      },
      {
        expected: `override --seal ${sealHash}`,
        cmd: "override",
        hint: `Перезапишите печать доступа: override --seal <ХЭШ> (из вывода decrypt).`,
        output: [
          `> ПЕЧАТЬ ${sealHash} ПЕРЕЗАПИСАНА`,
          `> ЯДРО ГОТОВО К ПРИВИЛЕГИРОВАННОМУ ОБХОДУ`
        ],
        chip: `override --seal ${sealHash}`
      },
      {
        expected: lv >= 6 ? "sudo bypass --force" : "sudo bypass",
        cmd: "sudo",
        hint: lv >= 6
          ? "Завершите обход с правами суперпользователя и флагом --force: sudo bypass --force"
          : "Завершите обход блокировки: sudo bypass",
        output: [
          `> ROOT-ОБХОД ВЫПОЛНЕН · ДОСТУП К ЯДРУ ОТКРЫТ!`
        ],
        chip: lv >= 6 ? "sudo bypass --force" : "sudo bypass"
      }
    ];

    if (lv <= 2 && !ext.shellSteps) {
      steps = [
        fullChain[0],
        {
          expected: `auth ${keyCode}`,
          cmd: "auth",
          hint: `Передайте токен доступа: auth ${keyCode}`,
          output: [`> ТОКЕН ${keyCode} ПРИНЯТ · ЗАТВОР ГОТОВ К ОТКРЫТИЮ`],
          chip: `auth ${keyCode}`
        },
        {
          expected: "unlock",
          cmd: "unlock",
          hint: "Откройте шлюз командой unlock.",
          output: ["> ШЛЮЗ РАЗБЛОКИРОВАН!"],
          chip: "unlock"
        }
      ];
      steps[0] = {
        ...steps[0],
        output: [`> СКАНИРОВАНИЕ... НАЙДЕН КЛЮЧ ДОПУСКА: ${keyCode}`, `> ВВЕДИТЕ КОМАНДУ АВТОРИЗАЦИИ`]
      };
    } else {
      const want = clamp(ext.shellSteps || (lv <= 4 ? 3 : lv <= 6 ? 4 : lv <= 8 ? 5 : 6), 2, 6);
      if (want === 2) steps = [fullChain[0], { ...fullChain[5], expected: "sudo bypass", chip: "sudo bypass" }];
      else if (want === 3) steps = [fullChain[0], fullChain[1], fullChain[5]];
      else if (want === 4) steps = [fullChain[0], fullChain[1], fullChain[3], fullChain[5]];
      else if (want === 5) steps = [fullChain[0], fullChain[1], fullChain[2], fullChain[3], fullChain[5]];
      else steps = fullChain;
    }
  }

  // Набор доступных чипов-подсказок (перемешанные команды этапов + 1–2 лишние из каталога)
  const extraChips = ["status", "ping", "whoami"].slice(0, lv >= 6 ? 2 : 1);
  const commandChips = shuffle(rng, [...steps.map(s => s.chip || s.expected), ...extraChips]);
  const maxMistakes = custom?.maxMistakes || clamp(Math.max(3, 6 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 2, 8);
  const timeSec = applyTime(Math.round((45 + steps.length * 16) * (assist?.timeMult || 1)), custom);

  return {
    kind: "shell",
    mode,
    level: lv,
    steps,
    commandChips,
    catalog: HACK_SHELL_CATALOG,
    maxMistakes,
    timeSec
  };
}

export function evaluateShellInput(puzzle, stepIdx, rawInput) {
  const clean = String(rawInput || "").trim().replace(/\s+/g, " ");
  if (!clean) return { kind: "noop", lines: [] };
  const lower = clean.toLowerCase();

  if (lower === "clear" || lower === "cls") {
    return { kind: "clear", lines: [] };
  }
  if (lower === "help" || lower === "?") {
    return {
      kind: "help",
      lines: [
        "── СПРАВОЧНИК КОМАНД КОГИТАТОРА ──",
        ...puzzle.catalog.map(c => `  ${c.syntax.padEnd(24)} — ${c.desc}`)
      ]
    };
  }
  if (lower.startsWith("man ")) {
    const q = lower.slice(4).trim();
    const item = puzzle.catalog.find(c => c.cmd === q);
    return {
      kind: "help",
      lines: item
        ? [`[MAN] ${item.syntax} — ${item.desc}`]
        : [`[MAN] Неизвестная команда «${q}». Введите help.`]
    };
  }
  const cur = puzzle.steps[stepIdx];
  if (!cur) return { kind: "noop", lines: [] };

  if (lower === "hint" || lower === "status") {
    return {
      kind: "hint",
      lines: [
        `[ПРОТОКОЛ · ШАГ ${stepIdx + 1}/${puzzle.steps.length}] ${cur.hint}`
      ]
    };
  }

  const expectedNorm = String(cur.expected || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (lower === expectedNorm) {
    const nextStep = stepIdx + 1;
    return {
      kind: "ok",
      outputLines: cur.output || [`[OK] ${cur.expected}`],
      nextStep,
      done: nextStep >= puzzle.steps.length
    };
  }

  const enteredCmd = lower.split(" ")[0];
  const expectedCmd = expectedNorm.split(" ")[0];
  if (enteredCmd === expectedCmd) {
    return {
      kind: "error",
      lines: [`[ОШИБКА СИНТАКСИСА] Команда «${enteredCmd}» верна, но неверные параметры/флаги. Введите hint для проверки.`]
    };
  }
  return {
    kind: "error",
    lines: [`[ОТКАЗ] Команда «${clean}» отклонена на шаге ${stepIdx + 1}. Введите help или hint.`]
  };
}

// ── 15. АППАРАТНЫЙ РИТУАЛ (КЛЮЧ, ТУМБЛЕРЫ, ПРОВОДА, ПОЛЯРНОСТЬ, РУБИЛЬНИК) ───

export function generateHardwarePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const switchCount = ext.hardwareSwitches || (lv <= 3 ? 3 : lv <= 7 ? 4 : 5);
  const wireCount = ext.hardwareWires || (lv <= 4 ? 3 : lv <= 8 ? 4 : 5);
  const strictOrder = ext.hardwareStrict || lv >= 4;
  const hasPolarity = lv >= 3;
  const hasAnoint = lv >= 6;

  // Целевой паттерн тумблеров (гарантированно не все 0)
  const switchTarget = Array.from({ length: switchCount }, () => (rng() < 0.55 ? 1 : 0));
  if (switchTarget.every(v => v === 0)) switchTarget[randInt(rng, 0, switchCount - 1)] = 1;

  // Целевая коммутация проводов
  const wires = HACK_WIRE_COLORS.slice(0, wireCount).map((w, i) => ({
    idx: i, key: w.key, label: w.label, hex: w.hex
  }));
  const ports = shuffle(rng, Array.from({ length: wireCount }, (_, i) => i));
  const portNames = ["A1", "B2", "C3", "D4", "E5"].slice(0, wireCount);
  const wireMapping = wires.map((w, i) => ({
    wireIdx: i,
    colorLabel: w.label,
    hex: w.hex,
    targetPort: ports[i],
    targetPortName: portNames[ports[i]]
  }));

  const polarityTarget = pickOne(rng, ["+", "−", "GND"]);
  const switchPatternStr = switchTarget.map(v => (v ? "ВКЛ" : "ВЫКЛ")).join(" · ");
  const wirePlanStr = wireMapping.map(w => `${w.colorLabel}→${w.targetPortName}`).join(", ");

  const steps = [
    { id: "key",      title: "Повернуть ключ зажигания в IGNITE",       hint: "Дважды кликните ключ: OFF → STANDBY → IGNITE" },
    { id: "switches", title: `Выставить тумблеры: ${switchPatternStr}`, hint: "Переключите тумблеры по бинарной карте Обряда" },
    { id: "wires",    title: `Скоммутировать провода: ${wirePlanStr}`,  hint: "Кликните цветную клемму слева, затем нужный порт справа" }
  ];
  if (hasPolarity) {
    steps.push({ id: "polarity", title: `Задать фазу питания: [${polarityTarget}]`, hint: "Переведите шунт полярности в указанный режим" });
  }
  if (hasAnoint) {
    steps.push({ id: "anoint", title: "Помазание елеем и освящение (удерживать)", hint: "Зажмите кнопку освящения до 100%, чтобы умиротворить Дух Машины" });
  }
  steps.push({ id: "lever", title: "Опустить Главный Рубильник Пробуждения", hint: "Выполняется строго последним после всех модулей!" });

  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((75 + steps.length * 14) * (assist?.timeMult || 1)), custom);

  return {
    kind: "hardware",
    level: lv,
    strictOrder,
    steps,
    switchCount,
    switchTarget,
    wires,
    portNames,
    wireMapping,
    hasPolarity,
    polarityTarget,
    hasAnoint,
    maxMistakes,
    timeSec
  };
}

export function checkHardwareStepAllowed(puzzle, completedSet, stepId) {
  if (completedSet.has(stepId)) return { ok: false, reason: "Модуль уже активирован" };
  if (stepId === "lever") {
    const othersDone = puzzle.steps.filter(s => s.id !== "lever").every(s => completedSet.has(s.id));
    if (!othersDone) return { ok: false, reason: "Главный рубильник нельзя включать до завершения всех модулей Обряда!" };
    return { ok: true };
  }
  if (!puzzle.strictOrder) return { ok: true };
  const nextReq = puzzle.steps.find(s => !completedSet.has(s.id));
  if (nextReq && nextReq.id !== stepId) {
    return { ok: false, reason: `Нарушен порядок Обряда! Сейчас требуется: «${nextReq.title}».` };
  }
  return { ok: true };
}

// ── 16. МОЛИТВА ПРОБУЖДЕНИЯ (СБОРКА 1–3 СВЯЩЕННЫХ ЛИТАНИЙ ИЗ ФРАЗ) ───────────

function parseCustomLitanies(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const rawParts = t.split("|").map(s => s.trim()).filter(Boolean);
    const phrases = rawParts.filter(s => !s.startsWith("!"));
    const decoys = rawParts.filter(s => s.startsWith("!")).map(s => s.slice(1).trim()).filter(Boolean);
    if (phrases.length >= 2) {
      out.push({ id: `cust_${out.length}`, title: `Молитва ГМа #${out.length + 1}`, phrases, customDecoys: decoys });
    }
  }
  return out.slice(0, 3);
}

export function generateLitanyPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const customList = parseCustomLitanies(ext.litanyCustomList);
  const autoCount = lv <= 3 ? 1 : lv <= 7 ? 2 : 3;
  const count = customList.length ? customList.length : clamp(ext.litanyCount || autoCount, 1, 3);
  const autoDecoys = lv <= 3 ? 0 : lv <= 6 ? 1 : lv <= 8 ? 2 : 3;
  const wantDecoys = ext.litanyDecoys >= 0 ? ext.litanyDecoys : autoDecoys;

  const chosenSrc = customList.length
    ? customList
    : shuffle(rng, HACK_LITANIES.filter(l => lv <= 3 ? l.phrases.length <= 5 : true)).slice(0, count);

  const decoyBank = shuffle(rng, HACK_LITANY_DECOYS);
  const prayers = chosenSrc.map((src, pIdx) => {
    const trueItems = src.phrases.map((text, idx) => ({
      id: `p${pIdx}_t${idx}`,
      order: idx,
      text,
      isDecoy: false
    }));
    const srcDecoys = Array.isArray(src.customDecoys) && src.customDecoys.length
      ? src.customDecoys
      : decoyBank.slice((pIdx * 3) % decoyBank.length, ((pIdx * 3) % decoyBank.length) + wantDecoys);
    const decItems = srcDecoys.slice(0, 4).map((text, idx) => ({
      id: `p${pIdx}_d${idx}`,
      order: -1,
      text,
      isDecoy: true
    }));
    let bank = shuffle(rng, [...trueItems, ...decItems]);
    // Гарантируем, что фразы реально перемешаны
    if (trueItems.length > 1 && bank.slice(0, trueItems.length).every((it, i) => !it.isDecoy && it.order === i)) {
      [bank[0], bank[1]] = [bank[1], bank[0]];
    }
    return {
      idx: pIdx,
      title: src.title,
      slotCount: trueItems.length,
      expectedIds: trueItems.map(x => x.id),
      expectedSentence: src.phrases.join(" "),
      bank
    };
  });

  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((45 + prayers.length * 32) * (assist?.timeMult || 1)), custom);

  return {
    kind: "litany",
    level: lv,
    prayerCount: prayers.length,
    prayers,
    maxMistakes,
    timeSec
  };
}

export function evaluateLitanySubmission(prayer, chosenIds) {
  const byId = new Map(prayer.bank.map(b => [b.id, b]));
  const expectedSet = new Set(prayer.expectedIds);
  const states = chosenIds.map((id, idx) => {
    const item = byId.get(id);
    if (!item) return "absent";
    if (item.isDecoy) return "decoy";
    if (prayer.expectedIds[idx] === id) return "exact";
    if (expectedSet.has(id)) return "present";
    return "absent";
  });
  const exactCount = states.filter(s => s === "exact").length;
  const decoyCount = states.filter(s => s === "decoy").length;
  const correct = chosenIds.length === prayer.expectedIds.length && exactCount === prayer.expectedIds.length;
  return { states, exactCount, decoyCount, correct };
}

/** Единый генератор для всех 9 расширенных механик. */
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
    default:         return null;
  }
}
