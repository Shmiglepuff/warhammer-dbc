// module/apps/sector/webway/webway-canvas.mjs
// Фасад 2D Canvas рендерера «Атласа Паутины» в золотисто-белой эстетике
// Призрачной Кости, с pan/zoom, хит-тестами, визуализацией габаритов коридоров,
// скрытых нексус-нитей, замаскированных тупиков, зон стабильности и маршрутизации.

import { WEBWAY_NODE_KINDS, WEBWAY_STABILITY, WEBWAY_ZONE_KINDS } from "./webway-catalog.mjs";
import { drawNodeTarget, layoutLabels, paintLabels } from "./overlay/node-labels.mjs";
import { canConnectNexusLink } from "./webway-model.mjs";
import {
  edgeControlPoint, quadPoint, distToEdge,
  screenToWebway, webwayToScreen, hitTestWebway, fitWebwayCamera
} from "./canvas/canvas-geometry.mjs";
import {
  drawEditorPill2D, drawBackdrop, drawZones, drawEdges, drawNodes
} from "./canvas/canvas-layers.mjs";

export {
  edgeControlPoint, quadPoint, distToEdge,
  screenToWebway, webwayToScreen, hitTestWebway, fitWebwayCamera
};

/** Главная функция кадра Canvas2D Паутины. */
export function renderWebwayCanvas(canvas, W, view, state = {}) {
  if (!canvas || !W || !view) return;
  let cw = state.stageW || 0;
  let ch = state.stageH || 0;
  if (cw < 20 || ch < 20) {
    const rect = canvas.getBoundingClientRect();
    cw = Math.max(100, Math.round(rect.width));
    ch = Math.max(100, Math.round(rect.height));
  }
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cam = state.cam || fitWebwayCamera(W, cw, ch);
  const timeSec = state.timeSec || 0;

  drawBackdrop(ctx, cw, ch, cam, W, timeSec, state.layers);

  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.5);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const showLabels = state.layers?.labels !== false;
  const showHidden = Boolean(state.showHidden);
  const tool = state.tool || "select";
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  drawZones(ctx, view, state.sel, cam, showLabels, { showHidden, layers: state.layers });
  drawEdges(ctx, view, {
    sel: state.sel,
    hover: state.hover,
    pathResult: state.pathResult,
    intelHighlight: state.intelHighlight,
    showHidden,
    timeSec,
    cam,
    layers: state.layers,
    tool,
    stability: state.stability
  });

  // Призрачный предпросмотр постановки узла (+ авто-связь) в 2D-схеме
  let screenPill = null;
  if (state.ghost3d && tool === "node") {
    const g = state.ghost3d;
    const kd = WEBWAY_NODE_KINDS[state.nodeKind] || WEBWAY_NODE_KINDS.webwayGate;
    const col = kd.color || "#c8962e";
    if (g.autoLinkId) {
      const near = byId.get(g.autoLinkId);
      if (near) {
        ctx.save();
        ctx.strokeStyle = "#1e7e8c";
        ctx.lineWidth = 2.4 / Math.max(0.45, cam.zoom);
        ctx.setLineDash([7 / cam.zoom, 5 / cam.zoom]);
        ctx.beginPath();
        ctx.moveTo(near.x, near.y);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    const gr = (kd.radius || 16) + 3;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4 / Math.max(0.45, cam.zoom);
    ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
    ctx.beginPath();
    ctx.arc(g.x, g.y, gr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 4 / Math.max(0.5, cam.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const ps = webwayToScreen(g.x, g.y, cam, cw, ch);
    screenPill = { x: ps.x, y: ps.y + gr * cam.zoom + 18, text: `+ ${kd.label}`, border: col };
  }

  // Предпросмотр рисуемого коридора (прилипание к целевому узлу + проверка Нексус-линии!)
  if (state.corridorFrom && state.cursor) {
    const fromNode = byId.get(state.corridorFrom);
    if (fromNode) {
      const hovTarget = (state.hover?.kind === "node" && state.hover.id !== fromNode.id)
        ? byId.get(state.hover.id)
        : null;
      const tx = hovTarget ? hovTarget.x : state.cursor.x;
      const ty = hovTarget ? hovTarget.y : state.cursor.y;
      const nexusInvalid = Boolean(hovTarget && state.corridorNexus && !canConnectNexusLink(fromNode, hovTarget));
      const lineCol = nexusInvalid ? "#d62854" : (hovTarget ? "#159a74" : "#1e7e8c");
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = (hovTarget ? 3.6 : 3.0) / Math.max(0.5, cam.zoom);
      ctx.setLineDash(hovTarget && !nexusInvalid ? [] : [8 / cam.zoom, 6 / cam.zoom]);
      ctx.beginPath();
      ctx.moveTo(fromNode.x, fromNode.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      if (hovTarget) {
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(tx, ty, (WEBWAY_NODE_KINDS[hovTarget.kind]?.radius || 16) + 9, 0, Math.PI * 2);
        ctx.stroke();
        const ps = webwayToScreen(tx, ty, cam, cw, ch);
        screenPill = {
          x: ps.x,
          y: ps.y - 30,
          text: nexusInvalid ? "Нексус-линия: только Нексус ↔ Врата Паутины" : `Соединить → ${hovTarget.name}`,
          bg: nexusInvalid ? "rgba(62, 14, 26, 0.96)" : "rgba(12, 38, 36, 0.94)",
          border: lineCol
        };
      }
      ctx.restore();
    }
  }

  // Предпросмотр рисуемого овала зоны (с реальным поворотом!)
  if (state.draftZone) {
    const dz = state.draftZone;
    const def = WEBWAY_ZONE_KINDS[dz.kind] || WEBWAY_ZONE_KINDS.breached;
    const rot = Number(dz.rot ?? state.zoneRot) || 0;
    ctx.save();
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.4 / Math.max(0.5, cam.zoom);
    ctx.setLineDash([7 / cam.zoom, 5 / cam.zoom]);
    ctx.beginPath();
    ctx.ellipse(dz.x, dz.y, Math.max(40, dz.rx), Math.max(30, dz.ry), rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    const ps = webwayToScreen(dz.x, dz.y, cam, cw, ch);
    screenPill = { x: ps.x, y: ps.y - 22, text: `${def.short} · ${Math.round(dz.rx)}×${Math.round(dz.ry)}`, border: def.stroke };
  }

  const projected = drawNodes(ctx, view, cam, cw, ch, state);
  ctx.restore();
  for (const it of projected) drawNodeTarget(ctx, it, state);
  const occupied = [
    { x1: 0, y1: 0, x2: cw, y2: state.hudHeight || 46 },
    { x1: 0, y1: ch - 46, x2: cw, y2: ch }
  ];
  const labelBoxes = paintLabels(ctx, layoutLabels(ctx, projected, cw, ch, state, occupied, cam.zoom > 0.52));

  // Чёткая экранная подсказка активной кисти (Ластик / Туман / Стабильность) поверх 2D-схемы
  if (!screenPill && state.hover && ["erase", "fog", "stability"].includes(tool)) {
    const hov = state.hover;
    if (hov.kind === "node") {
      const hn = byId.get(hov.id);
      if (hn) {
        const ps = webwayToScreen(hn.x, hn.y, cam, cw, ch);
        const hidden = hn.gmOnly || (!hn.revealed && !hn.scoutedByTerminal);
        screenPill = {
          x: ps.x, y: ps.y - 28,
          text: tool === "erase"
            ? `Удалить «${hn.name}»`
            : tool === "fog"
              ? (hidden ? `Открыть «${hn.name}»` : `Скрыть «${hn.name}»`)
              : `→ ${WEBWAY_STABILITY[state.stability]?.label || ""}`,
          bg: tool === "erase" ? "rgba(62, 14, 26, 0.96)" : "rgba(18, 13, 8, 0.94)",
          border: tool === "erase" ? "#ff5c84" : (tool === "fog" ? "#a8bcff" : (WEBWAY_STABILITY[state.stability]?.color || "#f5d276"))
        };
      }
    } else if (hov.kind === "edge") {
      const he = view.edges.find(e => e.id === hov.id);
      const a = he ? byId.get(he.a) : null;
      const b = he ? byId.get(he.b) : null;
      if (he && a && b) {
        const ctrl = edgeControlPoint(a, b, he.bend);
        const mid = quadPoint(a, ctrl, b, 0.5);
        const ps = webwayToScreen(mid.x, mid.y, cam, cw, ch);
        screenPill = {
          x: ps.x, y: ps.y - 18,
          text: tool === "erase"
            ? "Удалить коридор"
            : tool === "fog"
              ? ((he.gmOnly || !he.revealed) ? "Открыть коридор" : "Скрыть коридор")
              : `→ ${WEBWAY_STABILITY[state.stability]?.label || ""}`,
          bg: tool === "erase" ? "rgba(62, 14, 26, 0.96)" : "rgba(18, 13, 8, 0.94)",
          border: tool === "erase" ? "#ff5c84" : (tool === "fog" ? "#a8bcff" : (WEBWAY_STABILITY[state.stability]?.color || "#f5d276"))
        };
      }
    } else if (hov.kind === "zone" && (tool === "erase" || tool === "fog")) {
      const hz = view.zones.find(z => z.id === hov.id);
      if (hz) {
        const ps = webwayToScreen(hz.x, hz.y, cam, cw, ch);
        screenPill = {
          x: ps.x, y: ps.y - 18,
          text: tool === "erase" ? `Удалить зону «${hz.name}»` : ((hz.gmOnly || !hz.revealed) ? "Открыть зону" : "Скрыть зону"),
          bg: tool === "erase" ? "rgba(62, 14, 26, 0.96)" : "rgba(18, 13, 8, 0.94)",
          border: tool === "erase" ? "#ff5c84" : "#a8bcff"
        };
      }
    }
  }
  if (screenPill) {
    drawEditorPill2D(ctx, screenPill.x, screenPill.y, screenPill.text, cw, ch, screenPill);
  }
  return labelBoxes;
}
