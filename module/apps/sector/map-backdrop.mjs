// module/apps/sector/map-backdrop.mjs
// Подложка SVG-карты (звёздное поле, астролябия, сетка, градиенты), дуги маршрутов и базовая геометрия viewBox.

import { W, H, STAR_COLOR, D, atlasRaw, atlasSize, fitViewRect } from "./state-storage.mjs";
import { smoothPath, rng, bbox } from "./geometry.mjs";

const routeUrl = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

export const SECTOR_BG = `${routeUrl("systems/warhammer-dbc/assets/rogue-trader/ui/rt-sector-nebula.webp")}?v=4`;
export const SILENCE_REACH_BG = `${routeUrl("systems/warhammer-dbc/assets/sector/maps/silence-reach/silence-reach-backdrop.webp")}?v=3`;
export const SECTOR_ART_DIR = routeUrl("systems/warhammer-dbc/assets/rogue-trader/sector");
export const SECTOR_ANIM_DIR = routeUrl("systems/warhammer-dbc/assets/sector/anim");
export const STAR_SUN_ART = routeUrl("systems/warhammer-dbc/assets/rogue-trader/hud-icons/star/star-sun.webp");

export const STAR_ANIM_ART = {
  yellowDwarf:   `${SECTOR_ANIM_DIR}/star-yellow.webp`,
  orangeDwarf:   `${SECTOR_ANIM_DIR}/star-orange.webp`,
  redDwarf:      `${SECTOR_ANIM_DIR}/star-red.webp`,
  redGiant:      `${SECTOR_ANIM_DIR}/star-red-giant.webp`,
  supergiant:    `${SECTOR_ANIM_DIR}/star-supergiant.webp`,
  blueGiant:     `${SECTOR_ANIM_DIR}/star-blue.webp`,
  whiteStar:     `${SECTOR_ANIM_DIR}/star-white.webp`,
  blueWhiteStar:     `${SECTOR_ANIM_DIR}/star-white.webp`,
  yellowWhiteStar:     `${SECTOR_ANIM_DIR}/star-white.webp`,
  whiteDwarf:    `${SECTOR_ANIM_DIR}/star-white.webp`,
  neutronStar:   `${SECTOR_ANIM_DIR}/star-pulsar.webp`,
  pulsar:        `${SECTOR_ANIM_DIR}/star-pulsar.webp`,
  blackHole:     `${SECTOR_ANIM_DIR}/star-blackhole.webp`,
  whiteHole:     `${SECTOR_ANIM_DIR}/star-white.webp`,
  redHole:       `${SECTOR_ANIM_DIR}/star-blackhole.webp`,
  greenStar:     `${SECTOR_ANIM_DIR}/star-yellow.webp`,
  violetStar:    `${SECTOR_ANIM_DIR}/star-protostar.webp`,
  darkStar:      `${SECTOR_ANIM_DIR}/star-blackhole.webp`,
  magnetar:      `${SECTOR_ANIM_DIR}/star-pulsar.webp`,
  prismaticStar: `${SECTOR_ANIM_DIR}/star-white.webp`,
  wolfRayet:     `${SECTOR_ANIM_DIR}/star-blue.webp`,
  flareStar:     `${SECTOR_ANIM_DIR}/star-flare.webp`,
  protostar:     `${SECTOR_ANIM_DIR}/star-protostar.webp`,
  variable:      `${SECTOR_ANIM_DIR}/star-yellow.webp`
};

export function starAnimUrl(cls = "yellowDwarf") {
  return STAR_ANIM_ART[cls] || STAR_ANIM_ART.yellowDwarf;
}

export const ZONE_ART = {
  warpstorm:     `${SECTOR_ART_DIR}/zone-warpstorm-2.webp?v=4`,
  nebula:        `${SECTOR_ART_DIR}/zone-nebula.webp?v=4`,
  nebulaEmerald: `${SECTOR_ART_DIR}/zone-xenos.webp`,
  void:          `${SECTOR_ART_DIR}/zone-void.webp?v=4`,
  xenos:         `${SECTOR_ART_DIR}/zone-xenos.webp`,
  chaos:         `${SECTOR_ART_DIR}/zone-chaos.webp`,
  hazard:        `${SECTOR_ART_DIR}/zone-hazard.webp`
};

export const WARPSTORM_VARIANTS = [
  `${SECTOR_ART_DIR}/zone-warpstorm-2.webp?v=4`,
  `${SECTOR_ART_DIR}/zone-warpstorm-3.webp?v=4`,
  `${SECTOR_ART_DIR}/zone-warpstorm.webp`
];

export const NEBULA_VARIANTS = {
  ion:     { label: "Ионная (лазурная)",                art: ZONE_ART.nebula },
  emerald: { label: "Эфирная / ядовитая (изумрудная)", art: ZONE_ART.nebulaEmerald }
};

export const XENOS_VARIANTS = {
  ordo:     { label: "Ордо Ксенос (общая отметка)", art: `${SECTOR_ART_DIR}/xenos-ordo.webp` },
  drukhari: { label: "Друкхари (Кабалы)",           art: `${SECTOR_ART_DIR}/xenos-drukhari.webp` },
  aeldari:  { label: "Аэльдари (Миры-корабли)",     art: `${SECTOR_ART_DIR}/xenos-aeldari.webp` },
  orks:     { label: "Орки (Вааагх!)",              art: `${SECTOR_ART_DIR}/xenos-orks.webp` },
  necrons:  { label: "Некроны (Династии)",          art: `${SECTOR_ART_DIR}/xenos-necrons.webp` },
  tau:      { label: "Империя Т'ау",                art: `${SECTOR_ART_DIR}/xenos-tau.webp` },
  tyranids: { label: "Тираниды (Флот-улей)",        art: `${SECTOR_ART_DIR}/xenos-tyranids.webp` }
};

export const TERRITORY_VARIANTS = {
  none:         { label: "Без герба (только граница)",      art: "" },
  protectorate: { label: "Протекторат / Вольный Торговец",  art: `${SECTOR_ART_DIR}/map-crest-sector.webp` },
  imperium:     { label: "Имперский домен / Улей",          art: `${SECTOR_ART_DIR}/role-hive.webp` },
  mechanicus:   { label: "Домен Адептус Механикус",         art: `${SECTOR_ART_DIR}/role-forge.webp` },
  fortress:     { label: "Бастион / Астартес / Флот",       art: `${SECTOR_ART_DIR}/role-fortress.webp` },
  ecclesiarchy: { label: "Диоцез Экклезиархии",             art: `${SECTOR_ART_DIR}/role-shrine.webp` },
  guild:        { label: "Торговая гильдия / Верфь",        art: `${SECTOR_ART_DIR}/role-shipyard.webp` },
  navigators:   { label: "Владения Дома Навигаторов",       art: `${SECTOR_ART_DIR}/role-beacon.webp` },
  corsairs:     { label: "Вольница / Пираты / Картель",     art: `${SECTOR_ART_DIR}/role-pirate.webp` }
};

export const ROLE_ART = {
  forge:    `${SECTOR_ART_DIR}/role-forge.webp`,
  hive:     `${SECTOR_ART_DIR}/role-hive.webp`,
  fortress: `${SECTOR_ART_DIR}/role-fortress.webp`,
  shrine:   `${SECTOR_ART_DIR}/role-shrine.webp`,
  agri:     `${SECTOR_ART_DIR}/role-agri.webp`,
  beacon:   `${SECTOR_ART_DIR}/role-beacon.webp`,
  shipyard: `${SECTOR_ART_DIR}/role-shipyard.webp`,
  pirate:   `${SECTOR_ART_DIR}/role-pirate.webp`,
  xenos:    `${SECTOR_ART_DIR}/role-xenos.webp`,
  chaos:    `${SECTOR_ART_DIR}/role-chaos.webp`
};

export const MAP_ART = {
  keyRing:      `${SECTOR_ART_DIR}/map-key-ring.webp`,
  protRing:     `${SECTOR_ART_DIR}/map-prot-ring.webp`,
  reticle:      `${SECTOR_ART_DIR}/map-reticle.webp`,
  crestSector:  `${SECTOR_ART_DIR}/map-crest-sector.webp`,
  shipImperial: `${SECTOR_ART_DIR}/map-ship-imperial.webp`,
  shipRaider:   `${SECTOR_ART_DIR}/map-ship-raider.webp`,
  blackhole:    `${SECTOR_ART_DIR}/map-blackhole.webp`,
  lostSeal:     `${SECTOR_ART_DIR}/map-lost-seal.webp`
};

export const STAR_SCALE = {
  blueGiant: 1.34, redGiant: 1.36, supergiant: 1.46, whiteStar: 1.12, blueWhiteStar: 1.18, yellowWhiteStar: 1.10, yellowDwarf: 1.04, orangeDwarf: 0.98, redDwarf: 0.88,
  whiteDwarf: 0.80, neutronStar: 1.02, pulsar: 1.14, blackHole: 1.24,
  whiteHole: 1.30, redHole: 1.34, greenStar: 1.08, violetStar: 1.12, darkStar: 1.06,
  magnetar: 1.16, prismaticStar: 1.18, wolfRayet: 1.28,
  flareStar: 0.96, protostar: 1.22, variable: 1.02
};
export const STAR_BRIGHT = new Set(["blueGiant", "supergiant", "whiteStar", "blueWhiteStar", "yellowWhiteStar", "whiteHole", "prismaticStar", "wolfRayet"]);

const _starCache = new Map();
const _astroCache = new Map();

function putCache(map, key, val) {
  if (map.size >= 8) map.delete(map.keys().next().value);
  map.set(key, val);
  return val;
}

export function starfieldLayers(w, h) {
  const key = `${w}x${h}`;
  const hit = _starCache.get(key);
  if (hit !== undefined) return hit;
  const r = rng(40042);
  // Лёгкий векторный слой: ~140 резких акцентных звёзд поверх живописного звёздного поля (10× меньше SVG DOM для 60 FPS)
  const far = [], twA = [], twB = [], twC = [];
  const tints = ["#fff8e6", "#d8e8ff", "#f6d8a8", "#bfe6dc", "#e8c6b8", "#c4d6ff"];
  const mx = Math.round(w * 0.45), my = Math.round(h * 0.45);
  for (let i = 0; i < 64; i++) {
    const x = Math.round(-mx + r() * (w + mx * 2));
    const y = Math.round(-my + r() * (h + my * 2));
    const rad = (0.7 + r() * 0.85).toFixed(2);
    const op = (0.28 + r() * 0.36).toFixed(2);
    const fill = tints[Math.floor(r() * tints.length)];
    far.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"/>`);
  }
  const twSpikes = [[], [], []];
  for (let i = 0; i < 54; i++) {
    const x = Math.round(-80 + r() * (w + 160));
    const y = Math.round(-80 + r() * (h + 160));
    const rad = (1.15 + r() * 1.05).toFixed(2);
    const op = (0.62 + r() * 0.34).toFixed(2);
    const fill = tints[Math.floor(r() * tints.length)];
    const g = i % 3;
    const dot = `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"/>`;
    (g === 0 ? twA : g === 1 ? twB : twC).push(dot);
    if (r() > 0.32) {
      const sp = Number((Number(rad) * 3.8).toFixed(1));
      twSpikes[g].push(`M${(x - sp).toFixed(1)} ${y}H${(x + sp).toFixed(1)}M${x} ${(y - sp).toFixed(1)}V${(y + sp).toFixed(1)}`);
    }
  }
  for (let g = 0; g < 3; g++) {
    if (twSpikes[g].length) {
      const spPath = `<path d="${twSpikes[g].join("")}" stroke="#eef6ff" stroke-opacity="0.46" stroke-width="0.65"/>`;
      (g === 0 ? twA : g === 1 ? twB : twC).push(spPath);
    }
  }
  // Два лёгких векторных слоя дрейфующих искр звёздной пыли (44 точки всего)
  const motesA = [], motesB = [];
  const moteCols = ["#ffffff", "#e8f4ff", "#ffeec8", "#b4e6ff", "#ffdcc4"];
  for (let i = 0; i < 44; i++) {
    const mxp = Math.round(-w * 0.15 + r() * (w * 1.3));
    const myp = Math.round(-h * 0.15 + r() * (h * 1.3));
    const mr = (0.85 + r() * 1.1).toFixed(2);
    const mo = (0.40 + r() * 0.48).toFixed(2);
    const mc = moteCols[Math.floor(r() * moteCols.length)];
    (i & 1 ? motesB : motesA).push(`<circle cx="${mxp}" cy="${myp}" r="${mr}" fill="${mc}" opacity="${mo}"/>`);
  }
  return putCache(_starCache, key, {
    far: far.join(""),
    near: "",
    twA: twA.join(""),
    twB: twB.join(""),
    twC: twC.join(""),
    motesA: motesA.join(""),
    motesB: motesB.join(""),
    motesC: ""
  });
}

export function starfieldSvg(w, h) {
  const L = starfieldLayers(w, h);
  return L.far + L.near + L.twA + L.twB + L.twC;
}

/** Исключённые прямоугольники вокруг градусных отметок астролябии (чтобы подписи зон на них не наезжали). */
export function astrolabeAvoidBoxes(w, h, k = 1) {
  const cx = Math.round(w * 0.50), cy = Math.round(h * 0.50);
  const rMax = 0.56 * Math.max(w, h);
  const rDeg = rMax * 0.65 + 22;
  const padX = 28 * k, padY = 14 * k;
  const boxes = [];
  for (const ang of [270, 0, 90, 180]) {
    const rad = ang * Math.PI / 180;
    const tx = cx + Math.cos(rad) * rDeg;
    const ty = cy + Math.sin(rad) * rDeg;
    boxes.push([tx - padX, ty - padY, tx + padX, ty + padY]);
  }
  return boxes;
}

/** Адаптивный шаг координатной сетки 2D SVG (не плодит тысячи узлов на картах 12000–24000). */
export function adaptiveGridStep(w, h) {
  const m = Math.max(Number(w) || 2000, Number(h) || 1200);
  if (m <= 4000) return 200;
  if (m <= 9000) return 400;
  if (m <= 18000) return 800;
  return 1000;
}

export function astrolabeSvg(w, h) {
  const key = `${w}x${h}`;
  const hit = _astroCache.get(key);
  if (hit !== undefined) return hit;
  const cx = Math.round(w * 0.50), cy = Math.round(h * 0.50), parts = [];
  const rMax = 0.56 * Math.max(w, h);
  const rMin = rMax * 0.20;
  for (const [rad, cls] of [
    [rMin, "ring"],
    [rMax * 0.42, "ring dash astro-spin"],
    [rMax * 0.65, "ring main"],
    [rMax * 0.672, "ring vernier"],
    [rMax * 0.88, "ring dash astro-spin-rev"],
    [rMax * 1.14, "ring faint"]
  ]) {
    parts.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}"/>`);
  }
  parts.push(`<circle class="astro-pulse p1" cx="${cx}" cy="${cy}" r="${(rMax * 0.65).toFixed(1)}"/>`);
  parts.push(`<circle class="astro-pulse p2" cx="${cx}" cy="${cy}" r="${(rMax * 0.65).toFixed(1)}"/>`);
  parts.push(`<g transform="translate(${cx} ${cy})"><line class="astro-sweep" x1="0" y1="0" x2="${(rMax * 0.65).toFixed(1)}" y2="0"/></g>`);
  const rOuter = rMax * 1.16;
  const raysReg = [], raysCard = [];
  for (let a = 0; a < 360; a += 30) {
    const rad = a * Math.PI / 180;
    const isCard = a % 90 === 0;
    const x1 = (cx + Math.cos(rad) * (isCard ? rMin * 0.55 : rMin)).toFixed(1);
    const y1 = (cy + Math.sin(rad) * (isCard ? rMin * 0.55 : rMin)).toFixed(1);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(1);
    const y2 = (cy + Math.sin(rad) * rOuter).toFixed(1);
    (isCard ? raysCard : raysReg).push(`M${x1} ${y1}L${x2} ${y2}`);
  }
  parts.push(`<path class="ray" d="${raysReg.join("")}"/><path class="ray card" d="${raysCard.join("")}"/>`);
  const rDial = rMax * 0.65;
  const ticksMin = [], ticksMaj = [], ticksVern = [];
  for (let a = 0; a < 360; a += 5) {
    const rad = a * Math.PI / 180;
    const maj = a % 30 === 0;
    const mid = !maj && a % 15 === 0;
    const len = maj ? 13 : mid ? 7 : 3.5;
    const x1 = (cx + Math.cos(rad) * (rDial - len)).toFixed(1), y1 = (cy + Math.sin(rad) * (rDial - len)).toFixed(1);
    const x2 = (cx + Math.cos(rad) * (rDial + len)).toFixed(1), y2 = (cy + Math.sin(rad) * (rDial + len)).toFixed(1);
    (maj ? ticksMaj : ticksMin).push(`M${x1} ${y1}L${x2} ${y2}`);
  }
  // Тонкие 1°-засечки верньера вокруг четырёх кардинальных румбов (одним общим path)
  for (const base of [0, 90, 180, 270]) {
    for (let da = -8; da <= 8; da += 2) {
      if (da === 0) continue;
      const rad = ((base + da) * Math.PI) / 180;
      const x1 = (cx + Math.cos(rad) * (rDial + 2)).toFixed(1);
      const y1 = (cy + Math.sin(rad) * (rDial + 2)).toFixed(1);
      const x2 = (cx + Math.cos(rad) * (rDial + 8)).toFixed(1);
      const y2 = (cy + Math.sin(rad) * (rDial + 8)).toFixed(1);
      ticksVern.push(`M${x1} ${y1}L${x2} ${y2}`);
    }
  }
  parts.push(`<path class="dial-tick" d="${ticksMin.join("")}"/><path class="dial-tick maj" d="${ticksMaj.join("")}"/><path class="dial-tick vern" d="${ticksVern.join("")}"/>`);
  const rDeg = rDial + 22;
  for (const [ang, txt] of [[270, "000°"], [0, "090°"], [90, "180°"], [180, "270°"]]) {
    const rad = ang * Math.PI / 180;
    const tx = (cx + Math.cos(rad) * rDeg).toFixed(1);
    const ty = (cy + Math.sin(rad) * rDeg + 4).toFixed(1);
    parts.push(`<text class="astro-deg" x="${tx}" y="${ty}">${txt}</text>`);
  }
  // Римские обозначения квадрантов сектора на диагональных румбах
  const rQuad = rMax * 0.42 - 14;
  for (const [ang, rom] of [[225, "I"], [315, "II"], [45, "III"], [135, "IV"]]) {
    const rad = ang * Math.PI / 180;
    const qx = (cx + Math.cos(rad) * rQuad).toFixed(1);
    const qy = (cy + Math.sin(rad) * rQuad + 4).toFixed(1);
    parts.push(`<text class="astro-quad" x="${qx}" y="${qy}">${rom}</text>`);
  }
  const crossTicks = [];
  const crossStep = adaptiveGridStep(w, h) * 2;
  const crossStart = crossStep / 2;
  const crossArm = Math.round(7 * Math.max(1, crossStep / 400));
  for (let x = crossStart; x < w; x += crossStep) {
    for (let y = crossStart; y < h; y += crossStep) {
      crossTicks.push(`M${x - crossArm} ${y}H${x + crossArm}M${x} ${y - crossArm}V${y + crossArm}`);
    }
  }
  if (crossTicks.length) parts.push(`<path class="tick" d="${crossTicks.join("")}"/>`);
  const br = Math.round(Math.max(26, Math.min(48, Math.min(w, h) * 0.022)));
  parts.push(`<path class="corner" d="M0 ${br}V0H${br}M${w - br} 0H${w}V${br}M${w} ${h - br}V${h}H${w - br}M${br} ${h}H0V${h - br}"/>`);
  return putCache(_astroCache, key, parts.join(""));
}

export function colLabel(i) {
  let n = i, s = "";
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

/** Реальный масштаб карты (единиц viewBox на пиксель экрана) с учётом xMidYMid meet. */
export function svgScale(svg, v = D.view) {
  const cw = svg?.clientWidth || 1000, ch = svg?.clientHeight || 600;
  return Math.max(v.w / cw, v.h / ch);
}

export function svgPoint(svg, ev) {
  const ctm = svg?.getScreenCTM?.();
  if (!ctm) { const { w, h } = atlasSize(atlasRaw()); return [w / 2, h / 2]; }
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(ctm.inverse());
  return [p.x, p.y];
}

/** Построение плавной дуги варп-маршрута (мягкий изгиб, огибающий посторонние звёзды). */
export function routeCurve(a, b, id, allPos = []) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  let h = 0;
  for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) | 0;
  let bend = ((h & 1) ? 1 : -1) * Math.min(36, len * 0.085);
  for (const p of allPos) {
    if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1])) continue;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len);
    if (t <= 0.14 || t >= 0.86) continue;
    const px = a[0] + dx * t, py = a[1] + dy * t;
    const dLine = Math.hypot(p[0] - px, p[1] - py);
    if (dLine < 42) {
      const side = (p[0] - px) * nx + (p[1] - py) * ny;
      bend = (side >= 0 ? -1 : 1) * Math.max(Math.abs(bend), Math.min(72, (48 - dLine) * 1.65 + 22));
      break;
    }
  }
  const cx = mx + nx * bend, cy = my + ny * bend;
  return { d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`, cx, cy };
}

/**
 * Детерминированная многослойная геометрия варп-маршрута в духе Warhammer 40,000: Rogue Trader
 * (60 FPS без SVG-фильтров размытия/турбулентности):
 *  - stable    — плавная чистая светящаяся жила + тонкая спутная нить;
 *  - unstable  — колеблющийся янтарный поток + переплетающаяся второстепенная струя;
 *  - perilous  — резкий рваный оранжево-огненный разлом + две боковые нити + расходящиеся трещины;
 *  - uncharted — угрожающие кроваво-багровые рваные капилляры с размытым ореолом и отростками.
 */
export function warpRoutePaths(a, b, id, kind = "stable", allPos = []) {
  const base = routeCurve(a, b, id, allPos);
  const { cx, cy } = base;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;

  // Хэш-сид для воспроизводимой органичной формы
  let seed = 2166136261;
  const key = `${id || ""}:${kind}`;
  for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619) >>> 0;
  const rand = rng(seed || 1337);

  // Точка и нормаль вдоль квадратичной кривой Безье
  const sample = t => {
    const mt = 1 - t;
    const x = mt * mt * a[0] + 2 * mt * t * cx + t * t * b[0];
    const y = mt * mt * a[1] + 2 * mt * t * cy + t * t * b[1];
    const tx = 2 * mt * (cx - a[0]) + 2 * t * (b[0] - cx);
    const ty = 2 * mt * (cy - a[1]) + 2 * t * (b[1] - cy);
    const tl = Math.hypot(tx, ty) || 1;
    return { x, y, nx: -ty / tl, ny: tx / tl, tx: tx / tl, ty: ty / tl };
  };

  const toPoly = pts => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
  const toSmooth = pts => {
    if (pts.length < 3) return toPoly(pts);
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    return `${d} L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  };

  // Плавное усечение концов пути, чтобы линии органично «вливались» в корону звезды (не врезаясь в центр)
  const trimT = Math.min(0.14, 15 / Math.max(80, len));
  const subCurveD = (t0, t1) => {
    const steps = 8;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const p = sample(t0 + (t1 - t0) * (i / steps));
      pts.push([p.x, p.y]);
    }
    return toSmooth(pts);
  };

  const buildStrand = ({ steps, amp, jagged = false, phase = 0, freq = 2, bias = 0, t0 = 0, t1 = 1 }) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const t = t0 + (t1 - t0) * u;
      const p = sample(t);
      // Кубическая огибающая: турбулентность мягко сходит на нет у корон звёзд
      const env = Math.pow(Math.sin(Math.PI * u), 1.35);
      const wave = Math.sin(u * Math.PI * freq + phase);
      const jitter = jagged ? ((rand() - 0.5) * 2) : ((rand() - 0.5) * 0.65);
      const off = (i === 0 || i === steps) ? 0 : (wave * 0.48 + jitter * 0.82 + bias) * amp * env;
      pts.push([p.x + p.nx * off, p.y + p.ny * off]);
    }
    return jagged ? toPoly(pts) : toSmooth(pts);
  };

  const buildSpurs = (count, maxSpurLen) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = 0.16 + (i + 0.25 + rand() * 0.5) / count * 0.68;
      const p = sample(t);
      const side = rand() > 0.5 ? 1 : -1;
      const baseOff = (rand() - 0.5) * 5;
      let sx = p.x + p.nx * baseOff;
      let sy = p.y + p.ny * baseOff;
      let seg = `M${sx.toFixed(1)} ${sy.toFixed(1)}`;
      const kinks = 2 + (rand() > 0.45 ? 1 : 0);
      const sLen = maxSpurLen * (0.55 + rand() * 0.55);
      for (let k = 1; k <= kinks; k++) {
        const stepL = sLen / kinks;
        const along = (rand() - 0.35) * stepL * 0.9;
        const outW = side * stepL * (0.65 + rand() * 0.6);
        sx += p.tx * along + p.nx * outW;
        sy += p.ty * along + p.ny * outW;
        seg += ` L${sx.toFixed(1)} ${sy.toFixed(1)}`;
      }
      out.push(seg);
    }
    return out.join("");
  };

  const underD = subCurveD(trimT, 1 - trimT);
  const kScale = Math.max(0.65, Math.min(1.22, len / 290));
  if (kind === "unstable") {
    const steps = Math.max(12, Math.min(22, Math.round(len / 20)));
    const main = buildStrand({ steps, amp: 2.6 * kScale, jagged: false, phase: rand() * 6.28, freq: 2.8 });
    const fray1 = buildStrand({ steps, amp: 4.6 * kScale, jagged: false, phase: rand() * 6.28 + 1.8, freq: 3.8, bias: 0.14, t0: trimT, t1: 1 - trimT });
    const fray2 = buildStrand({ steps: Math.max(10, steps - 4), amp: 5.1 * kScale, jagged: false, phase: rand() * 6.28 + 3.6, freq: 2.2, bias: -0.16, t0: trimT, t1: 1 - trimT });
    return { ...base, underD, main, fray1, fray2, spurs: "" };
  }
  if (kind === "perilous") {
    const steps = Math.max(18, Math.min(34, Math.round(len / 14)));
    const main = buildStrand({ steps, amp: 3.4 * kScale, jagged: true, phase: rand() * 6.28, freq: 3.6 });
    const fray1 = buildStrand({ steps, amp: 5.5 * kScale, jagged: true, phase: rand() * 6.28 + 1.5, freq: 4.6, bias: 0.16, t0: trimT, t1: 1 - trimT });
    const fray2 = buildStrand({ steps: Math.max(14, steps - 4), amp: 5.0 * kScale, jagged: true, phase: rand() * 6.28 + 3.4, freq: 3.2, bias: -0.18, t0: trimT, t1: 1 - trimT });
    const spurs = buildSpurs(Math.max(3, Math.min(6, Math.round(len / 72))), 8.5 * kScale);
    return { ...base, underD, main, fray1, fray2, spurs };
  }
  if (kind === "uncharted") {
    const steps = Math.max(18, Math.min(34, Math.round(len / 13)));
    const main = buildStrand({ steps, amp: 4.1 * kScale, jagged: true, phase: rand() * 6.28, freq: 4.2 });
    const fray1 = buildStrand({ steps, amp: 6.4 * kScale, jagged: true, phase: rand() * 6.28 + 1.2, freq: 5.0, bias: 0.20, t0: trimT, t1: 1 - trimT });
    const fray2 = buildStrand({ steps: Math.max(14, steps - 4), amp: 5.8 * kScale, jagged: true, phase: rand() * 6.28 + 3.9, freq: 3.8, bias: -0.22, t0: trimT, t1: 1 - trimT });
    const spurs = buildSpurs(Math.max(3, Math.min(6, Math.round(len / 68))), 9.8 * kScale);
    return { ...base, underD, main, fray1, fray2, spurs };
  }
  // stable: плавный, благородный навигационный поток + тончайшая парная нить
  const steps = Math.max(10, Math.min(18, Math.round(len / 28)));
  const fray1 = buildStrand({ steps, amp: 2.0 * kScale, jagged: false, phase: rand() * 6.28, freq: 1.8, bias: 0.10, t0: trimT, t1: 1 - trimT });
  return { ...base, underD, main: base.d, fray1, fray2: "", spurs: "" };
}

/** Лёгкие сэмплированные боксы вдоль кривой маршрута (чтобы названия зон и субсекторов не наезжали на маршруты). */
export function sampleRouteBoxes(a, b, cx, cy, k = 1) {
  const out = [];
  const half = 11 * k;
  for (const t of [0.22, 0.36, 0.50, 0.64, 0.78]) {
    const mt = 1 - t;
    const x = mt * mt * a[0] + 2 * mt * t * cx + t * t * b[0];
    const y = mt * mt * a[1] + 2 * mt * t * cy + t * t * b[1];
    out.push([x - half, y - half, x + half, y + half]);
  }
  return out;
}

/** Построить `<defs>` и фоновые слои (чёткая 1:1 2.5K/4K подложка без растяжения, 3-слойный параллакс, живые векторные звёзды и астролябия). */
export function buildMapBackdrop(cw, ch, k, visSectors, visSubs = [], { bgImg = SECTOR_BG, exactFit = false } = {}) {
  const bgPad = Math.max(3000, Math.round(Math.max(cw, ch) * 1.6));
  // Точное кадрирование ~1:1 под 2560×1440 (или 1:1 4K под «Предел Безмолвия», где границы мира и туманности совпадают 1:1)
  const imgPadX = exactFit ? 0 : Math.round(cw * 0.22);
  const imgPadY = exactFit ? 0 : Math.round(ch * 0.22);

  const starDefs = Object.entries(STAR_COLOR).map(([cls, c]) => `
    <radialGradient id="sxH-${cls}"><stop offset="0" stop-color="#fffdf4" stop-opacity=".94"/><stop offset=".22" stop-color="${c}" stop-opacity=".70"/><stop offset=".54" stop-color="${c}" stop-opacity=".25"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxC-${cls}"><stop offset="0" stop-color="#fffef8"/><stop offset=".38" stop-color="${c}"/><stop offset=".78" stop-color="${c}" stop-opacity=".86"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("");

  const subDefs = visSubs.map((s, idx) => {
    const col = s.color || "#9c8a5a";
    const b = bbox(s.poly);
    const rx = Math.max(60, (b.x2 - b.x) * 0.55);
    const cx = ((b.x + b.x2) / 2).toFixed(1), cy = ((b.y + b.y2) / 2).toFixed(1);
    return `<radialGradient id="sxSubG-${idx}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${rx.toFixed(1)}">
      <stop offset="0" stop-color="${col}" stop-opacity=".062"/><stop offset=".58" stop-color="${col}" stop-opacity=".026"/><stop offset="1" stop-color="${col}" stop-opacity="0"/>
    </radialGradient>`;
  }).join("");

  const defs = `<defs>
    <radialGradient id="sxDustCore" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#589ae4" stop-opacity=".085"/><stop offset=".46" stop-color="#24467c" stop-opacity=".042"/><stop offset="1" stop-color="#03060d" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxDustGold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e4bc6c" stop-opacity=".075"/><stop offset=".50" stop-color="#7c5428" stop-opacity=".032"/><stop offset="1" stop-color="#03060d" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxVig" cx="50%" cy="50%" r="72%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></radialGradient>
    <radialGradient id="sxHazardWash" cx="50%" cy="50%" r="55%"><stop offset="0" stop-color="#9e1e1a" stop-opacity=".085"/><stop offset=".72" stop-color="#7a1510" stop-opacity=".045"/><stop offset="1" stop-color="#c4442a" stop-opacity=".12"/></radialGradient>
    <radialGradient id="sxBhLens" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000002" stop-opacity=".95"/><stop offset=".28" stop-color="#120704" stop-opacity=".82"/><stop offset=".44" stop-color="#f6a642" stop-opacity=".68"/><stop offset=".62" stop-color="#c44e1e" stop-opacity=".26"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxLostHalo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#b42a22" stop-opacity=".46"/><stop offset=".52" stop-color="#781814" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxShipAura" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff4d6" stop-opacity=".42"/><stop offset=".44" stop-color="#e2b458" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="sxCometG" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0" stop-color="#e8f4ff" stop-opacity="0"/><stop offset=".72" stop-color="#d8eeff" stop-opacity=".52"/><stop offset="1" stop-color="#ffffff" stop-opacity=".98"/></linearGradient>
    ${starDefs}${subDefs}
  </defs>`;

  const gStep = adaptiveGridStep(cw, ch);
  const halfStep = gStep / 2;
  let grid = "";
  for (let x = 0; x <= cw; x += gStep) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${ch}"/>`;
  for (let y = 0; y <= ch; y += gStep) grid += `<line x1="0" y1="${y}" x2="${cw}" y2="${y}"/>`;
  const nCols = Math.ceil(cw / gStep), nRows = Math.ceil(ch / gStep), gl = [];
  const topY = (-8 * k).toFixed(1), botY = (ch + 15 * k).toFixed(1);
  const leftX = (-13 * k).toFixed(1), rightX = (cw + 13 * k).toFixed(1);
  for (let i = 0; i < nCols; i++) {
    const cx = (i * gStep + Math.min(halfStep, (cw - i * gStep) / 2)).toFixed(1);
    const lbl = colLabel(i);
    gl.push(`<text x="${cx}" y="${topY}">${lbl}</text><text x="${cx}" y="${botY}">${lbl}</text>`);
  }
  for (let j = 0; j < nRows; j++) {
    const cy = (j * gStep + Math.min(halfStep, (ch - j * gStep) / 2) + 3.5 * k).toFixed(1);
    gl.push(`<text x="${leftX}" y="${cy}">${j + 1}</text><text x="${rightX}" y="${cy}">${j + 1}</text>`);
  }
  const outsideHoles = visSectors.map(sc => smoothPath(sc.poly)).join(" ");
  const dustBand = `<g class="sx-cosmos-band">
    <ellipse class="sx-band-cool" cx="${(cw * 0.44).toFixed(0)}" cy="${(ch * 0.44).toFixed(0)}" rx="${(cw * 0.76).toFixed(0)}" ry="${(ch * 0.38).toFixed(0)}" transform="rotate(-17 ${(cw * 0.44).toFixed(0)} ${(ch * 0.44).toFixed(0)})" fill="url(#sxDustCore)"/>
    <ellipse class="sx-band-warm" cx="${(cw * 0.58).toFixed(0)}" cy="${(ch * 0.56).toFixed(0)}" rx="${(cw * 0.58).toFixed(0)}" ry="${(ch * 0.32).toFixed(0)}" transform="rotate(14 ${(cw * 0.58).toFixed(0)} ${(ch * 0.56).toFixed(0)})" fill="url(#sxDustGold)"/>
  </g>`;
  const sf = starfieldLayers(cw, ch);
  const comets = `<g class="sx-comets">
    <g class="sx-comet sx-comet-1">
      <line x1="-68" y1="0" x2="0" y2="0" stroke="url(#sxCometG)" stroke-width="1.35" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="1.45" fill="#ffffff"/>
    </g>
    <g class="sx-comet sx-comet-2">
      <line x1="-54" y1="0" x2="0" y2="0" stroke="url(#sxCometG)" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="1.3" fill="#e8f4ff"/>
    </g>
    <g class="sx-comet sx-comet-3">
      <line x1="-62" y1="0" x2="0" y2="0" stroke="url(#sxCometG)" stroke-width="1.25" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="1.35" fill="#fff5df"/>
    </g>
    <g class="sx-comet sx-comet-4">
      <line x1="-48" y1="0" x2="0" y2="0" stroke="url(#sxCometG)" stroke-width="1.1" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="1.15" fill="#d8eeff"/>
    </g>
  </g>`;
  const bg = `<rect class="sx-bg" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
    <g class="sx-px-nebula">
      <image class="sx-bgimg" href="${bgImg}" x="${-imgPadX}" y="${-imgPadY}" width="${cw + imgPadX * 2}" height="${ch + imgPadY * 2}" preserveAspectRatio="xMidYMid slice"/>
      <rect class="sx-void-tint" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
      ${dustBand}
    </g>
    <g class="sx-starfield sx-px-stars-far">${sf.far}<g class="sx-motes sx-motes-a">${sf.motesA}</g></g>
    <g class="sx-starfield sx-px-stars-near"><g class="sx-star-twinkle tw-a">${sf.twA}</g><g class="sx-star-twinkle tw-b">${sf.twB}</g><g class="sx-star-twinkle tw-c">${sf.twC}</g><g class="sx-motes sx-motes-b">${sf.motesB}</g></g>
    ${comets}
    <g class="sx-astrolabe">${astrolabeSvg(cw, ch)}</g>
    <g class="sx-grid">${grid}</g>
    <rect class="sx-frame" x="0" y="0" width="${cw}" height="${ch}"/>
    <g class="sx-gridlbl" style="font-size:${10.5 * k}px">${gl.join("")}</g>
    ${visSectors.length ? `<path class="sx-outside" fill-rule="evenodd" d="M${-bgPad} ${-bgPad}H${cw + bgPad}V${ch + bgPad}H${-bgPad}Z ${outsideHoles}"/>` : ""}`;
  return defs + bg;
}

/** Сверхлёгкий параллакс ближних звёзд (не переинвалидирует растровую подложку и не читает layout в кадре). */
export function applyMapParallax(svg, rawA = atlasRaw(), { updateBar = false } = {}) {
  if (!svg || typeof svg.querySelector !== "function") return;
  const animOff = typeof document !== "undefined" && document.documentElement?.classList?.contains("wh-anim-off");
  const near = svg.querySelector(".sx-px-stars-near");
  if (near) {
    if (animOff) {
      near.removeAttribute("transform");
    } else {
      const base = fitViewRect(rawA);
      const v = D.view || base;
      const dx = (v.x + v.w / 2) - (base.x + base.w / 2);
      const dy = (v.y + v.h / 2) - (base.y + base.h / 2);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) near.removeAttribute("transform");
      else near.setAttribute("transform", `translate(${(dx * 0.14).toFixed(1)} ${(dy * 0.14).toFixed(1)})`);
    }
  }
  if (updateBar) updateScaleBar(svg, rawA);
}

/** Обновить имперскую масштабную линейку (св. лет) под текущий зум карты сектора. */
export function updateScaleBar(svg, rawA = atlasRaw()) {
  if (!svg || typeof svg.closest !== "function") return;
  const bar = svg.closest(".sx-mapwrap")?.querySelector(".sx-scalebar");
  if (!bar) return;
  const cw = svg.clientWidth || 1000;
  const v = D.view || fitViewRect(rawA);
  // 200 ед. карты ≈ 20 световых лет (стандартная сетка имперского сектора: 2000 ед. ≈ 200 св. лет)
  const unitsPerPx = (v.w || 2000) / Math.max(200, cw);
  const lyPerPx = unitsPerPx * 0.10;
  const targetPx = 112;
  const rawLy = lyPerPx * targetPx;
  const steps = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1500];
  let bestLy = 25;
  for (const st of steps) {
    bestLy = st;
    if (st >= rawLy * 0.78) break;
  }
  const pxW = Math.max(54, Math.min(168, Math.round(bestLy / Math.max(1e-4, lyPerPx))));
  const halfLy = bestLy % 2 === 0 ? String(bestLy / 2) : (bestLy / 2).toFixed(1);
  if (bar.dataset.ly === `${bestLy}:${pxW}`) return;
  bar.dataset.ly = `${bestLy}:${pxW}`;
  bar.innerHTML = `<div class="sx-sb-head"><span>0</span><span>${halfLy}</span><span>${bestLy} св. лет</span></div>
    <div class="sx-sb-rail" style="width:${pxW}px"><i></i><i></i><i></i><i></i></div>`;
}
