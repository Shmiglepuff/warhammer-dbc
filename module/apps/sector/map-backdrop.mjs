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
  warpstorm: `${SECTOR_ART_DIR}/zone-warpstorm.webp`,
  nebula:    `${SECTOR_ART_DIR}/zone-nebula.webp`,
  void:      `${SECTOR_ART_DIR}/zone-void.webp`,
  xenos:     `${SECTOR_ART_DIR}/zone-xenos.webp`,
  chaos:     `${SECTOR_ART_DIR}/zone-chaos.webp`,
  hazard:    `${SECTOR_ART_DIR}/zone-hazard.webp`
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
  const count = Math.max(240, Math.min(760, Math.round(310 * (w * h) / (W * H))));
  const mx = Math.round(w * 0.24), my = Math.round(h * 0.26);
  for (let i = 0; i < count; i++) {
    const x = Math.round(-mx + r() * (w + mx * 2));
    const y = Math.round(-my + r() * (h + my * 2));
    const bright = r() > 0.92;
    const rad = (bright ? (1.25 + r() * 1.15) : (0.45 + Math.pow(r(), 2.2) * 1.15)).toFixed(2);
    const op = (bright ? (0.48 + r() * 0.36) : (0.14 + r() * 0.42)).toFixed(2);
    const fill = tints[Math.floor(r() * tints.length)];
    out.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"/>`);
    if (bright && r() > 0.45) {
      const sp = (Number(rad) * 3.1).toFixed(1);
      out.push(`<path d="M${x - sp} ${y}H${x + Number(sp)}M${x} ${y - sp}V${y + Number(sp)}" stroke="${fill}" stroke-opacity="${(Number(op) * 0.42).toFixed(2)}" stroke-width="0.6"/>`);
    }
  }
  return putCache(_starCache, key, out.join(""));
}

export function astrolabeSvg(w, h) {
  const key = `${w}x${h}`;
  const hit = _astroCache.get(key);
  if (hit !== undefined) return hit;
  const cx = Math.round(w * 0.495), cy = Math.round(h * 0.492), parts = [];
  const rMax = 0.48 * Math.max(w, h);
  const rMin = rMax * 0.25;
  for (const [rad, cls] of [
    [rMin, "ring"], [rMax * 0.49, "ring dash"], [rMax * 0.74, "ring"], [rMax, "ring dash"]
  ]) {
    parts.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}"/>`);
  }
  const rOuter = rMax * 1.02;
  for (let a = 0; a < 360; a += 30) {
    const rad = a * Math.PI / 180;
    const x1 = (cx + Math.cos(rad) * rMin).toFixed(1), y1 = (cy + Math.sin(rad) * rMin).toFixed(1);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(1), y2 = (cy + Math.sin(rad) * rOuter).toFixed(1);
    parts.push(`<line class="ray" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  const rDial = rMax * 0.74;
  for (let a = 0; a < 360; a += 10) {
    const rad = a * Math.PI / 180;
    const len = a % 30 === 0 ? 11 : 5;
    const x1 = (cx + Math.cos(rad) * (rDial - len)).toFixed(1), y1 = (cy + Math.sin(rad) * (rDial - len)).toFixed(1);
    const x2 = (cx + Math.cos(rad) * (rDial + len)).toFixed(1), y2 = (cy + Math.sin(rad) * (rDial + len)).toFixed(1);
    parts.push(`<line class="dial-tick${a % 30 === 0 ? " maj" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  for (let x = 200; x < w; x += 200) {
    for (let y = 200; y < h; y += 200) {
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

/** Построить `<defs>` и фоновые слои (небула, звёзды, сетка, астролябия, маска границ сектора). */
export function buildMapBackdrop(cw, ch, k, visSectors) {
  const bgPad = Math.max(3000, Math.round(Math.max(cw, ch) * 1.5));
  const imgPadX = Math.round(cw * 0.21), imgPadY = Math.round(ch * 0.216);

  const starDefs = Object.entries(STAR_COLOR).map(([cls, c]) => `
    <radialGradient id="sxH-${cls}"><stop offset="0" stop-color="#fffdf4" stop-opacity=".86"/><stop offset=".24" stop-color="${c}" stop-opacity=".64"/><stop offset=".56" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxC-${cls}"><stop offset="0" stop-color="#fffef8"/><stop offset=".38" stop-color="${c}"/><stop offset=".78" stop-color="${c}" stop-opacity=".86"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("");
  const defs = `<defs>
    <clipPath id="sxFrameClip"><rect x="0" y="0" width="${cw}" height="${ch}"/></clipPath>
    <radialGradient id="sxVig" cx="50%" cy="50%" r="72%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></radialGradient>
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
  const bg = `<rect class="sx-bg" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
    <image class="sx-bgimg" href="${SECTOR_BG}" x="${-imgPadX}" y="${-imgPadY}" width="${cw + imgPadX * 2}" height="${ch + imgPadY * 2}" preserveAspectRatio="xMidYMid slice"/>
    <rect class="sx-void-tint" x="${-imgPadX}" y="${-imgPadY}" width="${cw + imgPadX * 2}" height="${ch + imgPadY * 2}"/>
    <g class="sx-starfield">${starfieldSvg(cw, ch)}</g>
    <g class="sx-grid">${grid}</g>
    <g class="sx-astrolabe" clip-path="url(#sxFrameClip)">${astrolabeSvg(cw, ch)}</g>
    <rect class="sx-frame" x="0" y="0" width="${cw}" height="${ch}"/>
    <g class="sx-gridlbl" style="font-size:${10.5 * k}px">${gl.join("")}</g>
    ${visSectors.length ? `<path class="sx-outside" fill-rule="evenodd" d="M${-bgPad} ${-bgPad}H${cw + bgPad}V${ch + bgPad}H${-bgPad}Z ${outsideHoles}"/>` : ""}`;
  return defs + bg;
}
