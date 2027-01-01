import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { normalizeSingleAtlas, blankAtlas, MAX_W, MAX_H, CANVAS_PRESETS, clampSize } from "../module/apps/sector/atlas-geometry.mjs";
import {
  VISUAL_PRESETS, DEFAULT_ERAS_M41_M42, normalizeVisual, resolveVisualPalette, hexToRgb01,
  sectorEras, resolveActiveEra, resolveEraNodeState
} from "../module/apps/sector/holo-visual.mjs";
import { HololithCamera, MIN_PITCH, MAX_PITCH } from "../module/apps/sector/map-cam3d.mjs";
import { resolvePlanet3DSpec } from "../module/apps/sector/planet-3d.mjs";
import {
  resolveSectorBodySpec, sectorBodyScreenRadius, systemWorldY, collectSectorSystemOrbiters,
  sectorOrbiterOrbitState, sectorOrreryFade, SECTOR_ORRERY_HIDE_DIST, SECTOR_ORRERY_FULL_DIST
} from "../module/apps/sector/sector-bodies-gl.mjs";
import { renderSystemSceneGL } from "../module/apps/sector/system3d/scene-gl.mjs";
import { renderSystemOverlay2D } from "../module/apps/sector/system3d/overlay-2d.mjs";
import { buildStarFieldData, bakeStarZoneAtten } from "../module/apps/sector/webgl/scene-packing.mjs";
import { computeZoomLod } from "../module/apps/sector/map-overlay2d.mjs";
import { resolveDiverseBodySpec, GLB_MODEL_FILES, resolveGlbModelUrl, computeSystemShipState } from "../module/apps/sector/system-3d.mjs";
import { collectBodies3D, orbitDur3D } from "../module/apps/sector/system3d/specs.mjs";
import { layoutSystem } from "../module/apps/sector/system-layout.mjs";
import { parseGlb, buildModelMatrix, buildAxialModelMatrix, buildShipModelMatrix } from "../module/apps/sector/glb-mesh-gl.mjs";
import {
  SECTOR_MODEL_IDS, SILENCE_REACH_MODEL_BY_KEY, SILENCE_REACH_BODY_MODEL_BY_NAME,
  sectorModelUrl, sectorModelPreviewUrl, resolveSectorModelId, resolveBodySectorModelId, resolveShipModelId
} from "../module/apps/sector/sector-models.mjs";
import { buildSilenceReachBlueprint, syncSilenceReachInWorld } from "../module/apps/sector/preset-silence-reach.mjs";
import { BODY_3D_MODELS, modelsForBodyType } from "../module/apps/sector/system-look.mjs";
import { bodyDossierHTML } from "../module/apps/sector-system.mjs";
import { resolveCelestialBodyIcon } from "../module/helpers/hud-icons.mjs";
import { renderSystemEditorPanel } from "../module/apps/sector/system-editor.mjs";
import { ZONE_SDF_SIZE, buildZoneSdfLayer, buildCircleSdfLayer } from "../module/apps/sector/zone-sdf.mjs";
import {
  strokeToRibbonPoly, ellipseToPoly, polyCentroid, translatePoly, simplifyPoly,
  pushUndoSnapshot, stepUndoAtlas, stepRedoAtlas, undoCount, redoCount, clearUndoHistory
} from "../module/apps/sector/editor-shapes.mjs";
import { buildImperiumGalaxyAtlas } from "../module/apps/sector/preset-imperium.mjs";
import { renderArchiveIndex, miniRoleSvg } from "../module/apps/sector/archive-index.mjs";
import { renderEraBar, renderOverlays } from "../module/apps/sector/map-chrome.mjs";
import { COMPOSITE_FS, GRID_FS, buildGalaxyFS, MAX_ZONES, MAX_LIGHTS } from "../module/apps/sector/webgl/shaders.mjs";
import { buildSmoothClosedSpline } from "../module/apps/sector/webgl/subsector-walls-gl.mjs";
import {
  isHoloAudioEnabled, toggleHoloAudio, setHoloAmbienceActive,
  playRelayClick, playAuspexPing, playWarpCue
} from "../module/apps/sector/holo-audio.mjs";
import {
  emitSectorPing, getActiveSectorPings, clearExpiredPings
} from "../module/apps/sector/holo-pings.mjs";
import { renderPlanetHero3D, renderConstellationTab, renderChronicleTab } from "../module/apps/sector/dossier-widgets.mjs";
import { D } from "../module/apps/sector/state-storage.mjs";
import { hitTestOverlay } from "../module/apps/sector/overlay2d/hit-test.mjs";
import { resolveStableSystemSlot, resolveStableAreaOffset } from "../module/apps/sector/overlay2d/layers-entities.mjs";
import { adaptiveGridStep, astrolabeSvg } from "../module/apps/sector/map-backdrop.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
    "module/apps/sector/webgl/shaders.mjs",
    "module/apps/sector/warp-routes-gl.mjs",
    "module/apps/sector/sector-bodies-gl.mjs",
    "module/apps/sector/sector-ships-gl.mjs",
    "module/apps/sector/planet-3d.mjs",
    "module/apps/sector/webgl/planet-3d-shaders.mjs",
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

test("Zone OBB + 2D SDF preserves narrow diagonal and curved warp-storm contours", () => {
  const cw = 2000, ch = 1200;
  // Узкий длинный диагональный варп-шторм под ~45° (длина ~500, ширина ~44 — как «Бич Бога-Императора»)
  const scar = [
    [820, 770], [980, 620], [1160, 440], [1190, 472], [1010, 652], [850, 802]
  ];
  const buf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE);
  const obb = buildZoneSdfLayer(scar, cw, ch, buf, 0, ZONE_SDF_SIZE);
  const ratio = Math.max(obb.rx, obb.ry) / Math.max(1, Math.min(obb.rx, obb.ry));
  assert.ok(ratio >= 3.5, `Narrow diagonal scar OBB must stay elongated, got ratio=${ratio.toFixed(2)}`);

  // Центр шрама должен быть уверенно внутри (texel > 170), а точка сбоку вдали от контура — снаружи (texel < 40)
  const sampleWorld = (ax, ay) => {
    const dpX = (ax - cw * 0.5) - obb.cx;
    const dpY = (ay - ch * 0.5) - obb.cz;
    const ca = Math.cos(obb.rot), sa = Math.sin(obb.rot);
    const lx = dpX * ca + dpY * sa;
    const ly = -dpX * sa + dpY * ca;
    const qx = lx / obb.rx, qy = ly / obb.ry;
    if (Math.abs(qx) >= 1 || Math.abs(qy) >= 1) return 0;
    const ix = Math.min(ZONE_SDF_SIZE - 1, Math.max(0, Math.floor((qx * 0.5 + 0.5) * ZONE_SDF_SIZE)));
    const iy = Math.min(ZONE_SDF_SIZE - 1, Math.max(0, Math.floor((qy * 0.5 + 0.5) * ZONE_SDF_SIZE)));
    return buf[iy * ZONE_SDF_SIZE + ix];
  };
  assert.ok(sampleWorld(995, 636) > 175, "Center spine of narrow diagonal scar must be inside SDF");
  assert.ok(sampleWorld(850, 770) > 140, "Lower tip of narrow diagonal scar must be inside SDF");
  assert.ok(sampleWorld(1160, 468) > 140, "Upper tip of narrow diagonal scar must be inside SDF");
  assert.ok(sampleWorld(910, 520) < 30, "Off-axis point outside narrow scar must stay outside SDF");
  assert.ok(sampleWorld(1090, 740) < 30, "Opposite off-axis point must stay outside SDF");

  // Круговой SDF для встроенной тьмы Чёрной Дыры
  const cBuf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE);
  buildCircleSdfLayer(0, 0, 180, 140, 0, cBuf, 0, ZONE_SDF_SIZE);
  const centerTex = cBuf[Math.floor(ZONE_SDF_SIZE / 2) * ZONE_SDF_SIZE + Math.floor(ZONE_SDF_SIZE / 2)];
  const cornerTex = cBuf[0];
  assert.ok(centerTex > 230 && cornerTex < 10, `Circle SDF center=${centerTex} corner=${cornerTex}`);
});

test("Map editor brush ribbon, oval, direct manipulation and undo/redo history work cleanly", () => {
  // 1. Кисть-лента строит узкий диагональный полигон по штриху
  const stroke = [[500, 800], [650, 680], [820, 560], [1000, 440]];
  const ribbon = strokeToRibbonPoly(stroke, 44);
  assert.ok(ribbon.length >= 10, `Expected ribbon polygon >= 10 verts, got ${ribbon.length}`);
  const buf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE);
  const obb = buildZoneSdfLayer(ribbon, 2000, 1200, buf, 0, ZONE_SDF_SIZE);
  const aspect = Math.max(obb.rx, obb.ry) / Math.max(1, Math.min(obb.rx, obb.ry));
  assert.ok(aspect >= 4.0, `Brush ribbon must preserve narrow aspect ratio, got ${aspect.toFixed(2)}`);

  // 2. Овал, центроид, перенос и упрощение
  const oval = ellipseToPoly([400, 300], [600, 460], 10);
  assert.equal(oval.length, 10);
  const c0 = polyCentroid(oval);
  assert.ok(Math.abs(c0[0] - 500) <= 2 && Math.abs(c0[1] - 380) <= 2);
  const moved = translatePoly(oval, 50, -30);
  const c1 = polyCentroid(moved);
  assert.ok(Math.abs(c1[0] - 550) <= 2 && Math.abs(c1[1] - 350) <= 2);
  const dense = [[0, 0], [5, 0], [10, 0], [100, 0], [100, 100], [0, 100]];
  const simp = simplifyPoly(dense, 25);
  assert.ok(simp.length < dense.length && simp.length >= 4);

  // 3. Undo / Redo стек атласа
  clearUndoHistory("test_ed");
  const A = blankAtlas();
  A.zones.push({ id: "z1", name: "Шторм 1", kind: "warpstorm", poly: ribbon });
  pushUndoSnapshot("test_ed", A);
  assert.equal(undoCount("test_ed"), 1);
  assert.equal(redoCount("test_ed"), 0);
  A.zones.push({ id: "z2", name: "Шторм 2", kind: "nebula", poly: oval });
  assert.equal(A.zones.length, 2);
  assert.equal(stepUndoAtlas("test_ed", A), true);
  assert.equal(A.zones.length, 1);
  assert.equal(redoCount("test_ed"), 1);
  assert.equal(stepRedoAtlas("test_ed", A), true);
  assert.equal(A.zones.length, 2);
  clearUndoHistory("test_ed");
});

test("Map editor keeps active drawing tool open and wires per-zone storm density end-to-end", () => {
  const actSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/editor-map-actions.mjs"), "utf8");
  const webglSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-webgl.mjs"), "utf8");
  const inspSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/inspector.mjs"), "utf8");
  const chromeSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-chrome.mjs"), "utf8");

  // Завершение рисования полигона/кисти/овала/подписи/системы не сбрасывает активный инструмент на select
  const createBlock = actSrc.slice(actSrc.indexOf("export async function createShapeFromPoly"), actSrc.indexOf("export async function finishPolygon"));
  assert.doesNotMatch(createBlock, /D\.tool\s*=\s*"select"/, "createShapeFromPoly must not collapse active drawing tool");
  assert.match(createBlock, /density/);

  // WebGL2 шейдер и превью плотности зоны + разделение встроенной тьмы Чёрной Дыры через отрицательный флаг
  assert.match(webglSrc, /setZoneDensityPreview\(zoneId,\s*density\)/);
  assert.match(webglSrc, /bool isIntrinsicBh = \(mt\.z < 0\.0\)/);
  assert.match(webglSrc, /float zDens = isIntrinsicBh \? 1\.0 : clamp\(mt\.z/);

  // UI инспектора зоны, левой панели кисти и шапки карты содержат редактор плотности шторма и кнопку редактора
  assert.match(inspSrc, /data-f="density"/);
  assert.match(inspSrc, /data-act="set-zone-density"/);
  assert.match(chromeSrc, /data-act="zone-density"/);
  assert.match(chromeSrc, /sx-editbtn/);
});

test("Progressive Zoom-LOD reveals only subsectors far out and progressively lights up details on zoom-in", () => {
  const far = computeZoomLod(1.02, { editing: false });
  assert.equal(far.tier, 1);
  assert.ok(far.subsectorAlpha >= 0.90, `Subsector titles must stay vivid far out, got ${far.subsectorAlpha}`);
  assert.equal(far.keyWorldAlpha, 0, "Key world labels must stay hidden at strategic far zoom");
  assert.equal(far.systemAlpha, 0, "System labels must stay hidden at strategic far zoom");
  assert.equal(far.zoneAlpha, 0);
  assert.equal(far.badgeAlpha, 0);
  assert.equal(far.closeDetailAlpha, 0);

  const midKey = computeZoomLod(0.76, { editing: false });
  assert.equal(midKey.tier, 2);
  assert.ok(midKey.keyWorldAlpha > 0.75, `Key worlds should illuminate on medium zoom, got ${midKey.keyWorldAlpha}`);
  assert.ok(midKey.systemAlpha < 0.15, "Minor systems should still fade in later than key worlds");

  const subTactical = computeZoomLod(0.54, { editing: false });
  assert.equal(subTactical.tier, 3);
  assert.equal(subTactical.keyWorldAlpha, 1);
  assert.ok(subTactical.systemAlpha > 0.85);
  assert.ok(subTactical.zoneAlpha > 0.9);
  assert.ok(subTactical.badgeAlpha > 0.5);

  const close = computeZoomLod(0.30, { editing: false });
  assert.equal(close.tier, 4);
  assert.equal(close.systemAlpha, 1);
  assert.equal(close.badgeAlpha, 1);
  assert.equal(close.closeDetailAlpha, 1);
  assert.ok(close.subsectorAlpha < far.subsectorAlpha, "Subsector labels should soften when zoomed close");

  // В режиме редактора видны все детали сразу на любом масштабе
  const edFar = computeZoomLod(1.2, { editing: true });
  assert.equal(edFar.keyWorldAlpha, 1);
  assert.equal(edFar.systemAlpha, 1);
  assert.equal(edFar.zoneAlpha, 1);
  assert.equal(edFar.closeDetailAlpha, 1);
});

test("3D star system renders all non-planet objects as 3D WebGL2 models and deduplicates neighboring planets", () => {
  // 1. Все не-планетарные объекты (станции, врата, скитальцы, аномалии, поля) имеют собственные 3D-шейдеры kind 12..16
  const expectedKinds = [
    ["station", 12],
    ["warpGate", 13],
    ["derelict", 14],
    ["anomaly", 15],
    ["dustCloud", 16],
    ["asteroidCluster", 16],
    ["radiationField", 16],
    ["gravityRiptide", 16]
  ];
  for (const [bodyType, kind] of expectedKinds) {
    const spec = resolveDiverseBodySpec({ id: `obj-${bodyType}`, name: bodyType, system: { bodyType } }, 0, 5);
    assert.equal(spec.kind, kind, `${bodyType} must map to 3D shader kind ${kind}`);
    assert.equal(spec.colA.length, 3, `${bodyType} must provide RGB colA`);
    assert.equal(spec.atmo.length, 3, `${bodyType} must provide RGB atmo`);
  }

  // 2. Соседние одинаковые миры-ульи получают разные цветовые варианты (никогда не выглядят клонами)
  const used = new Set();
  const h1 = resolveDiverseBodySpec({ id: "h1", name: "Дракхарст-Прайм", system: { bodyType: "planet", worldClass: "hive" } }, 0, 4, used, -1);
  const h2 = resolveDiverseBodySpec({ id: "h2", name: "Ардашир Квинт", system: { bodyType: "planet", worldClass: "hive" } }, 1, 4, used, h1.kind);
  const h3 = resolveDiverseBodySpec({ id: "h3", name: "Весперис Секундус", system: { bodyType: "planet", worldClass: "hive" } }, 2, 4, used, h2.kind);
  assert.equal(h1.kind, 1);
  assert.equal(h2.kind, 1);
  assert.notEqual(h1.variantIdx, h2.variantIdx, "Adjacent hive worlds must receive distinct colorways");
  assert.notEqual(h2.variantIdx, h3.variantIdx, "Three hive worlds in one system must not clone each other");

  // 3. Соседние неклассифицированные планеты получают разные архетипы поверхности
  const used2 = new Set();
  const p1 = resolveDiverseBodySpec({ id: "p1", name: "Планета I", system: { bodyType: "planet" } }, 0, 4, used2, -1);
  const p2 = resolveDiverseBodySpec({ id: "p2", name: "Планета II", system: { bodyType: "planet" } }, 1, 4, used2, p1.kind);
  const p3 = resolveDiverseBodySpec({ id: "p3", name: "Планета III", system: { bodyType: "planet" } }, 2, 4, used2, p2.kind);
  assert.notEqual(p1.kind, p2.kind, "Adjacent unclassed planets must not share the exact same kind");
  assert.notEqual(p2.kind, p3.kind, "Consecutive unclassed planets must diversify archetypes");

  // 4. Инварианты оптимизации: единый общий WebGL2-контекст досье и clip('evenodd') без дыр на орбитах
  const p3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/planet-3d.mjs"), "utf8");
  const s3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system-3d.mjs"), "utf8");
  assert.match(p3dSrc, /SHARED_PLANET_GL/, "planet-3d.mjs must use a single shared WebGL2 renderer to prevent context leaks");
  assert.match(s3dSrc, /clip\("evenodd"\)/, "system-3d.mjs must mask orbits with exact sphere clip('evenodd') so orbits never tear");
});

test("21 distinct 3D models for stations, gates, hulks, anomalies and fields diversify automatically and honor GM override", () => {
  // 1. В каталоге ровно 21 модель (5 станций + 4 врат + 4 скитальца + 4 аномалии + 4 поля)
  const totalModels = Object.values(BODY_3D_MODELS).reduce((n, arr) => n + arr.length, 0);
  assert.equal(totalModels, 21);
  assert.equal(modelsForBodyType("station").length, 5);
  assert.equal(modelsForBodyType("warpGate").length, 4);
  assert.equal(modelsForBodyType("derelict").length, 4);
  assert.equal(modelsForBodyType("anomaly").length, 4);
  assert.equal(modelsForBodyType("dustCloud").length, 4);
  assert.equal(modelsForBodyType("planet"), null);

  // 2. Умный подбор по фракции и лорным ключевым словам
  assert.equal(resolveDiverseBodySpec({ id: "s1", name: "Крепость Рамилиес", system: { bodyType: "station" } }).variantIdx, 1);
  assert.equal(resolveDiverseBodySpec({ id: "s2", name: "Станция Бета", system: { bodyType: "station", allegiance: "mechanicus" } }).variantIdx, 2);
  assert.equal(resolveDiverseBodySpec({ id: "s3", name: "Оплот", system: { bodyType: "station", allegiance: "chaos" } }).variantIdx, 3);
  assert.equal(resolveDiverseBodySpec({ id: "s4", name: "Аванпост", system: { bodyType: "station", allegiance: "xenos" } }).variantIdx, 4);
  assert.equal(resolveDiverseBodySpec({ id: "g1", name: "Дольмен Некронов", system: { bodyType: "warpGate" } }).variantIdx, 1);
  assert.equal(resolveDiverseBodySpec({ id: "a1", name: "Хроно-тессеракт", system: { bodyType: "anomaly" } }).variantIdx, 1);

  // 3. Явный выбор ГМа через modelVariant имеет приоритет
  const manual = resolveDiverseBodySpec({ id: "s5", name: "Орбитальный порт", system: { bodyType: "station", modelVariant: "3" } });
  assert.equal(manual.variantIdx, 3);
  assert.equal(manual.key, "chaosSpire");

  // 4. 5 обычных станций и 4 обычных аномалии в одной системе получают все разные 3D-модели (0 клонов)
  const used = new Set();
  const stVars = new Set();
  for (let i = 0; i < 5; i++) {
    stVars.add(resolveDiverseBodySpec({ id: `st-${i}`, name: `Станция ${i}`, system: { bodyType: "station" } }, i, 5, used).variantIdx);
  }
  assert.equal(stVars.size, 5, "5 stations in one system must receive all 5 distinct 3D models");

  const anVars = new Set();
  for (let i = 0; i < 4; i++) {
    anVars.add(resolveDiverseBodySpec({ id: `an-${i}`, name: `Сигнал ${i}`, system: { bodyType: "anomaly" } }, i, 4, used).variantIdx);
  }
  assert.equal(anVars.size, 4, "4 anomalies in one system must receive all 4 distinct 3D models");

  // 5. Редактор системы рендерит выбор 3D-модели для станций/врат/аномалий
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  try {
    const fakeBody = { id: "st1", name: "Станция Порт", system: { bodyType: "station", zone: "primaryBiosphere", modelVariant: "2" } };
    const fakeActor = { id: "sys1", name: "Тест", items: [fakeBody] };
    const html = renderSystemEditorPanel(fakeActor, fakeBody);
    assert.ok(html.includes('data-body-f="modelVariant"'), "Editor panel must expose 3D model variant selector");
    assert.ok(html.includes("Рамилиес") && html.includes("кузница"), "Station 3D model options must render");
  } finally {
    globalThis.game = prevGame;
  }
});

test("All 15 real Blender .glb 3D models exist, parse cleanly with baked COLOR_0 AO, and wire into system-3d", () => {
  const entries = Object.entries(GLB_MODEL_FILES);
  assert.equal(entries.length, 15, "Must define exactly 15 solid .glb 3D models");

  const modelsDir = path.join(ROOT, "assets/sector/models");
  for (const [key, file] of entries) {
    const [kindStr, varStr] = key.split(":");
    const url = resolveGlbModelUrl(Number(kindStr), Number(varStr));
    assert.ok(url && url.endsWith(`/${file}`), `resolveGlbModelUrl(${key}) must return URL ending with /${file}`);

    const fullPath = path.join(modelsDir, file);
    assert.ok(fs.existsSync(fullPath), `Missing .glb asset on disk: ${file}`);
    const raw = fs.readFileSync(fullPath);
    assert.ok(raw.byteLength > 8000, `${file} is suspiciously small (${raw.byteLength} bytes)`);

    const parsed = parseGlb(raw);
    const hasBakedPbrTex = parsed.primitives.some(p => (p.material?.baseTex?.bytes?.length || 0) > 1000);
    assert.ok(
      parsed.primitives.length >= 2 || hasBakedPbrTex,
      `${file} must have either multi-material primitives or baked PBR textures (prims=${parsed.primitives.length})`
    );
    let totalVerts = 0;
    for (const p of parsed.primitives) {
      assert.ok(p.vertCount >= 12, `${file} primitive must have >= 12 vertices`);
      assert.equal(p.positions.length, p.vertCount * 3);
      assert.equal(p.normals.length, p.vertCount * 3);
      assert.equal(p.colors.length, p.vertCount * 3);
      assert.equal(p.hasColorAttr, true, `${file} must export baked cavity AO COLOR_0 attribute`);
      assert.ok(p.indices && p.indices.length >= 12, `${file} primitive must have triangle indices`);
      totalVerts += p.vertCount;
    }
    assert.ok(totalVerts >= 500, `${file} must be a detailed 3D mesh (got ${totalVerts} verts)`);
  }

  // Чисто объёмные аномалии и космические поля (вихрь, пси-шторм, зев пустоты, туманность, радиация, водоворот) не используют .glb
  for (const [k, v] of [[15, 0], [15, 2], [15, 3], [16, 1], [16, 2], [16, 3], [0, 0], [10, 0]]) {
    assert.equal(resolveGlbModelUrl(k, v), null, `Volumetric/sphere (${k}:${v}) must return null GLB URL`);
  }

  // Матрица модели 3D-меша корректно переносит, масштабирует и вращает без NaN
  const m = buildModelMatrix([10, 20, -30], 25, 0.2, 0.7, -0.1);
  assert.equal(m.length, 16);
  assert.equal(m[12], 10);
  assert.equal(m[13], 20);
  assert.equal(m[14], -30);
  assert.equal(m[15], 1);
  assert.ok(Array.from(m).every(Number.isFinite), "Model matrix must have finite entries");

  // GLB WebGL2 шейдер соблюдает строгий smoothstep(e0 < e1) и system-3d использует depth: true
  const glbSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/glb-mesh-gl.mjs"), "utf8");
  const s3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system-3d.mjs"), "utf8");
  assert.match(s3dSrc, /depth:\s*true/, "system-3d.mjs must request hardware depth buffer for 3D .glb models");
  assert.match(s3dSrc, /new GlbMeshRenderer\(gl\)/, "system-3d.mjs must instantiate GlbMeshRenderer");
  assert.doesNotMatch(s3dSrc, /mapStation\(|mapWarpGate\(|mapDerelict\(|mapTesseract\(|mapAsteroids\(/, "Crude SDF fallbacks must be completely removed");
  for (const mSm of glbSrc.matchAll(/smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g)) {
    assert.ok(Number(mSm[1]) < Number(mSm[2]), `Invalid smoothstep(${mSm[1]}, ${mSm[2]}) in glb-mesh-gl.mjs`);
  }
});

test("Silence Reach Meshy hero GLBs, full-PBR renderer, and 4K sector map assets validate cleanly", () => {
  assert.equal(SECTOR_MODEL_IDS["anomaly-rift"], undefined, "Stale anomaly-rift must be removed from SECTOR_MODEL_IDS");
  assert.equal(SECTOR_MODEL_IDS["gate-mandeville"], undefined, "Non-canonical gate-mandeville must not exist");

  const activeIds = Object.keys(SECTOR_MODEL_IDS).filter(id => id !== "bastion-defense");
  assert.equal(activeIds.length, 23, `Expected 23 active PBR GLBs, got ${activeIds.length}`);
  assert.ok(fs.existsSync(path.join(ROOT, "assets/sector/models/silence-reach/bastion-defense.glb")));
  const srModelsDir = path.join(ROOT, "assets/sector/models/silence-reach");

  for (const [sysKey, modelId] of Object.entries(SILENCE_REACH_MODEL_BY_KEY)) {
    if (!modelId) continue;
    assert.ok(SECTOR_MODEL_IDS[modelId], `${sysKey} maps to unknown modelId ${modelId}`);
    assert.ok(fs.existsSync(path.join(srModelsDir, SECTOR_MODEL_IDS[modelId].file)), `Missing GLB for ${sysKey}: ${modelId}`);
    assert.ok(sectorModelUrl(modelId)?.endsWith(`/${modelId}.glb`));
  }

  for (const id of activeIds) {
    const p = path.join(srModelsDir, `${id}.glb`);
    assert.ok(fs.existsSync(p), `Missing Silence Reach GLB: ${id}.glb`);
    const raw = fs.readFileSync(p);
    assert.ok(raw.byteLength > 100_000, `${id}.glb unexpectedly small (${raw.byteLength} bytes)`);
    const parsed = parseGlb(raw);
    assert.ok(parsed.primitives.length >= 1, `${id}.glb must have >= 1 primitive`);

    let maxR = 0;
    let hasBase = false;
    let hasNormal = false;
    let hasMr = false;
    for (const prim of parsed.primitives) {
      assert.ok(prim.vertCount >= 100);
      assert.ok(prim.indices && prim.indices.length >= 300);
      if (prim.material.baseTex) hasBase = true;
      if (prim.material.normalTex) hasNormal = true;
      if (prim.material.mrTex) hasMr = true;
      const m = prim.worldMat;
      for (let i = 0; i < prim.vertCount; i++) {
        const x = prim.positions[i * 3];
        const y = prim.positions[i * 3 + 1];
        const z = prim.positions[i * 3 + 2];
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        const r = Math.hypot(wx, wy, wz);
        if (r > maxR) maxR = r;
      }
    }
    assert.ok(maxR >= 0.95 && maxR <= 1.05, `${id}.glb bounding radius must be normalized ~1.0, got ${maxR.toFixed(4)}`);
    assert.equal(hasBase, true, `${id}.glb must embed baseColorTexture`);
    assert.equal(hasNormal, true, `${id}.glb must embed normalTexture`);
    assert.equal(hasMr, true, `${id}.glb must embed metallicRoughnessTexture`);
  }

  assert.equal(resolveSectorModelId({ flags: { "warhammer-dbc": { sectorModel: "fortress-naval" } } }), "fortress-naval");
  assert.equal(resolveSectorModelId({ flags: { "warhammer-dbc": { sectorModel: "none" } }, role: "hive" }), null);
  assert.equal(resolveShipModelId({ name: "«Первый Полумрак»", rel: "player" }), "ship-raider");
  assert.equal(resolveShipModelId({ name: "«Эксплоратор Прима»", rel: "ally" }), "ship-imperial");
  assert.equal(resolveShipModelId({ name: "Неизвестный корвет", rel: "enemy" }), "ship-raider");
  assert.equal(resolveShipModelId({ name: "Рейдер Ночи", rel: "neutral" }), "ship-raider");

  const srVis = resolveVisualPalette({ preset: "silenceReach" }, "Предел Безмолвия");
  assert.equal(srVis.resolvedPreset, "silenceReach");
  const elevA = systemWorldY({ id: "a", capital: true, pos: [600, 420] });
  const elevB = systemWorldY({ id: "b", role: "pirate", pos: [1450, 760] });
  assert.ok(Number.isFinite(elevA) && Math.abs(elevA) <= 80);
  assert.ok(Number.isFinite(elevB) && Math.abs(elevB) <= 80 && elevA !== elevB);

  const mapsDir = path.join(ROOT, "assets/sector/maps/silence-reach");
  for (const mapFile of ["silence-reach-scene.webp", "silence-reach-backdrop.webp"]) {
    const mp = path.join(mapsDir, mapFile);
    assert.ok(fs.existsSync(mp), `Missing rendered map: ${mapFile}`);
    assert.ok(fs.statSync(mp).size > 10_000, `Rendered map too small: ${mapFile}`);
  }

  const glbSrc = [
    "module/apps/sector/glb-mesh-gl.mjs",
    "module/apps/sector/webgl/glb-parser.mjs"
  ].map(rel => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
  assert.match(glbSrc, /EXT_texture_webp/);
  assert.match(glbSrc, /uLinearOutput/);
  assert.match(glbSrc, /uNormalTex/);
  assert.match(glbSrc, /uMrTex/);
  assert.match(glbSrc, /uOccTex/);

  const bloomSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/bloom-pipeline.mjs"), "utf8");
  assert.match(bloomSrc, /DEPTH_COMPONENT24/);

  const shipsSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/sector-ships-gl.mjs"), "utf8");
  assert.match(shipsSrc, /linearOutput:\s*true/);
});

test("Silence Reach canonical per-body Meshy placements, spoiler masking, orbital clearance, and editor controls", () => {
  const prevFoundry = globalThis.foundry;
  const prevConst = globalThis.CONST;
  const prevGame = globalThis.game;
  try {
    let idSeq = 0;
    globalThis.foundry = {
      utils: {
        randomID: (n = 16) => `sr${(++idSeq).toString(36)}`.padEnd(n, "0").slice(0, n),
        getRoute: rel => `/${rel}`
      }
    };
    globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER: 2 } };
    globalThis.game = { user: { isGM: true } };

    const bp = buildSilenceReachBlueprint();
    const byName = new Map();
    for (const sys of bp.systems) {
      for (const item of sys.actorData.items) {
        byName.set(item.name, item);
      }
    }

    const expectedCanonical = {
      "Кольцо Десятины": "dock-tithe",
      "Станция «Сумеречный Крюк»": "outpost-asteroid",
      "Башня Влавствующих": "citadel-navigator",
      "Кладбище «Меча и Когтя»": "cruiser-wreck",
      "Порт-Сторож": "fortress-naval",
      "«Ночной Плач»": "cruiser-wreck",
      "«Свет Мучеников»": "cruiser-wreck",
      "Авто-маяк Инквизиции": "buoy-border",
      "Кольцо Железного Обета": "dock-void",
      "Вольная Верфь «Остов Титана»": "dock-void",
      "«Гнев Сегментума»": "cruiser-wreck",
      "Костяной Причал": "outpost-asteroid",
      "Шпиль Чёрной Слезы": "gate-webway"
    };
    for (const [bName, modelId] of Object.entries(expectedCanonical)) {
      const bItem = byName.get(bName);
      assert.ok(bItem, `Missing canonical body ${bName} in Silence Reach blueprint`);
      assert.equal(bItem.flags?.["warhammer-dbc"]?.sectorModel, modelId, `${bName} must bind ${modelId}`);
      assert.equal(SILENCE_REACH_BODY_MODEL_BY_NAME[bName], modelId);
      assert.equal(resolveBodySectorModelId(bItem), modelId);
    }

    // Планеты, луны и газовые гиганты больше НЕ подменяются полусферами/комками world-*.glb — всегда полноценные 3D-сферы
    for (const pName of ["Рэнос Прайм", "Венец Аквилы", "Феррум-Ноктис", "Осколок-VIII", "Умбра-Прайм", "Бастион Арктурия"]) {
      const bItem = byName.get(pName);
      assert.ok(bItem, `Missing planet ${pName} in Silence Reach blueprint`);
      assert.equal(SILENCE_REACH_BODY_MODEL_BY_NAME[pName], undefined, `${pName} must stay a full 3D procedural sphere`);
      assert.equal(resolveBodySectorModelId(bItem), null, `${pName} must not resolve legacy planetary GLB`);
    }

    // Неименованные / процедурные тела вне реестра каноничных 3D-моделей остаются процедурными
    for (const pName of ["Обычный мир", "Безымянная луна", "Пояс Обломков-1"]) {
      assert.equal(SILENCE_REACH_BODY_MODEL_BY_NAME[pName], undefined);
      assert.equal(resolveBodySectorModelId({ id: "proc", name: pName, system: { bodyType: "planet" } }), null);
    }
    const beltItem = bp.systems.flatMap(s => s.actorData.items).find(i => i.system?.bodyType === "asteroidBelt");
    if (beltItem) {
      assert.equal(beltItem.flags?.["warhammer-dbc"]?.sectorModel, undefined, "Asteroid belt must stay procedural particle belt");
    }

    // Авто-синхронизация в мире, где сектора нет, безопасно пропускается
    globalThis.game = { user: { isGM: true }, actors: [], settings: { get: () => ({}) } };
    return syncSilenceReachInWorld().then(syncRes => {
      assert.equal(syncRes?.skipped, true, "syncSilenceReachInWorld must cleanly skip worlds without Silence Reach");
      globalThis.game = { user: { isGM: true } };

      const renosSys = bp.systems.find(s => s.key === "renos");
      const renosPrime = renosSys.actorData.items.find(i => i.name === "Рэнос Прайм");
      const renosSpec = resolveDiverseBodySpec({ id: renosPrime._id, ...renosPrime }, 0, 5);
      assert.equal(renosSpec.customGlbUrl, undefined, "Planet must render as full 3D sphere, not Meshy half-planet");
      const legacyIcePlanetSpec = resolveDiverseBodySpec({
        id: "ice-legacy", name: "Осколок-VIII",
        flags: { "warhammer-dbc": { sectorModel: "world-ice" } },
        system: { bodyType: "planet", climate: "ice" }
      }, 0, 5);
      assert.equal(legacyIcePlanetSpec.customGlbUrl, undefined, "Legacy world-ice flag on existing world actor must be ignored in favor of real 3D ice sphere");

      const noneSpec = resolveDiverseBodySpec({
        id: "none1", name: "Рэнос Прайм",
        flags: { "warhammer-dbc": { sectorModel: "none" } },
        system: renosPrime.system
      }, 0, 5);
      assert.equal(noneSpec.customGlbUrl, undefined);

      const plainSpec = resolveDiverseBodySpec({ id: "plain1", name: "Обычный мир", system: { bodyType: "planet" } }, 0, 5);
      assert.equal(plainSpec.customGlbUrl, undefined);

      const aquilaSys = bp.systems.find(s => s.key === "aquila_crown");
      const fakeAquilaActor = {
        id: "sys-aquila",
        name: aquilaSys.name,
        items: aquilaSys.actorData.items.map(it => ({ ...it, id: it._id }))
      };
      const S3D = { time: 0, _specCache: new Map(), _systemSpecs: new Map() };
      const layPlayer = layoutSystem(fakeAquilaActor, false);
      const { bodies3D: playerBodies } = collectBodies3D(S3D, layPlayer, false);
      const martyrPlayer = playerBodies.find(b => b.id === aquilaSys.actorData.items.find(i => i.name === "«Свет Мучеников»")._id);
      assert.equal(martyrPlayer.isMasked, true, "Unscouted signal derelict must mask custom 3D silhouette for players");

      const { bodies3D: gmBodies } = collectBodies3D(S3D, layoutSystem(fakeAquilaActor, true), true);
      const martyrGM = gmBodies.find(b => b.id === martyrPlayer.id);
      assert.equal(martyrGM.isMasked, false, "GM must see custom 3D model on unscanned derelict");

      const ferrumSys = bp.systems.find(s => s.key === "ferrum_noctis");
      const fakeFerrumActor = {
        id: "sys-ferrum",
        name: ferrumSys.name,
        items: ferrumSys.actorData.items.map(it => ({ ...it, id: it._id }))
      };
      const ferrumLay = layoutSystem(fakeFerrumActor, true);
      const { bodies3D: ferrumBodies } = collectBodies3D(S3D, ferrumLay, true);
      const ringDock = ferrumBodies.find(b => b.body?.name === "Кольцо Железного Обета");
      assert.ok(ringDock?.moonOrbR > 35, `Expected clear orbital separation for dock around forge world, got ${ringDock?.moonOrbR}`);
      assert.ok(ringDock?.spec?.customGlbUrl?.endsWith("/dock-void.glb"));

      const edStationHtml = renderSystemEditorPanel(fakeFerrumActor, { ...ferrumSys.actorData.items.find(i => i.name === "Кольцо Железного Обета"), id: "dock1" });
      assert.ok(edStationHtml.includes('data-body-f="sectorModel"'), "System editor must render structure sectorModel selector for stations");
      assert.ok(edStationHtml.includes("cruiser-wreck") && edStationHtml.includes("dock-void"));
      assert.equal(edStationHtml.includes("world-ice"), false, "Editor selector must exclude legacy half-planet Meshy meshes");
      const edPlanetHtml = renderSystemEditorPanel(fakeFerrumActor, { ...ferrumSys.actorData.items.find(i => i.name === "Феррум-Ноктис"), id: "fn1" });
      assert.equal(edPlanetHtml.includes('data-body-f="sectorModel"'), false, "Spherical planets should not expose half-planet GLB override selector");

      // Проверка мини-оррериев на карте сектора: звёзды + прямые планеты + маскировка сигналов + синтез пустых систем
      const thramasSys = bp.systems.find(s => s.key === "thramas_wedge");
      const thramasOrrery = collectSectorSystemOrbiters({ id: "thr", name: thramasSys.name, actor: { items: thramasSys.actorData.items } }, { isGM: true });
      assert.equal(thramasOrrery.stars.length, 2, "Binary system thramas_wedge must expose 2 central stars");
      assert.ok(thramasOrrery.orbiters.length >= 2 && thramasOrrery.orbiters.length <= 5);

      const renosOrrery = collectSectorSystemOrbiters({ id: "ren", name: renosSys.name, role: "hive", actor: { items: renosSys.actorData.items } }, { isGM: false });
      assert.ok(renosOrrery.orbiters.some(o => o.name === "Рэнос Прайм" && o.modelId === null && o.planetSpec?.kind === 1));

      const aqPlayerOrrery = collectSectorSystemOrbiters({ id: "aq", name: aquilaSys.name, actor: fakeAquilaActor }, { isGM: false });
      const aqGmOrrery = collectSectorSystemOrbiters({ id: "aq", name: aquilaSys.name, actor: fakeAquilaActor }, { isGM: true });
      assert.equal(aqPlayerOrrery.orbiters.some(o => o.name === "«Свет Мучеников»"), false, "Unscouted derelict must be omitted for players on sector orrery");
      assert.equal(aqGmOrrery.orbiters.some(o => o.name === "«Свет Мучеников»"), true, "Unscouted derelict must be shown to GM on sector orrery");

      const shadowSys = bp.systems.find(s => s.key === "shadow_gate");
      const shPlayerOrrery = collectSectorSystemOrbiters({ id: "shg", name: shadowSys.name, actor: { items: shadowSys.actorData.items } }, { isGM: false });
      const shGmOrrery = collectSectorSystemOrbiters({ id: "shg", name: shadowSys.name, actor: { items: shadowSys.actorData.items } }, { isGM: true });
      assert.equal(shPlayerOrrery.orbiters.some(o => o.name === "Шпиль Чёрной Слезы"), false);
      assert.equal(shGmOrrery.orbiters.some(o => o.name === "Шпиль Чёрной Слезы"), true);

      const synOrrery = collectSectorSystemOrbiters({ id: "syn-1", name: "Новый рубеж", role: "forge", starClass: "blueGiant" }, { isGM: false });
      assert.equal(synOrrery.stars.length, 1);
      assert.ok(synOrrery.orbiters.length >= 2 && synOrrery.orbiters.length <= 3, "Synthetic empty system must generate 2-3 procedural orbiting worlds");
    });
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.CONST = prevConst;
    globalThis.game = prevGame;
  }
});

test("Sector Cartographer boot & drawer ESM entry points import cleanly and GlbMeshRenderer optimizes texture VRAM/depth", async () => {
  const prevHooks = globalThis.Hooks;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevFoundry = globalThis.foundry;
  try {
    globalThis.Hooks = { on() {}, once() {}, off() {} };
    globalThis.game = {
      user: { isGM: true },
      settings: { get() { return null; }, register() {} },
      actors: new Map(),
      world: { id: "w" },
      system: { id: "warhammer-dbc" },
      i18n: { localize: s => s, format: s => s }
    };
    globalThis.ui = { notifications: { warn() {}, error() {}, info() {} } };
    const mkEl = () => ({
      className: "", style: {}, dataset: {},
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      addEventListener() {}, setAttribute() {}, appendChild() {},
      querySelector() { return null; }, querySelectorAll() { return []; }
    });
    globalThis.document = {
      body: { classList: { toggle() {}, add() {}, remove() {} }, appendChild() {} },
      head: { appendChild() {} },
      getElementById() { return null; },
      querySelector() { return null; },
      createElement: mkEl
    };
    globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia() { return { matches: false }; }, devicePixelRatio: 1 };
    globalThis.foundry = {
      utils: { deepClone: x => structuredClone(x), mergeObject: (a, b) => Object.assign({}, a, b), randomID: () => "id1", getRoute: p => `/${p}` }
    };

    const bootMod = await import("../module/apps/sector/boot.mjs");
    const drawerMod = await import("../module/apps/sector-drawer.mjs");
    assert.equal(typeof bootMod.initSectorDrawer, "function");
    assert.equal(typeof bootMod.toggleSectorDrawer, "function");
    assert.equal(typeof drawerMod.initSectorDrawer, "function");
    assert.equal(typeof drawerMod.toggleSectorDrawer, "function");
    assert.equal(typeof drawerMod.refreshSectorDrawer, "function");

    const mapRenderMod = await import("../module/apps/sector/map-render.mjs");
    assert.equal(typeof mapRenderMod.holoSetDragPreview, "function");

    const glbSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/glb-mesh-gl.mjs"), "utf8");
    assert.match(glbSrc, /maxTexSize/, "GlbMeshRenderer must support maxTexSize downscaling");
    assert.match(glbSrc, /beginBatch/, "GlbMeshRenderer must expose beginBatch uniform batching");
    assert.match(glbSrc, /if\s*\(opts\?\.clearDepth\s*===\s*true\)\s*gl\.clear\(gl\.DEPTH_BUFFER_BIT\)/,
      "GlbMeshRenderer.draw must not unconditionally clear depth buffer on every model draw");
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.foundry = prevFoundry;
  }
});

test("LOD GLBs, Silence Reach diversity (19 systems), orbital motion math, and star zone baking", () => {
  // 1. All 24 LOD GLBs exist, resolve via sectorModelUrl({ lod: true }), parse cleanly, and fit <= 6000 tris
  for (const [id, spec] of Object.entries(SECTOR_MODEL_IDS)) {
    assert.ok(sectorModelUrl(id).endsWith(`/${spec.file}`));
    assert.ok(sectorModelUrl(id, { lod: true }).endsWith(`/lod/${spec.file}`));
    const lodPath = path.join(ROOT, "assets/sector/models/silence-reach/lod", spec.file);
    assert.ok(fs.existsSync(lodPath), `Missing LOD GLB: ${lodPath}`);
    const buf = fs.readFileSync(lodPath);
    const parsed = parseGlb(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    assert.ok(parsed.primitives.length >= 1, `${spec.file} LOD must have >= 1 primitive`);
    const tris = parsed.primitives.reduce((acc, p) => acc + Math.round((p.indices ? p.indices.length : p.positions.length / 3) / 3), 0);
    assert.ok(tris > 0 && tris <= 6000, `${spec.file} LOD tris=${tris} must be <= 6000`);
  }

  // 2. All 19 Silence Reach systems have >= 3 orbiters (>= 2 worlds, >= 1 station/derelict/gate) and zero duplicate models
  const prevFoundry = globalThis.foundry;
  const prevConst = globalThis.CONST;
  const prevGame = globalThis.game;
  try {
    globalThis.foundry = { utils: { deepClone: x => structuredClone(x), randomID: () => "id1" } };
    globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER: 2 } };
    globalThis.game = { user: { isGM: true } };

    const bp = buildSilenceReachBlueprint();
    assert.equal(bp.systems.length, 27);
    for (const sys of bp.systems) {
      const items = sys.actorData.items.filter(i => i.type === "celestialBody");
      const starIds = new Set(items.filter(i => i.system?.bodyType === "star").map(i => i._id));
      const directOrbiters = items.filter(i =>
        starIds.has(i.system?.parentId) && ["planet", "gasGiant", "station", "derelict", "warpGate"].includes(i.system?.bodyType)
      );
      const gmOrrery = collectSectorSystemOrbiters({ id: sys.key, name: sys.name, actor: { items } }, { isGM: true });
      const planetCnt = directOrbiters.filter(i => i.system?.bodyType === "planet" || i.system?.bodyType === "gasGiant").length;
      const stationCnt = directOrbiters.filter(i => ["station", "derelict", "warpGate"].includes(i.system?.bodyType)).length;
      assert.ok(gmOrrery.orbiters.length >= 3, `${sys.key}: expected >= 3 orbiters, got ${gmOrrery.orbiters.length}`);
      assert.ok(planetCnt >= 2, `${sys.key}: expected >= 2 direct planets/giants, got ${planetCnt}`);
      assert.ok(stationCnt >= 1, `${sys.key}: expected >= 1 direct station/derelict/gate, got ${stationCnt}`);

      const seenModels = new Set();
      for (const it of items) {
        const mid = it.flags?.["warhammer-dbc"]?.sectorModel;
        if (!mid || mid === "none") continue;
        assert.equal(seenModels.has(mid), false, `${sys.key}: duplicate sectorModel '${mid}' on '${it.name}'`);
        seenModels.add(mid);
      }
    }

    // 3. Synthetic empty system generates 3 diverse orbiters: 2 procedural planets + 1 3D station
    const syn = collectSectorSystemOrbiters({ id: "syn-diverse", name: "Новый Предел", role: "pirate" }, { isGM: false });
    assert.equal(syn.orbiters.length, 3);
    assert.ok(syn.orbiters.some(o => o.bodyType === "planet" && o.modelId === null && o.planetSpec));
    assert.ok(syn.orbiters.some(o => o.bodyType === "station" && o.modelId === "outpost-asteroid"));
    assert.equal(syn.orbiters.filter(o => o.modelId).length, 1);
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.CONST = prevConst;
    globalThis.game = prevGame;
  }

  // 4. sectorOrbiterOrbitState advances smoothly and keeps cohesive direction per system
  const s0 = sectorOrbiterOrbitState(12345, 0, 25, 0);
  const s1 = sectorOrbiterOrbitState(12345, 0, 25, 5);
  const sOuter = sectorOrbiterOrbitState(12345, 2, 53, 5);
  assert.notEqual(s0.ang, s1.ang);
  assert.equal(s1.dirSign, sOuter.dirSign, "System planets should orbit cohesively in one direction");
  assert.ok(Math.abs(s1.omega) > Math.abs(sOuter.omega), "Inner planets must orbit faster than outer planets");

  // 5. Star vertex buffer uses 7 floats/star with baked aZoneAtten
  const built = buildStarFieldData(1800, 1200, 777, 1.0, 0.8);
  assert.equal(built.data.length, built.count * 7);
  const sdfBuf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE * 2);
  sdfBuf.fill(255);
  const zPos = new Float32Array([0, 0, 500, 500, 0, 0, 0, 0]);
  const zMeta = new Float32Array([2, 0, 1, 0, 0, 0, 0, 0]);
  bakeStarZoneAtten(built.data, built.count, 1, zPos, zMeta, sdfBuf, ZONE_SDF_SIZE);
  for (let i = 0; i < Math.min(built.count, 200); i++) {
    const att = built.data[i * 7 + 6];
    assert.ok(att >= 0 && att <= 1, `Expected valid aZoneAtten in [0,1], got ${att}`);
  }
});

test("System3D renderSystemSceneGL handles ships without ReferenceError, planets orbit cleanly, and sector overview hides distant orbiters", () => {
  // 1. renderSystemSceneGL must accept ships3D cleanly and not throw ReferenceError
  const mockGl = {
    VERTEX_SHADER: 0, FRAGMENT_SHADER: 1, COMPILE_STATUS: 2, LINK_STATUS: 3, DEPTH_BUFFER_BIT: 256,
    BLEND: 3042, DEPTH_TEST: 2929, CULL_FACE: 2884, SRC_ALPHA: 770, ONE: 1, ONE_MINUS_SRC_ALPHA: 771,
    TRIANGLES: 4, POINTS: 0, ARRAY_BUFFER: 34962,
    isContextLost: () => false,
    viewport() {}, disable() {}, enable() {}, depthMask() {}, clear() {}, blendFunc() {},
    useProgram() {}, bindVertexArray() {}, bindBuffer() {}, drawArrays() {},
    uniform1f() {}, uniform1i() {}, uniform3fv() {}, uniformMatrix4fv() {}
  };
  const cam = new HololithCamera();
  cam.configure({ width: 1400, height: 1400 }, 800, 600);
  cam.jumpTo({ tx: 0, tz: 0, dist: 600, pitch: 0.9, yaw: -0.3 });
  const fakeS3D = {
    gl: mockGl,
    _contextLost: false,
    glb: { isReady: () => false, draw: () => false },
    cam,
    skyProg: { prog: 1, u: {} },
    beltProg: { prog: 2, u: {} },
    bodyProg: { prog: 3, u: {} },
    emptyVao: 1,
    quadVao: 2,
    beltVao: 3,
    beltCount: 0,
    time: 2.5,
    hoverId: "",
    _modelMat: new Float32Array(16)
  };
  const gpuShips = renderSystemSceneGL(fakeS3D, {
    pw: 800, ph: 600, vw: 800, vh: 600, dpr: 1,
    lay: { actorId: "sys1" },
    vis: { bgRgb: [0.02, 0.03, 0.05] },
    mood: { moodA: [0.2, 0.3, 0.4], moodB: [0.1, 0.2, 0.3], isBH: 0 },
    bodies3D: [],
    mainStarPos: [0, 0, 0],
    mainStarCol: [1, 0.85, 0.6],
    activeBodyId: "",
    ships3D: [{ f: { id: "s1", rel: "player" }, shipWorld: [10, 0, 10], yaw: 0, bank: 0, glbUrl: "/mock.glb", colRgb: [1, 1, 1] }]
  });
  assert.ok(gpuShips instanceof Set);
  assert.equal(typeof renderSystemOverlay2D, "function");

  // 2. collectBodies3D advances planet & moon orbital positions when S3D.time increases
  const fakeActor = {
    id: "sys-orbit-check",
    name: "Тест Орбит",
    items: [
      { id: "st1", name: "Солнце", type: "celestialBody", system: { bodyType: "star", starClass: "yellowDwarf" } },
      { id: "pl1", name: "Планета I", type: "celestialBody", system: { bodyType: "planet", parentId: "st1", zone: "primaryBiosphere", scouted: true } },
      { id: "mn1", name: "Луна I", type: "celestialBody", system: { bodyType: "moon", parentId: "pl1", scouted: true } }
    ]
  };
  const lay = layoutSystem(fakeActor, true);
  const s3dA = { time: 0, _specCache: new Map(), _systemSpecs: new Map() };
  const s3dB = { time: 6.0, _specCache: new Map(), _systemSpecs: new Map() };
  const bA = collectBodies3D(s3dA, lay, true).bodies3D;
  const bB = collectBodies3D(s3dB, lay, true).bodies3D;
  const plA = bA.find(b => b.id === "pl1");
  const plB = bB.find(b => b.id === "pl1");
  const mnA = bA.find(b => b.id === "mn1");
  const mnB = bB.find(b => b.id === "mn1");
  assert.ok(Math.hypot(plB.pos[0] - plA.pos[0], plB.pos[2] - plA.pos[2]) > 5, "Planet must orbit cleanly as S3D.time advances");
  assert.ok(Math.hypot(mnB.pos[0] - mnA.pos[0], mnB.pos[2] - mnA.pos[2]) > 5, "Moon must orbit cleanly as S3D.time advances");

  // 3. sectorOrreryFade hides orbiters on far sector overview and reveals them cleanly on zoom-in
  assert.equal(sectorOrreryFade(SECTOR_ORRERY_HIDE_DIST), 0);
  assert.equal(sectorOrreryFade(1800), 0);
  assert.equal(sectorOrreryFade(SECTOR_ORRERY_FULL_DIST), 1);
  assert.equal(sectorOrreryFade(400), 1);
  const midHigh = sectorOrreryFade(500);
  const midLow = sectorOrreryFade(600);
  assert.ok(midHigh > midLow && midLow > 0 && midHigh < 1, "sectorOrreryFade must decrease smoothly with distance");
});

test("Foundry embedded Item.actor getter never leaks parent StarSystem sectorModel onto stars or unflagged bodies", () => {
  const parentActor = {
    id: "sys-tartar",
    documentName: "Actor",
    type: "starSystem",
    flags: { "warhammer-dbc": { sectorModel: "fortress-naval" } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
  const legacyPlanetActor = {
    id: "sys-ice",
    documentName: "Actor",
    type: "starSystem",
    flags: { "warhammer-dbc": { sectorModel: "world-ice" } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
  const starItem = {
    id: "st-tartar",
    name: "Тартар",
    documentName: "Item",
    type: "celestialBody",
    actor: parentActor,
    flags: { "warhammer-dbc": { sectorModel: "fortress-naval" } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: { bodyType: "star", starClass: "redGiant" }
  };
  const unflaggedStationItem = {
    id: "st-plain",
    name: "Орбитальный Пост",
    documentName: "Item",
    type: "celestialBody",
    actor: parentActor,
    flags: {},
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: { bodyType: "station", zone: "primaryBiosphere" }
  };

  assert.equal(resolveBodySectorModelId(starItem), null, "Star item must never resolve a GLB even with flag or Item.actor");
  assert.equal(resolveBodySectorModelId(unflaggedStationItem), null, "Unflagged station item must never inherit parent StarSystem sectorModel via .actor");
  assert.equal(resolveDiverseBodySpec(starItem, 0, 1).customGlbUrl, undefined, "Star 3D spec must stay procedural without customGlbUrl");
  assert.equal(resolveSectorModelId({ id: "sys-tartar", actor: parentActor }), "fortress-naval", "Sector map system node still unwraps real structure model on parentActor");
  assert.equal(resolveSectorModelId({ id: "sys-ice", actor: legacyPlanetActor }), null, "Legacy half-planet flag on system falls back to real procedural 3D planet");
});

test("Bridge tactical hololith upgrades: audio, pings, overlays & GLSL shaders", () => {
  // 1. Procedural audio is default-off and Node-safe when toggled
  assert.equal(isHoloAudioEnabled(), false);
  assert.equal(toggleHoloAudio(true), true);
  setHoloAmbienceActive(true);
  playRelayClick();
  playAuspexPing();
  playWarpCue("in");
  playWarpCue("out");
  setHoloAmbienceActive(false);
  assert.equal(toggleHoloAudio(false), false);

  // 2. Networked sector pings add, filter by atlasId, and expire cleanly
  const t0 = performance.now();
  const p1 = emitSectorPing(420, 610, { label: "Бастион", color: "#58d4ff", atlasId: "atlas-a", dur: 2500 });
  const p2 = emitSectorPing(100, 150, { label: "Другой атлас", atlasId: "atlas-b", dur: 2500 });
  assert.ok(p1 && p2);
  const activeA = getActiveSectorPings(t0 + 100, "atlas-a");
  assert.equal(activeA.length, 1);
  assert.equal(activeA[0].label, "Бастион");
  clearExpiredPings(t0 + 5000);
  assert.equal(getActiveSectorPings(t0 + 5000, "atlas-a").length, 0);

  // 3. Overlay chrome exposes factions layer, tactical bridge mode, and audio toggle (inside View popover)
  const prevLayer = D.layer;
  const prevLayersOpen = D.layersOpen;
  const prevGameOv = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  D.layer = "sector";
  D.layersOpen = true;
  const ovHtml = renderOverlays();
  assert.ok(ovHtml.includes('data-ov="factions"'), "Factions overlay button present");
  assert.ok(ovHtml.includes('data-act="holo-tac-toggle"'), "Tactical bridge mode toggle present");
  assert.ok(ovHtml.includes('data-act="holo-audio-toggle"'), "Audio cogitator toggle present");
  D.layer = prevLayer;
  D.layersOpen = prevLayersOpen;
  globalThis.game = prevGameOv;

  // 4. Shaders include tactical composite mode & night-side GLB glow
  assert.ok(COMPOSITE_FS.includes("uTacMode") && COMPOSITE_FS.includes("uTime"), "COMPOSITE_FS has tactical uniforms");
  const starBodiesSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/sector-bodies-gl.mjs"), "utf8");
  assert.ok(starBodiesSrc.includes("uStarStyle"), "sector-bodies-gl.mjs defines distinctive star styles");
  const glbFsSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/glb-mesh-gl.mjs"), "utf8");
  assert.ok(glbFsSrc.includes("nightFactor") && glbFsSrc.includes("terminator"), "glb-mesh-gl.mjs boosts night-side glow");

  // 5. System 3D stars scale properly from STAR_SIZE (larger than planets) and blackHole uses violet palette
  const starSpecActor = {
    id: "sys-star-scale",
    name: "Тест Звезды",
    items: [
      { id: "st-y", name: "Жёлтая", type: "celestialBody", system: { bodyType: "star", starClass: "yellowDwarf" } },
      { id: "pl-s", name: "Планета", type: "celestialBody", system: { bodyType: "planet", parentId: "st-y", zone: "primaryBiosphere", scouted: true } }
    ]
  };
  const starLay = layoutSystem(starSpecActor, true);
  const { bodies3D: scaleBodies } = collectBodies3D({ time: 0, _specCache: new Map(), _systemSpecs: new Map() }, starLay, true);
  const bigStar = scaleBodies.find(b => b.id === "st-y");
  const smallPlanet = scaleBodies.find(b => b.id === "pl-s");
  assert.ok(bigStar && bigStar.r >= 60, `Expected System3D star radius >= 60, got ${bigStar?.r}`);
  assert.ok(smallPlanet && bigStar.r > smallPlanet.r * 2.2, "System3D star must be visually larger than planets");

  const bhViolet = resolvePlanet3DSpec({ id: "bh-maw", name: "Пасть", bodyType: "star", starClass: "blackHole" }, { asStar: true });
  assert.equal(bhViolet.kind, 11);
  assert.ok(bhViolet.colA[2] > bhViolet.colA[0], "Black hole accretion palette uses cold violet tones");

  // 6. Subsector 3D spline builder & elevated hololith stems above astrolabe plane y=0
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const sp = buildSmoothClosedSpline(sq, 6);
  assert.equal(sp.length, 24);
  assert.deepEqual(buildSmoothClosedSpline([[0, 0], [1, 1]], 5), []);
  assert.ok(systemWorldY({ id: "ren", capital: true }) > 20, "Elevated nodes float above y=0");
  assert.ok(systemWorldY({ id: "bh", starClass: "blackHole" }) > 20, "Black hole also elevates with holo stem");
  assert.ok(GRID_FS.includes("rBezel") && GRID_FS.includes("spokes"), "GRID_FS renders circular polar astrolabe");

  // 7. Sector map renders ONLY stellar bodies (no landmark planets, no close-up orbiters/rings) and seam-free black hole disk
  assert.equal(starBodiesSrc.includes('kind: "landmark"'), false, "Sector map must not replace stars with planetary landmark GLBs");
  assert.equal(starBodiesSrc.includes("landmarkReady"), false, "landmarkReady branch must be removed");
  assert.equal(starBodiesSrc.includes("this._renderOrbitRings("), false, "Sector map must not draw orbital rings around stars");
  assert.equal(starBodiesSrc.includes('kind: "orbiter"'), false, "Sector map must not draw orbiting planets/stations at any zoom");
  assert.equal(starBodiesSrc.includes("if (rp.z > 0.0)"), false, "Sector black hole disk uses smooth visDiskA instead of rp.z > 0 split");
  assert.ok(starBodiesSrc.includes("visDiskA"), "Sector black hole shader uses smooth visDiskA occlusion");
  const sys3dShadersSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system3d/shaders.mjs"), "utf8");
  assert.equal(sys3dShadersSrc.includes("if (rp.z > 0.0)"), false, "System3D black hole disk uses smooth visDiskA instead of rp.z > 0 split");
  assert.ok(sys3dShadersSrc.includes("visDiskA"), "System3D black hole shader uses smooth visDiskA occlusion");

  // 8. HololithCamera zoom direction reversal & 240Hz convergence never stick
  const zoomCam = new HololithCamera();
  zoomCam.configure({ width: 2000, height: 1200 }, 1400, 800);
  zoomCam.jumpTo({ tx: 0, tz: 0, dist: 1200, pitch: (58 * Math.PI) / 180, yaw: 0 });
  for (let i = 0; i < 4; i++) zoomCam.impulseZoom(-100, 700, 400, 0);
  zoomCam.step(100, 0.016);
  zoomCam.impulseZoom(100, 700, 400, 0);
  assert.ok(zoomCam.targetDist > zoomCam.dist, "Reversing scroll direction must immediately reverse targetDist");
  for (let i = 0; i < 180; i++) zoomCam.step(200 + i * 4, 0.004);
  assert.equal(zoomCam.dist, zoomCam.targetDist, "240Hz frame steps must converge cleanly to targetDist");
  assert.equal(zoomCam.zoomVel, 0, "Converged zoom must clear zoomVel");

  // 9. Radiation fields / non-planet phenomena use proper sprites & no fake star-warp banner
  const ashField = {
    id: "ash-exterm",
    name: "Пепел Экстерминатуса",
    type: "celestialBody",
    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/star/star-warp.webp",
    system: { bodyType: "radiationField", zone: "innerCauldron", scouted: true, resources: {} }
  };
  assert.ok(resolveCelestialBodyIcon(ashField).endsWith("assets/sector/sprites/radiation-0.webp"));
  const fakeActor = {
    id: "sys-ash",
    name: "Осуждённый-IX",
    system: {},
    items: { get: () => null, filter: () => [] }
  };
  const ashHtml = bodyDossierHTML(ashField, { isGM: true, actor: fakeActor, ships: [] });
  assert.ok(ashHtml.includes("radiation-0.webp"), "Radiation field dossier must show radiation sprite");
  assert.equal(ashHtml.includes("star-warp.webp"), false, "Radiation field dossier must not show legacy star-warp banner");

  // 10. Sector nebula & interior subsector smoke disabled; SectorBodiesGL render draws main star only
  const bloomSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/bloom-pipeline.mjs"), "utf8");
  const wallsSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/subsector-walls-gl.mjs"), "utf8");
  const galaxyFs = buildGalaxyFS();
  assert.ok(bloomSrc.includes("isGalactic ? vis.nebulaGain : 0.0"), "Sector pass disables global spiral nebula");
  assert.ok(galaxyFs.includes("uNebulaGain > 0.005"), "Galaxy shader gates global spiral/sky nebula on uNebulaGain");
  assert.equal(wallsSrc.includes("NEBULA_FILL_FS"), false, "SubsectorWallsGL omits dead interior cloudy nebula smoke shader");
  assert.equal(wallsSrc.includes("nebProg"), false, "SubsectorWallsGL omits dead nebProg allocation");
  assert.ok(starBodiesSrc.includes('this._getSpec(d.s, d.isLost, "star")'),
    "SectorBodiesGL renders only main star on sector map at all zoom levels");

  // 11. GPU/CPU optimization & bugfix regressions (no fboBg, wasIdleAmbient guard, dead orbitProg removed, planet3d restore, depth<=10 guards, hitTestOverlay)
  assert.equal(bloomSrc.includes("progs.copy"), false, "bloom-pipeline.mjs renders galaxy directly into mainTargetFbo without copy pass");
  assert.equal(bloomSrc.includes("makeValidatedFbo(gl, bgW"), false, "bloom-pipeline.mjs skips redundant full-res fboBg allocation");
  assert.equal(starBodiesSrc.includes("this.orbitProg"), false, "SectorBodiesGL omits dead orbitProg compilation");
  assert.equal(starBodiesSrc.includes("_orbitStaticFloats"), false, "SectorBodiesGL omits dead 768KB orbit typed array buffers");

  const holoSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-hololith.mjs"), "utf8");
  assert.ok(holoSrc.includes("wasIdleAmbient"), "map-hololith.mjs guards idle-to-active frameMs to prevent false DPR drops");

  const p3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/planet-3d.mjs"), "utf8");
  assert.ok(p3dSrc.includes("maxTexSize = 512"), "DossierPlanet3D caps GLB texture uploads to 512px");
  assert.ok(p3dSrc.includes("glb.onAssetReady"), "DossierPlanet3D redraws immediately once GLB finishes loading");
  assert.ok(p3dSrc.includes("webglcontextrestored"), "DossierPlanet3D handles webglcontextrestored");

  const s3dOvSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system3d/overlay-2d.mjs"), "utf8");
  assert.ok(s3dOvSrc.includes("measureTextCached"), "System3D overlay caches text width measurements");
  assert.ok(s3dOvSrc.includes("allFront") && s3dOvSrc.includes("penArc") && s3dOvSrc.includes("hasPrev"),
    "System3D overlay guards habitable ring, ship arc, and ship tail against depth <= 10 projection spikes");

  const worldOvSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/layers-world.mjs"), "utf8");
  assert.ok(worldOvSrc.includes("pingStarted") && worldOvSrc.includes("wakeStarted") && worldOvSrc.includes("ph.depth <= 10"),
    "Sector world overlay guards convoys, comets, pings, wake, and ruler against depth <= 10 projection spikes");
  assert.equal(worldOvSrc.includes("Math.sin(timeSec * 29.0)"), false,
    "Warpstorm overlay no longer draws 2D zigzag lightning sticks");
  assert.equal(galaxyFs.includes("boltCol") || galaxyFs.includes("boltOrgLp"), false,
    "GALAXY_FS removes strobing lightning flashes from warpstorm clouds");

  const testAtlas = {
    zones: [
      { id: "z-pub", kind: "hazard", gmOnly: false, poly: [[0, 0], [100, 0], [100, 100], [0, 100]] },
      { id: "z-gm", kind: "warpstorm", gmOnly: true, poly: [[10, 10], [90, 10], [90, 90], [10, 90]] },
      { id: "z-top", kind: "territory", gmOnly: false, poly: [[20, 20], [80, 20], [80, 80], [20, 80]] }
    ],
    subsectors: [],
    sectors: []
  };
  const emptyHits = { vtx: [], mids: [], ships: [], systems: [], labels: [], zoneLabels: [], subLabels: [], routes: [] };
  const fakeCam = { screenToAtlas: (sx, sy) => [sx, sy] };
  assert.deepEqual(hitTestOverlay(emptyHits, 50, 50, fakeCam, testAtlas, false), { k: "zone", id: "z-top" });
  const gmOnlyAtlas = {
    zones: [
      { id: "z-pub", kind: "hazard", gmOnly: false, poly: [[0, 0], [100, 0], [100, 100], [0, 100]] },
      { id: "z-gm", kind: "warpstorm", gmOnly: true, poly: [[10, 10], [90, 10], [90, 90], [10, 90]] }
    ],
    subsectors: [],
    sectors: []
  };
  assert.deepEqual(hitTestOverlay(emptyHits, 50, 50, fakeCam, gmOnlyAtlas, false), { k: "zone", id: "z-pub" }, "Non-GM skips gmOnly zone");
  assert.deepEqual(hitTestOverlay(emptyHits, 50, 50, fakeCam, gmOnlyAtlas, true), { k: "zone", id: "z-gm" }, "GM hits topmost gmOnly zone");

  // 12. Extended Sector Atlas limits (up to 24000x15000 for Koronus Expanse) & proportional scaling
  assert.equal(MAX_W, 24000);
  assert.equal(MAX_H, 15000);
  assert.deepEqual(clampSize(24000, 15000), { w: 24000, h: 15000 });
  assert.deepEqual(clampSize(99999, 99999), { w: 24000, h: 15000 });
  assert.ok(CANVAS_PRESETS.some(p => p.key === "koronus" && p.w === 12000 && p.h === 7500), "CANVAS_PRESETS includes Коронус 12000×7500");
  assert.ok(CANVAS_PRESETS.some(p => p.key === "expanse" && p.w === 16000 && p.h === 10000), "CANVAS_PRESETS includes Мега-простор 16000×10000");
  assert.equal(MAX_ZONES, 32);
  assert.equal(MAX_LIGHTS, 40);

  const korCam = new HololithCamera();
  korCam.configure({ width: 24000, height: 15000 }, 1600, 900);
  assert.ok(korCam.minDist <= 420, `Huge expanse must still allow close zoom (minDist=${korCam.minDist})`);
  assert.ok(korCam.maxDist >= 18000, `Huge expanse must allow full overview (maxDist=${korCam.maxDist})`);

  const stdSysY = systemWorldY({ id: "ren", capital: true }, { width: 2000, height: 1200 });
  const bigSysY = systemWorldY({ id: "ren", capital: true }, { width: 16000, height: 10000 });
  assert.ok(bigSysY > stdSysY * 2.0, "systemWorldY scales up proportionally on huge expanse maps");

  const stdStars = buildStarFieldData(2000, 1200, 42, 1.0, 0.7);
  const bigStars = buildStarFieldData(16000, 10000, 42, 1.0, 0.7);
  assert.ok(bigStars.count > stdStars.count && bigStars.count <= 24000,
    `Giant expanse increases starfield budget safely (${bigStars.count})`);
});

test("Dossier 3D planet switch: WebP preview + LOD-first GLB loading prevents legacy procedural sphere flash", () => {
  // 1. All 23 sector models have an existing transparent WebP preview resolved by sectorModelPreviewUrl()
  for (const [id, spec] of Object.entries(SECTOR_MODEL_IDS)) {
    const url = sectorModelPreviewUrl(id);
    const webp = spec.file.replace(/\.glb$/i, ".webp");
    assert.ok(url?.endsWith(`/previews/${webp}`), `previewUrl for ${id} ends with /previews/${webp}`);
    const abs = path.join(ROOT, "assets/sector/models/silence-reach/previews", webp);
    assert.ok(fs.existsSync(abs), `Preview WebP must exist on disk: ${abs}`);
    assert.ok(fs.statSync(abs).size > 4096, `Preview WebP must be non-empty: ${webp}`);
  }
  assert.equal(sectorModelPreviewUrl("unknown-id"), null);

  // 2. renderPlanetHero3D embeds poster <img> + glbLodUrl + previewUrl and marks is-3d-loading for GLB heroes
  const glbHeroHtml = renderPlanetHero3D(
    { id: "bastion", name: "Бастион Арктурия", worldClass: "fortress" },
    {
      glbUrl: sectorModelUrl("world-fortress"),
      glbLodUrl: sectorModelUrl("world-fortress", { lod: true }),
      previewUrl: sectorModelPreviewUrl("world-fortress")
    }
  );
  assert.ok(glbHeroHtml.includes('class="dx-hero3d has-poster is-3d-loading"'), "GLB hero starts with has-poster + is-3d-loading");
  assert.ok(glbHeroHtml.includes('class="dx-hero-poster"'), "GLB hero includes instant WebP poster image");
  assert.ok(glbHeroHtml.includes("/previews/world-fortress.webp"), "GLB hero poster points to matching model preview");
  assert.ok(glbHeroHtml.includes("glbLodUrl") && glbHeroHtml.includes("/lod/world-fortress.glb"), "GLB hero spec includes fast LOD URL");

  // Procedural-only hero (no GLB) starts immediately ready without poster
  const procHeroHtml = renderPlanetHero3D({ id: "proc-1", name: "Тестовая звезда", bodyType: "star", starClass: "yellowDwarf" }, { asStar: true });
  assert.ok(procHeroHtml.includes('class="dx-hero3d is-3d-ready"'), "Procedural hero starts is-3d-ready");
  assert.equal(procHeroHtml.includes("dx-hero-poster"), false, "Procedural hero omits GLB poster");

  // 3. DossierPlanet3D never falls through to legacy procedural shader while GLB is loading
  const p3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/planet-3d.mjs"), "utf8");
  assert.ok(p3dSrc.includes("s.glbLodUrl"), "DossierPlanet3D checks fast glbLodUrl before hero glbUrl");
  assert.ok(p3dSrc.includes("if (!allFailed)"), "DossierPlanet3D skips legacy procedural fallback while GLB is still loading");
  assert.ok(p3dSrc.includes("this._syncHostState(true, false)") && p3dSrc.includes("this._syncHostState(false, true)"),
    "DossierPlanet3D toggles is-3d-ready / is-3d-loading on .dx-hero3d host");
  assert.ok(p3dSrc.includes("ensureLoaded(lodUrl, { priority: true })"), "DossierPlanet3D prioritizes LOD GLB load");
  assert.ok(p3dSrc.includes("_clearHeroTimer"), "DossierPlanet3D cancels pending background hero upgrade on planet switch / dispose");

  // 4. GlbMeshRenderer supports priority queue promotion and failure detection
  const glbSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/glb-mesh-gl.mjs"), "utf8");
  assert.ok(glbSrc.includes("ensureLoaded(url, { priority = false } = {})"), "GlbMeshRenderer supports priority option");
  assert.ok(glbSrc.includes("isFailed(url)"), "GlbMeshRenderer exposes isFailed(url)");
  assert.ok(glbSrc.includes("this._loadQueue.unshift(entry)"), "Priority loads jump to front of GLB queue");

  // 5. System3D specs attach hero + LOD GLBs for real 3D structures, while keeping planets as true 3D spheres
  const customStation = {
    id: "b-fort",
    name: "Порт-Сторож",
    system: { bodyType: "station" },
    flags: { "warhammer-dbc": { sectorModel: "fortress-naval" } }
  };
  const stationSpec = resolveDiverseBodySpec(customStation, 0, 3);
  assert.ok(stationSpec.customGlbUrl?.endsWith("/fortress-naval.glb"), "System3D station spec includes hero GLB");
  assert.ok(stationSpec.customGlbLodUrl?.endsWith("/lod/fortress-naval.glb"), "System3D station spec includes fast LOD GLB");
  const legacyPlanet = {
    id: "b-ice",
    name: "Аквилон-IV",
    system: { bodyType: "planet", climate: "ice" },
    flags: { "warhammer-dbc": { sectorModel: "world-ice" } }
  };
  assert.equal(resolveDiverseBodySpec(legacyPlanet, 0, 3).customGlbUrl, undefined, "Planet with legacy world-ice flag uses real 3D sphere");

  // 6. CSS styles .dx-hero-poster and hides it smoothly when .is-3d-ready is active
  const cssSrc = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sector-reliquary.css"), "utf8");
  assert.ok(cssSrc.includes("#wh-sector .dx-hero-poster"), "CSS defines .dx-hero-poster");
  assert.ok(cssSrc.includes("#wh-sector .dx-hero3d.is-3d-ready .dx-hero-poster"), "CSS hides poster once 3D GLB renders");
});

test("3D Hololith labels stay locked during camera rotation and settle with hysteresis", () => {
  const bounds = { left: 10, right: 1190, top: 10, bottom: 710 };
  const cands = [
    { offX: 0, offY: 30, box: [450, 320, 550, 340] },   // 0: below
    { offX: 0, offY: -30, box: [450, 260, 550, 280] },  // 1: above
    { offX: 70, offY: 0, box: [520, 290, 620, 310] },   // 2: right
    { offX: -70, offY: 0, box: [380, 290, 480, 310] }   // 3: left
  ];

  // Heavy blocker on slot 0 (below), slot 1 (above) is completely clear
  const heavyOcc = [[440, 315, 560, 345]];

  // While rotating (camFrozen=true), existing slot 0 MUST stay locked — zero jumping mid-orbit!
  const locked = resolveStableSystemSlot(0, cands, heavyOcc, bounds, { camFrozen: true });
  assert.equal(locked.slotIdx, 0, "System label stays locked to previous slot while camera rotates");

  // Brand-new label entering while rotating defaults cleanly to slot 0
  const freshRotating = resolveStableSystemSlot(-1, cands, heavyOcc, bounds, { camFrozen: true });
  assert.equal(freshRotating.slotIdx, 0, "Unseen label defaults to canonical slot 0 while rotating");

  // Tiny 1-pixel graze on slot 0 while settled does NOT trigger a jump (hysteresis)
  const grazeOcc = [[546, 336, 560, 350]]; // 4x4 = 16 px^2 <= 48 px^2
  const grazed = resolveStableSystemSlot(0, cands, grazeOcc, bounds, { camFrozen: false });
  assert.equal(grazed.slotIdx, 0, "Small edge graze does not jump system label");

  // Substantial collision once settled switches cleanly to free slot 1 (above)
  const settled = resolveStableSystemSlot(0, cands, heavyOcc, bounds, { camFrozen: false });
  assert.equal(settled.slotIdx, 1, "Substantial collision moves label to clear slot once camera settles");

  // Once calmly at slot 1 with no collision, stays at slot 1 without ping-ponging back to slot 0
  const calm = resolveStableSystemSlot(1, cands, [], bounds, { camFrozen: false });
  assert.equal(calm.slotIdx, 1, "Hysteresis prevents ping-pong back when current slot is clear");

  // Subsector / zone area title stays locked during camera rotation (no 30-85px teleport)
  const offsets = [[0, 0], [0, -26], [0, 26], [-38, 0], [38, 0]];
  const areaOcc = [[460, 290, 540, 310]]; // blocks center (500, 300)
  const areaLocked = resolveStableAreaOffset(0, 500, 300, 120, 24, offsets, areaOcc, bounds, { camFrozen: true });
  assert.equal(areaLocked.idx, 0, "Area title stays locked during camera rotation");

  const areaSettled = resolveStableAreaOffset(0, 500, 300, 120, 24, offsets, areaOcc, bounds, { camFrozen: false });
  assert.notEqual(areaSettled.idx, 0, "Area title moves to clear offset once camera settles");

  // Structural contract: map-hololith keeps loop alive until label glide finishes & entities use zoomScale
  const holoSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-hololith.mjs"), "utf8");
  const entSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/layers-entities.mjs"), "utf8");
  assert.ok(holoSrc.includes("H.ov?._labelAnimating"), "map-hololith wakes render loop during post-rotation label glide");
  assert.ok(entSrc.includes("zoomScale") && entSrc.includes("camFrozen"),
    "layers-entities freezes label slots during rotation and uses zoom-only font sizing");
});

test("Top-down aurora culling, canonical arc label cache, smooth horizon pan & coalesced input", () => {
  // 1. GALAXY_FS top-down fade + AABB culling + reduced aurora steps
  const gfs = buildGalaxyFS(true);
  assert.ok(gfs.includes("float auroraFade = 1.0 - smoothstep(0.68, 0.90, -rd.y);"),
    "GALAXY_FS fades aurora curtain smoothly near top-down view");
  assert.ok(gfs.includes("auroraFade > 0.01"), "GALAXY_FS gates aurora raymarch block by auroraFade");
  assert.ok(gfs.includes("float maxR = length(rad);") && gfs.includes("for (int s = 0; s < 5; s++)"),
    "GALAXY_FS pre-rejects zones via AABB maxR and uses 5 aurora raymarch steps");

  // 2. drawArcedTitle canonicalizes font size at REF_FS=22, keeps qLift/qOutW zoom-invariant & guards cache before char measurement
  const primSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/primitives.mjs"), "utf8");
  assert.ok(primSrc.includes("const REF_FS = 22;") && primSrc.includes("let spr = _arcLabelCache.get(key);"),
    "drawArcedTitle rasterizes at canonical REF_FS=22 and looks up _arcLabelCache cleanly");
  assert.ok(primSrc.includes("qLift = Math.round(absLift * 2) / 2") && primSrc.includes("qOutW = outline ? Math.round(outlineW * 2) / 2 : 0"),
    "drawArcedTitle uses zoom-invariant quantized lift and outline width");
  assert.ok(primSrc.includes("spr.totalW * sc < 28") && !primSrc.includes("absLift / sc") && !primSrc.includes("outlineW / sc"),
    "drawArcedTitle prevents zoomed-out cache poisoning and never divides curve/outline by zoom scale");
  assert.ok(primSrc.indexOf("let spr = _arcLabelCache.get(key);") < primSrc.indexOf("_measureCharWidth(mctx, ch)"),
    "drawArcedTitle checks _arcLabelCache before measuring glyph widths");

  // 3. Smooth panning across upper-screen horizon & steep pitches (never jumps or produces NaN)
  const cam = new HololithCamera();
  cam.configure({ width: 4000, height: 2500 }, 1400, 900);
  cam.pitch = 22 * Math.PI / 180;
  cam.updateMatrices();
  const deltas = [];
  for (let sy = 10; sy <= 320; sy += 25) {
    cam.tx = 2000;
    cam.tz = 1250;
    cam.vx = 0;
    cam.vz = 0;
    cam.updateMatrices();
    cam.panByScreenDelta(700, sy, 700, sy + 18, 0.016);
    assert.ok(Number.isFinite(cam.tx) && Number.isFinite(cam.tz), `Horizon pan finite at sy=${sy}`);
    deltas.push(Math.hypot(cam.tx - 2000, cam.tz - 1250));
  }
  const maxStep = Math.max(...deltas);
  const minStep = Math.min(...deltas);
  assert.ok(maxStep > 0 && minStep > 0, "Pan produces continuous positive displacement near upper screen");
  assert.ok(maxStep / minStep < 2, `Smooth horizon blend avoids sharp pan jump (ratio=${(maxStep / minStep).toFixed(2)})`);

  // Top-down pitch (MAX_PITCH) panning at upper edge remains finite and responsive
  cam.pitch = MAX_PITCH;
  cam.tx = 2000;
  cam.tz = 1250;
  cam.vx = 0;
  cam.vz = 0;
  cam.updateMatrices();
  cam.panByScreenDelta(700, 15, 720, 35, 0.016);
  assert.ok(Number.isFinite(cam.tx) && Number.isFinite(cam.tz) && Math.hypot(cam.tx - 2000, cam.tz - 1250) > 1,
    "Top-down panning near upper edge moves camera smoothly without NaN");

  // 4. Input coalescing, pointercancel, hover Dijkstra cache & scalebar throttle
  const ptrSrc = [
    "module/apps/sector/editor-canvas-pointer.mjs",
    "module/apps/sector/editor-wire/pointer-hover.mjs"
  ].map(rel => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
  assert.ok(ptrSrc.includes("_holoDragRaf") && ptrSrc.includes("flushHoloDragMove"),
    "editor-canvas-pointer coalesces holo-pan/holo-orbit into RAF");
  assert.ok(ptrSrc.includes("_hoverPlanCache"), "editor-canvas-pointer caches hover planCourse queries");
  assert.ok(ptrSrc.includes("pointercancel") && ptrSrc.includes("if (D.drag || isHololithMode()) return;"),
    "editor-canvas-pointer handles pointercancel and skips SVG pointerover in hololith mode");

  const s3dInputSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system3d/input.mjs"), "utf8");
  assert.ok(s3dInputSrc.includes("flushDragMove") && s3dInputSrc.includes("onPointerCancel"),
    "system3d/input.mjs coalesces drag pointermove and handles pointercancel");

  const holoSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-hololith.mjs"), "utf8");
  assert.ok(holoSrc.includes("now - H.lastScaleBarAt > 120"),
    "map-hololith throttles updateHoloScaleBar during continuous camera motion");
});

test("Koronus Expanse large canvas scaling (up to 24000x15000), adaptive grid & 3D pan bounds", () => {
  // 1. Canvas limits and 1-click presets up to 24000x15000
  assert.equal(MAX_W, 24000, "MAX_W raised to 24000 for Koronus Expanse");
  assert.equal(MAX_H, 15000, "MAX_H raised to 15000 for Koronus Expanse");
  assert.deepEqual(clampSize(24000, 15000), { w: 24000, h: 15000 });
  assert.deepEqual(clampSize(99999, 99999), { w: 24000, h: 15000 });

  const presetMap = new Map(CANVAS_PRESETS.map(p => [p.key, p]));
  assert.deepEqual({ w: presetMap.get("koronus")?.w, h: presetMap.get("koronus")?.h }, { w: 12000, h: 7500 });
  assert.deepEqual({ w: presetMap.get("expanse")?.w, h: presetMap.get("expanse")?.h }, { w: 16000, h: 10000 });
  assert.deepEqual({ w: presetMap.get("max")?.w, h: presetMap.get("max")?.h }, { w: 24000, h: 15000 });

  // 2. Adaptive SVG grid step prevents thousands of DOM nodes on massive maps while preserving 2000x1200
  assert.equal(adaptiveGridStep(2000, 1200), 200);
  assert.equal(adaptiveGridStep(6400, 4000), 400);
  assert.equal(adaptiveGridStep(12000, 7500), 800);
  assert.equal(adaptiveGridStep(24000, 15000), 1000);

  const astroMax = astrolabeSvg(24000, 15000);
  assert.ok(astroMax.length > 500 && astroMax.length < 22000,
    `astrolabeSvg(24000, 15000) stays lean (${astroMax.length} chars)`);

  // 3. 3D camera zoom & zoomed-in pan reach full corners of 24000x15000
  const cam = new HololithCamera();
  cam.configure({ width: 24000, height: 15000 }, 1600, 900);
  assert.ok(cam.maxDist > 15000, `maxDist=${cam.maxDist} covers full 24000x15000 map`);
  cam.dist = cam.minDist;
  cam.tx = 11500;
  cam.tz = 7200;
  cam.clampBounds();
  assert.ok(cam.tx >= 11400 && cam.tz >= 7100,
    `Zoomed-in camera reaches near corners on 24000x15000 (tx=${cam.tx}, tz=${cam.tz})`);

  // 4. Scale bar & black-hole intrinsic void cap cover large maps cleanly
  const backdropSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-backdrop.mjs"), "utf8");
  assert.ok(backdropSrc.includes("1500]"), "updateScaleBar supports up to 1500 ly steps");
  const packSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/scene-packing.mjs"), "utf8");
  assert.ok(packSrc.includes("Math.min(520, Math.max(185, cw * 0.115))"),
    "scene-packing caps black-hole intrinsic void radius proportionally on huge canvases");
});

test("System3D calm orbital pacing, precession-free axial spins, and physically accurate ship orientation", () => {
  // 1. buildAxialModelMatrix keeps the tilted spin axis (column 1) strictly invariant as spinY changes (zero precession)
  const mSpin0 = buildAxialModelMatrix([5, 10, -3], 1, 0.25, -0.18, 0);
  const mSpin1 = buildAxialModelMatrix([5, 10, -3], 1, 0.25, -0.18, 2.1);
  assert.ok(Math.abs(mSpin0[4] - mSpin1[4]) < 1e-6 && Math.abs(mSpin0[5] - mSpin1[5]) < 1e-6 && Math.abs(mSpin0[6] - mSpin1[6]) < 1e-6,
    "Axial spin axis must remain fixed in world space across all spinY angles");
  // Column vectors are orthonormal
  const len0 = Math.hypot(mSpin1[0], mSpin1[1], mSpin1[2]);
  const len1 = Math.hypot(mSpin1[4], mSpin1[5], mSpin1[6]);
  const len2 = Math.hypot(mSpin1[8], mSpin1[9], mSpin1[10]);
  const dot01 = mSpin1[0] * mSpin1[4] + mSpin1[1] * mSpin1[5] + mSpin1[2] * mSpin1[6];
  assert.ok(Math.abs(len0 - 1) < 1e-5 && Math.abs(len1 - 1) < 1e-5 && Math.abs(len2 - 1) < 1e-5 && Math.abs(dot01) < 1e-5,
    "buildAxialModelMatrix rotation basis must be orthonormal");

  // 2. buildShipModelMatrix aligns bow (-X) along velocity (dx, 0, dz), keeps level pitch=0, banks inward on roll<0, and pitches nose up on pitch<0
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const tx = -Math.sin(ang);
    const tz = Math.cos(ang);
    const yaw = Math.atan2(tz, -tx);
    const ms = buildShipModelMatrix([0, 0, 0], 1, yaw, 0, -0.12);
    // Bow = M * (-1, 0, 0) = (-m[0], -m[1], -m[2])
    const bow = [-ms[0], -ms[1], -ms[2]];
    assert.ok(Math.hypot(bow[0] - tx, bow[1], bow[2] - tz) < 1e-5, `Ship bow must match tangent at ang=${ang}`);
    // Dorsal up = M * (0, 1, 0) = (m[4], m[5], m[6]) must lean INWARD toward orbit center (-cos(ang), 0, -sin(ang))
    const inwardDot = ms[4] * (-Math.cos(ang)) + ms[6] * (-Math.sin(ang));
    assert.ok(inwardDot > 0.1, `Ship dorsal axis must bank inward into orbital turn (dot=${inwardDot})`);
  }
  const mClimb = buildShipModelMatrix([0, 0, 0], 1, 0, -0.20, 0);
  assert.ok(-mClimb[1] > 0.19, "Negative pitch raises ship bow (-X) upward during climb");

  // 3. Calm planetary & lunar orbital periods + planar tilted moon orbit (y(a+pi) == -y(a), not sin(2a) saddle)
  assert.ok(orbitDur3D(160) >= 300, `Inner planet orbit must be calm (>=300s), got ${orbitDur3D(160)}`);
  assert.ok(orbitDur3D(450) > orbitDur3D(160), "Outer planets must take longer per orbit than inner planets");
  const actor = {
    id: "sys-calm-orbits",
    name: "Тест Орбит 3D",
    items: [
      { id: "s1", name: "Светило", type: "celestialBody", system: { bodyType: "star", starClass: "yellowDwarf" } },
      { id: "p1", name: "Мир I", type: "celestialBody", system: { bodyType: "planet", parentId: "s1", zone: "innerCauldron", scouted: true } },
      { id: "m1", name: "Луна I", type: "celestialBody", system: { bodyType: "moon", parentId: "p1", scouted: true } }
    ]
  };
  const lay = layoutSystem(actor, true);
  const mRec = lay.groups[0].orbits[0].moons[0];
  assert.ok(mRec.dur >= 120, `Moon orbital period must be calm (>=120s), got ${mRec.dur}`);
  const col0 = collectBodies3D({ time: 0, _specCache: new Map(), _systemSpecs: new Map() }, lay, true).bodies3D;
  const colHalf = collectBodies3D({ time: mRec.dur * 0.5, _specCache: new Map(), _systemSpecs: new Map() }, lay, true).bodies3D;
  const p0 = col0.find(b => b.id === "p1"), m0 = col0.find(b => b.id === "m1");
  const pH = colHalf.find(b => b.id === "p1"), mH = colHalf.find(b => b.id === "m1");
  const relY0 = m0.pos[1] - p0.pos[1];
  const relYH = mH.pos[1] - pH.pos[1];
  assert.ok(Math.abs(relY0 + relYH) < 1e-4, `Moon vertical offset must be a true tilted plane (y(a)+y(a+pi)==0), got ${relY0} vs ${relYH}`);

  // 4. System3D ship: stations at Mandeville when !f.body, starts settled without bogus sprint, curves smoothly on transfer
  const track = new Map();
  const mandPos = [420, 0, -280];
  const ship = { id: "sh1", name: "Крестоносец", body: "", rel: "player", color: "#7cc8ff" };
  const stMand = computeSystemShipState(ship, 0, { timeSec: 10, now: 5000, dt: 0.016, targetInfo: null, mandWorldPos: mandPos, shipTrack: track });
  assert.equal(stMand.flyU, 1, "Ship starts settled on its orbit upon entering system");
  assert.ok(Math.hypot(stMand.shipWorld[0] - mandPos[0], stMand.shipWorld[2] - mandPos[2]) < 50,
    "Ship without body orbits Mandeville point instead of star corona");
  assert.ok(stMand.roll < 0 && Math.abs(stMand.pitch) < 1e-6, "Orbiting ship flies level with gentle inward bank");
  assert.ok(stMand.wakePts.length >= 5, "Ship emits curved multi-segment wake trail");

  // Reassigning ship to a planet initiates smooth Hermite transit
  const shipMoved = { ...ship, body: "p1" };
  const stFly = computeSystemShipState(shipMoved, 0, {
    timeSec: 10.5, now: 5500, dt: 0.016,
    targetInfo: { pos: [120, 0, 80], r: 22, hasRing: false },
    mandWorldPos: mandPos, shipTrack: track
  });
  assert.ok(stFly.flyU < 1 && stFly.arcPts?.length >= 10, "Reassigning ship body triggers smooth 3D Hermite transit arc");
});

test("sector map ships stay stationary at their system berth and only move during warp jumps", async () => {
  const { computeShipWorldPose } = await import("../module/apps/sector/sector-ships-gl.mjs");
  const A = { width: 2000, height: 1400, routes: [{ id: "r1", a: "s1", b: "s2" }] };
  const nodes = {
    s1: { id: "s1", pos: [800, 600], z: 0 },
    s2: { id: "s2", pos: [1400, 820], z: 0 }
  };
  const ship = { id: "flagship", name: "Первый Полумрак", sys: "s1", rel: "player" };

  const p0 = computeShipWorldPose(ship, 0, nodes.s1, A, nodes, null, 0, null);
  const p1 = computeShipWorldPose(ship, 0, nodes.s1, A, nodes, null, 17.4, null);
  const p2 = computeShipWorldPose(ship, 0, nodes.s1, A, nodes, null, 128.9, null);

  assert.equal(p0.isJumping, false);
  assert.equal(p0.orbRate, 0, "Stationed sector ship must have orbRate === 0");
  assert.equal(p0.bank, 0, "Stationed sector ship must sit level without orbital bank");
  assert.deepEqual(p1.pos, p0.pos, "Stationed sector ship position must remain constant over time");
  assert.deepEqual(p2.pos, p0.pos, "Stationed sector ship position must not drift or bob");
  assert.equal(p1.yaw, p0.yaw, "Stationed sector ship heading must not rotate back and forth");
  assert.equal(p2.yaw, p0.yaw, "Stationed sector ship heading must remain locked");

  // During an active warp jump the ship still moves smoothly along the jump arc
  const jA = computeShipWorldPose(ship, 0, nodes.s1, A, nodes, [nodes.s1.pos, nodes.s2.pos], 5, {
    ship: "flagship", jPts: [nodes.s1.pos, nodes.s2.pos], jPathIds: ["s1", "s2"], jumpU: 0.25
  });
  const jB = computeShipWorldPose(ship, 0, nodes.s1, A, nodes, [nodes.s1.pos, nodes.s2.pos], 6, {
    ship: "flagship", jPts: [nodes.s1.pos, nodes.s2.pos], jPathIds: ["s1", "s2"], jumpU: 0.75
  });
  assert.equal(jA.isJumping, true);
  assert.ok(Math.hypot(jB.pos[0] - jA.pos[0], jB.pos[2] - jA.pos[2]) > 50, "Jumping ship must advance along warp route");
});
