// module/apps/relations/graph-gestures.mjs
// Жесты и pointer/DnD-интерактивность полотна «Паутины Связей»:
// Actor DnD, панорамирование, RAF-троттлированная рамка выделения, рисование, предпросмотр связи,
// изгибание рёбер и перетаскивание узлов с общим AbortController и трекингом всех RAF.

import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  selectNodesInRect,
  MAX_EDGE_BENDS,
  sanitizeEdgeBends,
  worldPointToEdgeBend,
  edgeBendToWorldPoint
} from "./layout.mjs";
import { pointsToSvgPath } from "./drawings.mjs";
import {
  loadRelationsRegistry,
  baseActorIdOf,
  saveRelationsLayout,
  createNodeAliases,
  addGraphDrawing,
  deleteGraphDrawing
} from "./store.mjs";
import {
  edgeCurve,
  updateEdgeEntryDom,
  applyStageTransform,
  wireWheelZoom
} from "./graph-stage.mjs";

function _promptDrawLabel(title, placeholder, { allowEmpty = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    new WhDialog({
      title,
      content: `<div class="wh-reld"><label class="reld-fld"><span class="reld-lbl">Текст подписи</span><input type="text" name="drawLbl" maxlength="140" placeholder="${esc(placeholder)}" autofocus/></label></div>`,
      buttons: {
        ok: {
          icon: `<i class="fa-solid fa-check"></i>`,
          label: "Сохранить",
          callback: (html) => {
            const r = html?.[0] || html;
            const txt = String(r?.querySelector?.("input[name=drawLbl]")?.value || "").trim();
            done(allowEmpty ? txt : (txt || null));
          }
        },
        cancel: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Отмена", callback: () => done(null) }
      },
      default: "ok",
      close: () => done(null)
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 380 }).render(true);
  });
}

function _wireActorDrop(app, vp, { signal }) {
  if (!globalThis.game?.user?.isGM) return () => {};
  const dropHint = vp.querySelector(".rg-drop-hint");
  let activeDropNode = null;
  const clearDropHighlight = () => {
    vp.classList.remove("is-drop-over");
    if (activeDropNode) {
      activeDropNode.classList.remove("is-drop-target");
      activeDropNode = null;
    }
    if (dropHint) dropHint.textContent = "Отпустите персонажа, чтобы разместить на карте связей";
  };

  globalThis.window?.addEventListener?.("dragend", clearDropHighlight, { capture: true, signal });

  vp.addEventListener("dragover", (ev) => {
    const types = ev.dataTransfer?.types ? [...ev.dataTransfer.types] : [];
    if (types.length && !types.includes("text/plain")) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
    vp.classList.add("is-drop-over");
    const hitNode = ev.target?.closest?.(".rg-node[data-node-id]") || null;
    if (hitNode !== activeDropNode) {
      if (activeDropNode) activeDropNode.classList.remove("is-drop-target");
      activeDropNode = hitNode;
      if (activeDropNode) {
        activeDropNode.classList.add("is-drop-target");
        const nm = activeDropNode.querySelector(".rg-node-plate b")?.textContent?.trim() || "";
        if (dropHint) dropHint.textContent = nm ? `Отпустите на «${nm}», чтобы сразу создать связь` : "Отпустите на узел, чтобы создать связь";
      } else if (dropHint) {
        dropHint.textContent = "Отпустите персонажа, чтобы разместить на карте связей";
      }
    }
  }, { signal });

  vp.addEventListener("dragleave", (ev) => {
    if (!ev.relatedTarget || !vp.contains(ev.relatedTarget)) clearDropHighlight();
  }, { signal });

  vp.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    const hitNode = ev.target?.closest?.(".rg-node[data-node-id]");
    const hitNodeId = hitNode?.dataset?.nodeId || "";
    clearDropHighlight();

    let data;
    try {
      const te = globalThis.foundry?.applications?.ux?.TextEditor?.implementation || globalThis.TextEditor;
      if (te?.getDragEventData) data = te.getDragEventData(ev);
      else data = JSON.parse(ev.dataTransfer?.getData("text/plain") || "null");
    } catch { data = null; }
    if (!data || typeof data !== "object") return;

    let dropped = null;
    if (data.type === "Actor" && typeof globalThis.Actor?.fromDropData === "function") {
      try { dropped = await globalThis.Actor.fromDropData(data); } catch { /* fallback */ }
    }
    if (!dropped && data.uuid && typeof globalThis.fromUuid === "function") {
      try {
        const doc = await globalThis.fromUuid(data.uuid);
        dropped = doc?.actor ?? doc ?? null;
      } catch { /* ignore */ }
    }
    if (!dropped?.id) return;
    if (!globalThis.game?.actors?.get?.(dropped.id)) {
      ui.notifications?.warn("Сначала импортируйте персонажа из компендиума в список Актёров мира.");
      return;
    }
    if (!["character", "daemon", "demonPrince"].includes(dropped.type)) {
      ui.notifications?.warn("На карту связей можно добавлять персонажей, НПС и демонов.");
      return;
    }

    const rect = vp.getBoundingClientRect();
    const wx = Math.round((ev.clientX - rect.left - app.panX) / app.zoom);
    const wy = Math.round((ev.clientY - rect.top - app.panY) / app.zoom);

    if (hitNodeId && hitNodeId !== dropped.id) {
      if (!app._lastPositions[dropped.id]) {
        const tp = app._lastPositions[hitNodeId] || { x: wx, y: wy };
        const nx = Math.round(tp.x + 190);
        const ny = Math.round(tp.y + 20);
        app._localPos[dropped.id] = { x: nx, y: ny };
        await saveRelationsLayout({ [dropped.id]: { x: nx, y: ny, pinned: true } });
      }
      if (app.onlyFocusCircle) app.onlyFocusCircle = false;
      await app._createOrSelectLink(hitNodeId, dropped.id, { bondScope: app._resolveConnectScope() });
      return;
    }

    if (app.onlyFocusCircle) app.onlyFocusCircle = false;
    app._needsFit = false;
    if (ev.shiftKey) {
      const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
      const newId = `dup_${rnd}`;
      const ok = await createNodeAliases([{ id: newId, actorId: dropped.id, tag: "", x: wx, y: wy }]);
      if (ok) {
        app._setSelection([newId]);
        ui.notifications?.info(`Создана копия токена «${dropped.name}».`);
      }
      return;
    }
    app._localPos[dropped.id] = { x: wx, y: wy };
    app._setSelection([dropped.id]);
    const ok = await saveRelationsLayout({ [dropped.id]: { x: wx, y: wy, pinned: true } });
    if (ok) ui.notifications?.info(`«${dropped.name}» добавлен на карту связей.`);
  }, { signal });

  return clearDropHighlight;
}

function _wireKeyboardAndConnectWire(app, root, vp, { signal }) {
  const wirePreview = root.querySelector(".rg-wire-preview");
  let hoverTargetEl = null;
  const clearWirePreview = () => {
    if (wirePreview) wirePreview.setAttribute("d", "");
    if (hoverTargetEl) {
      hoverTargetEl.classList.remove("is-conn-target");
      hoverTargetEl = null;
    }
  };

  const isTypingTarget = (t) => Boolean(t?.closest?.("input, textarea, select, [contenteditable]"));
  globalThis.window?.addEventListener?.("keydown", (ev) => {
    if (isTypingTarget(ev.target)) return;
    if (ev.key === "Escape") {
      if (app.drawTool) {
        app.drawTool = "";
        app.render();
      } else if (app.connectMode) {
        app.connectMode = false;
        app.connectFromId = "";
        app.connectScope = "";
        clearWirePreview();
        app.render();
      } else if (app.selectedNodeIds.size || app.selectedNodeId || app.selectedEdgeId) {
        app._setSelection([]);
        app.selectedEdgeId = "";
        app.render();
      }
      return;
    }
    const inWindow = Boolean(app.element?.contains?.(globalThis.document?.activeElement) || app.element?.matches?.(":hover"));
    if (!inWindow) return;
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "a") {
      const allIds = [...root.querySelectorAll(".rg-node[data-node-id]")].map(el => el.dataset.nodeId).filter(Boolean);
      if (allIds.length) {
        ev.preventDefault();
        app._setSelection(allIds);
        app.render();
      }
      return;
    }
    if (ev.code === "Space" && !ev.repeat) {
      app._spaceHeld = true;
      vp.classList.add("is-space-pan");
      ev.preventDefault();
    }
  }, { signal });

  globalThis.window?.addEventListener?.("keyup", (ev) => {
    if (ev.code === "Space" && app._spaceHeld) {
      app._spaceHeld = false;
      vp.classList.remove("is-space-pan");
    }
  }, { signal });

  if (app.connectMode && app.connectFromId && wirePreview) {
    let wireRaf = 0;
    let wirePt = null;
    let wireVpRect = null;
    const flushWire = () => {
      wireRaf = 0;
      const pt = wirePt;
      if (!pt || !app.connectMode || !app.connectFromId) return;
      const src = app._lastPositions[app.connectFromId];
      if (!src) return;
      const hitNode = pt.hitNode;
      const targetId = hitNode?.dataset?.nodeId || "";
      const validTarget = Boolean(targetId && targetId !== app.connectFromId);
      if (hoverTargetEl && hoverTargetEl !== (validTarget ? hitNode : null)) {
        hoverTargetEl.classList.remove("is-conn-target");
        hoverTargetEl = null;
      }
      let tx, ty;
      if (validTarget && app._lastPositions[targetId]) {
        hoverTargetEl = hitNode;
        hoverTargetEl.classList.add("is-conn-target");
        tx = app._lastPositions[targetId].x;
        ty = app._lastPositions[targetId].y;
      } else {
        if (!wireVpRect) wireVpRect = vp.getBoundingClientRect();
        tx = (pt.x - wireVpRect.left - app.panX) / app.zoom;
        ty = (pt.y - wireVpRect.top - app.panY) / app.zoom;
      }
      const c = edgeCurve(src.x, src.y, tx, ty, 16);
      wirePreview.setAttribute("d", c.path);
    };
    const resetWire = () => {
      if (wireRaf) { app._cancelRaf(wireRaf); wireRaf = 0; }
      wirePt = null;
      wireVpRect = null;
      clearWirePreview();
    };
    vp.addEventListener("pointermove", (ev) => {
      if (!app.connectMode || !app.connectFromId) return;
      wirePt = { x: ev.clientX, y: ev.clientY, hitNode: ev.target?.closest?.(".rg-node[data-node-id]") || null };
      if (!wireRaf) wireRaf = app._scheduleRaf(flushWire);
    }, { passive: true, signal });
    vp.addEventListener("pointerleave", resetWire, { signal });
  }

  return clearWirePreview;
}

function _wireViewportGestures(app, root, vp, nodeElMap, clearDropHighlight, clearWirePreview, { signal }) {
  const marqueeEl = vp.querySelector(".rg-marquee");
  const drawPenPreview = root.querySelector(".rg-draw-preview");
  const drawRectPreview = root.querySelector(".rg-draw-rect-preview");
  let panDrag = null;
  let panRaf = 0;
  let marquee = null;
  let marqueeRaf = 0;
  let drawDrag = null;
  let drawRaf = 0;
  let suppressCtxUntil = 0;

  const marqueeWorldRect = (m) => ({
    x1: (Math.min(m.x0, m.x1) - app.panX) / app.zoom,
    y1: (Math.min(m.y0, m.y1) - app.panY) / app.zoom,
    x2: (Math.max(m.x0, m.x1) - app.panX) / app.zoom,
    y2: (Math.max(m.y0, m.y1) - app.panY) / app.zoom
  });

  const clearMarqueeVisual = () => {
    vp.classList.remove("is-marqueeing");
    if (marqueeEl) marqueeEl.style.display = "none";
    nodeElMap.forEach(el => el.classList.remove("is-marquee-hit"));
  };

  const clearDrawPreview = () => {
    if (drawPenPreview) drawPenPreview.setAttribute("d", "");
    if (drawRectPreview) {
      drawRectPreview.setAttribute("width", "0");
      drawRectPreview.setAttribute("height", "0");
    }
  };

  vp.addEventListener("contextmenu", (ev) => {
    if (app.connectMode) {
      ev.preventDefault();
      app.connectMode = false;
      app.connectFromId = "";
      app.connectScope = "";
      clearWirePreview();
      app.render();
      return;
    }
    if (Date.now() < suppressCtxUntil || !ev.target.closest(".rg-node")) {
      ev.preventDefault();
    }
  }, { signal });

  vp.addEventListener("pointerdown", async (ev) => {
    clearDropHighlight();
    if (ev.button !== 0 && ev.button !== 1 && ev.button !== 2) return;
    if (ev.target.closest(".rg-zoom-hud, .rg-conn-hint, .rg-draw-bar")) return;
    const inDraw = Boolean(app.drawTool);
    if (!inDraw && ev.target.closest(".rg-node, .rg-elbl-g, .rg-edge, .rg-bend-handle, .rg-bend-add")) return;
    vp.focus?.({ preventScroll: true });

    const wantPan = ev.button === 1 || ev.button === 2
      || (ev.button === 0 && (app._spaceHeld || (!inDraw && (app.connectMode || (app.dragTool === "pan" && !ev.shiftKey)))));
    if (wantPan) {
      panDrag = { sx: ev.clientX, sy: ev.clientY, px: app.panX, py: app.panY, button: ev.button, moved: false };
      vp.classList.add("is-panning");
      vp.setPointerCapture?.(ev.pointerId);
      return;
    }

    if (ev.button === 0 && inDraw) {
      if (app.drawTool === "erase") {
        const hitDrw = ev.target.closest(".rg-drw[data-draw-id]");
        if (hitDrw?.dataset?.drawId) await deleteGraphDrawing(hitDrw.dataset.drawId);
        return;
      }
      const rect = vp.getBoundingClientRect();
      const wx = Math.round(((ev.clientX - rect.left - app.panX) / app.zoom) * 10) / 10;
      const wy = Math.round(((ev.clientY - rect.top - app.panY) / app.zoom) * 10) / 10;
      if (app.drawTool === "text") {
        const txt = await _promptDrawLabel("Подпись на схеме связей", "Напр.: Свита Вольника · официальные отношения");
        if (txt) {
          await addGraphDrawing({ type: "text", color: app.drawColor, x: wx, y: wy, size: 12 + app.drawWidth * 2, label: txt });
        }
        return;
      }
      if (app.drawTool === "pen") {
        drawDrag = { type: "pen", rect, points: [[wx, wy]] };
        if (drawPenPreview) {
          drawPenPreview.setAttribute("stroke", app.drawColor);
          drawPenPreview.setAttribute("stroke-width", String(app.drawWidth));
        }
        vp.setPointerCapture?.(ev.pointerId);
        return;
      }
      if (app.drawTool === "rect") {
        drawDrag = { type: "rect", rect, x0: wx, y0: wy, x1: wx, y1: wy };
        if (drawRectPreview) {
          drawRectPreview.setAttribute("stroke", app.drawColor);
          drawRectPreview.setAttribute("fill", app.drawColor);
          drawRectPreview.setAttribute("stroke-width", String(Math.min(4, app.drawWidth)));
          drawRectPreview.setAttribute("x", String(wx));
          drawRectPreview.setAttribute("y", String(wy));
          drawRectPreview.setAttribute("width", "0");
          drawRectPreview.setAttribute("height", "0");
        }
        vp.setPointerCapture?.(ev.pointerId);
        return;
      }
    }

    if (ev.button === 0 && !app.connectMode && !inDraw) {
      const rect = vp.getBoundingClientRect();
      const x0 = ev.clientX - rect.left;
      const y0 = ev.clientY - rect.top;
      marquee = { x0, y0, x1: x0, y1: y0, rect, additive: Boolean(ev.shiftKey), moved: false };
      vp.setPointerCapture?.(ev.pointerId);
    }
  }, { signal });

  vp.addEventListener("pointermove", (ev) => {
    if (panDrag) {
      const dx = ev.clientX - panDrag.sx;
      const dy = ev.clientY - panDrag.sy;
      if (Math.hypot(dx, dy) > 4) panDrag.moved = true;
      app.panX = panDrag.px + dx;
      app.panY = panDrag.py + dy;
      if (!panRaf) {
        panRaf = app._scheduleRaf(() => {
          panRaf = 0;
          applyStageTransform(app, root, { zoomChanged: false });
        });
      }
      return;
    }
    if (drawDrag) {
      const wx = Math.round(((ev.clientX - drawDrag.rect.left - app.panX) / app.zoom) * 10) / 10;
      const wy = Math.round(((ev.clientY - drawDrag.rect.top - app.panY) / app.zoom) * 10) / 10;
      if (drawDrag.type === "pen") {
        const prev = drawDrag.points[drawDrag.points.length - 1];
        if (!prev || Math.hypot(wx - prev[0], wy - prev[1]) >= 2.5) {
          drawDrag.points.push([wx, wy]);
        }
      } else {
        drawDrag.x1 = wx;
        drawDrag.y1 = wy;
      }
      if (!drawRaf) {
        drawRaf = app._scheduleRaf(() => {
          drawRaf = 0;
          if (!drawDrag) return;
          if (drawDrag.type === "pen" && drawPenPreview) {
            drawPenPreview.setAttribute("d", pointsToSvgPath(drawDrag.points));
          } else if (drawDrag.type === "rect" && drawRectPreview) {
            const rx = Math.min(drawDrag.x0, drawDrag.x1);
            const ry = Math.min(drawDrag.y0, drawDrag.y1);
            drawRectPreview.setAttribute("x", String(rx));
            drawRectPreview.setAttribute("y", String(ry));
            drawRectPreview.setAttribute("width", String(Math.abs(drawDrag.x1 - drawDrag.x0)));
            drawRectPreview.setAttribute("height", String(Math.abs(drawDrag.y1 - drawDrag.y0)));
          }
        });
      }
      return;
    }
    if (!marquee) return;
    const x1 = Math.max(0, Math.min(marquee.rect.width, ev.clientX - marquee.rect.left));
    const y1 = Math.max(0, Math.min(marquee.rect.height, ev.clientY - marquee.rect.top));
    marquee.x1 = x1;
    marquee.y1 = y1;
    if (!marquee.moved && Math.hypot(x1 - marquee.x0, y1 - marquee.y0) > 5) {
      marquee.moved = true;
      vp.classList.add("is-marqueeing");
    }
    if (!marquee.moved) return;
    if (!marqueeRaf) {
      marqueeRaf = app._scheduleRaf(() => {
        marqueeRaf = 0;
        if (!marquee || !marquee.moved) return;
        const left = Math.min(marquee.x0, marquee.x1);
        const top = Math.min(marquee.y0, marquee.y1);
        const w = Math.abs(marquee.x1 - marquee.x0);
        const h = Math.abs(marquee.y1 - marquee.y0);
        if (marqueeEl) {
          marqueeEl.style.display = "block";
          marqueeEl.style.left = `${Math.round(left)}px`;
          marqueeEl.style.top = `${Math.round(top)}px`;
          marqueeEl.style.width = `${Math.round(w)}px`;
          marqueeEl.style.height = `${Math.round(h)}px`;
        }
        const hits = new Set(selectNodesInRect(app._lastPositions, marqueeWorldRect(marquee), { pad: 28 }));
        nodeElMap.forEach((el, id) => {
          el.classList.toggle("is-marquee-hit", hits.has(id));
        });
      });
    }
  }, { passive: true, signal });

  const endVpGesture = async (ev) => {
    if (panDrag) {
      if (panRaf) {
        app._cancelRaf(panRaf);
        panRaf = 0;
        applyStageTransform(app, root, { zoomChanged: false });
      }
      const wasMoved = panDrag.moved;
      const btn = panDrag.button;
      panDrag = null;
      vp.classList.remove("is-panning");
      try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      if (btn === 2 && wasMoved) suppressCtxUntil = Date.now() + 260;
      if (!wasMoved && btn === 0) {
        if (app.connectMode) {
          app.connectMode = false;
          app.connectFromId = "";
          app.connectScope = "";
          clearWirePreview();
          app.render();
        } else if (app.selectedNodeIds.size || app.selectedNodeId || app.selectedEdgeId) {
          app._setSelection([]);
          app.selectedEdgeId = "";
          app.render();
        }
      }
      return;
    }
    if (drawDrag) {
      if (drawRaf) { app._cancelRaf(drawRaf); drawRaf = 0; }
      const dg = drawDrag;
      drawDrag = null;
      clearDrawPreview();
      try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      if (dg.type === "pen" && dg.points.length >= 2) {
        await addGraphDrawing({ type: "pen", color: app.drawColor, width: app.drawWidth, points: dg.points });
      } else if (dg.type === "rect") {
        const x = Math.min(dg.x0, dg.x1);
        const y = Math.min(dg.y0, dg.y1);
        const w = Math.abs(dg.x1 - dg.x0);
        const h = Math.abs(dg.y1 - dg.y0);
        if (w >= 24 && h >= 24) {
          const lbl = await _promptDrawLabel("Название рамки-группы (можно оставить пустым)", "Напр.: Свита Вольника · между собой", { allowEmpty: true });
          if (lbl !== null) {
            await addGraphDrawing({ type: "rect", color: app.drawColor, width: Math.min(4, app.drawWidth), x, y, w, h, label: lbl, dashed: true });
          }
        }
      }
      return;
    }
    if (!marquee) return;
    if (marqueeRaf) { app._cancelRaf(marqueeRaf); marqueeRaf = 0; }
    const m = marquee;
    marquee = null;
    clearMarqueeVisual();
    try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
    if (m.moved) {
      const hits = selectNodesInRect(app._lastPositions, marqueeWorldRect(m), { pad: 28 });
      const nextIds = m.additive ? [...app.selectedNodeIds, ...hits] : hits;
      app._setSelection(nextIds);
      if (!nextIds.length) app.selectedEdgeId = "";
      app.render();
      return;
    }
    if (!m.additive && (app.selectedNodeIds.size || app.selectedNodeId || app.selectedEdgeId)) {
      app._setSelection([]);
      app.selectedEdgeId = "";
      app.render();
    }
  };
  vp.addEventListener("pointerup", endVpGesture, { signal });
  vp.addEventListener("pointercancel", endVpGesture, { signal });
}

function _wireEdgeBending(app, root, vp, edgeEntryById, clearDropHighlight, { signal }) {
  let activeBendCleanup = null;
  signal?.addEventListener?.("abort", () => {
    if (activeBendCleanup) activeBendCleanup();
  }, { once: true });

  const startEdgeBendDrag = (ev, entry, { mode, bendIdx = 0, insertIdx = 0 }) => {
    if (ev.button !== 0 || app.connectMode || !entry?.canEdit) return;
    const pa = app._lastPositions?.[entry.fid];
    const pb = app._lastPositions?.[entry.tid];
    if (!pa || !pb) return;
    ev.stopPropagation();
    ev.preventDefault();
    clearDropHighlight();
    if (activeBendCleanup) activeBendCleanup();

    const rect = vp.getBoundingClientRect();
    const toWorld = (cx, cy) => ({
      x: (cx - rect.left - app.panX) / app.zoom,
      y: (cy - rect.top - app.panY) / app.zoom
    });
    const startW = toWorld(ev.clientX, ev.clientY);
    const baseBends = sanitizeEdgeBends(app._edgeBendsMap?.[entry.id]);
    let activeBends = baseBends.map(b => ({ ...b }));
    let activeIdx = bendIdx;
    let startedDrag = mode === "handle";

    if (mode === "add") {
      if (activeBends.length >= MAX_EDGE_BENDS) return;
      const posIdx = Math.max(0, Math.min(activeBends.length, Number(insertIdx) || 0));
      activeBends.splice(posIdx, 0, worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, startW.x, startW.y));
      activeIdx = posIdx;
    } else if (mode === "line") {
      if (activeBends.length === 0) {
        activeIdx = 0;
      } else {
        let bestI = 0;
        let bestD = Infinity;
        for (let i = 0; i < activeBends.length; i++) {
          const wp = edgeBendToWorldPoint(pa.x, pa.y, pb.x, pb.y, activeBends[i]);
          const d = Math.hypot(wp.x - startW.x, wp.y - startW.y);
          if (d < bestD) { bestD = d; bestI = i; }
        }
        activeIdx = bestI;
      }
    }

    let moved = false;
    let raf = 0;
    let lastClientX = ev.clientX;
    let lastClientY = ev.clientY;
    const dragAbort = new AbortController();

    const applyBendAt = (cx, cy) => {
      const wpt = toWorld(cx, cy);
      const nb = worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, wpt.x, wpt.y);
      if (activeBends.length === 0) {
        activeBends = [nb];
        activeIdx = 0;
      } else {
        activeBends[activeIdx] = nb;
      }
      app._edgeBendsMap[entry.id] = activeBends;
      const c = edgeCurve(pa.x, pa.y, pb.x, pb.y, entry.offset, !entry.mutual, entry.targetLarge, app.zoom, activeBends);
      updateEdgeEntryDom(entry, c);
    };

    const cleanup = () => {
      if (raf) { app._cancelRaf(raf); raf = 0; }
      entry.g.classList.remove("is-bending");
      vp.classList.remove("is-bending-edge");
      dragAbort.abort();
      if (activeBendCleanup === cleanup) activeBendCleanup = null;
    };

    const onMove = (mev) => {
      lastClientX = mev.clientX;
      lastClientY = mev.clientY;
      if (!moved && Math.hypot(mev.clientX - ev.clientX, mev.clientY - ev.clientY) > 4) {
        moved = true;
        startedDrag = true;
        entry.g.classList.add("is-bending");
        vp.classList.add("is-bending-edge");
      }
      if (!startedDrag) return;
      if (!raf) {
        raf = app._scheduleRaf(() => {
          raf = 0;
          applyBendAt(lastClientX, lastClientY);
        });
      }
    };

    const onEnd = async (uev) => {
      cleanup();
      if (mode === "add" && !moved) {
        const wpt = toWorld(ev.clientX, ev.clientY);
        const b0 = worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, wpt.x, wpt.y);
        const sign = b0.n === 0 ? (activeIdx % 2 === 0 ? 1 : -1) : Math.sign(b0.n);
        activeBends[activeIdx] = { t: b0.t, n: Math.round((b0.n + sign * 48) * 10) / 10 };
        app._suppressEdgeClickUntil = Date.now() + 260;
        await app._saveEdgeBends(entry.id, activeBends);
        return;
      }
      if (!moved) return;
      applyBendAt(uev.clientX, uev.clientY);
      app._suppressEdgeClickUntil = Date.now() + 260;
      app._setSelection([]);
      app.selectedEdgeId = entry.id;
      await app._saveEdgeBends(entry.id, activeBends);
    };

    activeBendCleanup = cleanup;
    globalThis.window?.addEventListener?.("pointermove", onMove, { signal: dragAbort.signal });
    globalThis.window?.addEventListener?.("pointerup", onEnd, { signal: dragAbort.signal });
    globalThis.window?.addEventListener?.("pointercancel", onEnd, { signal: dragAbort.signal });
  };

  root.querySelectorAll(".rg-bend-handle[data-edge-id]").forEach(hEl => {
    const eid = hEl.dataset.edgeId || "";
    const idx = Number(hEl.dataset.bendIdx) || 0;
    const entry = edgeEntryById.get(eid);
    if (!entry) return;
    hEl.addEventListener("pointerdown", ev => startEdgeBendDrag(ev, entry, { mode: "handle", bendIdx: idx }), { signal });
    const removeBend = async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const cur = sanitizeEdgeBends(app._edgeBendsMap?.[eid]);
      if (idx < 0 || idx >= cur.length) return;
      cur.splice(idx, 1);
      app._suppressEdgeClickUntil = Date.now() + 260;
      await app._saveEdgeBends(eid, cur);
    };
    hEl.addEventListener("dblclick", removeBend, { signal });
    hEl.addEventListener("contextmenu", removeBend, { signal });
  });

  root.querySelectorAll(".rg-bend-add[data-edge-id]").forEach(aEl => {
    const eid = aEl.dataset.edgeId || "";
    const insertIdx = Number(aEl.dataset.insertIdx) || 0;
    const entry = edgeEntryById.get(eid);
    if (!entry) return;
    aEl.addEventListener("pointerdown", ev => startEdgeBendDrag(ev, entry, { mode: "add", insertIdx }), { signal });
  });

  root.querySelectorAll(".rg-edge[data-edge-id]").forEach(g => {
    const entry = edgeEntryById.get(g.dataset.edgeId || "");
    if (!entry || !entry.canEdit) return;
    g.addEventListener("pointerdown", ev => {
      if (ev.target.closest(".rg-bend-handle, .rg-bend-add")) return;
      startEdgeBendDrag(ev, entry, { mode: "line" });
    }, { signal });
  });
}

function _wireNodeDragging(app, root, vp, nodeElMap, edgesByNode, clearDropHighlight, clearWirePreview, { signal }) {
  const updateConnectedEdgesBatch = (movedIds) => {
    const curPos = app._lastPositions;
    const seenEdges = new Set();
    for (const nid of movedIds) {
      const list = edgesByNode.get(nid);
      if (!list) continue;
      for (const e of list) {
        if (seenEdges.has(e)) continue;
        seenEdges.add(e);
        const pa = curPos[e.fid];
        const pb = curPos[e.tid];
        if (!pa || !pb) continue;
        const bends = app._edgeBendsMap?.[e.id] || null;
        const c = edgeCurve(pa.x, pa.y, pb.x, pb.y, e.offset, !e.mutual, e.targetLarge, app.zoom, bends);
        updateEdgeEntryDom(e, c);
      }
    }
  };

  root.querySelectorAll(".rg-node[data-node-id]").forEach(nodeEl => {
    let drag = null;
    nodeEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      clearDropHighlight();
      const nid = nodeEl.dataset.nodeId;
      const isGroup = !app.connectMode && !ev.shiftKey && app.selectedNodeIds.has(nid) && app.selectedNodeIds.size > 1;
      const dragIds = isGroup ? [...app.selectedNodeIds].filter(id => nodeElMap.has(id)) : [nid];
      const items = dragIds.map(id => {
        const el = nodeElMap.get(id) || nodeEl;
        const p = app._lastPositions[id] || { x: Number(el.dataset.wx) || 0, y: Number(el.dataset.wy) || 0 };
        return { id, el, ox: p.x, oy: p.y, nx: p.x, ny: p.y };
      });
      drag = { nid, ids: dragIds, items, sx: ev.clientX, sy: ev.clientY, moved: false, shiftKey: Boolean(ev.shiftKey), raf: 0 };
      for (const it of items) it.el.classList.add("is-dragging");
      vp.classList.add("is-dragging-node");
      nodeEl.setPointerCapture?.(ev.pointerId);
    }, { signal });

    nodeEl.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      const dx = (ev.clientX - drag.sx) / app.zoom;
      const dy = (ev.clientY - drag.sy) / app.zoom;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (!drag.moved) return;
      for (const it of drag.items) {
        it.nx = Math.round(it.ox + dx);
        it.ny = Math.round(it.oy + dy);
      }
      if (!drag.raf) {
        drag.raf = app._scheduleRaf(() => {
          if (!drag) return;
          drag.raf = 0;
          for (const it of drag.items) {
            it.el.dataset.wx = String(it.nx);
            it.el.dataset.wy = String(it.ny);
            it.el.style.transform = `translate3d(${Math.round(app.panX + it.nx * app.zoom)}px,${Math.round(app.panY + it.ny * app.zoom)}px,0) translate(-50%,-50%)`;
            app._lastPositions[it.id] = { x: it.nx, y: it.ny };
          }
          updateConnectedEdgesBatch(drag.ids);
        });
      }
    }, { signal });

    const finishNode = async (ev) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.raf) { app._cancelRaf(d.raf); d.raf = 0; }
      for (const it of d.items) it.el.classList.remove("is-dragging");
      vp.classList.remove("is-dragging-node");
      try { nodeEl.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }

      if (d.moved) {
        const movedMap = new Map();
        for (const it of d.items) {
          it.el.dataset.wx = String(it.nx);
          it.el.dataset.wy = String(it.ny);
          it.el.style.transform = `translate3d(${Math.round(app.panX + it.nx * app.zoom)}px,${Math.round(app.panY + it.ny * app.zoom)}px,0) translate(-50%,-50%)`;
          app._lastPositions[it.id] = { x: it.nx, y: it.ny };
          movedMap.set(it.id, { x: it.nx, y: it.ny });
        }
        updateConnectedEdgesBatch(d.ids);
        const pinnedBatch = {};
        for (const [id, pt] of Object.entries(app._lastPositions || {})) {
          if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
          const mv = movedMap.get(id);
          const px = mv ? mv.x : Math.round(pt.x);
          const py = mv ? mv.y : Math.round(pt.y);
          app._localPos[id] = { x: px, y: py };
          pinnedBatch[id] = { x: px, y: py, pinned: true };
        }
        for (const [id, mv] of movedMap.entries()) {
          app._localPos[id] = { x: mv.x, y: mv.y };
          pinnedBatch[id] = { x: mv.x, y: mv.y, pinned: true };
        }
        if (globalThis.game?.user?.isGM) {
          await saveRelationsLayout(pinnedBatch);
        }
        return;
      }

      if (app.connectMode) {
        if (!app.connectFromId) {
          const reg = loadRelationsRegistry();
          const baseAid = baseActorIdOf(d.nid, reg);
          const actor = baseAid ? globalThis.game?.actors?.get?.(baseAid) : null;
          if (!globalThis.game?.user?.isGM && !(actor && hasOwnerPerm(actor, globalThis.game.user))) {
            ui.notifications?.warn("Сначала выберите своего персонажа, от которого создаётся связь.");
            return;
          }
          app.connectFromId = d.nid;
          app.render();
        } else if (app.connectFromId === d.nid) {
          app.connectMode = false;
          app.connectFromId = "";
          app.connectScope = "";
          clearWirePreview();
          app.render();
        } else {
          const fromId = app.connectFromId;
          const bondScope = app._resolveConnectScope();
          app.connectMode = false;
          app.connectFromId = "";
          app.connectScope = "";
          clearWirePreview();
          await app._createOrSelectLink(fromId, d.nid, { bondScope });
        }
        return;
      }

      if (d.shiftKey) {
        const next = new Set(app.selectedNodeIds);
        if (next.has(d.nid)) next.delete(d.nid);
        else next.add(d.nid);
        app._setSelection([...next]);
        app.render();
        return;
      }

      app._setSelection([d.nid]);
      app.render();
    };
    nodeEl.addEventListener("pointerup", finishNode, { signal });
    nodeEl.addEventListener("pointercancel", finishNode, { signal });
  });
}

export function wireGraphGestures(app, root, { signal } = {}) {
  const vp = root.querySelector(".rg-viewport");
  if (!vp) return;

  const clearDropHighlight = _wireActorDrop(app, vp, { signal });
  wireWheelZoom(app, root, vp, { signal });
  const clearWirePreview = _wireKeyboardAndConnectWire(app, root, vp, { signal });

  const nodeElMap = new Map();
  root.querySelectorAll(".rg-node[data-node-id]").forEach(el => {
    if (el.dataset.nodeId) nodeElMap.set(el.dataset.nodeId, el);
  });

  _wireViewportGestures(app, root, vp, nodeElMap, clearDropHighlight, clearWirePreview, { signal });

  const edgesByNode = new Map();
  const edgeEntryById = new Map();
  root.querySelectorAll(".rg-edge[data-edge-id]").forEach(g => {
    const eid = g.dataset.edgeId || "";
    const fid = g.dataset.from;
    const tid = g.dataset.to;
    if (!eid || !fid || !tid) return;
    const mutual = !g.dataset.directed;
    const entry = {
      g,
      id: eid,
      fid,
      tid,
      mutual,
      canEdit: g.dataset.canEdit === "1",
      targetLarge: g.dataset.tlarge === "1",
      offset: Number(g.dataset.offset) || (mutual ? 16 : 26),
      paths: [...g.querySelectorAll(".rg-edge-hit, .rg-edge-line")],
      tag: g.querySelector(".rg-elbl-g"),
      handles: [...g.querySelectorAll(".rg-bend-handle")],
      addPts: [...g.querySelectorAll(".rg-bend-add")]
    };
    edgeEntryById.set(eid, entry);
    if (!edgesByNode.has(fid)) edgesByNode.set(fid, []);
    if (!edgesByNode.has(tid)) edgesByNode.set(tid, []);
    edgesByNode.get(fid).push(entry);
    if (tid !== fid) edgesByNode.get(tid).push(entry);
  });

  _wireEdgeBending(app, root, vp, edgeEntryById, clearDropHighlight, { signal });
  _wireNodeDragging(app, root, vp, nodeElMap, edgesByNode, clearDropHighlight, clearWirePreview, { signal });

  // Мгновенная 60fps-подсветка связей и подписей узла при наведении (без ререндера)
  let hoverNodeId = "";
  const clearHoverSpotlight = () => {
    if (!hoverNodeId) return;
    hoverNodeId = "";
    vp.classList.remove("has-node-hover");
    root.querySelectorAll(".is-hover-focus, .is-hover-nbr, .is-hover-edge").forEach(el => {
      el.classList.remove("is-hover-focus", "is-hover-nbr", "is-hover-edge");
    });
  };
  for (const [nid, nEl] of nodeElMap.entries()) {
    nEl.addEventListener("pointerenter", () => {
      if (app.drawTool || app.selectedNodeId || app.selectedEdgeId || app.selectedNodeIds.size >= 2) return;
      if (hoverNodeId === nid) return;
      clearHoverSpotlight();
      hoverNodeId = nid;
      vp.classList.add("has-node-hover");
      nEl.classList.add("is-hover-focus");
      const inc = edgesByNode.get(nid) || [];
      for (const e of inc) {
        e.g?.classList.add("is-hover-edge");
        const otherId = e.fid === nid ? e.tid : e.fid;
        nodeElMap.get(otherId)?.classList.add("is-hover-nbr");
      }
    }, { signal });
    nEl.addEventListener("pointerleave", () => {
      if (hoverNodeId === nid) clearHoverSpotlight();
    }, { signal });
  }
  vp.addEventListener("pointerleave", clearHoverSpotlight, { signal });
}
