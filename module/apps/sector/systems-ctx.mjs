// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — сбор контекста систем, маршруты, регионы и сокет флота.
// ════════════════════════════════════════════════════════════════════════

import { SYSTEM_FEATURES, INHABITANTS, RESOURCE_TYPES } from "../../constants/star-system.mjs";
import { JOURNEY_DURATION } from "../../constants/warp-travel.mjs";
import { effRes, visibleImps } from "../../constants/star-view.mjs";
import { fleetList, canCommand, orbitShip } from "../sector-fleet.mjs";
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
      // Ресурсы — как в «Сводке» листа: база + видимые зрителю улучшения.
      const res = {};
      for (const b of visBodies) {
        for (const [k, v] of Object.entries(effRes(b.system, visibleImps(b.system, isGM)))) {
          if (Number(v) > 0 && RESOURCE_TYPES[k]) res[k] = (res[k] || 0) + Number(v);
        }
      }
      const inh = (s.inhabitants || []).filter(k => INHABITANTS[k]);
      return {
        id: a.id, name: a.name, actor: a,
        region: (s.region || "").trim(), sector: (s.sector || "").trim(),
        discovered: (a.ownership?.default ?? 0) >= L.OBSERVER,
        prot: !!s.inProtectorate, capital: capital === a.id, key: !!fl.key, lost: !!fl.lost, journal: fl.journal || "",
        canOpen: a.testUserPermission(game.user, L.OBSERVER),
        starClass: starClasses[0] || "yellowDwarf", starClasses, nStars: Math.max(1, stars.length || der.stars || 1),
        starConfig: s.starConfig || "",
        total: der.total ?? bodies.length, habitable: der.habitable ?? 0, counts: der.counts || {},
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
    if (sub && a.system.region !== sub.name) upd["system.region"] = sub.name;
    if (sec && a.system.sector !== sec.name) upd["system.sector"] = sec.name;
    if (Object.keys(upd).length) updates.push({ _id: a.id, ...upd });
  }
  if (updates.length) await Actor.updateDocuments(updates);
}

/** Действие игрока над своим кораблём — исполняет активный Мастер (сокет). */
export function fleetRequest(op, payload) {
  game.socket.emit("system.warhammer-dbc", { action: "sectorFleet", op, ...payload, userId: game.user.id });
}

/** Обработчик сокета на стороне активного Мастера (см. warhammer-dbc.mjs). */
export async function handleSectorFleetSocket(data, requester) {
  if (!game.user.isGM) return;
  const A = atlas();
  const shipId = data.op === "plan" ? data.plan?.ship : data.ship;
  const ship = game.actors.get(shipId);
  if (!ship || !A.ships[shipId] || !canCommand(ship, requester)) return;
  if (data.op === "plan") {
    const pl = data.plan;
    if (!pl?.legs?.length || pl.legs[0].a !== A.ships[shipId].sys) return;
    A.plan = { ...pl, by: requester.id };
    await saveAtlas(A);
    ui.notifications.info(`${requester.name} проложил курс «${ship.name}» → ${game.actors.get(pl.to)?.name || "?"}. Карта сектора → корабль → «Начать варп-переход».`);
  } else if (data.op === "clearPlan") {
    if (A.plan?.ship === shipId) { A.plan = null; await saveAtlas(A); }
  } else if (data.op === "orbit") {
    const sysA = game.actors.get(data.sys);
    if (sysA?.items.get(data.body)) await orbitShip({ A, saveAtlas }, shipId, sysA, data.body);
  }
}
