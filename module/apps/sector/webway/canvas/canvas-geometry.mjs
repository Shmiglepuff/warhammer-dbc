// module/apps/sector/webway/canvas/canvas-geometry.mjs
// 2D-геометрия, проекции координат, вписывание камеры и хит-тест «Атласа Паутины».

import { WEBWAY_NODE_KINDS } from "../webway-catalog.mjs";
import { pointInWebwayZone } from "../webway-model.mjs";

/** Контрольная точка квадратичной кривой Безье для коридора между (x1,y1) и (x2,y2). */
export function edgeControlPoint(a, b, bend = 0) {
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return { cx: mx + nx * (bend || 0), cy: my + ny * (bend || 0) };
}

export function quadPoint(a, c, b, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.cx + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.cy + t * t * b.y
  };
}

/** Расстояние от точки (px,py) до квадратичной кривой Безье (выборка 14 отрезков). */
export function distToEdge(px, py, a, b, bend = 0) {
  const c = edgeControlPoint(a, b, bend);
  let best = Infinity;
  let prev = { x: a.x, y: a.y };
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const cur = quadPoint(a, c, b, i / steps);
    const vx = cur.x - prev.x, vy = cur.y - prev.y;
    const wx = px - prev.x, wy = py - prev.y;
    const l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / l2));
    const dx = px - (prev.x + vx * t);
    const dy = py - (prev.y + vy * t);
    const d = Math.hypot(dx, dy);
    if (d < best) best = d;
    prev = cur;
  }
  return best;
}

/** Перевод экранных координат холста в мировые координаты Паутины. */
export function screenToWebway(sx, sy, cam, canvasW, canvasH) {
  return {
    x: (sx - canvasW * 0.5) / cam.zoom + cam.x,
    y: (sy - canvasH * 0.5) / cam.zoom + cam.y
  };
}

export function webwayToScreen(wx, wy, cam, canvasW, canvasH) {
  return {
    x: (wx - cam.x) * cam.zoom + canvasW * 0.5,
    y: (wy - cam.y) * cam.zoom + canvasH * 0.5
  };
}

/** Хит-тест: приоритет Узел → Коридор → Зона (с учётом видимых слоёв). */
export function hitTestWebway(wx, wy, view, zoom = 1, layers = null) {
  const showArt = layers ? layers.arterial !== false : true;
  const showSec = layers ? layers.secondary !== false : true;
  const showBrk = layers ? layers.breached !== false : true;
  const nodePad = Math.max(8, 10 / Math.max(0.35, zoom));
  for (let i = view.nodes.length - 1; i >= 0; i--) {
    const n = view.nodes[i];
    const r = (WEBWAY_NODE_KINDS[n.kind]?.radius || 16) + nodePad;
    if (Math.hypot(wx - n.x, wy - n.y) <= r) return { kind: "node", id: n.id, item: n };
  }
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  const edgeTol = Math.max(12, 14 / Math.max(0.35, zoom));
  let bestEdge = null, bestD = edgeTol;
  for (const e of view.edges) {
    if (e.stability === "breached" && !showBrk) continue;
    if (!e.isNexusLink && e.stability !== "breached") {
      if (e.widthClass === "giant" && !showArt) continue;
      if (e.widthClass !== "giant" && !showSec) continue;
    }
    const a = byId.get(e.a), b = byId.get(e.b);
    if (!a || !b) continue;
    const d = distToEdge(wx, wy, a, b, e.bend);
    if (d < bestD) { bestD = d; bestEdge = e; }
  }
  if (bestEdge) return { kind: "edge", id: bestEdge.id, item: bestEdge };

  for (let i = view.zones.length - 1; i >= 0; i--) {
    const z = view.zones[i];
    if (!showBrk && (z.kind === "warpTear" || z.kind === "breached")) continue;
    if (pointInWebwayZone(wx, wy, z)) return { kind: "zone", id: z.id, item: z };
  }
  return null;
}

/** Вписать всю Паутину в видимое окно холста. */
export function fitWebwayCamera(W, canvasW, canvasH) {
  const pts = W?.nodes || [];
  let x1 = 0, y1 = 0, x2 = W?.width || 2400, y2 = W?.height || 1500;
  if (pts.length >= 2) {
    x1 = Infinity; y1 = Infinity; x2 = -Infinity; y2 = -Infinity;
    for (const n of pts) {
      if (n.x < x1) x1 = n.x;
      if (n.y < y1) y1 = n.y;
      if (n.x > x2) x2 = n.x;
      if (n.y > y2) y2 = n.y;
    }
    x1 -= 210; y1 -= 170; x2 += 210; y2 += 170;
  }
  const bw = Math.max(600, x2 - x1);
  const bh = Math.max(420, y2 - y1);
  const zoom = Math.max(0.24, Math.min(1.35, Math.min(canvasW / bw, canvasH / bh) * 0.94));
  return { x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5, zoom };
}
