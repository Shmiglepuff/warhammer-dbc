// tests/sector-compass.test.mjs
// Проверка геометрии и интеграции динамической розы ветров 3D-гололита сектора.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HololithCamera,
  COMPASS_CARDINALS,
  COMPASS_TICKS_PATH,
  computeCompassState
} from "../module/apps/sector/map-cam3d.mjs";

const DEG = Math.PI / 180;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("computeCompassState: точные азимуты, 8 румбов и выравнивание по Северу", () => {
  assert.equal(COMPASS_CARDINALS.length, 8);
  assert.ok(COMPASS_TICKS_PATH.startsWith("M") && COMPASS_TICKS_PATH.length > 80);

  const n = computeCompassState(0, 58 * DEG);
  assert.equal(n.headingDeg, 0);
  assert.equal(n.cardinal, "С");
  assert.equal(n.headingText, "000° С");
  assert.equal(n.isNorth, true);
  assert.equal(n.roseDeg, 0);
  assert.deepEqual(n.labels.N, { x: 0, y: -52.5 });
  assert.deepEqual(n.labels.E, { x: 52.5, y: 0 });
  assert.deepEqual(n.labels.S, { x: 0, y: 52.5 });
  assert.deepEqual(n.labels.W, { x: -52.5, y: 0 });

  // Поворот камеры yaw = -90°: камера смотрит на Восток (090° В), истинный Север слева (9 часов)
  const e = computeCompassState(-90 * DEG, 58 * DEG);
  assert.equal(e.headingDeg, 90);
  assert.equal(e.cardinal, "В");
  assert.equal(e.headingText, "090° В");
  assert.equal(e.isNorth, false);
  assert.ok(e.labels.N.x < -50 && Math.abs(e.labels.N.y) < 0.01);
  assert.ok(e.labels.E.y < -50 && Math.abs(e.labels.E.x) < 0.01);

  // Поворот yaw = +90°: камера смотрит на Запад (270° З), истинный Север справа (3 часа)
  const w = computeCompassState(90 * DEG, 58 * DEG);
  assert.equal(w.headingDeg, 270);
  assert.equal(w.cardinal, "З");
  assert.ok(w.labels.N.x > 50 && Math.abs(w.labels.N.y) < 0.01);

  // Поворот yaw = 180°: камера смотрит на Юг (180° Ю), истинный Север внизу (6 часов)
  const s = computeCompassState(180 * DEG, 58 * DEG);
  assert.equal(s.headingDeg, 180);
  assert.equal(s.cardinal, "Ю");
  assert.ok(s.labels.N.y > 50 && Math.abs(s.labels.N.x) < 0.01);

  // Промежуточные румбы и нормализация полных оборотов (±360°)
  assert.equal(computeCompassState(-45 * DEG).cardinal, "СВ");
  assert.equal(computeCompassState(-135 * DEG).cardinal, "ЮВ");
  assert.equal(computeCompassState(135 * DEG).cardinal, "ЮЗ");
  assert.equal(computeCompassState(45 * DEG).cardinal, "СЗ");
  assert.equal(computeCompassState(360 * DEG).headingDeg, 0);
  assert.equal(computeCompassState(-720 * DEG).isNorth, true);
});

test("computeCompassState: направление стрелки Севера совпадает с 3D-проекцией оси −Z по всей окружности", () => {
  const cam = new HololithCamera();
  cam.configure({ width: 2000, height: 1200 }, 1200, 720);

  for (let deg = -180; deg < 180; deg += 30) {
    cam.jumpTo({ tx: 0, tz: 0, dist: 1400, yaw: deg * DEG, pitch: 58 * DEG });
    const pCenter = cam.projectWorld(0, 0, 0);
    const pNorth = cam.projectWorld(0, 0, -250);
    const dx = pNorth.x - pCenter.x;
    const dy = pNorth.y - pCenter.y;
    const dLen = Math.hypot(dx, dy);
    assert.ok(dLen > 1, `Ожидали ненулевую проекцию Севера при yaw=${deg}°`);

    const st = computeCompassState(cam.yaw, cam.pitch);
    const cLen = Math.hypot(st.labels.N.x, st.labels.N.y);
    // Учитываем перспективное сжатие по Y при наклоне (sin(pitch)): знаки X и Y и четверть должны совпадать строго
    const dot = (dx / dLen) * (st.labels.N.x / cLen) + (dy / dLen) * (st.labels.N.y / cLen);
    assert.ok(dot > 0.94, `Стрелка Севера должна совпадать с 3D-проекцией Севера при yaw=${deg}° (dot=${dot.toFixed(3)})`);
  }
});

test("Интеграция: sector-drawer.mjs, map-hololith.mjs и editor-canvas-pointer.mjs корректно связывают динамическую розу", () => {
  const drawerSrc = readFileSync(path.join(ROOT, "module/apps/sector-drawer.mjs"), "utf8");
  const holoSrc = readFileSync(path.join(ROOT, "module/apps/sector/map-hololith.mjs"), "utf8");
  const ptrSrc = readFileSync(path.join(ROOT, "module/apps/sector/editor-canvas-pointer.mjs"), "utf8");

  assert.ok(drawerSrc.split(/\r?\n/).length <= 220, "sector-drawer.mjs должен оставаться <= 220 строк");
  assert.ok(drawerSrc.includes("sx-cmp-rotor"), "sector-drawer.mjs должен содержать вращающийся ротор розы ветров");
  assert.ok(drawerSrc.includes("cmp-readout"), "sector-drawer.mjs должен содержать индикатор азимута");
  assert.ok(drawerSrc.includes("rt-compass-rose.webp"), "sector-drawer.mjs должен сохранять арт rt-compass-rose.webp");

  assert.ok(holoSrc.includes("applyCompassDom"), "map-hololith.mjs должен обновлять DOM розы ветров на кадрах");
  assert.ok(holoSrc.includes("holoAlignNorth"), "map-hololith.mjs должен экспортировать выравнивание на Север");
  assert.ok(holoSrc.includes("holoResetPose"), "map-hololith.mjs должен экспортировать сброс ракурса");

  assert.ok(ptrSrc.includes('closest(".sx-compass")'), "editor-canvas-pointer.mjs должен поддерживать клик и вращение по розе ветров");
  assert.ok(ptrSrc.includes("holoAlignNorth"), "editor-canvas-pointer.mjs должен выравнивать карту на Север по клику");
});
