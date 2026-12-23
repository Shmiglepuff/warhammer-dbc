import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BODY_FS, BELT_VS, BELT_FS } from "../module/apps/sector/system3d/shaders.mjs";
import { STAR_VS, STAR_FS } from "../module/apps/sector/webgl/shaders.mjs";
import { PLANET_FS } from "../module/apps/sector/webgl/planet-3d-shaders.mjs";
import { PLANET_STAR_GLSL } from "../module/apps/sector/webgl/planet-surface.mjs";

test("Звёзды сектора, системы и досье вычисляют покрытие до отсечения лучей", () => {
  const sector = readFileSync(new URL("../module/apps/sector/sector-bodies-gl.mjs", import.meta.url), "utf8");
  assert.ok(sector.includes("${PLANET_STAR_GLSL}"));
  for (const shader of [BODY_FS, PLANET_FS]) assert.ok(shader.includes(PLANET_STAR_GLSL));
  for (const shader of [sector, BODY_FS]) {
    const coverage = shader.indexOf("starCoverage(h)");
    const hit = shader.indexOf("if (sphereEdge > 0.002)");
    assert.ok(coverage > 0 && coverage < hit);
    assert.ok(shader.indexOf("starDiscPixel(vLocal)") > 0 && shader.indexOf("starDiscPixel(vLocal)") < hit);
    assert.match(shader, /-b - sqrt\(max\(h, 0\.0\)\)/);
  }
  assert.match(PLANET_FS, /starCoverage\(h\)/);
  assert.match(PLANET_FS, /mix\(col, lit, starMask\)/);
});

test("Мелкие детали фотосферы фильтруются по частоте каждой октавы", () => {
  const star = PLANET_STAR_GLSL.slice(PLANET_STAR_GLSL.indexOf("float starFbm("));
  assert.match(star, /if \(footprint >= 1\.0\) break/);
  assert.match(star, /1\.0 - smoothstep\(0\.24, 1\.0, footprint\)/);
  assert.match(star, /footprint \*= 2\.087/);
  assert.doesNotMatch(star, /planetFbm\(|dFdx\(|dFdy\(/);
  for (const layer of ["macro", "plasma", "cells", "granules"]) {
    assert.ok(star.includes("float " + layer + " = starFbm("));
  }
});

// Sample the Gaussian at pixel centres while crossing half a pixel on both
// axes. The system uses SRC_ALPHA, ONE, squaring both the profile and gain.
test("Субпиксельный сдвиг не гасит фоновые звёзды и сохраняет суммарный свет", () => {
  const sector = Number(STAR_VS.match(/max\(point, mix\(([\d.]+)/)[1]);
  const system = Number(BELT_VS.match(/gl_PointSize = max\(pt, ([\d.]+)/)[1]);
  const core = Number(STAR_FS.match(/float core = exp\(-r2 \* mix\(([\d.]+)/)[1]);
  const belt = Number(BELT_FS.match(/float g = exp\(-r2 \* ([\d.]+)\) \* vTwinkle;\s*vec3 sCol/)[1]);
  assert.match(STAR_VS, /\* gain \* gain/);
  assert.match(BELT_VS, /vTwinkle \*= pt \/ gl_PointSize/);
  for (const [size, exponent] of [[sector, core], [system, 2 * belt]]) {
    const expected = Math.PI * 1.15 ** 2 / (4 * exponent);
    for (let step = 0; step <= 16; step++) {
      const offset = step / 32;
      let light = 0;
      for (let x = -3; x <= 3; x++) {
        for (let y = -3; y <= 3; y++) {
          const r2 = 4 * ((x - offset) ** 2 + (y - offset) ** 2) / size ** 2;
          if (r2 <= 1) light += (1.15 / size) ** 2 * Math.exp(-exponent * r2);
        }
      }
      assert.ok(Math.abs(light / expected - 1) < 0.10);
    }
  }
});
