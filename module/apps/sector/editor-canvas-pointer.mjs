// module/apps/sector/editor-canvas-pointer.mjs
// События указателя, колёсика, контекстного меню и всплывающих карточек на холсте карты и слоя системы.

import { INHABITANTS, STAR_CLASSES } from "../../constants/star-system.mjs";
import { SHIP_RELATIONS } from "../../constants/ship-tokens.mjs";
import { esc } from "../../helpers/html.mjs";
import { moveShipFree, planCourse } from "../sector-fleet.mjs";
import {
  ROUTE_KINDS, ZONE_KINDS, D, RT, CB, editing, atlas, atlasRaw, saveAtlas, findShape, maxZoomW, setProtZoom
} from "./state-storage.mjs";
import { ptsAttr, dist, inPoly, smoothPath } from "./geometry.mjs";
import { assignRegions, travelEstimate, fleetRequest, activeCommandShip } from "./systems-ctx.mjs";
import { handleProtContextMenu, applyProtectorateZoom } from "./protectorate-tab.mjs";
import {
  svgScale, svgPoint, setView, cancelViewAnim, scheduleMap,
  applyCam, svZoom, wakeSystem2DPings, enterSystem, drawDraft, isHololithMode
} from "./map-render.mjs";
import {
  holoCamera, holoWake, holoScreenToAtlas, holoHitTest, holoAlignNorth, holoResetPose,
  holoUpdateCoords, holoSetHover, holoSetDragPreview, holoSetCoursePreview
} from "./map-hololith.mjs";
import { emitSectorPing, emitSystemPing } from "./holo-pings.mjs";
import { playAuspexPing } from "./holo-audio.mjs";
import { safeAsync } from "./editor-dialogs.mjs";
import { finishPolygon, svActivate, onMapClick, setCourse, createShapeFromPoly, pushEditUndo } from "./editor-map-actions.mjs";
import { strokeToRibbonPoly, ellipseToPoly, translatePoly } from "./editor-shapes.mjs";
import { clampLabelCurve, clampLabelAngle, isAtlasLabelLocked, canDragAtlasLabel } from "./overlay2d/primitives.mjs";
import { handleSystemCanvasClick } from "./system-editor.mjs";
import { layoutSystem } from "./system-layout.mjs";
import { CX, CY } from "./system-look.mjs";

function parseTranslate(str) {
  const m = String(str || "").match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)/);
  return m ? [Number(m[1]) || 0, Number(m[2]) || 0] : [0, 0];
}

function findSnapSystem(p, radius) {
  const list = RT.ctx?.systems;
  if (!list?.length) return null;
  let best = null, bd = radius;
  for (const s of list) {
    if (!s.pos) continue;
    const d = dist(s.pos, p);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export function wireCanvasPointers(el) {
  const svgOf = () => el.querySelector(".sx-map");
  const holoOf = () => el.querySelector(".sx-holo-stage");
  const sysViewOf = () => el.querySelector(".sx-sysview");
  let _panRaf = 0, _panNext = null;
  let _wheelRaf = 0, _wheelFactor = 1, _wheelClientX = 0, _wheelClientY = 0, _wheelSvg = null, _wheelRect = null, _wheelRectAt = 0;
  let _holoRect = null, _holoRectAt = 0;
  let _holoDragRaf = 0, _holoDragPending = null;
  let _svRaf = 0;
  let _dragRaf = 0, _dragEv = null, _dragSvg = null;
  let _shipSnapEl = null;
  let _shipDragCardKey = "", _shipDragCardW = 210, _shipDragCardH = 52;
  let _hoverWrapRect = null, _hoverWrapRectAt = 0;
  let _holoOrbitSuppressedMenu = false;

  const flushHoloDragMove = () => {
    _holoDragRaf = 0;
    const pend = _holoDragPending;
    _holoDragPending = null;
    if (!pend || !D.drag?.holo) return;
    const { clientX, clientY, r } = pend;
    const now = performance.now();
    const dtSec = Math.max(0.008, (now - D.drag.lastAt) / 1000);
    const cam = holoCamera();
    if (D.drag.mode === "holo-pan") {
      cam.panByScreenDelta(D.drag.last[0] - r.left, D.drag.last[1] - r.top, clientX - r.left, clientY - r.top, dtSec);
      holoWake();
    } else if (D.drag.mode === "holo-orbit") {
      cam.orbitByPixels(clientX - D.drag.last[0], clientY - D.drag.last[1]);
      holoWake();
    }
    D.drag.last = [clientX, clientY];
    D.drag.lastAt = now;
  };

  /** Быстрый пересчёт координат мыши в координаты viewBox без getScreenCTM() reflow. */
  const fastSvgPoint = (svg, clientX, clientY, rect) => {
    const v = D.view;
    const rw = rect.width || 1000, rh = rect.height || 600;
    const scale = Math.max(v.w / rw, v.h / rh);
    const drawnW = v.w / scale, drawnH = v.h / scale;
    const ox = (rw - drawnW) * 0.5, oy = (rh - drawnH) * 0.5;
    return [v.x + (clientX - rect.left - ox) * scale, v.y + (clientY - rect.top - oy) * scale];
  };

  const clearShipDragFx = (svg = svgOf()) => {
    if (_shipSnapEl) { _shipSnapEl.classList.remove("drop-target"); _shipSnapEl = null; }
    _shipDragCardKey = "";
    svg?.querySelectorAll(".sx-sys.drop-target").forEach(n => n.classList.remove("drop-target"));
    svg?.querySelectorAll(".sx-drag-line").forEach(n => n.remove());
    svg?.querySelectorAll(".sx-tether").forEach(n => { n.style.opacity = ""; });
    el.querySelector(".sx-hovercard")?.classList.remove("on");
  };

  const clearCoursePreview = (svg = svgOf()) => {
    svg?.querySelectorAll(".sx-course-preview").forEach(n => n.remove());
  };

  const drawCoursePreview = (svg, preview) => {
    clearCoursePreview(svg);
    const editLayer = svg?.querySelector(".sx-l-edit");
    const nodes = RT.ctx?.nodes;
    if (!editLayer || !nodes || !preview?.legs?.length) return;
    const pts = [];
    for (const [idx, leg] of preview.legs.entries()) {
      const pa = nodes[leg.a]?.pos, pb = nodes[leg.b]?.pos;
      if (idx === 0 && pa) pts.push(`${pa[0].toFixed(1)},${pa[1].toFixed(1)}`);
      if (pb) pts.push(`${pb[0].toFixed(1)},${pb[1].toFixed(1)}`);
    }
    if (pts.length < 2) return;
    const pl = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    pl.setAttribute("class", "sx-course-preview");
    pl.setAttribute("points", pts.join(" "));
    editLayer.appendChild(pl);
  };

  el.addEventListener("wheel", ev => {
    if ((ev.ctrlKey || ev.metaKey) && ev.target.closest(".sx-prot")) {
      ev.preventDefault();
      ev.stopPropagation();
      const step = ev.deltaY < 0 ? 0.05 : -0.05;
      applyProtectorateZoom(el, setProtZoom((Number(D.protZoom) || 1) + step));
      return;
    }
    if (ev.target.closest(".sx-compass") && isHololithMode()) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!editing()) {
        cancelViewAnim();
        const cam = holoCamera();
        cam.stopMomentum();
        cam.yaw += (ev.deltaY > 0 ? -1 : 1) * (15 * Math.PI / 180);
        cam.updateMatrices();
        holoWake();
      }
      return;
    }
    const host = ev.target.closest(".sx-sysview");
    if (host) { ev.preventDefault(); svZoom(host, ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY); return; }
    const stage = ev.target.closest(".sx-holo-stage");
    if (stage && isHololithMode()) {
      ev.preventDefault();
      ev.stopPropagation();
      cancelViewAnim();
      const nowWheel = performance.now();
      RT._lastWheelAt = nowWheel;
      if (_hoverRaf) { cancelAnimationFrame(_hoverRaf); _hoverRaf = 0; }
      _hoverEv = null;
      if (_lastMapKey) {
        _lastMapKey = "";
        el.querySelector(".sx-hovercard")?.classList.remove("on");
        clearCoursePreview();
        holoSetCoursePreview(null);
      }
      if (!_holoRect || nowWheel - _holoRectAt > 250) {
        _holoRect = stage.getBoundingClientRect();
        _holoRectAt = nowWheel;
      }
      const r = _holoRect;
      const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
      const cam = holoCamera();
      const atFloor = cam.dist <= cam.minDist * 1.06;
      cam.impulseZoom(ev.deltaY, sx, sy, ev.deltaMode);
      holoWake();
      // При сильном приближении (3 щелчка в упор к системе) — мягкий «скачок в варп» и переход к 3D-системе
      if (ev.deltaY < 0 && !editing() && !D.course && atFloor && RT.ctx) {
        RT._inEdgeTicks = (RT._inEdgeTicks || 0) + 1;
        if (RT._inEdgeTicks >= 3) {
          const hit = holoHitTest(el, ev.clientX, ev.clientY);
          let targetId = hit?.k === "system" ? hit.id : "";
          if (!targetId) {
            let bestD = 165;
            for (const sys of (RT.ctx.systems || [])) {
              if (!sys.pos) continue;
              const pr = cam.projectAtlas(sys.pos[0], sys.pos[1], 0);
              if (!pr.visible) continue;
              const dCur = Math.hypot(pr.x - sx, pr.y - sy);
              if (dCur < bestD) { bestD = dCur; targetId = sys.id; }
            }
          }
          if (targetId) {
            const nowAt = performance.now();
            if (nowAt - (RT._lastZoomEnterAt || 0) > 900) {
              RT._lastZoomEnterAt = nowAt;
              RT._inEdgeTicks = 0;
              enterSystem(targetId, { animate: true });
            }
          }
        }
      } else {
        RT._inEdgeTicks = 0;
      }
      return;
    }
    const svg = ev.target.closest(".sx-map");
    if (!svg) return;
    ev.preventDefault();
    cancelViewAnim();
    const step = ev.deltaY < 0 ? 1 / 1.18 : 1.18;
    _wheelFactor *= step;
    _wheelClientX = ev.clientX;
    _wheelClientY = ev.clientY;
    _wheelSvg = svg;
    const now = performance.now();
    if (!_wheelRect || now - _wheelRectAt > 250) {
      _wheelRect = svg.getBoundingClientRect();
      _wheelRectAt = now;
    }
    if (_wheelRaf) return;
    _wheelRaf = requestAnimationFrame(() => {
      _wheelRaf = 0;
      const s = _wheelSvg, rect = _wheelRect, fac = _wheelFactor;
      _wheelFactor = 1;
      if (!s || !rect || fac === 1) return;
      const [mx, my] = fastSvgPoint(s, _wheelClientX, _wheelClientY, rect);
      const nw = Math.max(220, Math.min(maxZoomW(atlasRaw()), D.view.w * fac)), f = nw / D.view.w;
      setView({ x: mx - (mx - D.view.x) * f, y: my - (my - D.view.y) * f, w: nw });
      if (fac < 1 && !editing() && !D.course && nw <= 340 && RT.ctx) {
        let best = null, bd = nw * 0.2;
        for (const sys of RT.ctx.systems) if (sys.pos) { const d = dist(sys.pos, [mx, my]); if (d < bd) { bd = d; best = sys; } }
        if (best) enterSystem(best.id);
      }
    });
  }, { passive: false });

  el.addEventListener("pointerdown", ev => {
    const cmp = ev.target.closest(".sx-compass");
    if (cmp && isHololithMode()) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const r = cmp.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * (78 / 142);
      const st = {
        pid: ev.pointerId,
        cx,
        cy,
        sx: ev.clientX,
        sy: ev.clientY,
        lastA: Math.atan2(ev.clientY - cy, ev.clientX - cx),
        dragged: false
      };
      cmp.setPointerCapture?.(ev.pointerId);
      const onMove = (me) => {
        if (me.pointerId !== st.pid) return;
        if (!st.dragged && Math.hypot(me.clientX - st.sx, me.clientY - st.sy) >= 4) {
          if (editing()) return;
          st.dragged = true;
          cmp.classList.add("is-dragging");
          cancelViewAnim();
          holoCamera().stopMomentum();
        }
        if (!st.dragged) return;
        const a = Math.atan2(me.clientY - st.cy, me.clientX - st.cx);
        let dA = a - st.lastA;
        while (dA > Math.PI) dA -= Math.PI * 2;
        while (dA < -Math.PI) dA += Math.PI * 2;
        st.lastA = a;
        const cam = holoCamera();
        cam.yaw += dA;
        cam.updateMatrices();
        holoWake();
      };
      const onEnd = (ue) => {
        if (ue.pointerId !== st.pid) return;
        cmp.removeEventListener("pointermove", onMove);
        cmp.removeEventListener("pointerup", onEnd);
        cmp.removeEventListener("pointercancel", onEnd);
        cmp.classList.remove("is-dragging");
        try { cmp.releasePointerCapture?.(st.pid); } catch { /* ignore */ }
        if (!st.dragged && ue.type === "pointerup") {
          const now = performance.now();
          if (now - (RT._lastCmpClickAt || 0) < 340) {
            RT._lastCmpClickAt = 0;
            holoResetPose(360);
          } else {
            RT._lastCmpClickAt = now;
            holoAlignNorth(320);
          }
        }
      };
      cmp.addEventListener("pointermove", onMove);
      cmp.addEventListener("pointerup", onEnd);
      cmp.addEventListener("pointercancel", onEnd);
      return;
    }
    const host = ev.target.closest(".sx-sysview");
    if (host && ev.button === 0 && !ev.target.closest(".sv-ctl") && RT.svCam) {
      RT.svMoved = false;
      RT.svDrag = { x: ev.clientX, y: ev.clientY, cx: RT.svCam.x, cy: RT.svCam.y, tgt: ev.target, shift: Boolean(ev.shiftKey) };
      host.setPointerCapture(ev.pointerId);
      return;
    }
    const stage = ev.target.closest(".sx-holo-stage");
    if (stage && isHololithMode()) {
      if (ev.button !== 0 && ev.button !== 2) return;
      cancelViewAnim();
      const cam = holoCamera();
      cam.stopMomentum();
      const p = holoScreenToAtlas(el, ev.clientX, ev.clientY);
      const hit = holoHitTest(el, ev.clientX, ev.clientY);
      const rawA = atlasRaw();
      let origPos = null;
      let labelMeta = hit?.meta || null;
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
          && (game.user.isGM || !!RT.ctx?.fleetById?.[hit.id]?.canMove);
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
      if (_hoverRaf) { cancelAnimationFrame(_hoverRaf); _hoverRaf = 0; }
      if (_holoDragRaf) { cancelAnimationFrame(_holoDragRaf); _holoDragRaf = 0; }
      _hoverEv = null;
      _holoDragPending = null;
      if (_lastMapKey) {
        _lastMapKey = "";
        el.querySelector(".sx-hovercard")?.classList.remove("on");
        clearCoursePreview();
      }
      holoSetHover(null);
      holoSetCoursePreview(null);
      const stageRect = stage.getBoundingClientRect();
      _holoRect = stageRect;
      _holoRectAt = performance.now();
      const wrapEl = el.querySelector(".sx-mapwrap");
      const wrapRect = wrapEl ? wrapEl.getBoundingClientRect() : stageRect;
      D.drag = {
        holo: true, button: ev.button, shift: Boolean(ev.shiftKey), start: [ev.clientX, ev.clientY],
        last: [ev.clientX, ev.clientY], lastAt: _holoRectAt,
        stageRect, wrapRect,
        p0: p, origPos, labelMeta, moved: false, tgt: hit, mode, stroke
      };
      stage.setPointerCapture(ev.pointerId);
      return;
    }
    const svg = ev.target.closest(".sx-map");
    if (!svg || ev.button !== 0) return;
    cancelViewAnim();
    const p = svgPoint(svg, ev);
    const tgt = ev.target.closest("[data-k]");
    const lblWrap = ev.target.closest("[data-label-drag='1']");
    const rawA = atlasRaw();
    let origPos = null;
    let shipBase = null;
    let svgLabelMeta = null;
    if (tgt?.dataset.k === "system") origPos = rawA?.pos?.[tgt.dataset.id] ? [...rawA.pos[tgt.dataset.id]] : null;
    else if (tgt?.dataset.k === "label-curve" || tgt?.dataset.k === "label-rot" || tgt?.dataset.k === "label-move") {
      svgLabelMeta = {
        kind: tgt.dataset.lk || "",
        id: tgt.dataset.id || "",
        x: Number(tgt.dataset.lx) || 0,
        y: Number(tgt.dataset.ly) || 0,
        w: Number(tgt.dataset.lw) || 120,
        curve: Number(tgt.dataset.lcurve) || 0,
        angle: Number(tgt.dataset.langle) || 0
      };
      origPos = [svgLabelMeta.x, svgLabelMeta.y];
    } else if (lblWrap) {
      svgLabelMeta = {
        kind: lblWrap.dataset.lk || tgt?.dataset.k || "",
        id: lblWrap.dataset.id || tgt?.dataset.id || "",
        x: Number(lblWrap.dataset.lx) || 0,
        y: Number(lblWrap.dataset.ly) || 0,
        w: Number(lblWrap.dataset.lw) || 120,
        curve: Number(lblWrap.dataset.lcurve) || 0,
        angle: Number(lblWrap.dataset.langle) || 0
      };
      origPos = [svgLabelMeta.x, svgLabelMeta.y];
    } else if (tgt?.dataset.k === "label") {
      const lb = (rawA?.labels || []).find(x => x.id === tgt.dataset.id);
      if (lb) origPos = [lb.x, lb.y];
    } else if (tgt?.dataset.k === "ship") {
      shipBase = parseTranslate(tgt.getAttribute("transform"));
    }
    const wrapEl = el.querySelector(".sx-mapwrap");
    D.drag = {
      start: [ev.clientX, ev.clientY], p0: p, origPos, shipBase, svgLabelMeta, moved: false,
      wrapRect: wrapEl?.getBoundingClientRect() || null,
      tgt: tgt ? { k: tgt.dataset.k, id: tgt.dataset.id, i: Number(tgt.dataset.i), lk: tgt.dataset.lk || "" } : null,
      view0: { ...D.view }, kk: svgScale(svg, D.view), mode: "pan",
      shipEl: tgt?.dataset.k === "ship" ? tgt : null,
      shipBaseAttr: tgt?.dataset.k === "ship" ? (tgt.getAttribute("transform") || "") : ""
    };
    const canDragShip = tgt?.dataset.k === "ship" && (!editing() || D.tool === "select")
      && (game.user.isGM || !!RT.ctx?.fleetById?.[tgt.dataset.id]?.canMove);
    if (canDragShip) {
      D.drag.mode = "ship";
    } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-curve" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
      D.drag.mode = "svg-label-curve";
    } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-rot" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
      D.drag.mode = "svg-label-rot";
    } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-move" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
      D.drag.mode = "svg-area-label";
    } else if (editing() && D.editShape && tgt?.dataset.k === "vtx") {
      D.drag.mode = "vtx";
    } else if (editing() && D.tool === "select") {
      if (tgt?.dataset.k === "system") D.drag.mode = "sys";
      else if (lblWrap && svgLabelMeta?.kind && canDragAtlasLabel(rawA, D.sel, svgLabelMeta.kind, svgLabelMeta.id)) D.drag.mode = "svg-area-label";
      else if (tgt?.dataset.k === "label" && canDragAtlasLabel(rawA, D.sel, "label", tgt.dataset.id)) D.drag.mode = "label";
    }
    svg.setPointerCapture(ev.pointerId);
  });

  const cancelDrag = () => {
    if (_svRaf) { cancelAnimationFrame(_svRaf); _svRaf = 0; }
    if (_dragRaf) { cancelAnimationFrame(_dragRaf); _dragRaf = 0; }
    _dragEv = null; _dragSvg = null;
    if (D.drag?.mode === "ship" && D.drag.shipEl) {
      D.drag.shipEl.setAttribute("transform", D.drag.shipBaseAttr || "");
      D.drag.shipEl.classList.remove("dragging");
      clearShipDragFx();
    }
    if (D.drag?.holo) {
      holoSetDragPreview(null);
      _shipDragCardKey = "";
      el.querySelector(".sx-hovercard")?.classList.remove("on");
    }
    D.drag = null; RT.svDrag = null; RT.svMoved = false;
  };
  el.addEventListener("pointercancel", cancelDrag);
  el.addEventListener("lostpointercapture", cancelDrag);

  const applyEntityDragFrame = () => {
    _dragRaf = 0;
    const ev = _dragEv, svg = _dragSvg;
    _dragEv = null; _dragSvg = null;
    if (!ev || !svg) return;
    if (!D.drag) {
      if (editing() && (D.pts.length || D.routeFrom)) {
        D.cursor = svgPoint(svg, ev);
        drawDraft(svg);
      }
      return;
    }
    const m = D.drag.mode, t = D.drag.tgt;
    const p = svgPoint(svg, ev);
    if (m === "ship") {
      const g = D.drag.shipEl || svg.querySelector(`.sx-ship[data-id="${t.id}"]`);
      const [bx, by] = D.drag.shipBase || [0, 0];
      const nx = bx + (p[0] - D.drag.p0[0]), ny = by + (p[1] - D.drag.p0[1]);
      if (g) {
        g.classList.add("dragging");
        g.setAttribute("transform", `translate(${nx.toFixed(1)} ${ny.toFixed(1)})`);
      }
      if (!D.drag._tethersDimmed) {
        D.drag._tethersDimmed = true;
        svg.querySelectorAll(".sx-tether").forEach(ln => { ln.style.opacity = "0.18"; });
      }
      const snapR = Math.max(44, 48 * svgScale(svg));
      const snap = findSnapSystem(p, snapR);
      const nextSnapEl = snap ? svg.querySelector(`.sx-sys[data-id="${snap.id}"]`) : null;
      if (_shipSnapEl !== nextSnapEl) {
        _shipSnapEl?.classList.remove("drop-target");
        nextSnapEl?.classList.add("drop-target");
        _shipSnapEl = nextSnapEl;
      }
      const editLayer = svg.querySelector(".sx-l-edit");
      const curSysPos = RT.ctx?.nodes?.[RT.ctx?.fleetById?.[t.id]?.sys]?.pos || [bx, by];
      if (editLayer) {
        let ln = editLayer.querySelector(".sx-drag-line");
        if (!ln) {
          ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
          ln.setAttribute("class", "sx-drag-line");
          editLayer.appendChild(ln);
        }
        const tx = snap ? snap.pos[0] : nx, ty = snap ? snap.pos[1] : ny;
        ln.setAttribute("x1", curSysPos[0].toFixed(1));
        ln.setAttribute("y1", curSysPos[1].toFixed(1));
        ln.setAttribute("x2", tx.toFixed(1));
        ln.setAttribute("y2", ty.toFixed(1));
      }
      const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
      const dragShip = RT.ctx?.fleetById?.[t.id];
      if (card && wrap && dragShip) {
        if (snap && (snap.id !== dragShip.sys || dragShip.inWarp)) {
          const sk = `${dragShip.id}:${snap.id}`;
          if (_shipDragCardKey !== sk) {
            _shipDragCardKey = sk;
            card.className = "sv-hover sx-hovercard on";
            card.innerHTML = `<b>${esc(dragShip.name)} → ${esc(snap.name)}</b><i class="hc-hint">отпустите — переместить без проверки</i>`;
            _shipDragCardW = card.offsetWidth || 210;
            _shipDragCardH = card.offsetHeight || 52;
          }
          const r = D.drag.wrapRect || wrap.getBoundingClientRect();
          card.style.left = `${Math.min(ev.clientX - r.left + 16, r.width - _shipDragCardW - 8)}px`;
          card.style.top = `${Math.min(ev.clientY - r.top + 14, r.height - _shipDragCardH - 8)}px`;
        } else if (_shipDragCardKey) {
          _shipDragCardKey = "";
          card.classList.remove("on");
        }
      }
    } else if (m === "sys") {
      const o = D.drag.p0, tr = `translate(${p[0] - o[0]} ${p[1] - o[1]})`;
      svg.querySelector(`.sx-sys[data-id="${t.id}"]`)?.setAttribute("transform", tr);
      svg.querySelector(`.sx-sys-name[data-for="${t.id}"]`)?.setAttribute("transform", tr);
      if (!D.drag._routesDimmed) {
        D.drag._routesDimmed = true;
        svg.querySelectorAll(".sx-route").forEach(r => { r.style.opacity = ".25"; });
      }
    } else if (m === "label") {
      const g = svg.querySelector(`.sx-label[data-id="${t.id}"]`);
      const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
      const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
      g?.setAttribute("x", nx); g?.setAttribute("y", ny);
    } else if (m === "svg-area-label" && D.drag.svgLabelMeta) {
      const lm = D.drag.svgLabelMeta;
      const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
      const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
      const g = svg.querySelector(`.sx-lbl-wrap[data-lk="${lm.kind}"][data-id="${lm.id}"]`);
      if (g) g.setAttribute("transform", `translate(${nx.toFixed(1)} ${ny.toFixed(1)})${Math.abs(lm.angle) >= 0.2 ? ` rotate(${lm.angle.toFixed(1)})` : ""}`);
      const h = svg.querySelector(".sx-lbl-handles");
      if (h) h.setAttribute("transform", `translate(${(nx - lm.x).toFixed(1)} ${(ny - lm.y).toFixed(1)})`);
    } else if (m === "svg-label-curve" && D.drag.svgLabelMeta) {
      const lm = D.drag.svgLabelMeta;
      const rad = (lm.angle || 0) * Math.PI / 180;
      const dx = (p[0] - D.drag.p0[0]) / Math.max(0.05, D.drag.kk || 1);
      const dy = (p[1] - D.drag.p0[1]) / Math.max(0.05, D.drag.kk || 1);
      const deltaUp = dx * Math.sin(rad) - dy * Math.cos(rad);
      const nextCurve = clampLabelCurve(lm.curve + deltaUp * 1.15, true);
      D.drag.liveCurve = nextCurve;
      const arcId = `sx-larc-${lm.kind}-${String(lm.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
      const arcPath = svg.querySelector(`#${arcId}`);
      const kScale = Math.max(0.05, D.drag.kk || 1);
      const halfW = Math.max(24 * kScale, lm.w * 0.5);
      const sc = nextCurve * kScale;
      const absL = Math.max(0.5, Math.min(Math.abs(sc), halfW * 0.82));
      const Rarc = (halfW * halfW) / (2 * absL) + absL * 0.5;
      const endY = sc >= 0 ? absL : -absL;
      const dArc = `M${(-halfW).toFixed(1)} ${endY.toFixed(1)} A${Rarc.toFixed(1)} ${Rarc.toFixed(1)} 0 0 ${sc >= 0 ? 1 : 0} ${halfW.toFixed(1)} ${endY.toFixed(1)}`;
      if (arcPath) arcPath.setAttribute("d", dArc);
      const editLayer = svg.querySelector(".sx-l-edit");
      if (editLayer) {
        let pv = editLayer.querySelector(".sx-lbl-live-arc");
        if (!pv) {
          pv = document.createElementNS("http://www.w3.org/2000/svg", "path");
          pv.setAttribute("class", "sx-lbl-guide sx-lbl-live-arc");
          pv.setAttribute("fill", "none");
          editLayer.appendChild(pv);
        }
        pv.setAttribute("transform", `translate(${lm.x.toFixed(1)} ${lm.y.toFixed(1)})${Math.abs(lm.angle) >= 0.2 ? ` rotate(${lm.angle.toFixed(1)})` : ""}`);
        pv.setAttribute("d", dArc);
      }
      const handle = svg.querySelector(".sx-lbl-curve");
      if (handle) handle.setAttribute("transform", `translate(${(p[0] - D.drag.p0[0]).toFixed(1)} ${(p[1] - D.drag.p0[1]).toFixed(1)})`);
    } else if (m === "svg-label-rot" && D.drag.svgLabelMeta) {
      const lm = D.drag.svgLabelMeta;
      const nextAngle = clampLabelAngle(Math.atan2(p[1] - lm.y, p[0] - lm.x) * 180 / Math.PI, true);
      D.drag.liveAngle = nextAngle;
      const g = svg.querySelector(`.sx-lbl-wrap[data-lk="${lm.kind}"][data-id="${lm.id}"]`);
      if (g) g.setAttribute("transform", `translate(${lm.x.toFixed(1)} ${lm.y.toFixed(1)}) rotate(${nextAngle.toFixed(1)})`);
    } else if (m === "vtx" && D.editShape) {
      const c = svg.querySelectorAll(".sx-vtx")[t.i];
      c?.setAttribute("cx", p[0]); c?.setAttribute("cy", p[1]);
      const shp = svg.querySelector(`[data-k="${D.editShape.kind}"][data-id="${D.editShape.id}"]`);
      if (shp) {
        const pts = [...svg.querySelectorAll(".sx-vtx")].map(vv => [Number(vv.getAttribute("cx")), Number(vv.getAttribute("cy"))]);
        shp.querySelectorAll("polygon").forEach(pg => pg.setAttribute("points", ptsAttr(pts)));
        const dPath = smoothPath(pts);
        shp.querySelectorAll("path:not([data-deco])").forEach(pa => pa.setAttribute("d", dPath));
        shp.querySelectorAll("[data-deco]").forEach(pa => { pa.style.display = "none"; });
      }
    }
  };

  el.addEventListener("pointermove", ev => {
    if (RT.svDrag) {
      const dx = ev.clientX - RT.svDrag.x, dy = ev.clientY - RT.svDrag.y;
      if (!RT.svMoved && Math.hypot(dx, dy) < 4) return;
      RT.svMoved = true;
      RT.svCam = { ...RT.svCam, x: RT.svDrag.cx + dx, y: RT.svDrag.cy + dy };
      if (!_svRaf) {
        _svRaf = requestAnimationFrame(() => {
          _svRaf = 0;
          const host = sysViewOf();
          if (host) applyCam(host);
        });
      }
      return;
    }
    if (D.drag?.holo) {
      const stage = holoOf();
      if (!stage) return;
      const dxTotal = ev.clientX - D.drag.start[0], dyTotal = ev.clientY - D.drag.start[1];
      if (!D.drag.moved && Math.hypot(dxTotal, dyTotal) < 4) return;
      D.drag.moved = true;
      const r = D.drag.stageRect || stage.getBoundingClientRect();
      const m = D.drag.mode;
      if (m === "holo-pan" || m === "holo-orbit") {
        _holoDragPending = { clientX: ev.clientX, clientY: ev.clientY, r };
        if (!_holoDragRaf) _holoDragRaf = requestAnimationFrame(flushHoloDragMove);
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
            if (_shipDragCardKey !== sk) {
              _shipDragCardKey = sk;
              card.className = "sv-hover sx-hovercard on";
              card.innerHTML = `<b>${esc(dragShip.name)} → ${esc(snap.name)}</b><i class="hc-hint">отпустите — переместить без проверки</i>`;
              _shipDragCardW = card.offsetWidth || 210;
              _shipDragCardH = card.offsetHeight || 52;
            }
            const wr = D.drag.wrapRect || r;
            card.style.left = `${Math.min(ev.clientX - wr.left + 16, wr.width - _shipDragCardW - 8)}px`;
            card.style.top = `${Math.min(ev.clientY - wr.top + 14, wr.height - _shipDragCardH - 8)}px`;
          } else if (_shipDragCardKey) {
            _shipDragCardKey = "";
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
      return;
    }
    const stageHov = !D.drag && isHololithMode() ? ev.target.closest?.(".sx-holo-stage") : null;
    if (stageHov && editing() && (D.pts.length || D.routeFrom)) {
      D.cursor = holoScreenToAtlas(el, ev.clientX, ev.clientY);
      holoWake();
      return;
    }
    const svg = ev.target.closest?.(".sx-map") || (D.drag ? svgOf() : null);
    if (!svg) return;
    if (!D.drag && editing() && (D.pts.length || D.routeFrom)) {
      _dragEv = { clientX: ev.clientX, clientY: ev.clientY };
      _dragSvg = svg;
      if (!_dragRaf) _dragRaf = requestAnimationFrame(applyEntityDragFrame);
      return;
    }
    if (!D.drag) return;
    const dx = ev.clientX - D.drag.start[0], dy = ev.clientY - D.drag.start[1];
    if (!D.drag.moved && Math.hypot(dx, dy) < 4) return;
    D.drag.moved = true;
    if (D.drag.mode === "pan") {
      const kk = D.drag.kk || svgScale(svg, D.drag.view0);
      _panNext = { x: D.drag.view0.x - dx * kk, y: D.drag.view0.y - dy * kk, w: D.drag.view0.w };
      if (!_panRaf) {
        _panRaf = requestAnimationFrame(() => {
          _panRaf = 0;
          if (_panNext) { setView(_panNext, false); _panNext = null; }
        });
      }
      return;
    }
    _dragEv = { clientX: ev.clientX, clientY: ev.clientY };
    _dragSvg = svg;
    if (!_dragRaf) _dragRaf = requestAnimationFrame(applyEntityDragFrame);
  }, { passive: true });

  el.addEventListener("pointerup", safeAsync("pointerup", async ev => {
    if (RT.svDrag) {
      if (_svRaf) {
        cancelAnimationFrame(_svRaf); _svRaf = 0;
        const host = sysViewOf();
        if (host) applyCam(host);
      }
      const d = RT.svDrag; RT.svDrag = null;
      if (!RT.svMoved) {
        if (d.shift && D.layer === "system" && (!editing() || !D.sysTool || D.sysTool === "select")) {
          const actor = game.actors.get(D.sysId);
          const host = sysViewOf();
          if (actor && host && RT.svCam) {
            const r = host.getBoundingClientRect();
            const wx = (ev.clientX - r.left - RT.svCam.x) / RT.svCam.s - CX;
            const wz = (ev.clientY - r.top - RT.svCam.y) / RT.svCam.s - CY;
            const bodyEl = d.tgt?.closest?.("[data-body]");
            const shipEl = !bodyEl ? d.tgt?.closest?.("[data-ship]") : null;
            const zoneEl = !bodyEl && !shipEl ? d.tgt?.closest?.("[data-syszone]") : null;
            const mvEl = !bodyEl && !shipEl && !zoneEl ? d.tgt?.closest?.(".sv-mv") : null;
            let targetKind = "", targetId = "", label = "";
            if (bodyEl) {
              const b = actor.items.get(bodyEl.dataset.body);
              targetKind = "body";
              targetId = bodyEl.dataset.body || "";
              const isMaskedSig = Boolean(b?.system?.signal && !b?.system?.scouted);
              label = isMaskedSig ? "Неопознанный сигнал" : (b?.name || bodyEl.dataset.hn || "");
            } else if (shipEl) {
              targetKind = "ship";
              targetId = shipEl.dataset.ship || "";
              label = shipEl.dataset.hn || "";
            } else if (zoneEl) {
              const z = (actor.system?.systemZones || []).find(item => item?.id === zoneEl.dataset.syszone);
              if (z && !z.hidden) {
                targetKind = "zone";
                targetId = z.id;
                label = z.name || zoneEl.dataset.hn || "";
              }
            } else if (mvEl) {
              label = "Точка Мандевилля";
            }
            const pingCol = (typeof game !== "undefined" && (game.user?.color?.css || game.user?.color)) || "#f0c86e";
            emitSystemPing(actor.id, wx, wz, {
              targetKind,
              targetId,
              label,
              color: typeof pingCol === "string" ? pingCol : "#f0c86e",
              atlasId: RT.ctx?.atlasId || ""
            });
            playAuspexPing();
            wakeSystem2DPings(host);
            RT.svMoved = false;
            return;
          }
        }
        if (editing() && D.layer === "system" && D.sysTool && D.sysTool !== "select") {
          const actor = game.actors.get(D.sysId);
          const host = sysViewOf();
          if (actor && host && RT.svCam) {
            const r = host.getBoundingClientRect();
            const wx = (ev.clientX - r.left - RT.svCam.x) / RT.svCam.s - CX;
            const wz = (ev.clientY - r.top - RT.svCam.y) / RT.svCam.s - CY;
            const bodyEl = d.tgt?.closest?.("[data-body]");
            const hitBody = bodyEl ? (actor.items.get(bodyEl.dataset.body) || null) : null;
            const zoneEl = !hitBody ? d.tgt?.closest?.("[data-syszone]") : null;
            const lay = layoutSystem(actor, !!game.user?.isGM);
            const hitZone = zoneEl ? (lay.systemZones || []).find(z => z.id === zoneEl.dataset.syszone) || null : null;
            await handleSystemCanvasClick(actor, lay, { hitBody, hitZone, worldX: wx, worldZ: wz });
            RT.svMoved = false;
            return;
          }
        }
        await svActivate(d.tgt);
      }
      RT.svMoved = false;
      return;
    }
    if (D.drag?.holo) {
      if (_holoDragRaf) {
        cancelAnimationFrame(_holoDragRaf); _holoDragRaf = 0;
        flushHoloDragMove();
      }
      _holoDragPending = null;
      const drag = D.drag; D.drag = null;
      _shipDragCardKey = "";
      holoSetDragPreview(null);
      el.querySelector(".sx-hovercard")?.classList.remove("on");
      const p = holoScreenToAtlas(el, ev.clientX, ev.clientY);
      const t = drag.tgt;
      if (drag.moved) {
        if (drag.mode === "holo-orbit" && drag.button === 2) {
          _holoOrbitSuppressedMenu = true;
          setTimeout(() => { _holoOrbitSuppressedMenu = false; }, 120);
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
      return;
    }
    const svg = svgOf();
    if (!D.drag || !svg) return;
    if (_dragRaf) { cancelAnimationFrame(_dragRaf); _dragRaf = 0; }
    _dragEv = null; _dragSvg = null;
    const drag = D.drag; D.drag = null;
    if (_panRaf) { cancelAnimationFrame(_panRaf); _panRaf = 0; }
    if (_panNext) { setView(_panNext, false); _panNext = null; }
    const p = svgPoint(svg, ev);
    const t = drag.tgt;
    if (drag.moved) {
      if (drag.mode === "pan") {
        // При чистом панорамировании масштаб (D.view.w) не меняется — полная перестройка SVG не нужна.
        if (Math.abs(D.view.w - (RT.lastRenderW || D.view.w)) > 1) scheduleMap();
        return;
      }
      if (drag.mode === "ship") {
        drag.shipEl?.classList.remove("dragging");
        clearShipDragFx(svg);
        const snapR = Math.max(54, 58 * svgScale(svg));
        const snap = findSnapSystem(p, snapR);
        const shipEntry = RT.ctx?.fleetById?.[t.id];
        if (snap && (snap.id !== shipEntry?.sys || shipEntry?.inWarp)) {
          D.plan = null; D.course = null;
          D.sel = { kind: "ship", id: t.id };
          if (game.user.isGM) {
            await moveShipFree({ A: atlas(), nodes: RT.ctx.nodes, saveAtlas }, t.id, snap.id);
          } else {
            if (!game.users?.activeGM) {
              drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
              ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера.");
              return;
            }
            try {
              await fleetRequest("freeMove", { ship: t.id, to: snap.id });
              ui.notifications?.info(`Корабль направлен в «${snap.name}» (без проверки).`);
              CB.refresh();
            } catch (err) {
              drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
              console.error("warhammer-dbc | fleetRequest freeMove drag:", err);
              ui.notifications?.error("Не удалось переместить корабль.");
            }
          }
        } else {
          drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
        }
        return;
      }
      if (!editing()) return;
      const A = atlas();
      if (drag.mode === "sys") {
        const nx = drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0];
        const ny = drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1];
        A.pos[t.id] = [Math.round(nx), Math.round(ny)];
        await saveAtlas(A);
        await assignRegions(A, t.id);
      } else if (drag.mode === "label") {
        const l = A.labels.find(x => x.id === t.id);
        if (l && !l.labelLocked) {
          pushEditUndo(A);
          l.x = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
          l.y = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
          await saveAtlas(A);
        }
      } else if (drag.mode === "svg-area-label" && drag.svgLabelMeta) {
        const lm = drag.svgLabelMeta;
        if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
          const nx = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
          const ny = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
          if (lm.kind === "label") {
            const l = A.labels.find(x => x.id === lm.id);
            if (l && !l.labelLocked) { pushEditUndo(A); l.x = nx; l.y = ny; await saveAtlas(A); }
          } else {
            const shp = findShape(A, lm.kind, lm.id);
            if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelPos = [nx, ny]; await saveAtlas(A); }
          }
        }
      } else if (drag.mode === "svg-label-curve" && drag.svgLabelMeta) {
        const lm = drag.svgLabelMeta;
        if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
          const val = clampLabelCurve(drag.liveCurve ?? lm.curve, true);
          if (lm.kind === "label") {
            const l = A.labels.find(x => x.id === lm.id);
            if (l && !l.labelLocked) { pushEditUndo(A); l.curve = val; await saveAtlas(A); }
          } else {
            const shp = findShape(A, lm.kind, lm.id);
            if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelCurve = val; await saveAtlas(A); }
          }
        }
      } else if (drag.mode === "svg-label-rot" && drag.svgLabelMeta) {
        const lm = drag.svgLabelMeta;
        if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
          const val = clampLabelAngle(drag.liveAngle ?? lm.angle, true);
          if (lm.kind === "label") {
            const l = A.labels.find(x => x.id === lm.id);
            if (l && !l.labelLocked) { pushEditUndo(A); l.angle = val; await saveAtlas(A); }
          } else {
            const shp = findShape(A, lm.kind, lm.id);
            if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelAngle = val; await saveAtlas(A); }
          }
        }
      } else if (drag.mode === "vtx" && D.editShape) {
        const shp = findShape(A, D.editShape.kind, D.editShape.id);
        if (shp) { shp.poly[t.i] = [Math.round(p[0]), Math.round(p[1])]; await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
      }
      return;
    }
    await onMapClick(p, t);
  }));

  el.addEventListener("dblclick", safeAsync("dblclick", async ev => {
    const inStage = ev.target.closest(".sx-holo-stage") && isHololithMode();
    if (!ev.target.closest(".sx-map") && !inStage) return;
    if (!editing()) {
      if (D.layer !== "sector") return;
      const hit = inStage
        ? holoHitTest(el, ev.clientX, ev.clientY)
        : (() => {
            const g = ev.target.closest?.(".sx-sys, .sx-sys-name");
            const id = g ? (g.dataset.id || g.dataset.for || "") : "";
            return id ? { k: "system", id } : null;
          })();
      if (hit?.k === "system" && hit.id) await enterSystem(hit.id);
      return;
    }
    if (["sector", "subsector", "zone"].includes(D.tool) && D.pts.length >= 3) {
      const k = inStage ? (holoCamera().visibleAtlasWidth() / Math.max(240, holoCamera().vw)) : svgScale(svgOf());
      if (D.pts.length > 3 && dist(D.pts.at(-1), D.pts.at(-2)) < 8 * k) D.pts.pop();
      await finishPolygon();
    }
  }));

  el.addEventListener("contextmenu", safeAsync("contextmenu", async ev => {
    const pl = ev.target.closest("[data-pactor]");
    if (pl && D.tab === "prot") {
      handleProtContextMenu(ev, pl);
      return;
    }
    if (ev.target.closest(".sx-compass") && isHololithMode()) {
      ev.preventDefault();
      holoResetPose(340);
      return;
    }
    if (ev.target.closest(".sx-holo-stage") && isHololithMode()) {
      ev.preventDefault();
      if (_holoOrbitSuppressedMenu) return;
      const hit = holoHitTest(el, ev.clientX, ev.clientY);
      if (editing() && D.editShape && hit?.k === "vtx") {
        const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
        if (shp && shp.poly.length > 3) { pushEditUndo(A); shp.poly.splice(Number(hit.i), 1); await saveAtlas(A); }
        return;
      }
      if (!editing() && D.layer === "sector") {
        if (hit?.k === "system") {
          const cmdShip = activeCommandShip(RT.ctx);
          if (cmdShip && cmdShip.sys && !cmdShip.inWarp) {
            holoSetCoursePreview(null);
            if (cmdShip.sys === hit.id) {
              D.course = null;
              if (D.plan?.ship === cmdShip.id) D.plan = null;
              if (game.user.isGM && atlasRaw()?.plan?.ship === cmdShip.id) { const A = atlas(); A.plan = null; await saveAtlas(A); }
              else { D.sel = { kind: "ship", id: cmdShip.id }; CB.refresh(); }
              return;
            }
            await setCourse(cmdShip.id, hit.id, false);
            return;
          }
        } else if (D.course) {
          D.course = null;
          holoSetCoursePreview(null);
          CB.refresh();
        }
      }
      return;
    }
    const vtx = ev.target.closest(".sx-vtx");
    if (vtx && editing() && D.editShape) {
      ev.preventDefault();
      const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp && shp.poly.length > 3) {
        shp.poly.splice(Number(vtx.dataset.i), 1);
        await saveAtlas(A);
      }
      return;
    }
    if (!editing() && D.layer === "sector" && ev.target.closest(".sx-map")) {
      const sysHit = ev.target.closest(".sx-sys, .sx-sys-name");
      const sysId = sysHit ? (sysHit.dataset.id || sysHit.dataset.for || "") : "";
      if (sysId) {
        const cmdShip = activeCommandShip(RT.ctx);
        if (cmdShip && cmdShip.sys && !cmdShip.inWarp) {
          ev.preventDefault();
          clearCoursePreview();
          if (cmdShip.sys === sysId) {
            D.course = null;
            if (D.plan?.ship === cmdShip.id) D.plan = null;
            if (game.user.isGM && atlasRaw()?.plan?.ship === cmdShip.id) {
              const A = atlas(); A.plan = null; await saveAtlas(A);
            } else {
              D.sel = { kind: "ship", id: cmdShip.id };
              CB.refresh();
            }
            return;
          }
          await setCourse(cmdShip.id, sysId, false);
          return;
        }
      } else if (D.course) {
        ev.preventDefault();
        D.course = null;
        clearCoursePreview();
        CB.refresh();
      }
    }
  }));

  let _hoverRaf = 0, _hoverEv = null;
  let _lastMapKey = "", _mapCardW = 220, _mapCardH = 74;
  let _hoverPlanCache = { ctx: null, shipId: "", from: "", map: new Map() };
  let _sysHoverRaf = 0, _sysHoverEv = null;
  let _lastSysEl = null, _sysCardW = 200, _sysCardH = 60;

  el.addEventListener("pointermove", ev => {
    if (D.drag) return;
    const sysHost = ev.target.closest?.(".sx-sysview");
    if (sysHost) {
      _sysHoverEv = ev;
      if (_sysHoverRaf) return;
      _sysHoverRaf = requestAnimationFrame(() => {
        _sysHoverRaf = 0;
        const e = _sysHoverEv; if (!e) return;
        const host = el.querySelector(".sx-sysview");
        const card = host?.querySelector(".sv-hover");
        if (!host || !card) return;
        const t = RT.svDrag ? null : e.target.closest?.("[data-hn]");
        if (!t) {
          if (_lastSysEl) { _lastSysEl = null; card.classList.remove("on"); }
          return;
        }
        if (t !== _lastSysEl) {
          _lastSysEl = t;
          card.className = `sv-hover on own-${t.dataset.hk || "none"}`;
          card.innerHTML = `<b>${esc(t.dataset.hn)}</b>${t.dataset.ht ? `<small>${esc(t.dataset.ht)}</small>` : ""}${t.dataset.ho ? `<em>${esc(t.dataset.ho)}</em>` : ""}${(!editing() || !D.sysTool || D.sysTool === "select") ? `<span class="hc-hint">ЛКМ — выбрать · Shift+ЛКМ — пинг</span>` : ""}`;
          _sysCardW = card.offsetWidth || 200;
          _sysCardH = card.offsetHeight || 60;
        }
        const r = host.getBoundingClientRect();
        const x = e.clientX - r.left + 16, y = e.clientY - r.top + 14;
        card.style.left = `${Math.min(x, r.width - _sysCardW - 8)}px`;
        card.style.top = `${Math.min(y, r.height - _sysCardH - 8)}px`;
      });
      return;
    }

    _hoverEv = ev;
    if (_hoverRaf) return;
    _hoverRaf = requestAnimationFrame(() => {
      _hoverRaf = 0;
      const e = _hoverEv; if (!e || D.drag) return;
      const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
      if (!card || !wrap) return;
      let isRoute = false, isShip = false, isZone = false, isWorld = false, id = "", hitKind = "";
      if (isHololithMode() && e.target.closest?.(".sx-holo-stage")) {
        holoUpdateCoords(el, e.clientX, e.clientY);
        if (performance.now() - (RT._lastWheelAt || 0) < 140) return;
        const hHit = holoHitTest(el, e.clientX, e.clientY);
        holoSetHover(hHit);
        if (hHit && ["system", "world", "ship", "route", "zone"].includes(hHit.k)) {
          hitKind = hHit.k;
          id = hHit.id || "";
          isRoute = hHit.k === "route";
          isShip = hHit.k === "ship";
          isZone = hHit.k === "zone";
          isWorld = hHit.k === "world";
        }
      } else {
        const g = e.target.closest?.(".sx-map .sx-sys, .sx-map .sx-sys-name, .sx-map .sx-ship, .sx-map .sx-route, .sx-map .sx-zone, .sx-map .sx-zone-name");
        isRoute = !!g?.classList.contains("sx-route");
        isShip = !!g?.classList.contains("sx-ship");
        isZone = !!(g?.classList.contains("sx-zone") || g?.classList.contains("sx-zone-name"));
        id = g ? (g.dataset.id || g.dataset.for || "") : "";
        hitKind = g ? (isShip ? "ship" : isRoute ? "route" : isZone ? "zone" : "system") : "";
      }
      const key = !hitKind ? "" : `${isShip ? "sh" : isRoute ? "rt" : isZone ? "zn" : isWorld ? "wl" : "sy"}:${id}:${D.ruler ? 1 : 0}:${D.course || ""}:${D.activeShip || ""}:${D.sel?.id || ""}:${D.eraId || ""}`;
      if (!key) {
        if (_lastMapKey) { _lastMapKey = ""; card.classList.remove("on"); clearCoursePreview(); holoSetCoursePreview(null); }
        return;
      }
      if (key !== _lastMapKey) {
        const s = !isShip && !isRoute && !isZone && !isWorld ? RT.ctx?.byId?.[id] : null;
        const w = isWorld ? (RT.ctx?.A?.worlds || []).find(x => x.id === id) : null;
        const f = isShip ? RT.ctx?.fleetById?.[id] : null;
        const rt = isRoute ? (RT.ctx?.A?.routes || []).find(x => x.id === id) : null;
        const zn = isZone ? (RT.ctx?.A?.zones || []).find(x => x.id === id) : null;
        if (!s && !w && !f && !rt && !zn) { _lastMapKey = ""; card.classList.remove("on"); clearCoursePreview(); return; }
        _lastMapKey = key;
        if (w) {
          clearCoursePreview();
          card.className = "sv-hover sx-hovercard on own-imperial";
          card.innerHTML = `<b>${w.capital || w.key ? "✦ " : ""}${esc(w.name)}</b><small>${esc(w.type || "Мир")}${w.sub ? ` · ${esc(w.sub)}` : ""}</small>${w.loyalty ? `<em>${esc(w.loyalty)}${w.population ? ` · ${esc(w.population)}` : ""}</em>` : ""}<i class="hc-hint">клик — открыть 3D-досье мира</i>`;
        } else if (s) {
          const inh = s.inhabitants.filter(kk => game.user.isGM || kk !== "heretics").map(kk => INHABITANTS[kk]).join(", ");
          const cmdShip = !editing() && !D.ruler ? activeCommandShip(RT.ctx) : null;
          let hintText = D.ruler
            ? "клик — точка дальномера"
            : (isHololithMode() ? "ЛКМ — досье · 2× ЛКМ — 3D орбиты · Shift+ЛКМ — пинг" : "ЛКМ — войти в систему");
          let preview = null;
          if (cmdShip && cmdShip.sys && !cmdShip.inWarp && cmdShip.sys !== s.id && RT.ctx?.nodes) {
            if (_hoverPlanCache.ctx !== RT.ctx || _hoverPlanCache.shipId !== cmdShip.id || _hoverPlanCache.from !== cmdShip.sys) {
              _hoverPlanCache = { ctx: RT.ctx, shipId: cmdShip.id, from: cmdShip.sys, map: new Map() };
            }
            if (_hoverPlanCache.map.has(s.id)) {
              preview = _hoverPlanCache.map.get(s.id);
            } else {
              preview = planCourse({ A: RT.ctx.A, nodes: RT.ctx.nodes, inPoly }, cmdShip.sys, s.id, { direct: false });
              _hoverPlanCache.map.set(s.id, preview);
            }
            const estMn = preview ? preview.legs.reduce((n, l) => n + l.est[0], 0) : 0;
            const estMx = preview ? preview.legs.reduce((n, l) => n + l.est[1], 0) : 0;
            const estTag = preview ? ` (~${estMn}–${estMx} сут.${preview.legs.length > 1 ? `, ${preview.legs.length} отр.` : ""})` : "";
            hintText = D.course
              ? `ЛКМ — курс «${esc(cmdShip.name)}»${estTag}`
              : `ЛКМ — досье · 2× ЛКМ — 3D орбиты · ПКМ — курс «${esc(cmdShip.name)}»${estTag}${isHololithMode() ? " · Shift+ЛКМ — пинг" : ""}`;
          } else if (D.course) {
            hintText = "корабль уже в этой системе";
          }
          if (D.course && preview) {
            if (isHololithMode()) holoSetCoursePreview(preview);
            else drawCoursePreview(svgOf(), preview);
          } else {
            clearCoursePreview();
            holoSetCoursePreview(null);
          }
          card.className = `sv-hover sx-hovercard on own-${s.chaos && game.user.isGM ? "chaos" : s.inhabitants.includes("mechanicus") ? "mechanicus" : s.inhabitants.includes("astartes") ? "astartes" : s.lost ? "abandoned" : "imperial"}`;
          card.innerHTML = `<b>${s.key || s.capital ? "✦ " : ""}${esc(s.name)}</b><small>${esc(STAR_CLASSES[s.starClass] || "")}${s.region ? ` · ${esc(s.region)}` : ""}</small>
            <em>${s.lost ? "Потерянный мир · " : ""}тел ${s.total || 0} · обитаемых ${s.habitable || 0}${inh ? ` · ${esc(inh)}` : ""}</em>
            <i class="hc-hint">${hintText}</i>`;
        } else if (f) {
          clearCoursePreview();
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(f.name)}</b><small>${esc(SHIP_RELATIONS[f.rel]?.label || "Корабль")}</small><em>${esc(RT.ctx?.byId?.[f.sys]?.name || "")}</em>${(game.user.isGM || f.canMove) ? `<i class="hc-hint">перетащите на звезду — переместить · клик — досье</i>` : ""}`;
        } else if (rt) {
          clearCoursePreview();
          const nodes = RT.ctx?.nodes;
          const na = nodes?.[rt.a]?.name || "?", nb = nodes?.[rt.b]?.name || "?";
          const kd = ROUTE_KINDS[rt.kind] || ROUTE_KINDS.stable;
          const est = nodes ? travelEstimate(rt, nodes, RT.ctx?.A) : null;
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(na)} ↔ ${esc(nb)}</b><small style="color:${kd.color}">${esc(kd.label)}${est ? ` · ${esc(est.formula)} сут.${est.mult > 1 ? ` ×${est.mult}` : ""}` : ""}</small>${rt.note ? `<em>${esc(rt.note)}</em>` : ""}`;
        } else if (zn) {
          clearCoursePreview();
          const kd = ZONE_KINDS[zn.kind] || ZONE_KINDS.hazard;
          const descShort = zn.desc ? (zn.desc.length > 96 ? `${zn.desc.slice(0, 94)}…` : zn.desc) : "";
          const ownerPart = zn.kind === "territory" && zn.owner ? ` · ${zn.owner}` : "";
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(zn.name || kd.label)}</b><small style="color:${zn.color || kd.color}">${esc(kd.label)}${esc(ownerPart)}${zn.gmOnly ? " · [ГМ]" : ""}</small>${descShort ? `<em>${esc(descShort)}</em>` : ""}<i class="hc-hint">${editing() ? "клик — выбрать и править зону" : "клик — открыть досье зоны"}</i>`;
        }
        _mapCardW = card.offsetWidth || 220;
        _mapCardH = card.offsetHeight || 74;
      }
      const nowRectAt = performance.now();
      if (!_hoverWrapRect || nowRectAt - _hoverWrapRectAt > 250) {
        _hoverWrapRect = wrap.getBoundingClientRect();
        _hoverWrapRectAt = nowRectAt;
      }
      const r = _hoverWrapRect;
      card.style.left = `${Math.min(e.clientX - r.left + 16, r.width - _mapCardW - 8)}px`;
      card.style.top = `${Math.min(e.clientY - r.top + 14, r.height - _mapCardH - 8)}px`;
    });
  });

  let _lastHoverSysName = null;
  let _lastHoverSub = null, _lastHoverSubName = null;
  let _lastHoverZone = null, _lastHoverZoneName = null;
  const clearSubHover = () => {
    _lastHoverSub?.classList.remove("hover");
    _lastHoverSubName?.classList.remove("hover");
    _lastHoverSub = null;
    _lastHoverSubName = null;
  };
  const clearZoneHover = () => {
    _lastHoverZone?.classList.remove("hover");
    _lastHoverZoneName?.classList.remove("hover");
    _lastHoverZone = null;
    _lastHoverZoneName = null;
  };

  el.querySelector(".sx-mapwrap")?.addEventListener("pointerleave", () => {
    if (_hoverRaf) { cancelAnimationFrame(_hoverRaf); _hoverRaf = 0; }
    if (_sysHoverRaf) { cancelAnimationFrame(_sysHoverRaf); _sysHoverRaf = 0; }
    _hoverEv = null;
    _sysHoverEv = null;
    _lastMapKey = "";
    _lastSysEl = null;
    _hoverWrapRect = null;
    _hoverWrapRectAt = 0;
    clearSubHover();
    clearZoneHover();
    clearCoursePreview();
    holoSetHover(null);
    holoSetCoursePreview(null);
    holoUpdateCoords(el, null, null);
    el.querySelectorAll(".sv-hover").forEach(c => c.classList.remove("on"));
  });

  el.addEventListener("pointercancel", () => {
    if (_holoDragRaf) { cancelAnimationFrame(_holoDragRaf); _holoDragRaf = 0; }
    if (_dragRaf) { cancelAnimationFrame(_dragRaf); _dragRaf = 0; }
    if (_panRaf) { cancelAnimationFrame(_panRaf); _panRaf = 0; }
    if (_svRaf) { cancelAnimationFrame(_svRaf); _svRaf = 0; }
    _holoDragPending = null;
    _dragEv = null;
    _dragSvg = null;
    _panNext = null;
    D.drag = null;
    RT.svDrag = null;
    RT.svMoved = false;
    clearShipDragFx();
    holoSetDragPreview(null);
  });

  el.addEventListener("pointerover", ev => {
    if (D.drag || isHololithMode()) return;
    const g = ev.target.closest?.(".sx-sys");
    const next = g ? el.querySelector(`.sx-sys-name[data-for="${g.dataset.id}"]`) : null;
    if (_lastHoverSysName !== next) {
      _lastHoverSysName?.classList.remove("hover");
      next?.classList.add("hover");
      _lastHoverSysName = next;
    }
    const zoneHit = ev.target.closest?.(".sx-zone, .sx-zone-name");
    const zoneId = zoneHit?.dataset.id || "";
    const nextZone = zoneId ? el.querySelector(`.sx-zone[data-id="${zoneId}"]`) : null;
    const nextZoneNm = zoneId ? el.querySelector(`.sx-zone-name[data-id="${zoneId}"]`) : null;
    if (_lastHoverZone !== nextZone || _lastHoverZoneName !== nextZoneNm) {
      clearZoneHover();
      nextZone?.classList.add("hover");
      nextZoneNm?.classList.add("hover");
      _lastHoverZone = nextZone;
      _lastHoverZoneName = nextZoneNm;
    }
    const subHit = !zoneId ? ev.target.closest?.(".sx-sub, .sx-sub-name") : null;
    const subId = subHit?.dataset.id || "";
    const nextSub = subId ? el.querySelector(`.sx-sub[data-id="${subId}"]`) : null;
    const nextSubNm = subId ? el.querySelector(`.sx-sub-name[data-id="${subId}"]`) : null;
    if (_lastHoverSub !== nextSub || _lastHoverSubName !== nextSubNm) {
      clearSubHover();
      nextSub?.classList.add("hover");
      nextSubNm?.classList.add("hover");
      _lastHoverSub = nextSub;
      _lastHoverSubName = nextSubNm;
    }
  });
}
