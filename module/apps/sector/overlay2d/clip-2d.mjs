// module/apps/sector/overlay2d/clip-2d.mjs
// Безаллокационное 3D clip-space (cw >= nearW) и 2D viewport (Liang-Barsky / Sutherland-Hodgman) отсечение.
// Полностью устраняет зависание Chromium/Skia SkDashPathEffect при сильном приближении с перспективным наклоном.

export const CLIP_PAD_DEFAULT = 96;
export const CLIP_NEAR_W = 14;

const _segOut = new Float64Array(4);
const _projTmp = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

let _shCap = 1024;
let _shA = new Float64Array(_shCap * 2);
let _shB = new Float64Array(_shCap * 2);
let _clip3Cap = 1024;
let _clip3Buf = new Float64Array(_clip3Cap * 3); // (cx, cy, cw)

function ensureShCap(verts) {
  if (verts <= _shCap) return;
  let nextCap = _shCap;
  while (nextCap < verts) nextCap *= 2;
  const nA = new Float64Array(nextCap * 2);
  const nB = new Float64Array(nextCap * 2);
  nA.set(_shA);
  nB.set(_shB);
  _shCap = nextCap;
  _shA = nA;
  _shB = nB;
}

function ensureClip3Cap(verts) {
  if (verts <= _clip3Cap) return;
  while (_clip3Cap < verts) _clip3Cap *= 2;
  _clip3Buf = new Float64Array(_clip3Cap * 3);
}

/**
 * Отсечение 2D-отрезка `(x0, y0)-(x1, y1)` по прямоугольнику `[minX, maxX] × [minY, maxY]` (Liang-Barsky).
 * Пишет `[cx0, cy0, cx1, cy1]` в `out` и возвращает `true`, если видимая часть существует.
 */
export function clipSegmentToRect(x0, y0, x1, y1, minX, minY, maxX, maxY, out = _segOut) {
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return false;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;

  // Left: -dx * t <= x0 - minX
  if (dx === 0) {
    if (x0 < minX || x0 > maxX) return false;
  } else {
    const rL = (x0 - minX) / -dx;
    const rR = (maxX - x0) / dx;
    if (dx > 0) {
      if (rL > t1 || rR < t0) return false;
      if (rL > t0) t0 = rL;
      if (rR < t1) t1 = rR;
    } else {
      if (rR > t1 || rL < t0) return false;
      if (rR > t0) t0 = rR;
      if (rL < t1) t1 = rL;
    }
  }

  // Top / Bottom
  if (dy === 0) {
    if (y0 < minY || y0 > maxY) return false;
  } else {
    const rT = (y0 - minY) / -dy;
    const rB = (maxY - y0) / dy;
    if (dy > 0) {
      if (rT > t1 || rB < t0) return false;
      if (rT > t0) t0 = rT;
      if (rB < t1) t1 = rB;
    } else {
      if (rB > t1 || rT < t0) return false;
      if (rB > t0) t0 = rB;
      if (rT < t1) t1 = rT;
    }
  }

  if (t0 > t1) return false;
  out[0] = x0 + t0 * dx;
  out[1] = y0 + t0 * dy;
  out[2] = x0 + t1 * dx;
  out[3] = y0 + t1 * dy;
  return true;
}

function hasViewProj(cam) {
  return Boolean(cam?.viewProj && cam.viewProj.length >= 16 && Number.isFinite(cam.viewProj[0]));
}

function clipAndEmitClipSpaceSegment(ctx, vw, vh, pad, nearW, cx0, cy0, cw0, cx1, cy1, cw1, state) {
  if (cw0 < nearW && cw1 < nearW) { state.pen = false; return false; }
  let ax = cx0, ay = cy0, aw = cw0;
  let bx = cx1, by = cy1, bw = cw1;
  if (aw < nearW) {
    const t = (nearW - aw) / (bw - aw);
    ax += (bx - ax) * t;
    ay += (by - ay) * t;
    aw = nearW;
  } else if (bw < nearW) {
    const t = (nearW - bw) / (aw - bw);
    bx += (ax - bx) * t;
    by += (ay - by) * t;
    bw = nearW;
  }
  const invA = 1 / aw;
  const invB = 1 / bw;
  const sx0 = (ax * invA * 0.5 + 0.5) * vw;
  const sy0 = (0.5 - ay * invA * 0.5) * vh;
  const sx1 = (bx * invB * 0.5 + 0.5) * vw;
  const sy1 = (0.5 - by * invB * 0.5) * vh;
  if (!clipSegmentToRect(sx0, sy0, sx1, sy1, -pad, -pad, vw + pad, vh + pad, _segOut)) {
    state.pen = false;
    return false;
  }
  const ex0 = _segOut[0], ey0 = _segOut[1], ex1 = _segOut[2], ey1 = _segOut[3];
  if (!state.pen || Math.abs(ex0 - state.lx) > 0.25 || Math.abs(ey0 - state.ly) > 0.25) {
    ctx.moveTo(ex0, ey0);
  }
  ctx.lineTo(ex1, ey1);
  state.lx = ex1;
  state.ly = ey1;
  state.pen = true;
  state.drew = true;
  return true;
}

// Переиспользуемый потоковый клиппер для орбит, колец, маршрутов, разломов и пингов (0 аллокаций на кадр)
const _stream = {
  ctx: null,
  cam: null,
  m: null,
  vw: 1200,
  vh: 720,
  pad: CLIP_PAD_DEFAULT,
  nearW: CLIP_NEAR_W,
  useMat: false,
  hasFirst: false,
  hasPrev: false,
  f0: 0, f1: 0, f2: 0,
  p0: 0, p1: 0, p2: 0,
  pen: false,
  lx: 0,
  ly: 0,
  drew: false,
  allFront: true
};

/** Начинает отсечённую 3D-ломаную (не вызывает `ctx.beginPath()`, чтобы можно было объединять кольца в один путь). */
export function clipPathBegin(ctx, cam, { pad = CLIP_PAD_DEFAULT, nearW = CLIP_NEAR_W } = {}) {
  _stream.ctx = ctx;
  _stream.cam = cam;
  _stream.vw = Math.max(1, Number(cam?.vw) || 1200);
  _stream.vh = Math.max(1, Number(cam?.vh) || 720);
  _stream.pad = pad;
  _stream.nearW = nearW;
  _stream.useMat = hasViewProj(cam);
  _stream.m = _stream.useMat ? cam.viewProj : null;
  _stream.hasFirst = false;
  _stream.hasPrev = false;
  _stream.pen = false;
  _stream.drew = false;
  _stream.allFront = true;
}

/** Разрывает текущий под-путь внутри одного `clipPathBegin`/`clipPathEnd` (например, второе кольцо зоны обитаемости). */
export function clipPathBreak() {
  _stream.hasFirst = false;
  _stream.hasPrev = false;
  _stream.pen = false;
}

/** Добавляет 3D-точку в мировых координатах `(wx, wy, wz)`. */
export function clipPathWorld(wx, wy, wz) {
  const s = _stream;
  if (s.useMat) {
    const m = s.m;
    const cx = m[0] * wx + m[4] * wy + m[8]  * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9]  * wz + m[13];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (cw < s.nearW) s.allFront = false;
    if (!s.hasFirst) {
      s.f0 = cx; s.f1 = cy; s.f2 = cw;
      s.p0 = cx; s.p1 = cy; s.p2 = cw;
      s.hasFirst = true;
      s.hasPrev = true;
      return;
    }
    clipAndEmitClipSpaceSegment(s.ctx, s.vw, s.vh, s.pad, s.nearW, s.p0, s.p1, s.p2, cx, cy, cw, s);
    s.p0 = cx; s.p1 = cy; s.p2 = cw;
    return;
  }
  const p = s.cam.projectWorld(wx, wy, wz, _projTmp);
  if (!p || p.depth <= 10) {
    s.allFront = false;
    s.hasPrev = false;
    s.pen = false;
    return;
  }
  if (!s.hasFirst) {
    s.f0 = p.x; s.f1 = p.y; s.f2 = p.depth;
    s.hasFirst = true;
  }
  if (!s.hasPrev) {
    s.p0 = p.x; s.p1 = p.y; s.p2 = p.depth;
    s.hasPrev = true;
    return;
  }
  if (clipSegmentToRect(s.p0, s.p1, p.x, p.y, -s.pad, -s.pad, s.vw + s.pad, s.vh + s.pad, _segOut)) {
    const ex0 = _segOut[0], ey0 = _segOut[1], ex1 = _segOut[2], ey1 = _segOut[3];
    if (!s.pen || Math.abs(ex0 - s.lx) > 0.25 || Math.abs(ey0 - s.ly) > 0.25) {
      s.ctx.moveTo(ex0, ey0);
    }
    s.ctx.lineTo(ex1, ey1);
    s.lx = ex1; s.ly = ey1; s.pen = true; s.drew = true;
  } else {
    s.pen = false;
  }
  s.p0 = p.x; s.p1 = p.y; s.p2 = p.depth;
}

/** Добавляет точку в координатах атласа `[ax, ay]` на высоте `wy`. */
export function clipPathAtlas(ax, ay, wy = 0) {
  const cam = _stream.cam;
  clipPathWorld(ax - (cam?.cw || 0) * 0.5, wy, ay - (cam?.ch || 0) * 0.5);
}

/** Замыкает текущую ломаную к первой точке (через тот же 3D+2D клиппинг). */
export function clipPathClose() {
  const s = _stream;
  if (!s.hasFirst || !s.hasPrev) return;
  if (s.useMat) {
    clipAndEmitClipSpaceSegment(s.ctx, s.vw, s.vh, s.pad, s.nearW, s.p0, s.p1, s.p2, s.f0, s.f1, s.f2, s);
  } else if (clipSegmentToRect(s.p0, s.p1, s.f0, s.f1, -s.pad, -s.pad, s.vw + s.pad, s.vh + s.pad, _segOut)) {
    const ex0 = _segOut[0], ey0 = _segOut[1], ex1 = _segOut[2], ey1 = _segOut[3];
    if (!s.pen || Math.abs(ex0 - s.lx) > 0.25 || Math.abs(ey0 - s.ly) > 0.25) s.ctx.moveTo(ex0, ey0);
    s.ctx.lineTo(ex1, ey1);
    s.lx = ex1; s.ly = ey1; s.pen = true; s.drew = true;
  }
}

/** Завершает потоковую ломаную и возвращает `true`, если нарисован хотя бы один видимый сегмент. */
export function clipPathEnd() {
  return _stream.drew;
}

/** Возвращает `true`, если все вершины текущей потоковой ломаной находились перед ближней плоскостью. */
export function clipPathAllFront() {
  return _stream.allFront;
}

/** Рисует один 2D-отрезок (уже в экранных координатах), отсечённый по вьюпорту `[-pad, vw+pad] × [-pad, vh+pad]`. */
export function traceClippedScreenSegment(ctx, x0, y0, x1, y1, vw, vh, pad = CLIP_PAD_DEFAULT) {
  if (!clipSegmentToRect(x0, y0, x1, y1, -pad, -pad, vw + pad, vh + pad, _segOut)) return false;
  ctx.moveTo(_segOut[0], _segOut[1]);
  ctx.lineTo(_segOut[2], _segOut[3]);
  return true;
}

/** Рисует отсечённую по экрану 2D-ломаную из массива точек `[[x, y], ...]` или `[{x, y}, ...]`. */
export function traceClippedScreenPolyline(ctx, pts, vw, vh, { closed = false, pad = CLIP_PAD_DEFAULT } = {}) {
  const n = pts?.length || 0;
  if (n < 2) return false;
  const minX = -pad, minY = -pad, maxX = vw + pad, maxY = vh + pad;
  let pen = false, lx = 0, ly = 0, drew = false;
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const ax = Array.isArray(a) ? a[0] : a.x;
    const ay = Array.isArray(a) ? a[1] : a.y;
    const bx = Array.isArray(b) ? b[0] : b.x;
    const by = Array.isArray(b) ? b[1] : b.y;
    if (!clipSegmentToRect(ax, ay, bx, by, minX, minY, maxX, maxY, _segOut)) {
      pen = false;
      continue;
    }
    const ex0 = _segOut[0], ey0 = _segOut[1], ex1 = _segOut[2], ey1 = _segOut[3];
    if (!pen || Math.abs(ex0 - lx) > 0.25 || Math.abs(ey0 - ly) > 0.25) ctx.moveTo(ex0, ey0);
    ctx.lineTo(ex1, ey1);
    lx = ex1; ly = ey1; pen = true; drew = true;
  }
  return drew;
}

function shClipEdge(src, srcCount, dst, edge, bound) {
  if (srcCount < 3) return 0;
  let out = 0;
  let px = src[(srcCount - 1) * 2];
  let py = src[(srcCount - 1) * 2 + 1];
  let pIn = edge === 0 ? (px >= bound) : edge === 1 ? (px <= bound) : edge === 2 ? (py >= bound) : (py <= bound);
  for (let i = 0; i < srcCount; i++) {
    const cx = src[i * 2];
    const cy = src[i * 2 + 1];
    const cIn = edge === 0 ? (cx >= bound) : edge === 1 ? (cx <= bound) : edge === 2 ? (cy >= bound) : (cy <= bound);
    if (cIn !== pIn) {
      let ix, iy;
      if (edge === 0 || edge === 1) {
        const den = cx - px;
        const t = Math.abs(den) > 1e-9 ? (bound - px) / den : 0;
        ix = bound;
        iy = py + (cy - py) * t;
      } else {
        const den = cy - py;
        const t = Math.abs(den) > 1e-9 ? (bound - py) / den : 0;
        ix = px + (cx - px) * t;
        iy = bound;
      }
      dst[out * 2] = ix;
      dst[out * 2 + 1] = iy;
      out++;
    }
    if (cIn) {
      dst[out * 2] = cx;
      dst[out * 2 + 1] = cy;
      out++;
    }
    px = cx; py = cy; pIn = cIn;
  }
  return out;
}

/**
 * Проецирует и отсекает ЗАМКНУТЫЙ полигон (безопасно как для `ctx.fill()`, так и для пунктирного `ctx.stroke()`):
 * 1) 3D clip-space отсечение по ближней плоскости `cw >= nearW`
 * 2) 2D Sutherland-Hodgman отсечение по `[-pad, vw+pad] × [-pad, vh+pad]`
 * Все точки, переданные в `ctx.moveTo/lineTo`, гарантированно лежат внутри `[-pad, vw+pad] × [-pad, vh+pad]`.
 */
export function traceClippedPolygon(ctx, cam, pts, { isWorld = false, wy = 0, pad = CLIP_PAD_DEFAULT, nearW = CLIP_NEAR_W } = {}) {
  const n = pts?.length || 0;
  if (n < 3) return false;
  const vw = Math.max(1, Number(cam?.vw) || 1200);
  const vh = Math.max(1, Number(cam?.vh) || 720);
  const maxOut = (n + 12) * 2;
  ensureShCap(maxOut);

  let count = 0;
  if (hasViewProj(cam)) {
    const m = cam.viewProj;
    const halfW = isWorld ? 0 : (cam.cw || 0) * 0.5;
    const halfH = isWorld ? 0 : (cam.ch || 0) * 0.5;
    ensureClip3Cap(n);
    for (let i = 0; i < n; i++) {
      const pt = pts[i];
      const wx = isWorld ? pt[0] : (pt[0] - halfW);
      const y3 = isWorld ? pt[1] : wy;
      const wz = isWorld ? pt[2] : (pt[1] - halfH);
      const b = i * 3;
      _clip3Buf[b]     = m[0] * wx + m[4] * y3 + m[8]  * wz + m[12];
      _clip3Buf[b + 1] = m[1] * wx + m[5] * y3 + m[9]  * wz + m[13];
      _clip3Buf[b + 2] = m[3] * wx + m[7] * y3 + m[11] * wz + m[15];
    }
    let px = _clip3Buf[(n - 1) * 3];
    let py = _clip3Buf[(n - 1) * 3 + 1];
    let pw = _clip3Buf[(n - 1) * 3 + 2];
    let pIn = pw >= nearW;
    for (let i = 0; i < n; i++) {
      const b = i * 3;
      const cx = _clip3Buf[b], cy = _clip3Buf[b + 1], cw = _clip3Buf[b + 2];
      const cIn = cw >= nearW;
      if (cIn !== pIn) {
        const t = (nearW - pw) / (cw - pw);
        const ix = px + (cx - px) * t;
        const iy = py + (cy - py) * t;
        const inv = 1 / nearW;
        _shA[count * 2]     = (ix * inv * 0.5 + 0.5) * vw;
        _shA[count * 2 + 1] = (0.5 - iy * inv * 0.5) * vh;
        count++;
      }
      if (cIn) {
        const inv = 1 / cw;
        _shA[count * 2]     = (cx * inv * 0.5 + 0.5) * vw;
        _shA[count * 2 + 1] = (0.5 - cy * inv * 0.5) * vh;
        count++;
      }
      px = cx; py = cy; pw = cw; pIn = cIn;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const pt = pts[i];
      const pr = isWorld
        ? cam.projectWorld(pt[0], pt[1], pt[2], _projTmp)
        : cam.projectAtlas(pt[0], pt[1], wy, _projTmp);
      if (!pr || pr.depth <= 10 || !Number.isFinite(pr.x) || !Number.isFinite(pr.y)) continue;
      _shA[count * 2] = pr.x;
      _shA[count * 2 + 1] = pr.y;
      count++;
    }
  }

  if (count < 3) return false;
  ensureShCap(count + 16);
  count = shClipEdge(_shA, count, _shB, 0, -pad);
  if (count < 3) return false;
  ensureShCap(count + 16);
  count = shClipEdge(_shB, count, _shA, 1, vw + pad);
  if (count < 3) return false;
  ensureShCap(count + 16);
  count = shClipEdge(_shA, count, _shB, 2, -pad);
  if (count < 3) return false;
  ensureShCap(count + 16);
  count = shClipEdge(_shB, count, _shA, 3, vh + pad);
  if (count < 3) return false;

  ctx.moveTo(_shA[0], _shA[1]);
  for (let i = 1; i < count; i++) {
    ctx.lineTo(_shA[i * 2], _shA[i * 2 + 1]);
  }
  ctx.closePath();
  return true;
}
