// module/apps/sector/overlay2d/primitives.mjs
// Базовые 2D-примитивы гололита: LOD-кривая, сплайны, трекинг/дуговой текст, глифы ролей и кораблей, плашки и курсы.

import { bbox } from "../geometry.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import {
  clipSegmentToRect, clipPathBegin, clipPathBreak, clipPathWorld, clipPathAtlas,
  clipPathClose, clipPathEnd, clipPathAllFront,
  traceClippedScreenSegment, traceClippedScreenPolyline, traceClippedPolygon
} from "./clip-2d.mjs";

export {
  clipSegmentToRect, clipPathBegin, clipPathBreak, clipPathWorld, clipPathAtlas,
  clipPathClose, clipPathEnd, clipPathAllFront,
  traceClippedScreenSegment, traceClippedScreenPolyline, traceClippedPolygon
};

export const FONT_DISPLAY = '"WH Cormorant SC", "WH Forum", Georgia, serif';
export const FONT_UI = '"WH Oswald", "IBM Plex Sans", system-ui, sans-serif';
export const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export const ROLE_MICRO_LABEL = {
  capital: "СТОЛИЦА",
  hive: "УЛЕЙ",
  forge: "КУЗНИЦА",
  fortress: "КРЕПОСТЬ",
  shrine: "СВЯТЫНЯ",
  shipyard: "ВЕРФЬ",
  beacon: "МАЯК",
  agri: "АГРОМИР",
  pirate: "РЕЙДЕРЫ",
  xenos: "КСЕНОСЫ",
  chaos: "СКВЕРНА",
  lost: "ПАВШИЙ"
};

/** 4-ступенчатый прогрессивный Zoom-LOD по доле видимой ширины сектора `viewRatio`. */
export function computeZoomLod(viewRatio, { editing = false } = {}) {
  const vr = Number.isFinite(viewRatio) ? viewRatio : 1.0;
  if (editing) {
    return {
      viewRatio: vr,
      tier: 4,
      subsectorAlpha: 0.78,
      subsectorScale: 1.0,
      keyWorldAlpha: 1.0,
      systemAlpha: 1.0,
      zoneAlpha: 1.0,
      mapLabelAlpha: 1.0,
      badgeAlpha: 1.0,
      closeDetailAlpha: 1.0
    };
  }
  const invSmooth = (eFar, eNear, x) => 1 - smoothstep(eNear, eFar, x);
  const keyWorldAlpha = invSmooth(0.94, 0.74, vr);
  const zoneAlpha = invSmooth(0.84, 0.60, vr);
  const systemAlpha = invSmooth(0.76, 0.52, vr);
  const mapLabelAlpha = invSmooth(0.82, 0.58, vr);
  const badgeAlpha = invSmooth(0.70, 0.46, vr);
  const closeDetailAlpha = invSmooth(0.52, 0.30, vr);
  const subsectorAlpha = 0.38 + smoothstep(0.42, 0.86, vr) * 0.58;
  const subsectorScale = 0.94 + smoothstep(0.55, 1.05, vr) * 0.28;
  const tier = vr >= 0.90 ? 1 : vr >= 0.70 ? 2 : vr >= 0.48 ? 3 : 4;
  return {
    viewRatio: vr,
    tier,
    subsectorAlpha,
    subsectorScale,
    keyWorldAlpha,
    systemAlpha,
    zoneAlpha,
    mapLabelAlpha,
    badgeAlpha,
    closeDetailAlpha
  };
}

/** Расстояние от точки (px, py) до отрезка (x1, y1)-(x2, y2). */
export function pointSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sampleClosedPoly(poly, stepsPerSeg = 6) {
  const n = poly?.length || 0;
  if (n < 3) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n];
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const p3 = poly[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg, mt = 1 - t;
      const x = mt * mt * mt * p1[0] + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p2[0];
      const y = mt * mt * mt * p1[1] + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p2[1];
      out.push([x, y]);
    }
  }
  return out;
}

const _SMOOTH_POLY_CACHE = new WeakMap();
const _BBOX_CACHE = new WeakMap();
const _polyScratch = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

/** Кэшированный O(1) AABB полигона с проверкой длины и крайних вершин. */
export function cachedPolyBbox(poly) {
  if (!Array.isArray(poly) || !poly.length) return { x: 0, y: 0, x2: 0, y2: 0, w: 0, h: 0 };
  const n = poly.length;
  const x0 = poly[0]?.[0], y0 = poly[0]?.[1];
  const xn = poly[n - 1]?.[0], yn = poly[n - 1]?.[1];
  let cached = _BBOX_CACHE.get(poly);
  if (!cached || cached.len !== n || cached.x0 !== x0 || cached.y0 !== y0 || cached.xn !== xn || cached.yn !== yn) {
    cached = { len: n, x0, y0, xn, yn, box: bbox(poly) };
    _BBOX_CACHE.set(poly, cached);
  }
  return cached.box;
}

/** Кэшированная сглаженная кривая полигона (0 аллокаций на кадр при зуме!). */
export function getSmoothPoly(poly, stepsPerSeg = 5) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  let cached = _SMOOTH_POLY_CACHE.get(poly);
  if (!cached || cached.len !== poly.length || cached.steps !== stepsPerSeg) {
    cached = { len: poly.length, steps: stepsPerSeg, pts: sampleClosedPoly(poly, stepsPerSeg) };
    _SMOOTH_POLY_CACHE.set(poly, cached);
  }
  return cached.pts;
}

/** Проецирует полигон атласа на экран с 3D near-plane + 2D viewport отсечением и строит путь Canvas2D. */
export function traceProjectedPoly(ctx, cam, poly, smooth = true) {
  const pts = smooth ? getSmoothPoly(poly, 5) : poly;
  if (!pts.length) return false;
  return traceClippedPolygon(ctx, cam, pts, { isWorld: false, wy: 0 });
}

/** Поднимает светлоту hex-цвета к светлой слоновой кости (или холодному серебру в ночных темах). */
export function liftReadableHex(hex, amount = 0.56, cool = false) {
  const m = String(hex || "").trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return cool ? "#edf5ff" : "#f4eee0";
  const v = parseInt(m[1], 16);
  const tr = cool ? 236 : 248;
  const tg = cool ? 245 : 242;
  const tb = cool ? 255 : 228;
  const r = Math.round(((v >> 16) & 255) * (1 - amount) + tr * amount);
  const g = Math.round(((v >> 8) & 255) * (1 - amount) + tg * amount);
  const b = Math.round((v & 255) * (1 - amount) + tb * amount);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Быстрый текст с трекингом (нативный letterSpacing = 1 draw call) и чёткой тёмной обводкой. */
export function drawTrackedText(ctx, text, x, y, tracking = 0, align = "center", outline = null, outlineW = 3.8) {
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
  }
  const hasNativeSpacing = "letterSpacing" in ctx;
  if (!tracking || Math.abs(tracking) < 0.2 || hasNativeSpacing) {
    const prevSp = hasNativeSpacing ? ctx.letterSpacing : "";
    if (hasNativeSpacing && tracking && Math.abs(tracking) >= 0.2) {
      ctx.letterSpacing = `${tracking.toFixed(2)}px`;
    }
    ctx.textAlign = align;
    if (outline) ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    if (hasNativeSpacing && prevSp !== ctx.letterSpacing) ctx.letterSpacing = prevSp || "0px";
    return;
  }
  const chars = Array.from(text);
  let total = 0;
  const widths = chars.map(ch => {
    const w = ctx.measureText(ch).width;
    total += w;
    return w;
  });
  total += tracking * Math.max(0, chars.length - 1);
  let cx = align === "center" ? x - total * 0.5 : align === "right" ? x - total : x;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    if (outline) ctx.strokeText(chars[i], cx, y);
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
}

const _charWidthCache = new Map();
function _measureCharWidth(ctx, ch) {
  const key = `${ctx.font}\0${ch}`;
  let w = _charWidthCache.get(key);
  if (w === undefined) {
    w = ctx.measureText(ch).width;
    if (_charWidthCache.size > 2048) _charWidthCache.clear();
    _charWidthCache.set(key, w);
  }
  return w;
}

export const LABEL_CURVE_MAX = 110;

export function clampLabelCurve(v, snapZero = false) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(-LABEL_CURVE_MAX, Math.min(LABEL_CURVE_MAX, n));
  return (snapZero && Math.abs(clamped) < 3) ? 0 : Math.round(clamped * 10) / 10;
}

export function clampLabelAngle(v, snapZero = false) {
  let n = Number(v);
  if (!Number.isFinite(n)) return 0;
  while (n > 180) n -= 360;
  while (n < -180) n += 360;
  return (snapZero && Math.abs(n) < 3) ? 0 : Math.round(n * 10) / 10;
}

/**
 * Геометрия манипуляторов и хит-теста для настраиваемой дуговой/повёрнутой подписи.
 * Координаты `cx, cy` — центр опорной точки подписи в экранных или SVG-единицах.
 */
export function computeArcLabelGeometry(cx, cy, totalW, curveLift = 0, angleDeg = 0, scale = 1) {
  const halfW = Math.max(24 * scale, totalW * 0.5);
  const rad = (Number(angleDeg) || 0) * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lift = Math.max(-LABEL_CURVE_MAX, Math.min(LABEL_CURVE_MAX, Number(curveLift) || 0));
  const scaledLift = lift * scale;
  const toWorld = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
  // Локальные оси: вдоль текста (cos, sin), вверх по нормали (sin, -cos)
  const curveLocalY = -(22 * scale + scaledLift * 0.55);
  const curvePt = toWorld(0, curveLocalY);
  const stemBase = toWorld(0, 0);
  const rotLocalX = halfW + 18 * scale;
  const rotLocalY = Math.abs(scaledLift) >= 2 * scale ? Math.sign(scaledLift) * Math.min(Math.abs(scaledLift), halfW * 0.72) : 0;
  const rotPt = toWorld(rotLocalX, rotLocalY);
  const rotStem = toWorld(halfW + 3 * scale, rotLocalY);
  const movePt = toWorld(-(halfW + 18 * scale), rotLocalY);
  return {
    cx, cy, halfW, curveLift: lift, angleDeg: Number(angleDeg) || 0, angleRad: rad,
    cos, sin,
    upNormal: [sin, -cos],
    curveHandle: { x: curvePt[0], y: curvePt[1], baseX: stemBase[0], baseY: stemBase[1] },
    rotHandle: { x: rotPt[0], y: rotPt[1], baseX: rotStem[0], baseY: rotStem[1] },
    moveHandle: { x: movePt[0], y: movePt[1] },
    toWorld
  };
}

/** Проверяет попадание экранной точки `(px, py)` в повёрнутую и/или изогнутую подпись. */
export function hitArcLabel(px, py, rec) {
  if (!rec) return false;
  const dx = px - rec.cx;
  const dy = py - rec.cy;
  const rad = -(Number(rec.angle) || 0) * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const hw = Math.max(24, (rec.w || 60) * 0.5) + 8;
  if (Math.abs(lx) > hw) return false;
  const hh = Math.max(11, (rec.h || 18) * 0.5) + 6;
  const lift = Number(rec.curve) || 0;
  let arcY = 0;
  if (Math.abs(lift) >= 2) {
    const t = Math.min(1, Math.abs(lx) / Math.max(24, hw - 8));
    arcY = lift * t * t;
  }
  return Math.abs(ly - arcY) <= hh + (rec.extraH || 0);
}

const _arcLabelCache = new Map();
const MAX_ARC_LABEL_CACHE = 48;

export function clearArcLabelCache() {
  for (const entry of _arcLabelCache.values()) {
    if (entry?.canvas) { entry.canvas.width = 0; entry.canvas.height = 0; }
  }
  _arcLabelCache.clear();
}

function _drawArcGlyphs(targetCtx, chars, widths, totalW, tracking, R, sign, centerY, outline) {
  let acc = -totalW * 0.5;
  targetCtx.textAlign = "center";
  for (let i = 0; i < chars.length; i++) {
    const mid = acc + widths[i] * 0.5;
    const ang = (mid / R) * sign;
    targetCtx.save();
    targetCtx.translate(Math.sin(ang) * R * sign, centerY - Math.cos(ang) * R * sign);
    targetCtx.rotate(ang);
    if (outline) targetCtx.strokeText(chars[i], 0, 0);
    targetCtx.fillText(chars[i], 0, 0);
    targetCtx.restore();
    acc += widths[i] + tracking;
  }
}

/** Текст вдоль плавной дуги (субсекторы, зоны, подписи) с поддержкой произвольного изгиба, поворота и LRU-спрайтом. */
export function drawArcedTitle(ctx, text, cx, cy, tracking = 2, curveLift = 16, outline = null, outlineW = 3.4, angleDeg = 0) {
  const raw = String(text ?? "");
  const rad = (Number(angleDeg) || 0) * Math.PI / 180;
  const absLift = Math.abs(Number(curveLift) || 0);
  ctx.save();
  ctx.translate(cx, cy);
  if (Math.abs(rad) > 0.0005) ctx.rotate(rad);

  if (absLift < 2 || raw.length < 3) {
    drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
    ctx.restore();
    return;
  }

  const fontStr = String(ctx.font || "600 14px sans-serif");
  const fontMatch = fontStr.match(/(\d+(?:\.\d+)?)px/);
  const estFs = fontMatch ? parseFloat(fontMatch[1]) : 14;
  if (typeof document !== "undefined" && typeof ctx.fillStyle === "string" && estFs > 0.5) {
    const REF_FS = 22;
    const sc = estFs / REF_FS;
    const refFont = fontMatch ? fontStr.replace(/(\d+(?:\.\d+)?)px/, `${REF_FS}px`) : fontStr;
    const qTrack = Math.round((tracking / sc) * 2) / 2;
    const qLift = Math.round(absLift * 2) / 2;
    const qOutW = outline ? Math.round(outlineW * 2) / 2 : 0;
    const sprDpr = 1.5;
    const sign = curveLift > 0 ? 1 : -1;
    const key = `${refFont}|${ctx.fillStyle}|${outline || ""}|${qOutW}|${qTrack}|${sign * qLift}|${raw}`;
    let spr = _arcLabelCache.get(key);
    if (spr) {
      _arcLabelCache.delete(key);
      _arcLabelCache.set(key, spr);
      if (!spr.canvas || spr.totalW * sc < 28) {
        drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
      } else {
        ctx.drawImage(spr.canvas, spr.minX * sc, spr.minY * sc, spr.w * sc, spr.h * sc);
      }
      ctx.restore();
      return;
    }

    const chars = Array.from(raw);
    if (chars.length < 3) {
      drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
      ctx.restore();
      return;
    }
    const oc = document.createElement("canvas");
    const mctx = oc.getContext("2d");
    if (mctx) {
      mctx.font = refFont;
      const widths = chars.map(ch => _measureCharWidth(mctx, ch));
      const totalW = widths.reduce((a, b) => a + b, 0) + qTrack * (chars.length - 1);
      if (totalW < 18) {
        oc.width = 0; oc.height = 0;
        _arcLabelCache.set(key, { canvas: null, totalW });
        drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
        ctx.restore();
        return;
      }
      const effLift = Math.min(qLift, totalW * 0.44);
      const R = (totalW * totalW) / (8 * effLift) + effLift * 0.5;
      const centerY = sign * R;
      const endY = sign * (R - Math.cos((totalW * 0.5) / R) * R);
      const pad = Math.ceil(REF_FS * 1.15 + qOutW + 6);
      const minX = -totalW * 0.5 - pad;
      const maxX = totalW * 0.5 + pad;
      const minY = Math.min(0, endY) - pad;
      const maxY = Math.max(0, endY) + pad;
      const w = Math.max(4, Math.ceil(maxX - minX));
      const h = Math.max(4, Math.ceil(maxY - minY));
      oc.width = Math.round(w * sprDpr);
      oc.height = Math.round(h * sprDpr);
      const octx = oc.getContext("2d");
      if (octx) {
        octx.setTransform(sprDpr, 0, 0, sprDpr, -minX * sprDpr, -minY * sprDpr);
        octx.font = refFont;
        octx.fillStyle = ctx.fillStyle;
        octx.textBaseline = ctx.textBaseline || "middle";
        if (outline) {
          octx.strokeStyle = outline;
          octx.lineWidth = qOutW;
          octx.lineJoin = "round";
          octx.miterLimit = 2;
        }
        _drawArcGlyphs(octx, chars, widths, totalW, qTrack, R, sign, centerY, outline);
        spr = { canvas: oc, minX, minY, w, h, totalW };
        _arcLabelCache.set(key, spr);
        while (_arcLabelCache.size > MAX_ARC_LABEL_CACHE) {
          const fk = _arcLabelCache.keys().next().value;
          const ev = _arcLabelCache.get(fk);
          _arcLabelCache.delete(fk);
          if (ev?.canvas) { ev.canvas.width = 0; ev.canvas.height = 0; }
        }
        if (!spr.canvas || spr.totalW * sc < 28) {
          drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
        } else {
          ctx.drawImage(spr.canvas, spr.minX * sc, spr.minY * sc, spr.w * sc, spr.h * sc);
        }
        ctx.restore();
        return;
      }
    }
  }

  const chars = Array.from(raw);
  if (chars.length < 3) {
    drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
    ctx.restore();
    return;
  }
  const widths = chars.map(ch => _measureCharWidth(ctx, ch));
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  if (totalW < 28) {
    drawTrackedText(ctx, raw, 0, 0, tracking, "center", outline, outlineW);
    ctx.restore();
    return;
  }
  const effLift = Math.min(absLift, totalW * 0.44);
  const R = (totalW * totalW) / (8 * effLift) + effLift * 0.5;
  const sign = curveLift > 0 ? 1 : -1;
  const centerY = sign * R;
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
  }
  _drawArcGlyphs(ctx, chars, widths, totalW, tracking, R, sign, centerY, outline);
  ctx.restore();
}

/** Рисует чёткий векторный готический глиф специализации мира в экранных пикселях. */
export function drawRoleGlyph(ctx, role, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (role) {
    case "capital":
    case "key": {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const inner = r * 0.42;
        const outer = i % 2 === 0 ? r * 1.18 : r * 0.84;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "forge": {
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i * Math.PI) / teeth;
        const rr = i % 2 === 0 ? r * 0.96 : r * 0.68;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "hive": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.62);
      ctx.lineTo(-r * 0.50, -r * 0.25);
      ctx.lineTo(-r * 0.28, r * 0.22);
      ctx.lineTo(0, -r * 0.96);
      ctx.lineTo(r * 0.28, r * 0.22);
      ctx.lineTo(r * 0.50, -r * 0.25);
      ctx.lineTo(r * 0.72, r * 0.62);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case "fortress": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, -r * 0.64);
      ctx.lineTo(r * 0.68, -r * 0.64);
      ctx.lineTo(r * 0.68, r * 0.08);
      ctx.lineTo(0, r * 0.88);
      ctx.lineTo(-r * 0.68, r * 0.08);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42); ctx.lineTo(0, r * 0.44);
      ctx.moveTo(-r * 0.34, -r * 0.08); ctx.lineTo(r * 0.34, -r * 0.08);
      ctx.stroke();
      break;
    }
    case "shrine": {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92); ctx.lineTo(0, r * 0.92);
      ctx.moveTo(-r * 0.66, -r * 0.22); ctx.lineTo(r * 0.66, -r * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.22, r * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "shipyard": {
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42); ctx.lineTo(0, r * 0.76);
      ctx.moveTo(-r * 0.46, -r * 0.16); ctx.lineTo(r * 0.46, -r * 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.62, 0.25, Math.PI - 0.25);
      ctx.stroke();
      break;
    }
    case "beacon": {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rr = i % 2 === 0 ? r * 1.04 : r * 0.44;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case "agri": {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.72);
      ctx.quadraticCurveTo(-r * 0.85, r * 0.12, -r * 0.46, -r * 0.68);
      ctx.quadraticCurveTo(0, -r * 0.28, 0, r * 0.72);
      ctx.quadraticCurveTo(r * 0.85, r * 0.12, r * 0.46, -r * 0.68);
      ctx.quadraticCurveTo(0, -r * 0.28, 0, r * 0.72);
      ctx.stroke();
      break;
    }
    case "pirate": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, -r * 0.68); ctx.lineTo(r * 0.68, r * 0.68);
      ctx.moveTo(r * 0.68, -r * 0.68); ctx.lineTo(-r * 0.68, r * 0.68);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.75); ctx.lineTo(r * 0.36, 0); ctx.lineTo(0, r * 0.75); ctx.lineTo(-r * 0.36, 0); ctx.closePath();
      ctx.stroke();
      break;
    }
    case "xenos": {
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "chaos": {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const len = i % 2 === 0 ? r * 1.0 : r * 0.76;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "lost": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, -r * 0.56); ctx.lineTo(r * 0.56, r * 0.56);
      ctx.moveTo(r * 0.56, -r * 0.56); ctx.lineTo(-r * 0.56, r * 0.56);
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.76);
      ctx.lineTo(r * 0.76, 0);
      ctx.lineTo(0, r * 0.76);
      ctx.lineTo(-r * 0.76, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

const RAIDER_RE = /ноч|полумрак|хаос|рейдер|корсар|пират|пожират|кров|чум|варп|ерет|night|chaos|raider|corsair/i;
const MECH_RE = /механикус|кузн|ковчег|магос|омнисс|mechanicus|forge|ark/i;
const XENOS_RE = /эльдар|аэльдар|друкхар|корсар|ксенос|тау|некрон|aeldari|drukhari|eldar|xenos|tau/i;

/** Определяет фракционный силуэт корабля для 2D/3D карт. */
export function resolveShipFactionKind(f) {
  const txt = `${f?.name || ""} ${f?.actor?.system?.shipClass || ""} ${f?.actor?.system?.faction || ""}`;
  if (XENOS_RE.test(txt)) return "xenos";
  if (MECH_RE.test(txt)) return "mechanicus";
  if (f?.rel === "enemy" || RAIDER_RE.test(txt)) return "raider";
  return "imperial";
}

/** Рисует чёткий фракционный силуэт космического корабля 40k. */
export function drawShipGlyph(ctx, x, y, r, kindOrRaider, color, rot = -0.48) {
  const kind = typeof kindOrRaider === "string" ? kindOrRaider : (kindOrRaider ? "raider" : "imperial");
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = "#fff8e8";
  ctx.lineWidth = 0.92;
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (kind === "raider") {
    ctx.moveTo(r * 1.28, 0);
    ctx.lineTo(r * 0.42, -r * 0.24);
    ctx.lineTo(-r * 0.16, -r * 0.88);
    ctx.lineTo(-r * 0.92, -r * 1.02);
    ctx.lineTo(-r * 0.44, -r * 0.22);
    ctx.lineTo(-r * 0.86, 0);
    ctx.lineTo(-r * 0.44, r * 0.22);
    ctx.lineTo(-r * 0.92, r * 1.02);
    ctx.lineTo(-r * 0.16, r * 0.88);
    ctx.lineTo(r * 0.42, r * 0.24);
  } else if (kind === "mechanicus") {
    ctx.moveTo(r * 1.16, -r * 0.28);
    ctx.lineTo(r * 0.72, -r * 0.14);
    ctx.lineTo(r * 0.72, r * 0.14);
    ctx.lineTo(r * 1.16, r * 0.28);
    ctx.lineTo(r * 0.56, r * 0.54);
    ctx.lineTo(-r * 0.15, r * 0.76);
    ctx.lineTo(-r * 0.92, r * 0.58);
    ctx.lineTo(-r * 0.78, 0);
    ctx.lineTo(-r * 0.92, -r * 0.58);
    ctx.lineTo(-r * 0.15, -r * 0.76);
    ctx.lineTo(r * 0.56, -r * 0.54);
  } else if (kind === "xenos") {
    ctx.moveTo(r * 1.32, 0);
    ctx.quadraticCurveTo(r * 0.24, -r * 0.26, -r * 0.78, -r * 1.06);
    ctx.quadraticCurveTo(-r * 0.36, -r * 0.28, -r * 0.84, 0);
    ctx.quadraticCurveTo(-r * 0.36, r * 0.28, -r * 0.78, r * 1.06);
    ctx.quadraticCurveTo(r * 0.24, r * 0.26, r * 1.32, 0);
  } else {
    ctx.moveTo(r * 1.24, 0);
    ctx.lineTo(r * 0.54, -r * 0.26);
    ctx.lineTo(r * 0.20, -r * 0.42);
    ctx.lineTo(-r * 0.26, -r * 0.82);
    ctx.lineTo(-r * 0.54, -r * 0.58);
    ctx.lineTo(-r * 0.92, -r * 0.46);
    ctx.lineTo(-r * 0.74, 0);
    ctx.lineTo(-r * 0.92, r * 0.46);
    ctx.lineTo(-r * 0.54, r * 0.58);
    ctx.lineTo(-r * 0.26, r * 0.82);
    ctx.lineTo(r * 0.20, r * 0.42);
    ctx.lineTo(r * 0.54, r * 0.26);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(180, 236, 255, 0.92)";
  ctx.beginPath();
  ctx.arc(-r * 0.82, 0, Math.max(1.2, r * 0.19), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Рисует кинематографический варп-разрыв (портал входа/выхода из Имматериума). */
export function drawWarpTearFx(ctx, x, y, radius, phase, intensity, isExit = false) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  const outerCol = isExit ? "rgba(255, 224, 146," : "rgba(220, 74, 198,";
  const innerCol = isExit ? "rgba(255, 246, 220," : "rgba(154, 72, 245,";
  ctx.strokeStyle = `${outerCol} ${(0.72 * intensity).toFixed(3)})`;
  ctx.lineWidth = isExit ? 2.2 : 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `${innerCol} ${(0.28 * intensity).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(255, 214, 246, ${(0.86 * intensity).toFixed(3)})`;
  ctx.lineWidth = 1.15;
  for (let k = 0; k < 6; k++) {
    const a = phase * (isExit ? 1.4 : -2.2) + (k * Math.PI) / 3;
    const r0 = radius * 0.35;
    const r1 = radius * (0.85 + 0.32 * Math.sin(phase * 9 + k * 2.1));
    const midA = a + 0.22 * Math.sin(phase * 13 + k);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(midA) * (r0 + r1) * 0.5, Math.sin(midA) * (r0 + r1) * 0.5);
    ctx.lineTo(Math.cos(a + 0.08) * r1, Math.sin(a + 0.08) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPill(ov, ctx, text, cx, cy, borderColor, bg, fontSize = 10.5) {
  ctx.save();
  const fontStr = `600 ${fontSize}px ${FONT_MONO}`;
  ctx.font = fontStr;
  const tw = ov._measureText(ctx, text, fontStr);
  const pw = tw + 12, ph = fontSize + 7;
  ctx.fillStyle = bg;
  ctx.strokeStyle = hexToRgba(borderColor, 0.8);
  ctx.lineWidth = 1.0;
  ctx.fillRect(cx - pw * 0.5, cy - ph * 0.5, pw, ph);
  ctx.strokeRect(cx - pw * 0.5 + 0.5, cy - ph * 0.5 + 0.5, pw - 1, ph - 1);
  ctx.fillStyle = "#f7eed8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

export function drawShipTag(ov, ctx, name, x, y, color, active) {
  ctx.save();
  const fontStr = `700 11px ${FONT_UI}`;
  ctx.font = fontStr;
  const txt = String(name || "").toUpperCase();
  const tw = ov._measureText(ctx, txt, fontStr);
  const pw = tw + 24, ph = 21;
  const y0 = y - ph * 0.5;
  const hiCol = liftReadableHex(color, 0.30, false);

  ctx.fillStyle = active ? "rgba(6, 10, 20, 0.96)" : "rgba(5, 9, 17, 0.90)";
  ctx.strokeStyle = hexToRgba(active ? hiCol : color, active ? 0.96 : 0.72);
  ctx.lineWidth = active ? 1.35 : 1.05;
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x + 1, y - 4.5);
  ctx.lineTo(x + 1, y0);
  ctx.lineTo(x + pw, y0);
  ctx.lineTo(x + pw, y0 + ph);
  ctx.lineTo(x + 1, y0 + ph);
  ctx.lineTo(x + 1, y + 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hiCol;
  ctx.fillRect(x + 1.5, y0 + 1.5, 4, ph - 3);
  ctx.beginPath();
  ctx.arc(x + 11, y, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = active ? "#ffffff" : "#f4ebd6";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(txt, x + 17, y + 0.5);
  ctx.restore();
  return pw;
}

export function drawCourseLegs(ov, ctx, cam, legs, nodes, routeByPair, { direct, color, dashShift, showTags, preview = false, nodeYFn = null }) {
  let endPr = null;
  ctx.save();
  for (const l of legs) {
    const pa = nodes[l.a]?.pos, pb = nodes[l.b]?.pos;
    if (!pa || !pb) continue;
    const yA = nodeYFn ? nodeYFn(nodes[l.a]) : 0;
    const yB = nodeYFn ? nodeYFn(nodes[l.b]) : 0;
    const hitR = !direct ? routeByPair.get(`${l.a}|${l.b}`) : null;
    const steps = hitR ? 16 : 6;
    ctx.beginPath();
    clipPathBegin(ctx, cam);
    let midPr = null;
    const midIdx = steps >> 1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, mt = 1 - t;
      const ax = hitR ? (mt * mt * pa[0] + 2 * mt * t * hitR.cx + t * t * pb[0]) : (pa[0] + (pb[0] - pa[0]) * t);
      const ay = hitR ? (mt * mt * pa[1] + 2 * mt * t * hitR.cy + t * t * pb[1]) : (pa[1] + (pb[1] - pa[1]) * t);
      const wy = hitR
        ? (mt * mt * yA + 2 * mt * t * (Math.max(yA, yB) + 28) + t * t * yB)
        : (yA + (yB - yA) * t);
      clipPathAtlas(ax, ay, wy);
      if (i === midIdx) {
        const mp = cam.projectAtlas(ax, ay, wy);
        if (mp.visible && mp.depth > 10) midPr = mp;
      } else if (i === steps) {
        const ep = cam.projectAtlas(ax, ay, wy);
        if (ep.visible && ep.depth > 10) endPr = ep;
      }
    }
    if (!clipPathEnd()) continue;

    ctx.strokeStyle = hexToRgba(color, preview ? 0.22 : 0.28);
    ctx.lineWidth = 6.5;
    ctx.setLineDash([]);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = preview ? 1.8 : 2.3;
    ctx.setLineDash(direct ? [5, 5] : [9, 6]);
    ctx.lineDashOffset = dashShift;
    ctx.stroke();

    if (showTags && l.formula && midPr) {
      const txt = `${l.formula} сут.${l.hazards?.length ? " ⚠" : ""}`;
      drawPill(ov, ctx, txt, midPr.x, midPr.y - 13, color, "rgba(6, 10, 18, 0.92)");
    }
  }
  if (endPr && !preview) {
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(endPr.x, endPr.y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Проверяет, заморожена ли подпись объекта атласа (`subsector`, `zone`, `label`). */
export function isAtlasLabelLocked(A, kind, id) {
  if (!A || !kind || !id) return false;
  const list = kind === "subsector" ? A.subsectors
    : kind === "zone" ? A.zones
    : kind === "label" ? A.labels
    : null;
  const obj = Array.isArray(list) ? list.find(x => x?.id === id) : null;
  return Boolean(obj?.labelLocked);
}

/**
 * Разрешено ли прямо сейчас перетаскивать/гнуть/поворачивать подпись на карте:
 * объект должен быть УЖЕ выбран (`sel`) и его подпись не должна быть заморожена (`labelLocked`).
 */
export function canDragAtlasLabel(A, sel, kind, id) {
  if (!sel || !kind || !id) return false;
  if (sel.kind !== kind || sel.id !== id) return false;
  return !isAtlasLabelLocked(A, kind, id);
}
