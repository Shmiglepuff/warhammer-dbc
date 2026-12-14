// module/apps/sector/editor-shapes.mjs
// Геометрия кисти-ленты, быстрого овала, прямого переноса/упрощения контуров и стек Отмены/Повтора редактора карты.

const MAX_UNDO = 30;
const _undoByAtlas = new Map();
const _redoByAtlas = new Map();

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function cloneEditable(A) {
  const src = A && typeof A === "object" ? A : {};
  const copy = x => (typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
  return copy({
    width: src.width,
    height: src.height,
    sectors: src.sectors || [],
    subsectors: src.subsectors || [],
    zones: src.zones || [],
    routes: src.routes || [],
    labels: src.labels || [],
    pos: src.pos || {},
    flags: src.flags || {},
    worlds: src.worlds || [],
    visual: src.visual || {}
  });
}

function applySnapshotToAtlas(targetA, snap) {
  if (!targetA || !snap) return targetA;
  const copy = x => (typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
  const s = copy(snap);
  if (s.width) targetA.width = s.width;
  if (s.height) targetA.height = s.height;
  targetA.sectors = s.sectors || [];
  targetA.subsectors = s.subsectors || [];
  targetA.zones = s.zones || [];
  targetA.routes = s.routes || [];
  targetA.labels = s.labels || [];
  targetA.pos = s.pos || {};
  targetA.flags = s.flags || {};
  targetA.worlds = s.worlds || [];
  if (s.visual) targetA.visual = s.visual;
  return targetA;
}

/** Сохраняет снимок атласа в историю отмены перед операцией редактирования. */
export function pushUndoSnapshot(atlasId, A) {
  const key = String(atlasId || "primary");
  let stack = _undoByAtlas.get(key);
  if (!stack) { stack = []; _undoByAtlas.set(key, stack); }
  stack.push(cloneEditable(A));
  if (stack.length > MAX_UNDO) stack.shift();
  _redoByAtlas.set(key, []);
}

export function undoCount(atlasId) {
  return _undoByAtlas.get(String(atlasId || "primary"))?.length || 0;
}

export function redoCount(atlasId) {
  return _redoByAtlas.get(String(atlasId || "primary"))?.length || 0;
}

export function canUndo(atlasId) { return undoCount(atlasId) > 0; }
export function canRedo(atlasId) { return redoCount(atlasId) > 0; }

/** Откатывает атлас на 1 шаг назад (возвращает true, если откат выполнен). */
export function stepUndoAtlas(atlasId, A) {
  const key = String(atlasId || "primary");
  const stack = _undoByAtlas.get(key);
  if (!stack?.length || !A) return false;
  let rStack = _redoByAtlas.get(key);
  if (!rStack) { rStack = []; _redoByAtlas.set(key, rStack); }
  rStack.push(cloneEditable(A));
  if (rStack.length > MAX_UNDO) rStack.shift();
  applySnapshotToAtlas(A, stack.pop());
  return true;
}

/** Повторяет отменённый шаг (возвращает true, если повтор выполнен). */
export function stepRedoAtlas(atlasId, A) {
  const key = String(atlasId || "primary");
  const rStack = _redoByAtlas.get(key);
  if (!rStack?.length || !A) return false;
  let stack = _undoByAtlas.get(key);
  if (!stack) { stack = []; _undoByAtlas.set(key, stack); }
  stack.push(cloneEditable(A));
  if (stack.length > MAX_UNDO) stack.shift();
  applySnapshotToAtlas(A, rStack.pop());
  return true;
}

export function clearUndoHistory(atlasId) {
  if (atlasId == null) { _undoByAtlas.clear(); _redoByAtlas.clear(); return; }
  const key = String(atlasId || "primary");
  _undoByAtlas.delete(key);
  _redoByAtlas.delete(key);
}

/**
 * Преобразует свободный штрих кистью `rawPts` в чистый замкнутый полигон-ленту шириной `widthPx`.
 * Идеально для рисования узких диагональных варп-штормов («Бич Бога-Императора», Цикатрикс) одним движением мыши.
 */
export function strokeToRibbonPoly(rawPts, widthPx = 56) {
  const pts = Array.isArray(rawPts) ? rawPts.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
  const halfW = clamp(Number(widthPx) || 56, 20, 240) * 0.5;
  if (!pts.length) return [];

  // 1. Вычисляем длину штриха и равномерно пересэмплируем опорную линию (8..20 узлов -> аккуратный контур)
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const totalLen = cum[cum.length - 1];
  if (totalLen < Math.max(16, halfW * 0.65)) {
    const cx = pts[0][0], cy = pts[0][1];
    const r = Math.max(22, halfW);
    return ellipseToPoly([cx - r, cy - r], [cx + r, cy + r], 8);
  }

  const targetStep = clamp(Math.max(halfW * 2.1, totalLen / 7), 48, 130);
  const segCount = clamp(Math.round(totalLen / targetStep), 2, 7);
  const spine = [];
  let cursor = 1;
  for (let s = 0; s <= segCount; s++) {
    const d = (s / segCount) * totalLen;
    while (cursor < cum.length - 1 && cum[cursor] < d) cursor++;
    const d0 = cum[cursor - 1], d1 = cum[cursor];
    const t = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
    const p0 = pts[cursor - 1], p1 = pts[cursor];
    spine.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }

  // 2. Сглаженные нормали вдоль оси и построение левого/правого бортов с мягким сужением к концам
  const n = spine.length;
  const left = [];
  const right = [];
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    tangents.push([tx, ty]);
    const nx = -ty, ny = tx;
    // Лёгкое сужение кончиков (80% ширины на концах, 100% в теле) — смотрится естественно и органично
    const endT = (i === 0 || i === n - 1) ? 0.72 : 1.0;
    const w = halfW * endT;
    left.push([Math.round(spine[i][0] + nx * w), Math.round(spine[i][1] + ny * w)]);
    right.push([Math.round(spine[i][0] - nx * w), Math.round(spine[i][1] - ny * w)]);
  }

  const startTip = [
    Math.round(spine[0][0] - tangents[0][0] * halfW * 0.42),
    Math.round(spine[0][1] - tangents[0][1] * halfW * 0.42)
  ];
  const endTip = [
    Math.round(spine[n - 1][0] + tangents[n - 1][0] * halfW * 0.42),
    Math.round(spine[n - 1][1] + tangents[n - 1][1] * halfW * 0.42)
  ];

  return [startTip, ...left, endTip, ...right.reverse()];
}

/** Строит аккуратный гладкий эллипс-полигон по двум противоположным углам перетаскивания. */
export function ellipseToPoly(p0, p1, segments = 10) {
  if (!Array.isArray(p0) || !Array.isArray(p1)) return [];
  const cx = (p0[0] + p1[0]) * 0.5;
  const cy = (p0[1] + p1[1]) * 0.5;
  const rx = Math.max(24, Math.abs(p1[0] - p0[0]) * 0.5);
  const ry = Math.max(24, Math.abs(p1[1] - p0[1]) * 0.5);
  const out = [];
  const n = clamp(Math.round(segments) || 10, 6, 24);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)]);
  }
  return out;
}

/** Центр тяжести (центроид) полигона для размещения ручки переноса `✥`. */
export function polyCentroid(poly) {
  if (!Array.isArray(poly) || !poly.length) return [0, 0];
  let sx = 0, sy = 0;
  for (const p of poly) { sx += p[0]; sy += p[1]; }
  return [sx / poly.length, sy / poly.length];
}

/** Возвращает сдвинутую копию полигона на `(dx, dy)`. */
export function translatePoly(poly, dx, dy) {
  if (!Array.isArray(poly)) return [];
  return poly.map(p => [Math.round(p[0] + dx), Math.round(p[1] + dy)]);
}

/** Упрощает полигон, убирая слишком близкие лишние точки (сохраняя минимум 4 вершины). */
export function simplifyPoly(poly, minSegLen = 28) {
  if (!Array.isArray(poly) || poly.length <= 4) return (poly || []).map(p => [...p]);
  const out = [poly[0]];
  for (let i = 1; i < poly.length; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(poly[i][0] - prev[0], poly[i][1] - prev[1]) >= minSegLen) {
      out.push([Math.round(poly[i][0]), Math.round(poly[i][1])]);
    }
  }
  if (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < minSegLen * 0.65) {
    out.pop();
  }
  return out.length >= 3 ? out : poly.map(p => [...p]);
}
