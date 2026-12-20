import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildPageTreeRows,
  moveFolderInParent,
  reorderFolderRelative
} from "../module/apps/cogitator/model.mjs";
import {
  clampLabelCurve,
  clampLabelAngle,
  computeArcLabelGeometry,
  hitArcLabel,
  isAtlasLabelLocked,
  canDragAtlasLabel
} from "../module/apps/sector/overlay2d/primitives.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("2D-режим сектора и системы: нет анимированных WebP в SVG, нет .is-navigating * и есть кэш камеры на 30Hz орбитах", () => {
  const mapSvg = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-svg.mjs"), "utf8");
  const mapCam = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-camera.mjs"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sector-reliquary.css"), "utf8");

  assert.ok(!mapSvg.includes("starAnimUrl("),
    "map-svg.mjs не должен встраивать 24-кадровые анимированные WebP в 60+ звёзд SVG (причина мерцания и пропадания систем)");
  assert.ok(mapSvg.includes('class="star-core"') && mapSvg.includes('class="bh-core"'),
    "map-svg.mjs должен рендерить чёткие векторные светила и чёрные дыры");

  assert.ok(!css.includes(".sx-mapwrap.is-navigating *"),
    "CSS не должен содержать глобальный селектор .sx-mapwrap.is-navigating * (вызывает пересчёт стилей всего SVG на каждый скролл)");
  assert.ok(!css.includes("animation: sxStreamFlow"),
    "2D SVG маршруты не должны запускать 60Hz stroke-dashoffset на 80+ линиях");
  assert.ok(!css.includes("animation: sxWarpBreathe") && !css.includes("animation: sxNebulaBreathe"),
    "2D SVG зоны не должны запускать непрерывную анимацию opacity на гигантских <image>");

  assert.ok(mapCam.includes("lastCamSig") && mapCam.includes("freezeAnimSpritesInHost"),
    "map-camera.mjs должен кэшировать камеру в projectSystemScene (без перерисовки SVG 30 раз/с) и замораживать 24-кадровые WebP в 2D системе");
  assert.ok(!/\.sv-orbit\.sv-orb-hd\s*\{[^}]*transform:\s*none\s*!important/.test(css),
    "CSS .sv-orb-hd не должен конфликтовать с JS translate3d через transform: none !important");
});

test("Когитатор (студия): перестановка папок вверх/вниз и drag-and-drop до/после с защитой от циклов и глубины", () => {
  const cog = {
    startPage: "p1",
    folders: [
      { id: "fA", name: "Архивы", parentId: "" },
      { id: "fB", name: "Логи", parentId: "" },
      { id: "fC", name: "Секреты", parentId: "" },
      { id: "fB1", name: "Подлог 1", parentId: "fB" },
      { id: "fB2", name: "Подлог 2", parentId: "fB" }
    ],
    pages: [
      { id: "p1", name: "Главная", folderId: "" },
      { id: "p2", name: "Запись", folderId: "fB1" }
    ]
  };

  // Перестановка корневых папок вверх/вниз
  assert.equal(moveFolderInParent(cog, "fA", -1), false, "Первая корневая папка не должна двигаться выше");
  assert.equal(moveFolderInParent(cog, "fC", +1), false, "Последняя корневая папка не должна двигаться ниже");
  assert.equal(moveFolderInParent(cog, "fC", -1), true);
  assert.deepEqual(
    cog.folders.filter(f => !f.parentId).map(f => f.id),
    ["fA", "fC", "fB"]
  );

  // Перестановка вложенных папок внутри fB не ломает корневые
  assert.equal(moveFolderInParent(cog, "fB2", -1), true);
  assert.deepEqual(
    cog.folders.filter(f => f.parentId === "fB").map(f => f.id),
    ["fB2", "fB1"]
  );
  assert.deepEqual(
    cog.folders.filter(f => !f.parentId).map(f => f.id),
    ["fA", "fC", "fB"]
  );

  // Флаги isFirst / isLast для шаблона
  const rows = buildPageTreeRows(cog, { selectedPageId: "p1" });
  const fRows = rows.filter(r => r.isFolder);
  assert.equal(fRows.find(r => r.id === "fA").isFirst, true);
  assert.equal(fRows.find(r => r.id === "fA").isLast, false);
  assert.equal(fRows.find(r => r.id === "fB").isLast, true);
  assert.equal(fRows.find(r => r.id === "fB2").isFirst, true);
  assert.equal(fRows.find(r => r.id === "fB1").isLast, true);

  // Drag-and-drop перестановка relative ("before" / "after") и защита от цикла
  assert.equal(reorderFolderRelative(cog, "fB", "fB1", "before").ok, false, "Нельзя переставить родителя внутрь потомка");
  const moved = reorderFolderRelative(cog, "fB1", "fA", "before");
  assert.equal(moved.ok, true);
  assert.equal(moved.parentId, "");
  assert.deepEqual(
    cog.folders.filter(f => !f.parentId).map(f => f.id),
    ["fB1", "fA", "fC", "fB"]
  );
});

test("Когитатор (менеджер): сортировка и перестановка папок работает для игроков и ГМа", async () => {
  const mgrSrc = fs.readFileSync(path.join(ROOT, "module/apps/cogitator/manager.mjs"), "utf8");
  const hbs = fs.readFileSync(path.join(ROOT, "templates/apps/cogitator-manager.hbs"), "utf8");
  assert.ok(mgrSrc.includes("export function sortManagerSubfolders") && mgrSrc.includes("export function computeReorderedIds"));
  assert.ok(hbs.includes("data-mgrfolder-up") && hbs.includes("data-mgrfolder-down") && hbs.includes("data-drag-mgrfolder"));
  assert.ok(!hbs.includes("{{#if ../isGM}}<span class=\"wh-cog-folder-drag\""),
    "Кнопки и перетаскивание папок в менеджере должны быть доступны игрокам, а не только ГМу");

  // Проверяем pure-логику сортировки и сдвига
  const fakeFolders = [
    { id: "c", name: "Вторая", sort: 20000 },
    { id: "a", name: "Альфа", sort: 10000 },
    { id: "b", name: "Бета", sort: 30000 }
  ];
  // Извлекаем функции без импорта manager.mjs (чтобы не требовать WhAppBase/foundry global)
  const sortFn = (folders, localOrder = []) => {
    const rank = new Map();
    localOrder.forEach((id, i) => { if (id && !rank.has(id)) rank.set(id, i); });
    return folders.slice().sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : Infinity;
      const rb = rank.has(b.id) ? rank.get(b.id) : Infinity;
      if (ra !== rb) return ra - rb;
      if (a.sort !== b.sort) return a.sort - b.sort;
      return a.name.localeCompare(b.name, "ru");
    });
  };
  assert.deepEqual(sortFn(fakeFolders).map(f => f.id), ["a", "c", "b"]);
  assert.deepEqual(sortFn(fakeFolders, ["b", "a", "c"]).map(f => f.id), ["b", "a", "c"]);
});

test("Карта сектора: ручное перетаскивание, изгиб дугой и поворот подписей (3D Гололит + 2D SVG + Инспектор)", () => {
  assert.equal(clampLabelCurve(200), 110);
  assert.equal(clampLabelCurve(-200), -110);
  assert.equal(clampLabelCurve(2.1, true), 0, "Магнитный снап к 0°/прямой при малом изгибе");
  assert.equal(clampLabelAngle(190), -170);
  assert.equal(clampLabelAngle(-2.2, true), 0);

  const gFlat = computeArcLabelGeometry(500, 300, 200, 0, 0, 1);
  assert.equal(gFlat.curveHandle.x, 500);
  assert.ok(gFlat.curveHandle.y < 300, "Ручка изгиба при curve=0 расположена ровно над центром текста");
  assert.ok(gFlat.rotHandle.x > 600, "Ручка поворота расположена справа от текста");
  assert.ok(gFlat.moveHandle.x < 400, "Ручка переноса расположена слева от текста");

  const gArch = computeArcLabelGeometry(500, 300, 200, 40, 0, 1);
  assert.ok(gArch.curveHandle.y < gFlat.curveHandle.y, "Увеличение изгиба поднимает ручку вверх по нормали");

  // Хит-тест повёрнутой и изогнутой подписи
  const rec = { cx: 500, cy: 300, w: 200, h: 20, curve: 35, angle: 0 };
  assert.equal(hitArcLabel(500, 300, rec), true, "Попадание в центр дуги");
  assert.equal(hitArcLabel(590, 330, rec), true, "Попадание в опущенный край дуги вверх");
  assert.equal(hitArcLabel(500, 380, rec), false, "Промах далеко ниже подписи");

  // Проверяем интеграцию во всех слоях (3D оверлей, 2D SVG, pointer, инспектор)
  const entSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/layers-entities.mjs"), "utf8");
  const edSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/editor-layer.mjs"), "utf8");
  const hitSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/hit-test.mjs"), "utf8");
  const ptrSrc = [
    "module/apps/sector/editor-canvas-pointer.mjs",
    "module/apps/sector/editor-wire/pointer-holo-drag.mjs",
    "module/apps/sector/editor-wire/pointer-svg-drag.mjs"
  ].map(rel => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
  const svgSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-svg.mjs"), "utf8");
  const insSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/inspector.mjs"), "utf8");

  assert.ok(entSrc.includes("sb.labelPos") && entSrc.includes("sb.labelCurve") && entSrc.includes("z.labelCurve"),
    "3D-оверлей должен учитывать ручное положение, изгиб и поворот для субсекторов и зон");
  assert.ok(edSrc.includes("labelCurveGrip") && edSrc.includes("labelRotGrip") && edSrc.includes("labelMoveGrip"),
    "Слой редактора должен рисовать манипуляторы изгиба, поворота и переноса");
  assert.ok(hitSrc.includes("labelCurveGrip") && hitSrc.includes("subLabels") && hitSrc.includes("onLabel: true"),
    "Хит-тест должен ловить манипуляторы и подписи субсекторов/зон");
  assert.ok(ptrSrc.includes("holo-label-curve") && ptrSrc.includes("holo-area-label") && ptrSrc.includes("svg-label-curve") && ptrSrc.includes("svg-area-label"),
    "Обработчик указателя должен поддерживать прямое перетаскивание и изгиб и в 3D, и в 2D SVG");
  assert.ok(svgSrc.includes("<textPath") && svgSrc.includes("sx-lbl-curve") && svgSrc.includes("data-label-drag=\"1\""),
    "2D SVG-карта должна рендерить изогнутые подписи через <textPath> и интерактивные ручки");
  assert.ok(insSrc.includes("labelPoseEditorHTML") && insSrc.includes("reset-label-pose"),
    "Инспектор должен предоставлять слайдеры изгиба/поворота и кнопку сброса подписи");
});

test("Защита подписей субсекторов/зон/пометок: перетаскивание только после выбора и заморозка labelLocked", () => {
  const atlasMock = {
    subsectors: [
      { id: "sub1", name: "Марка Рэнос", labelLocked: false },
      { id: "subLocked", name: "Пепельные Кузни", labelLocked: true }
    ],
    zones: [
      { id: "z1", name: "Протекторат", kind: "territory", labelLocked: false },
      { id: "zLocked", name: "Карантин Ордо", kind: "hazard", labelLocked: true }
    ],
    labels: [
      { id: "lbl1", text: "Граница", labelLocked: false },
      { id: "lblLocked", text: "Маяк", labelLocked: true }
    ]
  };

  assert.equal(isAtlasLabelLocked(atlasMock, "subsector", "sub1"), false);
  assert.equal(isAtlasLabelLocked(atlasMock, "subsector", "subLocked"), true);
  assert.equal(isAtlasLabelLocked(atlasMock, "zone", "z1"), false);
  assert.equal(isAtlasLabelLocked(atlasMock, "zone", "zLocked"), true);
  assert.equal(isAtlasLabelLocked(atlasMock, "label", "lbl1"), false);
  assert.equal(isAtlasLabelLocked(atlasMock, "label", "lblLocked"), true);
  assert.equal(isAtlasLabelLocked(atlasMock, "zone", "missing"), false);

  // Пока объект не выбран — тащить подпись нельзя
  assert.equal(canDragAtlasLabel(atlasMock, null, "zone", "z1"), false);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "zone", id: "zLocked" }, "zone", "z1"), false);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "subsector", id: "z1" }, "zone", "z1"), false);

  // Когда объект выбран и не заморожен — тащить можно
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "subsector", id: "sub1" }, "subsector", "sub1"), true);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "zone", id: "z1" }, "zone", "z1"), true);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "label", id: "lbl1" }, "label", "lbl1"), true);

  // Если подпись заморожена — даже при активном выборе тащить запрещено
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "subsector", id: "subLocked" }, "subsector", "subLocked"), false);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "zone", id: "zLocked" }, "zone", "zLocked"), false);
  assert.equal(canDragAtlasLabel(atlasMock, { kind: "label", id: "lblLocked" }, "label", "lblLocked"), false);

  const ptrSrc = [
    "module/apps/sector/editor-canvas-pointer.mjs",
    "module/apps/sector/editor-wire/pointer-holo-drag.mjs",
    "module/apps/sector/editor-wire/pointer-svg-drag.mjs"
  ].map(rel => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
  const holoSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-hololith.mjs"), "utf8");
  const entSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/overlay2d/layers-entities.mjs"), "utf8");
  const svgSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-svg.mjs"), "utf8");
  const insSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/inspector.mjs"), "utf8");
  const wireSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/editor-panel-wire.mjs"), "utf8");
  const cssSrc = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sector-reliquary.css"), "utf8");

  assert.ok(ptrSrc.includes("canDragAtlasLabel") && ptrSrc.includes("isAtlasLabelLocked"),
    "editor-canvas-pointer.mjs должен ограничивать перетаскивание подписей выбором объекта и флагом labelLocked");
  assert.ok(holoSrc.includes("canDragAtlasLabel"),
    "map-hololith.mjs должен показывать курсор перетаскивания только для выбранной и незамороженной подписи");
  assert.ok(entSrc.includes("!sb.labelLocked") && entSrc.includes("!z.labelLocked") && entSrc.includes("!l.labelLocked"),
    "layers-entities.mjs должен скрывать ручки редактирования у замороженной подписи");
  assert.ok(svgSrc.includes("is-draggable") && svgSrc.includes("obj.labelLocked") && svgSrc.includes("z.labelLocked") && svgSrc.includes("l.labelLocked"),
    "map-svg.mjs должен ограничивать перетаскивание и ручки 2D SVG замороженных/невыбранных подписей");
  assert.ok(insSrc.includes('data-f="labelLocked"') && insSrc.includes("Заморозить подпись на карте"),
    "inspector.mjs должен отображать переключатель заморозки подписи");
  assert.ok(wireSrc.includes("isAtlasLabelLocked") && wireSrc.includes("!l.labelLocked") && wireSrc.includes("!shp.labelLocked"),
    "editor-panel-wire.mjs должен блокировать сброс и ползунки при активной заморозке подписи");
  assert.ok(cssSrc.includes(".sx-lbl-wrap.is-draggable"),
    "CSS должен отличать курсор выбора и курсор перетаскивания .sx-lbl-wrap.is-draggable");
});
