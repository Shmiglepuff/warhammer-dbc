// module/apps/sector/sector-ships-gl.mjs
// 60 FPS рендерер 3D-флагманов и рейдерских кораблей флота (Meshy 7.1 PBR GLB)
// на орбитах звёздных систем и вдоль 3D-дуг варп-переходов.

import { atlasSize } from "./atlas-geometry.mjs";
import { hexToRgb01 } from "./holo-visual.mjs";
import { routeCurve } from "./map-backdrop.mjs";
import { buildShipModelMatrix } from "./glb-mesh-gl.mjs";
import { warpRouteArchHeight } from "./warp-routes-gl.mjs";
import { systemWorldY, link } from "./sector-bodies-gl.mjs";
import { resolveShipModelId, sectorModelUrl } from "./sector-models.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const SHIP_WAKE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aDir;
layout(location = 2) in float aAcross;
layout(location = 3) in float aWidth;
layout(location = 4) in vec4 aCol;
uniform mat4 uViewProj;
uniform vec3 uCamEye;
uniform vec3 uCamUp;
out float vAcross;
out vec4 vCol;
void main() {
  vec3 dir = length(aDir) > 1e-4 ? normalize(aDir) : vec3(1.0, 0.0, 0.0);
  vec3 toCam = normalize(uCamEye - aPos);
  vec3 side = cross(toCam, dir);
  float sLen = length(side);
  side = sLen > 1e-4 ? (side / sLen) : uCamUp;
  vec3 pos = aPos + side * (aAcross * aWidth);
  vAcross = aAcross;
  vCol = aCol;
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

const SHIP_WAKE_FS = `#version 300 es
precision highp float;
in float vAcross;
in vec4 vCol;
out vec4 outColor;
void main() {
  float profile = exp(-vAcross * vAcross * 3.8);
  float a = vCol.a * profile;
  if (a < 0.004) discard;
  outColor = vec4(vCol.rgb, a);
}`;

function pushShipWakeScalar(buf, ptr, x0, y0, z0, x1, y1, z1, dx0, dy0, dz0, dx1, dy1, dz1, w0, w1, r, g, b, a0, a1) {
  buf[ptr++] = x0; buf[ptr++] = y0; buf[ptr++] = z0; buf[ptr++] = dx0; buf[ptr++] = dy0; buf[ptr++] = dz0; buf[ptr++] = -1; buf[ptr++] = w0; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a0;
  buf[ptr++] = x0; buf[ptr++] = y0; buf[ptr++] = z0; buf[ptr++] = dx0; buf[ptr++] = dy0; buf[ptr++] = dz0; buf[ptr++] =  1; buf[ptr++] = w0; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a0;
  buf[ptr++] = x1; buf[ptr++] = y1; buf[ptr++] = z1; buf[ptr++] = dx1; buf[ptr++] = dy1; buf[ptr++] = dz1; buf[ptr++] =  1; buf[ptr++] = w1; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a1;
  buf[ptr++] = x0; buf[ptr++] = y0; buf[ptr++] = z0; buf[ptr++] = dx0; buf[ptr++] = dy0; buf[ptr++] = dz0; buf[ptr++] = -1; buf[ptr++] = w0; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a0;
  buf[ptr++] = x1; buf[ptr++] = y1; buf[ptr++] = z1; buf[ptr++] = dx1; buf[ptr++] = dy1; buf[ptr++] = dz1; buf[ptr++] =  1; buf[ptr++] = w1; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a1;
  buf[ptr++] = x1; buf[ptr++] = y1; buf[ptr++] = z1; buf[ptr++] = dx1; buf[ptr++] = dy1; buf[ptr++] = dz1; buf[ptr++] = -1; buf[ptr++] = w1; buf[ptr++] = r; buf[ptr++] = g; buf[ptr++] = b; buf[ptr++] = a1;
  return ptr;
}

/**
 * Вычисляет 3D-положение, курс (`yaw`), крен и орбитальные параметры корабля в мировых координатах сектора.
 * Единый источник истины как для 3D-модели в WebGL2, так и для 2D-оверлея и хит-теста.
 */
export function computeShipWorldPose(f, orbIdx, hostNode, A, nodes, allPos, timeSec, jumpState = null) {
  if (!f || !hostNode?.pos) return null;
  const { w: cw, h: ch } = atlasSize(A);
  const hostAx = hostNode.pos;
  const hostWx = hostAx[0] - cw * 0.5;
  const hostWz = hostAx[1] - ch * 0.5;
  const hostWy = systemWorldY(hostNode, A);

  // Активный 3D варп-прыжок по проложенному маршруту
  if (jumpState && jumpState.ship === f.id && jumpState.jPts?.length >= 2) {
    const { jPts, jPathIds, jumpU } = jumpState;
    const segF = jumpU * (jPts.length - 1);
    const si = Math.min(jPts.length - 2, Math.floor(segF));
    const st = segF - si;
    const idA = jPathIds[si], idB = jPathIds[si + 1];
    const pa = jPts[si], pb = jPts[si + 1];
    const rRec = (A?.routes || []).find(r => (r.a === idA && r.b === idB) || (r.a === idB && r.b === idA));
    const curve = routeCurve(pa, pb, rRec?.id || `${idA}_${idB}`, allPos || []);
    const yA = systemWorldY(nodes?.[idA], A);
    const yB = systemWorldY(nodes?.[idB], A);
    const span = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const archY = Math.max(yA, yB) + warpRouteArchHeight(span, cw) * 1.15;

    const evalJump = (t) => {
      const mt = 1 - t;
      return [
        (mt * mt * pa[0] + 2 * mt * t * curve.cx + t * t * pb[0]) - cw * 0.5,
        mt * mt * yA + 2 * mt * t * archY + t * t * yB + 4.0,
        (mt * mt * pa[1] + 2 * mt * t * curve.cy + t * t * pb[1]) - ch * 0.5
      ];
    };
    const pos = evalJump(st);
    const prevPos = evalJump(Math.max(0, st - 0.04));
    const dx = pos[0] - prevPos[0];
    const dy = pos[1] - prevPos[1];
    const dz = pos[2] - prevPos[2];
    const hLen = Math.hypot(dx, dz);
    const yaw = (hLen > 0.05) ? Math.atan2(dz, -dx) : 0;
    const pitch = (hLen > 0.05) ? clamp(-Math.atan2(dy, hLen), -0.22, 0.22) : 0;
    return {
      pos,
      prevPos,
      hostPos: [hostWx, hostWy, hostWz],
      yaw,
      pitch,
      bank: 0,
      orbAng: 0,
      orbR: 0,
      orbRate: 0,
      orbIdx,
      isJumping: true,
      jumpU
    };
  }

  // Штатное патрулирование на внешней 3D-орбите (снаружи расширенных планетарных колец)
  const orbScale = Math.max(1.0, Math.min(2.6, Math.sqrt(Math.max(cw, ch) / 2000)));
  const orbR = (82 + orbIdx * 18) * orbScale;
  const orbRate = 0.085 / (1 + orbIdx * 0.25);
  const ang = ((-105 + orbIdx * 48) * Math.PI) / 180 + timeSec * orbRate;
  const bobY = Math.sin(ang + orbIdx) * 2.4;
  const pos = [
    hostWx + Math.cos(ang) * orbR,
    hostWy + 6.0 + bobY,
    hostWz + Math.sin(ang) * orbR
  ];
  const prevAng = ang - 0.08;
  const prevPos = [
    hostWx + Math.cos(prevAng) * orbR,
    hostWy + 6.0 + Math.sin(prevAng + orbIdx) * 2.4,
    hostWz + Math.sin(prevAng) * orbR
  ];
  // Касательная орбиты по росту ang: (-sin(ang), 0, +cos(ang)); нос корабля направлен вдоль -X (yaw = atan2(dz, -dx))
  const yaw = Math.atan2(Math.cos(ang), Math.sin(ang));
  return {
    pos,
    prevPos,
    hostPos: [hostWx, hostWy, hostWz],
    yaw,
    pitch: 0,
    bank: -0.11,
    orbAng: ang,
    orbR,
    orbRate,
    orbIdx,
    isJumping: false,
    jumpU: 0
  };
}

export class SectorShipsGL {
  constructor(gl, sharedGlbRenderer) {
    this.gl = gl;
    this.glb = sharedGlbRenderer || null;
    this.renderedIds = new Set();
    this._modelMat = new Float32Array(16);
    this.wakeProg = link(gl, SHIP_WAKE_VS, SHIP_WAKE_FS, ["uViewProj", "uCamEye", "uCamUp"]);
    this.wakeVao = gl.createVertexArray();
    this.wakeVbo = gl.createBuffer();
    gl.bindVertexArray(this.wakeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wakeVbo);
    const stride = 12 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 7 * 4);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 8 * 4);
    gl.bindVertexArray(null);
    this._wakeFloats = new Float32Array(512 * 6 * 12);
    this._wakeVboCap = 0;
  }

  _renderWakes(cam, drawQueue) {
    const gl = this.gl;
    if (!drawQueue.length || !this.wakeProg) return;
    const segs = 14;
    const needed = drawQueue.length * segs * 6 * 12;
    if (this._wakeFloats.length < needed) {
      this._wakeFloats = new Float32Array(Math.ceil(needed * 1.25));
    }
    const buf = this._wakeFloats;
    const halfW = clamp(cam.dist * 0.0022, 1.4, Math.max(4.2, (cam.cw || 2000) * 0.0024));
    let ptr = 0;

    for (const item of drawQueue) {
      const { f, pose, hi, isRaider } = item;
      const boost = 1.0 + hi * 0.45;
      const cR = (isRaider ? 1.55 : f.rel === "player" ? 0.55 : 1.45) * boost;
      const cG = (isRaider ? 0.44 : f.rel === "player" ? 1.15 : 1.12) * boost;
      const cB = (isRaider ? 0.24 : f.rel === "player" ? 1.65 : 0.56) * boost;

      if (pose.isJumping) {
        const dx = pose.pos[0] - pose.prevPos[0];
        const dy = pose.pos[1] - pose.prevPos[1];
        const dz = pose.pos[2] - pose.prevPos[2];
        const tx = pose.pos[0] - dx * 2.8;
        const ty = pose.pos[1] - dy * 2.8;
        const tz = pose.pos[2] - dz * 2.8;
        const spanX = pose.pos[0] - tx, spanY = pose.pos[1] - ty, spanZ = pose.pos[2] - tz;
        for (let si = 0; si < segs; si++) {
          const t0 = si / segs;
          const t1 = (si + 1) / segs;
          ptr = pushShipWakeScalar(
            buf, ptr,
            tx + spanX * t0, ty + spanY * t0, tz + spanZ * t0,
            tx + spanX * t1, ty + spanY * t1, tz + spanZ * t1,
            dx, dy, dz, dx, dy, dz,
            halfW * (0.3 + t0 * 1.4),
            halfW * (0.3 + t1 * 1.4),
            cR, cG, cB, t0 * t0 * 0.92, t1 * t1 * 0.92
          );
        }
        continue;
      }

      const [hx, hy, hz] = pose.hostPos;
      const orbR = pose.orbR;
      const oIdx = pose.orbIdx || 0;
      const span = 0.72;
      for (let si = 0; si < segs; si++) {
        const t0 = si / segs;
        const t1 = (si + 1) / segs;
        const a0 = pose.orbAng - (1 - t0) * span;
        const a1 = pose.orbAng - (1 - t1) * span;
        const ca0 = Math.cos(a0), sa0 = Math.sin(a0);
        const ca1 = Math.cos(a1), sa1 = Math.sin(a1);
        ptr = pushShipWakeScalar(
          buf, ptr,
          hx + ca0 * orbR, hy + 6.0 + Math.sin(a0 + oIdx) * 2.4, hz + sa0 * orbR,
          hx + ca1 * orbR, hy + 6.0 + Math.sin(a1 + oIdx) * 2.4, hz + sa1 * orbR,
          -sa0, 0, ca0, -sa1, 0, ca1,
          halfW * (0.28 + t0 * 1.15),
          halfW * (0.28 + t1 * 1.15),
          cR, cG, cB, t0 * t0 * 0.85, t1 * t1 * 0.85
        );
      }
    }

    const vertCount = ptr / 12;
    if (!vertCount) return;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.wakeProg.prog);
    gl.uniformMatrix4fv(this.wakeProg.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(this.wakeProg.u.uCamEye, cam.eye);
    gl.uniform3fv(this.wakeProg.u.uCamUp, cam.up);
    gl.bindVertexArray(this.wakeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wakeVbo);
    const byteLen = ptr * 4;
    if (byteLen > this._wakeVboCap) {
      this._wakeVboCap = Math.ceil(byteLen * 1.25);
      gl.bufferData(gl.ARRAY_BUFFER, this._wakeVboCap, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, ptr));
    gl.drawArrays(gl.TRIANGLES, 0, vertCount);
    gl.bindVertexArray(null);
  }

  render(cam, A, fleet, nodes, timeSec, opts = {}) {
    this.renderedIds.clear();
    if (!this.glb || !fleet?.length || !nodes) return;
    const selId = opts.selId || "";
    const hovId = opts.hovId || "";
    const jumpState = opts.jumpState || null;
    let allPos = null;
    const getAllPos = () => (allPos ??= Object.values(nodes).filter(n => Array.isArray(n?.pos)).map(n => n.pos));
    const perSys = Object.create(null);

    const drawQueue = [];
    for (const f of fleet) {
      const host = f.sys ? nodes[f.sys] : null;
      if (!host?.pos) continue;
      const idx = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
      const modelId = resolveShipModelId(f);
      const glbUrl = modelId ? sectorModelUrl(modelId, { lod: true }) : null;
      if (!glbUrl) continue;

      this.glb.ensureLoaded(glbUrl);
      if (!this.glb.isReady(glbUrl)) continue;

      const isJumpShip = Boolean(jumpState && jumpState.ship === f.id);
      const pose = computeShipWorldPose(f, idx, host, A, nodes, isJumpShip ? getAllPos() : null, timeSec, jumpState);
      if (!pose) continue;
      const pr = cam.projectWorld(pose.pos[0], pose.pos[1], pose.pos[2]);
      if (!pr.visible || pr.depth <= 10) continue;

      const hi = f.id === selId ? 1.0 : (f.id === hovId ? 0.65 : 0.0);
      drawQueue.push({ f, pose, glbUrl, depth: pr.depth, hi, isRaider: modelId === "ship-raider" });
    }
    if (!drawQueue.length) return;
    drawQueue.sort((a, b) => b.depth - a.depth);

    this._renderWakes(cam, drawQueue);

    this.glb?.beginBatch?.(cam.viewProj, cam.eye, timeSec);
    for (const item of drawQueue) {
      const { f, pose, glbUrl, hi } = item;
      const isPlayer = f.rel === "player";
      const baseScale = clamp(cam.dist * 0.022, 13.5, Math.max(38.0, (cam.cw || 2000) * 0.018));
      const shipScale = baseScale * (isPlayer ? 1.24 : 1.0) * (1.0 + hi * 0.18);
      const shipCol = hexToRgb01(f.color || (isPlayer ? "#7cc8ff" : "#e8b862"));

      buildShipModelMatrix(
        pose.pos,
        shipScale,
        pose.yaw,
        pose.pitch ?? 0,
        pose.bank,
        this._modelMat
      );
      const drew = this.glb.draw(glbUrl, cam.viewProj, this._modelMat, {
        camEye: cam.eye,
        lightDir: [0.54, 0.68, 0.49],
        starCol: [1.0, 0.94, 0.84],
        atmoCol: shipCol,
        highlight: hi,
        time: timeSec,
        linearOutput: true
      });
      if (drew) this.renderedIds.add(f.id);
    }
    this.glb?.endBatch?.();
  }

  dispose() {
    this.renderedIds.clear();
    const gl = this.gl;
    if (gl) {
      if (this.wakeProg) gl.deleteProgram(this.wakeProg.prog);
      if (this.wakeVao) gl.deleteVertexArray(this.wakeVao);
      if (this.wakeVbo) gl.deleteBuffer(this.wakeVbo);
    }
    this.wakeProg = null;
    this.wakeVao = null;
    this.wakeVbo = null;
    this.glb = null;
    this.gl = null;
  }
}
