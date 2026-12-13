// module/apps/sector/map-svg.mjs
// Рендер SVG-карты сектора (зоны, субсекторы, маршруты, звёзды, подписи, корабли, черновик редактора).

import { fleetList } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  STAR_COLOR, ZONE_KINDS, ROUTE_KINDS,
  D, RT, CB, editing, findShape, atlasRaw, atlasSize, fitViewRect, mergedProtectorateAtlas
} from "./state-storage.mjs";
import { ptsAttr, dist, inPoly, smoothPath, placeArea, bbox, hashStr } from "./geometry.mjs";
import { getProtEng } from "./protectorate-tab.mjs";
import {
  STAR_SCALE, STAR_BRIGHT, ZONE_ART, NEBULA_VARIANTS, XENOS_VARIANTS, ROLE_ART, MAP_ART, starAnimUrl,
  svgScale, routeCurve, warpRoutePaths, buildMapBackdrop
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
  const sz = 16.5 * k;
  const half = sz / 2;
  return `<g class="sx-role-badge role-${role}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})">
    <title>${esc(m.title)}</title>
    <image class="rb-art" href="${art}" x="${(-half).toFixed(2)}" y="${(-half).toFixed(2)}" width="${sz.toFixed(2)}" height="${sz.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>
  </g>`;
}

/** Лёгкий невесомый астрографический контур ключевой/столичной звезды (4 открытые дуги + микро-засечки без тяжёлого обода). */
function keyAstroCueSvg(x, y, rad) {
  const arcs = [];
  for (const deg of [45, 135, 225, 315]) {
    const a1 = (deg - 26) * Math.PI / 180;
    const a2 = (deg + 26) * Math.PI / 180;
    const x1 = (x + Math.cos(a1) * rad).toFixed(1), y1 = (y + Math.sin(a1) * rad).toFixed(1);
    const x2 = (x + Math.cos(a2) * rad).toFixed(1), y2 = (y + Math.sin(a2) * rad).toFixed(1);
    arcs.push(`M${x1} ${y1}A${rad.toFixed(1)} ${rad.toFixed(1)} 0 0 1 ${x2} ${y2}`);
  }
  const tIn = rad * 0.88, tOut = rad * 1.18;
  for (const deg of [0, 90, 180, 270]) {
    const a = deg * Math.PI / 180;
    arcs.push(`M${(x + Math.cos(a) * tIn).toFixed(1)} ${(y + Math.sin(a) * tIn).toFixed(1)}L${(x + Math.cos(a) * tOut).toFixed(1)} ${(y + Math.sin(a) * tOut).toFixed(1)}`);
  }
  return `<circle class="sx-key-inner" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(rad * 0.72).toFixed(1)}"/><path class="sx-key-arc" d="${arcs.join("")}"/>`;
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
  svg.style.setProperty("--k", k);
  const isGM = game.user.isGM, ed = editing();
  const sel = D.sel || {};
  const isSel = (kd, id) => sel.kind === kd && sel.id === id;
  const vis = s => isGM || !s.gmOnly;
  const fs = 12.6 * k;

  const { w: cw, h: ch } = atlasSize(A);
  const visSectors = A.sectors.filter(vis);
  const backdrop = buildMapBackdrop(cw, ch, k, visSectors);
  const placed = systems.filter(s => s.pos);
  const hazardAnchor = new Map();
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

    if (z.kind === "xenos") {
      const xArt = XENOS_VARIANTS[z.variant]?.art || XENOS_VARIANTS.ordo.art;
      const side = Math.max(96, Math.min(bw, bh) * 0.88);
      xenosAnchor.set(z.id, { cx, cy, r: side * 0.48 });
      return `<g class="sx-zone z-xenos ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
        <image class="zone-art xenos-emblem" href="${xArt}" x="${(cx - side / 2).toFixed(1)}" y="${(cy - side / 2).toFixed(1)}" width="${side.toFixed(1)}" height="${side.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>
        <path class="body" d="${d}"/></g>`;
    }

    const art = z.kind === "nebula"
      ? (NEBULA_VARIANTS[z.variant]?.art || ZONE_ART.nebula)
      : (ZONE_ART[z.kind] || ZONE_ART.hazard);
    let aw, ah, rot = 0;
    const stormScale = (z.kind === "warpstorm" || z.kind === "chaos") ? 1.04 : 1.22;
    if (z.kind === "hazard") {
      // Если кордон/карантин окружает конкретную систему (например «Осуждённый-IX»),
      // жёстко центрируем кольцо ровно на её координатах — без смещения на любом масштабе.
      const inside = placed.filter(s => inPoly(s.pos, z.poly));
      if (inside.length === 1) {
        cx = inside[0].pos[0];
        cy = inside[0].pos[1];
      }
      const side = Math.min(bw, bh) * 1.14;
      aw = side; ah = side; rot = 0;
      hazardAnchor.set(z.id, { cx, cy, r: side * 0.44 });
    } else if (bh > bw * 1.16) {
      aw = bh * stormScale;
      ah = Math.max(bw * (stormScale + 0.06), aw * 0.72);
      rot = 90 + ((hashStr(z.id) % 21) - 10);
    } else {
      aw = Math.max(bw * stormScale, bh * (stormScale + 0.06));
      ah = Math.max(bh * stormScale, aw * 0.72);
      rot = (hashStr(z.id) % 29) - 14;
    }
    const tr = rot ? ` transform="rotate(${rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : "";
    return `<g class="sx-zone z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
      <image class="zone-art" href="${art}" x="${(cx - aw / 2).toFixed(1)}" y="${(cy - ah / 2).toFixed(1)}" width="${aw.toFixed(1)}" height="${ah.toFixed(1)}" preserveAspectRatio="xMidYMid meet"${tr}/>
      <path class="body" d="${d}"/></g>`;
  }).join("");

  const subs = A.subsectors.filter(vis).map(s => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sub ${isSel("subsector", s.id) ? "sel" : ""} ${s.gmOnly ? "gmonly" : ""}" data-k="subsector" data-id="${s.id}" style="--c:${s.color || "#9c8a5a"}">
      <path class="fill" d="${d}"/><path class="edge" d="${d}"/></g>`;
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
  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && vis(r)).map(r => {
    const a = nodes[r.a].pos, b = nodes[r.b].pos;
    const kind = r.kind || "stable";
    const kd = ROUTE_KINDS[kind] || ROUTE_KINDS.stable;
    const isCorr = ov === "protectorate" && corridors?.has(r.id);
    const dimR = ov === "protectorate" && !isCorr;
    const stream = warpRoutePaths(a, b, r.id, isCorr ? "stable" : kind, allPos);
    routeByPair.set(`${r.a}|${r.b}`, { a, b, cx: stream.cx, cy: stream.cy, d: stream.d });
    routeByPair.set(`${r.b}|${r.a}`, { a: b, b: a, cx: stream.cx, cy: stream.cy, d: `M${b[0].toFixed(1)} ${b[1].toFixed(1)} Q${stream.cx.toFixed(1)} ${stream.cy.toFixed(1)} ${a[0].toFixed(1)} ${a[1].toFixed(1)}` });
    const mainD = isCorr ? stream.d : stream.main;
    const fray1 = stream.fray1 ? `<path class="fray fray-1" d="${stream.fray1}" fill="none"/>` : "";
    const fray2 = stream.fray2 ? `<path class="fray fray-2" d="${stream.fray2}" fill="none"/>` : "";
    const spurs = stream.spurs ? `<path class="spurs" d="${stream.spurs}" fill="none"/>` : "";
    return `<g class="sx-route r-${kind} ${isSel("route", r.id) ? "sel" : ""} ${isCorr ? "corridor" : ""} ${dimR ? "dim" : ""} ${r.gmOnly ? "gmonly" : ""}" data-k="route" data-id="${r.id}" style="--c:${kd.color}">
      <path class="hit" d="${stream.d}" fill="none"/>
      <path class="haze" d="${stream.d}" fill="none"/>
      <path class="glow" d="${mainD}" fill="none"/>
      ${fray2}${fray1}${spurs}
      <path class="under" d="${mainD}" fill="none"/>
      <path class="ln" d="${mainD}" fill="none"/></g>`;
  }).join("");

  const R = 5.2 * k;
  const resOverlaySvg = [];
  const dimById = {};
  const sysSvg = placed.map(s => {
    const [x, y] = s.pos;
    const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
    const r = R * (STAR_SCALE[cls] || 1) * (s.key || s.capital ? 1.15 : 1);
    const hit = D.search && s.name.toLowerCase().includes(D.search.toLowerCase());
    const selNow = isSel("system", s.id);
    const hasCrisis = crisisSys.has(s.id);
    const sup = supBySys?.[s.id];
    const isThreat = hasCrisis || (isGM && s.chaos) || s.features.includes("pirateDen") || s.features.includes("warpTurbulence") || s.features.includes("illOmened");
    const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const dimOv = (ov === "protectorate" && !s.prot) || (ov === "threats" && !isThreat) || (ov === "resources" && resTot <= 0);
    dimById[s.id] = dimOv;
    const parts = [`<circle class="hitc" cx="${x}" cy="${y}" r="${R * 3.5}"/>`];
    if (!s.lost) {
      if (cls === "blackHole") {
        const bhr = r * 3.15;
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * 4.6}" fill="url(#sxH-blackHole)"/>`);
        parts.push(`<image class="bh-art" href="${starAnimUrl("blackHole")}" x="${(x - bhr).toFixed(1)}" y="${(y - bhr).toFixed(1)}" width="${(bhr * 2).toFixed(1)}" height="${(bhr * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`);
      } else {
        const isExotic = cls === "pulsar" || cls === "neutronStar" || cls === "protostar";
        const sr = r * (isExotic ? 2.45 : STAR_BRIGHT.has(cls) ? 2.15 : 1.92);
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * (STAR_BRIGHT.has(cls) ? 5.6 : 4.2)}" fill="url(#sxH-${cls})"/>`);
        parts.push(`<image class="star-art" href="${starAnimUrl(cls)}" x="${(x - sr).toFixed(1)}" y="${(y - sr).toFixed(1)}" width="${(sr * 2).toFixed(1)}" height="${(sr * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`);
        if (s.nStars > 1) {
          const c2 = STAR_COLOR[s.starClasses[1]] ? s.starClasses[1] : cls;
          const x2 = x + r * 1.95, y2 = y - r * 1.45, sr2 = r * 1.05;
          parts.push(`<line class="sx-star-link" x1="${x}" y1="${y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`);
          parts.push(`<image class="star-art star-art-2" href="${starAnimUrl(c2)}" x="${(x2 - sr2).toFixed(1)}" y="${(y2 - sr2).toFixed(1)}" width="${(sr2 * 2).toFixed(1)}" height="${(sr2 * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`);
        }
      }
    } else {
      const lr = r * 2.5;
      parts.push(`<image class="lost-art" href="${MAP_ART.lostSeal}" x="${(x - lr).toFixed(1)}" y="${(y - lr).toFixed(1)}" width="${(lr * 2).toFixed(1)}" height="${(lr * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`);
    }
    if (s.key || s.capital) {
      parts.push(keyAstroCueSvg(x, y, r * 2.55));
    }
    if (s.prot) {
      const pr = r * (s.key || s.capital ? 3.12 : 2.52);
      parts.push(`<circle class="sx-prot-arc" cx="${x}" cy="${y}" r="${pr.toFixed(1)}"/>`);
    }
    if (ov === "protectorate" && s.prot && sup) {
      parts.push(`<circle class="sup-ring ${sup.connected ? "" : "iso"}" cx="${x}" cy="${y}" r="${r * 3.8}" style="--sc:${sup.color}"/>`);
    }
    if (hasCrisis) parts.push(`<circle class="cr-ring" cx="${x}" cy="${y}" r="${r * 4.1}"/>`);
    if (ov === "resources" && resTot > 0) {
      resOverlaySvg.push(`<text class="sx-res-tag" x="${x}" y="${y - r * 2.8}" style="font-size:${10 * k}px">◆${resTot}</text>`);
    }
    if (isGM && s.chaos) parts.push(`<circle class="cring" cx="${x}" cy="${y}" r="${r * 2.55}"/>`);
    if (!s.discovered && isGM) parts.push(`<circle class="hring" cx="${x}" cy="${y}" r="${r * 2.95}"/>`);
    // Живописный медальон специализации системы всегда поверх колец (cring / hring / sup-ring), без наложения штриховки
    if (!s.lost && s.role && ROLE_META[s.role]) {
      const badgeDist = (s.key || s.capital) ? r * 2.55 : r * 2.22;
      parts.push(roleBadgeSvg(s.role, x + badgeDist * 0.9, y + badgeDist * 0.66, k));
    }
    if (selNow) {
      parts.push(selBracketsSvg(x, y, Math.max(R * 3.45, r * 2.85), R * 1.12));
    }
    return `<g class="sx-sys ${selNow ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.prot ? "prot" : ""} ${hit ? "hit" : ""} ${s.lost ? "lost" : ""} ${s.key || s.capital ? "key" : ""} ${dimOv ? "dim-ov" : ""}" data-k="system" data-id="${s.id}" style="--c:${STAR_COLOR[cls]}">${parts.join("")}</g>`;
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
    const p = s.pos, padR = (s.key || s.capital) ? R * 2.55 : R * 1.9;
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
    const f = big ? fs * 1.10 : fs;
    const text = big ? `✦ ${s.name}` : s.name;
    const [x, y] = s.pos, w = text.length * f * 0.6 + f * 0.35, h = f * 1.18;
    const gap = big ? R * 3.2 : s.lost ? R * 2.85 : R * 2.4;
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

  const shipsSvg = fleet.map(f => {
    const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
    const p = nodes[f.sys].pos;
    const rr = R * (5.8 + i * 1.85);
    const selS = sel.kind === "ship" && sel.id === f.id;
    const showNm = f.rel === "player" || selS;
    const sFs = 9.6 * k;
    const nmW = Math.max(52 * k, f.name.length * sFs * 0.65 + 16 * k);
    const nmH = sFs * 1.66;
    const discR = R * 3.55;
    const pad = 4 * k;

    let best = null, bestScore = Infinity;
    for (let idx = 0; idx < SHIP_CANDS.length; idx++) {
      const [deg, dir] = SHIP_CANDS[idx];
      const rad = (deg + i * 24) * Math.PI / 180;
      const sx = p[0] + Math.cos(rad) * rr, sy = p[1] + Math.sin(rad) * rr;
      const discBox = [sx - discR - pad, sy - discR - pad, sx + discR + pad, sy + discR + pad];
      let pillRect;
      if (dir === "left") pillRect = [sx - discR - 5 * k - nmW, sy - nmH / 2, sx - discR - 5 * k, sy + nmH / 2];
      else if (dir === "above") pillRect = [sx - nmW / 2, sy - discR - 5 * k - nmH, sx + nmW / 2, sy - discR - 5 * k];
      else pillRect = [sx + discR + 5 * k, sy - nmH / 2, sx + discR + 5 * k + nmW, sy + nmH / 2];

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
    const barW = 3.2 * k;
    const txtX = dir === "left" ? (pillX + nmW - 7 * k) : dir === "above" ? 0 : (pillX + barW + 6 * k);
    const txtY = pillY + nmH * 0.68;
    const anchor = dir === "left" ? "end" : dir === "above" ? "middle" : "start";

    const shipArt = shipArtFor(f);
    const shipSz = R * 8.2;
    const shipHalf = shipSz / 2;
    const badge = rot => `<circle class="ping" r="${(R * 3.45).toFixed(2)}"/><circle class="disc" r="${(R * 2.85).toFixed(2)}"/>
      <image class="ship-art" href="${shipArt}" x="${(-shipHalf).toFixed(1)}" y="${(-shipHalf).toFixed(1)}" width="${shipSz.toFixed(1)}" height="${shipSz.toFixed(1)}" transform="rotate(${rot})" preserveAspectRatio="xMidYMid meet"/>
      <g class="nm-tag"><rect class="nm-bg" x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${nmW.toFixed(1)}" height="${nmH.toFixed(1)}" rx="${(2 * k).toFixed(1)}"/>
      <rect class="nm-bar" x="${(dir === "left" ? pillX + nmW - barW : pillX).toFixed(1)}" y="${(pillY + 1 * k).toFixed(1)}" width="${barW.toFixed(1)}" height="${(nmH - 2 * k).toFixed(1)}" rx="${(1 * k).toFixed(1)}"/>
      <text class="nm" x="${txtX.toFixed(1)}" y="${txtY.toFixed(1)}" text-anchor="${anchor}" style="font-size:${sFs.toFixed(2)}px">${esc(f.name)}</text></g>`;
    const cls = `sx-ship ${selS ? "sel" : ""} ${f.hidden ? "gmonly" : ""} r-${f.rel}`;
    if (jump && jump.ship === f.id) {
      return `<g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}"><circle class="hit" r="${(R * 4.1).toFixed(2)}"/><g>${badge(0)}</g><animateMotion begin="indefinite" dur="${jDur.toFixed(2)}s" fill="freeze" rotate="auto" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .25 1" path="M ${jPts.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L ")}"/></g>`;
    }
    return `<line class="sx-tether" x1="${p[0]}" y1="${p[1]}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" style="--c:${f.color}"/>
      <g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})">
      <circle class="hit" r="${(R * 4.1).toFixed(2)}"/>${badge(-28)}</g>`;
  }).join("");

  const areaSvg = [];
  const putArea = (cls, name, poly, color, maxFs, minFs, em, data) => {
    const lab = placeArea(name, poly, boxes, k, maxFs, minFs, em);
    if (!lab) return;
    boxes.push(lab.rect);
    areaSvg.push(`<text class="${cls}" x="${lab.x}" y="${lab.y}" style="font-size:${lab.fs}px;${color ? `--c:${color}` : ""}" data-k="${data.k}" data-id="${data.id}">${lab.lines.map((ln, i) => `<tspan x="${lab.x}" dy="${i ? lab.fs * 1.16 : 0}">${esc(ln)}</tspan>`).join("")}</text>`);
  };
  for (const sb of A.subsectors.filter(vis)) {
    putArea(`sx-sub-name ${isSel("subsector", sb.id) ? "sel" : ""}`, sb.name, sb.poly, sb.color || "#c49e56", 20, 10.5, 0.96, { k: "subsector", id: sb.id });
  }
  for (const z of A.zones.filter(vis)) {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const ha = hazardAnchor.get(z.id);
    if (ha) {
      const zName = z.name || kd.label;
      const zFs = 11.2 * k;
      const w = zName.length * zFs * 0.72 + zFs * 0.5;
      const h = zFs * 1.18;
      // Строго по центру кольца (ha.cx): сначала пробуем снизу под кольцом, затем сверху — без наложения на имя субсектора и системы
      const yCand = [ha.cy + ha.r + zFs * 1.05, ha.cy - ha.r - 6 * k];
      let ly = yCand[0], bestPen = Infinity;
      for (const y of yCand) {
        const b = [ha.cx - w / 2, y - h, ha.cx + w / 2, y + 2 * k];
        const pen = boxAreaHit(b);
        if (pen < bestPen) { bestPen = pen; ly = y; if (pen === 0) break; }
      }
      boxes.push([ha.cx - w / 2, ly - h, ha.cx + w / 2, ly + 2 * k]);
      areaSvg.push(`<text class="sx-zone-name ${isSel("zone", z.id) ? "sel" : ""}" x="${ha.cx.toFixed(1)}" y="${ly.toFixed(1)}" style="font-size:${zFs.toFixed(2)}px;--c:${kd.color}" data-k="zone" data-id="${z.id}">${esc(zName)}</text>`);
      continue;
    }
    const xa = xenosAnchor.get(z.id);
    if (xa) {
      const zName = z.name || kd.label;
      const zFs = 11.4 * k;
      const w = zName.length * zFs * 0.72 + zFs * 0.5;
      const h = zFs * 1.18;
      // Над эмблемой ксеносов (или снизу, если сверху тесно), чтобы текст не наезжал на знак фракции
      const yCand = [xa.cy - xa.r - 6 * k, xa.cy + xa.r + zFs * 1.15];
      let ly = yCand[0], bestPen = Infinity;
      for (const y of yCand) {
        const b = [xa.cx - w / 2, y - h, xa.cx + w / 2, y + 2 * k];
        const pen = boxAreaHit(b);
        if (pen < bestPen) { bestPen = pen; ly = y; if (pen === 0) break; }
      }
      boxes.push([xa.cx - w / 2, ly - h, xa.cx + w / 2, ly + 2 * k]);
      areaSvg.push(`<text class="sx-zone-name z-xenos ${isSel("zone", z.id) ? "sel" : ""}" x="${xa.cx.toFixed(1)}" y="${ly.toFixed(1)}" style="font-size:${zFs.toFixed(2)}px;--c:${kd.color}" data-k="zone" data-id="${z.id}">${esc(zName)}</text>`);
      continue;
    }
    const zTitle = z.name || kd.label;
    putArea(`sx-zone-name z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""}`, zTitle, z.poly, kd.color, 13, 8.5, 0.72, { k: "zone", id: z.id });
  }
  const labels = A.labels.filter(vis).map(l =>
    `<text class="sx-label ${isSel("label", l.id) ? "sel" : ""}" data-k="label" data-id="${l.id}" x="${l.x}" y="${l.y}" style="font-size:${(l.size || 20) * Math.max(1, k * 0.78)}px; ${l.color ? `fill:${l.color}` : ""}">${esc(l.text)}</text>`
  ).join("");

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

  let rulerSvg = "";
  if (D.ruler && D.rulerFrom && D.rulerTo && nodes[D.rulerFrom]?.pos && nodes[D.rulerTo]?.pos) {
    const ra = nodes[D.rulerFrom].pos, rb = nodes[D.rulerTo].pos;
    const dPx = Math.round(dist(ra, rb));
    rulerSvg = `<line class="sx-ruler-ln" x1="${ra[0]}" y1="${ra[1]}" x2="${rb[0]}" y2="${rb[1]}"/>
      <text class="sx-ruler-lbl" x="${(ra[0] + rb[0]) / 2}" y="${(ra[1] + rb[1]) / 2 - 8 * k}" style="font-size:${11 * k}px">${dPx} ед.</text>`;
  }

  svg.innerHTML = backdrop
    + `<g class="sx-l-sectors">${sectors}</g><g class="sx-l-subs">${subs}</g><g class="sx-l-zones">${zones}</g>`
    + `<g class="sx-l-routes">${routes}</g><g class="sx-l-course">${courseSvg}${rulerSvg}</g><g class="sx-l-sys">${sysSvg}</g>`
    + `<g class="sx-l-areas">${areaSvg.join("")}</g><g class="sx-l-names">${labelSvg.join("")}${resOverlaySvg.join("")}</g>`
    + `<g class="sx-l-ships">${shipsSvg}</g><g class="sx-l-labels">${labels}</g>`
    + `<g class="sx-l-edit">${edit}</g>`;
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
