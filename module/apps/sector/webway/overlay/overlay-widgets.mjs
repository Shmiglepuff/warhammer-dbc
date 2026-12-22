// module/apps/sector/webway/overlay/overlay-widgets.mjs
// Примитивы 2D-оверлея поверх 3D Паутины: эльдарские картуши, подсказки редактора,
// значок «скрыто», кеш измерений текста и точный 3D экранный хит-тест.

import { pointInWebwayZone } from "../webway-model.mjs";
import { nodeWorldY, nodeWorldScale, zoneWorldY } from "../webway-meshes-gl.mjs";
import { corridor3DPoint, corridorArchHeight } from "../webway-webgl.mjs";

export function segDist2D(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const wx = px - x1, wy = py - y1;
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / l2));
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

const _hitScrA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _hitScrB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _twCache = new Map();

export function measureCached(ctx, font, text) {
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
export const ZONE_PILL_COLORS = Object.freeze({
  stable:         { text: "#f7e4a6", border: "rgba(232, 190, 96, 0.72)", gem: "#f5d478" },
  breached:       { text: "#ff9eb6", border: "rgba(226, 78, 114, 0.78)", gem: "#ff5c84" },
  warpTear:       { text: "#e6b0ff", border: "rgba(188, 108, 240, 0.78)", gem: "#d076ff" },
  webwayNebula:   { text: "#96f4fa", border: "rgba(88, 210, 224, 0.74)", gem: "#56e4ee" },
  labyrinthField: { text: "#ffda82", border: "rgba(232, 172, 68, 0.74)", gem: "#f2ba4c" },
  necronNull:     { text: "#84f4c0", border: "rgba(58, 204, 142, 0.74)", gem: "#38e89a" }
});

/** Цвет камня душ на картуше узла (с учётом стабильности и типа монумента). */
export function nodeGemColor(n) {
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
export function drawAeldariCartouche(ctx, cx, cy, w, h, {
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

  // Ромбовидные камни душ на боковых остриях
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

/** Контрастная подсказка-плашка рядом с курсором/объектом в редакторе (зажата в границах холста). */
export function drawEditorPill(ctx, x, y, text, cssW, cssH, {
  bg = "rgba(18, 13, 8, 0.94)",
  border = "rgba(232, 192, 98, 0.85)",
  fg = "#fff3d0"
} = {}) {
  if (!text) return;
  ctx.save();
  const fontStr = '700 11px "WH Philosopher", "Segoe UI", sans-serif';
  ctx.font = fontStr;
  const tw = measureCached(ctx, fontStr, text);
  const w = tw + 16;
  const h = 22;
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

/** Значок перечёркнутого глаза для скрытых от игроков объектов (режим ГМа). */
export function drawHiddenEyeBadge(ctx, cx, cy, r = 7.5) {
  ctx.save();
  ctx.fillStyle = "rgba(26, 20, 44, 0.94)";
  ctx.strokeStyle = "#a8bcff";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#dce6ff";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.quadraticCurveTo(cx, cy - r * 0.52, cx + r * 0.55, cy);
  ctx.quadraticCurveTo(cx, cy + r * 0.52, cx - r * 0.55, cy);
  ctx.stroke();
  ctx.strokeStyle = "#ff7c9c";
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.52, cy + r * 0.52);
  ctx.lineTo(cx + r * 0.52, cy - r * 0.52);
  ctx.stroke();
  ctx.restore();
}

export function rectsOverlap(a, b) {
  return !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
}

/** Центр и радиус общего экранного контура для подписи и попадания
 * мышью. Высокую арку рассматриваем целиком, включая верхний шпиль. */
export function projectMonument(cam, W, node, out) {
  const scale = nodeWorldScale(node);
  const gate = node.kind === "webwayGate";
  const wy = nodeWorldY(node, W);
  const pr = cam.projectAtlas(node.x, node.y, wy + scale * (gate ? 1.50 : 0.48), out);
  if (pr.visible) {
    const radius = scale * pr.scale * (gate ? 2.10 : 1.17);
    pr.radius = Math.max(9, Math.min(gate ? 210 : 98, radius));
  }
  return pr;
}

/** Точный 3D хит-тест в экранных пикселях: Плашка подписи узла → 3D Узел → 3D-арка Коридора → Зона. */
export function hitTestWebway3D(sx, sy, cam, W, view, labelBoxes = null, layers = null) {
  if (!cam || !W || !view) return null;
  const cw = W.width || 2400, ch = W.height || 1500;
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  const showArt = layers ? layers.arterial !== false : true;
  const showSec = layers ? layers.secondary !== false : true;
  const showBrk = layers ? layers.breached !== false : true;

  // 0. Точное попадание в картуш-подпись узла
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
    projectMonument(cam, W, n, _hitScrA);
    if (!_hitScrA.visible) continue;
    const screenR = Math.max(14, _hitScrA.radius);
    if (Math.hypot(sx - _hitScrA.x, sy - _hitScrA.y) <= screenR && _hitScrA.depth < bestNodeDepth) {
      bestNode = n;
      bestNodeDepth = _hitScrA.depth;
    }
  }
  if (bestNode) return { kind: "node", id: bestNode.id, item: bestNode };

  // 2. 3D-коридоры — проекция 12 сегментов 3D-кривой Безье в экранные пиксели (с учётом включённых слоёв)
  let bestEdge = null;
  let bestEdgeDist = 15;
  const STEPS = 12;
  for (let ei = 0; ei < view.edges.length; ei++) {
    const e = view.edges[ei];
    if (e.stability === "breached" && !showBrk) continue;
    if (!e.isNexusLink && e.stability !== "breached") {
      if (e.widthClass === "giant" && !showArt) continue;
      if (e.widthClass !== "giant" && !showSec) continue;
    }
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
    if (!showBrk && (z.kind === "warpTear" || z.kind === "breached")) continue;
    const zWy = zoneWorldY(z, view.nodes, W);
    const [ax, ay] = cam.screenToAtlas(sx, sy, zWy);
    if (pointInWebwayZone(ax, ay, z)) return { kind: "zone", id: z.id, item: z };
  }
  return null;
}
