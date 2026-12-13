// module/apps/sector/map-backdrop.mjs
// Подложка SVG-карты (звёздное поле, астролябия, сетка, градиенты), дуги маршрутов и базовая геометрия viewBox.

import { W, H, STAR_COLOR, D, atlasRaw, atlasSize } from "./state-storage.mjs";
import { smoothPath, rng } from "./geometry.mjs";

const routeUrl = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

export const SECTOR_BG = routeUrl("systems/warhammer-dbc/assets/rogue-trader/ui/rt-sector-nebula.webp");
export const SECTOR_ART_DIR = routeUrl("systems/warhammer-dbc/assets/rogue-trader/sector");
export const SECTOR_ANIM_DIR = routeUrl("systems/warhammer-dbc/assets/sector/anim");
export const STAR_SUN_ART = routeUrl("systems/warhammer-dbc/assets/rogue-trader/hud-icons/star/star-sun.webp");

export const STAR_ANIM_ART = {
  yellowDwarf: `${SECTOR_ANIM_DIR}/star-yellow.webp`,
  orangeDwarf: `${SECTOR_ANIM_DIR}/star-orange.webp`,
  redDwarf:    `${SECTOR_ANIM_DIR}/star-red.webp`,
  redGiant:    `${SECTOR_ANIM_DIR}/star-red-giant.webp`,
  supergiant:  `${SECTOR_ANIM_DIR}/star-supergiant.webp`,
  blueGiant:   `${SECTOR_ANIM_DIR}/star-blue.webp`,
  whiteStar:   `${SECTOR_ANIM_DIR}/star-white.webp`,
  whiteDwarf:  `${SECTOR_ANIM_DIR}/star-white.webp`,
  neutronStar: `${SECTOR_ANIM_DIR}/star-pulsar.webp`,
  pulsar:      `${SECTOR_ANIM_DIR}/star-pulsar.webp`,
  blackHole:   `${SECTOR_ANIM_DIR}/star-blackhole.webp`,
  flareStar:   `${SECTOR_ANIM_DIR}/star-flare.webp`,
  protostar:   `${SECTOR_ANIM_DIR}/star-protostar.webp`,
  variable:    `${SECTOR_ANIM_DIR}/star-yellow.webp`
};

export function starAnimUrl(cls = "yellowDwarf") {
  return STAR_ANIM_ART[cls] || STAR_ANIM_ART.yellowDwarf;
}

export const ZONE_ART = {
  warpstorm:     `${SECTOR_ART_DIR}/zone-warpstorm.webp`,
  nebula:        `${SECTOR_ART_DIR}/zone-nebula.webp`,
  nebulaEmerald: `${SECTOR_ART_DIR}/zone-xenos.webp`,
  void:          `${SECTOR_ART_DIR}/zone-void.webp`,
  xenos:         `${SECTOR_ART_DIR}/zone-xenos.webp`,
  chaos:         `${SECTOR_ART_DIR}/zone-chaos.webp`,
  hazard:        `${SECTOR_ART_DIR}/zone-hazard.webp`
};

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
  blueGiant: 1.34, redGiant: 1.36, supergiant: 1.46, whiteStar: 1.12, yellowDwarf: 1.04, orangeDwarf: 0.98, redDwarf: 0.88,
  whiteDwarf: 0.80, neutronStar: 1.02, pulsar: 1.14, blackHole: 1.24, flareStar: 0.96, protostar: 1.22, variable: 1.02
};
export const STAR_BRIGHT = new Set(["blueGiant", "supergiant", "whiteStar"]);

const _starCache = new Map();
const _astroCache = new Map();

function putCache(map, key, val) {
  if (map.size >= 8) map.delete(map.keys().next().value);
  map.set(key, val);
  return val;
}

export function starfieldSvg(w, h) {
  const key = `${w}x${h}`;
  const hit = _starCache.get(key);
  if (hit !== undefined) return hit;
  const r = rng(40042), out = [];
  const tints = ["#fff8e6", "#d8e8ff", "#f6d8a8", "#bfe6dc", "#e8c6b8", "#c4d6ff"];
  const count = Math.max(420, Math.min(980, Math.round(520 * (w * h) / (W * H))));
  const mx = Math.round(w * 0.72), my = Math.round(h * 0.72);
  for (let i = 0; i < count; i++) {
    const x = Math.round(-mx + r() * (w + mx * 2));
    const y = Math.round(-my + r() * (h + my * 2));
    const roll = r();
    const bright = roll > 0.935;
    const dust = roll < 0.48;
    const rad = (bright ? (1.3 + r() * 1.15) : dust ? (0.4 + r() * 0.55) : (0.65 + Math.pow(r(), 1.9) * 1.0)).toFixed(2);
    const op = (bright ? (0.56 + r() * 0.34) : dust ? (0.12 + r() * 0.22) : (0.24 + r() * 0.38)).toFixed(2);
    const fill = tints[Math.floor(r() * tints.length)];
    out.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"/>`);
    if (bright && r() > 0.38) {
      const sp = (Number(rad) * 3.4).toFixed(1);
      out.push(`<path d="M${x - sp} ${y}H${x + Number(sp)}M${x} ${y - sp}V${y + Number(sp)}" stroke="${fill}" stroke-opacity="${(Number(op) * 0.45).toFixed(2)}" stroke-width="0.65"/>`);
    }
  }
  return putCache(_starCache, key, out.join(""));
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
    [rMax * 0.42, "ring dash"],
    [rMax * 0.65, "ring main"],
    [rMax * 0.88, "ring dash"],
    [rMax * 1.14, "ring faint"]
  ]) {
    parts.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}"/>`);
  }
  const rOuter = rMax * 1.16;
  for (let a = 0; a < 360; a += 30) {
    const rad = a * Math.PI / 180;
    const isCard = a % 90 === 0;
    const x1 = (cx + Math.cos(rad) * (isCard ? rMin * 0.55 : rMin)).toFixed(1);
    const y1 = (cy + Math.sin(rad) * (isCard ? rMin * 0.55 : rMin)).toFixed(1);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(1);
    const y2 = (cy + Math.sin(rad) * rOuter).toFixed(1);
    parts.push(`<line class="ray${isCard ? " card" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  const rDial = rMax * 0.65;
  for (let a = 0; a < 360; a += 5) {
    const rad = a * Math.PI / 180;
    const maj = a % 30 === 0;
    const mid = !maj && a % 15 === 0;
    const len = maj ? 13 : mid ? 7 : 3.5;
    const x1 = (cx + Math.cos(rad) * (rDial - len)).toFixed(1), y1 = (cy + Math.sin(rad) * (rDial - len)).toFixed(1);
    const x2 = (cx + Math.cos(rad) * (rDial + len)).toFixed(1), y2 = (cy + Math.sin(rad) * (rDial + len)).toFixed(1);
    parts.push(`<line class="dial-tick${maj ? " maj" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  const rDeg = rDial + 22;
  for (const [ang, txt] of [[270, "000°"], [0, "090°"], [90, "180°"], [180, "270°"]]) {
    const rad = ang * Math.PI / 180;
    const tx = (cx + Math.cos(rad) * rDeg).toFixed(1);
    const ty = (cy + Math.sin(rad) * rDeg + 4).toFixed(1);
    parts.push(`<text class="astro-deg" x="${tx}" y="${ty}">${txt}</text>`);
  }
  for (let x = 200; x < w; x += 400) {
    for (let y = 200; y < h; y += 400) {
      parts.push(`<path class="tick" d="M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}"/>`);
    }
  }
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

  const buildStrand = ({ steps, amp, jagged = false, phase = 0, freq = 2, bias = 0 }) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = sample(t);
      const env = Math.sin(Math.PI * t);
      const wave = Math.sin(t * Math.PI * freq + phase);
      const jitter = jagged ? ((rand() - 0.5) * 2) : ((rand() - 0.5) * 0.65);
      const off = (i === 0 || i === steps) ? 0 : (wave * 0.48 + jitter * 0.85 + bias) * amp * env;
      pts.push([p.x + p.nx * off, p.y + p.ny * off]);
    }
    return jagged ? toPoly(pts) : toSmooth(pts);
  };

  const buildSpurs = (count, maxSpurLen) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = 0.14 + (i + 0.25 + rand() * 0.5) / count * 0.72;
      const p = sample(t);
      const side = rand() > 0.5 ? 1 : -1;
      const baseOff = (rand() - 0.5) * 6;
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

  const kScale = Math.max(0.65, Math.min(1.35, len / 260));
  if (kind === "unstable") {
    const steps = Math.max(12, Math.min(24, Math.round(len / 18)));
    const main = buildStrand({ steps, amp: 5.5 * kScale, jagged: false, phase: rand() * 6.28, freq: 3.2 });
    const fray1 = buildStrand({ steps, amp: 8.5 * kScale, jagged: false, phase: rand() * 6.28 + 1.8, freq: 4.5, bias: 0.2 });
    const fray2 = buildStrand({ steps: Math.max(10, steps - 4), amp: 10 * kScale, jagged: false, phase: rand() * 6.28 + 3.6, freq: 2.6, bias: -0.22 });
    return { ...base, main, fray1, fray2, spurs: "" };
  }
  if (kind === "perilous") {
    const steps = Math.max(20, Math.min(38, Math.round(len / 11)));
    const main = buildStrand({ steps, amp: 9.2 * kScale, jagged: true, phase: rand() * 6.28, freq: 4.2 });
    const fray1 = buildStrand({ steps, amp: 14.5 * kScale, jagged: true, phase: rand() * 6.28 + 1.5, freq: 5.1, bias: 0.25 });
    const fray2 = buildStrand({ steps: Math.max(16, steps - 4), amp: 13.5 * kScale, jagged: true, phase: rand() * 6.28 + 3.4, freq: 3.7, bias: -0.28 });
    const spurs = buildSpurs(Math.max(4, Math.min(8, Math.round(len / 48))), 18 * kScale);
    return { ...base, main, fray1, fray2, spurs };
  }
  if (kind === "uncharted") {
    const steps = Math.max(24, Math.min(44, Math.round(len / 9.5)));
    const main = buildStrand({ steps, amp: 11.5 * kScale, jagged: true, phase: rand() * 6.28, freq: 5.0 });
    const fray1 = buildStrand({ steps, amp: 18.5 * kScale, jagged: true, phase: rand() * 6.28 + 1.2, freq: 6.2, bias: 0.32 });
    const fray2 = buildStrand({ steps, amp: 16.5 * kScale, jagged: true, phase: rand() * 6.28 + 3.9, freq: 4.4, bias: -0.34 });
    const spurs = buildSpurs(Math.max(6, Math.min(11, Math.round(len / 34))), 23 * kScale);
    return { ...base, main, fray1, fray2, spurs };
  }
  // stable: плавный, благородный навигационный поток + тончайшая парная нить
  const steps = Math.max(10, Math.min(18, Math.round(len / 26)));
  const fray1 = buildStrand({ steps, amp: 3.4 * kScale, jagged: false, phase: rand() * 6.28, freq: 2.0, bias: 0.14 });
  return { ...base, main: base.d, fray1, fray2: "", spurs: "" };
}

/** Построить `<defs>` и фоновые слои (безграничная небула, галактическая полоса, звёзды, полная астролябия, сетка редактора). */
export function buildMapBackdrop(cw, ch, k, visSectors) {
  const bgPad = Math.max(3000, Math.round(Math.max(cw, ch) * 1.6));
  const imgPadX = Math.round(cw * 0.92), imgPadY = Math.round(ch * 0.92);

  const starDefs = Object.entries(STAR_COLOR).map(([cls, c]) => `
    <radialGradient id="sxH-${cls}"><stop offset="0" stop-color="#fffdf4" stop-opacity=".92"/><stop offset=".22" stop-color="${c}" stop-opacity=".68"/><stop offset=".54" stop-color="${c}" stop-opacity=".24"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxC-${cls}"><stop offset="0" stop-color="#fffef8"/><stop offset=".38" stop-color="${c}"/><stop offset=".78" stop-color="${c}" stop-opacity=".86"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("");
  const defs = `<defs>
    <radialGradient id="sxDustCore" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#6fa8e8" stop-opacity=".13"/><stop offset=".45" stop-color="#3c5e98" stop-opacity=".07"/><stop offset="1" stop-color="#040814" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxDustGold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e8c47a" stop-opacity=".095"/><stop offset=".52" stop-color="#8a6234" stop-opacity=".04"/><stop offset="1" stop-color="#040814" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxVig" cx="50%" cy="50%" r="72%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></radialGradient>
    <pattern id="sxHazardHatch" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
      <rect width="24" height="24" fill="#7a1510" fill-opacity="0.14"/>
      <line x1="0" y1="0" x2="0" y2="24" stroke="#d94e2a" stroke-width="6" stroke-opacity="0.24"/>
      <line x1="12" y1="0" x2="12" y2="24" stroke="#e4a44a" stroke-width="1.1" stroke-opacity="0.18"/>
    </pattern>
    ${starDefs}
  </defs>`;

  let grid = "";
  for (let x = 0; x <= cw; x += 200) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${ch}"/>`;
  for (let y = 0; y <= ch; y += 200) grid += `<line x1="0" y1="${y}" x2="${cw}" y2="${y}"/>`;
  const nCols = Math.ceil(cw / 200), nRows = Math.ceil(ch / 200), gl = [];
  const topY = (-8 * k).toFixed(1), botY = (ch + 15 * k).toFixed(1);
  const leftX = (-13 * k).toFixed(1), rightX = (cw + 13 * k).toFixed(1);
  for (let i = 0; i < nCols; i++) {
    const cx = (i * 200 + Math.min(100, (cw - i * 200) / 2)).toFixed(1);
    const lbl = colLabel(i);
    gl.push(`<text x="${cx}" y="${topY}">${lbl}</text><text x="${cx}" y="${botY}">${lbl}</text>`);
  }
  for (let j = 0; j < nRows; j++) {
    const cy = (j * 200 + Math.min(100, (ch - j * 200) / 2) + 3.5 * k).toFixed(1);
    gl.push(`<text x="${leftX}" y="${cy}">${j + 1}</text><text x="${rightX}" y="${cy}">${j + 1}</text>`);
  }
  const outsideHoles = visSectors.map(sc => smoothPath(sc.poly)).join(" ");
  const dustBand = `<g class="sx-cosmos-band">
    <ellipse cx="${(cw * 0.46).toFixed(0)}" cy="${(ch * 0.46).toFixed(0)}" rx="${(cw * 0.72).toFixed(0)}" ry="${(ch * 0.34).toFixed(0)}" transform="rotate(-17 ${(cw * 0.46).toFixed(0)} ${(ch * 0.46).toFixed(0)})" fill="url(#sxDustCore)"/>
    <ellipse cx="${(cw * 0.56).toFixed(0)}" cy="${(ch * 0.54).toFixed(0)}" rx="${(cw * 0.54).toFixed(0)}" ry="${(ch * 0.28).toFixed(0)}" transform="rotate(14 ${(cw * 0.56).toFixed(0)} ${(ch * 0.54).toFixed(0)})" fill="url(#sxDustGold)"/>
  </g>`;
  const bg = `<rect class="sx-bg" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
    <image class="sx-bgimg" href="${SECTOR_BG}" x="${-imgPadX}" y="${-imgPadY}" width="${cw + imgPadX * 2}" height="${ch + imgPadY * 2}" preserveAspectRatio="xMidYMid slice"/>
    <rect class="sx-void-tint" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
    ${dustBand}
    <g class="sx-starfield">${starfieldSvg(cw, ch)}</g>
    <g class="sx-astrolabe">${astrolabeSvg(cw, ch)}</g>
    <g class="sx-grid">${grid}</g>
    <rect class="sx-frame" x="0" y="0" width="${cw}" height="${ch}"/>
    <g class="sx-gridlbl" style="font-size:${10.5 * k}px">${gl.join("")}</g>
    ${visSectors.length ? `<path class="sx-outside" fill-rule="evenodd" d="M${-bgPad} ${-bgPad}H${cw + bgPad}V${ch + bgPad}H${-bgPad}Z ${outsideHoles}"/>` : ""}`;
  return defs + bg;
}
