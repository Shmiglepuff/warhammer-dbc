// module/apps/sector/webway/webway-webgl.mjs
// Фасад 60 FPS 3D WebGL2-рендерера «Золотисто-белой Паутины Древних»:
//  1) Объёмный эфир Призрачной Кости + 3D-перспективная астролябия + до 24 GPU-зон.
//  2) 3D-дуги коридоров Безье (узкие / средние / гигантские, нарушенные, Нексус-арки).
//  3) 2K PBR GLB и литые 3D-монументы всех 11 типов узлов + рунические круги и феномены.
//  4) 3D-облако парящей пыльцы эфира и двухпроходный GPU Holographic Bloom.

import { buildWebwayMonumentMeshes, nodeWorldY, nodeWorldScale } from "./webway-meshes-gl.mjs";
import { GlbMeshRenderer } from "../glb-mesh-gl.mjs";
import {
  WEBWAY_GLB_FILES, WEBWAY_GLB_SCALE_MULT, resolveNodeGlbKey, webwayGlbUrl,
  WEBWAY_HORIZON_GLB_FILES, webwayHorizonGlbUrl, webwaySkyPanoramaUrl,
  WEBWAY_FACTION_AURA_ID, nodeFactionAuraId, FACTION_ATMO_RGB,
  composeModelMat4, compileProgram
} from "./webgl/webgl-assets.mjs";
import {
  FULLSCREEN_VS, WEBWAY_BG_FS, CORRIDOR_VS, CORRIDOR_FS,
  CHAMBER_VS, CHAMBER_FS, VOLZONE_VS, VOLZONE_FS
} from "./webgl/webgl-shaders-env.mjs";
import {
  MONUMENT_VS, MONUMENT_FS, LINE_VS, LINE_FS, DUST_VS, DUST_FS,
  AURA_VS, AURA_FS, PHENOM_VS, PHENOM_FS, CORSPARK_VS, CORSPARK_FS,
  BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, BLOOM_COMP_FS
} from "./webgl/webgl-shaders-fx.mjs";
import {
  corridor3DPoint, corridorArchHeight, buildUnitSphereData, buildDustCloudData,
  buildCorridorBuffers, buildVolZoneBuffers, buildAuraAndPhenomBuffers, buildPlumbLineBuffer
} from "./webgl/webgl-geometry.mjs";
import {
  computeCamAtmo, renderSculptedProps, renderChamberMembranes, drawWebwayAsset, detailedModel,
  disposeBloomFbos, ensureBloomFbos, runBloomComposite
} from "./webgl/webgl-passes.mjs";

export {
  WEBWAY_GLB_FILES, resolveNodeGlbKey, webwayGlbUrl,
  WEBWAY_HORIZON_GLB_FILES, webwayHorizonGlbUrl, webwaySkyPanoramaUrl,
  WEBWAY_FACTION_AURA_ID, nodeFactionAuraId,
  corridor3DPoint, corridorArchHeight
};

export class WebwayHololithWebGL {
  constructor(canvas, { onRestored = null, onAssetReady = null } = {}) {
    this.canvas = canvas;
    this.onRestored = onRestored;
    this.onAssetReady = onAssetReady;
    this.gl = null;
    this.glb = null;
    this._modelMat = new Float32Array(16);
    this._wwLightDir = new Float32Array([0.52, 0.80, 0.44]);
    this._wwStarCol = new Float32Array([1.0, 0.92, 0.68]);
    this._wwHorizonStarCol = new Float32Array([0.62, 0.50, 0.30]);
    this._wwAtmoCol = new Float32Array([0.92, 0.78, 0.44]);
    this._wwBreachAtmo = new Float32Array([0.92, 0.24, 0.48]);
    this._horizonFogCol = new Float32Array([0.36, 0.27, 0.15, 0.68]);
    this._camAtmo = new Float32Array([0.95, 0.86, 0.62, 0.0]);
    this._projScratch = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
    this._fallbackNodes = [];
    this._detailedNodes = new Set();
    this._nextDetailedNodes = new Set();
    this._drawOpts = {
      camEye: null,
      lightDir: this._wwLightDir,
      starCol: this._wwStarCol,
      atmoCol: this._wwAtmoCol,
      highlight: 0,
      time: 0,
      linearOutput: false,
      fogCol: null
    };
    this.ok = false;
    this.disposed = false;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this._skyTex = null;
    this._skyTexReady = false;

    this._corridorVao = null;
    this._corridorVbo = null;
    this._corridorIbo = null;
    this._corridorIdxCount = 0;
    this._ghostCorridorVao = null;
    this._ghostCorridorVbo = null;
    this._ghostCorridorIbo = null;
    this._ghostCorridorIdxCount = 0;
    this._corridorSig = "";
    this._corridorRibs = [];
    this._corridorSeals = [];

    this._volZoneVao = null;
    this._volZoneVbo = null;
    this._volZoneIbo = null;
    this._volZoneIdxCount = 0;
    this._volZoneSig = "";

    this._sphereVao = null;
    this._sphereVbo = null;
    this._sphereIbo = null;
    this._sphereCount = 0;

    this._sparkVao = null;
    this._sparkVbo = null;
    this._sparkCount = 0;

    this._auraVao = null;
    this._auraVbo = null;
    this._auraIbo = null;
    this._auraIdxCount = 0;
    this._auraSig = "";

    this._phenomVao = null;
    this._phenomVbo = null;
    this._phenomIbo = null;
    this._phenomIdxCount = 0;
    this._phenomSig = "";

    this._lineVao = null;
    this._lineVbo = null;
    this._lineVertCount = 0;
    this._lineSig = "";

    this._dustVao = null;
    this._dustVbo = null;
    this._dustCount = 0;
    this._dustSizeSig = "";

    this._bloomOk = false;
    this._msaa = null;
    this._bloomW = 0;
    this._bloomH = 0;
    this._sceneFbo = null;
    this._sceneTex = null;
    this._sceneDepth = null;
    this._bloomFboA = null;
    this._bloomTexA = null;
    this._bloomFboB = null;
    this._bloomTexB = null;

    this._meshGpus = new Map();
    this._onLost = ev => {
      ev.preventDefault();
      this._resetGpuState();
      this.ok = false;
    };
    this._onRestored = () => { if (!this.disposed) { this._init(); this.onRestored?.(); } };
    canvas.addEventListener("webglcontextlost", this._onLost, false);
    canvas.addEventListener("webglcontextrestored", this._onRestored, false);
    this._init();
  }

  _resetGpuState() {
    this.glb?.markContextLost?.();
    this.glb = null;
    this.gl = null;
    this._skyTex = null;
    this._skyTexReady = false;
    this._corridorVao = this._corridorVbo = this._corridorIbo = null;
    this._corridorIdxCount = 0;
    this._ghostCorridorVao = this._ghostCorridorVbo = this._ghostCorridorIbo = null;
    this._ghostCorridorIdxCount = 0;
    this._corridorSig = "";
    this._volZoneVao = this._volZoneVbo = this._volZoneIbo = null;
    this._volZoneIdxCount = 0;
    this._volZoneSig = "";
    this._sphereVao = this._sphereVbo = this._sphereIbo = null;
    this._sphereCount = 0;
    this._sparkVao = this._sparkVbo = null;
    this._sparkCount = 0;
    this._auraVao = this._auraVbo = this._auraIbo = null;
    this._auraIdxCount = 0;
    this._auraSig = "";
    this._phenomVao = this._phenomVbo = this._phenomIbo = null;
    this._phenomIdxCount = 0;
    this._phenomSig = "";
    this._lineVao = this._lineVbo = null;
    this._lineVertCount = 0;
    this._lineSig = "";
    this._dustVao = this._dustVbo = null;
    this._dustCount = 0;
    this._dustSizeSig = "";
    this._bloomOk = false;
    this._msaa = null;
    this._bloomW = 0;
    this._bloomH = 0;
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._meshGpus?.clear?.();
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
      if (!gl) { this.ok = false; return; }
      this.gl = gl;

      const pBg = compileProgram(gl, FULLSCREEN_VS, WEBWAY_BG_FS);
      const pCor = compileProgram(gl, CORRIDOR_VS, CORRIDOR_FS);
      const pChm = compileProgram(gl, CHAMBER_VS, CHAMBER_FS);
      const pVz = compileProgram(gl, VOLZONE_VS, VOLZONE_FS);
      const pMon = compileProgram(gl, MONUMENT_VS, MONUMENT_FS);
      const pLn = compileProgram(gl, LINE_VS, LINE_FS);
      const pDust = compileProgram(gl, DUST_VS, DUST_FS);
      const pAura = compileProgram(gl, AURA_VS, AURA_FS);
      const pPhen = compileProgram(gl, PHENOM_VS, PHENOM_FS);
      const pSpk = compileProgram(gl, CORSPARK_VS, CORSPARK_FS);
      const pBEx = compileProgram(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS);
      const pBBl = compileProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS);
      const pBCm = compileProgram(gl, FULLSCREEN_VS, BLOOM_COMP_FS);

      const uOf = (prog, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
      this.progs = {
        bg: { prog: pBg, u: uOf(pBg, ["uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uHalfSize", "uTime", "uCamAtmo", "uSkyTex", "uHasSkyTex", "uShowStrata"]) },
        cor: { prog: pCor, u: uOf(pCor, ["uViewProj", "uCamEye", "uTime", "uDistScale", "uFocusCircle"]) },
        chm: { prog: pChm, u: uOf(pChm, ["uViewProj", "uTranslate", "uScale", "uCamEye", "uColor", "uTime", "uStyle"]) },
        vz: { prog: pVz, u: uOf(pVz, ["uViewProj", "uCamEye", "uTime"]) },
        mon: { prog: pMon, u: uOf(pMon, ["uViewProj", "uTranslate", "uScale", "uRotY", "uCamEye", "uAlpha", "uHighlight", "uBreached"]) },
        ln: { prog: pLn, u: uOf(pLn, ["uViewProj"]) },
        dust: { prog: pDust, u: uOf(pDust, ["uViewProj", "uTime", "uDpr"]) },
        aura: { prog: pAura, u: uOf(pAura, ["uViewProj", "uTime"]) },
        phen: { prog: pPhen, u: uOf(pPhen, ["uViewProj", "uCamRight", "uCamUp", "uTime"]) },
        spk: { prog: pSpk, u: uOf(pSpk, ["uViewProj", "uTime", "uDpr"]) },
        bEx: { prog: pBEx, u: uOf(pBEx, ["uSceneTex"]) },
        bBl: { prog: pBBl, u: uOf(pBBl, ["uTex", "uDir"]) },
        bCm: { prog: pBCm, u: uOf(pBCm, ["uSceneTex", "uBloomTex", "uStrength"]) }
      };

      this.emptyVao = gl.createVertexArray();

      const built = buildWebwayMonumentMeshes();
      this._meshGpus.clear();
      for (const [kind, data] of Object.entries(built)) {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const ibo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
        const stride = 10 * 4;
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
        this._meshGpus.set(kind, { vao, vbo, ibo, count: data.indexCount });
      }

      const sph = buildUnitSphereData(24, 48);
      this._sphereVao = gl.createVertexArray();
      this._sphereVbo = gl.createBuffer();
      this._sphereIbo = gl.createBuffer();
      this._sphereCount = sph.count;
      gl.bindVertexArray(this._sphereVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._sphereVbo);
      gl.bufferData(gl.ARRAY_BUFFER, sph.vertices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 6 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 6 * 4, 12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._sphereIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sph.indices, gl.STATIC_DRAW);

      const initCorVao = () => {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const ibo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const cStride = 13 * 4;
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, cStride, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, cStride, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, cStride, 24);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, cStride, 32);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, cStride, 48);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        return { vao, vbo, ibo };
      };
      const cSolid = initCorVao();
      this._corridorVao = cSolid.vao; this._corridorVbo = cSolid.vbo; this._corridorIbo = cSolid.ibo;
      const cGhost = initCorVao();
      this._ghostCorridorVao = cGhost.vao; this._ghostCorridorVbo = cGhost.vbo; this._ghostCorridorIbo = cGhost.ibo;

      this._volZoneVao = gl.createVertexArray();
      this._volZoneVbo = gl.createBuffer();
      this._volZoneIbo = gl.createBuffer();
      gl.bindVertexArray(this._volZoneVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._volZoneVbo);
      const vzStride = 12 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vzStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vzStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, vzStride, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, vzStride, 32);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._volZoneIbo);

      this._sparkVao = gl.createVertexArray();
      this._sparkVbo = gl.createBuffer();
      gl.bindVertexArray(this._sparkVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._sparkVbo);
      const spStride = 13 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, spStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, spStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, spStride, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, spStride, 36);

      this._auraVao = gl.createVertexArray();
      this._auraVbo = gl.createBuffer();
      this._auraIbo = gl.createBuffer();
      gl.bindVertexArray(this._auraVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._auraVbo);
      const auStride = 9 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, auStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, auStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, auStride, 20);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._auraIbo);

      this._phenomVao = gl.createVertexArray();
      this._phenomVbo = gl.createBuffer();
      this._phenomIbo = gl.createBuffer();
      gl.bindVertexArray(this._phenomVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._phenomVbo);
      const phStride = 9 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, phStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, phStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, phStride, 20);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._phenomIbo);

      this._lineVao = gl.createVertexArray();
      this._lineVbo = gl.createBuffer();
      gl.bindVertexArray(this._lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._lineVbo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 12);

      this._buildDustCloud(gl, 2200, 2200);
      this.glb = new GlbMeshRenderer(gl);
      this.glb.maxTexSize = 2048;
      this.glb.onAssetReady = () => this.onAssetReady?.();
      gl.bindVertexArray(null);
      this.ok = true;
    } catch (err) {
      console.warn("warhammer-dbc | Webway WebGL2 init failed, falling back to 2D:", err);
      this.ok = false;
    }
  }

  _loadSkyPanorama(gl) {
    if (typeof fetch !== "function" || typeof createImageBitmap !== "function") return;
    const url = webwaySkyPanoramaUrl();
    if (!url) return;
    fetch(url)
      .then(res => (res.ok ? res.blob() : null))
      .then(blob => (blob && !this.disposed ? createImageBitmap(blob) : null))
      .then(bmp => {
        if (!bmp || this.disposed || !this.gl || this.gl !== gl) {
          try { bmp?.close?.(); } catch {}
          return;
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
        try { bmp.close?.(); } catch {}
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, null);
        if (this._skyTex) { try { gl.deleteTexture(this._skyTex); } catch {} }
        this._skyTex = tex;
        this._skyTexReady = true;
        this.onAssetReady?.();
      })
      .catch(() => { /* fallback procedural sky dome stays active */ });
  }

  _buildDustCloud(gl, w, h) {
    const sig = `${w}x${h}`;
    if (sig === this._dustSizeSig && this._dustVao) return;
    this._dustSizeSig = sig;
    const { buf, count } = buildDustCloudData(w, h);
    if (!this._dustVao) this._dustVao = gl.createVertexArray();
    if (!this._dustVbo) this._dustVbo = gl.createBuffer();
    this._dustCount = count;
    gl.bindVertexArray(this._dustVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._dustVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 6 * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 6 * 4, 12);
    gl.bindVertexArray(null);
  }

  _syncCorridors(W, view, state) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selId = state.sel?.kind === "edge" ? state.sel.id : "";
    const hovId = state.hover?.kind === "edge" ? state.hover.id : "";
    const L = state.layers || {};
    const showArt = L.arterial !== false;
    const showSec = L.secondary !== false;
    const showBrk = L.breached !== false;
    const layerTag = `${showArt ? 1 : 0}${showSec ? 1 : 0}${showBrk ? 1 : 0}`;
    const fastKey = state.geomKey ? `${state.geomKey}|${selId}|${hovId}|${layerTag}` : "";
    if (fastKey && fastKey === this._corridorSig) return;

    const pathSet = state.pathEdgeSet || new Set(state.pathResult?.edgeIds || []);
    const intelSet = state.intelHighlight?.edgeIds || null;
    const sig = fastKey || (
      `${cw}x${ch}|${layerTag}|${selId}|${hovId}|${state.pathResult?.nodeIds?.[0] || ""}|${[...pathSet].join(",")}|${intelSet ? [...intelSet].join(",") : ""}|`
      + view.edges.map(e => `${e.id}:${e.a}:${e.b}:${e.widthClass}:${e.stability}:${e.isNexusLink ? 1 : 0}:${e.bend || 0}`).join(";")
      + "|" + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}`).join(";")
    );
    if (sig === this._corridorSig) return;
    this._corridorSig = sig;

    const built = buildCorridorBuffers(W, view, { selId, hovId, showArt, showSec, showBrk, pathSet, intelSet, pathNodes: state.pathResult?.nodeIds });
    this._corridorRibs = built.ribs;
    this._corridorSeals = built.seals;

    gl.bindVertexArray(this._corridorVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._corridorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, built.verts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._corridorIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, built.idx, gl.DYNAMIC_DRAW);
    this._corridorIdxCount = built.idx.length;

    gl.bindVertexArray(this._ghostCorridorVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._ghostCorridorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, built.gVerts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._ghostCorridorIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, built.gIdx, gl.DYNAMIC_DRAW);
    this._ghostCorridorIdxCount = built.gIdx.length;

    gl.bindVertexArray(this._sparkVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._sparkVbo);
    gl.bufferData(gl.ARRAY_BUFFER, built.sparks, gl.DYNAMIC_DRAW);
    this._sparkCount = built.sparkCount;
    gl.bindVertexArray(null);
  }

  _syncVolZones(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selZ = state?.sel?.kind === "zone" ? state.sel.id : "";
    const L = state?.layers || {};
    const showBrk = L.breached !== false;
    const showRings = L.rings !== false;
    const zones = view.zones || [];
    const sig = `${cw}x${ch}|${selZ}|${showBrk ? 1 : 0}${showRings ? 1 : 0}|` + zones.map(z => `${z.id}:${z.x}:${z.y}:${z.z ?? ""}:${z.rx}:${z.ry}:${z.rot || 0}:${z.kind}`).join(";");
    if (sig === this._volZoneSig) return;
    this._volZoneSig = sig;

    const { verts, idx } = buildVolZoneBuffers(W, view, { selZ, showBrk, showRings });
    gl.bindVertexArray(this._volZoneVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._volZoneVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._volZoneIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.DYNAMIC_DRAW);
    this._volZoneIdxCount = idx.length;
    gl.bindVertexArray(null);
  }

  _syncAurasAndPhenomena(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selN = state?.sel?.kind === "node" ? state.sel.id : "";
    const sig = (state?.geomKey ? `${state.geomKey}|${selN}` : "")
      || (`${cw}x${ch}|${selN}|`
        + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}:${n.stability}:${n._maskedDeadEnd ? 1 : 0}`).join(";")
        + "|" + view.edges.filter(e => e.stability === "sealed").map(e => `${e.id}:${e.a}:${e.b}:${e.bend || 0}`).join(";"));
    if (sig === this._auraSig) return;
    this._auraSig = sig;
    this._phenomSig = sig;

    const { aVerts, aIdx, pVerts, pIdx } = buildAuraAndPhenomBuffers(W, view, selN);
    gl.bindVertexArray(this._auraVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._auraVbo);
    gl.bufferData(gl.ARRAY_BUFFER, aVerts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._auraIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, aIdx, gl.DYNAMIC_DRAW);
    this._auraIdxCount = aIdx.length;

    gl.bindVertexArray(this._phenomVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._phenomVbo);
    gl.bufferData(gl.ARRAY_BUFFER, pVerts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._phenomIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pIdx, gl.DYNAMIC_DRAW);
    this._phenomIdxCount = pIdx.length;
    gl.bindVertexArray(null);
  }

  _syncPlumbLines(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const fastKey = state?.plumbKey || "";
    if (fastKey && fastKey === this._lineSig) return;
    const sig = fastKey || (`${cw}x${ch}|` + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}`).join(";"));
    if (sig === this._lineSig) return;
    this._lineSig = sig;

    const { verts, count } = buildPlumbLineBuffer(W, view);
    gl.bindVertexArray(this._lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._lineVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    this._lineVertCount = count;
    gl.bindVertexArray(null);
  }

  render(cam, W, view, state = {}) {
    if (!this.ok || !this.gl || this.disposed || this.gl.isContextLost?.()) return false;
    const gl = this.gl;
    let cssW = state.stageW || 0;
    let cssH = state.stageH || 0;
    if (cssW < 20 || cssH < 20) {
      const rect = this.canvas.getBoundingClientRect();
      cssW = Math.max(120, Math.round(rect.width));
      cssH = Math.max(120, Math.round(rect.height));
    }
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;

    const useBloom = ensureBloomFbos(this, gl, pw, ph);
    gl.bindFramebuffer(gl.FRAMEBUFFER, useBloom ? this._msaa?.fbo || this._sceneFbo : null);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0.03, 0.05, 0.07, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const cw = W.width || 2400, ch = W.height || 1500;
    const timeSec = Number(state.timeSec) || 0;
    const showStrata = state.layers?.strata !== false;
    this._buildDustCloud(gl, cw, ch);

    // ── Проход 1: Святилище Искусственного Мира + 3 прозрачные координатные плоскости эшелонов ──
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const bg = this.progs.bg;
    gl.useProgram(bg.prog);
    gl.uniform3fv(bg.u.uCamEye, cam.eye);
    gl.uniform3fv(bg.u.uCamFwd, cam.forward);
    gl.uniform3fv(bg.u.uCamRight, cam.right);
    gl.uniform3fv(bg.u.uCamUp, cam.up);
    gl.uniform1f(bg.u.uAspect, cssW / Math.max(1, cssH));
    gl.uniform1f(bg.u.uTanHalfY, cam.tanHalfY);
    gl.uniform2f(bg.u.uHalfSize, cw * 0.5, ch * 0.5);
    gl.uniform1f(bg.u.uTime, timeSec);
    gl.uniform1f(bg.u.uShowStrata, showStrata ? 1.0 : 0.0);

    computeCamAtmo(this._camAtmo, cam, W, view.zones || []);
    gl.uniform4fv(bg.u.uCamAtmo, this._camAtmo);

    if (this._skyTexReady && this._skyTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._skyTex);
      gl.uniform1i(bg.u.uSkyTex, 0);
      gl.uniform1i(bg.u.uHasSkyTex, 1);
    } else {
      gl.uniform1i(bg.u.uHasSkyTex, 0);
    }
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── Проход 2: Невесомые вертикальные нити высоты ──
    this._syncPlumbLines(W, view, state);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this._lineVertCount > 0) {
      gl.useProgram(this.progs.ln.prog);
      gl.uniformMatrix4fv(this.progs.ln.u.uViewProj, false, cam.viewProj);
      gl.bindVertexArray(this._lineVao);
      gl.drawArrays(gl.LINES, 0, this._lineVertCount);
    }

    // ── Проход 3: Объёмные 3D-зоны Паутины ──
    this._syncVolZones(W, view, state);
    if (this._volZoneIdxCount > 0) {
      const vz = this.progs.vz;
      gl.useProgram(vz.prog);
      gl.uniformMatrix4fv(vz.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(vz.u.uCamEye, cam.eye);
      gl.uniform1f(vz.u.uTime, timeSec);
      gl.bindVertexArray(this._volZoneVao);
      gl.drawElements(gl.TRIANGLES, this._volZoneIdxCount, gl.UNSIGNED_INT, 0);
    }

    // ── Проход 4: 3D Рунические круги, Фракционные ауры и Огненные Печати ──
    this._syncAurasAndPhenomena(W, view, state);
    if (this._auraIdxCount > 0) {
      const au = this.progs.aura;
      gl.useProgram(au.prog);
      gl.uniformMatrix4fv(au.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(au.u.uTime, timeSec);
      gl.bindVertexArray(this._auraVao);
      gl.drawElements(gl.TRIANGLES, this._auraIdxCount, gl.UNSIGNED_INT, 0);
    }

    this._syncCorridors(W, view, state);

    // ── Проход 5: Скульптурные 3D PBR-формы и fallback-монументы ──
    gl.depthMask(true);
    const selNodeId = state.sel?.kind === "node" ? state.sel.id : "";
    const hovNodeId = state.hover?.kind === "node" ? state.hover.id : "";
    const pathNodes = state.pathNodeSet || (state.pathResult?.nodeIds?.length ? new Set(state.pathResult.nodeIds) : null);
    const intelNodes = state.intelHighlight?.nodeIds || null;
    const showHidden = Boolean(state.showHidden);
    const distBoost = 1 + Math.max(0, Math.min(0.82, (cam.dist - 1100) / 3800));
    const proj = this._projScratch;
    const drawOpts = this._drawOpts;
    drawOpts.camEye = cam.eye;
    drawOpts.time = timeSec;
    drawOpts.fogCol = null;

    let focusX = 0, focusY = 0, focusRadius = 0, focusWeight = 0;
    const fallbackNodes = this._fallbackNodes;
    fallbackNodes.length = 0;
    if (this.glb && !this.glb.disposed) {
      this._nextDetailedNodes.clear();
      this.glb.beginBatch(cam.viewProj, cam.eye, timeSec);
      renderSculptedProps(this, cam, W, cw, ch, view, timeSec, drawOpts);
      for (let i = 0; i < view.nodes.length; i++) {
        const n = view.nodes[i];
        const wx = n.x - cw * 0.5;
        const wz = n.y - ch * 0.5;
        const hoverBob = Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
        const wy = nodeWorldY(n, W) + hoverBob;
        const nScale = nodeWorldScale(n);

        cam.projectWorld(wx, wy + nScale * 0.55, wz, proj);
        if (!proj.visible) continue;

        const glbKind = resolveNodeGlbKey(n);
        if (!glbKind) { fallbackNodes.push(n, i, wx, wy, wz); continue; }

        const baseScale = nScale * (WEBWAY_GLB_SCALE_MULT[glbKind] || 1.52) * distBoost;
        const scale = baseScale * (n.id === selNodeId ? 1.16 : (n.id === hovNodeId ? 1.08 : 1.0));
        const rotSpeed = (n.kind === "nexus" || n.kind === "terminal" || n.kind === "pocket") ? 0.28 : 0.06;
        // У врат узкий профиль. Плавно качаем арку вокруг оси, чтобы
        // при начальном ракурсе был виден проём. Орбита камеры остаётся свободной.
        const rotY = glbKind === "webwayGate"
          ? -0.15 + Math.sin(timeSec * 0.14 + i * 0.87) * 0.30
          : (i * 0.85) + timeSec * rotSpeed;
        if (n.id === selNodeId && proj.scale * scale > 44) {
          const centerY = wy + (glbKind === "webwayGate" ? scale * 0.88 : nScale * 0.62);
          cam.projectWorld(wx, centerY, wz, proj);
          if (proj.visible) {
            focusX = proj.x * dpr;
            focusY = (cssH - proj.y) * dpr;
            focusRadius = Math.min(0.42 * cssH, proj.scale * scale * 1.17) * dpr;
            focusWeight = Math.min(1, (proj.scale * scale - 44) / 64);
          }
        }

        const wantHero = n.id === selNodeId || n.id === hovNodeId
          || detailedModel(proj.scale * scale, this._detailedNodes.has(n.id));
        if (wantHero) this._nextDetailedNodes.add(n.id);
        const lodUrl = webwayGlbUrl(glbKind, { lod: true });
        const heroUrl = webwayGlbUrl(glbKind, { lod: false });
        const fAura = nodeFactionAuraId(n);
        drawOpts.fogCol = null;
        drawOpts.atmoCol = (fAura > 0 && FACTION_ATMO_RGB[fAura])
          ? FACTION_ATMO_RGB[fAura]
          : (n.stability === "breached" ? this._wwBreachAtmo : this._wwAtmoCol);
        drawOpts.highlight = n.id === selNodeId ? 0.19 : n.id === hovNodeId ? 0.14
          : (pathNodes?.has(n.id) || intelNodes?.has(n.id)) ? 0.08 : 0.0;

        composeModelMat4(wx, wy, wz, rotY, scale, this._modelMat);
        const drawn = drawWebwayAsset(this.glb, cam, this._modelMat, drawOpts,
          lodUrl, heroUrl, wantHero, n.id === selNodeId);
        if (!drawn) fallbackNodes.push(n, i, wx, wy, wz);
      }
      this.glb.endBatch();
      const lastDetailed = this._detailedNodes;
      this._detailedNodes = this._nextDetailedNodes;
      this._nextDetailedNodes = lastDetailed;
    } else {
      for (let i = 0; i < view.nodes.length; i++) {
        const n = view.nodes[i];
        const wx = n.x - cw * 0.5;
        const wz = n.y - ch * 0.5;
        const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
        cam.projectWorld(wx, wy + nodeWorldScale(n) * 0.55, wz, proj);
        if (proj.visible) fallbackNodes.push(n, i, wx, wy, wz);
      }
    }

    if (fallbackNodes.length) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const mon = this.progs.mon;
      gl.useProgram(mon.prog);
      gl.uniformMatrix4fv(mon.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(mon.u.uCamEye, cam.eye);

      for (let k = 0; k < fallbackNodes.length; k += 5) {
        const n = fallbackNodes[k];
        const i = fallbackNodes[k + 1];
        const wx = fallbackNodes[k + 2];
        const wy = fallbackNodes[k + 3];
        const wz = fallbackNodes[k + 4];
        const meshKey = n._maskedDeadEnd ? "junction" : (this._meshGpus.has(n.kind) ? n.kind : "hub");
        const gpu = this._meshGpus.get(meshKey);
        if (!gpu) continue;

        const scale = nodeWorldScale(n) * (n.id === selNodeId ? 1.16 : (n.id === hovNodeId ? 1.08 : 1.0));
        const rotSpeed = (n.kind === "nexus" || n.kind === "terminal" || n.kind === "pocket") ? 0.32 : 0.08;
        const rotY = (i * 0.9) + timeSec * rotSpeed;

        const hiddenToPlayers = n.gmOnly || (!n.revealed && !n.scoutedByTerminal);
        const alpha = (showHidden && hiddenToPlayers) ? 0.62 : 1.0;
        const hi = (n.id === selNodeId || pathNodes?.has(n.id) || intelNodes?.has(n.id)) ? 1.0 : (n.id === hovNodeId ? 0.6 : 0.0);

        gl.uniform3f(mon.u.uTranslate, wx, wy, wz);
        gl.uniform1f(mon.u.uScale, scale);
        gl.uniform1f(mon.u.uRotY, rotY);
        gl.uniform1f(mon.u.uAlpha, alpha);
        gl.uniform1f(mon.u.uHighlight, hi);
        gl.uniform1f(mon.u.uBreached, n.stability === "breached" ? 1.0 : 0.0);
        gl.bindVertexArray(gpu.vao);
        gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      }
      fallbackNodes.length = 0;
    }

    // ── Проход 6a & 6b: Контрастные ядра и сияющие полые 3D-артерии ──
    const corDistScale = Math.max(0, Math.min(13.5, (cam.dist - 2100) * 0.0044));
    gl.enable(gl.DEPTH_TEST);
    if (this._corridorIdxCount > 0) {
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const cor = this.progs.cor;
      gl.useProgram(cor.prog);
      gl.uniformMatrix4fv(cor.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(cor.u.uCamEye, cam.eye);
      gl.uniform1f(cor.u.uTime, timeSec);
      gl.uniform1f(cor.u.uDistScale, corDistScale);
      gl.uniform4f(cor.u.uFocusCircle, focusX, focusY, focusRadius, focusWeight);
      gl.bindVertexArray(this._corridorVao);
      gl.drawElements(gl.TRIANGLES, this._corridorIdxCount, gl.UNSIGNED_INT, 0);
      gl.disable(gl.CULL_FACE);
    }

    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this._ghostCorridorIdxCount > 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const cor = this.progs.cor;
      gl.useProgram(cor.prog);
      gl.uniformMatrix4fv(cor.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(cor.u.uCamEye, cam.eye);
      gl.uniform1f(cor.u.uTime, timeSec);
      gl.uniform1f(cor.u.uDistScale, corDistScale);
      gl.uniform4f(cor.u.uFocusCircle, focusX, focusY, focusRadius, focusWeight);
      gl.bindVertexArray(this._ghostCorridorVao);
      gl.drawElements(gl.TRIANGLES, this._ghostCorridorIdxCount, gl.UNSIGNED_INT, 0);
      gl.disable(gl.CULL_FACE);
    }

    // ── Проход 7: Мембранные сферы Узловых Камер и 3 вложенные сферы эшелонирования ──
    renderChamberMembranes(this, cam, W, cw, ch, view, timeSec, showStrata);

    // ── Проход 8: Возвышенные фракционные феномены ──
    if (this._phenomIdxCount > 0) {
      const ph = this.progs.phen;
      gl.useProgram(ph.prog);
      gl.uniformMatrix4fv(ph.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(ph.u.uCamRight, cam.right);
      gl.uniform3fv(ph.u.uCamUp, cam.up);
      gl.uniform1f(ph.u.uTime, timeSec);
      gl.bindVertexArray(this._phenomVao);
      gl.drawElements(gl.TRIANGLES, this._phenomIdxCount, gl.UNSIGNED_INT, 0);
    }

    // ── Проход 9: GPU-анимированные искры душ вдоль коридоров и осколки тупиков ──
    if (this._sparkCount > 0) {
      const spk = this.progs.spk;
      gl.useProgram(spk.prog);
      gl.uniformMatrix4fv(spk.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(spk.u.uTime, timeSec);
      gl.uniform1f(spk.u.uDpr, dpr);
      gl.bindVertexArray(this._sparkVao);
      gl.drawArrays(gl.POINTS, 0, this._sparkCount);
    }

    // ── Проход 10: Многослойная 3D психо-пыль эфира ──
    const dust = this.progs.dust;
    gl.useProgram(dust.prog);
    gl.uniformMatrix4fv(dust.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(dust.u.uTime, timeSec);
    gl.uniform1f(dust.u.uDpr, dpr);
    gl.bindVertexArray(this._dustVao);
    gl.drawArrays(gl.POINTS, 0, this._dustCount);

    // ── Проход 11: Двухпроходный GPU Holographic Bloom ──
    if (useBloom) runBloomComposite(this, gl, pw, ph);

    gl.depthMask(true);
    gl.bindVertexArray(null);
    return true;
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this._onLost);
    this.canvas.removeEventListener("webglcontextrestored", this._onRestored);
    const gl = this.gl;
    if (!gl) return;
    try {
      if (this.glb) { this.glb.dispose(); this.glb = null; }
      if (this.progs) for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
      for (const m of this._meshGpus.values()) {
        gl.deleteVertexArray(m.vao);
        gl.deleteBuffer(m.vbo);
        gl.deleteBuffer(m.ibo);
      }
      this._meshGpus.clear();
      if (this._skyTex) gl.deleteTexture(this._skyTex);
      if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
      if (this._corridorVao) gl.deleteVertexArray(this._corridorVao);
      if (this._corridorVbo) gl.deleteBuffer(this._corridorVbo);
      if (this._corridorIbo) gl.deleteBuffer(this._corridorIbo);
      if (this._ghostCorridorVao) gl.deleteVertexArray(this._ghostCorridorVao);
      if (this._ghostCorridorVbo) gl.deleteBuffer(this._ghostCorridorVbo);
      if (this._ghostCorridorIbo) gl.deleteBuffer(this._ghostCorridorIbo);
      if (this._volZoneVao) gl.deleteVertexArray(this._volZoneVao);
      if (this._volZoneVbo) gl.deleteBuffer(this._volZoneVbo);
      if (this._volZoneIbo) gl.deleteBuffer(this._volZoneIbo);
      if (this._sphereVao) gl.deleteVertexArray(this._sphereVao);
      if (this._sphereVbo) gl.deleteBuffer(this._sphereVbo);
      if (this._sphereIbo) gl.deleteBuffer(this._sphereIbo);
      if (this._sparkVao) gl.deleteVertexArray(this._sparkVao);
      if (this._sparkVbo) gl.deleteBuffer(this._sparkVbo);
      if (this._auraVao) gl.deleteVertexArray(this._auraVao);
      if (this._auraVbo) gl.deleteBuffer(this._auraVbo);
      if (this._auraIbo) gl.deleteBuffer(this._auraIbo);
      if (this._phenomVao) gl.deleteVertexArray(this._phenomVao);
      if (this._phenomVbo) gl.deleteBuffer(this._phenomVbo);
      if (this._phenomIbo) gl.deleteBuffer(this._phenomIbo);
      if (this._lineVao) gl.deleteVertexArray(this._lineVao);
      if (this._lineVbo) gl.deleteBuffer(this._lineVbo);
      if (this._dustVao) gl.deleteVertexArray(this._dustVao);
      if (this._dustVbo) gl.deleteBuffer(this._dustVbo);
      disposeBloomFbos(this, gl);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { /* ignore */ }
    this.gl = null;
    this.ok = false;
  }
}
