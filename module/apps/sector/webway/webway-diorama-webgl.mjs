import { SOLAR_RESOLUTION } from "./diorama/commorragh-ilmaea.mjs";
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
import { GRADE_KEYS } from "./diorama/workshop-grade.mjs";
import { districtWeather } from "./diorama/workshop-weather.mjs";
import { WorkshopStage, WorkshopInstances, districtDetail } from "./diorama/workshop-stage.mjs";
import { createCityPanorama } from "./diorama/commorragh-panorama.mjs";
import { buildCityCrossing, buildSolarCage, buildCityAqueduct, isRiverPoint } from "./diorama/commorragh-works.mjs";
import { CityDistricts } from "./diorama/commorragh-quarters.mjs";
import { CityFlights, linkFlies } from "./diorama/commorragh-traffic.mjs";
import { CityLighting, CITY_LIGHT_GLSL } from "./diorama/commorragh-lighting.mjs";
import { loadCityEffects } from "./diorama/commorragh-conflict.mjs";
import {
  DIORAMA_VERT_STRIDE, hexToRgb,
  buildArchetypeGeometry, buildKhaidesRiverMesh, buildDioramaLinkMesh
} from "./webway-diorama-meshes.mjs";
import { disposeBloomFbos, ensureBloomFbos } from "./webgl/webgl-passes.mjs";
import { GlbMeshRenderer, glbProgramSpec } from "../glb-mesh-gl.mjs";
import { startProgramBatch } from "../webgl/shaders.mjs";
import { composeNodeMat4, DioramaCamera } from "./diorama/diorama-camera.mjs";
import {
  FULLSCREEN_VS, SKY_FS, ARCH_VS, architectureShader, FX_VS, FX_FS,
  PARTICLE_VS, PARTICLE_FS, BOLT_VS, BOLT_FS,
  BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, BLOOM_COMP_FS,
  buildUnitSphereUv, buildUnitQuadUv
} from "./diorama/diorama-shaders.mjs";
import { renderDioramaOverlay2D, hitTestDiorama } from "./diorama/diorama-overlay2d.mjs";
import {
  COMMORRAGH_GLB_FILES, ARCHETYPE_GLB_MAP, dioramaGlbUrl,
  initAmbientParticles, regenerateBolts,
  renderSkyPass, renderArchitecturePass, renderEffectsAndParticlesPass
} from "./webway-diorama-webgl-passes.mjs";

export { DioramaCamera, renderDioramaOverlay2D, hitTestDiorama, COMMORRAGH_GLB_FILES, dioramaGlbUrl };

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
        ["sky", FULLSCREEN_VS, SKY_FS, ["uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uDysjunction", "uMood", "uPanorama", "uCity", "uWorkshopSky", "uAbyss", "uSunNoise", "uSunAngle", "uDaylight"]],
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
    const { dustData, trafficData } = initAmbientParticles();
    this._dustData = dustData;
    this._trafficData = trafficData;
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
    regenerateBolts(this._boltCoords);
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

    const { skyMode, cached } = renderSkyPass(this, gl, cam, {
      cssW, cssH, pw, ph, timeSec, dysj, moodId, map, target
    });
    renderArchitecturePass(this, gl, cam, state, {
      cssW, cssH, timeSec, dysj, map, w, selected, hot, selId, visStrata, detailScale, skyMode, cached
    });
    renderEffectsAndParticlesPass(this, gl, cam, state, {
      pw, ph, timeSec, dysj, map, selId, showTerr, visStrata, quality, dpr, useBloom
    });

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
