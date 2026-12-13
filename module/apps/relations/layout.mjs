// module/apps/relations/layout.mjs
// Чистый детерминированный алгоритм раскладки графа связей (радиальная база + пружинно-отталкивающая релаксация).

/**
 * Рассчитывает координаты `{ [nodeId]: { x, y } }` для узлов графа связей.
 * Узлы с `pinned: true` из `savedLayout` сохраняют свои координаты.
 */
export function computeGraphLayout(nodes, edges, savedLayout = {}, { focusId = "", width = 900, height = 620 } = {}) {
  const list = Array.isArray(nodes) ? nodes : [];
  if (!list.length) return {};

  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const pos = new Map();
  const pinned = new Set();

  // Соседи фокусного узла — на ближнем кольце, остальные — на внешнем
  const focusNeighbors = new Set();
  if (focusId) {
    for (const e of (edges || [])) {
      if (e.fromId === focusId) focusNeighbors.add(e.toId);
      else if (e.toId === focusId) focusNeighbors.add(e.fromId);
    }
  }

  const unpinnedInner = [];
  const unpinnedOuter = [];

  for (const n of list) {
    const saved = savedLayout?.[n.id];
    if (saved && Number.isFinite(Number(saved.x)) && Number.isFinite(Number(saved.y)) && saved.pinned) {
      pos.set(n.id, { x: Number(saved.x), y: Number(saved.y) });
      pinned.add(n.id);
    } else if (saved && Number.isFinite(Number(saved.x)) && Number.isFinite(Number(saved.y)) && !focusId) {
      pos.set(n.id, { x: Number(saved.x), y: Number(saved.y) });
    } else if (n.id === focusId) {
      pos.set(n.id, { x: cx, y: cy });
    } else if ((focusId && focusNeighbors.has(n.id)) || (!focusId && n.isParty)) {
      unpinnedInner.push(n);
    } else {
      unpinnedOuter.push(n);
    }
  }

  const placeRing = (arr, radius, phase = -Math.PI / 2) => {
    const count = arr.length;
    if (!count) return;
    const r = Math.max(radius, count * 28);
    arr.forEach((n, idx) => {
      const a = phase + (2 * Math.PI * idx) / count;
      pos.set(n.id, {
        x: Math.round(cx + Math.cos(a) * r),
        y: Math.round(cy + Math.sin(a) * r * 0.84)
      });
    });
  };

  placeRing(unpinnedInner, focusId ? 200 : 155, -Math.PI / 2);
  placeRing(unpinnedOuter, focusId ? 350 : 300, -Math.PI / 2 + 0.35);

  // Если все узлы были в savedLayout без focusId — пропускаем релаксацию, чтобы не дёргать ручную раскладку
  const hasNewNodes = unpinnedInner.length > 0 || unpinnedOuter.length > 0;
  if (list.length > 1 && hasNewNodes) {
    const minDist = 148;
    const idealEdge = 215;
    const ids = list.map(n => n.id);
    const iters = 65;

    for (let it = 0; it < iters; it++) {
      const disp = new Map(ids.map(id => [id, { dx: 0, dy: 0 }]));

      // Отталкивание всех пар (защита от наезжания портретов и подписей)
      for (let i = 0; i < ids.length; i++) {
        const aId = ids[i];
        const pa = pos.get(aId);
        for (let j = i + 1; j < ids.length; j++) {
          const bId = ids[j];
          const pb = pos.get(bId);
          let vx = pa.x - pb.x;
          let vy = pa.y - pb.y;
          let d = Math.hypot(vx, vy);
          if (d < 1) {
            vx = ((i + 1) * 13 % 7) - 3;
            vy = ((j + 1) * 17 % 7) - 3;
            d = Math.hypot(vx, vy) || 1;
          }
          const ux = vx / d;
          const uy = vy / d;
          const force = d < minDist
            ? (minDist - d) * 0.65 + 22
            : Math.min(18, (minDist * minDist) / (d * d) * 10);
          disp.get(aId).dx += ux * force;
          disp.get(aId).dy += uy * force;
          disp.get(bId).dx -= ux * force;
          disp.get(bId).dy -= uy * force;
        }
      }

      // Притяжение по рёбрам
      for (const e of (edges || [])) {
        const pa = pos.get(e.fromId);
        const pb = pos.get(e.toId);
        if (!pa || !pb) continue;
        const vx = pb.x - pa.x;
        const vy = pb.y - pa.y;
        const d = Math.hypot(vx, vy) || 1;
        const delta = (d - idealEdge) * 0.045;
        const ux = vx / d;
        const uy = vy / d;
        disp.get(e.fromId).dx += ux * delta;
        disp.get(e.fromId).dy += uy * delta;
        disp.get(e.toId).dx -= ux * delta;
        disp.get(e.toId).dy -= uy * delta;
      }

      // Мягкая гравитация к центру (чтобы оторванные узлы не улетали в космос)
      for (const id of ids) {
        if (pinned.has(id) || id === focusId) continue;
        const p = pos.get(id);
        const d = disp.get(id);
        d.dx += (cx - p.x) * 0.014;
        d.dy += (cy - p.y) * 0.014;
        const step = Math.hypot(d.dx, d.dy);
        const cap = Math.max(4, 24 * (1 - it / iters));
        if (step > cap) {
          d.dx = (d.dx / step) * cap;
          d.dy = (d.dy / step) * cap;
        }
        p.x += d.dx;
        p.y += d.dy;
      }
    }
  }

  const out = {};
  for (const [id, p] of pos.entries()) {
    out[id] = { x: Math.round(p.x), y: Math.round(p.y) };
  }
  return out;
}

/**
 * Возвращает список ID узлов, чьи мировые координаты попадают в прямоугольник выделения `rect`.
 * `pad` расширяет хитбокс (по умолчанию ~радиус портрета узла), чтобы задевание края выделяло узел.
 */
export function selectNodesInRect(positions, rect, { pad = 0 } = {}) {
  if (!positions || !rect) return [];
  const x1 = Math.min(Number(rect.x1) || 0, Number(rect.x2) || 0) - pad;
  const x2 = Math.max(Number(rect.x1) || 0, Number(rect.x2) || 0) + pad;
  const y1 = Math.min(Number(rect.y1) || 0, Number(rect.y2) || 0) - pad;
  const y2 = Math.max(Number(rect.y1) || 0, Number(rect.y2) || 0) + pad;
  const hit = [];
  for (const [id, p] of Object.entries(positions)) {
    if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) continue;
    const x = Number(p.x);
    const y = Number(p.y);
    if (x >= x1 && x <= x2 && y >= y1 && y <= y2) hit.push(id);
  }
  return hit;
}

/**
 * Выравнивает выбранную группу узлов вокруг их общего центра масс:
 * `row` (в ряд), `col` (в столбец), `grid` (сеткой) или `circle` (кругом).
 */
export function arrangeNodesGroup(positions, nodeIds, mode = "row", { gapX = 175, gapY = 148 } = {}) {
  const valid = [...new Set(Array.isArray(nodeIds) ? nodeIds : [])]
    .filter(id => positions?.[id] && Number.isFinite(Number(positions[id].x)) && Number.isFinite(Number(positions[id].y)));
  if (valid.length < 2) return {};

  let sumX = 0;
  let sumY = 0;
  for (const id of valid) {
    sumX += Number(positions[id].x);
    sumY += Number(positions[id].y);
  }
  const cx = sumX / valid.length;
  const cy = sumY / valid.length;
  const out = {};

  if (mode === "row") {
    const sorted = [...valid].sort((a, b) => (positions[a].x - positions[b].x) || (positions[a].y - positions[b].y));
    const startX = cx - ((sorted.length - 1) * gapX) / 2;
    sorted.forEach((id, i) => {
      out[id] = { x: Math.round(startX + i * gapX), y: Math.round(cy) };
    });
    return out;
  }

  if (mode === "col") {
    const sorted = [...valid].sort((a, b) => (positions[a].y - positions[b].y) || (positions[a].x - positions[b].x));
    const startY = cy - ((sorted.length - 1) * gapY) / 2;
    sorted.forEach((id, i) => {
      out[id] = { x: Math.round(cx), y: Math.round(startY + i * gapY) };
    });
    return out;
  }

  if (mode === "grid") {
    const sorted = [...valid].sort((a, b) => (positions[a].y - positions[b].y) || (positions[a].x - positions[b].x));
    const cols = Math.ceil(Math.sqrt(sorted.length));
    const rows = Math.ceil(sorted.length / cols);
    const startX = cx - ((cols - 1) * gapX) / 2;
    const startY = cy - ((rows - 1) * gapY) / 2;
    sorted.forEach((id, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      out[id] = { x: Math.round(startX + c * gapX), y: Math.round(startY + r * gapY) };
    });
    return out;
  }

  // circle
  const sorted = [...valid].sort((a, b) => {
    const aa = Math.atan2(positions[a].y - cy, positions[a].x - cx);
    const ab = Math.atan2(positions[b].y - cy, positions[b].x - cx);
    return aa - ab;
  });
  const radius = Math.max(135, Math.round((sorted.length * 145) / (2 * Math.PI)));
  sorted.forEach((id, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / sorted.length;
    out[id] = {
      x: Math.round(cx + Math.cos(angle) * radius),
      y: Math.round(cy + Math.sin(angle) * radius)
    };
  });
  return out;
}
