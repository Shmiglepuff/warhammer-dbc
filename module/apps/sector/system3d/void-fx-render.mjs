// module/apps/sector/system3d/void-fx-render.mjs
// Каталоги, чистая 3D-математика секторов огня/траекторий снарядов и 2D-проецированный
// 3D-рендерер боевых VFX, секторов огня и векторов манёвров пустотного боя.

import { hexToRgba } from "../holo-visual.mjs";
import { clipPathBegin, clipPathWorld, clipPathEnd, traceClippedPolygon, traceClippedScreenSegment } from "../overlay2d/clip-2d.mjs";

const DEG = Math.PI / 180;
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** Каталог поддерживаемых типов боевых VFX пустотного боя. */
export const VOID_FX_KINDS = Object.freeze({
  lance:        Object.freeze({ key: "lance",        label: "Лэнс-луч",                 short: "Лэнс",          icon: "fa-bolt",        dur: 2200, color: "#ff3b5c" }),
  macrobattery: Object.freeze({ key: "macrobattery", label: "Макробатарея",             short: "Макро",         icon: "fa-burst",       dur: 2400, color: "#ffb44c" }),
  torpedo:      Object.freeze({ key: "torpedo",      label: "Торпедный залп",           short: "Торпеды",       icon: "fa-rocket",      dur: 2800, color: "#ff6b3d" }),
  boarding:     Object.freeze({ key: "boarding",     label: "Абордаж (штурмботы)",      short: "Абордаж",       icon: "fa-jet-fighter", dur: 3200, color: "#6ce8a8" }),
  bombardment:  Object.freeze({ key: "bombardment",  label: "Орбитальная бомбардировка", short: "Бомбардировка", icon: "fa-meteor",      dur: 3000, color: "#ff5638" })
});

/** Палитры лучей лэнс-излучателей (рубин / золото / лазурь). */
export const LANCE_PALETTES = Object.freeze({
  ruby:  Object.freeze({ label: "Рубин",  beam: "#ff3858", core: "#ffe6ec", glow: "#ff2048" }),
  gold:  Object.freeze({ label: "Золото", beam: "#f4c24e", core: "#fff9dc", glow: "#ffaa24" }),
  azure: Object.freeze({ label: "Лазурь", beam: "#40d4ff", core: "#e8fbff", glow: "#1ca4ff" })
});

// Zero-allocation scratch projection points for 60 FPS overlay
const _vA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _vB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _vC = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

const clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v);
export const cleanHex = (raw, fb = "#ff3b5c") => (/^#[0-9a-f]{6}$/i.test(String(raw || "").trim()) ? String(raw).trim().toLowerCase() : fb);

function seededUnit(seed, salt = 1) {
  let h = ((Number(seed) || 1) * 2654435761 + salt * 374761393) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Нормализует тип пустотного эффекта из названия/типа оружия. */
export function normalizeVoidFxKind(raw) {
  const k = String(raw || "").trim().toLowerCase();
  if (VOID_FX_KINDS[k]) return k;
  if (/lance|beam|melta|лазер|лэнс/.test(k)) return "lance";
  if (/macro|battery|nova|cannon|макро|батар|нова/.test(k)) return "macrobattery";
  if (/torp|missile|торпед/.test(k)) return "torpedo";
  if (/board|assault|craft|bomber|fighter|абордаж|штурм/.test(k)) return "boarding";
  if (/bombard|orbital|exterminatus|бомбард|орбитал/.test(k)) return "bombardment";
  return "lance";
}

// ── Чистая 3D-математика секторов огня и траекторий снарядов ────────────────

/** Базис корабля в мировой плоскости XZ (нос -X = (-cos,0,sin), правый борт -Z = (-sin,0,-cos)). */
export function shipBasisFromYaw(yaw = 0) {
  const y = Number.isFinite(yaw) ? yaw : 0;
  const cy = Math.cos(y), sy = Math.sin(y);
  return { fwd: [-cy, 0, sy], star: [-sy, 0, -cy], port: [sy, 0, cy] };
}

/** Генерирует 3D-полигон сектора огня на орбитальной плоскости корабля (0° = нос, +90° = ПБ, -90° = ЛБ). */
export function computeFiringArcPolygon(originWorld, yaw, startDeg, endDeg, radius, { innerRadius = 0, segments = 14 } = {}) {
  const ox = Number(originWorld?.[0]) || 0, oy = Number(originWorld?.[1]) || 0, oz = Number(originWorld?.[2]) || 0;
  const rOut = Math.max(4, Number(radius) || 80);
  const rIn = Math.max(0, Math.min(rOut - 1, Number(innerRadius) || 0));
  const segs = Math.max(3, Math.min(48, Math.round(Number(segments) || 14)));
  const { fwd, star } = shipBasisFromYaw(yaw);
  const a0 = Number(startDeg) * DEG, a1 = Number(endDeg) * DEG;
  const pts = [];
  const ptAt = (ang, rad) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    return [ox + (fwd[0] * ca + star[0] * sa) * rad, oy, oz + (fwd[2] * ca + star[2] * sa) * rad];
  };
  if (rIn <= 0.01) pts.push([ox, oy, oz]);
  for (let i = 0; i <= segs; i++) pts.push(ptAt(a0 + (a1 - a0) * (i / segs), rOut));
  if (rIn > 0.01) for (let i = segs; i >= 0; i--) pts.push(ptAt(a0 + (a1 - a0) * (i / segs), rIn));
  return pts;
}

/** Строит набор секторов огня (Нос 90° / НП 270° / ПБ 90° / ЛБ 90°) с учётом живых `shipWorld` и `yaw`. */
export function buildShipFiringArcs(shipState, { radius = null, includeWideProw = null } = {}) {
  const origin = shipState?.shipWorld || [0, 0, 0];
  let yaw = Number(shipState?.yaw);
  if (!Number.isFinite(yaw)) {
    const prev = shipState?.prevWorld;
    const dx = Array.isArray(prev) ? origin[0] - prev[0] : 0;
    const dz = Array.isArray(prev) ? origin[2] - prev[2] : 0;
    yaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dz, -dx) : 0;
  }
  const st = String(shipState?.f?.actor?.system?.shipType || shipState?.shipType || "");
  const isEscort = st === "transport" || st === "raider" || st === "frigate";
  const wideProw = includeWideProw !== null ? Boolean(includeWideProw) : !isEscort;
  const baseR = Number.isFinite(Number(radius)) ? Number(radius) : (isEscort ? 78 : 98);
  const sCol = cleanHex(shipState?.sCol || shipState?.f?.color, "#e8c47a");
  const mk = (key, label, startDeg, endDeg, r, color, fillAlpha, strokeAlpha, dashed, segs) => ({
    key, label, startDeg, endDeg, radius: r, color, fillAlpha, strokeAlpha, dashed,
    points: computeFiringArcPolygon(origin, yaw, startDeg, endDeg, r, { innerRadius: 14, segments: segs })
  });
  const arcs = [];
  if (wideProw) arcs.push(mk("prow270", "НП 270°", -135, 135, baseR * 0.92, sCol, 0.045, 0.28, true, 24));
  arcs.push(
    mk("prow90", "Н 90°",   -45,   45, baseR,        "#f6cf70", 0.12,  0.62, false, 12),
    mk("star90", "ПБ 90°",   45,  135, baseR * 0.84, "#5ec8ff", 0.085, 0.48, false, 12),
    mk("port90", "ЛБ 90°", -135,  -45, baseR * 0.84, "#ff7a68", 0.085, 0.48, false, 12)
  );
  return { origin, yaw, radius: baseR, wideProw, arcs };
}

/** Оценка 3D квадратичной кривой Безье при `t ∈ [0, 1]`. */
export function evalQuadraticBezier3D(p0, p1, p2, t) {
  const u = clamp01(t), m = 1 - u;
  return [
    m * m * p0[0] + 2 * m * u * p1[0] + u * u * p2[0],
    m * m * p0[1] + 2 * m * u * p1[1] + u * u * p2[1],
    m * m * p0[2] + 2 * m * u * p1[2] + u * u * p2[2]
  ];
}

/** Оценка 3D кубической кривой Безье при `t ∈ [0, 1]`. */
export function evalCubicBezier3D(p0, p1, p2, p3, t) {
  const u = clamp01(t), m = 1 - u, m2 = m * m, u2 = u * u;
  return [
    m2 * m * p0[0] + 3 * m2 * u * p1[0] + 3 * m * u2 * p2[0] + u2 * u * p3[0],
    m2 * m * p0[1] + 3 * m2 * u * p1[1] + 3 * m * u2 * p2[1] + u2 * u * p3[1],
    m2 * m * p0[2] + 3 * m2 * u * p1[2] + 3 * m * u2 * p2[2] + u2 * u * p3[2]
  ];
}

function perpHorizontal(fromPos, toPos) {
  const dx = toPos[0] - fromPos[0], dz = toPos[2] - fromPos[2];
  const len = Math.hypot(dx, dz) || 1;
  return { dx, dz, len, nx: -dz / len, nz: dx / len };
}

/** Детерминированная интерполяция положения/фазы снаряда, штурмботов или луча в 3D. */
export function sampleVoidProjectile(fx, uRaw, fromPos, toPos, slotIdx = 0, slotTotal = 1) {
  const u = clamp01(uRaw);
  const kind = normalizeVoidFxKind(fx?.kind);
  const seed = Number(fx?.seed) || 1;
  const total = Math.max(1, Number(slotTotal) || 1);
  const { dx, dz, len, nx, nz } = perpHorizontal(fromPos, toPos);
  const spread = total > 1 ? ((slotIdx / (total - 1)) - 0.5) * 2 : 0;

  if (kind === "lance") {
    const beamAlpha = u < 0.12 ? (u / 0.12) : u < 0.72 ? 1.0 : Math.max(0, 1 - (u - 0.72) / 0.28);
    return { kind, phase: u < 0.12 ? "charge" : (u < 0.72 ? "beam" : "fade"), pos: toPos, fromPos, toPos, beamAlpha, impactPhase: u < 0.12 ? 0 : clamp01((u - 0.12) / 0.88) };
  }

  if (kind === "macrobattery") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.42 : 0)) / 0.44;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, tailPos: fromPos, impactU: 0 };
    const rLat = (seededUnit(seed, slotIdx * 7 + 3) - 0.5) * Math.min(48, len * 0.18 + 10);
    const rArcY = 8 + seededUnit(seed, slotIdx * 11 + 5) * Math.min(28, len * 0.09 + 10);
    const ctrl = [(fromPos[0] + toPos[0]) * 0.5 + nx * rLat, (fromPos[1] + toPos[1]) * 0.5 + rArcY, (fromPos[2] + toPos[2]) * 0.5 + nz * rLat];
    if (localU <= 1) {
      return { kind, phase: "flight", localU, pos: evalQuadraticBezier3D(fromPos, ctrl, toPos, localU), tailPos: evalQuadraticBezier3D(fromPos, ctrl, toPos, Math.max(0, localU - 0.16)), impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.45);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, tailPos: toPos, impactU };
  }

  if (kind === "torpedo") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.14 : 0)) / 0.72;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, trail: [], impactU: 0 };
    const side = (slotIdx % 2 === 0 ? 1 : -1) * (0.45 + Math.abs(spread) * 0.85);
    const bowPush = Math.min(115, Math.max(38, len * 0.38));
    const c1 = [fromPos[0] + dx * 0.24 + nx * side * bowPush, fromPos[1] + 10 + (slotIdx % 3) * 4, fromPos[2] + dz * 0.24 + nz * side * bowPush];
    const c2 = [fromPos[0] + dx * 0.72 + nx * side * bowPush * 0.55, (fromPos[1] + toPos[1]) * 0.5 + 6, fromPos[2] + dz * 0.72 + nz * side * bowPush * 0.55];
    if (localU <= 1) {
      const eased = 0.25 * localU + 0.75 * localU * localU;
      const trail = [];
      const span = Math.min(eased, 0.34);
      for (let k = 0; k <= 10; k++) trail.push(evalCubicBezier3D(fromPos, c1, c2, toPos, Math.max(0, eased - span * (1 - k / 10))));
      return { kind, phase: "flight", localU: eased, pos: evalCubicBezier3D(fromPos, c1, c2, toPos, eased), prev: evalCubicBezier3D(fromPos, c1, c2, toPos, Math.max(0, eased - 0.03)), trail, impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.26);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, prev: toPos, trail: [], impactU };
  }

  if (kind === "boarding") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.22 : 0)) / 0.68;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, prev: fromPos, trail: [], impactU: 0 };
    const wingSign = slotIdx % 2 === 0 ? 1 : -1;
    const archSide = wingSign * Math.min(88, Math.max(28, len * 0.28));
    const weaveAmp = Math.min(18, Math.max(6, len * 0.05));
    const weaveFreq = 3.5 + (slotIdx % 3) * 0.8;
    const midC = [(fromPos[0] + toPos[0]) * 0.5 + nx * archSide, (fromPos[1] + toPos[1]) * 0.5 + 14 + wingSign * 4, (fromPos[2] + toPos[2]) * 0.5 + nz * archSide];
    const evalBoat = s => {
      const base = evalQuadraticBezier3D(fromPos, midC, toPos, s);
      const env = Math.sin(Math.PI * s);
      const w = Math.sin(s * Math.PI * weaveFreq + slotIdx * 1.4) * weaveAmp * env;
      return [base[0] + nx * w, base[1] + Math.cos(s * Math.PI * weaveFreq) * 4 * env, base[2] + nz * w];
    };
    if (localU <= 1) {
      const trail = [];
      for (let k = 0; k <= 6; k++) trail.push(evalBoat(Math.max(0, localU - 0.18 * (1 - k / 6))));
      return { kind, phase: "flight", localU, pos: evalBoat(localU), prev: evalBoat(Math.max(0, localU - 0.035)), trail, impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.24);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, prev: toPos, trail: [], impactU };
  }

  const localU = (u - (total > 1 ? (slotIdx / total) * 0.45 : 0)) / 0.46;
  const ang = seededUnit(seed, slotIdx * 13 + 7) * Math.PI * 2;
  const rFrac = 0.18 + seededUnit(seed, slotIdx * 17 + 11) * 0.52;
  const targetR = Math.max(10, Number(fx?.targetR) || 18);
  const strikePos = [
    toPos[0] + Math.cos(ang) * targetR * rFrac,
    toPos[1] + (seededUnit(seed, slotIdx * 19 + 2) - 0.5) * targetR * 0.35,
    toPos[2] + Math.sin(ang) * targetR * rFrac
  ];
  if (localU < 0) return { kind: "bombardment", phase: "queued", localU: 0, pos: strikePos, strikePos, beamAlpha: 0, shockU: 0 };
  if (localU <= 1) {
    const beamAlpha = localU < 0.18 ? (localU / 0.18) : localU < 0.65 ? 1 : Math.max(0, 1 - (localU - 0.65) / 0.35);
    return { kind: "bombardment", phase: "strike", localU, pos: strikePos, strikePos, beamAlpha, shockU: clamp01((localU - 0.14) / 0.86) };
  }
  return { kind: "bombardment", phase: "done", localU: 1, pos: strikePos, strikePos, beamAlpha: 0, shockU: 1 };
}

// ── 2D-проецированный 3D-рендерер боевых VFX, секторов и векторов ──────────

function resolveLivePoint(kind, id, fallbackPos, { shipById, bodyById, S3D }) {
  const fromShip = () => {
    const sh = shipById.get(id);
    if (sh?.shipWorld) return { pos: sh.shipWorld, r: 16 };
    const sp = S3D?.shipPosMap?.get?.(id);
    return sp?.pos ? { pos: sp.pos, r: sp.r || 16 } : null;
  };
  const fromBody = () => {
    const b = bodyById.get(id);
    if (b?.pos) return { pos: b.pos, r: b.r || 18 };
    const bp = S3D?.bodyPosMap?.get?.(id);
    return bp?.pos ? { pos: bp.pos, r: bp.r || 18 } : null;
  };
  if (id) {
    const first = kind === "body" ? (fromBody() || fromShip()) : (fromShip() || fromBody());
    if (first) return first;
  }
  return Array.isArray(fallbackPos) && fallbackPos.length >= 3 ? { pos: fallbackPos, r: 16 } : null;
}

function drawProjectedPolygon(ctx, cam, pts, fillStyle, strokeStyle, lineWidth = 1.0, dashed = false) {
  if (!pts || pts.length < 3) return;
  ctx.save();
  ctx.beginPath();
  if (!traceClippedPolygon(ctx, cam, pts, { isWorld: true })) { ctx.restore(); return; }
  if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash([4, 4]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectedRing(ctx, cam, center, radW, strokeStyle, lineWidth = 1.5) {
  ctx.save();
  ctx.beginPath();
  clipPathBegin(ctx, cam);
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    clipPathWorld(center[0] + Math.cos(a) * radW, center[1], center[2] + Math.sin(a) * radW);
  }
  if (clipPathEnd()) {
    ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth; ctx.stroke();
  }
  ctx.restore();
}

function drawBeam3Layer(ctx, p0, p1, beamCol, coreCol, alpha, wOuter, wMid, wCore) {
  ctx.lineCap = "round";
  for (const [col, w] of [[hexToRgba(beamCol, 0.26 * alpha), wOuter], [hexToRgba(beamCol, 0.84 * alpha), wMid], [hexToRgba(coreCol, 0.96 * alpha), wCore]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
}

function drawOrientedChevron(ctx, cam, headW, prevW, lenPx, halfW, fillStyle, strokeStyle) {
  const pH = cam.projectWorld(headW[0], headW[1], headW[2], _vA);
  const pP = cam.projectWorld(prevW[0], prevW[1], prevW[2], _vB);
  if (pH.depth <= 10) return;
  const ang = (pP.depth > 10 && Math.hypot(pH.x - pP.x, pH.y - pP.y) > 0.25) ? Math.atan2(pH.y - pP.y, pH.x - pP.x) : 0;
  ctx.save();
  ctx.translate(pH.x, pH.y);
  ctx.rotate(ang);
  ctx.fillStyle = fillStyle; ctx.strokeStyle = strokeStyle; ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(lenPx, 0); ctx.lineTo(-lenPx * 0.55, -halfW); ctx.lineTo(-lenPx * 0.25, 0); ctx.lineTo(-lenPx * 0.55, halfW);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawFiringArcsLayer(ctx, cam, ships3D) {
  for (let i = 0; i < ships3D.length; i++) {
    const sh = ships3D[i];
    if (!sh?.shipWorld) continue;
    const pack = buildShipFiringArcs(sh);
    const { fwd, star } = shipBasisFromYaw(pack.yaw);
    for (let ai = 0; ai < pack.arcs.length; ai++) {
      const arc = pack.arcs[ai];
      drawProjectedPolygon(ctx, cam, arc.points, hexToRgba(arc.color, arc.fillAlpha), hexToRgba(arc.color, arc.strokeAlpha), arc.key === "prow90" ? 1.25 : 0.95, arc.dashed);
      if (cam.dist < 980 && arc.key !== "prow270") {
        const midAng = ((arc.startDeg + arc.endDeg) * 0.5) * DEG;
        const lr = arc.radius * 0.72;
        const lp = cam.projectWorld(
          pack.origin[0] + (fwd[0] * Math.cos(midAng) + star[0] * Math.sin(midAng)) * lr,
          pack.origin[1] + 1,
          pack.origin[2] + (fwd[2] * Math.cos(midAng) + star[2] * Math.sin(midAng)) * lr,
          _vB
        );
        if (lp.visible && lp.depth > 10) {
          ctx.save();
          ctx.font = `600 8.5px ${FONT_MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = hexToRgba(arc.color, 0.85);
          ctx.fillText(arc.label, lp.x, lp.y);
          ctx.restore();
        }
      }
    }
  }
}

function drawManeuverVector(ctx, cam, fromPos, toPos, color, label = "", dashPhase = 0) {
  const { len, nx, nz } = perpHorizontal(fromPos, toPos);
  if (len < 6) return;
  const ctrl = [(fromPos[0] + toPos[0]) * 0.5 + nx * Math.min(44, len * 0.14), (fromPos[1] + toPos[1]) * 0.5 + Math.min(18, len * 0.05), (fromPos[2] + toPos[2]) * 0.5 + nz * Math.min(44, len * 0.14)];
  ctx.save();
  ctx.beginPath();
  clipPathBegin(ctx, cam);
  let lastP = null, prevP = null;
  for (let i = 0; i <= 18; i++) {
    const w = evalQuadraticBezier3D(fromPos, ctrl, toPos, i / 18);
    clipPathWorld(w[0], w[1], w[2]);
    if (i === 17) {
      const p = cam.projectWorld(w[0], w[1], w[2], _vA);
      if (p.depth > 10) prevP = { x: p.x, y: p.y };
    } else if (i === 18) {
      const p = cam.projectWorld(w[0], w[1], w[2], _vB);
      if (p.depth > 10) lastP = { x: p.x, y: p.y };
    }
  }
  if (clipPathEnd()) {
    ctx.strokeStyle = hexToRgba(color, 0.82); ctx.lineWidth = 1.65;
    ctx.setLineDash([6, 5]); ctx.lineDashOffset = -dashPhase * 24; ctx.stroke(); ctx.setLineDash([]);
  }
  if (lastP && prevP) {
    const ang = Math.atan2(lastP.y - prevP.y, lastP.x - prevP.x);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(lastP.x, lastP.y);
    ctx.lineTo(lastP.x - Math.cos(ang - 0.45) * 9, lastP.y - Math.sin(ang - 0.45) * 9);
    ctx.lineTo(lastP.x - Math.cos(ang + 0.45) * 9, lastP.y - Math.sin(ang + 0.45) * 9);
    ctx.closePath(); ctx.fill();
  }
  if (label) {
    const mw = evalQuadraticBezier3D(fromPos, ctrl, toPos, 0.5);
    const mp = cam.projectWorld(mw[0], mw[1] + 6, mw[2], _vC);
    if (mp.visible && mp.depth > 10) {
      ctx.font = `600 8.5px ${FONT_MONO}`; ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(4, 7, 14, 0.92)"; ctx.lineWidth = 2.6;
      ctx.strokeText(label.toUpperCase(), mp.x, mp.y);
      ctx.fillStyle = color; ctx.fillText(label.toUpperCase(), mp.x, mp.y);
    }
  }
  ctx.restore();
}

function drawLanceFx(ctx, cam, fx, u, fromPos, toPos) {
  const sample = sampleVoidProjectile(fx, u, fromPos, toPos);
  const pal = LANCE_PALETTES[fx.palette] || LANCE_PALETTES.ruby;
  const beamCol = fx.color || pal.beam;
  const p0 = cam.projectWorld(fromPos[0], fromPos[1], fromPos[2], _vA);
  const p1 = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vB);
  if (p0.depth <= 10 || p1.depth <= 10) return;

  ctx.save();
  if (sample.phase === "charge") {
    ctx.strokeStyle = hexToRgba(beamCol, 0.85); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p0.x, p0.y, 4 + (1 - u / 0.12) * 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = hexToRgba(pal.core, 0.42); ctx.setLineDash([4, 4]);
    ctx.beginPath();
    if (traceClippedScreenSegment(ctx, p0.x, p0.y, p1.x, p1.y, cam.vw, cam.vh)) ctx.stroke();
    ctx.restore(); return;
  }
  const a = sample.beamAlpha, pulse = 1 + Math.sin(u * 48) * 0.14;
  drawBeam3Layer(ctx, p0, p1, beamCol, pal.core, a, 14 * pulse, 5.4 * pulse, 2.1 * pulse);
  ctx.fillStyle = hexToRgba(pal.core, 0.9 * a);
  ctx.beginPath(); ctx.arc(p0.x, p0.y, 4.5 * pulse, 0, Math.PI * 2); ctx.fill();

  const imp = sample.impactPhase;
  const bloomR = 14 + Math.sin(Math.min(1, imp * 1.4) * Math.PI) * 18;
  const grd = ctx.createRadialGradient(p1.x, p1.y, 1, p1.x, p1.y, bloomR);
  grd.addColorStop(0, hexToRgba(pal.core, 0.95 * a));
  grd.addColorStop(0.45, hexToRgba(beamCol, 0.62 * a));
  grd.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(p1.x, p1.y, bloomR, 0, Math.PI * 2); ctx.fill();

  for (let ei = 0; ei < 12; ei++) {
    const ang = seededUnit(fx.seed, ei * 7 + 1) * Math.PI * 2;
    const spd = 18 + seededUnit(fx.seed, ei * 11 + 3) * 42;
    const elev = (seededUnit(fx.seed, ei * 13 + 5) - 0.3) * 28;
    const ep = cam.projectWorld(toPos[0] + Math.cos(ang) * spd * imp, toPos[1] + elev * imp, toPos[2] + Math.sin(ang) * spd * imp, _vC);
    if (ep.depth <= 10) continue;
    const ea = Math.max(0, (1 - imp) * 0.92);
    ctx.fillStyle = ei % 2 === 0 ? hexToRgba(pal.core, ea) : hexToRgba(beamCol, ea);
    ctx.beginPath(); ctx.arc(ep.x, ep.y, 1.4 + (1 - imp) * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMacrobatteryFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 7;
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      const pH = cam.projectWorld(st.pos[0], st.pos[1], st.pos[2], _vA);
      const pT = cam.projectWorld(st.tailPos[0], st.tailPos[1], st.tailPos[2], _vB);
      if (pH.depth > 10 && pT.depth > 10) {
        const g = ctx.createLinearGradient(pH.x, pH.y, pT.x, pT.y);
        g.addColorStop(0, "#fff8dc"); g.addColorStop(0.45, hexToRgba(fx.color, 0.92)); g.addColorStop(1, "rgba(255,160,60,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(pT.x, pT.y); ctx.lineTo(pH.x, pH.y); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(pH.x, pH.y, 2.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (st.phase === "impact") {
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        const fade = 1 - st.impactU;
        ctx.strokeStyle = hexToRgba(fx.color, 0.85 * fade); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 4 + st.impactU * 18, 0, Math.PI * 2); ctx.stroke();
        for (let sp = 0; sp < 5; sp++) {
          const sa = seededUnit(fx.seed + i * 31, sp * 5 + 2) * Math.PI * 2;
          ctx.strokeStyle = hexToRgba("#fff2c2", 0.9 * fade); ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pi.x + Math.cos(sa) * (3 + st.impactU * 10), pi.y + Math.sin(sa) * (3 + st.impactU * 10));
          ctx.lineTo(pi.x + Math.cos(sa) * (9 + st.impactU * 22), pi.y + Math.sin(sa) * (9 + st.impactU * 22));
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

function drawTorpedoFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 4;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      for (let k = 0; k < st.trail.length - 1; k++) {
        const p0 = cam.projectWorld(st.trail[k][0], st.trail[k][1], st.trail[k][2], _vA);
        const p1 = cam.projectWorld(st.trail[k + 1][0], st.trail[k + 1][1], st.trail[k + 1][2], _vB);
        if (p0.depth <= 10 || p1.depth <= 10) continue;
        const f = (k + 1) / (st.trail.length - 1);
        ctx.strokeStyle = f > 0.72 ? hexToRgba(fx.color, 0.85 * f) : `rgba(196,212,228,${(0.38 * f).toFixed(2)})`;
        ctx.lineWidth = 1.2 + (1 - f) * 2.4;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      drawOrientedChevron(ctx, cam, st.pos, st.prev, 7, 3.2, "#fff0b2", fx.color);
    } else if (st.phase === "impact") {
      const fade = 1 - st.impactU;
      drawProjectedRing(ctx, cam, toPos, 10 + st.impactU * 38, hexToRgba(fx.color, 0.9 * fade), 2.2);
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        ctx.fillStyle = hexToRgba("#fff4d0", 0.85 * fade);
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 4 + fade * 10, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBoardingFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 6;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      if (st.trail.length >= 2) {
        ctx.beginPath();
        clipPathBegin(ctx, cam);
        for (let k = 0; k < st.trail.length; k++) clipPathWorld(st.trail[k][0], st.trail[k][1], st.trail[k][2]);
        if (clipPathEnd()) {
          ctx.strokeStyle = hexToRgba(fx.color, 0.36); ctx.lineWidth = 1.1; ctx.setLineDash([2, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      drawOrientedChevron(ctx, cam, st.pos, st.prev, 5.2, 3.4, fx.color, "#e8fff2");
    } else if (st.phase === "impact") {
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        ctx.strokeStyle = hexToRgba(fx.color, 0.85 * (1 - st.impactU)); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 6 + st.impactU * 14, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawBombardmentFx(ctx, cam, fx, u, fromPos, toPos, targetR) {
  const count = fx.salvoCount || 5;
  const fxWithR = { ...fx, targetR: Math.max(12, targetR || 18) };
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fxWithR, u, fromPos, toPos, i, count);
    if (st.phase !== "strike") continue;
    const pFrom = cam.projectWorld(fromPos[0], fromPos[1], fromPos[2], _vA);
    const pHit = cam.projectWorld(st.strikePos[0], st.strikePos[1], st.strikePos[2], _vB);
    if (pFrom.depth > 10 && pHit.depth > 10 && st.beamAlpha > 0.02) {
      drawBeam3Layer(ctx, pFrom, pHit, fx.color, "#fff4ce", st.beamAlpha, 9.5, 3.2, 1.3);
    }
    if (st.shockU > 0 && st.shockU < 1) {
      const fade = 1 - st.shockU;
      drawProjectedRing(ctx, cam, st.strikePos, 4 + st.shockU * Math.max(22, targetR * 1.45), hexToRgba(fx.color, 0.9 * fade), 2.1);
      if (st.shockU > 0.15) drawProjectedRing(ctx, cam, st.strikePos, 2 + (st.shockU - 0.15) * Math.max(18, targetR * 1.05), hexToRgba("#ffe49e", 0.72 * fade), 1.3);
      if (pHit.depth > 10) {
        ctx.fillStyle = hexToRgba("#fff4cf", 0.92 * fade);
        ctx.beginPath(); ctx.arc(pHit.x, pHit.y, 2.5 + fade * 6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Отрисовка всех слоёв пустотной тактики и активных боевых VFX для переданного состояния. */
export function renderVoidFxLayers(S3D, ctx, { now, st, activeFx = [], bodies3D = [], ships3D = [], vis } = {}) {
  if (!S3D || !ctx || !S3D.cam || !st) return;
  const hasManualArrows = st.showManeuverArrows && st.maneuverArrows.length > 0;
  const flyingShips = st.showManeuverArrows ? ships3D.filter(sh => sh && sh.flyU < 1 && sh.arcPts?.length >= 2) : [];
  if (!st.showFiringArcs && !hasManualArrows && !flyingShips.length && !activeFx.length) return;

  const cam = S3D.cam;
  const shipById = new Map();
  for (let i = 0; i < ships3D.length; i++) if (ships3D[i]?.f?.id) shipById.set(ships3D[i].f.id, ships3D[i]);
  const bodyById = new Map();
  for (let i = 0; i < bodies3D.length; i++) if (bodies3D[i]?.id) bodyById.set(bodies3D[i].id, bodies3D[i]);
  const lookup = { shipById, bodyById, S3D };

  if (st.showFiringArcs && ships3D.length) drawFiringArcsLayer(ctx, cam, ships3D);
  for (let i = 0; i < flyingShips.length; i++) {
    const sh = flyingShips[i];
    drawManeuverVector(ctx, cam, sh.shipWorld, sh.arcPts[sh.arcPts.length - 1], sh.sCol || vis?.accentHex || "#74e2ff", "", S3D.time || 0);
  }
  if (hasManualArrows) {
    for (let i = 0; i < st.maneuverArrows.length; i++) {
      const mv = st.maneuverArrows[i];
      const pF = resolveLivePoint(mv.fromKind, mv.fromId, mv.fromPos, lookup);
      const pT = resolveLivePoint(mv.toKind, mv.toId, mv.toPos, lookup);
      if (pF && pT) drawManeuverVector(ctx, cam, pF.pos, pT.pos, mv.color, mv.label, S3D.time || 0);
    }
  }
  for (let i = 0; i < activeFx.length; i++) {
    const fx = activeFx[i];
    const u = clamp01((now - fx.t0) / Math.max(1, fx.dur));
    if (u >= 1) continue;
    const src = resolveLivePoint(fx.fromKind, fx.fromId, fx.fromPos, lookup);
    const dst = resolveLivePoint(fx.toKind, fx.toId, fx.toPos, lookup);
    if (!src || !dst) continue;
    const fromPos = src.pos;
    let toPos = dst.pos;
    if (Math.hypot(toPos[0] - fromPos[0], toPos[1] - fromPos[1], toPos[2] - fromPos[2]) < 2) {
      toPos = [fromPos[0] + 4, Math.max(-12, fromPos[1] - 18), fromPos[2] + 4];
    }
    if (fx.kind === "lance") drawLanceFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "macrobattery") drawMacrobatteryFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "torpedo") drawTorpedoFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "boarding") drawBoardingFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "bombardment") drawBombardmentFx(ctx, cam, fx, u, fromPos, toPos, dst.r || 18);
  }
}
