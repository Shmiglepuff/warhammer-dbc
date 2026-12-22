import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { WORLD_CLASSES, WORLD_ENVIRONMENTS } from "../module/constants/star-system.mjs";
import { PLANET_CLASS, planetSource, resolvePlanet3DSpec, planetTextureKind } from "../module/apps/sector/webgl/planet-presets.mjs";
import { PLANET_RECIPES, PLANET_LAYERS } from "../module/apps/sector/planet-art.mjs";
import { setPlanetArtUniforms } from "../module/apps/sector/webgl/planet-art-shaders.mjs";
import { bakePlanetArt } from "../module/apps/sector/webgl/planet-art-raster.mjs";
import { fallbackLayers } from "../module/apps/sector/webgl/planet-raster.mjs";
import { createPlanetLightMap, bindPlanetLightMap, PLANET_LIGHT_UNIT } from "../module/apps/sector/webgl/planet-lights.mjs";
import { resolveDiverseBodySpec, rebuildSystemSpecs, collectBodies3D, getCachedSpec } from "../module/apps/sector/system3d/specs.mjs";
import { collectSectorSystemOrbiters, resolveSectorBodySpec } from "../module/apps/sector/webgl/sector-body-specs.mjs";
import { bodyLook } from "../module/apps/sector/system-look.mjs";

const body = (id, fields = {}) => ({
  id, name: "Марс Кузница", type: "celestialBody", system: { bodyType: "planet", ...fields }
});

test("Every world class keeps the GM's terrain and exact material across views and orbital changes", () => {
  assert.deepEqual(Object.keys(PLANET_CLASS), Object.keys(WORLD_CLASSES));
  assert.equal(new Set(Object.values(PLANET_CLASS)).size, 21);
  const known = { ice: "ice", ocean: "ocean", jungle: "terra", desert: "desert", dead: "barren", death: "lava" };
  for (const worldClass of Object.keys(WORLD_CLASSES)) {
    for (const worldEnv of Object.keys(WORLD_ENVIRONMENTS)) {
      const b = body("a", { worldEnv, worldClass, atmospherePresence: "thin", starClass: "blackHole" });
      const spec = resolvePlanet3DSpec(planetSource(b));
      const sys = { id: "s", role: "hive", actor: { items: [b] } };
      if (known[worldEnv]) assert.equal(spec.key, known[worldEnv]);
      assert.equal(spec.surface[0], PLANET_CLASS[worldClass]);
      assert.equal(spec.surface[1], 0.32);
      assert.equal(spec.shattered, Number(worldClass === "shattered"));
      assert.deepEqual(collectSectorSystemOrbiters(sys).orbiters[0].planetSpec, spec);
      assert.deepEqual(resolveSectorBodySpec(sys), spec);
      assert.equal(bodyLook(b.system, b.id).kind, planetTextureKind(spec));
      for (const orbit of [0, 4]) {
        const { shatteredShardsUrl, ...orbital } = resolveDiverseBodySpec(b, orbit, 5, new Set(["1:1"]));
        assert.deepEqual(orbital, spec);
        if (spec.shattered) assert.ok(shatteredShardsUrl);
      }
    }
  }
});

test("Cold and exotic giants, rings and the atmosphere survive map changes and edits", () => {
  const b = body("giant", { bodyType: "gasGiant", climate: "cold", description: "Ледяные кольца" });
  const state = { _specCache: new Map(), _systemSpecs: new Map() };
  const cold = getCachedSpec(state, b, 0, 1);
  assert.ok([1,4].includes(cold.variantIdx));
  assert.equal(cold.ring, 1);
  assert.equal(planetTextureKind(cold), "gas-cold");
  assert.equal(bodyLook(b.system, b.id).ring, true);
  assert.equal(resolvePlanet3DSpec(planetSource(b), { hasRing: false }).ring, 0);
  b.system.exotic = true;
  assert.equal(planetTextureKind(getCachedSpec(state, b, 0, 1)), "gas-violet");
  const moon = body("moon", { bodyType: "moon", worldEnv: "ice", atmospherePresence: "none" });
  const airless = getCachedSpec(state, moon, 0, 1);
  assert.deepEqual(airless.surface, [0, 0, 0, 2]);
  assert.equal(fallbackLayers(airless)[1], "");
  moon.system.atmospherePresence = "heavy";
  assert.match(fallbackLayers(getCachedSpec(state, moon, 0, 1))[1], /^clouds-/);
});

test("Masked planets and moons have no public texture or ring even with GM material cached", () => {
  const fields = { worldClass: "hive", signal: true, description: "кольца", scouted: false };
  const main = body("hidden", fields);
  const moon = body("moon", { ...fields, parentId: main.id, bodyType: "moon" });
  const lay = { groups: [{ c: [700, 700], stars: [], orbits: [{ b: main, r: 160, moons: [{ b: moon }] }] }] };
  const state = { time: 0, _specCache: new Map(), _systemSpecs: new Map() };
  rebuildSystemSpecs(state, lay);
  for (const record of collectBodies3D(state, lay, false).bodies3D) {
    assert.equal(record.isMasked, true);
    assert.equal(record.spec.surface, undefined);
    assert.equal(record.spec.ring, 0);
    assert.deepEqual(fallbackLayers(record.spec), []);
  }
  assert.equal(collectBodies3D(state, lay, true).bodies3D[0].spec.key, "hive");
  const visible = body("visible", { worldEnv: "ocean", scouted: true });
  const sys = { id: "s", key: true, actor: { items: [main, moon, visible] } };
  assert.equal(resolveSectorBodySpec(sys).key, "ocean");
  assert.equal(resolveSectorBodySpec(sys, { isGM: true }).key, "hive");
});

test("The light atlas is generated once and bound outside PBR and noise slots", () => {
  const calls = [], textures = [];
  const gl = {
    TEXTURE0: 33984, createTexture: () => ({}), bindTexture() {}, texParameteri() {}, generateMipmap() {},
    texImage2D(...args) { textures.push(args.at(-1)); }, activeTexture(unit) { calls.push(unit); }
  };
  const t = createPlanetLightMap(gl);
  assert.notEqual(t, createPlanetLightMap(gl));
  assert.equal(textures[0], textures[1]);
  assert.ok(textures[0].some(value => value > 150));
  bindPlanetLightMap(gl, t);
  assert.ok(PLANET_LIGHT_UNIT > 5);
  assert.deepEqual(calls, [gl.TEXTURE0 + PLANET_LIGHT_UNIT, gl.TEXTURE0]);
});

test("The 61 equirectangular fallbacks use 1024×512 WebP and only the clouds have alpha", () => {
  const root = new URL("../assets/sector/planets/", import.meta.url);
  const files = readdirSync(root).filter(name => name.endsWith(".webp"));
  assert.equal(files.length, 61);
  for (const name of files) {
    const data = readFileSync(new URL(name, root));
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
    const extended = data.toString("ascii", 12, 16) === "VP8X";
    const w = extended ? data.readUIntLE(24, 3) + 1 : data.readUInt16LE(26) & 0x3fff;
    const h = extended ? data.readUIntLE(27, 3) + 1 : data.readUInt16LE(28) & 0x3fff;
    assert.deepEqual([w, h], [1024, 512], name);
    assert.equal(extended && !!(data[20] & 16), name.startsWith("clouds-"), name);
  }
  for (const worldClass of Object.keys(WORLD_CLASSES)) {
    const spec = resolvePlanet3DSpec({ id: worldClass, bodyType: "planet", worldClass });
    for (const layer of fallbackLayers(spec).filter(Boolean)) assert.ok(files.includes(layer + ".webp"));
  }
});

test("Custom art follows body flags, ignores mechanics, never leaks into the next object and resets to automatic", () => {
  const b = body("flag", { worldEnv: "ice", climate: "cold", worldClass: "fortress", scouted: true });
  const original = resolveDiverseBodySpec(b);
  const mechanics = JSON.stringify(b.system);
  const recipe = { ...PLANET_RECIPES[0].recipe, seed: 972901, rings: [3,0.72,0.26] };
  b.flags = { "warhammer-dbc": { planetArt: recipe } };
  const custom = resolveDiverseBodySpec(b);
  assert.deepEqual(custom, resolvePlanet3DSpec(planetSource(b)));
  assert.equal(custom.seed, recipe.seed);
  assert.equal(custom.ring, 1);
  assert.deepEqual(custom.colA, custom.art.palette);
  assert.deepEqual(custom.atmo, custom.art.air);
  assert.equal(mechanics, JSON.stringify(b.system));
  const uploads = [], switches = [];
  const gl = { uniform1i(_, value) { switches.push(value); }, uniform3fv(_, data) { uploads.push(data); } };
  const u = { uHasArt: 0, "uArt[0]": 1 };
  for (const spec of [custom, custom, original, { ...custom, isMasked: true }]) setPlanetArtUniforms(gl, u, spec);
  assert.deepEqual(switches, [1,1,0,0]);
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].length, 39);
  assert.equal(uploads[0], uploads[1]);
  assert.deepEqual(resolvePlanet3DSpec({ ...planetSource(b), planetArt: null }), original);
  b.flags["warhammer-dbc"].planetArt = null;
  assert.deepEqual(resolveDiverseBodySpec(b), original);
});

test("The constructor's eight layers produce stable and distinct software bakes with a fixed seed", () => {
  const recipe = { ...PLANET_RECIPES[0].recipe, seed: 451983 };
  const make = art => resolvePlanet3DSpec({ bodyType: "planet", planetArt: art }).art;
  assert.deepEqual(bakePlanetArt(make(recipe), 64), bakePlanetArt(make(recipe), 64));
  for (const {key} of PLANET_LAYERS) {
    // Sky and rings are applied in projection space rather than baked.
    if (key === "sky" || key === "rings") continue;
    const fingerprints = new Set();
    for (let mode=0; mode<=6; mode++) {
      const maps = bakePlanetArt(make({ ...recipe, [key]: [mode,0.64,0.50] }), 64);
      const totals = maps.map(map => map.reduce((sum,n) => sum + n, 0));
      fingerprints.add(totals.join(","));
    }
    assert.equal(fingerprints.size, 7, key);
  }
});
