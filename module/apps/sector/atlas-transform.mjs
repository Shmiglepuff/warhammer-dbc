// module/apps/sector/atlas-transform.mjs
// Межсекторные запросы, дедупликация, очистка удалённых актёров и изменение размера холста.

import { cloneAtlasVal, clampSize, normalizeSingleAtlas } from "./atlas-geometry.mjs";
import {
  primaryIdOf, extraMapOf, orderedIds, rawSlotFor,
  buildNormalizedEnvelope, listAtlasEntries
} from "./atlas-envelope.mjs";

/** Множество id актёров систем, уже размещённых на картах ДРУГИХ секторов. */
export function placedElsewhereSet(raw, activeId) {
  const out = new Set();
  if (!raw || typeof raw !== "object") return out;
  const priId = primaryIdOf(raw);
  const curId = activeId || priId;
  for (const id of orderedIds(raw)) {
    if (id === curId) continue;
    const slot = rawSlotFor(raw, id);
    if (slot?.pos && typeof slot.pos === "object") {
      for (const sysId of Object.keys(slot.pos)) out.add(sysId);
    }
  }
  return out;
}

/** Найти id сектора, в котором размещён корабль `shipId` (фоллбек — основной сектор). */
export function findAtlasIdForShip(raw, shipId) {
  const priId = primaryIdOf(raw);
  if (!raw || typeof raw !== "object" || !shipId) return priId;
  for (const id of orderedIds(raw)) {
    const slot = rawSlotFor(raw, id);
    if (slot?.ships?.[shipId]) return id;
  }
  return priId;
}

/** Найти id первого видимого сектора, в котором размещена система `sysId`. */
export function findAtlasIdForSystem(raw, sysId, { isGM = true } = {}) {
  if (!raw || typeof raw !== "object" || !sysId) return null;
  for (const entry of listAtlasEntries(raw, { isGM })) {
    const slot = rawSlotFor(raw, entry.id);
    if (slot?.pos?.[sysId]) return entry.id;
  }
  return null;
}

/** Получить флаги системы (`flags[sysId]`) из того сектора, где они заданы. */
export function findSystemFlagAcrossAtlases(raw, sysId) {
  if (!raw || typeof raw !== "object" || !sysId) return null;
  const ids = orderedIds(raw);
  for (const id of ids) {
    const slot = rawSlotFor(raw, id);
    if (slot?.pos?.[sysId] && slot?.flags?.[sysId]) return slot.flags[sysId];
  }
  for (const id of ids) {
    const slot = rawSlotFor(raw, id);
    if (slot?.flags?.[sysId]) return slot.flags[sysId];
  }
  return null;
}

/** Удалить `shipId` из всех секторов, кроме `keepAtlasId`, вернув `{ raw, dayAcc }`. */
export function dedupeShipAcrossAtlases(raw, keepAtlasId, shipId) {
  const env = buildNormalizedEnvelope(raw, "");
  const priId = primaryIdOf(env);
  const keep = keepAtlasId || priId;
  let dayAcc = 0;

  const stripSlot = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (slot.ships && shipId in slot.ships) {
      const acc = Number(slot.ships[shipId]?.dayAcc) || 0;
      if (acc > dayAcc) dayAcc = acc;
      delete slot.ships[shipId];
    }
    if (slot.plan?.ship === shipId) slot.plan = null;
  };

  if (keep !== priId) stripSlot(env);
  for (const [eid, slot] of Object.entries(env._extra)) {
    if (eid !== keep) stripSlot(slot);
  }
  return { raw: env, dayAcc };
}

/** Объединить `routes` и `ships` со всех секторов (работает и на плоских legacy/mock-объектах). */
export function mergeRoutesAndShips(raw) {
  if (!raw || typeof raw !== "object") return { routes: [], ships: {} };
  const routes = [];
  const seenRouteIds = new Set();
  const ships = {};

  const absorb = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (Array.isArray(slot.routes)) {
      for (const r of slot.routes) {
        if (!r || typeof r !== "object") continue;
        if (r.id) {
          if (seenRouteIds.has(r.id)) continue;
          seenRouteIds.add(r.id);
        }
        routes.push(r);
      }
    }
    const sm = slot.ships || slot.fleet || null;
    if (sm && typeof sm === "object") {
      for (const [sid, entry] of Object.entries(sm)) {
        if (!entry || typeof entry !== "object") continue;
        if (!(sid in ships) || (!ships[sid]?.sys && entry.sys)) ships[sid] = entry;
      }
    }
  };

  absorb(raw);
  const extra = extraMapOf(raw);
  const priId = primaryIdOf(raw);
  for (const id of orderedIds(raw)) {
    if (id !== priId) absorb(extra[id]);
  }
  return { routes, ships };
}

/** Очистить удалённого актёра (`starSystem` или `ship`) изо всех секторов конверта. */
export function purgeActorFromEnvelope(raw, actorId, actorType) {
  if (!raw || typeof raw !== "object" || !actorId || (actorType !== "starSystem" && actorType !== "ship")) {
    return { changed: false, raw };
  }
  const env = cloneAtlasVal(raw);
  let changed = false;

  const purgeSlot = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (actorType === "starSystem") {
      if (slot.pos && actorId in slot.pos) { delete slot.pos[actorId]; changed = true; }
      if (slot.flags && actorId in slot.flags) { delete slot.flags[actorId]; changed = true; }
      if (Array.isArray(slot.routes)) {
        const before = slot.routes.length;
        slot.routes = slot.routes.filter(r => r.a !== actorId && r.b !== actorId);
        if (slot.routes.length !== before) changed = true;
      }
      if (slot.ships && typeof slot.ships === "object") {
        for (const sh of Object.values(slot.ships)) {
          if (sh && sh.sys === actorId) { sh.sys = ""; sh.body = ""; changed = true; }
        }
      }
      if (slot.plan && (
        slot.plan.from === actorId
        || slot.plan.to === actorId
        || (Array.isArray(slot.plan.legs) && slot.plan.legs.some(l => l.a === actorId || l.b === actorId))
      )) {
        slot.plan = null;
        changed = true;
      }
      if (slot.webway && Array.isArray(slot.webway.nodes)) {
        for (const wn of slot.webway.nodes) {
          if (!wn || typeof wn !== "object") continue;
          if (wn.linkedSystemId === actorId) { wn.linkedSystemId = ""; wn.linkedBodyId = ""; changed = true; }
          if (wn.pocketSystemId === actorId) { wn.pocketSystemId = ""; changed = true; }
        }
      }
    } else if (actorType === "ship") {
      if (slot.ships && actorId in slot.ships) { delete slot.ships[actorId]; changed = true; }
      if (slot.plan?.ship === actorId) { slot.plan = null; changed = true; }
    }
  };

  purgeSlot(env);
  if (env._extra && typeof env._extra === "object") {
    for (const slot of Object.values(env._extra)) purgeSlot(slot);
  }
  return { changed, raw: changed ? env : raw };
}

/**
 * Изменить размер холста одиночного атласа (чистая операция, без мутации исходника).
 * Режимы: `"center"`, `"scale"`, `"topleft"`. Возвращает `{ atlas, clippedCount }`.
 */
export function resizeAtlasData(A, newW, newH, mode = "center") {
  const out = normalizeSingleAtlas(A);
  const oldW = out.width;
  const oldH = out.height;
  const { w, h } = clampSize(newW, newH);
  const dx = (w - oldW) / 2;
  const dy = (h - oldH) / 2;
  const sx = w / oldW;
  const sy = h / oldH;

  const tx = (x, y) => {
    const nx = Number(x) || 0;
    const ny = Number(y) || 0;
    if (mode === "scale") return [Math.round(nx * sx), Math.round(ny * sy)];
    if (mode === "topleft") return [Math.round(nx), Math.round(ny)];
    return [Math.round(nx + dx), Math.round(ny + dy)];
  };

  const isOut = (x, y) => x < 0 || x > w || y < 0 || y > h;
  let clippedCount = 0;

  for (const list of [out.sectors, out.subsectors, out.zones]) {
    for (const sh of list) {
      if (!Array.isArray(sh?.poly)) continue;
      sh.poly = sh.poly.map(p => tx(p[0], p[1]));
      if (sh.poly.some(p => isOut(p[0], p[1]))) clippedCount++;
    }
  }
  for (const [id, p] of Object.entries(out.pos)) {
    if (!Array.isArray(p)) continue;
    const np = tx(p[0], p[1]);
    out.pos[id] = np;
    if (isOut(np[0], np[1])) clippedCount++;
  }
  for (const lb of out.labels) {
    if (!lb || typeof lb !== "object") continue;
    const [nx, ny] = tx(lb.x, lb.y);
    lb.x = nx;
    lb.y = ny;
    if (isOut(nx, ny)) clippedCount++;
  }
  for (const wr of out.worlds) {
    if (!wr || typeof wr !== "object") continue;
    const [nx, ny] = tx(wr.x, wr.y);
    wr.x = nx;
    wr.y = ny;
    if (isOut(nx, ny)) clippedCount++;
  }

  out.width = w;
  out.height = h;
  return { atlas: out, clippedCount };
}
