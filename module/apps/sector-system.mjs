// ════════════════════════════════════════════════════════════════════════
//  СЛОЙ СИСТЕМЫ — приближение к звезде на карте сектора (шторка).
//  • Звезда — текстурный диск (грануляция крутится) с короной и ореолом.
//  • Тела — шары: равнопромежуточная текстура поверхности прокручивается
//    (вращение вокруг оси), облака — своим слоем, огни ульев — только на
//    ночной стороне; терминатор всегда смотрит на звезду (тело стоит
//    «наверху» своей орбиты, орбита крутится целиком).
//  • Текстуры — assets/sector/** (tools/gen-sector-art.py).
//  • Подписи — только у планет и главных миров; мелочь подписывается при
//    наведении (и карточка-подсказка у курсора).
//  • Фаза орбит считается от абсолютного времени: перерисовка шторки не
//    «отматывает» планеты назад.
//  • Досье тела — по тем же правилам, что и лист системы (constants/star-view).
//  • «Достроить систему» — генератор листа вокруг существующей звезды.
// ════════════════════════════════════════════════════════════════════════

import { BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS, BODY_SIZES, GRAVITY, ATMOSPHERE_PRESENCE,
         ATMOSPHERE_TYPE, CLIMATE, HABITABILITY, WORLD_CLASSES, WORLD_ENVIRONMENTS, IMP_CATEGORIES,
         completeSystemPlan } from "../constants/star-system.mjs";
import { ixFrame, ixSec, ixRow, ixNote, ixBadge } from "./sector-ix.mjs";
import { impVisible, visibleImps, impTooltip, effRes, titheLabel, isLifeWorld, ownerInfo,
         resourceChips, worldNames } from "../constants/star-view.mjs";
import { esc } from "../helpers/html.mjs";
import { findSystemFlagAcrossAtlases } from "./sector/atlas-store.mjs";

// Абсолютный путь: url() внутри CSS-переменной иначе разрешается от файла стилей.
const ART = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/sector") ?? "/systems/warhammer-dbc/assets/sector";
const C = 1400, CX = 700, CY = 700;                       // холст слоя системы
const ZONE_BANDS = {                                        // [r0, r1] вокруг главной звезды
  innerCauldron:    { r: [100, 250], label: "Внутренний Котёл" },
  primaryBiosphere: { r: [250, 432], label: "Первичная Биосфера" },
  outerReaches:     { r: [432, 640], label: "Внешние Пределы" }
};
const ZONE_ORDER = ["innerCauldron", "primaryBiosphere", "outerReaches"];
const MANDEVILLE_R = 690;

// Цвет звезды по классу (тусклая «имперская» гамма карты), размер диска, текстура.
export const STAR_TINT = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8e2d0",
  blueGiant: "#8fb3d9", redGiant: "#b8442f", supergiant: "#f0dca0", whiteDwarf: "#d9dccf",
  neutronStar: "#a9c9d6", pulsar: "#9fd0d0", blackHole: "#7b4e8e", flareStar: "#d9822b",
  protostar: "#c2709a", variable: "#d9b26a"
};
const STAR_SIZE = {
  yellowDwarf: 78, orangeDwarf: 70, redDwarf: 54, whiteStar: 84, blueGiant: 128, redGiant: 140,
  supergiant: 156, whiteDwarf: 30, neutronStar: 22, pulsar: 24, blackHole: 70, flareStar: 60,
  protostar: 90, variable: 76
};
const STAR_TEX = {
  yellowDwarf: "yellow", orangeDwarf: "orange", redDwarf: "red", whiteStar: "white", blueGiant: "blue",
  redGiant: "red", supergiant: "yellow", whiteDwarf: "white", neutronStar: "white", pulsar: "blue",
  blackHole: "violet", flareStar: "orange", protostar: "violet", variable: "yellow"
};
const ORBITING = new Set(["planet", "gasGiant", "asteroidBelt", "station"]);   // тела с кольцом орбиты
const SIZE_PX = { lowDensity: 20, small: 24, large: 31, vast: 38, gargantuan: 46 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hashStr(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const isStar = b => b.system.bodyType === "star";

// ── Внешний вид тела: текстура, облака, огни, атмосфера ──────────────────
const LIVABLE = ["liquidWater", "limitedEcosystem", "verdant"];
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
  // Сначала экстремальные условия (лава и тяжёлая токсичная/едкая атмосфера), чтобы текстуры не перекрывались worldEnv.
  if (s.climate === "burning" && (!s.worldEnv || ["desert", "dead", "death"].includes(s.worldEnv))) return "lava";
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
  return {
    kind, tex, atm: hasAtm ? atm : "",
    clouds: clouds ? `${ART}/planets/clouds-${h % 3}.webp` : "", cloudOp: atmP === "heavy" ? .85 : atmP === "thin" ? .35 : .6,
    lights: lights ? `${ART}/planets/lights-${lights}-${h % 2}.webp` : "",
    ring: s.bodyType === "gasGiant" && h % 3 === 0,
    spin: 70 + (h % 90)
  };
}
function bodySize(sys, main, isMoon = false) {
  const t = sys.bodyType;
  if (t === "gasGiant") return sys.bodySize === "gargantuan" ? 48 : 40;
  if (t === "moon") return Math.max(10, Math.round((SIZE_PX[sys.bodySize] || 20) * 0.5));
  if (t === "station") return isMoon ? 24 : 38;
  if (t === "derelict") return isMoon ? 26 : 44;
  if (t === "warpGate" || t === "anomaly") return isMoon ? 24 : 40;
  return (SIZE_PX[sys.bodySize] || 26) + (main ? 6 : 0);
}
/** Период обращения ~ r^1.5 (Кеплер), в секундах — неспешно, но заметно. */
const orbitDur = r => Math.round(150 * Math.pow(Math.max(60, r) / 150, 1.5));
/** Отрицательная задержка анимации от абсолютного времени: фаза не сбрасывается при перерисовке. */
const phaseDelay = (dur, seed) => -(((Date.now() / 1000) + (seed % 997) / 997 * dur) % dur).toFixed(2);

// Сгенерированные расписанные арты (прозрачный WebP в assets/sector/sprites/) для всех не-планетных объектов.
const MANDEVILLE_ART = `${ART}/sprites/mandeville-0.webp`;
const CLOUD_SPRITE = {
  asteroidField: h => `${ART}/sprites/asteroids-${h % 3}.webp?v=2`,
  asteroidCluster: h => `${ART}/sprites/asteroids-${(h + 1) % 3}.webp?v=2`,
  dustCloud: h => `${ART}/sprites/dust-${h % 2}.webp`,
  radiationField: () => `${ART}/sprites/radiation-0.webp`,
  gravityRiptide: () => `${ART}/sprites/riptide-0.webp`
};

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
  if (t === "anomaly") return `${ART}/sprites/anomaly-0.webp`;
  if (t === "signal") return `${ART}/sprites/signal-0.webp`;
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

// ════════════════════════════════════════════════════════════════════════
//  Раскладка тел
// ════════════════════════════════════════════════════════════════════════
function layout(actor, isGM) {
  const bodies = actor.items.filter(i => i.type === "celestialBody");
  const byId = new Map(bodies.map(b => [b.id, b]));
  const stars = bodies.filter(isStar);
  // Звёздные группы: 0 — в центре; остальные — далёкие компаньоны за Пределами.
  const gmap = new Map();
  for (const s of stars) { const g = Number(s.system.starGroup) || 0; if (!gmap.has(g)) gmap.set(g, []); gmap.get(g).push(s); }
  if (!gmap.size) gmap.set(0, []);
  const gkeys = [...gmap.keys()].sort((a, b) => a - b);
  const rnd = rng(hashStr(actor.id));
  const groups = gkeys.map((g, gi) => ({ g, gi, ang: gi === 0 ? 0 : ((gi - 1) * 140 + 200 + rnd() * 40), c: [CX, CY],
    stars: gmap.get(g), starIds: new Set(gmap.get(g).map(s => s.id)), orbits: [] }));
  const groupOf = id => groups.find(gr => gr.starIds.has(id)) || null;
  const visForMain = b => !isStar(b) && (isGM || b.system.scouted) && !masked(b, isGM);
  const mainId = bodies.find(b => visForMain(b) && b.system.worldClass && b.system.population?.size)?.id
              || bodies.find(b => visForMain(b) && b.system.population?.size)?.id || "";
  const kidsN = id => bodies.filter(m => m.system.parentId === id).length;
  /** «След» тела на орбите: шар, его луны и кольца — чтобы соседние орбиты не слипались. */
  const foot = b => {
    const s = b.system;
    if (s.bodyType === "asteroidBelt") return 15;
    const sz = bodySize(s, b.id === mainId), n = kidsN(b.id);
    // Луны и кольца учитываем частично: соседи сталкиваются ими лишь изредка, а система не раздувается.
    const moons = n ? (sz / 2 + 9 + (n - 1) * 9 + 5) * 0.7 : 0;
    const ring = s.bodyType === "gasGiant" && bodyLook(s, b.id).ring ? sz * 0.95 : 0;
    return Math.max(sz / 2, moons, ring) + 4;
  };
  const zoneOf = b => b.system.zone && ZONE_BANDS[b.system.zone] ? b.system.zone : "primaryBiosphere";
  const ringSort = list => list.sort((a, b) => hashStr(a.id) - hashStr(b.id)).sort((a, b) => (a.system.bodyType === "gasGiant") - (b.system.bodyType === "gasGiant"));

  const statics = [], belts = [];
  const isInCycle = b => {
    const seen = new Set([b.id]);
    let pid = b.system.parentId;
    while (pid && byId.has(pid) && !isStar(byId.get(pid))) {
      if (seen.has(pid)) return true;
      seen.add(pid);
      pid = byId.get(pid).system.parentId;
    }
    return false;
  };
  const directTopIds = new Set(bodies.filter(b => !isStar(b) && (groupOf(b.system.parentId) || !byId.has(b.system.parentId) || isInCycle(b))).map(b => b.id));
  const canHostMoons = b => b && directTopIds.has(b.id) && ORBITING.has(b.system.bodyType) && b.system.bodyType !== "asteroidBelt";
  const top = bodies.filter(b => !isStar(b) && (directTopIds.has(b.id) || !canHostMoons(byId.get(b.system.parentId))));
  // ── Главная группа: орбиты подряд, шаг по «следу»; зоны растягиваются под содержимое ──
  const g0 = groups[0];
  const mine0 = top.filter(b => (groupOf(b.system.parentId) || g0) === g0);
  const starR = Math.max(...g0.stars.map(s => (STAR_SIZE[s.system.starClass] || 70) / 2), 30) * (g0.stars.length > 1 ? 1.6 : 1);
  let cur = Math.max(96, starR + 50);
  const zoneR = {};
  for (const z of ZONE_ORDER) {
    const z0 = cur;
    const ring = ringSort(mine0.filter(b => zoneOf(b) === z && ORBITING.has(b.system.bodyType)));
    const nStat = mine0.filter(b => zoneOf(b) === z && !ORBITING.has(b.system.bodyType)).length;
    let prev = 0;
    ring.forEach((b, i) => {
      const f = foot(b);
      const r = cur + (i ? prev : 10) + f + (i ? 8 : 0);
      prev = f; cur = r;
      const rec = { b, r, main: b.id === mainId };
      if (b.system.bodyType === "asteroidBelt") belts.push({ ...rec, gr: g0 }); else g0.orbits.push(rec);
    });
    cur += (ring.length ? prev : 0) + 18 + nStat * 10;
    cur = Math.max(cur, z0 + 100);                       // у зоны есть минимальная ширина — её видно
    zoneR[z] = [z0, cur];
  }
  // Объекты без орбиты — в своей зоне, разнесены между собой.
  const placeStatic = (b, gr, r0, r1, near) => {
    const rr = rng(hashStr(b.id));
    let best = null, bestD = -1;
    for (let c = 0; c < 28; c++) {
      const r = r0 + 22 + rr() * Math.max(10, r1 - r0 - 44);
      const a = rr() * Math.PI * 2, p = [gr.c[0] + Math.cos(a) * r, gr.c[1] + Math.sin(a) * r];
      const dmin = Math.min(Infinity, ...statics.map(q => Math.hypot(q.x - p[0], q.y - p[1])));
      if (dmin > bestD) { bestD = dmin; best = p; }
      if (dmin > near) break;
    }
    statics.push({ b, x: best[0], y: best[1], gr });
  };
  for (const b of mine0.filter(x => !ORBITING.has(x.system.bodyType))) placeStatic(b, g0, ...zoneR[zoneOf(b)], 130);
  const outer = zoneR.outerReaches[1];
  // ── Компаньоны: за Пределами, в своём уменьшенном масштабе (без наложения на Внешние Пределы) ──
  for (const gr of groups.slice(1)) {
    const mine = top.filter(b => groupOf(b.system.parentId) === gr);
    let c2 = 34, prev = 0;
    const compOrbits = [];
    ringSort(mine.filter(b => ORBITING.has(b.system.bodyType))).forEach((b, i) => {
      const f = foot(b) * 0.55;
      const r = c2 + (i ? prev : 4) + f + (i ? 6 : 0);
      prev = f; c2 = r;
      compOrbits.push({ b, r, main: b.id === mainId });
    });
    const compSpan = c2 + prev + 40;
    const rad = outer + 95 + compSpan;
    gr.c = [CX + Math.cos(gr.ang * Math.PI / 180) * rad, CY + Math.sin(gr.ang * Math.PI / 180) * rad];
    for (const rec of compOrbits) {
      if (rec.b.system.bodyType === "asteroidBelt") belts.push({ ...rec, gr }); else gr.orbits.push(rec);
    }
    for (const b of mine.filter(x => !ORBITING.has(x.system.bodyType))) placeStatic(b, gr, 30, c2 + prev + 30, 40);
    gr.ext = rad + compSpan + 20;
  }
  const mvR = outer + 46;
  const ma = (rng(hashStr(actor.id + "mv"))() * 0.5 + 0.15) * Math.PI * 2;
  const mandeville = { x: CX + Math.cos(ma) * mvR, y: CY + Math.sin(ma) * mvR };
  const ext = Math.max(mvR + 60, ...groups.slice(1).map(g => g.ext || 0));
  return { groups, statics, belts, mandeville, byId, bodies, mainId, zoneR, ext };
}

/** Видит ли зритель тело как «неопознанный сигнал». */
const masked = (b, isGM) => !isGM && !b.system.scouted && !!b.system.signal;
/** Подпись для карточки у курсора: data-атрибуты. */
function hoverAttrs(b, isGM, extra = "") {
  const s = b.system, mk = masked(b, isGM);
  const own = !mk && (isGM || s.scouted) ? ownerInfo(s) : null;
  const sub = mk ? "Неопознанный сигнал" : [BODY_TYPES[s.bodyType]?.label, s.worldClass && (isGM || s.scouted) ? WORLD_CLASSES[s.worldClass] : "", s.zone ? ZONES[s.zone] : ""].filter(Boolean).join(" · ");
  return `data-hn="${esc(mk ? "Неопознанный сигнал" : b.name)}" data-ht="${esc(sub)}" data-ho="${esc(own?.label || "")}" data-hk="${own?.key || ""}"${extra}`;
}

// ════════════════════════════════════════════════════════════════════════
//  HTML слоя
// ════════════════════════════════════════════════════════════════════════
function sunHTML(st, extraCls = "") {
  const sc = st?.system.starClass || "yellowDwarf";
  const col = STAR_TINT[sc] || "#e9c46a", d = STAR_SIZE[sc] || 70;
  const tex = `${ART}/planets/star-${STAR_TEX[sc] || "yellow"}.webp`;
  return `<div class="sv-sun k-${sc} ${extraCls}" data-body="${st?.id || ""}" data-hn="${esc(st?.name || "Звезда")}" data-ht="${esc(STAR_CLASSES[sc] || "Звезда")}" style="--c:${col};--d:${d}px;--tex:url('${tex}')">
    <i class="halo"></i><i class="corona"></i><i class="disk"><i class="surf"></i><i class="limb"></i></i><i class="flare"></i></div>`;
}

/** Шар тела (или расписанный спрайт-арт для станций, остовов, аномалий, врат и сигналов). */
function planetHTML(b, size, opts, up = true) {
  const s = b.system, isGM = opts.isGM;
  const rotCls = up ? "art-up" : "art-mup";
  if (masked(b, isGM)) {
    return `<span class="sv-glyph art g-signal ${rotCls}" style="--sz:${size}px"><img src="${objectSprite(b, isGM)}" alt="" draggable="false"/></span>`;
  }
  const t = s.bodyType;
  if (!["planet", "moon", "gasGiant"].includes(t)) {
    const ownK = (isGM || s.scouted) ? (ownerInfo(s)?.key || "none") : "none";
    const art = objectSprite(b, isGM);
    return `<span class="sv-glyph art g-${t} own-${ownK} ${rotCls}" style="--sz:${size}px"><img src="${art}" alt="" draggable="false"/></span>`;
  }
  const lk = bodyLook(s, b.id);
  const upc = up ? "pl-up" : "pl-fix";
  const hs = hashStr(b.id);
  // Кольцо — SVG-эллипс в рамке, повёрнутой против орбиты: наклон на экране постоянен.
  const ring = (half) => `<i class="pl-ringbox ${upc === "pl-up" ? "pl-rup" : ""}"><svg viewBox="-130 -130 260 260"><g transform="rotate(-18)">${half === "back"
    ? `<path class="rg r1" d="M-118 0A118 30 0 0 1 118 0"/><path class="rg r2" d="M-100 0A100 25 0 0 1 100 0"/><path class="rg r3" d="M-84 0A84 21 0 0 1 84 0"/>`
    : `<path class="rg r1" d="M118 0A118 30 0 0 1-118 0"/><path class="rg r2" d="M100 0A100 25 0 0 1-100 0"/><path class="rg r3" d="M84 0A84 21 0 0 1-84 0"/>`}</g></svg></i>`;
  return `<span class="pl k-${lk.kind} ${isGM && !s.scouted ? "unsc" : ""} ${lk.ring ? "ringed" : ""}" style="--sz:${size}px;--tex:url('${lk.tex}');--spin:${lk.spin}s;--spd:${phaseDelay(lk.spin, hs)}s;--cpd:${phaseDelay(lk.spin * 0.62, hs + 7)}s;--atm:${lk.atm || "transparent"}${lk.clouds ? `;--cl:url('${lk.clouds}');--clo:${lk.cloudOp}` : ""}${lk.lights ? `;--li:url('${lk.lights}')` : ""}">
    ${lk.ring ? ring("back") : ""}
    <span class="pl-ball">
      <i class="${upc}"><i class="pl-surf"></i>${lk.clouds ? `<i class="pl-cl"></i>` : ""}</i>
      ${lk.lights ? `<i class="pl-night"><i class="${upc}"><i class="pl-li"></i></i></i>` : ""}
      <i class="pl-shade"></i>
    </span>
    ${lk.atm ? `<i class="pl-atm"></i>` : ""}
    ${lk.ring ? ring("front") : ""}
  </span>`;
}

/** Корабли, стоящие у тела (или в точке Мандевилля, если bodyId пуст). */
function shipsHTML(ships, bodyId) {
  const here = ships.filter(s => (s.body || "") === (bodyId || ""));
  return here.map((s, i) => `<span class="sv-ship ${s.sel ? "sel" : ""}" data-ship="${s.id}" data-hn="${esc(s.name)}" data-ht="Корабль на орбите" style="--c:${s.color};--i:${i}"><i class="ping"></i><svg viewBox="-12 -12 24 24"><circle r="10.5" class="disc"/><path class="hull" d="M8 0 L-4.5 -5 L-7.5 -2.2 L-5.6 0 L-7.5 2.2 L-4.5 5 Z"/></svg><b class="nm">${esc(s.name)}</b></span>`).join("");
}

/** Фон слоя (туманность) — по зерну системы. */
export function systemBackdrop(actorId) { return `${ART}/bg-system-${hashStr(actorId) % 4}.webp`; }

/**
 * Разметка слоя системы. opts: { isGM, sel (bodyId), ships:[{id,name,color,body,sel}] }
 * Возвращает { html, sig } — sig меняется только при смене данных (не времени).
 */
export function systemLayerHTML(actor, opts = {}) {
  const isGM = !!opts.isGM;
  const L = layout(actor, isGM);
  const sel = opts.sel || "";
  const ships = opts.ships || [];
  const sig = JSON.stringify([actor.id, L.bodies.map(b => {
    const s = b.system;
    return [b.id, b.name, s.bodyType, s.starClass, s.starGroup, s.scouted, s.signal, s.allegiance, s.xenosSpecies, s.dynasty, s.worldClass, s.worldEnv, s.climate, s.atmospherePresence, s.atmosphereType, s.habitability, s.exotic, s.bodySize, s.population?.size, s.parentId, s.zone, s.stationType];
  }), ships.map(x => [x.id, x.body, x.name, x.color]), isGM]);
  const g0 = L.groups[0];
  const sc0 = g0.stars[0]?.system.starClass || "yellowDwarf";
  const col0 = STAR_TINT[sc0] || "#e9c46a";

  // ── Подложка: мелкие звёзды, тепло звезды, полоса биосферы, границы зон, орбиты ──
  const r = rng(hashStr(actor.id + "bg"));
  let stars = "";
  const E = L.ext, SPAN = E * 2;
  for (let i = 0; i < 260; i++) stars += `<circle cx="${(CX - E + r() * SPAN).toFixed(0)}" cy="${(CY - E + r() * SPAN).toFixed(0)}" r="${(0.35 + r() * 0.9).toFixed(2)}" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`;
  const bio = L.zoneR.primaryBiosphere;
  const zoneEdges = [L.zoneR.innerCauldron[1], L.zoneR.primaryBiosphere[1], L.zoneR.outerReaches[1]]
    .map(rr => `<circle class="sv-zone-edge" cx="${CX}" cy="${CY}" r="${rr}"/>`).join("");
  const zoneLbl = ZONE_ORDER.map(z => {
    const rl = L.zoneR[z][1] - 12;
    return `<path id="svz-${z}" d="M ${CX - rl} ${CY} A ${rl} ${rl} 0 0 1 ${CX + rl} ${CY}" fill="none"/>
      <text class="sv-zone-lbl"><textPath href="#svz-${z}" startOffset="50%">${ZONE_BANDS[z].label.toUpperCase()}</textPath></text>`;
  }).join("");
  const rings = L.groups.flatMap(gr => gr.orbits.map(o => `<circle class="sv-ring ${o.main ? "main" : ""} ${o.b.id === sel ? "sel" : ""}" data-ring="${o.b.id}" cx="${gr.c[0]}" cy="${gr.c[1]}" r="${o.r}"/>`)).join("");
  const beltBands = L.belts.map(o => `<circle class="sv-beltband" cx="${o.gr.c[0]}" cy="${o.gr.c[1]}" r="${o.r}" stroke-width="${o.gr.gi > 0 ? 6 : 26}"/>`).join("");
  const mv = L.mandeville;
  const back = `<svg class="sv-back" viewBox="0 0 ${C} ${C}" width="${C}" height="${C}">
      <defs>
        <radialGradient id="svWarm" cx="${CX}" cy="${CY}" r="${Math.round(L.zoneR.primaryBiosphere[1] * 1.3)}" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="${col0}" stop-opacity=".30"/><stop offset=".18" stop-color="${col0}" stop-opacity=".12"/>
          <stop offset=".45" stop-color="${col0}" stop-opacity=".03"/><stop offset="1" stop-color="${col0}" stop-opacity="0"/></radialGradient>
        <filter id="svSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>
      </defs>
      <g class="sv-stars">${stars}</g>
      <circle cx="${CX}" cy="${CY}" r="${Math.round(L.zoneR.primaryBiosphere[1] * 1.3)}" fill="url(#svWarm)"/>
      <circle class="sv-bio" cx="${CX}" cy="${CY}" r="${(bio[0] + bio[1]) / 2}" stroke-width="${bio[1] - bio[0] - 30}" filter="url(#svSoft)"/>
      <g class="sv-zones">${zoneEdges}${zoneLbl}</g>
      <g class="sv-belts">${beltBands}</g>
      <g class="sv-rings">${rings}</g>
      <line class="sv-mv-ln" x1="${CX}" y1="${CY}" x2="${mv.x}" y2="${mv.y}"/>
    </svg>`;

  // ── Звёзды ──
  const sunsHTML = L.groups.map(gr => {
    const st = gr.stars;
    const far = gr.gi > 0 ? "far" : "";
    if (st.length > 1) {
      const pair = st.slice(0, 2).map((s, i) => `<div class="sv-pair-arm" style="--a:${i * 180}deg">${sunHTML(s, `small ${far}`)}</div>`).join("");
      return `<div class="sv-grp" style="left:${gr.c[0]}px;top:${gr.c[1]}px"><div class="sv-pair ${far}">${pair}</div></div>`;
    }
    return `<div class="sv-grp" style="left:${gr.c[0]}px;top:${gr.c[1]}px">${sunHTML(st[0], far)}</div>`;
  }).join("");

  // ── Орбиты тел (вращаются), луны и станции — вокруг своих планет ──
  const topIdSet = new Set([
    ...L.groups.flatMap(g => g.orbits.map(o => o.b.id)),
    ...L.belts.map(o => o.b.id),
    ...L.statics.map(s => s.b.id)
  ]);
  const kids = pid => L.bodies.filter(b => !isStar(b) && !topIdSet.has(b.id) && b.system.parentId === pid);
  const orbitsHTML = L.groups.flatMap(gr => gr.orbits.map(o => {
    const b = o.b, s = b.system, size = Math.round(bodySize(s, o.main) * (gr.gi > 0 ? 0.55 : 1));
    const dur = orbitDur(o.r * (gr.gi > 0 ? 3 : 1)), del = phaseDelay(dur, hashStr(b.id));
    const moons = kids(b.id).map((m, k) => {
      const ms = bodySize(m.system, false, true), mr = size / 2 + 12 + k * 12, md = 70 + k * 30;
      const mdel = phaseDelay(md, hashStr(m.id));
      const mShips = shipsHTML(ships, m.id);
      return `<div class="sv-moon-orbit" style="--mr:${mr}px;--md:${md}s;--mdel:${mdel}s">
        <div class="sv-moon ${m.id === sel ? "sel" : ""}" data-body="${m.id}" ${hoverAttrs(m, isGM)} style="--sz:${ms}px">${planetHTML(m, ms, opts, false)}${mShips ? `<span class="sv-moon-up"><span class="sv-upright">${mShips}</span></span>` : ""}</div></div>`;
    }).join("");
    const name = masked(b, isGM) ? "Неопознанный сигнал" : b.name;
    const own = (isGM || s.scouted) && !masked(b, isGM) ? ownerInfo(s) : null;
    // Подпись всегда — у главного и населённых миров; прочие — при наведении или сильном приближении.
    const major = o.main || ((isGM || s.scouted) && !masked(b, isGM) && !!(s.worldClass || s.population?.size));
    return `<div class="sv-orbit" style="left:${gr.c[0]}px;top:${gr.c[1]}px;--r:${o.r}px;--dur:${dur}s;--del:${del}s">
      <div class="sv-carrier">
        <div class="sv-body ${b.id === sel ? "sel" : ""} ${o.main ? "main" : ""} ${major && gr.gi === 0 ? "" : "minor"} t-${s.bodyType} own-${own?.key || "none"}" data-body="${b.id}" ${hoverAttrs(b, isGM)} style="--sz:${size}px">
          ${planetHTML(b, size, opts)}${moons}
          <span class="sv-upright"><span class="sv-lbl">${o.main ? "✠ " : ""}${own && own.key !== "abandoned" ? `<i class="own-dot own-${own.key}"></i>` : ""}${esc(name)}</span>${shipsHTML(ships, b.id)}</span>
        </div>
      </div></div>`;
  })).join("");

  // ── Пояса: кольцо камней (медленно вращается) ──
  const beltsHTML = L.belts.map(o => {
    const rr = rng(hashStr(o.b.id)), n = Math.round(o.r * (o.gr.gi > 0 ? .3 : .55));
    let rocks = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360 + rr() * 4, off = (rr() - 0.5) * (o.gr.gi > 0 ? 6 : 24), sz = 1.2 + (rr() ** 2) * 3.4;
      const g = Math.round(90 + rr() * 60);
      rocks += `<i style="--a:${a.toFixed(1)}deg;--off:${off.toFixed(1)}px;--s:${sz.toFixed(1)}px;--o:${(0.4 + rr() * 0.55).toFixed(2)};--g:rgb(${g + 18},${g + 8},${g - 12})"></i>`;
    }
    const dur = orbitDur(o.r) * 3;
    return `<div class="sv-belt ${o.b.id === sel ? "sel" : ""}" data-body="${o.b.id}" ${hoverAttrs(o.b, isGM)} style="left:${o.gr.c[0]}px;top:${o.gr.c[1]}px;--r:${o.r}px;--dur:${dur}s;--del:${phaseDelay(dur, hashStr(o.b.id))}s">${rocks}</div>`;
  }).join("");

  // ── Объекты без орбиты: поля, облака, сигналы, обломки, аномалии, врата ──
  const staticsHTML = L.statics.map(st => {
    const b = st.b, s = b.system, mk = masked(b, isGM), h = hashStr(b.id);
    const t = mk ? "signal" : s.bodyType;
    const name = mk ? "Неопознанный сигнал" : b.name;
    const far = st.gr.gi > 0 ? "far" : "";
    const art = objectSprite(b, isGM);
    if (CLOUD_SPRITE[t]) {
      return `<div class="sv-cloud c-${t} ${far} ${b.id === sel ? "sel" : ""}" data-body="${b.id}" ${hoverAttrs(b, isGM)} style="left:${st.x.toFixed(0)}px;top:${st.y.toFixed(0)}px;--rot:${h % 360}deg"><img src="${art}" alt="" draggable="false"/><span class="sv-lbl">${esc(name)}</span>${shipsHTML(ships, b.id)}</div>`;
    }
    const own = !mk && (isGM || s.scouted) ? ownerInfo(s) : null;
    const tilt = t === "derelict" ? ((h % 35) - 17) : 0;
    return `<div class="sv-mark m-${t} ${far} own-${own?.key || "none"} ${b.id === sel ? "sel" : ""}" data-body="${b.id}" ${hoverAttrs(b, isGM)} style="left:${st.x.toFixed(0)}px;top:${st.y.toFixed(0)}px;--tilt:${tilt}deg"><span class="sv-glyph art g-${t}"><img src="${art}" alt="" draggable="false"/></span><span class="sv-lbl">${esc(name)}</span>${shipsHTML(ships, b.id)}</div>`;
  }).join("");

  const mvHTML = `<div class="sv-mv" style="left:${mv.x.toFixed(0)}px;top:${mv.y.toFixed(0)}px" data-hn="Точка Мандевилля" data-ht="Безопасный вход в варп и выход из него"><span class="sv-glyph art g-mandeville"><img src="${MANDEVILLE_ART}" alt="" draggable="false"/></span><span class="sv-lbl">Точка Мандевилля</span>${shipsHTML(ships, "")}</div>`;

  const html = `<div class="sv-cam" data-ext="${Math.round(L.ext)}">${back}${beltsHTML}${staticsHTML}${sunsHTML}${orbitsHTML}${mvHTML}</div>`;
  return { html, sig, ext: L.ext };
}

// ════════════════════════════════════════════════════════════════════════
//  Досье тела (инспектор шторки)
// ════════════════════════════════════════════════════════════════════════
function row(label, val) { return val ? `<div class="sv-kv"><span>${label}</span><b>${esc(val)}</b></div>` : ""; }

/** Мини-сфера или арт-иконка тела для шапки досье и списков. */
export function bodyIcon(b, isGM) {
  const s = b.system;
  if (isStar(b)) return `<span class="sv-ico sun" style="--c:${STAR_TINT[s.starClass] || "#e9c46a"};--tex:url('${ART}/planets/star-${STAR_TEX[s.starClass] || "yellow"}.webp')"><i class="sh"></i></span>`;
  if (masked(b, isGM) || !["planet", "moon", "gasGiant"].includes(s.bodyType)) {
    return `<span class="sv-ico spr"><img src="${objectSprite(b, isGM)}" alt=""/></span>`;
  }
  const lk = bodyLook(s, b.id);
  return `<span class="sv-ico" style="--tex:url('${lk.tex}');--atm:${lk.atm || "transparent"}"><i class="sh"></i></span>`;
}

/**
 * Досье небесного тела. opts: { isGM, actor, ships:[{id,name,sys,body,canMove}], sectorName, region, tab }
 */
export function bodyDossierHTML(b, opts = {}) {
  const isGM = !!opts.isGM, actor = opts.actor, s = b.system;
  const mk = masked(b, isGM);
  const scouted = isGM || !!s.scouted;
  const parent = actor.items.get(s.parentId);
  const typeLabel = mk ? "Неопознанный сигнал" : (BODY_TYPES[s.bodyType]?.label || s.bodyType);
  const where = [s.zone ? ZONES[s.zone] : "", parent && !isStar(parent) ? `орбита ${parent.name}` : ""].filter(Boolean).join(" · ");
  const crumbs = [{ label: opts.sectorName || "Сектор", data: { act: "ix-home" } }, { label: actor.name, data: { act: "body-back" } },
    parent && !isStar(parent) ? { label: parent.name, data: { "sv-body": parent.id } } : null];
  const base = { key: "body", kind: "body", crumbs, icon: bodyIcon(b, isGM), title: esc(mk ? "Неопознанный сигнал" : b.name), sub: `${esc(typeLabel)}${where ? ` · ${esc(where)}` : ""}` };
  const backAct = { act: "body-back", icon: "fa-sun", label: "К системе" };
  const scanShip = (opts.ships || []).find(sh => sh.canMove && sh.sys === actor.id);
  const auspexAct = !s.scouted && scanShip ? { act: "body-auspex", icon: "fa-radar", label: "Ауспекс", cls: "pri", tip: `Просканировать тело ауспексом корабля «${scanShip.name}»` } : null;
  if (mk) return ixFrame({ ...base, acts: [backAct, auspexAct], tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll",
    html: `<div class="ix-art-card"><img src="${objectSprite(b, isGM)}" alt=""/></div>${ixNote("Сенсоры держат слабый отклик. Что это — станет ясно только после разведки.", "call")}${moveHTML(b, opts)}` }] });
  if (isStar(b)) {
    return ixFrame({ ...base, sub: esc(STAR_CLASSES[s.starClass] || "Звезда"), accent: STAR_TINT[s.starClass], acts: [backAct], tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll",
      html: `${s.orbitalFeatures ? `<div class="sx-desc">${esc(s.orbitalFeatures)}</div>` : ""}${actor.system.starConfig ? ixNote(`Конфигурация: ${esc(actor.system.starConfig)}`) : ""}` }] });
  }
  const own = scouted ? ownerInfo(s) : null;
  const imps = isGM ? (s.improvements || []) : visibleImps(s, false);
  const eff = effRes(s, imps);
  const chips = scouted ? resourceChips(eff) : [];
  const tithe = scouted ? titheLabel(s) : "";
  const showLore = isGM || !!s.revealed;
  const def = s.defense || {};
  const hasDef = !!(def.weapons || def.garrison || def.strength || def.notes);
  const planetish = ["planet", "moon", "gasGiant"].includes(s.bodyType);
  const moons = actor.items.filter(i => i.type === "celestialBody" && i.system.parentId === b.id);
  const lk = planetish ? bodyLook(s, b.id) : null;

  const objArt = !planetish ? objectSprite(b, isGM) : "";
  const customLocImg = (!planetish && b.img && !/^icons\/svg\//i.test(b.img))
    ? (globalThis.foundry?.utils?.getRoute?.(b.img) ?? `/${String(b.img).replace(/^\/+/, "")}`)
    : "";
  const bodyJournalUuid = b.getFlag?.("warhammer-dbc", "journalUuid") || "";

  const tabMain = scouted ? `
    ${lk ? `<div class="ix-globe" style="--tex:url('${lk.tex}');--atm:${lk.atm || "transparent"};--gd:${phaseDelay(60, hashStr(b.id))}s;--gcd:${phaseDelay(38, hashStr(b.id) + 3)}s"><i class="surf"></i>${lk.clouds ? `<i class="cl" style="--cl:url('${lk.clouds}')"></i>` : ""}<i class="sh"></i></div>`
      : customLocImg ? `<a class="ix-loc-banner" data-act="body-art-popout" data-src="${esc(customLocImg)}" data-title="${esc(b.name)}" data-tooltip="Открыть арт крупно (можно показать игрокам)"><img src="${esc(customLocImg)}" alt="${esc(b.name)}"/><span class="ix-loc-zoom"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></span></a>`
      : objArt ? `<div class="ix-art-card t-${esc(s.bodyType)}"><img src="${objArt}" alt=""/></div>` : ""}
    ${s.presence && s.presence !== WORLD_CLASSES[s.worldClass] && !(s.description || "").startsWith(s.presence) ? ixNote(esc(s.presence)) : ""}
    ${s.description ? `<div class="sx-desc">${esc(s.description)}</div>` : ""}
    ${planetish ? ixSec("Мир", `<div class="sv-kvs">
      ${row("Размер", BODY_SIZES[s.bodySize])}${row("Гравитация", GRAVITY[s.gravity])}
      ${row("Атмосфера", [ATMOSPHERE_PRESENCE[s.atmospherePresence], ATMOSPHERE_TYPE[s.atmosphereType]].filter(Boolean).join(", "))}
      ${row("Климат", CLIMATE[s.climate])}${row("Обитаемость", HABITABILITY[s.habitability])}${row("Среда", WORLD_ENVIRONMENTS[s.worldEnv])}</div>`) : ""}
    ${(s.population?.size || s.population?.species || s.government || s.stationType) ? ixSec("Население и власть", `<div class="sv-kvs">
      ${row("Народ", s.population?.species)}${row("Численность", s.population?.size)}${row("Власть", s.government)}${row("Станция", s.stationType)}</div>`) : ""}
    ${s.threat && isGM ? ixNote(`Угроза: ${esc(s.threat)}`) : ""}`
    : ixNote("Тело известно лишь по каталогу картографов. Нужна разведка, чтобы узнать ресурсы, население и ценность.", "call");
  const tabRes = scouted ? `
    ${ixSec("Ресурсы", chips.length ? `<div class="sx-res">${chips.map(c => `<span data-tooltip="${esc(c.label)}"><img src="${c.icon}" alt=""/><small>${esc(c.label)}</small><b>${c.value}</b></span>`).join("")}</div>` : ixNote("Ресурсов не обнаружено."), "с улучшениями")}
    ${ixSec("Развитие колонии", imps.length ? `<div class="sx-chips">${imps.map(im => {
      const cat = IMP_CATEGORIES[im.cat];
      const dim = isGM && !impVisible(im, false, s.scouted, s.revealed);
      return `<span class="sv-imp ${dim ? "dim" : ""}" data-tooltip="${esc(impTooltip(im, cat))}">${cat?.svg ? `<img src="${cat.svg}" alt=""/>` : ""}${esc(im.name)}</span>`;
    }).join("")}</div>` : "")}` : null;
  const tabOrbit = `
    ${ixSec("На орбите", moons.map(m => ixRow({ icon: bodyIcon(m, isGM), name: esc(masked(m, isGM) ? "Неопознанный сигнал" : m.name), meta: esc(masked(m, isGM) ? "" : (BODY_TYPES[m.system.bodyType]?.label || "")), data: { "sv-body": m.id } })).join("") || ixNote("Спутников и станций нет."), moons.length ? String(moons.length) : "")}
    ${moveHTML(b, opts)}`;
  const tabSecret = (scouted && showLore && (hasDef || s.gmNotes)) ? `
    ${hasDef ? ixSec(`Оборона${def.strength ? ` · ${esc(def.strength)}` : ""}`, `<div class="sv-kvs one">${row("Орудия", def.weapons)}${row("Гарнизон", def.garrison)}${row("Патрули", def.patrols !== "—" ? def.patrols : "")}${row("Примечание", def.notes)}</div>`) : ""}
    ${s.gmNotes ? `<div class="sx-secret-box"><h5><i class="fa-solid fa-user-secret"></i>${isGM ? (s.revealed ? "Раскрыто игрокам" : "Видно только Мастеру") : "Раскрытые сведения"}</h5><div>${esc(s.gmNotes)}</div></div>` : ""}` : null;
  return ixFrame({ ...base, accent: own ? `var(--oc-${own.key}, var(--brass-hi))` : undefined,
    badges: [own ? `<span class="ix-badge own own-${own.key}">${esc(own.label)}</span>` : "",
      scouted && isLifeWorld(s) ? ixBadge("Жизнь", "ok", "fa-seedling") : "",
      s.worldClass && scouted ? ixBadge(esc(WORLD_CLASSES[s.worldClass] || s.worldClass), "gold") : "",
      tithe ? ixBadge(esc(tithe), "", "fa-scale-balanced", "Имперская десятина") : "",
      !scouted ? ixBadge("Не разведано", "dim", "fa-binoculars") : "",
      isGM ? ixBadge(s.scouted ? "Разведано" : "Игроки не знают", s.scouted ? "ok" : "dim", s.scouted ? "fa-eye" : "fa-eye-slash") : ""],
    acts: [backAct, auspexAct,
      bodyJournalUuid ? { act: "body-journal", icon: "fa-book-atlas", label: "Локации", cls: "pri", tip: "Открыть иллюстрированный журнал локаций станции" } : null,
      { act: "body-sheet", icon: "fa-book-open", label: "Досье" },
      isGM ? { act: "body-scout", icon: s.scouted ? "fa-eye-slash" : "fa-binoculars", label: s.scouted ? "Скрыть" : "Разведать", tip: s.scouted ? "Скрыть разведку от игроков" : "Открыть игрокам данные разведки" } : null,
      isGM ? { act: "body-reveal", icon: s.revealed ? "fa-lock" : "fa-lock-open", label: s.revealed ? "Тайны" : "Тайны", tip: s.revealed ? "Скрыть тайны от игроков" : "Раскрыть тайны игрокам", cls: s.revealed ? "on" : "" } : null],
    tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain },
      { key: "res", label: "Ресурсы", icon: "fa-gem", html: tabRes },
      { key: "orbit", label: "Орбита", icon: "fa-moon", count: moons.length || null, html: tabOrbit },
      { key: "secret", label: "Тайное", icon: "fa-user-secret", html: tabSecret }],
    tab: opts.tab });
}

/** Кнопки «вывести корабль на орбиту этого тела» — для своих кораблей в системе. */
function moveHTML(b, opts) {
  const mine = (opts.ships || []).filter(sh => sh.canMove && sh.sys === opts.actor.id);
  const toHere = mine.filter(sh => sh.body !== b.id);
  const atHere = mine.filter(sh => sh.body === b.id);
  if (!toHere.length && !atHere.length) return "";
  return ixSec("Флот", `<div class="sx-btns">${toHere.map(sh => `<button type="button" data-act="ship-orbit" data-ship="${sh.id}" data-body="${b.id}"><i class="fa-solid fa-arrows-spin"></i>${esc(sh.name)}: на орбиту</button>`).join("")}${atHere.map(sh => `<button type="button" data-act="ship-orbit" data-ship="${sh.id}" data-body="" data-tooltip="Вернуть корабль к точке прыжка (Мандевилля)"><i class="fa-solid fa-compass"></i>${esc(sh.name)}: к Мандевиллю</button>`).join("")}</div>`);
}

/** Список тел системы по зонам. sysId — чтобы из карты сектора можно было сразу войти. */
export function bodiesListHTML(actor, isGM, sel, sysId = actor.id) {
  const bodies = actor.items.filter(i => i.type === "celestialBody" && !isStar(i));
  if (!bodies.length) return ixNote("Тела системы не занесены в каталог.");
  const byId = new Map(bodies.map(b => [b.id, b]));
  const isInCycle = b => {
    const seen = new Set([b.id]);
    let pid = b.system.parentId;
    while (pid && byId.has(pid)) {
      if (seen.has(pid)) return true;
      seen.add(pid);
      pid = byId.get(pid).system.parentId;
    }
    return false;
  };
  const zoneKey = b => (b.system.zone && ZONE_ORDER.includes(b.system.zone)) ? b.system.zone : "";
  const roots = bodies.filter(b => !byId.has(b.system.parentId) || isInCycle(b));
  const rootIds = new Set(roots.map(b => b.id));
  const shown = new Set();
  const rowFor = (b, indent = false) => {
    if (shown.has(b.id)) return "";
    shown.add(b.id);
    const mk = masked(b, isGM), s = b.system;
    const own = (isGM || s.scouted) ? ownerInfo(s) : null;
    const childBodies = bodies.filter(m => !rootIds.has(m.id) && m.system.parentId === b.id);
    const row = ixRow({
      icon: bodyIcon(b, isGM),
      name: `${indent ? "↳ " : ""}${esc(mk ? "Неопознанный сигнал" : b.name)}`,
      on: sel === b.id,
      data: { "sv-body": b.id, sys: sysId },
      meta: `${own ? `<i class="own-dot own-${own.key}"></i>` : ""}${esc(mk ? "" : (s.worldClass && (isGM || s.scouted) ? WORLD_CLASSES[s.worldClass] : BODY_TYPES[s.bodyType]?.label || ""))}${childBodies.length ? ` · ${childBodies.length}☾` : ""}`
    });
    return row + childBodies.map(k => rowFor(k, true)).join("");
  };
  const out = [];
  for (const z of [...ZONE_ORDER, ""]) {
    const zb = roots.filter(b => zoneKey(b) === z);
    if (!zb.length) continue;
    out.push(`<details class="ix-grp" open><summary>${z ? ZONES[z] : "Прочие орбиты"}<em>${zb.length}</em></summary>`);
    for (const b of zb) out.push(rowFor(b, false));
    out.push(`</details>`);
  }
  const stray = bodies.filter(b => !shown.has(b.id));
  if (stray.length) {
    out.push(`<details class="ix-grp" open><summary>Прочие орбиты<em>${stray.length}</em></summary>`);
    for (const b of stray) out.push(rowFor(b, false));
    out.push(`</details>`);
  }
  return out.join("");
}

/** Главные миры системы: заселённые тела (для досье системы и карты). */
export function keyWorlds(actor, isGM) {
  return actor.items.filter(i => i.type === "celestialBody" && !isStar(i) && (isGM || i.system.scouted)
    && (i.system.population?.size || i.system.worldClass) && !masked(i, isGM));
}

// ════════════════════════════════════════════════════════════════════════
//  «Достроить систему» (только ГМ)
// ════════════════════════════════════════════════════════════════════════
/** Можно ли достраивать: звезда есть, прочих тел не больше одного. */
export function canComplete(actor) {
  const bodies = actor?.items?.filter(i => i.type === "celestialBody") || [];
  return bodies.some(isStar) && bodies.filter(b => !isStar(b)).length <= 1;
}

export async function completeSystem(actor, { quiet = false } = {}) {
  if (!game.user.isGM || actor?.type !== "starSystem") return 0;
  const bodies = actor.items.filter(i => i.type === "celestialBody");
  const star = bodies.find(isStar);
  if (!star) { if (!quiet) ui.notifications.warn(`${actor.name}: нет звезды — сначала «Генератор» листа.`); return 0; }
  if (!canComplete(actor)) { if (!quiet) ui.notifications.info(`${actor.name}: система уже заполнена.`); return 0; }
  const main = bodies.find(b => !isStar(b)) || null;
  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const plan = completeSystemPlan({
    inhabitants: actor.system.inhabitants || [], starClass: star.system.starClass, starId: star.id,
    main: main ? { id: main.id, name: main.name, system: main.toObject().system } : null,
    avoid: worldNames(), features: actor.system.systemFeatures || [],
    known: (actor.ownership?.default ?? 0) >= L.OBSERVER,
    key: !!findSystemFlagAcrossAtlases(game.settings.get("warhammer-dbc", "sectorAtlas"), actor.id)?.key
  });
  await actor.update({
    "system.starConfig": STAR_CONFIGS[plan.config] || actor.system.starConfig || "",
    "system.systemFeatures": [...new Set([...(actor.system.systemFeatures || []), ...plan.features])]
  });
  await star.update(plan.starPatch);
  if (main && plan.mainPatch) await main.update(plan.mainPatch);
  if (plan.create.length) await actor.createEmbeddedDocuments("Item", plan.create, { keepId: true });
  if (!quiet) ui.notifications.info(`${actor.name}: добавлено тел — ${plan.create.length}.`);
  return plan.create.length;
}
