// module/apps/sector/map-svg.mjs
// Рендер SVG-карты сектора (зоны, субсекторы, маршруты, звёзды, подписи, корабли, черновик редактора).

import { fleetList } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  STAR_COLOR, ZONE_KINDS, ROUTE_KINDS,
  D, RT, CB, editing, findShape, atlasRaw, atlasSize, fitViewRect, mergedProtectorateAtlas, isGmView
} from "./state-storage.mjs";
import { ptsAttr, dist, inPoly, smoothPath, placeArea, bbox, hashStr } from "./geometry.mjs";
import { computeArcLabelGeometry } from "./overlay2d/primitives.mjs";
import { getProtEng } from "./protectorate-tab.mjs";
import {
  STAR_SCALE, STAR_BRIGHT, ZONE_ART, WARPSTORM_VARIANTS, NEBULA_VARIANTS, XENOS_VARIANTS, TERRITORY_VARIANTS, ROLE_ART, MAP_ART, SILENCE_REACH_BG,
  svgScale, routeCurve, warpRoutePaths, sampleRouteBoxes, astrolabeAvoidBoxes, buildMapBackdrop, applyMapParallax
} from "./map-backdrop.mjs";

// Метаданные живописных картографических медальонов специализации систем (role-*.webp)
const ROLE_META = {
  forge:    { color: "#df6848", title: "Мир-кузница / Механикус" },
  hive:     { color: "#efd082", title: "Мир-улей" },
  fortress: { color: "#9ec2e6", title: "Мир-крепость / Флот" },
  shrine:   { color: "#f6df98", title: "Кардинальский мир / Собор" },
  agri:     { color: "#88cf88", title: "Агримир" },
  beacon:   { color: "#8ad4ff", title: "Маяк Навигаторов" },
  shipyard: { color: "#dbb872", title: "Верфь / Вольный порт" },
  pirate:   { color: "#e08448", title: "Пиратская гавань / Рейдеры" },
  xenos:    { color: "#7ad47a", title: "Присутствие ксеносов" },
  chaos:    { color: "#e04854", title: "Очаг Скверны (ГМ)" }
};

function roleBadgeSvg(role, cx, cy, k) {
  const m = ROLE_META[role];
  const art = ROLE_ART[role];
  if (!m || !art) return "";
  const sz = 18.5 * k;
  const half = sz / 2;
  return `<g class="sx-role-badge role-${role}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" style="--rc:${m.color}">
    <title>${esc(m.title)}</title>
    <circle class="rb-well" r="${(half * 0.88).toFixed(2)}"/>
    <image class="rb-art" href="${art}" x="${(-half).toFixed(2)}" y="${(-half).toFixed(2)}" width="${sz.toFixed(2)}" height="${sz.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>
  </g>`;
}

/** Благородная астрографическая разметка ключевой/столичной звезды: дифракционные лучи, открытые дуги, ромбы и орбитальные точки. */
function keyAstroCueSvg(x, y, rad, k = 1) {
  const arcs = [];
  for (const deg of [45, 135, 225, 315]) {
    const a1 = (deg - 24) * Math.PI / 180;
    const a2 = (deg + 24) * Math.PI / 180;
    const x1 = (x + Math.cos(a1) * rad).toFixed(1), y1 = (y + Math.sin(a1) * rad).toFixed(1);
    const x2 = (x + Math.cos(a2) * rad).toFixed(1), y2 = (y + Math.sin(a2) * rad).toFixed(1);
    arcs.push(`M${x1} ${y1}A${rad.toFixed(1)} ${rad.toFixed(1)} 0 0 1 ${x2} ${y2}`);
  }
  const pips = [];
  const pR = rad * 1.04, ds = 2.1 * k;
  for (const deg of [0, 90, 180, 270]) {
    const a = deg * Math.PI / 180;
    const px = x + Math.cos(a) * pR, py = y + Math.sin(a) * pR;
    pips.push(`M${px.toFixed(1)} ${(py - ds).toFixed(1)}L${(px + ds).toFixed(1)} ${py.toFixed(1)}L${px.toFixed(1)} ${(py + ds).toFixed(1)}L${(px - ds).toFixed(1)} ${py.toFixed(1)}Z`);
  }
  const spH = rad * 1.72, spV = rad * 1.48;
  const spikes = `M${(x - spH).toFixed(1)} ${y.toFixed(1)}H${(x + spH).toFixed(1)}M${x.toFixed(1)} ${(y - spV).toFixed(1)}V${(y + spV).toFixed(1)}`;
  const rIn = rad * 0.72;
  const sat1x = (Math.cos(0.68) * rIn).toFixed(1), sat1y = (Math.sin(0.68) * rIn).toFixed(1);
  const sat2x = (Math.cos(3.82) * rIn).toFixed(1), sat2y = (Math.sin(3.82) * rIn).toFixed(1);
  return `<path class="sx-key-spikes" d="${spikes}"/>
    <circle class="sx-key-inner" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rIn.toFixed(1)}"/>
    <path class="sx-key-arc" d="${arcs.join("")}"/>
    <path class="sx-key-pip" d="${pips.join("")}"/>
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="sx-key-orbit">
      <circle class="sx-key-sat" cx="${sat1x}" cy="${sat1y}" r="${(1.5 * k).toFixed(2)}"/>
      <circle class="sx-key-sat" cx="${sat2x}" cy="${sat2y}" r="${(1.15 * k).toFixed(2)}"/>
    </g></g>`;
}

/** Багрово-латунный карантинный обод потерянной системы (указ Экстерминатуса). */
function lostSealCueSvg(x, y, rad) {
  const arcs = [];
  for (const deg of [45, 135, 225, 315]) {
    const a1 = (deg - 28) * Math.PI / 180;
    const a2 = (deg + 28) * Math.PI / 180;
    const x1 = (x + Math.cos(a1) * rad).toFixed(1), y1 = (y + Math.sin(a1) * rad).toFixed(1);
    const x2 = (x + Math.cos(a2) * rad).toFixed(1), y2 = (y + Math.sin(a2) * rad).toFixed(1);
    arcs.push(`M${x1} ${y1}A${rad.toFixed(1)} ${rad.toFixed(1)} 0 0 1 ${x2} ${y2}`);
  }
  return `<path class="sx-lost-ring" d="${arcs.join("")}"/>`;
}

/** Чёткие невесомые уголки выделения выбранной системы (без массивной металлической рамки). */
function selBracketsSvg(x, y, rad, arm) {
  const x0 = x - rad, x1 = x + rad, y0 = y - rad, y1 = y + rad;
  const d = `M${(x0 + arm).toFixed(1)} ${y0.toFixed(1)}H${x0.toFixed(1)}V${(y0 + arm).toFixed(1)}`
    + `M${(x1 - arm).toFixed(1)} ${y0.toFixed(1)}H${x1.toFixed(1)}V${(y0 + arm).toFixed(1)}`
    + `M${x1.toFixed(1)} ${(y1 - arm).toFixed(1)}V${y1.toFixed(1)}H${(x1 - arm).toFixed(1)}`
    + `M${(x0 + arm).toFixed(1)} ${y1.toFixed(1)}H${x0.toFixed(1)}V${(y1 - arm).toFixed(1)}`;
  return `<path class="sx-sel-reticle" d="${d}"/>`;
}

const RAIDER_RE = /ноч|полумрак|хаос|рейдер|корсар|пират|пожират|кров|чум|варп|ерет|night|chaos|raider|corsair/i;
function shipArtFor(f) {
  if (f.rel === "enemy") return MAP_ART.shipRaider;
  const meta = `${f.name || ""} ${f.actor?.system?.shipClass || ""} ${f.actor?.system?.faction || ""}`;
  if (RAIDER_RE.test(meta)) return MAP_ART.shipRaider;
  const cls = typeof document !== "undefined" ? document.documentElement?.classList : null;
  if (f.rel === "player" && cls && (cls.contains("wh-theme-night") || cls.contains("wh-theme-chaos"))) {
    return MAP_ART.shipRaider;
  }
  return MAP_ART.shipImperial;
}

const SHIP_CANDS = [
  [-95, "above"], [-135, "left"], [-45, "right"], [-155, "left"], [-25, "right"],
  [135, "left"], [45, "right"], [160, "left"], [20, "right"], [90, "right"], [-90, "right"], [-90, "left"]
];

export function renderMap(el, ctx) {
  const { A, systems, nodes } = ctx;
  const svg = el.querySelector(".sx-map");
  const v = D.view;
  RT.lastRenderW = v.w;
  svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
  const baseView = fitViewRect(A);
  const k = svgScale(svg, baseView);
  RT.lastSvgK = k;
  svg.style.setProperty("--k", k);
  const isGM = isGmView(), ed = editing();
  const sel = D.sel || {};
  const isSel = (kd, id) => sel.kind === kd && sel.id === id;
  const vis = s => isGM || !s.gmOnly;
  const fs = 13.4 * k;

  const { w: cw, h: ch } = atlasSize(A);
  const visSectors = A.sectors.filter(vis);
  const visSubs = A.subsectors.filter(vis);
  const isSilenceReach = Boolean(A.sectors?.some(sc => sc.name === "Предел Безмолвия") || ctx.sectorName === "Предел Безмолвия");
  const backdrop = buildMapBackdrop(cw, ch, k, visSectors, visSubs, isSilenceReach ? { bgImg: SILENCE_REACH_BG, exactFit: true } : {});
  const placed = systems.filter(s => s.pos);
  const keySysIds = new Set(placed.filter(s => s.key || s.capital).map(s => s.id));
  const xenosAnchor = new Map();

  const zoneArea = z => {
    const b = bbox(z.poly);
    return Math.max(1, (b.x2 - b.x) * (b.y2 - b.y));
  };
  const visZones = A.zones.filter(vis).slice().sort((a, b) => zoneArea(b) - zoneArea(a));
  const zones = visZones.map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const b = bbox(z.poly);
    const bw = Math.max(80, b.x2 - b.x), bh = Math.max(80, b.y2 - b.y);
    let cx = (b.x + b.x2) / 2, cy = (b.y + b.y2) / 2;
    const d = smoothPath(z.poly);
    const zDens = Number.isFinite(Number(z.density)) ? Math.max(0.15, Math.min(2.2, Number(z.density))) : 1.0;
    const artOp = Math.max(0.18, Math.min(1, 0.16 + zDens * 0.72)).toFixed(2);

    if (z.kind === "xenos") {
      const xArt = XENOS_VARIANTS[z.variant]?.art || XENOS_VARIANTS.ordo.art;
      const side = Math.max(84, Math.min(bw, bh) * 0.72);
      const mistW = Math.max(bw * 1.48, bh * 1.48);
      const mistH = Math.max(bh * 1.48, bw * 1.25);
      const mRot = (hashStr(z.id) % 35) - 17;
      xenosAnchor.set(z.id, { cx, cy, r: side * 0.50 });
      return `<g class="sx-zone z-xenos ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${z.color || kd.color}">
        <image class="zone-art xenos-mist" opacity="${artOp}" href="${ZONE_ART.xenos}" x="${(cx - mistW / 2).toFixed(1)}" y="${(cy - mistH / 2).toFixed(1)}" width="${mistW.toFixed(1)}" height="${mistH.toFixed(1)}" preserveAspectRatio="xMidYMid meet" transform="rotate(${mRot} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>
        <image class="zone-art xenos-emblem" href="${xArt}" x="${(cx - side / 2).toFixed(1)}" y="${(cy - side / 2).toFixed(1)}" width="${side.toFixed(1)}" height="${side.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>
        <path class="body" d="${d}"/></g>`;
    }

    if (z.kind === "void") {
      // Широкая бархатная тёмная туманность-провал (Барнард-68): звёзды и пыль плавно гаснут в тишину + тонкая картографическая межа
      const vw = Math.max(bw * 1.92, bh * 1.84);
      const vh = Math.max(bh * 1.84, bw * 1.28);
      const vRot = (hashStr(z.name || z.id) % 19) - 9;
      return `<g class="sx-zone z-void ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${z.color || kd.color}">
        <image class="zone-art void-art" opacity="${artOp}" href="${ZONE_ART.void}" x="${(cx - vw / 2).toFixed(1)}" y="${(cy - vh / 2).toFixed(1)}" width="${vw.toFixed(1)}" height="${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet" transform="rotate(${vRot} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>
        <path class="void-cordon" d="${d}"/>
        <path class="body" d="${d}"/></g>`;
    }

    if (z.kind === "territory") {
      const zCol = z.color || kd.color;
      const tArt = (z.variant && z.variant !== "none") ? TERRITORY_VARIANTS[z.variant]?.art : "";
      const fillOp = Math.max(0.025, Math.min(0.28, 0.068 * zDens)).toFixed(3);
      const borderOp = Math.max(0.35, Math.min(0.95, 0.48 + zDens * 0.34)).toFixed(2);
      let emblemSvg = "";
      if (tArt) {
        const side = Math.max(64, Math.min(bw, bh) * 0.52);
        xenosAnchor.set(z.id, { cx, cy, r: side * 0.48, kind: "territory", color: zCol, owner: String(z.owner || "").trim() });
        emblemSvg = `<image class="zone-art territory-emblem" href="${tArt}" x="${(cx - side / 2).toFixed(1)}" y="${(cy - side / 2).toFixed(1)}" width="${side.toFixed(1)}" height="${side.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`;
      }
      return `<g class="sx-zone z-territory ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${zCol};--tf-op:${fillOp};--tb-op:${borderOp}">
        <path class="territory-fill" d="${d}"/>
        <path class="territory-glow" d="${d}"/>
        <path class="territory-border" d="${d}"/>
        ${emblemSvg}
        <path class="body" d="${d}"/></g>`;
    }

    if (z.kind === "hazard") {
      return `<g class="sx-zone z-hazard ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
        <path class="hazard-wash" d="${d}" fill="url(#sxHazardWash)"/>
        <path class="hazard-glow" d="${d}"/>
        <path class="hazard-cordon" d="${d}"/>
        <path class="body" d="${d}"/></g>`;
    }

    const pickWarpstormArt = () => {
      const nm = String(z.name || "").toLowerCase();
      if (/разлом|цикатрикс|rift|cicatrix|пелена/.test(nm)) return WARPSTORM_VARIANTS[0];
      if (/шрам|сомниум|scar|somnium|вихр|буря/.test(nm)) return WARPSTORM_VARIANTS[1];
      return WARPSTORM_VARIANTS[hashStr(z.name || z.id) % WARPSTORM_VARIANTS.length];
    };
    const art = z.kind === "nebula"
      ? (NEBULA_VARIANTS[z.variant]?.art || ZONE_ART.nebula)
      : z.kind === "warpstorm"
        ? pickWarpstormArt()
        : (ZONE_ART[z.kind] || ZONE_ART.hazard);
    let aw, ah, rot = 0;
    const stormScale = (z.kind === "warpstorm" || z.kind === "chaos") ? 1.48 : 1.46;
    if (bh > bw * 1.16) {
      aw = bh * stormScale;
      ah = Math.max(bw * (stormScale + 0.08), aw * 0.72);
      rot = 78 + ((hashStr(z.id) % 21) - 10);
    } else {
      aw = Math.max(bw * stormScale, bh * (stormScale + 0.08));
      ah = Math.max(bh * stormScale, aw * 0.72);
      rot = (hashStr(z.id) % 25) - 12;
    }
    const tr = rot ? ` transform="rotate(${rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : "";
    return `<g class="sx-zone z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${z.color || kd.color}">
      <image class="zone-art" opacity="${artOp}" href="${art}" x="${(cx - aw / 2).toFixed(1)}" y="${(cy - ah / 2).toFixed(1)}" width="${aw.toFixed(1)}" height="${ah.toFixed(1)}" preserveAspectRatio="xMidYMid meet"${tr}/>
      <path class="body" d="${d}"/></g>`;
  }).join("");

  const subs = visSubs.map((s, idx) => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sub ${isSel("subsector", s.id) ? "sel" : ""} ${s.gmOnly ? "gmonly" : ""}" data-k="subsector" data-id="${s.id}" style="--c:${s.color || "#9c8a5a"}">
      <path class="wash" d="${d}" fill="url(#sxSubG-${idx})"/><path class="fill" d="${d}"/><path class="edge" d="${d}"/></g>`;
  }).join("");

  const sectors = visSectors.map(s => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sector ${isSel("sector", s.id) ? "sel" : ""}" data-k="sector" data-id="${s.id}">
      <path class="sec-outline" d="${d}"/></g>`;
  }).join("");

  const protEng = getProtEng();
  const protSnap = protEng && (D.overlay === "protectorate" || D.overlay === "threats") ? protEng.getLiveProtectorate(mergedProtectorateAtlas()) : null;
  const corridors = protSnap?.supply?.corridorRouteIds || null;
  const supBySys = protSnap?.supply?.bySystem || null;
  const crisisSys = new Set((protSnap?.state?.crises || []).map(c => c.sysId).filter(Boolean));
  const ov = D.overlay || "normal";

  const allPos = placed.map(s => s.pos);
  const routeByPair = new Map();
  const routeAvoidBoxes = [];
  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && vis(r)).map(r => {
    const a = nodes[r.a].pos, b = nodes[r.b].pos;
    const kind = r.kind || "stable";
    const kd = ROUTE_KINDS[kind] || ROUTE_KINDS.stable;
    const isCorr = ov === "protectorate" && corridors?.has(r.id);
    const dimR = ov === "protectorate" && !isCorr;
    const isTrunk = kind === "stable" && (keySysIds.has(r.a) || keySysIds.has(r.b));
    const stream = warpRoutePaths(a, b, r.id, isCorr ? "stable" : kind, allPos);
    routeByPair.set(`${r.a}|${r.b}`, { a, b, cx: stream.cx, cy: stream.cy, d: stream.d });
    routeByPair.set(`${r.b}|${r.a}`, { a: b, b: a, cx: stream.cx, cy: stream.cy, d: `M${b[0].toFixed(1)} ${b[1].toFixed(1)} Q${stream.cx.toFixed(1)} ${stream.cy.toFixed(1)} ${a[0].toFixed(1)} ${a[1].toFixed(1)}` });
    for (const rb of sampleRouteBoxes(a, b, stream.cx, stream.cy, k)) routeAvoidBoxes.push(rb);
    const mainD = isCorr ? stream.d : stream.main;
    const fray1 = stream.fray1 ? `<path class="fray fray-1" d="${stream.fray1}" fill="none"/>` : "";
    const spurs = stream.spurs ? `<path class="spurs" d="${stream.spurs}" fill="none"/>` : "";
    const ph = -(hashStr(r.id) % 140) / 10;
    return `<g class="sx-route r-${kind} ${isTrunk ? "is-trunk" : ""} ${isSel("route", r.id) ? "sel" : ""} ${isCorr ? "corridor" : ""} ${dimR ? "dim" : ""} ${r.gmOnly ? "gmonly" : ""}" data-k="route" data-id="${r.id}" style="--c:${kd.color};--ph:${ph.toFixed(1)}s">
      <path class="hit" d="${stream.d}" fill="none"/>
      <path class="glow" d="${mainD}" fill="none"/>
      ${fray1}${spurs}
      <path class="ln" d="${mainD}" fill="none"/>
      <path class="stream" d="${mainD}" fill="none"/></g>`;
  }).join("");

  const R = 6.35 * k;
  const resOverlaySvg = [];
  const dimById = {};
  const customStarDefs = [];
  const customStarGradByHex = new Map();
  const ensureCustomGrad = hex => {
    const clean = /^#[0-9a-f]{6}$/i.test(String(hex || "")) ? String(hex).toLowerCase() : "";
    if (!clean) return "";
    let tag = customStarGradByHex.get(clean);
    if (!tag) {
      tag = `cust-${customStarGradByHex.size}`;
      customStarGradByHex.set(clean, tag);
      customStarDefs.push(
        `<radialGradient id="sxH-${tag}"><stop offset="0" stop-color="#fffdf4" stop-opacity=".94"/><stop offset=".22" stop-color="${clean}" stop-opacity=".72"/><stop offset=".54" stop-color="${clean}" stop-opacity=".26"/><stop offset="1" stop-color="${clean}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="sxC-${tag}"><stop offset="0" stop-color="#fffef8"/><stop offset=".38" stop-color="${clean}"/><stop offset=".78" stop-color="${clean}" stop-opacity=".86"/><stop offset="1" stop-color="${clean}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="sxBh-${tag}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000002" stop-opacity=".95"/><stop offset=".28" stop-color="#120708" stop-opacity=".82"/><stop offset=".44" stop-color="${clean}" stop-opacity=".72"/><stop offset=".62" stop-color="${clean}" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`
      );
    }
    return tag;
  };
  const sysSvg = placed.map(s => {
    const [x, y] = s.pos;
    const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
    const sCol = s.starColor || STAR_COLOR[cls];
    const custTag = s.starColor ? ensureCustomGrad(s.starColor) : "";
    const gradKey = custTag || cls;
    const isKey = !!(s.key || s.capital);
    const sizeScale = Number(s.starSectorScale) > 0 ? Number(s.starSectorScale) : (STAR_SCALE[cls] || 1);
    const r = R * sizeScale * (isKey ? 1.24 : 1);
    const hit = D.search && s.name.toLowerCase().includes(D.search.toLowerCase());
    const selNow = isSel("system", s.id);
    const hasCrisis = crisisSys.has(s.id);
    const sup = supBySys?.[s.id];
    const isThreat = hasCrisis || (isGM && s.chaos) || s.features.includes("pirateDen") || s.features.includes("warpTurbulence") || s.features.includes("illOmened");
    const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const dimOv = (ov === "protectorate" && !s.prot) || (ov === "threats" && !isThreat) || (ov === "resources" && resTot <= 0);
    dimById[s.id] = dimOv;
    const parts = [`<circle class="hitc" cx="${x}" cy="${y}" r="${Math.max(R * 3.4, r * 3.1)}"/>`];
    if (!s.lost) {
      if (cls === "blackHole") {
        // Чистая векторная чёрная дыра (с поддержкой кастомного цвета диска и размера 1–10)
        const bhCoreR = r * 1.48;
        const bhRingStroke = custTag ? ` stroke="${sCol}"` : "";
        parts.push(`<circle class="halo bh-lens" cx="${x}" cy="${y}" r="${(r * 6.0).toFixed(1)}" fill="url(#${custTag ? `sxBh-${custTag}` : "sxBhLens"})"/>`);
        parts.push(`<ellipse class="sx-bh-ring bh-ring-outer" cx="${x}" cy="${y}" rx="${(r * 4.25).toFixed(1)}" ry="${(r * 1.38).toFixed(1)}"${bhRingStroke} transform="rotate(-16 ${x} ${y})"/>`);
        parts.push(`<circle class="bh-photon" cx="${x}" cy="${y}" r="${(bhCoreR * 1.24).toFixed(1)}"${bhRingStroke}/>`);
        parts.push(`<circle class="bh-core" cx="${x}" cy="${y}" r="${bhCoreR.toFixed(1)}"/>`);
        parts.push(`<ellipse class="sx-bh-ring" cx="${x}" cy="${y}" rx="${(r * 3.85).toFixed(1)}" ry="${(r * 1.12).toFixed(1)}"${bhRingStroke} transform="rotate(-16 ${x} ${y})"/>`);
      } else if (cls === "whiteHole") {
        const whCoreR = r * 1.56;
        const whStroke = custTag ? sCol : "#b8f0ff";
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${(r * 6.8).toFixed(1)}" fill="url(#sxH-${gradKey})"/>`);
        parts.push(`<circle class="sx-wh-wave" cx="${x}" cy="${y}" r="${(r * 3.3).toFixed(1)}" fill="none" stroke="${whStroke}" stroke-opacity=".62" stroke-width="1.2" stroke-dasharray="6 4"/>`);
        parts.push(`<circle class="sx-wh-wave" cx="${x}" cy="${y}" r="${(r * 2.2).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity=".8" stroke-width="1.4"/>`);
        parts.push(`<circle class="star-core" cx="${x}" cy="${y}" r="${whCoreR.toFixed(1)}" fill="#ffffff"/>`);
      } else if (cls === "redHole") {
        const rhCoreR = r * 1.52;
        const rhCol = custTag ? sCol : "#ff384e";
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${(r * 6.4).toFixed(1)}" fill="url(#sxH-${gradKey})"/>`);
        parts.push(`<ellipse cx="${x}" cy="${y}" rx="${(r * 4.4).toFixed(1)}" ry="${(r * 1.45).toFixed(1)}" fill="none" stroke="${rhCol}" stroke-opacity=".88" stroke-width="1.8" transform="rotate(-20 ${x} ${y})"/>`);
        parts.push(`<circle cx="${x}" cy="${y}" r="${(rhCoreR * 1.28).toFixed(1)}" fill="none" stroke="${rhCol}" stroke-width="1.8" stroke-dasharray="4 2"/>`);
        parts.push(`<circle cx="${x}" cy="${y}" r="${rhCoreR.toFixed(1)}" fill="#160208" stroke="${rhCol}" stroke-width="1.4"/>`);
      } else if (cls === "darkStar") {
        const dsR = r * 1.38;
        const dsCol = custTag ? sCol : "#c8d4ff";
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${(r * 5.0).toFixed(1)}" fill="url(#sxH-${gradKey})"/>`);
        parts.push(`<circle cx="${x}" cy="${y}" r="${(dsR * 1.24).toFixed(1)}" fill="none" stroke="${dsCol}" stroke-opacity=".85" stroke-width="1.4"/>`);
        parts.push(`<circle cx="${x}" cy="${y}" r="${dsR.toFixed(1)}" fill="#070812" stroke="${sCol}" stroke-width="1.2"/>`);
      } else {
        // Чёткие векторные светила без 24-кадровых WebP-декодеров: 60 FPS, 0 «гипноденса» и пропаданий
        const isExotic = ["pulsar", "neutronStar", "protostar", "magnetar", "prismaticStar", "wolfRayet", "greenStar", "violetStar"].includes(cls);
        const sr = r * (isExotic ? 1.56 : STAR_BRIGHT.has(cls) ? 1.48 : 1.34) * (isKey ? 1.10 : 1);
        const haloR = r * (isKey ? 6.4 : STAR_BRIGHT.has(cls) ? 5.6 : 4.5);
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${haloR.toFixed(1)}" fill="url(#sxH-${gradKey})"/>`);
        if (cls === "pulsar" || cls === "neutronStar" || cls === "magnetar") {
          const jLen = r * 3.8;
          parts.push(`<line class="sx-pulsar-jet" x1="${(x - jLen * 0.62).toFixed(1)}" y1="${(y - jLen * 0.78).toFixed(1)}" x2="${(x + jLen * 0.62).toFixed(1)}" y2="${(y + jLen * 0.78).toFixed(1)}"${custTag ? ` stroke="${sCol}"` : ""}/>`);
        }
        if (cls === "wolfRayet" || cls === "prismaticStar") {
          parts.push(`<circle cx="${x}" cy="${y}" r="${(sr * 1.68).toFixed(1)}" fill="none" stroke="${sCol}" stroke-opacity=".62" stroke-width="1.2" stroke-dasharray="5 3"/>`);
        }
        parts.push(`<circle class="star-core" cx="${x}" cy="${y}" r="${sr.toFixed(1)}" fill="url(#sxC-${gradKey})"/>`);
        parts.push(`<circle class="star-hot" cx="${x}" cy="${y}" r="${(sr * 0.48).toFixed(1)}"/>`);
        if (s.nStars > 1) {
          const meta2 = s.starsMeta?.[1];
          const c2 = STAR_COLOR[meta2?.starClass || s.starClasses[1]] ? (meta2?.starClass || s.starClasses[1]) : cls;
          const g2Key = (meta2?.starColor ? ensureCustomGrad(meta2.starColor) : "") || c2;
          const x2 = x + r * 2.15, y2 = y - r * 1.55, sr2 = r * 0.84;
          parts.push(`<line class="sx-star-link" x1="${x}" y1="${y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`);
          parts.push(`<circle class="halo halo-2" cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${(sr2 * 3.1).toFixed(1)}" fill="url(#sxH-${g2Key})"/>`);
          parts.push(`<circle class="star-core star-core-2" cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${sr2.toFixed(1)}" fill="url(#sxC-${g2Key})"/>`);
          parts.push(`<circle class="star-hot" cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${(sr2 * 0.45).toFixed(1)}"/>`);
        }
      }
    } else {
      const lr = r * 2.75;
      parts.push(`<circle class="halo lost-halo" cx="${x}" cy="${y}" r="${(r * 4.6).toFixed(1)}" fill="url(#sxLostHalo)"/>`);
      parts.push(lostSealCueSvg(x, y, r * 3.1));
      parts.push(`<image class="lost-art" href="${MAP_ART.lostSeal}" x="${(x - lr).toFixed(1)}" y="${(y - lr).toFixed(1)}" width="${(lr * 2).toFixed(1)}" height="${(lr * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`);
    }
    if (isKey) {
      parts.push(keyAstroCueSvg(x, y, r * 2.85, k));
    }
    if (s.prot) {
      const pr = r * (isKey ? 3.42 : 2.72);
      parts.push(`<circle class="sx-prot-arc" cx="${x}" cy="${y}" r="${pr.toFixed(1)}"/>`);
    }
    if (ov === "protectorate" && s.prot && sup) {
      parts.push(`<circle class="sup-ring ${sup.connected ? "" : "iso"}" cx="${x}" cy="${y}" r="${r * 3.8}" style="--sc:${sup.color}"/>`);
    }
    if (hasCrisis) parts.push(`<circle class="cr-ring" cx="${x}" cy="${y}" r="${r * 4.1}"/>`);
    if (ov === "resources" && resTot > 0) {
      resOverlaySvg.push(`<text class="sx-res-tag" x="${x}" y="${y - r * 2.9}" style="font-size:${10 * k}px">◆${resTot}</text>`);
    }
    if (isGM && s.chaos) parts.push(`<circle class="cring" cx="${x}" cy="${y}" r="${r * 2.75}"/>`);
    if (!s.discovered && isGM) parts.push(`<circle class="hring" cx="${x}" cy="${y}" r="${r * 3.15}"/>`);
    // Живописный медальон специализации системы всегда поверх колец (cring / hring / sup-ring), в чёткой круглой оправе
    if (!s.lost && s.role && (isGM || s.role !== "chaos") && ROLE_META[s.role]) {
      const badgeDist = isKey ? r * 2.85 : r * 2.52;
      parts.push(roleBadgeSvg(s.role, x + badgeDist * 0.92, y + badgeDist * 0.62, k));
    }
    if (selNow) {
      parts.push(selBracketsSvg(x, y, Math.max(R * 3.6, r * 3.15), R * 1.12));
    }
    return `<g class="sx-sys ${selNow ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.prot ? "prot" : ""} ${hit ? "hit" : ""} ${s.lost ? "lost" : ""} ${isKey ? "key" : ""} ${dimOv ? "dim-ov" : ""}" data-k="system" data-id="${s.id}" style="--c:${sCol}">${parts.join("")}</g>`;
  }).join("");

  const boxes = [];
  const boxAreaHit = b => {
    let area = 0;
    for (const o of boxes) {
      const ox = Math.min(b[2], o[2]) - Math.max(b[0], o[0]);
      const oy = Math.min(b[3], o[3]) - Math.max(b[1], o[1]);
      if (ox > 0 && oy > 0) area += ox * oy;
    }
    return area;
  };
  const overl = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);

  for (const s of placed) {
    const p = s.pos, padR = (s.key || s.capital) ? R * 3.0 : R * 2.35;
    boxes.push([p[0] - padR, p[1] - padR, p[0] + padR, p[1] + padR]);
  }
  for (const l of A.labels.filter(vis)) {
    const F = (l.size || 20) * Math.max(1, k * 0.78), w = l.text.length * F * 0.74;
    boxes.push([l.x - w / 2, l.y - F, l.x + w / 2, l.y + F * 0.35]);
  }

  const prio = s => (isSel("system", s.id) ? 1000 : 0) + (s.key || s.capital ? 100 : 0) + (s.prot ? 50 : 0) + (s.habitable || 0);
  const order = [...placed].sort((a, b) => prio(b) - prio(a));
  const labelSvg = [];
  for (const s of order) {
    const big = s.key || s.capital;
    const f = big ? fs * 1.14 : fs;
    const text = big ? `✦ ${s.name}` : s.name;
    const [x, y] = s.pos, w = text.length * f * 0.6 + f * 0.35, h = f * 1.18;
    const gap = big ? R * 3.75 : s.lost ? R * 3.15 : R * 2.6;
    const pad = 2.5 * k;
    const cands = [
      [x - w / 2, y + gap, "middle", x, y + gap + f * 0.86],
      [x - w / 2, y - gap - h, "middle", x, y - gap - f * 0.26],
      [x + gap, y - h / 2, "start", x + gap, y + f * 0.35],
      [x - gap - w, y - h / 2, "end", x - gap, y + f * 0.35],
      [x + gap * 0.75, y + gap * 0.85, "start", x + gap * 0.75, y + gap * 0.85 + f * 0.82],
      [x - gap * 0.75 - w, y + gap * 0.85, "end", x - gap * 0.75, y + gap * 0.85 + f * 0.82],
      [x + gap * 0.75, y - gap * 0.85 - h, "start", x + gap * 0.75, y - gap * 0.85 - f * 0.26],
      [x - gap * 0.75 - w, y - gap * 0.85 - h, "end", x - gap * 0.75, y - gap * 0.85 - f * 0.26]
    ];
    let placedL = null, bestC = cands[0], bestPen = Infinity;
    for (const c of cands) {
      const b = [c[0], c[1], c[0] + w, c[1] + h];
      if (!overl(b)) { placedL = c; boxes.push([b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]); break; }
      const pen = boxAreaHit(b);
      if (pen < bestPen) { bestPen = pen; bestC = c; }
    }
    const c = placedL || bestC;
    if (!placedL) boxes.push([c[0] - pad, c[1] - pad, c[0] + w + pad, c[1] + h + pad]);
    labelSvg.push(`<text class="sx-sys-name ${placedL ? "" : "crowd"} ${isSel("system", s.id) ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.lost ? "lost" : ""} ${big ? "key" : ""} ${dimById[s.id] ? "dim-ov" : ""}" data-for="${s.id}" data-k="system" data-id="${s.id}" x="${c[3]}" y="${c[4]}" text-anchor="${c[2]}" style="font-size:${f}px">${esc(text)}</text>`);
  }

  const fleet = fleetList(A).filter(f => f.sys && nodes[f.sys]);
  const perSys = {};
  let jump = A.jump && Math.abs(Date.now() - (A.jump.at || 0)) < 45000 ? A.jump : null;
  if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
  const jPts = jump ? (jump.path || []).map(id => nodes[id]?.pos).filter(Boolean) : [];
  const jDur = 0.9 * Math.max(0, jPts.length - 1) + 0.6;
  const jEl = jump ? (performance.now() - RT.jumpSeen.t0) / 1000 : 0;
  if (!jump || jPts.length < 2 || jEl >= jDur) jump = null;

  // Тонкий пунктирный «кильватерный след» последнего варп-прыжка флагмана
  let wakeSvg = "";
  if (A.jump?.path?.length >= 2) {
    const wakeShip = fleet.find(f => f.id === A.jump.ship);
    if (wakeShip && wakeShip.sys === A.jump.path.at(-1)) {
      const segs = [];
      const dots = [];
      for (let i = 0; i < A.jump.path.length - 1; i++) {
        const idA = A.jump.path[i], idB = A.jump.path[i + 1];
        const pa = nodes[idA]?.pos, pb = nodes[idB]?.pos;
        if (!pa || !pb) continue;
        const hitR = routeByPair.get(`${idA}|${idB}`);
        segs.push(hitR ? hitR.d : `M${pa[0].toFixed(1)} ${pa[1].toFixed(1)} L${pb[0].toFixed(1)} ${pb[1].toFixed(1)}`);
        if (i === 0) dots.push(`<circle class="sx-wake-dot" cx="${pa[0].toFixed(1)}" cy="${pa[1].toFixed(1)}" r="${(3.2 * k).toFixed(1)}"/>`);
      }
      if (segs.length) {
        const wd = segs.join(" ");
        wakeSvg = `<g class="sx-wake" style="--c:${wakeShip.color}">
          <path class="sx-wake-glow" d="${wd}" fill="none"/>
          <path class="sx-wake-ln" d="${wd}" fill="none"/>
          ${dots.join("")}</g>`;
      }
    }
  }

  const shipsSvg = fleet.map(f => {
    const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
    const p = nodes[f.sys].pos;
    const isPlayer = f.rel === "player";
    const rr = R * ((isPlayer ? 6.8 : 6.2) + i * 2.0);
    const selS = sel.kind === "ship" && sel.id === f.id;
    const showNm = isPlayer || selS;
    const sFs = (isPlayer ? 10.2 : 9.6) * k;
    const nmW = Math.max(58 * k, f.name.length * sFs * 0.66 + 18 * k);
    const nmH = sFs * 1.72;
    const discR = R * (isPlayer ? 3.85 : 3.25);
    const pad = 4 * k;

    let best = null, bestScore = Infinity;
    for (let idx = 0; idx < SHIP_CANDS.length; idx++) {
      const [deg, dir] = SHIP_CANDS[idx];
      const rad = (deg + i * 24) * Math.PI / 180;
      const sx = p[0] + Math.cos(rad) * rr, sy = p[1] + Math.sin(rad) * rr;
      const discBox = [sx - discR - pad, sy - discR - pad, sx + discR + pad, sy + discR + pad];
      let pillRect;
      if (dir === "left") pillRect = [sx - discR - 6 * k - nmW, sy - nmH / 2, sx - discR - 6 * k, sy + nmH / 2];
      else if (dir === "above") pillRect = [sx - nmW / 2, sy - discR - 6 * k - nmH, sx + nmW / 2, sy - discR - 6 * k];
      else pillRect = [sx + discR + 6 * k, sy - nmH / 2, sx + discR + 6 * k + nmW, sy + nmH / 2];

      let score = boxAreaHit(discBox) * 2 + idx * 0.5;
      if (showNm) {
        const pBox = [pillRect[0] - pad, pillRect[1] - pad, pillRect[2] + pad, pillRect[3] + pad];
        score += boxAreaHit(pBox);
        if (pillRect[0] < 24 || pillRect[2] > cw - 24 || pillRect[1] < 24 || pillRect[3] > ch - 24) score += 1e6;
      }
      if (sx < 28 || sx > cw - 28 || sy < 28 || sy > ch - 28) score += 1e6;
      if (score < bestScore) { bestScore = score; best = { sx, sy, dir, discBox, pillRect }; if (score < 12) break; }
    }

    const { sx, sy, dir, discBox, pillRect } = best;
    boxes.push(discBox);
    if (showNm) boxes.push([pillRect[0] - pad, pillRect[1] - pad, pillRect[2] + pad, pillRect[3] + pad]);

    const pillX = pillRect[0] - sx, pillY = pillRect[1] - sy;
    const barW = 3.4 * k;
    const txtX = dir === "left" ? (pillX + nmW - 8 * k) : dir === "above" ? 0 : (pillX + barW + 7 * k);
    const txtY = pillY + nmH * 0.69;
    const anchor = dir === "left" ? "end" : dir === "above" ? "middle" : "start";

    const shipArt = shipArtFor(f);
    const shipSz = R * (isPlayer ? 8.6 : 7.4);
    const shipHalf = shipSz / 2;
    const auraR = R * (isPlayer ? 4.9 : 3.9);
    const ringR = R * (isPlayer ? 3.8 : 3.2);
    const badge = rot => `${(isPlayer || selS) ? `<circle class="ship-aura" r="${auraR.toFixed(2)}" fill="url(#sxShipAura)"/>` : ""}
      <circle class="ping" r="${(ringR * 1.05).toFixed(2)}"/>
      <circle class="ship-ring" r="${ringR.toFixed(2)}"/>
      <circle class="disc" r="${(R * (isPlayer ? 2.85 : 2.5)).toFixed(2)}"/>
      <image class="ship-art" href="${shipArt}" x="${(-shipHalf).toFixed(1)}" y="${(-shipHalf).toFixed(1)}" width="${shipSz.toFixed(1)}" height="${shipSz.toFixed(1)}" transform="rotate(${rot})" preserveAspectRatio="xMidYMid meet"/>
      <g class="nm-tag"><rect class="nm-bg" x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${nmW.toFixed(1)}" height="${nmH.toFixed(1)}" rx="${(2 * k).toFixed(1)}"/>
      <rect class="nm-bar" x="${(dir === "left" ? pillX + nmW - barW : pillX).toFixed(1)}" y="${(pillY + 1 * k).toFixed(1)}" width="${barW.toFixed(1)}" height="${(nmH - 2 * k).toFixed(1)}" rx="${(1 * k).toFixed(1)}"/>
      <text class="nm" x="${txtX.toFixed(1)}" y="${txtY.toFixed(1)}" text-anchor="${anchor}" style="font-size:${sFs.toFixed(2)}px">${esc(f.name)}</text></g>`;
    const cls = `sx-ship ${selS ? "sel" : ""} ${f.hidden ? "gmonly" : ""} r-${f.rel}`;
    if (jump && jump.ship === f.id) {
      return `<g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}"><circle class="hit" r="${(R * 4.5).toFixed(2)}"/><g>${badge(0)}</g><animateMotion begin="indefinite" dur="${jDur.toFixed(2)}s" fill="freeze" rotate="auto" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .25 1" path="M ${jPts.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L ")}"/></g>`;
    }
    return `<line class="sx-tether" x1="${p[0]}" y1="${p[1]}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" style="--c:${f.color}"/>
      <circle class="sx-tether-dot" cx="${p[0]}" cy="${p[1]}" r="${(2.2 * k).toFixed(1)}" style="--c:${f.color}"/>
      <g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})">
      <circle class="hit" r="${(R * 4.5).toFixed(2)}"/>${badge(-28)}</g>`;
  }).join("");

  // Подписи субсекторов и зон дополнительно обходят варп-маршруты, ореолы ключевых звёзд и градусные метки астролябии
  const keyStarHaloBoxes = placed.filter(s => s.key || s.capital).map(s => {
    const p = s.pos, hr = R * 5.2;
    return [p[0] - hr, p[1] - hr, p[0] + hr, p[1] + hr];
  });
  const areaAvoid = [...boxes, ...keyStarHaloBoxes, ...routeAvoidBoxes, ...astrolabeAvoidBoxes(cw, ch, k)];
  const areaSvg = [];
  const labelArcDefs = [];
  let activeSvgLabelMeta = null;

  /**
   * Рисует подпись (субсектор, зона или пометка) в SVG с поддержкой ручного смещения,
   * изгиба вдоль круговой дуги (`textPath`) и произвольного поворота.
   */
  const renderCustomSvgLabel = ({ kind, id, cls, text, x, y, fsPx, color, curve = 0, angle = 0, trackFactor = 0.76, extraStyle = "", ownerText = "", isPointer = false, locked = false }) => {
    const estW = Math.max(48 * k, String(text || "").length * fsPx * trackFactor + fsPx * 0.5);
    const halfW = estW * 0.5;
    const scaledCurve = (Number(curve) || 0) * k;
    const ang = Number(angle) || 0;
    const tr = `translate(${x.toFixed(1)} ${y.toFixed(1)})${Math.abs(ang) >= 0.2 ? ` rotate(${ang.toFixed(1)})` : ""}`;
    const styleStr = `font-size:${fsPx.toFixed(2)}px;${color ? `--c:${color};` : ""}${extraStyle}`;
    const dataAttrs = `data-k="${kind}" data-id="${id}" data-lk="${kind}" data-label-drag="1" data-lx="${x.toFixed(1)}" data-ly="${y.toFixed(1)}" data-lw="${estW.toFixed(1)}" data-lcurve="${(Number(curve) || 0).toFixed(1)}" data-langle="${ang.toFixed(1)}"`;

    let inner = "";
    if (Math.abs(scaledCurve) >= 2 * k && String(text || "").length >= 3) {
      const absL = Math.min(Math.abs(scaledCurve), halfW * 0.82);
      const Rarc = (halfW * halfW) / (2 * absL) + absL * 0.5;
      const endY = scaledCurve > 0 ? absL : -absL;
      const sweep = scaledCurve > 0 ? 1 : 0;
      const arcId = `sx-larc-${kind}-${String(id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
      labelArcDefs.push(`<path id="${arcId}" d="M${(-halfW).toFixed(1)} ${endY.toFixed(1)} A${Rarc.toFixed(1)} ${Rarc.toFixed(1)} 0 0 ${sweep} ${halfW.toFixed(1)} ${endY.toFixed(1)}" fill="none"/>`);
      inner += `<text class="${cls}" style="${styleStr}" text-anchor="middle" dominant-baseline="central"><textPath href="#${arcId}" startOffset="50%">${esc(text)}</textPath></text>`;
    } else {
      if (isPointer && Math.abs(ang) < 2) {
        const hw = Math.max(46 * k, String(text || "").length * fsPx * 0.38);
        const ry = 6.5 * k, ds = 2.4 * k;
        const colStyle = color ? ` style="--lc:${color}"` : "";
        inner += `<g class="sx-label-deco"${colStyle}>
          <line class="sx-label-rule" x1="${(-hw).toFixed(1)}" y1="${ry.toFixed(1)}" x2="${hw.toFixed(1)}" y2="${ry.toFixed(1)}"/>
          <path class="sx-label-pip" d="M${(-hw).toFixed(1)} ${(ry - ds).toFixed(1)}L${(-hw + ds).toFixed(1)} ${ry.toFixed(1)}L${(-hw).toFixed(1)} ${(ry + ds).toFixed(1)}L${(-hw - ds).toFixed(1)} ${ry.toFixed(1)}ZM${hw.toFixed(1)} ${(ry - ds).toFixed(1)}L${(hw + ds).toFixed(1)} ${ry.toFixed(1)}L${hw.toFixed(1)} ${(ry + ds).toFixed(1)}L${(hw - ds).toFixed(1)} ${ry.toFixed(1)}Z"/>
        </g>`;
      }
      inner += `<text class="${cls}" x="0" y="0" text-anchor="middle" dominant-baseline="central" style="${styleStr}">${esc(text)}</text>`;
    }
    if (ownerText) {
      const oFs = (fsPx * 0.72).toFixed(2);
      inner += `<text class="sx-zone-owner" x="0" y="${(fsPx * 1.05).toFixed(1)}" style="font-size:${oFs}px;${color ? `--c:${color}` : ""}" data-k="${kind}" data-id="${id}">${esc(ownerText)}</text>`;
    }
    const canDrag = ed && D.tool === "select" && isSel(kind, id) && !locked;
    if (canDrag) {
      activeSvgLabelMeta = { kind, id, x, y, w: estW, curve: Number(curve) || 0, angle: ang };
    }
    return `<g class="sx-lbl-wrap${canDrag ? " is-draggable" : ""}${locked ? " is-locked" : ""}" transform="${tr}" ${dataAttrs}>${inner}</g>`;
  };

  const putArea = (cls, name, obj, color, maxFs, minFs, em, data, defaultCurve = 0) => {
    const hasCustomPos = Array.isArray(obj.labelPos) && Number.isFinite(Number(obj.labelPos[0])) && Number.isFinite(Number(obj.labelPos[1]));
    const hasCustomCurve = Number.isFinite(Number(obj.labelCurve));
    const hasCustomAngle = Number.isFinite(Number(obj.labelAngle)) && Math.abs(Number(obj.labelAngle)) >= 0.2;
    const curveVal = hasCustomCurve ? Number(obj.labelCurve) : defaultCurve;
    const angleVal = hasCustomAngle ? Number(obj.labelAngle) : 0;
    if (hasCustomPos || hasCustomCurve || hasCustomAngle || Math.abs(curveVal) >= 2) {
      const lab = hasCustomPos ? null : (placeArea(name, obj.poly, areaAvoid, k, maxFs, minFs, em) || placeArea(name, obj.poly, boxes, k, maxFs, minFs, em));
      const b = bbox(obj.poly);
      const lx = hasCustomPos ? Number(obj.labelPos[0]) : (lab ? lab.x : (b.x + b.x2) / 2);
      const ly = hasCustomPos ? Number(obj.labelPos[1]) : (lab ? lab.y : (b.y + b.y2) / 2);
      const fsPx = lab ? lab.fs : Math.max(minFs * k, Math.min(maxFs * k, ((b.x2 - b.x) * 0.72) / Math.max(4, String(name || "").length * em)));
      if (lab?.rect) { boxes.push(lab.rect); areaAvoid.push(lab.rect); }
      areaSvg.push(renderCustomSvgLabel({
        kind: data.k, id: data.id, cls, text: name, x: lx, y: ly, fsPx, color,
        curve: curveVal, angle: angleVal, trackFactor: em * 0.82, locked: Boolean(obj.labelLocked)
      }));
      return;
    }
    const lab = placeArea(name, obj.poly, areaAvoid, k, maxFs, minFs, em)
      || placeArea(name, obj.poly, boxes, k, maxFs, minFs, em);
    if (!lab) return;
    boxes.push(lab.rect);
    areaAvoid.push(lab.rect);
    const estW = Math.max(48 * k, (lab.rect[2] - lab.rect[0]));
    const locked = Boolean(obj.labelLocked);
    const canDrag = ed && D.tool === "select" && isSel(data.k, data.id) && !locked;
    if (canDrag) {
      activeSvgLabelMeta = { kind: data.k, id: data.id, x: lab.x, y: lab.y, w: estW, curve: 0, angle: 0 };
    }
    areaSvg.push(`<g class="sx-lbl-wrap${canDrag ? " is-draggable" : ""}${locked ? " is-locked" : ""}" transform="translate(${lab.x.toFixed(1)} ${lab.y.toFixed(1)})" data-k="${data.k}" data-id="${data.id}" data-lk="${data.k}" data-label-drag="1" data-lx="${lab.x.toFixed(1)}" data-ly="${lab.y.toFixed(1)}" data-lw="${estW.toFixed(1)}" data-lcurve="0" data-langle="0"><text class="${cls}" x="0" y="0" style="font-size:${lab.fs}px;${color ? `--c:${color}` : ""}" data-k="${data.k}" data-id="${data.id}">${lab.lines.map((ln, i) => `<tspan x="0" dy="${i ? lab.fs * 1.16 : 0}">${esc(ln)}</tspan>`).join("")}</text></g>`);
  };
  for (const sb of visSubs) {
    const b = bbox(sb.poly);
    const defCurve = ((b.y + b.y2) * 0.5 < ch * 0.5) ? 14 : -14;
    putArea(`sx-sub-name ${isSel("subsector", sb.id) ? "sel" : ""}`, sb.name, sb, sb.color || "#c49e56", 20, 10.5, 0.96, { k: "subsector", id: sb.id }, defCurve);
  }
  for (const z of A.zones.filter(vis)) {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const xa = xenosAnchor.get(z.id);
    if (xa) {
      const zName = z.name || kd.label;
      const zFs = 11.4 * k;
      const hasCustomPos = Array.isArray(z.labelPos) && Number.isFinite(Number(z.labelPos[0])) && Number.isFinite(Number(z.labelPos[1]));
      const w = zName.length * zFs * 0.72 + zFs * 0.5;
      const h = zFs * 1.18;
      let lx = xa.cx, ly = xa.cy - xa.r - 6 * k;
      if (hasCustomPos) {
        lx = Number(z.labelPos[0]);
        ly = Number(z.labelPos[1]);
      } else {
        const yCand = [xa.cy - xa.r - 6 * k, xa.cy + xa.r + zFs * 1.15];
        let bestPen = Infinity;
        for (const y of yCand) {
          const b = [xa.cx - w / 2, y - h, xa.cx + w / 2, y + 2 * k];
          const pen = boxAreaHit(b);
          if (pen < bestPen) { bestPen = pen; ly = y; if (pen === 0) break; }
        }
        const xRect = [xa.cx - w / 2, ly - h, xa.cx + w / 2, ly + 2 * k];
        boxes.push(xRect);
        areaAvoid.push(xRect);
      }
      const zCls = xa.kind === "territory" ? "z-territory" : "z-xenos";
      const zLblCol = xa.color || z.color || kd.color;
      areaSvg.push(renderCustomSvgLabel({
        kind: "zone", id: z.id, cls: `sx-zone-name ${zCls} ${isSel("zone", z.id) ? "sel" : ""}`,
        text: zName, x: lx, y: ly, fsPx: zFs, color: zLblCol,
        curve: Number.isFinite(Number(z.labelCurve)) ? Number(z.labelCurve) : 0,
        angle: Number.isFinite(Number(z.labelAngle)) ? Number(z.labelAngle) : 0,
        trackFactor: 0.72, ownerText: xa.owner || "", locked: Boolean(z.labelLocked)
      }));
      continue;
    }
    const zTitle = z.name || kd.label;
    const zCol = z.color || kd.color;
    putArea(`sx-zone-name z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""}`, zTitle, z, zCol, z.kind === "territory" ? 14 : 13, 8.5, 0.72, { k: "zone", id: z.id }, 0);
  }
  const labels = A.labels.filter(vis).map(l => {
    const lFs = (l.size || 20) * Math.max(1, k * 0.78);
    const txt = String(l.text || "");
    const isPointer = /[←→↑↓]/.test(txt);
    return renderCustomSvgLabel({
      kind: "label", id: l.id,
      cls: `sx-label ${isPointer ? "is-ptr" : ""} ${isSel("label", l.id) ? "sel" : ""}`,
      text: txt, x: l.x, y: l.y, fsPx: lFs, color: l.color || "",
      curve: Number.isFinite(Number(l.curve)) ? Number(l.curve) : 0,
      angle: Number.isFinite(Number(l.angle)) ? Number(l.angle) : 0,
      trackFactor: 0.68, extraStyle: l.color ? `fill:${l.color};` : "", isPointer, locked: Boolean(l.labelLocked)
    });
  }).join("");

  const plan = D.plan || A.plan;
  let courseSvg = "";
  if (plan?.legs?.length && !ed) {
    const legPaths = [];
    const legTags = [];
    let endPt = null;
    for (const l of plan.legs) {
      const a = nodes[l.a]?.pos, b = nodes[l.b]?.pos;
      if (!a || !b) continue;
      endPt = b;
      const hitRoute = !plan.direct ? routeByPair.get(`${l.a}|${l.b}`) : null;
      const segD = hitRoute
        ? hitRoute.d
        : `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
      legPaths.push(segD);
      // Точная середина квадратичной дуги (t = 0.5)
      const mx = hitRoute ? (0.25 * a[0] + 0.5 * hitRoute.cx + 0.25 * b[0]) : ((a[0] + b[0]) / 2);
      const my = hitRoute ? (0.25 * a[1] + 0.5 * hitRoute.cy + 0.25 * b[1]) : ((a[1] + b[1]) / 2);
      const txt = `${l.formula} сут.${l.hazards.length ? " ⚠" : ""}`;
      const cFs = 10.2 * k;
      const pw = txt.length * cFs * 0.62 + 14 * k;
      const ph = cFs * 1.68;
      const ly = my - 11 * k;
      legTags.push(`<g class="sx-course-tag">
        <rect class="sx-course-pill" x="${(mx - pw / 2).toFixed(1)}" y="${(ly - ph * 0.74).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="${(2.5 * k).toFixed(1)}"/>
        <text class="sx-course-lbl" x="${mx.toFixed(1)}" y="${ly.toFixed(1)}" style="font-size:${cFs.toFixed(2)}px">${esc(txt)}</text>
      </g>`);
    }
    if (legPaths.length && endPt) {
      const allD = legPaths.join(" ");
      courseSvg = `<path class="sx-course-glow ${plan.direct ? "direct" : ""}" d="${allD}" fill="none"/>`
        + `<path class="sx-course-under" d="${allD}" fill="none"/>`
        + `<path class="sx-course ${plan.direct ? "direct" : ""}" d="${allD}" fill="none"/>`
        + legTags.join("")
        + `<circle class="sx-course-end" cx="${endPt[0].toFixed(1)}" cy="${endPt[1].toFixed(1)}" r="${(R * 3.6).toFixed(1)}"/>`;
    }
  }

  let edit = "";
  if (ed && D.pts.length) {
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    edit += `<polyline class="sx-draft" points="${ptsAttr(pv)}"/>` + D.pts.map((p, i) => `<circle class="sx-draft-pt ${i === 0 ? "first" : ""}" cx="${p[0]}" cy="${p[1]}" r="${5 * k}"/>`).join("");
  }
  if (ed && D.routeFrom && D.cursor && nodes[D.routeFrom]) {
    const a = nodes[D.routeFrom].pos;
    edit += `<line class="sx-draft" x1="${a[0]}" y1="${a[1]}" x2="${D.cursor[0]}" y2="${D.cursor[1]}"/>`;
  }
  if (ed && D.editShape) {
    const shp = findShape(A, D.editShape.kind, D.editShape.id);
    if (shp) edit += shp.poly.map((p, i) => `<circle class="sx-vtx" data-k="vtx" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${6 * k}"/>`).join("");
  }
  if (ed && activeSvgLabelMeta) {
    const lm = activeSvgLabelMeta;
    const g = computeArcLabelGeometry(lm.x, lm.y, lm.w, lm.curve, lm.angle, k);
    const pL = g.toWorld(-g.halfW, 0), pR = g.toWorld(g.halfW, 0);
    const dr = 6.8 * k;
    const ch = g.curveHandle, rh = g.rotHandle, mv = g.moveHandle;
    const common = `data-lk="${lm.kind}" data-id="${lm.id}" data-lx="${lm.x.toFixed(1)}" data-ly="${lm.y.toFixed(1)}" data-lw="${lm.w.toFixed(1)}" data-lcurve="${lm.curve.toFixed(1)}" data-langle="${lm.angle.toFixed(1)}"`;
    edit += `<g class="sx-lbl-handles">
      <line class="sx-lbl-guide" x1="${pL[0].toFixed(1)}" y1="${pL[1].toFixed(1)}" x2="${pR[0].toFixed(1)}" y2="${pR[1].toFixed(1)}"/>
      <line class="sx-lbl-guide" x1="${ch.baseX.toFixed(1)}" y1="${ch.baseY.toFixed(1)}" x2="${ch.x.toFixed(1)}" y2="${ch.y.toFixed(1)}"/>
      <line class="sx-lbl-guide" x1="${rh.baseX.toFixed(1)}" y1="${rh.baseY.toFixed(1)}" x2="${rh.x.toFixed(1)}" y2="${rh.y.toFixed(1)}"/>
      <circle class="sx-lbl-move" data-k="label-move" ${common} cx="${mv.x.toFixed(1)}" cy="${mv.y.toFixed(1)}" r="${(7 * k).toFixed(1)}"><title>Перетащить название</title></circle>
      <polygon class="sx-lbl-curve" data-k="label-curve" ${common} points="${ch.x.toFixed(1)},${(ch.y - dr).toFixed(1)} ${(ch.x + dr).toFixed(1)},${ch.y.toFixed(1)} ${ch.x.toFixed(1)},${(ch.y + dr).toFixed(1)} ${(ch.x - dr).toFixed(1)},${ch.y.toFixed(1)}"><title>Потяните, чтобы изогнуть название дугой</title></polygon>
      <circle class="sx-lbl-rot" data-k="label-rot" ${common} cx="${rh.x.toFixed(1)}" cy="${rh.y.toFixed(1)}" r="${(6 * k).toFixed(1)}"><title>Потяните, чтобы повернуть название</title></circle>
    </g>`;
  }

  let rulerSvg = "";
  if (D.ruler && D.rulerFrom && D.rulerTo && nodes[D.rulerFrom]?.pos && nodes[D.rulerTo]?.pos) {
    const ra = nodes[D.rulerFrom].pos, rb = nodes[D.rulerTo].pos;
    const dPx = Math.round(dist(ra, rb));
    rulerSvg = `<line class="sx-ruler-ln" x1="${ra[0]}" y1="${ra[1]}" x2="${rb[0]}" y2="${rb[1]}"/>
      <text class="sx-ruler-lbl" x="${(ra[0] + rb[0]) / 2}" y="${(ra[1] + rb[1]) / 2 - 8 * k}" style="font-size:${11 * k}px">${dPx} ед.</text>`;
  }

  const allExtraDefs = [...labelArcDefs, ...customStarDefs];
  const arcDefsSvg = allExtraDefs.length ? `<defs class="sx-lbl-arcdefs">${allExtraDefs.join("")}</defs>` : "";
  svg.innerHTML = backdrop + arcDefsSvg
    + `<g class="sx-l-sectors">${sectors}</g><g class="sx-l-subs">${subs}</g><g class="sx-l-zones">${zones}</g>`
    + `<g class="sx-l-routes">${routes}${wakeSvg}</g><g class="sx-l-course">${courseSvg}${rulerSvg}</g><g class="sx-l-sys">${sysSvg}</g>`
    + `<g class="sx-l-areas">${areaSvg.join("")}</g><g class="sx-l-names">${labelSvg.join("")}${resOverlaySvg.join("")}</g>`
    + `<g class="sx-l-ships">${shipsSvg}</g><g class="sx-l-labels">${labels}</g>`
    + `<g class="sx-l-edit">${edit}</g>`;
  applyMapParallax(svg, A, { updateBar: true });
  if (jump) {
    svg.querySelectorAll("animateMotion").forEach(a => { try { a.beginElementAt(-jEl); } catch (e) { /* SMIL недоступен */ } });
    clearTimeout(RT.jumpT);
    RT.jumpT = setTimeout(() => CB.scheduleMap(), (jDur - jEl) * 1000 + 60);
  }
  svg.classList.toggle("tool-draw", ed && ["sector", "subsector", "zone", "label", "system", "route"].includes(D.tool));
  svg.classList.toggle("tool-erase", ed && D.tool === "erase");
  svg.classList.toggle("is-edit", ed);
}

/** Перерисовка черновика полигона/маршрута в редакторе без полной перестройки SVG. */
export function drawDraft(svg) {
  const layer = svg?.querySelector(".sx-l-edit");
  if (!layer) return;
  const k = svgScale(svg, fitViewRect(RT.ctx?.A || atlasRaw()));
  let edit = "";
  if (D.pts.length) {
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    edit += `<polyline class="sx-draft" points="${ptsAttr(pv)}"/>` + D.pts.map((p, i) => `<circle class="sx-draft-pt ${i === 0 ? "first" : ""}" cx="${p[0]}" cy="${p[1]}" r="${5 * k}"/>`).join("");
  }
  if (D.routeFrom && D.cursor) {
    const a = RT.ctx?.A?.pos?.[D.routeFrom];
    if (a) edit += `<line class="sx-draft" x1="${a[0]}" y1="${a[1]}" x2="${D.cursor[0]}" y2="${D.cursor[1]}"/>`;
  }
  if (D.editShape && RT.ctx?.A) {
    const shp = findShape(RT.ctx.A, D.editShape.kind, D.editShape.id);
    if (shp) edit += shp.poly.map((p, i) => `<circle class="sx-vtx" data-k="vtx" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${6 * k}"/>`).join("");
  }
  layer.innerHTML = edit;
}
