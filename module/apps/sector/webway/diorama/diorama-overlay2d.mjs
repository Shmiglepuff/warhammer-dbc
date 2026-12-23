// module/apps/sector/webway/diorama/diorama-overlay2d.mjs
// 2D-оверлей меток и хит-тест Уровня 2 (3D-диорама Комморрага и узлов Паутины).

import { COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS, COMMORRAGH_LINK_TYPES } from "../webway-diorama-data.mjs";
import { defaultMapTheme } from "../overlay/map-theme.mjs";
import { cityBounds } from "./commorragh-assets.mjs";
import { pickWorkshop, workshopOverlay } from "../workshop/viewport.mjs";
import { metalTint, paintRoutes } from "./commorragh-plan.mjs";

const MAJOR_ARCHETYPES = new Set([
  "black_heart_citadel", "grand_crucibael", "khaines_gate", "ilmaea_sun", "aelindrach_rift", "webway_gate"
]);
const PRIMARY_DIORAMA_ARCHETYPES = new Set([
  ...MAJOR_ARCHETYPES, "null_city_enclave", "obsidian_starport", "coven_glass_spire"
]);
const _dioOvCache = new WeakMap();
const _dioTwCache = new Map();

// Пока камера поворачивается, у подписи есть несколько фиксированных мест
// привязки. Предпочитаем свободное небо над шпилем, затем пространство сбоку.
function fitLabel(c, placed, bodies, width, height, plan) {
  const { w,h } = c;
  const side = c.x < width*.5 ? -1 : 1;
  const span = w*.5+c.radius+9;
  const candidates = [
    [0, -h-8], [side*span, -h*.5], [-side*span, -h*.5],
    [0, c.bottom-c.y+6], [side*span, -h-14], [-side*span,-h-14]
  ];
  let best = null, cost = Infinity;
  for (let i=0;i<candidates.length;i++) {
    const [dx,dy] = candidates[i];
    const x1 = Math.max(5,Math.min(width-w-6,Math.round(c.x+dx-w*.5)))+.5;
    const y1 = Math.max(6,Math.min(height-h-6,Math.round(c.y+dy)))+.5;
    const x2=x1+w, y2=y1+h;
    if (placed.some(b=>x1<b.x2+5 && x2>b.x1-5 && y1<b.y2+4 && y2>b.y1-4)) continue;
    let score = i*.09;
    for (const body of bodies) {
      if (x1>=body.x2 || x2<=body.x1 || y1>=body.y2 || y2<=body.y1) continue;
      const overlapX=Math.min(x2,body.x2)-Math.max(x1,body.x1);
      const overlapY=Math.min(y2,body.y2)-Math.max(y1,body.y1);
      score += overlapX*overlapY/(w*h)*(plan ? 22 : 4);
    }
    if (score<cost) {
      best={x1,y1,x2,y2}; cost=score;
      if (cost===0) break;
    }
  }
  return best;
}

function leader(ctx, c, {x1,y1,x2,y2}) {
  const x = Math.min(x2,Math.max(x1,c.x));
  const y = Math.min(y2,Math.max(y1,c.anchor));
  if (Math.hypot(x-c.x, y-c.anchor)<16) return;
  ctx.save();
  ctx.strokeStyle = c.isSel || c.inPath ? "#dbac68ba" : "#cabc9e91";
  ctx.lineWidth = .85;
  ctx.beginPath();
  ctx.moveTo(c.x,c.anchor);
  ctx.lineTo(x,y);
  ctx.stroke();
  ctx.fillStyle = c.color;
  ctx.fillRect(Math.round(c.x)-1,Math.round(c.anchor)-1,3,3);
  ctx.restore();
}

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
    data.workshop || state.forceOverlay || state.ghost || state.linkFrom || state.draggingId || tool !== "select"
  );
  const strataKey = visStrata ? [...visStrata].sort().join(",") : "all";
  const plan = Boolean(cam.plan);
  const path = new Set(state.path?.ids);
  const theme = state.theme || defaultMapTheme;
  const stateKey = `${theme.key}|${state.gallery}|${data.id || ""}|${state.dataRev || 0}|${data.nodes?.length || 0}|${selId}|${hovId}|${showLbl ? 1 : 0}|${showHidden ? 1 : 0}|${tool}|${strataKey}|${pw}x${ph}|${plan}|${state.path?.edges?.join(",") || ""}|${[...path].join(",")}|${state.showTerritories}`;

  if (!resized && !hasInteractive) {
    const prev = _dioOvCache.get(canvas);
    if (
      prev && prev.data === data && prev.stateKey === stateKey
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
  ctx.letterSpacing="0px";
  if(data.workshop) return workshopOverlay(ctx,cam,data,state,cssW,cssH);

  const byId = new Map((data.nodes || []).map(n => [n.id, n]));
  paintRoutes(ctx, cam, data, byId, state, cssW, cssH);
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
    if (!hasInteractive) _dioOvCache.set(canvas, { data, stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes: empty });
    return empty;
  }

  // Прогрессивный зум-LOD: при сильном отдалении — только главные ориентиры; при приближении раскрываются все районы
  const isFarOut = cam.dist > 132;
  const isOverview = cam.dist > 74 && !isFarOut;
  const isMidZoom = cam.dist > 46 && !isFarOut && !isOverview;
  const compact = plan || data.nodes.length <= 18;
  const budget = Math.max(4, Math.floor(cssW*cssH/72000));
  const atlas = data.id==="commorragh";
  const landscape=atlas && !plan;
  const maxAmbient = landscape ? (path.size ? 1 : (cam.dist>74 ? 4 : 2)) : atlas && plan ? Math.max(6,Math.floor(cssW*cssH/76500)) : compact ? 54 : isFarOut ? Math.min(9,budget) :
    (isOverview ? Math.min(11,budget) : Math.min(isMidZoom ? 18 : 24,budget+4));

  const candidates = [];
  const bodies = [];
  if (atlas && state.gallery && !plan) {
    bodies.push({x1:cssW-190,x2:cssW,y1:cssH*.5-155,y2:cssH*.5+155,depth:-120});
    bodies.push({x1:0,x2:Math.min(465,cssW-215),y1:cssH-192,y2:cssH,depth:-120});
  }
  ctx.font = landscape ? `600 ${14+theme.size}px "WH Cormorant SC", Georgia, serif` : theme.font;
  ctx.letterSpacing = landscape ? "1.15px" : "0px";

  for (const n of (data.nodes || [])) {
    if (visStrata && !visStrata.has(n.stratum)) continue;
    const isSel = n.id === selId || n.id === state.linkFrom;
    const isHov = n.id === hovId;
    if (!showLbl && !isHov && !isSel) continue;
    const isMajor = MAJOR_ARCHETYPES.has(n.archetype);
    const isPrimary = PRIMARY_DIORAMA_ARCHETYPES.has(n.archetype);
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { height: 10, footprint: 4 };
    const sc = n.scale || 1;
    const bounds=landscape ? cityBounds(n) : null;
    const yOff = bounds ? (bounds.top-n.y) : n.inverted ? -Math.min(5, meta.height * 0.3)*sc : Math.min(18,meta.height*.72)*sc;
    cam.projectWorld(n.x, n.y + yOff, n.z, pr);
    if (!pr.visible) continue;
    const base=cam.projectWorld(n.x,n.y,n.z);
    if (base.depth <= 0) continue;
    const radius=plan ? Math.max(11, Math.min(21, Math.sqrt(base.scale)*4*sc)) :
      Math.max(8,Math.min(92,meta.footprint*base.scale*sc*.85));
    const high = Math.min(pr.y,base.y) - radius * (plan?1:.22);
    const low = bounds ? cam.projectWorld(n.x,bounds.low,n.z).y : Math.max(pr.y,base.y) + radius * (plan?1:.5);
    bodies.push({x1:base.x-radius,x2:base.x+radius,y1:high,y2:low,depth:base.depth});
    if (pr.x < 16 || pr.x > cssW - 16 || pr.y < 14 || pr.y > cssH - 15) continue;
    const landmark = ({ "corespur-black-heart":"Коршпур", "port-lost-souls":"Порт Заблудших Душ", "crucibael-arena":"Крусибаэль", "khaines-gate-core":"Врата Кхейна","aelindrach-shadow":"Элиндрах","iron-thorn-pandaimon":"Пандаймон","sec-maegra":"Сек-Мегра" })[n.id];
    if(landscape && !isSel && !isHov && !path.has(n.id) && n.archetype==="ilmaea_sun") continue;
    const rawLbl = landscape && !isHov && landmark ? landmark : !isHov && !isSel && n.name.length > 26 ? `${n.name.slice(0, 24).trimEnd()}…` : n.name;
    const control = state.showTerritories && Number.isFinite(n.influence) &&
      n.archetype!=="ilmaea_sun" && (n.influence<100 || isSel || isHov) ? ` · ${n.influence}%` : "";
    const txt = ((showHidden && n.gmOnly) ? `[ГМ] ${rawLbl}` : rawLbl) + control;
    const label=landscape ? txt.toLocaleUpperCase("ru") : txt;
    const measureKey = ctx.font + "|" + label;
    let tw = _dioTwCache.get(measureKey);
    if (tw === undefined) {
      tw = ctx.measureText(label).width;
      if (_dioTwCache.size > 400) _dioTwCache.clear();
      _dioTwCache.set(measureKey, tw);
    }
    const w = Math.min(cssW-16, Math.ceil(tw)+26), h = (landscape?26:23) + theme.size;
    const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
    candidates.push({
      id: n.id, label, x: pr.x, y: high, bottom: low, radius, w, h, depth: base.depth,
      anchor: plan ? high : Math.max(6,Math.min(cssH-6,pr.y)),
      isSel, isHov, isHidden: Boolean(showHidden && n.gmOnly), color: metalTint(fac.color),
      inPath: path.has(n.id),
      priority: (landscape&&landmark?480:0) + (isSel ? 10000 : 0) + (isHov ? 2500 : 0) + (path.has(n.id) ? 1400 : 0) + (isMajor ? 460 : (isPrimary ? 240 : 0)) - pr.depth
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const placed = [];
  const hitBoxes = [];
  let ambientPlaced = 0;

  for (const c of candidates) {
    if (!c.isSel && !c.isHov && !c.inPath && ambientPlaced >= maxAmbient) continue;
    if (c.w > cssW - 16) continue;
    if (!plan && !c.isSel && !c.isHov && !c.inPath && bodies.some(b =>
      b.depth+8<c.depth && c.x>b.x1 && c.x<b.x2 && c.anchor>b.y1 && c.anchor<b.y2
    )) continue;
    const box = fitLabel(c,placed,bodies,cssW,cssH,plan);
    if (!box || (landscape && bodies.some(r=>r.depth<0&&box.x2>r.x1&&box.x1<r.x2&&box.y1<r.y2&&box.y2>r.y1))) continue;
    placed.push({...box,c});
    if (!c.isSel && !c.isHov) ambientPlaced++;
    hitBoxes.push({ id: c.id, ...box });
  }
  for (const box of placed) leader(ctx,box.c,box);
  for (const {c,x1,y1,x2,y2} of placed) {
    ctx.save();
    if (c.isHidden) ctx.globalAlpha = 0.80;
    if (landscape) {
      const active=c.isSel||c.isHov||c.inPath;
      const cx=(x1+x2)/2,cy=(y1+y2)/2;
      ctx.fillStyle=active ? theme.panel+"ed" : theme.base+"bc";
      ctx.shadowColor="#020305";
      ctx.shadowBlur=10;
      ctx.fillRect(x1,y1,x2-x1,y2-y1);
      ctx.shadowBlur=0;
      ctx.strokeStyle=active ? theme.accent : theme.edge+"75";
      ctx.lineWidth=1;
      ctx.beginPath();
      ctx.moveTo(x1+4,y2);ctx.lineTo(x2-4,y2);
      ctx.stroke();
      ctx.fillStyle=active ? theme.active : theme.bright;
      ctx.textAlign="center";
      ctx.textBaseline="middle";
      ctx.fillText(c.label,cx,cy+1,c.w-18);
      ctx.restore();
      continue;
    }
    ctx.fillStyle = (c.isSel || c.isHov ? theme.panel : theme.base) + "f5";
    ctx.strokeStyle = (c.isHov && tool === "erase") ? "#ec8068" : (c.isSel || c.inPath ? theme.accent : (c.isHidden ? "#a98b97" : (c.isHov ? c.color : theme.muted+"94")));
    ctx.lineWidth = c.isSel || (c.isHov && tool === "erase") ? 1.6 : 1.0;
    if (c.isHidden) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1+5); ctx.lineTo(x1+5,y1); ctx.lineTo(x2,y1);
    ctx.lineTo(x2,y2-5); ctx.lineTo(x2-5,y2); ctx.lineTo(x1,y2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Марка контролирующей фракции.
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(x1+9,y1+5);ctx.lineTo(x1+12,y1+11.5);
    ctx.lineTo(x1+9,y2-5);ctx.lineTo(x1+6,y1+11.5);ctx.closePath();
    ctx.fill();

    ctx.fillStyle = c.isSel || c.inPath ? theme.active : theme.bright;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(c.label, x1 + 17, y1 + c.h * 0.5 + 0.5, c.w-23);
    ctx.restore();
  }
  if (!hasInteractive) _dioOvCache.set(canvas, { data, stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes });
  return hitBoxes;
}

/** 3D + 2D хит-тест Уровня 2: сначала попадание в метку, затем ближайший к камере 3D-шпиль. */
export function hitTestDiorama(sx, sy, cam, data, labelBoxes = [], visibleStrata = null) {
  for (let i = 0; i < labelBoxes.length; i++) {
    const b = labelBoxes[i];
    if (sx >= b.x1 && sx <= b.x2 && sy >= b.y1 && sy <= b.y2) return b.id;
  }
  if (!cam || !data?.nodes?.length) return null;
  if(data.workshop) return pickWorkshop(cam,data,sx,sy)||null;
  const pr = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
  let bestId = null, bestDepth = Infinity;
  for (const n of data.nodes) {
    if (visibleStrata && !visibleStrata.has(n.stratum)) continue;
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const bounds=data.id==="commorragh" && !cam.plan && cityBounds(n);
    if(bounds) {
      const a=cam.projectWorld(n.x,bounds.top,n.z), b=cam.projectWorld(n.x,bounds.low,n.z);
      if(a.depth<=0||b.depth<=0)continue;
      const t=Math.max(0,Math.min(1,(sy-a.y)/(b.y-a.y||1)));
      const r=Math.max(13,bounds.radius*(a.scale+(b.scale-a.scale)*t)*(.55+.4*Math.sin(t*Math.PI)));
      const depth=a.depth+(b.depth-a.depth)*t;
      if(Math.hypot(sx-(a.x+t*(b.x-a.x)),sy-(a.y+t*(b.y-a.y)))<=r && depth<bestDepth){
        bestId=n.id;bestDepth=depth;
      }
      continue;
    }
    const cy = n.y + (n.inverted ? -meta.height * 0.32 : meta.height * 0.34) * sc;
    cam.projectWorld(n.x, cy, n.z, pr);
    if (!pr.visible) continue;
    const rPx = cam.plan ? Math.max(14, Math.min(20, Math.sqrt(pr.scale) * 4 * sc)) :
      Math.max(16, Math.min(64, Math.max(meta.footprint, meta.height * 0.42) * sc * pr.scale));
    if (Math.hypot(sx - pr.x, sy - pr.y) <= rPx && pr.depth < bestDepth) {
      bestDepth = pr.depth;
      bestId = n.id;
    }
  }
  return bestId;
}
