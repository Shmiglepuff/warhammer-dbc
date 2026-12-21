// module/apps/sector/system3d/specs.mjs
// Каталог .glb-моделей, палитра настроения системы, подбор 3D-спецификаций тел и кэши.

import { BODY_TYPES, STAR_CLASSES } from "../../../constants/star-system.mjs";
import {
  WARP_RIFT_TIERS, resolveRiftPalette, normalizeRiftPath, measureRiftPath,
  normalizeGraveyardConfig, generateGraveyardInstances, formatGraveyardMixSummary,
  resolveShatteredShardsGlbUrl
} from "../../../constants/star-system-extended.mjs";
import { resolveStarAppearance } from "../../../constants/star-appearance.mjs";
import { CX, CY, masked, bodySize, STAR_SIZE, hashStr, BODY_3D_MODELS } from "../system-look.mjs";
import { resolvePlanet3DSpec, PLANET_VARIANT_BANKS } from "../planet-3d.mjs";
import { resolveBodySectorModelId, sectorModelUrl, SPHERICAL_BODY_TYPES, isPlanetarySectorModel } from "../sector-models.mjs";

const _routeRel = rel => (typeof globalThis.foundry?.utils?.getRoute === "function"
  ? globalThis.foundry.utils.getRoute(rel)
  : `/${String(rel || "").replace(/^\/+/, "")}`);

function attachBodySectorModel(spec, b) {
  const bt = b?.system?.bodyType || b?.bodyType || "";
  if (SPHERICAL_BODY_TYPES.has(bt)) return spec;
  const sectorModelId = resolveBodySectorModelId(b);
  if (!sectorModelId || isPlanetarySectorModel(sectorModelId)) return spec;
  const customGlbUrl = sectorModelUrl(sectorModelId);
  const customGlbLodUrl = sectorModelUrl(sectorModelId, { lod: true });
  return customGlbUrl ? { ...spec, sectorModelId, customGlbUrl, customGlbLodUrl } : spec;
}

/** Карта 15 реальных 3D-моделей (.glb из Blender) по паре (kind, variantIdx). */
export const GLB_MODEL_FILES = Object.freeze({
  "12:0": "station-ring-port.glb",
  "12:1": "station-ramilies.glb",
  "12:2": "station-mechanicus.glb",
  "12:3": "station-chaos.glb",
  "12:4": "station-xenos.glb",
  "13:0": "gate-webway.glb",
  "13:1": "gate-necron.glb",
  "13:2": "gate-archeotech.glb",
  "13:3": "gate-chaos.glb",
  "14:0": "derelict-cruiser.glb",
  "14:1": "derelict-hulk.glb",
  "14:2": "derelict-xenos.glb",
  "14:3": "derelict-fort.glb",
  "15:1": "anomaly-tesseract.glb",
  "16:0": "field-asteroids.glb"
});

/** Возвращает URL 3D-меша (.glb) для объекта системы или null для чисто объёмных шейдеров (вихри/туманности). */
export function resolveGlbModelUrl(kind, variantIdx = 0) {
  const file = GLB_MODEL_FILES[`${Number(kind)}:${Number(variantIdx) || 0}`];
  if (!file) return null;
  const rel = `systems/warhammer-dbc/assets/sector/models/${file}`;
  if (typeof globalThis.foundry?.utils?.getRoute === "function") {
    return globalThis.foundry.utils.getRoute(rel);
  }
  return `/${rel}`;
}

/** Палитра космического настроения системы (уникальная для каждого типа звезды и характера системы). */
export function resolveSystemMood(lay, vis) {
  const mainStar = lay?.groups?.[0]?.stars?.[0];
  if (!mainStar) {
    const hasWarpRift = (lay?.statics || []).some(st => st.b?.system?.bodyType === "warpRift")
      || (lay?.bodies || []).some(b => b?.system?.bodyType === "warpRift");
    if (hasWarpRift) {
      return { moodA: [0.18, 0.04, 0.22], moodB: [0.62, 0.12, 0.34], isBH: 0, hasStar: false, hasWarpRift: true };
    }
    return { moodA: [0.04, 0.07, 0.14], moodB: [0.14, 0.22, 0.38], isBH: 0, hasStar: false, hasWarpRift: false };
  }
  const cls = mainStar.system?.starClass || "yellowDwarf";
  const feats = lay?.actor?.system?.systemFeatures || [];
  const isBH = cls === "redHole" ? 3 : cls === "whiteHole" ? 2 : cls === "blackHole" ? 1 : 0;
  const app = resolveStarAppearance(mainStar);
  if (app?.hasCustomColor && app.moodA && app.moodB) {
    return { moodA: app.moodA, moodB: app.moodB, isBH, hasStar: true };
  }
  if (cls === "redHole") {
    return { moodA: [0.28, 0.04, 0.08], moodB: [0.76, 0.14, 0.22], isBH: 3, hasStar: true };
  }
  if (cls === "whiteHole") {
    return { moodA: [0.10, 0.24, 0.36], moodB: [0.68, 0.86, 0.96], isBH: 2, hasStar: true };
  }
  if (cls === "greenStar") {
    return { moodA: [0.04, 0.22, 0.15], moodB: [0.16, 0.68, 0.42], isBH: 0, hasStar: true };
  }
  if (cls === "violetStar") {
    return { moodA: [0.18, 0.06, 0.30], moodB: [0.62, 0.24, 0.82], isBH: 0, hasStar: true };
  }
  if (cls === "darkStar") {
    return { moodA: [0.06, 0.07, 0.14], moodB: [0.24, 0.28, 0.48], isBH: 0, hasStar: true };
  }
  if (cls === "magnetar") {
    return { moodA: [0.06, 0.12, 0.34], moodB: [0.28, 0.48, 0.96], isBH: 0, hasStar: true };
  }
  if (cls === "prismaticStar") {
    return { moodA: [0.12, 0.22, 0.30], moodB: [0.66, 0.44, 0.78], isBH: 0, hasStar: true };
  }
  if (cls === "wolfRayet") {
    return { moodA: [0.05, 0.22, 0.28], moodB: [0.26, 0.74, 0.78], isBH: 0, hasStar: true };
  }
  if (cls === "blackHole" || feats.includes("warpTurbulence") || feats.includes("illOmened")) {
    return { moodA: [0.16, 0.07, 0.24], moodB: [0.56, 0.16, 0.34], isBH: cls === "blackHole" ? 1 : 0, hasStar: true };
  }
  if (cls === "blueGiant" || cls === "whiteStar" || cls === "pulsar") {
    return { moodA: [0.06, 0.18, 0.38], moodB: [0.24, 0.56, 0.86], isBH: 0, hasStar: true };
  }
  if (cls === "redGiant" || cls === "redDwarf" || cls === "protostar") {
    return { moodA: [0.22, 0.07, 0.06], moodB: [0.64, 0.24, 0.12], isBH: 0, hasStar: true };
  }
  return { moodA: vis.armRgb, moodB: vis.coreRgb, isBH: 0, hasStar: true };
}

/** Подбирает подмодель `0..count-1` с учётом явного выбора ГМа, ключевых слов, фракции и анти-дубликации. */
function pickModelVariant(kind, count, explicitRaw, preferredIdx, hash, usedFingerprints) {
  if (explicitRaw !== undefined && explicitRaw !== null && explicitRaw !== "") {
    const num = Number(explicitRaw);
    if (Number.isInteger(num) && num >= 0 && num < count) {
      usedFingerprints?.add(`${kind}:${num}`);
      return num;
    }
  }
  const start = (Number.isInteger(preferredIdx) && preferredIdx >= 0 && preferredIdx < count)
    ? preferredIdx
    : (hash % count);
  let chosen = start;
  if (usedFingerprints) {
    for (let step = 0; step < count; step++) {
      const tryIdx = (start + step) % count;
      if (!usedFingerprints.has(`${kind}:${tryIdx}`)) {
        chosen = tryIdx;
        break;
      }
    }
    usedFingerprints.add(`${kind}:${chosen}`);
  }
  return chosen;
}

/** Обогащает 3D-спецификацию любого небесного тела/объекта и гарантирует разнообразие всех 21 3D-моделей и планет. */
export function resolveDiverseBodySpec(b, orbIndex = 0, totalOrbs = 4, usedFingerprints = null, prevKind = -1) {
  const s = b?.system || {};
  const bt = s.bodyType || "planet";
  const h = hashStr(`${b?.id || ""}:${b?.name || ""}:${orbIndex}`);
  const seed = (h % 9973) + 17;
  const txt = `${b?.name || ""} ${s.description || ""} ${s.allegiance || ""}`.toLowerCase();
  const explicitVar = s.modelVariant;

  if (bt === "station") {
    const alleg = String(s.allegiance || "").toLowerCase();
    let pref = -1;
    if (alleg === "chaos" || /хаос|ерет|чёрн|черн|цитадел|око|chaos|blackstone/.test(txt)) pref = 3;
    else if (alleg === "mechanicus" || /механикус|кузн|верф|док|магос|forge|dock|mechanicus/.test(txt)) pref = 2;
    else if (alleg === "xenos" || /ксенос|эльдар|аэльдар|кристалл|шпиль|маяк|xenos|eldar|spire/.test(txt)) pref = 4;
    else if (/крепост|рамилиес|бастион|форт|цитадел|fort|bastion|ramilies/.test(txt)) pref = 1;
    else if (/порт|кольц|станц|орбитал|port|ring/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(12, BODY_3D_MODELS.station.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.24, 0.30, 0.38], colB: [0.68, 0.60, 0.46], atmo: [0.52, 0.86, 1.0] },
      { colA: [0.26, 0.28, 0.34], colB: [0.78, 0.68, 0.44], atmo: [0.58, 0.90, 1.0] },
      { colA: [0.42, 0.18, 0.14], colB: [0.76, 0.44, 0.24], atmo: [1.0, 0.56, 0.22] },
      { colA: [0.20, 0.12, 0.22], colB: [0.52, 0.20, 0.26], atmo: [1.0, 0.28, 0.44] },
      { colA: [0.18, 0.38, 0.34], colB: [0.54, 0.86, 0.74], atmo: [0.42, 0.98, 0.84] }
    ];
    return attachBodySectorModel({ kind: 12, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.station[variantIdx].key }, b);
  }
  if (bt === "warpGate") {
    let pref = -1;
    if (/некрон|дольмен|монолит|зелён|зелен|necron|dolmen|monolith/.test(txt)) pref = 1;
    else if (/архео|гиро|древн|маяк|импер|archeo|gyro/.test(txt)) pref = 2;
    else if (/хаос|разлом|око|раскол|скверн|chaos|rift/.test(txt)) pref = 3;
    else if (/паутин|эльдар|аэльдар|webway|eldar/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(13, BODY_3D_MODELS.warpGate.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.28, 0.18, 0.58], colB: [0.82, 0.76, 0.62], atmo: [0.68, 0.58, 1.0] },
      { colA: [0.06, 0.28, 0.16], colB: [0.22, 0.32, 0.26], atmo: [0.32, 1.0, 0.52] },
      { colA: [0.14, 0.32, 0.62], colB: [0.78, 0.62, 0.34], atmo: [0.48, 0.86, 1.0] },
      { colA: [0.46, 0.08, 0.34], colB: [0.44, 0.24, 0.30], atmo: [1.0, 0.30, 0.62] }
    ];
    return attachBodySectorModel({ kind: 13, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.warpGate[variantIdx].key }, b);
  }
  if (bt === "derelict") {
    let pref = -1;
    if (/скиталец|халк|амальгам|hulk|amalgam/.test(txt)) pref = 1;
    else if (/ксенос|эльдар|био|тиранид|остов|xenos|eldar|husk/.test(txt)) pref = 2;
    else if (/форт|станц|руин|крепост|fort|station|ruin/.test(txt)) pref = 3;
    else if (/крейсер|корабл|линкор|фрегат|cruiser|ship/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(14, BODY_3D_MODELS.derelict.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.28, 0.24, 0.22], colB: [0.62, 0.52, 0.42], atmo: [0.96, 0.58, 0.26] },
      { colA: [0.24, 0.26, 0.22], colB: [0.54, 0.50, 0.40], atmo: [0.74, 0.86, 0.38] },
      { colA: [0.22, 0.30, 0.34], colB: [0.54, 0.68, 0.66], atmo: [0.48, 0.92, 0.88] },
      { colA: [0.26, 0.28, 0.32], colB: [0.58, 0.56, 0.54], atmo: [0.58, 0.82, 1.0] }
    ];
    return attachBodySectorModel({ kind: 14, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.derelict[variantIdx].key }, b);
  }
  if (bt === "anomaly") {
    let pref = -1;
    if (/хроно|врем|тессеракт|куб|парадокс|chrono|time|tesseract|cube/.test(txt)) pref = 1;
    else if (/пси|шторм|молн|эфир|psy|storm|bolt/.test(txt)) pref = 2;
    else if (/пустот|зев|тьм|чёрн|черн|грав|void|maw|dark/.test(txt)) pref = 3;
    else if (/варп|вихр|иммат|warp|vortex/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(15, BODY_3D_MODELS.anomaly.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.52, 0.12, 0.34], colB: [0.96, 0.28, 0.54], atmo: [1.0, 0.46, 0.78] },
      { colA: [0.16, 0.42, 0.66], colB: [0.88, 0.76, 0.38], atmo: [0.54, 0.94, 1.0] },
      { colA: [0.18, 0.24, 0.62], colB: [0.46, 0.82, 1.0],  atmo: [0.76, 0.92, 1.0] },
      { colA: [0.22, 0.08, 0.38], colB: [0.68, 0.16, 0.42], atmo: [0.84, 0.44, 0.96] }
    ];
    return attachBodySectorModel({ kind: 15, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.anomaly[variantIdx].key }, b);
  }
  if (bt === "warpRift") {
    const tier = Math.max(1, Math.min(3, Math.round(Number(s.riftTier) || 2)));
    const pal = resolveRiftPalette(s.riftPalette);
    const riftPath = normalizeRiftPath(s.riftPath);
    const riftWidth = Math.max(22, Math.min(160, Math.round(Number(s.riftWidth) || 56)));
    return {
      kind: 17,
      variantIdx: tier,
      colA: pal.edgeRgb.map(v => v * 0.56),
      colB: pal.edgeRgb,
      atmo: pal.coreRgb,
      riftPalette: pal,
      riftPath,
      riftWidth,
      ring: 0,
      shattered: 0,
      seed,
      key: "warpRift"
    };
  }
  if (bt === "shipGraveyard") {
    const graveyardCfg = normalizeGraveyardConfig(s.graveyard, seed);
    return {
      kind: 18,
      variantIdx: 0,
      colA: [0.30, 0.27, 0.24],
      colB: [0.74, 0.58, 0.36],
      atmo: [0.94, 0.58, 0.26],
      graveyardCfg,
      ring: 0,
      shattered: 0,
      seed,
      key: "shipGraveyard"
    };
  }
  if (["dustCloud", "asteroidField", "asteroidCluster", "radiationField", "gravityRiptide", "other"].includes(bt)) {
    const pref = bt === "asteroidCluster" || bt === "asteroidField" ? 0
      : bt === "dustCloud" ? 1
      : bt === "radiationField" ? 2
      : bt === "gravityRiptide" ? 3
      : -1;
    const variantIdx = pickModelVariant(16, BODY_3D_MODELS.field.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.34, 0.30, 0.26], colB: [0.68, 0.60, 0.50], atmo: [0.88, 0.78, 0.62] },
      { colA: [0.46, 0.28, 0.18], colB: [0.86, 0.62, 0.38], atmo: [1.0, 0.78, 0.50] },
      { colA: [0.14, 0.44, 0.20], colB: [0.48, 0.94, 0.38], atmo: [0.66, 1.0, 0.56] },
      { colA: [0.14, 0.28, 0.56], colB: [0.42, 0.78, 1.0],  atmo: [0.64, 0.92, 1.0] }
    ];
    return attachBodySectorModel({ kind: 16, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.field[variantIdx].key }, b);
  }

  const isShatteredFlag = Boolean(s.shattered || s.worldClass === "shattered");
  const isPlanetoidFlag = Boolean(bt === "planetoid" || s.bodySize === "planetoid");
  let base = resolvePlanet3DSpec({
    id: b.id, name: b.name, bodyType: s.bodyType, bodySize: s.bodySize, starClass: s.starClass,
    starColorPreset: s.starColorPreset, starCustomColor: s.starCustomColor, starSize: s.starSize,
    worldClass: s.worldClass, worldEnv: s.worldEnv, climate: s.climate,
    shattered: isShatteredFlag,
    isPlanetoid: isPlanetoidFlag,
    description: s.description, orbitalFeatures: s.orbitalFeatures
  }, { asStar: bt === "star" });

  if ((bt === "planet" || bt === "planetoid") && !s.worldClass) {
    const zKey = s.zone || (orbIndex === 0 ? "innerCauldron" : orbIndex >= totalOrbs - 1 ? "outerReaches" : "primaryBiosphere");
    const zoneKinds = bt === "planetoid"
      ? [9, 3, 5]
      : zKey === "innerCauldron" ? [4, 5, 9, 2]
      : zKey === "outerReaches" ? [3, 9, 7, 8]
      : [0, 7, 5, 8, 3];
    let pickedKind = zoneKinds[(h + orbIndex) % zoneKinds.length];
    if (pickedKind === prevKind) {
      pickedKind = zoneKinds[(zoneKinds.indexOf(pickedKind) + 1) % zoneKinds.length];
    }
    const bank = PLANET_VARIANT_BANKS[pickedKind];
    if (bank) {
      const vIdx = (h + orbIndex) % bank.length;
      const ringAuto = (bt === "planet" && zKey === "outerReaches" && pickedKind === 3 && (h % 3 === 0)) ? 1 : base.ring;
      base = { ...base, ...bank[vIdx], kind: pickedKind, variantIdx: vIdx, ring: ringAuto, hasRing: ringAuto };
    }
  }

  if (usedFingerprints && base.kind <= 9) {
    const bank = PLANET_VARIANT_BANKS[base.kind];
    if (bank && bank.length > 1) {
      let chosenIdx = Number.isInteger(base.variantIdx) ? base.variantIdx : (h % bank.length);
      for (let step = 0; step < bank.length; step++) {
        const tryIdx = (chosenIdx + step) % bank.length;
        const fp = `${base.kind}:${tryIdx}`;
        if (!usedFingerprints.has(fp)) {
          chosenIdx = tryIdx;
          break;
        }
      }
      const v = bank[chosenIdx];
      const ringVal = (bt === "gasGiant")
        ? (v.ring != null ? v.ring : ((orbIndex + chosenIdx) % 2 === 0 ? 1 : 0))
        : (base.ring || (/кольц|ring/i.test(`${s.description || ""} ${s.orbitalFeatures || ""}`) ? 1 : 0));
      base = { ...base, ...v, variantIdx: chosenIdx, ring: ringVal, hasRing: ringVal };
    }
    usedFingerprints.add(`${base.kind}:${base.variantIdx ?? 0}`);
  }
  if (isShatteredFlag && bt !== "star") {
    base = { ...base, shattered: 1, shatteredShardsUrl: resolveShatteredShardsGlbUrl() };
  }
  if (isPlanetoidFlag && bt !== "star") {
    base = { ...base, isPlanetoid: 1 };
  }
  return attachBodySectorModel(base, b);
}

export function rebuildSystemSpecs(S3D, lay) {
  S3D._systemSpecs.clear();
  if (!lay) return;
  const used = new Set();
  for (const gr of (lay.groups || [])) {
    gr.stars.forEach((st, si) => {
      S3D._systemSpecs.set(st.id, resolveDiverseBodySpec(st, si, gr.stars.length));
    });
    let prevKind = -1;
    const totalOrbs = Math.max(1, gr.orbits.length);
    gr.orbits.forEach((o, oi) => {
      const sp = resolveDiverseBodySpec(o.b, oi, totalOrbs, used, prevKind);
      prevKind = sp.kind;
      S3D._systemSpecs.set(o.b.id, sp);
      for (let mi = 0; mi < (o.moons || []).length; mi++) {
        const m = o.moons[mi];
        S3D._systemSpecs.set(m.b.id, resolveDiverseBodySpec(m.b, mi, o.moons.length, used, prevKind));
      }
    });
  }
  for (let i = 0; i < (lay.statics || []).length; i++) {
    const st = lay.statics[i];
    S3D._systemSpecs.set(st.b.id, resolveDiverseBodySpec(st.b, i, lay.statics.length, used));
  }
}

export function getCachedSpec(S3D, b, orbIdx, totalOrbs) {
  const pre = S3D._systemSpecs.get(b.id);
  if (pre) return pre;
  const gSig = b.system.graveyard ? JSON.stringify(b.system.graveyard) : "";
  const rSig = b.system.bodyType === "warpRift" ? `${b.system.riftWidth || 56}:${b.system.riftPalette || "cicatrix"}:${JSON.stringify(b.system.riftPath || [])}` : "";
  const k = `${b.id}:${b.system.bodyType}:${b.system.bodySize || ""}:${b.system.modelVariant ?? ""}:${b.system.allegiance || ""}:${b.system.starClass || ""}:${b.system.starColorPreset || ""}:${b.system.starCustomColor || ""}:${b.system.starSize ?? 0}:${b.system.worldClass || ""}:${b.system.shattered ? 1 : 0}:${b.system.riftTier || 0}:${rSig}:${b.system.climate || ""}:${b.system.exotic ? 1 : 0}:${gSig}:${resolveBodySectorModelId(b) || ""}:${orbIdx}`;
  let sp = S3D._specCache.get(k);
  if (!sp) {
    sp = resolveDiverseBodySpec(b, orbIdx, totalOrbs);
    if (S3D._specCache.size > 300) S3D._specCache.clear();
    S3D._specCache.set(k, sp);
  }
  return sp;
}

function starWorldRadius3D(st) {
  const app = resolveStarAppearance(st);
  if (app.hasExplicitSize) return app.radius3D;
  const rawStarSz = STAR_SIZE[st?.system?.starClass] || 94;
  return Math.max(46, Math.min(112, rawStarSz * 0.80));
}

/** Спокойный кеплеровский период обращения планеты в 3D-оррерии (в секундах): ~4.5–28 мин при ровной линейной скорости ~2.3–2.9 ед/с. */
export function orbitDur3D(r) {
  return Math.max(180, Math.round(340 * Math.pow(Math.max(80, Number(r) || 150) / 150, 1.15)));
}

export function collectBodies3D(S3D, lay, isGM) {
  const bodies3D = [];
  const hasStar = Boolean(lay?.groups?.[0]?.stars?.length > 0);
  let mainStarPos = hasStar ? [0, 0, 0] : [220, 420, 260];
  let mainStarCol = hasStar ? [1.0, 0.88, 0.62] : [0.64, 0.78, 0.98];
  let mainStarRad = hasStar ? 75 : 50;
  let binaryPair = null;
  const binMode = String(lay?.actor?.system?.binaryInteraction || "none");

  for (const gr of lay.groups) {
    const gcx = gr.c[0] - CX, gcz = gr.c[1] - CY;
    const starRads = gr.stars.map(starWorldRadius3D);
    const maxStarRad = starRads.length ? Math.max(...starRads) : 75;
    const isInteractingPair = gr.gi === 0 && gr.stars.length >= 2 && binMode !== "none";
    const pairSum = gr.stars.length >= 2 ? (starRads[0] + starRads[1]) : maxStarRad * 2;
    const baseOffR = gr.stars.length > 1 ? Math.max(54, maxStarRad * (maxStarRad > 85 ? 1.08 : 0.84)) : 0;
    const offR = isInteractingPair
      ? (binMode === "contactStorm"
        ? Math.max(54, pairSum * 0.59)
        : Math.max(66, pairSum * 0.76))
      : baseOffR;
    const binOmega = isInteractingPair
      ? (binMode === "contactStorm" ? 0.036 : 0.026)
      : 0.022;
    const pairRecs = [];
    gr.stars.forEach((st, si) => {
      const binAng = S3D.time * binOmega + si * ((2 * Math.PI) / Math.max(1, gr.stars.length));
      const spec = getCachedSpec(S3D, st, si, gr.stars.length);
      const rad = starRads[si];
      const pos = [gcx + Math.cos(binAng) * offR, 0, gcz + Math.sin(binAng) * offR];
      if (gr.gi === 0 && si === 0) { mainStarPos = pos; mainStarCol = spec.colA; mainStarRad = rad; }
      if (isInteractingPair && si < 2) pairRecs.push({ pos, r: rad, col: spec.colA, atmo: spec.atmo || spec.colA });
      bodies3D.push({
        id: st.id, name: st.name, sub: STAR_CLASSES[st.system.starClass] || "Звезда",
        pos, r: rad, spec, isStar: true, is3D: true,
        isPulsar: st.system.starClass === "pulsar" || st.system.starClass === "magnetar",
        body: st
      });
    });
    if (isInteractingPair && pairRecs.length >= 2) {
      const [s0, s1] = pairRecs[0].r >= pairRecs[1].r ? [pairRecs[0], pairRecs[1]] : [pairRecs[1], pairRecs[0]];
      binaryPair = {
        mode: binMode,
        starA: s0,
        starB: s1,
        mid: [(s0.pos[0] + s1.pos[0]) * 0.5, 0, (s0.pos[2] + s1.pos[2]) * 0.5]
      };
    }

    const totalOrbs = Math.max(1, gr.orbits.length);
    gr.orbits.forEach((o, oi) => {
      const b = o.b;
      const dur = Math.max(120, Number(o.dur) || orbitDur3D(o.r));
      const baseDeg = Number.isFinite(o.a) ? o.a : Number.isFinite(o.a0) ? o.a0 : ((oi * 137.5 + (hashStr(b.id) % 90)) % 360);
      const ang = ((baseDeg + (S3D.time / dur) * 360) * Math.PI) / 180;
      const incl = (((hashStr(b.id) % 11) - 5) * 0.018);
      o._incl = incl;
      o._oi = oi;
      const wx = gcx + Math.sin(ang) * o.r;
      const wz = gcz - Math.cos(ang) * o.r;
      const wy = Math.sin(ang + oi) * o.r * incl;
      const isPlanetoid = b.system.bodyType === "planetoid" || b.system.bodySize === "planetoid";
      const isSphere = b.system.bodyType === "planet" || b.system.bodyType === "gasGiant" || isPlanetoid;
      const rad = isPlanetoid
        ? Math.max(9.4, Math.min(12.6, (bodySize(b.system, false) || 16) * 0.68))
        : isSphere
          ? Math.max(15, Math.min(34, (bodySize(b.system, false) || 24) * 0.72))
          : 19.5;
      const spec = getCachedSpec(S3D, b, oi, totalOrbs);
      const msk = masked(b, isGM);
      const hasRing = Boolean(!msk && (spec?.ring || spec?.hasRing || spec?.sectorModelId === "gasgiant-ringed"));
      bodies3D.push({
        id: b.id, name: msk ? "Неизвестный объект" : b.name,
        sub: msk ? "Не разведано" : (BODY_TYPES[b.system.bodyType]?.label || "Тело"),
        pos: [wx, wy, wz], r: rad, spec, is3D: true, isSphere, isPlanetoid, isStar: false, isMasked: msk, hasRing, main: !!o.main, body: b, o
      });

      for (const m of (o.moons || [])) {
        const mDur = Math.max(90, Number(m.dur) || 140);
        const mBase = Number.isFinite(m.a) ? m.a : Number.isFinite(m.a0) ? m.a0 : (hashStr(m.b.id) % 360);
        const mAng = ((mBase + (S3D.time / mDur) * 360) * Math.PI) / 180;
        const mRadOrb = spec.customGlbUrl
          ? (rad * 1.55 + 18 + (m.r || 16) * 0.55)
          : (rad + 15 + (m.r || 16) * 0.48);
        const mHash = hashStr(m.b.id);
        const mTiltPhase = ((mHash % 360) * Math.PI) / 180;
        const mTiltY = 2.4 + (mHash % 5) * 0.55;
        const mPos = [
          wx + Math.sin(mAng) * mRadOrb,
          wy + Math.sin(mAng + mTiltPhase) * mTiltY,
          wz - Math.cos(mAng) * mRadOrb
        ];
        const mIsSphere = m.b.system.bodyType === "moon" || m.b.system.bodyType === "planet" || m.b.system.bodyType === "planetoid";
        const mMsk = masked(m.b, isGM);
        bodies3D.push({
          id: m.b.id, name: mMsk ? "Спутник" : m.b.name,
          sub: mMsk ? "Не разведано" : (BODY_TYPES[m.b.system.bodyType]?.label || "Спутник"),
          pos: mPos, r: Math.max(mIsSphere ? 6.0 : 10.5, rad * (mIsSphere ? 0.34 : 0.54)),
          spec: getCachedSpec(S3D, m.b, oi, 4),
          is3D: true, isSphere: mIsSphere, isMoon: true, isMasked: mMsk,
          parentPos: [wx, wy, wz], moonOrbR: mRadOrb, moonTiltPhase: mTiltPhase, moonTiltY: mTiltY, body: m.b
        });
      }
    });
  }

  let riftLightPos = null;
  for (let si = 0; si < (lay.statics || []).length; si++) {
    const st = lay.statics[si];
    const b = st.b;
    const msk = masked(b, isGM);
    const bt = b.system.bodyType;
    const spec = getCachedSpec(S3D, b, si, lay.statics.length);
    const pos = [st.x - CX, 0, st.y - CY];
    if (bt === "warpRift") {
      const tier = Math.max(1, Math.min(3, Math.round(Number(b.system.riftTier) || 2)));
      const tMeta = WARP_RIFT_TIERS[tier] || WARP_RIFT_TIERS[2];
      const riftPath = normalizeRiftPath(b.system.riftPath);
      const hasRiftPath = riftPath.length >= 2;
      const riftWidth = Math.max(22, Math.min(160, Math.round(Number(b.system.riftWidth) || 56)));
      const riftPal = resolveRiftPalette(b.system.riftPalette);
      const rMeasure = hasRiftPath ? measureRiftPath(riftPath) : null;
      const riftPos = hasRiftPath ? [rMeasure.centroid[0], 0, rMeasure.centroid[1]] : pos;
      const riftRad = hasRiftPath
        ? Math.max(28, Math.min(180, Math.round((rMeasure.radius * 0.55 + riftWidth * 0.48) * 10) / 10))
        : Math.round(24 * tMeta.scale * 10) / 10;
      if (!riftLightPos) riftLightPos = riftPos;
      bodies3D.push({
        id: b.id, name: msk ? "Аномальный сигнал" : b.name,
        sub: msk ? "Не разведано" : `Варп-разлом · ${tMeta.label}`,
        pos: riftPos, r: riftRad,
        spec, is3D: true, isSphere: false, isStar: false, isMasked: msk, isStatic: true,
        isWarpRift: true, hasRiftPath, riftPath, riftWidth, riftTier: tier, riftPalette: riftPal, body: b
      });
      continue;
    }
    if (bt === "shipGraveyard") {
      const gCfg = spec.graveyardCfg || normalizeGraveyardConfig(b.system.graveyard, spec.seed);
      const graveyardInstances = generateGraveyardInstances(gCfg, pos, Math.hypot(pos[0], pos[2]));
      bodies3D.push({
        id: b.id, name: msk ? "Облако обломков" : b.name,
        sub: msk ? "Не разведано" : formatGraveyardMixSummary(gCfg),
        pos, r: Math.max(26, Math.min(78, gCfg.spread * 0.58)),
        spec, is3D: true, isSphere: false, isStar: false, isMasked: msk, isStatic: true,
        isGraveyard: true, graveyardInstances, body: b
      });
      continue;
    }
    const isField = ["dustCloud", "asteroidField", "asteroidCluster", "radiationField", "gravityRiptide"].includes(bt);
    bodies3D.push({
      id: b.id, name: msk ? "Неизвестный сигнал" : b.name,
      sub: msk ? "Не разведано" : (BODY_TYPES[bt]?.label || "Объект"),
      pos, r: isField ? 25 : 18.5,
      spec,
      is3D: true, isSphere: false, isStar: false, isMasked: msk, isStatic: true, body: b
    });
  }
  if (!hasStar && riftLightPos) {
    mainStarPos = [riftLightPos[0], 26, riftLightPos[2]];
    mainStarCol = [0.92, 0.34, 0.68];
  }
  return { bodies3D, mainStarPos, mainStarCol, mainStarRad, hasStar, binaryPair };
}
