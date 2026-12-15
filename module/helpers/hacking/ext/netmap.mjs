// module/helpers/hacking/ext/netmap.mjs
// Движок №8: Топология Ноосферы (сеть узлов + свечи + демоны + дуэль с ИСБ).

import { HACK_NETMAP_NAMES } from "../../../constants/hacking-extended.mjs";
import { applyTime, clamp, makeRng, randInt, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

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

  const targetNodes = ext.netmapNodes || clamp(9 + Math.floor(lv * 1.1), 9, 20);
  // В режиме «Дуэль» число столбцов строго НЕЧЁТНОЕ (5 или 7), чтобы /core в центре
  // был строго равноудалён от игрока (/entry) и ИСБ (/ice_root) — 100% честная гонка даже на Ур.10!
  const cols = mode === "duel"
    ? (lv >= 8 || targetNodes >= 16 ? 7 : 5)
    : (targetNodes <= 10 ? 4 : targetNodes <= 14 ? 5 : targetNodes <= 18 ? 6 : 7);
  const midCols = cols - 2;
  const rowsPerMid = Math.max(2, Math.min(4, Math.ceil((targetNodes - 2) / midCols)));

  const W = cols >= 7 ? 740 : 680;
  const H = 395;
  const padX = 58;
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

  // Добавляем 1–2 кэш-святилища (+2 свечи, −18% тревоги; в дуэли ставим на половине игрока — ИСБ не может их брать!)
  const midColIdx = Math.floor(cols / 2);
  const sanctumCand = offPath.find(n => n.type === "normal" && (mode !== "duel" || n.col <= midColIdx))
    || offPath.find(n => n.type === "normal");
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
  // Гарантируем, что оптимальный безопасный путь к Ядру НИКОГДА не доводит тревогу до 100% даже на Ур. 10!
  if (verified?.path?.length > 1) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    const pathNodes = verified.path.slice(1).map(id => byId.get(id)).filter(Boolean);
    const mult = mode === "duel" ? 0.55 : 1;
    const totalRisk = pathNodes.reduce((s, n) => s + Math.round((n.detectRisk || 0) * mult), 0);
    if (totalRisk >= 86) {
      const scale = 80 / Math.max(1, totalRisk);
      for (const n of pathNodes) {
        n.detectRisk = Math.max(4, Math.floor((n.detectRisk || 0) * scale));
      }
    }
  }
  const minCost = verified?.cost || 3;
  const slack = lv <= 3 ? 5 : lv <= 6 ? 4 : lv <= 8 ? 3 : 3;
  const candlesMax = ext.netmapCandles || clamp(minCost + slack + (assist?.extraAttempts || 0), minCost + 2, 26);
  const timeSec = applyTime(Math.round((50 + nodes.length * 3.5) * (assist?.timeMult || 1)), custom);

  return {
    kind: "netmap",
    mode,
    level: lv,
    cols,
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
    // ИСБ запрещено захватывать зелёные кэш-святилища (sanctum) и запечатанные узлы!
    if (n.type === "sanctum") continue;
    if (n.type === "locked" && !next.keyUnlocked) continue;
    if (getNetmapNeighbors(puzzle, n.id).some(nb => next.iceOwned.has(nb))) frontier.push(n);
  }
  if (!frontier.length) {
    const playerCan = puzzle.nodes.some(n => canCaptureNetmapNode(puzzle, next, n.id).ok);
    if (!playerCan) {
      next.status = next.playerOwned.size >= next.iceOwned.size ? "won" : "lost";
      next.lastMsg = next.status === "won" ? "Сетка захвачена большинством узлов!" : "ИСБ захватила больше узлов.";
    }
    return { moved: false, state: next };
  }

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
