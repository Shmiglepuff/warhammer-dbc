// module/apps/relations/drawings.mjs
// Чистая геометрия, санитизация и SVG-генерация для рисунков на полотне «Паутины Связей»
// (карандаш от руки, рамки-группы с заголовком и текстовые пометки в мировых координатах).

export const MAX_DRAWINGS = 160;
export const MAX_DRAW_POINTS = 120;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,48}$/;

function _clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(lo, Math.min(hi, n));
}

function _round1(v) {
  return Math.round(v * 10) / 10;
}

function _safeId(v) {
  const s = typeof v === "string" ? v.trim().slice(0, 48) : "";
  return SAFE_ID_RE.test(s) ? s : "";
}

function _genId() {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `drw_${rnd}`;
}

function _safeColor(c, fallback = "#e6b85c") {
  return (typeof c === "string" && HEX_COLOR_RE.test(c.trim())) ? c.trim() : fallback;
}

function _perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-6) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function _rdp(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxD = 0;
  let idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = _perpDist(pts[i], pts[0], pts[end]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) {
    const left = _rdp(pts.slice(0, idx + 1), eps);
    const right = _rdp(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

/**
 * Упрощает полилинию (Ramer-Douglas-Peucker) и ограничивает число точек до MAX_DRAW_POINTS.
 */
export function simplifyPoints(rawPoints, epsilon = 3.5) {
  if (!Array.isArray(rawPoints)) return [];
  const clean = [];
  for (const pt of rawPoints) {
    let x; let y;
    if (Array.isArray(pt) && pt.length >= 2) {
      x = Number(pt[0]); y = Number(pt[1]);
    } else if (pt && typeof pt === "object") {
      x = Number(pt.x); y = Number(pt.y);
    } else continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const cx = _round1(_clamp(x, -4000, 4000));
    const cy = _round1(_clamp(y, -4000, 4000));
    const prev = clean[clean.length - 1];
    if (prev && Math.hypot(cx - prev[0], cy - prev[1]) < 1.2) continue;
    clean.push([cx, cy]);
  }
  if (clean.length < 2) return clean;
  let reduced = clean.length > 3 ? _rdp(clean, epsilon) : clean;
  if (reduced.length > MAX_DRAW_POINTS) {
    const step = (reduced.length - 1) / (MAX_DRAW_POINTS - 1);
    const sampled = [];
    for (let i = 0; i < MAX_DRAW_POINTS; i++) {
      sampled.push(reduced[Math.min(reduced.length - 1, Math.round(i * step))]);
    }
    reduced = sampled;
  }
  return reduced;
}

/**
 * Превращает массив точек [[x, y], ...] в плавный SVG-путь (квадратичное сглаживание по серединам).
 */
export function pointsToSvgPath(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return "";
  if (pts.length === 2) {
    return `M ${pts[0][0]} ${pts[0][1]} L ${pts[1][0]} ${pts[1][1]}`;
  }
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = _round1((pts[i][0] + pts[i + 1][0]) / 2);
    const my = _round1((pts[i][1] + pts[i + 1][1]) / 2);
    d += ` Q ${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

/**
 * Санитизирует элемент рисунка на полотне графа (карандаш, рамка-группа или текстовая пометка).
 */
export function sanitizeDrawing(raw, { existing = null, requester = null } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = _safeId(raw.id || existing?.id) || _genId();
  const typeRaw = raw.type ?? existing?.type ?? "pen";
  const color = _safeColor(raw.color ?? existing?.color, "#e6b85c");
  const createdBy = String(existing?.createdBy || raw.createdBy || requester?.id || "").trim().slice(0, 64);
  const updatedAt = Number(raw.updatedAt) || Date.now();

  if (typeRaw === "pen") {
    const pts = simplifyPoints(raw.points ?? existing?.points ?? []);
    if (pts.length < 2) return null;
    const width = Math.round(_clamp(raw.width ?? existing?.width ?? 3, 1, 12));
    return { id, type: "pen", color, width, points: pts, createdBy, updatedAt };
  }

  if (typeRaw === "rect") {
    const rx = _round1(_clamp(raw.x ?? existing?.x ?? 0, -4000, 4000));
    const ry = _round1(_clamp(raw.y ?? existing?.y ?? 0, -4000, 4000));
    const rw = _round1(_clamp(raw.w ?? existing?.w ?? 0, -4000, 4000));
    const rh = _round1(_clamp(raw.h ?? existing?.h ?? 0, -4000, 4000));
    const x = rw < 0 ? _round1(rx + rw) : rx;
    const y = rh < 0 ? _round1(ry + rh) : ry;
    const w = Math.abs(rw);
    const h = Math.abs(rh);
    if (w < 24 || h < 24) return null;
    const width = Math.round(_clamp(raw.width ?? existing?.width ?? 2, 1, 8));
    const label = typeof (raw.label ?? existing?.label) === "string"
      ? String(raw.label ?? existing?.label).trim().slice(0, 120)
      : "";
    const dashed = "dashed" in raw ? Boolean(raw.dashed) : (existing ? Boolean(existing.dashed) : true);
    return { id, type: "rect", color, width, x, y, w, h, label, dashed, createdBy, updatedAt };
  }

  if (typeRaw === "text") {
    const label = typeof (raw.label ?? existing?.label) === "string"
      ? String(raw.label ?? existing?.label).trim().slice(0, 160)
      : "";
    if (!label) return null;
    const x = _round1(_clamp(raw.x ?? existing?.x ?? 0, -4000, 4000));
    const y = _round1(_clamp(raw.y ?? existing?.y ?? 0, -4000, 4000));
    const size = Math.round(_clamp(raw.size ?? existing?.size ?? 16, 11, 32));
    return { id, type: "text", color, x, y, size, label, createdBy, updatedAt };
  }

  return null;
}

/**
 * Готовит плоскую структуру для рендера рисунка в SVG-шаблоне (без вычислений в HBS).
 */
export function prepareDrawingView(drw, user = null) {
  const canDelete = Boolean(user?.isGM || (drw.createdBy && user?.id && drw.createdBy === user.id));
  if (drw.type === "pen") {
    return {
      id: drw.id,
      isPen: true,
      color: drw.color,
      width: drw.width,
      path: pointsToSvgPath(drw.points),
      canDelete
    };
  }
  if (drw.type === "rect") {
    const labelW = drw.label ? Math.min(1180, Math.max(180, Math.round(drw.label.length * 19.5 + 48))) : 0;
    return {
      id: drw.id,
      isRect: true,
      color: drw.color,
      width: drw.width,
      x: drw.x,
      y: drw.y,
      w: drw.w,
      h: drw.h,
      label: drw.label,
      labelX: _round1(drw.x + 22),
      labelY: _round1(drw.y - 26),
      labelW,
      dashed: Boolean(drw.dashed),
      canDelete
    };
  }
  return {
    id: drw.id,
    isText: true,
    color: drw.color,
    x: drw.x,
    y: drw.y,
    size: drw.size || 16,
    label: drw.label,
    canDelete
  };
}
