// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — сбор контекста систем, маршруты, регионы и сокет флота.
// ════════════════════════════════════════════════════════════════════════

import { SYSTEM_FEATURES, INHABITANTS, RESOURCE_TYPES } from "../../constants/star-system.mjs";
import { JOURNEY_DURATION } from "../../constants/warp-travel.mjs";
import { effRes, visibleImps } from "../../constants/star-view.mjs";
import { fleetList, canCommand, orbitShip, planCourse } from "../sector-fleet.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { NS, ROUTE_KINDS, atlas, saveAtlas } from "./state-storage.mjs";
import { dist, inPoly } from "./geometry.mjs";

/** Список видимых пользователю звёздных систем со сводкой тел, ресурсов и флагов. */
export function systemsData(A) {
  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const isGM = game.user.isGM;
  const capital = (game.settings.get(NS, "protectorateCapital") || "").split(".")[0];
  return game.actors.filter(a => a.type === "starSystem")
    .filter(a => isGM || a.testUserPermission(game.user, L.OBSERVER))
    .map(a => {
      const s = a.system, der = s.derived || {}, fl = A.flags[a.id] || {};
      const bodies = a.items.filter(i => i.type === "celestialBody");
      const stars = bodies.filter(b => b.system.bodyType === "star");
      const starClasses = stars.map(b => b.system.starClass).filter(Boolean);
      const visBodies = isGM ? bodies : bodies.filter(b => b.system.scouted);
      // Ресурсы и счётчики — без утечки неразведанных тел игрокам.
      const res = {};
      const visCounts = {};
      let visHab = 0;
      for (const b of visBodies) {
        const bt = b.system.bodyType || "other";
        visCounts[bt] = (visCounts[bt] || 0) + 1;
        if (["planet", "moon"].includes(bt) && ["liquidWater", "limitedEcosystem", "verdant"].includes(b.system.habitability)) visHab++;
        for (const [k, v] of Object.entries(effRes(b.system, visibleImps(b.system, isGM)))) {
          if (Number(v) > 0 && RESOURCE_TYPES[k]) res[k] = (res[k] || 0) + Number(v);
        }
      }
      const inh = (s.inhabitants || []).filter(k => INHABITANTS[k]);
      return {
        id: a.id, name: a.name, actor: a,
        region: (s.region || "").trim(), sector: (s.sector || "").trim(),
        discovered: (a.ownership?.default ?? 0) >= L.OBSERVER,
        prot: !!s.inProtectorate, capital: capital === a.id, key: !!fl.key, lost: !!fl.lost, journal: fl.journal || s.journalUuid || "",
        canOpen: a.testUserPermission(game.user, L.OBSERVER),
        starClass: starClasses[0] || "yellowDwarf", starClasses, nStars: Math.max(1, stars.length || der.stars || 1),
        starConfig: s.starConfig || "",
        total: isGM ? (der.total ?? bodies.length) : visBodies.length,
        habitable: isGM ? (der.habitable ?? 0) : visHab,
        counts: isGM ? (der.counts || {}) : visCounts,
        features: (s.systemFeatures || []).filter(k => SYSTEM_FEATURES[k]),
        inhabitants: inh, chaos: inh.includes("heretics"), xenos: inh.includes("xenos"),
        desc: s.description || "", gmNotes: isGM ? (s.gmNotes || "") : "",
        res, signals: isGM ? bodies.filter(b => b.system.signal).length : 0,
        scoutedBodies: bodies.filter(b => b.system.scouted).length,
        pos: A.pos[a.id] || null
      };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "ru"));
}

export function travelEstimate(route, nodes) {
  const a = nodes[route.a], b = nodes[route.b];
  if (!a?.pos || !b?.pos) return null;
  const d = dist(a.pos, b.pos);
  const sameSub = a.region && a.region === b.region;
  const row = (sameSub && d < 230) ? JOURNEY_DURATION[0] : sameSub ? JOURNEY_DURATION[1]
            : d < 900 ? JOURNEY_DURATION[2] : JOURNEY_DURATION[3];
  const k = ROUTE_KINDS[route.kind] || ROUTE_KINDS.stable;
  return { formula: row.formula, ex: row.ex, mult: k.mult, note: k.note };
}

/** Снимок контекста карты сектора для рендера, инспектора и интерактивности. */
export function buildCtx() {
  const A = atlas();
  const systems = systemsData(A);
  const nodes = {};
  for (const s of systems) if (s.pos) nodes[s.id] = { id: s.id, kind: "system", name: s.name, pos: s.pos, region: s.region };
  for (const w of A.worlds) if (game.user.isGM || !w.gmOnly) nodes[w.id] = { id: w.id, kind: "world", name: w.name, pos: [w.x, w.y], region: w.sub || "" };
  const fleet = fleetList(A);
  return {
    A, systems, byId: Object.fromEntries(systems.map(s => [s.id, s])), nodes, fleet,
    fleetById: Object.fromEntries(fleet.map(f => [f.id, f])),
    sectorName: game.settings.get(NS, "defaultSector") || "Сектор"
  };
}

export function regionList(A) {
  return [...new Set([...(game.settings.get(NS, "regions") || []), ...A.subsectors.map(x => x.name)])]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, "ru"));
}

/** Системам внутри контуров субсекторов проставить субсектор (и сектор). */
export async function assignRegions(A, onlyId = null) {
  const updates = [];
  for (const a of game.actors.filter(x => x.type === "starSystem")) {
    if (onlyId && a.id !== onlyId) continue;
    const p = A.pos[a.id];
    if (!p) continue;
    const sub = [...A.subsectors].reverse().find(s => inPoly(p, s.poly));
    const sec = [...A.sectors].reverse().find(s => inPoly(p, s.poly));
    const upd = {};
    const nextReg = sub ? sub.name : "";
    if (a.system.region !== nextReg) upd["system.region"] = nextReg;
    if (sec && a.system.sector !== sec.name) upd["system.sector"] = sec.name;
    if (Object.keys(upd).length) updates.push({ _id: a.id, ...upd });
  }
  if (updates.length) await Actor.updateDocuments(updates);
}

/** Действие игрока над своим кораблём — исполняет активный Мастер (защищённый запрос). */
export function fleetRequest(op, payload = {}) {
  if (op === "plan" && payload?.plan && typeof payload.plan === "object") {
    const pl = payload.plan;
    const routeIds = Array.isArray(pl.legs) ? pl.legs.map(l => String(l?.routeId || "")).filter(Boolean) : [];
    return sendGmRequest("sectorFleet", {
      op: "plan",
      ship: String(pl.ship || payload.ship || ""),
      to: String(pl.to || payload.to || ""),
      direct: !!pl.direct,
      routeIds
    });
  }
  return sendGmRequest("sectorFleet", { op, ...payload });
}

/** Обработчик сокета на стороне активного Мастера (см. warhammer-dbc.mjs). */
export async function handleSectorFleetSocket(data, requester) {
  if (!game.user.isGM || (game.users?.activeGM && game.user !== game.users.activeGM)) return;
  if (!data || !requester) return;
  const A = atlas();
  const rawPlan = data.op === "plan" && data.plan && typeof data.plan === "object" ? data.plan : null;
  const shipId = data.op === "plan" ? String(data.ship || rawPlan?.ship || "") : String(data.ship || "");
  const ship = game.actors.get(shipId);
  if (!ship || !A.ships?.[shipId] || !canCommand(ship, requester)) return;
  if (data.op === "plan") {
    const from = A.ships[shipId].sys;
    const to = String(data.to || rawPlan?.to || "");
    const direct = !!(data.direct ?? rawPlan?.direct);
    if (!from || !to || from === to) return;

    // Строим узлы с учётом прав запросившего пользователя.
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const isReqGM = !!requester.isGM;
    const nodes = {};
    for (const a of game.actors.filter(x => x.type === "starSystem")) {
      if (!A.pos?.[a.id]) continue;
      if (!isReqGM && a.id !== from && !a.testUserPermission(requester, L.OBSERVER)) continue;
      nodes[a.id] = { id: a.id, kind: "system", name: a.name, pos: A.pos[a.id], region: (a.system.region || "").trim() };
    }
    for (const w of (A.worlds || [])) {
      if (!isReqGM && w.gmOnly) continue;
      nodes[w.id] = { id: w.id, kind: "world", name: w.name, pos: [w.x, w.y], region: w.sub || "" };
    }
    if (!nodes[from] || !nodes[to]) return;

    // Допустимые маршруты для запросившего пользователя (игрок не может использовать скрытые gmOnly маршруты).
    const allowedRoutes = (A.routes || []).filter(r => r && nodes[r.a] && nodes[r.b] && (isReqGM || !r.gmOnly));
    let routePool = allowedRoutes;

    // Если клиент указал routeIds — валидируем каждый отрезок против A.routes и проверяем связность from → to.
    const reqRouteIds = Array.isArray(data.routeIds)
      ? data.routeIds.map(id => String(id || "")).filter(Boolean)
      : (Array.isArray(rawPlan?.legs) ? rawPlan.legs.map(l => String(l?.routeId || "")).filter(Boolean) : []);
    if (!direct && reqRouteIds.length) {
      const byRouteId = new Map(allowedRoutes.map(r => [r.id, r]));
      const picked = [];
      const seen = new Set();
      let cur = from, validChain = true;
      for (const rid of reqRouteIds) {
        const r = byRouteId.get(rid);
        if (!r || seen.has(rid)) { validChain = false; break; }
        const next = r.a === cur ? r.b : r.b === cur ? r.a : null;
        if (!next) { validChain = false; break; }
        seen.add(rid);
        picked.push(r);
        cur = next;
      }
      if (validChain && cur === to && picked.length) routePool = picked;
    }

    // Полностью пересчитываем курс на стороне ГМа (формулы, дистанции, опасности зон A.zones).
    // Любые клиентские formula/hazards/kind/est полностью игнорируются.
    const plan = planCourse({ A: { ...A, routes: routePool }, nodes, inPoly }, from, to, { direct });
    if (!plan?.legs?.length) return;
    for (const leg of plan.legs) {
      if (leg.routeId) {
        const real = allowedRoutes.find(r =>
          r.id === leg.routeId && ((r.a === leg.a && r.b === leg.b) || (r.a === leg.b && r.b === leg.a))
        );
        if (!real) return;
      }
    }

    A.plan = { ...plan, ship: shipId, by: requester.id };
    await saveAtlas(A);
    ui.notifications.info(`${requester.name} проложил курс «${ship.name}» → ${nodes[to]?.name || game.actors.get(to)?.name || "?"}. Карта сектора → корабль → «Начать варп-переход».`);
  } else if (data.op === "clearPlan") {
    if (A.plan?.ship === shipId) { A.plan = null; await saveAtlas(A); }
  } else if (data.op === "orbit") {
    const sysA = game.actors.get(data.sys);
    const bodyId = data.body ? String(data.body) : "";
    if (sysA && A.ships[shipId].sys === sysA.id && (!bodyId || sysA.items.get(bodyId))) {
      await orbitShip({ A, saveAtlas }, shipId, sysA, bodyId);
    }
  } else if (data.op === "auspex") {
    const sysA = game.actors.get(data.sys);
    const body = sysA?.items.get(data.body);
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const canSeeSys = requester.isGM || sysA?.testUserPermission(requester, L.OBSERVER);
    if (sysA && canSeeSys && body?.type === "celestialBody" && A.ships[shipId]?.sys === sysA.id && !body.system.scouted) {
      await body.update({ "system.scouted": true });
    }
  }
}
