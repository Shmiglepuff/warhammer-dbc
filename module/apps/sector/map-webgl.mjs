// module/apps/sector/map-webgl.mjs
// Процедурный WebGL2-рендерер гололита сектора (фасад модулей ./webgl/*):
// туманность, зоны (OBB + 2D SDF), звёздное поле, сетка, HDR Bloom + ACES + безопасный 2D-фоллбек.

import { atlasSize } from "./atlas-geometry.mjs";
import { resolveVisualPalette } from "./holo-visual.mjs";
import { WarpRoutesGL, ROUTE_PROGRAMS } from "./warp-routes-gl.mjs";
import { SectorBodiesGL, BODY_PROGRAM } from "./sector-bodies-gl.mjs";
import { SectorShipsGL } from "./sector-ships-gl.mjs";
import { ZONE_SDF_SIZE } from "./zone-sdf.mjs";
import { MAX_ZONES, MAX_LIGHTS, startHololithPrograms } from "./webgl/shaders.mjs";
import { createNoise2DTexture } from "./webgl/noise-textures-gl.mjs";
import { SubsectorWallsGL } from "./webgl/subsector-walls-gl.mjs";
import { makeRng, buildStarFieldData, bakeStarZoneAtten, packSceneUniforms } from "./webgl/scene-packing.mjs";
import { destroyBloomFbos, allocateBloomFbos, runScenePasses, runBloomAndComposite } from "./webgl/bloom-pipeline.mjs";

const ZONE_KIND_ID = {
  warpstorm: 1,
  chaos: 1,
  void: 2,
  nebula: 3,
  xenos: 4,
  hazard: 5,
  territory: 6
};

const GALAXY_ZONE_DENSITY_GLSL = `
          bool isIntrinsicBh = (mt.z < 0.0);
          if (uZonesOn <= 0.5 && !isIntrinsicBh) continue;
          float zDens = isIntrinsicBh ? 1.0 : clamp(mt.z, 0.15, 2.20);`;

const GALAXY_TERRITORY_GLSL = `
          if (kind == 6) {
            float tIn = (1.0 - smoothstep(-0.07, 0.03, sdf)) * grazing;
            float tRim = smoothstep(-0.20, -0.02, sdf) * (1.0 - smoothstep(0.0, 0.05, sdf)) * grazing;
            float tStr = clamp(zDens, 0.15, 2.0);
            zEmit += uZoneCol[z] * (tIn * 0.038 + tRim * 0.13) * tStr;
            continue;
          }`;

function buildPaletteSig(rawVis, sectorKey) {
  const v = rawVis || {};
  const clsSig = typeof document !== "undefined"
    ? `${document.documentElement?.className || ""}|${document.body?.className || ""}`
    : "";
  return `${sectorKey}|${clsSig}|${v.preset || ""}|${v.coreColor || ""}|${v.armColor || ""}|${v.riftColor || ""}|${v.starDensity ?? ""}|${v.nebulaGain ?? ""}|${v.spiralGain ?? ""}|${v.bloom ?? ""}|${v.tilt ?? ""}|${v.yaw ?? ""}|${v.grid ?? ""}|${v.seed ?? ""}`;
}

export class HololithWebGL {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.parallel = Boolean(opts.parallel);
    this.pendingPrograms = null;
    this.onAssetReady = typeof opts?.onAssetReady === "function" ? opts.onAssetReady : null;
    this.gl = null;
    this.ctx2d = null;
    this.fallback2d = false;
    this.disposed = false;
    this._glAttempted = false;
    this.dprCap = 1.5;
    this.renderScale = 1.0;
    this._renderW = 0;
    this._renderH = 0;
    this._slowFrames = 0;
    this._fastFrames = 0;
    this._lastDprChangeAt = 0;
    this._ctxLostTimer = 0;
    this.width = 0;
    this.height = 0;
    this.starKey = "";
    this.starCount = 0;
    this.starData = null;
    this.starZoneSig = "";
    this.starBudgetScale = 1.0;
    this.progs = null;
    this.emptyVao = null;
    this.starVao = null;
    this.starVbo = null;
    this.fboBg = null;
    this.fboSceneMsaa = null;
    this.fboScene = null;
    this.fboBloomA = null;
    this.fboBloomB = null;
    this.useFloat = false;
    this._visSig = "";
    this._visCache = null;
    this._zonePosRad = new Float32Array(MAX_ZONES * 4);
    this._zoneMeta = new Float32Array(MAX_ZONES * 4);
    this._zoneCol = new Float32Array(MAX_ZONES * 3);
    this._visZonePosRad = new Float32Array(MAX_ZONES * 4);
    this._visZoneMeta = new Float32Array(MAX_ZONES * 4);
    this._visZoneCol = new Float32Array(MAX_ZONES * 3);
    this._visZoneLayer = new Float32Array(MAX_ZONES);
    this._zoneIds = [];
    this._zoneCount = 0;
    this._zoneSdfBuf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE * MAX_ZONES);
    this._zoneObbCache = [];
    this._zoneSdfKey = "";
    this._zoneSdfDirty = true;
    this.zoneMaskTex = null;
    this.noise2DTex = null;
    this._lightPos = new Float32Array(MAX_LIGHTS * 4);
    this._lightCol = new Float32Array(MAX_LIGHTS * 3);
    this._visLightPos = new Float32Array(MAX_LIGHTS * 4);
    this._visLightCol = new Float32Array(MAX_LIGHTS * 3);
    this._lightCount = 0;
    this._beaconPos = new Float32Array([0, 0, 0]);
    this.warpRoutes = null;
    this.subsectorWalls = null;
    this.sectorBodies = null;
    this.sectorShips = null;
    this._onContextLost = ev => {
      ev.preventDefault();
      if (this.sectorBodies?.glb) this.sectorBodies.glb.disposed = true;
      this.progs = null;
      this.pendingPrograms = null;
      this.fboBg = null;
      this.fboSceneMsaa = null;
      this.fboScene = null;
      this.fboBloomA = null;
      this.fboBloomB = null;
      this.warpRoutes = null;
      this.subsectorWalls = null;
      this.sectorBodies = null;
      this.sectorShips = null;
      this.emptyVao = null;
      this.starVao = null;
      this.starVbo = null;
      this.zoneMaskTex = null;
      this.gl = null;
      clearTimeout(this._ctxLostTimer);
      this._ctxLostTimer = setTimeout(() => {
        this._ctxLostTimer = 0;
        if (!this.disposed && !this.gl && !this.fallback2d) {
          this._enableFallback2D();
          this.onAssetReady?.();
        }
      }, 900);
    };
    this._onContextRestored = () => {
      clearTimeout(this._ctxLostTimer);
      this._ctxLostTimer = 0;
      if (this.disposed) return;
      this._initGL();
      this.onAssetReady?.();
    };
    canvas.addEventListener("webglcontextlost", this._onContextLost, false);
    canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);
    this._initGL();
  }

  _cleanupGLObjects(releaseContext = false) {
    const gl = this.gl;
    if (!gl) return;
    try {
      this.pendingPrograms?.cancel();
      this.pendingPrograms = null;
      destroyBloomFbos(this);
      if (this.progs) {
        for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
      }
      if (this.warpRoutes) this.warpRoutes.dispose();
      if (this.subsectorWalls) this.subsectorWalls.dispose();
      if (this.sectorShips) this.sectorShips.dispose();
      if (this.sectorBodies) this.sectorBodies.dispose();
      if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
      if (this.starVao) gl.deleteVertexArray(this.starVao);
      if (this.starVbo) gl.deleteBuffer(this.starVbo);
      if (this.zoneMaskTex) gl.deleteTexture(this.zoneMaskTex);
      if (this.noise2DTex) gl.deleteTexture(this.noise2DTex);
      if (releaseContext && !gl.isContextLost?.()) {
        gl.getExtension?.("WEBGL_lose_context")?.loseContext?.();
      }
    } catch { /* ignore */ }
    this.progs = null;
    this.warpRoutes = null;
    this.subsectorWalls = null;
    this.sectorBodies = null;
    this.sectorShips = null;
    this.emptyVao = null;
    this.starVao = null;
    this.starVbo = null;
    this.zoneMaskTex = null;
    this.noise2DTex = null;
    this.gl = null;
  }

  _initGL() {
    try {
      const gl = this.canvas.getContext("webgl2", {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      });
      if (!gl) {
        this._enableFallback2D();
        return;
      }
      this._glAttempted = true;
      this.gl = gl;
      this.fallback2d = false;
      this.useFloat = !!gl.getExtension("EXT_color_buffer_float");

      this.pendingPrograms = startHololithPrograms(gl, {
        zoneDensityHeader: GALAXY_ZONE_DENSITY_GLSL,
        territoryBranch: GALAXY_TERRITORY_GLSL
      }, [...ROUTE_PROGRAMS, BODY_PROGRAM], this.parallel);
      if (!this.parallel) this.programsReady();
    } catch (err) {
      console.warn("warhammer-dbc | Hololith WebGL2 init fallback:", err);
      this._enableFallback2D();
    }
  }

  // Проверка идёт из уже существующего цикла карты. Закрытой вкладке не нужны таймеры.
  programsReady() {
    if (!this.pendingPrograms) return true;
    const gl = this.gl;
    try {
      const linked = this.pendingPrograms.poll();
      if (!linked) return false;
      this.pendingPrograms = null;
      this.progs = linked;
      this.emptyVao = gl.createVertexArray();
      this.starVao = gl.createVertexArray();
      this.starVbo = gl.createBuffer();
      gl.bindVertexArray(this.starVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
      gl.bindVertexArray(null);
      this.starKey = "";
      this.width = 0;
      this.height = 0;

      this.zoneMaskTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, ZONE_SDF_SIZE, ZONE_SDF_SIZE, MAX_ZONES, 0, gl.RED, gl.UNSIGNED_BYTE, this._zoneSdfBuf);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      this.noise2DTex = createNoise2DTexture(gl);
      this._zoneSdfDirty = true;
      this.warpRoutes = new WarpRoutesGL(gl, linked);
      delete linked.stable;
      delete linked.perilous;
      this.subsectorWalls = new SubsectorWallsGL(gl);
      this.sectorBodies = new SectorBodiesGL(gl, { onAssetReady: this.onAssetReady, program: linked.body });
      delete linked.body;
      this.sectorShips = new SectorShipsGL(gl, this.sectorBodies.glb);
    } catch (err) {
      console.warn("warhammer-dbc | Hololith WebGL2 init fallback:", err);
      this._enableFallback2D();
    }
    return true;
  }

  _enableFallback2D() {
    this._cleanupGLObjects(true);
    // После успешного getContext("webgl2") тот же <canvas> навсегда возвращает null для getContext("2d") — заменяем узел!
    if (this._glAttempted && typeof document !== "undefined" && this.canvas) {
      const oldCanvas = this.canvas;
      oldCanvas.removeEventListener("webglcontextlost", this._onContextLost);
      oldCanvas.removeEventListener("webglcontextrestored", this._onContextRestored);
      const fresh = document.createElement("canvas");
      fresh.className = oldCanvas.className;
      if (oldCanvas.id) fresh.id = oldCanvas.id;
      if (oldCanvas.style?.cssText) fresh.style.cssText = oldCanvas.style.cssText;
      fresh.width = oldCanvas.width || this.width || 300;
      fresh.height = oldCanvas.height || this.height || 150;
      oldCanvas.parentNode?.replaceChild(fresh, oldCanvas);
      this.canvas = fresh;
      this._glAttempted = false;
    }
    this.fallback2d = true;
    this.ctx2d = this.canvas?.getContext?.("2d") || null;
  }

  resize(cssW, cssH, dpr = 1) {
    const effDpr = Math.min(Math.max(1, dpr), this.dprCap);
    const pw = Math.max(64, Math.round(cssW * effDpr));
    const ph = Math.max(64, Math.round(cssH * effDpr));
    if (pw === this.width && ph === this.height) return effDpr;
    this.width = pw;
    this.height = ph;
    this.canvas.width = pw;
    this.canvas.height = ph;
    if (!this.gl) return effDpr;
    if (!allocateBloomFbos(this, pw, ph)) {
      console.warn("warhammer-dbc | Hololith FBO incomplete even in RGBA8; switching to 2D fallback");
      this._enableFallback2D();
    }
    return effDpr;
  }

  /** Обновляет упакованные юниформы зон и источников света звёздных систем сектора. */
  syncSceneData(A, systems, starColors, isGM = false) {
    packSceneUniforms(this, A, systems, starColors, isGM, ZONE_KIND_ID);
  }

  /** Живое 60 FPS превью плотности отдельной зоны при перетягивании ползунка (без пересборки SDF). */
  setZoneDensityPreview(zoneId, density) {
    if (!zoneId || !this._zoneIds?.length) return false;
    const d = Math.max(0.15, Math.min(2.2, Number(density) || 1.0));
    let hit = false;
    for (let i = 0; i < this._zoneIds.length; i++) {
      if (this._zoneIds[i] === zoneId) {
        this._zoneMeta[i * 4 + 2] = d;
        hit = true;
      }
    }
    return hit;
  }

  _ensureStars(cw, ch, vis) {
    if (!this.gl) return;
    const key = `${cw}x${ch}:${vis.seed}:${vis.starDensity.toFixed(2)}:${vis.spiralGain.toFixed(2)}`;
    const zoneSig = this._zoneSdfKey || "";
    if (key !== this.starKey || !this.starData) {
      this.starKey = key;
      const built = buildStarFieldData(cw, ch, vis.seed, vis.starDensity, vis.spiralGain);
      this.starCount = built.count;
      this.starData = built.data;
      this.starZoneSig = zoneSig;
      bakeStarZoneAtten(this.starData, this.starCount, this._zoneCount, this._zonePosRad, this._zoneMeta, this._zoneSdfBuf, ZONE_SDF_SIZE);
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.starData, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    } else if (zoneSig !== this.starZoneSig) {
      this.starZoneSig = zoneSig;
      bakeStarZoneAtten(this.starData, this.starCount, this._zoneCount, this._zonePosRad, this._zoneMeta, this._zoneSdfBuf, ZONE_SDF_SIZE);
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.starData);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
  }

  _resolvePaletteCached(rawVisual, sectorKey) {
    const sig = buildPaletteSig(rawVisual, sectorKey);
    if (this._visCache && this._visSig === sig) return this._visCache;
    this._visSig = sig;
    this._visCache = resolveVisualPalette(rawVisual, sectorKey);
    return this._visCache;
  }

  /** Рендерит один кадр WebGL2-фона (или 2D-фоллбека, если WebGL2 недоступен). */
  render(cam, A, timeSec, dpr = 1, sectorName = "sector", opts = {}) {
    const vis = this._resolvePaletteCached(A?.visual, sectorName || A?.sectors?.[0]?.name || "sector");
    const eraRift = Number.isFinite(opts.eraRift) ? opts.eraRift : 1.0;
    const beaconMult = Number.isFinite(opts.beaconGain) ? opts.beaconGain : 1.0;
    const zonesOn = opts.zonesOn !== false;
    const gridOn = vis.grid && opts.gridOn !== false;
    const effDpr = this.resize(cam.vw, cam.vh, dpr);
    if (this.fallback2d || !this.gl || !this.progs || !this.fboScene) {
      this._renderFallback2D(cam, vis);
      return vis;
    }

    const gl = this.gl;
    const { w: cw, h: ch } = atlasSize(A);
    this._ensureStars(cw, ch, vis);
    const diskScale = Math.max(cw, ch) * 0.68;
    const aspect = cam.vw / cam.vh;

    if (this._zoneSdfDirty && this.zoneMaskTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, ZONE_SDF_SIZE, ZONE_SDF_SIZE, MAX_ZONES, gl.RED, gl.UNSIGNED_BYTE, this._zoneSdfBuf);
      this._zoneSdfDirty = false;
    }

    // Динамический внутренний масштаб рендера внутри готового FBO (0 перевыделений FBO при зуме!)
    const moving = Boolean(opts.moving);
    const wantScale = (moving && (this.width * this.height > 900 * 600 || this.dprCap > 1.0)) ? 0.72 : 1.0;
    this.renderScale = wantScale;

    // 1a–1c. Туманность, зоны, сетка и звёздное поле в HDR FBO
    runScenePasses(this, cam, vis, {
      cw, ch, diskScale, aspect, effDpr, timeSec, eraRift, beaconMult, zonesOn, gridOn,
      isGalactic: Boolean(A?.visual?.galacticOverlay),
      moving
    });

    // 1c2. 3D голографические стены субсекторов и внутренние туманности
    if (this.subsectorWalls && !A?.visual?.galacticOverlay && opts.subsectorsOn !== false && A?.subsectors?.length) {
      this.subsectorWalls.sync(A, {
        isGM: !!opts.isGM,
        selSubId: opts.selSubId || "",
        hovSubId: opts.hovSubId || ""
      });
      this.subsectorWalls.render(cam, timeSec);
    }

    // 1d. 3D варп-маршруты и 1e. 3D небесные тела
    if (this.warpRoutes && opts.routesOn !== false && opts.nodes) {
      this.warpRoutes.sync(A, opts.nodes, {
        isGM: !!opts.isGM,
        focusSysId: opts.focusSysId || "",
        selRouteId: opts.selRouteId || "",
        hovRouteId: opts.hovRouteId || ""
      });
      this.warpRoutes.render(cam, timeSec, opts.routesOpacity ?? 0.88);
    }
    if (this.sectorBodies && opts.bodies?.length) {
      this.sectorBodies.render(cam, A, opts.bodies, timeSec, {
        activeEra: opts.activeEra,
        selId: opts.selBodyId || "",
        hovId: opts.hovBodyId || "",
        isGM: !!opts.isGM
      });
    }
    if (this.sectorShips && opts.shipsOn !== false && opts.fleet?.length && opts.nodes) {
      this.sectorShips.render(cam, A, opts.fleet, opts.nodes, timeSec, {
        selId: opts.selShipId || "",
        hovId: opts.hovShipId || "",
        jumpState: opts.jumpState || null
      });
    } else {
      this.sectorShips?.renderedIds?.clear();
    }

    // 2 & 3. Bloom + ACES композитинг
    runBloomAndComposite(this, cam, vis, { tacMode: opts.tacMode ? 1.0 : 0.0, timeSec });
    vis.gpuShipIds = this.sectorShips?.renderedIds || null;
    return vis;
  }

  _renderFallback2D(cam, vis) {
    const ctx = this.ctx2d;
    if (!ctx) return;
    const w = this.width, h = this.height;
    ctx.fillStyle = vis.bgHex;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.52, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    g.addColorStop(0, `${vis.coreHex}38`);
    g.addColorStop(0.45, `${vis.armHex}24`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = makeRng(vis.seed);
    ctx.fillStyle = vis.starTintHex;
    for (let i = 0; i < 420; i++) {
      const sx = ((rng() * w - cam.tx * 0.12) % w + w) % w;
      const sy = ((rng() * h - cam.tz * 0.12) % h + h) % h;
      const r = 0.5 + rng() * 1.3;
      ctx.globalAlpha = 0.25 + rng() * 0.65;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;
  }

  reportFrameMs(ms, isIdleAmbient = false) {
    const TIERS = [0.75, 1.0, 1.25, 1.5];
    const now = performance.now();
    if (ms > 24) {
      this._slowFrames = (this._slowFrames || 0) + 1;
      this._fastFrames = 0;
      this.starBudgetScale = Math.max(0.45, this.starBudgetScale - 0.12);
      if (this._slowFrames >= 3) {
        this._slowFrames = 0;
        const curIdx = TIERS.findIndex(t => this.dprCap <= t + 0.01);
        const idx = curIdx < 0 ? TIERS.length - 1 : curIdx;
        if (idx > 0) { this.dprCap = TIERS[idx - 1]; this._lastDprChangeAt = now; }
      }
    } else if (!isIdleAmbient && ms < 13) {
      this._slowFrames = 0;
      this._fastFrames = (this._fastFrames || 0) + 1;
      if (this.starBudgetScale < 1.0) this.starBudgetScale = Math.min(1.0, this.starBudgetScale + 0.03);
      if (this._fastFrames >= 90 && (!this._lastDprChangeAt || now - this._lastDprChangeAt >= 2500)) {
        this._fastFrames = 0;
        const curIdx = TIERS.findIndex(t => this.dprCap <= t + 0.01);
        const idx = curIdx < 0 ? TIERS.length - 1 : curIdx;
        if (idx < TIERS.length - 1) { this.dprCap = TIERS[idx + 1]; this._lastDprChangeAt = now; }
      }
    } else {
      this._slowFrames = 0;
      if (!isIdleAmbient) this._fastFrames = 0;
    }
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this._ctxLostTimer);
    this._ctxLostTimer = 0;
    this.canvas?.removeEventListener("webglcontextlost", this._onContextLost);
    this.canvas?.removeEventListener("webglcontextrestored", this._onContextRestored);
    this._cleanupGLObjects(false);
    this._visCache = null;
    this._visSig = "";
  }
}
