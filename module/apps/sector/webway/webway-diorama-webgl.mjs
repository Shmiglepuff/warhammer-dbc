// module/apps/sector/webway/webway-diorama-webgl.mjs
// Фасад 60 FPS WebGL2-рендерера Уровня 2: каноничный 6-ярусный Комморраг (34 локации, 36 связей, 26 архетипов)
// и тематические 3D-диорамы любых узлов Паутины.
// Включает все 5 кастомных GLSL-шейдеров, 110 летящих рейдеров, 520 пылинок, 5 молний Великой Дисъюнкции,
// двухпроходный GPU Bloom и 2D-оверлей меток.

import { COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS } from "./webway-diorama-data.mjs";
import {
  DIORAMA_VERT_STRIDE, hexToRgb,
  buildArchetypeGeometry, buildKhaidesRiverMesh, buildDioramaLinkMesh
} from "./webway-diorama-meshes.mjs";
import { GlbMeshRenderer } from "../glb-mesh-gl.mjs";
import {
  mulMat4, composeNodeMat4, composeSpinMat4, DioramaCamera
} from "./diorama/diorama-camera.mjs";
import {
  FULLSCREEN_VS, SKY_FS, ARCH_VS, ARCH_FS, FX_VS, FX_FS,
  PARTICLE_VS, PARTICLE_FS, BOLT_VS, BOLT_FS,
  BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, BLOOM_COMP_FS,
  compileProg, buildUnitSphereUv, buildUnitQuadUv
} from "./diorama/diorama-shaders.mjs";
import { renderDioramaOverlay2D, hitTestDiorama } from "./diorama/diorama-overlay2d.mjs";

export { DioramaCamera, renderDioramaOverlay2D, hitTestDiorama };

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
    this._onLost = (ev) => {
      ev.preventDefault();
      this._resetGpuState();
      this.ok = false;
    };
    this._onRestored = () => {
      if (this.disposed) return;
      this._init();
      if (this.ok && this.data) this.loadDiorama(this.data);
    };
    this.canvas.addEventListener("webglcontextlost", this._onLost, false);
    this.canvas.addEventListener("webglcontextrestored", this._onRestored, false);
    this._init();
  }

  _resetGpuState() {
    this.glb?.markContextLost?.();
    this.glb = null;
    this.gl = null;
    this._bloomOk = false;
    this._bloomW = 0;
    this._bloomH = 0;
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._gpuMeshes = [];
    this._nodeEntries = [];
    this._linkEntries = [];
  }

  _init() {
    this._resetGpuState();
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

      // Динамический буфер частиц (520 пылинок + 110 рейдеров + импульсы на мостах)
      this._ptVao = gl.createVertexArray();
      this._ptVbo = gl.createBuffer();
      gl.bindVertexArray(this._ptVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._ptVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this._ptBuf.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 7 * 4, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 7 * 4, 24);

      // Буфер молний Великой Дисъюнкции
      this._boltVao = gl.createVertexArray();
      this._boltVbo = gl.createBuffer();
      gl.bindVertexArray(this._boltVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._boltVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this._boltCoords.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 3 * 4, 0);
      gl.bindVertexArray(null);

      // Предзагрузка статического окружения (река Кхайдес + пыль + рейдеры) и 2K PBR GLB-рендерера
      this._horizonGpu = null;
      this._riverGpu   = this._uploadArchMesh(buildKhaidesRiverMesh(), false);
      this._initAmbientParticles();
      this.glb = new GlbMeshRenderer(gl);
      this.glb.maxTexSize = 2048;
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

    // ── 2. Архитектура: река Кхайдес, локации и связи ──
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
    if (this.data.hasRiver && this._riverGpu) {
      gl.bindVertexArray(this._riverGpu.vao);
      gl.drawElements(gl.TRIANGLES, this._riverGpu.count, gl.UNSIGNED_INT, 0);
    }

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

    // 2a. 2K PBR GLB монументы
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

    // 2b. Все видимые процедурные узлы (только для архетипов без GLB)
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

    // ── 3. Все 5 кастомных шейдерных спецэффектов + кольца фракций и выделения ──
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

    // ── 4. 520 пылинок + 110 летящих рейдеров + бегущие импульсы ──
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
