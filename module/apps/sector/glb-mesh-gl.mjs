// module/apps/sector/glb-mesh-gl.mjs
// Zero-dependency WebGL2 binary glTF 2.0 (.glb) parser & PBR Space-IBL mesh renderer.
// Supports Blender 5.3 exports (COLOR_0 baked cavity AO, KHR_materials_emissive_strength, PBR factors)
// AND external textured .glb assets (e.g. Meshy baseColorTexture / emissiveTexture) drop-in!

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMP_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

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

const GLB_FS = `#version 300 es
precision highp float;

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

uniform vec4 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform vec3 uEmissive;
uniform int uHasBaseTex;
uniform int uHasEmissiveTex;
uniform sampler2D uBaseTex;
uniform sampler2D uEmissiveTex;

const float PI = 3.14159265;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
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
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);

  vec4 texCol = (uHasBaseTex == 1) ? texture(uBaseTex, vUv) : vec4(1.0);
  vec3 albedo = uBaseColor.rgb * texCol.rgb * clamp(vColor, 0.18, 1.15);
  float alpha = uBaseColor.a * texCol.a;
  if (alpha < 0.05) discard;

  float rough = clamp(uRoughness, 0.08, 0.96);
  float metal = clamp(uMetallic, 0.0, 1.0);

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
  vec3 keyTint = mix(vec3(1.0, 0.96, 0.90), uStarCol, 0.36);
  vec3 direct = (kD * albedo / PI + specKey) * keyTint * (NdotL * 3.15);

  // Cool galactic fill light + rim bounce so dark armor stays sculptural from every orbit angle
  vec3 Lfill = normalize(vec3(-L.x * 0.8 + 0.25, 0.65, -L.z * 0.8 - 0.25));
  float fillDiff = max(dot(N, Lfill), 0.0);
  vec3 fillCol = mix(vec3(0.30, 0.44, 0.68), uAtmoCol, 0.24);
  vec3 fillLit = (kD * albedo / PI) * fillCol * (fillDiff * 0.92 + 0.18);

  // Procedural Space IBL specular + hemisphere diffuse ambient (modulated by baked cavity AO)
  float ao = clamp((vColor.r + vColor.g + vColor.b) * 0.3333, 0.25, 1.0);
  vec3 R = reflect(-V, N);
  vec3 envSpec = sampleSpaceEnv(R, L, keyTint, uAtmoCol, rough);
  vec3 envDiff = sampleSpaceEnv(N, L, keyTint, uAtmoCol, 0.92);
  vec3 Fenv = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(max(1e-4, 1.0 - NdotV), 5.0);
  vec3 ibl = (kD * albedo * envDiff * 0.58 + envSpec * Fenv * (1.0 - rough * 0.48) * 1.15) * ao;

  // Emissive cathedral windows, furnace cores, Necron gauss runes, and spirit-stones (with gentle life pulse)
  vec3 emis = uEmissive;
  if (uHasEmissiveTex == 1) emis *= texture(uEmissiveTex, vUv).rgb;
  float emMag = max(emis.r, max(emis.g, emis.b));
  if (emMag > 0.02) {
    emis *= (0.90 + 0.12 * sin(uTime * 2.6 + vWorldPos.x * 0.25 + vWorldPos.z * 0.25));
  }

  // Subtle Fresnel rim highlight when hovered or selected in the star system view
  float fres = pow(max(1e-4, 1.0 - NdotV), 2.8);
  vec3 rimHi = uAtmoCol * fres * (0.14 + uHighlight * 0.72);

  vec3 col = direct + fillLit + ibl + emis * 0.78 + rimHi;
  vec3 mapped = aces(col);
  // sRGB OETF to match Blender AgX/sRGB brightness for linear glTF PBR materials
  vec3 displayCol = pow(max(vec3(1e-4), mapped), vec3(1.0 / 2.2));
  outColor = vec4(displayCol, alpha);
}
`;

// ── Minimal 4×4 column-major matrix math ─────────────────────────────────────

function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Mul(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4FromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const [sx, sy, sz] = s;
  const m = new Float32Array(16);
  m[0] = (1 - (yy + zz)) * sx;
  m[1] = (xy + wz) * sx;
  m[2] = (xz - wy) * sx;
  m[3] = 0;
  m[4] = (xy - wz) * sy;
  m[5] = (1 - (xx + zz)) * sy;
  m[6] = (yz + wx) * sy;
  m[7] = 0;
  m[8] = (xz + wy) * sz;
  m[9] = (yz - wx) * sz;
  m[10] = (1 - (xx + yy)) * sz;
  m[11] = 0;
  m[12] = t[0];
  m[13] = t[1];
  m[14] = t[2];
  m[15] = 1;
  return m;
}

/** Builds a column-major T * Ry * Rx * Rz * S world model matrix. */
export function buildModelMatrix(pos, scale, rotX = 0, rotY = 0, rotZ = 0, out = new Float32Array(16)) {
  const cx = Math.cos(rotX), sx = Math.sin(rotX);
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy * sx * sz;
  const r01 = -cy * sz + sy * sx * cz;
  const r02 = sy * cx;
  const r10 = cx * sz;
  const r11 = cx * cz;
  const r12 = -sx;
  const r20 = -sy * cz + cy * sx * sz;
  const r21 = sy * sz + cy * sx * cz;
  const r22 = cy * cx;
  out[0] = r00 * scale; out[1] = r10 * scale; out[2] = r20 * scale; out[3] = 0;
  out[4] = r01 * scale; out[5] = r11 * scale; out[6] = r21 * scale; out[7] = 0;
  out[8] = r02 * scale; out[9] = r12 * scale; out[10] = r22 * scale; out[11] = 0;
  out[12] = pos[0];     out[13] = pos[1];     out[14] = pos[2];     out[15] = 1;
  return out;
}

/** Computes inverse-transpose 3×3 normal matrix (column-major) from a 4×4 matrix. */
function normalMat3FromMat4(m, out = new Float32Array(9)) {
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];
  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;
  const det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-8) {
    out.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    return out;
  }
  const inv = 1 / det;
  // Column-major inverse-transpose (cofactor matrix / det)
  out[0] = b01 * inv;
  out[1] = b11 * inv;
  out[2] = b21 * inv;
  out[3] = (-a22 * a01 + a02 * a21) * inv;
  out[4] = (a22 * a00 - a02 * a20) * inv;
  out[5] = (-a21 * a00 + a01 * a20) * inv;
  out[6] = (a12 * a01 - a02 * a11) * inv;
  out[7] = (-a12 * a00 + a02 * a10) * inv;
  out[8] = (a11 * a00 - a01 * a10) * inv;
  return out;
}

// ── Pure Binary glTF 2.0 (.glb) Parser (Node & Browser compatible) ───────────

function readAccessorFloats(gltf, binBytes, accIdx, targetComps = null) {
  const acc = gltf.accessors?.[accIdx];
  if (!acc) return null;
  const bv = gltf.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const nComp = TYPE_COMPONENTS[acc.type] || 1;
  const bpc = COMP_BYTES[acc.componentType] || 4;
  const outComps = targetComps || nComp;
  const count = acc.count || 0;
  const stride = bv.byteStride || (nComp * bpc);
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
  const out = new Float32Array(count * outComps);
  const norm = !!acc.normalized;

  for (let i = 0; i < count; i++) {
    const rowOff = baseOff + i * stride;
    for (let c = 0; c < outComps; c++) {
      if (c >= nComp) {
        out[i * outComps + c] = 1.0;
        continue;
      }
      const off = rowOff + c * bpc;
      let val = 0;
      if (acc.componentType === 5126) val = dv.getFloat32(off, true);
      else if (acc.componentType === 5121) val = norm ? dv.getUint8(off) / 255 : dv.getUint8(off);
      else if (acc.componentType === 5123) val = norm ? dv.getUint16(off, true) / 65535 : dv.getUint16(off, true);
      else if (acc.componentType === 5120) val = norm ? Math.max(-1, dv.getInt8(off) / 127) : dv.getInt8(off);
      else if (acc.componentType === 5122) val = norm ? Math.max(-1, dv.getInt16(off, true) / 32767) : dv.getInt16(off, true);
      else if (acc.componentType === 5125) val = dv.getUint32(off, true);
      out[i * outComps + c] = val;
    }
  }
  return out;
}

function readAccessorIndices(gltf, binBytes, accIdx) {
  const acc = gltf.accessors?.[accIdx];
  if (!acc) return null;
  const bv = gltf.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const bpc = COMP_BYTES[acc.componentType] || 2;
  const stride = bv.byteStride || bpc;
  const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const count = acc.count || 0;
  const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
  const useU32 = acc.componentType === 5125 || count > 65535;
  const out = useU32 ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const off = baseOff + i * stride;
    if (acc.componentType === 5125) out[i] = dv.getUint32(off, true);
    else if (acc.componentType === 5123) out[i] = dv.getUint16(off, true);
    else out[i] = dv.getUint8(off);
  }
  return { data: out, isUint32: useU32 };
}

function extractImageSpec(gltf, binBytes, texInfo) {
  if (!texInfo || texInfo.index == null) return null;
  const tex = gltf.textures?.[texInfo.index];
  if (!tex || tex.source == null) return null;
  const img = gltf.images?.[tex.source];
  if (!img || img.bufferView == null) return null;
  const bv = gltf.bufferViews?.[img.bufferView];
  if (!bv) return null;
  const off = bv.byteOffset || 0;
  const len = bv.byteLength || 0;
  return {
    bytes: binBytes.slice(off, off + len),
    mimeType: img.mimeType || "image/png"
  };
}

/**
 * Parses a binary glTF 2.0 (.glb) ArrayBuffer or Uint8Array into GPU-ready flat primitives.
 * Pure & DOM-free so unit tests can validate every exported .glb directly in Node.
 */
export function parseGlb(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new Uint8Array(input instanceof ArrayBuffer ? input : input.buffer);
  if (bytes.byteLength < 20) throw new Error("GLB too small");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  if (magic !== GLB_MAGIC || version !== 2) {
    throw new Error(`Invalid GLB header (magic=0x${magic.toString(16)}, version=${version})`);
  }

  let jsonText = null;
  let binBytes = null;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    offset += 8;
    if (offset + chunkLen > bytes.byteLength) break;
    if (chunkType === CHUNK_JSON) {
      jsonText = new TextDecoder("utf-8").decode(bytes.subarray(offset, offset + chunkLen));
    } else if (chunkType === CHUNK_BIN) {
      binBytes = bytes.subarray(offset, offset + chunkLen);
    }
    offset += chunkLen;
  }
  if (!jsonText || !binBytes) throw new Error("GLB missing JSON or BIN chunk");

  const gltf = JSON.parse(jsonText);
  const nodes = gltf.nodes || [];
  const meshes = gltf.meshes || [];
  const materials = gltf.materials || [];

  const sceneIdx = gltf.scene ?? 0;
  const rootIndices = gltf.scenes?.[sceneIdx]?.nodes || nodes.map((_, i) => i);
  const primitives = [];

  const visitNode = (nodeIdx, parentMat) => {
    const node = nodes[nodeIdx];
    if (!node) return;
    const localMat = node.matrix
      ? new Float32Array(node.matrix)
      : mat4FromTRS(node.translation, node.rotation, node.scale);
    const worldMat = mat4Mul(parentMat, localMat);

    if (node.mesh != null && meshes[node.mesh]) {
      const mesh = meshes[node.mesh];
      for (const prim of (mesh.primitives || [])) {
        if (prim.mode != null && prim.mode !== 4) continue; // TRIANGLES only
        const attrs = prim.attributes || {};
        const positions = readAccessorFloats(gltf, binBytes, attrs.POSITION, 3);
        if (!positions || positions.length < 9) continue;
        const vertCount = positions.length / 3;
        let normals = attrs.NORMAL != null ? readAccessorFloats(gltf, binBytes, attrs.NORMAL, 3) : null;
        if (!normals) {
          normals = new Float32Array(vertCount * 3);
          for (let i = 0; i < vertCount; i++) normals[i * 3 + 1] = 1;
        }
        let colors = attrs.COLOR_0 != null ? readAccessorFloats(gltf, binBytes, attrs.COLOR_0, 3) : null;
        if (!colors) {
          colors = new Float32Array(vertCount * 3);
          colors.fill(1.0);
        }
        let uvs = attrs.TEXCOORD_0 != null ? readAccessorFloats(gltf, binBytes, attrs.TEXCOORD_0, 2) : null;
        if (!uvs) uvs = new Float32Array(vertCount * 2);

        const idxInfo = prim.indices != null ? readAccessorIndices(gltf, binBytes, prim.indices) : null;
        const mat = prim.material != null ? (materials[prim.material] || {}) : {};
        const pbr = mat.pbrMetallicRoughness || {};
        const emStr = Number(mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength) || 1.0;
        const emRaw = Array.isArray(mat.emissiveFactor) ? mat.emissiveFactor : [0, 0, 0];

        primitives.push({
          worldMat,
          positions,
          normals,
          colors,
          uvs,
          indices: idxInfo?.data || null,
          indicesUint32: !!idxInfo?.isUint32,
          vertCount,
          hasColorAttr: attrs.COLOR_0 != null,
          material: {
            name: mat.name || "default",
            baseColor: Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : [0.75, 0.75, 0.78, 1.0],
            metallic: pbr.metallicFactor != null ? Number(pbr.metallicFactor) : 0.0,
            roughness: pbr.roughnessFactor != null ? Number(pbr.roughnessFactor) : 0.5,
            emissive: [emRaw[0] * emStr, emRaw[1] * emStr, emRaw[2] * emStr],
            doubleSided: !!mat.doubleSided,
            baseTex: extractImageSpec(gltf, binBytes, pbr.baseColorTexture),
            emissiveTex: extractImageSpec(gltf, binBytes, mat.emissiveTexture)
          }
        });
      }
    }

    for (const childIdx of (node.children || [])) {
      visitNode(childIdx, worldMat);
    }
  };

  const identity = mat4Identity();
  for (const rIdx of rootIndices) visitNode(rIdx, identity);

  return { primitives, meshCount: meshes.length, materialCount: materials.length };
}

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
  constructor(gl) {
    this.gl = gl;
    this.cache = new Map(); // url -> { state: 'loading'|'ready'|'error', prims: [] }
    this.disposed = false;
    this._tmpModel = new Float32Array(16);
    this._tmpNormal = new Float32Array(9);

    const vs = compileGlbShader(gl, gl.VERTEX_SHADER, GLB_VS);
    const fs = compileGlbShader(gl, gl.FRAGMENT_SHADER, GLB_FS);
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
    this.u = {};
    for (const k of [
      "uViewProj", "uModel", "uNormalMat", "uCamEye", "uLightDir", "uStarCol", "uAtmoCol",
      "uHighlight", "uTime", "uBaseColor", "uMetallic", "uRoughness", "uEmissive",
      "uHasBaseTex", "uHasEmissiveTex", "uBaseTex", "uEmissiveTex"
    ]) {
      this.u[k] = gl.getUniformLocation(prog, k);
    }
  }

  /** Triggers non-blocking fetch + GPU upload of a .glb model if not already cached. */
  ensureLoaded(url) {
    if (!url || this.disposed) return null;
    const existing = this.cache.get(url);
    if (existing) return existing;
    const entry = { state: "loading", prims: [] };
    this.cache.set(url, entry);
    fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
        return res.arrayBuffer();
      })
      .then(buf => {
        if (this.disposed) return;
        const parsed = parseGlb(buf);
        entry.prims = parsed.primitives.map(p => this._uploadPrimitive(p));
        entry.state = "ready";
      })
      .catch(err => {
        console.warn("warhammer-dbc | GLB load failed:", url, err);
        entry.state = "error";
      });
    return entry;
  }

  isReady(url) {
    const entry = this.cache.get(url);
    return entry?.state === "ready" && entry.prims.length > 0;
  }

  _uploadTextureAsync(imgSpec, isSRGB, onDone) {
    if (!imgSpec || typeof Blob !== "function" || typeof createImageBitmap !== "function") return;
    const blob = new Blob([imgSpec.bytes], { type: imgSpec.mimeType || "image/png" });
    createImageBitmap(blob).then(bmp => {
      if (this.disposed) { bmp.close?.(); return; }
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const internalFmt = isSRGB ? gl.SRGB8_ALPHA8 : gl.RGBA8;
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D, null);
      bmp.close?.();
      onDone(tex);
    }).catch(() => {});
  }

  _uploadPrimitive(prim) {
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
      emissiveTex: null
    };

    if (prim.material.baseTex) {
      this._uploadTextureAsync(prim.material.baseTex, true, tex => { gpuPrim.baseTex = tex; });
    }
    if (prim.material.emissiveTex) {
      this._uploadTextureAsync(prim.material.emissiveTex, true, tex => { gpuPrim.emissiveTex = tex; });
    }
    return gpuPrim;
  }

  /**
   * Draws a cached .glb model in true 3D perspective with hardware DEPTH_TEST enabled.
   * Returns true if drawn, false if still loading / errored.
   */
  draw(url, viewProj, modelMat, opts) {
    const entry = this.ensureLoaded(url);
    if (!entry || entry.state !== "ready" || !entry.prims.length) return false;

    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);

    gl.uniformMatrix4fv(this.u.uViewProj, false, viewProj);
    gl.uniform3fv(this.u.uCamEye, opts.camEye);
    gl.uniform3fv(this.u.uLightDir, opts.lightDir);
    gl.uniform3fv(this.u.uStarCol, opts.starCol);
    gl.uniform3fv(this.u.uAtmoCol, opts.atmoCol);
    gl.uniform1f(this.u.uHighlight, opts.highlight || 0);
    gl.uniform1f(this.u.uTime, opts.time || 0);
    gl.uniform1i(this.u.uBaseTex, 0);
    gl.uniform1i(this.u.uEmissiveTex, 1);

    for (let i = 0; i < entry.prims.length; i++) {
      const p = entry.prims[i];
      const worldM = mat4Mul(modelMat, p.nodeMat, this._tmpModel);
      const normM = normalMat3FromMat4(worldM, this._tmpNormal);

      if (p.mat.doubleSided) gl.disable(gl.CULL_FACE);
      else { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }

      gl.uniformMatrix4fv(this.u.uModel, false, worldM);
      gl.uniformMatrix3fv(this.u.uNormalMat, false, normM);
      gl.uniform4fv(this.u.uBaseColor, p.mat.baseColor);
      gl.uniform1f(this.u.uMetallic, p.mat.metallic);
      gl.uniform1f(this.u.uRoughness, p.mat.roughness);
      gl.uniform3fv(this.u.uEmissive, p.mat.emissive);

      if (p.baseTex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, p.baseTex);
        gl.uniform1i(this.u.uHasBaseTex, 1);
      } else {
        gl.uniform1i(this.u.uHasBaseTex, 0);
      }
      if (p.emissiveTex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, p.emissiveTex);
        gl.uniform1i(this.u.uHasEmissiveTex, 1);
      } else {
        gl.uniform1i(this.u.uHasEmissiveTex, 0);
      }

      gl.bindVertexArray(p.vao);
      if (p.ibo) gl.drawElements(gl.TRIANGLES, p.indexCount, p.indexType, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, p.vertCount);
    }

    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    for (const entry of this.cache.values()) {
      for (const p of (entry.prims || [])) {
        if (p.vao) gl.deleteVertexArray(p.vao);
        for (const b of (p.bufs || [])) gl.deleteBuffer(b);
        if (p.ibo) gl.deleteBuffer(p.ibo);
        if (p.baseTex) gl.deleteTexture(p.baseTex);
        if (p.emissiveTex) gl.deleteTexture(p.emissiveTex);
      }
    }
    this.cache.clear();
    if (this.prog) { gl.deleteProgram(this.prog); this.prog = null; }
  }
}
