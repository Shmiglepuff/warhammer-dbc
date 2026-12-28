// module/apps/relations/graph-stage.mjs
// Трансформации полотна графа, кэш DOM-элементов сцены, подгонка плашек и RAF-батчинг колёсика мыши.

import { computeEdgeCurve } from "./layout.mjs";

export function edgeCurve(ax, ay, bx, by, curveOffset = 18, directed = false, targetLarge = false, zoom = 1, bends = null) {
  return computeEdgeCurve(ax, ay, bx, by, { curveOffset, bends, directed, targetLarge, zoom });
}

export function invEdgeScale(zoom) {
  const z = Math.max(0.2, Number(zoom) || 1);
  // Умеренная компенсация: подписи остаются читаемыми при наведении/приближении,
  // но не раздуваются в гигантские накладывающиеся плашки при отдалении.
  const target = Math.max(0.68, Math.min(1.18, z * 0.95 + 0.16));
  return Number(Math.min(1.85, target / z).toFixed(4));
}

export function getStageCache(app, root) {
  if (app._stageCache?.root === root && app._stageCache.vp?.isConnected) return app._stageCache;
  const vp = root?.querySelector?.(".rg-viewport") || null;
  const svgWorld = root?.querySelector?.(".rg-svg-world") || null;
  const zLbl = root?.querySelector?.(".rg-zoom-pct") || null;
  const elblScales = root ? [...root.querySelectorAll(".rg-elbl-scale")] : [];
  const markers = root ? [...root.querySelectorAll(".rg-edges defs marker")] : [];
  const directedEdges = root
    ? [...root.querySelectorAll(".rg-edge[data-directed='1']")].map(g => ({
      g,
      id: g.dataset.edgeId || "",
      from: g.dataset.from,
      to: g.dataset.to,
      offset: Number(g.dataset.offset) || 26,
      targetLarge: g.dataset.tlarge === "1",
      paths: [...g.querySelectorAll(".rg-edge-hit, .rg-edge-line")],
      tag: g.querySelector(".rg-elbl-g"),
      handles: [...g.querySelectorAll(".rg-bend-handle")],
      addPts: [...g.querySelectorAll(".rg-bend-add")]
    }))
    : [];
  const nodes = root ? [...root.querySelectorAll(".rg-node[data-wx]")] : [];
  app._stageCache = { root, vp, svgWorld, zLbl, elblScales, markers, directedEdges, nodes, lastZoom: null };
  return app._stageCache;
}

export function updateEdgeEntryDom(de, c) {
  for (const p of de.paths) p.setAttribute("d", c.path);
  if (de.tag) de.tag.setAttribute("transform", `translate(${c.mx} ${c.my})`);
  if (de.g) de.g.classList.toggle("is-lbl-lift", Boolean(c.handleNearLabel));
  if (de.handles?.length && c.handles?.length) {
    for (const hEl of de.handles) {
      const idx = Number(hEl.dataset.bendIdx);
      const pt = c.handles[idx];
      if (pt) hEl.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    }
  }
  if (de.addPts?.length && c.addPoints?.length) {
    for (let i = 0; i < de.addPts.length; i++) {
      const pt = c.addPoints[i];
      if (pt) de.addPts[i].setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    }
  }
}

export function applyStageTransform(app, root, { zoomChanged = true } = {}) {
  const cache = getStageCache(app, root);
  const px = Math.round(app.panX);
  const py = Math.round(app.panY);
  const z = app.zoom;
  const needZoom = zoomChanged || cache.lastZoom !== z;
  if (needZoom) {
    const inv = invEdgeScale(z);
    const markerSz = String(Math.round(14 * inv));
    if (cache.vp) {
      cache.vp.style.setProperty("--rg-z", String(z));
      cache.vp.classList.toggle("is-z-far", z < 0.54);
      cache.vp.classList.toggle("is-z-mid", z >= 0.54 && z < 0.84);
      cache.vp.classList.toggle("is-z-near", z >= 0.84);
    }
    for (const m of cache.markers) {
      m.setAttribute("markerWidth", markerSz);
      m.setAttribute("markerHeight", markerSz);
    }
    for (const de of cache.directedEdges) {
      const pa = app._lastPositions?.[de.from];
      const pb = app._lastPositions?.[de.to];
      if (!pa || !pb) continue;
      const bends = app._edgeBendsMap?.[de.id] || null;
      const c = edgeCurve(pa.x, pa.y, pb.x, pb.y, de.offset, true, de.targetLarge, z, bends);
      updateEdgeEntryDom(de, c);
    }
    for (const el of cache.elblScales) el.setAttribute("transform", `scale(${inv})`);
    if (cache.zLbl) cache.zLbl.textContent = `${Math.round(z * 100)}%`;
    cache.lastZoom = z;
  }
  if (cache.svgWorld) cache.svgWorld.setAttribute("transform", `translate(${px} ${py}) scale(${z})`);
  for (const el of cache.nodes) {
    const wx = Number(el.dataset.wx) || 0;
    const wy = Number(el.dataset.wy) || 0;
    el.style.transform = `translate3d(${Math.round(px + wx * z)}px,${Math.round(py + wy * z)}px,0) translate(-50%,-50%)`;
  }
}

export function fitToViewport(app, root) {
  const vp = root?.querySelector?.(".rg-viewport");
  const coords = Object.values(app._lastPositions || {});
  if (!vp || !coords.length) return;
  const w = vp.clientWidth || 1040;
  const h = vp.clientHeight || 680;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const c of coords) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  for (const box of (app._lastDrawBounds || [])) {
    if (box.x < minX) minX = box.x;
    if (box.x + box.w > maxX) maxX = box.x + box.w;
    if (box.y < minY) minY = box.y;
    if (box.y + box.h > maxY) maxY = box.y + box.h;
  }
  const padX = 120, padY = 110;
  const spanX = Math.max(260, (maxX - minX) + padX * 2);
  const spanY = Math.max(220, (maxY - minY) + padY * 2);
  app.zoom = Math.max(0.15, Math.min(1.15, Math.min(w / spanX, h / spanY)));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  app.panX = Math.round(w / 2 - midX * app.zoom);
  app.panY = Math.round(h / 2 - midY * app.zoom);
  applyStageTransform(app, root, { zoomChanged: true });
}

export function fitRectToViewport(app, root, rect) {
  const vp = root?.querySelector?.(".rg-viewport");
  if (!vp || !rect) return;
  const w = vp.clientWidth || 1040;
  const h = vp.clientHeight || 680;
  const padX = 72, padY = 68;
  const spanX = Math.max(260, Number(rect.w || 400) + padX * 2);
  const spanY = Math.max(220, Number(rect.h || 300) + padY * 2);
  app.zoom = Math.max(0.28, Math.min(1.12, Math.min(w / spanX, h / spanY)));
  const midX = Number(rect.x || 0) + Number(rect.w || 0) / 2;
  const midY = Number(rect.y || 0) + Number(rect.h || 0) / 2;
  app.panX = Math.round(w / 2 - midX * app.zoom);
  app.panY = Math.round(h / 2 - midY * app.zoom);
  applyStageTransform(app, root, { zoomChanged: true });
}

export function fitEdgeLabelBoxes(app, root) {
  const measure = () => {
    const nodes = root?.querySelectorAll?.(".rg-elbl-scale");
    if (!nodes?.length) return;
    // 2-проходный read/write без чередующихся SVG layout reflow (N reflow → 1 reflow)
    const updates = [];
    for (const sc of nodes) {
      const tx = sc.querySelector(".rg-elbl-tx");
      const bg = sc.querySelector(".rg-elbl-bg");
      if (!tx || !bg || typeof tx.getBBox !== "function") continue;
      try {
        const bb = tx.getBBox();
        if (bb.width > 0) updates.push([bg, Math.max(52, Math.ceil(bb.width + 20))]);
      } catch { /* SVG not yet laid out */ }
    }
    for (const [bg, w] of updates) {
      bg.setAttribute("width", String(w));
      bg.setAttribute("x", String(-Math.round(w / 2)));
    }
  };
  measure();
  if (globalThis.document?.fonts && globalThis.document.fonts.status !== "loaded") {
    globalThis.document.fonts.ready?.then?.(() => {
      if (app.rendered && root?.isConnected) measure();
    });
  }
}

export function zoomAtCenter(app, root, factor) {
  const vpEl = root?.querySelector?.(".rg-viewport");
  const cx = (vpEl?.clientWidth || 760) / 2;
  const cy = (vpEl?.clientHeight || 540) / 2;
  const nextZoom = Math.max(0.15, Math.min(2.5, Number((app.zoom * factor).toFixed(3))));
  const worldX = (cx - app.panX) / app.zoom;
  const worldY = (cy - app.panY) / app.zoom;
  app.zoom = nextZoom;
  app.panX = cx - worldX * app.zoom;
  app.panY = cy - worldY * app.zoom;
  applyStageTransform(app, root);
}

export function wireWheelZoom(app, root, vp, { signal } = {}) {
  let wheelRaf = 0;
  let wheelRect = null;
  signal?.addEventListener?.("abort", () => {
    if (wheelRaf) {
      app._cancelRaf(wheelRaf);
      wheelRaf = 0;
    }
    wheelRect = null;
  }, { once: true });

  vp.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    if (!wheelRect) wheelRect = vp.getBoundingClientRect();
    const mx = ev.clientX - wheelRect.left;
    const my = ev.clientY - wheelRect.top;
    const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.15, Math.min(2.5, app.zoom * factor));
    const worldX = (mx - app.panX) / app.zoom;
    const worldY = (my - app.panY) / app.zoom;
    app.zoom = nextZoom;
    app.panX = mx - worldX * app.zoom;
    app.panY = my - worldY * app.zoom;
    if (!wheelRaf) {
      wheelRaf = app._scheduleRaf(() => {
        wheelRaf = 0;
        wheelRect = null;
        if (!app.rendered || !root?.isConnected) return;
        applyStageTransform(app, root, { zoomChanged: true });
      });
    }
  }, { passive: false, signal });
}
