// module/apps/sector/webway/webway-model.mjs
// Модель данных Паутины, строгие каноничные инварианты, туман войны игрока,
// расчёт Завесы/угроз в точках и маршрутизация с учётом габарита (пехота / техника / титаны).

import {
  WEBWAY_DEFAULT_W, WEBWAY_DEFAULT_H,
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS,
  generateNodeName
} from "./webway-catalog.mjs";
import { webwaySphereRadius, nodeWorldY } from "./webway-meshes-gl.mjs";
import { normalizeDioramaData } from "./webway-diorama-data.mjs";

/** Каноническое имя уникального Нексуса, который может существовать в Паутине только в единственном экземпляре. */
export const VAULT_OF_THOUSAND_PATHS_NAME = "Свод Тысячи Троп";

/** Проверка, является ли узел (или строка названия) уникальным «Сводом Тысячи Троп». */
export function isVaultOfThousandPaths(nodeOrName) {
  const raw = typeof nodeOrName === "string" ? nodeOrName : nodeOrName?.name;
  return String(raw || "").trim().replace(/\s+/g, " ").toLowerCase() === "свод тысячи троп";
}

export function makeWebwayId(prefix = "ww") {
  const rnd = Math.floor(Math.random() * 1e9).toString(36);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}${rnd}`.slice(0, 16);
}

/** Строгий канонический инвариант: Нексус-линия связывает Нексус ТОЛЬКО с Вратами в Паутину (никогда с варп-разломом или дольменом!). */
export function canConnectNexusLink(nodeA, nodeB) {
  if (!nodeA || !nodeB || nodeA.id === nodeB.id) return false;
  const aNex = nodeA.kind === "nexus", bNex = nodeB.kind === "nexus";
  if (aNex === bNex) return false;
  const gate = aNex ? nodeB : nodeA;
  return gate.kind === "webwayGate" && Boolean(WEBWAY_NODE_KINDS[gate.kind]?.canLinkNexus);
}

export function blankWebway({ width = WEBWAY_DEFAULT_W, height = WEBWAY_DEFAULT_H } = {}) {
  return {
    v: 1,
    enabled: true,        // показывать ли подвкладку «Паутина» игрокам (ГМ видит всегда)
    seed: "",
    width: Math.max(1200, Math.round(Number(width) || WEBWAY_DEFAULT_W)),
    height: Math.max(800, Math.round(Number(height) || WEBWAY_DEFAULT_H)),
    nodes: [],
    edges: [],
    zones: [],
    dioramas: {}
  };
}

export function normalizeNode(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = WEBWAY_NODE_KINDS[raw.kind] ? raw.kind : "hub";
  const stability = WEBWAY_STABILITY[raw.stability] ? raw.stability : (kind === "warpRift" ? "breached" : "stable");
  const owner = raw.owner && WEBWAY_OWNERS[raw.owner] ? raw.owner : "";
  const id = String(raw.id || makeWebwayId("wn"));
  return {
    id,
    kind,
    x: Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : 1100,
    y: Number.isFinite(Number(raw.y)) ? Math.round(Number(raw.y)) : 1100,
    z: (raw.z != null && raw.z !== "" && Number.isFinite(Number(raw.z)))
      ? Math.max(-1400, Math.min(1400, Math.round(Number(raw.z))))
      : null,
    name: String(raw.name || WEBWAY_NODE_KINDS[kind].label).trim(),
    stability,
    owner,
    deadEnd: Boolean(raw.deadEnd || kind === "deadEnd"),
    deadEndRevealed: Boolean(raw.deadEndRevealed),
    revealed: raw.revealed !== false,
    scoutedByTerminal: Boolean(raw.scoutedByTerminal),
    gmOnly: Boolean(raw.gmOnly),
    linkedSystemId: String(raw.linkedSystemId || ""),
    linkedBodyId: String(raw.linkedBodyId || ""),
    linkedWorldId: String(raw.linkedWorldId || ""),
    pocketSystemId: String(raw.pocketSystemId || ""),
    intelNodeIds: Array.isArray(raw.intelNodeIds) ? [...new Set(raw.intelNodeIds.map(String).filter(Boolean))] : [],
    intelEdgeIds: Array.isArray(raw.intelEdgeIds) ? [...new Set(raw.intelEdgeIds.map(String).filter(Boolean))] : [],
    intelGranted: Boolean(raw.intelGranted),
    special: raw.special && typeof raw.special === "object" ? {
      archetypeKey: String(raw.special.archetypeKey || ""),
      category: String(raw.special.category || "Особая территория"),
      icon: String(raw.special.icon || "fa-book-open"),
      color: String(raw.special.color || "#a86814"),
      halls: Array.isArray(raw.special.halls) ? raw.special.halls.map(String).filter(Boolean) : [],
      mechanics: String(raw.special.mechanics || ""),
      hook: String(raw.special.hook || "")
    } : null,
    veilMod: Number.isFinite(Number(raw.veilMod)) ? Number(raw.veilMod) : 0,
    enemyMod: Number.isFinite(Number(raw.enemyMod)) ? Number(raw.enemyMod) : 0,
    notes: String(raw.notes || ""),
    gmNotes: String(raw.gmNotes || "")
  };
}

export function normalizeEdge(raw, nodeMap) {
  if (!raw || typeof raw !== "object") return null;
  const a = String(raw.a || "");
  const b = String(raw.b || "");
  if (!a || !b || a === b) return null;
  if (nodeMap && (!nodeMap.has(a) || !nodeMap.has(b))) return null;
  const nA = nodeMap?.get(a), nB = nodeMap?.get(b);
  const isNexusLink = Boolean(raw.isNexusLink);
  // Строгий запрет нексус-связей с варп-разломами и дольменными вратами
  if (isNexusLink && nodeMap && !canConnectNexusLink(nA, nB)) return null;
  const widthClass = CORRIDOR_WIDTHS[raw.widthClass] ? raw.widthClass : "medium";
  const stability = WEBWAY_STABILITY[raw.stability] ? raw.stability : "stable";
  return {
    id: String(raw.id || makeWebwayId("we")),
    a,
    b,
    widthClass,
    stability,
    isNexusLink,
    isDeadEnd: nodeMap ? Boolean(nA?.deadEnd || nB?.deadEnd) : Boolean(raw.isDeadEnd),
    revealed: isNexusLink ? Boolean(raw.revealed) : raw.revealed !== false,
    scoutedByTerminal: Boolean(raw.scoutedByTerminal),
    gmOnly: Boolean(raw.gmOnly),
    bend: Number.isFinite(Number(raw.bend)) ? Math.max(-140, Math.min(140, Number(raw.bend))) : 0,
    notes: String(raw.notes || "")
  };
}

export function normalizeZone(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = WEBWAY_ZONE_KINDS[raw.kind] ? raw.kind : "breached";
  const def = WEBWAY_ZONE_KINDS[kind];
  return {
    id: String(raw.id || makeWebwayId("wz")),
    kind,
    name: String(raw.name || def.label).trim(),
    x: Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : 1100,
    y: Number.isFinite(Number(raw.y)) ? Math.round(Number(raw.y)) : 1100,
    z: (raw.z != null && raw.z !== "" && Number.isFinite(Number(raw.z)))
      ? Math.max(-1400, Math.min(1400, Math.round(Number(raw.z))))
      : null,
    rx: Math.max(70, Math.min(900, Math.round(Number(raw.rx) || 210))),
    ry: Math.max(60, Math.min(700, Math.round(Number(raw.ry) || 160))),
    rot: Number.isFinite(Number(raw.rot)) ? Number(raw.rot) : 0,
    veilShift: Number.isFinite(Number(raw.veilShift)) ? Number(raw.veilShift) : def.veilShift,
    enemyMult: Number.isFinite(Number(raw.enemyMult)) ? Number(raw.enemyMult) : def.enemyMult,
    navMod: Number.isFinite(Number(raw.navMod)) ? Number(raw.navMod) : def.navMod,
    revealed: raw.revealed !== false,
    gmOnly: Boolean(raw.gmOnly),
    desc: String(raw.desc || def.desc)
  };
}

export function normalizeWebway(raw) {
  const base = blankWebway(raw || {});
  if (!raw || typeof raw !== "object") return base;
  base.enabled = raw.enabled !== false;
  base.seed = String(raw.seed || "");
  const nodes = [];
  const nodeMap = new Map();
  const idRemap = new Map();
  let primaryVaultId = "";
  for (const n of (Array.isArray(raw.nodes) ? raw.nodes : [])) {
    const nn = normalizeNode(n);
    if (!nn || nodeMap.has(nn.id)) continue;
    // Канонический инвариант: «Свод Тысячи Троп» всегда один на всю Паутину (дубли сливаются в первичный узел)
    if (isVaultOfThousandPaths(nn)) {
      if (primaryVaultId) {
        idRemap.set(nn.id, primaryVaultId);
        continue;
      }
      primaryVaultId = nn.id;
    }
    nodeMap.set(nn.id, nn);
    nodes.push(nn);
  }
  const remapId = id => idRemap.get(id) || id;
  if (idRemap.size) {
    for (const nn of nodes) {
      if (nn.intelNodeIds?.length) {
        nn.intelNodeIds = [...new Set(nn.intelNodeIds.map(remapId).filter(x => x !== nn.id && nodeMap.has(x)))];
      }
    }
  }
  const edges = [];
  const edgeIds = new Set();
  const edgePairKeys = new Set();
  for (const e of (Array.isArray(raw.edges) ? raw.edges : [])) {
    if (!e || typeof e !== "object") continue;
    const remapped = idRemap.size ? { ...e, a: remapId(String(e.a || "")), b: remapId(String(e.b || "")) } : e;
    const ne = normalizeEdge(remapped, nodeMap);
    if (!ne || edgeIds.has(ne.id)) continue;
    if (idRemap.size) {
      const pk = `${ne.a < ne.b ? `${ne.a}|${ne.b}` : `${ne.b}|${ne.a}`}|${ne.isNexusLink ? 1 : 0}`;
      if (edgePairKeys.has(pk)) continue;
      edgePairKeys.add(pk);
    }
    edgeIds.add(ne.id);
    edges.push(ne);
  }
  const zones = [];
  const zoneIds = new Set();
  for (const z of (Array.isArray(raw.zones) ? raw.zones : [])) {
    const nz = normalizeZone(z);
    if (nz && !zoneIds.has(nz.id)) {
      zoneIds.add(nz.id);
      zones.push(nz);
    }
  }
  base.nodes = nodes;
  base.edges = edges;
  base.zones = zones;
  const dioramas = {};
  if (raw.dioramas && typeof raw.dioramas === "object" && !Array.isArray(raw.dioramas)) {
    for (const [k, dRaw] of Object.entries(raw.dioramas)) {
      if (!k || !dRaw || typeof dRaw !== "object") continue;
      const targetKey = k === "commorragh" ? "commorragh" : remapId(k);
      if (dioramas[targetKey]) continue;
      if (targetKey !== "commorragh" && nodes.length && !nodeMap.has(targetKey)) continue;
      dioramas[targetKey] = normalizeDioramaData(dRaw, targetKey);
    }
  }
  base.dioramas = dioramas;
  return base;
}

/** Проверка попадания точки (x, y) внутрь повёрнутой эллиптической зоны Паутины. */
export function pointInWebwayZone(x, y, z) {
  if (!z) return false;
  const dx = x - z.x;
  const dy = y - z.y;
  const c = Math.cos(-(z.rot || 0));
  const s = Math.sin(-(z.rot || 0));
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const rx = Math.max(1, z.rx || 1);
  const ry = Math.max(1, z.ry || 1);
  return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1.0;
}

/** Вычислить совокупные условия (Завеса, множитель врагов, Навигация) в узле с учётом всех зон. */
export function computeNodeConditions(W, node) {
  if (!node) return { veilShift: 0, enemyMult: 1, navMod: 0, zones: [] };
  const st = WEBWAY_STABILITY[node.stability] || WEBWAY_STABILITY.stable;
  let veilShift = st.veilShift + (Number(node.veilMod) || 0);
  let enemyMult = st.enemyMult + (Number(node.enemyMod) || 0);
  let navMod = st.navMod;
  const zones = [];
  for (const z of (W?.zones || [])) {
    if (pointInWebwayZone(node.x, node.y, z)) {
      zones.push(z);
      veilShift += Number(z.veilShift) || 0;
      enemyMult *= Number(z.enemyMult) || 1;
      navMod += Number(z.navMod) || 0;
    }
  }
  if (node.kind === "warpRift") {
    veilShift += 4;
    enemyMult *= 1.5;
  } else if (node.kind === "dolmenGate") {
    veilShift -= 2;
  } else if (node.special?.archetypeKey === "wraithboneGarden") {
    veilShift -= 2;
  }
  return {
    veilShift: Math.round(veilShift),
    enemyMult: Math.round(Math.max(0.25, enemyMult) * 100) / 100,
    navMod: Math.round(navMod),
    zones
  };
}

/**
 * Проекция видимости Паутины для ГМа или Игрока (анти-спойлер):
 * - ГМ (при !asPlayer) видит всё: скрытые нексус-нити, тупики, gmOnly-узлы и зоны.
 * - Игрок (или ГМ в режиме «Глазами игрока») НЕ видит:
 *   • gmOnly узлы/коридоры/зоны;
 *   • нексус-линии (`isNexusLink && !revealed`);
 *   • неразведанные узлы/коридоры (`!revealed && !scoutedByTerminal`);
 *   • если коридор ведёт в тупик (`deadEnd && !deadEndRevealed`), конец маскируется как «Неизведанный проход (?)»!
 */
export function projectWebwayView(W, { isGM = false, asPlayer = false } = {}) {
  const showAll = Boolean(isGM && !asPlayer);
  if (showAll) {
    return {
      nodes: W.nodes.map(n => ({ ...n, _maskedDeadEnd: false })),
      edges: W.edges.map(e => ({ ...e })),
      zones: W.zones.map(z => ({ ...z }))
    };
  }
  const visNodeIds = new Set();
  const visNodes = [];
  const rawById = new Map(W.nodes.map(n => [n.id, n]));

  // Первый проход: явно открытые или разведанные терминалом узлы
  for (const n of W.nodes) {
    if (n.gmOnly) continue;
    if (n.revealed || n.scoutedByTerminal) {
      visNodeIds.add(n.id);
    }
  }

  // Второй проход: видимые коридоры (кроме скрытых нексус-линий)
  const visEdges = [];
  const fogEndIds = new Set();
  for (const e of W.edges) {
    if (e.gmOnly) continue;
    if (e.isNexusLink && !e.revealed) continue; // Нексус-линии невидимы игрокам!
    if (!(e.revealed || e.scoutedByTerminal)) continue;
    // Если коридор известен — показываем его; неразведанный конец маскируется как «неизведанный проход»!
    const nA = rawById.get(e.a);
    const nB = rawById.get(e.b);
    if (!nA || !nB || nA.gmOnly || nB.gmOnly) continue;
    if (!visNodeIds.has(e.a)) fogEndIds.add(e.a);
    if (!visNodeIds.has(e.b)) fogEndIds.add(e.b);
    visEdges.push({ ...e });
  }

  const scrubMaskedNode = n => ({
    ...n,
    z: null,
    kind: "junction",
    name: "Неизведанный проход",
    stability: "stable",
    owner: "",
    special: null,
    deadEnd: false,
    deadEndRevealed: false,
    linkedSystemId: "",
    linkedBodyId: "",
    linkedWorldId: "",
    pocketSystemId: "",
    intelNodeIds: [],
    intelEdgeIds: [],
    intelGranted: false,
    veilMod: 0,
    enemyMod: 0,
    notes: "",
    gmNotes: "",
    _maskedDeadEnd: true
  });

  for (const n of W.nodes) {
    if (n.gmOnly) continue;
    if (visNodeIds.has(n.id)) {
      const maskedDeadEnd = Boolean(n.deadEnd && !n.deadEndRevealed);
      if (maskedDeadEnd) {
        visNodes.push(scrubMaskedNode(n));
      } else {
        visNodes.push({
          ...n,
          gmNotes: "",
          intelNodeIds: n.intelGranted ? n.intelNodeIds : [],
          intelEdgeIds: n.intelGranted ? n.intelEdgeIds : [],
          special: n.special ? { ...n.special, hook: "" } : null,
          _maskedDeadEnd: false
        });
      }
    } else if (fogEndIds.has(n.id)) {
      visNodes.push(scrubMaskedNode(n));
    }
  }

  const visZones = W.zones.filter(z => !z.gmOnly && z.revealed).map(z => ({ ...z }));
  return { nodes: visNodes, edges: visEdges, zones: visZones };
}

/** Применить выдачу разведданных с Терминала Паутины: открывает привязанные узлы и коридоры игрокам. */
export function revealTerminalIntel(W, terminalId) {
  const term = W.nodes.find(n => n.id === terminalId && n.kind === "terminal");
  if (!term) return { nodesRevealed: 0, edgesRevealed: 0 };
  const nSet = new Set(term.intelNodeIds || []);
  const eSet = new Set(term.intelEdgeIds || []);
  let nodesRevealed = 0, edgesRevealed = 0;
  for (const n of W.nodes) {
    if (nSet.has(n.id)) {
      if (!n.revealed || !n.scoutedByTerminal) nodesRevealed++;
      n.revealed = true;
      n.scoutedByTerminal = true;
      n.gmOnly = false;
    }
  }
  for (const e of W.edges) {
    if (eSet.has(e.id) && !e.isNexusLink) {
      if (!e.revealed || !e.scoutedByTerminal) edgesRevealed++;
      e.revealed = true;
      e.scoutedByTerminal = true;
      e.gmOnly = false;
    }
  }
  term.intelGranted = true;
  term.revealed = true;
  return { nodesRevealed, edgesRevealed };
}

/** Автоматически подобрать кластер разведданных для Терминала в радиусе `hops` шагов (без нексус-линий и тупиков). */
export function autoCollectTerminalIntel(W, terminalId, hops = 2) {
  const adj = new Map();
  for (const e of W.edges) {
    if (e.isNexusLink) continue;
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a).push({ to: e.b, edge: e });
    adj.get(e.b).push({ to: e.a, edge: e });
  }
  const byId = new Map(W.nodes.map(n => [n.id, n]));
  const visited = new Set([terminalId]);
  const intelNodes = new Set();
  const intelEdges = new Set();
  let frontier = [terminalId];
  for (let d = 0; d < hops; d++) {
    const next = [];
    for (const cur of frontier) {
      for (const { to, edge } of (adj.get(cur) || [])) {
        if (edge.gmOnly) continue;
        const nb = byId.get(to);
        if (!nb || nb.gmOnly) continue;
        intelEdges.add(edge.id);
        if (!visited.has(to)) {
          visited.add(to);
          // Тупики всё равно остаются загадкой, пока отряд не дойдёт лично!
          if (!nb.deadEnd) intelNodes.add(to);
          next.push(to);
        }
      }
    }
    frontier = next;
  }
  return { nodeIds: [...intelNodes], edgeIds: [...intelEdges] };
}

/**
 * Поиск кратчайшего маршрута по Паутине с учётом габарита отряда (`minWidth`: "narrow"|"medium"|"giant"),
 * запечатанных коридоров и прав видимости.
 */
export function findWebwayPath(W, fromId, toId, {
  minWidth = "narrow",
  allowSealed = false,
  allowNexus = true,
  isGM = true,
  asPlayer = false
} = {}) {
  if (!fromId || !toId || fromId === toId) return null;
  const view = projectWebwayView(W, { isGM, asPlayer });
  const minRank = CORRIDOR_WIDTHS[minWidth]?.rank || 1;
  const nodeMap = new Map(view.nodes.map(n => [n.id, n]));
  if (!nodeMap.has(fromId) || !nodeMap.has(toId)) return null;

  const adj = new Map();
  for (const e of view.edges) {
    if (!allowNexus && e.isNexusLink) continue;
    if (!allowSealed && e.stability === "sealed") continue;
    const rank = CORRIDOR_WIDTHS[e.widthClass]?.rank || 1;
    if (rank < minRank) continue;
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    const nA = nodeMap.get(e.a), nB = nodeMap.get(e.b);
    if (!nA || !nB) continue;
    const baseDist = Math.hypot(nA.x - nB.x, nA.y - nB.y);
    const weight = e.isNexusLink ? baseDist * 0.35 : (e.stability === "breached" ? baseDist * 1.45 : baseDist);
    adj.get(e.a).push({ to: e.b, edge: e, weight });
    adj.get(e.b).push({ to: e.a, edge: e, weight });
  }

  const distMap = new Map([[fromId, 0]]);
  const prev = new Map();
  const done = new Set();
  const queue = [{ id: fromId, d: 0 }];

  while (queue.length) {
    queue.sort((x, y) => x.d - y.d);
    const cur = queue.shift();
    if (done.has(cur.id)) continue;
    done.add(cur.id);
    if (cur.id === toId) break;
    for (const step of (adj.get(cur.id) || [])) {
      if (done.has(step.to)) continue;
      const nd = cur.d + step.weight;
      if (nd < (distMap.get(step.to) ?? Infinity)) {
        distMap.set(step.to, nd);
        prev.set(step.to, { from: cur.id, edge: step.edge });
        queue.push({ id: step.to, d: nd });
      }
    }
  }
  if (!prev.has(toId)) return null;

  const nodeIds = [];
  const edgeIds = [];
  let breachedCount = 0;
  let nexusHops = 0;
  let cur = toId;
  while (cur) {
    nodeIds.unshift(cur);
    const step = prev.get(cur);
    if (!step) break;
    edgeIds.unshift(step.edge.id);
    if (step.edge.stability === "breached") breachedCount++;
    if (step.edge.isNexusLink) nexusHops++;
    cur = step.from;
  }
  return {
    nodeIds,
    edgeIds,
    hops: edgeIds.length,
    breachedCount,
    nexusHops,
    minWidth
  };
}

/** Создать смещённую копию узла Паутины с уникальным ID и названием (без копирования связей). */
export function duplicateWebwayNode(W, nodeId) {
  if (!W || !nodeId) return null;
  const src = (W.nodes || []).find(n => n.id === nodeId);
  if (!src) return null;
  const cw = W.width || 2400, ch = W.height || 1500;
  const pad = 110;
  const x = Math.max(pad, Math.min(cw - pad, Math.round(src.x + 90)));
  const y = Math.max(pad, Math.min(ch - pad, Math.round(src.y + 68)));
  const used = new Set((W.nodes || []).map(n => n.name));
  let name;
  if (isVaultOfThousandPaths(src)) {
    used.add(VAULT_OF_THOUSAND_PATHS_NAME);
    name = generateNodeName(src.kind, Math.random, used);
  } else {
    name = `${src.name} (копия)`;
    let idx = 2;
    while (used.has(name)) name = `${src.name} (${idx++})`;
  }
  const clone = {
    ...src,
    id: makeWebwayId("wn"),
    x,
    y,
    name,
    linkedSystemId: "",
    linkedBodyId: "",
    linkedWorldId: "",
    pocketSystemId: "",
    intelNodeIds: [],
    intelEdgeIds: [],
    intelGranted: false,
    special: src.special ? { ...src.special, halls: [...(src.special.halls || [])] } : null
  };
  W.nodes.push(clone);
  return clone;
}

/** Мягкое силовое 3D-раздвижение тесно стоящих узлов Паутины внутри объёмной сферы. */
export function relaxWebwayLayout(W, { iterations = 20, minDist = 190 } = {}) {
  const nodes = W?.nodes || [];
  if (nodes.length < 2) return 0;
  const cw = W.width || WEBWAY_DEFAULT_W, ch = W.height || WEBWAY_DEFAULT_H;
  const cx = cw * 0.5, cy = ch * 0.5;
  const maxR = Math.min(webwaySphereRadius(W) * 0.84, Math.max(cw, ch) * 0.45);
  const padX = 110, padY = 110;
  const before = nodes.map(n => [n.x, n.y, n.z]);
  const curZ = nodes.map(n => nodeWorldY(n, W));

  for (let it = 0; it < iterations; it++) {
    const fx = new Float64Array(nodes.length);
    const fy = new Float64Array(nodes.length);
    const fz = new Float64Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        let dx = nodes[j].x - nodes[i].x;
        let dy = nodes[j].y - nodes[i].y;
        let dz = curZ[j] - curZ[i];
        let d2 = Math.hypot(dx, dy);
        let d = Math.hypot(dx, dy, dz);
        if (d < 0.01) { dx = 1; dy = 0.5; dz = 0.7; d2 = 1.118; d = Math.hypot(dx, dy, dz); }
        if (d < minDist) {
          const push = ((minDist - d) / minDist) * 32;
          const ux = (dx / d) * push;
          const uy = (dy / d) * push;
          const uz = (dz / d) * push;
          fx[i] -= ux; fy[i] -= uy; fz[i] -= uz;
          fx[j] += ux; fy[j] += uy; fz[j] += uz;
        } else if (d2 < minDist * 0.55) {
          if (d2 < 0.01) { dx = 1; dy = 0.5; d2 = 1.118; }
          const push2 = ((minDist * 0.55 - d2) / (minDist * 0.55)) * 22;
          const ux = (dx / d2) * push2;
          const uy = (dy / d2) * push2;
          fx[i] -= ux; fy[i] -= uy;
          fx[j] += ux; fy[j] += uy;
        }
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      let wx = (nodes[i].x - cx) + fx[i];
      let wz = (nodes[i].y - cy) + fy[i];
      let wy = curZ[i] + fz[i];
      const rad3 = Math.hypot(wx, wy, wz);
      if (rad3 > maxR && rad3 > 1) {
        const s = maxR / rad3;
        wx *= s; wy *= s; wz *= s;
      }
      nodes[i].x = Math.max(padX, Math.min(cw - padX, Math.round(cx + wx)));
      nodes[i].y = Math.max(padY, Math.min(ch - padY, Math.round(cy + wz)));
      curZ[i] = Math.round(wy);
      nodes[i].z = curZ[i];
    }
  }
  let moved = 0;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].x !== before[i][0] || nodes[i].y !== before[i][1] || nodes[i].z !== before[i][2]) moved++;
  }
  return moved;
}

/**
 * Равномерно распределить узлы и зоны существующей Паутины по всему 3D-объёму голографического шара
 * (метод Фибоначчи-сферы + сферические эшелоны: Нексусы в ядре, города/хабы/развилки в объёме, Врата по внешней оболочке).
 */
export function distributeWebwayInSphere(W) {
  const nodes = W?.nodes || [];
  if (!nodes.length) return 0;
  const span = Math.max(W.width || WEBWAY_DEFAULT_W, W.height || WEBWAY_DEFAULT_H, 2200);
  W.width = span;
  W.height = span;
  const cx = span * 0.5, cy = span * 0.5;
  const R = webwaySphereRadius(W);
  const maxR = R * 0.84;
  const golden = Math.PI * (3 - Math.sqrt(5));

  const nCount = nodes.length;
  for (let i = 0; i < nCount; i++) {
    const n = nodes[i];
    const t = (i + 0.5) / nCount;
    const theta = golden * i * 1.37;
    const isDark = n.owner === "drukhari" || n.owner === "daemons";

    let cosPhi = 1 - 2 * t; // равномерно от +1 (северный полюс) до -1 (южный полюс)
    let radFrac;
    if (n.kind === "nexus") {
      radFrac = nCount <= 2 ? 0.12 : (0.14 + (i % 3) * 0.08);
      cosPhi = 0.25 + (i % 2) * 0.35;
    } else if (n.kind === "webwayGate" || n.kind === "warpRift" || n.kind === "dolmenGate") {
      radFrac = 0.72 + ((i * 37) % 13) * 0.011;
      if (n.kind === "warpRift" || n.kind === "dolmenGate") {
        cosPhi = -0.18 - Math.abs(cosPhi) * 0.68;
      }
    } else if (n.kind === "city" || n.kind === "special" || n.kind === "pocket") {
      radFrac = 0.44 + ((i * 29) % 17) * 0.018;
      if (isDark) cosPhi = -0.22 - Math.abs(cosPhi) * 0.65;
    } else {
      radFrac = 0.30 + ((i * 43) % 23) * 0.022;
      if (isDark) cosPhi = -0.15 - Math.abs(cosPhi) * 0.65;
    }

    const r = maxR * Math.min(0.86, radFrac);
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const wx = r * sinPhi * Math.cos(theta);
    const wz = r * sinPhi * Math.sin(theta);
    const wy = r * cosPhi;
    n.x = Math.max(120, Math.min(span - 120, Math.round(cx + wx)));
    n.y = Math.max(120, Math.min(span - 120, Math.round(cy + wz)));
    n.z = Math.round(wy);
  }

  // Привязываем зоны к ближайшим подходящим узлам по всему 3D-шару
  const zones = W.zones || [];
  for (let zi = 0; zi < zones.length; zi++) {
    const z = zones[zi];
    const match = nodes.find(n =>
      (z.kind === "warpTear" && n.kind === "warpRift")
      || (z.kind === "necronNull" && n.kind === "dolmenGate")
    ) || nodes[(zi * 5) % nodes.length];
    if (match) {
      z.x = match.x;
      z.y = match.y;
      z.z = match.z;
    }
  }
  relaxWebwayLayout(W, { iterations: 16, minDist: 210 });
  return nodes.length;
}
