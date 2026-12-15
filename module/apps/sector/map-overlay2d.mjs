// module/apps/sector/map-overlay2d.mjs
// Чёткий 2D-векторный оверлей поверх WebGL2 в нативном DPR: маршруты, готические глифы систем,
// LOD-подписи с анти-коллизией, флот, тактические слои, редактор ГМа и точный хит-тест.

import { fleetList, legFormula } from "../sector-fleet.mjs";
import {
  STAR_COLOR, ZONE_KINDS, ROUTE_KINDS,
  D, RT, editing, findShape, atlasSize, mergedProtectorateAtlas
} from "./state-storage.mjs";
import { dist, inPoly, bbox } from "./geometry.mjs";
import { warpRouteArchHeight } from "./warp-routes-gl.mjs";
import { sectorBodyScreenRadius } from "./sector-bodies-gl.mjs";
import { hexToRgba, resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";
import { routeCurve, XENOS_VARIANTS, TERRITORY_VARIANTS } from "./map-backdrop.mjs";
import { getProtEng } from "./protectorate-tab.mjs";
import { strokeToRibbonPoly, ellipseToPoly, polyCentroid, translatePoly } from "./editor-shapes.mjs";

const FONT_DISPLAY = '"WH Cinzel", "Cormorant Garamond", Georgia, serif';
const FONT_UI = '"WH Oswald", "IBM Plex Sans", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

const ROLE_MICRO_LABEL = {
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

/**
 * 4-ступенчатый прогрессивный Zoom-LOD по доле видимой ширины сектора `viewRatio`.
 * На отдалении (>= 0.92) видны только названия субсекторов и корабли;
 * при приближении плавно проявляются ключевые миры → все системы и зоны → значки ролей → микро-детали.
 */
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
function pointSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Замкнутый сглаженный сплайн Catmull-Rom в 2D-координатах атласа для проекции. */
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

/** Кэшированная сглаженная кривая полигона (0 аллокаций на кадр при зуме!). */
function getSmoothPoly(poly, stepsPerSeg = 5) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  let cached = _SMOOTH_POLY_CACHE.get(poly);
  if (!cached || cached.len !== poly.length || cached.steps !== stepsPerSeg) {
    cached = { len: poly.length, steps: stepsPerSeg, pts: sampleClosedPoly(poly, stepsPerSeg) };
    _SMOOTH_POLY_CACHE.set(poly, cached);
  }
  return cached.pts;
}

/** Проецирует полигон атласа на экран и строит путь Canvas2D. */
function traceProjectedPoly(ctx, cam, poly, smooth = true) {
  const pts = smooth ? getSmoothPoly(poly, 5) : poly;
  if (!pts.length) return false;
  let started = false;
  for (let i = 0; i < pts.length; i++) {
    const p = cam.projectAtlas(pts[i][0], pts[i][1], 0);
    if (p.depth <= 10) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  if (started) ctx.closePath();
  return started;
}

/** Поднимает светлоту hex-цвета к светлой слоновой кости (или холодному серебру в ночных темах) для высокого контраста. */
function liftReadableHex(hex, amount = 0.56, cool = false) {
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

/** Быстрый текст с трекингом (нативный letterSpacing = 1 draw call вместо посимвольного цикла) и чёткой тёмной обводкой без тормозного shadowBlur. */
function drawTrackedText(ctx, text, x, y, tracking = 0, align = "center", outline = null, outlineW = 3.8) {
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

/** Текст вдоль плавной дуги (эффект сегментумов/субсекторов Cartographia40K) с чёткой обводкой. */
function drawArcedTitle(ctx, text, cx, cy, tracking = 2, curveLift = 16, outline = null, outlineW = 3.4) {
  const chars = Array.from(text);
  if (chars.length < 4 || Math.abs(curveLift) < 2) {
    drawTrackedText(ctx, text, cx, cy, tracking, "center", outline, outlineW);
    return;
  }
  const widths = chars.map(ch => _measureCharWidth(ctx, ch));
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  if (totalW < 40) {
    drawTrackedText(ctx, text, cx, cy, tracking, "center", outline, outlineW);
    return;
  }
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
  }
  const R = (totalW * totalW) / (8 * Math.abs(curveLift)) + Math.abs(curveLift) * 0.5;
  const sign = curveLift > 0 ? 1 : -1;
  const centerY = cy + sign * R;
  let acc = -totalW * 0.5;
  ctx.textAlign = "center";
  for (let i = 0; i < chars.length; i++) {
    const mid = acc + widths[i] * 0.5;
    const ang = (mid / R) * sign;
    ctx.save();
    ctx.translate(cx + Math.sin(ang) * R * sign, centerY - Math.cos(ang) * R * sign);
    ctx.rotate(ang);
    if (outline) ctx.strokeText(chars[i], 0, 0);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    acc += widths[i] + tracking;
  }
}

/** Рисует чёткий векторный готический глиф специализации мира в экранных пикселях. */
function drawRoleGlyph(ctx, role, x, y, r, color) {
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
      // Солнце Империума / ключевая звезда (12 лучей + внутреннее кольцо)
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
      // Шестерня Механикус (8 зубьев)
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
      // Готические шпили мира-улья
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
      // Щит-бастион мира-крепости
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
      // Кардинальский крест / реликварий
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
      // Якорь Имперского Флота / верфи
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
      // Маяк Навигаторов (восьмилучевая компасная звезда)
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
      // Росток / лавр агримира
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
      // Перекрещённые клинки рейдеров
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
      // Триада ксеносов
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
      // Восьмиконечная звезда Хаоса (только ГМ)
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
      // Перекрестие Экстерминатуса / павшего мира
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
      // Чистый ромб звёздной системы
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

/** Рисует чёткий фракционный силуэт космического корабля 40k (имперский крейсер, рейдер Ночи/Хаоса, Ковчег Механикус, ксеносы). */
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
    // Рейдер Повелителей Ночи / Хаоса: раздвоенный хищный нос и стреловидные крылья-лезвия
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
    // Ковчег Механикус: тяжёлый промышленный нос-клешня и бортовые шпиль-антенны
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
    // Ксеносы / Аэльдари: изящный полумесяц солнечных парусов
    ctx.moveTo(r * 1.32, 0);
    ctx.quadraticCurveTo(r * 0.24, -r * 0.26, -r * 0.78, -r * 1.06);
    ctx.quadraticCurveTo(-r * 0.36, -r * 0.28, -r * 0.84, 0);
    ctx.quadraticCurveTo(-r * 0.36, r * 0.28, -r * 0.78, r * 1.06);
    ctx.quadraticCurveTo(r * 0.24, r * 0.26, r * 1.32, 0);
  } else {
    // Имперский крейсер / Вольный Торговец: бронированный таран, крылья и соборная надстройка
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
  // Тонкий кормовой импульс плазменного двигателя
  ctx.fillStyle = "rgba(180, 236, 255, 0.92)";
  ctx.beginPath();
  ctx.arc(-r * 0.82, 0, Math.max(1.2, r * 0.19), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Рисует кинематографический варп-разрыв (портал входа/выхода из Имматериума) с электрическими дугами. */
function drawWarpTearFx(ctx, x, y, radius, phase, intensity, isExit = false) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  const outerCol = isExit ? "rgba(255, 224, 146," : "rgba(220, 74, 198,";
  const innerCol = isExit ? "rgba(255, 246, 220," : "rgba(154, 72, 245,";
  // Внешняя ударная волна / кольцо разрыва
  ctx.strokeStyle = `${outerCol} ${(0.72 * intensity).toFixed(3)})`;
  ctx.lineWidth = isExit ? 2.2 : 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Внутренний светящийся вихрь Имматериума
  ctx.fillStyle = `${innerCol} ${(0.28 * intensity).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  // 6 коротких ветвящихся варп-разрядов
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

export class HololithOverlay2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._imgCache = new Map();
    this._glowCache = new Map();
    this._twCache = new Map();
    // Результаты последнего кадра для мгновенного хит-теста
    this.hits = {
      vtx: [],
      ships: [],
      systems: [],
      labels: [],
      routes: [],
      zoneLabels: []
    };
  }

  _getImage(src) {
    if (!src) return null;
    let entry = this._imgCache.get(src);
    if (!entry) {
      const img = new Image();
      entry = { img, ok: false };
      img.onload = () => { entry.ok = true; };
      img.src = src;
      this._imgCache.set(src, entry);
    }
    return entry.ok ? entry.img : null;
  }

  _getStarGlowSprite(hex) {
    let spr = this._glowCache.get(hex);
    if (spr) return spr;
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext("2d");
    const g = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.16, hexToRgba(hex, 0.82));
    g.addColorStop(0.45, hexToRgba(hex, 0.24));
    g.addColorStop(1, "rgba(0,0,0,0)");
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 64, 64);
    this._glowCache.set(hex, c);
    return c;
  }

  _measureText(ctx, text, font) {
    if (font && ctx.font !== font) ctx.font = font;
    const key = `${ctx.font}\0${text}`;
    let w = this._twCache.get(key);
    if (w !== undefined) return w;
    if (this._twCache.size > 800) this._twCache.clear();
    w = ctx.measureText(text).width;
    this._twCache.set(key, w);
    return w;
  }

  resize(cssW, cssH, dpr = 1) {
    const effDpr = Math.min(Math.max(1, dpr), 1.75);
    const pw = Math.max(64, Math.round(cssW * effDpr));
    const ph = Math.max(64, Math.round(cssH * effDpr));
    if (pw !== this.width || ph !== this.height || effDpr !== this.dpr) {
      this.width = pw;
      this.height = ph;
      this.dpr = effDpr;
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  /** Главный рендер 2D-оверлея за кадр. */
  render(cam, mapCtx, vis, timeSec, dpr = 1, state = {}) {
    if (!this.ctx || !mapCtx?.A) return;
    this.resize(cam.vw, cam.vh, dpr);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, cam.vw, cam.vh);

    const { A, systems = [], nodes = {} } = mapCtx;
    const isGM = !!game?.user?.isGM;
    const ed = editing();
    const sel = D.sel || {};
    const hover = state.hover || null;
    const dragPrev = state.drag || null;
    const coursePreview = state.coursePreview || null;
    const layers = state.layers || D.layers || { routes: true, labels: true, subsectors: true, zones: true, ships: true };
    const safe = state.safeInsets || { left: 0, right: 0, top: 84, bottom: 64 };
    const activeEra = state.activeEra !== undefined ? state.activeEra : resolveActiveEra(A, D.eraId);
    const gpuRoutes = !!state.gpuRoutes;
    const gpuBodies = !!state.gpuBodies;
    const isSel = (k, id) => sel.kind === k && sel.id === id;
    const isHov = (k, id) => hover?.k === k && hover?.id === id;
    const isVis = obj => isGM || !obj?.gmOnly;

    this.hits = { vtx: [], mids: [], moveGrip: null, ships: [], systems: [], labels: [], routes: [], zoneLabels: [] };

    const { w: cw, h: ch } = atlasSize(A);
    const viewRatio = (typeof cam.visibleAtlasWidth === "function" ? cam.visibleAtlasWidth() : cam.dist * 1.25) / Math.max(200, cw);
    const lod = computeZoomLod(viewRatio, { editing: ed });
    const detail = lod.closeDetailAlpha;
    const isCoolTheme = ["nightlords", "tzeentch", "coldVoid"].includes(vis?.resolvedPreset);

    const placed = Array.isArray(state.placed) ? state.placed : [
      ...systems.filter(s => s.pos).map(s => ({ ...s, nodeKind: "system" })),
      ...(A.worlds || [])
        .filter(w => isVis(w) && Number.isFinite(w.x) && Number.isFinite(w.y))
        .map(w => ({
          id: w.id,
          nodeKind: "world",
          name: w.name || "Мир",
          pos: [w.x, w.y],
          starClass: w.starClass || "yellowDwarf",
          starClasses: [w.starClass || "yellowDwarf"],
          nStars: 1,
          role: w.role || (w.capital ? "capital" : ""),
          key: !!w.key,
          capital: !!w.capital,
          lost: !!w.lost,
          discovered: !w.gmOnly,
          prot: false,
          habitable: Number(w.habitable) || 1,
          total: Number(w.total) || 1,
          features: Array.isArray(w.features) ? w.features : [],
          inhabitants: Array.isArray(w.inhabitants) ? w.inhabitants : [],
          chaos: !!w.chaos,
          res: {},
          region: w.sub || "",
          eraStates: w.eraStates || null,
          eraStatus: w.eraStatus || null
        }))
    ];
    const keySysIds = new Set(placed.filter(s => s.key || s.capital).map(s => s.id));
    const allPos = placed.map(s => s.pos);
    const visSectors = (A.sectors || []).filter(isVis);
    const visSubs = (A.subsectors || []).filter(isVis);
    const visZones = (A.zones || []).filter(isVis);
    const visRoutes = (A.routes || []).filter(r => nodes[r.a] && nodes[r.b] && isVis(r));
    const visLabels = (A.labels || []).filter(isVis);

    // Активная сфокусированная система или мир (выбранный или под курсором)
    const focusSysId = ((hover?.k === "system" || hover?.k === "world") ? hover.id : null)
      || ((sel.kind === "system" || sel.kind === "world") ? sel.id : null);
    const connectedSys = new Set();
    if (focusSysId) {
      for (const r of visRoutes) {
        if (r.a === focusSysId) connectedSys.add(r.b);
        else if (r.b === focusSysId) connectedSys.add(r.a);
      }
    }

    // Данные тактических слоёв (Протекторат / Ресурсы / Угрозы) — O(1) кэш по ревизии (без JSON.stringify в кадре)
    const ov = D.overlay || "normal";
    const protEng = getProtEng();
    const protSnap = protEng && (ov === "protectorate" || ov === "threats")
      ? protEng.getLiveProtectorate()
      : null;
    const corridors = protSnap?.supply?.corridorRouteIds || null;
    const supBySys = protSnap?.supply?.bySystem || null;
    const crisisSys = new Set((protSnap?.state?.crises || []).map(c => c.sysId).filter(Boolean));

    // ── 0. Галактические маркеры эпохи (Imperium Sanctus / Nihilus на обзорной галактике в M42) ──
    if (activeEra?.nihilus && A.visual?.galacticOverlay) {
      const pNih = cam.projectAtlas(cw * 0.56, ch * 0.22, 0);
      const pSan = cam.projectAtlas(cw * 0.42, ch * 0.78, 0);
      ctx.save();
      ctx.font = `600 ${clamp(13 * Math.pow(Math.max(0.5, pNih.scale * 1.4), 0.28), 11, 16).toFixed(1)}px ${FONT_MONO}`;
      if (pNih.visible) {
        ctx.fillStyle = "rgba(198, 220, 248, 0.44)";
        drawTrackedText(ctx, "IMPERIUM NIHILUS", pNih.x, pNih.y, 7.5, "center", "rgba(2, 4, 10, 0.85)", 3.2);
      }
      if (pSan.visible) {
        ctx.fillStyle = "rgba(240, 210, 136, 0.42)";
        drawTrackedText(ctx, "IMPERIUM SANCTUS", pSan.x, pSan.y, 7.5, "center", "rgba(2, 4, 10, 0.85)", 3.2);
      }
      ctx.restore();
    }

    // ── 1. Внешний контур сектора ────────────────────────────────────────
    if (layers.subsectors !== false) {
      for (const sc of visSectors) {
        if (!sc.poly?.length) continue;
        ctx.save();
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, sc.poly, true)) {
          const hi = isSel("sector", sc.id) || isHov("sector", sc.id);
          ctx.strokeStyle = hexToRgba(vis.accentHex, hi ? 0.78 : isCoolTheme ? 0.42 : 0.32);
          ctx.lineWidth = hi ? 1.9 : 1.15;
          ctx.setLineDash([10, 6]);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ── 2. Субсекторы (чёткие контуры; изогнутые названия — в шаге 7b) ──
    if (layers.subsectors !== false) {
      for (const sb of visSubs) {
        if (!sb.poly?.length) continue;
        const col = sb.color || vis.accentHex;
        const hi = isSel("subsector", sb.id) || isHov("subsector", sb.id);
        ctx.save();
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, sb.poly, true)) {
          if (hi || ed) {
            ctx.fillStyle = hexToRgba(col, hi ? 0.13 : 0.05);
            ctx.fill();
          }
          ctx.strokeStyle = hexToRgba(col, hi ? 0.88 : ed ? 0.52 : isCoolTheme ? 0.44 : 0.34);
          ctx.lineWidth = hi ? 1.7 : 1.1;
          ctx.setLineDash(hi ? [] : [6, 6]);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ── 3. Космические зоны (дополняем объёмный WebGL2 аккуратными кордонами и эмблемами) ──
    if (layers.zones !== false) {
      for (const z of visZones) {
        if (!z.poly?.length) continue;
        const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
        const zCol = z.color || kd.color;
        const hi = isSel("zone", z.id) || isHov("zone", z.id);
        const b = bbox(z.poly);
        const cx = (b.x + b.x2) * 0.5, cy = (b.y + b.y2) * 0.5;
        const cp = cam.projectAtlas(cx, cy, 0);

        const showBorder = hi || ed || z.kind === "hazard" || z.kind === "xenos" || z.kind === "void" || z.kind === "territory";
        if (showBorder) {
          ctx.save();
          ctx.beginPath();
          if (traceProjectedPoly(ctx, cam, z.poly, true)) {
            if (z.kind === "territory") {
              const zDens = Number.isFinite(Number(z.density)) ? clamp(Number(z.density), 0.15, 2.2) : 1.0;
              ctx.fillStyle = hexToRgba(zCol, clamp((hi ? 0.14 : 0.062) * zDens, 0.02, 0.28));
              ctx.fill();
              ctx.lineJoin = "round";
              ctx.setLineDash([]);
              ctx.strokeStyle = hexToRgba(zCol, clamp((hi ? 0.34 : 0.18) * Math.min(1.5, zDens), 0.08, 0.45));
              ctx.lineWidth = hi ? 5.2 : 3.6;
              ctx.stroke();
              ctx.strokeStyle = hexToRgba(zCol, clamp(hi ? 0.96 : 0.78 * Math.min(1.25, 0.55 + zDens * 0.45), 0.35, 0.98));
              ctx.lineWidth = hi ? 2.1 : 1.45;
              ctx.stroke();
            } else if (z.kind === "hazard") {
              ctx.fillStyle = hexToRgba(zCol, hi ? 0.16 : 0.07);
              ctx.fill();
              ctx.strokeStyle = hexToRgba(zCol, hi ? 0.92 : 0.62);
              ctx.lineWidth = hi ? 1.9 : 1.3;
              ctx.setLineDash([7, 5]);
              ctx.stroke();
            } else if (z.kind === "xenos") {
              ctx.fillStyle = hexToRgba(zCol, hi ? 0.12 : 0.045);
              ctx.fill();
              ctx.strokeStyle = hexToRgba(zCol, hi ? 0.85 : 0.45);
              ctx.lineWidth = hi ? 1.6 : 1.1;
              ctx.setLineDash([4, 6]);
              ctx.stroke();
            } else if (z.kind === "void") {
              ctx.strokeStyle = hexToRgba(isCoolTheme ? "#9ec0e6" : "#bdb299", hi ? 0.78 : ed ? 0.52 : 0.30);
              ctx.lineWidth = hi ? 1.5 : 1.0;
              ctx.setLineDash([2, 6]);
              ctx.stroke();
            } else {
              ctx.strokeStyle = hexToRgba(zCol, hi ? 0.82 : 0.42);
              ctx.lineWidth = hi ? 1.6 : 1.05;
              ctx.setLineDash([5, 6]);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        if (z.kind === "xenos" && cp.visible) {
          const xArt = XENOS_VARIANTS[z.variant]?.art || XENOS_VARIANTS.ordo?.art;
          const img = this._getImage(xArt);
          const sz = clamp(Math.min(b.x2 - b.x, b.y2 - b.y) * cp.scale * 0.48, 22, 68);
          if (img) {
            ctx.save();
            ctx.globalAlpha = hi ? 0.92 : 0.72;
            ctx.drawImage(img, cp.x - sz * 0.5, cp.y - sz * 0.5, sz, sz);
            ctx.restore();
          }
        } else if (z.kind === "territory" && cp.visible && z.variant && z.variant !== "none") {
          const tArt = TERRITORY_VARIANTS[z.variant]?.art;
          const img = tArt ? this._getImage(tArt) : null;
          const sz = clamp(Math.min(b.x2 - b.x, b.y2 - b.y) * cp.scale * 0.36, 20, 56);
          if (img) {
            ctx.save();
            ctx.globalAlpha = hi ? 0.62 : 0.34;
            ctx.drawImage(img, cp.x - sz * 0.5, cp.y - sz * 0.5, sz, sz);
            ctx.restore();
          }
        }
      }
    }

    // ── 4. Варп-маршруты (контекстная подсветка + плавный бегущий пунктир + микро-время в пути) ──
    const routeByPair = new Map();
    const dashShift = -(timeSec * 10) % 28;
    const routeTimePills = [];
    for (const r of visRoutes) {
      const pa = nodes[r.a].pos, pb = nodes[r.b].pos;
      const kind = r.kind || "stable";
      const kd = ROUTE_KINDS[kind] || ROUTE_KINDS.stable;
      const curve = routeCurve(pa, pb, r.id, allPos);
      routeByPair.set(`${r.a}|${r.b}`, { a: pa, b: pb, cx: curve.cx, cy: curve.cy });
      routeByPair.set(`${r.b}|${r.a}`, { a: pb, b: pa, cx: curve.cx, cy: curve.cy });
      if (layers.routes === false) continue;

      const isCorr = ov === "protectorate" && corridors?.has(r.id);
      const dimProt = ov === "protectorate" && !isCorr;
      const linked = !!(focusSysId && (r.a === focusSysId || r.b === focusSysId));
      const directSel = isSel("route", r.id) || isHov("route", r.id);
      const active = linked || directSel || isCorr;
      const isTrunk = kind === "stable" && (keySysIds.has(r.a) || keySysIds.has(r.b));

      const segs = 18;
      const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      const archY = gpuRoutes ? warpRouteArchHeight(span, cw) : 0;
      const pts2d = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, mt = 1 - t;
        const ax = mt * mt * pa[0] + 2 * mt * t * curve.cx + t * t * pb[0];
        const ay = mt * mt * pa[1] + 2 * mt * t * curve.cy + t * t * pb[1];
        const wy = gpuRoutes ? (mt * mt * 2.0 + 2 * mt * t * archY + t * t * 2.0) : 0;
        const pr = cam.projectAtlas(ax, ay, wy);
        if (pr.depth > 10) pts2d.push([pr.x, pr.y]);
      }
      if (pts2d.length < 2) continue;

      this.hits.routes.push({ k: "route", id: r.id, pts: pts2d });

      // Микро-тег времени перелёта на середине активного маршрута (или на ближайших маршрутах при сильном приближении)
      const showClosePill = lod.closeDetailAlpha > 0.35 && !focusSysId && routeTimePills.length < 6;
      if ((linked || directSel || showClosePill) && !A.visual?.galacticOverlay && pts2d.length >= 4) {
        const dScreen = Math.hypot(pts2d[0][0] - pts2d.at(-1)[0], pts2d[0][1] - pts2d.at(-1)[1]);
        const minSpan = (linked || directSel) ? 115 : 165;
        if (dScreen > minSpan) {
          const mid = pts2d[Math.floor(pts2d.length * 0.5)];
          if (mid[0] > 80 && mid[0] < cam.vw - 80 && mid[1] > 80 && mid[1] < cam.vh - 80) {
            const lf = legFormula(nodes[r.a], nodes[r.b], A);
            if (lf?.formula) {
              const pillCol = directSel ? "#fff2cc" : (isCorr ? "#7ef0b4" : (kind === "stable" ? "#66ebd0" : kd.color));
              const pillAlpha = (linked || directSel) ? 1.0 : lod.closeDetailAlpha * 0.82;
              routeTimePills.push({ x: mid[0], y: mid[1], text: `${lf.formula} сут.${kd.mult > 1 ? ` ×${kd.mult}` : ""}`, color: pillCol, alpha: pillAlpha });
            }
          }
        }
      }

      // Когда работают 3D GPU-ленты WebGL2, оставляем 2D-контур только для прямого выделения или коридоров Протектората
      if (gpuRoutes && !directSel && !isCorr) continue;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts2d[0][0], pts2d[0][1]);
      for (let i = 1; i < pts2d.length; i++) ctx.lineTo(pts2d[i][0], pts2d[i][1]);

      if (active) {
        const hiCol = directSel ? "#fff2cc" : (isCorr ? "#7ef0b4" : (kind === "stable" ? vis.accentHex : kd.color));
        ctx.strokeStyle = hexToRgba(hiCol, gpuRoutes ? 0.34 : 0.24);
        ctx.lineWidth = directSel ? 5.5 : 4.5;
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(hiCol, 0.94);
        ctx.lineWidth = directSel ? 1.85 : 1.5;
        ctx.setLineDash(kind === "perilous" || kind === "uncharted" ? [4, 5] : [7, 7]);
        ctx.lineDashOffset = dashShift;
        ctx.stroke();
      } else {
        const baseAlpha = dimProt ? 0.10 : focusSysId ? (isTrunk ? 0.34 : 0.25) : (isTrunk ? 0.54 : 0.38);
        const col = kind === "stable" ? vis.frostHex : kd.color;
        ctx.strokeStyle = hexToRgba(col, baseAlpha);
        ctx.lineWidth = isTrunk ? 1.3 : 1.0;
        if (r.gmOnly) ctx.setLineDash([2, 5]);
        else if (kind === "unstable") ctx.setLineDash([6, 6]);
        else if (kind === "perilous") ctx.setLineDash([3, 5]);
        else if (kind === "uncharted") ctx.setLineDash([1.5, 5.5]);
        else ctx.setLineDash([3, 6]);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const tp of routeTimePills) {
      ctx.save();
      if (tp.alpha !== undefined && tp.alpha < 0.99) ctx.globalAlpha = tp.alpha;
      this._drawPill(ctx, tp.text, tp.x, tp.y, tp.color, "rgba(6, 9, 16, 0.88)", 9.2);
      ctx.restore();
    }

    // ── 4a. Живые торговые конвои и патрули вдоль стабильных маршрутов + редкие кометы ──
    if (!A.visual?.galacticOverlay && layers.routes !== false) {
      ctx.save();
      let rIdx = 0;
      for (const r of visRoutes) {
        if ((r.kind || "stable") !== "stable" && !(ov === "protectorate" && corridors?.has(r.id))) continue;
        const pa = nodes[r.a].pos, pb = nodes[r.b].pos;
        const info = routeByPair.get(`${r.a}|${r.b}`);
        if (!info) continue;
        const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
        if (span < 70) continue;
        const archY = gpuRoutes ? warpRouteArchHeight(span, cw) : 0;
        const convoyCnt = (keySysIds.has(r.a) || keySysIds.has(r.b)) ? 2 : 1;
        const speed = 18 / Math.max(160, span); // спокойный ритм торгового трафика
        const baseCol = (ov === "protectorate" && corridors?.has(r.id)) ? "#7ef0b4" : (isCoolTheme ? "#c4e4ff" : "#ffe6a6");
        for (let ci = 0; ci < convoyCnt; ci++) {
          const dir = ci === 0 ? 1 : -1;
          const phase = ((timeSec * speed + (rIdx * 0.317 + ci * 0.53)) % 1 + 1) % 1;
          const tHead = dir > 0 ? phase : (1 - phase);
          const fadeEnd = smoothstep(0.03, 0.14, tHead) * (1 - smoothstep(0.86, 0.97, tHead));
          if (fadeEnd <= 0.02) continue;
          const evalPt = t => {
            const mt = 1 - t;
            const ax = mt * mt * pa[0] + 2 * mt * t * info.cx + t * t * pb[0];
            const ay = mt * mt * pa[1] + 2 * mt * t * info.cy + t * t * pb[1];
            const wy = gpuRoutes ? (mt * mt * 2.0 + 2 * mt * t * archY + t * t * 2.0) : 0;
            return cam.projectAtlas(ax, ay, wy);
          };
          const p0 = evalPt(tHead);
          if (!p0.visible) continue;
          const tailStep = dir * 0.038;
          const p1 = evalPt(clamp(tHead - tailStep, 0, 1));
          const p2 = evalPt(clamp(tHead - tailStep * 2.1, 0, 1));
          ctx.strokeStyle = hexToRgba(baseCol, 0.56 * fadeEnd);
          ctx.lineWidth = 1.65;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          ctx.strokeStyle = hexToRgba(baseCol, 0.24 * fadeEnd);
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.fillStyle = `rgba(255, 250, 232, ${(0.92 * fadeEnd).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
        rIdx++;
      }

      // Редкие блуждающие кометы на окраинах сектора (плавное появление/затухание, 0 аллокаций)
      const comets = [
        { period: 26, offset: 4, ax0: cw * 0.08, ay0: ch * 0.14, ax1: cw * 0.44, ay1: ch * 0.06, wy: 26, col: "#b4e8ff" },
        { period: 34, offset: 19, ax0: cw * 0.92, ay0: ch * 0.88, ax1: cw * 0.58, ay1: ch * 0.96, wy: -18, col: "#ffdba4" }
      ];
      for (const cm of comets) {
        const cyc = ((timeSec + cm.offset) % cm.period) / cm.period;
        if (cyc > 0.36) continue;
        const u = cyc / 0.36;
        const env = smoothstep(0.0, 0.18, u) * (1 - smoothstep(0.76, 1.0, u));
        if (env <= 0.01) continue;
        const hx = cm.ax0 + (cm.ax1 - cm.ax0) * u;
        const hy = cm.ay0 + (cm.ay1 - cm.ay0) * u;
        const tx = cm.ax0 + (cm.ax1 - cm.ax0) * Math.max(0, u - 0.12);
        const ty = cm.ay0 + (cm.ay1 - cm.ay0) * Math.max(0, u - 0.12);
        const ph = cam.projectAtlas(hx, hy, cm.wy);
        const pt = cam.projectAtlas(tx, ty, cm.wy);
        if (!ph.visible && !pt.visible) continue;
        const g = ctx.createLinearGradient(ph.x, ph.y, pt.x, pt.y);
        g.addColorStop(0, hexToRgba(cm.col, 0.82 * env));
        g.addColorStop(0.35, hexToRgba(cm.col, 0.30 * env));
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(ph.x, ph.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ph.x, ph.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ── 4a2. Тактическая волна Ауспекса (Auspex Sweep при выборе системы/корабля) ──
    const auspex = state.auspex;
    if (auspex && Number.isFinite(auspex.ax) && Number.isFinite(auspex.ay)) {
      const nowMs = state.nowMs ?? performance.now();
      const prog = clamp((nowMs - auspex.t0) / Math.max(200, auspex.dur || 1650), 0, 1);
      if (prog < 1) {
        const ease = 1 - Math.pow(1 - prog, 2.4);
        const fade = smoothstep(0.0, 0.08, prog) * (1 - smoothstep(0.45, 1.0, prog));
        const radW = 24 + ease * 310;
        ctx.save();
        ctx.beginPath();
        const segs = 48;
        let started = false;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const pr = cam.projectAtlas(auspex.ax + Math.cos(a) * radW, auspex.ay + Math.sin(a) * radW, 3);
          if (pr.depth <= 10) continue;
          if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
        }
        if (started) {
          ctx.closePath();
          ctx.strokeStyle = hexToRgba(vis.accentHex, 0.72 * fade);
          ctx.lineWidth = 1.65;
          ctx.stroke();
        }
        // Внутреннее эхо-кольцо и 8 пеленговых засечек
        const radInner = Math.max(12, radW * 0.76);
        ctx.beginPath();
        started = false;
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const pr = cam.projectAtlas(auspex.ax + Math.cos(a) * radInner, auspex.ay + Math.sin(a) * radInner, 3);
          if (pr.depth <= 10) continue;
          if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
        }
        if (started) {
          ctx.closePath();
          ctx.strokeStyle = hexToRgba(vis.frostHex, 0.34 * fade);
          ctx.lineWidth = 0.9;
          ctx.setLineDash([4, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = hexToRgba(vis.accentHex, 0.78 * fade);
        ctx.lineWidth = 1.25;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + ease * 0.45;
          const pA = cam.projectAtlas(auspex.ax + Math.cos(a) * (radW - 9), auspex.ay + Math.sin(a) * (radW - 9), 3);
          const pB = cam.projectAtlas(auspex.ax + Math.cos(a) * (radW + 5), auspex.ay + Math.sin(a) * (radW + 5), 3);
          if (pA.depth > 10 && pB.depth > 10) {
            ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // ── 4b. Кильватерный след последнего прыжка ──────────────────────────
    const fleet = Array.isArray(state.fleet) ? state.fleet : fleetList(A).filter(f => f.sys && nodes[f.sys]);
    if (A.jump?.path?.length >= 2) {
      const wakeShip = fleet.find(f => f.id === A.jump.ship);
      if (wakeShip && wakeShip.sys === A.jump.path.at(-1)) {
        ctx.save();
        for (let i = 0; i < A.jump.path.length - 1; i++) {
          const idA = A.jump.path[i], idB = A.jump.path[i + 1];
          const pa = nodes[idA]?.pos, pb = nodes[idB]?.pos;
          if (!pa || !pb) continue;
          const hitR = routeByPair.get(`${idA}|${idB}`);
          const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
          const archY = gpuRoutes ? warpRouteArchHeight(span, cw) : 0;
          ctx.beginPath();
          for (let s = 0; s <= 16; s++) {
            const t = s / 16, mt = 1 - t;
            const ax = hitR ? (mt * mt * pa[0] + 2 * mt * t * hitR.cx + t * t * pb[0]) : (pa[0] + (pb[0] - pa[0]) * t);
            const ay = hitR ? (mt * mt * pa[1] + 2 * mt * t * hitR.cy + t * t * pb[1]) : (pa[1] + (pb[1] - pa[1]) * t);
            const wy = gpuRoutes ? (mt * mt * 2.0 + 2 * mt * t * archY + t * t * 2.0) : 0;
            const pr = cam.projectAtlas(ax, ay, wy);
            if (s === 0) ctx.moveTo(pr.x, pr.y); else ctx.lineTo(pr.x, pr.y);
          }
          ctx.strokeStyle = hexToRgba(wakeShip.color || "#c278ff", 0.62);
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = dashShift * 0.85;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ── 4c. Проложенный курс флота и превью при наведении ────────────────
    const activePlan = (!ed && (D.plan || A.plan)) || null;
    if (activePlan?.legs?.length) {
      this._drawCourseLegs(ctx, cam, activePlan.legs, nodes, routeByPair, {
        direct: !!activePlan.direct, color: activePlan.direct ? "#f0a050" : "#7ee6ff",
        dashShift, showTags: true
      });
    }
    if (coursePreview?.legs?.length && D.course) {
      this._drawCourseLegs(ctx, cam, coursePreview.legs, nodes, routeByPair, {
        direct: !coursePreview.viaRoutes, color: "#f6df98",
        dashShift, showTags: false, preview: true
      });
    }

    // ── 4d. Дальномер ────────────────────────────────────────────────────
    if (D.ruler && D.rulerFrom && D.rulerTo && nodes[D.rulerFrom]?.pos && nodes[D.rulerTo]?.pos) {
      const ra = nodes[D.rulerFrom].pos, rb = nodes[D.rulerTo].pos;
      const p1 = cam.projectAtlas(ra[0], ra[1], 0);
      const p2 = cam.projectAtlas(rb[0], rb[1], 0);
      if (p1.visible || p2.visible) {
        const dPx = Math.round(dist(ra, rb));
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = "#f2d68a";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5 - 12;
        this._drawPill(ctx, `${dPx} ед.`, mx, my, "#f4dd9c", "rgba(7, 10, 18, 0.92)");
        ctx.restore();
      }
    }

    // ── 5. Звёздные системы (спектральные ореолы + готические глифы + LOD) ──
    const projectedSys = new Map();
    const bodyRadiusById = new Map();
    const dimById = {};
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.1);
    const isGalactic = !!A.visual?.galacticOverlay;

    for (const s of placed) {
      const nKind = s.nodeKind || "system";
      const dragPos = dragPrev?.mode === "sys" && dragPrev.id === s.id ? dragPrev.atlasPos : null;
      const [ax, ay] = dragPos || s.pos;
      const pr = cam.projectAtlas(ax, ay, 0);
      projectedSys.set(s.id, pr);
      if (!pr.visible) continue;

      const eraSt = resolveEraNodeState(activeEra, s);
      const isLost = eraSt.lost;
      const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
      const sCol = STAR_COLOR[cls];
      const isKey = !!(s.key || s.capital);
      const selNow = isSel(nKind, s.id);
      const hovNow = isHov(nKind, s.id);
      const isConn = connectedSys.has(s.id);
      const isHit = !!(D.search && s.name.toLowerCase().includes(D.search.toLowerCase()));
      const hasCrisis = crisisSys.has(s.id);
      const sup = supBySys?.[s.id];
      const feats = s.features || [];
      const isThreat = hasCrisis || eraSt.besieged || (isGM && s.chaos) || feats.includes("pirateDen") || feats.includes("warpTurbulence") || feats.includes("illOmened");
      const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
      const dimOv = (ov === "protectorate" && !s.prot) || (ov === "threats" && !isThreat) || (ov === "resources" && resTot <= 0);
      dimById[s.id] = dimOv;

      const baseR = gpuBodies
        ? sectorBodyScreenRadius(s, cam, { isLost, isGalactic })
        : (s.capital ? 11.8 : isKey ? 10.2 : (isLost ? 8.0 : 6.4));
      const r = baseR * (selNow ? 1.14 : hovNow ? 1.09 : 1.0);
      bodyRadiusById.set(s.id, r);
      const alpha = dimOv ? 0.28 : (!s.discovered && isGM ? 0.68 : 1.0);

      ctx.save();
      ctx.globalAlpha = alpha;

      // 5a. Спектральный ореол звезды (только в 2D-фоллбеке — в WebGL2 рисуются живые 3D-планеты и 3D-светила!)
      if (!gpuBodies) {
        if (isLost) {
          const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, r * 2.8);
          g.addColorStop(0, "rgba(218, 66, 76, 0.44)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (cls === "blackHole") {
          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.rotate(-0.28);
          const lg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.8);
          lg.addColorStop(0, "rgba(245, 170, 74, 0.55)");
          lg.addColorStop(0.55, "rgba(220, 118, 42, 0.16)");
          lg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(246, 186, 98, 0.88)";
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(0, 0, r * 1.95, r * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "#030408";
          ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(255, 224, 152, 0.85)";
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        } else {
          const glowSpr = this._getStarGlowSprite(sCol);
          const gSz = r * (isKey ? 5.6 : 4.2);
          ctx.drawImage(glowSpr, pr.x - gSz * 0.5, pr.y - gSz * 0.5, gSz, gSz);
          if (s.nStars > 1) {
            const c2 = STAR_COLOR[s.starClasses?.[1]] || sCol;
            const g2 = this._getStarGlowSprite(c2);
            ctx.drawImage(g2, pr.x + r * 0.9 - r * 1.3, pr.y - r * 0.7 - r * 1.3, r * 2.6, r * 2.6);
          }
        }
      }

      // 5b. Концентрические кольца астролябии + живые орбитальные спутники-метки вокруг 3D-тела (с учётом Zoom-LOD)
      const ringLod = (selNow || hovNow || isHit) ? 1.0 : (isKey ? Math.max(0.32, lod.keyWorldAlpha) : 0);
      if (ringLod > 0.02) {
        const ringR = gpuBodies ? (r * (selNow ? 1.44 : 1.36)) : (r * (isKey ? 1.85 : 1.72));
        ctx.save();
        ctx.globalAlpha = alpha * ringLod;
        ctx.strokeStyle = hexToRgba(selNow || isKey ? vis.accentHex : vis.frostHex, selNow ? 0.94 : isKey ? 0.56 : 0.74);
        ctx.lineWidth = selNow ? 1.45 : 1.0;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(vis.accentHex, selNow ? 0.70 : 0.34);
        ctx.lineWidth = 0.85;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, ringR + 5.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isKey || selNow) {
          ctx.fillStyle = hexToRgba(vis.accentHex, selNow ? 0.95 : 0.72);
          const prPip = ringR + 5.0;
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            const px = pr.x + Math.cos(a) * prPip, py = pr.y + Math.sin(a) * prPip;
            ctx.beginPath();
            ctx.moveTo(px, py - 2.3); ctx.lineTo(px + 2.3, py); ctx.lineTo(px, py + 2.3); ctx.lineTo(px - 2.3, py);
            ctx.closePath(); ctx.fill();
          }
          const satA1 = timeSec * 0.45 + (s.pos[0] * 0.01);
          const satA2 = satA1 + Math.PI * 0.85;
          ctx.fillStyle = "#fff4d2";
          ctx.beginPath(); ctx.arc(pr.x + Math.cos(satA1) * ringR, pr.y + Math.sin(satA1) * ringR, 1.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = hexToRgba(vis.frostHex, 0.85);
          ctx.beginPath(); ctx.arc(pr.x + Math.cos(satA2) * ringR, pr.y + Math.sin(satA2) * ringR, 1.35, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // 5c. Векторный глиф специализации: в 3D-режиме плавно проявляется при приближении (или при фокусе)
      const badgeLod = (selNow || hovNow || isConn || isHit) ? 1.0 : (isKey ? lod.keyWorldAlpha : lod.badgeAlpha);
      if (gpuBodies) {
        const badgeRole = isLost ? "lost" : (s.role || "");
        if (badgeLod > 0.05 && badgeRole && badgeRole !== "star" && badgeRole !== "blackHole") {
          const bx = pr.x + r * 0.86, by = pr.y + r * 0.74, br = 8.4;
          const badgeCol = isLost ? "#f06870" : (selNow || isKey ? "#f7e3ae" : "#dde6f4");
          ctx.save();
          ctx.globalAlpha = alpha * badgeLod;
          ctx.fillStyle = "rgba(5, 8, 15, 0.92)";
          ctx.strokeStyle = hexToRgba(badgeCol, 0.75);
          ctx.lineWidth = 1.05;
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          drawRoleGlyph(ctx, badgeRole, bx, by, br * 0.72, badgeCol);
          ctx.restore();
        }
      } else if (cls !== "blackHole" || isLost) {
        const showRole = isKey || selNow || hovNow || isConn || lod.badgeAlpha > 0.25 || isLost;
        const glyphKind = isLost ? "lost" : (showRole ? (s.role || (isKey ? "capital" : "star")) : "star");
        const glyphColor = isLost ? "#e85d64" : (selNow || isKey ? "#f7e3ae" : hovNow ? "#ffffff" : "#dde6f4");
        if (glyphKind !== "star") {
          ctx.fillStyle = "rgba(5, 8, 15, 0.78)";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, r * 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
        drawRoleGlyph(ctx, glyphKind, pr.x, pr.y, r * (glyphKind === "star" ? 0.72 : 0.92), glyphColor);
      }

      // 5d. Статусы эпохи (осада / отрезан бурей), Протекторат, Кризис, Скверна, Поиск, Обитаемые миры
      if (eraSt.besieged && !isLost) {
        ctx.strokeStyle = `rgba(246, 178, 72, ${(0.58 + pulse * 0.38).toFixed(2)})`;
        ctx.lineWidth = 1.7;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (1.85 + pulse * 0.25), 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (eraSt.warpCut && !isLost) {
        ctx.strokeStyle = "rgba(202, 118, 236, 0.76)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.95, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (s.prot) {
        ctx.strokeStyle = hexToRgba("#e6c46a", 0.74);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 1.42, -Math.PI * 0.75, Math.PI * 0.25);
        ctx.stroke();
      }
      if (ov === "protectorate" && s.prot && sup) {
        ctx.strokeStyle = sup.color || "#6ad69c";
        ctx.lineWidth = 1.8;
        ctx.setLineDash(sup.connected ? [] : [4, 4]);
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.1, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (hasCrisis) {
        ctx.strokeStyle = `rgba(240, 68, 76, ${(0.55 + pulse * 0.4).toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (2.15 + pulse * 0.35), 0, Math.PI * 2); ctx.stroke();
      }
      if (isGM && s.chaos) {
        ctx.strokeStyle = "rgba(224, 64, 82, 0.78)";
        ctx.lineWidth = 1.25;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.55, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!s.discovered && isGM) {
        ctx.strokeStyle = "rgba(154, 180, 210, 0.56)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.82, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (isHit) {
        ctx.strokeStyle = "#88f0ff";
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (2.35 + pulse * 0.4), 0, Math.PI * 2); ctx.stroke();
      }
      if (dragPrev?.snapSysId === s.id) {
        ctx.strokeStyle = "#7cf2b4";
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.6, 0, Math.PI * 2); ctx.stroke();
      }
      // Мини-индикаторы обитаемых миров (• • •) при приближении
      if (lod.closeDetailAlpha > 0.25 && !isLost && (s.habitable || 0) > 0 && nKind === "system") {
        const dots = Math.min(4, s.habitable);
        const dy = pr.y + r * (isKey ? 2.15 : 1.72);
        const startX = pr.x - ((dots - 1) * 4.6) * 0.5;
        ctx.fillStyle = hexToRgba("#8ae6b4", 0.85 * lod.closeDetailAlpha);
        for (let di = 0; di < dots; di++) {
          ctx.beginPath(); ctx.arc(startX + di * 4.6, dy, 1.45, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (ov === "resources" && resTot > 0) {
        this._drawPill(ctx, `◆ ${resTot}`, pr.x, pr.y - r * 2.2, "#f0d284", "rgba(7, 10, 18, 0.88)");
      }
      ctx.restore();

      this.hits.systems.push({
        k: nKind,
        id: s.id,
        x: pr.x,
        y: pr.y,
        r: Math.max(16, r * 1.85),
        box: null
      });
    }

    // ── 6. Корабли флота + кинематографический варп-прыжок + фракционные силуэты с ионным следом ──
    const perSys = {};
    let jump = A.jump && Math.abs(Date.now() - (A.jump.at || 0)) < 45000 ? A.jump : null;
    if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
    const jPathIds = jump ? (jump.path || []).filter(id => nodes[id]?.pos) : [];
    const jPts = jPathIds.map(id => nodes[id].pos);
    const jDur = 1.15 * Math.max(0, jPts.length - 1) + 0.85;
    const jEl = jump ? (performance.now() - RT.jumpSeen.t0) / 1000 : 0;
    if (!jump || jPts.length < 2 || jEl >= jDur) jump = null;

    const shipBoxes = [];
    if (layers.ships !== false) {
      for (const f of fleet) {
        const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
        const hostPr = projectedSys.get(f.sys);
        if (!hostPr?.visible) continue;

        let sx, sy;
        let heading = -0.48;
        let isJumpingNow = false;
        let jumpU = 0;
        const isDraggingShip = dragPrev?.mode === "ship" && dragPrev.id === f.id;
        if (isDraggingShip && dragPrev.screenPos) {
          sx = dragPrev.screenPos[0];
          sy = dragPrev.screenPos[1];
          heading = Math.atan2(sy - hostPr.y, sx - hostPr.x);
        } else if (jump && jump.ship === f.id) {
          isJumpingNow = true;
          jumpU = clamp(jEl / jDur, 0, 1);
          const segF = jumpU * (jPts.length - 1);
          const si = Math.min(jPts.length - 2, Math.floor(segF));
          const st = segF - si;
          const idA = jPathIds[si], idB = jPathIds[si + 1];
          const pa = jPts[si], pb = jPts[si + 1];
          const hitR = routeByPair.get(`${idA}|${idB}`);
          const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
          const archY = gpuRoutes ? warpRouteArchHeight(span, cw) : 0;
          const sampleJump = t => {
            const mt = 1 - t;
            const ax = hitR ? (mt * mt * pa[0] + 2 * mt * t * hitR.cx + t * t * pb[0]) : (pa[0] + (pb[0] - pa[0]) * t);
            const ay = hitR ? (mt * mt * pa[1] + 2 * mt * t * hitR.cy + t * t * pb[1]) : (pa[1] + (pb[1] - pa[1]) * t);
            const wy = gpuRoutes ? (mt * mt * 2.0 + 2 * mt * t * archY + t * t * 2.0) : 0;
            return cam.projectAtlas(ax, ay, wy);
          };
          const jp = sampleJump(st);
          const jpPrev = sampleJump(Math.max(0, st - 0.05));
          sx = jp.x; sy = jp.y;
          if (Math.hypot(jp.x - jpPrev.x, jp.y - jpPrev.y) > 0.5) {
            heading = Math.atan2(jp.y - jpPrev.y, jp.x - jpPrev.x);
          }

          // Стадия 1: Варп-разрыв в точке входа; Стадия 2: плазменный след; Стадия 3: ударная волна выхода
          const pStart = cam.projectAtlas(jPts[0][0], jPts[0][1], 4);
          const pEnd = cam.projectAtlas(jPts[jPts.length - 1][0], jPts[jPts.length - 1][1], 4);
          if (jumpU < 0.38 && pStart.visible) {
            const envIn = smoothstep(0.0, 0.08, jumpU) * (1 - smoothstep(0.18, 0.38, jumpU));
            drawWarpTearFx(ctx, pStart.x, pStart.y, 18 + jumpU * 34, timeSec, envIn, false);
          }
          if (jumpU > 0.68 && pEnd.visible) {
            const outU = (jumpU - 0.68) / 0.32;
            const envOut = smoothstep(0.0, 0.14, outU) * (1 - smoothstep(0.45, 1.0, outU));
            drawWarpTearFx(ctx, pEnd.x, pEnd.y, 16 + outU * 48, timeSec, envOut, true);
          }
          // Яркий ионно-варповый хвост за кораблём в прыжке
          ctx.save();
          const tailGrad = ctx.createLinearGradient(sx, sy, jpPrev.x, jpPrev.y);
          tailGrad.addColorStop(0, "rgba(255, 232, 255, 0.94)");
          tailGrad.addColorStop(0.45, hexToRgba(f.color || "#c878ff", 0.65));
          tailGrad.addColorStop(1, "rgba(180, 64, 240, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(jpPrev.x, jpPrev.y);
          ctx.stroke();
          ctx.restore();
        } else {
          // Орбитальное патрулирование вокруг системы с ярким плазменным шлейфом
          const orbR = Math.max(34, (bodyRadiusById.get(f.sys) || 18) + 18) + i * 16;
          const ang = ((-105 + i * 48) * Math.PI) / 180 + timeSec * (0.14 / (1 + i * 0.25));
          sx = hostPr.x + Math.cos(ang) * orbR;
          sy = hostPr.y + Math.sin(ang) * orbR;
          heading = ang + Math.PI * 0.5;
          ctx.save();
          ctx.strokeStyle = hexToRgba(f.color || vis.accentHex, 0.58);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(hostPr.x, hostPr.y, orbR, ang - 0.68, ang);
          ctx.stroke();
          ctx.strokeStyle = hexToRgba("#dff4ff", 0.72);
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.arc(hostPr.x, hostPr.y, orbR, ang - 0.24, ang);
          ctx.stroke();
          ctx.restore();
        }

        const isPlayer = f.rel === "player";
        const isAlly = f.rel === "ally";
        const selS = isSel("ship", f.id);
        const hovS = isHov("ship", f.id);
        const sCol = f.color || vis.accentHex;
        const brightShipCol = liftReadableHex(sCol, 0.24, false);
        const factionKind = resolveShipFactionKind(f);
        const discR = isPlayer ? 16.0 : 13.0;

        ctx.save();
        if (!isJumpingNow) {
          ctx.beginPath();
          ctx.moveTo(hostPr.x, hostPr.y);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = hexToRgba(sCol, isDraggingShip ? 0.92 : 0.48);
          ctx.lineWidth = isDraggingShip ? 1.8 : 1.1;
          ctx.setLineDash(isDraggingShip ? [5, 4] : [3, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 6a. Яркий световой маяк + двойная расширяющаяся радарная волна (корабль виден с любой дистанции!)
        const glowSpr = this._getStarGlowSprite(sCol);
        const glowSz = discR * (isPlayer || selS || hovS ? 5.0 : 3.8);
        ctx.save();
        ctx.globalAlpha = isPlayer || selS || hovS || isJumpingNow ? 0.58 : 0.38;
        ctx.drawImage(glowSpr, sx - glowSz * 0.5, sy - glowSz * 0.5, glowSz, glowSz);
        ctx.restore();

        if (isPlayer || isAlly || selS || hovS || isJumpingNow) {
          for (let ri = 0; ri < 2; ri++) {
            const pWave = (timeSec * 0.52 + i * 0.27 + ri * 0.5) % 1;
            const rWave = discR + 2 + pWave * (isPlayer || selS ? 26 : 19);
            const aWave = (1 - pWave) * (1 - pWave) * (selS || hovS ? 0.85 : 0.62);
            ctx.strokeStyle = hexToRgba(selS || hovS ? "#fff4d2" : sCol, aWave);
            ctx.lineWidth = 1.45 - pWave * 0.7;
            ctx.beginPath();
            ctx.arc(sx, sy, rWave, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 6b. Чёткий тактический медальон с 4 угловыми засечками прицела
        ctx.fillStyle = "rgba(4, 8, 16, 0.94)";
        ctx.beginPath(); ctx.arc(sx, sy, discR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = selS || hovS ? "#ffffff" : (isJumpingNow ? "#f6b8ff" : brightShipCol);
        ctx.lineWidth = selS || hovS || isJumpingNow ? 2.4 : (isPlayer ? 2.0 : 1.55);
        ctx.stroke();

        // Внешние 4 тактических риски вокруг медальона флагмана
        const tickR0 = discR + 2.5;
        const tickR1 = discR + (isPlayer || selS ? 6.8 : 4.8);
        ctx.strokeStyle = hexToRgba(selS || hovS ? "#ffffff" : brightShipCol, 0.88);
        ctx.lineWidth = 1.4;
        for (let tk = 0; tk < 4; tk++) {
          const a = (tk * Math.PI) * 0.5 + Math.PI * 0.25 + (isPlayer ? timeSec * 0.28 : 0);
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(a) * tickR0, sy + Math.sin(a) * tickR0);
          ctx.lineTo(sx + Math.cos(a) * tickR1, sy + Math.sin(a) * tickR1);
          ctx.stroke();
        }

        drawShipGlyph(ctx, sx, sy, discR * 0.76, factionKind, brightShipCol, heading);

        let tagBox = null;
        if (isPlayer || isAlly || selS || hovS || isJumpingNow || lod.keyWorldAlpha > 0.35) {
          const pillX = sx + discR + 9;
          const pillY = sy;
          const pw = this._drawShipTag(ctx, f.name, pillX, pillY, sCol, selS || hovS || isJumpingNow || isPlayer);
          tagBox = [pillX - 2, pillY - 11, pillX + pw + 2, pillY + 11];
          shipBoxes.push(tagBox);
        }
        ctx.restore();

        shipBoxes.push([sx - discR - 5, sy - discR - 5, sx + discR + 5, sy + discR + 5]);
        this.hits.ships.push({ k: "ship", id: f.id, x: sx, y: sy, r: Math.max(19, discR + 7), box: tagBox });
      }
    }

    // ── 7. Приоритетные подписи систем + 4-ступенчатый прогрессивный Zoom-LOD ──
    const occ = [...shipBoxes];
    const leftGuard = Math.max(0, Number(safe.left) || 0);
    if (leftGuard > 0) occ.push([0, 0, leftGuard + 10, cam.vh]);
    occ.push([leftGuard, 0, leftGuard + 340, Math.max(86, Number(safe.top) || 86)]);
    occ.push([leftGuard, cam.vh - Math.max(64, Number(safe.bottom) || 64), leftGuard + 420, cam.vh]);
    occ.push([cam.vw - 260, cam.vh - 150, cam.vw, cam.vh]);
    for (const s of placed) {
      const pr = projectedSys.get(s.id);
      const br = Math.max(14, (bodyRadiusById.get(s.id) || 12) + 4);
      if (pr?.visible) occ.push([pr.x - br, pr.y - br, pr.x + br, pr.y + br]);
    }

    const overlaps = b => occ.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const areaOverlapScore = box => {
      let score = 0;
      for (const o of occ) {
        const ox = Math.min(box[2], o[2]) - Math.max(box[0], o[0]);
        const oy = Math.min(box[3], o[3]) - Math.max(box[1], o[1]);
        if (ox > 0 && oy > 0) score += ox * oy;
      }
      if (box[0] < leftGuard + 12 || box[2] > cam.vw - 12 || box[1] < 14 || box[3] > cam.vh - 14) score += 1e6;
      return score;
    };
    const placeAreaTitle = (cx, cy, tw, th, stepY = 26, stepX = 34) => {
      const offsets = [
        [0, 0], [0, -stepY], [0, stepY], [-stepX, 0], [stepX, 0],
        [0, -stepY * 1.9], [0, stepY * 1.9], [-stepX, -stepY], [stepX, -stepY],
        [-stepX, stepY], [stepX, stepY], [0, -stepY * 2.8], [0, stepY * 2.8]
      ];
      let best = [cx, cy], bestS = Infinity;
      for (const [dx, dy] of offsets) {
        const x = cx + dx, y = cy + dy;
        const box = [x - tw * 0.5, y - th * 0.5, x + tw * 0.5, y + th * 0.5];
        const sc = areaOverlapScore(box);
        if (sc < bestS) { bestS = sc; best = [x, y, box]; if (sc === 0) break; }
      }
      if (best[2]) occ.push(best[2]);
      return best;
    };

    const drawSubsectorTitles = () => {
      if (layers.subsectors === false || layers.labels === false) return;
      for (let idx = 0; idx < visSubs.length; idx++) {
        const sb = visSubs[idx];
        if (!sb.poly?.length || !sb.name) continue;
        const b = bbox(sb.poly);
        const cp = cam.projectAtlas((b.x + b.x2) * 0.5, (b.y + b.y2) * 0.5, 0);
        if (!cp.visible) continue;
        const col = sb.color || vis.accentHex;
        const hi = isSel("subsector", sb.id) || isHov("subsector", sb.id);
        ctx.save();
        const fs = clamp(12.6 * Math.pow(cp.scale * 1.4, 0.26) * lod.subsectorScale, 10.5, 18.0);
        const fontStr = `600 ${fs.toFixed(1)}px ${FONT_DISPLAY}`;
        ctx.font = fontStr;
        const txt = sb.name.toUpperCase();
        const track = fs * 0.28;
        const tw = this._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 16;
        const [lx, ly] = placeAreaTitle(cp.x, cp.y, tw, fs + 12, 30, 46);
        ctx.textBaseline = "middle";
        ctx.fillStyle = hi ? "#ffffff" : liftReadableHex(col, isCoolTheme ? 0.72 : 0.60, isCoolTheme);
        ctx.globalAlpha = hi ? 1.0 : lod.subsectorAlpha;
        const lift = ((b.y + b.y2) * 0.5 < ch * 0.5) ? 14 : -14;
        drawArcedTitle(ctx, txt, lx, ly, track, lift, "rgba(2, 4, 10, 0.96)", 4.6);
        ctx.restore();
      }
    };

    // На стратегическом отдалении субсекторы рисуются ПЕРВЫМИ и идеально по центру своих областей!
    const subsectorsFirst = lod.keyWorldAlpha < 0.22;
    if (subsectorsFirst) drawSubsectorTitles();

    const prio = s => (isSel(s.nodeKind || "system", s.id) ? 1000 : 0)
      + (isHov(s.nodeKind || "system", s.id) ? 900 : 0)
      + (connectedSys.has(s.id) ? 500 : 0)
      + (s.capital ? 280 : s.key ? 220 : 0)
      + (s.prot ? 90 : 0)
      + (s.habitable || 0) * 5;
    const labelOrder = [...placed].sort((a, b) => prio(b) - prio(a));

    if (layers.labels !== false) {
      for (const s of labelOrder) {
        const pr = projectedSys.get(s.id);
        if (!pr?.visible) continue;
        const nKind = s.nodeKind || "system";
        const eraSt = resolveEraNodeState(activeEra, s);
        const selNow = isSel(nKind, s.id);
        const hovNow = isHov(nKind, s.id);
        const isConn = connectedSys.has(s.id);
        const isKey = !!(s.key || s.capital);
        const isHit = !!(D.search && s.name.toLowerCase().includes(D.search.toLowerCase()));
        const framed = selNow || hovNow || isConn || isHit;

        // Прогрессивный Zoom-LOD: на отдалении скрываем подписи систем (кроме фокуса/поиска/выбора)
        const lodAlpha = framed ? 1.0 : (isKey ? lod.keyWorldAlpha : lod.systemAlpha);
        if (lodAlpha <= 0.04) continue;

        const labelTxt = s.name.toUpperCase();
        const fs = selNow || hovNow ? 11.5 : isKey ? 11.2 : 10.0;
        const fontStr = `${framed || isKey ? "600" : "500"} ${fs}px ${FONT_MONO}`;
        ctx.font = fontStr;
        const track = framed ? 1.4 : 1.1;
        const tw = this._measureText(ctx, labelTxt, fontStr) + Math.max(0, labelTxt.length - 1) * track;
        const padX = framed ? 9 : 4;
        const padY = framed ? 4.5 : 2;
        const bw = tw + padX * 2;
        const bh = fs + padY * 2;
        const bodyR = bodyRadiusById.get(s.id) || (isKey ? 18 : 13);
        const gap = Math.round(bodyR + (isKey ? 12 : 9));

        const cands = [
          { x: pr.x - bw * 0.5, y: pr.y + gap, tx: pr.x, align: "center", far: false },
          { x: pr.x + gap, y: pr.y - bh * 0.5, tx: pr.x + gap + padX, align: "left", far: false },
          { x: pr.x - bw * 0.5, y: pr.y - gap - bh, tx: pr.x, align: "center", far: false },
          { x: pr.x - gap - bw, y: pr.y - bh * 0.5, tx: pr.x - gap - bw + padX, align: "left", far: false },
          { x: pr.x + gap + 14, y: pr.y - gap - bh, tx: pr.x + gap + 14 + padX, align: "left", far: true },
          { x: pr.x - gap - 14 - bw, y: pr.y + gap, tx: pr.x - gap - 14 - bw + padX, align: "left", far: true }
        ];

        let chosen = null;
        for (const c of cands) {
          const box = [c.x, c.y, c.x + bw, c.y + bh];
          if (box[0] < leftGuard + 8 || box[2] > cam.vw - 10 || box[1] < 10 || box[3] > cam.vh - 10) continue;
          if (!overlaps(box)) { chosen = { ...c, box }; break; }
        }
        if (!chosen) {
          if (framed || isKey || lod.closeDetailAlpha > 0.45) {
            const c = cands[0];
            chosen = { ...c, box: [c.x, c.y, c.x + bw, c.y + bh], crowded: true };
          } else {
            continue;
          }
        }
        occ.push([chosen.box[0] - 3, chosen.box[1] - 3, chosen.box[2] + 3, chosen.box[3] + 3]);

        const dim = dimById[s.id];
        const baseLblAlpha = dim ? 0.25 : chosen.crowded && !framed && !isKey ? 0.62 : 1.0;
        const lblAlpha = baseLblAlpha * lodAlpha;
        const boxCx = (chosen.box[0] + chosen.box[2]) * 0.5;
        const boxCy = (chosen.box[1] + chosen.box[3]) * 0.5;

        ctx.save();
        ctx.globalAlpha = lblAlpha;
        if (chosen.far) {
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y);
          ctx.lineTo(boxCx, boxCy);
          ctx.strokeStyle = hexToRgba(framed ? vis.accentHex : vis.frostHex, 0.45);
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
        if (framed) {
          ctx.fillStyle = selNow || hovNow ? "rgba(6, 9, 16, 0.94)" : "rgba(7, 11, 19, 0.84)";
          ctx.strokeStyle = selNow || hovNow ? hexToRgba(vis.accentHex, 0.92) : hexToRgba(vis.frostHex, 0.50);
          ctx.lineWidth = selNow || hovNow ? 1.15 : 0.9;
          ctx.fillRect(chosen.box[0], chosen.box[1], bw, bh);
          ctx.strokeRect(chosen.box[0] + 0.5, chosen.box[1] + 0.5, bw - 1, bh - 1);
          if (selNow) {
            ctx.fillStyle = vis.accentHex;
            ctx.fillRect(chosen.box[0], chosen.box[1], 3, bh);
          }
        }
        ctx.textBaseline = "middle";
        ctx.fillStyle = eraSt.lost ? "#ff9ca4"
          : (eraSt.besieged ? "#ffe094"
            : (selNow || hovNow ? "#ffffff"
              : isKey ? (isCoolTheme ? "#fff2cc" : "#faeac2")
                : isConn ? "#f4f8ff"
                  : "#eef4ff"));
        drawTrackedText(ctx, labelTxt, chosen.tx, boxCy + 0.5, track, chosen.align, framed ? null : "rgba(2, 5, 11, 0.96)", 4.2);

        // При близком зуме подсвечиваем тактический микро-подзаголовок роли системы
        if (lod.closeDetailAlpha > 0.30 && !dim) {
          const roleKey = eraSt.lost ? "lost" : (s.role || (s.capital ? "capital" : ""));
          const micro = ROLE_MICRO_LABEL[roleKey] || (s.habitable > 0 ? `${s.habitable} ОБИТ.` : "");
          if (micro) {
            const mFont = `500 8.5px ${FONT_MONO}`;
            ctx.font = mFont;
            ctx.globalAlpha = lblAlpha * lod.closeDetailAlpha * 0.78;
            ctx.fillStyle = eraSt.lost ? "#ff9ca4" : (isKey ? "#e9d4a2" : "#9db8d6");
            drawTrackedText(ctx, micro, chosen.tx, chosen.box[3] + 6, 1.0, chosen.align, "rgba(2, 4, 10, 0.92)", 3.0);
          }
        }
        ctx.restore();

        const hitRec = this.hits.systems.find(h => h.id === s.id);
        if (hitRec) hitRec.box = chosen.box;
      }
    }

    // ── 7b. Названия субсекторов (вблизи — поверх свободных зон) и космических зон ──
    if (layers.labels !== false && lod.mapLabelAlpha > 0.05) {
      for (const l of visLabels) {
        const dragPos = dragPrev?.mode === "label" && dragPrev.id === l.id ? dragPrev.atlasPos : null;
        const pr = cam.projectAtlas(dragPos ? dragPos[0] : l.x, dragPos ? dragPos[1] : l.y, 0);
        if (!pr.visible) continue;
        const txt = String(l.text || "");
        const fs = clamp((l.size || 20) * 0.56, 9.5, 18);
        const estW = Math.max(60, txt.length * fs * 0.72 + 16);
        occ.push([pr.x - estW * 0.5, pr.y - fs * 0.8, pr.x + estW * 0.5, pr.y + fs * 0.8 + 8]);
      }
    }

    if (!subsectorsFirst) drawSubsectorTitles();

    if (layers.zones !== false && layers.labels !== false) {
      for (const z of visZones) {
        if (!z.poly?.length) continue;
        const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
        const zTitle = z.name || kd.label;
        if (!zTitle) continue;
        const hi = isSel("zone", z.id) || isHov("zone", z.id);
        const zAlpha = hi ? 1.0 : lod.zoneAlpha * 0.94;
        if (zAlpha <= 0.04) continue;
        const b = bbox(z.poly);
        const cp = cam.projectAtlas((b.x + b.x2) * 0.5, (b.y + b.y2) * 0.5, 0);
        if (!cp.visible) continue;
        const zCol = z.color || kd.color;
        const isTerr = z.kind === "territory";
        const hasTerrEmblem = isTerr && Boolean(z.variant && z.variant !== "none" && TERRITORY_VARIANTS[z.variant]?.art);
        const ownerTxt = isTerr ? String(z.owner || "").trim() : "";
        ctx.save();
        const fs = clamp((isTerr ? 11.2 : 10.2) * Math.pow(cp.scale * 1.4, 0.22), isTerr ? 9.8 : 9.2, isTerr ? 14.2 : 12.6);
        const fontStr = `700 ${fs.toFixed(1)}px ${isTerr ? FONT_DISPLAY : FONT_MONO}`;
        ctx.font = fontStr;
        const txt = zTitle.toUpperCase();
        const track = fs * (isTerr ? 0.14 : 0.16);
        const tw = this._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 12;
        const baseY = (z.kind === "xenos" || hasTerrEmblem) ? cp.y - clamp((b.y2 - b.y) * cp.scale * (hasTerrEmblem ? 0.24 : 0.30), 20, 46) : cp.y;
        const boxH = ownerTxt ? fs * 2.0 + 10 : fs + 8;
        const [lx, ly] = placeAreaTitle(cp.x, baseY, tw, boxH, 24, 34);
        ctx.textBaseline = "middle";
        ctx.fillStyle = hi ? "#ffffff" : liftReadableHex(z.kind === "void" ? (isCoolTheme ? "#c2daf4" : "#d6cbb4") : zCol, isCoolTheme ? 0.72 : 0.64, isCoolTheme);
        ctx.globalAlpha = zAlpha;
        drawTrackedText(ctx, txt, lx, ly, track, "center", "rgba(2, 4, 10, 0.97)", 4.4);
        if (ownerTxt) {
          const ofs = clamp(fs * 0.72, 8.0, 10.2);
          ctx.font = `600 ${ofs.toFixed(1)}px ${FONT_UI}`;
          ctx.globalAlpha = zAlpha * (hi ? 0.95 : 0.80);
          drawTrackedText(ctx, ownerTxt.toUpperCase(), lx, ly + fs * 0.95, ofs * 0.12, "center", "rgba(2, 4, 10, 0.95)", 3.2);
        }
        this.hits.zoneLabels.push({ k: "zone", id: z.id, x1: lx - tw * 0.5, y1: ly - fs * 0.6, x2: lx + tw * 0.5, y2: ly + (ownerTxt ? fs * 1.45 : fs * 0.6) });
        ctx.restore();
      }
    }

    // ── 8. Картографические подписи и пограничные указатели (← → ↑ ↓) ───
    if (layers.labels !== false) {
      for (const l of visLabels) {
        const hi = isSel("label", l.id) || isHov("label", l.id);
        const lAlpha = hi ? 1.0 : lod.mapLabelAlpha;
        if (lAlpha <= 0.04) continue;
        const dragPos = dragPrev?.mode === "label" && dragPrev.id === l.id ? dragPrev.atlasPos : null;
        const lx = dragPos ? dragPos[0] : l.x;
        const ly = dragPos ? dragPos[1] : l.y;
        const pr = cam.projectAtlas(lx, ly, 0);
        if (!pr.visible) continue;
        const txt = String(l.text || "");
        const isPtr = /[←→↑↓]/.test(txt);
        const fs = clamp((l.size || 20) * 0.56, 9.5, 18);

        ctx.save();
        ctx.globalAlpha = lAlpha;
        const fontStr = `${isPtr ? "600" : "700"} ${fs.toFixed(1)}px ${isPtr ? FONT_MONO : FONT_DISPLAY}`;
        ctx.font = fontStr;
        ctx.fillStyle = hi ? "#ffffff" : (l.color ? liftReadableHex(l.color, 0.58, isCoolTheme) : hexToRgba(vis.frostHex, isPtr ? 0.94 : 0.96));
        const track = isPtr ? fs * 0.16 : fs * 0.12;
        const upTxt = txt.toUpperCase();
        drawTrackedText(ctx, upTxt, pr.x, pr.y, track, "center", "rgba(2, 4, 10, 0.95)", 3.8);
        const tw = this._measureText(ctx, upTxt, fontStr) + txt.length * track;

        if (isPtr) {
          const ry = pr.y + 6;
          const hw = Math.max(36, tw * 0.52);
          ctx.strokeStyle = hexToRgba(l.color || vis.accentHex, hi ? 0.85 : 0.36);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(pr.x - hw, ry);
          ctx.lineTo(pr.x + hw, ry);
          ctx.stroke();
          ctx.fillStyle = hexToRgba(l.color || vis.accentHex, hi ? 0.95 : 0.55);
          for (const px of [pr.x - hw, pr.x + hw]) {
            ctx.beginPath();
            ctx.moveTo(px, ry - 2.3); ctx.lineTo(px + 2.3, ry); ctx.lineTo(px, ry + 2.3); ctx.lineTo(px - 2.3, ry);
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.restore();

        this.hits.labels.push({
          k: "label", id: l.id,
          x1: pr.x - tw * 0.5 - 6, y1: pr.y - fs - 4,
          x2: pr.x + tw * 0.5 + 6, y2: pr.y + 8
        });
      }
    }

    // ── 9. Черновики и ручки вершин ГМ-редактора ─────────────────────────
    if (ed) {
      this._drawEditorLayer(ctx, cam, A, nodes, vis, hover, dragPrev);
    }

    // Приводим границы к чистому состоянию
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  _drawCourseLegs(ctx, cam, legs, nodes, routeByPair, { direct, color, dashShift, showTags, preview = false }) {
    let endPr = null;
    ctx.save();
    for (const l of legs) {
      const pa = nodes[l.a]?.pos, pb = nodes[l.b]?.pos;
      if (!pa || !pb) continue;
      const hitR = !direct ? routeByPair.get(`${l.a}|${l.b}`) : null;
      const pts = [];
      const steps = hitR ? 16 : 6;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const ax = hitR ? (mt * mt * pa[0] + 2 * mt * t * hitR.cx + t * t * pb[0]) : (pa[0] + (pb[0] - pa[0]) * t);
        const ay = hitR ? (mt * mt * pa[1] + 2 * mt * t * hitR.cy + t * t * pb[1]) : (pa[1] + (pb[1] - pa[1]) * t);
        const pr = cam.projectAtlas(ax, ay, 0);
        if (pr.depth > 10) pts.push(pr);
      }
      if (pts.length < 2) continue;
      endPr = pts[pts.length - 1];

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = hexToRgba(color, preview ? 0.22 : 0.28);
      ctx.lineWidth = 6.5;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = preview ? 1.8 : 2.3;
      ctx.setLineDash(direct ? [5, 5] : [9, 6]);
      ctx.lineDashOffset = dashShift;
      ctx.stroke();

      if (showTags && l.formula) {
        const mid = pts[Math.floor(pts.length * 0.5)];
        const txt = `${l.formula} сут.${l.hazards?.length ? " ⚠" : ""}`;
        this._drawPill(ctx, txt, mid.x, mid.y - 13, color, "rgba(6, 10, 18, 0.92)");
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

  _drawPill(ctx, text, cx, cy, borderColor, bg, fontSize = 10.5) {
    ctx.save();
    const fontStr = `600 ${fontSize}px ${FONT_MONO}`;
    ctx.font = fontStr;
    const tw = this._measureText(ctx, text, fontStr);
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

  _drawShipTag(ctx, name, x, y, color, active) {
    ctx.save();
    const fontStr = `700 11px ${FONT_UI}`;
    ctx.font = fontStr;
    const txt = String(name || "").toUpperCase();
    const tw = this._measureText(ctx, txt, fontStr);
    const pw = tw + 24, ph = 21;
    const y0 = y - ph * 0.5;
    const hiCol = liftReadableHex(color, 0.30, false);

    // Острый треугольный указатель, привязывающий баннер к медальону корабля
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

    // Светящаяся вертикальная полоса фракции и живой индикатор маяка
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

  _drawEditorLayer(ctx, cam, A, nodes, vis, hover, dragPrev) {
    // 1. Живое превью кисти-ленты или быстрого овала при зажатой ЛКМ
    if (dragPrev?.mode === "brush" && dragPrev.pts?.length) {
      const col = dragPrev.color || vis.accentHex || "#9844e8";
      const ribbon = strokeToRibbonPoly(dragPrev.pts, dragPrev.width || D.brushWidth || 56);
      ctx.save();
      if (ribbon.length >= 3) {
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, ribbon, true)) {
          ctx.fillStyle = hexToRgba(col, 0.24);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(col, 0.96);
          ctx.lineWidth = 2.0;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
        }
      }
      // Тонкая направляющая ось штриха кисти
      ctx.setLineDash([]);
      ctx.beginPath();
      let st = false;
      for (const pt of dragPrev.pts) {
        const pr = cam.projectAtlas(pt[0], pt[1], 0);
        if (pr.depth <= 10) continue;
        if (!st) { ctx.moveTo(pr.x, pr.y); st = true; }
        else ctx.lineTo(pr.x, pr.y);
      }
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    } else if (dragPrev?.mode === "oval" && dragPrev.p0 && dragPrev.p1) {
      const col = dragPrev.color || vis.accentHex || "#9844e8";
      const oval = ellipseToPoly(dragPrev.p0, dragPrev.p1, 10);
      ctx.save();
      ctx.beginPath();
      if (traceProjectedPoly(ctx, cam, oval, true)) {
        ctx.fillStyle = hexToRgba(col, 0.22);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(col, 0.96);
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Черновик рисуемого полигона по точкам (с мягкой заливкой и магнитным кольцом на 1-й точке)
    if (D.pts?.length) {
      const draftCol = D.tool === "zone" ? (ZONE_KINDS[D.zoneKind]?.color || "#f5d782") : "#f5d782";
      const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
      ctx.save();
      if (pv.length >= 3) {
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, pv, true)) {
          ctx.fillStyle = hexToRgba(draftCol, 0.16);
          ctx.fill();
        }
      }
      ctx.beginPath();
      let started = false;
      for (const pt of pv) {
        const pr = cam.projectAtlas(pt[0], pt[1], 0);
        if (pr.depth <= 10) continue;
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; }
        else ctx.lineTo(pr.x, pr.y);
      }
      ctx.strokeStyle = draftCol;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const pr0 = cam.projectAtlas(D.pts[0][0], D.pts[0][1], 0);
      const prCur = D.cursor ? cam.projectAtlas(D.cursor[0], D.cursor[1], 0) : null;
      const nearClose = D.pts.length >= 3 && prCur && Math.hypot(prCur.x - pr0.x, prCur.y - pr0.y) < 22;
      if (nearClose) {
        ctx.beginPath();
        ctx.arc(pr0.x, pr0.y, 13, 0, Math.PI * 2);
        ctx.strokeStyle = "#7cf2b4";
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }

      for (let i = 0; i < D.pts.length; i++) {
        const pr = cam.projectAtlas(D.pts[i][0], D.pts[i][1], 0);
        ctx.fillStyle = i === 0 ? "#7cf2b4" : "#f5d782";
        ctx.strokeStyle = "#060810";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, i === 0 ? (nearClose ? 8.0 : 6.5) : 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Черновик варп-маршрута цветом выбранного типа стабильности
    if (D.routeFrom && D.cursor && nodes[D.routeFrom]?.pos) {
      const rk = ROUTE_KINDS[D.routeKind] || ROUTE_KINDS.stable;
      const a = nodes[D.routeFrom].pos;
      const p1 = cam.projectAtlas(a[0], a[1], 0);
      const p2 = cam.projectAtlas(D.cursor[0], D.cursor[1], 0);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = rk.color || "#f6dc8a";
      ctx.lineWidth = 2.2;
      ctx.setLineDash(D.routeKind === "stable" ? [] : [7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (hover?.k === "system" && hover.id !== D.routeFrom && nodes[hover.id]?.pos) {
        const pt = cam.projectAtlas(nodes[hover.id].pos[0], nodes[hover.id].pos[1], 0);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 20, 0, Math.PI * 2);
        ctx.strokeStyle = rk.color || "#7cf2b4";
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Прямые манипуляторы выбранной фигуры (вершины + промежуточные «+» на гранях + центральная ручка переноса «✥»)
    if (D.editShape && D.tool === "select") {
      const shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp?.poly?.length) {
        let livePoly;
        if (dragPrev?.mode === "move-shape") {
          livePoly = translatePoly(shp.poly, dragPrev.dx || 0, dragPrev.dy || 0);
        } else if (dragPrev?.mode === "mid" && Number.isInteger(dragPrev.edgeIdx) && dragPrev.atlasPos) {
          livePoly = shp.poly.slice();
          livePoly.splice(dragPrev.edgeIdx + 1, 0, dragPrev.atlasPos);
        } else {
          livePoly = shp.poly.map((pt, idx) =>
            (dragPrev?.mode === "vtx" && dragPrev.vtxIdx === idx && dragPrev.atlasPos) ? dragPrev.atlasPos : pt
          );
        }
        ctx.save();
        ctx.beginPath();
        if (traceProjectedPoly(ctx, cam, livePoly, true)) {
          ctx.strokeStyle = hexToRgba(vis.accentHex, 0.96);
          ctx.lineWidth = 2.0;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Промежуточные ручки «+» посередине каждой грани (клик или перетаскивание — вставить новую вершину)
        if (dragPrev?.mode !== "move-shape" && dragPrev?.mode !== "mid") {
          const n = livePoly.length;
          for (let i = 0; i < n; i++) {
            const pA = livePoly[i], pB = livePoly[(i + 1) % n];
            const prA = cam.projectAtlas(pA[0], pA[1], 0);
            const prB = cam.projectAtlas(pB[0], pB[1], 0);
            if (!prA.visible && !prB.visible) continue;
            if (Math.hypot(prB.x - prA.x, prB.y - prA.y) < 28) continue;
            const mx = (prA.x + prB.x) * 0.5, my = (prA.y + prB.y) * 0.5;
            const isHovMid = hover?.k === "mid" && hover.i === i;
            ctx.fillStyle = isHovMid ? "rgba(124, 242, 180, 0.95)" : "rgba(10, 16, 26, 0.82)";
            ctx.strokeStyle = isHovMid ? "#ffffff" : hexToRgba(vis.accentHex, 0.72);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(mx, my, isHovMid ? 6.5 : 5.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = isHovMid ? "#050910" : "#e8f0ff";
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(mx - 2.6, my); ctx.lineTo(mx + 2.6, my);
            ctx.moveTo(mx, my - 2.6); ctx.lineTo(mx, my + 2.6);
            ctx.stroke();
            this.hits.mids.push({ k: "mid", i, x: mx, y: my, r: 10 });
          }
        }

        // Вершины контура (золотые ручки)
        for (let i = 0; i < livePoly.length; i++) {
          const pr = cam.projectAtlas(livePoly[i][0], livePoly[i][1], 0);
          if (!pr.visible) continue;
          const isHovVtx = hover?.k === "vtx" && hover.i === i;
          ctx.fillStyle = isHovVtx ? "#ffffff" : "#f5d782";
          ctx.strokeStyle = "#080b14";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, isHovVtx ? 7.6 : 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          this.hits.vtx.push({ k: "vtx", i, x: pr.x, y: pr.y, r: 13 });
        }

        // Центральная ручка переноса всей области целиком «✥»
        const ctr = polyCentroid(livePoly);
        const prC = cam.projectAtlas(ctr[0], ctr[1], 0);
        if (prC.visible) {
          const isHovMove = hover?.k === "move-shape" || dragPrev?.mode === "move-shape";
          ctx.fillStyle = isHovMove ? vis.accentHex : "rgba(8, 13, 22, 0.90)";
          ctx.strokeStyle = isHovMove ? "#ffffff" : vis.accentHex;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(prC.x, prC.y, isHovMove ? 12 : 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Стрелки 4 направлений внутри ручки переноса
          ctx.strokeStyle = isHovMove ? "#050912" : "#f4f7ff";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(prC.x - 5.2, prC.y); ctx.lineTo(prC.x + 5.2, prC.y);
          ctx.moveTo(prC.x, prC.y - 5.2); ctx.lineTo(prC.x, prC.y + 5.2);
          ctx.stroke();
          this.hits.moveGrip = { k: "move-shape", id: D.editShape.id, x: prC.x, y: prC.y, r: 15 };
        }
        ctx.restore();
      }
    }
  }

  /** Точный хит-тест экранной точки `(sx, sy)` по всем слоям карты. */
  hitTest(sx, sy, cam, A, isGM = false) {
    // 1. Вершины, промежуточные «+» и центральная ручка переноса редактируемого контура
    for (const v of this.hits.vtx) {
      if (Math.hypot(sx - v.x, sy - v.y) <= v.r) return { k: "vtx", id: D.editShape?.id || "", i: v.i };
    }
    for (const m of this.hits.mids) {
      if (Math.hypot(sx - m.x, sy - m.y) <= m.r) return { k: "mid", id: D.editShape?.id || "", i: m.i };
    }
    if (this.hits.moveGrip && Math.hypot(sx - this.hits.moveGrip.x, sy - this.hits.moveGrip.y) <= this.hits.moveGrip.r) {
      return { k: "move-shape", id: this.hits.moveGrip.id };
    }
    // 2. Корабли (и сам медальон, и тактический баннер названия)
    for (let i = this.hits.ships.length - 1; i >= 0; i--) {
      const sh = this.hits.ships[i];
      if (Math.hypot(sx - sh.x, sy - sh.y) <= sh.r) return { k: "ship", id: sh.id };
      if (sh.box && sx >= sh.box[0] && sx <= sh.box[2] && sy >= sh.box[1] && sy <= sh.box[3]) {
        return { k: "ship", id: sh.id };
      }
    }
    // 3. Звёздные системы и миры галактического атласа (круг + плашка названия)
    let bestSys = null, bestD = Infinity;
    for (const syRec of this.hits.systems) {
      const d = Math.hypot(sx - syRec.x, sy - syRec.y);
      if (d <= syRec.r && d < bestD) { bestD = d; bestSys = syRec; }
      else if (syRec.box && sx >= syRec.box[0] && sx <= syRec.box[2] && sy >= syRec.box[1] && sy <= syRec.box[3] && !bestSys) {
        bestSys = syRec;
      }
    }
    if (bestSys) return { k: bestSys.k || "system", id: bestSys.id };

    // 4. Картографические подписи
    for (const lb of this.hits.labels) {
      if (sx >= lb.x1 && sx <= lb.x2 && sy >= lb.y1 && sy <= lb.y2) return { k: "label", id: lb.id };
    }
    // 5. Подписи зон
    for (const zl of this.hits.zoneLabels) {
      if (sx >= zl.x1 && sx <= zl.x2 && sy >= zl.y1 && sy <= zl.y2) return { k: "zone", id: zl.id };
    }
    // 6. Варп-маршруты (ближайший сегмент < 9px)
    let bestRt = null, bestRtD = 9.5;
    for (const rt of this.hits.routes) {
      const pts = rt.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = pointSegDist(sx, sy, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < bestRtD) { bestRtD = d; bestRt = rt; }
      }
    }
    if (bestRt) return { k: "route", id: bestRt.id };

    // 7. Полигоны (зоны -> субсекторы -> секторы) через точный рейкаст в координаты атласа
    if (cam && A) {
      const ap = cam.screenToAtlas(sx, sy);
      const isVis = obj => isGM || !obj?.gmOnly;
      const zones = (A.zones || []).filter(isVis).slice().reverse();
      for (const z of zones) {
        if (z.poly?.length >= 3 && inPoly(ap, z.poly)) return { k: "zone", id: z.id };
      }
      for (const sb of (A.subsectors || []).filter(isVis)) {
        if (sb.poly?.length >= 3 && inPoly(ap, sb.poly)) return { k: "subsector", id: sb.id };
      }
      for (const sc of (A.sectors || []).filter(isVis)) {
        if (sc.poly?.length >= 3 && inPoly(ap, sc.poly)) return { k: "sector", id: sc.id };
      }
    }
    return null;
  }
}
