// module/apps/sector/system-look.mjs
// Внешний вид небесных тел, спрайты объектов, фоны туманностей и общие константы слоя системы.

import { BODY_TYPES, ZONES, WORLD_CLASSES } from "../../constants/star-system.mjs";
import { ownerInfo } from "../../constants/star-view.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveCelestialBodyIcon, HUD_ICON_DIR } from "../../helpers/hud-icons.mjs";

const routePath = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

// Абсолютный путь: url() внутри CSS-переменной иначе разрешается от файла стилей.
export const ART = routePath("systems/warhammer-dbc/assets/sector");
export const NEBULA_BG = routePath("systems/warhammer-dbc/assets/rogue-trader/ui/rt-sector-nebula.webp");
export const C = 1400;
export const CX = 700;
export const CY = 700;

export const ZONE_BANDS = {
  innerCauldron:    { r: [100, 250], label: "Внутренний Котёл" },
  primaryBiosphere: { r: [250, 432], label: "Первичная Биосфера" },
  outerReaches:     { r: [432, 640], label: "Внешние Пределы" }
};
export const ZONE_ORDER = ["innerCauldron", "primaryBiosphere", "outerReaches"];
export const MANDEVILLE_R = 690;

/** Каталог 21 процедурной 3D-модели не-планетарных объектов системы (станции, врата, скитальцы, аномалии, поля). */
export const BODY_3D_MODELS = Object.freeze({
  station: Object.freeze([
    { id: 0, key: "ringPort",     label: "Кольцевой порт (Империум)" },
    { id: 1, key: "starFort",     label: "Звёздная крепость «Рамилиес»" },
    { id: 2, key: "forgeDock",    label: "Орбитальная кузница / верфь (Механикус)" },
    { id: 3, key: "chaosSpire",   label: "Чёрная цитадель с клинками (Хаос)" },
    { id: 4, key: "xenosSpire",   label: "Кристальный шпиль-маяк (Ксеносы)" }
  ]),
  warpGate: Object.freeze([
    { id: 0, key: "webwayArch",   label: "Врата Паутины (Двойная арка)" },
    { id: 1, key: "necronGate",   label: "Дольмен-монолит (Некроны)" },
    { id: 2, key: "gyroGate",     label: "Гиро-врата Археотеха" },
    { id: 3, key: "riftGate",     label: "Расколотое Око Разлома" }
  ]),
  derelict: Object.freeze([
    { id: 0, key: "cruiserWreck", label: "Разломленный имперский крейсер" },
    { id: 1, key: "spaceHulk",    label: "Космический Скиталец (амальгама)" },
    { id: 2, key: "xenosHusk",    label: "Ребристый остов ксено-корабля" },
    { id: 3, key: "fortRuins",    label: "Руины орбитального форта" }
  ]),
  anomaly: Object.freeze([
    { id: 0, key: "warpVortex",   label: "Вихрь Имматериума (сингулярность)" },
    { id: 1, key: "tesseract",    label: "Хроно-тессеракт (3D-гиперкуб)" },
    { id: 2, key: "psyMaelstrom", label: "Психический шторм (молнии)" },
    { id: 3, key: "voidMaw",      label: "Зев Пустоты (грав-линза)" }
  ]),
  field: Object.freeze([
    { id: 0, key: "asteroids",    label: "Скопление 3D-астероидов" },
    { id: 1, key: "dustNebula",   label: "Пылевая туманность" },
    { id: 2, key: "radiation",    label: "Радиационный шторм (Черенков)" },
    { id: 3, key: "gravRiptide",  label: "Гравитационный водоворот" }
  ])
});

export function modelsForBodyType(bt) {
  if (bt === "station") return BODY_3D_MODELS.station;
  if (bt === "warpGate") return BODY_3D_MODELS.warpGate;
  if (bt === "derelict") return BODY_3D_MODELS.derelict;
  if (bt === "anomaly") return BODY_3D_MODELS.anomaly;
  if (["dustCloud", "asteroidField", "asteroidCluster", "radiationField", "gravityRiptide", "other"].includes(bt)) {
    return BODY_3D_MODELS.field;
  }
  return null;
}

export const STAR_TINT = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8eef8",
  blueGiant: "#7ab8f0", redGiant: "#d04c2c", supergiant: "#f6e2a6", whiteDwarf: "#d9e4f2",
  neutronStar: "#82d4ee", pulsar: "#74dcf2", blackHole: "#e69a42",
  whiteHole: "#eef8ff", redHole: "#ff3348", greenStar: "#38f08c", violetStar: "#c062ff",
  darkStar: "#8c96c6", magnetar: "#5ca6ff", prismaticStar: "#7cf2e2", wolfRayet: "#3ce8e4",
  flareStar: "#e07828", protostar: "#d472a8", variable: "#dfb466"
};
export const STAR_SIZE = {
  yellowDwarf: 94, orangeDwarf: 86, redDwarf: 76, whiteStar: 98, blueGiant: 128, redGiant: 138,
  supergiant: 152, whiteDwarf: 54, neutronStar: 52, pulsar: 58, blackHole: 110,
  whiteHole: 112, redHole: 118, greenStar: 98, violetStar: 102, darkStar: 92,
  magnetar: 62, prismaticStar: 108, wolfRayet: 126,
  flareStar: 82, protostar: 106, variable: 88
};
export const STAR_TEX = {
  yellowDwarf: "yellow", orangeDwarf: "orange", redDwarf: "red", whiteStar: "white", blueGiant: "blue",
  redGiant: "red", supergiant: "yellow", whiteDwarf: "white", neutronStar: "white", pulsar: "blue",
  blackHole: "orange", whiteHole: "white", redHole: "red", greenStar: "blue", violetStar: "violet",
  darkStar: "violet", magnetar: "blue", prismaticStar: "white", wolfRayet: "blue",
  flareStar: "orange", protostar: "violet", variable: "yellow"
};
export const STAR_ANIM = {
  yellowDwarf:   "star-yellow.webp",
  orangeDwarf:   "star-orange.webp",
  redDwarf:      "star-red.webp",
  redGiant:      "star-red-giant.webp",
  supergiant:    "star-supergiant.webp",
  blueGiant:     "star-blue.webp",
  whiteStar:     "star-white.webp",
  whiteDwarf:    "star-white.webp",
  neutronStar:   "star-pulsar.webp",
  pulsar:        "star-pulsar.webp",
  blackHole:     "star-blackhole.webp",
  whiteHole:     "star-white.webp",
  redHole:       "star-blackhole.webp",
  greenStar:     "star-yellow.webp",
  violetStar:    "star-protostar.webp",
  darkStar:      "star-blackhole.webp",
  magnetar:      "star-pulsar.webp",
  prismaticStar: "star-white.webp",
  wolfRayet:     "star-blue.webp",
  flareStar:     "star-flare.webp",
  protostar:     "star-protostar.webp",
  variable:      "star-yellow.webp"
};
export const STAR_FILTER = {
  yellowDwarf:   "none",
  orangeDwarf:   "none",
  redDwarf:      "none",
  redGiant:      "none",
  blueGiant:     "none",
  whiteStar:     "none",
  whiteDwarf:    "none",
  supergiant:    "none",
  neutronStar:   "none",
  pulsar:        "none",
  protostar:     "none",
  flareStar:     "none",
  variable:      "none",
  blackHole:     "none",
  whiteHole:     "brightness(1.42) contrast(1.18) drop-shadow(0 0 12px rgba(176,236,255,0.85))",
  redHole:       "hue-rotate(-32deg) saturate(2.35) contrast(1.22) drop-shadow(0 0 12px rgba(255,44,68,0.85))",
  greenStar:     "hue-rotate(92deg) saturate(1.85) brightness(1.06)",
  violetStar:    "hue-rotate(-28deg) saturate(1.75) brightness(1.08)",
  darkStar:      "grayscale(0.62) brightness(0.68) contrast(1.45) drop-shadow(0 0 10px rgba(144,158,218,0.75))",
  magnetar:      "hue-rotate(24deg) saturate(1.85) brightness(1.14)",
  prismaticStar: "saturate(1.75) brightness(1.12) drop-shadow(0 0 12px rgba(124,242,226,0.78))",
  wolfRayet:     "hue-rotate(-24deg) saturate(1.55) brightness(1.12)"
};

/** URL 3D-вращающегося анимированного RGBA WebP звезды нужного спектрального класса. */
export function starAnimSprite(starClass = "yellowDwarf") {
  const file = STAR_ANIM[starClass] || STAR_ANIM.yellowDwarf;
  return `${ART}/anim/${file}`;
}

export const ORBITING = new Set(["planet", "planetoid", "gasGiant", "asteroidBelt", "station"]);
export const SIZE_PX = { planetoid: 14, lowDensity: 26, small: 30, large: 38, vast: 44, gargantuan: 52 };
export const MANDEVILLE_ART = `${ART}/sprites/mandeville-0.webp`;
export const CLOUD_SPRITE = {
  asteroidField: h => `${ART}/sprites/asteroids-${h % 3}.webp?v=2`,
  asteroidCluster: h => `${ART}/sprites/asteroids-${(h + 1) % 3}.webp?v=2`,
  dustCloud: h => `${ART}/sprites/dust-${h % 2}.webp`,
  radiationField: () => `${ART}/sprites/radiation-0.webp`,
  gravityRiptide: () => `${ART}/sprites/riptide-0.webp`
};

const LIVABLE = ["liquidWater", "limitedEcosystem", "verdant"];

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function hashStr(str) {
  let h = 2166136261;
  for (const c of String(str)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const isStar = b => b.system.bodyType === "star";

/** Видит ли зритель тело как «неопознанный сигнал». */
export const masked = (b, isGM) => !isGM && !b.system.scouted && !!b.system.signal;

/** Период обращения ~ r^1.25 (спокойный кеплеровский оррерий), в секундах. */
export const orbitDur = r => Math.max(180, Math.round(240 * Math.pow(Math.max(80, r || 150) / 150, 1.25)));

/** Отрицательная задержка анимации от абсолютного времени: фаза не сбрасывается при перерисовке. */
export const phaseDelay = (dur, seed) => -(((Date.now() / 1000) + (seed % 997) / 997 * dur) % dur).toFixed(2);

/** Ключ текстуры поверхности (assets/sector/planets/<kind>-<v>.webp). */
function texKind(s, id) {
  const h = hashStr(id);
  if (s.bodyType === "gasGiant") {
    if (s.exotic) return "gas-violet";
    if (["burning", "hot"].includes(s.climate)) return "gas-warm";
    if (["cold", "ice"].includes(s.climate)) return "gas-cold";
    return h % 4 === 0 ? "gas-violet" : "gas-tan";
  }
  if (s.worldClass === "hive") return "hive";
  if (s.worldClass === "forge") return "forge";
  if (s.climate === "burning" && (!s.worldEnv || ["desert", "dead", "death"].includes(s.worldEnv))) return "lava";
  if (s.allegiance === "chaos" && ["toxic", "corrosive"].includes(s.atmosphereType)) return "toxic";
  if (s.atmospherePresence === "heavy" && ["toxic", "corrosive"].includes(s.atmosphereType) && !["ocean", "ice"].includes(s.worldEnv)) return "toxic";
  const env = s.worldEnv;
  if (env === "ice") return "ice";
  if (env === "desert") return "desert";
  if (env === "jungle") return "jungle";
  if (env === "ocean") return "ocean";
  if (env === "death") return "death";
  if (env === "temperate") return LIVABLE.includes(s.habitability) ? "terra" : "barren";
  if (s.climate === "burning") return "lava";
  if (s.climate === "hot") return h % 2 ? "desert" : "barren";
  if (s.climate === "ice" || s.climate === "cold") return h % 3 === 0 ? "dead" : "ice";
  if (LIVABLE.includes(s.habitability)) return "terra";
  if (env === "dead") return h % 2 ? "dead" : "barren";
  return ["dead", "barren", "dead"][h % 3];
}

/** Полный «облик» тела для разметки и иконок. */
export function bodyLook(s, id = "") {
  const h = hashStr(id || s.bodyType);
  const kind = texKind(s, id);
  const tex = `${ART}/planets/${kind}-${h % 3}.webp`;
  const atmP = s.atmospherePresence;
  const hasAtm = (atmP && atmP !== "none") || s.bodyType === "gasGiant";
  const clouds = ["terra", "ocean", "jungle", "death", "ice", "toxic"].includes(kind) && ["moderate", "heavy", "thin"].includes(atmP);
  const popStr = `${s.population?.size || ""}`;
  const big = /миллиард|улей/i.test(popStr);
  const hasCities = /миллион|тысяч|колони|улей|анклав|город|крепост|кузн|гарнизон/i.test(`${popStr} ${s.presence || ""}`)
    || (s.allegiance && !["", "abandoned", "unknown"].includes(s.allegiance) && Number(s.resources?.manpower || 0) >= 15);
  const lights = s.worldClass === "hive" || big ? "dense"
    : (["forge", "industrial", "civilised", "fortress", "cardinal", "shrine", "knight", "agri", "penal", "mining", "quarry", "pleasure", "frontier", "research", "warZone"].includes(s.worldClass) || hasCities) ? "sparse" : "";
  const atm = s.bodyType === "gasGiant" ? ({ "gas-warm": "#e0a060", "gas-cold": "#9fc0d8", "gas-violet": "#b89ac8" }[kind] || "#d8c090")
    : kind === "lava" ? "#e06a38"
    : ["toxic", "corrosive"].includes(s.atmosphereType) ? "#b8b04a" : s.atmosphereType === "deadly" ? "#c06040" : "#8fb8e0";
  const ringHint = /кольц|ring/i.test(`${s.description || ""} ${s.orbitalFeatures || ""}`);
  return {
    kind, tex, atm: hasAtm ? atm : "",
    clouds: clouds ? `${ART}/planets/clouds-${h % 3}.webp` : "", cloudOp: atmP === "heavy" ? 0.85 : atmP === "thin" ? 0.35 : 0.6,
    lights: lights ? `${ART}/planets/lights-${lights}-${h % 2}.webp` : "",
    ring: (s.bodyType === "gasGiant" && (ringHint || h % 2 === 0)) || (kind === "forge" && (h % 2 === 0 || /верф|кольц|кузн/i.test(`${s.description || ""} ${s.presence || ""}`))),
    spin: 70 + (h % 90)
  };
}

export function bodySize(sys, main, isMoon = false) {
  const t = sys.bodyType;
  if (t === "gasGiant") return sys.bodySize === "gargantuan" ? 64 : 56;
  if (t === "planetoid" || sys.bodySize === "planetoid") return main ? 18 : 14;
  if (t === "moon") return Math.max(15, Math.round((SIZE_PX[sys.bodySize] || 24) * 0.58));
  if (t === "station") return isMoon ? 28 : 44;
  if (t === "derelict") return isMoon ? 28 : 46;
  if (t === "shipGraveyard") return isMoon ? 34 : 58;
  if (t === "warpRift") return isMoon ? 30 : Math.round(38 + (Number(sys.riftTier) || 2) * 10);
  if (t === "warpGate" || t === "anomaly") return isMoon ? 26 : 42;
  return (SIZE_PX[sys.bodySize] || 32) + (main ? 10 : 4);
}

const ANIM_PLANET_KINDS = new Set([
  "terra", "ocean", "jungle", "desert", "ice", "lava",
  "hive", "forge", "toxic", "death", "barren", "dead",
  "gas-tan", "gas-warm", "gas-cold", "gas-violet"
]);

/** Статический спрайт планеты/звезды (fallback и превью для карточек Foundry). */
export function planetStaticSprite(b, isGM) {
  if (masked(b, isGM)) return `${ART}/sprites/signal-0.webp`;
  const s = b?.system || {};
  if (isStar(b) || ["planet", "planetoid", "moon", "gasGiant"].includes(s.bodyType)) {
    return routePath(resolveCelestialBodyIcon(b));
  }
  return objectSprite(b, isGM);
}

/** 3D-вращающийся анимированный RGBA WebP планеты, луны, газового гиганта или звезды. */
export function planetSprite(b, isGM) {
  if (masked(b, isGM)) return `${ART}/sprites/signal-0.webp`;
  const s = b?.system || {};
  if (isStar(b)) {
    return starAnimSprite(s.starClass || "yellowDwarf");
  }
  if (["planet", "planetoid", "moon", "gasGiant"].includes(s.bodyType)) {
    const idSeed = b?.id || b?.name || s.bodyType;
    const h = hashStr(idSeed);
    const lk = bodyLook(s, idSeed);
    if (ANIM_PLANET_KINDS.has(lk.kind)) {
      if (lk.kind.startsWith("gas-")) {
        return `${ART}/anim/planet-${lk.kind}-${lk.ring ? "ring" : "0"}.webp`;
      }
      if (lk.kind === "forge") {
        return `${ART}/anim/planet-forge-${lk.ring ? "0" : "1"}.webp`;
      }
      return `${ART}/anim/planet-${lk.kind}-${h % 2}.webp`;
    }
    return routePath(resolveCelestialBodyIcon(b));
  }
  return objectSprite(b, isGM);
}

/** Выбор тематического арта (WebP-спрайта) для любого не-планетного объекта системы. */
export function objectSprite(b, isGM) {
  const s = b?.system || {};
  if (masked(b, isGM)) return `${ART}/sprites/signal-0.webp`;
  const t = s.bodyType;
  const h = hashStr(b?.id || b?.name || t || "obj");
  if (t === "asteroidField" || t === "asteroidCluster" || t === "asteroidBelt") {
    const nm = `${b?.name || ""} ${s.description || ""}`;
    if (/лом|облом|зуб|корсар|контрабанд|остов|пират/i.test(nm)) return `${ART}/sprites/asteroids-2.webp?v=2`;
    if (/лёд|лед|кристал|иней|мороз/i.test(nm)) return `${ART}/sprites/asteroids-1.webp?v=2`;
    return `${ART}/sprites/asteroids-${h % 3}.webp?v=2`;
  }
  if (CLOUD_SPRITE[t]) return CLOUD_SPRITE[t](h);
  if (t === "warpGate") return `${ART}/sprites/warpgate-0.webp`;
  if (t === "warpRift" || t === "anomaly") return `${ART}/sprites/anomaly-0.webp`;
  if (t === "signal") return `${ART}/sprites/signal-0.webp`;
  if (t === "shipGraveyard") return `${ART}/sprites/derelict-0.webp`;
  if (t === "derelict") {
    const nm = `${b?.name || ""} ${s.stationType || ""}`;
    if (s.allegiance === "chaos" || /чум|моров|гнил|хаос|слиз/i.test(nm)) return `${ART}/sprites/derelict-chaos.webp`;
    if (/мученик|гнев|крейсер|линкор|транспорт/i.test(nm)) return `${ART}/sprites/derelict-0.webp`;
    return `${ART}/sprites/derelict-${h % 2}.webp`;
  }
  if (t === "station") {
    const nm = `${b?.name || ""} ${s.stationType || ""} ${s.presence || ""}`;
    if (s.allegiance === "chaos" || /чум|слиз|хаос|скверн/i.test(nm)) return `${ART}/sprites/station-chaos.webp`;
    if (s.allegiance === "mechanicus" || /кузн|рудовоз|мануфактор|механику/i.test(nm)) return `${ART}/sprites/station-mechanicus.webp`;
    if (s.allegiance === "xenos") {
      return s.xenosSpecies === "tau" ? `${ART}/sprites/station-tau.webp` : `${ART}/sprites/station-drukhari.webp`;
    }
    if (s.allegiance === "astartes" || s.allegiance === "humans"
      || /схрон|причал|дозор|корсар|пират|астероид|остов титана|вольная верфь/i.test(nm)) {
      return `${ART}/sprites/station-renegade.webp`;
    }
    return `${ART}/sprites/station-imperial-0.webp`;
  }
  return `${ART}/sprites/signal-0.webp`;
}

/** Фон слоя (туманность Rogue Trader) — единое полотно с 7-темной цветокоррекцией. */
export function systemBackdrop(_actorId) {
  return NEBULA_BG;
}

/** Подпись для карточки у курсора: data-атрибуты. */
export function hoverAttrs(b, isGM, extra = "") {
  const s = b.system, mk = masked(b, isGM);
  const own = !mk && (isGM || s.scouted) ? ownerInfo(s) : null;
  const sub = mk ? "Неопознанный сигнал" : [BODY_TYPES[s.bodyType]?.label, s.worldClass && (isGM || s.scouted) ? WORLD_CLASSES[s.worldClass] : "", s.zone ? ZONES[s.zone] : ""].filter(Boolean).join(" · ");
  return `data-hn="${esc(mk ? "Неопознанный сигнал" : b.name)}" data-ht="${esc(sub)}" data-ho="${esc(own?.label || "")}" data-hk="${own?.key || ""}"${extra}`;
}

/** Живописная арт-иконка тела для шапки досье, списков и карточек Протектората. */
export function bodyIcon(b, isGM) {
  const s = b.system;
  if (isStar(b)) {
    const sc = s.starClass || "yellowDwarf";
    return `<span class="sv-ico spr sun-ico k-${esc(sc)}" style="--c:${STAR_TINT[sc] || "#e9c46a"}"><img src="${planetSprite(b, isGM)}" alt=""/></span>`;
  }
  return `<span class="sv-ico spr"><img src="${planetSprite(b, isGM)}" alt=""/></span>`;
}
