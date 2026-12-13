import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { normalizeSingleAtlas, blankAtlas } from "../module/apps/sector/atlas-geometry.mjs";
import {
  VISUAL_PRESETS, DEFAULT_ERAS_M41_M42, normalizeVisual, resolveVisualPalette, hexToRgb01,
  sectorEras, resolveActiveEra, resolveEraNodeState
} from "../module/apps/sector/holo-visual.mjs";
import { HololithCamera, MIN_PITCH, MAX_PITCH } from "../module/apps/sector/map-cam3d.mjs";
import { resolvePlanet3DSpec } from "../module/apps/sector/planet-3d.mjs";
import { resolveSectorBodySpec, sectorBodyScreenRadius } from "../module/apps/sector/sector-bodies-gl.mjs";
import { buildImperiumGalaxyAtlas } from "../module/apps/sector/preset-imperium.mjs";
import { renderArchiveIndex, miniRoleSvg } from "../module/apps/sector/archive-index.mjs";
import { renderEraBar } from "../module/apps/sector/map-chrome.mjs";
import { renderConstellationTab, renderChronicleTab } from "../module/apps/sector/dossier-widgets.mjs";
import { D } from "../module/apps/sector/state-storage.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

test("Hololith visual presets & atlas.visual persistence normalize safely", () => {
  const b = blankAtlas();
  assert.deepEqual(b.visual, {});
  const norm = normalizeSingleAtlas({
    width: 2400,
    height: 1400,
    visual: { preset: "crimsonRift", coreColor: "#E8BA6E", starDensity: 1.4, tilt: 45, grid: false, seed: 42424 }
  });
  assert.equal(norm.visual.preset, "crimsonRift");
  assert.equal(norm.visual.seed, 42424);

  const v = normalizeVisual(norm.visual, "Предел Безмолвия");
  assert.equal(v.preset, "crimsonRift");
  assert.equal(v.coreColor, "#e8ba6e");
  assert.equal(v.starDensity, 1.4);
  assert.equal(v.tilt, 45);
  assert.equal(v.grid, false);
  assert.equal(v.seed, 42424);

  // Невалидные значения безопасно зажимаются
  const bad = normalizeVisual({ preset: "unknown", coreColor: "red", starDensity: 99, tilt: 2, yaw: -999 }, "Test");
  assert.equal(bad.preset, "auto");
  assert.equal(bad.coreColor, "");
  assert.equal(bad.starDensity, 1.8);
  assert.equal(bad.tilt, 24);
  assert.equal(bad.yaw, -60);

  // Все пресеты имеют корректные цвета
  for (const [k, p] of Object.entries(VISUAL_PRESETS)) {
    if (p.auto) continue;
    const pal = resolveVisualPalette({ preset: k }, "Test");
    assert.equal(pal.resolvedPreset, k);
    assert.equal(pal.coreRgb.length, 3);
    assert.equal(pal.armRgb.length, 3);
    assert.equal(pal.riftRgb.length, 3);
  }
  assert.deepEqual(hexToRgb01("#ffffff"), [1, 1, 1]);
  assert.deepEqual(hexToRgb01("#000000"), [0, 0, 0]);
});

test("HololithCamera 3D projection <-> plane unprojection round-trip is exact at oblique tilt and flat top-down", () => {
  const A = { width: 2000, height: 1200, pos: { a: [400, 300], b: [1600, 900], c: [1000, 600] } };
  const cam = new HololithCamera();
  cam.configure(A, 1520, 920);

  for (const [pitchDeg, yawDeg] of [[58, -18], [32, 24], [89.4, 0]]) {
    cam.jumpTo({ tx: 80, tz: -40, dist: 1400, pitch: (pitchDeg * Math.PI) / 180, yaw: (yawDeg * Math.PI) / 180 });
    for (const [ax, ay] of [[1000, 600], [520, 340], [1480, 880], [760, 710]]) {
      const pr = cam.projectAtlas(ax, ay, 0);
      assert.equal(pr.visible, true, `Point (${ax},${ay}) should be visible at pitch=${pitchDeg}`);
      const [rx, ry] = cam.screenToAtlas(pr.x, pr.y);
      assert.ok(Math.abs(rx - ax) < 0.25, `X round-trip drift too high: ${rx} vs ${ax}`);
      assert.ok(Math.abs(ry - ay) < 0.25, `Y round-trip drift too high: ${ry} vs ${ay}`);
    }
  }

  // Кламп углов и инерция
  cam.jumpTo({ pitch: 0, dist: 10 });
  assert.ok(cam.pitch >= MIN_PITCH && cam.pitch <= MAX_PITCH);
  assert.ok(cam.dist >= cam.minDist);

  const fit = cam.computeFit(A);
  assert.ok(Number.isFinite(fit.dist) && fit.dist >= cam.minDist && fit.dist <= cam.maxDist);
  const v2 = cam.toViewRect2D();
  assert.ok(v2.w >= 220 && v2.h > 100);
});

test("WebGL2 GLSL shaders have zero reversed smoothstep edges and rollback/customization wiring is intact", () => {
  for (const rel of [
    "module/apps/sector/map-webgl.mjs",
    "module/apps/sector/warp-routes-gl.mjs",
    "module/apps/sector/sector-bodies-gl.mjs",
    "module/apps/sector/planet-3d.mjs",
    "module/apps/sector/system-3d.mjs"
  ]) {
    const glSrc = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const m of glSrc.matchAll(/smoothstep\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,/g)) {
      const e0 = Number(m[1]), e1 = Number(m[2]);
      assert.ok(e0 < e1, `${rel}: GLSL smoothstep must have e0 < e1 (GLSL ES 3.00 spec), found smoothstep(${e0}, ${e1}, ...)`);
    }
  }

  const stSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/state-storage.mjs"), "utf8");
  assert.ok(stSrc.includes("sectorMapEngine") && stSrc.includes("setSectorEngine"), "state-storage.mjs must register client rollback setting sectorMapEngine");

  const chromeSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-chrome.mjs"), "utf8");
  assert.ok(chromeSrc.includes('data-act="engine-toggle"'), "map-chrome.mjs must expose 1-click engine-toggle rollback button");

  const inspSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/inspector.mjs"), "utf8");
  assert.ok(inspSrc.includes('data-vis-f="preset"') && inspSrc.includes('data-vis-f="starDensity"') && inspSrc.includes('data-act="vis-reseed"'),
    "inspector.mjs must expose live 3D Hololith customization controls");
});

test("HololithCamera zoom and pan never runaway into black void under rapid scroll or horizon drag", () => {
  const A = { width: 2000, height: 1200, pos: { a: [400, 400], b: [1000, 600], c: [1600, 800] } };
  const cam = new HololithCamera();
  cam.configure(A, 1400, 800);
  cam.jumpTo(cam.computeFit(A, { pitch: (58 * Math.PI) / 180, yaw: (-18 * Math.PI) / 180 }));
  const startDist = cam.dist;

  // 1 щелчок колеса должен приближать мягко (на 8–22%), а не улетать в зум
  cam.impulseZoom(-100, 320, 180, 0);
  for (let f = 0; f < 45; f++) cam.step(1000 + f * 16, 0.016);
  const ratio1 = cam.dist / startDist;
  assert.ok(ratio1 > 0.78 && ratio1 < 0.94, `Single wheel notch zoom ratio should be gentle, got ${ratio1.toFixed(3)}`);

  // Быстрый спам 25 щелчков приближения зажимается в minDist и держит камеру внутри сектора
  for (let k = 0; k < 25; k++) {
    cam.impulseZoom(-120, 260, 140, 0);
    cam.step(2000 + k * 16, 0.016);
  }
  for (let f = 0; f < 60; f++) cam.step(3000 + f * 16, 0.016);
  assert.ok(cam.dist >= cam.minDist - 0.1 && cam.dist <= cam.maxDist + 0.1);
  assert.ok(Math.abs(cam.tx) <= cam.cw * 0.45 && Math.abs(cam.tz) <= cam.ch * 0.45);

  // Отдаление у края экрана возвращает камеру ближе к центру, а не выталкивает в пустоту
  const distBeforeOut = Math.hypot(cam.tx, cam.tz);
  for (let k = 0; k < 14; k++) {
    cam.impulseZoom(120, 1280, 120, 0);
    for (let f = 0; f < 10; f++) cam.step(5000 + (k * 10 + f) * 16, 0.016);
  }
  assert.ok(Math.hypot(cam.tx, cam.tz) <= distBeforeOut + 1, "Zooming out should pull back toward sector center, not drift off-map");
  assert.ok(cam.dist <= cam.maxDist + 0.1);

  // Тянуть мышью у самого горизонта при низком наклоне безопасно + NaN не ломает камеру
  cam.jumpTo({ tx: 0, tz: 0, dist: 1200, pitch: MIN_PITCH, yaw: 0 });
  for (let i = 0; i < 8; i++) cam.panByScreenDelta(700, 15, 725, 30, 0.016);
  assert.ok(Number.isFinite(cam.tx) && Number.isFinite(cam.tz) && Math.abs(cam.tx) <= cam.cw * 0.45);
  cam.impulseZoom(NaN, NaN, NaN, 1);
  cam.step(9000, 0.016);
  assert.ok(Number.isFinite(cam.dist) && Number.isFinite(cam.tx) && Number.isFinite(cam.tz));
});

test("3D planet archetype resolver, Imperium Galaxy M41/M42 eras, and Stage 2/3 widgets render safely", () => {
  // 3D планеты
  const terra = resolvePlanet3DSpec({ id: "terra", name: "Терра", role: "capital", type: "Тронный мир" });
  assert.equal(terra.kind, 1); // Hive/Throne with glowing city web
  assert.equal(terra.colA.length, 3);

  const mars = resolvePlanet3DSpec({ id: "mars", name: "Марс", role: "forge", type: "Мир-кузница" });
  assert.equal(mars.kind, 2); // Forge world

  const giant = resolvePlanet3DSpec({ id: "saturn", name: "Сатурн", bodyType: "gasGiant", description: "ледяные кольца" });
  assert.equal(giant.kind, 6);
  assert.equal(giant.ring, 1);

  const bh = resolvePlanet3DSpec({ id: "bh", name: "Пасть", bodyType: "star", starClass: "blackHole" }, { asStar: true });
  assert.equal(bh.kind, 11);

  const cadiaLost = resolvePlanet3DSpec({ id: "cadia", name: "Кадия", role: "fortress" }, { lost: true });
  assert.equal(cadiaLost.shattered, 1);

  // 3D небесные тела прямо на карте сектора
  const secBH = resolveSectorBodySpec({ id: "maw", name: "Пасть Безмолвия", starClass: "blackHole" });
  assert.equal(secBH.kind, 11);
  const secHive = resolveSectorBodySpec({ id: "renos", name: "Рэнос", role: "hive", capital: true });
  assert.equal(secHive.kind, 1);
  const secRad = sectorBodyScreenRadius({ id: "renos", capital: true }, { dist: 1200 });
  assert.ok(secRad >= 20 && secRad <= 42);

  // Пресет Галактика Империума и Эпохи M41 / M42
  const imp = buildImperiumGalaxyAtlas();
  assert.ok(imp.worlds.length >= 40, `Expected >= 40 canonical worlds, got ${imp.worlds.length}`);
  assert.equal(imp.subsectors.length, 5);
  assert.ok(imp.routes.length >= 45);
  assert.ok(imp.zones.length >= 6);
  assert.equal(sectorEras(imp).length, 2);
  assert.equal(DEFAULT_ERAS_M41_M42.length, 2);

  const eraM41 = resolveActiveEra(imp, "m41");
  const eraM42 = resolveActiveEra(imp, "m42");
  assert.equal(eraM41.id, "m41");
  assert.equal(eraM42.id, "m42");
  const cadia = imp.worlds.find(w => w.id === "cadia");
  assert.equal(resolveEraNodeState(eraM41, cadia).status, "fortified");
  assert.equal(resolveEraNodeState(eraM41, cadia).lost, false);
  assert.equal(resolveEraNodeState(eraM42, cadia).status, "lost");
  assert.equal(resolveEraNodeState(eraM42, cadia).lost, true);

  // Виджеты (Архивный индекс, Эпохи, Созвездие, Хронология)
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  const prevTab = D.tab, prevLayer = D.layer, prevEdit = D.edit, prevAr = D.archiveOpen;
  try {
    D.tab = "map"; D.layer = "sector"; D.edit = false; D.archiveOpen = true;
    const nodes = Object.fromEntries(imp.worlds.map(w => [w.id, { id: w.id, name: w.name, pos: [w.x, w.y], kind: "world" }]));
    const ctx = { A: imp, systems: [], nodes, sectorName: "Галактика Империума" };
    const arHtml = renderArchiveIndex(ctx);
    assert.ok(arHtml.includes("АРХИВНЫЙ ИНДЕКС") && arHtml.includes("Терра") && arHtml.includes("Кадия"));
    assert.ok(miniRoleSvg("forge").includes("<svg"));
    const eraBar = renderEraBar(ctx);
    assert.ok(eraBar.includes("M41") && eraBar.includes("M42"));
    const conHtml = renderConstellationTab("terra", ctx);
    assert.ok(conHtml.includes("dx-con-svg") && conHtml.includes("Марс"));
    const chronHtml = renderChronicleTab("", ctx, true);
    assert.ok(chronHtml.includes("dx-tl") && chronHtml.includes("ЦИКАТРИКС"));
  } finally {
    D.tab = prevTab; D.layer = prevLayer; D.edit = prevEdit; D.archiveOpen = prevAr;
    globalThis.game = prevGame;
  }
});
