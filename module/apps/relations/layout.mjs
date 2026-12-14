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

export const MAX_EDGE_BENDS = 4;

/** Нормализует массив точек изгиба связи `[{ t, n }]` в локальных координатах отрезка A → B. */
export function sanitizeEdgeBends(raw) {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const t = Number(item.t);
    const n = Number(item.n);
    if (!Number.isFinite(t) || !Number.isFinite(n)) continue;
    const ct = Math.max(-1.5, Math.min(2.5, t));
    const cn = Math.max(-1800, Math.min(1800, n));
    out.push({
      t: Math.round(ct * 10000) / 10000,
      n: Math.round(cn * 10) / 10
    });
    if (out.length >= MAX_EDGE_BENDS) break;
  }
  return out;
}

/** Переводит точку изгиба `{ t, n }` в мировые координаты графа `(x, y)`. */
export function edgeBendToWorldPoint(ax, ay, bx, by, bend) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const t = Number(bend?.t) || 0.5;
  const n = Number(bend?.n) || 0;
  return {
    x: ax + dx * t + nx * n,
    y: ay + dy * t + ny * n
  };
}

/** Переводит мировые координаты курсора `(wx, wy)` в локальную точку изгиба `{ t, n }` для A → B. */
export function worldPointToEdgeBend(ax, ay, bx, by, wx, wy) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = -dy / len;
  const ny = dx / len;
  const rx = wx - ax;
  const ry = wy - ay;
  const t = Math.max(-1.5, Math.min(2.5, (rx * tx + ry * ty) / len));
  const n = Math.max(-1800, Math.min(1800, rx * nx + ry * ny));
  return {
    t: Math.round(t * 10000) / 10000,
    n: Math.round(n * 10) / 10
  };
}

/** Сохраняет точную геометрию изогнутой линии при развороте направления `fromId ↔ toId`. */
export function reverseEdgeBends(bends) {
  return sanitizeEdgeBends(bends)
    .map(b => ({
      t: Math.round((1 - b.t) * 10000) / 10000,
      n: Math.round(-b.n * 10) / 10
    }))
    .reverse();
}

/** Зеркально отражает изгиб линии на противоположную сторону (`n → -n`). */
export function flipEdgeBends(bends) {
  return sanitizeEdgeBends(bends).map(b => ({
    t: b.t,
    n: Math.round(-b.n * 10) / 10
  }));
}

function _computeDirectedTrim(tdx, tdy, targetLarge, zoom) {
  const z = Math.max(0.35, Number(zoom) || 1);
  const inv = Math.max(0.84, Math.min(1.42, z)) / z;
  const tlen = Math.hypot(tdx, tdy) || 1;
  const ux = tdx / tlen;
  const uy = tdy / tlen;
  const orbR = targetLarge ? 32 : 28;
  const orbTrim = orbR + Math.round(8 * inv);
  let endTrim = orbTrim;
  if (uy > 0.18) {
    const plateGap = 5 * Math.max(0.65, Math.min(1.8, z));
    const plateH = 38 * Math.max(0.78, Math.min(1.75, z));
    const plateBottomWorld = orbR + (plateGap + plateH + 12) / z;
    const plateHalfWWorld = (74 * Math.max(0.78, Math.min(1.9, z)) + 8) / z;
    const yExit = plateBottomWorld / uy;
    const xExit = Math.abs(ux) > 0.01 ? (plateHalfWWorld / Math.abs(ux)) : Infinity;
    endTrim = Math.max(orbTrim, Math.min(yExit, xExit));
  }
  return endTrim;
}

function _evalCubic(seg, t) {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * seg.p0.x + 3 * uu * t * seg.c1.x + 3 * u * tt * seg.c2.x + tt * t * seg.p3.x,
    y: uu * u * seg.p0.y + 3 * uu * t * seg.c1.y + 3 * u * tt * seg.c2.y + tt * t * seg.p3.y
  };
}

function _lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function _subdivideCubicPrefix(seg, t) {
  const q01 = _lerpPt(seg.p0, seg.c1, t);
  const q12 = _lerpPt(seg.c1, seg.c2, t);
  const q23 = _lerpPt(seg.c2, seg.p3, t);
  const q012 = _lerpPt(q01, q12, t);
  const q123 = _lerpPt(q12, q23, t);
  const q0123 = _lerpPt(q012, q123, t);
  return { p0: seg.p0, c1: q01, c2: q012, p3: q0123 };
}

/**
 * Рассчитывает кривую Безье/сплайн связи `A → B`, позицию подписи `(mx, my)` и точки управления изгибом.
 * Поддерживает 0 точек (стандартная дуга), 1 точку (свободная дуга через точку курсора)
 * и 2–4 точки (плавный сплайн Catmull-Rom для S-изгибов и обхода портретов).
 * Для направленной связи (`directed: true`) точно обрезает конец кривой (метод де Кастельжо)
 * по границе портрета и нижней таблички имени узла `B` с учётом текущего `zoom`.
 */
export function computeEdgeCurve(ax, ay, bx, by, { curveOffset = 18, bends = null, directed = false, targetLarge = false, zoom = 1 } = {}) {
  const cleanBends = sanitizeEdgeBends(bends);
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;

  // ── 2–4 пользовательских изгиба: плавный C1-сплайн Catmull-Rom → кубические Безье ──
  if (cleanBends.length >= 2) {
    const pts = [
      { x: ax, y: ay },
      ...cleanBends.map(b => edgeBendToWorldPoint(ax, ay, bx, by, b)),
      { x: bx, y: by }
    ];
    const m = pts.length;
    const segs = [];
    for (let i = 0; i < m - 1; i++) {
      const pPrev = i > 0 ? pts[i - 1] : { x: 2 * pts[0].x - pts[1].x, y: 2 * pts[0].y - pts[1].y };
      const p0 = pts[i];
      const p3 = pts[i + 1];
      const pNext = i + 2 < m ? pts[i + 2] : { x: 2 * pts[m - 1].x - pts[m - 2].x, y: 2 * pts[m - 1].y - pts[m - 2].y };
      segs.push({
        p0,
        c1: { x: p0.x + (p3.x - pPrev.x) / 6, y: p0.y + (p3.y - pPrev.y) / 6 },
        c2: { x: p3.x - (pNext.x - p0.x) / 6, y: p3.y - (pNext.y - p0.y) / 6 },
        p3
      });
    }

    const handles = cleanBends.map((_, i) => ({
      idx: i,
      x: Math.round(pts[i + 1].x),
      y: Math.round(pts[i + 1].y)
    }));

    // Позиция подписи — центр среднего сегмента (чётное число точек) или центральная точка (нечётное)
    let lbl;
    if (cleanBends.length % 2 === 0) {
      lbl = _evalCubic(segs[cleanBends.length / 2], 0.5);
    } else {
      lbl = pts[(cleanBends.length + 1) / 2];
    }

    let endTrim = 0;
    const lastSeg = segs[segs.length - 1];
    const lastLen = Math.hypot(lastSeg.p3.x - lastSeg.p0.x, lastSeg.p3.y - lastSeg.p0.y) || 1;
    if (directed && lastLen >= 28) {
      let tdx = lastSeg.c2.x - lastSeg.p3.x;
      let tdy = lastSeg.c2.y - lastSeg.p3.y;
      if (Math.hypot(tdx, tdy) < 1) {
        tdx = lastSeg.p0.x - lastSeg.p3.x;
        tdy = lastSeg.p0.y - lastSeg.p3.y;
      }
      endTrim = Math.min(_computeDirectedTrim(tdx, tdy, targetLarge, zoom), lastLen * 0.72);
      let dt = Math.min(0.65, endTrim / lastLen);
      for (let it = 0; it < 2; it++) {
        const p = _evalCubic(lastSeg, 1 - dt);
        const d0 = Math.hypot(lastSeg.p3.x - p.x, lastSeg.p3.y - p.y);
        if (d0 > 1) dt = Math.max(0.02, Math.min(0.78, dt * (endTrim / d0)));
      }
      segs[segs.length - 1] = _subdivideCubicPrefix(lastSeg, 1 - dt);
    }

    const endPt = segs[segs.length - 1].p3;
    const path = `M ${Math.round(ax)} ${Math.round(ay)} `
      + segs.map(s => `C ${Math.round(s.c1.x)} ${Math.round(s.c1.y)} ${Math.round(s.c2.x)} ${Math.round(s.c2.y)} ${Math.round(s.p3.x)} ${Math.round(s.p3.y)}`).join(" ");
    const mx = Math.round(lbl.x);
    const my = Math.round(lbl.y);
    const addPoints = [];
    if (cleanBends.length < MAX_EDGE_BENDS) {
      for (let i = 0; i < segs.length; i++) {
        const mid = _evalCubic(segs[i], 0.5);
        if (Math.hypot(mid.x - mx, mid.y - my) < 22) continue;
        addPoints.push({ insertIdx: i, x: Math.round(mid.x), y: Math.round(mid.y) });
      }
    }
    const handleNearLabel = handles.some(h => Math.hypot(h.x - mx, h.y - my) < 32);
    return {
      path,
      mx,
      my,
      ex: Math.round(endPt.x),
      ey: Math.round(endPt.y),
      endTrim: Math.round(endTrim),
      handles,
      addPoints,
      handleNearLabel
    };
  }

  // ── 0 или 1 изгиб: квадратичная кривая Безье ──
  let cx;
  let cy;
  let handles = [];
  let approxLen = len;
  if (cleanBends.length === 1) {
    const p0 = edgeBendToWorldPoint(ax, ay, bx, by, cleanBends[0]);
    // Кривая проходит РОВНО через точку p0 при t = 0.5
    cx = 2 * p0.x - 0.5 * (ax + bx);
    cy = 2 * p0.y - 0.5 * (ay + by);
    handles = [{ idx: 0, x: Math.round(p0.x), y: Math.round(p0.y) }];
    approxLen = Math.max(len, Math.hypot(p0.x - ax, p0.y - ay) + Math.hypot(bx - p0.x, by - p0.y));
  } else {
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    const off = Math.min(Math.abs(curveOffset), len * 0.16) * (curveOffset < 0 ? -1 : 1);
    const nx = -dy / len;
    const ny = dx / len;
    cx = midX + nx * off;
    cy = midY + ny * off;
  }

  const evalPt = (t) => {
    const u = 1 - t;
    return {
      x: u * u * ax + 2 * u * t * cx + t * t * bx,
      y: u * u * ay + 2 * u * t * cy + t * t * by
    };
  };

  if (!directed || approxLen < 42) {
    const mid = evalPt(0.5);
    const mx = Math.round(mid.x);
    const my = Math.round(mid.y);
    const a0 = evalPt(cleanBends.length === 1 ? 0.25 : 0.28);
    const a1 = evalPt(cleanBends.length === 1 ? 0.75 : 0.72);
    const addPoints = cleanBends.length === 1
      ? [
          { insertIdx: 0, x: Math.round(a0.x), y: Math.round(a0.y) },
          { insertIdx: 1, x: Math.round(a1.x), y: Math.round(a1.y) }
        ]
      : [
          { insertIdx: 0, x: Math.round(a0.x), y: Math.round(a0.y) },
          { insertIdx: 0, x: Math.round(a1.x), y: Math.round(a1.y) }
        ];
    const handleNearLabel = handles.some(h => Math.hypot(h.x - mx, h.y - my) < 32);
    return {
      path: `M ${Math.round(ax)} ${Math.round(ay)} Q ${Math.round(cx)} ${Math.round(cy)} ${Math.round(bx)} ${Math.round(by)}`,
      mx,
      my,
      ex: Math.round(bx),
      ey: Math.round(by),
      endTrim: 0,
      handles,
      addPoints,
      handleNearLabel
    };
  }

  // Вектор от цели B обратно вдоль касательной кривой (учитываем реальный размер портрета и плашки имени на текущем zoom)
  const tdx = cx - bx;
  const tdy = cy - by;
  const endTrim = Math.min(_computeDirectedTrim(tdx, tdy, targetLarge, zoom), approxLen * 0.45);

  // Точная обрезка квадратичной Безье на отрезке [0, t] (уточнение Ньютона)
  let dt = Math.min(0.45, endTrim / approxLen);
  let p = evalPt(1 - dt);
  const d0 = Math.hypot(bx - p.x, by - p.y);
  if (d0 > 1) {
    dt = Math.min(0.47, dt * (endTrim / d0));
    p = evalPt(1 - dt);
  }
  const t = 1 - dt;
  const qcx = ax + t * (cx - ax);
  const qcy = ay + t * (cy - ay);
  // Мягко сдвигаем пилюлю подписи чуть ближе к источнику, если стрелка обходит нижнюю плашку имени
  const trimFrac = endTrim / approxLen;
  const labelT = cleanBends.length === 1
    ? (trimFrac > 0.28 ? Math.max(0.36, 0.5 - (trimFrac - 0.25) * 0.65) : 0.5)
    : (trimFrac > 0.24 ? Math.max(0.34, 0.5 - (trimFrac - 0.21) * 0.72) : 0.46);
  const lbl = evalPt(labelT);
  const mx = Math.round(lbl.x);
  const my = Math.round(lbl.y);
  const a0 = evalPt(Math.min(0.26, labelT * 0.52));
  const a1 = evalPt(Math.min(t * 0.88, Math.max(labelT + 0.2, 0.72)));
  const addPoints = cleanBends.length === 1
    ? [
        { insertIdx: 0, x: Math.round(a0.x), y: Math.round(a0.y) },
        { insertIdx: 1, x: Math.round(a1.x), y: Math.round(a1.y) }
      ]
    : [
        { insertIdx: 0, x: Math.round(a0.x), y: Math.round(a0.y) },
        { insertIdx: 0, x: Math.round(a1.x), y: Math.round(a1.y) }
      ];
  const handleNearLabel = handles.some(h => Math.hypot(h.x - mx, h.y - my) < 32);
  return {
    path: `M ${Math.round(ax)} ${Math.round(ay)} Q ${Math.round(qcx)} ${Math.round(qcy)} ${Math.round(p.x)} ${Math.round(p.y)}`,
    mx,
    my,
    ex: Math.round(p.x),
    ey: Math.round(p.y),
    endTrim: Math.round(endTrim),
    handles,
    addPoints,
    handleNearLabel
  };
}
