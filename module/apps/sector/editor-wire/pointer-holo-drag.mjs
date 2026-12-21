// module/apps/sector/editor-wire/pointer-holo-drag.mjs
// Интерактивное перетаскивание, рисование областей, правка подписей и завершение жестов в 3D-Гололите сектора.

import { esc } from "../../../helpers/html.mjs";
import { moveShipFree } from "../../sector-fleet.mjs";
import { ZONE_KINDS, D, RT, CB, editing, atlas, atlasRaw, saveAtlas, findShape, isGmView } from "../state-storage.mjs";
import { assignRegions, fleetRequest } from "../systems-ctx.mjs";
import { cancelViewAnim } from "../map-render.mjs";
import {
  holoCamera, holoWake, holoScreenToAtlas, holoHitTest,
  holoSetHover, holoSetDragPreview, holoSetCoursePreview
} from "../map-hololith.mjs";
import { emitSectorPing } from "../holo-pings.mjs";
import { playAuspexPing } from "../holo-audio.mjs";
import { onMapClick, createShapeFromPoly, pushEditUndo } from "../editor-map-actions.mjs";
import { strokeToRibbonPoly, ellipseToPoly, translatePoly } from "../editor-shapes.mjs";
import { clampLabelCurve, clampLabelAngle, isAtlasLabelLocked, canDragAtlasLabel } from "../overlay2d/primitives.mjs";
import { findSnapSystem } from "./pointer-svg-drag.mjs";

export function startHoloPointerDown(el, stage, ev, st) {
  if (ev.button !== 0 && ev.button !== 2) return;
  cancelViewAnim();
  const cam = holoCamera();
  cam.stopMomentum();
  const p = holoScreenToAtlas(el, ev.clientX, ev.clientY);
  const hit = holoHitTest(el, ev.clientX, ev.clientY);
  const rawA = atlasRaw();
  let origPos = null;
  const labelMeta = hit?.meta || null;
  if (hit?.k === "system") origPos = rawA?.pos?.[hit.id] ? [...rawA.pos[hit.id]] : null;
  else if (hit?.k === "label") {
    const lb = (rawA?.labels || []).find(x => x.id === hit.id);
    if (lb) origPos = [lb.x, lb.y];
  } else if (labelMeta?.atlasPos) {
    origPos = [...labelMeta.atlasPos];
  }
  let mode = "holo-pan";
  let stroke = null;
  const isAreaTool = ["zone", "subsector", "sector"].includes(D.tool);
  const drawMode = D.drawMode || "brush";
  if (ev.button === 2 || (ev.button === 0 && ev.shiftKey)) {
    mode = "holo-orbit";
  } else {
    const canDragShip = hit?.k === "ship" && (!editing() || D.tool === "select")
      && (isGmView() || !!RT.ctx?.fleetById?.[hit.id]?.canMove);
    if (canDragShip) mode = "holo-ship";
    else if (editing() && D.tool === "select" && hit?.k === "label-curve" && canDragAtlasLabel(rawA, D.sel, hit.targetKind, hit.id)) mode = "holo-label-curve";
    else if (editing() && D.tool === "select" && hit?.k === "label-rot" && canDragAtlasLabel(rawA, D.sel, hit.targetKind, hit.id)) mode = "holo-label-rot";
    else if (editing() && D.tool === "select" && hit?.k === "label-move" && canDragAtlasLabel(rawA, D.sel, hit.targetKind, hit.id)) mode = "holo-area-label";
    else if (editing() && D.editShape && hit?.k === "vtx") mode = "holo-vtx";
    else if (editing() && D.editShape && hit?.k === "mid") mode = "holo-mid";
    else if (editing() && D.editShape && hit?.k === "move-shape") mode = "holo-move-shape";
    else if (editing() && isAreaTool && drawMode === "brush") {
      mode = "holo-brush";
      stroke = [[Math.round(p[0]), Math.round(p[1])]];
    } else if (editing() && isAreaTool && drawMode === "oval") {
      mode = "holo-oval";
    } else if (editing() && D.tool === "select") {
      if (hit?.k === "system") mode = "holo-sys";
      else if (hit?.k === "label" && canDragAtlasLabel(rawA, D.sel, "label", hit.id)) mode = "holo-label";
      else if (hit?.onLabel && (hit.k === "subsector" || hit.k === "zone") && canDragAtlasLabel(rawA, D.sel, hit.k, hit.id)) mode = "holo-area-label";
    }
  }
  st.cancelHoloDragMove();
  st.clearMapHover?.(false);
  holoSetHover(null);
  holoSetCoursePreview(null);
  const stageRect = stage.getBoundingClientRect();
  st.holoRect = stageRect;
  st.holoRectAt = performance.now();
  const wrapEl = el.querySelector(".sx-mapwrap");
  const wrapRect = wrapEl ? wrapEl.getBoundingClientRect() : stageRect;
  D.drag = {
    holo: true, button: ev.button, shift: Boolean(ev.shiftKey), start: [ev.clientX, ev.clientY],
    last: [ev.clientX, ev.clientY], lastAt: st.holoRectAt,
    stageRect, wrapRect,
    p0: p, origPos, labelMeta, moved: false, tgt: hit, mode, stroke
  };
  stage.setPointerCapture(ev.pointerId);
}

export function moveHoloDrag(el, ev, st) {
  const stage = st.holoOf();
  if (!stage) return;
  const dxTotal = ev.clientX - D.drag.start[0], dyTotal = ev.clientY - D.drag.start[1];
  if (!D.drag.moved && Math.hypot(dxTotal, dyTotal) < 4) return;
  D.drag.moved = true;
  const r = D.drag.stageRect || stage.getBoundingClientRect();
  const m = D.drag.mode;
  if (m === "holo-pan" || m === "holo-orbit") {
    st.scheduleHoloDragMove({ clientX: ev.clientX, clientY: ev.clientY, r });
    return;
  }
  const now = performance.now();
  const cam = holoCamera();
  const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
  if (m === "holo-ship") {
    const ap = cam.screenToAtlas(sx, sy);
    const snapR = Math.max(48, cam.visibleAtlasWidth() * 0.04);
    const snap = findSnapSystem(ap, snapR);
    holoSetDragPreview({ mode: "ship", id: D.drag.tgt.id, screenPos: [sx, sy], snapSysId: snap?.id || "" });
    const card = el.querySelector(".sx-hovercard");
    const dragShip = RT.ctx?.fleetById?.[D.drag.tgt.id];
    if (card && dragShip) {
      if (snap && (snap.id !== dragShip.sys || dragShip.inWarp)) {
        const sk = `${dragShip.id}:${snap.id}`;
        if (st.shipDragCardKey !== sk) {
          st.shipDragCardKey = sk;
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(dragShip.name)} → ${esc(snap.name)}</b><i class="hc-hint">отпустите — переместить без проверки</i>`;
          st.shipDragCardW = card.offsetWidth || 210;
          st.shipDragCardH = card.offsetHeight || 52;
        }
        const wr = D.drag.wrapRect || r;
        card.style.left = `${Math.min(ev.clientX - wr.left + 16, wr.width - st.shipDragCardW - 8)}px`;
        card.style.top = `${Math.min(ev.clientY - wr.top + 14, wr.height - st.shipDragCardH - 8)}px`;
      } else if (st.shipDragCardKey) {
        st.shipDragCardKey = "";
        card.classList.remove("on");
      }
    }
  } else if (m === "holo-sys" || m === "holo-label") {
    const ap = cam.screenToAtlas(sx, sy);
    const nx = D.drag.origPos ? D.drag.origPos[0] + (ap[0] - D.drag.p0[0]) : ap[0];
    const ny = D.drag.origPos ? D.drag.origPos[1] + (ap[1] - D.drag.p0[1]) : ap[1];
    holoSetDragPreview({ mode: m === "holo-sys" ? "sys" : "label", id: D.drag.tgt.id, atlasPos: [nx, ny] });
  } else if (m === "holo-area-label") {
    const ap = cam.screenToAtlas(sx, sy);
    const kind = D.drag.tgt?.targetKind || D.drag.tgt?.k || D.drag.labelMeta?.k || "";
    const nx = D.drag.origPos ? D.drag.origPos[0] + (ap[0] - D.drag.p0[0]) : ap[0];
    const ny = D.drag.origPos ? D.drag.origPos[1] + (ap[1] - D.drag.p0[1]) : ap[1];
    D.drag.livePos = [nx, ny];
    holoSetDragPreview({ mode: "area-label", kind, id: D.drag.tgt.id, atlasPos: [nx, ny] });
  } else if (m === "holo-label-curve") {
    const lm = D.drag.labelMeta;
    const kind = D.drag.tgt?.targetKind || lm?.k || "";
    const up = D.drag.tgt?.upNormal || [0, -1];
    const deltaUp = (ev.clientX - D.drag.start[0]) * up[0] + (ev.clientY - D.drag.start[1]) * up[1];
    const nextCurve = clampLabelCurve((lm?.curve || 0) + deltaUp * 1.15, true);
    D.drag.liveCurve = nextCurve;
    holoSetDragPreview({ mode: "label-curve", kind, id: D.drag.tgt.id, curve: nextCurve });
  } else if (m === "holo-label-rot") {
    const lm = D.drag.labelMeta;
    const kind = D.drag.tgt?.targetKind || lm?.k || "";
    const nextAngle = clampLabelAngle(Math.atan2(sy - (lm?.cy ?? sy), sx - (lm?.cx ?? sx)) * 180 / Math.PI, true);
    D.drag.liveAngle = nextAngle;
    holoSetDragPreview({ mode: "label-rot", kind, id: D.drag.tgt.id, angle: nextAngle });
  } else if (m === "holo-vtx" && D.editShape) {
    const ap = cam.screenToAtlas(sx, sy);
    holoSetDragPreview({ mode: "vtx", vtxIdx: D.drag.tgt.i, atlasPos: [ap[0], ap[1]] });
  } else if (m === "holo-mid" && D.editShape) {
    const ap = cam.screenToAtlas(sx, sy);
    holoSetDragPreview({ mode: "mid", edgeIdx: D.drag.tgt.i, atlasPos: [ap[0], ap[1]] });
  } else if (m === "holo-move-shape" && D.editShape) {
    const ap = cam.screenToAtlas(sx, sy);
    holoSetDragPreview({ mode: "move-shape", dx: ap[0] - D.drag.p0[0], dy: ap[1] - D.drag.p0[1] });
  } else if (m === "holo-brush") {
    const ap = cam.screenToAtlas(sx, sy);
    const lastPt = D.drag.stroke[D.drag.stroke.length - 1];
    if (!lastPt || Math.hypot(ap[0] - lastPt[0], ap[1] - lastPt[1]) >= 10) {
      D.drag.stroke.push([Math.round(ap[0]), Math.round(ap[1])]);
    }
    const col = D.tool === "zone" ? (ZONE_KINDS[D.zoneKind]?.color || "#9844e8") : "#f5d782";
    holoSetDragPreview({ mode: "brush", pts: D.drag.stroke, width: D.brushWidth || 56, color: col });
  } else if (m === "holo-oval") {
    const ap = cam.screenToAtlas(sx, sy);
    const col = D.tool === "zone" ? (ZONE_KINDS[D.zoneKind]?.color || "#9844e8") : "#f5d782";
    holoSetDragPreview({ mode: "oval", p0: D.drag.p0, p1: ap, color: col });
  }
  D.drag.last = [ev.clientX, ev.clientY];
  D.drag.lastAt = now;
}

export async function commitHoloPointerUp(el, ev, st) {
  st.flushHoloDragMoveNow();
  const drag = D.drag;
  D.drag = null;
  st.shipDragCardKey = "";
  holoSetDragPreview(null);
  el.querySelector(".sx-hovercard")?.classList.remove("on");
  const p = holoScreenToAtlas(el, ev.clientX, ev.clientY);
  const t = drag.tgt;
  if (drag.moved) {
    if (drag.mode === "holo-orbit" && drag.button === 2) {
      st.holoOrbitSuppressedMenu = true;
      setTimeout(() => { st.holoOrbitSuppressedMenu = false; }, 120);
      return;
    }
    if (drag.mode === "holo-pan" || drag.mode === "holo-orbit") return;
    if (drag.mode === "holo-ship") {
      const snapR = Math.max(54, holoCamera().visibleAtlasWidth() * 0.048);
      const snap = findSnapSystem(p, snapR);
      const shipEntry = RT.ctx?.fleetById?.[t.id];
      if (snap && (snap.id !== shipEntry?.sys || shipEntry?.inWarp)) {
        D.plan = null; D.course = null; D.sel = { kind: "ship", id: t.id };
        if (game.user.isGM) {
          await moveShipFree({ A: atlas(), nodes: RT.ctx.nodes, saveAtlas }, t.id, snap.id);
        } else if (!game.users?.activeGM) {
          ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера.");
        } else {
          try {
            await fleetRequest("freeMove", { ship: t.id, to: snap.id });
            ui.notifications?.info(`Корабль направлен в «${snap.name}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest freeMove drag:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
      }
      return;
    }
    if (!editing()) return;
    const A = atlas();
    if (drag.mode === "holo-brush") {
      const stroke = drag.stroke || [drag.p0];
      stroke.push([Math.round(p[0]), Math.round(p[1])]);
      const poly = strokeToRibbonPoly(stroke, D.brushWidth || 56);
      if (poly.length >= 3) await createShapeFromPoly(D.tool, poly);
    } else if (drag.mode === "holo-oval") {
      const poly = ellipseToPoly(drag.p0, p, 10);
      if (poly.length >= 3) await createShapeFromPoly(D.tool, poly);
    } else if (drag.mode === "holo-sys") {
      pushEditUndo(A);
      const nx = drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0];
      const ny = drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1];
      A.pos[t.id] = [Math.round(nx), Math.round(ny)];
      await saveAtlas(A);
      await assignRegions(A, t.id);
    } else if (drag.mode === "holo-label") {
      const l = A.labels.find(x => x.id === t.id);
      if (l && !l.labelLocked) {
        pushEditUndo(A);
        l.x = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
        l.y = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
        await saveAtlas(A);
      }
    } else if (drag.mode === "holo-area-label") {
      const kind = t?.targetKind || t?.k || drag.labelMeta?.k || "";
      if (!isAtlasLabelLocked(A, kind, t.id)) {
        const nx = Math.round(drag.livePos ? drag.livePos[0] : (drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]));
        const ny = Math.round(drag.livePos ? drag.livePos[1] : (drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]));
        if (kind === "label") {
          const l = A.labels.find(x => x.id === t.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.x = nx; l.y = ny; await saveAtlas(A); }
        } else {
          const shp = findShape(A, kind, t.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelPos = [nx, ny]; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "holo-label-curve") {
      const kind = t?.targetKind || drag.labelMeta?.k || "";
      if (!isAtlasLabelLocked(A, kind, t.id)) {
        const val = clampLabelCurve(drag.liveCurve ?? drag.labelMeta?.curve ?? 0, true);
        if (kind === "label") {
          const l = A.labels.find(x => x.id === t.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.curve = val; await saveAtlas(A); }
        } else {
          const shp = findShape(A, kind, t.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelCurve = val; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "holo-label-rot") {
      const kind = t?.targetKind || drag.labelMeta?.k || "";
      if (!isAtlasLabelLocked(A, kind, t.id)) {
        const val = clampLabelAngle(drag.liveAngle ?? drag.labelMeta?.angle ?? 0, true);
        if (kind === "label") {
          const l = A.labels.find(x => x.id === t.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.angle = val; await saveAtlas(A); }
        } else {
          const shp = findShape(A, kind, t.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelAngle = val; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "holo-vtx" && D.editShape) {
      const shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp) { pushEditUndo(A); shp.poly[t.i] = [Math.round(p[0]), Math.round(p[1])]; await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
    } else if (drag.mode === "holo-mid" && D.editShape) {
      const shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp) { pushEditUndo(A); shp.poly.splice(t.i + 1, 0, [Math.round(p[0]), Math.round(p[1])]); await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
    } else if (drag.mode === "holo-move-shape" && D.editShape) {
      const shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp) { pushEditUndo(A); shp.poly = translatePoly(shp.poly, p[0] - drag.p0[0], p[1] - drag.p0[1]); await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
    }
    return;
  }
  if (drag.button === 0 && editing() && drag.mode === "holo-mid" && D.editShape) {
    const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
    if (shp?.poly?.length >= 3) {
      pushEditUndo(A);
      const a = shp.poly[t.i], b = shp.poly[(t.i + 1) % shp.poly.length];
      shp.poly.splice(t.i + 1, 0, [Math.round((a[0] + b[0]) * 0.5), Math.round((a[1] + b[1]) * 0.5)]);
      await saveAtlas(A);
      return;
    }
  }
  if (drag.button === 0 && drag.shift && !editing()) {
    const tgtLabel = t?.k === "system" ? (RT.ctx?.byId?.[t.id]?.name || "")
      : t?.k === "ship" ? (RT.ctx?.fleetById?.[t.id]?.name || "")
      : "";
    const pingCol = (typeof game !== "undefined" && (game.user?.color?.css || game.user?.color)) || "#f0c86e";
    emitSectorPing(p[0], p[1], {
      label: tgtLabel,
      color: typeof pingCol === "string" ? pingCol : "#f0c86e",
      atlasId: RT.ctx?.atlasId || ""
    });
    playAuspexPing();
    holoWake();
    return;
  }
  if (drag.button === 0) await onMapClick(p, t);
}
