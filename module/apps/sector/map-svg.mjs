// module/apps/sector/map-svg.mjs
// Рендер SVG-карты сектора (зоны, субсекторы, маршруты, звёзды, подписи, корабли, черновик редактора).

import { fleetList } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  STAR_COLOR, ZONE_KINDS, ROUTE_KINDS,
  D, RT, CB, editing, findShape, atlasSize, mergedProtectorateAtlas
} from "./state-storage.mjs";
import { ptsAttr, dist, smoothPath, placeArea } from "./geometry.mjs";
import { getProtEng } from "./protectorate-tab.mjs";
import {
  STAR_SCALE, STAR_BRIGHT, ZONE_RENDER,
  svgScale, routeCurve, buildMapBackdrop
} from "./map-backdrop.mjs";

const SHIP_CANDS = [
  [-95, "above"], [-135, "left"], [-45, "right"], [-155, "left"], [-25, "right"],
  [135, "left"], [45, "right"], [160, "left"], [20, "right"], [90, "right"], [-90, "right"], [-90, "left"]
];

export function renderMap(el, ctx) {
  const { A, systems, nodes } = ctx;
  const svg = el.querySelector(".sx-map");
  const v = D.view;
  svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
  const k = svgScale(svg, v);
  svg.style.setProperty("--k", k);
  const isGM = game.user.isGM, ed = editing();
  const sel = D.sel || {};
  const isSel = (kd, id) => sel.kind === kd && sel.id === id;
  const vis = s => isGM || !s.gmOnly;
  const fs = 11.8 * k;

  const { w: cw, h: ch } = atlasSize(A);
  const visSectors = A.sectors.filter(vis);
  const backdrop = buildMapBackdrop(cw, ch, k, visSectors);

  const zones = A.zones.filter(vis).map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const zr = ZONE_RENDER[z.kind] || ZONE_RENDER.hazard;
    const d = smoothPath(z.poly);
    return `<g class="sx-zone z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
      <path class="mist" d="${d}" filter="url(#${zr.mist})"/>
      ${zr.core ? `<path class="zcore" d="${d}" filter="url(#${zr.core})"/>` : `<path class="tint" d="${d}"/>`}
      ${zr.pat !== "none" ? `<path class="pat" d="${d}" fill="${zr.pat}"/>` : ""}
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
      <path class="outer" d="${d}"/><path class="ticks" d="${d}"/><path class="inner" d="${d}"/><path class="hairline" d="${d}"/></g>`;
  }).join("");

  const protEng = getProtEng();
  const protSnap = protEng && (D.overlay === "protectorate" || D.overlay === "threats") ? protEng.getLiveProtectorate(mergedProtectorateAtlas()) : null;
  const corridors = protSnap?.supply?.corridorRouteIds || null;
  const supBySys = protSnap?.supply?.bySystem || null;
  const crisisSys = new Set((protSnap?.state?.crises || []).map(c => c.sysId).filter(Boolean));
  const ov = D.overlay || "normal";

  const placed = systems.filter(s => s.pos);
  const allPos = placed.map(s => s.pos);
  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && vis(r)).map(r => {
    const a = nodes[r.a].pos, b = nodes[r.b].pos, kd = ROUTE_KINDS[r.kind] || ROUTE_KINDS.stable;
    const isCorr = ov === "protectorate" && corridors?.has(r.id);
    const dimR = ov === "protectorate" && !isCorr;
    const { d } = routeCurve(a, b, r.id, allPos);
    return `<g class="sx-route r-${r.kind || "stable"} ${isSel("route", r.id) ? "sel" : ""} ${isCorr ? "corridor" : ""} ${dimR ? "dim" : ""} ${r.gmOnly ? "gmonly" : ""}" data-k="route" data-id="${r.id}" style="--c:${kd.color}">
      <path class="hit" d="${d}" fill="none"/>
      <path class="under" d="${d}" fill="none"/>
      <path class="ln" d="${d}" fill="none" stroke-dasharray="${isCorr ? "" : kd.dash}"/></g>`;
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
    const parts = [`<circle class="hitc" cx="${x}" cy="${y}" r="${R * 3.4}"/>`];
    if (!s.lost) {
      if (cls === "blackHole") {
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * 5.0}" fill="url(#sxH-blackHole)"/>`);
        parts.push(`<ellipse class="bh-disk" cx="${x}" cy="${y}" rx="${r * 2.55}" ry="${r * 0.72}" transform="rotate(-22 ${x} ${y})"/>`);
        parts.push(`<circle class="bh-ring" cx="${x}" cy="${y}" r="${r * 1.48}"/>`);
        parts.push(`<circle class="bh-core" cx="${x}" cy="${y}" r="${r * 0.92}"/>`);
      } else {
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * (STAR_BRIGHT.has(cls) ? 5.6 : 4.2)}" fill="url(#sxH-${cls})"/>`);
        if (STAR_BRIGHT.has(cls)) {
          parts.push(`<path class="spk" d="M${x - r * 4.6} ${y}H${x + r * 4.6}M${x} ${y - r * 4.6}V${y + r * 4.6}"/>`);
          const d2 = r * 2.1;
          parts.push(`<path class="spk2" d="M${x - d2} ${y - d2}L${x + d2} ${y + d2}M${x + d2} ${y - d2}L${x - d2} ${y + d2}"/>`);
        }
        parts.push(`<circle class="core" cx="${x}" cy="${y}" r="${r * 0.84}" fill="url(#sxC-${cls})"/>`);
        if (s.nStars > 1) {
          const c2 = STAR_COLOR[s.starClasses[1]] ? s.starClasses[1] : cls;
          parts.push(`<circle class="core2" cx="${x + r * 1.55}" cy="${y - r * 1.2}" r="${r * 0.44}" fill="url(#sxC-${c2})"/>`);
        }
      }
    } else {
      parts.push(`<circle class="core dead" cx="${x}" cy="${y}" r="${r * 0.65}"/><path class="lostx" d="M${x - r * 1.35} ${y - r * 1.35}L${x + r * 1.35} ${y + r * 1.35}M${x + r * 1.35} ${y - r * 1.35}L${x - r * 1.35} ${y + r * 1.35}"/>`);
    }
    if (s.key || s.capital) {
      const k1 = r * 2.05, k2 = r * 2.68, kt = r * 3.18;
      parts.push(`<circle class="kring" cx="${x}" cy="${y}" r="${k1}"/><circle class="kring2" cx="${x}" cy="${y}" r="${k2}"/>`);
      parts.push(`<path class="ktick" d="M${x} ${y - k2}V${y - kt}M${x} ${y + k2}V${y + kt}M${x - k2} ${y}H${x - kt}M${x + k2} ${y}H${x + kt}"/>`);
    }
    if (s.prot) parts.push(`<circle class="pring" cx="${x}" cy="${y}" r="${r * (s.key || s.capital ? 3.25 : 2.15)}"/>`);
    if (ov === "protectorate" && s.prot && sup) {
      parts.push(`<circle class="sup-ring ${sup.connected ? "" : "iso"}" cx="${x}" cy="${y}" r="${r * 3.8}" style="--sc:${sup.color}"/>`);
    }
    if (hasCrisis) parts.push(`<circle class="cr-ring" cx="${x}" cy="${y}" r="${r * 4.1}"/>`);
    if (ov === "resources" && resTot > 0) {
      resOverlaySvg.push(`<text class="sx-res-tag" x="${x}" y="${y - r * 2.8}" style="font-size:${10 * k}px">◆${resTot}</text>`);
    }
    if (isGM && s.chaos) parts.push(`<circle class="cring" cx="${x}" cy="${y}" r="${r * 2.35}"/>`);
    if (!s.discovered && isGM) parts.push(`<circle class="hring" cx="${x}" cy="${y}" r="${r * 2.75}"/>`);
    if (selNow) {
      const q = R * 3.6, L = R * 1.3;
      parts.push(`<path class="reticle" d="M${x - q} ${y - q + L}V${y - q}H${x - q + L}M${x + q - L} ${y - q}H${x + q}V${y - q + L}M${x + q} ${y + q - L}V${y + q}H${x + q - L}M${x - q + L} ${y + q}H${x - q}V${y + q - L}"/>`);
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
    const f = big ? fs * 1.08 : fs;
    const text = `${big ? "✠ " : ""}${s.name}`;
    const [x, y] = s.pos, w = text.length * f * 0.6 + f * 0.35, h = f * 1.18;
    const gap = big ? R * 2.95 : R * 2.2;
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
    const rr = R * (4.4 + i * 1.45);
    const selS = sel.kind === "ship" && sel.id === f.id;
    const showNm = f.rel === "player" || selS;
    const sFs = 9.4 * k;
    const nmW = Math.max(48 * k, f.name.length * sFs * 0.65 + 14 * k);
    const nmH = sFs * 1.62;
    const discR = R * 1.6;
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
    const txtX = dir === "left" ? (pillX + nmW - 7 * k) : dir === "above" ? 0 : (pillX + 7 * k);
    const txtY = pillY + nmH * 0.68;
    const anchor = dir === "left" ? "end" : dir === "above" ? "middle" : "start";

    const badge = rot => `<circle class="ping" r="${(R * 1.75).toFixed(2)}"/><circle class="disc" r="${(R * 1.5).toFixed(2)}"/>
      <path class="hull" transform="rotate(${rot}) scale(${(k * 0.92).toFixed(3)})" d="M8 0 L-4.5 -5 L-7.5 -2.2 L-5.6 0 L-7.5 2.2 L-4.5 5 Z"/>
      <g class="nm-tag"><rect class="nm-bg" x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${nmW.toFixed(1)}" height="${nmH.toFixed(1)}" rx="${(3 * k).toFixed(1)}"/>
      <text class="nm" x="${txtX.toFixed(1)}" y="${txtY.toFixed(1)}" text-anchor="${anchor}" style="font-size:${sFs.toFixed(2)}px">${esc(f.name)}</text></g>`;
    const cls = `sx-ship ${selS ? "sel" : ""} ${f.hidden ? "gmonly" : ""} r-${f.rel}`;
    if (jump && jump.ship === f.id) {
      return `<g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}"><circle class="hit" r="${(R * 2.4).toFixed(2)}"/><g>${badge(0)}</g><animateMotion begin="indefinite" dur="${jDur.toFixed(2)}s" fill="freeze" rotate="auto" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .25 1" path="M ${jPts.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L ")}"/></g>`;
    }
    return `<line class="sx-tether" x1="${p[0]}" y1="${p[1]}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" style="--c:${f.color}"/>
      <g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})">
      <circle class="hit" r="${(R * 2.4).toFixed(2)}"/>${badge(-90)}</g>`;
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
    putArea(`sx-zone-name ${isSel("zone", z.id) ? "sel" : ""}`, z.name || kd.label, z.poly, kd.color, 13, 8.5, 0.72, { k: "zone", id: z.id });
  }
  const labels = A.labels.filter(vis).map(l =>
    `<text class="sx-label ${isSel("label", l.id) ? "sel" : ""}" data-k="label" data-id="${l.id}" x="${l.x}" y="${l.y}" style="font-size:${(l.size || 20) * Math.max(1, k * 0.78)}px; ${l.color ? `fill:${l.color}` : ""}">${esc(l.text)}</text>`
  ).join("");

  const plan = D.plan || A.plan;
  let courseSvg = "";
  if (plan?.legs?.length && !ed) {
    const ids = [plan.legs[0].a, ...plan.legs.map(l => l.b)];
    const pts = ids.map(id => nodes[id]?.pos).filter(Boolean);
    if (pts.length >= 2) {
      courseSvg = `<polyline class="sx-course-under" points="${ptsAttr(pts)}"/><polyline class="sx-course ${plan.direct ? "direct" : ""}" points="${ptsAttr(pts)}"/>`
        + plan.legs.map(l => {
          const a = nodes[l.a]?.pos, b = nodes[l.b]?.pos;
          if (!a || !b) return "";
          return `<text class="sx-course-lbl" x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 6 * k}" style="font-size:${10.5 * k}px">${esc(l.formula)} сут.${l.hazards.length ? " ⚠" : ""}</text>`;
        }).join("")
        + `<circle class="sx-course-end" cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="${R * 3.4}"/>`;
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
    + `<g class="sx-l-zones">${zones}</g><g class="sx-l-subs">${subs}</g><g class="sx-l-sectors">${sectors}</g>`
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
  const k = svgScale(svg);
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
