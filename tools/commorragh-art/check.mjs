// Run from a checkout with Node 22.15+. Checks both asset levels with DBC's own parser.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { parseGlb } from "../../module/apps/sector/webgl/glb-parser.mjs";
import { COMMORRAGH_ARCHETYPE_META } from "../../module/apps/sector/webway/webway-diorama-data.mjs";
import {
  COMMORRAGH_ASSETS,
  cityBounds,
  commorraghAsset,
  commorraghVariant
} from "../../module/apps/sector/webway/diorama/commorragh-assets.mjs";

const base = new URL("../../assets/sector/models/webway/", import.meta.url);

function audit(file, scale, lod) {
  const blob = readFileSync(new URL(file, base));
  const { primitives } = parseGlb(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length));
  assert.ok(primitives.length >= 1 && primitives.length <= 3, file);
  const min = [Infinity, Infinity, Infinity],
    max = min.map((v) => -v);
  let faces = 0,
    radius = 0;
  for (const p of primitives) {
    const textured = !lod && p === primitives[0];
    const { baseTex, normalTex, mrTex } = p.material;
    for (const tex of [baseTex, normalTex, mrTex]) assert.equal(!!tex, textured, file);
    if (textured) {
      assert.equal(p.uvs.length, p.vertCount * 2, file);
      assert.ok(p.uvs.every(Number.isFinite), file);
    }
    assert.equal(p.indices.length % 3, 0, file);
    assert.ok(p.hasColorAttr, file);
    for (const i of p.indices) assert.ok(i < p.vertCount, file);
    for (let i = 0; i < p.indices.length; i += 3) {
      const ids = [p.indices[i], p.indices[i + 1], p.indices[i + 2]].map((j) => j * 3);
      const edge = (to) => [0, 1, 2].map((k) => p.positions[ids[to] + k] - p.positions[ids[0] + k]);
      const [x, y, z] = edge(1),
        [a, b, c] = edge(2);
      assert.ok(Math.hypot(y * c - z * b, z * a - x * c, x * b - y * a) > 1e-14, file);
    }
    for (let i = 0; i < p.positions.length; i += 3) {
      const len = Math.hypot(p.normals[i], p.normals[i + 1], p.normals[i + 2]);
      assert.ok(Math.abs(len - 1) < 0.0001, file);
      radius = Math.max(radius, Math.hypot(p.positions[i], p.positions[i + 2]) * scale);
      for (let j = 0; j < 3; j++) {
        const v = p.positions[i + j] * scale;
        assert.ok(Number.isFinite(v), file);
        min[j] = Math.min(v, min[j]);
        max[j] = Math.max(v, max[j]);
      }
    }
    faces += p.indices.length / 3;
  }
  assert.ok(min[1] < -0.25 && max[1] > 1, file);
  return { faces, min, max, radius, bytes: blob.length };
}

const keys = Object.keys(COMMORRAGH_ARCHETYPE_META);
for (const archetype of keys) {
  const n = { archetype };
  assert.equal(!!commorraghAsset(n), archetype !== "ilmaea_sun");
  assert.equal(commorraghAsset({ ...n, glbFile: "custom.glb" }), null);
}
for (const [origin, archetype, key] of [
  [6, "subrealm_island", "pandaimon"],
  [7, "obsidian_starport", "carmine"],
  [10, "subrealm_island", "river"],
  [11, "subrealm_island", "marches"],
  [16, "archon_bastion", "old_city"]
]) {
  const n = { origin, archetype },
    modelVariant = commorraghVariant(n);
  assert.equal(modelVariant, key);
  assert.equal(commorraghAsset(n), COMMORRAGH_ASSETS[key]);
  assert.equal(commorraghAsset({ archetype, modelVariant }), commorraghAsset(n));
  assert.equal(commorraghVariant({ archetype: "kabal_spire", modelVariant, origin }), "");
}
let triangles = 0,
  reduced = 0,
  bytes = 0,
  worst = 0;
const printBounds = process.argv.includes("--bounds");
const lines = [];
for (const [key, asset] of Object.entries(COMMORRAGH_ASSETS)) {
  const a = audit(asset.file, asset.scale, false),
    b = audit(asset.lodFile, asset.scale, true);
  assert.ok(b.faces < a.faces, key);
  const low = Math.min(a.min[1], b.min[1]),
    top = Math.max(a.max[1], b.max[1]),
    radius = Math.max(a.radius, b.radius);
  if (printBounds) {
    const round = (v) => (Math.ceil((v * 1000) / asset.scale - 1e-6) / 1000).toFixed(3);
    lines.push(`  ${key}:[-${round(-low)},${round(top)},${round(radius)}]`);
  } else {
    // Test the same conservative cylinder used by the camera and picking, in both orientations.
    for (const inverted of [false, true]) {
      const y = -1.625,
        scale = 1.7;
      const box = cityBounds({ archetype: key, inverted, y, scale });
      const gaps = [
        y + (inverted ? -top : low) * scale - box.low,
        box.top - y - (inverted ? -low : top) * scale,
        box.radius - radius * scale
      ];
      assert.ok(
        gaps.every((v) => v >= -1e-7 && v <= asset.scale * scale * 0.00101),
        key + " needs updated extents"
      );
      assert.ok(Math.abs(box.center - (box.low + box.top) / 2) < 1e-7, key);
    }
  }
  const diff = Math.max(...a.min.map((x, i) => Math.abs(x - b.min[i])), ...a.max.map((x, i) => Math.abs(x - b.max[i])));
  worst = Math.max(worst, diff);
  if (diff > 0.5) console.warn(key, "bounds delta", diff.toFixed(2));
  assert.ok(diff < 1.6, key);
  triangles += a.faces;
  reduced += b.faces;
  bytes += a.bytes + b.bytes;
}
assert.ok(bytes <= 33 * 1024 * 1024, "Commorragh GLBs exceed the 33 MiB share of the system-wide model budget");
if (printBounds) console.log("const extents = {\n" + lines.sort().join(",\n") + "\n};");
else console.log({ models: Object.keys(COMMORRAGH_ASSETS).length, triangles, reduced, bytes, worst });
