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
  float distFade = mix(0.28, 1.0, smoothstep(280.0, 900.0, uCamDist));
  float topRail = smoothstep(0.968, 0.996, vUv.y);
  float baseRail = (1.0 - smoothstep(0.0, 0.032, vUv.y)) * step(0.36, fract(vUv.x * 0.045));
  float midBand = pow(max(1e-4, vUv.y), 2.2) * 0.16 + pow(max(1e-4, 1.0 - vUv.y), 3.0) * 0.10 + 0.035;
  float scan = 0.88 + 0.12 * sin(vUv.y * 54.0 - uTime * 1.4);
  float sweep = 0.88 + 0.12 * sin(vUv.x * 0.018 - uTime * 0.65);
  float curtain = midBand * scan * sweep;
  float hiGain = 1.0 + vHi * 0.44;

  vec3 glassCol = vColor * (curtain * 0.88 + baseRail * 0.52);
  vec3 railCol = mix(vColor * 1.38, vec3(0.96, 0.98, 1.0), 0.36) * 1.32;
  vec3 col = mix(glassCol * 1.08, railCol, topRail * 0.92) * hiGain * distFade;
  float alpha = clamp((curtain * 0.62 + topRail * 0.88 + baseRail * 0.44) * hiGain * distFade, 0.0, 0.92);
  if (alpha < 0.005) discard;
  outColor = vec4(col, alpha);
}
`;

/** Строит сглаженный замкнутый Catmull-Rom сплайн по вершинам многоугольника. */
export function buildSmoothClosedSpline(poly, subdiv = 7) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  const n = poly.length;
  const steps = Math.max(2, Number(subdiv) || 7);
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n];
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const p3 = poly[(i + 2) % n];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0])
        + (-p0[0] + p2[0]) * t
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        (2 * p1[1])
        + (-p0[1] + p2[1]) * t
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      out.push([x, y]);
    }
  }
  return out;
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
    const wallScale = Math.max(1.0, Math.min(4.2, Math.sqrt(Math.max(cw, ch) / 2000) * 1.15 - 0.15));

    for (let si = 0; si < subs.length; si++) {
      const sb = subs[si];
      const spline = buildSmoothClosedSpline(sb.poly, 7);
      if (spline.length < 3) continue;
      const hi = (sb.id === selSubId || sb.id === hovSubId) ? 1.0 : 0.0;
      const wallH = (hi > 0.5 ? 54.0 : 46.0) * wallScale;
      const [r0, g0, b0] = hexToRgb01(sb.color || "#66b2ff", [0.40, 0.70, 1.0]);
      // Насыщаем базовый цвет голограммы субсектора
      const r = Math.min(1.0, r0 * 1.12 + 0.06);
      const g = Math.min(1.0, g0 * 1.12 + 0.06);
      const b = Math.min(1.0, b0 * 1.12 + 0.06);

      const pts = spline.map(p => [p[0] - cw * 0.5, p[1] - ch * 0.5]);

      let cumDist = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const next = pts[(i + 1) % pts.length];
        const segLen = Math.hypot(next[0] - a[0], next[1] - a[1]);
        const nextDist = cumDist + segLen;

        // Вертикальная 3D голографическая завеса (без облачного дыма по площади субсектора)
        wall.push(
          a[0], 0.0, a[1], r, g, b, cumDist, 0.0, hi,
          next[0], 0.0, next[1], r, g, b, nextDist, 0.0, hi,
          next[0], wallH, next[1], r, g, b, nextDist, 1.0, hi,
          a[0], 0.0, a[1], r, g, b, cumDist, 0.0, hi,
          next[0], wallH, next[1], r, g, b, nextDist, 1.0, hi,
          a[0], wallH, a[1], r, g, b, cumDist, 1.0, hi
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
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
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
