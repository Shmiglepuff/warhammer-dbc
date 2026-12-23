import { bindSolarField, solarTint, SOLAR_RESOLUTION } from "./diorama/commorragh-ilmaea.mjs";
// module/apps/sector/webway/webway-diorama-webgl.mjs
// Фасад 60 FPS WebGL2-рендерера Уровня 2: каноничный 6-ярусный Комморраг (34 локации, 36 связей, 26 архетипов)
// и тематические 3D-диорамы любых узлов Паутины.
// Включает все 5 кастомных GLSL-шейдеров, 110 летящих рейдеров, 520 пылинок, 5 молний Великой Дисъюнкции,
// двухпроходный GPU Bloom и 2D-оверлей меток.

import { COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS } from "./webway-diorama-data.mjs";
import { commorraghAsset } from "./diorama/commorragh-assets.mjs";
import { kitMesh } from "./workshop/catalog.mjs";
import { workshopMatrix } from "./workshop/viewport.mjs";
import { animateDistrict } from "./workshop/motion.mjs";
import { workshopFrameKey, unchangedWorkshopFrame } from "./diorama/workshop-frame.mjs";
import { OCCLUSION_VS, OCCLUSION_FS } from "./diorama/workshop-occlusion.mjs";
import { GRADE_KEYS, bindDistrictGrade } from "./diorama/workshop-grade.mjs";
import { districtWeather } from "./diorama/workshop-weather.mjs";
import { WorkshopStage, WorkshopInstances, districtDetail } from "./diorama/workshop-stage.mjs";
import { createCityPanorama } from "./diorama/commorragh-panorama.mjs";
import { buildCityCrossing, buildSolarCage, buildCityAqueduct, isRiverPoint } from "./diorama/commorragh-works.mjs";
import { CityDistricts } from "./diorama/commorragh-quarters.mjs";
import { CityFlights, linkFlies } from "./diorama/commorragh-traffic.mjs";
import { CityLighting, CITY_LIGHT_GLSL } from "./diorama/commorragh-lighting.mjs";
import { loadCityEffects, drawCityEffects, leanRuin } from "./diorama/commorragh-conflict.mjs";
import {
  DIORAMA_VERT_STRIDE, hexToRgb,
  buildArchetypeGeometry, buildKhaidesRiverMesh, buildDioramaLinkMesh
} from "./webway-diorama-meshes.mjs";
import { disposeBloomFbos, ensureBloomFbos, runBloomComposite, drawWebwayAsset, detailedModel } from "./webgl/webgl-passes.mjs";
import { GlbMeshRenderer, glbProgramSpec } from "../glb-mesh-gl.mjs";
import { startProgramBatch } from "../webgl/shaders.mjs";
import {
  mulMat4, composeNodeMat4, composeSpinMat4, DioramaCamera
} from "./diorama/diorama-camera.mjs";
import {
  FULLSCREEN_VS, SKY_FS, ARCH_VS, architectureShader, FX_VS, FX_FS,
  PARTICLE_VS, PARTICLE_FS, BOLT_VS, BOLT_FS,
  BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, BLOOM_COMP_FS,
  buildUnitSphereUv, buildUnitQuadUv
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
  constructor(canvas, { onAssetReady = null, city = true, parallel = false } = {}) {
    this.cityPrograms = city;
    this.pendingPrograms = null;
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
    this._riverGpu = null;
    this._dustData = [];
    this._trafficData = [];
    this._boltCoords = new Float32Array(5 * 14 * 3);
    this._nextBoltAt = 0;
    this._bloomOk = false;
    this._msaa = null;
    this._bloomW = 0; this._bloomH = 0;
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._matScratch = new Float32Array(16);
    this._spinScratch = new Float32Array(16);
    this._fxScratch = new Float32Array(16);
    this._localFxMat = new Float32Array(16);
    this._ringMat = new Float32Array(16);
    this._identMat = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    this._selRingCol = new Float32Array([0.92, 0.64, 0.32]);
    this._glbDrawnSet = new Set();
    this._projScratch = { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
    this._ptCapFloats = 1024 * 7;
    this._ptBuf = new Float32Array(this._ptCapFloats);
    this._glbLightDir = new Float32Array([-0.65, 0.71, 0.28]);
    this._glbSteel = new Float32Array([0.115, 0.18, 0.23]);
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
      if (this.ok && this.data) {
        this.loadDiorama(this.data);
        this.onAssetReady?.();
      }
    };
    this.canvas.addEventListener("webglcontextlost", this._onLost, false);
    this.canvas.addEventListener("webglcontextrestored", this._onRestored, false);
    this._init(parallel);
  }

  invalidateFrame() {
    this._districtFrame="";
    this._districtTerrain=null;
  }

  _resetGpuState() {
    this.invalidateFrame();
    this._kitBatch=null;
    this._stage = null;
    this._sceneDepthTex = null;
    this._districts = this._flights = this._lighting = null;
    this._panorama = null;
    this._skyStub = null;
    this.pendingPrograms = null;
    this.progs = null;
    this.glb?.markContextLost?.();
    this.glb = null;
    this.gl = null;
    this._bloomOk = false;
    this._msaa = null;
    this._bloomW = 0;
    this._bloomH = 0;
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._gpuMeshes = [];
    this._nodeEntries = [];
    this._linkEntries = [];
  }

  _init(parallel = false) {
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
      // У обычных узлов нет теневых карт и освещения мастерской. Компилируем
      // только используемые ветви GLSL, включая PBR моделей, одним пакетом.
      const lighting = this.cityPrograms ? CITY_LIGHT_GLSL : "";
      this.pendingPrograms = startProgramBatch(gl, [
        ["sky", FULLSCREEN_VS, SKY_FS, ["uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uDysjunction", "uMood", "uPanorama", "uCity", "uWorkshopSky", "uSunNoise", "uSunAngle", "uDaylight"]],
        ["arch", ARCH_VS, architectureShader(lighting), ["uViewProj", "uModel", "uCamEye", "uTime", "uDysjunction", "uHighlight", "uCity", "uFloor", "uKitPass","uForge","uSurvey","uCursor","uMarks","uPaintOn"]],
        ["fx", FX_VS, FX_FS, ["uViewProj", "uModel", "uCamEye", "uTint", "uTime", "uDysjunction", "uKind", "uCity","uSunNoise","uSection"]],
        ["pt", PARTICLE_VS, PARTICLE_FS, ["uViewProj", "uDpr"]],
        ["bolt", BOLT_VS, BOLT_FS, ["uViewProj", "uAlpha"]],
        ["bEx", FULLSCREEN_VS, BLOOM_EXTRACT_FS, ["uSceneTex"]],
        ["bBl", FULLSCREEN_VS, BLOOM_BLUR_FS, ["uTex", "uDir"]],
        ["bCm", FULLSCREEN_VS, BLOOM_COMP_FS, ["uSceneTex", "uBloomTex", "uStrength", "uCityGrade", ...GRADE_KEYS]],
        glbProgramSpec(lighting),
        ...(this.cityPrograms ? [["visibility", OCCLUSION_VS, OCCLUSION_FS, ["uBox", "uNearest"]]] : [])
      ], parallel);
      if (!parallel) this.finishSetup();
    } catch (err) {
      console.warn("warhammer-dbc | Webway Diorama WebGL2 init failed:", err);
      this.ok = false;
    }
  }

  /** Готовим буферы только после завершения линковки всех программ. */
  finishSetup() {
    if (!this.pendingPrograms || this.disposed) return;
    const gl = this.gl;
    try {
      const programs = this.pendingPrograms.poll();
      if (!programs) return;
      this.pendingPrograms = null;
      this.progs = programs;
      this.emptyVao = gl.createVertexArray();
      this._skyStub = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this._skyStub);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.bindTexture(gl.TEXTURE_2D, null);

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
      this._solarSphere=mkFxMesh(buildUnitSphereUv(...SOLAR_RESOLUTION));
      this._solarNoise=null;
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
      this._riverGpu = null;
      this._initAmbientParticles();
      this.glb = new GlbMeshRenderer(gl, { program: programs.glb });
      delete programs.glb; // С этого момента программой владеет GlbMeshRenderer.
      this.glb.maxTexSize = 2048;
      this.glb.onAssetReady = () => {
        this.invalidateFrame();
        this.onAssetReady?.();
      };
      this.ok = true;
    } catch (err) {
      this.pendingPrograms?.cancel();
      this.pendingPrograms = null;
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
    const pal = [[0.56, 0.26, 0.10], [0.24, 0.29, 0.32], [0.69, 0.36, 0.13], [0.29, 0.21, 0.16]];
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
    this.invalidateFrame();
    this._kitBatch?.dispose();
    this._kitBatch=null;
    this._workshopIndex=null;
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

  _syncRiver() {
    const points = this._city ? this.data.nodes.filter(isRiverPoint) : [];
    const signature = this.data.hasRiver ? JSON.stringify([this._city,...points.map(n=>[n.x,n.y,n.z])]) : "";
    if (signature === this._riverSignature && (!signature || this._riverGpu)) return;
    this._riverSignature = signature;
    if (this._riverGpu) {
      this.gl.deleteVertexArray(this._riverGpu.vao);
      this.gl.deleteBuffer(this._riverGpu.vbo);
      this.gl.deleteBuffer(this._riverGpu.ibo);
    }
    this._riverGpu = signature ?
      this._uploadArchMesh(this._city ? buildCityAqueduct(points) : buildKhaidesRiverMesh(), false) : null;
  }

  /** Загрузить датасет Уровня 2 (Комморраг или тематическую диораму любого узла Паутины). */
  loadDiorama(data) {
    if (!this.ok || !data) return;
    this._clearSceneMeshes();
    this.data = data;
    this._city = data.id === "commorragh";
    this._workshop = data.workshop ? data.workshopMap : null;
    if(this._workshop) this._stage ??= new WorkshopStage(this);
    this._syncRiver();
    if (this._city && !this._panorama) this._panorama = createCityPanorama(this.gl);
    this._works = this._city && (data.links?.length || 0) <= 120;
    if (this._city) {
      const upload = mesh => this._uploadArchMesh(mesh,false);
      this._districts ??= new CityDistricts(this.gl,upload);
      this._lighting ??= new CityLighting(this.gl);
      if (data.hasTraffic) this._flights ??= new CityFlights(upload);
      else if(this._flights) this._flights.count=0;
    }

    const byId = new Map();
    const archGpuCache = new Map();
    for (const n of (data.nodes || [])) {
      byId.set(n.id, n);
      const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
      if(this._workshop && n.kitId) {
        let staticGpu=archGpuCache.get(n.kitId);
        if(!staticGpu) {
          staticGpu=this._uploadArchMesh(kitMesh(n.kitId),true);
          archGpuCache.set(n.kitId,staticGpu);
        }
        this._nodeEntries.push({
          node:n,meta:{footprint:2},modelMat:workshopMatrix(n,new Float32Array(16)),
          staticGpu,spinGpus:[],effects:[],glbSpec:null
        });
        continue;
      }
      const cacheKey = `${n.archetype}|${fac.color}`;
      let shared = archGpuCache.get(cacheKey);
      if (!shared) {
        const built = buildArchetypeGeometry(n.archetype, fac.color);
        const cage = this._city && n.archetype === "ilmaea_sun" && data.nodes.length <= 90;
        const staticGpu = this._uploadArchMesh(cage ? buildSolarCage() : built.staticMesh, true);
        const spinGpus = this._city ? [] : built.spinParts.map(sp => ({
          gpu: this._uploadArchMesh(sp.mesh, true),
          pivot: sp.pivot, speed: sp.speed, bobAmp: sp.bobAmp
        })).filter(sp => sp.gpu);
        shared = { staticGpu, spinGpus, effects: built.effects };
        archGpuCache.set(cacheKey, shared);
      }
      const modelMat = composeNodeMat4(n.x, n.y, n.z, n.rotationY || 0, n.scale || 1, Boolean(n.inverted));
      if(this._workshop) workshopMatrix(n,modelMat);
      const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
      const citySpec = this._city && commorraghAsset(n);
      const glbSpec = citySpec || (n.glbFile
        ? { file: n.glbFile, scale: Number(n.glbScale) || 9.0, yOff: Number.isFinite(n.glbYOff) ? n.glbYOff : -0.5 }
        : (n.factionId === "necron_dynasty" && n.archetype !== "webway_gate" && n.archetype !== "dysjunction_chasm"
          ? { file: "webway-necron-pylon.glb", scale: 8.6, yOff: -0.6 }
          : (ARCHETYPE_GLB_MAP[n.archetype] || null)));
      this._nodeEntries.push({
        node: n, meta, facRgb: new Float32Array(hexToRgb(fac.color)),
        modelMat, staticGpu: shared.staticGpu, spinGpus: shared.spinGpus, effects: shared.effects, glbSpec
      });
    }

    for (const l of (data.links || [])) {
      const f = byId.get(l.fromId), t = byId.get(l.toId);
      if (!f || !t) continue;
      const built = this._works ? buildCityCrossing(l, f, t) : buildDioramaLinkMesh(l, f, t);
      const gpu = this._uploadArchMesh(built.mesh, true);
      if (!gpu) continue;
      const pulseCount = linkFlies(l) && (l.type === "webway" || l.type === "raid_route") ? 3 : 0;
      const pulseSpeed = l.type === "raid_route" ? 0.34 : 0.22;
      this._linkEntries.push({
        link: l, fromStratum: f.stratum, toStratum: t.stratum,
        gpu, ctrl: built.ctrl, col: built.col, pulseCount, pulseSpeed
      });
    }
    if(this._workshop){
      this._kitBatch=new WorkshopInstances(this.gl,this._nodeEntries,mesh=>this._uploadArchMesh(mesh,false));
      this._workshopIndex=new Map(this._nodeEntries.map(e=>[e.node.id,{entry:e,links:[]}]));
      for(const link of this._linkEntries){
        this._workshopIndex.get(link.link.fromId)?.links.push(link);
        this._workshopIndex.get(link.link.toId)?.links.push(link);
      }
      this._refreshShadows=true;
    }else loadCityEffects(this);
  }

  /** Мгновенное 60 FPS обновление матрицы узла и пересборка только его связей (для живого перетаскивания и ползунков). */
  syncNodeTransform(nodeId) {
    if (!this.ok || !this.gl || !this.data || !nodeId) return;
    const gl = this.gl;
    const nodeIndex=this._workshopIndex?.get(nodeId);
    const ne = nodeIndex?.entry || this._nodeEntries.find(e => e.node.id === nodeId);
    if (!ne) return;
    this.invalidateFrame();
    const n = ne.node;
    if (this._city && isRiverPoint(n)) this._syncRiver();
    if(this._workshop) workshopMatrix(n,ne.modelMat);
    else composeNodeMat4(n.x, n.y, n.z, n.rotationY || 0, n.scale || 1, Boolean(n.inverted), ne.modelMat);
    if(this._kitBatch) {
      this._kitBatch.dirty=true;
      this._refreshShadows=true;
      if(!nodeIndex?.links.length) return;
    }
    const byId = nodeIndex ? null : new Map((this.data.nodes || []).map(x => [x.id, x]));
    const findNode=id=>nodeIndex?this._workshopIndex.get(id)?.entry.node:byId.get(id);
    for (const le of nodeIndex?.links||this._linkEntries) {
      if (le.link.fromId !== nodeId && le.link.toId !== nodeId) continue;
      const f = findNode(le.link.fromId), t = findNode(le.link.toId);
      if (!f || !t) continue;
      if (le.gpu) {
        gl.deleteVertexArray(le.gpu.vao);
        gl.deleteBuffer(le.gpu.vbo);
        gl.deleteBuffer(le.gpu.ibo);
        const idx = this._gpuMeshes.indexOf(le.gpu);
        if (idx >= 0) this._gpuMeshes.splice(idx, 1);
      }
      const built = this._works ? buildCityCrossing(le.link, f, t) : buildDioramaLinkMesh(le.link, f, t);
      le.gpu = this._uploadArchMesh(built.mesh, true);
      le.ctrl = built.ctrl;
      le.col = built.col;
      le.fromStratum = f.stratum;
      le.toStratum = t.stratum;
    }
    if(!this._workshop) loadCityEffects(this);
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
    const moving=this._workshop&&state.workshopDragging;
    const map=this._workshop, w=state.workshop||{};
    const stopped=map&&(map.frozen||w.edit||w.still||globalThis.document?.documentElement?.classList.contains("wh-anim-off"));
    const timeSec = stopped ? 0 : Number(state.timeSec) || 0;
    this._weather=map?districtWeather(map,timeSec):null;
    const quality=this._weather?.quality??2;
    const detailScale=map?districtDetail(quality,w.detailRange).scale*(quality===2?1:.68):1;
    const dpr = Math.min(moving||!quality?1:quality===1?1.5:2, globalThis.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.invalidateFrame();
      this.canvas.width = pw; this.canvas.height = ph;
    }

    const selected=new Set(map ? w.selected : []);
    const hot=w.hovered||state.hoveredId;
    cam.setWorkshop(!!map);
    if (!this._city || state.plan !== undefined) cam.setPlan(this._city && state.plan);
    const frameKey=workshopFrameKey(cam,map,w,state,pw,ph,timeSec);
    const terrain=(w.edit&&w.map?w.map:map)?.terrain;
    if(unchangedWorkshopFrame(this,frameKey,terrain))return;
    this.invalidateFrame();
    if(map&&!stopped&&animateDistrict(this,this.data,cam,timeSec)){
      this._kitBatch.dirty=true;
      this._refreshShadows=true;
    }
    if(this._kitBatch?.occlusion.begin(cam,!cam.plan&&!w.edit&&!map.cut&&!moving&&this._nodeEntries.length>48,
      quality,[pw,ph,w.landVersion,hot,...selected].join("|"))) this._kitBatch.dirty=true;
    if(this._kitBatch?.update(selected,hot,cam,moving,quality,w.detailRange)) this._refreshShadows=true;
    if (cam.plan && !map) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0.028, 0.036, 0.044, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      return;
    }
    const dysj = Math.max(0, Math.min(1, Number(state.dysjunction) || 0));
    const visStrata = map ? null : state.visibleStrata;
    const selId = state.selectedId || "";
    // У Комморры контроль фракций рисуется на оверлее двумя дугами.
    const showTerr = Boolean(state.showTerritories && !this._city);
    const moodMap = { commorragh: 0, breach: 1, necron: 2, aeldari: 3 };
    const moodId = moodMap[this.data.skyMood] ?? 0;

    if(this._city) {
      if(this.data.hasTraffic) this._flights?.update(this._nodeEntries,this._linkEntries,visStrata,timeSec);
      else if(this._flights) this._flights.count=0;
      this._lighting.update(this,visStrata,timeSec,cam);
      if(quality&&(!map || this._refreshShadows || this._flights?.count)) {
        this._lighting.drawShadows(this,visStrata);
        this._refreshShadows=false;
      }
    }
    const useBloom = !moving && quality>0 && ensureBloomFbos(this, gl, pw, ph);
    const target=useBloom ? this._msaa?.fbo || this._sceneFbo : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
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
    gl.uniform1f(sky.u.uCity, this._city ? this._lighting.count ? 1 : 2 : 0);
    const skyMode=map ? cam.plan ? 1 : Math.max(0,["city","void","mist","blood"].indexOf(map.sky)) : 0;
    gl.uniform1f(sky.u.uWorkshopSky,skyMode);
    gl.uniform1f(sky.u.uSunAngle,this._weather?.angle||0);
    gl.uniform4fv(sky.u.uDaylight,this._weather?.sun||[1,.51,.22,-1]);
    if(this._city && !skyMode && !this._lighting.count) {
      this._solarNoise=bindSolarField(gl,sky.u.uSunNoise,this._solarNoise);
    }else gl.uniform1i(sky.u.uSunNoise,9);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._panorama || this._skyStub);
    gl.uniform1i(sky.u.uPanorama, 0);
    gl.bindVertexArray(this.emptyVao);
    const cached=map&&!skyMode&&this._stage.backdrop(this,cam,timeSec,dysj,target,pw,ph);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // ── 2. Архитектура: река Кхайдес, локации и связи ──
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const arch = this.progs.arch;
    if(this._city && !skyMode && !cached) this._districts.draw(cam,timeSec,this._lighting.sun,dysj);
    gl.useProgram(arch.prog);
    this._lighting?.bind(arch.prog,this._city && this._panorama,map,cam);
    gl.uniformMatrix4fv(arch.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(arch.u.uCamEye, cam.eye);
    gl.uniform1f(arch.u.uTime, timeSec);
    gl.uniform1f(arch.u.uDysjunction, dysj);
    gl.uniform1f(arch.u.uCity, this._city ? 1 : 0);

    gl.uniform1f(arch.u.uHighlight, 0.0);
    if(map) this._stage.surface(this,cam,w);
    gl.uniformMatrix4fv(arch.u.uModel, false, this._identMat);
    if (this.data.hasRiver && this._riverGpu && (!visStrata || visStrata.has("low"))) {
      gl.bindVertexArray(this._riverGpu.vao);
      gl.drawElements(gl.TRIANGLES, this._riverGpu.count, gl.UNSIGNED_INT, 0);
    }

    for (const le of this._linkEntries) {
      if (visStrata && (!visStrata.has(le.fromStratum) || !visStrata.has(le.toStratum))) continue;
      if (!le.gpu || le.link.hidden || le.link.gmOnly) continue;
      const isRel = Boolean(selId && (le.link.fromId === selId || le.link.toId === selId));
      const linkHi = le.link.closed ? -0.87 : state.path?.edges?.includes(le.link.id) ? 1 :
        selId ? (isRel ? 0.45 : -0.64) : -0.22;
      gl.depthMask(isRel || (this._works && !le.link.closed));
      gl.uniform1f(arch.u.uHighlight, linkHi);
      gl.bindVertexArray(le.gpu.vao);
      gl.drawElements(gl.TRIANGLES, le.gpu.count, gl.UNSIGNED_INT, 0);
    }
    gl.depthMask(true);
    gl.uniform1f(arch.u.uHighlight, 0.0);

    if (!map && this._city && this.data.hasTraffic) this._flights?.draw(gl,arch.u.uModel);

    // 2a. 2K PBR GLB монументы
    const glbDrawnSet = this._glbDrawnSet;
    glbDrawnSet.clear();
    const prTmp = this._projScratch;
    if (this.glb && !this.glb.disposed) {
      if (this._city) {
        this._glbStarCol[0] = 0.85; this._glbStarCol[1] = 0.94; this._glbStarCol[2] = 1.06;
      } else if (this.data.skyMood === "aeldari") {
        this._glbStarCol[0] = 1.24; this._glbStarCol[1] = 1.10; this._glbStarCol[2] = 0.84;
      } else if (this.data.skyMood === "necron") {
        this._glbStarCol[0] = 0.78; this._glbStarCol[1] = 1.22; this._glbStarCol[2] = 0.90;
      } else {
        this._glbStarCol[0] = 1.25; this._glbStarCol[1] = 0.82; this._glbStarCol[2] = 0.58;
      }
      const opts = this._glbDrawOpts;
      opts.camEye = cam.eye;
      opts.time = timeSec;
      this.glb.beginBatch(cam.viewProj, cam.eye, timeSec);
      this._lighting?.bind(this.glb.prog,this._city && this._panorama,map,cam);
      for (let ni = 0; ni < this._nodeEntries.length; ni++) {
        const ne = this._nodeEntries[ni];
        if (!ne.glbSpec) continue;
        if (visStrata && !visStrata.has(ne.node.stratum)) continue;
        ne.waiting = this._city;
        const n = ne.node;
        const distToCam = Math.hypot(cam.eye[0] - n.x, cam.eye[1] - n.y, cam.eye[2] - n.z);
        if (distToCam > 24) {
          cam.projectWorld(n.x, n.y + (n.inverted ? -3 : 4), n.z, prTmp);
          if (prTmp.depth <= -18 || prTmp.x < -260 || prTmp.x > cssW + 260 || prTmp.y < -260 || prTmp.y > cssH + 260) continue;
        }
        const sc = (n.scale || 1) * ne.glbSpec.scale;
        const diameter = distToCam <= 24 ? Infinity : sc * prTmp.scale*(map?Math.max(n.scaleX||1,n.scaleY||1,n.scaleZ||1):1);
        const wantHero = n.id === selId || (detailScale>0 && detailedModel(diameter*detailScale, ne.detailed));
        ne.detailed = wantHero;
        const lodUrl = ne.glbSpec.lodFile ? dioramaGlbUrl(ne.glbSpec.lodFile)
          : dioramaGlbUrl(ne.glbSpec.file, { lod: true });
        const heroUrl = dioramaGlbUrl(ne.glbSpec.file, { lod: false });
        const inv = Boolean(n.inverted);
        const rotY = (n.rotationY || 0) + (ne.glbSpec.spin ? timeSec * ne.glbSpec.spin : 0);
        const yPos = n.y + (inv ? -ne.glbSpec.yOff : ne.glbSpec.yOff) * (n.scale || 1);
        if(map) workshopMatrix(n,this._matScratch,ne.glbSpec);
        else composeNodeMat4(n.x, yPos, n.z, rotY, sc, inv, this._matScratch);
        if(this._city && n.damage) leanRuin(this._matScratch,n);
        const fogDepth = Math.max(0, distToCam - (this._city ? .56 : .7) * cam.dist);
        const density = this._city ? Math.min(.009, .95 / Math.max(1, cam.dist)) : .0065;
        const depthFog = Math.min(0.55, 1 - Math.exp(-Math.pow(fogDepth * density, 2)));
        const fogAmt = this._city && !cam.plan
          ? n.id===selId ? depthFog*.28 : Math.min(.60,depthFog+Math.max(0,distToCam-cam.dist-9)*.004)
          : depthFog;
        this._glbFogCol[0] = (this._city ? .115 : .078) + dysj * 0.08;
        this._glbFogCol[1] = this._city ? .142 : .09;
        this._glbFogCol[2] = this._city ? .174 : .104;
        this._glbFogCol[3] = map ? cam.plan ? 0 : (map.fog??.35)*fogAmt : fogAmt;
        if(map) this._lighting.coat(this.glb.prog,n,selected.has(n.id)?1:hot===n.id?.45:0);
        opts.atmoCol = this._city ? this._glbSteel : ne.facRgb;
        opts.fogCol = this._glbFogCol;
        opts.highlight = n.id === selId ? 0.18 : state.path?.ids?.includes(n.id) ? 0.08 : (dysj * 0.1);

        const ok = drawWebwayAsset(this.glb, cam, this._matScratch, opts,
          lodUrl, heroUrl, wantHero, n.id === selId);
        if (ok) glbDrawnSet.add(n.id);
        // Запоминаем загруженный меш для следующего теневого прохода.
        // Уровень детализации и трансформации совпадают с видимой моделью.
        if(this._city && ok) {
          if(map && (!ne.shadowMat || this._matScratch.some((v,i)=>ne.shadowMat[i]!==v))) this._refreshShadows=true;
          ne.shadowMat ??= new Float32Array(16);
          ne.shadowMat.set(this._matScratch);
          const url=(wantHero && this.glb.isReady(heroUrl)) || !this.glb.isReady(lodUrl) ? heroUrl : lodUrl;
          if(map && ne.shadowUrl!==url) this._refreshShadows=true;
          ne.shadowUrl=url;
        }
        // Во время загрузки не подменяем здание неоновым маркером Паутины.
        // Резервный силуэт нужен лишь после отказа обеих версий модели.
        if (ok || (this._city && this.glb.isFailed(lodUrl) && this.glb.isFailed(heroUrl))) ne.waiting = false;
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
    if(this._kitBatch) {
      gl.uniform1f(arch.u.uHighlight,0);
      this._kitBatch.draw(arch.u.uKitPass,"buildings");
      this._kitBatch.occlusion.measure(this,cam,this._kitBatch,selected,hot);
      if(this.data.hasTraffic)this._flights?.draw(gl,arch.u.uModel);
      this._kitBatch.draw(arch.u.uKitPass,"objects");
    }
    for (let ni = 0; ni < this._nodeEntries.length; ni++) {
      const ne = this._nodeEntries[ni];
      if(map && ne.node.kitId) continue;
      if (visStrata && !visStrata.has(ne.node.stratum)) continue;
      const glbRendered = glbDrawnSet.has(ne.node.id);
      if (ne.waiting) continue;
      if (glbRendered && ne.node.archetype !== "ilmaea_sun") continue;
      if(map) this._lighting.coat(arch.prog,ne.node,selected.has(ne.node.id)?1:hot===ne.node.id?.45:0);
      // The corona already illuminates the cage. A full gold tint clips its metalwork.
      const hi = !map && ne.node.id === selId ? (ne.node.archetype==="ilmaea_sun" ? .19 : 1) : 0;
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

    if(map) this._stage.ghost(this,cam,w,timeSec,dioramaGlbUrl);
    // ── 3. Все 5 кастомных шейдерных спецэффектов + кольца фракций и выделения ──
    const fx = this.progs.fx;
    gl.useProgram(fx.prog);
    gl.uniformMatrix4fv(fx.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(fx.u.uCamEye, cam.eye);
    gl.uniform1f(fx.u.uTime, timeSec);
    gl.uniform1f(fx.u.uCity, this._city ? 1 : 0);
    gl.uniform4fv(fx.u.uSection,this._weather?.cut||[0,0,0,0]);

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

    let solarBound=this._city&&this._lighting.count>0;
    if(solarBound)this._solarNoise=bindSolarField(gl,fx.u.uSunNoise,this._solarNoise);
    for (const ne of this._nodeEntries) {
      if (visStrata && !visStrata.has(ne.node.stratum)) continue;
      if (ne.waiting) continue;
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
          if(ef.kind==="ilmaea_sun"){
            if(!solarBound){
              this._solarNoise=bindSolarField(gl,fx.u.uSunNoise,this._solarNoise);
              solarBound=true;
            }
            drawFxUnit(this._solarSphere,this._fxScratch,0,this._lighting?.sunTint(ne.node.id) ?? solarTint(ne.node.id),dysj);
          }else drawFxUnit(this._fxSphere,this._fxScratch,3,ef.col,dysj);
        } else {
          gl.depthMask(false);
          gl.blendFunc(gl.SRC_ALPHA, ef.kind === "webway_portal" ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
          const kId = ef.kind === "webway_portal" ? 1.0 : (ef.kind === "khaines_seal" ? 2.0 : 4.0);
          drawFxUnit(this._fxQuad, this._fxScratch, kId, ef.col, dysj);
        }
      }

      const n = ne.node;
      const sc = n.scale || 1;
      if (!map && (showTerr || n.id === selId)) {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        if (showTerr) {
          const tr = ne.meta.footprint * 1.48 * sc;
          ringM[0] = tr; ringM[6] = -tr; ringM[9] = tr;
          ringM[12] = n.x; ringM[13] = n.y + 0.14; ringM[14] = n.z;
          drawFxUnit(this._fxQuad, ringM, 5.0, ne.facRgb, 0.0);
        }
        if (n.id === selId) {
          const pulse = this._city ? 1 : 1 + Math.sin(timeSec * 4.2) * 0.06;
          const sr = ne.meta.footprint * 1.24 * sc * pulse;
          ringM[0] = sr; ringM[6] = -sr; ringM[9] = sr;
          ringM[12] = n.x; ringM[13] = n.y + 0.28; ringM[14] = n.z;
          drawFxUnit(this._fxQuad, ringM, 5.0, this._selRingCol, 1.0);
        }
      }
    }

    if(map && !cam.plan) {
      // Reuse the siege volume shader only for visible, close braziers.
      // World aligned ellipsoids allow the raymarch to intersect the bowl.
      const m=this._fxScratch, tint=locM.subarray(0,3);
      let drawn=0;
      for (const {node:n,modelMat} of this._nodeEntries) {
        if(n.unlit||!n.kitId?.startsWith("brazier"))continue;
        const k=n.scale||1,r=k*Math.max(n.scaleX||1,n.scaleZ||1),h=k*(n.scaleY||1);
        const x=n.x+.88*modelMat[4],y=n.y+.88*modelMat[5],z=n.z+.88*modelMat[6];
        const p=cam.projectWorld(x,y+h*.12,z,this._projScratch);
        if(!p.visible || p.scale*r<(quality===2?6:quality===1?10:17))continue;
        if(!drawn){
          gl.depthMask(false);
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
          m.fill(0); m[15]=1;
        }
        m[0]=m[10]=r*.94; m[5]=h*1.42;
        m[12]=x; m[13]=y+m[5]*.79; m[14]=z;
        tint[0]=Math.sin(n.x*7.75+n.z*4.18); tint[1]=.9;
        tint[2]=n.kitId==="brazier-4"?1:0;
        drawFxUnit(this._fxSphere,m,6,tint,0);
        if(++drawn===(quality===2?32:quality===1?20:8))break;
      }
      if(drawn)gl.depthMask(true);
    }
    if(this._city&&quality) this._lighting.scatter(cam,this.emptyVao,timeSec,this._solarNoise);
    // ── 4. 520 пылинок + 110 летящих рейдеров + бегущие импульсы ──
    const ptBuf = this._ptBuf;
    let ptPtr = 0;
    const ptMax = this._ptCapFloats - 7;
    const rotD = timeSec * 0.012, cd = Math.cos(rotD), sd = Math.sin(rotD);
    for (let i = 0; !map && i < this._dustData.length && ptPtr <= ptMax; i++) {
      const d = this._dustData[i];
      ptBuf[ptPtr++] = d.x * cd - d.z * sd;
      ptBuf[ptPtr++] = d.y;
      ptBuf[ptPtr++] = d.x * sd + d.z * cd;
      ptBuf[ptPtr++] = d.col[0]; ptBuf[ptPtr++] = d.col[1]; ptBuf[ptPtr++] = d.col[2];
      ptBuf[ptPtr++] = d.sz * 0.65;
    }
    if (this.data.hasTraffic && !this._city) {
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

    if (this._city) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
      if(!map) drawCityEffects(this,cam,state);
    }
    // ── 6. Двухпроходный GPU Bloom ──
    if (useBloom) {
      gl.useProgram(this.progs.bCm.prog);
      gl.uniform1f(this.progs.bCm.u.uCityGrade, this._city ? 1 : 0);
      const grade=bindDistrictGrade(this,cam,timeSec);
      runBloomComposite(this, gl, pw, ph, grade?.23:this._city ? .14 + dysj * .12 : .34 + dysj * .26);
      if(grade){
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D,null);
        gl.activeTexture(gl.TEXTURE0);
      }
    }

    gl.bindVertexArray(null);
    gl.depthMask(true);
    if(frameKey){
      this._districtFrame=frameKey;
      this._districtTerrain=terrain;
    }
  }

  dispose({ releaseContext = false } = {}) {
    this.disposed = true;
    this.pendingPrograms?.cancel({afterLink:!releaseContext});
    this.pendingPrograms = null;
    this.canvas?.removeEventListener?.("webglcontextlost", this._onLost);
    this.canvas?.removeEventListener?.("webglcontextrestored", this._onRestored);
    if (this.glb) { try { this.glb.dispose(); } catch {} this.glb = null; }
    const gl = this.gl;
    if (!gl) return;
    try {
      this._clearSceneMeshes();
      if (this._panorama) gl.deleteTexture(this._panorama);
      if (this._skyStub) gl.deleteTexture(this._skyStub);
      disposeBloomFbos(this, gl);
      this._lighting?.dispose();
      this._stage?.dispose(gl);
      this._districts?.dispose();
      this._flights?.dispose(gl);
      if(this._solarNoise)gl.deleteTexture(this._solarNoise);
      for (const g of [this._riverGpu, this._fxSphere, this._solarSphere, this._fxQuad]) {
        if (!g) continue;
        gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.vbo); gl.deleteBuffer(g.ibo);
      }
      if (this._ptVao) gl.deleteVertexArray(this._ptVao);
      if (this._ptVbo) gl.deleteBuffer(this._ptVbo);
      if (this._boltVao) gl.deleteVertexArray(this._boltVao);
      if (this._boltVbo) gl.deleteBuffer(this._boltVbo);
      if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
      if (this.progs) for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
      if (releaseContext) gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { /* ignore */ }
    this.gl = null;
    this.ok = false;
  }
}
