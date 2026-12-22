import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATALOG, kitMesh } from "../module/apps/sector/webway/workshop/catalog.mjs";
import { COMMORRAGH_ASSETS } from "../module/apps/sector/webway/diorama/commorragh-assets.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

test("Workshop has stable, searchable names and rejects unknown model IDs", () => {
  assert.ok(CATALOG.length >= 330);
  assert.equal(new Set(CATALOG.map((item) => item.id)).size, CATALOG.length);
  assert.equal(new Set(CATALOG.map((item) => item.name)).size, CATALOG.length);
  assert.ok(new Set(CATALOG.map((item) => item.category)).size >= 11);
  for (const item of CATALOG) {
    assert.match(item.id, /^[a-z][a-z0-9-]+$/);
    assert.match(item.name, /[а-яё]/iu);
    assert.match(item.category, /[а-яё]/iu);
    assert.ok(item.tags.length && item.tags.every((tag) => typeof tag === "string" && tag.trim().length));
    assert.ok([item.width, item.height, item.depth].every((x) => Number.isFinite(x) && x > 0));
  }
  for (const bad of ["", "__proto__", "missing", "constructor", null, undefined]) assert.equal(kitMesh(bad), null);
  const items = new Map(CATALOG.map((x) => [x.id, [x.width, x.height, x.depth]]));
  for (const [id, size] of Object.entries({
    road: [8, 0.2, 4],
    bridge: [12, 2, 4],
    stairs: [4, 3, 6],
    gate: [8, 10, 3],
    wall: [8, 4, 1],
    citizen: [0.4, 0.6, 0.4]
  }))
    assert.deepEqual(items.get(id), size, id);
});

test("Every district asset has unique, nondegenerate geometry, exact placement bounds and shared buffers", () => {
  const geometry = new Map();
  let bytes = 0;
  for (const item of CATALOG) {
    const { id, width, height, depth } = item,
      mesh = kitMesh(id);
    assert.strictEqual(kitMesh(id), mesh, id);
    const { vertices: v, indices: t } = mesh;
    assert.ok(v instanceof Float32Array && t instanceof Uint32Array, id);
    assert.ok(v.length > 0 && v.length % stride === 0 && t.length > 0 && t.length % 3 === 0, id);
    assert.ok(v.every(Number.isFinite), id);
    assert.ok(
      t.every((q) => q < v.length / stride),
      id
    );
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map((x) => -x);
    let stamp = 0;
    for (let i = 0; i < v.length; i += stride) {
      for (let j = 0; j < 3; j++) {
        const x = v[i + j];
        lo[j] = Math.min(lo[j], x);
        hi[j] = Math.max(hi[j], x);
        stamp = Math.imul(stamp ^ Math.round(x * 1000), 16777619);
      }
      const len = Math.hypot(v[i + 3], v[i + 4], v[i + 5]);
      assert.ok(Math.abs(len - 1) < 0.0001, id);
      assert.ok(v[i + 10] >= 0 && v[i + 10] <= 5, id);
    }
    const key = [v.length, t.length, stamp].join("/");
    assert.ok(!geometry.has(key), id + " repeats " + geometry.get(key));
    geometry.set(key, id);
    const expected = [-width / 2, 0, -depth / 2, width / 2, height, depth / 2];
    assert.ok(
      [...lo, ...hi].every((x, i) => Math.abs(x - expected[i]) < 1e-5),
      id
    );
    for (let i = 0; i < t.length; i += 3) {
      const edge = (q) => [0, 1, 2].map((j) => v[stride * t[i + q] + j] - v[stride * t[i] + j]);
      const [x, y, z] = edge(1),
        [a, b, c] = edge(2);
      assert.ok(Math.hypot(y * c - z * b, z * a - x * c, x * b - y * a) > 1e-10, id);
    }
    bytes += v.byteLength + t.byteLength;
  }
  assert.ok(bytes < 32 * 1024 * 1024, "Shared mesh buffers exceed 32 MiB");
});

function checkAtlas(file, columns, count) {
  const sheet = readFileSync(new URL("../assets/sector/" + file, import.meta.url));
  assert.equal(sheet.toString("ascii", 0, 4), "RIFF");
  assert.equal(sheet.toString("ascii", 8, 16), "WEBPVP8 ");
  assert.equal(sheet.readUInt32LE(4) + 8, sheet.length);
  assert.equal(sheet.readUInt16LE(26) & 16383, 144 * columns);
  assert.equal(sheet.readUInt16LE(28) & 16383, 120 * Math.ceil(count / columns));
}

test("Workshop thumbnail atlas has one 144 × 120 cell per catalogue entry in twenty columns", () => {
  checkAtlas("commorragh-kit.webp", 20, CATALOG.length);
});

test("Landmark atlas has one 144 × 120 cell per city complex in six columns", () => {
  checkAtlas("commorragh-panorama-kit.webp", 6, Object.keys(COMMORRAGH_ASSETS).length);
});
