// module/apps/sector/warp-routes-gl.mjs
// 60 FPS GPU WebGL2-анимация 3D варп-переходов (изогнутые ленты Безье с дугой над плоскостью y=0):
//  - Стабильные маршруты (stable): бирюзово-золотой бегущий пунктир + 2 HDR-импульса света под Bloom.
//  - Нестабильные / Опасные / Неизведанные / Коридоры (unstable, perilous, uncharted, corridor):
//    вершинное смещение 2D Simplex Noise + ВЧ-тремор, концы жёстко закреплены в звёздах sin(u*PI),
//    янтарно-красные, багровые и пурпурные разряды с бегущей HDR-вспышкой.

import { atlasSize } from "./atlas-geometry.mjs";
import { routeCurve } from "./map-backdrop.mjs";
import { systemWorldY } from "./sector-bodies-gl.mjs";

const GLSL_SIMPLEX = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
  );
  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
`;

const STABLE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aSide;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aPhase;
layout(location = 4) in float aSeverity;
layout(location = 5) in float aBoost;

uniform mat4 uViewProj;
uniform float uWidthScale;

out vec2 vUv;
out float vPhase;
out float vBoost;

void main() {
  vUv = aUv;
  vPhase = aPhase;
  vBoost = aBoost;
  float w = uWidthScale * (1.0 + aBoost * 0.42);
  vec3 pos = aPos + aSide * (aUv.y - 0.5) * w;
  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

const STABLE_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in float vPhase;
in float vBoost;

uniform float uTime;
uniform float uOpacity;

out vec4 outColor;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.04, 0.28, across);
  float glow = pow(max(1e-4, 1.0 - smoothstep(0.08, 0.92, across)), 2.2);
  float endFade = smoothstep(0.0, 0.055, vUv.x) * (1.0 - smoothstep(0.945, 1.0, vUv.x));

  // Спокойный плавный космический поток + два медленных HDR-импульса
  float flow = 0.5 + 0.5 * sin((vUv.x * 22.0 - uTime * 0.65 + vPhase * 6.283) * 1.0);
  float stream = 0.48 + 0.32 * smoothstep(0.22, 0.88, flow);

  float pulse1Pos = fract(uTime * 0.08 + vPhase);
  float pulse2Pos = fract(uTime * 0.08 + vPhase + 0.5);
  float d1 = min(abs(vUv.x - pulse1Pos), 1.0 - abs(vUv.x - pulse1Pos));
  float d2 = min(abs(vUv.x - pulse2Pos), 1.0 - abs(vUv.x - pulse2Pos));
  float pulse = exp(-d1 * d1 * 340.0) + exp(-d2 * d2 * 340.0) * 0.72;

  vec3 colTeal = vec3(0.46, 0.98, 1.18);
  vec3 colGold = vec3(1.52, 1.22, 0.68);
  vec3 col = mix(colTeal, colGold, clamp(flow * 0.55 + pulse * 0.85 + vBoost * 0.35, 0.0, 1.0));
  col = mix(col * 0.84, col * 1.38 + vec3(0.65, 0.60, 0.48), core);
  col += vec3(1.68, 1.36, 0.80) * pulse * (1.16 + vBoost * 0.42);
  col *= (1.0 + vBoost * 0.36);

  float alpha = (core * 0.84 + glow * 0.44) * (stream + pulse * 0.88) * endFade * uOpacity * (1.0 + vBoost * 0.22);
  if (alpha < 0.008) discard;
  outColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

const PERILOUS_VS = `#version 300 es
precision highp float;

${GLSL_SIMPLEX}

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aSide;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aPhase;
layout(location = 4) in float aSeverity;
layout(location = 5) in float aBoost;

uniform mat4 uViewProj;
uniform float uTime;
uniform float uWidthScale;
uniform float uJitterScale;

out vec2 vUv;
out float vPhase;
out float vSeverity;
out float vJitterEnergy;
out float vBoost;

void main() {
  vUv = aUv;
  vPhase = aPhase;
  vSeverity = aSeverity;
  vBoost = aBoost;

  float envelope = sin(aUv.x * 3.14159265);
  // Спокойное органическое дыхание Имматериума без резкой ряби и быстрого мерцания
  float nWave = snoise(vec2(aUv.x * 5.2 - uTime * 0.42, aPhase * 9.0 + uTime * 0.18));
  float nSub = snoise(vec2(aUv.x * 10.5 + uTime * 0.58, aPhase * 17.0)) * 0.24;
  float jitter = (nWave + nSub) * envelope * (0.55 + aSeverity * 0.55) * uJitterScale;

  vJitterEnergy = abs(nWave);

  float w = uWidthScale * (0.94 + aSeverity * 0.16) * (1.0 + aBoost * 0.32);
  vec3 pos = aPos + aSide * (jitter + (aUv.y - 0.5) * w);
  pos.y += nWave * envelope * 0.28 * uJitterScale;

  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

const PERILOUS_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in float vPhase;
in float vSeverity;
in float vJitterEnergy;
in float vBoost;

uniform float uTime;
uniform float uOpacity;

out vec4 outColor;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.04, 0.28, across);
  float glow = pow(max(1e-4, 1.0 - smoothstep(0.08, 0.92, across)), 2.2);
  float endFade = smoothstep(0.0, 0.055, vUv.x) * (1.0 - smoothstep(0.945, 1.0, vUv.x));

  float shimmer = 0.86 + 0.14 * sin(uTime * 1.55 + vUv.x * 11.0 + vPhase * 10.0);
  float wave = 0.5 + 0.5 * sin(vUv.x * 20.0 - uTime * (0.72 + vSeverity * 0.28) + vPhase * 6.283);
  float stream = 0.42 + 0.38 * smoothstep(0.20, 0.88, wave);

  float surgePos = fract(uTime * 0.10 + vPhase);
  float dSurge = min(abs(vUv.x - surgePos), 1.0 - abs(vUv.x - surgePos));
  float surge = exp(-dSurge * dSurge * 280.0);

  vec3 colCrimson = vec3(1.42, 0.30, 0.68);
  vec3 colAmberRed = vec3(1.45, 0.62, 0.32);
  vec3 colMagenta = vec3(1.52, 0.40, 1.06);

  vec3 baseCol = vSeverity < 0.75
    ? colAmberRed
    : vSeverity > 1.08
      ? mix(colCrimson, colMagenta, 0.58)
      : mix(colCrimson, colMagenta, 0.24);

  vec3 col = baseCol * (0.96 + 0.34 * vJitterEnergy) * shimmer;
  col = mix(col * 0.84, col * 1.38 + vec3(0.58, 0.34, 0.52), core);
  col += vec3(1.76, 0.88, 1.18) * surge * (1.12 + vBoost * 0.38);
  col *= (1.0 + vBoost * 0.36);

  float alpha = (core * 0.84 + glow * 0.42) * (stream + surge * 0.88) * endFade * uOpacity * (1.0 + vBoost * 0.2);
  if (alpha < 0.008) discard;
  outColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

function linkBatch(gl, specs) {
  const pending = specs.map(([vsSrc, fsSrc, uniformNames]) => {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    return { vs, fs, prog, uniformNames };
  });
  const out = [];
  try {
    for (const it of pending) {
      if (!gl.getProgramParameter(it.prog, gl.LINK_STATUS)) {
        const log = (!gl.getShaderParameter(it.vs, gl.COMPILE_STATUS) && gl.getShaderInfoLog(it.vs))
          || (!gl.getShaderParameter(it.fs, gl.COMPILE_STATUS) && gl.getShaderInfoLog(it.fs))
          || gl.getProgramInfoLog(it.prog) || "warp route program link error";
        throw new Error(log);
      }
      gl.deleteShader(it.vs); gl.deleteShader(it.fs);
      it.vs = null; it.fs = null;
      const u = {};
      for (const k of it.uniformNames) u[k] = gl.getUniformLocation(it.prog, k);
      out.push({ prog: it.prog, u });
    }
    return out;
  } catch (err) {
    for (const it of pending) {
      if (it.vs) gl.deleteShader(it.vs);
      if (it.fs) gl.deleteShader(it.fs);
      if (it.prog) gl.deleteProgram(it.prog);
    }
    throw err;
  }
}

function makeBuilder() {
  return { verts: [], indices: [], vertexCount: 0 };
}

/** Добавляет изогнутую 3D-ленту по квадратичной кривой Безье (P0 → P1 → P2). */
function appendBezierRibbon(b, p0, p1, p2, segments, phase, severity, boost) {
  const baseIdx = b.vertexCount;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const mt = 1 - u;
    // Позиция на квадратичной кривой Безье
    const px = mt * mt * p0[0] + 2 * mt * u * p1[0] + u * u * p2[0];
    const py = mt * mt * p0[1] + 2 * mt * u * p1[1] + u * u * p2[1];
    const pz = mt * mt * p0[2] + 2 * mt * u * p1[2] + u * u * p2[2];
    // Производная (касательная)
    const tx = 2 * mt * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
    const ty = 2 * mt * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
    const tz = 2 * mt * (p1[2] - p0[2]) + 2 * u * (p2[2] - p1[2]);
    // side = normalize(cross(tangent, up(0,1,0))) = (-tz, 0, tx)
    let sx = -tz, sz = tx;
    const sl = Math.hypot(sx, sz);
    if (sl > 1e-4) { sx /= sl; sz /= sl; }
    else { sx = 1; sz = 0; }

    for (let v = 0; v <= 1; v++) {
      // Interleaved 11 floats: pos(3), side(3), uv(2), phase(1), severity(1), boost(1)
      b.verts.push(px, py, pz, sx, 0, sz, u, v, phase, severity, boost);
    }

    if (i < segments) {
      const a = baseIdx + i * 2;
      const c = a + 2;
      b.indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  b.vertexCount += (segments + 1) * 2;
}

function makeMesh(gl) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  const stride = 11 * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 36);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 40);
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, indexCount: 0, useUint32: false };
}

function uploadMesh(gl, mesh, builder) {
  mesh.indexCount = builder.indices.length;
  if (!mesh.indexCount) return;
  gl.bindVertexArray(mesh.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.verts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
  mesh.useUint32 = builder.vertexCount > 65535;
  const idxArr = mesh.useUint32 ? new Uint32Array(builder.indices) : new Uint16Array(builder.indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
}

/** Вычисляет 3D-высоту дуги маршрута над галактической плоскостью `y = 0` (единая для WebGL2 и 2D-хит-теста). */
export function warpRouteArchHeight(span, cw = 2000) {
  return Math.min(cw * 0.036, Math.max(10, 10 + span * 0.03));
}

export class WarpRoutesGL {
  constructor(gl) {
    this.gl = gl;
    const [stableProg, perilousProg] = linkBatch(gl, [
      [STABLE_VS, STABLE_FS, ["uViewProj", "uTime", "uOpacity", "uWidthScale"]],
      [PERILOUS_VS, PERILOUS_FS, ["uViewProj", "uTime", "uOpacity", "uWidthScale", "uJitterScale"]]
    ]);
    this.stableProg = stableProg;
    this.perilousProg = perilousProg;
    this.stableMesh = makeMesh(gl);
    this.perilousMesh = makeMesh(gl);
    this._sig = "";
    this._fastRoutesRef = null;
    this._fastNodesRef = null;
    this._fastHash = 0;
    this._fastState = "";
    this._cw = 2000;
  }

  /** Пересобирает GPU-геометрию лент при изменении маршрутов/систем/выделения. */
  sync(A, nodes, { isGM = false, focusSysId = "", selRouteId = "", hovRouteId = "" } = {}) {
    const { w: cw, h: ch } = atlasSize(A);
    this._cw = cw;
    const rawRoutes = A?.routes;
    // O(1) безаллокационный fast-path на 60 FPS (без создания сотен строк и массивов каждый кадр)
    let h = (cw * 73856093) ^ (ch * 19349663) ^ (isGM ? 1 : 0);
    let visCount = 0;
    if (Array.isArray(rawRoutes) && nodes) {
      for (let i = 0; i < rawRoutes.length; i++) {
        const r = rawRoutes[i];
        const pa = nodes[r.a]?.pos, pb = nodes[r.b]?.pos;
        if (!pa || !pb || (!isGM && r.gmOnly)) continue;
        visCount++;
        const kch = (r.kind || "s").charCodeAt(0) || 115;
        h = Math.imul(h ^ kch, 2654435761)
          ^ (Math.round(pa[0]) * 31 + Math.round(pa[1]) * 17)
          ^ (Math.round(pb[0]) * 13 + Math.round(pb[1]) * 7);
      }
    }
    const fastState = `${visCount}|${focusSysId}|${selRouteId}|${hovRouteId}`;
    if (rawRoutes === this._fastRoutesRef && nodes === this._fastNodesRef && h === this._fastHash && fastState === this._fastState) {
      return;
    }
    const routes = Array.isArray(rawRoutes) ? rawRoutes.filter(r => nodes?.[r.a]?.pos && nodes?.[r.b]?.pos && (isGM || !r.gmOnly)) : [];
    const sig = `${cw}x${ch}|${focusSysId}|${selRouteId}|${hovRouteId}|`
      + routes.map(r => {
        const pa = nodes[r.a].pos, pb = nodes[r.b].pos;
        return `${r.id}:${r.kind || "stable"}:${Math.round(pa[0])},${Math.round(pa[1])}-${Math.round(pb[0])},${Math.round(pb[1])}`;
      }).join(";");
    this._fastRoutesRef = rawRoutes;
    this._fastNodesRef = nodes;
    this._fastHash = h;
    this._fastState = fastState;
    if (sig === this._sig) return;
    this._sig = sig;

    const allPos = Object.values(nodes || {}).filter(n => Array.isArray(n?.pos)).map(n => n.pos);
    const stableB = makeBuilder();
    const perilousB = makeBuilder();

    routes.forEach((r, idx) => {
      const nodeA = nodes[r.a];
      const nodeB = nodes[r.b];
      const pa = nodeA.pos;
      const pb = nodeB.pos;
      const yA = systemWorldY(nodeA, A);
      const yB = systemWorldY(nodeB, A);
      const curve = routeCurve(pa, pb, r.id, allPos);
      const p0 = [pa[0] - cw * 0.5, yA, pa[1] - ch * 0.5];
      const p2 = [pb[0] - cw * 0.5, yB, pb[1] - ch * 0.5];
      const span = Math.hypot(p2[0] - p0[0], p2[2] - p0[2]);
      const archY = Math.max(yA, yB) + warpRouteArchHeight(span, cw) * 1.15;
      const p1 = [curve.cx - cw * 0.5, archY, curve.cy - ch * 0.5];
      const phase = (idx * 0.271) % 1;
      const kind = r.kind || "stable";
      const isDirect = r.id === selRouteId || r.id === hovRouteId;
      const isLinked = !!focusSysId && (r.a === focusSysId || r.b === focusSysId);
      const boost = isDirect ? 1.0 : isLinked ? 0.65 : 0.0;

      if (kind === "stable") {
        appendBezierRibbon(stableB, p0, p1, p2, 44, phase, 0.0, boost);
      } else {
        const sev = kind === "unstable" ? 0.65 : (kind === "uncharted" || kind === "corridor") ? 1.15 : 1.0;
        appendBezierRibbon(perilousB, p0, p1, p2, 64, phase, sev, boost);
      }
    });

    uploadMesh(this.gl, this.stableMesh, stableB);
    uploadMesh(this.gl, this.perilousMesh, perilousB);
  }

  /** Рисует оба слоя тонких, плавных 3D-лент в текущий HDR FBO (аддитивно, прямо под HDR Bloom). */
  render(cam, timeSec, opacity = 0.88) {
    const gl = this.gl;
    if (!this.stableMesh.indexCount && !this.perilousMesh.indexCount) return;

    const widthScale = Math.max(1.8, Math.min(Math.max(8.8, this._cw * 0.0044), cam.eye[1] * 0.0025));
    const jitterScale = Math.max(0.7, Math.min(18.0, this._cw * 0.00072));

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    if (this.stableMesh.indexCount > 0) {
      const p = this.stableProg;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.stableMesh.vao);
      gl.uniformMatrix4fv(p.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(p.u.uTime, timeSec);
      gl.uniform1f(p.u.uOpacity, opacity);
      gl.uniform1f(p.u.uWidthScale, widthScale);
      gl.drawElements(gl.TRIANGLES, this.stableMesh.indexCount, this.stableMesh.useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    }

    if (this.perilousMesh.indexCount > 0) {
      const p = this.perilousProg;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.perilousMesh.vao);
      gl.uniformMatrix4fv(p.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(p.u.uTime, timeSec);
      gl.uniform1f(p.u.uOpacity, Math.min(0.95, opacity * 1.02));
      gl.uniform1f(p.u.uWidthScale, widthScale * 1.06);
      gl.uniform1f(p.u.uJitterScale, jitterScale);
      gl.drawElements(gl.TRIANGLES, this.perilousMesh.indexCount, this.perilousMesh.useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.stableProg) gl.deleteProgram(this.stableProg.prog);
    if (this.perilousProg) gl.deleteProgram(this.perilousProg.prog);
    for (const m of [this.stableMesh, this.perilousMesh]) {
      if (!m) continue;
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vbo);
      gl.deleteBuffer(m.ibo);
    }
    this.gl = null;
  }
}
