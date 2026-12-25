import test from "node:test";
import assert from "node:assert/strict";
import { collectTargetsInRegionOrTemplate, filterTokensByWallLoS } from "../module/apps/smart-templates.mjs";
import { shipNavigator } from "../module/apps/sector-fleet.mjs";

const token = (id, x) => ({ id, x, y: 320, width: 1, height: 1, actor: {} });

test("Line of sight uses the supplied grid for both ends of a ray from a token", () => {
  const shooter = token("source", 160);
  const target = token("target", 480);
  const rays = [];
  const result = filterTokensByWallLoS(shooter, [shooter, target], {
    gridSize: 160,
    testCollisionFn: (src, dst) => {
      rays.push([src, dst]);
      return dst.x > 540;
    }
  });
  assert.deepEqual(rays, [[{ x: 240, y: 400 }, { x: 560, y: 400 }]]);
  assert.deepEqual(result, { clear: [shooter], blocked: [target] });
});

test("Region and MeasuredTemplate use the same centers for geometry and wall tests off the active scene", () => {
  const grid = { gridSize: 160, gridDistance: 2, units: "м" };
  const tokens = [token("source", 160), token("visible", 320), token("blocked", 480), token("far", 960)];
  for (const shape of ["circle", "line", "cone"]) {
    const region = { documentName: "Region", shapes: [
      { type: shape, x: 240, y: 400, radius: 420, length: 420, width: 160, angle: 50, rotation: 0 }
    ] };
    const template = { t: shape === "line" ? "ray" : shape, x: 240, y: 400, direction: 0, angle: 50, distance: 5.25, width: 2 };
    for (const doc of [region, template]) {
      const result = collectTargetsInRegionOrTemplate(doc, {
        tokens, grid, excludeTokenId: "source", testCollisionFn: (_src, dst) => dst.x > 540
      });
      assert.equal(result.shapeType, shape);
      assert.deepEqual(result.targets, [tokens[1]]);
      assert.deepEqual(result.blocked, [tokens[2]]);
    }
  }
});

test("Fleet skips missing officer records and resolves a navigator from a linked token", t => {
  const original = globalThis.fromUuidSync;
  t.after(() => {
    if (original === undefined) delete globalThis.fromUuidSync;
    else globalThis.fromUuidSync = original;
  });
  const actor = { system: { subrace: "navigator" } };
  const pilot = { system: {} };
  globalThis.fromUuidSync = uuid => {
    if (uuid === "stale") throw Error("missing token");
    return uuid === "token" ? { actor: pilot } : actor;
  };
  const officers = [null, {}, { uuid: "stale", title: "Navigator" }, { uuid: "actor" }];
  assert.equal(shipNavigator({ system: { officers } }).actor, actor);
  officers.push({ uuid: "token", title: "Навигатор" });
  assert.equal(shipNavigator({ system: { officers } }).actor, pilot);
});
