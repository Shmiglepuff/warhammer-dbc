// module/apps/sector/overlay2d/layers-world.mjs
// Мировые слои 2D-оверлея: эпохи, секторы, субсекторы, зоны, маршруты, конвои, кометы, ауспекс, курсы, дальномер.

import { legFormula } from "../../sector-fleet.mjs";
import { ZONE_KINDS, ROUTE_KINDS, FACTION, D } from "../state-storage.mjs";
import { dist } from "../geometry.mjs";
import { warpRouteArchHeight } from "../warp-routes-gl.mjs";
import { systemWorldY } from "../sector-bodies-gl.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import { routeCurve, XENOS_VARIANTS, TERRITORY_VARIANTS } from "../map-backdrop.mjs";
import {
  FONT_MONO, clamp, smoothstep, cachedPolyBbox, traceProjectedPoly, drawTrackedText, drawPill, drawCourseLegs
} from "./primitives.mjs";

const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pC = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

export function renderWorldLayers(ov, ctx, frame) {
  const {
    cam, A, nodes, vis, timeSec, state, cw, ch, lod, isCoolTheme, ed, layers,
    activeEra, gpuRoutes, isSel, isHov, allPos, keySysIds,
    visSectors, visSubs, visZones, visRoutes, focusSysId, ovMode, corridors, fleet, coursePreview
  } = frame;

  // ── 0. Галактические маркеры эпохи (Imperium Sanctus / Nihilus) ──
  if (activeEra?.nihilus && A.visual?.galacticOverlay) {
    const pNih = cam.projectAtlas(cw * 0.56, ch * 0.22, 0, _pA);
    const pSan = cam.projectAtlas(cw * 0.42, ch * 0.78, 0, _pB);
    ctx.save();
    ctx.font = `600 ${clamp(13 * Math.pow(Math.max(0.5, pNih.scale * 1.4), 0.28), 11, 16).toFixed(1)}px ${FONT_MONO}`;
    if (pNih.visible) {
      ctx.fillStyle = "rgba(198, 220, 248, 0.44)";
      drawTrackedText(ctx, "IMPERIUM NIHILUS", pNih.x, pNih.y, 7.5, "center", "rgba(2, 4, 10, 0.85)", 3.2);
    }
    if (pSan.visible) {
      ctx.fillStyle = "rgba(240, 210, 136, 0.42)";
      drawTrackedText(ctx, "IMPERIUM SANCTUS", pSan.x, pSan.y, 7.5, "center", "rgba(2, 4, 10, 0.85)", 3.2);
    }
    ctx.restore();
  }

  // ── 0b. Секторная округлая астролябия (WebGL2 GRID_FS рисует радар-пластину; здесь только градусы или 2D-фоллбек) ──
  if (!A.visual?.galacticOverlay && layers.grid !== false) {
    const astAlpha = clamp(0.24 + (1 - lod.closeDetailAlpha) * 0.28, 0.14, 0.52);
    const gpuBodiesNow = !!frame.gpuBodies;
    const rUnit = Math.max(cw, ch) * 0.56;
    const rLabel = gpuBodiesNow ? (rUnit * 0.90 + Math.max(52, rUnit * 0.046)) : (cw * 0.545);
    const rx = cw * 0.545, ry = ch * 0.535, cx0 = cw * 0.5, cy0 = ch * 0.5;
    ctx.save();
    if (!gpuBodiesNow) {
      ctx.strokeStyle = hexToRgba(vis.accentHex, astAlpha * 0.65);
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const pr = cam.projectAtlas(cx0 + Math.cos(a) * rx, cy0 + Math.sin(a) * ry, 0, _pA);
        if (pr.depth <= 10) { started = false; continue; }
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const isMaj = (i % 6) === 0;
        const ca = Math.cos(a), sa = Math.sin(a);
        const inR = isMaj ? 0.985 : 0.992;
        const p0 = cam.projectAtlas(cx0 + ca * rx * inR, cy0 + sa * ry * inR, 0, _pA);
        const p1 = cam.projectAtlas(cx0 + ca * rx * 1.006, cy0 + sa * ry * 1.006, 0, _pB);
        if (p0.visible && p1.visible) {
          ctx.strokeStyle = hexToRgba(vis.accentHex, astAlpha * (isMaj ? 1.35 : 0.72));
          ctx.lineWidth = isMaj ? 1.3 : 0.8;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
      }
    }
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = hexToRgba(gpuBodiesNow ? vis.frostHex : vis.accentHex, Math.min(0.76, astAlpha * 1.45));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let d = 0; d < 4; d++) {
      const deg = d * 90;
      const a = (deg * Math.PI) / 180;
      const lx = cx0 + Math.cos(a) * (gpuBodiesNow ? rLabel : rx * 1.028);
      const ly = cy0 + Math.sin(a) * (gpuBodiesNow ? rLabel : ry * 1.028);
      const pl = cam.projectAtlas(lx, ly, 0, _pC);
      if (pl.visible) {
        drawTrackedText(ctx, `${String(deg).padStart(3, "0")}°`, pl.x, pl.y, 1.5, "center", "rgba(2, 5, 12, 0.92)", 3.0);
      }
    }
    ctx.restore();
  }

  // ── 0c. Картографические пометки «Неизведанного пространства» для игроков ──
  if (!frame.isGM && !A.visual?.galacticOverlay && lod.mapLabelAlpha > 0.12) {
    const spots = [
      { ax: cw * 0.13, ay: ch * 0.15, tx: "TERRA INCOGNITA" },
      { ax: cw * 0.87, ay: ch * 0.17, tx: "HIC SUNT MONSTRA" },
      { ax: cw * 0.85, ay: ch * 0.84, tx: "EXTRA LUCEM ASTRONOMICANI" }
    ];
    ctx.save();
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillStyle = `rgba(176, 152, 114, ${(0.28 * lod.mapLabelAlpha).toFixed(3)})`;
    for (const sp of spots) {
      let minDist = Infinity;
      for (const s of (frame.placed || [])) {
        if (!Array.isArray(s.pos)) continue;
        const d = Math.hypot(s.pos[0] - sp.ax, s.pos[1] - sp.ay);
        if (d < minDist) minDist = d;
      }
      if (minDist < 220) continue;
      const pr = cam.projectAtlas(sp.ax, sp.ay, 0, _pA);
      if (pr.visible) drawTrackedText(ctx, sp.tx, pr.x, pr.y, 4.2, "center", "rgba(3, 5, 10, 0.72)", 2.6);
    }
    ctx.restore();
  }

  // ── 0d. Слой «Фракции / Контроль» (сферы влияния систем) ──
  if (ovMode === "factions" && !A.visual?.galacticOverlay) {
    const isGM = Boolean(frame.isGM ?? globalThis.game?.user?.isGM);
    ctx.save();
    for (const s of (frame.placed || [])) {
      if (!Array.isArray(s.pos)) continue;
      const visInh = isGM ? (s.inhabitants || []) : (s.inhabitants || []).filter(k => k !== "heretics");
      const mainFaction = visInh[0] || (isGM && s.chaos ? "heretics" : s.xenos ? "xenos" : "imperium");
      const fCol = FACTION[mainFaction]?.color || (s.lost ? "#8c3a3a" : "#c9a85c");
      const wy = gpuRoutes ? systemWorldY(s, A) : 0;
      const pCen = cam.projectAtlas(s.pos[0], s.pos[1], wy, _pA);
      if (!pCen.visible) continue;
      const radW = (s.key || s.capital) ? 145 : 102;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rp = cam.projectAtlas(s.pos[0] + Math.cos(a) * radW, s.pos[1] + Math.sin(a) * radW, wy * 0.4, _pB);
        if (rp.depth <= 10) { started = false; continue; }
        if (!started) { ctx.moveTo(rp.x, rp.y); started = true; } else ctx.lineTo(rp.x, rp.y);
      }
      ctx.closePath();
      ctx.fillStyle = hexToRgba(fCol, 0.14);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(fCol, 0.62);
      ctx.lineWidth = 1.35;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 1. Внешний контур сектора (в 3D WebGL2 рисуются лишь при фокусе/редактировании, чтобы не дублировать голограмму) ──
  if (layers.subsectors !== false) {
    for (const sc of visSectors) {
      if (!sc.poly?.length) continue;
      const hi = isSel("sector", sc.id) || isHov("sector", sc.id);
      if (frame.gpuBodies && !ed && !hi) continue;
      ctx.save();
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, sc.poly, true)) {
        if (hi) {
          ctx.strokeStyle = hexToRgba(vis.accentHex, 0.26);
          ctx.lineWidth = 4.6;
          ctx.stroke();
        }
        ctx.strokeStyle = hexToRgba(vis.accentHex, hi ? 0.88 : isCoolTheme ? 0.44 : 0.38);
        ctx.lineWidth = hi ? 1.85 : 1.15;
        ctx.setLineDash([12, 6]);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ── 2. Субсекторы (в 3D WebGL2 за них отвечают 3D экструдированные стены SubsectorWallsGL; 2D только для редактора/выделения/фоллбека) ──
  if (layers.subsectors !== false) {
    for (const sb of visSubs) {
      if (!sb.poly?.length) continue;
      const hi = isSel("subsector", sb.id) || isHov("subsector", sb.id);
      if (frame.gpuBodies && !ed && !hi) continue;
      const col = sb.color || vis.accentHex;
      ctx.save();
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, sb.poly, true)) {
        ctx.fillStyle = hexToRgba(col, hi ? 0.14 : ed ? 0.055 : 0.018);
        ctx.fill();
        if (hi) {
          ctx.strokeStyle = hexToRgba(col, 0.26);
          ctx.lineWidth = 4.2;
          ctx.setLineDash([]);
          ctx.stroke();
        }
        ctx.strokeStyle = hexToRgba(col, hi ? 0.90 : ed ? 0.54 : isCoolTheme ? 0.44 : 0.36);
        ctx.lineWidth = hi ? 1.75 : 1.0;
        ctx.setLineDash(hi ? [] : [6, 5]);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ── 3. Космические зоны (кордоны и эмблемы) ──
  if (layers.zones !== false) {
    for (const z of visZones) {
      if (!z.poly?.length) continue;
      const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
      const zCol = z.color || kd.color;
      const hi = isSel("zone", z.id) || isHov("zone", z.id);
      const b = cachedPolyBbox(z.poly);
      const cx = (b.x + b.x2) * 0.5, cy = (b.y + b.y2) * 0.5;
      const cp = cam.projectAtlas(cx, cy, 0, _pA);

      const showBorder = hi || ed || z.kind === "hazard" || z.kind === "territory";
      if (showBorder) {
        ctx.save();
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, z.poly, true)) {
          if (z.kind === "territory") {
            const zDens = Number.isFinite(Number(z.density)) ? clamp(Number(z.density), 0.15, 2.2) : 1.0;
            ctx.fillStyle = hexToRgba(zCol, clamp((hi ? 0.14 : 0.062) * zDens, 0.02, 0.28));
            ctx.fill();
            ctx.lineJoin = "round";
            ctx.setLineDash([]);
            ctx.strokeStyle = hexToRgba(zCol, clamp((hi ? 0.34 : 0.18) * Math.min(1.5, zDens), 0.08, 0.45));
            ctx.lineWidth = hi ? 5.2 : 3.6;
            ctx.stroke();
            ctx.strokeStyle = hexToRgba(zCol, clamp(hi ? 0.96 : 0.78 * Math.min(1.25, 0.55 + zDens * 0.45), 0.35, 0.98));
            ctx.lineWidth = hi ? 2.1 : 1.45;
            ctx.stroke();
          } else if (z.kind === "hazard") {
            ctx.fillStyle = hexToRgba(zCol, hi ? 0.10 : 0.024);
            ctx.fill();
            ctx.strokeStyle = hexToRgba(zCol, hi ? 0.88 : 0.46);
            ctx.lineWidth = hi ? 1.7 : 1.0;
            ctx.setLineDash([10, 6]);
            ctx.stroke();
          } else {
            ctx.strokeStyle = hexToRgba(zCol, hi ? 0.82 : 0.42);
            ctx.lineWidth = hi ? 1.6 : 1.05;
            ctx.setLineDash([5, 6]);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (z.kind === "xenos" && cp.visible) {
        const xArt = XENOS_VARIANTS[z.variant]?.art || XENOS_VARIANTS.ordo?.art;
        const img = ov._getImage(xArt);
        const sz = clamp(Math.min(b.x2 - b.x, b.y2 - b.y) * cp.scale * 0.38, 18, 44);
        if (img) {
          let axE = cx, ayE = cy;
          for (const pl of (frame.placed || [])) {
            if (!Array.isArray(pl.pos)) continue;
            const dx = axE - pl.pos[0], dy = ayE - pl.pos[1];
            const d = Math.hypot(dx, dy);
            if (d > 1e-3 && d < 85) {
              axE += (dx / d) * (90 - d);
              ayE += (dy / d) * (90 - d);
            }
          }
          const ePt = cam.projectAtlas(axE, ayE, 0, _pB);
          if (ePt.visible) {
            ctx.save();
            ctx.globalAlpha = hi ? 0.68 : 0.20;
            ctx.drawImage(img, ePt.x - sz * 0.5, ePt.y - sz * 0.5, sz, sz);
            ctx.restore();
          }
        }
      } else if (z.kind === "territory" && cp.visible && z.variant && z.variant !== "none") {
        const tArt = TERRITORY_VARIANTS[z.variant]?.art;
        const img = tArt ? ov._getImage(tArt) : null;
        const sz = clamp(Math.min(b.x2 - b.x, b.y2 - b.y) * cp.scale * 0.36, 20, 56);
        if (img) {
          ctx.save();
          ctx.globalAlpha = hi ? 0.62 : 0.34;
          ctx.drawImage(img, cp.x - sz * 0.5, cp.y - sz * 0.5, sz, sz);
          ctx.restore();
        }
      }
    }
  }

  // ── 4. Варп-маршруты ──
  const rgCache = ov._routeGeoCache || (ov._routeGeoCache = { A: null, nodes: null, map: new Map() });
  if (rgCache.A !== A || rgCache.nodes !== nodes) {
    rgCache.A = A;
    rgCache.nodes = nodes;
    rgCache.map.clear();
  }
  const routeByPair = new Map();
  const dashShift = -(timeSec * 10) % 28;
  const routeTimePills = [];
  for (const r of visRoutes) {
    const pa = nodes[r.a].pos, pb = nodes[r.b].pos;
    const kind = r.kind || "stable";
    const kd = ROUTE_KINDS[kind] || ROUTE_KINDS.stable;
    let rGeo = rgCache.map.get(r.id);
    if (!rGeo || rGeo.ax !== pa[0] || rGeo.ay !== pa[1] || rGeo.bx !== pb[0] || rGeo.by !== pb[1]) {
      rGeo = {
        ax: pa[0], ay: pa[1], bx: pb[0], by: pb[1],
        curve: routeCurve(pa, pb, r.id, allPos),
        leg: legFormula(nodes[r.a], nodes[r.b], A)
      };
      rgCache.map.set(r.id, rGeo);
    }
    const curve = rGeo.curve;
    routeByPair.set(`${r.a}|${r.b}`, { a: pa, b: pb, cx: curve.cx, cy: curve.cy });
    routeByPair.set(`${r.b}|${r.a}`, { a: pb, b: pa, cx: curve.cx, cy: curve.cy });
    if (layers.routes === false) continue;

    const isCorr = ovMode === "protectorate" && corridors?.has(r.id);
    const dimProt = ovMode === "protectorate" && !isCorr;
    const linked = !!(focusSysId && (r.a === focusSysId || r.b === focusSysId));
    const directSel = isSel("route", r.id) || isHov("route", r.id);
    const active = linked || directSel || isCorr;
    const isTrunk = kind === "stable" && (keySysIds.has(r.a) || keySysIds.has(r.b));

    const segs = (gpuRoutes && !directSel && !isCorr) ? 12 : 18;
    const yA = gpuRoutes ? systemWorldY(nodes[r.a], A) : 0;
    const yB = gpuRoutes ? systemWorldY(nodes[r.b], A) : 0;
    const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const archY = gpuRoutes ? (Math.max(yA, yB) + warpRouteArchHeight(span, cw) * 1.15) : 0;
    const pts2d = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, mt = 1 - t;
      const ax = mt * mt * pa[0] + 2 * mt * t * curve.cx + t * t * pb[0];
      const ay = mt * mt * pa[1] + 2 * mt * t * curve.cy + t * t * pb[1];
      const wy = gpuRoutes ? (mt * mt * yA + 2 * mt * t * archY + t * t * yB) : 0;
      const pr = cam.projectAtlas(ax, ay, wy, _pA);
      if (pr.depth > 10) pts2d.push([pr.x, pr.y]);
    }
    if (pts2d.length < 2) continue;

    ov.hits.routes.push({ k: "route", id: r.id, pts: pts2d });

    const showClosePill = lod.closeDetailAlpha > 0.35 && !focusSysId && routeTimePills.length < 6;
    if ((linked || directSel || showClosePill) && !A.visual?.galacticOverlay && pts2d.length >= 4) {
      const dScreen = Math.hypot(pts2d[0][0] - pts2d.at(-1)[0], pts2d[0][1] - pts2d.at(-1)[1]);
      const minSpan = (linked || directSel) ? 115 : 165;
      if (dScreen > minSpan) {
        const mid = pts2d[Math.floor(pts2d.length * 0.5)];
        if (mid[0] > 80 && mid[0] < cam.vw - 80 && mid[1] > 80 && mid[1] < cam.vh - 80) {
          const lf = rGeo.leg;
          if (lf?.formula) {
            const pillCol = directSel ? "#fff2cc" : (isCorr ? "#7ef0b4" : (kind === "stable" ? "#66ebd0" : kd.color));
            const pillAlpha = (linked || directSel) ? 1.0 : lod.closeDetailAlpha * 0.82;
            routeTimePills.push({ x: mid[0], y: mid[1], text: `${lf.formula} сут.${kd.mult > 1 ? ` ×${kd.mult}` : ""}`, color: pillCol, alpha: pillAlpha });
          }
        }
      }
    }

    if (gpuRoutes && !directSel && !isCorr) continue;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts2d[0][0], pts2d[0][1]);
    for (let i = 1; i < pts2d.length; i++) ctx.lineTo(pts2d[i][0], pts2d[i][1]);

    if (active) {
      const hiCol = directSel ? "#fff2cc" : (isCorr ? "#7ef0b4" : (kind === "stable" ? vis.accentHex : kd.color));
      ctx.strokeStyle = hexToRgba(hiCol, gpuRoutes ? 0.34 : 0.24);
      ctx.lineWidth = directSel ? 5.5 : 4.5;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(hiCol, 0.94);
      ctx.lineWidth = directSel ? 1.85 : 1.5;
      ctx.setLineDash(kind === "perilous" || kind === "uncharted" ? [4, 5] : [7, 7]);
      ctx.lineDashOffset = dashShift;
      ctx.stroke();
    } else {
      const baseAlpha = dimProt ? 0.10 : focusSysId ? (isTrunk ? 0.34 : 0.25) : (isTrunk ? 0.54 : 0.38);
      const col = kind === "stable" ? vis.frostHex : kd.color;
      ctx.strokeStyle = hexToRgba(col, baseAlpha);
      ctx.lineWidth = isTrunk ? 1.3 : 1.0;
      if (r.gmOnly) ctx.setLineDash([2, 5]);
      else if (kind === "unstable") ctx.setLineDash([6, 6]);
      else if (kind === "perilous") ctx.setLineDash([3, 5]);
      else if (kind === "uncharted") ctx.setLineDash([1.5, 5.5]);
      else ctx.setLineDash([3, 6]);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const tp of routeTimePills) {
    ctx.save();
    if (tp.alpha !== undefined && tp.alpha < 0.99) ctx.globalAlpha = tp.alpha;
    drawPill(ov, ctx, tp.text, tp.x, tp.y, tp.color, "rgba(6, 9, 16, 0.88)", 9.2);
    ctx.restore();
  }

  // ── 4a. Торговые конвои и кометы ──
  if (!A.visual?.galacticOverlay && layers.routes !== false) {
    ctx.save();
    let rIdx = 0;
    for (const r of visRoutes) {
      if ((r.kind || "stable") !== "stable" && !(ovMode === "protectorate" && corridors?.has(r.id))) continue;
      const pa = nodes[r.a].pos, pb = nodes[r.b].pos;
      const info = routeByPair.get(`${r.a}|${r.b}`);
      if (!info) continue;
      const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      if (span < 70) continue;
      const yA = gpuRoutes ? systemWorldY(nodes[r.a], A) : 0;
      const yB = gpuRoutes ? systemWorldY(nodes[r.b], A) : 0;
      const archY = gpuRoutes ? (Math.max(yA, yB) + warpRouteArchHeight(span, cw) * 1.15) : 0;
      const convoyCnt = (keySysIds.has(r.a) || keySysIds.has(r.b)) ? 2 : 1;
      const speed = 18 / Math.max(160, span);
      const baseCol = (ovMode === "protectorate" && corridors?.has(r.id)) ? "#7ef0b4" : (isCoolTheme ? "#c4e4ff" : "#ffe6a6");
      for (let ci = 0; ci < convoyCnt; ci++) {
        const dir = ci === 0 ? 1 : -1;
        const phase = ((timeSec * speed + (rIdx * 0.317 + ci * 0.53)) % 1 + 1) % 1;
        const tHead = dir > 0 ? phase : (1 - phase);
        const fadeEnd = smoothstep(0.03, 0.14, tHead) * (1 - smoothstep(0.86, 0.97, tHead));
        if (fadeEnd <= 0.02) continue;
        const evalPt = (t, out) => {
          const mt = 1 - t;
          const ax = mt * mt * pa[0] + 2 * mt * t * info.cx + t * t * pb[0];
          const ay = mt * mt * pa[1] + 2 * mt * t * info.cy + t * t * pb[1];
          const wy = gpuRoutes ? (mt * mt * yA + 2 * mt * t * archY + t * t * yB) : 0;
          return cam.projectAtlas(ax, ay, wy, out);
        };
        const p0 = evalPt(tHead, _pA);
        if (!p0.visible) continue;
        const tailStep = dir * 0.038;
        const p1 = evalPt(clamp(tHead - tailStep, 0, 1), _pB);
        const p2 = evalPt(clamp(tHead - tailStep * 2.1, 0, 1), _pC);
        if (p1.depth > 10) {
          ctx.strokeStyle = hexToRgba(baseCol, 0.56 * fadeEnd);
          ctx.lineWidth = 1.65;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          if (p2.depth > 10) {
            ctx.strokeStyle = hexToRgba(baseCol, 0.24 * fadeEnd);
            ctx.lineWidth = 1.05;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(255, 250, 232, ${(0.92 * fadeEnd).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p0.x, p0.y, 1.9, 0, Math.PI * 2); ctx.fill();
      }
      rIdx++;
    }

    const comets = [
      { period: 26, offset: 4, ax0: cw * 0.08, ay0: ch * 0.14, ax1: cw * 0.44, ay1: ch * 0.06, wy: 26, col: "#b4e8ff" },
      { period: 34, offset: 19, ax0: cw * 0.92, ay0: ch * 0.88, ax1: cw * 0.58, ay1: ch * 0.96, wy: -18, col: "#ffdba4" }
    ];
    for (const cm of comets) {
      const cyc = ((timeSec + cm.offset) % cm.period) / cm.period;
      if (cyc > 0.36) continue;
      const u = cyc / 0.36;
      const env = smoothstep(0.0, 0.18, u) * (1 - smoothstep(0.76, 1.0, u));
      if (env <= 0.01) continue;
      const hx = cm.ax0 + (cm.ax1 - cm.ax0) * u;
      const hy = cm.ay0 + (cm.ay1 - cm.ay0) * u;
      const tx = cm.ax0 + (cm.ax1 - cm.ax0) * Math.max(0, u - 0.12);
      const ty = cm.ay0 + (cm.ay1 - cm.ay0) * Math.max(0, u - 0.12);
      const ph = cam.projectAtlas(hx, hy, cm.wy, _pA);
      const pt = cam.projectAtlas(tx, ty, cm.wy, _pB);
      if (ph.depth <= 10 || pt.depth <= 10 || (!ph.visible && !pt.visible)) continue;
      const g = ctx.createLinearGradient(ph.x, ph.y, pt.x, pt.y);
      g.addColorStop(0, hexToRgba(cm.col, 0.82 * env));
      g.addColorStop(0.35, hexToRgba(cm.col, 0.30 * env));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(ph.x, ph.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * env).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(ph.x, ph.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ── 4a2. Тактическая волна Ауспекса ──
  const auspex = state.auspex;
  if (auspex && Number.isFinite(auspex.ax) && Number.isFinite(auspex.ay)) {
    const nowMs = state.nowMs ?? performance.now();
    const prog = clamp((nowMs - auspex.t0) / Math.max(200, auspex.dur || 1650), 0, 1);
    if (prog < 1) {
      const ease = 1 - Math.pow(1 - prog, 2.4);
      const fade = smoothstep(0.0, 0.08, prog) * (1 - smoothstep(0.45, 1.0, prog));
      const radW = 24 + ease * 310;
      ctx.save();
      ctx.beginPath();
      const segs = 48;
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const pr = cam.projectAtlas(auspex.ax + Math.cos(a) * radW, auspex.ay + Math.sin(a) * radW, 3, _pA);
        if (pr.depth <= 10) continue;
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      if (started) {
        ctx.closePath();
        ctx.strokeStyle = hexToRgba(vis.accentHex, 0.72 * fade);
        ctx.lineWidth = 1.65;
        ctx.stroke();
      }
      const radInner = Math.max(12, radW * 0.76);
      ctx.beginPath();
      started = false;
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const pr = cam.projectAtlas(auspex.ax + Math.cos(a) * radInner, auspex.ay + Math.sin(a) * radInner, 3, _pA);
        if (pr.depth <= 10) continue;
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      if (started) {
        ctx.closePath();
        ctx.strokeStyle = hexToRgba(vis.frostHex, 0.34 * fade);
        ctx.lineWidth = 0.9;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = hexToRgba(vis.accentHex, 0.78 * fade);
      ctx.lineWidth = 1.25;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + ease * 0.45;
        const pA = cam.projectAtlas(auspex.ax + Math.cos(a) * (radW - 9), auspex.ay + Math.sin(a) * (radW - 9), 3, _pA);
        const pB = cam.projectAtlas(auspex.ax + Math.cos(a) * (radW + 5), auspex.ay + Math.sin(a) * (radW + 5), 3, _pB);
        if (pA.depth > 10 && pB.depth > 10) {
          ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // ── 4a3. Сетевые тактические пинги (Shift + ЛКМ) ──
  const pings = Array.isArray(state.pings) ? state.pings : [];
  if (pings.length) {
    const nowMs = state.nowMs ?? performance.now();
    for (const pg of pings) {
      const u = clamp((nowMs - pg.t0) / Math.max(500, pg.dur || 4200), 0, 1);
      if (u >= 1) continue;
      const pCen = cam.projectAtlas(pg.ax, pg.ay, 4, _pA);
      if (!pCen.visible) continue;
      const fade = 1 - smoothstep(0.55, 1.0, u);
      const ringWave = (u * 3.0) % 1;
      const radW = 16 + ringWave * 110;
      ctx.save();
      ctx.beginPath();
      let pingStarted = false;
      let pingAllFront = true;
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const pr = cam.projectAtlas(pg.ax + Math.cos(a) * radW, pg.ay + Math.sin(a) * radW, 4, _pB);
        if (pr.depth <= 10) { pingStarted = false; pingAllFront = false; continue; }
        if (!pingStarted) { ctx.moveTo(pr.x, pr.y); pingStarted = true; } else ctx.lineTo(pr.x, pr.y);
      }
      if (pingAllFront && pingStarted) ctx.closePath();
      ctx.strokeStyle = hexToRgba(pg.color || "#f0c86e", 0.85 * fade * (1 - ringWave * 0.65));
      ctx.lineWidth = 2.0;
      ctx.stroke();

      const sz = 11;
      ctx.strokeStyle = hexToRgba(pg.color || "#f0c86e", 0.94 * fade);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pCen.x - sz, pCen.y); ctx.lineTo(pCen.x - 4, pCen.y);
      ctx.moveTo(pCen.x + 4, pCen.y); ctx.lineTo(pCen.x + sz, pCen.y);
      ctx.moveTo(pCen.x, pCen.y - sz); ctx.lineTo(pCen.x, pCen.y - 4);
      ctx.moveTo(pCen.x, pCen.y + 4); ctx.lineTo(pCen.x, pCen.y + sz);
      ctx.stroke();

      const tag = pg.label ? `${pg.userName || "ПИНГ"}: ${pg.label}` : (pg.userName || "ПИНГ");
      ctx.globalAlpha = fade;
      drawPill(ov, ctx, tag.toUpperCase(), pCen.x, pCen.y - 20, pg.color || "#ffe29c", "rgba(8, 10, 18, 0.92)", 9.2);
      ctx.restore();
    }
  }

  // ── 4b. Кильватерный след последнего прыжка ──
  if (A.jump?.path?.length >= 2) {
    const wakeShip = fleet.find(f => f.id === A.jump.ship);
    if (wakeShip && wakeShip.sys === A.jump.path.at(-1)) {
      ctx.save();
      for (let i = 0; i < A.jump.path.length - 1; i++) {
        const idA = A.jump.path[i], idB = A.jump.path[i + 1];
        const pa = nodes[idA]?.pos, pb = nodes[idB]?.pos;
        if (!pa || !pb) continue;
        const hitR = routeByPair.get(`${idA}|${idB}`);
        const yA = gpuRoutes ? systemWorldY(nodes[idA], A) : 0;
        const yB = gpuRoutes ? systemWorldY(nodes[idB], A) : 0;
        const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
        const archY = gpuRoutes ? (Math.max(yA, yB) + warpRouteArchHeight(span, cw) * 1.15) : 0;
        ctx.beginPath();
        let wakeStarted = false;
        for (let s = 0; s <= 16; s++) {
          const t = s / 16, mt = 1 - t;
          const ax = hitR ? (mt * mt * pa[0] + 2 * mt * t * hitR.cx + t * t * pb[0]) : (pa[0] + (pb[0] - pa[0]) * t);
          const ay = hitR ? (mt * mt * pa[1] + 2 * mt * t * hitR.cy + t * t * pb[1]) : (pa[1] + (pb[1] - pa[1]) * t);
          const wy = gpuRoutes ? (mt * mt * yA + 2 * mt * t * archY + t * t * yB) : 0;
          const pr = cam.projectAtlas(ax, ay, wy, _pA);
          if (pr.depth <= 10) { wakeStarted = false; continue; }
          if (!wakeStarted) { ctx.moveTo(pr.x, pr.y); wakeStarted = true; } else ctx.lineTo(pr.x, pr.y);
        }
        ctx.strokeStyle = hexToRgba(wakeShip.color || "#c278ff", 0.62);
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = dashShift * 0.85;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ── 4c. Проложенный курс флота и превью при наведении ──
  const activePlan = (!ed && (D.plan || A.plan)) || null;
  if (activePlan?.legs?.length) {
    drawCourseLegs(ov, ctx, cam, activePlan.legs, nodes, routeByPair, {
      direct: !!activePlan.direct, color: activePlan.direct ? "#f0a050" : "#7ee6ff",
      dashShift, showTags: true, nodeYFn: n => (gpuRoutes ? systemWorldY(n, A) : 0)
    });
  }
  if (coursePreview?.legs?.length && D.course) {
    drawCourseLegs(ov, ctx, cam, coursePreview.legs, nodes, routeByPair, {
      direct: !coursePreview.viaRoutes, color: "#f6df98",
      dashShift, showTags: false, preview: true, nodeYFn: n => (gpuRoutes ? systemWorldY(n, A) : 0)
    });
  }

  // ── 4d. Дальномер ──
  if (D.ruler && D.rulerFrom && D.rulerTo && nodes[D.rulerFrom]?.pos && nodes[D.rulerTo]?.pos) {
    const ra = nodes[D.rulerFrom].pos, rb = nodes[D.rulerTo].pos;
    const p1 = cam.projectAtlas(ra[0], ra[1], gpuRoutes ? systemWorldY(nodes[D.rulerFrom], A) : 0, _pA);
    const p2 = cam.projectAtlas(rb[0], rb[1], gpuRoutes ? systemWorldY(nodes[D.rulerTo], A) : 0, _pB);
    if (p1.depth > 10 && p2.depth > 10 && (p1.visible || p2.visible)) {
      const dPx = Math.round(dist(ra, rb));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = "#f2d68a";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5 - 12;
      drawPill(ov, ctx, `${dPx} ед.`, mx, my, "#f4dd9c", "rgba(7, 10, 18, 0.92)");
      ctx.restore();
    }
  }

  return routeByPair;
}
