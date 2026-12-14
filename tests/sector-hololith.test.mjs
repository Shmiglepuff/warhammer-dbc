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
import { computeZoomLod } from "../module/apps/sector/map-overlay2d.mjs";
import { resolveDiverseBodySpec, GLB_MODEL_FILES, resolveGlbModelUrl } from "../module/apps/sector/system-3d.mjs";
import { parseGlb, buildModelMatrix } from "../module/apps/sector/glb-mesh-gl.mjs";
import { BODY_3D_MODELS, modelsForBodyType } from "../module/apps/sector/system-look.mjs";
import { renderSystemEditorPanel } from "../module/apps/sector/system-editor.mjs";
import { ZONE_SDF_SIZE, buildZoneSdfLayer, buildCircleSdfLayer } from "../module/apps/sector/zone-sdf.mjs";
import {
  strokeToRibbonPoly, ellipseToPoly, polyCentroid, translatePoly, simplifyPoly,
  pushUndoSnapshot, stepUndoAtlas, stepRedoAtlas, undoCount, redoCount, clearUndoHistory
} from "../module/apps/sector/editor-shapes.mjs";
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

  // UI инспектора зоны и левой панели кисти содержат редактор плотности шторма и кнопку редактора в тулбаре
  assert.match(inspSrc, /data-f="density"/);
  assert.match(inspSrc, /data-act="set-zone-density"/);
  assert.match(chromeSrc, /data-act="zone-density"/);
  assert.match(chromeSrc, /sx-ov-edit/);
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
    assert.ok(parsed.primitives.length >= 2, `${file} must have multi-material 3D primitives (got ${parsed.primitives.length})`);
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
