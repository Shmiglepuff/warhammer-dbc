// module/apps/sector/webway/webway-overlay2d.mjs
// Чёткий 2D-оверлей в нативном DPR поверх 3D WebGL2 Паутины (аналог map-overlay2d.mjs):
// 3D-проецируемые подписи с де-коллизией, рамки выбора, бейджи Материума/Кармана,
// превью рисования коридоров/зон и точный 3D экранный хит-тест.

import { WEBWAY_ZONE_KINDS } from "./webway-catalog.mjs";
import { pointInWebwayZone } from "./webway-model.mjs";
import { nodeWorldY, nodeWorldScale, zoneWorldY } from "./webway-meshes-gl.mjs";
import { corridor3DPoint, corridorArchHeight } from "./webway-webgl.mjs";
import { getWebwayInsetSafeZones, renderWebwayCutawayInsets } from "./webway-insets2d.mjs";

function segDist2D(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const wx = px - x1, wy = py - y1;
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / l2));
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

const _hitScrA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _hitScrB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _ovCache = new WeakMap();
const _twCache = new Map();

function measureCached(ctx, font, text) {
  const key = `${font}|${text}`;
  let w = _twCache.get(key);
  if (w !== undefined) return w;
  ctx.font = font;
  w = ctx.measureText(text).width;
  if (_twCache.size > 600) _twCache.clear();
  _twCache.set(key, w);
  return w;
}

/** Высококонтрастная светящаяся палитра подписей зон на эльдарских картушах. */
const ZONE_PILL_COLORS = Object.freeze({
  stable:         { text: "#f7e4a6", border: "rgba(232, 190, 96, 0.72)", gem: "#f5d478" },
  breached:       { text: "#ff9eb6", border: "rgba(226, 78, 114, 0.78)", gem: "#ff5c84" },
  warpTear:       { text: "#e6b0ff", border: "rgba(188, 108, 240, 0.78)", gem: "#d076ff" },
  webwayNebula:   { text: "#96f4fa", border: "rgba(88, 210, 224, 0.74)", gem: "#56e4ee" },
  labyrinthField: { text: "#ffda82", border: "rgba(232, 172, 68, 0.74)", gem: "#f2ba4c" },
  necronNull:     { text: "#84f4c0", border: "rgba(58, 204, 142, 0.74)", gem: "#38e89a" }
});

/** Цвет камня душ на картуше узла (с учётом стабильности и типа монумента). */
function nodeGemColor(n) {
  if (n.stability === "breached" || n.kind === "warpRift") return "#ff5e86";
  if (n.stability === "sealed") return "#e89444";
  if (n.kind === "dolmenGate" || n.owner === "necrons") return "#3ce69c";
  if (n.owner === "drukhari") return "#c86cff";
  if (n.kind === "terminal" || n.kind === "webwayGate" || n.owner === "aeldari") return "#5ce6f2";
  if (n.kind === "pocket") return "#b890ff";
  if (n.kind === "deadEnd") return "#e0725c";
  return "#f5d276";
}

/**
 * Отрисовать изящный заострённый эльдарский картуш Призрачной Кости
 * с косыми копьевидными концами, градиентом античной бронзы и боковыми гранями-камнями душ.
 */
function drawAeldariCartouche(ctx, cx, cy, w, h, {
  fillTop = "rgba(32, 23, 12, 0.88)",
  fillBot = "rgba(16, 11, 6, 0.92)",
  stroke = "rgba(224, 182, 92, 0.72)",
  gemColor = "#f5d276",
  isSel = false,
  isZone = false
} = {}) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const tip = Math.min(9.5, hh * (isZone ? 0.92 : 0.78));

  const tracePath = (inset = 0) => {
    const ihw = Math.max(2, hw - inset);
    const ihh = Math.max(2, hh - inset);
    const itip = Math.max(1.5, tip - inset * 0.75);
    ctx.beginPath();
    ctx.moveTo(cx - ihw - itip, cy);
    ctx.lineTo(cx - ihw, cy - ihh);
    ctx.lineTo(cx + ihw, cy - ihh);
    ctx.lineTo(cx + ihw + itip, cy);
    ctx.lineTo(cx + ihw, cy + ihh);
    ctx.lineTo(cx - ihw, cy + ihh);
    ctx.closePath();
  };

  // Мягкая тень-подложка под картушем для объёма над золотым эфиром
  ctx.save();
  ctx.fillStyle = "rgba(8, 5, 2, 0.42)";
  ctx.beginPath();
  ctx.moveTo(cx - hw - tip, cy + 2);
  ctx.lineTo(cx - hw, cy - hh + 2);
  ctx.lineTo(cx + hw, cy - hh + 2);
  ctx.lineTo(cx + hw + tip, cy + 2);
  ctx.lineTo(cx + hw, cy + hh + 2);
  ctx.lineTo(cx - hw, cy + hh + 2);
  ctx.closePath();
  ctx.fill();

  const grad = ctx.createLinearGradient(cx, cy - hh, cx, cy + hh);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBot);
  tracePath(0);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = isSel ? 1.55 : 1.0;
  ctx.stroke();

  // Тонкий внутренний золотой кант (филигрань Призрачной Кости)
  tracePath(2.0);
  ctx.strokeStyle = isSel ? "rgba(255, 240, 190, 0.42)" : "rgba(226, 186, 98, 0.22)";
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // Ромбовидные камни душ на боковых остриях (у зон — с обеих сторон, у узлов — светящийся камень слева + остриё справа)
  const drawDiamond = (dx, dy, r, col) => {
    ctx.beginPath();
    ctx.moveTo(dx, dy - r);
    ctx.lineTo(dx + r * 0.82, dy);
    ctx.lineTo(dx, dy + r);
    ctx.lineTo(dx - r * 0.82, dy);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };
  const dr = isZone ? 2.8 : 2.5;
  drawDiamond(cx - hw - tip * 0.15, cy, dr, gemColor);
  if (isZone || isSel) {
    drawDiamond(cx + hw + tip * 0.15, cy, dr, gemColor);
  } else {
    drawDiamond(cx + hw + tip * 0.15, cy, 1.8, "rgba(232, 194, 108, 0.65)");
  }
  ctx.restore();
}

/** Точный 3D хит-тест в экранных пикселях: Плашка подписи узла → 3D Узел → 3D-арка Коридора → Зона. */
export function hitTestWebway3D(sx, sy, cam, W, view, labelBoxes = null) {
  if (!cam || !W || !view) return null;
  const cw = W.width || 2400, ch = W.height || 1500;
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));

  // 0. Точное попадание в картуш-подпись узла (чтобы клик и 2×клик по названию узла срабатывали безотказно!)
  if (Array.isArray(labelBoxes) && labelBoxes.length) {
    for (let i = labelBoxes.length - 1; i >= 0; i--) {
      const b = labelBoxes[i];
      if (sx >= b.x1 && sx <= b.x2 && sy >= b.y1 && sy <= b.y2) {
        const item = byId.get(b.id);
        if (item) return { kind: "node", id: item.id, item };
      }
    }
  }

  // 1. Узлы — выбираем ближайший к камере в пределах экранного радиуса монумента
  let bestNode = null;
  let bestNodeDepth = Infinity;
  for (let i = 0; i < view.nodes.length; i++) {
    const n = view.nodes[i];
    const wy = nodeWorldY(n, W);
    const sc = nodeWorldScale(n);
    cam.projectAtlas(n.x, n.y, wy + sc * 0.45, _hitScrA);
    if (!_hitScrA.visible) continue;
    const screenR = Math.max(18, Math.min(52, sc * _hitScrA.scale * 1.24));
    if (Math.hypot(sx - _hitScrA.x, sy - _hitScrA.y) <= screenR && _hitScrA.depth < bestNodeDepth) {
      bestNode = n;
      bestNodeDepth = _hitScrA.depth;
    }
  }
  if (bestNode) return { kind: "node", id: bestNode.id, item: bestNode };

  // 2. 3D-коридоры — проекция 12 сегментов 3D-кривой Безье в экранные пиксели (без аллокаций)
  let bestEdge = null;
  let bestEdgeDist = 11;
  const STEPS = 12;
  for (let ei = 0; ei < view.edges.length; ei++) {
    const e = view.edges[ei];
    const nA = byId.get(e.a), nB = byId.get(e.b);
    if (!nA || !nB) continue;
    const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
    const archH = corridorArchHeight(e, distLen);
    let hasPrev = false;
    for (let s = 0; s <= STEPS; s++) {
      const p3 = corridor3DPoint(nA, nB, e.bend, archH, s / STEPS, cw, ch);
      const cur = (s & 1) ? _hitScrB : _hitScrA;
      const prev = (s & 1) ? _hitScrA : _hitScrB;
      cam.projectWorld(p3[0], p3[1], p3[2], cur);
      if (hasPrev && prev.visible && cur.visible) {
        const d = segDist2D(sx, sy, prev.x, prev.y, cur.x, cur.y);
        if (d < bestEdgeDist) { bestEdgeDist = d; bestEdge = e; }
      }
      hasPrev = true;
    }
  }
  if (bestEdge) return { kind: "edge", id: bestEdge.id, item: bestEdge };

  // 3. Объёмные 3D-зоны — пересечение луча камеры с реальной 3D-высотой каждой зоны
  for (let i = view.zones.length - 1; i >= 0; i--) {
    const z = view.zones[i];
    const zWy = zoneWorldY(z, view.nodes, W);
    const [ax, ay] = cam.screenToAtlas(sx, sy, zWy);
    if (pointInWebwayZone(ax, ay, z)) return { kind: "zone", id: z.id, item: z };
  }
  return null;
}

function rectsOverlap(a, b) {
  return !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
}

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
  if (!resized && !state.forceOverlay && !state.draftZone && !(state.corridorFrom && state.cursor) && state.ovKey) {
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
    _ovCache.set(canvas, {
      ovKey: state.ovKey, pw, ph,
      tx: cam.tx, ty: cam.ty || 0, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch
    });
  } else if (state.ovKey) {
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
  const pathNodes = state.pathNodeSet || (state.pathResult?.nodeIds?.length ? new Set(state.pathResult.nodeIds) : null);
  const intelNodes = state.intelHighlight?.nodeIds || null;

  // Защитные зоны UI (легенда, подсказка, панель камеры и левая/правая круговые врезки-сечения)
  const uiSafeZones = [
    { x1: 0, y1: 0, x2: Math.min(cssW, 470), y2: 42 },
    { x1: 0, y1: Math.max(0, cssH - 46), x2: Math.min(cssW, 470), y2: cssH },
    { x1: Math.max(0, cssW - 360), y1: Math.max(0, cssH - 46), x2: cssW, y2: cssH },
    ...getWebwayInsetSafeZones(cssW, cssH)
  ];

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // ── 1. Превью рисования новой зоны (3D-проецируемый эллипс на y = 0) ──
  if (state.draftZone) {
    const dz = state.draftZone;
    const def = WEBWAY_ZONE_KINDS[dz.kind] || WEBWAY_ZONE_KINDS.breached;
    ctx.save();
    ctx.strokeStyle = def.stroke;
    ctx.fillStyle = def.fill;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    const N = 36;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const pr = cam.projectAtlas(dz.x + Math.cos(a) * dz.rx, dz.y + Math.sin(a) * dz.ry, 1);
      if (i === 0) ctx.moveTo(pr.x, pr.y);
      else ctx.lineTo(pr.x, pr.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ── 2. Превью рисования нового коридора (от 3D-узла к 3D-курсору) ──
  if (state.corridorFrom && state.cursor) {
    const fromNode = view.nodes.find(n => n.id === state.corridorFrom);
    if (fromNode) {
      const p0 = cam.projectAtlas(fromNode.x, fromNode.y, nodeWorldY(fromNode, W) + 8);
      const p1 = cam.projectAtlas(state.cursor.x, state.cursor.y, nodeWorldY(fromNode, W));
      if (p0.visible && p1.visible) {
        ctx.save();
        ctx.strokeStyle = "#54dce6";
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ── 3. Проекции всех узлов, кольца выбора и бейджи M/★/? ──
  const projected = [];
  for (const n of view.nodes) {
    const wy = nodeWorldY(n, W);
    const sc = nodeWorldScale(n);
    const pr = cam.projectAtlas(n.x, n.y, wy + sc * 0.48);
    if (!pr.visible) continue;
    const isSel = sel?.kind === "node" && sel.id === n.id;
    const isHov = hover?.kind === "node" && hover.id === n.id;
    const isFrom = state.corridorFrom === n.id;
    const inPath = Boolean(pathNodes?.has(n.id));
    const inIntel = Boolean(intelNodes?.has(n.id));
    const screenR = Math.max(11, Math.min(44, sc * pr.scale * 1.08));
    const priority = (isSel ? 1000 : 0) + (isHov ? 800 : 0) + (inPath ? 500 : 0)
      + (n.kind === "nexus" ? 300 : n.kind === "city" || n.kind === "special" ? 220 : n.kind === "pocket" || n.kind === "webwayGate" ? 160 : n.kind === "junction" ? 10 : 80);
    projected.push({ n, pr, screenR, isSel, isHov, isFrom, inPath, inIntel, priority });
  }

  // 3D-рамки выбора/маршрута/разведки + бейджи M/★/?
  for (const it of projected) {
    const { n, pr, screenR, isSel, isHov, isFrom, inPath, inIntel } = it;

    // Кольцо выделения / наведения / маршрута / разведки
    if (isSel || isHov || isFrom || inPath || inIntel) {
      ctx.save();
      const ringCol = isFrom ? "#5ce0ec" : inPath ? "#6ce4f0" : inIntel ? "#52d8e4" : "#f7dc92";
      const rr = screenR + (isSel ? 7 : 5);
      // Тонкий тёмный контрастный контур под светящимся золотым/бирюзовым кольцом
      ctx.strokeStyle = "rgba(22, 15, 7, 0.78)";
      ctx.lineWidth = (isSel || isFrom ? 2.6 : 1.9) + 2.2;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, rr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ringCol;
      ctx.lineWidth = isSel || isFrom ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, rr, 0, Math.PI * 2);
      ctx.stroke();

      // Эльдарские уголки-прицелы на выбранном узле
      if (isSel) {
        const b = rr + 5;
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI * 0.5 + Math.PI * 0.25;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, b, a - 0.18, a + 0.18);
          ctx.stroke();
        }
      }
      ctx.restore();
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
  projected.sort((a, b) => (b.priority - a.priority) || (a.pr.depth - b.pr.depth));
  const isFarOut = cam.dist > 2650;
  const isOverview = cam.dist > 1950 && !isFarOut;
  const isMidZoom = cam.dist > 1250 && !isFarOut && !isOverview;
  const maxAmbientLabels = isFarOut ? 5 : (isOverview ? 7 : (isMidZoom ? 14 : 60));
  let ambientLabelsPlaced = 0;
  const nodeLabelOps = [];

  for (const it of projected) {
    const { n, pr, screenR, isSel, isHov, inPath } = it;
    if (n._maskedDeadEnd) continue;
    if (!showLabels && !isHov) continue;
    const pinned = isSel || isHov || inPath;
    if (!pinned) {
      if (n.kind === "junction" && cam.dist > 1050) continue;
      if (isFarOut && !["nexus", "city"].includes(n.kind)) continue;
      if (isOverview && !["nexus", "city", "special", "pocket"].includes(n.kind)) continue;
      if (ambientLabelsPlaced >= maxAmbientLabels) continue;
    }
    if (pr.x < -30 || pr.x > cssW + 30 || pr.y < -20 || pr.y > cssH + 20) continue;

    const label = n.name;
    if (!label) continue;
    const fs = isSel || isHov ? 11.5 : (n.kind === "nexus" || n.kind === "city" ? 11 : 10);
    const fontStr = `600 ${fs}px "WH Philosopher", "Segoe UI", sans-serif`;
    const tw = measureCached(ctx, fontStr, label);
    const padX = 7.5, padY = 2.5;
    const w = tw + padX * 2;
    const h = fs + padY * 2;
    const tip = Math.min(7.5, h * 0.34);
    const totalW = w + tip * 2;
    const lx = Math.max(totalW * 0.5 + 8, Math.min(cssW - totalW * 0.5 - 8, pr.x));
    const hasSub = (cam.dist < 1350 || isSel || isHov) && Boolean(n.special?.category || (n.deadEnd && showHidden && !n.deadEndRevealed));
    const padGap = (isFarOut || isOverview) ? 10 : 3;
    const mkBox = y => ({ x1: lx - totalW * 0.5 - padGap, y1: y - h * 0.5 - padGap, x2: lx + totalW * 0.5 + padGap, y2: y + h * 0.5 + (hasSub ? 14 : padGap) });
    let ly = pr.y + screenR + h * 0.62 + 3;
    let box = mkBox(ly);
    const lyAbove = pr.y - screenR - h * 0.62 - (hasSub ? 16 : 4);
    if (isSel || isHov) {
      if (uiSafeZones.some(b => rectsOverlap(b, box)) && lyAbove > h * 0.5 + 8) {
        const altBox = mkBox(lyAbove);
        if (!uiSafeZones.some(b => rectsOverlap(b, altBox))) {
          ly = lyAbove;
          box = altBox;
        }
      }
    } else if (occupiedBoxes.some(b => rectsOverlap(b, box))) {
      const altBox = mkBox(lyAbove);
      if (lyAbove > h * 0.5 + 8 && !occupiedBoxes.some(b => rectsOverlap(b, altBox))) {
        ly = lyAbove;
        box = altBox;
      } else {
        continue;
      }
    }
    occupiedBoxes.push(box);
    if (!pinned) ambientLabelsPlaced++;
    nodeLabelOps.push({ it, label, fs, w, h, lx, ly, hasSub });
  }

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
  }

  // Подписи узлов поверх заголовков зон — резные эльдарские плашки с камнем душ
  const labelBoxes = [];
  for (const op of nodeLabelOps) {
    const { it: { n, isSel }, label, fs, w, h, lx, ly, hasSub } = op;
    const tip = Math.min(9.5, h * 0.39);
    labelBoxes.push({ id: n.id, x1: lx - w * 0.5 - tip - 2, y1: ly - h * 0.5 - 2, x2: lx + w * 0.5 + tip + 2, y2: ly + h * 0.5 + 2 });
    const hiddenToPlayers = n.gmOnly || (!n.revealed && !n.scoutedByTerminal);
    ctx.save();
    ctx.font = `700 ${fs}px "WH Philosopher", "Segoe UI", sans-serif`;
    if (showHidden && hiddenToPlayers) ctx.globalAlpha = 0.80;
    const gemCol = nodeGemColor(n);
    drawAeldariCartouche(ctx, lx, ly, w, h, {
      fillTop: isSel ? "rgba(52, 37, 17, 0.96)" : "rgba(30, 21, 11, 0.88)",
      fillBot: isSel ? "rgba(26, 18, 8, 0.98)" : "rgba(15, 10, 5, 0.92)",
      stroke: isSel ? "#f8e29c" : (n.stability === "breached" ? "rgba(232, 82, 120, 0.78)" : "rgba(224, 182, 92, 0.66)"),
      gemColor: gemCol,
      isSel,
      isZone: false
    });

    ctx.fillStyle = isSel ? "#fff8e0" : (n.stability === "breached" ? "#ffadc2" : "#f7ebd0");
    ctx.fillText(label, lx, ly + 0.5);

    if (hasSub) {
      const sub = n.deadEnd && !n.deadEndRevealed ? "ТУПИК (скрыт)" : n.special.category;
      ctx.font = `700 9.5px "WH Cormorant SC", Georgia, serif`;
      const sy = ly + h * 0.5 + 8.5;
      ctx.lineWidth = 3.0;
      ctx.strokeStyle = "rgba(14, 10, 4, 0.92)";
      ctx.strokeText(sub.toUpperCase(), lx, sy);
      ctx.fillStyle = n.deadEnd ? "#ff94b0" : "#f6da8a";
      ctx.fillText(sub.toUpperCase(), lx, sy);
    }
    ctx.restore();
  }

  // ── 5. Парящие круговые голографические врезки (сечение психокости слева + резонанс врат и слой справа) ──
  renderWebwayCutawayInsets(ctx, cssW, cssH, view, state, W);
  const cached = _ovCache.get(canvas);
  if (cached) cached.labelBoxes = labelBoxes;
  return labelBoxes;
}
