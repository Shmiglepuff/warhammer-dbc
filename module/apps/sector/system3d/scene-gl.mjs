// module/apps/sector/system3d/scene-gl.mjs
// WebGL2-контекст, буферы поясов/звёзд, webglcontextlost/restored и 3D-проходы (фон, пояса, биллборды, GLB).

import { CX, CY, hashStr, rng } from "../system-look.mjs";
import { D } from "../state-storage.mjs";
import {
  SYSTEM_ZONE_KIND_INDEX, SYSTEM_ZONE_SHAPE_INDEX, resolveZoneColors
} from "../../../constants/system-zones.mjs";
import { buildModelMatrix, buildAxialModelMatrix, buildShipModelMatrix } from "../glb-mesh-gl.mjs";
import { normalizeRiftPath, sampleRiftSpline } from "../../../constants/star-system-extended.mjs";
import { createSystem3DPrograms } from "./shaders.mjs";
import { setPlanetArtUniforms } from "../webgl/planet-art-shaders.mjs";
import { createPlanetLightMap, bindPlanetLightMap, NEUTRAL_SURFACE, PLANET_LIGHT_UNIT } from "../webgl/planet-lights.mjs";
import { createNoise2DTexture, createNoise3DTexture } from "../webgl/noise-textures-gl.mjs";
import { buildRiftRibbonGeometry } from "./rift-ribbon.mjs";
import { resolveGlbModelUrl } from "./specs.mjs";

const _projTmp = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _zoneColorCache = new WeakMap();

function getCachedZoneColors(z) {
  if (!z || typeof z !== "object") return resolveZoneColors(z);
  const sig = `${z.kind || ""}|${z.color || ""}`;
  let entry = _zoneColorCache.get(z);
  if (!entry || entry.sig !== sig) {
    entry = { sig, cols: resolveZoneColors(z) };
    _zoneColorCache.set(z, entry);
  }
  return entry.cols;
}

function riftPathFastSig(path, width, seed) {
  const n = Array.isArray(path) ? path.length : 0;
  if (!n) return `${width}:${seed}:0`;
  const p0 = path[0], pm = path[n >> 1], pn = path[n - 1];
  return `${width}:${seed}:${n}:${Math.round(p0[0])},${Math.round(p0[1])}:${Math.round(pm[0])},${Math.round(pm[1])}:${Math.round(pn[0])},${Math.round(pn[1])}`;
}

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
  // Взаимодействующая тесная двойная звезда: искры плазменного моста Роша (вдоль S-дуги A->B!) и шторма (vKind = 3.0)
  const binMode = String(layout?.actor?.system?.binaryInteraction || "none");
  if ((layout?.groups?.[0]?.stars?.length || 0) >= 2 && binMode !== "none") {
    const rBin = rng(hashStr(layout.actorId || "bin") + 733);
    const nPl = binMode === "contactStorm" ? 180 : 120;
    for (let i = 0; i < nPl; i++) {
      const phase = rBin();
      const laneOff = (rBin() - 0.5) * 2.0; // [-1..+1] отклонение по ширине потока / фаза вихря
      const yH = (rBin() + rBin() - 1) * (binMode === "contactStorm" ? 20 : 11);
      const sz = 1.15 + rBin() * 1.85;
      const spd = 0.08 + rBin() * 0.14;
      const spread = 0.45 + rBin() * 1.25;
      pts.push(phase, laneOff, yH, -(200.0 + sz), spd, spread, rBin());
    }
  }
  // Внутрисистемные варп-разломы (vKind = 4.0: сиренево-багровые искры Имматериума!) и поля битвы (мелкие обломки)
  for (const st of (layout.statics || [])) {
    const bt = st?.b?.system?.bodyType;
    if (bt === "warpRift") {
      const rr = rng(hashStr(st.b.id) + 511);
      const tier = Math.max(1, Math.min(3, Math.round(Number(st.b.system.riftTier) || 2)));
      const rPath = normalizeRiftPath(st.b.system.riftPath);
      const rWidth = Math.max(22, Math.min(160, Math.round(Number(st.b.system.riftWidth) || 56)));
      if (rPath.length >= 2) {
        const sp = sampleRiftSpline(rPath, 36);
        const totalArc = sp[sp.length - 1]?.totalArc || 120;
        const nSp = Math.max(64, Math.min(180, Math.round(totalArc * 0.24 + tier * 24)));
        for (let i = 0; i < nSp; i++) {
          const samplePt = sp[Math.min(sp.length - 1, Math.floor(rr() * sp.length))];
          const phase01 = rr();
          const orbitR = 6 + rr() * (rWidth * 0.72);
          const yH = (rr() + rr() - 1) * (10 + rWidth * 0.28);
          const spd = (0.14 + rr() * 0.24) * (i % 2 === 0 ? 1 : -1);
          pts.push(phase01, orbitR, yH, -(300.0 + 0.95 + rr() * 1.65), spd, samplePt.x, samplePt.z);
        }
      } else {
        const rx = st.x - CX, rz = st.y - CY;
        const nSp = 48 + tier * 20;
        for (let i = 0; i < nSp; i++) {
          const phase01 = rr();
          const orbitR = 12 + rr() * (36 + tier * 15);
          const yH = (rr() + rr() - 1) * (10 + tier * 5);
          const spd = (0.14 + rr() * 0.28) * (i % 2 === 0 ? 1 : -1);
          pts.push(phase01, orbitR, yH, -(300.0 + 0.95 + rr() * 1.55), spd, rx, rz);
        }
      }
    } else if (bt === "shipGraveyard") {
      const rr = rng(hashStr(st.b.id) + 811);
      const gx = st.x - CX, gz = st.y - CY;
      const spread = Math.max(24, Math.min(240, Number(st.b.system?.graveyard?.spread) || 72));
      for (let i = 0; i < 56; i++) {
        const rOff = 10 + Math.pow(rr(), 0.72) * (spread * 1.12);
        const a0 = rr() * Math.PI * 2;
        const yH = (rr() + rr() - 1) * Math.min(22, spread * 0.22);
        const spd = 0.006 + rr() * 0.014;
        pts.push(rOff, a0, yH, -(0.65 + rr() * 1.2), spd, gx, gz);
      }
    }
  }
  return { arr: new Float32Array(pts), count: pts.length / 7 };
}

export function syncBeltBuffer(S3D, lay) {
  if (!S3D.gl || !S3D.beltVbo || !lay) return;
  const st0 = lay?.groups?.[0]?.stars?.[0]?.system || {};
  const sc0 = st0.starClass || "";
  const binMode = String(lay?.actor?.system?.binaryInteraction || "none");
  const nStars0 = lay?.groups?.[0]?.stars?.length || 0;
  const statSig = (lay.statics || [])
    .filter(st => st?.b?.system?.bodyType === "warpRift" || st?.b?.system?.bodyType === "shipGraveyard")
    .map(st => `${st.b.id}:${st.b.system.bodyType}:${st.b.system.riftTier || 0}:${st.b.system.riftWidth || 56}:${JSON.stringify(st.b.system.riftPath || [])}:${st.b.system?.graveyard?.spread || 0}:${Math.round(st.x)},${Math.round(st.y)}`)
    .join(";");
  const nextBeltSig = `${lay.actorId}:${nStars0}:${binMode}:${sc0}:${st0.starSize || 0}:${(lay.belts || []).map(b => `${b.b.id}:${Math.round(b.r)}`).join(",")}:${statSig}:${Math.round(lay.ext || 0)}`;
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
  S3D.binaryStreamProg = progs.binaryStreamProg;
  S3D.riftRibbonProg = progs.riftRibbonProg;
  S3D.bodyProg = progs.bodyProg;
  S3D.bodyFxProg = progs.bodyFxProg;
  S3D.noise2DTex = createNoise2DTexture(gl);
  S3D.noise3DTex = createNoise3DTexture(gl);
  S3D.planetLightMap = createPlanetLightMap(gl);
  S3D._riftMeshes = new Map();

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
      if (S3D.binaryStreamProg?.prog) gl.deleteProgram(S3D.binaryStreamProg.prog);
      if (S3D.riftRibbonProg?.prog) gl.deleteProgram(S3D.riftRibbonProg.prog);
      if (S3D.bodyProg?.prog) gl.deleteProgram(S3D.bodyProg.prog);
      if (S3D.bodyFxProg?.prog) gl.deleteProgram(S3D.bodyFxProg.prog);
      if (S3D.noise2DTex) gl.deleteTexture(S3D.noise2DTex);
      if (S3D.noise3DTex) gl.deleteTexture(S3D.noise3DTex);
      if (S3D.planetLightMap) gl.deleteTexture(S3D.planetLightMap);
      if (S3D._riftMeshes) {
        for (const rm of S3D._riftMeshes.values()) {
          if (rm.vao) gl.deleteVertexArray(rm.vao);
          if (rm.vbo) gl.deleteBuffer(rm.vbo);
        }
        S3D._riftMeshes.clear();
      }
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
  S3D.binaryStreamProg = null;
  S3D.riftRibbonProg = null;
  S3D.bodyProg = null;
  S3D.bodyFxProg = null;
  S3D.noise2DTex = null;
  S3D.noise3DTex = null;
  S3D.planetLightMap = null;
  S3D._riftMeshes = null;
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
  pw, ph, vw, vh, dpr, lay, vis, mood, bodies3D, mainStarPos, mainStarCol, mainStarRad = 75,
  hasStar = true, binaryPair = null, activeBodyId, ships3D = []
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

  // Привязываем аппаратные 2D/3D шумовые текстуры в слоты 7 и 5, оставляя 0..4 материалам GLB и 6 огням планет
  if (S3D.noise2DTex) {
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, S3D.noise2DTex);
  }
  if (S3D.noise3DTex) {
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_3D, S3D.noise3DTex);
  }

  // 1a. Космический фон в настроении системы + зодиакальная пыль + корона звезды
  const ps = S3D.skyProg;
  gl.useProgram(ps.prog);
  if (ps.u.uNoise2D !== null && ps.u.uNoise2D !== undefined) gl.uniform1i(ps.u.uNoise2D, 7);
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
  if (ps.u.uHasStar !== null && ps.u.uHasStar !== undefined) gl.uniform1f(ps.u.uHasStar, hasStar ? 1.0 : 0.0);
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
    gl.uniform3fv(pb.u.uStarPos, (binaryPair && binaryPair.mode !== "none" && binaryPair.mid) ? binaryPair.mid : mainStarPos);
    gl.uniform1f(pb.u.uStarIsBH, mood.isBH);
    if (pb.u.uStarScale !== null && pb.u.uStarScale !== undefined) gl.uniform1f(pb.u.uStarScale, starScale);
    if (pb.u.uStarCol !== null && pb.u.uStarCol !== undefined) gl.uniform3fv(pb.u.uStarCol, mainStarCol);
    if (pb.u.uBinMode !== null && pb.u.uBinMode !== undefined) {
      const bmVal = (binaryPair && binaryPair.mode === "contactStorm") ? 2.0 : ((binaryPair && binaryPair.mode === "accretionStream") ? 1.0 : 0.0);
      gl.uniform1f(pb.u.uBinMode, bmVal);
      if (binaryPair?.starA && binaryPair?.starB) {
        gl.uniform3fv(pb.u.uBinA, binaryPair.starA.pos);
        gl.uniform3fv(pb.u.uBinB, binaryPair.starB.pos);
      } else {
        gl.uniform3f(pb.u.uBinA, 0, 0, 0);
        gl.uniform3f(pb.u.uBinB, 0, 0, 0);
      }
    }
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
    if (pz.u.uNoise2D !== null && pz.u.uNoise2D !== undefined) gl.uniform1i(pz.u.uNoise2D, 7);
    gl.bindVertexArray(S3D.quadVao);
    gl.uniformMatrix4fv(pz.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform1f(pz.u.uTime, shaderTime);
    gl.uniform2f(pz.u.uStarXZ, mainStarPos[0], mainStarPos[2]);
    const DEG = Math.PI / 180;
    for (let zi = 0; zi < sysZones.length; zi++) {
      const z = sysZones[zi];
      const cols = getCachedZoneColors(z);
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

  // 1b-binary. Аккреционный поток плазмы Роша и центральный вихрь-шторм тесной двойной звезды (один чистый альфа-проход без белого пересвета!)
  if (S3D.binaryStreamProg && binaryPair && binaryPair.mode && binaryPair.mode !== "none") {
    const pbin = S3D.binaryStreamProg;
    const sa = binaryPair.starA, sb = binaryPair.starB;
    const midX = (sa.pos[0] + sb.pos[0]) * 0.5;
    const midZ = (sa.pos[2] + sb.pos[2]) * 0.5;
    const sep = Math.max(48, Math.hypot(sb.pos[0] - sa.pos[0], sb.pos[2] - sa.pos[2]));
    const halfExt = Math.max(sep * 1.90, (sa.r + sb.r) * 1.95);
    const modeVal = binaryPair.mode === "contactStorm" ? 2.0 : 1.0;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pbin.prog);
    if (pbin.u.uNoise2D !== null && pbin.u.uNoise2D !== undefined) gl.uniform1i(pbin.u.uNoise2D, 7);
    gl.bindVertexArray(S3D.quadVao);
    gl.uniformMatrix4fv(pbin.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform2f(pbin.u.uMidXZ, midX, midZ);
    gl.uniform1f(pbin.u.uHalfExtent, halfExt);
    gl.uniform2f(pbin.u.uStarAXZ, sa.pos[0], sa.pos[2]);
    gl.uniform2f(pbin.u.uStarBXZ, sb.pos[0], sb.pos[2]);
    gl.uniform1f(pbin.u.uRadA, sa.r);
    gl.uniform1f(pbin.u.uRadB, sb.r);
    gl.uniform3fv(pbin.u.uColA, sa.col);
    gl.uniform3fv(pbin.u.uColB, sb.col);
    gl.uniform1f(pbin.u.uTime, shaderTime);
    gl.uniform1f(pbin.u.uMode, modeVal);
    gl.uniform1f(pbin.u.uYOff, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // 1b-rifts. Нарисованные кистью 3D Варп-разломы вблизи (объёмная прореха пространства с вертикальными завесами и параллакс-бездной!)
  if (S3D.riftRibbonProg && S3D._riftMeshes) {
    const drawnRifts = bodies3D.filter(it => it.isWarpRift && it.hasRiftPath && !it.isMasked);
    const activeIds = new Set();
    if (drawnRifts.length) {
      const prf = S3D.riftRibbonProg;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prf.prog);
      if (prf.u.uNoise2D !== null && prf.u.uNoise2D !== undefined) gl.uniform1i(prf.u.uNoise2D, 7);
      gl.uniformMatrix4fv(prf.u.uViewProj, false, S3D.cam.viewProj);
      gl.uniform3fv(prf.u.uCamEye, S3D.cam.eye);
      gl.uniform1f(prf.u.uTime, shaderTime);
      for (let ri = 0; ri < drawnRifts.length; ri++) {
        const it = drawnRifts[ri];
        activeIds.add(it.id);
        const rSig = riftPathFastSig(it.riftPath, it.riftWidth, it.spec?.seed || 17);
        let mesh = S3D._riftMeshes.get(it.id);
        if (!mesh || mesh.pathRef !== it.riftPath || mesh.sig !== rSig) {
          if (mesh) {
            if (mesh.vao) gl.deleteVertexArray(mesh.vao);
            if (mesh.vbo) gl.deleteBuffer(mesh.vbo);
          }
          const built = buildRiftRibbonGeometry(it.riftPath, it.riftWidth, it.spec?.seed || 17);
          const vao = gl.createVertexArray();
          const vbo = gl.createBuffer();
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
          gl.bufferData(gl.ARRAY_BUFFER, built.arr, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
          gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
          gl.bindVertexArray(null);
          mesh = { sig: rSig, pathRef: it.riftPath, vao, vbo, count: built.vertexCount, totalArc: built.totalArc };
          S3D._riftMeshes.set(it.id, mesh);
        }
        if (mesh.count <= 0) continue;
        const pal = it.riftPalette || it.spec?.riftPalette;
        const hi = (activeBodyId === it.id) ? 1.0 : (S3D.hoverId === it.id ? 0.6 : 0.0);
        gl.bindVertexArray(mesh.vao);
        gl.uniform1f(prf.u.uSeed, it.spec?.seed || 17);
        gl.uniform1f(prf.u.uArcLen, Math.max(40, mesh.totalArc || 140));
        gl.uniform1f(prf.u.uTier, it.riftTier || 2);
        gl.uniform1f(prf.u.uHighlight, hi);
        gl.uniform3fv(prf.u.uAbyssCol, pal?.abyssRgb || [0.04, 0.01, 0.09]);
        gl.uniform3fv(prf.u.uEdgeCol, pal?.edgeRgb || [0.92, 0.16, 0.50]);
        gl.uniform3fv(prf.u.uCoreCol, pal?.coreRgb || [1.00, 0.72, 0.90]);
        gl.uniform3fv(prf.u.uBoltCol, pal?.boltRgb || [1.00, 0.86, 0.96]);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
      gl.bindVertexArray(null);
    }
    for (const [mid, rm] of S3D._riftMeshes.entries()) {
      if (!activeIds.has(mid)) {
        if (rm.vao) gl.deleteVertexArray(rm.vao);
        if (rm.vbo) gl.deleteBuffer(rm.vbo);
        S3D._riftMeshes.delete(mid);
      }
    }
  }

  // 1c. 3D-сферы и реальные 3D .glb модели от дальних к ближним
  const draw3D = [];
  for (let i = 0; i < bodies3D.length; i++) {
    const it = bodies3D[i];
    if (!it.spec || (!it.isStar && !it.is3D)) continue;
    const pr = S3D.cam.projectWorld(it.pos[0], it.pos[1], it.pos[2], _projTmp);
    if (!pr.visible || pr.depth <= 10) continue;
    draw3D.push({ it, depth: pr.depth, diameter: it.r * pr.scale * 3 });
  }
  draw3D.sort((a, b) => b.depth - a.depth);

  let activeBodyProg = null;
  let glbBatched = false;
  const endGlbBatch = () => {
    if (glbBatched && S3D.glb) {
      S3D.glb.endBatch();
      glbBatched = false;
    }
  };
  const bindBodyProg = (isFx = false) => {
    endGlbBatch();
    const target = (isFx && S3D.bodyFxProg) ? S3D.bodyFxProg : S3D.bodyProg;
    if (activeBodyProg === target) return target;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(target.prog);
    if (target.u.uNoise3D !== null && target.u.uNoise3D !== undefined) gl.uniform1i(target.u.uNoise3D, 5);
    if (target.u.uCityMap != null) {
      bindPlanetLightMap(gl, S3D.planetLightMap);
      gl.uniform1i(target.u.uCityMap, PLANET_LIGHT_UNIT);
    }
    gl.bindVertexArray(S3D.quadVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(target.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform3fv(target.u.uCamRight, S3D.cam.right);
    gl.uniform3fv(target.u.uCamUp, S3D.cam.up);
    gl.uniform1f(target.u.uTime, shaderTime);
    if (target.u.uStarCol !== null && target.u.uStarCol !== undefined) gl.uniform3fv(target.u.uStarCol, mainStarCol);
    activeBodyProg = target;
    return target;
  };

  const cR = S3D.cam.right, cU = S3D.cam.up, cF = S3D.cam.forward;
  const lWorld = [0.58, 0.56, 0.58];
  const lLocal = [0.65, 0.45, 0.60];

  const gpuShipIds = new Set();
  try {
  for (let i = 0; i < draw3D.length; i++) {
    const it = draw3D[i].it, sp = it.spec;
    const hi = (activeBodyId === it.id) ? 1.0 : (S3D.hoverId === it.id ? 0.6 : 0.0);
    const customHeroUrl = (!it.isStar && !it.isMasked && sp.customGlbUrl) ? sp.customGlbUrl : null;
    const customLodUrl = (!it.isStar && !it.isMasked && sp.customGlbLodUrl) ? sp.customGlbLodUrl : null;
    // CSS pixels, with hysteresis so camera easing near a boundary cannot flicker.
    const lodFailed = customLodUrl && S3D.glb?.isFailed?.(customLodUrl);
    const detailed = customHeroUrl && (hi > 0 || !customLodUrl || lodFailed ||
      draw3D[i].diameter >= (S3D.detailBodies?.has(it.id) ? 92 : 128));
    if (detailed) S3D.detailBodies?.add(it.id);
    else S3D.detailBodies?.delete(it.id);
    const heroReady = customHeroUrl && S3D.glb?.isReady(customHeroUrl);
    const lodReady = customLodUrl && S3D.glb?.isReady(customLodUrl);
    const activeCustomUrl = heroReady && (detailed || !lodReady)
      ? customHeroUrl : lodReady ? customLodUrl : null;
    const customUrl = customHeroUrl || customLodUrl;
    const glbUrl = (!it.isStar && !it.isMasked && S3D.glb)
      ? (activeCustomUrl || (!lodFailed && customLodUrl) || customHeroUrl || resolveGlbModelUrl(sp.kind, sp.variantIdx))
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

    // Массовое Поле битвы / Кладбище флотов: мягкая боевая дымка (uKind=18) + один батч-проход по 3–80 фракционным 3D PBR-остовам!
    if (it.isGraveyard && !it.isMasked && S3D.glb && Array.isArray(it.graveyardInstances) && it.graveyardInstances.length) {
      const pbd = bindBodyProg(true);
      gl.uniform3fv(pbd.u.uCenter, it.pos);
      gl.uniform1f(pbd.u.uWorldRadius, Math.max(36, it.r * 1.18));
      gl.uniform1f(pbd.u.uQuadScale, 1.65);
      gl.uniform1i(pbd.u.uKind, 18);
      if (pbd.u.uVariant) gl.uniform1i(pbd.u.uVariant, 0);
      if (pbd.u.uHasRing) gl.uniform1i(pbd.u.uHasRing, 0);
      if (pbd.u.uShattered) gl.uniform1i(pbd.u.uShattered, 0);
      if (pbd.u.uIsPulsar) gl.uniform1i(pbd.u.uIsPulsar, 0);
      if (pbd.u.uIsPlanetoid) gl.uniform1i(pbd.u.uIsPlanetoid, 0);
      if (pbd.u.uWriteDepth) gl.uniform1f(pbd.u.uWriteDepth, 0.0);
      gl.uniform1f(pbd.u.uSeed, sp.seed);
      gl.uniform1f(pbd.u.uHighlight, hi);
      if (pbd.u.uColA) gl.uniform3fv(pbd.u.uColA, sp.colA);
      if (pbd.u.uColB) gl.uniform3fv(pbd.u.uColB, sp.colB);
      gl.uniform3fv(pbd.u.uAtmoCol, sp.atmo);
      if (pbd.u.uLightDir) gl.uniform3fv(pbd.u.uLightDir, lLocal);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      for (let wi = 0; wi < it.graveyardInstances.length; wi++) {
        const inst = it.graveyardInstances[wi];
        if (!inst.glbUrl) continue;
        if (S3D.glb.isReady(inst.glbUrl)) {
          if (!glbBatched) {
            S3D.glb.beginBatch(S3D.cam.viewProj, S3D.cam.eye, shaderTime);
            glbBatched = true;
            activeBodyProg = null;
          }
          const wScale = 13.8 * inst.scale * (1 + hi * 0.08);
          buildModelMatrix(
            inst.pos,
            wScale,
            inst.rot[0],
            inst.rot[1] + shaderTime * inst.spinRate,
            inst.rot[2],
            S3D._modelMat
          );
          S3D.glb.draw(inst.glbUrl, S3D.cam.viewProj, S3D._modelMat, {
            camEye: S3D.cam.eye,
            lightDir: lWorld,
            starCol: mainStarCol,
            atmoCol: sp.atmo,
            highlight: hi,
            time: shaderTime
          });
        } else {
          S3D.glb.ensureLoaded(inst.glbUrl, { priority: true });
        }
      }
      continue;
    }

    if (it.isWarpRift && it.hasRiftPath && !it.isMasked) {
      // Нарисованный 3D Варп-разлом уже отрендерен объёмной лентой riftRibbonProg — компактный биллборд не нужен!
      continue;
    }

    const customReady = Boolean(activeCustomUrl);
    const needBillboard = sp.kind === 17 || (!customReady && (!glbUrl || sp.kind === 13 || sp.kind === 15 || sp.kind === 16 || sp.kind === 12 || hi > 0.1 || !S3D.glb.isReady(glbUrl)));
    const shardsUrl = (!it.isMasked && sp.shattered && !glbUrl && S3D.glb && sp.shatteredShardsUrl) ? sp.shatteredShardsUrl : null;
    const drawShatteredShards = Boolean(shardsUrl && S3D.glb.isReady(shardsUrl));
    if (shardsUrl && !drawShatteredShards) S3D.glb.ensureLoaded(shardsUrl, { priority: true });

    if (needBillboard) {
      const bbKind = it.isMasked ? 12 : sp.kind;
      const pbd = bindBodyProg(bbKind >= 11);
      const bbRing = it.isMasked ? 0 : (sp.ring ? 1 : 0);
      const bbShattered = it.isMasked ? 0 : (sp.shattered ? 1 : 0);
      const bbPulsar = it.isMasked ? 0 : (it.isPulsar ? 1 : 0);
      const bbPlanetoid = it.isMasked ? 0 : (it.isPlanetoid || sp.isPlanetoid ? 1 : 0);
      const bbColA = it.isMasked ? [0.52, 0.78, 0.96] : sp.colA;
      const bbColB = it.isMasked ? [0.18, 0.34, 0.52] : sp.colB;
      const bbAtmo = it.isMasked ? [0.46, 0.74, 0.96] : sp.atmo;
      const quadScale = bbKind === 11 ? 3.10
        : (bbKind === 10 || bbPulsar) ? 2.85
        : bbRing ? 2.55
        : bbKind === 17 ? 2.30
        : bbShattered ? 1.56
        : (bbKind === 13 ? 1.48 : 1.50);
      const bbRad = (bbKind === 13 && glbUrl) ? it.r * 1.04 * (1 + hi * 0.08) : it.r * (1 + hi * 0.08);
      if (drawShatteredShards) {
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.ALWAYS);
      }
      gl.uniform3fv(pbd.u.uCenter, it.pos);
      gl.uniform1f(pbd.u.uWorldRadius, bbRad);
      gl.uniform1f(pbd.u.uQuadScale, quadScale);
      gl.uniform1i(pbd.u.uKind, bbKind);
      setPlanetArtUniforms(gl, pbd.u, it.isMasked ? null : sp);
      if (pbd.u.uSurface != null) gl.uniform4fv(pbd.u.uSurface, it.isMasked ? NEUTRAL_SURFACE : (sp.surface || NEUTRAL_SURFACE));
      if (pbd.u.uVariant) gl.uniform1i(pbd.u.uVariant, it.isMasked ? 0 : (Number(sp.variantIdx) || 0));
      if (pbd.u.uHasRing) gl.uniform1i(pbd.u.uHasRing, bbRing);
      if (pbd.u.uShattered) gl.uniform1i(pbd.u.uShattered, bbShattered);
      if (pbd.u.uIsPulsar) gl.uniform1i(pbd.u.uIsPulsar, bbPulsar);
      if (pbd.u.uIsPlanetoid) gl.uniform1i(pbd.u.uIsPlanetoid, bbPlanetoid);
      if (pbd.u.uWriteDepth) gl.uniform1f(pbd.u.uWriteDepth, drawShatteredShards ? 1.0 : 0.0);
      gl.uniform1f(pbd.u.uSeed, sp.seed);
      gl.uniform1f(pbd.u.uHighlight, hi);
      if (pbd.u.uColA) gl.uniform3fv(pbd.u.uColA, bbColA);
      if (pbd.u.uColB) gl.uniform3fv(pbd.u.uColB, bbColB);
      gl.uniform3fv(pbd.u.uAtmoCol, bbAtmo);
      if (pbd.u.uLightDir) gl.uniform3fv(pbd.u.uLightDir, lLocal);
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
      if (drawShatteredShards) {
        // Реальные 3D-осколки континентальной коры с идеальной аппаратной окклюзией перед/за расколотой планетой!
        const sdSh = (sp.seed || 17) * 0.017;
        const shScale = it.r * 1.82 * (1 + hi * 0.08);
        buildAxialModelMatrix(it.pos, shScale, 0.12, -0.08, shaderTime * 0.045 + sdSh, S3D._modelMat);
        S3D.glb.draw(shardsUrl, S3D.cam.viewProj, S3D._modelMat, {
          camEye: S3D.cam.eye,
          lightDir: lWorld,
          starCol: mainStarCol,
          atmoCol: [0.98, 0.34, 0.10],
          highlight: hi,
          time: shaderTime
        });
        activeBodyProg = null;
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
      }
    }

    if (glbUrl) {
      const sd = (sp.seed || 17) * 0.017;
      let meshScale = it.r * 1.48 * (1 + hi * 0.08);
      if (customUrl) {
        if (sp.kind === 17) {
          // Внутрисистемный Варп-разлом: 3D-разрыв Паутины медленно вращается внутри щели
          meshScale = it.r * 1.44 * (1 + hi * 0.08);
          buildAxialModelMatrix(it.pos, meshScale, 0.24, -0.14, S3D.time * 0.10 + sd, S3D._modelMat);
        } else if (sp.kind === 13) {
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
        // Арка врат жёстко синхронизирована с мировой плоскостью мембраны (без слежения за камерой)
        meshScale = it.r * 1.54 * (1 + hi * 0.08);
        buildAxialModelMatrix(it.pos, meshScale, 0, 0, sd, S3D._modelMat);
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
          activeBodyProg = null;
        }
        S3D.glb.draw(glbUrl, S3D.cam.viewProj, S3D._modelMat, {
          camEye: S3D.cam.eye,
          lightDir: lWorld,
          starCol: mainStarCol,
          atmoCol: sp.atmo,
          highlight: hi,
          time: shaderTime
        });
        if (detailed && glbUrl === customLodUrl && !S3D.glb.isReady(customHeroUrl) && !S3D.glb.isFailed?.(customHeroUrl)) {
          S3D.glb.ensureLoaded(customHeroUrl, { priority: hi > 0 });
        }
      } else {
        const nextUrl = (customLodUrl && !S3D.glb.isFailed?.(customLodUrl)) ? customLodUrl : glbUrl;
        S3D.glb.ensureLoaded(nextUrl, { priority: Boolean(customLodUrl && nextUrl === customLodUrl) });
      }
    }
  }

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
        activeBodyProg = null;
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
  } finally {
    endGlbBatch();
    gl.bindVertexArray(null);
  }
  return gpuShipIds;
}
