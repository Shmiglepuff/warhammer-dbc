// tools/build-faction-wrecks.mjs
// Генератор 7 процедурных PBR 3D-моделей фракционных остовов кораблей (.glb, glTF 2.0)
// для «Поля битвы / Кладбища флотов» (Imperial, Chaos, Aeldari, Drukhari, Ork, Necron, Tyranid).
// Каждая модель: 3 PBR-материала (корпус, отделка, светящийся разлом/реактор),
// запечённое cavity AO в COLOR_0, нормализованный радиус 1.0, размер ~15–35 КБ.

import fs from "node:fs";
import path from "node:path";
import { parseGlb } from "../module/apps/sector/webgl/glb-parser.mjs";

const OUT_DIR = path.join(process.cwd(), "assets", "sector", "models", "wrecks");

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class MeshBuilder {
  constructor(materials) {
    this.materials = materials;
    this.prims = materials.map(() => ({ pos: [], nor: [], col: [], idx: [] }));
  }

  _transformPt(p, xf) {
    let [x, y, z] = p;
    if (xf.sx != null) x *= xf.sx;
    if (xf.sy != null) y *= xf.sy;
    if (xf.sz != null) z *= xf.sz;
    if (xf.rx) {
      const c = Math.cos(xf.rx), s = Math.sin(xf.rx);
      const ny = y * c - z * s, nz = y * s + z * c;
      y = ny; z = nz;
    }
    if (xf.ry) {
      const c = Math.cos(xf.ry), s = Math.sin(xf.ry);
      const nx = x * c + z * s, nz = -x * s + z * c;
      x = nx; z = nz;
    }
    if (xf.rz) {
      const c = Math.cos(xf.rz), s = Math.sin(xf.rz);
      const nx = x * c - y * s, ny = x * s + y * c;
      x = nx; y = ny;
    }
    return [x + (xf.tx || 0), y + (xf.ty || 0), z + (xf.tz || 0)];
  }

  addTri(matIdx, a, b, c, aoA = 1, aoB = 1, aoC = 1) {
    const pr = this.prims[matIdx];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-8) return;
    nx /= nl; ny /= nl; nz /= nl;
    const base = pr.pos.length / 3;
    for (const [pt, ao] of [[a, aoA], [b, aoB], [c, aoC]]) {
      pr.pos.push(pt[0], pt[1], pt[2]);
      pr.nor.push(nx, ny, nz);
      const cVal = Math.max(0.28, Math.min(1.0, ao));
      pr.col.push(Math.round(cVal * 255), Math.round(cVal * 255), Math.round(cVal * 255), 255);
    }
    pr.idx.push(base, base + 1, base + 2);
  }

  addQuad(matIdx, a, b, c, d, ao = [1, 1, 1, 1]) {
    this.addTri(matIdx, a, b, c, ao[0], ao[1], ao[2]);
    this.addTri(matIdx, a, c, d, ao[0], ao[2], ao[3]);
  }

  /** Tapered box along X (from -len/2 to +len/2) with independent front/back width & height. */
  addTaperedHull(matIdx, { len = 1, w0 = 0.25, h0 = 0.2, w1 = 0.25, h1 = 0.2, yOff0 = 0, yOff1 = 0, ao = 0.85, ...xf } = {}) {
    const x0 = -len * 0.5, x1 = len * 0.5;
    const p = [
      [x0, yOff0 - h0 * 0.5, -w0 * 0.5], // 0
      [x0, yOff0 - h0 * 0.5,  w0 * 0.5], // 1
      [x0, yOff0 + h0 * 0.5,  w0 * 0.5], // 2
      [x0, yOff0 + h0 * 0.5, -w0 * 0.5], // 3
      [x1, yOff1 - h1 * 0.5, -w1 * 0.5], // 4
      [x1, yOff1 - h1 * 0.5,  w1 * 0.5], // 5
      [x1, yOff1 + h1 * 0.5,  w1 * 0.5], // 6
      [x1, yOff1 + h1 * 0.5, -w1 * 0.5]  // 7
    ].map(pt => this._transformPt(pt, xf));
    const hi = Math.min(1, ao + 0.12), lo = Math.max(0.35, ao - 0.18);
    this.addQuad(matIdx, p[0], p[3], p[2], p[1], [lo, hi, hi, lo]); // front (-X)
    this.addQuad(matIdx, p[4], p[5], p[6], p[7], [lo, lo, hi, hi]); // back (+X)
    this.addQuad(matIdx, p[3], p[7], p[6], p[2], [hi, hi, hi, hi]); // top (+Y)
    this.addQuad(matIdx, p[0], p[1], p[5], p[4], [lo, lo, lo, lo]); // bottom (-Y)
    this.addQuad(matIdx, p[1], p[2], p[6], p[5], [lo, hi, hi, lo]); // port (+Z)
    this.addQuad(matIdx, p[4], p[7], p[3], p[0], [lo, hi, hi, lo]); // star (-Z)
  }

  /** Cylinder/cone along X axis. */
  addCylinderX(matIdx, { len = 0.5, r0 = 0.12, r1 = 0.12, segs = 10, ao = 0.85, ...xf } = {}) {
    const x0 = -len * 0.5, x1 = len * 0.5;
    const ring0 = [], ring1 = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring0.push(this._transformPt([x0, ca * r0, sa * r0], xf));
      ring1.push(this._transformPt([x1, ca * r1, sa * r1], xf));
    }
    const c0 = this._transformPt([x0, 0, 0], xf);
    const c1 = this._transformPt([x1, 0, 0], xf);
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      this.addQuad(matIdx, ring0[i], ring0[ni], ring1[ni], ring1[i], [ao, ao, ao, ao]);
      if (r0 > 1e-4) this.addTri(matIdx, c0, ring0[ni], ring0[i], ao * 0.85, ao, ao);
      if (r1 > 1e-4) this.addTri(matIdx, c1, ring1[i], ring1[ni], ao * 0.85, ao, ao);
    }
  }

  /** Curved crescent wing / rib arc in XZ plane. */
  addArcRibbon(matIdx, {
    radius = 0.65, startAng = -1.2, endAng = 1.2, segs = 12,
    thick0 = 0.08, thick1 = 0.02, height0 = 0.06, height1 = 0.02,
    ao = 0.9, ...xf
  } = {}) {
    const rings = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = startAng + (endAng - startAng) * t;
      const edgeFade = Math.sin(t * Math.PI);
      const w = thick1 + (thick0 - thick1) * edgeFade;
      const h = height1 + (height0 - height1) * edgeFade;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rIn = radius - w * 0.5, rOut = radius + w * 0.5;
      rings.push([
        this._transformPt([ca * rIn, -h * 0.5, sa * rIn], xf),
        this._transformPt([ca * rOut, -h * 0.5, sa * rOut], xf),
        this._transformPt([ca * rOut,  h * 0.5, sa * rOut], xf),
        this._transformPt([ca * rIn,  h * 0.5, sa * rIn], xf)
      ]);
    }
    for (let i = 0; i < segs; i++) {
      const a = rings[i], b = rings[i + 1];
      this.addQuad(matIdx, a[3], a[2], b[2], b[3], [ao, ao, ao, ao]);
      this.addQuad(matIdx, a[0], b[0], b[1], a[1], [ao * 0.7, ao * 0.7, ao * 0.7, ao * 0.7]);
      this.addQuad(matIdx, a[1], b[1], b[2], a[2], [ao * 0.85, ao * 0.85, ao, ao]);
      this.addQuad(matIdx, a[3], b[3], b[0], a[0], [ao, ao, ao * 0.7, ao * 0.7]);
    }
  }

  /** Scatter detached jagged debris plates near a hull breach. */
  addDebrisShards(matIdx, count, center, spread, seed) {
    const rnd = makeRng(seed);
    for (let i = 0; i < count; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = (0.18 + rnd() * 0.82) * spread;
      const y = (rnd() - 0.5) * spread * 0.65;
      this.addTaperedHull(matIdx, {
        len: 0.07 + rnd() * 0.14,
        w0: 0.04 + rnd() * 0.09,
        w1: 0.015 + rnd() * 0.05,
        h0: 0.014 + rnd() * 0.025,
        h1: 0.01,
        tx: center[0] + Math.cos(ang) * rad,
        ty: center[1] + y,
        tz: center[2] + Math.sin(ang) * rad,
        rx: rnd() * Math.PI,
        ry: rnd() * Math.PI,
        rz: rnd() * Math.PI,
        ao: 0.72 + rnd() * 0.25
      });
    }
  }

  normalizeAndPackGlb() {
    // 1. Center & normalize to unit bounding radius (1.0)
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const pr of this.prims) {
      for (let i = 0; i < pr.pos.length; i += 3) {
        const x = pr.pos[i], y = pr.pos[i + 1], z = pr.pos[i + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
    let maxR = 1e-6;
    for (const pr of this.prims) {
      for (let i = 0; i < pr.pos.length; i += 3) {
        const r = Math.hypot(pr.pos[i] - cx, pr.pos[i + 1] - cy, pr.pos[i + 2] - cz);
        if (r > maxR) maxR = r;
      }
    }
    const invR = 1 / maxR;

    const chunks = [];
    let byteOffset = 0;
    const bufferViews = [];
    const accessors = [];
    const gltfPrimitives = [];

    const pushBuf = (typedArr, target) => {
      const raw = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
      const pad = (4 - (raw.length % 4)) % 4;
      const bvIdx = bufferViews.length;
      bufferViews.push({ buffer: 0, byteOffset, byteLength: raw.length, ...(target ? { target } : {}) });
      chunks.push(raw);
      if (pad) chunks.push(Buffer.alloc(pad));
      byteOffset += raw.length + pad;
      return bvIdx;
    };

    for (let mi = 0; mi < this.prims.length; mi++) {
      const pr = this.prims[mi];
      const vCount = pr.pos.length / 3;
      if (!vCount || !pr.idx.length) continue;

      const posArr = new Float32Array(pr.pos.length);
      const pMin = [Infinity, Infinity, Infinity];
      const pMax = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pr.pos.length; i += 3) {
        const x = (pr.pos[i] - cx) * invR;
        const y = (pr.pos[i + 1] - cy) * invR;
        const z = (pr.pos[i + 2] - cz) * invR;
        posArr[i] = x; posArr[i + 1] = y; posArr[i + 2] = z;
        if (x < pMin[0]) pMin[0] = x; if (x > pMax[0]) pMax[0] = x;
        if (y < pMin[1]) pMin[1] = y; if (y > pMax[1]) pMax[1] = y;
        if (z < pMin[2]) pMin[2] = z; if (z > pMax[2]) pMax[2] = z;
      }
      // Quantize normals to INT8 (stride 4) & colors to UINT8 RGBA, indices to UINT16
      const norArr = new Int8Array(vCount * 4);
      for (let i = 0; i < vCount; i++) {
        norArr[i * 4]     = Math.max(-127, Math.min(127, Math.round(pr.nor[i * 3] * 127)));
        norArr[i * 4 + 1] = Math.max(-127, Math.min(127, Math.round(pr.nor[i * 3 + 1] * 127)));
        norArr[i * 4 + 2] = Math.max(-127, Math.min(127, Math.round(pr.nor[i * 3 + 2] * 127)));
        norArr[i * 4 + 3] = 0;
      }
      const colArr = new Uint8Array(pr.col);
      const idxArr = new Uint16Array(pr.idx);

      const posBv = pushBuf(posArr, 34962);
      const norBv = pushBuf(norArr, 34962);
      bufferViews[norBv].byteStride = 4;
      const colBv = pushBuf(colArr, 34962);
      const idxBv = pushBuf(idxArr, 34963);

      const posAcc = accessors.length;
      accessors.push({ bufferView: posBv, componentType: 5126, count: vCount, type: "VEC3", min: pMin, max: pMax });
      const norAcc = accessors.length;
      accessors.push({ bufferView: norBv, componentType: 5120, normalized: true, count: vCount, type: "VEC3" });
      const colAcc = accessors.length;
      accessors.push({ bufferView: colBv, componentType: 5121, normalized: true, count: vCount, type: "VEC4" });
      const idxAcc = accessors.length;
      accessors.push({ bufferView: idxBv, componentType: 5123, count: idxArr.length, type: "SCALAR" });

      gltfPrimitives.push({
        attributes: { POSITION: posAcc, NORMAL: norAcc, COLOR_0: colAcc },
        indices: idxAcc,
        material: mi
      });
    }

    const binBuf = Buffer.concat(chunks);
    const gltf = {
      asset: { version: "2.0", generator: "warhammer-dbc/build-faction-wrecks" },
      extensionsUsed: ["KHR_materials_emissive_strength"],
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: gltfPrimitives }],
      materials: this.materials,
      buffers: [{ byteLength: binBuf.length }],
      bufferViews,
      accessors
    };

    const jsonRaw = Buffer.from(JSON.stringify(gltf), "utf8");
    const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
    const jsonBuf = jsonPad ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;
    const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;

    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(totalLen, 8);

    const jsonHdr = Buffer.alloc(8);
    jsonHdr.writeUInt32LE(jsonBuf.length, 0);
    jsonHdr.writeUInt32LE(0x4e4f534a, 4);

    const binHdr = Buffer.alloc(8);
    binHdr.writeUInt32LE(binBuf.length, 0);
    binHdr.writeUInt32LE(0x004e4942, 4);

    return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]);
  }
}

function mat(base, metallic, roughness, emissive = null, emStrength = 2.4) {
  const m = {
    pbrMetallicRoughness: {
      baseColorFactor: [...base, 1],
      metallicFactor: metallic,
      roughnessFactor: roughness
    }
  };
  if (emissive) {
    m.emissiveFactor = emissive;
    m.extensions = { KHR_materials_emissive_strength: { emissiveStrength: emStrength } };
  }
  return m;
}

// 1. IMPERIAL CRUISER WRECK: snapped gothic cathedral prow + exposed amber reactor ribs
function buildImperialWreck() {
  const b = new MeshBuilder([
    mat([0.28, 0.31, 0.35], 0.72, 0.46),              // 0: gunmetal hull
    mat([0.74, 0.60, 0.32], 0.85, 0.34),              // 1: gothic brass prow/ribs
    mat([1.0, 0.58, 0.18], 0.1, 0.6, [1.0, 0.52, 0.14], 2.8) // 2: glowing breach
  ]);
  // Forward prow section (tilted slightly from break)
  b.addTaperedHull(0, { len: 0.92, w0: 0.16, h0: 0.24, w1: 0.34, h1: 0.30, tx: -0.44, rz: 0.12 });
  b.addTaperedHull(1, { len: 0.36, w0: 0.05, h0: 0.28, w1: 0.20, h1: 0.26, tx: -0.88, ty: -0.04, rz: 0.12 }); // armored ram prow
  b.addTaperedHull(1, { len: 0.46, w0: 0.20, h0: 0.18, w1: 0.24, h1: 0.22, tx: -0.34, ty: 0.19, rz: 0.12 }); // cathedral bridge
  b.addTaperedHull(1, { len: 0.10, w0: 0.05, h0: 0.24, w1: 0.07, h1: 0.24, tx: -0.26, ty: 0.34, rz: 0.12 }); // command spire
  // Torn stern section (drifting & canted opposite way)
  b.addTaperedHull(0, { len: 0.78, w0: 0.30, h0: 0.28, w1: 0.24, h1: 0.24, tx: 0.56, ty: -0.05, tz: 0.08, rz: -0.18, ry: 0.16 });
  for (const ez of [-0.11, 0.0, 0.11]) {
    b.addCylinderX(0, { len: 0.26, r0: 0.06, r1: 0.085, tx: 0.96, ty: -0.09, tz: 0.08 + ez, rz: -0.18, ry: 0.16 });
  }
  // Glowing cracked plasma core & gun-deck ribs inside the snap
  b.addTaperedHull(2, { len: 0.22, w0: 0.16, h0: 0.16, w1: 0.14, h1: 0.14, tx: 0.08, ty: 0.01, tz: 0.03 });
  b.addDebrisShards(0, 11, [0.06, 0.02, 0.04], 0.48, 101);
  b.addDebrisShards(1, 5, [0.04, 0.05, 0.02], 0.38, 102);
  return b.normalizeAndPackGlb();
}

// 2. CHAOS CRUISER WRECK: swept-forward spiked crescent prow + crimson warp wound
function buildChaosWreck() {
  const b = new MeshBuilder([
    mat([0.19, 0.15, 0.20], 0.76, 0.42),
    mat([0.62, 0.42, 0.24], 0.84, 0.36),
    mat([1.0, 0.18, 0.36], 0.1, 0.5, [1.0, 0.16, 0.34], 3.2)
  ]);
  b.addTaperedHull(0, { len: 1.05, w0: 0.12, h0: 0.20, w1: 0.36, h1: 0.24, tx: -0.25, rz: -0.08 });
  // Swept crescent chaos prow blades
  b.addTaperedHull(1, { len: 0.52, w0: 0.05, h0: 0.07, w1: 0.12, h1: 0.12, tx: -0.68, tz: 0.24, ry: -0.45, rz: -0.08 });
  b.addTaperedHull(1, { len: 0.44, w0: 0.05, h0: 0.07, w1: 0.11, h1: 0.12, tx: -0.62, tz: -0.22, ry: 0.48, rx: 0.22 }); // bent/broken wing
  // Serrated dorsal spikes
  for (let i = 0; i < 4; i++) {
    b.addTaperedHull(1, { len: 0.08, w0: 0.04, h0: 0.22 - i * 0.02, w1: 0.02, h1: 0.04, tx: -0.45 + i * 0.22, ty: 0.20, rz: 0.28 });
  }
  // Shattered stern drifting off
  b.addTaperedHull(0, { len: 0.58, w0: 0.28, h0: 0.22, w1: 0.18, h1: 0.18, tx: 0.62, ty: 0.08, tz: -0.09, rz: 0.24, ry: -0.20 });
  b.addCylinderX(2, { len: 0.24, r0: 0.09, r1: 0.06, tx: 0.24, ty: 0.03, tz: -0.02, rz: 0.15 });
  b.addDebrisShards(0, 12, [0.22, 0.04, -0.04], 0.52, 201);
  return b.normalizeAndPackGlb();
}

// 3. AELDARI CRAFTWORLD WRECK: sleek wraithbone keel split in two + broken solar-sail fins
function buildAeldariWreck() {
  const b = new MeshBuilder([
    mat([0.84, 0.80, 0.70], 0.22, 0.34),              // wraithbone ivory
    mat([0.22, 0.68, 0.62], 0.42, 0.30),              // turquoise/emerald sails
    mat([0.38, 0.96, 1.0], 0.1, 0.4, [0.34, 0.94, 1.0], 2.8) // spirit-stone cyan
  ]);
  // Graceful slender needle fore-keel
  b.addTaperedHull(0, { len: 1.08, w0: 0.03, h0: 0.06, w1: 0.18, h1: 0.14, tx: -0.38, rz: 0.08 });
  // Swept dorsal & ventral solar sails (one snapped sideways)
  b.addArcRibbon(1, { radius: 0.52, startAng: -0.8, endAng: 1.0, thick0: 0.14, height0: 0.025, tx: -0.10, ty: 0.18, rx: 1.15, rz: 0.25 });
  b.addArcRibbon(1, { radius: 0.46, startAng: -0.7, endAng: 0.85, thick0: 0.11, height0: 0.022, tx: 0.08, ty: -0.14, tz: 0.16, rx: -0.95, ry: 0.4 });
  // Detached aft wraithbone fin section
  b.addTaperedHull(0, { len: 0.56, w0: 0.14, h0: 0.11, w1: 0.06, h1: 0.08, tx: 0.58, ty: -0.06, tz: -0.10, ry: -0.35, rz: -0.20 });
  b.addCylinderX(2, { len: 0.20, r0: 0.055, r1: 0.03, tx: 0.18, ty: 0.01, tz: -0.02 });
  b.addDebrisShards(0, 9, [0.16, 0.02, 0.0], 0.46, 301);
  b.addDebrisShards(1, 6, [0.05, 0.14, 0.08], 0.44, 302);
  return b.normalizeAndPackGlb();
}

// 4. DRUKHARI CORSAIR WRECK: obsidian needle + asymmetric razor scythe-blades + violet wound
function buildDrukhariWreck() {
  const b = new MeshBuilder([
    mat([0.14, 0.12, 0.20], 0.65, 0.28),              // dark obsidian hull
    mat([0.46, 0.34, 0.56], 0.78, 0.26),              // razor metal blades
    mat([0.78, 0.28, 1.0], 0.1, 0.4, [0.76, 0.26, 1.0], 3.0) // darklight core
  ]);
  b.addTaperedHull(0, { len: 1.24, w0: 0.025, h0: 0.05, w1: 0.16, h1: 0.11, tx: -0.26, rz: -0.06 });
  // Sharp forward-swept scythe blades
  b.addTaperedHull(1, { len: 0.78, w0: 0.02, h0: 0.03, w1: 0.16, h1: 0.02, tx: -0.10, tz: 0.26, ry: -0.62, rx: 0.18 });
  b.addTaperedHull(1, { len: 0.55, w0: 0.02, h0: 0.025, w1: 0.13, h1: 0.02, tx: 0.22, ty: -0.12, tz: -0.30, ry: 0.85, rz: 0.42 }); // torn off blade
  b.addTaperedHull(1, { len: 0.48, w0: 0.02, h0: 0.26, w1: 0.03, h1: 0.04, tx: 0.08, ty: 0.18, rz: -0.35 }); // dorsal fin
  b.addTaperedHull(0, { len: 0.44, w0: 0.14, h0: 0.09, w1: 0.05, h1: 0.07, tx: 0.62, ty: 0.05, tz: 0.10, ry: 0.32, rz: 0.18 });
  b.addTaperedHull(2, { len: 0.18, w0: 0.09, h0: 0.08, w1: 0.06, h1: 0.06, tx: 0.34, ty: 0.02, tz: 0.03 });
  b.addDebrisShards(1, 10, [0.24, 0.0, -0.04], 0.50, 401);
  return b.normalizeAndPackGlb();
}

// 5. ORK KROOZER WRECK: chunky bolted scrap-box + toothed prow jaw + triple thruster cans
function buildOrkWreck() {
  const b = new MeshBuilder([
    mat([0.34, 0.28, 0.24], 0.58, 0.68),              // rusty scrap steel
    mat([0.70, 0.24, 0.14], 0.35, 0.62),              // red/rusty ork plates
    mat([1.0, 0.46, 0.12], 0.1, 0.6, [1.0, 0.42, 0.10], 2.8) // furnace soot
  ]);
  b.addTaperedHull(0, { len: 1.02, w0: 0.42, h0: 0.34, w1: 0.36, h1: 0.30, tx: -0.10, rz: 0.08 });
  b.addTaperedHull(1, { len: 0.44, w0: 0.48, h0: 0.14, w1: 0.40, h1: 0.16, tx: -0.58, ty: 0.10, rz: 0.22 }); // upper jaw
  b.addTaperedHull(1, { len: 0.40, w0: 0.46, h0: 0.12, w1: 0.38, h1: 0.14, tx: -0.56, ty: -0.14, rz: -0.12 }); // lower jaw
  // Bolted side scrap plates & crooked dakka turrets
  b.addTaperedHull(1, { len: 0.55, w0: 0.12, h0: 0.26, w1: 0.10, h1: 0.22, tx: -0.06, tz: 0.26, ry: 0.12 });
  b.addTaperedHull(0, { len: 0.48, w0: 0.14, h0: 0.24, w1: 0.10, h1: 0.20, tx: 0.06, tz: -0.27, ry: -0.18, rx: 0.22 });
  b.addTaperedHull(1, { len: 0.28, w0: 0.20, h0: 0.22, w1: 0.24, h1: 0.18, tx: 0.12, ty: 0.24, rz: -0.10 }); // crooked bridge
  // Massive triple thruster cans (one blown off)
  b.addCylinderX(0, { len: 0.36, r0: 0.11, r1: 0.13, tx: 0.62, ty: 0.06, tz: 0.12, rz: -0.15 });
  b.addCylinderX(0, { len: 0.34, r0: 0.10, r1: 0.12, tx: 0.58, ty: -0.08, tz: -0.10, rz: 0.10 });
  b.addCylinderX(2, { len: 0.18, r0: 0.09, r1: 0.07, tx: 0.44, ty: 0.0, tz: 0.0 });
  b.addDebrisShards(1, 8, [0.45, 0.05, -0.15], 0.55, 501);
  b.addDebrisShards(0, 8, [-0.1, 0.1, 0.2], 0.55, 502);
  return b.normalizeAndPackGlb();
}

// 6. NECRON TOMBSHIP WRECK: black living-metal crescent cracked across one wing + emerald Gauss core
function buildNecronWreck() {
  const b = new MeshBuilder([
    mat([0.09, 0.12, 0.11], 0.84, 0.24),              // black necrodermis
    mat([0.22, 0.30, 0.26], 0.78, 0.32),              // metallic rib plates
    mat([0.16, 1.0, 0.48], 0.1, 0.35, [0.14, 1.0, 0.46], 3.4) // vivid emerald Gauss
  ]);
  // Intact upper/left crescent arc
  b.addArcRibbon(0, { radius: 0.72, startAng: -1.35, endAng: 0.45, segs: 12, thick0: 0.22, thick1: 0.05, height0: 0.11, height1: 0.03, tx: 0.22 });
  // Cracked & displaced right wing fragment
  b.addArcRibbon(0, { radius: 0.70, startAng: 0.62, endAng: 1.40, segs: 8, thick0: 0.18, thick1: 0.04, height0: 0.10, height1: 0.03, tx: 0.34, ty: 0.08, tz: 0.14, ry: 0.18, rz: -0.22 });
  // Central stepped pyramid monolith spine
  b.addTaperedHull(1, { len: 0.52, w0: 0.24, h0: 0.16, w1: 0.14, h1: 0.10, tx: -0.36 });
  b.addTaperedHull(0, { len: 0.24, w0: 0.18, h0: 0.24, w1: 0.06, h1: 0.06, tx: -0.24, ty: 0.12 });
  // Glowing Gauss fracture vein & orb core
  b.addTaperedHull(2, { len: 0.14, w0: 0.14, h0: 0.14, w1: 0.10, h1: 0.10, tx: -0.10, ty: 0.02, tz: 0.24 });
  b.addTaperedHull(2, { len: 0.34, w0: 0.05, h0: 0.05, w1: 0.04, h1: 0.04, tx: -0.36, ty: 0.08 });
  b.addDebrisShards(0, 9, [0.18, 0.06, 0.44], 0.42, 601);
  b.addDebrisShards(2, 4, [0.12, 0.04, 0.38], 0.28, 602);
  return b.normalizeAndPackGlb();
}

// 7. TYRANID BIO-SHIP CARCASS: segmented pale-bone chitin ribs + ruptured bio-plasma sac + tendrils
function buildTyranidWreck() {
  const b = new MeshBuilder([
    mat([0.74, 0.68, 0.56], 0.08, 0.66),              // pale bone carapace
    mat([0.44, 0.16, 0.26], 0.12, 0.56),              // crimson/purple bio-flesh
    mat([0.66, 0.96, 0.28], 0.05, 0.5, [0.58, 0.94, 0.22], 2.5) // toxic bio-glow
  ]);
  // Segmented carapace plates curving along spine
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const x = -0.62 + i * 0.28;
    const sc = 1.0 - Math.abs(t - 0.35) * 0.6;
    b.addTaperedHull(0, {
      len: 0.26,
      w0: 0.28 * sc, h0: 0.20 * sc,
      w1: 0.36 * sc, h1: 0.25 * sc,
      tx: x, ty: Math.sin(t * 2.4) * 0.06, tz: Math.cos(t * 2.0) * 0.04,
      rz: (t - 0.4) * 0.25
    });
    b.addTaperedHull(1, {
      len: 0.24,
      w0: 0.22 * sc, h0: 0.16 * sc,
      w1: 0.26 * sc, h1: 0.18 * sc,
      tx: x, ty: -0.08 + Math.sin(t * 2.4) * 0.05,
      rz: (t - 0.4) * 0.25
    });
  }
  // Trailing severed bio-tendrils from aft
  for (let k = 0; k < 4; k++) {
    const zOff = -0.18 + k * 0.12;
    b.addCylinderX(1, { len: 0.65, r0: 0.045, r1: 0.012, segs: 8, tx: 0.80, ty: -0.04 + (k % 2) * 0.08, tz: zOff, ry: (k - 1.5) * 0.26, rz: (k % 2 ? 0.14 : -0.18) });
  }
  // Ruptured bio-sac wound
  b.addCylinderX(2, { len: 0.20, r0: 0.09, r1: 0.07, segs: 8, tx: -0.05, ty: -0.02, tz: 0.14, ry: 0.6 });
  b.addDebrisShards(0, 8, [0.1, 0.04, 0.12], 0.45, 701);
  return b.normalizeAndPackGlb();
}

const BUILDERS = {
  "wreck-imperial.glb": buildImperialWreck,
  "wreck-chaos.glb":    buildChaosWreck,
  "wreck-aeldari.glb":  buildAeldariWreck,
  "wreck-drukhari.glb": buildDrukhariWreck,
  "wreck-ork.glb":      buildOrkWreck,
  "wreck-necron.glb":   buildNecronWreck,
  "wreck-tyranid.glb":  buildTyranidWreck
};

fs.mkdirSync(OUT_DIR, { recursive: true });
let totalBytes = 0;
for (const [file, fn] of Object.entries(BUILDERS)) {
  const buf = fn();
  const dst = path.join(OUT_DIR, file);
  fs.writeFileSync(dst, buf);
  // Strict verification via our actual runtime glTF 2.0 parser!
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const parsed = parseGlb(ab);
  if (!parsed?.primitives?.length) throw new Error(`parseGlb failed for ${file}`);
  const verts = parsed.primitives.reduce((s, p) => s + p.positions.length / 3, 0);
  const tris = parsed.primitives.reduce((s, p) => s + (p.indices?.length || 0) / 3, 0);
  totalBytes += buf.length;
  console.log(`OK ${file.padEnd(20)} ${(buf.length / 1024).toFixed(1).padStart(5)} KB | ${parsed.primitives.length} mats | ${verts} verts | ${tris} tris`);
}
console.log(`Total 7 faction wreck GLBs: ${(totalBytes / 1024).toFixed(1)} KB`);
