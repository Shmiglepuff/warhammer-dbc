// module/apps/sector/webway/webway-overlay2d.mjs
// Чёткий 2D-оверлей в нативном DPR поверх 3D WebGL2 Паутины (аналог map-overlay2d.mjs):
// 3D-проецируемые подписи с де-коллизией, рамки выбора, бейджи Материума/Кармана,
// превью рисования коридоров/зон и точный 3D экранный хит-тест.

import { WEBWAY_NODE_KINDS, WEBWAY_STABILITY, WEBWAY_ZONE_KINDS } from "./webway-catalog.mjs";
import { canConnectNexusLink } from "./webway-model.mjs";
import { nodeWorldY, zoneWorldY } from "./webway-meshes-gl.mjs";
import { corridor3DPoint, corridorArchHeight } from "./webway-webgl.mjs";
import { getWebwayInsetSafeZones, renderWebwayCutawayInsets } from "./webway-insets2d.mjs";
import {
  measureCached, ZONE_PILL_COLORS,
  drawAeldariCartouche, drawEditorPill, drawHiddenEyeBadge,
  rectsOverlap, hitTestWebway3D, projectMonument
} from "./overlay/overlay-widgets.mjs";

import { projectNode, drawNodeTarget, layoutLabels, paintLabels, drawHazard } from "./overlay/node-labels.mjs";

export { hitTestWebway3D };

const _ovCache = new WeakMap();

/** Отрисовать 2D HUD-оверлей поверх 3D WebGL2 Паутины (с кешированием кадра при неподвижной камере). */
export function renderWebwayOverlay2D(canvas, cam, W, view, state = {}) {
  if (!canvas || !cam || !W || !view) return;
  let cssW = state.stageW || 0;
  let cssH = state.stageH || 0;
  if (cssW < 20 || cssH < 20) {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(120, Math.round(rect.width));
    cssH = Math.max(120, Math.round(rect.height));
  }
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
  const resized = canvas.width !== pw || canvas.height !== ph;

  // Пропускаем перерисовку 2D-текста на 60 FPS-тиках, когда камера, выбор, наведение и данные не менялись!
  const hasInteractivePreview = Boolean(
    state.forceOverlay || state.draftZone || state.ghost3d || state.dragMode
    || (state.corridorFrom && (state.cursor || state.cursorSx != null))
  );
  if (!hasInteractivePreview && state.ovKey) {
    if (!resized) {
      const prev = _ovCache.get(canvas);
      if (
        prev
        && prev.ovKey === state.ovKey
        && prev.pw === pw && prev.ph === ph
        && Math.abs(prev.tx - cam.tx) < 1e-3
        && Math.abs((prev.ty || 0) - (cam.ty || 0)) < 1e-3
        && Math.abs(prev.tz - cam.tz) < 1e-3
        && Math.abs(prev.dist - cam.dist) < 1e-3
        && Math.abs(prev.yaw - cam.yaw) < 1e-4
        && Math.abs(prev.pitch - cam.pitch) < 1e-4
      ) {
        return prev.labelBoxes || [];
      }
    }
    _ovCache.set(canvas, {
      ovKey: state.ovKey, pw, ph,
      tx: cam.tx, ty: cam.ty || 0, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch
    });
  } else {
    _ovCache.delete(canvas);
  }

  if (resized) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const sel = state.sel;
  const hover = state.hover;
  const showHidden = Boolean(state.showHidden);
  const tool = state.tool || "select";
  const isDrawingTool = Boolean(tool && tool !== "select");
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  // Защитные зоны UI (легенда, подсказка, панель камеры и врезки — во время рисования врезки скрыты, чтобы не мешать!)
  const uiSafeZones = [
    { x1: 0, y1: 0, x2: cssW, y2: state.hudHeight || 46 },
    { x1: 0, y1: Math.max(0, cssH - 94), x2: cssW, y2: cssH },
    { x1: Math.max(0, cssW - 360), y1: Math.max(0, cssH - 46), x2: cssW, y2: cssH },
    ...(isDrawingTool || state.layers?.insets === false ? [] : getWebwayInsetSafeZones(cssW, cssH))
  ];

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // ── 1. Превью рисования новой зоны (по реальной 3D-высоте dz.z и с реальным поворотом dz.rot!) ──
  if (state.draftZone) {
    const dz = state.draftZone;
    const def = WEBWAY_ZONE_KINDS[dz.kind] || WEBWAY_ZONE_KINDS.breached;
    const zElev = Number(dz.z) || 0;
    const rot = Number(dz.rot ?? state.zoneRot) || 0;
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    ctx.save();
    ctx.strokeStyle = def.stroke;
    ctx.fillStyle = def.fill;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    const N = 40;
    let started = false;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const lx = Math.cos(a) * dz.rx;
      const ly = Math.sin(a) * dz.ry;
      const wx = dz.x + lx * cosR - ly * sinR;
      const wy = dz.y + lx * sinR + ly * cosR;
      const pr = cam.projectAtlas(wx, wy, zElev);
      if (!pr.visible) continue;
      if (!started) { ctx.moveTo(pr.x, pr.y); started = true; }
      else ctx.lineTo(pr.x, pr.y);
    }
    if (started) {
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    const pc = cam.projectAtlas(dz.x, dz.y, zElev);
    if (pc.visible) {
      ctx.save();
      ctx.strokeStyle = def.stroke;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pc.x - 8, pc.y); ctx.lineTo(pc.x + 8, pc.y);
      ctx.moveTo(pc.x, pc.y - 8); ctx.lineTo(pc.x, pc.y + 8);
      ctx.stroke();
      ctx.restore();
      drawEditorPill(ctx, pc.x, pc.y - 22, `${def.short} · ${Math.round(dz.rx)}×${Math.round(dz.ry)} · Y ${zElev >= 0 ? "+" : ""}${Math.round(zElev)}`, cssW, cssH, {
        border: def.stroke
      });
    }
  }

  // ── 1b. Призрачный 3D-превью постановки нового узла (+ авто-связь и отвес высоты!) ──
  if (state.ghost3d && tool === "node") {
    const g = state.ghost3d;
    const kd = WEBWAY_NODE_KINDS[state.nodeKind] || WEBWAY_NODE_KINDS.webwayGate;
    const pg = cam.projectAtlas(g.x, g.y, g.z);
    if (pg.visible) {
      // Вертикальный отвес к экватору сферы (чтобы сразу ощущать 3D-высоту узла)
      if (Math.abs(g.z) > 18) {
        const peq = cam.projectAtlas(g.x, g.y, 0);
        if (peq.visible) {
          ctx.save();
          ctx.strokeStyle = "rgba(232, 198, 114, 0.42)";
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pg.x, pg.y);
          ctx.lineTo(peq.x, peq.y);
          ctx.stroke();
          ctx.fillStyle = "rgba(232, 198, 114, 0.55)";
          ctx.beginPath();
          ctx.arc(peq.x, peq.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      // Превью линии авто-связи к ближайшему узлу
      if (g.autoLinkId) {
        const near = byId.get(g.autoLinkId);
        if (near) {
          const pn = cam.projectAtlas(near.x, near.y, nodeWorldY(near, W) + 8);
          if (pn.visible) {
            ctx.save();
            ctx.strokeStyle = "#5ce4f0";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(pn.x, pn.y);
            ctx.lineTo(pg.x, pg.y);
            ctx.stroke();
            ctx.restore();
            drawEditorPill(ctx, (pn.x + pg.x) * 0.5, (pn.y + pg.y) * 0.5 - 12, `Авто-связь ↔ ${near.name}`, cssW, cssH, {
              bg: "rgba(12, 34, 40, 0.92)",
              border: "#5ce4f0",
              fg: "#c8fbff"
            });
          }
        }
      }
      // Пульсирующий прицел постановки узла
      const col = kd.color || "#f5d276";
      const r = 15 + Math.sin((state.timeSec || 0) * 5.0) * 2.0;
      ctx.save();
      ctx.strokeStyle = "rgba(16, 11, 6, 0.80)";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pg.x - r - 6, pg.y); ctx.lineTo(pg.x - r + 4, pg.y);
      ctx.moveTo(pg.x + r - 4, pg.y); ctx.lineTo(pg.x + r + 6, pg.y);
      ctx.moveTo(pg.x, pg.y - r - 6); ctx.lineTo(pg.x, pg.y - r + 4);
      ctx.moveTo(pg.x, pg.y + r - 4); ctx.lineTo(pg.x, pg.y + r + 6);
      ctx.stroke();
      ctx.restore();

      const yTag = Math.abs(g.z) > 4 ? ` · Y ${g.z > 0 ? "+" : ""}${Math.round(g.z)}` : "";
      drawEditorPill(ctx, pg.x, pg.y + r + 18, `+ ${kd.label}${yTag}`, cssW, cssH, { border: col });
    }
  }

  // ── 2. Превью рисования нового коридора (точное прилипание к целевому узлу ИЛИ прямо к экранному курсору!) ──
  if (state.corridorFrom) {
    const fromNode = byId.get(state.corridorFrom);
    if (fromNode) {
      const p0 = cam.projectAtlas(fromNode.x, fromNode.y, nodeWorldY(fromNode, W) + 8);
      const hoverTarget = (hover?.kind === "node" && hover.id !== fromNode.id) ? byId.get(hover.id) : null;
      let p1 = null;
      let snapped = false;
      let nexusInvalid = false;
      if (hoverTarget) {
        const pt = cam.projectAtlas(hoverTarget.x, hoverTarget.y, nodeWorldY(hoverTarget, W) + 8);
        if (pt.visible) {
          p1 = pt;
          snapped = true;
          if (state.corridorNexus && !canConnectNexusLink(fromNode, hoverTarget)) nexusInvalid = true;
        }
      }
      if (!p1 && Number.isFinite(state.cursorSx) && Number.isFinite(state.cursorSy)) {
        p1 = { x: state.cursorSx, y: state.cursorSy, visible: true };
      } else if (!p1 && state.cursor) {
        p1 = cam.projectAtlas(state.cursor.x, state.cursor.y, nodeWorldY(fromNode, W));
      }
      if (p0.visible && p1?.visible) {
        const lineCol = nexusInvalid ? "#ff5c84" : (snapped ? "#6ef0c4" : "#54dce6");
        ctx.save();
        ctx.strokeStyle = "rgba(14, 10, 5, 0.72)";
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        ctx.strokeStyle = lineCol;
        ctx.lineWidth = snapped ? 3.2 : 2.6;
        ctx.setLineDash(snapped && !nexusInvalid ? [] : [8, 6]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Маяк-кольцо на конце линии
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, snapped ? 20 : 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (snapped && hoverTarget) {
          const msg = nexusInvalid
            ? "Нексус-линия: только Нексус ↔ Врата Паутины"
            : `Соединить → ${hoverTarget.name}`;
          drawEditorPill(ctx, p1.x, p1.y - 30, msg, cssW, cssH, {
            bg: nexusInvalid ? "rgba(62, 14, 26, 0.96)" : "rgba(12, 38, 36, 0.94)",
            border: lineCol,
            fg: nexusInvalid ? "#ffd0dc" : "#d4fff0"
          });
        }
      }
    }
  }

  // ── 2b. Подсветка наведённого коридора для инструментов Ластик / Стабильность / Туман ──
  if (hover?.kind === "edge" && ["erase", "stability", "fog"].includes(tool)) {
    const he = view.edges.find(e => e.id === hover.id);
    const nA = he ? byId.get(he.a) : null;
    const nB = he ? byId.get(he.b) : null;
    if (he && nA && nB) {
      const cw = W.width || 2400, ch = W.height || 1500;
      const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
      const archH = corridorArchHeight(he, distLen);
      const col = tool === "erase"
        ? "#ff5c84"
        : tool === "fog"
          ? "#a8bcff"
          : (WEBWAY_STABILITY[state.stability]?.color || "#f5d276");
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 4.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      let started = false;
      let midScr = null;
      const STEPS = 14;
      for (let s = 0; s <= STEPS; s++) {
        const p3 = corridor3DPoint(nA, nB, he.bend, archH, s / STEPS, cw, ch);
        const pr = cam.projectWorld(p3[0], p3[1], p3[2]);
        if (!pr.visible) continue;
        if (s === 7) midScr = pr;
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; }
        else ctx.lineTo(pr.x, pr.y);
      }
      if (started) ctx.stroke();
      ctx.restore();
      if (midScr) {
        const lbl = tool === "erase"
          ? "Удалить коридор"
          : tool === "fog"
            ? ((he.gmOnly || !he.revealed) ? "Открыть коридор игрокам" : "Скрыть коридор под туманом")
            : `→ ${WEBWAY_STABILITY[state.stability]?.label || ""}`;
        drawEditorPill(ctx, midScr.x, midScr.y - 16, lbl, cssW, cssH, {
          bg: tool === "erase" ? "rgba(62, 14, 26, 0.95)" : "rgba(18, 13, 8, 0.94)",
          border: col
        });
      }
    }
  }

  // Цвет активного маршрута перекрывает материал трубы. Разрыв или
  // печать обозначаются знаком в точке реальной 3D-дуги.
  const pathEdges = state.pathEdgeSet || new Set(state.pathResult?.edgeIds || []);
  for (const edge of view.edges) {
    if (edge.stability !== "breached" && edge.stability !== "sealed") continue;
    const onPath = pathEdges.has(edge.id), selected = sel?.kind === "edge" && sel.id === edge.id;
    if (!selected && !onPath) {
      if (pathEdges.size || cam.dist > 2100) continue;
      if (edge.stability === "breached" && state.layers?.breached === false) continue;
      if (edge.stability === "sealed" && !edge.isNexusLink &&
        state.layers?.[edge.widthClass === "giant" ? "arterial" : "secondary"] === false) continue;
    }
    const a = byId.get(edge.a), b = byId.get(edge.b);
    if (!a || !b) continue;
    const h = corridorArchHeight(edge, Math.hypot(a.x - b.x, a.y - b.y));
    const point = corridor3DPoint(a, b, edge.bend, h, 0.5, W.width, W.height);
    const mid = cam.projectWorld(...point);
    if (!mid.visible) continue;
    drawHazard(ctx, mid.x, mid.y, edge.stability === "sealed");
    uiSafeZones.push({ x1: mid.x - 7, y1: mid.y - 7, x2: mid.x + 7, y2: mid.y + 7 });
  }

  // ── 3. Проекции всех узлов, кольца выбора и бейджи M/★/? ──
  const projected = [];
  for (const n of view.nodes) {
    const pr = projectMonument(cam, W, n);
    if (pr.visible) projected.push(projectNode(n, pr, pr.radius, state));
  }

  for (const it of projected) {
    const { n, pr, screenR, isSel, isHov, inPath, hidden: hiddenToPlayers } = it;
    const isDraggedNode = state.dragMode === "node" && state.dragTargetId === n.id;
    drawNodeTarget(ctx, it, state);

    // При перетаскивании узла в 3D — отвес к экватору и плашка с живыми координатами/высотой!
    if (isDraggedNode) {
      const wy = nodeWorldY(n, W);
      const peq = cam.projectAtlas(n.x, n.y, 0);
      if (Math.abs(wy) > 12 && peq.visible) {
        ctx.save();
        ctx.strokeStyle = "rgba(92, 224, 236, 0.65)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y);
        ctx.lineTo(peq.x, peq.y);
        ctx.stroke();
        ctx.restore();
      }
      drawEditorPill(ctx, pr.x, pr.y - screenR - 22, `Высота Y: ${wy >= 0 ? "+" : ""}${Math.round(wy)} · Alt+тянуть — ярус`, cssW, cssH, {
        bg: "rgba(12, 34, 40, 0.94)",
        border: "#5ce4f0",
        fg: "#d0fcff"
      });
    } else if (isHov && ["erase", "fog", "stability"].includes(tool)) {
      const pillText = tool === "erase"
        ? `Удалить «${n.name}»`
        : tool === "fog"
          ? (n.deadEnd && n.revealed && !n.deadEndRevealed
              ? "Раскрыть тупик игрокам"
              : (hiddenToPlayers ? `Открыть «${n.name}» игрокам` : `Скрыть «${n.name}» под туманом`))
          : `→ ${WEBWAY_STABILITY[state.stability]?.label || ""}`;
      const pillBorder = tool === "erase"
        ? "#ff5c84"
        : tool === "fog"
          ? "#a8bcff"
          : (WEBWAY_STABILITY[state.stability]?.color || "#f5d276");
      drawEditorPill(ctx, pr.x, pr.y - screenR - 22, pillText, cssW, cssH, {
        bg: tool === "erase" ? "rgba(62, 14, 26, 0.96)" : "rgba(18, 13, 8, 0.94)",
        border: pillBorder
      });
    }

    // Маскированный тупик / неразведанный конец для игрока — чёткий золотой медальон «?»
    if (n._maskedDeadEnd) {
      const mr = Math.max(9.5, Math.min(13, screenR * 0.72));
      ctx.save();
      ctx.fillStyle = "rgba(255, 250, 236, 0.94)";
      ctx.strokeStyle = "#8f600e";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3a2508";
      ctx.font = `700 ${Math.round(mr * 1.18)}px "WH Philosopher", sans-serif`;
      ctx.fillText("?", pr.x, pr.y + 0.5);
      ctx.restore();
    }

    // Бейдж Материума (M) и Карманного измерения (★) — скрываем при отключённых подписях и на общем плане сферы
    const showLabels = state.layers?.labels !== false;
    const showBadge = isHov || (showLabels && (isSel || inPath || cam.dist < 2250));
    if (showBadge && !n._maskedDeadEnd && (n.linkedSystemId || n.linkedWorldId)) {
      const bx = pr.x + screenR * 0.86, by = pr.y - screenR * 0.72;
      ctx.fillStyle = "#2b2010";
      ctx.strokeStyle = "#f4dca0";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f7e6b8";
      ctx.font = `700 9px "WH Philosopher", sans-serif`;
      ctx.fillText("M", bx, by + 0.5);
    } else if (showBadge && !n._maskedDeadEnd && n.pocketSystemId) {
      const bx = pr.x + screenR * 0.86, by = pr.y - screenR * 0.72;
      ctx.fillStyle = "#4d2f96";
      ctx.strokeStyle = "#e6d8ff";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 9px sans-serif`;
      ctx.fillText("★", bx, by + 0.5);
    }
  }

  // ── 4. Прогрессивный зум-LOD подписей + тумблер скрытия подписей (L / кнопка «Подписи») ──
  const showLabels = state.layers?.labels !== false;
  const occupiedBoxes = [...uiSafeZones];
  const nodeLabelOps = layoutLabels(ctx, projected, cssW, cssH, state, occupiedBoxes, cam.dist < 1700);

  // Заголовки 3D-зон появляются при приближении или выборе (и полностью скрыты при отключённых подписях)
  for (const z of (view.zones || [])) {
    const isSel = sel?.kind === "zone" && sel.id === z.id;
    const isHovZ = hover?.kind === "zone" && hover.id === z.id;
    if (!showLabels && !isHovZ) continue;
    if (!isSel && !isHovZ && cam.dist > 1950) continue;
    const def = WEBWAY_ZONE_KINDS[z.kind] || WEBWAY_ZONE_KINDS.breached;
    const zWy = zoneWorldY(z, view.nodes, W);
    const pr = cam.projectAtlas(z.x, z.y - (z.ry || 150) * 0.72, zWy + 12);
    if (!pr.visible || pr.x < -40 || pr.x > cssW + 40 || pr.y < -20 || pr.y > cssH + 20) continue;
    const fs = Math.max(9.0, Math.min(11.5, 11.5 * Math.min(1.12, pr.scale * 1.75)));
    const zFont = `700 ${fs.toFixed(1)}px "WH Cormorant SC", Georgia, serif`;
    const txt = (z.name || def.label).toUpperCase();
    const tw = measureCached(ctx, zFont, txt);
    ctx.font = zFont;
    const bw = tw + 14, bh = fs * 1.22 + 4;
    const tip = Math.min(7.5, bh * 0.40);
    const totalBw = bw + tip * 2;
    const zx = Math.max(totalBw * 0.5 + 8, Math.min(cssW - totalBw * 0.5 - 8, pr.x));
    const offsets = [0, -(bh + 6), bh + 6, -(bh + 6) * 2, (bh + 6) * 2];
    let zy = pr.y;
    let placed = false;
    for (const dy of offsets) {
      const cy = pr.y + dy;
      if (cy < bh * 0.5 + 6 || cy > cssH - bh * 0.5 - 6) continue;
      const cand = { x1: zx - totalBw * 0.5 - 3, y1: cy - bh * 0.5 - 3, x2: zx + totalBw * 0.5 + 3, y2: cy + bh * 0.5 + 3 };
      if (!occupiedBoxes.some(b => rectsOverlap(b, cand))) {
        occupiedBoxes.push(cand);
        zy = cy;
        placed = true;
        break;
      }
    }
    if (!placed && !isSel) continue;
    const zCol = ZONE_PILL_COLORS[z.kind] || ZONE_PILL_COLORS.breached;
    drawAeldariCartouche(ctx, zx, zy, bw, bh, {
      fillTop: isSel ? "rgba(44, 31, 14, 0.94)" : "rgba(24, 17, 9, 0.80)",
      fillBot: isSel ? "rgba(22, 15, 7, 0.96)" : "rgba(12, 8, 4, 0.86)",
      stroke: isSel ? "#fff2c6" : zCol.border,
      gemColor: isSel ? "#fff6dc" : zCol.gem,
      isSel,
      isZone: true
    });
    ctx.fillStyle = isSel ? "#fff8e2" : zCol.text;
    ctx.fillText(txt, zx, zy + 0.5);
    const zHidden = showHidden && (z.gmOnly || !z.revealed);
    if (zHidden) {
      drawHiddenEyeBadge(ctx, zx + totalBw * 0.5 + 8, zy, 6.5);
    }
    if (isHovZ && (tool === "erase" || tool === "fog")) {
      const zMsg = tool === "erase"
        ? `Удалить зону «${z.name || def.label}»`
        : (zHidden ? "Открыть зону игрокам" : "Скрыть зону под туманом");
      drawEditorPill(ctx, zx, zy - bh - 10, zMsg, cssW, cssH, {
        bg: tool === "erase" ? "rgba(62, 14, 26, 0.96)" : "rgba(18, 13, 8, 0.94)",
        border: tool === "erase" ? "#ff5c84" : "#a8bcff"
      });
    }
  }

  // Подписи узлов поверх заголовков зон — резные эльдарские плашки с камнем душ
  const labelBoxes = paintLabels(ctx, nodeLabelOps);

  // ── 5. Парящие круговые голографические врезки (скрываются при активных инструментах рисования, чтобы не загораживать карту) ──
  if (!isDrawingTool && state.layers?.insets !== false) renderWebwayCutawayInsets(ctx, cssW, cssH, view, state, W);
  const cached = _ovCache.get(canvas);
  if (cached) cached.labelBoxes = labelBoxes;
  return labelBoxes;
}
