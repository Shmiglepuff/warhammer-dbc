// module/apps/sector/system3d/scene-gl.mjs
// WebGL2-контекст, буферы поясов/звёзд, webglcontextlost/restored и 3D-проходы (фон, пояса, биллборды, GLB).

import { CX, CY, hashStr, rng } from "../system-look.mjs";
import { D } from "../state-storage.mjs";
import {
  SYSTEM_ZONE_KIND_INDEX, SYSTEM_ZONE_SHAPE_INDEX, resolveZoneColors
} from "../../../constants/system-zones.mjs";
import { buildModelMatrix, buildAxialModelMatrix, buildShipModelMatrix } from "../glb-mesh-gl.mjs";
import { createSystem3DPrograms } from "./shaders.mjs";
import { resolveGlbModelUrl } from "./specs.mjs";

const _projTmp = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

export function buildBeltBuffer(layout) {
  const pts = [];
  const rBg = rng(hashStr(layout.actorId || "sys") + 77);
  for (let i = 0; i < 2400; i++) {
    const th = rBg() * Math.PI * 2;
    const ph = Math.acos(2 * rBg() - 1);
    const rad = 1800 + rBg() * 1400;
    pts.push(
      Math.sin(ph) * Math.cos(th) * rad,
      Math.cos(ph) * rad,
      Math.sin(ph) * Math.sin(th) * rad,
      0.7 + Math.pow(rBg(), 2.1) * 1.6,
      rBg(), rBg(), 0
    );
  }
  for (const bl of (layout.belts || [])) {
    const rr = rng(hashStr(bl.b.id));
    const cx = bl.gr.c[0] - CX, cz = bl.gr.c[1] - CY;
    const count = Math.min(950, Math.max(300, Math.round(bl.r * 1.5)));
    for (let i = 0; i < count; i++) {
      const rOff = bl.r + (rr() + rr() - 1) * 24;
      const a0 = rr() * Math.PI * 2;
      const yH = (rr() + rr() - 1) * 12;
      const spd = (0.008 + rr() * 0.005) * (300 / Math.max(140, bl.r));
      pts.push(rOff, a0, yH, -(0.9 + rr() * 2.0), spd, cx, cz);
    }
  }
  if (!(layout.belts || []).length) {
    const rr = rng(hashStr(layout.actorId || "dust") + 991);
    const outerR = Math.max(460, (layout.ext || 520) * 0.94);
    for (let i = 0; i < 360; i++) {
      const rOff = outerR + (rr() + rr() - 1) * 42;
      const a0 = rr() * Math.PI * 2;
      const yH = (rr() + rr() - 1) * 16;
      pts.push(rOff, a0, yH, -(0.65 + rr() * 1.05), 0.005 + rr() * 0.004, 0, 0);
    }
  }
  // Красная дыра (Гадекс): вылетающие наружу светящиеся искры и тлеющие обломки
  const mainStarCls = layout?.groups?.[0]?.stars?.[0]?.system?.starClass || "";
  if (mainStarCls === "redHole") {
    const rEj = rng(hashStr(layout.actorId || "hadex") + 404);
    for (let i = 0; i < 220; i++) {
      const phase = rEj();
      const ang = rEj() * Math.PI * 2;
      const yH = (rEj() + rEj() - 1) * 28;
      const sz = 1.2 + rEj() * 2.2;
      const spd = 0.024 + rEj() * 0.032;
      pts.push(phase, ang, yH, -(100.0 + sz), spd, 0, 0);
    }
  }
  return { arr: new Float32Array(pts), count: pts.length / 7 };
}

export function syncBeltBuffer(S3D, lay) {
  if (!S3D.gl || !S3D.beltVbo || !lay) return;
  const st0 = lay?.groups?.[0]?.stars?.[0]?.system || {};
  const sc0 = st0.starClass || "";
  const nextBeltSig = `${lay.actorId}:${sc0}:${st0.starSize || 0}:${(lay.belts || []).map(b => `${b.b.id}:${Math.round(b.r)}`).join(",")}:${Math.round(lay.ext || 0)}`;
  if (S3D.beltSig === nextBeltSig) return;
  S3D.beltSig = nextBeltSig;
  const built = buildBeltBuffer(lay);
  S3D.beltCount = built.count;
  S3D.gl.bindBuffer(S3D.gl.ARRAY_BUFFER, S3D.beltVbo);
  S3D.gl.bufferData(S3D.gl.ARRAY_BUFFER, built.arr, S3D.gl.STATIC_DRAW);
  S3D.gl.bindBuffer(S3D.gl.ARRAY_BUFFER, null);
}

function _setupGLObjects(S3D, gl, createGlbRenderer) {
  S3D.gl = gl;
  S3D.glb = createGlbRenderer ? createGlbRenderer(gl) : null;
  const progs = createSystem3DPrograms(gl);
  S3D.skyProg = progs.skyProg;
  S3D.beltProg = progs.beltProg;
  S3D.zoneProg = progs.zoneProg;
  S3D.bodyProg = progs.bodyProg;

  S3D.emptyVao = gl.createVertexArray();
  S3D.quadVao = gl.createVertexArray();
  S3D.quadVbo = gl.createBuffer();
  gl.bindVertexArray(S3D.quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, S3D.quadVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  S3D.beltVao = gl.createVertexArray();
  S3D.beltVbo = gl.createBuffer();
  gl.bindVertexArray(S3D.beltVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, S3D.beltVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
  gl.bindVertexArray(null);
  S3D.beltSig = "";
}

function _deleteGLObjects(S3D, releaseContext = false) {
  if (S3D.glb) {
    try { S3D.glb.dispose(); } catch { /* ignore */ }
    S3D.glb = null;
  }
  const gl = S3D.gl;
  if (gl) {
    try {
      if (S3D.skyProg?.prog) gl.deleteProgram(S3D.skyProg.prog);
      if (S3D.beltProg?.prog) gl.deleteProgram(S3D.beltProg.prog);
      if (S3D.zoneProg?.prog) gl.deleteProgram(S3D.zoneProg.prog);
      if (S3D.bodyProg?.prog) gl.deleteProgram(S3D.bodyProg.prog);
      if (S3D.emptyVao) gl.deleteVertexArray(S3D.emptyVao);
      if (S3D.quadVao) gl.deleteVertexArray(S3D.quadVao);
      if (S3D.quadVbo) gl.deleteBuffer(S3D.quadVbo);
      if (S3D.beltVao) gl.deleteVertexArray(S3D.beltVao);
      if (S3D.beltVbo) gl.deleteBuffer(S3D.beltVbo);
      if (releaseContext && !gl.isContextLost?.()) {
        gl.getExtension?.("WEBGL_lose_context")?.loseContext?.();
      }
    } catch { /* ignore */ }
  }
  S3D.gl = null;
  S3D.skyProg = null;
  S3D.beltProg = null;
  S3D.zoneProg = null;
  S3D.bodyProg = null;
  S3D.emptyVao = null;
  S3D.quadVao = null;
  S3D.quadVbo = null;
  S3D.beltVao = null;
  S3D.beltVbo = null;
  S3D.beltCount = 0;
  S3D.beltSig = "";
}

export function initSystem3DGL(S3D, glC, { glOptions, createGlbRenderer } = {}) {
  S3D._glOptions = glOptions;
  S3D._createGlbRenderer = createGlbRenderer;
  S3D._contextLost = false;
  S3D._onContextLost = ev => {
    ev.preventDefault();
    S3D._contextLost = true;
    _deleteGLObjects(S3D, false);
  };
  S3D._onContextRestored = () => {
    if (!S3D._glCanvas || S3D._glCanvas !== glC || !glC.isConnected) return;
    S3D._contextLost = false;
    try {
      const gl = glC.getContext("webgl2", S3D._glOptions);
      if (gl) {
        _setupGLObjects(S3D, gl, S3D._createGlbRenderer);
        if (S3D.layout) syncBeltBuffer(S3D, S3D.layout);
        S3D._dirty = true;
      }
    } catch (err) {
      console.warn("warhammer-dbc | System3D WebGL2 context restore failed:", err);
      _deleteGLObjects(S3D, false);
    }
  };
  glC.addEventListener("webglcontextlost", S3D._onContextLost, false);
  glC.addEventListener("webglcontextrestored", S3D._onContextRestored, false);

  try {
    const gl = glC.getContext("webgl2", glOptions);
    if (gl) _setupGLObjects(S3D, gl, createGlbRenderer);
  } catch (err) {
    console.warn("warhammer-dbc | System3D WebGL2 init fallback:", err);
    _deleteGLObjects(S3D, false);
  }
}

export function disposeSystem3DGL(S3D) {
  if (S3D._glCanvas) {
    if (S3D._onContextLost) S3D._glCanvas.removeEventListener("webglcontextlost", S3D._onContextLost);
    if (S3D._onContextRestored) S3D._glCanvas.removeEventListener("webglcontextrestored", S3D._onContextRestored);
  }
  S3D._onContextLost = null;
  S3D._onContextRestored = null;
  S3D._contextLost = false;
  _deleteGLObjects(S3D, true);
}

export function renderSystemSceneGL(S3D, {
  pw, ph, vw, vh, dpr, lay, vis, mood, bodies3D, mainStarPos, mainStarCol, mainStarRad = 75, activeBodyId, ships3D = []
}) {
  const gl = S3D.gl;
  if (!gl || S3D._contextLost || !S3D.skyProg || !S3D.bodyProg) return;
  if (gl.isContextLost?.()) return;

  gl.viewport(0, 0, pw, ph);
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(true);
  gl.clear(gl.DEPTH_BUFFER_BIT);

  const shaderTime = (S3D.time || 0) % 86400;

  // 1a. Космический фон в настроении системы + зодиакальная пыль + корона звезды
  const ps = S3D.skyProg;
  gl.useProgram(ps.prog);
  gl.bindVertexArray(S3D.emptyVao);
  gl.uniform3fv(ps.u.uCamEye, S3D.cam.eye);
  gl.uniform3fv(ps.u.uCamFwd, S3D.cam.forward);
  gl.uniform3fv(ps.u.uCamRight, S3D.cam.right);
  gl.uniform3fv(ps.u.uCamUp, S3D.cam.up);
  gl.uniform1f(ps.u.uAspect, vw / vh);
  gl.uniform1f(ps.u.uTanHalfY, S3D.cam.tanHalfY);
  gl.uniform1f(ps.u.uTime, shaderTime);
  gl.uniform1f(ps.u.uSeed, (hashStr(lay.actorId || "sys") % 997) + 1);
  gl.uniform3fv(ps.u.uBgColor, vis.bgRgb);
  gl.uniform3fv(ps.u.uMoodA, mood.moodA);
  gl.uniform3fv(ps.u.uMoodB, mood.moodB);
  const starScale = Math.max(0.45, Math.min(2.25, (Number(mainStarRad) || 75) / 75));
  gl.uniform3fv(ps.u.uStarPos, mainStarPos);
  gl.uniform3fv(ps.u.uStarCol, mainStarCol);
  gl.uniform1f(ps.u.uStarIsBH, mood.isBH);
  if (ps.u.uStarScale !== null && ps.u.uStarScale !== undefined) gl.uniform1f(ps.u.uStarScale, starScale);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 1b. 3D звёзды + 3D пояса астероидов
  if (S3D.beltProg && S3D.beltCount > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const pb = S3D.beltProg;
    gl.useProgram(pb.prog);
    gl.bindVertexArray(S3D.beltVao);
    gl.uniformMatrix4fv(pb.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform1f(pb.u.uTime, shaderTime);
    gl.uniform1f(pb.u.uDpr, dpr);
    gl.uniform3fv(pb.u.uCamEye, S3D.cam.eye);
    gl.uniform3fv(pb.u.uStarPos, mainStarPos);
    gl.uniform1f(pb.u.uStarIsBH, mood.isBH);
    if (pb.u.uStarScale !== null && pb.u.uStarScale !== undefined) gl.uniform1f(pb.u.uStarScale, starScale);
    if (pb.u.uStarCol !== null && pb.u.uStarCol !== undefined) gl.uniform3fv(pb.u.uStarCol, mainStarCol);
    gl.drawArrays(gl.POINTS, 0, S3D.beltCount);
  }

  // 1b-zones. Крупные внутренние пространственные зоны на плоскости эклиптики (радиация, туманности, пыль, варп-марево, ионные бури)
  const sysZones = lay?.systemZones || [];
  if (S3D.zoneProg && sysZones.length) {
    const pz = S3D.zoneProg;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pz.prog);
    gl.bindVertexArray(S3D.quadVao);
    gl.uniformMatrix4fv(pz.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform1f(pz.u.uTime, shaderTime);
    gl.uniform2f(pz.u.uStarXZ, mainStarPos[0], mainStarPos[2]);
    const DEG = Math.PI / 180;
    for (let zi = 0; zi < sysZones.length; zi++) {
      const z = sysZones[zi];
      const cols = resolveZoneColors(z);
      const shapeIdx = SYSTEM_ZONE_SHAPE_INDEX[z.shape] ?? 0;
      const kindIdx = SYSTEM_ZONE_KIND_INDEX[z.kind] ?? 1;
      const hi = (D.sysZoneId === z.id) ? 1.0 : (S3D.hoverId === z.id ? 0.55 : 0.0);
      const op = z.hidden ? 0.54 : 1.0;
      let qx = 0, qz = 0, hx = 220, hz = 220;
      if (shapeIdx === 0) {
        const pad = Math.max(z.rx, z.rz) * 1.38 + 36;
        qx = z.x; qz = z.z; hx = pad; hz = pad;
        gl.uniform4f(pz.u.uShapeA, z.x, z.z, z.rx, z.rz);
      } else {
        const extR = z.rOut + 58;
        qx = 0; qz = 0; hx = extR; hz = extR;
        const a0 = (z.aStart || 0) * DEG;
        let span = ((z.aEnd - z.aStart) % 360 + 360) % 360;
        if (span < 15) span = 60;
        gl.uniform4f(pz.u.uShapeA, z.rIn, z.rOut, a0, span * DEG);
      }
      gl.uniform2f(pz.u.uQuadCenter, qx, qz);
      gl.uniform2f(pz.u.uQuadHalf, hx, hz);
      gl.uniform1f(pz.u.uYOff, Number(z.yOff) || (-3.5 - (zi % 4) * 1.1));
      gl.uniform1i(pz.u.uZoneKind, kindIdx);
      gl.uniform1i(pz.u.uShape, shapeIdx);
      gl.uniform1f(pz.u.uRotRad, (z.rot || 0) * DEG);
      gl.uniform1f(pz.u.uSeed, Number(z.seed) || (zi * 131 + 17));
      gl.uniform1f(pz.u.uDensity, Number(z.density) || 0.65);
      gl.uniform1f(pz.u.uIntensity, Number(z.intensity) || 2);
      gl.uniform1f(pz.u.uHighlight, hi);
      gl.uniform1f(pz.u.uOpacity, op);
      gl.uniform3fv(pz.u.uColA, cols.colA);
      gl.uniform3fv(pz.u.uColB, cols.colB);
      gl.uniform3fv(pz.u.uRimCol, cols.rim);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  // 1c. 3D-сферы и реальные 3D .glb модели от дальних к ближним
  const draw3D = [];
  for (let i = 0; i < bodies3D.length; i++) {
    const it = bodies3D[i];
    if (!it.spec || (!it.isStar && !it.is3D)) continue;
    const pr = S3D.cam.projectWorld(it.pos[0], it.pos[1], it.pos[2], _projTmp);
    if (!pr.visible || pr.depth <= 10) continue;
    draw3D.push({ it, depth: pr.depth });
  }
  draw3D.sort((a, b) => b.depth - a.depth);

  const pbd = S3D.bodyProg;
  let bodyProgBound = false;
  let glbBatched = false;
  const endGlbBatch = () => {
    if (glbBatched && S3D.glb) {
      S3D.glb.endBatch();
      glbBatched = false;
    }
  };
  const bindBodyProg = () => {
    endGlbBatch();
    if (bodyProgBound) return;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(pbd.prog);
    gl.bindVertexArray(S3D.quadVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(pbd.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform3fv(pbd.u.uCamRight, S3D.cam.right);
    gl.uniform3fv(pbd.u.uCamUp, S3D.cam.up);
    gl.uniform1f(pbd.u.uTime, shaderTime);
    gl.uniform3fv(pbd.u.uStarCol, mainStarCol);
    bodyProgBound = true;
  };

  const cR = S3D.cam.right, cU = S3D.cam.up, cF = S3D.cam.forward;
  const lWorld = [0.58, 0.56, 0.58];
  const lLocal = [0.65, 0.45, 0.60];

  for (let i = 0; i < draw3D.length; i++) {
    const it = draw3D[i].it, sp = it.spec;
    const hi = (activeBodyId === it.id) ? 1.0 : (S3D.hoverId === it.id ? 0.6 : 0.0);
    const customHeroUrl = (!it.isStar && !it.isMasked && sp.customGlbUrl) ? sp.customGlbUrl : null;
    const customLodUrl = (!it.isStar && !it.isMasked && sp.customGlbLodUrl) ? sp.customGlbLodUrl : null;
    const activeCustomUrl = (customHeroUrl && S3D.glb?.isReady(customHeroUrl))
      ? customHeroUrl
      : (customLodUrl && S3D.glb?.isReady(customLodUrl) ? customLodUrl : null);
    const customUrl = customHeroUrl || customLodUrl;
    const glbUrl = (!it.isStar && !it.isMasked && S3D.glb)
      ? (activeCustomUrl || customLodUrl || customHeroUrl || resolveGlbModelUrl(sp.kind, sp.variantIdx))
      : null;

    let lx = mainStarPos[0] - it.pos[0];
    let ly = mainStarPos[1] - it.pos[1];
    let lz = mainStarPos[2] - it.pos[2];
    const ll = Math.hypot(lx, ly, lz);
    if (ll > 1e-3 && !it.isStar) {
      lx /= ll; ly /= ll; lz /= ll;
      const wl = Math.hypot(lx, ly + 0.32, lz) || 1;
      lWorld[0] = lx / wl; lWorld[1] = (ly + 0.32) / wl; lWorld[2] = lz / wl;
      lLocal[0] = lx * cR[0] + ly * cR[1] + lz * cR[2];
      lLocal[1] = lx * cU[0] + ly * cU[1] + lz * cU[2];
      lLocal[2] = -(lx * cF[0] + ly * cF[1] + lz * cF[2]);
    } else {
      lWorld[0] = 0.58; lWorld[1] = 0.56; lWorld[2] = 0.58;
      lLocal[0] = 0.65; lLocal[1] = 0.45; lLocal[2] = 0.60;
    }

    const customReady = Boolean(activeCustomUrl);
    const needBillboard = !customReady && (!glbUrl || sp.kind === 13 || sp.kind === 15 || sp.kind === 16 || sp.kind === 12 || hi > 0.1 || !S3D.glb.isReady(glbUrl));
    if (needBillboard) {
      bindBodyProg();
      const bbKind = it.isMasked ? 12 : sp.kind;
      const bbRing = it.isMasked ? 0 : (sp.ring ? 1 : 0);
      const bbShattered = it.isMasked ? 0 : (sp.shattered ? 1 : 0);
      const bbPulsar = it.isMasked ? 0 : (it.isPulsar ? 1 : 0);
      const bbColA = it.isMasked ? [0.52, 0.78, 0.96] : sp.colA;
      const bbColB = it.isMasked ? [0.18, 0.34, 0.52] : sp.colB;
      const bbAtmo = it.isMasked ? [0.46, 0.74, 0.96] : sp.atmo;
      const quadScale = bbKind === 11 ? 3.10
        : (bbKind === 10 || bbPulsar) ? 2.85
        : bbRing ? 2.55
        : (bbKind === 13 ? 1.48 : 1.50);
      const bbRad = (bbKind === 13 && glbUrl) ? it.r * 1.04 * (1 + hi * 0.08) : it.r * (1 + hi * 0.08);
      gl.uniform3fv(pbd.u.uCenter, it.pos);
      gl.uniform1f(pbd.u.uWorldRadius, bbRad);
      gl.uniform1f(pbd.u.uQuadScale, quadScale);
      gl.uniform1i(pbd.u.uKind, bbKind);
      gl.uniform1i(pbd.u.uVariant, it.isMasked ? 0 : (Number(sp.variantIdx) || 0));
      gl.uniform1i(pbd.u.uHasRing, bbRing);
      gl.uniform1i(pbd.u.uShattered, bbShattered);
      gl.uniform1i(pbd.u.uIsPulsar, bbPulsar);
      gl.uniform1f(pbd.u.uSeed, sp.seed);
      gl.uniform1f(pbd.u.uHighlight, hi);
      gl.uniform3fv(pbd.u.uColA, bbColA);
      gl.uniform3fv(pbd.u.uColB, bbColB);
      gl.uniform3fv(pbd.u.uAtmoCol, bbAtmo);
      gl.uniform3fv(pbd.u.uLightDir, lLocal);
      const isGatePlane = bbKind === 13;
      if (isGatePlane) {
        const gYaw = (sp.seed || 17) * 0.017;
        gl.uniform3f(pbd.u.uCamRight, Math.cos(gYaw), 0, -Math.sin(gYaw));
        gl.uniform3f(pbd.u.uCamUp, 0, 1, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (isGatePlane) {
        gl.uniform3fv(pbd.u.uCamRight, S3D.cam.right);
        gl.uniform3fv(pbd.u.uCamUp, S3D.cam.up);
      }
    }

    if (glbUrl) {
      const sd = (sp.seed || 17) * 0.017;
      let meshScale = it.r * 1.48 * (1 + hi * 0.08);
      if (customUrl) {
        if (sp.kind === 13) {
          // 3D-врата Паутины стоят монументально без покачиваний и прилипания к камере
          meshScale = it.r * 1.54 * (1 + hi * 0.08);
          buildAxialModelMatrix(it.pos, meshScale, 0, 0, sd, S3D._modelMat);
        } else if (sp.kind === 14) {
          // Разбитый остов крейсера: фиксированный драматичный крен + сверхмедленный космический дрейф вокруг своей оси
          const tiltX = 0.16 + ((sp.seed || 7) % 7) * 0.025;
          const tiltZ = -0.10 + ((sp.seed || 11) % 5) * 0.04;
          meshScale = it.r * 1.52 * (1 + hi * 0.08);
          buildAxialModelMatrix(it.pos, meshScale, tiltX, tiltZ, S3D.time * 0.022 + sd, S3D._modelMat);
        } else {
          // Станции, крепости, верфи, цитадели, буи: строго вертикальная ось (0 прецессии) + величественное медленное вращение
          meshScale = it.r * (it.isMoon ? 1.38 : 1.52) * (1 + hi * 0.08);
          buildAxialModelMatrix(it.pos, meshScale, 0, 0, S3D.time * 0.032 + sd, S3D._modelMat);
        }
      } else if (sp.kind === 13) {
        // Процедурная арка врат с биллбордной мембраной: спокойная ориентация без маятникового виляния
        const rx = -Math.min(0.45, S3D.cam.pitch * 0.34);
        const ry = S3D.cam.yaw;
        meshScale = it.r * 1.54 * (1 + hi * 0.08);
        buildModelMatrix(it.pos, meshScale, rx, ry, 0, S3D._modelMat);
      } else if (sp.kind === 14) {
        const tiltX = 0.18 + ((sp.seed || 7) % 7) * 0.025;
        const tiltZ = -0.10 + ((sp.seed || 11) % 5) * 0.04;
        meshScale = it.r * 1.48 * (1 + hi * 0.08);
        buildAxialModelMatrix(it.pos, meshScale, tiltX, tiltZ, S3D.time * 0.022 + sd, S3D._modelMat);
      } else if (sp.kind === 15) {
        // Хроно-тессеракт: загадочное неторопливое вращение вместо центрифуги
        const rx = S3D.time * 0.09 + 0.35;
        const ry = S3D.time * 0.13 + sd;
        const rz = S3D.time * 0.05;
        meshScale = it.r * 1.40 * (1 + hi * 0.08);
        buildModelMatrix(it.pos, meshScale, rx, ry, rz, S3D._modelMat);
      } else if (sp.kind === 16) {
        meshScale = it.r * 1.38 * (1 + hi * 0.08);
        buildAxialModelMatrix(it.pos, meshScale, 0.18, 0.08, S3D.time * 0.025 + sd, S3D._modelMat);
      } else {
        meshScale = it.r * 1.48 * (1 + hi * 0.08);
        buildAxialModelMatrix(it.pos, meshScale, 0, 0, S3D.time * 0.032 + sd, S3D._modelMat);
      }
      if (S3D.glb.isReady(glbUrl)) {
        if (!glbBatched) {
          S3D.glb.beginBatch(S3D.cam.viewProj, S3D.cam.eye, shaderTime);
          glbBatched = true;
          bodyProgBound = false;
        }
        S3D.glb.draw(glbUrl, S3D.cam.viewProj, S3D._modelMat, {
          camEye: S3D.cam.eye,
          lightDir: lWorld,
          starCol: mainStarCol,
          atmoCol: sp.atmo,
          highlight: hi,
          time: shaderTime
        });
        if (customHeroUrl && glbUrl === customLodUrl && !S3D.glb.isReady(customHeroUrl) && !S3D.glb.isFailed?.(customHeroUrl)) {
          S3D.glb.ensureLoaded(customHeroUrl, { priority: false });
        }
      } else {
        const nextUrl = (customLodUrl && !S3D.glb.isFailed?.(customLodUrl)) ? customLodUrl : glbUrl;
        S3D.glb.ensureLoaded(nextUrl, { priority: Boolean(customLodUrl && nextUrl === customLodUrl) });
      }
    }
  }

  const gpuShipIds = new Set();
  const shipList = Array.isArray(ships3D) ? ships3D : [];
  if (S3D.glb && shipList.length) {
    const shipSelId = D?.sel?.kind === "ship" ? D.sel.id : "";
    for (let idx = 0; idx < shipList.length; idx++) {
      const sh = shipList[idx];
      if (!sh.glbUrl || !S3D.glb.isReady(sh.glbUrl)) continue;
      let lx = mainStarPos[0] - sh.shipWorld[0];
      let ly = mainStarPos[1] - sh.shipWorld[1];
      let lz = mainStarPos[2] - sh.shipWorld[2];
      const ll = Math.hypot(lx, ly + 0.35, lz) || 1;
      lWorld[0] = lx / ll; lWorld[1] = (ly + 0.35) / ll; lWorld[2] = lz / ll;
      const shipRadius = 12.5 * (sh.f.rel === "player" ? 1.24 : 1.05);
      const shipPitch = Number.isFinite(sh.pitch) ? sh.pitch : 0;
      const shipRoll = Number.isFinite(sh.roll) ? sh.roll : (Number.isFinite(sh.bank) ? sh.bank : 0);
      buildShipModelMatrix(sh.shipWorld, shipRadius, sh.yaw, shipPitch, shipRoll, S3D._modelMat);
      if (!glbBatched) {
        S3D.glb.beginBatch(S3D.cam.viewProj, S3D.cam.eye, shaderTime);
        glbBatched = true;
        bodyProgBound = false;
      }
      const drewShip = S3D.glb.draw(sh.glbUrl, S3D.cam.viewProj, S3D._modelMat, {
        camEye: S3D.cam.eye,
        lightDir: lWorld,
        starCol: mainStarCol,
        atmoCol: sh.colRgb,
        highlight: shipSelId === sh.f.id ? 0.65 : 0.14,
        time: shaderTime,
        linearOutput: false
      });
      if (drewShip) gpuShipIds.add(sh.f.id);
    }
  }

  endGlbBatch();
  gl.bindVertexArray(null);
  return gpuShipIds;
}
