// module/apps/sector/webgl/planet-presets.mjs
// Палитры пресетов 3D-сфер (планеты, гиганты, звёзды, сингулярности) и детерминированный подбор пресета.

import { resolvePlanetArt } from "../planet-art.mjs";
import { hashStr } from "../geometry.mjs";
import { resolveStarAppearance } from "../../../constants/star-appearance.mjs";

export const PLANET_PRESETS = Object.freeze({
  terra:    { kind: 0, colA: [0.10, 0.24, 0.42], colB: [0.22, 0.36, 0.24], atmo: [0.38, 0.66, 0.98], ring: 0 },
  hive:     { kind: 1, colA: [0.24, 0.22, 0.20], colB: [0.50, 0.44, 0.36], atmo: [0.82, 0.68, 0.42], ring: 0 },
  forge:    { kind: 2, colA: [0.42, 0.16, 0.10], colB: [0.68, 0.30, 0.16], atmo: [0.92, 0.46, 0.24], ring: 0 },
  ice:      { kind: 3, colA: [0.24, 0.44, 0.64], colB: [0.76, 0.86, 0.95], atmo: [0.56, 0.82, 1.00], ring: 0 },
  lava:     { kind: 4, colA: [0.16, 0.11, 0.10], colB: [0.34, 0.22, 0.18], atmo: [0.95, 0.36, 0.14], ring: 0 },
  desert:   { kind: 5, colA: [0.52, 0.36, 0.20], colB: [0.78, 0.60, 0.36], atmo: [0.92, 0.74, 0.48], ring: 0 },
  gas:      { kind: 6, colA: [0.46, 0.34, 0.24], colB: [0.80, 0.66, 0.48], atmo: [0.88, 0.72, 0.50], ring: 1 },
  gasCold:  { kind: 6, colA: [0.20, 0.36, 0.58], colB: [0.54, 0.74, 0.90], atmo: [0.54, 0.78, 0.98], ring: 1 },
  gasWarp:  { kind: 6, colA: [0.34, 0.18, 0.46], colB: [0.68, 0.38, 0.74], atmo: [0.82, 0.46, 0.92], ring: 1 },
  ocean:    { kind: 7, colA: [0.08, 0.28, 0.48], colB: [0.18, 0.44, 0.34], atmo: [0.36, 0.72, 1.00], ring: 0 },
  fortress: { kind: 8, colA: [0.24, 0.28, 0.34], colB: [0.50, 0.54, 0.60], atmo: [0.62, 0.74, 0.92], ring: 0 },
  shrine:   { kind: 8, colA: [0.42, 0.36, 0.26], colB: [0.78, 0.70, 0.52], atmo: [0.96, 0.84, 0.52], ring: 0 },
  barren:   { kind: 9, colA: [0.26, 0.26, 0.28], colB: [0.48, 0.46, 0.44], atmo: [0.46, 0.52, 0.62], ring: 0 },
  starGold:      { kind: 10, variant: 0, colA: [1.00, 0.84, 0.46], colB: [0.90, 0.46, 0.12], atmo: [1.00, 0.78, 0.36], ring: 0 },
  starOrange:    { kind: 10, variant: 0, colA: [1.00, 0.68, 0.30], colB: [0.84, 0.28, 0.08], atmo: [0.98, 0.56, 0.22], ring: 0 },
  starBlue:      { kind: 10, variant: 0, colA: [0.72, 0.90, 1.00], colB: [0.24, 0.52, 0.98], atmo: [0.48, 0.78, 1.00], ring: 0 },
  starWhite:     { kind: 10, variant: 0, colA: [0.94, 0.96, 1.00], colB: [0.56, 0.68, 0.86], atmo: [0.78, 0.88, 1.00], ring: 0 },
  starRed:       { kind: 10, variant: 0, colA: [1.00, 0.46, 0.22], colB: [0.72, 0.12, 0.08], atmo: [0.96, 0.34, 0.18], ring: 0 },
  starGreen:     { kind: 10, variant: 1, colA: [0.36, 1.00, 0.62], colB: [0.06, 0.44, 0.24], atmo: [0.24, 0.96, 0.58], ring: 0 },
  starViolet:    { kind: 10, variant: 2, colA: [0.84, 0.44, 1.00], colB: [0.34, 0.08, 0.62], atmo: [0.76, 0.34, 1.00], ring: 0 },
  darkStar:      { kind: 10, variant: 3, colA: [0.64, 0.72, 0.96], colB: [0.18, 0.16, 0.32], atmo: [0.72, 0.78, 0.98], ring: 0 },
  magnetar:      { kind: 10, variant: 4, colA: [0.64, 0.86, 1.00], colB: [0.20, 0.28, 0.94], atmo: [0.46, 0.74, 1.00], ring: 0 },
  prismaticStar: { kind: 10, variant: 5, colA: [0.62, 0.96, 0.92], colB: [0.86, 0.44, 0.94], atmo: [0.74, 0.94, 1.00], ring: 0 },
  wolfRayet:     { kind: 10, variant: 6, colA: [0.48, 0.98, 1.00], colB: [0.12, 0.44, 0.72], atmo: [0.32, 0.92, 0.96], ring: 0 },
  blackHole:     { kind: 11, variant: 0, colA: [0.84, 0.56, 1.00], colB: [0.42, 0.16, 0.78], atmo: [0.76, 0.44, 1.00], ring: 0 },
  whiteHole:     { kind: 11, variant: 1, colA: [1.00, 0.98, 0.92], colB: [0.58, 0.88, 1.00], atmo: [0.86, 0.96, 1.00], ring: 0 },
  redHole:       { kind: 11, variant: 2, colA: [1.00, 0.22, 0.24], colB: [0.58, 0.04, 0.14], atmo: [1.00, 0.18, 0.34], ring: 0 }
});

export const PLANET_VARIANT_BANKS = Object.freeze({
  0: [
    { colA: [0.08, 0.24, 0.46], colB: [0.22, 0.42, 0.24], atmo: [0.38, 0.72, 1.00] },
    { colA: [0.09, 0.32, 0.40], colB: [0.46, 0.42, 0.22], atmo: [0.46, 0.84, 0.88] },
    { colA: [0.12, 0.20, 0.38], colB: [0.48, 0.28, 0.20], atmo: [0.64, 0.76, 0.96] },
    { colA: [0.10, 0.30, 0.30], colB: [0.24, 0.52, 0.36], atmo: [0.42, 0.88, 0.78] }
  ],
  1: [
    { colA: [0.22, 0.20, 0.19], colB: [0.48, 0.42, 0.34], atmo: [0.88, 0.70, 0.38] },
    { colA: [0.16, 0.22, 0.28], colB: [0.38, 0.46, 0.54], atmo: [0.54, 0.82, 1.00] },
    { colA: [0.28, 0.16, 0.14], colB: [0.54, 0.34, 0.24], atmo: [0.96, 0.58, 0.32] },
    { colA: [0.16, 0.24, 0.20], colB: [0.36, 0.46, 0.38], atmo: [0.56, 0.88, 0.64] }
  ],
  2: [
    { colA: [0.42, 0.16, 0.10], colB: [0.68, 0.30, 0.16], atmo: [0.94, 0.48, 0.24] },
    { colA: [0.22, 0.20, 0.22], colB: [0.46, 0.38, 0.34], atmo: [0.96, 0.54, 0.22] },
    { colA: [0.32, 0.14, 0.18], colB: [0.58, 0.24, 0.26], atmo: [0.94, 0.40, 0.44] },
    { colA: [0.20, 0.24, 0.28], colB: [0.42, 0.46, 0.50], atmo: [0.48, 0.80, 1.00] }
  ],
  3: [
    { colA: [0.22, 0.44, 0.66], colB: [0.78, 0.88, 0.96], atmo: [0.56, 0.84, 1.00] },
    { colA: [0.16, 0.36, 0.46], colB: [0.68, 0.88, 0.88], atmo: [0.48, 0.92, 0.90] },
    { colA: [0.28, 0.28, 0.46], colB: [0.76, 0.78, 0.94], atmo: [0.66, 0.72, 1.00] },
    { colA: [0.30, 0.40, 0.50], colB: [0.88, 0.92, 0.96], atmo: [0.74, 0.88, 1.00] }
  ],
  4: [
    { colA: [0.16, 0.11, 0.10], colB: [0.34, 0.22, 0.18], atmo: [0.96, 0.38, 0.14] },
    { colA: [0.14, 0.10, 0.14], colB: [0.34, 0.18, 0.22], atmo: [0.94, 0.26, 0.36] },
    { colA: [0.20, 0.18, 0.10], colB: [0.44, 0.36, 0.18], atmo: [0.96, 0.70, 0.22] },
    { colA: [0.12, 0.14, 0.12], colB: [0.28, 0.32, 0.22], atmo: [0.68, 0.88, 0.28] }
  ],
  5: [
    { colA: [0.54, 0.36, 0.18], colB: [0.82, 0.62, 0.38], atmo: [0.94, 0.76, 0.48] },
    { colA: [0.48, 0.24, 0.16], colB: [0.76, 0.42, 0.26], atmo: [0.92, 0.56, 0.38] },
    { colA: [0.46, 0.40, 0.28], colB: [0.78, 0.72, 0.56], atmo: [0.90, 0.84, 0.68] },
    { colA: [0.40, 0.30, 0.24], colB: [0.68, 0.50, 0.38], atmo: [0.82, 0.68, 0.54] }
  ],
  6: [
    { colA: [0.46, 0.34, 0.22], colB: [0.84, 0.68, 0.46], atmo: [0.92, 0.76, 0.50], ring: 1 },
    { colA: [0.14, 0.34, 0.58], colB: [0.48, 0.76, 0.94], atmo: [0.46, 0.80, 1.00], ring: 1 },
    { colA: [0.48, 0.20, 0.14], colB: [0.82, 0.48, 0.30], atmo: [0.94, 0.56, 0.36], ring: 0 },
    { colA: [0.30, 0.18, 0.44], colB: [0.66, 0.40, 0.78], atmo: [0.80, 0.52, 0.96], ring: 1 },
    { colA: [0.16, 0.42, 0.38], colB: [0.46, 0.76, 0.66], atmo: [0.48, 0.90, 0.78], ring: 0 }
  ],
  7: [
    { colA: [0.07, 0.26, 0.48], colB: [0.18, 0.44, 0.34], atmo: [0.36, 0.76, 1.00] },
    { colA: [0.06, 0.34, 0.44], colB: [0.22, 0.56, 0.46], atmo: [0.42, 0.90, 0.92] },
    { colA: [0.10, 0.20, 0.44], colB: [0.34, 0.38, 0.52], atmo: [0.52, 0.72, 1.00] },
    { colA: [0.10, 0.30, 0.32], colB: [0.36, 0.52, 0.34], atmo: [0.48, 0.84, 0.74] }
  ],
  8: [
    { colA: [0.24, 0.28, 0.34], colB: [0.52, 0.56, 0.64], atmo: [0.64, 0.76, 0.94] },
    { colA: [0.42, 0.36, 0.26], colB: [0.78, 0.70, 0.52], atmo: [0.96, 0.84, 0.52] },
    { colA: [0.30, 0.26, 0.30], colB: [0.62, 0.56, 0.58], atmo: [0.86, 0.72, 0.82] },
    { colA: [0.26, 0.32, 0.28], colB: [0.54, 0.62, 0.54], atmo: [0.70, 0.86, 0.72] }
  ],
  9: [
    { colA: [0.26, 0.26, 0.28], colB: [0.50, 0.48, 0.46], atmo: [0.48, 0.54, 0.64] },
    { colA: [0.32, 0.26, 0.22], colB: [0.58, 0.48, 0.40], atmo: [0.68, 0.58, 0.48] },
    { colA: [0.20, 0.24, 0.32], colB: [0.42, 0.48, 0.58], atmo: [0.52, 0.66, 0.82] },
    { colA: [0.28, 0.22, 0.26], colB: [0.52, 0.42, 0.46], atmo: [0.66, 0.54, 0.64] }
  ]
});

// The same physical surface must survive a change of view, orbital order or era.
// Class describes what has been built. Environment describes what it was built on.
export const PLANET_CLASS = Object.freeze({
  hive: 1, forge: 2, agri: 3, civilised: 4, industrial: 5, mining: 6, quarry: 7,
  shattered: 8, fortress: 9, knight: 10, shrine: 11, cardinal: 12, cemetery: 13,
  pleasure: 14, feudal: 15, feral: 16, frontier: 17, research: 18, penal: 19,
  warZone: 20, quarantine: 21
});

export function planetSource(body) {
  const d = body?.system ?? {};
  return {
    id: body?.id || body?._id, name: body?.name, bodyType: d.bodyType, bodySize: d.bodySize,
    starClass: d.starClass, starColorPreset: d.starColorPreset, starCustomColor: d.starCustomColor, starSize: d.starSize,
    worldClass: d.worldClass, worldEnv: d.worldEnv, climate: d.climate, habitability: d.habitability,
    zone: d.zone, atmosphereType: d.atmosphereType, atmospherePresence: d.atmospherePresence,
    shattered: d.shattered, exotic: d.exotic, modelVariant: d.modelVariant, riftTier: d.riftTier,
    description: d.description, orbitalFeatures: d.orbitalFeatures,
    planetArt: body?.flags?.["warhammer-dbc"]?.planetArt ?? null
  };
}

const CLASS_KEY = Object.freeze({
  capital: "hive", hive: "hive", forge: "forge", industrial: "forge",
  fortress: "fortress", warzone: "fortress", shrine: "shrine", cardinal: "shrine",
  mining: "barren", quarry: "barren", cemetery: "barren", penal: "barren",
  dead: "barren", tomb: "barren", shipyard: "barren", beacon: "barren",
  pleasure: "ocean", ocean: "ocean", ice: "ice", desert: "desert",
  death: "lava", lava: "lava", daemon: "lava", shattered: "lava",
  agri: "terra", knight: "terra", civilised: "terra", feudal: "terra",
  frontier: "terra", feral: "terra", quarantine: "terra", research: "ice"
});

function surfaceKey(src, role, env, type, climate, name, seed) {
  if (type === "gasgiant" || role === "gas") {
    if (src.exotic || /варп|фиолет|пурпур/i.test(name)) return "gasWarp";
    if (["cold", "ice"].includes(climate) || (!climate && /холод|лед|борей/i.test(name))) return "gasCold";
    return "gas";
  }
  if (env === "ice" || env === "desert" || env === "ocean") return env;
  if (env === "jungle") return "terra";
  if (env === "dead") return climate === "burning" ? "lava" : "barren";
  if (env === "death") return climate === "ice" ? "ice" : "lava";
  const city = ["capital", "hive", "forge", "industrial", "fortress", "shrine", "cardinal", "warzone"].includes(role);
  if (env === "temperate") return city ? CLASS_KEY[role] : "terra";
  if (["cold", "ice"].includes(climate)) return "ice";
  if (climate === "burning") return "lava";
  if (climate === "hot") return "desert";
  if (Object.hasOwn(CLASS_KEY, role)) return CLASS_KEY[role];
  if (type === "moon" || type === "planetoid" || src.bodySize === "planetoid" || src.atmospherePresence === "none") return "barren";
  if (climate === "temperate" || ["liquidWater", "limitedEcosystem", "verdant"].includes(src.habitability)) return "terra";

  // Legacy campaign markers only. A name must never replace a GM's chosen environment.
  if (/марс|кузн|риза|стиги|метал|грай|люций|феррум/i.test(name)) return "forge";
  if (/терра|армагеддон|некромунда|рэнос/i.test(name)) return "hive";
  if (/кадия|титан|вигилус|криг|мракодол|мордия/i.test(name)) return "fortress";
  if (/офелия|макрагг|венец|собор|жатва|калт|катачан/i.test(name)) return "terra";
  if (/океан|затон|каллиста|вердант|горизонт/i.test(name)) return "ocean";
  if (/фенрис|валхал|востро|инвит|лед|хлад|нокс|аквилон|осколок|рубеж|саван/i.test(name)) return "ice";
  if (/ноктюрн|баал|горнило|лавов|тартар|вулкан|шлак/i.test(name)) return "lava";
  if (/талларн|пустын|песок|ржавчин|кровопад|котёл|пепел/i.test(name)) return "desert";
  if (/луна|планетоид|гидрафур|бакка|верф|маяк|сепулькр|гробниц|кандал/i.test(name)) return "barren";
  const pool = src.zone === "innerCauldron" ? ["lava", "desert", "barren"]
    : src.zone === "outerReaches" ? ["ice", "barren", "ocean"]
    : ["terra", "desert", "ice", "ocean", "barren", "lava", "fortress"];
  return pool[seed % pool.length];
}

/** Подбирает 3D-пресет сферы по данным системы, мира или небесного тела. */
export function resolvePlanet3DSpec(src = {}, opts = {}) {
  const role = String(src.worldClass || src.role || src.planetKind || "").toLowerCase();
  const starClass = String(src.starClass || "").toLowerCase();
  const nameTxt = String(src.name || "").toLowerCase();
  const bodyType = String(src.bodyType || "").toLowerCase();
  const climate = String(src.climate || "").toLowerCase();
  const worldEnv = String(src.worldEnv || "").toLowerCase();
  const shattered = Boolean(opts.lost || src.lost || src.shattered || role === "shattered");
  const isPlanetoid = Boolean(src.isPlanetoid || bodyType === "planetoid" || String(src.bodySize || "").toLowerCase() === "planetoid");

  if (bodyType === "warprift") {
    const tier = Math.max(1, Math.min(3, Math.round(Number(src.riftTier) || 2)));
    const hR = hashStr(String(src.id || src.name || "rift"));
    const riftPals = {
      1: { colA: [0.34, 0.08, 0.44], colB: [0.84, 0.24, 0.62], atmo: [0.76, 0.44, 1.0] },
      2: { colA: [0.46, 0.06, 0.32], colB: [0.96, 0.18, 0.48], atmo: [0.90, 0.34, 0.96] },
      3: { colA: [0.54, 0.04, 0.20], colB: [1.00, 0.16, 0.38], atmo: [1.00, 0.42, 0.78] }
    };
    return {
      kind: 17,
      variantIdx: tier,
      variant: tier,
      ...riftPals[tier],
      key: "warpRift",
      seed: (hR % 9973) + 17,
      ring: 0,
      hasRing: 0,
      shattered: 0,
      isPlanetoid: 0
    };
  }

  let key = "";
  const isStarSpec = bodyType === "star" || opts.asStar || (!bodyType && !role && ["blackhole", "whitehole", "redhole"].includes(starClass));
  if (isStarSpec) {
    if (starClass === "blackhole") key = "blackHole";
    else if (starClass === "whitehole") key = "whiteHole";
    else if (starClass === "redhole") key = "redHole";
    else if (starClass === "greenstar") key = "starGreen";
    else if (starClass === "violetstar") key = "starViolet";
    else if (starClass === "darkstar") key = "darkStar";
    else if (starClass === "magnetar") key = "magnetar";
    else if (starClass === "prismaticstar") key = "prismaticStar";
    else if (starClass === "wolfrayet") key = "wolfRayet";
    else if (["bluegiant", "bluestar", "bluesupergiant", "pulsar"].includes(starClass)) key = "starBlue";
    else if (["whitestar", "whitedwarf", "neutronstar"].includes(starClass)) key = "starWhite";
    else if (["orangedwarf", "orangegiant", "subgiant"].includes(starClass)) key = "starOrange";
    else if (["reddwarf", "redgiant", "redsupergiant", "flarestar", "protostar", "browndwarf"].includes(starClass)) key = "starRed";
    else key = "starGold";
  } else {
    key = surfaceKey(src, role, worldEnv, bodyType, climate, nameTxt, hashStr(String(src.id || src.name || "world")));
  }

  const base = PLANET_PRESETS[key] || PLANET_PRESETS.barren;
  const h = hashStr(String(src.id || src.name || key));
  const seed = (h % 9973) + 17;
  const bank = PLANET_VARIANT_BANKS[base.kind];
  const manual = Number.isInteger(opts.variantIndex) ? opts.variantIndex
    : /^\d+$/.test(String(src.modelVariant ?? "")) ? Number(src.modelVariant) : null;
  let varIdx = bank ? h % bank.length : (base.variant ?? 0);
  if (bank && Number.isSafeInteger(manual)) varIdx = ((manual % bank.length) + bank.length) % bank.length;
  else if (key === "gasWarp") varIdx = 3;
  else if (key === "gasCold") varIdx = h % 2 ? 1 : 4;
  else if (key === "gas") varIdx = ["burning", "hot"].includes(climate) ? 2 : 0;
  const variant = bank ? bank[varIdx] : null;
  const ringText = `${src.description || ""} ${src.orbitalFeatures || ""}`;
  const hasRing = isStarSpec || isPlanetoid ? 0
    : opts.hasRing != null ? Number(Boolean(opts.hasRing))
    : /кольц|\brings?\b/i.test(ringText) ? 1 : (variant?.ring ?? base.ring);
  const classKey = role === "capital" ? "hive" : role === "warzone" ? "warZone" : role;
  const classId = Object.hasOwn(PLANET_CLASS, classKey) ? PLANET_CLASS[classKey]
    : key === "hive" ? PLANET_CLASS.hive : key === "forge" ? PLANET_CLASS.forge : 0;
  const density = { none: 0, thin: 0.32, moderate: 0.78, heavy: 1.18 };
  const air = Object.hasOwn(density, src.atmospherePresence) ? density[src.atmospherePresence] : undefined;
  const atmosphere = isPlanetoid ? 0 : base.kind === 6 ? 1 : air ?? (base.kind === 9 || bodyType === "moon" ? 0 : 0.8);
  const toxic = ["corrosive", "toxic"].includes(src.atmosphereType) || role === "plague";
  const biome = worldEnv === "jungle" ? 1 : worldEnv === "death" ? 2 : worldEnv === "dead" ? 3 : 0;
  // uSurface is intentionally numeric: class, air density, biome and surface flags.
  const surface = [classId, atmosphere, biome, (toxic ? 1 : 0) | (bodyType === "moon" ? 2 : 0)];
  const out = {
    ...base,
    ...(variant || {}),
    key, surface,
    variantIdx: varIdx,
    seed,
    ring: hasRing,
    hasRing,
    shattered: shattered ? 1 : 0,
    isPlanetoid: (!isStarSpec && isPlanetoid) ? 1 : 0
  };
  if (!isStarSpec && src.planetArt && ["", "planet", "gasgiant", "moon", "planetoid"].includes(bodyType)) {
    const art = resolvePlanetArt(src.planetArt);
    if (art) {
      out.art = art;
      out.seed = art.seed;
      out.colA = art.palette;
      out.colB = art.land;
      out.atmo = art.air;
      out.ring = out.hasRing = Number(art.rings[0] !== 0 && art.rings[1] > 0);
      if (art.anomaly[0] === 6 && art.anomaly[1] > 0) out.shattered = 1;
    }
  }
  if (isStarSpec) {
    const app = resolveStarAppearance({
      starClass: src.starClass || "yellowDwarf",
      starColorPreset: src.starColorPreset || "",
      starCustomColor: src.starCustomColor || "",
      starSize: src.starSize ?? 0
    });
    if (app.hasCustomColor) {
      if (app.colA) out.colA = app.colA;
      if (app.colB) out.colB = app.colB;
      if (app.atmo) out.atmo = app.atmo;
      if (out.kind === 10) {
        if (app.isPrismaticMode) out.variantIdx = 5;
        else if (out.variantIdx === 5) out.variantIdx = 0;
      }
    }
    out.starSizeTier = app.sizeTier;
    out.starHex = app.hex;
    if (opts.previewSize) out.sizeScale = app.previewScale;
  }
  return out;
}

/** A single lookup for the classic map and the WebGL-free dossier. */
export function planetTextureKind(spec) {
  if (spec.kind === 6) return ["gas-tan", "gas-cold", "gas-warm", "gas-violet", "gas-cold"][spec.variantIdx] || "gas-tan";
  if (spec.shattered) return "lava";
  const biome = spec.surface?.[2];
  if (biome === 1) return "jungle";
  if (biome === 2 && spec.key !== "ice") return "death";
  if (biome === 3 && spec.key === "barren") return "dead";
  if (["ice", "ocean", "desert", "hive", "forge", "lava"].includes(spec.key)) return spec.key;
  if (spec.surface?.[3] & 1) return "toxic";
  return spec.key === "barren" ? "barren" : "terra";
}
