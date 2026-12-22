// module/apps/sector/planet-3d.mjs
// Процедурный WebGL2-рендерер 3D-планет, газовых гигантов с кольцами, звёзд и чёрных дыр
// (аналитический рейтрейсинг сфер и колец с 3D-FBM рельефом, облаками, ночными огнями ульев,
// тенью планеты на кольцах, Френель-атмосферой и трещинами расколотых миров).

import { GlbMeshRenderer, buildAxialModelMatrix } from "./glb-mesh-gl.mjs";
import { DossierRaster } from "./webgl/planet-raster.mjs";
import { FULLSCREEN_VS, PLANET_FS } from "./webgl/planet-3d-shaders.mjs";
import { setPlanetArtUniforms } from "./webgl/planet-art-shaders.mjs";
import { createPlanetLightMap, bindPlanetLightMap, NEUTRAL_SURFACE, PLANET_LIGHT_UNIT } from "./webgl/planet-lights.mjs";
import { createNoise3DTexture } from "./webgl/noise-textures-gl.mjs";
import { PLANET_PRESETS, PLANET_VARIANT_BANKS, resolvePlanet3DSpec } from "./webgl/planet-presets.mjs";
import { resolveShatteredShardsGlbUrl } from "../../constants/star-system-extended.mjs";

export { PLANET_PRESETS, PLANET_VARIANT_BANKS, resolvePlanet3DSpec };

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "planet shader compile error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

// Единственный разделяемый offscreen WebGL2-контекст для всех 3D-превью досье:
// 0 утечек WebGL-контекстов и 0 тормозов перекомпиляции шейдера при кликах по системам и планетам!
const SHARED_PLANET_GL = {
  ready: false,
  failed: false,
  canvas: null,
  gl: null,
  glb: null,
  prog: null,
  u: null,
  vao: null,
  planetLightMap: null,
  noise3DTex: null
};

function buildPerspectiveViewProj(aspect, eyeZ = 3.15, fovRad = 0.66, near = 0.1, far = 20.0, out = null) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  const m = out || new Float32Array(16);
  if (out) m.fill(0);
  m[0] = f / Math.max(0.25, aspect);
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = (2 * far * near - eyeZ * (far + near)) * nf;
  m[15] = eyeZ;
  return m;
}

function getSharedPlanetGL() {
  if (SHARED_PLANET_GL.ready) return SHARED_PLANET_GL.gl ? SHARED_PLANET_GL : null;
  if (SHARED_PLANET_GL.failed || typeof document === "undefined") return null;
  try {
    const off = SHARED_PLANET_GL.canvas || document.createElement("canvas");
    off.width = 340;
    off.height = 176;
    const gl = off.getContext("webgl2", { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: "low-power" });
    if (!gl) { SHARED_PLANET_GL.failed = true; return null; }
    const vs = compile(gl, gl.VERTEX_SHADER, FULLSCREEN_VS);
    const fs = compile(gl, gl.FRAGMENT_SHADER, PLANET_FS);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog) || "dossier shader link error";
      gl.deleteProgram(prog);
      throw new Error(info);
    }
    const vao = gl.createVertexArray();
    const noise3DTex = createNoise3DTexture(gl);
    const names = ["uRes", "uTime", "uSeed", "uSpin", "uTilt", "uKind", "uVariant", "uHasRing", "uShattered", "uIsPlanetoid", "uWriteDepth", "uCenterDepth", "uColA", "uColB", "uAtmoCol", "uSizeScale", "uNoise3D", "uSurface", "uCityMap", "uHasArt", "uArt[0]"];
    const u = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
    // Rebuild on the restored canvas itself, with one listener pair per context.
    if (!SHARED_PLANET_GL.canvas) {
      off.addEventListener("webglcontextlost", ev => {
        ev.preventDefault();
        SHARED_PLANET_GL.glb?.markContextLost?.();
        SHARED_PLANET_GL.ready = false;
        SHARED_PLANET_GL.failed = true;
        SHARED_PLANET_GL.gl = null;
        SHARED_PLANET_GL.glb = null;
        SHARED_PLANET_GL.prog = null;
        SHARED_PLANET_GL.u = null;
        SHARED_PLANET_GL.vao = null;
        SHARED_PLANET_GL.noise3DTex = null;
        SHARED_PLANET_GL.planetLightMap = null;
      });
      off.addEventListener("webglcontextrestored", () => {
        SHARED_PLANET_GL.failed = false;
        for (const inst of _liveGlobes) {
          if (!inst.disposed && inst.canvas.isConnected && inst.canvas.offsetParent !== null) {
            inst.renderOnce(0, true);
          }
        }
      });
    }
    const glb = new GlbMeshRenderer(gl);
    glb.maxTexSize = 512;
    glb.onAssetReady = () => {
      for (const inst of _liveGlobes) {
        if (!inst.spec?.shattered && !inst.spec?.glbUrl && !inst.spec?.glbLodUrl) continue;
        if (!inst.disposed && inst.canvas.isConnected && inst.canvas.offsetParent !== null) {
          inst.renderOnce(0, true);
        }
      }
    };
    SHARED_PLANET_GL.canvas = off;
    SHARED_PLANET_GL.gl = gl;
    SHARED_PLANET_GL.glb = glb;
    SHARED_PLANET_GL.prog = prog;
    SHARED_PLANET_GL.u = u;
    SHARED_PLANET_GL.vao = vao;
    SHARED_PLANET_GL.noise3DTex = noise3DTex;
    SHARED_PLANET_GL.planetLightMap = createPlanetLightMap(gl);
    SHARED_PLANET_GL.ready = true;
    return SHARED_PLANET_GL;
  } catch (err) {
    console.warn("warhammer-dbc | Shared DossierPlanet3D fallback:", err);
    SHARED_PLANET_GL.failed = true;
    return null;
  }
}

/** Лёгкий переиспользуемый 3D-рендерер планеты для досье (через единый offscreen WebGL2, 0 утечек контекстов!). */
export class DossierPlanet3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx2d = canvas.getContext("2d");
    this.raf = 0;
    this.lastNow = 0;
    this.lastDrawAt = 0;
    this.time = 0;
    this.spinOffset = 0;
    this.tiltOffset = 0.18;
    this.spec = PLANET_PRESETS.hive;
    this.drag = null;
    this.disposed = false;
    this._specJson = "";
    this._heroTimer = 0;
    this._modelMat = new Float32Array(16);
    this._vpMat = new Float32Array(16);
    this._wireDrag();
  }

  _clearHeroTimer() {
    if (this._heroTimer) {
      clearTimeout(this._heroTimer);
      this._heroTimer = 0;
    }
  }

  _syncHostState(ready, loading = false) {
    const host = this.canvas?.closest?.(".dx-hero3d");
    if (!host) return;
    host.classList.toggle("is-3d-ready", !!ready);
    host.classList.toggle("is-3d-loading", !!loading);
  }

  _wireDrag() {
    const c = this.canvas;
    this._onDown = ev => {
      if (this.staticPreview || ev.button !== 0) return;
      this.drag = { x: ev.clientX, y: ev.clientY, spin: this.spinOffset, tilt: this.tiltOffset };
      c.setPointerCapture?.(ev.pointerId);
    };
    this._onMove = ev => {
      if (!this.drag) return;
      this.spinOffset = this.drag.spin + (ev.clientX - this.drag.x) * 0.012;
      this.tiltOffset = Math.max(-0.85, Math.min(0.85, this.drag.tilt + (ev.clientY - this.drag.y) * 0.009));
      this.renderOnce(0, true);
    };
    this._onUp = () => { this.drag = null; };
    c.addEventListener("pointerdown", this._onDown);
    c.addEventListener("pointermove", this._onMove);
    c.addEventListener("pointerup", this._onUp);
    c.addEventListener("pointercancel", this._onUp);
  }

  setSpec(spec, { preserveView = false, staticPreview = false } = {}) {
    this._clearHeroTimer();
    this.staticPreview = staticPreview;
    this.editingArt = preserveView && !staticPreview && !!spec?.art;
    if (staticPreview) this.stop();
    if (!preserveView) {
      this.spinOffset = 0;
      this.tiltOffset = 0.18;
    }
    this.spec = { ...PLANET_PRESETS.hive, ...(spec || {}) };
    this.raster = null;
    _liveGlobes.add(this);
    _ensurePlanetVisHook();
    this.renderOnce(0, true);
    this.start();
  }

  renderOnce(dt = 0, force = false) {
    if (this.disposed || !this.canvas.isConnected) { this.stop(); return; }
    if (!force && (this.canvas.offsetParent === null || (typeof document !== "undefined" && document.hidden))) return;
    // Bound the *pair* of dimensions, preserving aspect ratio and HiDPI detail.
    const width = this.canvas.clientWidth || 320;
    const height = this.canvas.clientHeight || 160;
    const pixelRatio = this.staticPreview ? 1 : Math.min(960 / width, 520 / height, 2, Math.max(1.25, globalThis.devicePixelRatio || 1));
    const cssW = Math.max(1, Math.round(width * pixelRatio));
    const cssH = Math.max(1, Math.round(height * pixelRatio));
    if (!force && (this.canvas.clientWidth < 10 || this.canvas.clientHeight < 10)) return;
    if (this.canvas.width !== cssW || this.canvas.height !== cssH) {
      this.canvas.width = cssW;
      this.canvas.height = cssH;
    }
    const reduced = document.documentElement?.classList?.contains("wh-anim-off");
    if (!reduced && !this.drag) this.time = (this.time + dt) % 3600;

    if (this.spec?.isMasked) {
      this.ctx2d?.clearRect(0, 0, cssW, cssH);
      return;
    }
    const shared = getSharedPlanetGL();
    if (!shared || !this.ctx2d) {
      this._renderFallback2D(cssW, cssH);
      return;
    }
    this.raster = null;
    const { canvas: off, gl, glb, prog, u, vao } = shared;
    if (off.width !== cssW || off.height !== cssH) {
      off.width = cssW;
      off.height = cssH;
    }
    const s = this.spec;
    const heroUrl = s.glbUrl || "";
    const lodUrl = (s.glbLodUrl && s.glbLodUrl !== heroUrl) ? s.glbLodUrl : "";
    const hasGlbSpec = Boolean(heroUrl || lodUrl);
    if (hasGlbSpec && glb) {
      const drawUrl = (heroUrl && glb.isReady(heroUrl))
        ? heroUrl
        : ((lodUrl && glb.isReady(lodUrl)) ? lodUrl : "");
      if (drawUrl) {
        gl.viewport(0, 0, cssW, cssH);
        gl.clearColor(0.012, 0.017, 0.028, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        buildAxialModelMatrix([0, -0.02, 0], 1.05, this.tiltOffset, 0, this.spinOffset + this.time * 0.10, this._modelMat);
        const vp = buildPerspectiveViewProj(cssW / Math.max(1, cssH), 3.15, 0.66, 0.1, 20.0, this._vpMat);
        glb.draw(drawUrl, vp, this._modelMat, {
          camEye: [0, 0, 3.15],
          lightDir: [0.66, 0.44, 0.60],
          starCol: [1.0, 0.95, 0.88],
          atmoCol: s.atmo || [0.82, 0.68, 0.42],
          highlight: 0.12,
          time: this.time,
          linearOutput: false
        });
        this.ctx2d.drawImage(off, 0, 0, cssW, cssH);
        this._syncHostState(true, false);
        if (drawUrl === lodUrl && heroUrl && !glb.isReady(heroUrl) && !glb.isFailed?.(heroUrl) && !this._heroTimer) {
          const targetSpec = s;
          this._heroTimer = setTimeout(() => {
            this._heroTimer = 0;
            if (this.disposed || this.spec !== targetSpec || !this.canvas.isConnected) return;
            glb.ensureLoaded(heroUrl, { priority: false });
          }, 900);
        }
        return;
      }
      if (lodUrl && !glb.isFailed?.(lodUrl)) glb.ensureLoaded(lodUrl, { priority: true });
      else if (heroUrl && !glb.isFailed?.(heroUrl)) glb.ensureLoaded(heroUrl, { priority: true });
      const allFailed = (!lodUrl || glb.isFailed?.(lodUrl)) && (!heroUrl || glb.isFailed?.(heroUrl));
      if (!allFailed) {
        this.ctx2d.clearRect(0, 0, cssW, cssH);
        this._syncHostState(false, true);
        return;
      }
    }
    const shUrl = (s.shattered && !hasGlbSpec && glb) ? resolveShatteredShardsGlbUrl() : "";
    const drawShards = Boolean(shUrl && glb?.isReady(shUrl));
    if (shUrl && !drawShards && !glb?.isFailed?.(shUrl)) {
      glb.ensureLoaded(shUrl, { priority: true });
    }
    const aspect = cssW / Math.max(1, cssH);
    const sizeScale = Math.max(0.52, Math.min(1.38, Number(s.sizeScale) || 1.0));
    const wideHero = Math.max(0, Math.min(1, (aspect - 1.35) / (1.95 - 1.35)));
    const wideShiftY = wideHero * wideHero * (3 - 2 * wideHero) * 0.16;
    const fovRad = 2 * Math.atan(0.58 / sizeScale);
    const vpShards = drawShards ? buildPerspectiveViewProj(aspect, 3.05, fovRad, 0.1, 20.0, this._vpMat) : null;
    // Смещаем проекцию по Y так же, как uv.y -= wideHero * 0.16 в PLANET_FS
    const centerDepth = vpShards ? (((vpShards[14]) / (vpShards[15])) * 0.5 + 0.5) : 0.99999;

    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    if (drawShards) {
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.ALWAYS);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    gl.viewport(0, 0, cssW, cssH);
    gl.useProgram(prog);
    if (shared.noise3DTex && u.uNoise3D !== null && u.uNoise3D !== undefined) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_3D, shared.noise3DTex);
      gl.uniform1i(u.uNoise3D, 3);
    }
    gl.bindVertexArray(vao);
    bindPlanetLightMap(gl, shared.planetLightMap);
    gl.uniform1i(u.uCityMap, PLANET_LIGHT_UNIT);
    gl.uniform4fv(u.uSurface, s.surface || NEUTRAL_SURFACE);
    setPlanetArtUniforms(gl, u, s);
    gl.uniform2f(u.uRes, cssW, cssH);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uSeed, s.seed || 42);
    gl.uniform1f(u.uSpin, this.spinOffset);
    gl.uniform1f(u.uTilt, this.tiltOffset);
    gl.uniform1i(u.uKind, s.kind ?? 1);
    if (u.uVariant !== null && u.uVariant !== undefined) gl.uniform1i(u.uVariant, s.variantIdx ?? s.variant ?? 0);
    gl.uniform1i(u.uHasRing, (s.hasRing || s.ring) ? 1 : 0);
    gl.uniform1i(u.uShattered, s.shattered ? 1 : 0);
    if (u.uIsPlanetoid !== null && u.uIsPlanetoid !== undefined) gl.uniform1i(u.uIsPlanetoid, s.isPlanetoid ? 1 : 0);
    if (u.uWriteDepth !== null && u.uWriteDepth !== undefined) gl.uniform1f(u.uWriteDepth, drawShards ? 1.0 : 0.0);
    if (u.uCenterDepth !== null && u.uCenterDepth !== undefined) gl.uniform1f(u.uCenterDepth, centerDepth);
    gl.uniform3fv(u.uColA, s.colA || [0.24, 0.22, 0.20]);
    gl.uniform3fv(u.uColB, s.colB || [0.50, 0.44, 0.36]);
    gl.uniform3fv(u.uAtmoCol, s.atmo || [0.82, 0.68, 0.42]);
    if (u.uSizeScale !== null && u.uSizeScale !== undefined) {
      gl.uniform1f(u.uSizeScale, sizeScale);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    if (drawShards && vpShards) {
      // Компенсируем сдвиг wideHero в мировых координатах (z=0 -> y = +wideShiftY * 0.58 * 3.05 / sizeScale)
      const worldShiftY = wideShiftY * (0.58 / sizeScale) * 3.05;
      buildAxialModelMatrix([0, worldShiftY, 0], 1.76, this.tiltOffset + 0.10, -0.08, this.spinOffset + this.time * 0.085, this._modelMat);
      glb.draw(shUrl, vpShards, this._modelMat, {
        camEye: [0, 0, 3.05],
        lightDir: [0.68, 0.42, 0.60],
        starCol: [1.0, 0.94, 0.86],
        atmoCol: [0.96, 0.32, 0.10],
        highlight: 0.08,
        time: this.time,
        linearOutput: false
      });
    }
    this.ctx2d.drawImage(off, 0, 0, cssW, cssH);
    this._syncHostState(true, false);
  }

  _renderFallback2D(w, h) {
    const ctx = this.ctx2d || this.canvas.getContext("2d");
    if (!ctx) return;
    if (this.spec?.previewUrl) {
      ctx.clearRect(0, 0, w, h);
      this._syncHostState(false, false);
      return;
    }
    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, w, h);
    const s = this.spec;
    if (this.raster?.spec !== s) {
      this.raster = new DossierRaster(s, raster => {
        if (!this.disposed && this.raster === raster && this.canvas.isConnected) this.renderOnce(0, true);
      }, this.staticPreview ? 128 : this.editingArt ? 256 : 512);
      if (this.editingArt) {
        // Keep software previews responsive during slider input. Resolve the
        // full sphere once the user pauses, unless it has already been replaced.
        this._heroTimer = setTimeout(() => {
          this._heroTimer = 0;
          if (this.disposed || !this.canvas.isConnected || this.raster?.spec !== s) return;
          this.editingArt = false;
          this.raster = null;
          this.renderOnce(0, true);
        }, 170);
      }
    }
    if (this.raster.draw(ctx, w, h, this.spinOffset + this.time * 0.055, this.tiltOffset)) {
      this._syncHostState(true, false);
      return;
    }
    const r = Math.min(w, h) * 0.42;
    const cx = w * 0.5, cy = h * 0.54;
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    const cB = s.colB || [0.5, 0.45, 0.35], cA = s.colA || [0.2, 0.2, 0.25];
    g.addColorStop(0, `rgb(${Math.round(cB[0] * 255)},${Math.round(cB[1] * 255)},${Math.round(cB[2] * 255)})`);
    g.addColorStop(0.7, `rgb(${Math.round(cA[0] * 255)},${Math.round(cA[1] * 255)},${Math.round(cA[2] * 255)})`);
    g.addColorStop(1, "#05070c");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    this._syncHostState(true, false);
  }

  start() {
    if (this.staticPreview || this.raf || this.disposed) return;
    if (document.documentElement?.classList?.contains("wh-anim-off")) return;
    if (typeof document !== "undefined" && document.hidden) {
      _liveGlobes.add(this);
      _ensurePlanetVisHook();
      return;
    }
    _liveGlobes.add(this);
    _ensurePlanetVisHook();
    this.lastNow = performance.now();
    this.lastDrawAt = this.lastNow;
    const step = now => {
      this.raf = 0;
      if (this.disposed || !this.canvas.isConnected) { _liveGlobes.delete(this); return; }
      if (typeof document !== "undefined" && document.hidden) return;
      const inSectorDrawer = this.canvas.closest?.("#wh-sector");
      if (inSectorDrawer && (!inSectorDrawer.classList.contains("open") || inSectorDrawer.querySelector(".sx-body")?.dataset?.tab !== "map")) return;
      // Пауза при свёрнутом досье (display: none → offsetParent === null)
      if (this.canvas.offsetParent === null) return;
      if (inSectorDrawer?.classList?.contains("is-holo-paused") || _globesNavPaused) {
        if (now - this.lastDrawAt >= 250) {
          this.lastDrawAt = now;
          this.lastNow = now;
        }
        this.raf = requestAnimationFrame(step);
        return;
      }
      if (now - this.lastDrawAt >= 66) {
        this.lastDrawAt = now;
        const dt = Math.min(0.1, Math.max(0.001, (now - this.lastNow) / 1000));
        this.lastNow = now;
        this.renderOnce(dt);
      }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  stop() {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  dispose() {
    this.disposed = true;
    this.raster = null;
    this._clearHeroTimer();
    _liveGlobes.delete(this);
    this.stop();
    const c = this.canvas;
    c.removeEventListener("pointerdown", this._onDown);
    c.removeEventListener("pointermove", this._onMove);
    c.removeEventListener("pointerup", this._onUp);
    c.removeEventListener("pointercancel", this._onUp);
  }
}

const _activeGlobes = new WeakMap();
const _liveGlobes = new Set();
let _planetVisWired = false;
let _globesNavPaused = false;

/** Временно ставит фоновую отрисовку 3D-глобусов в досье на паузу при зуме/перелёте основной карты (0 конкуренции за GPU). */
export function setGlobesNavPaused(paused) {
  _globesNavPaused = Boolean(paused);
}
function _ensurePlanetVisHook() {
  if (_planetVisWired || typeof document === "undefined") return;
  _planetVisWired = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    for (const inst of _liveGlobes) {
      if (inst.disposed || !inst.canvas.isConnected) { _liveGlobes.delete(inst); continue; }
      if (!inst.raf) inst.start();
    }
  });
}

/** Монтирует или обновляет 3D-планету на всех `<canvas data-planet3d>` внутри контейнера досье. */
export function hydrateDossierPlanets3D(container) {
  if (!container) return;
  const canvases = container.querySelectorAll("canvas[data-planet3d]");
  for (const c of canvases) {
    const rawJson = c.dataset.planet3d || "{}";
    let inst = _activeGlobes.get(c);
    if (inst && !inst.disposed) {
      if (inst._specJson === rawJson) {
        if (!inst.raf) { inst.renderOnce(0, true); inst.start(); }
        continue;
      }
      let spec = null;
      try { spec = JSON.parse(rawJson); } catch { spec = null; }
      inst._specJson = rawJson;
      inst.setSpec(spec);
      continue;
    }
    let spec = null;
    try { spec = JSON.parse(rawJson); } catch { spec = null; }
    inst = new DossierPlanet3D(c);
    inst._specJson = rawJson;
    _activeGlobes.set(c, inst);
    inst.setSpec(spec);
  }
}

export function disposeDossierPlanets3D(container) {
  if (!container) return;
  for (const c of container.querySelectorAll("canvas[data-planet3d]")) {
    const inst = _activeGlobes.get(c);
    if (inst) { inst.dispose(); _activeGlobes.delete(c); }
  }
}
