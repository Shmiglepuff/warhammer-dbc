// module/apps/protectorate/supply.mjs
// Логистическая сеть и линии снабжения Протектората (Дейкстра от Столицы).

import { SUPPLY_STATES } from "../../constants/protectorate.mjs";

export function computeSupplyNetwork({ systemIds = [], routes = [], capitalSysId = "", crises = [] } = {}) {
  const protSet = new Set(systemIds);
  const blockadedSys = new Set(crises.filter(c => c.effect?.blockaded && c.sysId).map(c => c.sysId));
  const supplyPenaltySys = new Map();
  for (const c of crises) {
    if (c.effect?.supplyPenalty && c.sysId) {
      supplyPenaltySys.set(c.sysId, Math.max(supplyPenaltySys.get(c.sysId) || 0, Number(c.effect.supplyPenalty) || 0));
    }
  }

  const bySystem = {};
  const corridorRouteIds = new Set();

  const hub = (capitalSysId && protSet.has(capitalSysId)) ? capitalSysId : (systemIds[0] || "");
  if (!hub) return { hub: "", bySystem, corridorRouteIds };

  const adj = new Map();
  const addEdge = (a, b, r) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, route: r, cost: r.kind === "stable" ? 1 : r.kind === "unstable" ? 2 : 3 });
  };
  for (const r of routes) {
    if (!r || r.kind === "uncharted" || r.blocked) continue;
    addEdge(r.a, r.b, r);
    addEdge(r.b, r.a, r);
  }

  const dist = new Map([[hub, { cost: 0, hops: 0, worst: "stable", prev: null, routeId: null }]]);
  const q = [hub];
  while (q.length) {
    q.sort((a, b) => dist.get(a).cost - dist.get(b).cost);
    const u = q.shift();
    if (blockadedSys.has(u)) continue;
    const du = dist.get(u);
    for (const e of (adj.get(u) || [])) {
      const nc = du.cost + e.cost;
      const worst = (du.worst === "perilous" || e.route.kind === "perilous") ? "perilous"
        : (du.worst === "unstable" || e.route.kind === "unstable") ? "unstable" : "stable";
      const cur = dist.get(e.to);
      if (!cur || nc < cur.cost) {
        dist.set(e.to, { cost: nc, hops: du.hops + 1, worst, prev: u, routeId: e.route.id || `${u}-${e.to}` });
        q.push(e.to);
      }
    }
  }

  for (const sid of systemIds) {
    const pen = supplyPenaltySys.get(sid) || 0;
    if (blockadedSys.has(sid)) {
      bySystem[sid] = { ...SUPPLY_STATES.blockade, hops: Infinity, connected: false, eff: SUPPLY_STATES.blockade.eff };
      continue;
    }
    if (sid === hub) {
      const eff = Math.max(0.4, SUPPLY_STATES.capital.eff - pen);
      bySystem[sid] = { ...SUPPLY_STATES.capital, hops: 0, connected: true, eff };
      continue;
    }
    const d = dist.get(sid);
    if (!d) {
      bySystem[sid] = { ...SUPPLY_STATES.isolated, hops: Infinity, connected: false, eff: Math.max(0.35, SUPPLY_STATES.isolated.eff - pen) };
      continue;
    }
    const baseSt = d.worst === "stable" ? SUPPLY_STATES.secure : SUPPLY_STATES.strained;
    const eff = Math.max(0.4, baseSt.eff - pen);
    bySystem[sid] = { ...baseSt, hops: d.hops, connected: true, eff };
    let cur = sid;
    while (cur && cur !== hub) {
      const step = dist.get(cur);
      if (!step) break;
      if (step.routeId) corridorRouteIds.add(step.routeId);
      cur = step.prev;
    }
  }

  return { hub, bySystem, corridorRouteIds };
}
