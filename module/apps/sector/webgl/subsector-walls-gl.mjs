// module/apps/sector/webgl/subsector-walls-gl.mjs
// 3D-голографические экструдированные стены доменов (субсекторов) и цветные внутренние туманности WebGL2.

import { atlasSize } from "../atlas-geometry.mjs";
import { hexToRgb01 } from "../holo-visual.mjs";
import { createProgram } from "./shaders.mjs";

const WALL_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aHi;

uniform mat4 uViewProj;

out vec3 vColor;
out vec2 vUv;
out float vHi;

void main() {
  vColor = aColor;
  vUv = aUv;
  vHi = aHi;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const WALL_FS = `#version 300 es
precision highp float;

in vec3 vColor;
in vec2 vUv;
in float vHi;

uniform float uTime;
uniform float uCamDist;

out vec4 outColor;

void main() {
  float distFade = mix(0.42, 1.0, smoothstep(260.0, 950.0, uCamDist));
  float baseFill = 0.048 + vHi * 0.078;
  // Плоская приземлённая заливка территории субсектора (vUv.y < -0.5)
  if (vUv.y < -0.5) {
    float fillA = baseFill * distFade;
    if (fillA < 0.003) discard;
    outColor = vec4(vColor * (0.90 + vHi * 0.30), fillA);
    return;
  }

  // Бесшовный переход от baseFill на внутреннем крае (vUv.y = 0) к чёткой цветной кромке (vUv.y = 1)
  float edgeLine = smoothstep(0.90, 0.985, vUv.y);
  float innerRim = smoothstep(0.55, 0.92, vUv.y) * (1.0 - edgeLine * 0.45);
  float grad = pow(clamp(vUv.y, 0.0, 1.0), 2.15) * (0.16 + vHi * 0.14);
  float subtlePulse = 0.96 + 0.04 * sin(vUv.x * 0.010 - uTime * 0.42);
  float hiGain = 1.0 + vHi * 0.42;

  vec3 lineCol = mix(vColor * 1.18, vec3(0.96, 0.94, 0.88), 0.18);
  vec3 col = mix(vColor * 0.92, lineCol, clamp(edgeLine + innerRim * 0.48, 0.0, 1.0));
  float alpha = clamp((baseFill + grad + innerRim * (0.12 + vHi * 0.10) + edgeLine * (0.62 + vHi * 0.28)) * subtlePulse * distFade, 0.0, 0.92);
  if (alpha < 0.004) discard;
  outColor = vec4(col * hiGain, alpha);
}
`;

/**
 * Сглаживает замкнутый многоугольник методом ограниченного скругления углов
 * (квадратичная дуга Безье внутри выпуклой оболочки каждых 3 вершин).
 * Гарантирует 0 вылетов/петель на острых и вогнутых стыках и строго сохраняет
 * параллельность общих границ соседних субсекторов.
 */
export function buildSmoothClosedSpline(poly, subdiv = 7) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  const n = poly.length;
  const steps = Math.max(2, Number(subdiv) || 7);
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n];
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const dPrev = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const dNext = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const rad = Math.min(dPrev * 0.28, dNext * 0.28, 48);
    const ax = dPrev > 1e-4 ? p1[0] + ((p0[0] - p1[0]) / dPrev) * rad : p1[0];
    const ay = dPrev > 1e-4 ? p1[1] + ((p0[1] - p1[1]) / dPrev) * rad : p1[1];
    const bx = dNext > 1e-4 ? p1[0] + ((p2[0] - p1[0]) / dNext) * rad : p1[0];
    const by = dNext > 1e-4 ? p1[1] + ((p2[1] - p1[1]) / dNext) * rad : p1[1];
    const denom = Math.max(1, steps - 1);
    for (let s = 0; s < steps; s++) {
      const t = s / denom;
      const omt = 1 - t;
      const x = omt * omt * ax + 2 * omt * t * p1[0] + t * t * bx;
      const y = omt * omt * ay + 2 * omt * t * p1[1] + t * t * by;
      out.push([x, y]);
    }
  }
  return out;
}

/** Вычисляет знак обхода многоугольника (2 * signedArea в координатах атласа X→вправо, Y→вниз). */
function signedPolyArea2(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

/** Смещает замкнутый контур внутрь по митер-нормалям с защитой от складок и инверсий на острых углах. */
function offsetClosedLoopInward(pts, distPx) {
  const n = pts.length;
  if (n < 3) return pts;
  const sign = signedPolyArea2(pts) >= 0 ? 1 : -1;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    let dx1 = curr[0] - prev[0], dy1 = curr[1] - prev[1];
    let dx2 = next[0] - curr[0], dy2 = next[1] - curr[1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    const l2 = Math.hypot(dx2, dy2) || 1;
    dx1 /= l1; dy1 /= l1;
    dx2 /= l2; dy2 /= l2;
    const nx1 = -dy1 * sign, ny1 = dx1 * sign;
    const nx2 = -dy2 * sign, ny2 = dx2 * sign;
    let mx = nx1 + nx2, my = ny1 + ny2;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-4) {
      mx = nx1; my = ny1;
    } else {
      mx /= ml; my /= ml;
    }
    const cosHalf = Math.max(0.55, mx * nx1 + my * ny1);
    const miter = Math.min(distPx * 1.32, distPx / cosHalf);
    out[i] = [curr[0] + mx * miter, curr[1] + my * miter];
  }
  // Убираем возможные локальные складки на крутых дугах (если внутренний сегмент развернулся против внешнего)
  for (let pass = 0; pass < 3; pass++) {
    let fixed = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1];
      const ix = out[j][0] - out[i][0], iy = out[j][1] - out[i][1];
      if (ex * ix + ey * iy < 0) {
        const midX = (out[i][0] + out[j][0]) * 0.5;
        const midY = (out[i][1] + out[j][1]) * 0.5;
        out[i] = [midX, midY];
        out[j] = [midX, midY];
        fixed = true;
      }
    }
    if (!fixed) break;
  }
  return out;
}

/** Триангуляция простого (в том числе вогнутого) 2D-полигона методом отсечения ушей. */
function triangulateSimplePoly(rawPts) {
  if (!Array.isArray(rawPts) || rawPts.length < 3) return [];
  // Убираем дублирующиеся соседние точки
  const pts = [];
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.5) pts.push(p);
  }
  if (pts.length >= 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 0.5) {
    pts.pop();
  }
  if (pts.length < 3) return [];
  // Нормализуем обход к положительному signedPolyArea2
  const idx = pts.map((_, i) => i);
  if (signedPolyArea2(pts) < 0) idx.reverse();

  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ptInTri = (p, a, b, c) => {
    const c1 = cross(a, b, p), c2 = cross(b, c, p), c3 = cross(c, a, p);
    return c1 >= -1e-4 && c2 >= -1e-4 && c3 >= -1e-4;
  };

  const tris = [];
  let guard = idx.length * idx.length + 16;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    const m = idx.length;
    for (let i = 0; i < m; i++) {
      const ia = idx[(i - 1 + m) % m];
      const ib = idx[i];
      const ic = idx[(i + 1) % m];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (cross(a, b, c) <= 1e-4) continue;
      let hasInside = false;
      for (let k = 0; k < m; k++) {
        const ik = idx[k];
        if (ik === ia || ik === ib || ik === ic) continue;
        if (ptInTri(pts[ik], a, b, c)) { hasInside = true; break; }
      }
      if (!hasInside) {
        tris.push(a, b, c);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (idx.length === 3) tris.push(pts[idx[0]], pts[idx[1]], pts[idx[2]]);
  return tris;
}

export class SubsectorWallsGL {
  constructor(gl) {
    this.gl = gl;
    this.wallProg = createProgram(gl, WALL_VS, WALL_FS, ["uViewProj", "uTime", "uCamDist"]);

    this.wallVao = gl.createVertexArray();
    this.wallVbo = gl.createBuffer();
    gl.bindVertexArray(this.wallVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
    gl.bindVertexArray(null);

    this._wallVerts = 0;
    this._sig = "";
    this._fastRef = null;
    this._fastHash = 0;
    this._fastState = "";
  }

  sync(A, { isGM = false, selSubId = "", hovSubId = "" } = {}) {
    const rawSubs = A?.subsectors;
    const { w: cw, h: ch } = atlasSize(A);
    // O(1) безаллокационная проверка хэша полигонов на 60 FPS (без склейки сотен строк каждый кадр)
    let h = (cw * 73856093) ^ (ch * 19349663) ^ (isGM ? 1 : 0);
    let visCount = 0;
    if (Array.isArray(rawSubs)) {
      for (let i = 0; i < rawSubs.length; i++) {
        const sb = rawSubs[i];
        const poly = sb?.poly;
        if (!poly || poly.length < 3 || (!isGM && sb.gmOnly)) continue;
        visCount++;
        const n = poly.length;
        const p0 = poly[0], pm = poly[n >> 1], pn = poly[n - 1];
        const col = sb.color || "";
        h = Math.imul(h ^ n ^ (col.length << 8) ^ (col.charCodeAt(1) || 0), 2654435761)
          ^ (Math.round(p0[0]) * 31 + Math.round(p0[1]) * 17)
          ^ (Math.round(pm[0]) * 13 + Math.round(pm[1]) * 7)
          ^ (Math.round(pn[0]) * 5 + Math.round(pn[1]) * 3);
      }
    }
    const fastState = `${visCount}|${selSubId}|${hovSubId}`;
    if (rawSubs === this._fastRef && h === this._fastHash && fastState === this._fastState) return;
    const subs = Array.isArray(rawSubs) ? rawSubs.filter(sb => (isGM || !sb?.gmOnly) && sb?.poly?.length >= 3) : [];
    const sig = `${cw}x${ch}|${selSubId}|${hovSubId}|` + subs.map(sb =>
      `${sb.id}:${sb.color || ""}:${sb.poly.map(p => `${Math.round(p[0])},${Math.round(p[1])}`).join(",")}`
    ).join(";");
    this._fastRef = rawSubs;
    this._fastHash = h;
    this._fastState = fastState;
    if (sig === this._sig) return;
    this._sig = sig;

    if (!subs.length) {
      this._wallVerts = 0;
      return;
    }

    const wall = [];
    const scaleF = Math.max(1.0, Math.min(3.6, Math.sqrt(Math.max(cw, ch) / 2000)));
    const insetPx = 10.0 * scaleF;

    for (let si = 0; si < subs.length; si++) {
      const sb = subs[si];
      const spline = buildSmoothClosedSpline(sb.poly, 6);
      if (spline.length < 3) continue;
      const hi = (sb.id === selSubId || sb.id === hovSubId) ? 1.0 : 0.0;
      const bandW = (hi > 0.5 ? 44.0 : 34.0) * scaleF;
      const [r0, g0, b0] = hexToRgb01(sb.color || "#66b2ff", [0.40, 0.70, 1.0]);
      // Чистый, насыщенный цвет региона без выбеленной дымки
      const r = Math.min(1.0, r0 * 1.08 + 0.04);
      const g = Math.min(1.0, g0 * 1.08 + 0.04);
      const b = Math.min(1.0, b0 * 1.08 + 0.04);

      const outerLoop = offsetClosedLoopInward(spline, insetPx);
      const innerLoop = offsetClosedLoopInward(outerLoop, bandW);
      const outPts = outerLoop.map(p => [p[0] - cw * 0.5, p[1] - ch * 0.5]);
      const inPts = innerLoop.map(p => [p[0] - cw * 0.5, p[1] - ch * 0.5]);

      // 1. Плоская приземлённая (y = 0) заливка внутренней площади субсектора
      const fillTris = triangulateSimplePoly(inPts);
      for (let ti = 0; ti < fillTris.length; ti++) {
        const p = fillTris[ti];
        wall.push(p[0], 0.0, p[1], r, g, b, 0.0, -1.0, hi);
      }

      // 2. Плоская приземлённая (y = 0) лента границы субсектора с мягким свечением внутрь региона
      let cumDist = 0;
      for (let i = 0; i < outPts.length; i++) {
        const j = (i + 1) % outPts.length;
        const aOut = outPts[i], bOut = outPts[j];
        const aIn = inPts[i], bIn = inPts[j];
        const segLen = Math.hypot(bOut[0] - aOut[0], bOut[1] - aOut[1]);
        const nextDist = cumDist + segLen;

        wall.push(
          aIn[0], 0.0, aIn[1], r, g, b, cumDist, 0.0, hi,
          bIn[0], 0.0, bIn[1], r, g, b, nextDist, 0.0, hi,
          bOut[0], 0.0, bOut[1], r, g, b, nextDist, 1.0, hi,
          aIn[0], 0.0, aIn[1], r, g, b, cumDist, 0.0, hi,
          bOut[0], 0.0, bOut[1], r, g, b, nextDist, 1.0, hi,
          aOut[0], 0.0, aOut[1], r, g, b, cumDist, 1.0, hi
        );
        cumDist = nextDist;
      }
    }

    const gl = this.gl;
    this._wallVerts = wall.length / 9;
    if (this._wallVerts > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.wallVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wall), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
  }

  render(cam, timeSec) {
    if (!this._wallVerts) return;
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const pw = this.wallProg;
    gl.useProgram(pw.prog);
    gl.bindVertexArray(this.wallVao);
    gl.uniformMatrix4fv(pw.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(pw.u.uTime, timeSec);
    gl.uniform1f(pw.u.uCamDist, cam.dist);
    gl.drawArrays(gl.TRIANGLES, 0, this._wallVerts);
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.wallProg) gl.deleteProgram(this.wallProg.prog);
    if (this.wallVao) gl.deleteVertexArray(this.wallVao);
    if (this.wallVbo) gl.deleteBuffer(this.wallVbo);
    this.wallProg = null;
    this.wallVao = null;
    this.wallVbo = null;
    this.gl = null;
  }
}
