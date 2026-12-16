// module/apps/sector/system3d/input.mjs
// Интерактивность 3D-оррерия системы: RAF-троттлинг pointermove, кэш размеров тултипа, зум/орбита/клик.

import { ZONES } from "../../../constants/star-system.mjs";
import { esc } from "../../../helpers/html.mjs";
import { D, CB, editing } from "../state-storage.mjs";
import {
  SYS_TOOL_BY_KEY, canHostSatellite, computeOrbitPlacement, handleSystemCanvasClick
} from "../system-editor.mjs";

export function hitTestSystem3D(S3D, sx, sy) {
  let best = null, bd = Infinity;
  for (let i = 0; i < S3D.hits.length; i++) {
    const h = S3D.hits[i];
    const d = Math.hypot(sx - h.x, sy - h.y);
    if (d <= h.r && d < bd) { bd = d; best = h; }
  }
  return best;
}

export function wireSystem3DInput(S3D, host, stage, { onFit, onFocusBody }) {
  let outEdgeTicks = 0;
  let lastExitAt = 0;
  let moveRaf = 0;
  let pendingEv = null;
  let dragRaf = 0;
  let dragPending = null;
  let stageRect = null;
  let stageRectAt = 0;
  let lastCardKey = "";
  let cardW = 190;
  let cardH = 48;
  const card = host.querySelector(".sv-hover");

  const getStageRect = now => {
    if (!stageRect || now - stageRectAt > 250) {
      stageRect = stage.getBoundingClientRect();
      stageRectAt = now;
    }
    return stageRect;
  };

  const flushDragMove = () => {
    dragRaf = 0;
    const pend = dragPending;
    dragPending = null;
    if (!pend || !S3D.drag) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - S3D.drag.lastAt) / 1000);
    if (S3D.drag.mode === "orbit") {
      S3D.cam.orbitByPixels(pend.clientX - S3D.drag.last[0], pend.clientY - S3D.drag.last[1]);
    } else {
      S3D.focusBodyId = "";
      S3D.cam.panByScreenDelta(
        S3D.drag.last[0] - S3D.drag.rectLeft,
        S3D.drag.last[1] - S3D.drag.rectTop,
        pend.clientX - S3D.drag.rectLeft,
        pend.clientY - S3D.drag.rectTop,
        dt
      );
    }
    S3D.drag.last = [pend.clientX, pend.clientY];
    S3D.drag.lastAt = now;
    S3D._dirty = true;
  };

  const hideCard = () => {
    if (lastCardKey) {
      lastCardKey = "";
      card?.classList.remove("on");
    }
  };

  const updateCard = (key, html, sx, sy, rectW, rectH) => {
    if (!card) return;
    if (!key) { hideCard(); return; }
    if (key !== lastCardKey) {
      lastCardKey = key;
      card.className = "sv-hover on";
      card.innerHTML = html;
      cardW = card.offsetWidth || 190;
      cardH = card.offsetHeight || 48;
    }
    card.style.left = `${Math.min(sx + 16, rectW - cardW - 8)}px`;
    card.style.top = `${Math.min(sy + 14, rectH - cardH - 8)}px`;
  };

  const onWheel = ev => {
    if (ev.target.closest(".sv-ctl, .sv3d-quickbar")) return;
    ev.preventDefault();
    ev.stopPropagation();
    const r = getStageRect(performance.now());
    if (S3D.focusBodyId && ev.deltaY > 0) {
      S3D.focusBodyId = "";
    }
    const atOuterEdge = !S3D.focusBodyId && ev.deltaY > 0 && S3D.cam.dist >= S3D.cam.maxDist * 0.96;
    S3D.cam.impulseZoom(ev.deltaY, ev.clientX - r.left, ev.clientY - r.top, ev.deltaMode);
    S3D._dirty = true;
    if (atOuterEdge) {
      outEdgeTicks++;
      const nowAt = performance.now();
      if (outEdgeTicks >= 3 && nowAt - lastExitAt > 950) {
        outEdgeTicks = 0;
        lastExitAt = nowAt;
        const backBtn = document.querySelector('#wh-sector [data-act="sys-exit"]');
        backBtn?.click?.();
      }
    } else {
      outEdgeTicks = 0;
    }
  };

  const onPointerDown = ev => {
    if (ev.target.closest(".sv-ctl, .sv3d-quickbar")) return;
    if (ev.button !== 0 && ev.button !== 2) return;
    ev.stopPropagation();
    S3D.cam.stopMomentum();
    const r = stage.getBoundingClientRect();
    const now = performance.now();
    stageRect = r;
    stageRectAt = now;
    S3D.drag = {
      btn: ev.button,
      mode: (ev.button === 2 || ev.shiftKey) ? "orbit" : "pan",
      start: [ev.clientX, ev.clientY],
      last: [ev.clientX, ev.clientY],
      lastAt: now,
      rectLeft: r.left,
      rectTop: r.top,
      moved: false
    };
    stage.setPointerCapture(ev.pointerId);
  };

  const flushHoverMove = () => {
    moveRaf = 0;
    const ev = pendingEv;
    pendingEv = null;
    if (!ev || S3D.drag || !stage.isConnected) return;
    const r = stage.getBoundingClientRect();
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    const prevHover = S3D.hoverId;
    const hit = hitTestSystem3D(S3D, sx, sy);
    S3D.hoverId = hit?.id || "";
    const sysEdActive = editing() && D.sysTool && D.sysTool !== "select";
    if (prevHover !== S3D.hoverId || sysEdActive) S3D._dirty = true;
    const wp = sysEdActive ? S3D.cam.screenToWorld(sx, sy) : null;
    S3D.hoverWorld = wp ? [wp[0], wp[1]] : null;
    if (sysEdActive) {
      stage.style.cursor = D.sysTool === "erase" ? (hit?.kind === "body" ? "not-allowed" : "crosshair") : "crosshair";
    } else {
      stage.style.cursor = hit ? "pointer" : "grab";
    }
    if (!card) return;
    if (sysEdActive) {
      const hitBody = hit?.kind === "body" ? S3D.layout?.byId?.get(hit.id) || null : null;
      if (D.sysTool === "erase") {
        if (hitBody) {
          updateCard(`ed:erase:${hit.id}`, `<b>Удалить: ${esc(hit.name)}</b><i>ЛКМ — убрать из системы</i>`, sx, sy, r.width, r.height);
        } else {
          hideCard();
        }
      } else if (hitBody && canHostSatellite(hitBody) && D.sysTool !== "star" && D.sysTool !== "asteroidBelt") {
        const satLbl = (D.sysTool === "planet" || D.sysTool === "gasGiant" || D.sysTool === "moon")
          ? "Спутник"
          : (SYS_TOOL_BY_KEY[D.sysTool]?.short || "Объект");
        updateCard(`ed:sat:${D.sysTool}:${hit.id}`, `<b>+ ${esc(satLbl)}</b><i>ЛКМ — на орбиту «${esc(hit.name)}»</i>`, sx, sy, r.width, r.height);
      } else if (wp) {
        const pl = computeOrbitPlacement(S3D.layout, wp[0], wp[1], null, D.sysTool);
        const lbl = SYS_TOOL_BY_KEY[D.sysTool]?.short || "Объект";
        const subTxt = D.sysTool === "star"
          ? (pl.starGroup > 0 ? "Далёкий компаньон" : "Тесная двойная")
          : (ZONES[pl.zone] || "Орбита");
        updateCard(`ed:place:${D.sysTool}:${subTxt}`, `<b>+ ${esc(lbl)}</b><i>ЛКМ · ${esc(subTxt)}</i>`, sx, sy, r.width, r.height);
      } else {
        hideCard();
      }
    } else if (hit) {
      updateCard(`hit:${hit.kind}:${hit.id}:${hit.name}:${hit.sub}`, `<b>${esc(hit.name)}</b><i>${esc(hit.sub)}</i>`, sx, sy, r.width, r.height);
    } else {
      hideCard();
    }
  };

  const onPointerMove = ev => {
    if (S3D.drag) {
      ev.stopPropagation();
      const dxT = ev.clientX - S3D.drag.start[0], dyT = ev.clientY - S3D.drag.start[1];
      if (!S3D.drag.moved && Math.hypot(dxT, dyT) < 4) return;
      S3D.drag.moved = true;
      dragPending = { clientX: ev.clientX, clientY: ev.clientY };
      if (!dragRaf && typeof requestAnimationFrame === "function") {
        dragRaf = requestAnimationFrame(flushDragMove);
      } else if (typeof requestAnimationFrame !== "function") {
        flushDragMove();
      }
      return;
    }
    pendingEv = { clientX: ev.clientX, clientY: ev.clientY };
    if (!moveRaf && typeof requestAnimationFrame === "function") {
      moveRaf = requestAnimationFrame(flushHoverMove);
    }
  };

  const onPointerLeave = () => {
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    pendingEv = null;
    S3D.hoverWorld = null;
    S3D.hoverId = "";
    hideCard();
  };

  const onPointerCancel = () => {
    if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    dragPending = null;
    pendingEv = null;
    S3D.drag = null;
    S3D.hoverWorld = null;
    S3D.hoverId = "";
    hideCard();
  };

  const onPointerUp = ev => {
    if (!S3D.drag) return;
    ev.stopPropagation();
    if (dragRaf) {
      cancelAnimationFrame(dragRaf); dragRaf = 0;
      flushDragMove();
    }
    dragPending = null;
    const dr = S3D.drag;
    S3D.drag = null;
    if (dr.moved) return;
    const r = stage.getBoundingClientRect();
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    const hit = hitTestSystem3D(S3D, sx, sy);
    if (dr.btn === 0 && editing() && D.sysTool && D.sysTool !== "select") {
      const hitBody = hit?.kind === "body" ? (S3D.layout?.byId?.get(hit.id) || null) : null;
      const wp = S3D.cam.screenToWorld(sx, sy);
      handleSystemCanvasClick(S3D.layout?.actor, S3D.layout, {
        hitBody,
        worldX: wp?.[0] ?? 0,
        worldZ: wp?.[1] ?? 0
      });
      return;
    }
    if (hit?.kind === "body") {
      D.body = hit.id;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.lastSyncedBodyId = hit.id;
      if (S3D.focusBodyId && S3D.focusBodyId !== hit.id) S3D.focusBodyId = "";
      CB.refresh();
    } else if (hit?.kind === "ship") {
      D.sel = { kind: "ship", id: hit.id };
      CB.refresh();
    } else if (D.body || S3D.focusBodyId) {
      const wasFocused = !!S3D.focusBodyId;
      D.body = null;
      S3D.focusBodyId = "";
      S3D.lastSyncedBodyId = "";
      if (wasFocused) onFit();
      CB.refresh();
    }
  };

  const onDblClick = ev => {
    ev.stopPropagation();
    const r = stage.getBoundingClientRect();
    const hit = hitTestSystem3D(S3D, ev.clientX - r.left, ev.clientY - r.top);
    if (hit?.kind === "body") {
      D.body = hit.id;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.lastSyncedBodyId = hit.id;
      onFocusBody(hit.id, 520);
      CB.refresh();
    }
  };

  const onContextMenu = ev => { ev.preventDefault(); ev.stopPropagation(); };

  stage.addEventListener("wheel", onWheel, { passive: false });
  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove, { passive: true });
  stage.addEventListener("pointerleave", onPointerLeave);
  stage.addEventListener("pointerup", onPointerUp);
  stage.addEventListener("pointercancel", onPointerCancel);
  stage.addEventListener("dblclick", onDblClick);
  stage.addEventListener("contextmenu", onContextMenu);

  return () => {
    if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    dragPending = null;
    pendingEv = null;
    stage.removeEventListener("wheel", onWheel);
    stage.removeEventListener("pointerdown", onPointerDown);
    stage.removeEventListener("pointermove", onPointerMove);
    stage.removeEventListener("pointerleave", onPointerLeave);
    stage.removeEventListener("pointerup", onPointerUp);
    stage.removeEventListener("pointercancel", onPointerCancel);
    stage.removeEventListener("dblclick", onDblClick);
    stage.removeEventListener("contextmenu", onContextMenu);
  };
}
