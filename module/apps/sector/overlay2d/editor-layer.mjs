// module/apps/sector/overlay2d/editor-layer.mjs
// Слой ГМ-редактора в 2D-оверлее: кисть-лента, овал, черновики полигонов/маршрутов и ручки вершин.

import { ZONE_KINDS, ROUTE_KINDS, D, findShape } from "../state-storage.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import { strokeToRibbonPoly, ellipseToPoly, polyCentroid, translatePoly } from "../editor-shapes.mjs";
import { traceProjectedPoly, computeArcLabelGeometry } from "./primitives.mjs";

const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

export function drawEditorLayer(ov, ctx, cam, A, nodes, vis, hover, dragPrev) {
  // 1. Превью кисти-ленты или быстрого овала при зажатой ЛКМ
  if (dragPrev?.mode === "brush" && dragPrev.pts?.length) {
    const col = dragPrev.color || vis.accentHex || "#9844e8";
    const ribbon = strokeToRibbonPoly(dragPrev.pts, dragPrev.width || D.brushWidth || 56);
    ctx.save();
    if (ribbon.length >= 3) {
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, ribbon, true)) {
        ctx.fillStyle = hexToRgba(col, 0.24);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(col, 0.96);
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    let st = false;
    for (const pt of dragPrev.pts) {
      const pr = cam.projectAtlas(pt[0], pt[1], 0, _pA);
      if (pr.depth <= 10) continue;
      if (!st) { ctx.moveTo(pr.x, pr.y); st = true; }
      else ctx.lineTo(pr.x, pr.y);
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  } else if (dragPrev?.mode === "oval" && dragPrev.p0 && dragPrev.p1) {
    const col = dragPrev.color || vis.accentHex || "#9844e8";
    const oval = ellipseToPoly(dragPrev.p0, dragPrev.p1, 10);
    ctx.save();
    ctx.beginPath();
    if (traceProjectedPoly(ctx, cam, oval, true)) {
      ctx.fillStyle = hexToRgba(col, 0.22);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(col, 0.96);
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Черновик рисуемого полигона по точкам
  if (D.pts?.length) {
    const draftCol = D.tool === "zone" ? (ZONE_KINDS[D.zoneKind]?.color || "#f5d782") : "#f5d782";
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    ctx.save();
    if (pv.length >= 3) {
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, pv, true)) {
        ctx.fillStyle = hexToRgba(draftCol, 0.16);
        ctx.fill();
      }
    }
    ctx.beginPath();
    let started = false;
    for (const pt of pv) {
      const pr = cam.projectAtlas(pt[0], pt[1], 0, _pA);
      if (pr.depth <= 10) continue;
      if (!started) { ctx.moveTo(pr.x, pr.y); started = true; }
      else ctx.lineTo(pr.x, pr.y);
    }
    ctx.strokeStyle = draftCol;
    ctx.lineWidth = 1.9;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    const pr0 = cam.projectAtlas(D.pts[0][0], D.pts[0][1], 0, _pA);
    const prCur = D.cursor ? cam.projectAtlas(D.cursor[0], D.cursor[1], 0, _pB) : null;
    const nearClose = D.pts.length >= 3 && prCur && Math.hypot(prCur.x - pr0.x, prCur.y - pr0.y) < 22;
    if (nearClose) {
      ctx.beginPath();
      ctx.arc(pr0.x, pr0.y, 13, 0, Math.PI * 2);
      ctx.strokeStyle = "#7cf2b4";
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    for (let i = 0; i < D.pts.length; i++) {
      const pr = cam.projectAtlas(D.pts[i][0], D.pts[i][1], 0, _pA);
      ctx.fillStyle = i === 0 ? "#7cf2b4" : "#f5d782";
      ctx.strokeStyle = "#060810";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, i === 0 ? (nearClose ? 8.0 : 6.5) : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Черновик варп-маршрута
  if (D.routeFrom && D.cursor && nodes[D.routeFrom]?.pos) {
    const rk = ROUTE_KINDS[D.routeKind] || ROUTE_KINDS.stable;
    const a = nodes[D.routeFrom].pos;
    const p1 = cam.projectAtlas(a[0], a[1], 0, _pA);
    const p2 = cam.projectAtlas(D.cursor[0], D.cursor[1], 0, _pB);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = rk.color || "#f6dc8a";
    ctx.lineWidth = 2.2;
    ctx.setLineDash(D.routeKind === "stable" ? [] : [7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hover?.k === "system" && hover.id !== D.routeFrom && nodes[hover.id]?.pos) {
      const pt = cam.projectAtlas(nodes[hover.id].pos[0], nodes[hover.id].pos[1], 0, _pA);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 20, 0, Math.PI * 2);
      ctx.strokeStyle = rk.color || "#7cf2b4";
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Прямые манипуляторы выбранной фигуры
  if (D.editShape && D.tool === "select") {
    const shp = findShape(A, D.editShape.kind, D.editShape.id);
    if (shp?.poly?.length) {
      let livePoly;
      if (dragPrev?.mode === "move-shape") {
        livePoly = translatePoly(shp.poly, dragPrev.dx || 0, dragPrev.dy || 0);
      } else if (dragPrev?.mode === "mid" && Number.isInteger(dragPrev.edgeIdx) && dragPrev.atlasPos) {
        livePoly = shp.poly.slice();
        livePoly.splice(dragPrev.edgeIdx + 1, 0, dragPrev.atlasPos);
      } else {
        livePoly = shp.poly.map((pt, idx) =>
          (dragPrev?.mode === "vtx" && dragPrev.vtxIdx === idx && dragPrev.atlasPos) ? dragPrev.atlasPos : pt
        );
      }
      ctx.save();
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, livePoly, true)) {
        ctx.strokeStyle = hexToRgba(vis.accentHex, 0.96);
        ctx.lineWidth = 2.0;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      if (dragPrev?.mode !== "move-shape" && dragPrev?.mode !== "mid") {
        const n = livePoly.length;
        for (let i = 0; i < n; i++) {
          const pA = livePoly[i], pB = livePoly[(i + 1) % n];
          const prA = cam.projectAtlas(pA[0], pA[1], 0, _pA);
          const prB = cam.projectAtlas(pB[0], pB[1], 0, _pB);
          if (!prA.visible && !prB.visible) continue;
          if (Math.hypot(prB.x - prA.x, prB.y - prA.y) < 28) continue;
          const mx = (prA.x + prB.x) * 0.5, my = (prA.y + prB.y) * 0.5;
          const isHovMid = hover?.k === "mid" && hover.i === i;
          ctx.fillStyle = isHovMid ? "rgba(124, 242, 180, 0.95)" : "rgba(10, 16, 26, 0.82)";
          ctx.strokeStyle = isHovMid ? "#ffffff" : hexToRgba(vis.accentHex, 0.72);
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(mx, my, isHovMid ? 6.5 : 5.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = isHovMid ? "#050910" : "#e8f0ff";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(mx - 2.6, my); ctx.lineTo(mx + 2.6, my);
          ctx.moveTo(mx, my - 2.6); ctx.lineTo(mx, my + 2.6);
          ctx.stroke();
          ov.hits.mids.push({ k: "mid", i, x: mx, y: my, r: 10 });
        }
      }

      for (let i = 0; i < livePoly.length; i++) {
        const pr = cam.projectAtlas(livePoly[i][0], livePoly[i][1], 0, _pA);
        if (!pr.visible) continue;
        const isHovVtx = hover?.k === "vtx" && hover.i === i;
        ctx.fillStyle = isHovVtx ? "#ffffff" : "#f5d782";
        ctx.strokeStyle = "#080b14";
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, isHovVtx ? 7.6 : 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ov.hits.vtx.push({ k: "vtx", i, x: pr.x, y: pr.y, r: 13 });
      }

      const ctr = polyCentroid(livePoly);
      const prC = cam.projectAtlas(ctr[0], ctr[1], 0, _pA);
      if (prC.visible) {
        const isHovMove = hover?.k === "move-shape" || dragPrev?.mode === "move-shape";
        ctx.fillStyle = isHovMove ? vis.accentHex : "rgba(8, 13, 22, 0.90)";
        ctx.strokeStyle = isHovMove ? "#ffffff" : vis.accentHex;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(prC.x, prC.y, isHovMove ? 12 : 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = isHovMove ? "#050912" : "#f4f7ff";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(prC.x - 5.2, prC.y); ctx.lineTo(prC.x + 5.2, prC.y);
        ctx.moveTo(prC.x, prC.y - 5.2); ctx.lineTo(prC.x, prC.y + 5.2);
        ctx.stroke();
        ov.hits.moveGrip = { k: "move-shape", id: D.editShape.id, x: prC.x, y: prC.y, r: 15 };
      }
      ctx.restore();
    }
  }

  // 5. Прямые манипуляторы подписи (перенос, изгиб дуги ◆ и поворот ↻)
  const lm = ov.hits.activeLabelMeta;
  if (lm && D.tool === "select") {
    const geom = computeArcLabelGeometry(lm.cx, lm.cy, lm.w, lm.curve, lm.angle, 1);
    const col = "#7cf2b4";
    const acc = vis.accentHex || "#f5d782";
    const isHovCurve = hover?.k === "label-curve" || dragPrev?.mode === "label-curve";
    const isHovRot = hover?.k === "label-rot" || dragPrev?.mode === "label-rot";
    const isHovMove = hover?.k === "label-move" || dragPrev?.mode === "area-label" || dragPrev?.mode === "label";
    ctx.save();

    // Пунктирная направляющая линия вдоль базовой линии подписи
    ctx.strokeStyle = hexToRgba(col, 0.45);
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 4]);
    const pL = geom.toWorld(-geom.halfW, 0);
    const pR = geom.toWorld(geom.halfW, 0);
    ctx.beginPath();
    ctx.moveTo(pL[0], pL[1]);
    ctx.lineTo(pR[0], pR[1]);
    ctx.stroke();

    // Стержень к ручке изгиба ◆
    ctx.strokeStyle = hexToRgba(col, isHovCurve ? 0.95 : 0.70);
    ctx.beginPath();
    ctx.moveTo(geom.curveHandle.baseX, geom.curveHandle.baseY);
    ctx.lineTo(geom.curveHandle.x, geom.curveHandle.y);
    ctx.stroke();

    // Стержень к ручке поворота ↻
    ctx.strokeStyle = hexToRgba(acc, isHovRot ? 0.95 : 0.65);
    ctx.beginPath();
    ctx.moveTo(geom.rotHandle.baseX, geom.rotHandle.baseY);
    ctx.lineTo(geom.rotHandle.x, geom.rotHandle.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ручка переноса подписи (слева — ✥; также можно тянуть прямо за сам текст)
    const mv = geom.moveHandle;
    ctx.fillStyle = isHovMove ? acc : "rgba(7, 12, 22, 0.92)";
    ctx.strokeStyle = isHovMove ? "#ffffff" : acc;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(mv.x, mv.y, isHovMove ? 9.5 : 8.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = isHovMove ? "#050912" : "#f4f7ff";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(mv.x - 4, mv.y); ctx.lineTo(mv.x + 4, mv.y);
    ctx.moveTo(mv.x, mv.y - 4); ctx.lineTo(mv.x, mv.y + 4);
    ctx.stroke();
    ov.hits.labelMoveGrip = {
      k: "label-move", targetKind: lm.k, id: lm.id,
      x: mv.x, y: mv.y, r: 13, meta: lm
    };

    // Ручка изгиба дуги (сверху — ромб ◆)
    const chPt = geom.curveHandle;
    const dr = isHovCurve ? 8.5 : 7.0;
    ctx.fillStyle = isHovCurve ? "#ffffff" : col;
    ctx.strokeStyle = "#060a12";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(chPt.x, chPt.y - dr);
    ctx.lineTo(chPt.x + dr, chPt.y);
    ctx.lineTo(chPt.x, chPt.y + dr);
    ctx.lineTo(chPt.x - dr, chPt.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ov.hits.labelCurveGrip = {
      k: "label-curve", targetKind: lm.k, id: lm.id,
      x: chPt.x, y: chPt.y, r: 13, meta: lm, upNormal: geom.upNormal
    };

    // Ручка поворота (справа — кружок ↻)
    const rh = geom.rotHandle;
    ctx.fillStyle = isHovRot ? "#ffffff" : acc;
    ctx.strokeStyle = "#060a12";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rh.x, rh.y, isHovRot ? 7.6 : 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ov.hits.labelRotGrip = {
      k: "label-rot", targetKind: lm.k, id: lm.id,
      x: rh.x, y: rh.y, r: 13, meta: lm
    };

    // Компактная подсказка значений при наведении или перетаскивании
    if (isHovCurve || isHovRot) {
      const tip = isHovCurve
        ? `ИЗГИБ: ${lm.curve > 0 ? "+" : ""}${Math.round(lm.curve)}`
        : `УГОЛ: ${Math.round(lm.angle)}°`;
      const tx = isHovCurve ? chPt.x : rh.x;
      const ty = (isHovCurve ? chPt.y : rh.y) - 17;
      ctx.font = `700 10px monospace`;
      const tw = ctx.measureText(tip).width + 12;
      ctx.fillStyle = "rgba(4, 8, 16, 0.94)";
      ctx.strokeStyle = isHovCurve ? col : acc;
      ctx.lineWidth = 1.0;
      ctx.fillRect(tx - tw * 0.5, ty - 9, tw, 18);
      ctx.strokeRect(tx - tw * 0.5, ty - 9, tw, 18);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tip, tx, ty);
    }

    ctx.restore();
  }
}
