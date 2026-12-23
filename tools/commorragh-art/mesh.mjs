// Headless, reproducible glTF 2.0 writer. No scene engine, CDN or compiler needed.
import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";
import { panelCandidate, chiselling } from "./tracery.mjs";
import { bakeOcclusion } from "./occlusion.mjs";

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = ([x, y, z], [X, Y, Z]) => [y * Z - z * Y, z * X - x * Z, x * Y - y * X];
const unit = (v) => {
  const len = Math.hypot(...v);
  return len > 1e-8 ? v.map((x) => x / len) : null;
};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const componentTypes = new Map([
  [Int8Array, 5120],
  [Uint8Array, 5121],
  [Int16Array, 5122],
  [Uint16Array, 5123],
  [Uint32Array, 5125],
  [Float32Array, 5126]
]);
const tint = (c, k) => c.map((x) => clamp(Math.round(x * k), 0, 255));
const little = (x) => {
  let b = Buffer.alloc(4);
  b.writeUInt32LE(x);
  return b;
};
const big = (x) => {
  let b = Buffer.alloc(4);
  b.writeUInt32BE(x);
  return b;
};
const pad = (b, c = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);

// A small wrap-safe master tile of pitting, etched panel seams and rain streaks.
// Fine marks modulate the metal only. The distant sculpt skips textures entirely.
function patina() {
  const n = 128,
    raw = Buffer.alloc(n * (n + 1)),
    height = new Float32Array(n * n);
  let seed = 3419;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const streak = Array.from({ length: n }, () => rand() ** 3 * 26);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const seam = (x + (y < 64 ? 31 : 0)) % 64,
        dy = y % 64;
      let v = 244 - streak[x] - rand() * 16 - 8 * Math.sin((x * 6.283) / 32) * Math.cos((y * 6.283) / 16);
      if (seam === 0 || dy === 0) v -= 62;
      if (seam === 1 || dy === 1) v += 22;
      if (seam === 5 && dy % 16 === 4) v -= 67;
      if (rand() > 0.986) v -= rand() * 85;
      // The grooves follow opposed lancets and panel locks, including a cut back shoulder.
      const inset = Math.abs(seam - 32),
        near = Math.abs(inset - 18 + Math.max(0, 19 - dy) * 0.8);
      if ((near < 1 && dy < 56) || (dy === 56 && inset < 18)) v -= 35;
      if (inset >= 23 && inset <= 26 && dy > 9 && dy < 52) v -= 14;
      if (inset < 2.1 && dy % 8 < 3) v -= 25;
      if (near >= 1 && near < 2 && dy < 57) v += 14;
      // Two swept leaves and a keel-shaped clasp. Use the same height
      // field for the engraved normal and the polished alloy response.
      const tip = Math.max(0, 1-Math.abs(dy-31)/22);
      const leaf = Math.abs(inset-3-10*tip*tip);
      if(leaf<1.12 && dy>10 && dy<54)v-=58;
      if(leaf>=1.12 && leaf<2.1 && dy>11 && dy<53)v+=22;
      const rivet = Math.abs(inset*.9+Math.abs(dy-34)*.37-4);
      if(rivet<.65)v-=43;
      raw[y * (n + 1) + x + 1] = clamp(Math.round(v/5)*5, 0, 255);
      height[y * n + x] = Math.round(v / 13) * 0.0625;
    }
  const chunk = (tag, buf) => {
    let b = Buffer.concat([Buffer.from(tag), buf]);
    return Buffer.concat([big(buf.length), b, big(crc32(b))]);
  };
  const png = (type, data) =>
    Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      chunk("IHDR", Buffer.concat([big(n), big(n), Buffer.from([8, type, 0, 0, 0])])),
      chunk("IDAT", deflateSync(data)),
      chunk("IEND", Buffer.alloc(0))
    ]);
  const normal = Buffer.alloc(n * (n * 3 + 1));
  const alloy = Buffer.alloc(normal.length);
  const H = (x, y) => height[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const T = unit([H(x - 1, y) - H(x + 1, y), H(x, y - 1) - H(x, y + 1), 1]);
      for (let i = 0; i < 3; i++) normal[y * (n * 3 + 1) + x * 3 + i + 1] = Math.round(127.5 + 127.5 * T[i]);
      // Recesses accumulate ash while burnished raised edges retain a hard highlight.
      // Metallic-roughness textures use the green and blue channels in linear space.
      const start = y * (n * 3 + 1) + x * 3 + 1;
      const polished = Math.round(14*clamp((raw[y * (n + 1) + x + 1] - 179) / 70, 0, 1))/14;
      alloy[start] = 255;
      alloy[start + 1] = Math.round(250 - 118 * polished);
      alloy[start + 2] = Math.round(116 + 134 * polished);
    }
  return [png(0, raw), png(2, normal), png(2, alloy)];
}
const [tile, relief, wear] = patina();

// Each family retains its own finish at both LODs, even on a colour-blind palette.
function finish(name) {
  if (/glass|anatomical|flesh|bone/.test(name))
    return ["Verdigris and calcified ivory", [0.335, 0.377, 0.345], 0.45, 0.48];
  if (/arena|crucibael|coliseum|shrine/.test(name))
    return ["Garnet and abraded brass", [0.428, 0.333, 0.295], 0.69, 0.45];
  if (/port|hangar|pandaimon|old_city|carmine/.test(name))
    return ["Blackened dock iron", [0.354, 0.351, 0.375], 0.76, 0.46];
  if (/enclave|sprawls|mound|river|promenade/.test(name))
    return ["Mill scale and soot", [0.332, 0.332, 0.352], 0.58, 0.53];
  if (/rift|chasm|gate/.test(name)) return ["Oxidised silver", [0.282, 0.308, 0.385], 0.8, 0.34];
  return ["Tempered obsidian and bronze", [0.323, 0.354, 0.403], 0.74, 0.395];
}

// Vertex tones are linear. A fourth member maps a swatch to a material batch.
export const palette = {
  onyx: [77, 89, 108],
  plate: [139, 154, 166],
  steel: [184, 191, 189],
  edge: [237, 223, 191],
  gold: [228, 140, 66],
  brass: [198, 122, 60],
  bone: [244, 206, 142],
  marrow: [165, 116, 76],
  oil: [61, 86, 78],
  jade: [70, 147, 132],
  liver: [129, 55, 54],
  wine: [96, 46, 63],
  ash: [115, 101, 92],
  mirror: [151, 161, 182],
  deep: [45, 45, 46],
  lamp: [231, 178, 101, 1],
  fire: [247, 58, 33, 2]
};

function material(name, base, metal, rough, emissive = [0, 0, 0]) {
  return {
    name,
    pbrMetallicRoughness: { baseColorFactor: [...base, 1], metallicFactor: metal, roughnessFactor: rough },
    emissiveFactor: emissive,
    doubleSided: true
  };
}

export class Mesh {
  constructor(name, lod, scale, light) {
    this.name = name;
    this.panels = [];
    this.lod = lod;
    this.scale = scale;
    const [label, base, metal, rough] = finish(name);
    this.materials = [
      material(label, base, lod ? metal * 0.86 : metal, lod ? rough : rough * 1.41),
      material("Slit windows", [0.32, 0.15, 0.07], 0.29, 0.43, [0.912, 0.345, 0.089]),
      material("Captive light", [0.14, 0.09, 0.07], 0.21, 0.38, light)
    ];
    this.parts = this.materials.map(() => ({ pos: [], normal: [], color: [], uv: [], tan: [], idx: [] }));
  }

  face(vs, c, shade = 1) {
    const p = this.parts[c[3] || 0];
    const v0 = vs[0],
      N = unit(cross(sub(vs[1], v0), sub(vs[2], v0)));
    if (!N) return;
    if(this.panels && !c[3])panelCandidate(this,vs,N);
    const i = p.pos.length / 3,
      up = Math.abs(N[1]) > 0.72,
      u = Math.abs(N[0]) > Math.abs(N[2]) ? 2 : 0;
    const intensity = (c[3] ? 1 : 0.83 + 0.14 * N[1]) * shade;
    const U = up ? 0 : u,
      V = up ? 2 : 1,
      axis = [0, 0, 0];
    axis[V] = 1;
    const textured = !this.lod && p === this.parts[0];
    const tangent = textured ? unit(cross(axis, N)) : null;
    const sign = tangent?.[U] < 0 ? -1 : 1;
    for (const v of vs) {
      p.pos.push(v[0] / this.scale, v[1] / this.scale, v[2] / this.scale);
      p.normal.push(...N);
      const ao = clamp(0.94 + 0.05 * v[1] + 0.06 * Math.sin(v[0] * 9 + v[2] * 11), 0.6, 1);
      const col = tint(c, intensity * ao);
      p.color.push(col[0], col[1], col[2], 255);
      if (textured) {
        p.uv.push(v[U] * 0.31, v[V] * 0.31);
        p.tan.push(...tangent.map((x) => x * sign), sign);
      }
    }
    p.idx.push(i, i + 1, i + 2);
    if (vs.length === 4) p.idx.push(i, i + 2, i + 3);
  }

  write(path) {
    chiselling(this,palette);
    bakeOcclusion(this.parts[0], this.lod);
    const extensions = ["KHR_mesh_quantization"];
    const parts = [],
      g = {
        asset: { version: "2.0", generator: "DBC • Nocturne foundry" },
        extensionsUsed: extensions,
        extensionsRequired: extensions,
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name: this.name, mesh: 0 }],
        meshes: [{ name: this.name, primitives: [] }],
        materials: [],
        bufferViews: [],
        accessors: []
      };
    let size = 0,
      total = 0;
    const addBuffer = (data, target) => {
      const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      const bv = { buffer: 0, byteOffset: size, byteLength: b.length, target };
      const block = pad(b);
      parts.push(block);
      size += block.length;
      return g.bufferViews.push(bv) - 1;
    };
    const accessor = (a, n, opts = {}, stride) => {
      const bufferView = addBuffer(a, n === 1 ? 34963 : 34962);
      if (stride) g.bufferViews[bufferView].byteStride = stride;
      const ac = {
        bufferView,
        componentType: componentTypes.get(a.constructor),
        count: stride ? a.byteLength / stride : a.length / n,
        type: n === 1 ? "SCALAR" : "VEC" + n,
        ...opts
      };
      return g.accessors.push(ac) - 1;
    };
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.idx.length) continue;
      const pos = new Float32Array(p.pos),
        min = [Infinity, Infinity, Infinity],
        max = min.map((x) => -x);
      for (let j = 0; j < pos.length; j++) {
        min[j % 3] = Math.min(min[j % 3], pos[j]);
        max[j % 3] = Math.max(max[j % 3], pos[j]);
      }
      // Retain original positions. Align SNORM16 triples on a 4-byte boundary so DBC
      // can use the native 8-byte stride path without per-component DataView lookups.
      const normals = new Int16Array(pos.length / 3 * 4);
      for (let j = 0, k = 0; j < pos.length; j += 3, k += 4) {
        for (let l = 0; l < 3; l++) normals[k + l] = Math.round(p.normal[j + l] * 32767);
      }
      const attributes = {
        POSITION: accessor(pos, 3, { min, max }),
        NORMAL: accessor(normals, 3, { normalized: true }, 8),
        COLOR_0: accessor(new Uint8Array(p.color), 4, { normalized: true })
      };
      if (p.uv.length) {
        // The three maps tile in exactly the same UV domain. Sharing the transform
        // preserves repeated and negative coordinates on DBC's single UV channel.
        extensions.push("KHR_texture_transform");
        const offset = [Infinity, Infinity], high = [-Infinity, -Infinity];
        for (let j = 0; j < p.uv.length; j++) {
          const d = j % 2;
          offset[d] = Math.min(offset[d], p.uv[j]);
          high[d] = Math.max(high[d], p.uv[j]);
        }
        const scale = high.map((value, j) => value - offset[j] || 1);
        const uv = Uint16Array.from(p.uv, (value, j) => Math.round((value - offset[j % 2]) * 65535 / scale[j % 2]));
        const map = (index) => ({ index, extensions: { KHR_texture_transform: { offset, scale } } });
        attributes.TEXCOORD_0 = accessor(uv, 2, { normalized: true });
        attributes.TANGENT = accessor(Int8Array.from(p.tan, (v) => Math.round(v * 127)), 4, { normalized: true });
        g.images = [
          { bufferView: addBuffer(tile), mimeType: "image/png", name: "Oxidation" },
          { bufferView: addBuffer(relief), mimeType: "image/png", name: "Engraved chevrons" },
          { bufferView: addBuffer(wear), mimeType: "image/png", name: "Recessed ash and polished edges" }
        ];
        g.textures = [{ source: 0 }, { source: 1 }, { source: 2 }];
        this.materials[i].pbrMetallicRoughness.baseColorTexture = map(0);
        this.materials[i].pbrMetallicRoughness.metallicRoughnessTexture = map(2);
        this.materials[i].normalTexture = { ...map(1), scale: 0.82 };
      }
      const indices = accessor(pos.length / 3 > 65535 ? new Uint32Array(p.idx) : new Uint16Array(p.idx), 1);
      g.meshes[0].primitives.push({ attributes, indices, material: g.materials.push(this.materials[i]) - 1 });
      total += p.idx.length / 3;
    }
    g.buffers = [{ byteLength: size }];
    const json = pad(Buffer.from(JSON.stringify(g)), 32);
    writeFileSync(
      path,
      Buffer.concat([
        Buffer.from("glTF"),
        little(2),
        little(28 + json.length + size),
        little(json.length),
        Buffer.from("JSON"),
        json,
        little(size),
        Buffer.from("BIN\x00"),
        ...parts
      ])
    );
    return total;
  }
}
