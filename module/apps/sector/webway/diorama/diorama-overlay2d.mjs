// module/apps/sector/webway/diorama/diorama-overlay2d.mjs
// 2D-оверлей меток и хит-тест Уровня 2 (3D-диорама Комморрага и узлов Паутины).

import { COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS, COMMORRAGH_LINK_TYPES } from "../webway-diorama-data.mjs";

const MAJOR_ARCHETYPES = new Set([
  "black_heart_citadel", "grand_crucibael", "khaines_gate", "ilmaea_sun", "aelindrach_rift", "webway_gate"
]);
const PRIMARY_DIORAMA_ARCHETYPES = new Set([
  ...MAJOR_ARCHETYPES, "null_city_enclave", "obsidian_starport", "coven_glass_spire"
]);
const _dioOvCache = new WeakMap();
const _dioTwCache = new Map();

function drawDioEditorPill(ctx, x, y, text, cssW, cssH, {
  bg = "rgba(12, 8, 24, 0.94)",
  border = "#25f4c8",
  fg = "#e8fff9"
} = {}) {
  if (!text) return;
  ctx.save();
  ctx.font = '700 11px "WH Philosopher", "Segoe UI", sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 16, h = 22;
  const px = Math.max(w * 0.5 + 8, Math.min(cssW - w * 0.5 - 8, x));
  const py = Math.max(h * 0.5 + 8, Math.min(cssH - h * 0.5 - 8, y));
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(px - w * 0.5, py - h * 0.5, w, h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px, py + 0.5);
  ctx.restore();
}

/**
 * Отрисовка 2D-оверлея меток Уровня 2 с прогрессивным зум-LOD, де-коллизией, кэшем текста
 * и живыми превью Редактора измерения (прицел постановки, резинка связи, перетаскивание, ластик).
 */
export function renderDioramaOverlay2D(canvas, cam, data, state = {}) {
  if (!canvas || !cam || !data) return [];
  const cssW = Math.max(120, state.stageW || cam.vw || 960);
  const cssH = Math.max(120, state.stageH || cam.vh || 620);
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
  const resized = canvas.width !== pw || canvas.height !== ph;
  const visStrata = state.visibleStrata;
  const selId = state.selectedId || "";
  const hovId = state.hoveredId || "";
  const showLbl = state.showLabels !== false;
  const tool = state.tool || "select";
  const showHidden = Boolean(state.showHidden);
  const hasInteractive = Boolean(
    state.forceOverlay || state.ghost || state.linkFrom || state.draggingId || tool !== "select"
  );
  const strataKey = visStrata ? [...visStrata].sort().join(",") : "all";
  const stateKey = `${data.id || ""}|${state.dataRev || 0}|${data.nodes?.length || 0}|${selId}|${hovId}|${showLbl ? 1 : 0}|${showHidden ? 1 : 0}|${tool}|${strataKey}|${pw}x${ph}`;

  if (!resized && !hasInteractive) {
    const prev = _dioOvCache.get(canvas);
    if (
      prev && prev.stateKey === stateKey
      && Math.abs(prev.tx - cam.tx) < 1e-3 && Math.abs(prev.ty - cam.ty) < 1e-3 && Math.abs(prev.tz - cam.tz) < 1e-3
      && Math.abs(prev.dist - cam.dist) < 1e-3 && Math.abs(prev.yaw - cam.yaw) < 1e-4 && Math.abs(prev.pitch - cam.pitch) < 1e-4
    ) {
      return prev.hitBoxes;
    }
  } else {
    _dioOvCache.delete(canvas);
    if (resized) { canvas.width = pw; canvas.height = ph; }
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const byId = new Map((data.nodes || []).map(n => [n.id, n]));
  const pr = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };

  // ── 0a. Призрачный 3D-прицел постановки объекта или квартала (+ авто-связь и отвес к ярусу Y=0) ──
  if (state.ghost && (tool === "place" || tool === "stamp")) {
    const g = state.ghost;
    const isStamp = tool === "stamp";
    const pg = cam.projectWorld(g.x, g.y, g.z);
    if (pg.visible) {
      if (Math.abs(g.y) > 1.5) {
        const p0 = cam.projectWorld(g.x, 0, g.z);
        if (p0.visible) {
          ctx.save();
          ctx.strokeStyle = "rgba(37, 244, 200, 0.45)";
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pg.x, pg.y);
          ctx.lineTo(p0.x, p0.y);
          ctx.stroke();
          ctx.fillStyle = "rgba(37, 244, 200, 0.65)";
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      if (g.autoLinkId) {
        const near = byId.get(g.autoLinkId);
        if (near) {
          const pn = cam.projectWorld(near.x, near.y + 3, near.z);
          if (pn.visible) {
            ctx.save();
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(pn.x, pn.y);
            ctx.lineTo(pg.x, pg.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      const col = g.color || "#25f4c8";
      const r = (isStamp ? 22 : 15) + Math.sin((state.timeSec || 0) * 5.0) * 2.0;
      ctx.save();
      ctx.strokeStyle = "rgba(8, 5, 16, 0.85)";
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(isStamp ? [8, 4] : [6, 4]);
      ctx.beginPath(); ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2); ctx.stroke();
      if (isStamp) {
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.72;
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.arc(pg.x, pg.y, r + 11, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = col;
        for (let k = 0; k < 3; k++) {
          const ang = -Math.PI / 2 + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(pg.x + Math.cos(ang) * (r + 11), pg.y + Math.sin(ang) * (r + 11), 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(pg.x, pg.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pg.x - r - 6, pg.y); ctx.lineTo(pg.x - r + 4, pg.y);
      ctx.moveTo(pg.x + r - 4, pg.y); ctx.lineTo(pg.x + r + 6, pg.y);
      ctx.moveTo(pg.x, pg.y - r - 6); ctx.lineTo(pg.x, pg.y - r + 4);
      ctx.moveTo(pg.x, pg.y + r - 4); ctx.lineTo(pg.x, pg.y + r + 6);
      ctx.stroke();
      ctx.restore();
      const pillText = isStamp
        ? `+ Квартал «${g.label || "Кластер"}» (3 об.) · Y ${g.y >= 0 ? "+" : ""}${Math.round(g.y)}`
        : `+ ${g.label || "Объект"} · Y ${g.y >= 0 ? "+" : ""}${Math.round(g.y)}`;
      drawDioEditorPill(ctx, pg.x, pg.y + r + (isStamp ? 24 : 18), pillText, cssW, cssH, { border: col });
    }
  }

  // ── 0b. Резинка прокладки 3D-связи (моста / туннеля) ──
  if (state.linkFrom && tool === "link") {
    const fromN = byId.get(state.linkFrom);
    if (fromN) {
      const p0 = cam.projectWorld(fromN.x, fromN.y + 3, fromN.z);
      const hovT = (hovId && hovId !== fromN.id) ? byId.get(hovId) : null;
      let p1 = null;
      let snapped = false;
      if (hovT) {
        const pt = cam.projectWorld(hovT.x, hovT.y + 3, hovT.z);
        if (pt.visible) { p1 = pt; snapped = true; }
      }
      if (!p1 && Number.isFinite(state.cursorSx) && Number.isFinite(state.cursorSy)) {
        p1 = { x: state.cursorSx, y: state.cursorSy, visible: true };
      }
      if (p0.visible && p1?.visible) {
        const lt = COMMORRAGH_LINK_TYPES[state.linkType] || COMMORRAGH_LINK_TYPES.webway;
        const col = snapped ? "#25f4c8" : lt.color;
        ctx.save();
        ctx.strokeStyle = "rgba(8, 5, 16, 0.78)";
        ctx.lineWidth = 5.0;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = snapped ? 3.2 : 2.5;
        ctx.setLineDash(snapped ? [] : [8, 5]);
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(p1.x, p1.y, snapped ? 19 : 6, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        if (snapped && hovT) {
          drawDioEditorPill(ctx, p1.x, p1.y - 28, `${lt.name} → ${hovT.name}`, cssW, cssH, { border: col });
        }
      }
    }
  }

  // ── 0c. Живой индикатор перетаскивания объекта / наведения Ластика ──
  if (state.draggingId) {
    const dn = byId.get(state.draggingId);
    if (dn) {
      const pd = cam.projectWorld(dn.x, dn.y + 4, dn.z);
      const p0 = cam.projectWorld(dn.x, 0, dn.z);
      if (pd.visible) {
        if (Math.abs(dn.y) > 1.5 && p0.visible) {
          ctx.save();
          ctx.strokeStyle = "rgba(37, 244, 200, 0.65)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(pd.x, pd.y); ctx.lineTo(p0.x, p0.y); ctx.stroke();
          ctx.restore();
        }
        drawDioEditorPill(ctx, pd.x, pd.y - 26, `X:${Math.round(dn.x)}  Y:${dn.y >= 0 ? "+" : ""}${Math.round(dn.y)}  Z:${Math.round(dn.z)} · Alt — высота`, cssW, cssH, {
          border: "#25f4c8"
        });
      }
    }
  } else if (tool === "erase" && hovId) {
    const hn = byId.get(hovId);
    if (hn) {
      const ph = cam.projectWorld(hn.x, hn.y + 4, hn.z);
      if (ph.visible) {
        ctx.save();
        ctx.strokeStyle = "#ff5c84";
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(ph.x, ph.y, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        drawDioEditorPill(ctx, ph.x, ph.y - 32, `Удалить «${hn.name}»`, cssW, cssH, {
          bg: "rgba(62, 14, 26, 0.96)",
          border: "#ff5c84",
          fg: "#ffd6e0"
        });
      }
    }
  }

  if (!showLbl && !hovId && !state.linkFrom) {
    const empty = [];
    if (!hasInteractive) _dioOvCache.set(canvas, { stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes: empty });
    return empty;
  }

  // Прогрессивный зум-LOD: при сильном отдалении — только главные ориентиры; при приближении раскрываются все районы
  const isFarOut = cam.dist > 108;
  const isOverview = cam.dist > 74 && !isFarOut;
  const isMidZoom = cam.dist > 46 && !isFarOut && !isOverview;
  const maxAmbient = isFarOut ? 6 : (isOverview ? 9 : (isMidZoom ? 18 : 64));

  const candidates = [];
  ctx.font = '600 11px "WH Philosopher", "Segoe UI", sans-serif';

  for (const n of (data.nodes || [])) {
    if (visStrata && !visStrata.has(n.stratum)) continue;
    const isSel = n.id === selId || n.id === state.linkFrom;
    const isHov = n.id === hovId;
    if (!showLbl && !isHov && !isSel) continue;
    const isMajor = MAJOR_ARCHETYPES.has(n.archetype);
    const isPrimary = PRIMARY_DIORAMA_ARCHETYPES.has(n.archetype);
    if (showLbl && !isSel && !isHov) {
      if (isFarOut && !isMajor) continue;
      if (isOverview && !isPrimary) continue;
    }
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { height: 10 };
    const yOff = n.inverted ? -Math.min(5, meta.height * 0.3) : Math.min(13, meta.height * 0.65) * (n.scale || 1);
    cam.projectWorld(n.x, n.y + yOff, n.z, pr);
    if (!pr.visible) continue;
    if (pr.x < 48 || pr.x > cssW - 48 || pr.y < 54 || pr.y > cssH - 64) continue;
    const rawLbl = n.name.length > 26 ? `${n.name.slice(0, 24).trimEnd()}…` : n.name;
    const label = (showHidden && n.gmOnly) ? `[ГМ] ${rawLbl}` : rawLbl;
    let tw = _dioTwCache.get(label);
    if (tw === undefined) {
      tw = ctx.measureText(label).width;
      if (_dioTwCache.size > 400) _dioTwCache.clear();
      _dioTwCache.set(label, tw);
    }
    const w = tw + 26, h = 22;
    const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
    candidates.push({
      id: n.id, label, x: pr.x, y: pr.y, w, h,
      isSel, isHov, isHidden: Boolean(showHidden && n.gmOnly), color: fac.color,
      priority: (isSel ? 10000 : 0) + (isHov ? 2500 : 0) + (isMajor ? 460 : (isPrimary ? 240 : 0)) - pr.depth
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const placed = [];
  const hitBoxes = [];
  let ambientPlaced = 0;

  for (const c of candidates) {
    if (!c.isSel && !c.isHov && ambientPlaced >= maxAmbient) continue;
    const x1 = c.x - c.w * 0.5, y1 = c.y - c.h - 4;
    const x2 = x1 + c.w, y2 = y1 + c.h;
    const gap = isFarOut || isOverview ? 8 : 4;
    const padBox = { x1: x1 - gap, y1: y1 - gap * 0.75, x2: x2 + gap, y2: y2 + gap * 0.75 };
    if (!c.isSel && !c.isHov && placed.some(b => padBox.x1 < b.x2 && padBox.x2 > b.x1 && padBox.y1 < b.y2 && padBox.y2 > b.y1)) {
      continue;
    }
    placed.push(padBox);
    if (!c.isSel && !c.isHov) ambientPlaced++;
    hitBoxes.push({ id: c.id, x1, y1, x2, y2 });

    ctx.save();
    if (c.isHidden) ctx.globalAlpha = 0.80;
    ctx.fillStyle = c.isSel ? "rgba(18, 12, 36, 0.96)" : (c.isHov ? "rgba(26, 18, 48, 0.94)" : "rgba(8, 5, 16, 0.84)");
    ctx.strokeStyle = (c.isHov && tool === "erase") ? "#ff5c84" : (c.isSel ? "#25f4c8" : (c.isHidden ? "#a8bcff" : (c.isHov ? c.color : "rgba(154, 138, 198, 0.38)")));
    ctx.lineWidth = c.isSel || (c.isHov && tool === "erase") ? 1.6 : 1.0;
    if (c.isHidden) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(x1, y1, c.w, c.h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Цветная левая полоска фракции + точка-маркер
    ctx.fillStyle = c.color;
    ctx.fillRect(x1 + 0.5, y1 + 1, 3, c.h - 2);
    ctx.beginPath();
    ctx.arc(x1 + 10.5, y1 + c.h * 0.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4effa";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(c.label, x1 + 17, y1 + c.h * 0.5 + 0.5);
    ctx.restore();
  }
  if (!hasInteractive) _dioOvCache.set(canvas, { stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes });
  return hitBoxes;
}

/** 3D + 2D хит-тест Уровня 2: сначала попадание в метку, затем ближайший к камере 3D-шпиль. */
export function hitTestDiorama(sx, sy, cam, data, labelBoxes = [], visibleStrata = null) {
  for (let i = 0; i < labelBoxes.length; i++) {
    const b = labelBoxes[i];
    if (sx >= b.x1 && sx <= b.x2 && sy >= b.y1 && sy <= b.y2) return b.id;
  }
  if (!cam || !data?.nodes?.length) return null;
  const pr = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
  let bestId = null, bestDepth = Infinity;
  for (const n of data.nodes) {
    if (visibleStrata && !visibleStrata.has(n.stratum)) continue;
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const cy = n.y + (n.inverted ? -meta.height * 0.32 : meta.height * 0.34) * sc;
    cam.projectWorld(n.x, cy, n.z, pr);
    if (!pr.visible) continue;
    const rPx = Math.max(16, Math.min(64, Math.max(meta.footprint, meta.height * 0.42) * sc * pr.scale));
    if (Math.hypot(sx - pr.x, sy - pr.y) <= rPx && pr.depth < bestDepth) {
      bestDepth = pr.depth;
      bestId = n.id;
    }
  }
  return bestId;
}
