// module/apps/sector/webgl/sector-body-specs.mjs
// Чистая геометрия, спецификации 3D-светил и сбор орбитальных тел систем для WebGL2-рендерера сектора.

import { STAR_COLOR } from "../state-storage.mjs";
import { atlasSize } from "../atlas-geometry.mjs";
import { hashStr } from "../geometry.mjs";
import { resolvePlanet3DSpec } from "../planet-3d.mjs";
import { resolveBodySectorModelId } from "../sector-models.mjs";
import { masked } from "../system-look.mjs";
import { resolveStarAppearance } from "../../../constants/star-appearance.mjs";
import { STAR_CONFIGS } from "../../../constants/star-system.mjs";

const ORBITER_TYPES = new Set(["planet", "planetoid", "gasGiant", "station", "derelict", "warpGate"]);
const MAIN_WORLD_CLASSES = new Set(["hive", "forge", "shrine", "cardinal", "fortress", "agri", "ocean", "plague", "penal", "tomb"]);
const ZONE_ORDER_RANK = { innerCauldron: 0, primaryBiosphere: 1, outerReaches: 2 };

export const SECTOR_ORRERY_HIDE_DIST = 680;
export const SECTOR_ORRERY_FULL_DIST = 420;

export function sectorOrreryFade(dist) {
  if (!Number.isFinite(dist) || dist >= SECTOR_ORRERY_HIDE_DIST) return 0;
  if (dist <= SECTOR_ORRERY_FULL_DIST) return 1;
  const t = (SECTOR_ORRERY_HIDE_DIST - dist) / (SECTOR_ORRERY_HIDE_DIST - SECTOR_ORRERY_FULL_DIST);
  return t * t * (3 - 2 * t);
}

export function sectorOrbiterOrbitState(sysHash, orbIdx, rOrb, timeSec) {
  const dirSign = (sysHash & 1) ? 1 : -1;
  const omega = dirSign * (0.58 / Math.pow(Math.max(12.0, rOrb) / 25.0, 0.90));
  const phase = ((orbIdx * 2.39996 + (sysHash % 360) * 0.01745) % (Math.PI * 2));
  return { dirSign, omega, ang: phase + timeSec * omega };
}

/**
 * Собирает звезды, пояс астероидов и до 5 видимых прямых орбитальных тел (планеты, гиганты, станции, скитальцы)
 * для отображения миниатюрной 3D звёздной системы на карте сектора. Строго скрывает неразведанные сигналы от игроков.
 */
export function collectSectorSystemOrbiters(s, { isGM = false } = {}) {
  const rawItems = s?.actor?.items?.contents
    || (Array.isArray(s?.actor?.items) ? s.actor.items : null)
    || (Array.isArray(s?.actorData?.items) ? s.actorData.items : []);

  const starItems = rawItems.filter(i => i?.type === "celestialBody" && i.system?.bodyType === "star");
  const makeStarRec = (id, name, cls, extra = {}) => {
    const app = resolveStarAppearance({
      starClass: cls,
      starColorPreset: extra.starColorPreset || "",
      starCustomColor: extra.starCustomColor || "",
      starSize: extra.starSize || 0
    });
    return {
      id,
      name,
      starClass: cls,
      starColorPreset: app.starColorPreset,
      starCustomColor: app.starCustomColor,
      starSize: app.starSize,
      starSectorScale: app.sectorScale,
      colHex: app.hasCustomColor ? app.hex : (STAR_COLOR[cls] || STAR_COLOR.yellowDwarf),
      spec: resolvePlanet3DSpec({
        id, name, bodyType: "star", starClass: cls,
        starColorPreset: app.starColorPreset, starCustomColor: app.starCustomColor, starSize: app.starSize
      }, { asStar: true }),
      lostSpec: resolvePlanet3DSpec({ id, name, bodyType: "star", starClass: "redDwarf" }, { asStar: true })
    };
  };
  const stars = starItems.map((st, idx) => makeStarRec(
    st.id || st._id || `${s?.id || "sys"}-star-${idx}`,
    st.name || s?.name || "Звезда",
    st.system?.starClass || s?.starClass || "yellowDwarf",
    {
      starColorPreset: st.system?.starColorPreset || "",
      starCustomColor: st.system?.starCustomColor || "",
      starSize: st.system?.starSize || 0
    }
  ));
  const hasActorItems = Boolean(s?.actor || s?.actorData);
  const starConfig = s?.actor?.system?.starConfig || s?.actorData?.system?.starConfig || s?.starConfig || "";
  const isStarless = starConfig === "starless" || starConfig === STAR_CONFIGS.starless || s?.starClass === "starless" || (hasActorItems && starItems.length === 0);
  const hasWarpRift = rawItems.some(i => i?.type === "celestialBody" && i.system?.bodyType === "warpRift");
  if (!stars.length && !isStarless) {
    const fallbackClasses = Array.isArray(s?.starClasses) && s.starClasses.length
      ? s.starClasses
      : [s?.starClass || "yellowDwarf"];
    const nStars = Math.max(1, Math.min(2, Number(s?.nStars) || fallbackClasses.length));
    for (let i = 0; i < nStars; i++) {
      const cls = fallbackClasses[i] || fallbackClasses[0] || "yellowDwarf";
      const meta = Array.isArray(s?.starsMeta) ? s.starsMeta[i] : null;
      stars.push(makeStarRec(`${s?.id || "sys"}-star-${i}`, s?.name || "Звезда", cls, {
        starColorPreset: meta?.starColorPreset ?? (i === 0 ? s?.starColorPreset : ""),
        starCustomColor: meta?.starCustomColor ?? (i === 0 ? s?.starCustomColor : ""),
        starSize: meta?.starSize ?? (i === 0 ? s?.starSize : 0)
      }));
    }
  }

  const starIds = new Set(starItems.map(st => st.id || st._id).filter(Boolean));
  const hasBelt = rawItems.some(i => i?.type === "celestialBody" && i.system?.bodyType === "asteroidBelt");

  const childrenByParent = new Map();
  const directRaw = [];
  for (let idx = 0; idx < rawItems.length; idx++) {
    const b = rawItems[idx];
    if (!b || b.type !== "celestialBody") continue;
    const bt = b.system?.bodyType;
    if (bt === "star" || bt === "asteroidBelt") continue;
    if (masked(b, isGM)) continue;
    const pid = b.system?.parentId || "";
    if (!pid || starIds.has(pid)) {
      if (ORBITER_TYPES.has(bt)) directRaw.push({ b, idx });
    } else if (bt === "moon" || bt === "station" || bt === "planet") {
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      childrenByParent.get(pid).push(b);
    }
  }

  directRaw.sort((a, b) => {
    const za = ZONE_ORDER_RANK[a.b.system?.zone] ?? 1;
    const zb = ZONE_ORDER_RANK[b.b.system?.zone] ?? 1;
    if (za !== zb) return za - zb;
    const oa = Number.isFinite(Number(a.b.system?.orbitOrder)) ? Number(a.b.system.orbitOrder) : 999;
    const ob = Number.isFinite(Number(b.b.system?.orbitOrder)) ? Number(b.b.system.orbitOrder) : 999;
    if (oa !== ob) return oa - ob;
    return a.idx - b.idx;
  });

  let picked = directRaw.map(x => x.b);
  const mainBody = picked.find(b => b.system?.worldClass && MAIN_WORLD_CLASSES.has(b.system.worldClass))
    || picked.find(b => b.system?.bodyType === "planet")
    || picked[0]
    || null;
  if (picked.length > 5) {
    const top5 = picked.slice(0, 5);
    if (mainBody && !top5.includes(mainBody)) top5[4] = mainBody;
    picked = top5;
  }

  const usedModels = new Set();
  const orbiters = picked.map((b, k) => {
    const bid = b.id || b._id || `${s?.id || "sys"}-b${k}`;
    const bt = b.system?.bodyType || "planet";
    const isMain = b === mainBody;
    let modelId = resolveBodySectorModelId(b);
    if (modelId && usedModels.has(modelId) && !isMain) {
      const altPool = bt === "station"
        ? ["dock-void", "bastion-defense", "fortress-naval", "buoy-border", "outpost-asteroid", "citadel-navigator"]
        : bt === "derelict"
          ? ["cruiser-wreck", "dock-void", "buoy-border"]
          : [];
      const alt = altPool.find(cand => !usedModels.has(cand));
      if (alt) modelId = alt;
    }
    if (modelId) usedModels.add(modelId);
    const planetSpec = resolvePlanet3DSpec({
      id: bid,
      name: b.name || s?.name,
      bodyType: bt,
      worldClass: b.system?.worldClass,
      worldEnv: b.system?.worldEnv,
      climate: b.system?.climate,
      shattered: Boolean(b.system?.shattered || b.system?.worldClass === "shattered"),
      description: b.system?.description,
      orbitalFeatures: b.system?.orbitalFeatures,
      role: isMain ? s?.role : ""
    });
    const childList = childrenByParent.get(bid) || [];
    const c0 = childList[0];
    const moonChild = c0 ? {
      id: c0.id || c0._id || `${bid}-m0`,
      name: c0.name || "Спутник",
      bodyType: c0.system?.bodyType || "moon",
      modelId: resolveBodySectorModelId(c0),
      planetSpec: resolvePlanet3DSpec({
        id: c0.id || c0._id || `${bid}-m0`,
        name: c0.name || "Спутник",
        bodyType: c0.system?.bodyType || "moon",
        worldClass: c0.system?.worldClass,
        climate: c0.system?.climate
      })
    } : null;
    return {
      id: bid,
      name: b.name || "",
      body: b,
      bodyType: bt,
      worldClass: b.system?.worldClass || "",
      modelId,
      isMain,
      planetSpec,
      moonChild
    };
  });

  // Процедурные планеты и станции для пустых или только что созданных систем на карте
  if (!orbiters.length) {
    const h = hashStr(s?.id || s?.name || "sys");
    const roleMap = {
      hive: "hive", forge: "forge", shrine: "shrine", agri: "agri",
      fortress: "fortress", capital: "hive", pirate: "penal", chaos: "plague"
    };
    const roleStationModel = {
      hive: "dock-void", forge: "dock-void", shrine: "citadel-navigator", agri: "dock-void",
      fortress: "fortress-naval", capital: "fortress-naval", pirate: "outpost-asteroid",
      chaos: "outpost-asteroid", beacon: "citadel-navigator", shipyard: "dock-void"
    };
    const stationPool = ["dock-void", "bastion-defense", "fortress-naval", "buoy-border", "outpost-asteroid"];
    const m2 = roleStationModel[s?.role] || stationPool[(h >> 3) % stationPool.length];
    const synDefs = [
      { bt: "planet", wc: roleMap[s?.role] || "", isMain: true, label: `${s?.name || "Мир"} I`, modelId: null, desc: "" },
      { bt: (h & 1) ? "gasGiant" : "planet", wc: "", isMain: false, label: `${s?.name || "Мир"} II`, modelId: null, desc: (h & 1) ? "кольца" : "" },
      { bt: "station", wc: "", isMain: false, label: `Аванпост «${s?.name || "Рубеж"}»`, modelId: m2, desc: "орбитальная станция" }
    ];
    for (let k = 0; k < synDefs.length; k++) {
      const sd = synDefs[k];
      const pid = `${s?.id || "sys"}-syn-${k}`;
      orbiters.push({
        id: pid,
        name: sd.label,
        body: null,
        bodyType: sd.bt,
        worldClass: sd.wc,
        modelId: sd.modelId,
        isMain: sd.isMain,
        planetSpec: resolvePlanet3DSpec({
          id: pid,
          name: sd.label,
          bodyType: sd.bt,
          worldClass: sd.wc,
          role: sd.isMain ? (s?.role || "") : "",
          description: sd.desc
        }),
        moonChild: null
      });
    }
  }

  return { stars, orbiters, hasBelt, starless: isStarless, hasWarpRift };
}

/** Возвращает 3D-визуал главного светила системы (звезда, чёрная дыра или маркер бесзвёздной/разломной системы) для отдалённого обзора сектора. */
export function resolveSectorStarSpec(s, { lost = false } = {}) {
  const rawItems = s?.actor?.items?.contents
    || (Array.isArray(s?.actor?.items) ? s.actor.items : null)
    || (Array.isArray(s?.actorData?.items) ? s.actorData.items : null);
  const actorStar = rawItems
    ? rawItems.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
    : (s.actor?.items && typeof s.actor.items.find === "function"
      ? s.actor.items.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
      : null);
  const starConfig = s?.actor?.system?.starConfig || s?.actorData?.system?.starConfig || s?.starConfig || "";
  const isStarless = starConfig === "starless" || starConfig === STAR_CONFIGS.starless || s?.starClass === "starless" || (Boolean(rawItems) && !actorStar);
  if (isStarless) {
    const hasWarpRift = Boolean(rawItems?.some(i => i?.type === "celestialBody" && i.system?.bodyType === "warpRift"));
    const seed = (hashStr(s?.id || s?.name || "void") % 9973) + 17;
    if (hasWarpRift) {
      return {
        kind: 11, variantIdx: 1, ring: 0, shattered: 0, seed, starless: true, hasWarpRift: true,
        colA: [0.92, 0.22, 0.58], colB: [0.24, 0.04, 0.26], atmo: [0.98, 0.36, 0.74]
      };
    }
    return {
      kind: 10, variantIdx: 3, ring: 0, shattered: 0, seed, starless: true, hasWarpRift: false,
      colA: [0.30, 0.44, 0.68], colB: [0.05, 0.08, 0.16], atmo: [0.46, 0.66, 0.90]
    };
  }
  const starCls = actorStar?.system?.starClass || s.starClass || "yellowDwarf";
  const starColorPreset = actorStar?.system?.starColorPreset ?? s.starColorPreset ?? "";
  const starCustomColor = actorStar?.system?.starCustomColor ?? s.starCustomColor ?? "";
  const starSize = actorStar?.system?.starSize ?? s.starSize ?? 0;
  if (starCls === "blackHole" || starCls === "whiteHole" || starCls === "redHole") {
    return resolvePlanet3DSpec({
      id: actorStar?.id || s.id, name: actorStar?.name || s.name, bodyType: "star",
      starClass: starCls, starColorPreset, starCustomColor, starSize
    }, { asStar: true, lost: false });
  }
  const spec = resolvePlanet3DSpec({
    id: actorStar?.id || s.id,
    name: actorStar?.name || s.name,
    bodyType: "star",
    starClass: lost ? "redDwarf" : starCls,
    starColorPreset: lost ? "" : starColorPreset,
    starCustomColor: lost ? "" : starCustomColor,
    starSize
  }, { asStar: true, lost: false });
  if (lost) {
    return { ...spec, colA: [0.82, 0.30, 0.18], colB: [0.42, 0.08, 0.06], atmo: [0.76, 0.24, 0.16] };
  }
  return spec;
}

/** Определяет выразительный 3D-визуал небесного тела системы на карте сектора (главная планета при приближении, газовый гигант с кольцами, звезда или чёрная дыра). */
export function resolveSectorBodySpec(s, { lost = false } = {}) {
  const actorStar = s.actor?.items && typeof s.actor.items.find === "function"
    ? s.actor.items.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
    : null;
  const starCls = actorStar?.system?.starClass || s.starClass || "yellowDwarf";
  const starCustom = {
    starColorPreset: actorStar?.system?.starColorPreset ?? s.starColorPreset ?? "",
    starCustomColor: actorStar?.system?.starCustomColor ?? s.starCustomColor ?? "",
    starSize: actorStar?.system?.starSize ?? s.starSize ?? 0
  };
  if (starCls === "blackHole" || starCls === "whiteHole" || starCls === "redHole") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true, lost: false });
  }
  if (lost) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, role: s.role || "fortress", starClass: starCls }, { lost: true });
  }
  // Маяки Навигаторов, гигантские и экзотические звёзды — яркие кипящие 3D-светила с мощной короной
  if (s.role === "beacon" || ["blueGiant", "redGiant", "pulsar", "magnetar", "greenStar", "violetStar", "darkStar", "prismaticStar", "wolfRayet"].includes(starCls)) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  }
  // Если в системе есть разведанные ключевые планеты — берём главную планету (или газовый гигант)
  const actorItems = s.actor?.items;
  if (actorItems && typeof actorItems.filter === "function") {
    const bodies = actorItems.filter(i => i?.type === "celestialBody" && (i.system?.bodyType === "planet" || i.system?.bodyType === "gasGiant"));
    const mainPlanet = bodies.find(b => b.system?.worldClass && ["hive", "forge", "shrine", "cardinal", "fortress", "agri", "death", "ocean", "feudal", "feral"].includes(b.system.worldClass))
      || bodies.find(b => b.system?.bodyType === "planet")
      || bodies.find(b => b.system?.bodyType === "gasGiant")
      || bodies[0];
    if (mainPlanet && (s.role || s.capital || s.key || bodies.length >= 2)) {
      const spec = resolvePlanet3DSpec({
        id: mainPlanet.id || s.id,
        name: mainPlanet.name || s.name,
        bodyType: mainPlanet.system.bodyType,
        worldClass: mainPlanet.system.worldClass,
        climate: mainPlanet.system.climate,
        description: mainPlanet.system.description,
        role: s.role,
        starClass: starCls
      });
      if (mainPlanet.system.bodyType === "gasGiant") return { ...spec, ring: 1 };
      return spec;
    }
  }
  // Системы с ярко выраженной ролью планеты показываем как крупную 3D-планету
  if (["capital", "hive", "forge", "fortress", "shrine", "agri", "pirate", "xenos", "chaos"].includes(s.role)) {
    const spec = resolvePlanet3DSpec({ id: s.id, name: s.name, role: s.role, type: s.type || "", starClass: starCls });
    if (s.role === "chaos" || s.role === "xenos") return { ...spec, ring: 1 };
    return spec;
  }
  if (starCls === "whiteStar") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  }
  // Остальные системы чередуем между выразительными 3D-планетами (включая миры с кольцами, ледяные, вулканические, океанские) и 3D-звёздами
  const h = hashStr(s.id || s.name || "sys") % 6;
  if (h === 0) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "gasGiant", description: "кольца" });
  if (h === 1) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  if (h === 2) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ocean", description: "океан" });
  if (h === 3) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ice", description: "лед" });
  if (h === 4) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "lava", description: "вулкан" });
  return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
}

/** Единая 3D-высота звёздной системы над плоскостью астролябии `y = 0` (источник истины для WebGL2 и оверлея). */
export function systemWorldY(s, A = null) {
  if (!s || A?.visual?.galacticOverlay) return 4.0;
  const yScale = A ? Math.max(1.0, Math.min(3.2, Math.sqrt(Math.max(atlasSize(A).w, atlasSize(A).h) / 2000))) : 1.0;
  if (s.starClass === "blackHole" || s.starClass === "whiteHole" || s.starClass === "redHole") return 44.0 * yScale;
  const h = (hashStr(s.id || s.name || "sys") % 1000) / 1000;
  if (s.capital || s.key) return (48.0 + h * 14.0) * yScale;
  if (s.lost) return (26.0 + h * 10.0) * yScale;
  return (30.0 + h * 18.0) * yScale;
}

/** Возвращает согласованный экранный радиус 3D-тела системы (для выравнивания 2D-колец, подписей и хит-теста). */
export function sectorBodyScreenRadius(s, cam, { isLost = false, isGalactic = false } = {}) {
  const isKey = !!(s.key || s.capital);
  const isBH = s.starClass === "blackHole" || s.starClass === "whiteHole" || s.starClass === "redHole";
  const basePx = isGalactic
    ? (s.capital ? 17.5 : isKey ? 13.5 : (isLost ? 11.5 : 9.8))
    : (s.capital ? 20.5 : isBH ? 26.0 : isKey ? 17.8 : (isLost ? 14.5 : 13.8));
  const explicitMul = Number(s.starSectorScale) > 0
    ? Number(s.starSectorScale)
    : (Number(s.starSize) > 0 ? resolveStarAppearance(s).sectorScale : 1.0);
  const refDist = Math.max(1320, (cam?.cw || 2000) * 0.52);
  const zoomBoost = Math.max(0.86, Math.min(2.05, refDist / Math.max(220, cam.dist)));
  return basePx * explicitMul * zoomBoost;
}
