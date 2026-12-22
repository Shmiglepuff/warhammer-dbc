// module/apps/sector/webgl/glb-parser.mjs
// Pure zero-dependency 4x4/3x3 matrix math, binary glTF 2.0 (.glb) parser, and LRU raw buffer fetch cache.

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMP_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

// ── Minimal 4×4 column-major matrix math ─────────────────────────────────────

export function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mat4Mul(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4FromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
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

/**
 * Builds a column-major T * Rx(tiltX) * Rz(tiltZ) * Ry(spinY) * S matrix.
 * Spins a planet, station, or wreck cleanly around its own tilted local Y axis with zero precession wobble.
 */
export function buildAxialModelMatrix(pos, scale, tiltX = 0, tiltZ = 0, spinY = 0, out = new Float32Array(16)) {
  const ca = Math.cos(tiltX), sa = Math.sin(tiltX);
  const cg = Math.cos(tiltZ), sg = Math.sin(tiltZ);
  const cb = Math.cos(spinY), sb = Math.sin(spinY);
  // R = Rx(tiltX) * Rz(tiltZ) * Ry(spinY); column 1 (local +Y spin axis) is invariant to spinY
  const r00 = cg * cb;
  const r10 = ca * sg * cb + sa * sb;
  const r20 = sa * sg * cb - ca * sb;
  const r01 = -sg;
  const r11 = ca * cg;
  const r21 = sa * cg;
  const r02 = cg * sb;
  const r12 = ca * sg * sb - sa * cb;
  const r22 = sa * sg * sb + ca * cb;
  out[0] = r00 * scale; out[1] = r10 * scale; out[2] = r20 * scale; out[3] = 0;
  out[4] = r01 * scale; out[5] = r11 * scale; out[6] = r21 * scale; out[7] = 0;
  out[8] = r02 * scale; out[9] = r12 * scale; out[10] = r22 * scale; out[11] = 0;
  out[12] = pos[0];     out[13] = pos[1];     out[14] = pos[2];     out[15] = 1;
  return out;
}

/**
 * Builds a column-major T * Ry(yaw) * Rz(pitch) * Rx(roll) * S matrix for starships whose bow faces local -X,
 * dorsal spire faces +Y, and starboard faces -Z.
 * - yaw = atan2(dz, -dx) aligns bow (-X) directly along world velocity (dx, 0, dz).
 * - pitch = -atan2(dy, horizLen) raises bow when climbing (dy > 0) and dips bow when descending (dy < 0).
 * - roll < 0 banks starboard (-Z) down into a clockwise/right turn; roll > 0 banks port (+Z) down.
 */
export function buildShipModelMatrix(pos, scale, yaw = 0, pitch = 0, roll = 0, out = new Float32Array(16)) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry(yaw) * Rz(pitch) * Rx(roll)
  const r00 = cy * cp;
  const r10 = sp;
  const r20 = -sy * cp;
  const r01 = -cy * sp * cr + sy * sr;
  const r11 = cp * cr;
  const r21 = sy * sp * cr + cy * sr;
  const r02 = cy * sp * sr + sy * cr;
  const r12 = -cp * sr;
  const r22 = -sy * sp * sr + cy * cr;
  out[0] = r00 * scale; out[1] = r10 * scale; out[2] = r20 * scale; out[3] = 0;
  out[4] = r01 * scale; out[5] = r11 * scale; out[6] = r21 * scale; out[7] = 0;
  out[8] = r02 * scale; out[9] = r12 * scale; out[10] = r22 * scale; out[11] = 0;
  out[12] = pos[0];     out[13] = pos[1];     out[14] = pos[2];     out[15] = 1;
  return out;
}

/** Computes inverse-transpose 3×3 normal matrix (column-major) from a 4×4 matrix. */
export function normalMat3FromMat4(m, out = new Float32Array(9)) {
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

const _IS_LITTLE_ENDIAN = (() => {
  const b = new ArrayBuffer(4);
  new Uint32Array(b)[0] = 0x04030201;
  return new Uint8Array(b)[0] === 0x01;
})();

// Общий ограниченный LRU-кэш сырых .glb ArrayBuffer между рендерерами/вкладками (до 64 МБ),
// плюс дедупликация одновременных fetch — повторное открытие карты или диорамы мгновенно!
const _RAW_GLB_MAX_BYTES = 64 * 1024 * 1024;
const _RAW_GLB_CACHE = new Map(); // url -> ArrayBuffer (порядок вставки = LRU)
let _rawGlbBytes = 0;
const _INFLIGHT_GLB_FETCH = new Map(); // url -> Promise<ArrayBuffer>

export function fetchGlbArrayBufferCached(url) {
  const hit = _RAW_GLB_CACHE.get(url);
  if (hit) {
    _RAW_GLB_CACHE.delete(url);
    _RAW_GLB_CACHE.set(url, hit);
    return Promise.resolve(hit);
  }
  const inflight = _INFLIGHT_GLB_FETCH.get(url);
  if (inflight) return inflight;
  const p = fetch(url)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
      return res.arrayBuffer();
    })
    .then(buf => {
      const sz = buf?.byteLength || 0;
      if (sz > 0 && sz <= _RAW_GLB_MAX_BYTES * 0.5) {
        while (_rawGlbBytes + sz > _RAW_GLB_MAX_BYTES && _RAW_GLB_CACHE.size > 0) {
          const oldestKey = _RAW_GLB_CACHE.keys().next().value;
          const oldBuf = _RAW_GLB_CACHE.get(oldestKey);
          _RAW_GLB_CACHE.delete(oldestKey);
          _rawGlbBytes = Math.max(0, _rawGlbBytes - (oldBuf?.byteLength || 0));
        }
        _RAW_GLB_CACHE.set(url, buf);
        _rawGlbBytes += sz;
      }
      return buf;
    })
    .finally(() => {
      _INFLIGHT_GLB_FETCH.delete(url);
    });
  _INFLIGHT_GLB_FETCH.set(url, p);
  return p;
}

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
  const absOff = binBytes.byteOffset + baseOff;

  // Быстрый SIMD-путь (в ~15× быстрее DataView): плотный Float32 или квантованные INT16/UINT16/INT8/UINT8 буферы
  if (_IS_LITTLE_ENDIAN && acc.componentType === 5126 && stride === nComp * 4 && outComps === nComp && (absOff & 3) === 0) {
    const total = count * nComp;
    if (baseOff + total * 4 <= binBytes.byteLength) {
      return new Float32Array(binBytes.buffer, absOff, total).slice();
    }
  }
  const norm = !!acc.normalized;
  if (_IS_LITTLE_ENDIAN && norm && count > 0) {
    if (acc.componentType === 5122 && nComp === 3 && outComps === 3 && stride === 8 && (absOff & 1) === 0 && baseOff + count * 8 <= binBytes.byteLength) {
      const src = new Int16Array(binBytes.buffer, absOff, count * 4);
      const out = new Float32Array(count * 3);
      const inv = 1 / 32767;
      for (let i = 0, si = 0, di = 0; i < count; i++, si += 4, di += 3) {
        const x = src[si] * inv, y = src[si + 1] * inv, z = src[si + 2] * inv;
        out[di] = x < -1 ? -1 : x;
        out[di + 1] = y < -1 ? -1 : y;
        out[di + 2] = z < -1 ? -1 : z;
      }
      return out;
    }
    if (acc.componentType === 5120 && nComp === 3 && outComps === 3 && stride === 4 && baseOff + count * 4 <= binBytes.byteLength) {
      const src = new Int8Array(binBytes.buffer, absOff, count * 4);
      const out = new Float32Array(count * 3);
      const inv = 1 / 127;
      for (let i = 0, si = 0, di = 0; i < count; i++, si += 4, di += 3) {
        const x = src[si] * inv, y = src[si + 1] * inv, z = src[si + 2] * inv;
        out[di] = x < -1 ? -1 : x;
        out[di + 1] = y < -1 ? -1 : y;
        out[di + 2] = z < -1 ? -1 : z;
      }
      return out;
    }
    if (acc.componentType === 5123 && nComp === 2 && outComps === 2 && stride === 4 && (absOff & 1) === 0 && baseOff + count * 4 <= binBytes.byteLength) {
      const src = new Uint16Array(binBytes.buffer, absOff, count * 2);
      const out = new Float32Array(count * 2);
      const inv = 1 / 65535;
      for (let i = 0; i < src.length; i++) out[i] = src[i] * inv;
      return out;
    }
    if (acc.componentType === 5121 && nComp === 4 && outComps === 3 && stride === 4 && baseOff + count * 4 <= binBytes.byteLength) {
      const src = new Uint8Array(binBytes.buffer, absOff, count * 4);
      const out = new Float32Array(count * 3);
      const inv = 1 / 255;
      for (let i = 0, si = 0, di = 0; i < count; i++, si += 4, di += 3) {
        out[di] = src[si] * inv;
        out[di + 1] = src[si + 1] * inv;
        out[di + 2] = src[si + 2] * inv;
      }
      return out;
    }
  }

  const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
  const out = new Float32Array(count * outComps);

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
  const absOff = binBytes.byteOffset + baseOff;
  const count = acc.count || 0;
  const useU32 = acc.componentType === 5125 || count > 65535;

  // Быстрый SIMD-путь для плотных Uint16 / Uint32 индексных буферов
  if (_IS_LITTLE_ENDIAN && stride === bpc) {
    if (acc.componentType === 5125 && useU32 && (absOff & 3) === 0 && baseOff + count * 4 <= binBytes.byteLength) {
      return { data: new Uint32Array(binBytes.buffer, absOff, count).slice(), isUint32: true };
    }
    if (acc.componentType === 5123 && !useU32 && (absOff & 1) === 0 && baseOff + count * 2 <= binBytes.byteLength) {
      return { data: new Uint16Array(binBytes.buffer, absOff, count).slice(), isUint32: false };
    }
  }

  const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
  const out = useU32 ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const off = baseOff + i * stride;
    if (acc.componentType === 5125) out[i] = dv.getUint32(off, true);
    else if (acc.componentType === 5123) out[i] = dv.getUint16(off, true);
    else out[i] = dv.getUint8(off);
  }
  return { data: out, isUint32: useU32 };
}

function extractImageSpec(gltf, binBytes, texInfo, imgCache) {
  if (!texInfo || texInfo.index == null) return null;
  const tex = gltf.textures?.[texInfo.index];
  if (!tex) return null;
  const imgIdx = tex.extensions?.EXT_texture_webp?.source ?? tex.source;
  if (imgIdx == null) return null;
  if (imgCache?.has(imgIdx)) return imgCache.get(imgIdx);
  const img = gltf.images?.[imgIdx];
  if (!img || img.bufferView == null) return null;
  const bv = gltf.bufferViews?.[img.bufferView];
  if (!bv) return null;
  const off = bv.byteOffset || 0;
  const len = bv.byteLength || 0;
  const spec = {
    imageIndex: imgIdx,
    bytes: binBytes.slice(off, off + len),
    mimeType: img.mimeType || "image/png"
  };
  imgCache?.set(imgIdx, spec);
  return spec;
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
  const imgCache = new Map();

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
        // The GLB pass uses one UV buffer. Bake only a transform shared by every
        // sampled texture, never a base-color transform onto a different normal map.
        const textures = [pbr.baseColorTexture, pbr.metallicRoughnessTexture,
          mat.normalTexture, mat.occlusionTexture, mat.emissiveTexture].filter(Boolean);
        const transforms = textures.map(t => t.extensions?.KHR_texture_transform);
        const tx = transforms[0];
        if (tx && textures.every((t, i) => (transforms[i]?.texCoord ?? t.texCoord ?? 0) === 0
            && JSON.stringify(transforms[i]) === JSON.stringify(tx))) {
          const [sx, sy] = tx.scale || [1, 1], [ox, oy] = tx.offset || [0, 0];
          const cos = Math.cos(tx.rotation || 0), sin = Math.sin(tx.rotation || 0);
          uvs = uvs.slice();
          for (let k = 0; k < uvs.length; k += 2) {
            const x = uvs[k] * sx, y = uvs[k + 1] * sy;
            uvs[k] = ox + cos * x - sin * y;
            uvs[k + 1] = oy + sin * x + cos * y;
          }
        }
        const emStr = Number(mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength) || 1.0;
        const emRaw = Array.isArray(mat.emissiveFactor) ? mat.emissiveFactor : [0, 0, 0];

        const baseTex = extractImageSpec(gltf, binBytes, pbr.baseColorTexture, imgCache);
        const mrTex = extractImageSpec(gltf, binBytes, pbr.metallicRoughnessTexture, imgCache);
        const normalTex = extractImageSpec(gltf, binBytes, mat.normalTexture, imgCache);
        const occTex = extractImageSpec(gltf, binBytes, mat.occlusionTexture, imgCache);
        const emissiveTex = extractImageSpec(gltf, binBytes, mat.emissiveTexture, imgCache);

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
            baseColor: Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : (baseTex ? [1.0, 1.0, 1.0, 1.0] : [0.75, 0.75, 0.78, 1.0]),
            metallic: pbr.metallicFactor != null ? Number(pbr.metallicFactor) : (mrTex ? 1.0 : 0.0),
            roughness: pbr.roughnessFactor != null ? Number(pbr.roughnessFactor) : (mrTex ? 1.0 : 0.5),
            emissive: [emRaw[0] * emStr, emRaw[1] * emStr, emRaw[2] * emStr],
            normalScale: mat.normalTexture?.scale != null ? Number(mat.normalTexture.scale) : 1.0,
            occStrength: mat.occlusionTexture?.strength != null ? Number(mat.occlusionTexture.strength) : 1.0,
            doubleSided: !!mat.doubleSided,
            baseTex,
            mrTex,
            normalTex,
            occTex,
            emissiveTex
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
