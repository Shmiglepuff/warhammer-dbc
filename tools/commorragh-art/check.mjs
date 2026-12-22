// Run from a checkout with Node 22.15+. Checks both asset levels with DBC's own parser.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { parseGlb } from "../../module/apps/sector/webgl/glb-parser.mjs";
import { COMMORRAGH_ARCHETYPE_META } from "../../module/apps/sector/webway/webway-diorama-data.mjs";
import {
  COMMORRAGH_ASSETS,
  commorraghAsset,
  commorraghVariant
} from "../../module/apps/sector/webway/diorama/commorragh-assets.mjs";

const base = new URL("../../assets/sector/models/webway/", import.meta.url);

function audit(file, scale) {
  const blob = readFileSync(new URL(file, base));
  const { primitives } = parseGlb(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length));
  assert.ok(primitives.length >= 1 && primitives.length <= 3, file);
  const min = [Infinity, Infinity, Infinity],
    max = min.map((v) => -v);
  let faces = 0;
  for (const p of primitives) {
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
  return { faces, min, max, bytes: blob.length };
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
for (const [key, asset] of Object.entries(COMMORRAGH_ASSETS)) {
  const a = audit(asset.file, asset.scale),
    b = audit(asset.lodFile, asset.scale);
  assert.ok(b.faces < a.faces, key);
  const diff = Math.max(...a.min.map((x, i) => Math.abs(x - b.min[i])), ...a.max.map((x, i) => Math.abs(x - b.max[i])));
  worst = Math.max(worst, diff);
  if (diff > 0.5) console.log(key, "bounds delta", diff.toFixed(2));
  assert.ok(diff < 1.6, key);
  triangles += a.faces;
  reduced += b.faces;
  bytes += a.bytes + b.bytes;
}
console.log({ models: Object.keys(COMMORRAGH_ASSETS).length, triangles, reduced, bytes, worst });
