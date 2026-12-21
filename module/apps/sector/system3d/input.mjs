// module/apps/sector/system3d/input.mjs
// Интерактивность 3D-оррерия системы: RAF-троттлинг pointermove, кэш размеров тултипа, зум/орбита/клик.

import { ZONES } from "../../../constants/star-system.mjs";
import { pointInSystemZone, systemZoneAnchor } from "../../../constants/system-zones.mjs";
import { esc } from "../../../helpers/html.mjs";
import { D, CB, editing } from "../state-storage.mjs";
import {
  SYS_TOOL_BY_KEY, canHostSatellite, computeOrbitPlacement, handleSystemCanvasClick, commitDrawnWarpRift
} from "../system-editor.mjs";
import { emitSystemPing } from "../holo-pings.mjs";
import { playAuspexPing } from "../holo-audio.mjs";

export function hitTestSystem3D(S3D, sx, sy) {
  let best = null, bd = Infinity;
  // Приоритет 1: небесные тела и корабли (планеты внутри туманности всегда удобно кликать!)
  for (let i = 0; i < S3D.hits.length; i++) {
    const h = S3D.hits[i];
    if (h.kind === "syszone") continue;
    const d = Math.hypot(sx - h.x, sy - h.y);
    if (d <= h.r && d < bd) { bd = d; best = h; }
  }
  if (best) return best;
  // Приоритет 2: тактические маркеры пространственных зон
  for (let i = 0; i < S3D.hits.length; i++) {
    const h = S3D.hits[i];
    if (h.kind !== "syszone") continue;
    const d = Math.hypot(sx - h.x, sy - h.y);
    if (d <= h.r && d < bd) { bd = d; best = h; }
  }
  return best;
}

function findZoneAtWorld(lay, wx, wz) {
  const list = lay?.systemZones || [];
  let best = null, bestArea = Infinity;
  for (const z of list) {
    if (!pointInSystemZone(z, wx, wz)) continue;
    const area = z.shape === "cloud" ? (z.rx * z.rz) : (z.rOut * z.rOut - z.rIn * z.rIn);
    if (area < bestArea) { bestArea = area; best = z; }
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
  let wheelRaf = 0;
  let wheelDy = 0;
  let wheelCx = 0;
  let wheelCy = 0;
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
    if (S3D.drag.mode === "drawRift") {
      const wp = S3D.cam.screenToWorld(pend.clientX - S3D.drag.rectLeft, pend.clientY - S3D.drag.rectTop);
      if (wp && Number.isFinite(wp[0]) && Number.isFinite(wp[1])) {
        const draft = S3D.riftDraft || (S3D.riftDraft = []);
        const prev = draft[draft.length - 1];
        if (!prev || Math.hypot(wp[0] - prev[0], wp[1] - prev[1]) >= 12) {
          draft.push([wp[0], wp[1]]);
        }
      }
    } else if (S3D.drag.mode === "moveZone") {
      const wp = S3D.cam.screenToWorld(pend.clientX - S3D.drag.rectLeft, pend.clientY - S3D.drag.rectTop);
      if (wp && S3D.drag.zoneObj) {
        S3D.drag.zoneObj.x = Math.round(wp[0]);
        S3D.drag.zoneObj.z = Math.round(wp[1]);
        S3D.drag.zoneMoved = true;
      }
    } else if (S3D.drag.mode === "orbit") {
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

  const flushWheel = () => {
    wheelRaf = 0;
    const dy = wheelDy;
    const cx = wheelCx, cy = wheelCy;
    wheelDy = 0;
    if (!dy || !stage.isConnected) return;
    const r = getStageRect(performance.now());
    if (S3D.focusBodyId && dy > 0) {
      S3D.focusBodyId = "";
    }
    const atOuterEdge = !S3D.focusBodyId && dy > 0 && S3D.cam.dist >= S3D.cam.maxDist * 0.96;
    S3D.cam.impulseZoom(dy, cx - r.left, cy - r.top, 0);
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

  const onWheel = ev => {
    if (ev.target.closest(".sv-ctl, .sv3d-quickbar")) return;
    ev.preventDefault();
    ev.stopPropagation();
    let dyNorm = Number(ev.deltaY) || 0;
    if (ev.deltaMode === 1) dyNorm *= 28;
    else if (ev.deltaMode === 2) dyNorm *= 160;
    wheelDy = Math.max(-240, Math.min(240, wheelDy + dyNorm));
    wheelCx = ev.clientX;
    wheelCy = ev.clientY;
    if (!wheelRaf) {
      if (typeof requestAnimationFrame === "function") wheelRaf = requestAnimationFrame(flushWheel);
      else flushWheel();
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
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    let dragMode = (ev.button === 2 || ev.shiftKey) ? "orbit" : "pan";
    let zoneObj = null;
    if (ev.button === 0 && !ev.shiftKey && editing() && D.sysTool === "warpRift") {
      dragMode = "drawRift";
      const wp0 = S3D.cam.screenToWorld(sx, sy);
      S3D.riftDraft = (wp0 && Number.isFinite(wp0[0]) && Number.isFinite(wp0[1])) ? [[wp0[0], wp0[1]]] : [];
      S3D._dirty = true;
    } else if (ev.button === 0 && !ev.shiftKey && editing() && (!D.sysTool || D.sysTool === "select") && D.sysZoneId) {
      const hit = hitTestSystem3D(S3D, sx, sy);
      if (hit?.kind === "syszone" && hit.id === D.sysZoneId) {
        const z = (S3D.layout?.systemZones || []).find(item => item.id === D.sysZoneId);
        if (z && z.shape === "cloud") { dragMode = "moveZone"; zoneObj = z; }
      }
    }
    S3D.drag = {
      btn: ev.button,
      shift: Boolean(ev.shiftKey),
      mode: dragMode,
      zoneObj,
      zoneMoved: false,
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
      stage.style.cursor = D.sysTool === "erase" ? ((hit?.kind === "body" || hit?.kind === "syszone") ? "not-allowed" : "crosshair") : "crosshair";
    } else {
      stage.style.cursor = hit ? "pointer" : "grab";
    }
    if (!card) return;
    if (sysEdActive) {
      const hitBody = hit?.kind === "body" ? S3D.layout?.byId?.get(hit.id) || null : null;
      const hitZone = hit?.kind === "syszone" ? (S3D.layout?.systemZones || []).find(z => z.id === hit.id) || null : null;
      if (D.sysTool === "erase") {
        if (hitBody) {
          updateCard(`ed:erase:${hit.id}`, `<b>Удалить: ${esc(hit.name)}</b><i>ЛКМ — убрать из системы</i>`, sx, sy, r.width, r.height);
        } else if (hitZone) {
          updateCard(`ed:eraseZ:${hit.id}`, `<b>Удалить зону: ${esc(hit.name)}</b><i>ЛКМ — убрать зону</i>`, sx, sy, r.width, r.height);
        } else {
          hideCard();
        }
      } else if (D.sysTool === "sysZone") {
        updateCard(`ed:sysZone`, `<b>+ Зона / Туманность</b><i>ЛКМ — разместить в этой области</i>`, sx, sy, r.width, r.height);
      } else if (D.sysTool === "warpRift") {
        const bw = D.riftBrushWidth || 56;
        const ttl = D.riftRedrawId ? "Перерисовать Варп-разлом" : "Кисть Варп-разлома";
        updateCard(`ed:warpRift:${bw}:${D.riftRedrawId || ""}`, `<b>${ttl} (ширина ${bw})</b><i>Зажмите ЛКМ и ведите · Клик — локальный · [ / ] ширина</i>`, sx, sy, r.width, r.height);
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
      const hintTxt = hit.kind === "body"
        ? "ЛКМ — досье · 2× ЛКМ — фокус · Shift+ЛКМ — пинг"
        : "ЛКМ — выбрать · Shift+ЛКМ — пинг";
      updateCard(`hit:${hit.kind}:${hit.id}:${hit.name}:${hit.sub}`, `<b>${esc(hit.name)}</b><i>${esc(hit.sub)}</i><small class="hc-hint">${esc(hintTxt)}</small>`, sx, sy, r.width, r.height);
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
    S3D.riftDraft = null;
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
    if (dr.mode === "drawRift") {
      const draft = S3D.riftDraft;
      S3D.riftDraft = null;
      S3D._dirty = true;
      if (dr.moved && Array.isArray(draft) && draft.length >= 2) {
        let strokeLen = 0;
        for (let i = 1; i < draft.length; i++) {
          strokeLen += Math.hypot(draft[i][0] - draft[i - 1][0], draft[i][1] - draft[i - 1][1]);
        }
        if (strokeLen >= 28 && S3D.layout?.actor) {
          commitDrawnWarpRift(S3D.layout.actor, S3D.layout, draft, {
            width: D.riftBrushWidth || 56,
            redrawId: D.riftRedrawId || ""
          });
          return;
        }
      }
      D.riftRedrawId = "";
      if (dr.moved) return;
    }
    if (dr.moved) {
      if (dr.mode === "moveZone" && dr.zoneMoved && dr.zoneObj && S3D.layout?.actor) {
        const actor = S3D.layout.actor;
        const nextZones = (actor.system?.systemZones || []).map(item =>
          item?.id === dr.zoneObj.id ? { ...item, x: dr.zoneObj.x, z: dr.zoneObj.z } : item
        );
        actor.update({ "system.systemZones": nextZones });
      }
      return;
    }
    const r = stage.getBoundingClientRect();
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    const hit = hitTestSystem3D(S3D, sx, sy);
    if (dr.btn === 0 && dr.shift && (!editing() || !D.sysTool || D.sysTool === "select")) {
      const wp = S3D.cam.screenToWorld(sx, sy);
      let wx = wp?.[0], wz = wp?.[1];
      let targetKind = "", targetId = "", label = "";
      if (hit?.kind === "body") {
        const b = S3D.layout?.byId?.get(hit.id);
        const bPos = S3D.bodyPosMap?.get(hit.id)?.pos;
        if (bPos) { wx = bPos[0]; wz = bPos[2]; }
        targetKind = "body";
        targetId = hit.id;
        const isMaskedSig = Boolean(b?.system?.signal && !b?.system?.scouted);
        label = isMaskedSig ? "Неопознанный сигнал" : (b?.name || hit.name || "");
      } else if (hit?.kind === "ship") {
        const sPos = S3D.shipPosMap?.get(hit.id)?.pos;
        if (sPos) { wx = sPos[0]; wz = sPos[2]; }
        targetKind = "ship";
        targetId = hit.id;
        label = hit.name || "";
      } else if (hit?.kind === "syszone") {
        const z = (S3D.layout?.systemZones || []).find(item => item.id === hit.id);
        if (z && !z.hidden) {
          const anc = systemZoneAnchor(z);
          wx = anc.x; wz = anc.z;
          targetKind = "zone";
          targetId = z.id;
          label = z.name || hit.name || "";
        }
      } else if (Number.isFinite(wx) && Number.isFinite(wz)) {
        const mandR = Math.max(460, (S3D.layout?.ext || 580) * 1.02);
        const mandAng = -0.62;
        if (Math.hypot(wx - Math.cos(mandAng) * mandR, wz - Math.sin(mandAng) * mandR) <= 44) {
          label = "Точка Мандевилля";
        }
      }
      if (Number.isFinite(wx) && Number.isFinite(wz)) {
        const pingCol = (typeof game !== "undefined" && (game.user?.color?.css || game.user?.color)) || "#f0c86e";
        emitSystemPing(S3D.actorId, wx, wz, {
          targetKind,
          targetId,
          label,
          color: typeof pingCol === "string" ? pingCol : "#f0c86e",
          atlasId: S3D.ctx?.atlasId || ""
        });
        playAuspexPing();
        S3D._dirty = true;
      }
      return;
    }
    if (dr.btn === 0 && editing() && D.sysTool && D.sysTool !== "select") {
      const hitBody = hit?.kind === "body" ? (S3D.layout?.byId?.get(hit.id) || null) : null;
      const wp = S3D.cam.screenToWorld(sx, sy);
      const hitZone = hit?.kind === "syszone"
        ? (S3D.layout?.systemZones || []).find(z => z.id === hit.id) || null
        : (D.sysTool === "erase" && wp ? findZoneAtWorld(S3D.layout, wp[0], wp[1]) : null);
      handleSystemCanvasClick(S3D.layout?.actor, S3D.layout, {
        hitBody,
        hitZone,
        worldX: wp?.[0] ?? 0,
        worldZ: wp?.[1] ?? 0
      });
      return;
    }
    if (hit?.kind === "body") {
      D.body = hit.id;
      D.sysZoneId = null;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.lastSyncedBodyId = hit.id;
      if (S3D.focusBodyId && S3D.focusBodyId !== hit.id) S3D.focusBodyId = "";
      CB.refresh();
    } else if (hit?.kind === "ship") {
      D.sysZoneId = null;
      D.sel = { kind: "ship", id: hit.id };
      CB.refresh();
    } else if (hit?.kind === "syszone") {
      D.sysZoneId = hit.id;
      D.body = null;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.focusBodyId = "";
      S3D.lastSyncedBodyId = "";
      CB.refresh();
    } else if (D.body || D.sysZoneId || S3D.focusBodyId) {
      const wasFocused = !!S3D.focusBodyId;
      D.body = null;
      D.sysZoneId = null;
      S3D.focusBodyId = "";
      S3D.lastSyncedBodyId = "";
      if (wasFocused) onFit();
      CB.refresh();
    } else {
      const wp = S3D.cam.screenToWorld(sx, sy);
      const zHit = wp ? findZoneAtWorld(S3D.layout, wp[0], wp[1]) : null;
      if (zHit) {
        D.sysZoneId = zHit.id;
        D.sel = { kind: "system", id: S3D.actorId };
        CB.refresh();
      }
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
    if (wheelRaf) { cancelAnimationFrame(wheelRaf); wheelRaf = 0; }
    dragPending = null;
    pendingEv = null;
    wheelDy = 0;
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
