// module/apps/sector/webway/webway-diorama-webgl.mjs
// 60 FPS WebGL2-рендерер Уровня 2: каноничный 6-ярусный Комморраг (34 локации, 36 связей, 26 архетипов)
// и тематические 3D-диорамы любых узлов Паутины.
// Включает все 5 кастомных GLSL-шейдеров (Солнце Ильмеа, Врата Паутины, Врата Кхейна, Элиндрах, Кислота),
// 110 летящих рейдеров, 520 пылинок, 5 молний Великой Дисъюнкции, двухпроходный GPU Bloom и 2D-оверлей меток.

import { COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS, COMMORRAGH_LINK_TYPES } from "./webway-diorama-data.mjs";
import {
  DIORAMA_VERT_STRIDE, hexToRgb,
  buildArchetypeGeometry, buildHorizonSilhouetteSpireMesh, buildKhaidesRiverMesh,
  buildDioramaLinkMesh, evalQuadBezier
} from "./webway-diorama-meshes.mjs";
import { GlbMeshRenderer } from "../glb-mesh-gl.mjs";

const _dioRoute = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

/** 11 чётких 2K PBR-монументов Комморрага + 6 существующих Meshy 7.1 GLB Паутины (100% локаций без примитивных кубов!). */
export const COMMORRAGH_GLB_FILES = Object.freeze({
  blackHeart:     "commorragh-black-heart.glb",
  crucibael:      "commorragh-crucibael.glb",
  khainesGate:    "commorragh-khaines-gate.glb",
  covenSpire:     "commorragh-coven-spire.glb",
  starport:       "commorragh-starport.glb",
  shrine:         "commorragh-shrine.glb",
  secMaegra:      "commorragh-sec-maegra.glb",
  sprawls:        "commorragh-sprawls.glb",
  slavePromenade: "commorragh-slave-promenade.glb",
  bonePits:       "commorragh-bone-pits.glb",
  skyTrack:       "commorragh-sky-track.glb"
});

const ARCHETYPE_GLB_MAP = Object.freeze({
  black_heart_citadel:  { file: "commorragh-black-heart.glb",     scale: 12.6, yOff: -1.6 },
  kabal_spire:          { file: "webway-drukhari-spire.glb",      scale: 8.8,  yOff: -1.0 },
  inverted_spire:       { file: "webway-drukhari-spire.glb",      scale: 8.6,  yOff: -0.9 },
  archon_bastion:       { file: "commorragh-shrine.glb",          scale: 7.8,  yOff: -0.4 },
  foundations_monument: { file: "commorragh-shrine.glb",          scale: 7.6,  yOff: -0.4 },
  grand_crucibael:      { file: "commorragh-crucibael.glb",       scale: 8.8,  yOff: -0.4 },
  spire_pit_arena:      { file: "commorragh-crucibael.glb",       scale: 6.8,  yOff: -0.4 },
  skyboard_coliseum:    { file: "commorragh-sky-track.glb",       scale: 8.8,  yOff: -0.4 },
  coven_glass_spire:    { file: "commorragh-coven-spire.glb",     scale: 9.0,  yOff: -0.5 },
  anatomical_opera:     { file: "commorragh-coven-spire.glb",     scale: 8.2,  yOff: -0.5 },
  flesh_tower:          { file: "webway-daemon-bastion.glb",      scale: 7.6,  yOff: -0.8 },
  bone_pits:            { file: "commorragh-bone-pits.glb",       scale: 8.6,  yOff: -0.9 },
  webway_gate:          { file: "webway-gate.glb",                scale: 8.4,  yOff: -0.5 },
  khaines_gate:         { file: "commorragh-khaines-gate.glb",    scale: 10.6, yOff: -0.3 },
  obsidian_starport:    { file: "commorragh-starport.glb",        scale: 9.2,  yOff: -1.4 },
  vertinex_hangar:      { file: "commorragh-starport.glb",        scale: 8.2,  yOff: -1.1 },
  iconoclast_mound:     { file: "commorragh-sprawls.glb",         scale: 8.4,  yOff: -0.9 },
  incubus_shrine:       { file: "commorragh-shrine.glb",          scale: 7.6,  yOff: -0.4 },
  scourge_aerie:        { file: "webway-drukhari-spire.glb",      scale: 7.4,  yOff: -0.8 },
  null_city_enclave:    { file: "commorragh-sec-maegra.glb",      scale: 9.4,  yOff: -1.1 },
  sprawls_ruin:         { file: "commorragh-sprawls.glb",         scale: 8.2,  yOff: -0.9 },
  slave_promenade:      { file: "commorragh-slave-promenade.glb", scale: 8.6,  yOff: -0.8 },
  subrealm_island:      { file: "webway-chasm-island.glb",        scale: 8.2,  yOff: -1.0 },
  dysjunction_chasm:    { file: "webway-daemon-bastion.glb",      scale: 7.4,  yOff: -0.7 }
});

export function dioramaGlbUrl(file, { lod = false } = {}) {
  if (!file) return "";
  return _dioRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

const DEG = Math.PI / 180;

// ── Математика 4×4 матриц (column-major) ────────────────────────────────────
function mulMat4(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function perspectiveMat4(fovY, aspect, near, far, out = new Float32Array(16)) {
  const f = 1 / Math.tan(fovY * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function lookAtMat4(eye, tgt, out = new Float32Array(16)) {
  let fx = tgt[0] - eye[0], fy = tgt[1] - eye[1], fz = tgt[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz);
  if (rl > 1e-6) { rx /= rl; rz /= rl; } else { rx = 1; ry = 0; rz = 0; }
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  out[0] = rx;  out[4] = ry;  out[8]  = rz;  out[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  out[1] = ux;  out[5] = uy;  out[9]  = uz;  out[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  out[2] = -fx; out[6] = -fy; out[10] = -fz; out[14] = (fx * eye[0] + fy * eye[1] + fz * eye[2]);
  out[3] = 0;   out[7] = 0;   out[11] = 0;   out[15] = 1;
  return { right: [rx, ry, rz], up: [ux, uy, uz], forward: [fx, fy, fz] };
}

function composeNodeMat4(tx, ty, tz, rotY, scale, inverted, out = new Float32Array(16)) {
  const cy = Math.cos(rotY) * scale, sy = Math.sin(rotY) * scale;
  const inv = inverted ? -1 : 1;
  // R_y * R_x(inv?PI:0) * S
  out[0] = cy;        out[4] = 0;           out[8]  = sy * inv;  out[12] = tx;
  out[1] = 0;         out[5] = scale * inv; out[9]  = 0;         out[13] = ty;
  out[2] = -sy;       out[6] = 0;           out[10] = cy * inv;  out[14] = tz;
  out[3] = 0;         out[7] = 0;           out[11] = 0;         out[15] = 1;
  return out;
}

function composeSpinMat4(parentMat, pivot, spinY, bobY, out = new Float32Array(16)) {
  const c = Math.cos(spinY), s = Math.sin(spinY);
  const local = new Float32Array([
    c, 0, -s, 0,
    0, 1,  0, 0,
    s, 0,  c, 0,
    pivot[0], pivot[1] + bobY, pivot[2], 1
  ]);
  return mulMat4(parentMat, local, out);
}

/** 3D-камера орбитального облёта Уровня 2 с плавным перелётом easeInOutCubic. */
export class DioramaCamera {
  constructor() {
    this.vw = 1200;
    this.vh = 720;
    this.tx = 0; this.ty = 5; this.tz = 2;
    this.yaw = 0.68;
    this.pitch = 0.36;
    this.dist = 96;
    this.targetDist = 96;
    this.minDist = 10;
    this.maxDist = 160;
    this.autoRotate = true;
    this.fovY = 46 * DEG;
    this.tanHalfY = Math.tan(this.fovY * 0.5);
    this.eye = [42, 30, 50];
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
    this.forward = [0, 0, -1];
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.fly = null;
    this.updateMatrices();
  }

  resize(vw, vh) {
    this.vw = Math.max(160, Math.round(vw || 1200));
    this.vh = Math.max(120, Math.round(vh || 720));
    this.updateMatrices();
  }

  reset(isCommorragh = true) {
    this.flyTo({
      tx: 0, ty: isCommorragh ? 5 : 3, tz: isCommorragh ? 2 : 0,
      yaw: 0.68, pitch: isCommorragh ? 0.36 : 0.40, dist: isCommorragh ? 96 : 68
    }, 0.8);
    this.autoRotate = true;
  }

  jumpTo({ tx = 0, ty = 4, tz = 2, yaw = 0.68, pitch = 0.42, dist = 78 } = {}) {
    this.fly = null;
    this.tx = tx; this.ty = ty; this.tz = tz;
    this.yaw = yaw; this.pitch = Math.max(-1.32, Math.min(1.42, pitch));
    this.dist = this.targetDist = Math.max(this.minDist, Math.min(this.maxDist, dist));
    this.updateMatrices();
  }

  flyTo(target, durSec = 0.8) {
    const from = { tx: this.tx, ty: this.ty, tz: this.tz, yaw: this.yaw, pitch: this.pitch, dist: this.dist };
    let toYaw = Number.isFinite(target.yaw) ? target.yaw : from.yaw;
    let dYaw = toYaw - from.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    toYaw = from.yaw + dYaw;
    const to = {
      tx: Number.isFinite(target.tx) ? target.tx : from.tx,
      ty: Number.isFinite(target.ty) ? target.ty : from.ty,
      tz: Number.isFinite(target.tz) ? target.tz : from.tz,
      yaw: toYaw,
      pitch: Number.isFinite(target.pitch) ? Math.max(-1.32, Math.min(1.42, target.pitch)) : from.pitch,
      dist: Number.isFinite(target.dist) ? Math.max(this.minDist, Math.min(this.maxDist, target.dist)) : from.dist
    };
    this.targetDist = to.dist;
    this.fly = { from, to, t: 0, dur: Math.max(0.05, durSec) };
    this.autoRotate = false;
  }

  orbitByPixels(dx, dy) {
    this.fly = null;
    this.autoRotate = false;
    this.yaw -= dx * 0.0062;
    this.pitch = Math.max(-1.32, Math.min(1.42, this.pitch + dy * 0.0056));
    this.updateMatrices();
  }

  panByPixels(dx, dy) {
    this.fly = null;
    this.autoRotate = false;
    const scale = (2 * this.dist * this.tanHalfY) / Math.max(120, this.vh);
    this.tx = Math.max(-85, Math.min(85, this.tx - this.right[0] * dx * scale + this.up[0] * dy * scale));
    this.ty = Math.max(-55, Math.min(55, this.ty - this.right[1] * dx * scale + this.up[1] * dy * scale));
    this.tz = Math.max(-85, Math.min(85, this.tz - this.right[2] * dx * scale + this.up[2] * dy * scale));
    this.updateMatrices();
  }

  impulseZoom(deltaY, deltaMode = 0) {
    this.fly = null;
    let dy = Number(deltaY) || 0;
    if (deltaMode === 1) dy *= 28;
    else if (deltaMode === 2) dy *= 160;
    const factor = Math.pow(1.00175, Math.max(-140, Math.min(140, dy)));
    this.targetDist = Math.max(this.minDist, Math.min(this.maxDist, this.targetDist * factor));
  }

  step(dtSec) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    if (this.fly) {
      this.fly.t = Math.min(1, this.fly.t + dt / this.fly.dur);
      const t = this.fly.t;
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const { from, to } = this.fly;
      this.tx = from.tx + (to.tx - from.tx) * e;
      this.ty = from.ty + (to.ty - from.ty) * e;
      this.tz = from.tz + (to.tz - from.tz) * e;
      this.yaw = from.yaw + (to.yaw - from.yaw) * e;
      this.pitch = from.pitch + (to.pitch - from.pitch) * e;
      this.dist = from.dist + (to.dist - from.dist) * e;
      this.targetDist = this.dist;
      if (this.fly.t >= 1) this.fly = null;
    } else {
      if (this.autoRotate) this.yaw += dt * 0.085;
      const dd = this.targetDist - this.dist;
      if (Math.abs(dd) > 0.02) this.dist += dd * (1 - Math.exp(-14 * dt));
      else this.dist = this.targetDist;
    }
    this.updateMatrices();
  }

  updateMatrices() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.eye[0] = this.tx + this.dist * cp * sy;
    this.eye[1] = this.ty + this.dist * sp;
    this.eye[2] = this.tz + this.dist * cp * cy;
    perspectiveMat4(this.fovY, this.vw / this.vh, 0.5, 650, this.proj);
    const la = lookAtMat4(this.eye, [this.tx, this.ty, this.tz], this.view);
    this.right = la.right; this.up = la.up; this.forward = la.forward;
    mulMat4(this.proj, this.view, this.viewProj);
  }

  projectWorld(wx, wy, wz, out = null) {
    const m = this.viewProj;
    const cx = m[0] * wx + m[4] * wy + m[8]  * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9]  * wz + m[13];
    const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    const res = out || { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
    if (cw <= 0.1) { res.visible = false; res.depth = cw; return res; }
    const invW = 1 / cw;
    const ndcX = cx * invW, ndcY = cy * invW, ndcZ = cz * invW;
    res.x = (ndcX * 0.5 + 0.5) * this.vw;
    res.y = (0.5 - ndcY * 0.5) * this.vh;
    res.depth = cw;
    res.scale = this.vh / (2 * this.tanHalfY * cw);
    res.visible = ndcZ >= -1.0 && ndcZ <= 1.0 && res.x > -120 && res.x < this.vw + 120 && res.y > -80 && res.y < this.vh + 80;
    return res;
  }

  /** Единичный луч камеры через экранную точку (sx, sy). */
  rayDir(sx, sy) {
    const ndcX = (sx / Math.max(1, this.vw)) * 2 - 1;
    const ndcY = 1 - (sy / Math.max(1, this.vh)) * 2;
    const aspect = Math.max(0.1, this.vw / Math.max(1, this.vh));
    const tx = ndcX * this.tanHalfY * aspect;
    const ty = ndcY * this.tanHalfY;
    const dx = this.forward[0] + this.right[0] * tx + this.up[0] * ty;
    const dy = this.forward[1] + this.right[1] * tx + this.up[1] * ty;
    const dz = this.forward[2] + this.right[2] * tx + this.up[2] * ty;
    const len = Math.hypot(dx, dy, dz) || 1;
    return [dx / len, dy / len, dz / len];
  }

  /** Безопасное пересечение луча камеры с плоскостью экрана через (px, py, pz) — никогда не взрывается у горизонта. */
  intersectCameraPlane(sx, sy, px, py, pz) {
    const [dx, dy, dz] = this.rayDir(sx, sy);
    const fx = this.forward[0], fy = this.forward[1], fz = this.forward[2];
    const denom = dx * fx + dy * fy + dz * fz;
    const num = (px - this.eye[0]) * fx + (py - this.eye[1]) * fy + (pz - this.eye[2]) * fz;
    const t = Math.max(6, denom > 1e-4 ? num / denom : this.dist);
    return [this.eye[0] + dx * t, this.eye[1] + dy * t, this.eye[2] + dz * t];
  }

  /** Безопасная точка на горизонтальном ярусе targetY для постановки нового 3D-объекта строго под курсором. */
  screenToStratumPoint(sx, sy, targetY = 0) {
    const clampXZ = v => Math.max(-82, Math.min(82, Math.round(v * 10) / 10));
    const [dx, dy, dz] = this.rayDir(sx, sy);
    if (Math.abs(dy) >= 0.14) {
      const t = (targetY - this.eye[1]) / dy;
      if (t > 4 && t < this.dist * 2.8) {
        const wx = this.eye[0] + dx * t;
        const wz = this.eye[2] + dz * t;
        if (Math.hypot(wx, wz) <= 92) {
          return { x: clampXZ(wx), y: targetY, z: clampXZ(wz) };
        }
      }
    }
    const [cx, , cz] = this.intersectCameraPlane(sx, sy, this.tx, targetY, this.tz);
    return { x: clampXZ(cx), y: targetY, z: clampXZ(cz) };
  }
}

// ── Шейдеры Уровня 2 (WebGL2 #version 300 es) ───────────────────────────────
const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamFwd, uCamRight, uCamUp;
uniform float uAspect, uTanHalfY, uTime, uDysjunction, uMood;
out vec4 outColor;
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  float h = dir.y;
  // Настроение неба: 0=Комморраг (багровые сумерки), 1=Варп-прорыв, 2=Некрон (изумруд), 3=Аэльдари (золотисто-бирюзовое святилище)
  vec3 horiz = vec3(0.15, 0.038, 0.082);
  vec3 topC  = vec3(0.025, 0.015, 0.058);
  vec3 botC  = vec3(0.018, 0.008, 0.036);
  if (uMood > 2.5) {
    horiz = vec3(0.07, 0.12, 0.14); topC = vec3(0.02, 0.035, 0.065); botC = vec3(0.05, 0.035, 0.02);
  } else if (uMood > 1.5) {
    horiz = vec3(0.03, 0.13, 0.09); topC = vec3(0.015, 0.035, 0.032); botC = vec3(0.01, 0.022, 0.02);
  } else if (uMood > 0.5) {
    horiz = vec3(0.18, 0.03, 0.16); topC = vec3(0.04, 0.01, 0.07); botC = vec3(0.03, 0.005, 0.05);
  }
  vec3 col = h > 0.0 ? mix(horiz, topC, pow(max(h, 0.0001), 0.55)) : mix(horiz, botC, pow(max(-h, 0.0001), 0.6));
  float wave = sin(dir.x * 5.0 + dir.z * 4.0 + uTime * 0.08) * cos(dir.y * 7.0 - uTime * 0.05);
  col += (uMood > 1.5 ? vec3(0.02, 0.08, 0.07) : vec3(0.09, 0.016, 0.082)) * smoothstep(0.35, 1.0, wave) * (1.0 - abs(h) * 0.7);
  if (uDysjunction > 0.01) {
    float storm = sin(dir.x * 9.0 + uTime * 0.9) * sin(dir.z * 9.0 - uTime * 0.7);
    col = mix(col, col + vec3(0.34, 0.04, 0.36) * (0.5 + 0.5 * storm), uDysjunction);
  }
  float vig = smoothstep(0.58, 1.52, length(ndc));
  col *= (1.0 - vig * 0.38);
  outColor = vec4(col, 1.0);
}`;

const ARCH_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aEm;
layout(location = 4) in float aMat;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNorm;
out vec3 vCol;
out float vEm;
out float vMat;
void main() {
  vLocalPos = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vCol = aCol;
  vEm = aEm;
  vMat = aMat;
  gl_Position = uViewProj * wp;
}`;

const ARCH_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNorm;
in vec3 vCol;
in float vEm;
in float vMat;
uniform vec3 uCamEye;
uniform float uTime;
uniform float uDysjunction;
uniform float uHighlight;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L1 = normalize(vec3(-0.42, 0.85, 0.34)); // тёплый свет Ильмеа
  vec3 L2 = normalize(vec3( 0.58, -0.22, -0.78)); // нефритовый контровой свет Паутины
  float NdotL1 = max(0.0, dot(N, L1));
  float NdotL2 = max(0.0, dot(N, L2));
  float NdotV  = max(0.0, dot(N, V));
  float fres   = pow(1.0 - NdotV, 2.6);
  float hemi   = 0.5 + 0.5 * N.y;

  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(0.0, dot(N, H1)), 30.0);
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(0.0, dot(N, H2)), 20.0);

  vec3 baseCol = vCol;
  vec3 emissive = vec3(0.0);
  float alpha = 1.0;

  if (vMat < 0.5) {
    // 0: Обсидиановый шпиль со светящимися готическими окнами-бойницами цвета фракции!
    float bands = 0.5 + 0.5 * sin(vLocalPos.y * 2.2);
    baseCol = mix(vec3(0.075, 0.068, 0.13), vec3(0.14, 0.12, 0.22), bands);
    float ang = atan(vLocalPos.z, vLocalPos.x) * 3.8;
    vec2 cell = floor(vec2(ang * 2.5, vLocalPos.y * 1.15));
    vec2 f = fract(vec2(ang * 2.5, vLocalPos.y * 1.15));
    float lit = step(0.56, hash21(cell));
    float slit = smoothstep(0.30, 0.42, f.x) * (1.0 - smoothstep(0.58, 0.70, f.x))
               * smoothstep(0.16, 0.26, f.y) * (1.0 - smoothstep(0.76, 0.88, f.y));
    float sideMask = 1.0 - smoothstep(0.55, 0.85, abs(N.y));
    float seam = exp(-abs(fract(ang * 0.5) - 0.5) * 36.0) * 0.28;
    emissive = vCol * (lit * slit * 1.45 + seam) * sideMask;
    baseCol += vec3(0.28, 0.18, 0.34) * fres * 0.65;
  } else if (vMat < 1.5) {
    // 1: Полированный обсидиан / оружейный металл / тёмная бронза / цепи
    baseCol = vCol * (0.85 + 0.35 * fres);
    emissive = vCol * vEm;
  } else if (vMat < 2.5) {
    // 2: Кость / скала / живая плоть
    spec1 *= 0.28; spec2 *= 0.22;
    emissive = vCol * vEm;
  } else if (vMat < 3.5) {
    // 3: Руины / трущобы с тёплыми огнями кузниц и пожаров
    vec2 rCell = floor(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7));
    float h = hash21(rCell);
    vec2 rf = fract(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7)) - 0.5;
    float ember = step(0.74, h) * exp(-dot(rf, rf) * 26.0);
    emissive = mix(vec3(1.0, 0.55, 0.18), vec3(0.50, 0.96, 0.35), step(0.90, h)) * ember * 1.35;
  } else if (vMat < 4.5) {
    // 4: Хрустальное стекло арен и амниочанов
    baseCol = vec3(0.32, 0.88, 0.96);
    emissive = vec3(0.16, 0.65, 0.78) * (0.45 + fres * 1.25);
    alpha = 0.58;
  } else {
    // 5: Чистое сияние (энерго-полосы, кристаллы, тонкие виадуки и маршруты)
    emissive = vCol * max(0.22, vEm);
    baseCol = vCol * 0.42;
  }

  vec3 amb = mix(vec3(0.16, 0.08, 0.24), vec3(0.55, 0.44, 0.76), hemi) * 0.65;
  vec3 diff = vec3(1.0, 0.76, 0.56) * NdotL1 * 1.15 + vec3(0.15, 0.96, 0.78) * NdotL2 * 0.62;
  vec3 specCol = vec3(1.0, 0.78, 0.58) * spec1 * 0.65 + vec3(0.24, 0.96, 0.82) * spec2 * 0.42;
  vec3 col = baseCol * (amb + diff) + specCol + emissive;
  // Сумеречный обсидиановый блеск по краю силуэта
  col += mix(vec3(0.42, 0.18, 0.58), vec3(0.16, 0.88, 0.74), hemi) * fres * 0.28;
  if (uDysjunction > 0.02) {
    float flash = 0.5 + 0.5 * sin(uTime * 8.5 + vWorldPos.y * 0.18);
    col += vec3(0.65, 0.12, 0.82) * uDysjunction * (0.14 + 0.22 * flash) * (0.4 + fres);
  }
  if (uHighlight > 0.01) {
    col += vec3(0.22, 0.96, 0.82) * uHighlight * (0.28 + fres * 0.65);
  } else if (uHighlight < -0.01) {
    float dim = clamp(1.0 + uHighlight, 0.20, 1.0);
    col *= dim;
    alpha *= mix(0.28, 0.88, dim);
  }
  // Сумеречный экспоненциальный туман Комморрага (FogExp2 density=0.0028)
  float dist = length(uCamEye - vWorldPos);
  float fogF = 1.0 - exp(-pow(dist * 0.0028, 2.0));
  vec3 fogCol = mix(vec3(0.048, 0.024, 0.095), vec3(0.14, 0.028, 0.18), uDysjunction * 0.55);
  col = mix(col, fogCol, clamp(fogF, 0.0, 0.92));
  outColor = vec4(col, alpha);
}`;

const FX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vLocalPos;
out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUv;
void main() {
  vLocalPos = aPos;
  vUv = aUv;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uViewProj * wp;
}`;

const FX_FS = `#version 300 es
precision highp float;
in vec3 vLocalPos;
in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUv;
uniform vec3 uCamEye;
uniform vec3 uTint;
uniform float uTime;
uniform float uDysjunction;
uniform float uKind; // 0=IlmaeaSun, 1=WebwayPortal, 2=KhainesSeal, 3=AelindrachVoid, 4=AcidPool, 5=RingOverlay
out vec4 outColor;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.05 + vec3(0.4, -0.3, 0.2); a *= 0.5; }
  return v;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 2.35);

  if (uKind < 0.5) {
    // 0: Пленённое Солнце Ильмеа (кипящая плазма FBM + корона Френеля + импульсы Дисъюнкции)
    vec3 p = normalize(vLocalPos + vec3(0.0001)) * 2.4;
    float n1 = fbm3(p + vec3(uTime * 0.18, -uTime * 0.11, uTime * 0.09));
    float n2 = fbm3(p * 2.2 - vec3(uTime * 0.25, uTime * 0.16, 0.0));
    float plasma = clamp(n1 * 0.65 + n2 * 0.55, 0.0, 1.0);
    vec3 col = mix(vec3(0.16, 0.02, 0.05), vec3(0.88, 0.14, 0.18), smoothstep(0.22, 0.52, plasma));
    col = mix(col, mix(vec3(1.0, 0.62, 0.18), uTint, 0.45), smoothstep(0.48, 0.75, plasma));
    col = mix(col, vec3(1.0, 0.94, 0.72), smoothstep(0.75, 0.96, plasma));
    col += fresnel * vec3(1.2, 0.35, 0.22) * 1.15;
    if (uDysjunction > 0.01) {
      float pulse = 0.5 + 0.5 * sin(uTime * 7.5 + n1 * 9.0);
      col = mix(col, vec3(0.95, 0.18, 0.85) * 1.4, uDysjunction * pulse * 0.42);
    }
    outColor = vec4(clamp(col * 1.25, 0.0, 2.2), 1.0);
  } else if (uKind < 1.5) {
    // 1: Портал Паутины (изумрудно-бирюзовый вихрь)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x + 0.0001);
    float swirl = sin(a * 5.0 - r * 11.0 + uTime * 2.6) * 0.5 + 0.5;
    float rings = sin(r * 16.0 - uTime * 3.8) * 0.5 + 0.5;
    float edge = 1.0 - smoothstep(0.78, 1.0, r);
    float rim = smoothstep(0.6, 0.92, r) * edge;
    vec3 baseCol = mix(uTint, vec3(0.85, 0.15, 0.95), uDysjunction * 0.65);
    vec3 col = baseCol * (0.55 + 0.75 * swirl * rings) + vec3(0.75, 1.0, 0.95) * rim * 1.3;
    outColor = vec4(clamp(col * 1.2, 0.0, 2.0), clamp(edge * (0.52 + 0.48 * swirl), 0.0, 1.0));
  } else if (uKind < 2.5) {
    // 2: Врата Кхейна / Пропасть Дисъюнкции (трещины Варпа)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float c1 = exp(-abs(p.x + sin(p.y * 5.5 + uTime * 0.8) * 0.14) * 14.0);
    float c2 = exp(-abs(p.y - p.x * 0.65 + cos(p.x * 7.0 - uTime) * 0.1) * 18.0);
    float cracks = clamp(c1 + c2 * 0.85, 0.0, 1.0);
    float pulse = 0.65 + 0.35 * sin(uTime * (2.5 + uDysjunction * 7.0) - r * 6.0);
    float mask = 1.0 - smoothstep(0.82, 1.0, r);
    vec3 warpGlow = mix(vec3(0.85, 0.12, 0.55), vec3(1.0, 0.25, 0.98), uDysjunction);
    vec3 col = mix(vec3(0.05, 0.01, 0.08), warpGlow * (1.2 + uDysjunction * 1.4), cracks * pulse);
    col += vec3(1.0, 0.72, 0.98) * (cracks * cracks * cracks) * (0.9 + uDysjunction * 1.3);
    col += warpGlow * (0.20 + uDysjunction * 0.45) * max(1.0 - r, 0.0);
    outColor = vec4(clamp(col, 0.0, 2.2), clamp(mask * (0.85 + cracks * 0.15), 0.0, 1.0));
  } else if (uKind < 3.5) {
    // 3: Элиндрах (бессветная сфера живых теней)
    float wave = sin(vLocalPos.y * 3.5 + uTime * 2.2) * cos(vLocalPos.x * 3.1 - uTime * 1.7);
    float tendril = smoothstep(0.1, 0.9, fresnel + wave * 0.18);
    vec3 rimPurple = mix(vec3(0.45, 0.08, 0.85), vec3(0.95, 0.15, 0.95), uDysjunction * 0.5);
    vec3 col = mix(vec3(0.01, 0.004, 0.025), rimPurple * 1.5, tendril * fresnel);
    outColor = vec4(clamp(col, 0.0, 2.0), 1.0);
  } else if (uKind < 4.5) {
    // 4: Мутагенная кислота Костяных Ям и Анатомической Оперы
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ripple = sin(r * 12.0 - uTime * 2.5) * 0.5 + 0.5;
    float bubble = sin(p.x * 14.0 + uTime * 1.8) * cos(p.y * 14.0 - uTime * 1.3) * 0.5 + 0.5;
    vec3 col = uTint * (0.55 + 0.65 * ripple + 0.35 * bubble);
    outColor = vec4(clamp(col * 1.15, 0.0, 2.0), clamp((1.0 - smoothstep(0.85, 1.0, r)) * 0.92, 0.0, 1.0));
  } else {
    // 5: Кольцо зоны фракции / кольцо выделения
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float band = smoothstep(0.72, 0.78, r) * (1.0 - smoothstep(0.95, 1.0, r));
    if (band < 0.02) discard;
    float a = uDysjunction > 0.5 ? 0.88 : 0.42;
    outColor = vec4(uTint * 1.25, band * a);
  }
}`;

const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aCol;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
uniform float uDpr;
out vec3 vCol;
void main() {
  vCol = aCol;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float persp = clamp(72.0 / max(8.0, clip.w), 0.55, 3.6);
  gl_PointSize = aSize * persp * uDpr;
}`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 outColor;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float d = length(c);
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  float core = exp(-d * d * 7.5);
  outColor = vec4(mix(vCol, vec3(1.0), core * 0.45), clamp(g * 0.85 + core * 0.5, 0.0, 1.0));
}`;

const BOLT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const BOLT_FS = `#version 300 es
precision highp float;
uniform float uAlpha;
out vec4 outColor;
void main() { outColor = vec4(0.95, 0.34, 1.0, uAlpha); }`;

const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
out vec4 outColor;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.20, thresh = 0.44;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - thresh) / max(br, 1e-4);
  outColor = vec4(c * max(0.0, contrib), 1.0);
}`;

const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 acc = texture(uTex, vUv).rgb * 0.227027;
  acc += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  acc += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(acc, 1.0);
}`;

const BLOOM_COMP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uStrength;
out vec4 outColor;
void main() {
  vec3 base = texture(uSceneTex, vUv).rgb;
  vec3 glow = texture(uBloomTex, vUv).rgb * uStrength;
  vec3 col = base + glow * (1.0 - base * 0.44);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function compileProg(gl, vsSrc, fsSrc) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || "Diorama shader error";
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  };
  const vs = mk(gl.VERTEX_SHADER, vsSrc);
  const fs = mk(gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p) || "Diorama link error";
    gl.deleteProgram(p);
    throw new Error(log);
  }
  return p;
}

function buildUnitSphereUv(lat = 18, lon = 28) {
  const verts = [], idx = [];
  for (let i = 0; i <= lat; i++) {
    const v = i / lat, phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const u = j / lon, th = u * Math.PI * 2;
      const nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
      verts.push(nx, ny, nz, nx, ny, nz, u, v);
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * stride + j, b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

function buildUnitQuadUv() {
  return {
    vertices: new Float32Array([
      -1, -1, 0,  0, 0, 1,  0, 0,
       1, -1, 0,  0, 0, 1,  1, 0,
       1,  1, 0,  0, 0, 1,  1, 1,
      -1,  1, 0,  0, 0, 1,  0, 1
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3])
  };
}

/** 60 FPS WebGL2-рендерер Уровня 2 (Комморраг и тематические диорамы узлов). */
export class WebwayDioramaWebGL {
  constructor(canvas, { onAssetReady = null } = {}) {
    this.canvas = canvas;
    this.onAssetReady = onAssetReady;
    this.gl = null;
    this.glb = null;
    this.ok = false;
    this.disposed = false;
    this.data = null;
    this._gpuMeshes = [];
    this._nodeEntries = [];
    this._linkEntries = [];
    this._horizonGpu = null;
    this._riverGpu = null;
    this._dustData = [];
    this._trafficData = [];
    this._boltCoords = new Float32Array(5 * 14 * 3);
    this._nextBoltAt = 0;
    this._bloomOk = false;
    this._bloomW = 0; this._bloomH = 0;
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._matScratch = new Float32Array(16);
    this._spinScratch = new Float32Array(16);
    this._fxScratch = new Float32Array(16);
    this._localFxMat = new Float32Array(16);
    this._ringMat = new Float32Array(16);
    this._identMat = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    this._selRingCol = new Float32Array([0.95, 1.0, 0.98]);
    this._glbDrawnSet = new Set();
    this._projScratch = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
    this._ptCapFloats = 1024 * 7;
    this._ptBuf = new Float32Array(this._ptCapFloats);
    this._glbLightDir = new Float32Array([-0.38, 0.78, -0.50]);
    this._glbStarCol = new Float32Array([1.18, 0.84, 0.62]);
    this._glbFogCol = new Float32Array([0.048, 0.024, 0.095, 0.0]);
    this._glbDrawOpts = {
      camEye: null, lightDir: this._glbLightDir, starCol: this._glbStarCol,
      atmoCol: null, highlight: 0, time: 0, fogCol: null, linearOutput: false
    };
    this._onLost = (ev) => { ev.preventDefault(); this.ok = false; };
    this._onRestored = () => {
      if (this.disposed) return;
      this._init();
      if (this.ok && this.data) this.loadDiorama(this.data);
    };
    this.canvas.addEventListener("webglcontextlost", this._onLost, false);
    this.canvas.addEventListener("webglcontextrestored", this._onRestored, false);
    this._init();
  }

  _init() {
    try {
      const gl = this.canvas.getContext("webgl2", {
        antialias: true,
        alpha: false,
        depth: true,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      });
      if (!gl) return;
      this.gl = gl;
      const uOf = (prog, list) => Object.fromEntries(list.map(k => [k, gl.getUniformLocation(prog, k)]));
      const pSky  = compileProg(gl, FULLSCREEN_VS, SKY_FS);
      const pArch = compileProg(gl, ARCH_VS, ARCH_FS);
      const pFx   = compileProg(gl, FX_VS, FX_FS);
      const pPt   = compileProg(gl, PARTICLE_VS, PARTICLE_FS);
      const pBolt = compileProg(gl, BOLT_VS, BOLT_FS);
      const pBEx  = compileProg(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS);
      const pBBl  = compileProg(gl, FULLSCREEN_VS, BLOOM_BLUR_FS);
      const pBCm  = compileProg(gl, FULLSCREEN_VS, BLOOM_COMP_FS);
      this.progs = {
        sky:  { prog: pSky,  u: uOf(pSky,  ["uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uDysjunction", "uMood"]) },
        arch: { prog: pArch, u: uOf(pArch, ["uViewProj", "uModel", "uCamEye", "uTime", "uDysjunction", "uHighlight"]) },
        fx:   { prog: pFx,   u: uOf(pFx,   ["uViewProj", "uModel", "uCamEye", "uTint", "uTime", "uDysjunction", "uKind"]) },
        pt:   { prog: pPt,   u: uOf(pPt,   ["uViewProj", "uDpr"]) },
        bolt: { prog: pBolt, u: uOf(pBolt, ["uViewProj", "uAlpha"]) },
        bEx:  { prog: pBEx,  u: uOf(pBEx,  ["uSceneTex"]) },
        bBl:  { prog: pBBl,  u: uOf(pBBl,  ["uTex", "uDir"]) },
        bCm:  { prog: pBCm,  u: uOf(pBCm,  ["uSceneTex", "uBloomTex", "uStrength"]) }
      };
      this.emptyVao = gl.createVertexArray();

      // Базовые примитивы для эффектов (сфера + плоскость)
      const mkFxMesh = data => {
        const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
        const s = 8 * 4;
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, s, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, s, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, s, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { vao, vbo, ibo, count: data.indices.length };
      };
      this._fxSphere = mkFxMesh(buildUnitSphereUv(20, 30));
      this._fxQuad   = mkFxMesh(buildUnitQuadUv());

      // Динамический буфер частиц (520 пылинок + 110 рейдеров + импульсы на мостах — предаллоцирован под bufferSubData!)
      this._ptVao = gl.createVertexArray();
      this._ptVbo = gl.createBuffer();
      gl.bindVertexArray(this._ptVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._ptVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this._ptBuf.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 7 * 4, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 7 * 4, 24);

      // Буфер молний Великой Дисъюнкции (предаллоцирован под bufferSubData)
      this._boltVao = gl.createVertexArray();
      this._boltVbo = gl.createBuffer();
      gl.bindVertexArray(this._boltVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._boltVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this._boltCoords.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 3 * 4, 0);
      gl.bindVertexArray(null);

      // Предзагрузка статического окружения (река Кхайдес + пыль + рейдеры) и 2K PBR GLB-рендерера!
      this._horizonGpu = null;
      this._riverGpu   = this._uploadArchMesh(buildKhaidesRiverMesh(), false);
      this._initAmbientParticles();
      this.glb = new GlbMeshRenderer(gl);
      this.glb.maxTexSize = 2048; // Полное чёткое 2K разрешение PBR-текстур без мыла!
      this.glb.onAssetReady = () => this.onAssetReady?.();
      this.ok = true;
    } catch (err) {
      console.warn("warhammer-dbc | Webway Diorama WebGL2 init failed:", err);
      this.ok = false;
    }
  }

  _uploadArchMesh(mesh, trackForScene = true) {
    const gl = this.gl;
    if (!gl || !mesh?.indices?.length) return null;
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    const stride = DIORAMA_VERT_STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 40);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const gpu = { vao, vbo, ibo, count: mesh.indices.length };
    if (trackForScene) this._gpuMeshes.push(gpu);
    return gpu;
  }

  _initAmbientParticles() {
    let s = 266791;
    const rnd = () => (s = (s * 16807) % 2147483647, (s - 1) / 2147483646);
    const pal = [[1.0, 0.30, 0.43], [0.15, 0.96, 0.78], [1.0, 0.61, 0.28], [0.66, 0.33, 0.97]];
    this._dustData = [];
    for (let i = 0; i < 520; i++) {
      const c = pal[Math.floor(rnd() * pal.length)];
      this._dustData.push({ x: (rnd() - 0.5) * 140, y: (rnd() - 0.5) * 105, z: (rnd() - 0.5) * 140, col: c, sz: 2.0 + rnd() * 2.4 });
    }
    this._trafficData = [];
    for (let i = 0; i < 110; i++) {
      const c = pal[Math.floor(rnd() * pal.length)];
      this._trafficData.push({
        radius: 14 + rnd() * 44, yBase: -22 + rnd() * 48, yAmp: 1.5 + rnd() * 5,
        speed: 0.14 + rnd() * 0.28, phase: rnd() * Math.PI * 2, dir: rnd() > 0.5 ? 1 : -1, col: c
      });
    }
  }

  _clearSceneMeshes() {
    const gl = this.gl;
    if (gl) {
      for (const m of this._gpuMeshes) {
        gl.deleteVertexArray(m.vao);
        gl.deleteBuffer(m.vbo);
        gl.deleteBuffer(m.ibo);
      }
    }
    this._gpuMeshes = [];
    this._nodeEntries = [];
    this._linkEntries = [];
  }

  /** Загрузить датасет Уровня 2 (Комморраг или тематическую диораму любого узла Паутины). */
  loadDiorama(data) {
    if (!this.ok || !data) return;
    this._clearSceneMeshes();
    this.data = data;

    const byId = new Map();
    // Кэшируем общие процедурные GPU-меши по ключу `archetype|color` — в 2× меньше VAOs и вдвое быстрее старт!
    const archGpuCache = new Map();
    for (const n of (data.nodes || [])) {
      byId.set(n.id, n);
      const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
      const cacheKey = `${n.archetype}|${fac.color}`;
      let shared = archGpuCache.get(cacheKey);
      if (!shared) {
        const built = buildArchetypeGeometry(n.archetype, fac.color);
        const staticGpu = this._uploadArchMesh(built.staticMesh, true);
        const spinGpus = built.spinParts.map(sp => ({
          gpu: this._uploadArchMesh(sp.mesh, true),
          pivot: sp.pivot, speed: sp.speed, bobAmp: sp.bobAmp
        })).filter(sp => sp.gpu);
        shared = { staticGpu, spinGpus, effects: built.effects };
        archGpuCache.set(cacheKey, shared);
      }
      const modelMat = composeNodeMat4(n.x, n.y, n.z, n.rotationY || 0, n.scale || 1, Boolean(n.inverted));
      const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
      const glbSpec = n.glbFile
        ? { file: n.glbFile, scale: Number(n.glbScale) || 9.0, yOff: Number.isFinite(n.glbYOff) ? n.glbYOff : -0.5 }
        : (n.factionId === "necron_dynasty" && n.archetype !== "webway_gate" && n.archetype !== "dysjunction_chasm"
          ? { file: "webway-necron-pylon.glb", scale: 8.6, yOff: -0.6 }
          : (ARCHETYPE_GLB_MAP[n.archetype] || null));
      this._nodeEntries.push({
        node: n, meta, facRgb: new Float32Array(hexToRgb(fac.color)),
        modelMat, staticGpu: shared.staticGpu, spinGpus: shared.spinGpus, effects: shared.effects, glbSpec
      });
    }

    for (const l of (data.links || [])) {
      const f = byId.get(l.fromId), t = byId.get(l.toId);
      if (!f || !t) continue;
      const built = buildDioramaLinkMesh(l, f, t);
      const gpu = this._uploadArchMesh(built.mesh, true);
      if (!gpu) continue;
      const pulseCount = (l.type === "webway" || l.type === "raid_route") ? 3 : 0;
      const pulseSpeed = l.type === "raid_route" ? 0.34 : 0.22;
      this._linkEntries.push({
        link: l, fromStratum: f.stratum, toStratum: t.stratum,
        gpu, ctrl: built.ctrl, col: built.col, pulseCount, pulseSpeed
      });
    }
  }

  /** Мгновенное 60 FPS обновление матрицы узла и пересборка только его связей (для живого перетаскивания и ползунков). */
  syncNodeTransform(nodeId) {
    if (!this.ok || !this.gl || !this.data || !nodeId) return;
    const gl = this.gl;
    const ne = this._nodeEntries.find(e => e.node.id === nodeId);
    if (!ne) return;
    const n = ne.node;
    composeNodeMat4(n.x, n.y, n.z, n.rotationY || 0, n.scale || 1, Boolean(n.inverted), ne.modelMat);
    const byId = new Map((this.data.nodes || []).map(x => [x.id, x]));
    for (const le of this._linkEntries) {
      if (le.link.fromId !== nodeId && le.link.toId !== nodeId) continue;
      const f = byId.get(le.link.fromId), t = byId.get(le.link.toId);
      if (!f || !t) continue;
      if (le.gpu) {
        gl.deleteVertexArray(le.gpu.vao);
        gl.deleteBuffer(le.gpu.vbo);
        gl.deleteBuffer(le.gpu.ibo);
        const idx = this._gpuMeshes.indexOf(le.gpu);
        if (idx >= 0) this._gpuMeshes.splice(idx, 1);
      }
      const built = buildDioramaLinkMesh(le.link, f, t);
      le.gpu = this._uploadArchMesh(built.mesh, true);
      le.ctrl = built.ctrl;
      le.col = built.col;
      le.fromStratum = f.stratum;
      le.toStratum = t.stratum;
    }
  }

  _disposeBloomFbos(gl) {
    if (!gl) return;
    if (this._sceneFbo) gl.deleteFramebuffer(this._sceneFbo);
    if (this._sceneTex) gl.deleteTexture(this._sceneTex);
    if (this._sceneDepth) gl.deleteRenderbuffer(this._sceneDepth);
    if (this._bloomFboA) gl.deleteFramebuffer(this._bloomFboA);
    if (this._bloomTexA) gl.deleteTexture(this._bloomTexA);
    if (this._bloomFboB) gl.deleteFramebuffer(this._bloomFboB);
    if (this._bloomTexB) gl.deleteTexture(this._bloomTexB);
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._bloomOk = false;
  }

  _ensureBloomFbos(gl, pw, ph) {
    if (this._bloomOk && this._bloomW === pw && this._bloomH === ph) return true;
    this._disposeBloomFbos(gl);
    const makeTex = (w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
    this._sceneTex = makeTex(pw, ph);
    this._sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this._sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, pw, ph);
    this._sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this._sceneDepth);
    const okS = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    this._bloomTexA = makeTex(bw, bh);
    this._bloomFboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._bloomTexA, 0);
    const okA = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    this._bloomTexB = makeTex(bw, bh);
    this._bloomFboB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._bloomTexB, 0);
    const okB = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (okS && okA && okB) { this._bloomOk = true; this._bloomW = pw; this._bloomH = ph; return true; }
    this._disposeBloomFbos(gl);
    return false;
  }

  _regenerateBolts() {
    let idx = 0;
    for (let b = 0; b < 5; b++) {
      const sx = (Math.random() - 0.5) * 26, sz = -34 + (Math.random() - 0.5) * 18;
      const ex = (Math.random() - 0.5) * 48, ez = (Math.random() - 0.5) * 48;
      for (let j = 0; j < 14; j++) {
        const t = j / 13, jAmp = (j === 0 || j === 13) ? 0 : 4.2;
        this._boltCoords[idx++] = sx + (ex - sx) * t + (Math.random() - 0.5) * jAmp;
        this._boltCoords[idx++] = -38 + 70 * t;
        this._boltCoords[idx++] = sz + (ez - sz) * t + (Math.random() - 0.5) * jAmp;
      }
    }
  }

  render(cam, state = {}) {
    if (!this.ok || !this.gl || this.disposed || !this.data || this.gl.isContextLost?.()) return;
    const gl = this.gl;
    const cssW = Math.max(120, state.stageW || cam.vw || 960);
    const cssH = Math.max(120, state.stageH || cam.vh || 620);
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw; this.canvas.height = ph;
    }

    const timeSec = Number(state.timeSec) || 0;
    const dysj = Math.max(0, Math.min(1, Number(state.dysjunction) || 0));
    const visStrata = state.visibleStrata;
    const selId = state.selectedId || "";
    const showTerr = Boolean(state.showTerritories);
    const moodMap = { commorragh: 0, breach: 1, necron: 2, aeldari: 3 };
    const moodId = moodMap[this.data.skyMood] ?? 0;

    const useBloom = this._ensureBloomFbos(gl, pw, ph);
    gl.bindFramebuffer(gl.FRAMEBUFFER, useBloom ? this._sceneFbo : null);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0.025, 0.015, 0.055, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // ── 1. Сумеречный купол неба ──
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const sky = this.progs.sky;
    gl.useProgram(sky.prog);
    gl.uniform3fv(sky.u.uCamFwd, cam.forward);
    gl.uniform3fv(sky.u.uCamRight, cam.right);
    gl.uniform3fv(sky.u.uCamUp, cam.up);
    gl.uniform1f(sky.u.uAspect, cssW / Math.max(1, cssH));
    gl.uniform1f(sky.u.uTanHalfY, cam.tanHalfY);
    gl.uniform1f(sky.u.uTime, timeSec);
    gl.uniform1f(sky.u.uDysjunction, dysj);
    gl.uniform1f(sky.u.uMood, moodId);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── 2. Архитектура: 42 дальних шпиля, река Кхайдес, 34 локации (26 архетипов) и 36 связей ──
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const arch = this.progs.arch;
    gl.useProgram(arch.prog);
    gl.uniformMatrix4fv(arch.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(arch.u.uCamEye, cam.eye);
    gl.uniform1f(arch.u.uTime, timeSec);
    gl.uniform1f(arch.u.uDysjunction, dysj);

    gl.uniformMatrix4fv(arch.u.uModel, false, this._identMat);
    gl.uniform1f(arch.u.uHighlight, 0.0);
    // Убраны грубые низкополигональные фоновые конусы-шпили (this._horizonGpu) — чистый космический/варп-фон!
    if (this.data.hasRiver && this._riverGpu) {
      gl.bindVertexArray(this._riverGpu.vao);
      gl.drawElements(gl.TRIANGLES, this._riverGpu.count, gl.UNSIGNED_INT, 0);
    }

    // Тонкие, изящные мосты, цепи и нити маршрутов (при выборе шпиля чужие связи мягко приглушаются, без мешанины!)
    for (const le of this._linkEntries) {
      if (visStrata && (!visStrata.has(le.fromStratum) || !visStrata.has(le.toStratum))) continue;
      const isRel = Boolean(selId && (le.link.fromId === selId || le.link.toId === selId));
      const linkHi = selId ? (isRel ? 0.95 : -0.72) : -0.38;
      gl.depthMask(isRel);
      gl.uniform1f(arch.u.uHighlight, linkHi);
      gl.bindVertexArray(le.gpu.vao);
      gl.drawElements(gl.TRIANGLES, le.gpu.count, gl.UNSIGNED_INT, 0);
    }
    gl.depthMask(true);
    gl.uniform1f(arch.u.uHighlight, 0.0);

    // 2a. Чёткие 2K PBR Meshy 7.1 + Blender 5.3 монументы (LOD-first мгновенная загрузка + фоновый апгрейд до 2K Hero!)
    const glbDrawnSet = this._glbDrawnSet;
    glbDrawnSet.clear();
    const prTmp = this._projScratch;
    if (this.glb && !this.glb.disposed) {
      if (this.data.skyMood === "aeldari") {
        this._glbStarCol[0] = 1.24; this._glbStarCol[1] = 1.10; this._glbStarCol[2] = 0.84;
      } else if (this.data.skyMood === "necron") {
        this._glbStarCol[0] = 0.78; this._glbStarCol[1] = 1.22; this._glbStarCol[2] = 0.90;
      } else {
        this._glbStarCol[0] = 1.18; this._glbStarCol[1] = 0.84; this._glbStarCol[2] = 0.62;
      }
      const opts = this._glbDrawOpts;
      opts.camEye = cam.eye;
      opts.time = timeSec;
      this.glb.beginBatch(cam.viewProj, cam.eye, timeSec);
      for (let ni = 0; ni < this._nodeEntries.length; ni++) {
        const ne = this._nodeEntries[ni];
        if (!ne.glbSpec) continue;
        if (visStrata && !visStrata.has(ne.node.stratum)) continue;
        const n = ne.node;
        const distToCam = Math.hypot(cam.eye[0] - n.x, cam.eye[1] - n.y, cam.eye[2] - n.z);
        // Фрустум-отсечение дальних/заэкранных монументов при крупном приближении
        if (distToCam > 24) {
          cam.projectWorld(n.x, n.y + (n.inverted ? -3 : 4), n.z, prTmp);
          if (prTmp.depth <= -18 || prTmp.x < -260 || prTmp.x > cssW + 260 || prTmp.y < -260 || prTmp.y > cssH + 260) continue;
        }
        const wantHero = distToCam < 86 || n.id === selId;
        const lodUrl = dioramaGlbUrl(ne.glbSpec.file, { lod: true });
        const heroUrl = dioramaGlbUrl(ne.glbSpec.file, { lod: false });
        const sc = (n.scale || 1) * ne.glbSpec.scale;
        const inv = Boolean(n.inverted);
        const rotY = (n.rotationY || 0) + (ne.glbSpec.spin ? timeSec * ne.glbSpec.spin : 0);
        const yPos = n.y + (inv ? -ne.glbSpec.yOff : ne.glbSpec.yOff) * (n.scale || 1);
        composeNodeMat4(n.x, yPos, n.z, rotY, sc, inv, this._matScratch);
        const fogAmt = Math.min(0.86, 1 - Math.exp(-Math.pow(distToCam * 0.0028, 2)));
        this._glbFogCol[0] = 0.048 + dysj * 0.05;
        this._glbFogCol[1] = 0.024 + dysj * 0.005;
        this._glbFogCol[2] = 0.095 + dysj * 0.05;
        this._glbFogCol[3] = fogAmt;
        opts.atmoCol = ne.facRgb;
        opts.fogCol = this._glbFogCol;
        opts.highlight = n.id === selId ? 0.58 : (dysj * 0.22);

        let ok = false;
        if (wantHero && heroUrl && this.glb.isReady(heroUrl)) {
          ok = this.glb.draw(heroUrl, cam.viewProj, this._matScratch, opts);
        } else if (lodUrl && this.glb.isReady(lodUrl)) {
          ok = this.glb.draw(lodUrl, cam.viewProj, this._matScratch, opts);
          if (wantHero && heroUrl && !this.glb.isFailed(heroUrl)) {
            this.glb.ensureLoaded(heroUrl, { priority: n.id === selId });
          }
        } else {
          if (lodUrl && !this.glb.isFailed(lodUrl)) {
            this.glb.ensureLoaded(lodUrl, { priority: true });
          } else if (heroUrl && !this.glb.isFailed(heroUrl)) {
            this.glb.ensureLoaded(heroUrl, { priority: n.id === selId });
          }
        }
        if (ok) glbDrawnSet.add(n.id);
      }
      this.glb.endBatch();
      // Восстанавливаем шейдер процедурной архитектуры после GLB-прохода
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(arch.prog);
      gl.uniformMatrix4fv(arch.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(arch.u.uCamEye, cam.eye);
      gl.uniform1f(arch.u.uTime, timeSec);
      gl.uniform1f(arch.u.uDysjunction, dysj);
    }

    // 2b. Все видимые процедурные узлы (только для архетипов без GLB — никаких грубых кубиков поверх 2K-моделей!)
    for (let ni = 0; ni < this._nodeEntries.length; ni++) {
      const ne = this._nodeEntries[ni];
      if (visStrata && !visStrata.has(ne.node.stratum)) continue;
      const glbRendered = glbDrawnSet.has(ne.node.id);
      if (glbRendered && ne.node.archetype !== "ilmaea_sun") continue;
      const hi = ne.node.id === selId ? 1.0 : 0.0;
      gl.uniform1f(arch.u.uHighlight, hi);
      if (ne.staticGpu && !glbRendered) {
        gl.uniformMatrix4fv(arch.u.uModel, false, ne.modelMat);
        gl.bindVertexArray(ne.staticGpu.vao);
        gl.drawElements(gl.TRIANGLES, ne.staticGpu.count, gl.UNSIGNED_INT, 0);
      }
      if (!glbRendered && ne.node.archetype !== "aelindrach_rift") {
        for (let si = 0; si < ne.spinGpus.length; si++) {
          const sp = ne.spinGpus[si];
          const bob = sp.bobAmp ? Math.sin(timeSec * 1.8 + ni * 1.3 + si * 1.7) * sp.bobAmp : 0;
          composeSpinMat4(ne.modelMat, sp.pivot, timeSec * sp.speed + si * 0.9, bob, this._spinScratch);
          gl.uniformMatrix4fv(arch.u.uModel, false, this._spinScratch);
          gl.bindVertexArray(sp.gpu.vao);
          gl.drawElements(gl.TRIANGLES, sp.gpu.count, gl.UNSIGNED_INT, 0);
        }
      }
    }

    // ── 3. Все 5 кастомных шейдерных спецэффектов + кольца фракций и выделения (без аллокаций!) ──
    const fx = this.progs.fx;
    gl.useProgram(fx.prog);
    gl.uniformMatrix4fv(fx.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(fx.u.uCamEye, cam.eye);
    gl.uniform1f(fx.u.uTime, timeSec);

    const drawFxUnit = (mesh, mat, kind, rgb, dysjVal) => {
      gl.uniformMatrix4fv(fx.u.uModel, false, mat);
      gl.uniform3fv(fx.u.uTint, rgb);
      gl.uniform1f(fx.u.uKind, kind);
      gl.uniform1f(fx.u.uDysjunction, dysjVal);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    };

    const locM = this._localFxMat;
    const ringM = this._ringMat;
    ringM.fill(0);
    ringM[15] = 1;

    for (const ne of this._nodeEntries) {
      if (visStrata && !visStrata.has(ne.node.stratum)) continue;
      for (const ef of ne.effects) {
        if (ef.kind === "ilmaea_sun" && glbDrawnSet.has(ne.node.id)) continue;
        const scX = ef.radius, scY = ef.radius * (ef.scaleY || 1), scZ = ef.radius;
        const rx = ef.rotX || 0;
        const c = Math.cos(rx), s = Math.sin(rx);
        locM[0] = scX; locM[1] = 0; locM[2] = 0; locM[3] = 0;
        locM[4] = 0; locM[5] = scY * c; locM[6] = scY * s; locM[7] = 0;
        locM[8] = 0; locM[9] = -scZ * s; locM[10] = scZ * c; locM[11] = 0;
        locM[12] = ef.pos[0]; locM[13] = ef.pos[1]; locM[14] = ef.pos[2]; locM[15] = 1;
        mulMat4(ne.modelMat, locM, this._fxScratch);
        if (ef.kind === "ilmaea_sun" || ef.kind === "aelindrach_void") {
          gl.depthMask(true);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          drawFxUnit(this._fxSphere, this._fxScratch, ef.kind === "ilmaea_sun" ? 0.0 : 3.0, ef.col, dysj);
        } else {
          gl.depthMask(false);
          gl.blendFunc(gl.SRC_ALPHA, ef.kind === "webway_portal" ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
          const kId = ef.kind === "webway_portal" ? 1.0 : (ef.kind === "khaines_seal" ? 2.0 : 4.0);
          drawFxUnit(this._fxQuad, this._fxScratch, kId, ef.col, dysj);
        }
      }

      // Кольцо зоны фракции и кольцо выделения на платформе узла
      const n = ne.node;
      const sc = n.scale || 1;
      if (showTerr || n.id === selId) {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        if (showTerr) {
          const tr = ne.meta.footprint * 1.48 * sc;
          ringM[0] = tr; ringM[6] = -tr; ringM[9] = tr;
          ringM[12] = n.x; ringM[13] = n.y + 0.14; ringM[14] = n.z;
          drawFxUnit(this._fxQuad, ringM, 5.0, ne.facRgb, 0.0);
        }
        if (n.id === selId) {
          const pulse = 1 + Math.sin(timeSec * 4.2) * 0.06;
          const sr = ne.meta.footprint * 1.24 * sc * pulse;
          ringM[0] = sr; ringM[6] = -sr; ringM[9] = sr;
          ringM[12] = n.x; ringM[13] = n.y + 0.28; ringM[14] = n.z;
          drawFxUnit(this._fxQuad, ringM, 5.0, this._selRingCol, 1.0);
        }
      }
    }

    // ── 4. 520 пылинок + 110 летящих рейдеров + бегущие импульсы (НОЛЬ аллокаций, прямо в _ptBuf + bufferSubData!) ──
    const ptBuf = this._ptBuf;
    let ptPtr = 0;
    const ptMax = this._ptCapFloats - 7;
    const rotD = timeSec * 0.012, cd = Math.cos(rotD), sd = Math.sin(rotD);
    for (let i = 0; i < this._dustData.length && ptPtr <= ptMax; i++) {
      const d = this._dustData[i];
      ptBuf[ptPtr++] = d.x * cd - d.z * sd;
      ptBuf[ptPtr++] = d.y;
      ptBuf[ptPtr++] = d.x * sd + d.z * cd;
      ptBuf[ptPtr++] = d.col[0]; ptBuf[ptPtr++] = d.col[1]; ptBuf[ptPtr++] = d.col[2];
      ptBuf[ptPtr++] = d.sz;
    }
    if (this.data.hasTraffic) {
      for (let i = 0; i < this._trafficData.length && ptPtr <= ptMax; i++) {
        const td = this._trafficData[i];
        const a = td.phase + timeSec * td.speed * td.dir;
        ptBuf[ptPtr++] = Math.cos(a) * td.radius;
        ptBuf[ptPtr++] = td.yBase + Math.sin(a * 2) * td.yAmp;
        ptBuf[ptPtr++] = Math.sin(a) * td.radius;
        ptBuf[ptPtr++] = td.col[0]; ptBuf[ptPtr++] = td.col[1]; ptBuf[ptPtr++] = td.col[2];
        ptBuf[ptPtr++] = 4.2;
      }
    }
    for (let li = 0; li < this._linkEntries.length && ptPtr <= ptMax; li++) {
      const le = this._linkEntries[li];
      if (!le.pulseCount) continue;
      if (visStrata && (!visStrata.has(le.fromStratum) || !visStrata.has(le.toStratum))) continue;
      if (selId && le.link.fromId !== selId && le.link.toId !== selId) continue;
      const pSize = selId ? 4.4 : 3.2;
      const ca = le.ctrl.a, cm = le.ctrl.m, cb = le.ctrl.b;
      for (let i = 0; i < le.pulseCount && ptPtr <= ptMax; i++) {
        const t = (timeSec * le.pulseSpeed + i / le.pulseCount) % 1;
        const u = 1 - t;
        const uu = u * u, ut2 = 2 * u * t, tt = t * t;
        ptBuf[ptPtr++] = uu * ca[0] + ut2 * cm[0] + tt * cb[0];
        ptBuf[ptPtr++] = uu * ca[1] + ut2 * cm[1] + tt * cb[1];
        ptBuf[ptPtr++] = uu * ca[2] + ut2 * cm[2] + tt * cb[2];
        ptBuf[ptPtr++] = le.col[0]; ptBuf[ptPtr++] = le.col[1]; ptBuf[ptPtr++] = le.col[2];
        ptBuf[ptPtr++] = pSize;
      }
    }
    if (ptPtr > 0) {
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      const pt = this.progs.pt;
      gl.useProgram(pt.prog);
      gl.uniformMatrix4fv(pt.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(pt.u.uDpr, dpr);
      gl.bindVertexArray(this._ptVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._ptVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, ptBuf.subarray(0, ptPtr));
      gl.drawArrays(gl.POINTS, 0, ptPtr / 7);
    }

    // ── 5. 5 молний Великой Дисъюнкции ──
    if (dysj > 0.04) {
      if (timeSec >= this._nextBoltAt) {
        this._regenerateBolts();
        this._nextBoltAt = timeSec + 0.22 + Math.random() * 0.45;
      }
      const flash = Math.pow(Math.max(0, Math.sin(timeSec * 9.5 + Math.sin(timeSec * 3.1))), 4);
      const alpha = dysj * (0.28 + flash * 0.72);
      const bolt = this.progs.bolt;
      gl.useProgram(bolt.prog);
      gl.uniformMatrix4fv(bolt.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(bolt.u.uAlpha, alpha);
      gl.bindVertexArray(this._boltVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._boltVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._boltCoords);
      for (let b = 0; b < 5; b++) gl.drawArrays(gl.LINE_STRIP, b * 14, 14);
    }

    // ── 6. Двухпроходный GPU Bloom ──
    if (useBloom) {
      const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.emptyVao);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
      gl.viewport(0, 0, bw, bh);
      gl.useProgram(this.progs.bEx.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._sceneTex);
      gl.uniform1i(this.progs.bEx.u.uSceneTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(this.progs.bBl.prog);
      gl.uniform1i(this.progs.bBl.u.uTex, 0);
      for (let pass = 0; pass < 2; pass++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboB);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomTexA);
        gl.uniform2f(this.progs.bBl.u.uDir, (1.2 + pass * 0.8) / bw, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomTexB);
        gl.uniform2f(this.progs.bBl.u.uDir, 0.0, (1.2 + pass * 0.8) / bh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, pw, ph);
      gl.useProgram(this.progs.bCm.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._sceneTex);
      gl.uniform1i(this.progs.bCm.u.uSceneTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this._bloomTexA);
      gl.uniform1i(this.progs.bCm.u.uBloomTex, 1);
      gl.uniform1f(this.progs.bCm.u.uStrength, 0.56 + dysj * 0.34);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindVertexArray(null);
    gl.depthMask(true);
  }

  dispose() {
    this.disposed = true;
    this.canvas?.removeEventListener?.("webglcontextlost", this._onLost);
    this.canvas?.removeEventListener?.("webglcontextrestored", this._onRestored);
    if (this.glb) { try { this.glb.dispose(); } catch {} this.glb = null; }
    const gl = this.gl;
    if (!gl) return;
    try {
      this._clearSceneMeshes();
      this._disposeBloomFbos(gl);
      for (const g of [this._horizonGpu, this._riverGpu, this._fxSphere, this._fxQuad]) {
        if (!g) continue;
        gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.vbo); gl.deleteBuffer(g.ibo);
      }
      if (this._ptVao) gl.deleteVertexArray(this._ptVao);
      if (this._ptVbo) gl.deleteBuffer(this._ptVbo);
      if (this._boltVao) gl.deleteVertexArray(this._boltVao);
      if (this._boltVbo) gl.deleteBuffer(this._boltVbo);
      if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
      if (this.progs) for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { /* ignore */ }
    this.gl = null;
    this.ok = false;
  }
}

const MAJOR_ARCHETYPES = new Set([
  "black_heart_citadel", "grand_crucibael", "khaines_gate", "ilmaea_sun", "aelindrach_rift", "webway_gate"
]);
const PRIMARY_DIORAMA_ARCHETYPES = new Set([
  ...MAJOR_ARCHETYPES, "null_city_enclave", "obsidian_starport", "coven_glass_spire"
]);
const _dioOvCache = new WeakMap();
const _dioTwCache = new Map();

function drawDioEditorPill(ctx, x, y, text, cssW, cssH, {
  bg = "rgba(12, 8, 24, 0.94)",
  border = "#25f4c8",
  fg = "#e8fff9"
} = {}) {
  if (!text) return;
  ctx.save();
  ctx.font = '700 11px "WH Philosopher", "Segoe UI", sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 16, h = 22;
  const px = Math.max(w * 0.5 + 8, Math.min(cssW - w * 0.5 - 8, x));
  const py = Math.max(h * 0.5 + 8, Math.min(cssH - h * 0.5 - 8, y));
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(px - w * 0.5, py - h * 0.5, w, h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px, py + 0.5);
  ctx.restore();
}

/**
 * Отрисовка 2D-оверлея меток Уровня 2 с прогрессивным зум-LOD, де-коллизией, кэшем текста
 * и живыми превью Редактора измерения (прицел постановки, резинка связи, перетаскивание, ластик).
 */
export function renderDioramaOverlay2D(canvas, cam, data, state = {}) {
  if (!canvas || !cam || !data) return [];
  const cssW = Math.max(120, state.stageW || cam.vw || 960);
  const cssH = Math.max(120, state.stageH || cam.vh || 620);
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
  const resized = canvas.width !== pw || canvas.height !== ph;
  const visStrata = state.visibleStrata;
  const selId = state.selectedId || "";
  const hovId = state.hoveredId || "";
  const showLbl = state.showLabels !== false;
  const tool = state.tool || "select";
  const showHidden = Boolean(state.showHidden);
  const hasInteractive = Boolean(
    state.forceOverlay || state.ghost || state.linkFrom || state.draggingId || tool !== "select"
  );
  const strataKey = visStrata ? [...visStrata].sort().join(",") : "all";
  const stateKey = `${data.id || ""}|${data.nodes?.length || 0}|${selId}|${hovId}|${showLbl ? 1 : 0}|${showHidden ? 1 : 0}|${tool}|${strataKey}|${pw}x${ph}`;

  if (!resized && !hasInteractive) {
    const prev = _dioOvCache.get(canvas);
    if (
      prev && prev.stateKey === stateKey
      && Math.abs(prev.tx - cam.tx) < 1e-3 && Math.abs(prev.ty - cam.ty) < 1e-3 && Math.abs(prev.tz - cam.tz) < 1e-3
      && Math.abs(prev.dist - cam.dist) < 1e-3 && Math.abs(prev.yaw - cam.yaw) < 1e-4 && Math.abs(prev.pitch - cam.pitch) < 1e-4
    ) {
      return prev.hitBoxes;
    }
  } else if (resized) {
    canvas.width = pw; canvas.height = ph;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const byId = new Map((data.nodes || []).map(n => [n.id, n]));
  const pr = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };

  // ── 0a. Призрачный 3D-прицел постановки объекта или квартала (+ авто-связь и отвес к ярусу Y=0) ──
  if (state.ghost && (tool === "place" || tool === "stamp")) {
    const g = state.ghost;
    const isStamp = tool === "stamp";
    const pg = cam.projectWorld(g.x, g.y, g.z);
    if (pg.visible) {
      if (Math.abs(g.y) > 1.5) {
        const p0 = cam.projectWorld(g.x, 0, g.z);
        if (p0.visible) {
          ctx.save();
          ctx.strokeStyle = "rgba(37, 244, 200, 0.45)";
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pg.x, pg.y);
          ctx.lineTo(p0.x, p0.y);
          ctx.stroke();
          ctx.fillStyle = "rgba(37, 244, 200, 0.65)";
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      if (g.autoLinkId) {
        const near = byId.get(g.autoLinkId);
        if (near) {
          const pn = cam.projectWorld(near.x, near.y + 3, near.z);
          if (pn.visible) {
            ctx.save();
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(pn.x, pn.y);
            ctx.lineTo(pg.x, pg.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      const col = g.color || "#25f4c8";
      const r = (isStamp ? 22 : 15) + Math.sin((state.timeSec || 0) * 5.0) * 2.0;
      ctx.save();
      ctx.strokeStyle = "rgba(8, 5, 16, 0.85)";
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(isStamp ? [8, 4] : [6, 4]);
      ctx.beginPath(); ctx.arc(pg.x, pg.y, r, 0, Math.PI * 2); ctx.stroke();
      if (isStamp) {
        // Внешний контур и 3 узла модульного квартала
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.72;
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.arc(pg.x, pg.y, r + 11, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = col;
        for (let k = 0; k < 3; k++) {
          const ang = -Math.PI / 2 + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(pg.x + Math.cos(ang) * (r + 11), pg.y + Math.sin(ang) * (r + 11), 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(pg.x, pg.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pg.x - r - 6, pg.y); ctx.lineTo(pg.x - r + 4, pg.y);
      ctx.moveTo(pg.x + r - 4, pg.y); ctx.lineTo(pg.x + r + 6, pg.y);
      ctx.moveTo(pg.x, pg.y - r - 6); ctx.lineTo(pg.x, pg.y - r + 4);
      ctx.moveTo(pg.x, pg.y + r - 4); ctx.lineTo(pg.x, pg.y + r + 6);
      ctx.stroke();
      ctx.restore();
      const pillText = isStamp
        ? `+ Квартал «${g.label || "Кластер"}» (3 об.) · Y ${g.y >= 0 ? "+" : ""}${Math.round(g.y)}`
        : `+ ${g.label || "Объект"} · Y ${g.y >= 0 ? "+" : ""}${Math.round(g.y)}`;
      drawDioEditorPill(ctx, pg.x, pg.y + r + (isStamp ? 24 : 18), pillText, cssW, cssH, { border: col });
    }
  }

  // ── 0b. Резинка прокладки 3D-связи (моста / туннеля) ──
  if (state.linkFrom && tool === "link") {
    const fromN = byId.get(state.linkFrom);
    if (fromN) {
      const p0 = cam.projectWorld(fromN.x, fromN.y + 3, fromN.z);
      const hovT = (hovId && hovId !== fromN.id) ? byId.get(hovId) : null;
      let p1 = null;
      let snapped = false;
      if (hovT) {
        const pt = cam.projectWorld(hovT.x, hovT.y + 3, hovT.z);
        if (pt.visible) { p1 = pt; snapped = true; }
      }
      if (!p1 && Number.isFinite(state.cursorSx) && Number.isFinite(state.cursorSy)) {
        p1 = { x: state.cursorSx, y: state.cursorSy, visible: true };
      }
      if (p0.visible && p1?.visible) {
        const lt = COMMORRAGH_LINK_TYPES[state.linkType] || COMMORRAGH_LINK_TYPES.webway;
        const col = snapped ? "#25f4c8" : lt.color;
        ctx.save();
        ctx.strokeStyle = "rgba(8, 5, 16, 0.78)";
        ctx.lineWidth = 5.0;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = snapped ? 3.2 : 2.5;
        ctx.setLineDash(snapped ? [] : [8, 5]);
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(p1.x, p1.y, snapped ? 19 : 6, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        if (snapped && hovT) {
          drawDioEditorPill(ctx, p1.x, p1.y - 28, `${lt.name} → ${hovT.name}`, cssW, cssH, { border: col });
        }
      }
    }
  }

  // ── 0c. Живой индикатор перетаскивания объекта / наведения Ластика ──
  if (state.draggingId) {
    const dn = byId.get(state.draggingId);
    if (dn) {
      const pd = cam.projectWorld(dn.x, dn.y + 4, dn.z);
      const p0 = cam.projectWorld(dn.x, 0, dn.z);
      if (pd.visible) {
        if (Math.abs(dn.y) > 1.5 && p0.visible) {
          ctx.save();
          ctx.strokeStyle = "rgba(37, 244, 200, 0.65)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(pd.x, pd.y); ctx.lineTo(p0.x, p0.y); ctx.stroke();
          ctx.restore();
        }
        drawDioEditorPill(ctx, pd.x, pd.y - 26, `X:${Math.round(dn.x)}  Y:${dn.y >= 0 ? "+" : ""}${Math.round(dn.y)}  Z:${Math.round(dn.z)} · Alt — высота`, cssW, cssH, {
          border: "#25f4c8"
        });
      }
    }
  } else if (tool === "erase" && hovId) {
    const hn = byId.get(hovId);
    if (hn) {
      const ph = cam.projectWorld(hn.x, hn.y + 4, hn.z);
      if (ph.visible) {
        ctx.save();
        ctx.strokeStyle = "#ff5c84";
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(ph.x, ph.y, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        drawDioEditorPill(ctx, ph.x, ph.y - 32, `Удалить «${hn.name}»`, cssW, cssH, {
          bg: "rgba(62, 14, 26, 0.96)",
          border: "#ff5c84",
          fg: "#ffd6e0"
        });
      }
    }
  }

  if (!showLbl && !hovId && !state.linkFrom) {
    const empty = [];
    if (!hasInteractive) _dioOvCache.set(canvas, { stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes: empty });
    return empty;
  }

  // Прогрессивный зум-LOD: при сильном отдалении — только главные ориентиры; при приближении раскрываются все районы
  const isFarOut = cam.dist > 108;
  const isOverview = cam.dist > 74 && !isFarOut;
  const isMidZoom = cam.dist > 46 && !isFarOut && !isOverview;
  const maxAmbient = isFarOut ? 6 : (isOverview ? 9 : (isMidZoom ? 18 : 64));

  const candidates = [];
  ctx.font = '600 11px "WH Philosopher", "Segoe UI", sans-serif';

  for (const n of (data.nodes || [])) {
    if (visStrata && !visStrata.has(n.stratum)) continue;
    const isSel = n.id === selId || n.id === state.linkFrom;
    const isHov = n.id === hovId;
    if (!showLbl && !isHov && !isSel) continue;
    const isMajor = MAJOR_ARCHETYPES.has(n.archetype);
    const isPrimary = PRIMARY_DIORAMA_ARCHETYPES.has(n.archetype);
    if (showLbl && !isSel && !isHov) {
      if (isFarOut && !isMajor) continue;
      if (isOverview && !isPrimary) continue;
    }
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { height: 10 };
    const yOff = n.inverted ? -Math.min(5, meta.height * 0.3) : Math.min(13, meta.height * 0.65) * (n.scale || 1);
    cam.projectWorld(n.x, n.y + yOff, n.z, pr);
    if (!pr.visible) continue;
    if (pr.x < 48 || pr.x > cssW - 48 || pr.y < 54 || pr.y > cssH - 64) continue;
    const rawLbl = n.name.length > 26 ? `${n.name.slice(0, 24).trimEnd()}…` : n.name;
    const label = (showHidden && n.gmOnly) ? `[ГМ] ${rawLbl}` : rawLbl;
    let tw = _dioTwCache.get(label);
    if (tw === undefined) {
      tw = ctx.measureText(label).width;
      if (_dioTwCache.size > 400) _dioTwCache.clear();
      _dioTwCache.set(label, tw);
    }
    const w = tw + 26, h = 22;
    const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
    candidates.push({
      id: n.id, label, x: pr.x, y: pr.y, w, h,
      isSel, isHov, isHidden: Boolean(showHidden && n.gmOnly), color: fac.color,
      priority: (isSel ? 10000 : 0) + (isHov ? 2500 : 0) + (isMajor ? 460 : (isPrimary ? 240 : 0)) - pr.depth
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const placed = [];
  const hitBoxes = [];
  let ambientPlaced = 0;

  for (const c of candidates) {
    if (!c.isSel && !c.isHov && ambientPlaced >= maxAmbient) continue;
    const x1 = c.x - c.w * 0.5, y1 = c.y - c.h - 4;
    const x2 = x1 + c.w, y2 = y1 + c.h;
    const gap = isFarOut || isOverview ? 8 : 4;
    const padBox = { x1: x1 - gap, y1: y1 - gap * 0.75, x2: x2 + gap, y2: y2 + gap * 0.75 };
    if (!c.isSel && !c.isHov && placed.some(b => padBox.x1 < b.x2 && padBox.x2 > b.x1 && padBox.y1 < b.y2 && padBox.y2 > b.y1)) {
      continue;
    }
    placed.push(padBox);
    if (!c.isSel && !c.isHov) ambientPlaced++;
    hitBoxes.push({ id: c.id, x1, y1, x2, y2 });

    ctx.save();
    if (c.isHidden) ctx.globalAlpha = 0.80;
    ctx.fillStyle = c.isSel ? "rgba(18, 12, 36, 0.96)" : (c.isHov ? "rgba(26, 18, 48, 0.94)" : "rgba(8, 5, 16, 0.84)");
    ctx.strokeStyle = (c.isHov && tool === "erase") ? "#ff5c84" : (c.isSel ? "#25f4c8" : (c.isHidden ? "#a8bcff" : (c.isHov ? c.color : "rgba(154, 138, 198, 0.38)")));
    ctx.lineWidth = c.isSel || (c.isHov && tool === "erase") ? 1.6 : 1.0;
    if (c.isHidden) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(x1, y1, c.w, c.h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Цветная левая полоска фракции + точка-маркер
    ctx.fillStyle = c.color;
    ctx.fillRect(x1 + 0.5, y1 + 1, 3, c.h - 2);
    ctx.beginPath();
    ctx.arc(x1 + 10.5, y1 + c.h * 0.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4effa";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(c.label, x1 + 17, y1 + c.h * 0.5 + 0.5);
    ctx.restore();
  }
  if (!hasInteractive) _dioOvCache.set(canvas, { stateKey, tx: cam.tx, ty: cam.ty, tz: cam.tz, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, hitBoxes });
  return hitBoxes;
}

/** 3D + 2D хит-тест Уровня 2: сначала попадание в метку, затем ближайший к камере 3D-шпиль. */
export function hitTestDiorama(sx, sy, cam, data, labelBoxes = [], visibleStrata = null) {
  for (let i = 0; i < labelBoxes.length; i++) {
    const b = labelBoxes[i];
    if (sx >= b.x1 && sx <= b.x2 && sy >= b.y1 && sy <= b.y2) return b.id;
  }
  if (!cam || !data?.nodes?.length) return null;
  const pr = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
  let bestId = null, bestDepth = Infinity;
  for (const n of data.nodes) {
    if (visibleStrata && !visibleStrata.has(n.stratum)) continue;
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const cy = n.y + (n.inverted ? -meta.height * 0.32 : meta.height * 0.34) * sc;
    cam.projectWorld(n.x, cy, n.z, pr);
    if (!pr.visible) continue;
    const rPx = Math.max(16, Math.min(64, Math.max(meta.footprint, meta.height * 0.42) * sc * pr.scale));
    if (Math.hypot(sx - pr.x, sy - pr.y) <= rPx && pr.depth < bestDepth) {
      bestDepth = pr.depth;
      bestId = n.id;
    }
  }
  return bestId;
}
