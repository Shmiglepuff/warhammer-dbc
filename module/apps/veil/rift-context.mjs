// module/apps/veil/rift-context.mjs
// Чистый модуль оценки влияния внутрисистемных Варп-разломов (локальных и начерченных)
// и секторных Варп-штормов на Завесу, Чтение знамений, Варп-навигацию и столкновения.
// 100% тестируемо в Node (без обязательных глобалей Foundry).

import { WARP_RIFT_TIERS } from "../../constants/star-system-extended.mjs";

export const RIFT_TIER_MODS = Object.freeze({
  0: Object.freeze({ veil: 0, psy: 0, nav: 0, enc: 0 }),
  1: Object.freeze({ veil: 2, psy: 10, nav: -5, enc: 10 }),
  2: Object.freeze({ veil: 4, psy: 15, nav: -10, enc: 20 }),
  3: Object.freeze({ veil: 7, psy: 25, nav: -20, enc: 30 })
});

export const SECTOR_STORM_MODS = Object.freeze({
  veil: 5,
  psy: 15,
  nav: -15,
  enc: 20
});

export const MAX_VEIL_BONUS = 12;

/**
 * Проверка принадлежности точки 2D-полигону методом луча (raycasting).
 * Принимает точку `[x, y]` или `{ x, y }` и полигон вершин `[[x, y], ...]` или `[{ x, y }, ...]`.
 */
export function pointInPolygon(point, poly) {
  if (!point || !Array.isArray(poly) || poly.length < 3) return false;
  const px = Array.isArray(point) ? Number(point[0]) : Number(point.x);
  const py = Array.isArray(point) ? Number(point[1]) : Number(point.y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;

  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const vi = poly[i];
    const vj = poly[j];
    const xi = Array.isArray(vi) ? Number(vi[0]) : Number(vi?.x);
    const yi = Array.isArray(vi) ? Number(vi[1]) : Number(vi?.y);
    const xj = Array.isArray(vj) ? Number(vj[0]) : Number(vj?.x);
    const yj = Array.isArray(vj) ? Number(vj[1]) : Number(vj?.y);
    if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(xj) || !Number.isFinite(yj)) continue;

    // Граничное совпадение с вершиной
    if (xi === px && yi === py) return true;

    const intersects = ((yi > py) !== (yj > py))
      && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Вернуть все слоты атласа из плоского объекта или мульти-атласного конверта v3. */
function collectAtlasSlots(sectorAtlas) {
  if (!sectorAtlas || typeof sectorAtlas !== "object") return [];
  const slots = [sectorAtlas];
  const extra = sectorAtlas._extra || sectorAtlas.atlases;
  if (extra && typeof extra === "object" && !Array.isArray(extra)) {
    for (const slot of Object.values(extra)) {
      if (slot && typeof slot === "object") slots.push(slot);
    }
  }
  return slots;
}

/** Найти запись корабля, его систему и секторные координаты [sx, sy] в атласе (или конверте v3). */
export function locateShipInSectorAtlas(shipId, sectorAtlas) {
  if (!shipId || !sectorAtlas || typeof sectorAtlas !== "object") return null;
  for (const slot of collectAtlasSlots(sectorAtlas)) {
    const ships = slot?.ships;
    if (!ships || typeof ships !== "object" || !(shipId in ships)) continue;
    const entry = ships[shipId];
    if (!entry || typeof entry !== "object") continue;

    const sysId = String(entry.sys || "").trim();
    let shipPos = null;
    if (Array.isArray(entry.pos) && entry.pos.length >= 2) {
      const sx = Number(entry.pos[0]);
      const sy = Number(entry.pos[1]);
      if (Number.isFinite(sx) && Number.isFinite(sy)) shipPos = [sx, sy];
    } else if (Number.isFinite(Number(entry.x)) && Number.isFinite(Number(entry.y))) {
      shipPos = [Number(entry.x), Number(entry.y)];
    } else if (sysId && Array.isArray(slot.pos?.[sysId]) && slot.pos[sysId].length >= 2) {
      const sx = Number(slot.pos[sysId][0]);
      const sy = Number(slot.pos[sysId][1]);
      if (Number.isFinite(sx) && Number.isFinite(sy)) shipPos = [sx, sy];
    }

    return { slot, entry, sysId, shipPos };
  }
  return null;
}

/** Найти актор звёздной системы по id в массиве, Map или Foundry Collection. */
function resolveStarSystemActor(sysId, starSystems) {
  if (!sysId || !starSystems) return null;
  if (typeof starSystems.get === "function") {
    const hit = starSystems.get(sysId);
    if (hit && (!hit.type || hit.type === "starSystem")) return hit;
  }
  const list = Array.isArray(starSystems)
    ? starSystems
    : Array.isArray(starSystems.contents)
      ? starSystems.contents
      : (typeof starSystems[Symbol.iterator] === "function" ? [...starSystems] : []);
  return list.find(a => a && a.id === sysId && (!a.type || a.type === "starSystem")) || null;
}

/** Преобразовать items актёра системы в обычный массив. */
function listActorItems(actor) {
  const items = actor?.items;
  if (!items) return [];
  if (Array.isArray(items)) return items;
  if (Array.isArray(items.contents)) return items.contents;
  if (typeof items[Symbol.iterator] === "function") return [...items];
  return [];
}

/** Пустой безопасный результат (нет угроз разломов/штормов). */
export function neutralRiftHazard() {
  return {
    hasHazard: false,
    maxRiftTier: 0,
    inSectorStorm: false,
    veilBonus: 0,
    psyPhenomenaMod: 0,
    navPenalty: 0,
    encounterBonus: 0,
    gellarRequired: false,
    sources: [],
    systemId: "",
    systemName: "",
    riftCount: 0,
    drawnPathCount: 0,
    riftNames: [],
    stormNames: [],
    shipPos: null
  };
}

/** Применить переопределение ГМа `ignoreRiftHazard`: обнуляет модификаторы, сохраняя диагностику. */
export function applyRiftOverride(hazard, ignore = false) {
  const base = hazard && typeof hazard === "object" ? hazard : neutralRiftHazard();
  if (!ignore) return base;
  return {
    ...base,
    hasHazard: false,
    veilBonus: 0,
    psyPhenomenaMod: 0,
    navPenalty: 0,
    encounterBonus: 0,
    gellarRequired: false,
    overridden: Boolean(base.hasHazard)
  };
}

/**
 * Единая оценка угроз Варп-разломов и секторных Варп-штормов для корабля.
 *
 * @param {object} params
 * @param {object|string|null} params.shipActor — актёр корабля (`{ id }`) или его `shipId`
 * @param {object|null} params.sectorAtlas — объект `sectorAtlas` (плоский или конверт v3)
 * @param {Array|Map|object|null} params.starSystems — коллекция актёров систем (`game.actors` или массив)
 */
export function evaluateShipWarpRiftHazard({ shipActor = null, sectorAtlas = null, starSystems = null } = {}) {
  const shipId = typeof shipActor === "string" ? shipActor.trim() : String(shipActor?.id || "").trim();
  if (!shipId || !sectorAtlas) return neutralRiftHazard();

  const located = locateShipInSectorAtlas(shipId, sectorAtlas);
  if (!located) return neutralRiftHazard();

  const { slot, sysId, shipPos } = located;
  const sysActor = sysId ? resolveStarSystemActor(sysId, starSystems) : null;

  let maxRiftTier = 0;
  let riftCount = 0;
  let drawnPathCount = 0;
  const riftNames = [];
  const sources = [];

  if (sysActor) {
    for (const it of listActorItems(sysActor)) {
      const bodyType = it?.system?.bodyType;
      const isRift = bodyType === "warpRift" || it?.type === "warpRift";
      if (!isRift) continue;
      riftCount += 1;
      const rawTier = Number(it?.system?.riftTier);
      const tier = Number.isFinite(rawTier) && rawTier > 0
        ? Math.max(1, Math.min(3, Math.round(rawTier)))
        : 1;
      if (tier > maxRiftTier) maxRiftTier = tier;

      const pathPts = it?.system?.riftPath;
      const isDrawn = Array.isArray(pathPts) && pathPts.length >= 2;
      if (isDrawn) drawnPathCount += 1;

      const name = String(it?.name || "Варп-разлом").trim() || "Варп-разлом";
      riftNames.push(name);
      const tierLabel = WARP_RIFT_TIERS[tier]?.label || `Уровень ${tier}`;
      sources.push(`Варп-разлом «${name}» (ур. ${tier} · ${tierLabel}${isDrawn ? ", протяжённый" : ""})`);
    }
  }

  let inSectorStorm = false;
  const stormNames = [];
  if (shipPos && Array.isArray(slot?.zones)) {
    for (const z of slot.zones) {
      if (!z || z.kind !== "warpstorm") continue;
      if (!Array.isArray(z.poly) || z.poly.length < 3) continue;
      if (pointInPolygon(shipPos, z.poly)) {
        inSectorStorm = true;
        const zName = String(z.name || "Варп-шторм").trim() || "Варп-шторм";
        stormNames.push(zName);
        sources.push(`Варп-шторм сектора «${zName}»`);
      }
    }
  }

  const tierMod = RIFT_TIER_MODS[maxRiftTier] || RIFT_TIER_MODS[0];
  const stormMod = inSectorStorm ? SECTOR_STORM_MODS : RIFT_TIER_MODS[0];

  const veilBonus = Math.min(MAX_VEIL_BONUS, tierMod.veil + stormMod.veil);
  const psyPhenomenaMod = tierMod.psy + stormMod.psy;
  const navPenalty = tierMod.nav + stormMod.nav;
  const encounterBonus = tierMod.enc + stormMod.enc;
  const hasHazard = maxRiftTier > 0 || inSectorStorm;

  return {
    hasHazard,
    maxRiftTier,
    inSectorStorm,
    veilBonus,
    psyPhenomenaMod,
    navPenalty,
    encounterBonus,
    gellarRequired: hasHazard,
    sources,
    systemId: sysId,
    systemName: String(sysActor?.name || ""),
    riftCount,
    drawnPathCount,
    riftNames,
    stormNames,
    shipPos
  };
}
