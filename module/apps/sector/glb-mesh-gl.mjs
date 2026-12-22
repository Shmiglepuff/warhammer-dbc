// module/apps/sector/glb-mesh-gl.mjs
// Zero-dependency WebGL2 binary glTF 2.0 (.glb) PBR Space-IBL mesh renderer.
// Supports Blender 5.3 exports (COLOR_0 baked cavity AO, KHR_materials_emissive_strength, PBR factors)
// AND external textured .glb assets (e.g. Meshy baseColorTexture / emissiveTexture) drop-in!

import {
  mat4Mul,
  normalMat3FromMat4,
  fetchGlbArrayBufferCached,
  parseGlb,
  buildModelMatrix,
  buildAxialModelMatrix,
  buildShipModelMatrix
} from "./webgl/glb-parser.mjs";

export { buildModelMatrix, buildAxialModelMatrix, buildShipModelMatrix, parseGlb };

const GLB_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vColor;
out vec2 vUv;

void main() {
  vec4 wp = uModel * vec4(aPosition, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(uNormalMat * aNormal);
  vColor = aColor;
  vUv = aUv;
  gl_Position = uViewProj * wp;
}
`;

const glbFragmentShader = cityLighting => `#version 300 es
precision highp float;
${cityLighting}

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vColor;
in vec2 vUv;

out vec4 outColor;

uniform vec3 uCamEye;
uniform vec3 uLightDir;
uniform vec3 uStarCol;
uniform vec3 uAtmoCol;
uniform float uHighlight;
uniform float uTime;
uniform vec4 uFogCol; // rgb = atmospheric mist tint, a = fog blend (0 = disabled)

uniform vec4 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform vec3 uEmissive;
uniform float uNormalScale;
uniform float uOccStrength;
uniform int uHasBaseTex;
uniform int uHasEmissiveTex;
uniform int uHasMrTex;
uniform int uHasNormalTex;
uniform int uHasOccTex;
uniform int uLinearOutput;
uniform sampler2D uBaseTex;
uniform sampler2D uEmissiveTex;
uniform sampler2D uMrTex;
uniform sampler2D uNormalTex;
uniform sampler2D uOccTex;

const float PI = 3.14159265;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 perturbNormal(vec3 N, vec3 worldPos, vec2 uv, vec3 mapN, float scale) {
  vec3 dPosX = dFdx(worldPos);
  vec3 dPosY = dFdy(worldPos);
  vec2 dUvX = dFdx(uv);
  vec2 dUvY = dFdy(uv);
  vec3 dp2perp = cross(dPosY, N);
  vec3 dp1perp = cross(N, dPosX);
  vec3 T = dp2perp * dUvX.x + dp1perp * dUvY.x;
  vec3 B = dp2perp * dUvX.y + dp1perp * dUvY.y;
  float invmax = max(dot(T, T), dot(B, B));
  if (invmax <= 1e-8) return N;
  float s = inversesqrt(invmax);
  vec3 nTan = normalize(vec3(mapN.xy * scale, mapN.z));
  return normalize(mat3(T * s, B * s, N) * nTan);
}

// Procedural Space IBL so metallic hulls, gold filigree, and dark obsidian read crisply against deep space.
vec3 sampleSpaceEnv(vec3 R, vec3 L, vec3 starCol, vec3 atmoCol, float rough) {
  float up = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 deepZenith = vec3(0.05, 0.09, 0.17);
  vec3 galacticBand = mix(vec3(0.16, 0.23, 0.34), atmoCol * 0.42, 0.35);
  vec3 nadir = vec3(0.04, 0.05, 0.09);
  float band = exp(-abs(R.y) * (3.6 - rough * 2.2));
  vec3 env = mix(nadir, deepZenith, up) + galacticBand * band * 0.95;
  float sunSpec = pow(max(1e-4, clamp(dot(R, L), 0.0, 1.0)), mix(28.0, 3.0, rough));
  env += starCol * sunSpec * mix(1.45, 0.35, rough);
  vec3 backDir = normalize(vec3(-L.x, 0.55, -L.z));
  float rimLobe = pow(max(1e-4, clamp(dot(R, backDir), 0.0, 1.0)), mix(9.0, 2.0, rough));
  env += mix(vec3(0.32, 0.48, 0.72), atmoCol, 0.42) * rimLobe * 0.58;
  return env;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  if (uHasNormalTex == 1) {
    vec3 mapN = texture(uNormalTex, vUv).xyz * 2.0 - 1.0;
    N = perturbNormal(N, vWorldPos, vUv, mapN, uNormalScale);
  }
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);

  vec4 texCol = (uHasBaseTex == 1) ? texture(uBaseTex, vUv) : vec4(1.0);
  vec3 albedo = uBaseColor.rgb * texCol.rgb * clamp(vColor, 0.18, 1.15);
  float alpha = uBaseColor.a * texCol.a;
  if (alpha < 0.05) discard;

  vec4 mrSample = (uHasMrTex == 1) ? texture(uMrTex, vUv) : vec4(1.0);
  float rough = clamp(uRoughness * mrSample.g, 0.06, 0.98);
  float metal = clamp(uMetallic * mrSample.b, 0.0, 1.0);

  float NdotV = max(dot(N, V), 0.001);
  float NdotL = max(dot(N, L), 0.0);
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  // Cook-Torrance GGX PBR key light from the system's main star
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(max(1e-4, 1.0 - HdotV), 5.0);
  float a = rough * rough;
  float a2 = a * a;
  float denomD = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  float D = a2 / max(1e-4, PI * denomD * denomD);
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float G = (NdotV / (NdotV * (1.0 - k) + k)) * (NdotL / (NdotL * (1.0 - k) + k));

  vec3 specKey = (D * G * F) / max(0.001, 4.0 * NdotV * NdotL);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
  vec3 keyTint = mix(vec3(1.0, 0.96, 0.90), uStarCol, 0.38);
  vec3 direct = (kD * albedo / PI + specKey) * keyTint * (NdotL * 3.35);

  // Cool galactic fill light + rim bounce so dark armor stays sculptural from every orbit angle
  vec3 Lfill = normalize(vec3(-L.x * 0.8 + 0.25, 0.65, -L.z * 0.8 - 0.25));
  float fillDiff = max(dot(N, Lfill), 0.0);
  vec3 fillCol = mix(vec3(0.28, 0.42, 0.68), uAtmoCol, 0.24);
  vec3 fillLit = (kD * albedo / PI) * fillCol * (fillDiff * 0.85 + 0.14);

  // Procedural Space IBL specular + hemisphere diffuse ambient (modulated by baked cavity AO + glTF occlusionTexture)
  float ao = clamp((vColor.r + vColor.g + vColor.b) * 0.3333, 0.25, 1.0);
  if (uHasOccTex == 1) {
    ao *= clamp(mix(1.0, texture(uOccTex, vUv).r, uOccStrength), 0.15, 1.0);
  }
  vec3 R = reflect(-V, N);
  vec3 envSpec = sampleSpaceEnv(R, L, keyTint, uAtmoCol, rough);
  vec3 envDiff = sampleSpaceEnv(N, L, keyTint, uAtmoCol, 0.92);
  vec3 Fenv = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(max(1e-4, 1.0 - NdotV), 5.0);
  vec3 shadowFloor = albedo * 0.030 * ao;
  vec3 ibl = (kD * albedo * envDiff * 0.56 + envSpec * Fenv * (1.0 - rough * 0.45) * 1.25) * ao + shadowFloor;

  // Emissive cathedral windows, furnace cores, Necron gauss runes, and spirit-stones (boosted cleanly on night side)
  vec3 emis = uEmissive;
  if (uHasEmissiveTex == 1) emis *= texture(uEmissiveTex, vUv).rgb;
  float emMag = max(emis.r, max(emis.g, emis.b));
  float rawDotL = dot(N, L);
  float nightFactor = 1.0 - smoothstep(-0.18, 0.32, rawDotL);
  if (emMag > 0.02) {
    emis *= (0.90 + 0.12 * sin(uTime * 2.6 + vWorldPos.x * 0.25 + vWorldPos.z * 0.25)) * (1.0 + nightFactor * 1.15);
  }

  // Subtle Fresnel rim & twilight terminator scatter so dark planets read cleanly against space
  float fres = pow(max(1e-4, 1.0 - NdotV), 2.8);
  float terminator = smoothstep(-0.25, 0.25, rawDotL) * (1.0 - smoothstep(0.05, 0.55, rawDotL));
  vec3 rimTint = mix(uAtmoCol, vec3(1.0, 0.92, 0.76), 0.35);
  vec3 rimHi = (uLinearOutput == 1)
    ? rimTint * fres * (0.22 + terminator * 0.22 + uHighlight * 0.34)
    : uAtmoCol * fres * (0.18 + terminator * 0.22 + uHighlight * 0.16);

  if (uLinearOutput == 1) {
    vec3 lit = direct * 1.14 + fillLit * 0.92 + ibl * 1.06 + rimHi * 1.12;
    vec3 bodyCol = pow(max(vec3(1e-4), aces(lit * 1.06)), vec3(1.0 / 2.15)) * 0.92;
    vec3 emisHdr = pow(max(vec3(1e-4), emis), vec3(1.0 / 1.80)) * 1.85;
    vec3 finalCol = bodyCol + emisHdr;
    if (uFogCol.a > 0.002) finalCol = mix(finalCol, uFogCol.rgb, clamp(uFogCol.a, 0.0, 0.96));
    outColor = vec4(finalCol, alpha);
  } else {
    vec3 col = direct * 1.16 + fillLit * 0.78 + ibl * 0.83 + emis * 1.03 + rimHi * 0.81;
    #ifdef CITY_SURFACE
      if (uCityLights>.5) {
        col=cityLight(vWorldPos,N,V,rough,metal,direct+fillLit+.74*ibl+.54*rimHi,emis);
      }
    #endif
    vec3 mapped = aces(col);
    // sRGB OETF to match Blender AgX/sRGB brightness for linear glTF PBR materials
    vec3 displayCol = pow(max(vec3(1e-4), mapped), vec3(1.0 / 2.2));
    if (uFogCol.a > 0.002) {
      float baseMist = 1.0 - smoothstep(-28.0, 95.0, vWorldPos.y);
      float fogAmt = clamp(uFogCol.a + baseMist * 0.34 * uFogCol.a, 0.0, 0.96);
      displayCol = mix(displayCol, uFogCol.rgb, fogAmt);
    }
    outColor = vec4(displayCol, alpha);
  }
}
`;

// ── WebGL2 GPU Mesh Cache & PBR Renderer ─────────────────────────────────────

function compileGlbShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "glb shader compile error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

export class GlbMeshRenderer {
  constructor(gl, { cityLighting = "" } = {}) {
    this.gl = gl;
    this.cache = new Map(); // url -> { url, state: 'loading'|'ready'|'error', prims: [], pendingTex: 0 }
    this.disposed = false;
    this.maxTexSize = 1024;
    this.maxConcurrentLoads = 3;
    this.onAssetReady = null;
    this._loadQueue = [];
    this._activeLoads = 0;
    this._texUploadQueue = [];
    this._texDrainRaf = 0;
    this._batchActive = false;
    this._cullState = -1;
    this._boundVao = null;
    this._boundTex = [null, null, null, null, null];
    this._boundHasTex = [-1, -1, -1, -1, -1];
    this._tmpModel = new Float32Array(16);
    this._tmpNormal = new Float32Array(9);

    const vs = compileGlbShader(gl, gl.VERTEX_SHADER, GLB_VS);
    const fs = compileGlbShader(gl, gl.FRAGMENT_SHADER, glbFragmentShader(cityLighting));
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || "glb program link error";
      gl.deleteProgram(prog);
      throw new Error(log);
    }
    this.prog = prog;
    this.anisoExt = gl.getExtension?.("EXT_texture_filter_anisotropic")
      || gl.getExtension?.("WEBKIT_EXT_texture_filter_anisotropic")
      || null;
    this.maxAniso = this.anisoExt
      ? Math.min(8, Number(gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 4)
      : 1;
    this.u = {};
    for (const k of [
      "uViewProj", "uModel", "uNormalMat", "uCamEye", "uLightDir", "uStarCol", "uAtmoCol",
      "uHighlight", "uTime", "uFogCol", "uBaseColor", "uMetallic", "uRoughness", "uEmissive",
      "uNormalScale", "uOccStrength", "uHasBaseTex", "uHasEmissiveTex", "uHasMrTex",
      "uHasNormalTex", "uHasOccTex", "uLinearOutput", "uBaseTex", "uEmissiveTex",
      "uMrTex", "uNormalTex", "uOccTex"
    ]) {
      this.u[k] = gl.getUniformLocation(prog, k);
    }
  }

  /** Triggers bounded non-blocking fetch + GPU upload of a .glb model if not already cached. */
  ensureLoaded(url, { priority = false } = {}) {
    if (!url || this.disposed) return null;
    const existing = this.cache.get(url);
    if (existing) {
      if (priority && existing.state === "loading") {
        const idx = this._loadQueue.indexOf(existing);
        if (idx > 0) {
          this._loadQueue.splice(idx, 1);
          this._loadQueue.unshift(existing);
        }
      }
      return existing;
    }
    const entry = { url, state: "loading", prims: [], pendingTex: 0 };
    this.cache.set(url, entry);
    if (priority) this._loadQueue.unshift(entry);
    else this._loadQueue.push(entry);
    this._pumpLoadQueue();
    return entry;
  }

  _pumpLoadQueue() {
    while (!this.disposed && this._activeLoads < (this.maxConcurrentLoads || 3) && this._loadQueue.length > 0) {
      const entry = this._loadQueue.shift();
      if (!entry || entry.state !== "loading") continue;
      this._activeLoads++;
      fetchGlbArrayBufferCached(entry.url)
        .then(buf => {
          if (this.disposed) return;
          const parsed = parseGlb(buf);
          const texCache = new Map(); // `${imageIndex}:${isSRGB}` -> { tex, waiters }
          entry.prims = parsed.primitives.map(p => this._uploadPrimitive(p, texCache, entry));
          entry.state = "ready";
          if ((entry.pendingTex || 0) === 0) this.onAssetReady?.(entry.url);
        })
        .catch(err => {
          console.warn("warhammer-dbc | GLB load failed:", entry.url, err);
          entry.state = "error";
          if (!this.disposed) this.onAssetReady?.(entry.url);
        })
        .finally(() => {
          this._activeLoads = Math.max(0, this._activeLoads - 1);
          if (!this.disposed) this._pumpLoadQueue();
        });
    }
  }

  /**
   * Загружает декодированные ImageBitmap на GPU с бюджетом времени на кадр,
   * полностью устраняя фризы от одновременных texImage2D + generateMipmap на 2K-текстурах.
   */
  flushTextureUploads(budgetMs = 4.5, maxCount = 2) {
    if (this.disposed || !this._texUploadQueue.length || !this.gl) return 0;
    const gl = this.gl;
    const t0 = typeof performance !== "undefined" ? performance.now() : 0;
    let uploaded = 0;
    const notifyUrls = new Set();
    while (this._texUploadQueue.length > 0 && uploaded < maxCount) {
      const job = this._texUploadQueue.shift();
      const { bmp, isSRGB, rec, onDone, entry } = job;
      try {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        if (this.anisoExt && this.maxAniso > 1) {
          gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
        }
        const internalFmt = isSRGB ? gl.SRGB8_ALPHA8 : gl.RGBA8;
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, null);
        const isLarge = Math.max(bmp.width || 0, bmp.height || 0) >= 1536;
        try { bmp.close?.(); } catch { /* ignore */ }
        if (rec) {
          rec.tex = tex;
          for (const cb of rec.waiters) cb(tex);
          rec.waiters.length = 0;
        } else {
          onDone(tex);
        }
        uploaded++;
        if (entry) {
          entry.pendingTex = Math.max(0, (entry.pendingTex || 1) - 1);
          if (entry.state === "ready" && entry.pendingTex === 0 && entry.url) notifyUrls.add(entry.url);
        }
        // Одна тяжёлая 2K-текстура за кадр = ноль микрофризов при подгрузке Hero-моделей!
        if (isLarge || (t0 && (performance.now() - t0) >= budgetMs)) break;
      } catch {
        try { bmp?.close?.(); } catch { /* ignore */ }
        if (entry) entry.pendingTex = Math.max(0, (entry.pendingTex || 1) - 1);
        if (rec) rec.waiters.length = 0;
      }
    }
    if (this._texUploadQueue.length > 0) this._scheduleTexDrain();
    if (notifyUrls.size && !this.disposed) {
      for (const url of notifyUrls) this.onAssetReady?.(url);
    }
    return uploaded;
  }

  _scheduleTexDrain() {
    if (this.disposed || this._texDrainRaf || !this._texUploadQueue.length) return;
    if (typeof requestAnimationFrame !== "function") {
      this.flushTextureUploads(16, 4);
      return;
    }
    this._texDrainRaf = requestAnimationFrame(() => {
      this._texDrainRaf = 0;
      if (this.disposed) return;
      this.flushTextureUploads(4.5, 2);
      if (this._texUploadQueue.length > 0) this._scheduleTexDrain();
    });
  }

  isReady(url) {
    const entry = this.cache.get(url);
    return entry?.state === "ready" && entry.prims.length > 0 && (entry.pendingTex || 0) === 0;
  }

  isFailed(url) {
    return this.cache.get(url)?.state === "error";
  }

  _uploadTextureAsync(imgSpec, isSRGB, onDone, texCache = null, entry = null) {
    if (!imgSpec || typeof Blob !== "function" || typeof createImageBitmap !== "function") return;
    const dedupKey = (texCache && imgSpec.imageIndex != null) ? `${imgSpec.imageIndex}:${isSRGB ? 1 : 0}` : null;
    if (dedupKey && texCache.has(dedupKey)) {
      const rec = texCache.get(dedupKey);
      imgSpec.bytes = null;
      if (rec.tex) onDone(rec.tex);
      else rec.waiters.push(onDone);
      return;
    }
    const rawBytes = imgSpec.bytes;
    if (!rawBytes) return;
    const blob = new Blob([rawBytes], { type: imgSpec.mimeType || "image/png" });
    imgSpec.bytes = null;
    const rec = dedupKey ? { tex: null, waiters: [onDone] } : null;
    if (dedupKey) texCache.set(dedupKey, rec);
    if (entry) entry.pendingTex = (entry.pendingTex || 0) + 1;
    createImageBitmap(blob).then(async bmp => {
      let uploadBmp = bmp;
      try {
        const limit = this.maxTexSize || 0;
        const maxDim = Math.max(bmp.width || 0, bmp.height || 0);
        if (limit > 0 && maxDim > limit && !this.disposed) {
          const sc = limit / maxDim;
          const tw = Math.max(1, Math.round(bmp.width * sc));
          const th = Math.max(1, Math.round(bmp.height * sc));
          try {
            const resized = await createImageBitmap(bmp, { resizeWidth: tw, resizeHeight: th, resizeQuality: "high" });
            bmp.close?.();
            uploadBmp = resized;
          } catch { /* fallback to original bitmap */ }
        }
        if (this.disposed) { uploadBmp.close?.(); return; }
        this._texUploadQueue.push({ bmp: uploadBmp, isSRGB, rec, onDone, entry });
        this._scheduleTexDrain();
      } catch {
        try { uploadBmp?.close?.(); } catch { /* ignore */ }
        if (entry) {
          entry.pendingTex = Math.max(0, (entry.pendingTex || 1) - 1);
          if (!this.disposed && entry.state === "ready" && entry.pendingTex === 0) {
            this.onAssetReady?.(entry.url);
          }
        }
        if (rec) rec.waiters.length = 0;
      }
    }).catch(() => {
      if (entry) {
        entry.pendingTex = Math.max(0, (entry.pendingTex || 1) - 1);
        if (!this.disposed && entry.state === "ready" && entry.pendingTex === 0) {
          this.onAssetReady?.(entry.url);
        }
      }
      if (rec) rec.waiters.length = 0;
    });
  }

  _uploadPrimitive(prim, texCache = null, entry = null) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const makeVbo = (arr, loc, comps) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, comps, gl.FLOAT, false, 0, 0);
      return buf;
    };

    const bufs = [
      makeVbo(prim.positions, 0, 3),
      makeVbo(prim.normals, 1, 3),
      makeVbo(prim.colors, 2, 3),
      makeVbo(prim.uvs, 3, 2)
    ];

    let ibo = null;
    let indexCount = 0;
    let indexType = gl.UNSIGNED_SHORT;
    if (prim.indices) {
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, prim.indices, gl.STATIC_DRAW);
      indexCount = prim.indices.length;
      indexType = prim.indicesUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    const gpuPrim = {
      vao,
      bufs,
      ibo,
      indexCount,
      indexType,
      vertCount: prim.vertCount,
      nodeMat: prim.worldMat,
      mat: prim.material,
      baseTex: null,
      emissiveTex: null,
      mrTex: null,
      normalTex: null,
      occTex: null
    };

    if (prim.material.baseTex) {
      this._uploadTextureAsync(prim.material.baseTex, true, tex => { gpuPrim.baseTex = tex; }, texCache, entry);
      prim.material.baseTex = null;
    }
    if (prim.material.emissiveTex) {
      this._uploadTextureAsync(prim.material.emissiveTex, true, tex => { gpuPrim.emissiveTex = tex; }, texCache, entry);
      prim.material.emissiveTex = null;
    }
    if (prim.material.mrTex) {
      this._uploadTextureAsync(prim.material.mrTex, false, tex => { gpuPrim.mrTex = tex; }, texCache, entry);
      prim.material.mrTex = null;
    }
    if (prim.material.normalTex) {
      this._uploadTextureAsync(prim.material.normalTex, false, tex => { gpuPrim.normalTex = tex; }, texCache, entry);
      prim.material.normalTex = null;
    }
    if (prim.material.occTex) {
      this._uploadTextureAsync(prim.material.occTex, false, tex => { gpuPrim.occTex = tex; }, texCache, entry);
      prim.material.occTex = null;
    }
    return gpuPrim;
  }

  /**
   * Begins a multi-draw batch sharing camera/time/sampler uniforms across bodies or ships.
   */
  beginBatch(viewProj, camEye, time = 0) {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    if (this._texUploadQueue.length > 0) this.flushTextureUploads(4.0, 2);
    this._batchActive = true;
    this._cullState = -1;
    this._boundVao = null;
    for (let t = 0; t < 5; t++) { this._boundTex[t] = null; this._boundHasTex[t] = -1; }
    gl.useProgram(this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(this.u.uViewProj, false, viewProj);
    gl.uniform3fv(this.u.uCamEye, camEye);
    gl.uniform1f(this.u.uTime, time || 0);
    gl.uniform1i(this.u.uBaseTex, 0);
    gl.uniform1i(this.u.uEmissiveTex, 1);
    gl.uniform1i(this.u.uMrTex, 2);
    gl.uniform1i(this.u.uNormalTex, 3);
    gl.uniform1i(this.u.uOccTex, 4);
  }

  /**
   * Ends a multi-draw batch and restores default 2D/additive overlay GL state.
   */
  endBatch() {
    if (!this._batchActive) return;
    this._batchActive = false;
    this._cullState = -1;
    this._boundVao = null;
    const gl = this.gl;
    if (!gl) return;
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  /**
   * Draws a cached .glb model in true 3D perspective with hardware DEPTH_TEST enabled.
   * Returns true if drawn, false if still loading / errored.
   */
  draw(url, viewProj, modelMat, opts) {
    const entry = this.ensureLoaded(url);
    if (!entry || entry.state !== "ready" || !entry.prims.length) return false;

    const gl = this.gl;
    const batched = !!this._batchActive;
    if (!batched) {
      this._cullState = -1;
      gl.useProgram(this.prog);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniformMatrix4fv(this.u.uViewProj, false, viewProj);
      gl.uniform3fv(this.u.uCamEye, opts.camEye);
      gl.uniform1f(this.u.uTime, opts.time || 0);
      gl.uniform1i(this.u.uBaseTex, 0);
      gl.uniform1i(this.u.uEmissiveTex, 1);
      gl.uniform1i(this.u.uMrTex, 2);
      gl.uniform1i(this.u.uNormalTex, 3);
      gl.uniform1i(this.u.uOccTex, 4);
    }
    if (opts?.clearDepth === true) gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(this.u.uLightDir, opts.lightDir);
    gl.uniform3fv(this.u.uStarCol, opts.starCol);
    gl.uniform3fv(this.u.uAtmoCol, opts.atmoCol);
    gl.uniform1f(this.u.uHighlight, opts.highlight || 0);
    gl.uniform1i(this.u.uLinearOutput, opts.linearOutput ? 1 : 0);
    if (opts.fogCol) gl.uniform4fv(this.u.uFogCol, opts.fogCol);
    else gl.uniform4f(this.u.uFogCol, 0, 0, 0, 0);

    for (let i = 0; i < entry.prims.length; i++) {
      const p = entry.prims[i];
      const worldM = mat4Mul(modelMat, p.nodeMat, this._tmpModel);
      const normM = normalMat3FromMat4(worldM, this._tmpNormal);

      const wantCull = p.mat.doubleSided ? 0 : 1;
      if (this._cullState !== wantCull) {
        this._cullState = wantCull;
        if (wantCull === 0) gl.disable(gl.CULL_FACE);
        else { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
      }

      gl.uniformMatrix4fv(this.u.uModel, false, worldM);
      gl.uniformMatrix3fv(this.u.uNormalMat, false, normM);
      gl.uniform4fv(this.u.uBaseColor, p.mat.baseColor);
      gl.uniform1f(this.u.uMetallic, p.mat.metallic);
      gl.uniform1f(this.u.uRoughness, p.mat.roughness);
      gl.uniform3fv(this.u.uEmissive, p.mat.emissive);
      gl.uniform1f(this.u.uNormalScale, p.mat.normalScale ?? 1.0);
      gl.uniform1f(this.u.uOccStrength, p.mat.occStrength ?? 1.0);

      const bindSlot = (slot, tex, hasLoc) => {
        const has = tex ? 1 : 0;
        // Even a disabled material channel has an active sampler. A previous
        // post-process target on that unit must never be sampled while attached.
        if (!batched || this._boundHasTex[slot] < 0 || this._boundTex[slot] !== tex) {
          gl.activeTexture(gl.TEXTURE0 + slot);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          this._boundTex[slot] = tex;
        }
        if (!batched || this._boundHasTex[slot] !== has) {
          gl.uniform1i(hasLoc, has);
          this._boundHasTex[slot] = has;
        }
      };
      bindSlot(0, p.baseTex, this.u.uHasBaseTex);
      bindSlot(1, p.emissiveTex, this.u.uHasEmissiveTex);
      bindSlot(2, p.mrTex, this.u.uHasMrTex);
      bindSlot(3, p.normalTex, this.u.uHasNormalTex);
      bindSlot(4, p.occTex, this.u.uHasOccTex);

      if (!batched || this._boundVao !== p.vao) {
        gl.bindVertexArray(p.vao);
        this._boundVao = p.vao;
      }
      if (p.ibo) gl.drawElements(gl.TRIANGLES, p.indexCount, p.indexType, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, p.vertCount);
    }

    if (!batched) {
      gl.bindVertexArray(null);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    return true;
  }

  /** Освободить CPU/ImageBitmap ресурсы при потере WebGL-контекста (без вызовов gl.delete*). */
  markContextLost() {
    if (this.disposed) return;
    this.disposed = true;
    this._loadQueue.length = 0;
    if (this._texDrainRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._texDrainRaf);
      this._texDrainRaf = 0;
    }
    for (const job of this._texUploadQueue) {
      try { job.bmp?.close?.(); } catch { /* ignore */ }
    }
    this._texUploadQueue.length = 0;
    this.onAssetReady = null;
    this.cache.clear();
    this.prog = null;
    this.gl = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._loadQueue.length = 0;
    if (this._texDrainRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._texDrainRaf);
      this._texDrainRaf = 0;
    }
    for (const job of this._texUploadQueue) {
      try { job.bmp?.close?.(); } catch { /* ignore */ }
    }
    this._texUploadQueue.length = 0;
    this.onAssetReady = null;
    const gl = this.gl;
    const deletedTex = new Set();
    for (const entry of this.cache.values()) {
      for (const p of (entry.prims || [])) {
        if (p.vao) gl.deleteVertexArray(p.vao);
        for (const b of (p.bufs || [])) gl.deleteBuffer(b);
        if (p.ibo) gl.deleteBuffer(p.ibo);
        if (p.baseTex && !deletedTex.has(p.baseTex)) { deletedTex.add(p.baseTex); gl.deleteTexture(p.baseTex); }
        if (p.emissiveTex && !deletedTex.has(p.emissiveTex)) { deletedTex.add(p.emissiveTex); gl.deleteTexture(p.emissiveTex); }
        if (p.mrTex && !deletedTex.has(p.mrTex)) { deletedTex.add(p.mrTex); gl.deleteTexture(p.mrTex); }
        if (p.normalTex && !deletedTex.has(p.normalTex)) { deletedTex.add(p.normalTex); gl.deleteTexture(p.normalTex); }
        if (p.occTex && !deletedTex.has(p.occTex)) { deletedTex.add(p.occTex); gl.deleteTexture(p.occTex); }
      }
    }
    this.cache.clear();
    if (this.prog) { gl.deleteProgram(this.prog); this.prog = null; }
  }
}
