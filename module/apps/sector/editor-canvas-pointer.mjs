// module/apps/sector/editor-canvas-pointer.mjs
// События указателя, колёсика, розы ветров, контекстного меню и всплывающих карточек на холсте карты и слоя системы.

import { D, RT, editing, atlasRaw, maxZoomW, setProtZoom } from "./state-storage.mjs";
import { dist } from "./geometry.mjs";
import { applyProtectorateZoom } from "./protectorate-tab.mjs";
import {
  svgScale, setView, cancelViewAnim, applyCam, svZoom, enterSystem, isHololithMode, isLayerTransitioning
} from "./map-render.mjs";
import {
  holoCamera, holoWake, holoScreenToAtlas, holoHitTest, holoAlignNorth, holoResetPose, holoSetDragPreview
} from "./map-hololith.mjs";
import { safeAsync } from "./editor-dialogs.mjs";
import {
  fastSvgPoint, clearShipDragFx, startSvgPointerDown, applySvgEntityDragFrame,
  commitSvgPointerUp, commitSysViewPointerUp
} from "./editor-wire/pointer-svg-drag.mjs";
import { startHoloPointerDown, moveHoloDrag, commitHoloPointerUp } from "./editor-wire/pointer-holo-drag.mjs";
import { wireCanvasHoverAndMenus } from "./editor-wire/pointer-hover.mjs";

export function wireCanvasPointers(el) {
  let _holoDragRaf = 0, _holoDragPending = null;
  let _holoWheelRaf = 0, _holoWheelDy = 0, _holoWheelMode = 0, _holoWheelCx = 0, _holoWheelCy = 0, _holoWheelStage = null;
  let _wheelRaf = 0, _wheelFactor = 1, _wheelClientX = 0, _wheelClientY = 0, _wheelSvg = null, _wheelRect = null, _wheelRectAt = 0;

  const st = {
    svgOf: () => el.querySelector(".sx-map"),
    holoOf: () => el.querySelector(".sx-holo-stage"),
    sysViewOf: () => el.querySelector(".sx-sysview"),
    panRaf: 0,
    panNext: null,
    holoRect: null,
    holoRectAt: 0,
    svRaf: 0,
    dragRaf: 0,
    dragEv: null,
    dragSvg: null,
    shipSnapEl: null,
    shipDragCardKey: "",
    shipDragCardW: 210,
    shipDragCardH: 52,
    holoOrbitSuppressedMenu: false,
    clearMapHover: null,
    scheduleHoloDragMove: null,
    cancelHoloDragMove: null,
    flushHoloDragMoveNow: null
  };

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

  st.scheduleHoloDragMove = pend => {
    _holoDragPending = pend;
    if (!_holoDragRaf) _holoDragRaf = requestAnimationFrame(flushHoloDragMove);
  };
  st.cancelHoloDragMove = () => {
    if (_holoDragRaf) { cancelAnimationFrame(_holoDragRaf); _holoDragRaf = 0; }
    _holoDragPending = null;
  };
  st.flushHoloDragMoveNow = () => {
    if (_holoDragRaf) {
      cancelAnimationFrame(_holoDragRaf);
      _holoDragRaf = 0;
      flushHoloDragMove();
    }
    _holoDragPending = null;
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
      if (isLayerTransitioning()) return;
      cancelViewAnim();
      const nowWheel = performance.now();
      RT._lastWheelAt = nowWheel;
      st.clearMapHover?.(true);
      if (!st.holoRect || nowWheel - st.holoRectAt > 250) {
        st.holoRect = stage.getBoundingClientRect();
        st.holoRectAt = nowWheel;
      }
      // Коалесцируем быструю очередь wheel-событий в 1 импульс на кадр RAF
      let dyNorm = Number(ev.deltaY) || 0;
      if (ev.deltaMode === 1) dyNorm *= 28;
      else if (ev.deltaMode === 2) dyNorm *= 160;
      _holoWheelDy = Math.max(-240, Math.min(240, _holoWheelDy + dyNorm));
      _holoWheelMode = 0;
      _holoWheelCx = ev.clientX;
      _holoWheelCy = ev.clientY;
      _holoWheelStage = stage;
      if (_holoWheelRaf) return;
      const flushHoloWheel = () => {
        _holoWheelRaf = 0;
        const dy = _holoWheelDy;
        const cx = _holoWheelCx, cy = _holoWheelCy;
        _holoWheelDy = 0;
        if (!dy || isLayerTransitioning() || !D.open || D.layer !== "sector" || !_holoWheelStage?.isConnected) return;
        const r = st.holoRect || _holoWheelStage.getBoundingClientRect();
        const sx = cx - r.left, sy = cy - r.top;
        const cam = holoCamera();
        const atFloor = cam.dist <= cam.minDist * 1.06;
        cam.impulseZoom(dy, sx, sy, _holoWheelMode);
        holoWake();
        // При сильном приближении (3 щелчка в упор к системе) — мягкий «скачок в варп» и переход к 3D-системе
        if (dy < 0 && !editing() && !D.course && atFloor && RT.ctx) {
          RT._inEdgeTicks = (RT._inEdgeTicks || 0) + 1;
          if (RT._inEdgeTicks >= 3) {
            const hit = holoHitTest(el, cx, cy);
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
      };
      if (typeof requestAnimationFrame === "function") _holoWheelRaf = requestAnimationFrame(flushHoloWheel);
      else flushHoloWheel();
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
      const cst = {
        pid: ev.pointerId,
        cx,
        cy,
        sx: ev.clientX,
        sy: ev.clientY,
        lastA: Math.atan2(ev.clientY - cy, ev.clientX - cx),
        dragged: false
      };
      cmp.setPointerCapture?.(ev.pointerId);
      const onMove = me => {
        if (me.pointerId !== cst.pid) return;
        if (!cst.dragged && Math.hypot(me.clientX - cst.sx, me.clientY - cst.sy) >= 4) {
          if (editing()) return;
          cst.dragged = true;
          cmp.classList.add("is-dragging");
          cancelViewAnim();
          holoCamera().stopMomentum();
        }
        if (!cst.dragged) return;
        const a = Math.atan2(me.clientY - cst.cy, me.clientX - cst.cx);
        let dA = a - cst.lastA;
        while (dA > Math.PI) dA -= Math.PI * 2;
        while (dA < -Math.PI) dA += Math.PI * 2;
        cst.lastA = a;
        const cam = holoCamera();
        cam.yaw += dA;
        cam.updateMatrices();
        holoWake();
      };
      const onEnd = ue => {
        if (ue.pointerId !== cst.pid) return;
        cmp.removeEventListener("pointermove", onMove);
        cmp.removeEventListener("pointerup", onEnd);
        cmp.removeEventListener("pointercancel", onEnd);
        cmp.classList.remove("is-dragging");
        try { cmp.releasePointerCapture?.(cst.pid); } catch { /* ignore */ }
        if (!cst.dragged && ue.type === "pointerup") {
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
      startHoloPointerDown(el, stage, ev, st);
      return;
    }
    const svg = ev.target.closest(".sx-map");
    if (!svg || ev.button !== 0) return;
    cancelViewAnim();
    startSvgPointerDown(el, svg, ev);
  });

  const cancelDrag = () => {
    st.cancelHoloDragMove();
    if (st.svRaf) { cancelAnimationFrame(st.svRaf); st.svRaf = 0; }
    if (st.dragRaf) { cancelAnimationFrame(st.dragRaf); st.dragRaf = 0; }
    if (st.panRaf) { cancelAnimationFrame(st.panRaf); st.panRaf = 0; }
    st.dragEv = null;
    st.dragSvg = null;
    st.panNext = null;
    if (D.drag?.mode === "ship" && D.drag.shipEl) {
      D.drag.shipEl.setAttribute("transform", D.drag.shipBaseAttr || "");
      D.drag.shipEl.classList.remove("dragging");
    }
    clearShipDragFx(el, st);
    holoSetDragPreview(null);
    st.shipDragCardKey = "";
    el.querySelector(".sx-hovercard")?.classList.remove("on");
    D.drag = null;
    RT.svDrag = null;
    RT.svMoved = false;
  };
  el.addEventListener("pointercancel", cancelDrag);
  el.addEventListener("lostpointercapture", cancelDrag);

  const scheduleSvgDrag = () => {
    if (!st.dragRaf) st.dragRaf = requestAnimationFrame(() => applySvgEntityDragFrame(el, st));
  };

  el.addEventListener("pointermove", ev => {
    if (RT.svDrag) {
      const dx = ev.clientX - RT.svDrag.x, dy = ev.clientY - RT.svDrag.y;
      if (!RT.svMoved && Math.hypot(dx, dy) < 4) return;
      RT.svMoved = true;
      RT.svCam = { ...RT.svCam, x: RT.svDrag.cx + dx, y: RT.svDrag.cy + dy };
      if (!st.svRaf) {
        st.svRaf = requestAnimationFrame(() => {
          st.svRaf = 0;
          const host = st.sysViewOf();
          if (host) applyCam(host);
        });
      }
      return;
    }
    if (D.drag?.holo) {
      moveHoloDrag(el, ev, st);
      return;
    }
    const stageHov = !D.drag && isHololithMode() ? ev.target.closest?.(".sx-holo-stage") : null;
    if (stageHov && editing() && (D.pts.length || D.routeFrom)) {
      D.cursor = holoScreenToAtlas(el, ev.clientX, ev.clientY);
      holoWake();
      return;
    }
    const svg = ev.target.closest?.(".sx-map") || (D.drag ? st.svgOf() : null);
    if (!svg) return;
    if (!D.drag && editing() && (D.pts.length || D.routeFrom)) {
      st.dragEv = { clientX: ev.clientX, clientY: ev.clientY };
      st.dragSvg = svg;
      scheduleSvgDrag();
      return;
    }
    if (!D.drag) return;
    const dx = ev.clientX - D.drag.start[0], dy = ev.clientY - D.drag.start[1];
    if (!D.drag.moved && Math.hypot(dx, dy) < 4) return;
    D.drag.moved = true;
    if (D.drag.mode === "pan") {
      const kk = D.drag.kk || svgScale(svg, D.drag.view0);
      st.panNext = { x: D.drag.view0.x - dx * kk, y: D.drag.view0.y - dy * kk, w: D.drag.view0.w };
      if (!st.panRaf) {
        st.panRaf = requestAnimationFrame(() => {
          st.panRaf = 0;
          if (st.panNext) { setView(st.panNext, false); st.panNext = null; }
        });
      }
      return;
    }
    st.dragEv = { clientX: ev.clientX, clientY: ev.clientY };
    st.dragSvg = svg;
    scheduleSvgDrag();
  }, { passive: true });

  el.addEventListener("pointerup", safeAsync("pointerup", async ev => {
    if (RT.svDrag) {
      await commitSysViewPointerUp(ev, st);
      return;
    }
    if (D.drag?.holo) {
      await commitHoloPointerUp(el, ev, st);
      return;
    }
    const svg = st.svgOf();
    if (!D.drag || !svg) return;
    await commitSvgPointerUp(el, svg, ev, st);
  }));

  wireCanvasHoverAndMenus(el, st);
}
