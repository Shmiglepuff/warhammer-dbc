// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — сбор контекста систем, маршруты, регионы и сокет флота.
// ════════════════════════════════════════════════════════════════════════

import { SYSTEM_FEATURES, INHABITANTS, RESOURCE_TYPES } from "../../constants/star-system.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";
import { effRes, visibleImps } from "../../constants/star-view.mjs";
import { fleetList, canCommand, orbitShip, moveShipFree, planCourse, legFormula } from "../sector-fleet.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import {
  NS, ROUTE_KINDS, PRIMARY_ID, D, atlas, rawEnvelope, atlasEntries,
  activeAtlasId, activeAtlasMeta, activeAtlasName, saveAtlasById,
  placedElsewhereSet, findAtlasIdForShip, listAtlasEntries, readAtlasFromEnvelope,
  isGmView, isActorVisibleInCurrentView
} from "./state-storage.mjs";
import { inPoly } from "./geometry.mjs";

function resolveSystemRole({ starClass, visBodies, inh, features, isGM, lost }) {
  if (lost) return "lost";
  if (starClass === "blackHole") return "blackHole";
  if (starClass === "whiteHole") return "whiteHole";
  if (starClass === "redHole") return "redHole";
  const wcSet = new Set(visBodies.map(b => b.system?.worldClass).filter(Boolean));
  const btSet = new Set(visBodies.map(b => b.system?.bodyType).filter(Boolean));
  const stationTxt = visBodies
    .filter(b => b.system?.bodyType === "station")
    .map(b => `${b.name || ""} ${b.system?.stationType || ""} ${b.system?.presence || ""}`)
    .join(" ");
  if (isGM && inh.includes("heretics")) return "chaos";
  if (wcSet.has("forge")) return "forge";
  if (wcSet.has("hive")) return "hive";
  if (wcSet.has("cardinal") || wcSet.has("shrine")) return "shrine";
  if (wcSet.has("fortress")) return "fortress";
  if (wcSet.has("agri")) return "agri";
  if (/навигатор|астропат|башня\s+влав?ств|маяк/i.test(stationTxt)) return "beacon";
  if (/верф|вольный\s+порт|фактория|док/i.test(stationTxt) && !features.includes("pirateDen")) return "shipyard";
  if (wcSet.has("industrial") || wcSet.has("quarry") || (inh.includes("mechanicus") && !inh.includes("imperium"))) return "forge";
  if (features.includes("pirateDen") || wcSet.has("penal")) return "pirate";
  if (inh.includes("xenos")) return "xenos";
  if (features.includes("ruinedEmpire") || features.includes("stellarAnomaly") || ["neutronStar", "pulsar", "magnetar", "greenStar", "violetStar", "darkStar", "prismaticStar", "wolfRayet"].includes(starClass)) return "ruins";
  if (btSet.has("station")) return "shipyard";
  return "";
}

function mapSystemActor(a, A, isGM, capital, L) {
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
  const features = (s.systemFeatures || []).filter(k => SYSTEM_FEATURES[k]);
  const primaryStar = stars[0] || null;
  const isStarless = stars.length === 0;
  const primaryClass = isStarless ? "starless" : (starClasses[0] || "yellowDwarf");
  const hasWarpRift = bodies.some(b => b.system.bodyType === "warpRift");
  const starApp = isStarless
    ? { starClass: "starless", starColorPreset: "", starCustomColor: "", hasCustomColor: false, hex: hasWarpRift ? "#d84688" : "#5a769e", customCssFilter: "", starSize: 0, sizeTier: 0, hasExplicitSize: false, sectorScale: 0.72 }
    : resolveStarAppearance(primaryStar || { system: { bodyType: "star", starClass: primaryClass } });
  const starsMeta = stars.map(st => {
    const a2 = resolveStarAppearance(st);
    return {
      starClass: a2.starClass,
      starColorPreset: a2.starColorPreset,
      starCustomColor: a2.starCustomColor,
      starColor: a2.hasCustomColor ? a2.hex : "",
      starSize: a2.starSize,
      sizeTier: a2.sizeTier
    };
  });
  const sysRole = resolveSystemRole({ starClass: primaryClass, visBodies, inh, features, isGM, lost: !!fl.lost });
  return {
    id: a.id, name: a.name, actor: a,
    region: (s.region || "").trim(), sector: (s.sector || "").trim(),
    discovered: (a.ownership?.default ?? 0) >= L.OBSERVER,
    prot: !!s.inProtectorate, capital: capital === a.id, key: !!fl.key, lost: !!fl.lost, journal: fl.journal || s.journalUuid || "",
    canOpen: isActorVisibleInCurrentView(a, L.OBSERVER),
    starClass: primaryClass, starClasses, starsMeta, nStars: stars.length,
    starless: isStarless,
    hasWarpRift,
    binaryInteraction: s.binaryInteraction || "none",
    starColorPreset: starApp.starColorPreset,
    starCustomColor: starApp.starCustomColor,
    starColor: starApp.hasCustomColor ? starApp.hex : (isStarless ? starApp.hex : ""),
    starFilter: starApp.customCssFilter || "",
    starSize: starApp.starSize,
    starSizeTier: starApp.sizeTier,
    starSectorScale: starApp.hasExplicitSize ? starApp.sectorScale : 0,
    starConfig: s.starConfig || "",
    role: (!isGM && sysRole === "chaos") ? "" : sysRole,
    total: isGM ? (der.total ?? bodies.length) : visBodies.length,
    habitable: isGM ? (der.habitable ?? 0) : visHab,
    counts: isGM ? (der.counts || {}) : visCounts,
    features,
    inhabitants: isGM ? inh : inh.filter(k => k !== "heretics"),
    chaos: isGM ? inh.includes("heretics") : false,
    xenos: inh.includes("xenos"),
    desc: s.description || "", gmNotes: isGM ? (s.gmNotes || "") : "",
    res, signals: isGM ? bodies.filter(b => b.system.signal).length : 0,
    scoutedBodies: bodies.filter(b => b.system.scouted).length,
    pos: A.pos[a.id] || null
  };
}

function collectSystemsPartition(A, { raw = rawEnvelope(), atlasId = activeAtlasId(), sectorName = activeAtlasName() } = {}) {
  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const isGM = isGmView();
  const capital = (game.settings.get(NS, "protectorateCapital") || "").split(".")[0];
  const elsewhere = placedElsewhereSet(raw, atlasId);
  const allEntries = listAtlasEntries(raw, { isGM: true });
  const multiSector = allEntries.length > 1;
  const activeNames = new Set(
    [sectorName, A.sectors?.[0]?.name].map(x => String(x || "").trim().toLowerCase()).filter(Boolean)
  );

  const systems = [];
  const pocketSystems = [];
  const otherSectorUnplaced = [];
  for (const a of game.actors.filter(x => x.type === "starSystem")) {
    if (!isGM && !isActorVisibleInCurrentView(a, L.OBSERVER)) continue;
    const placedHere = !!A.pos?.[a.id];
    if (!placedHere) {
      if (a.getFlag?.(NS, "webwayPocket")) {
        pocketSystems.push(mapSystemActor(a, A, isGM, capital, L));
        continue;
      }
      if (elsewhere.has(a.id)) continue;
      if (multiSector) {
        const sysSec = String(a.system?.sector || "").trim().toLowerCase();
        if (sysSec && !activeNames.has(sysSec)) {
          if (isGM) otherSectorUnplaced.push(mapSystemActor(a, A, isGM, capital, L));
          continue;
        }
      }
    }
    systems.push(mapSystemActor(a, A, isGM, capital, L));
  }
  systems.sort((x, y) => x.name.localeCompare(y.name, "ru"));
  pocketSystems.sort((x, y) => x.name.localeCompare(y.name, "ru"));
  otherSectorUnplaced.sort((x, y) => x.name.localeCompare(y.name, "ru"));
  return { systems, pocketSystems, otherSectorUnplaced };
}

/** Список видимых пользователю звёздных систем активного сектора. */
export function systemsData(A, opts = {}) {
  return collectSystemsPartition(A, opts).systems;
}

export function travelEstimate(route, nodes, A = null) {
  const a = nodes[route.a], b = nodes[route.b];
  if (!a?.pos || !b?.pos) return null;
  const row = legFormula(a, b, A);
  const k = ROUTE_KINDS[route.kind] || ROUTE_KINDS.stable;
  return { formula: row.formula, ex: row.ex, mult: k.mult, note: k.note };
}

/** Подобрать активный управляемый корабль для быстрых команд (ПКМ по звезде, панель мостика, «Курс сюда»). */
export function activeCommandShip(ctx) {
  const fleet = ctx?.fleet || [];
  const controllable = fleet.filter(f => f.canMove);
  if (!controllable.length) return null;
  const byId = id => controllable.find(f => f.id === id) || null;
  return (D.sel?.kind === "ship" && byId(D.sel.id))
    || (D.course && byId(D.course))
    || (D.activeShip && byId(D.activeShip))
    || (D.plan?.ship && byId(D.plan.ship))
    || (ctx?.A?.plan?.ship && byId(ctx.A.plan.ship))
    || controllable.find(f => f.rel === "player")
    || controllable[0];
}

/** Снимок контекста карты сектора для рендера, инспектора и интерактивности. */
export function buildCtx() {
  const raw = rawEnvelope();
  const atlases = atlasEntries();
  const activeId = activeAtlasId();
  const activeMeta = activeAtlasMeta();
  const A = atlas();
  const sectorName = activeMeta?.name || game.settings.get(NS, "defaultSector") || "Сектор";
  const { systems, pocketSystems, otherSectorUnplaced } = collectSystemsPartition(A, { raw, atlasId: activeId, sectorName });
  const isGM = isGmView();
  const nodes = {};
  for (const s of systems) if (s.pos) nodes[s.id] = { id: s.id, kind: "system", name: s.name, pos: s.pos, region: s.region };
  for (const w of A.worlds) if (isGM || !w.gmOnly) nodes[w.id] = { id: w.id, kind: "world", name: w.name, pos: [w.x, w.y], region: w.sub || "" };
  const fleet = fleetList(A, { isGM });
  return {
    A, systems, pocketSystems, otherSectorUnplaced,
    byId: Object.fromEntries([...pocketSystems, ...systems].map(s => [s.id, s])),
    nodes, fleet,
    fleetById: Object.fromEntries(fleet.map(f => [f.id, f])),
    sectorName,
    atlases,
    activeAtlasId: activeId,
    activeMeta
  };
}

/**
 * Актуальный список субсекторов для выпадающего меню инспектора системы.
 * Если на карте активного сектора есть контуры субсекторов — показываем только их
 * (удалённые и чужие субсекторы из глобальной настройки `regions` не засоряют список),
 * сохраняя `currentRegion` только как текущее выбранное значение самой системы.
 */
export function regionList(A, currentRegion = "") {
  const cur = String(currentRegion || "").trim();
  const atlasSubs = (Array.isArray(A?.subsectors) ? A.subsectors : [])
    .map(x => String(x?.name || "").trim())
    .filter(Boolean);
  const base = atlasSubs.length
    ? atlasSubs
    : (globalThis.game?.settings?.get?.(NS, "regions") || [])
      .map(x => String(x || "").trim())
      .filter(Boolean);
  if (cur) base.push(cur);
  return [...new Set(base)].sort((a, b) => a.localeCompare(b, "ru"));
}

/** Собрать все актуальные имена субсекторов во всех секторах конверта `sectorAtlas`. */
export function collectEnvelopeSubsectorNames(raw) {
  const names = new Set();
  const scan = (a) => {
    if (!a || !Array.isArray(a.subsectors)) return;
    for (const sb of a.subsectors) {
      const n = String(sb?.name || "").trim();
      if (n) names.add(n);
    }
  };
  scan(raw);
  const extraAtl = raw?._extra || raw?.atlases;
  if (extraAtl && typeof extraAtl === "object") {
    for (const a of Object.values(extraAtl)) scan(a);
  }
  return names;
}

/** Удалить из мировой настройки `regions` имена удалённых субсекторов, которых больше нет ни на одной карте. */
export async function pruneRegionsIfUnused(removedNames = [], raw = null) {
  if (!globalThis.game?.user?.isGM || !globalThis.game?.settings) return false;
  const toDrop = new Set((removedNames || []).map(x => String(x || "").trim()).filter(Boolean));
  if (!toDrop.size) return false;
  const stillUsed = collectEnvelopeSubsectorNames(raw ?? rawEnvelope());
  const prev = Array.isArray(game.settings.get(NS, "regions")) ? game.settings.get(NS, "regions") : [];
  const next = [...new Set(
    prev
      .map(x => String(x || "").trim())
      .filter(x => x && (!toDrop.has(x) || stillUsed.has(x)))
  )].sort((a, b) => a.localeCompare(b, "ru"));
  if (next.length === prev.length && next.every((v, i) => v === prev[i])) return false;
  await game.settings.set(NS, "regions", next);
  return true;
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
    const secName = sec?.name || (!a.system.sector ? activeAtlasName() : "");
    if (secName && a.system.sector !== secName) upd["system.sector"] = secName;
    if (Object.keys(upd).length) updates.push({ _id: a.id, ...upd });
  }
  if (updates.length) await Actor.updateDocuments(updates);
}

/** Действие игрока над своим кораблём — исполняет активный Мастер (защищённый запрос). */
export function fleetRequest(op, payload = {}) {
  const atlasId = activeAtlasId() || "";
  if (op === "plan" && payload?.plan && typeof payload.plan === "object") {
    const pl = payload.plan;
    const routeIds = Array.isArray(pl.legs) ? pl.legs.map(l => String(l?.routeId || "")).filter(Boolean) : [];
    return sendGmRequest("sectorFleet", {
      op: "plan",
      atlasId,
      ship: String(pl.ship || payload.ship || ""),
      to: String(pl.to || payload.to || ""),
      direct: !!pl.direct,
      routeIds
    });
  }
  return sendGmRequest("sectorFleet", { op, atlasId, ...payload });
}

/** Обработчик сокета на стороне активного Мастера (см. warhammer-dbc.mjs). */
export async function handleSectorFleetSocket(data, requester) {
  if (!game.user.isGM || (game.users?.activeGM && game.user !== game.users.activeGM)) return;
  if (!data || !requester) return;
  const raw = rawEnvelope();
  const rawPlan = data.op === "plan" && data.plan && typeof data.plan === "object" ? data.plan : null;
  const shipId = data.op === "plan" ? String(data.ship || rawPlan?.ship || "") : String(data.ship || "");
  const ship = game.actors.get(shipId);
  const priId = raw?._primaryMeta?.id || PRIMARY_ID;
  const foundAtlasId = shipId ? findAtlasIdForShip(raw, shipId) : priId;
  const hasShipInFound = foundAtlasId === priId
    ? !!raw?.ships?.[shipId]
    : !!raw?._extra?.[foundAtlasId]?.ships?.[shipId];
  const targetAtlasId = hasShipInFound ? foundAtlasId : (data.atlasId || foundAtlasId);
  const A = readAtlasFromEnvelope(raw, targetAtlasId);
  if (!ship || !A.ships?.[shipId] || !canCommand(ship, requester)) return;
  const saveTarget = (nextA) => saveAtlasById(targetAtlasId, nextA);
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
    const plan = planCourse({ A: { ...A, routes: routePool }, nodes, inPoly }, from, to, { direct, isGM: isReqGM });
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
    await saveTarget(A);
    ui.notifications.info(`${requester.name} проложил курс «${ship.name}» → ${nodes[to]?.name || game.actors.get(to)?.name || "?"}. Карта сектора → корабль → «Начать варп-переход».`);
  } else if (data.op === "clearPlan") {
    if (A.plan?.ship === shipId) { A.plan = null; await saveTarget(A); }
  } else if (data.op === "freeMove") {
    const to = String(data.to || "");
    if (!to) return;
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const isReqGM = !!requester.isGM;
    const from = A.ships[shipId]?.sys || "";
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
    if (!nodes[to]) return;
    const rawPath = Array.isArray(data.path) ? data.path.map(id => String(id || "")).filter(id => nodes[id]) : [];
    const safePath = rawPath.length >= 2 && rawPath.at(-1) === to && (!from || rawPath[0] === from) ? rawPath : null;
    await moveShipFree({ A, nodes, saveAtlas: saveTarget, ship }, shipId, to, { path: safePath, silent: true });
    ui.notifications?.info?.(`${requester.name} переместил «${ship.name}» → ${nodes[to].name} (без проверки).`);
  } else if (data.op === "orbit") {
    const sysA = game.actors.get(data.sys);
    const bodyId = data.body ? String(data.body) : "";
    if (sysA && A.ships[shipId].sys === sysA.id && (!bodyId || sysA.items.get(bodyId))) {
      await orbitShip({ A, saveAtlas: saveTarget }, shipId, sysA, bodyId);
    }
  } else if (data.op === "auspex") {
    const sysA = game.actors.get(data.sys);
    const body = sysA?.items.get(data.body);
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const canSeeSys = requester.isGM || sysA?.testUserPermission(requester, L.OBSERVER);
    if (sysA && canSeeSys && body?.type === "celestialBody" && A.ships[shipId]?.sys === sysA.id && !A.ships[shipId]?.inWarp && !body.system.scouted) {
      await body.update({ "system.scouted": true });
    }
  }
}
