// tests/smooth-thumbs.test.mjs
// Проверка расчёта ступенчатого 2×-mipmap масштабирования мелких артов
// + регрессия доступности _splitTopLevel для кнопки Элитных Архетипов.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { shouldSkipSource, computeSmoothTargetSize } from "../module/ui/smooth-thumbs.mjs";
import { legFormula } from "../module/apps/sector-fleet.mjs";
import { extractInlineLinkTargets, prependDiaryLogEntry, removeDiaryLogEntry } from "../module/apps/cogitator/model.mjs";
import { CHANGELOG_RELEASES, formatReleaseMarkdown } from "../module/constants/changelogs.mjs";

test("shouldSkipSource пропускает вектор, анимации, data/blob и пустые строки", () => {
  assert.equal(shouldSkipSource(""), true);
  assert.equal(shouldSkipSource("data:image/png;base64,abc"), true);
  assert.equal(shouldSkipSource("blob:http://localhost:30000/123"), true);
  assert.equal(shouldSkipSource("icons/svg/mystery-man.svg"), true);
  assert.equal(shouldSkipSource("assets/fx/fire.gif?v=1"), true);
  assert.equal(shouldSkipSource("systems/warhammer-dbc/assets/sector/anim/planet-gas-violet-ring.webp"), true);
  assert.equal(shouldSkipSource("Warhammer/draizen_portrait.webp"), false);
  assert.equal(shouldSkipSource("systems/warhammer-dbc/assets/tarot/01.jpg"), false);
});

test("computeSmoothTargetSize вычисляет гладкий mipmap с финальным сжатием <= 2.0× и сохранением пропорций", () => {
  // Портрет Драйзена 1024×576 в слоте 90.5×140.6 (cover, dpr=1) → 4.1× сжатие
  const portrait = computeSmoothTargetSize({
    naturalWidth: 1024, naturalHeight: 576,
    renderWidth: 90.5, renderHeight: 140.6,
    objectFit: "cover", dpr: 1
  });
  assert.ok(portrait, "Портрет 1024×576 в 90.5×140.6 обязан получить mipmap");
  assert.equal(portrait.width, 384);
  assert.equal(portrait.height, 216);
  // Финальное сжатие браузером по высоте: 216 / 140.6 ≈ 1.54× (строго <= 2.0×!)
  assert.ok(portrait.height / 140.6 <= 2.0);

  // Миниатюра 48×48 (12× сжатие)
  const thumb = computeSmoothTargetSize({
    naturalWidth: 1024, naturalHeight: 576,
    renderWidth: 48, renderHeight: 48,
    objectFit: "cover", dpr: 1
  });
  assert.ok(thumb);
  assert.equal(thumb.width, 128);
  assert.equal(thumb.height, 72);
  assert.ok(thumb.height / 48 <= 2.0);

  // Карта Таро 512×896 в 110×192
  const tarot = computeSmoothTargetSize({
    naturalWidth: 512, naturalHeight: 896,
    renderWidth: 110, renderHeight: 192,
    objectFit: "cover", dpr: 1
  });
  assert.ok(tarot);
  assert.ok(tarot.height / 192 <= 2.0);
  assert.ok(Math.abs(tarot.width / tarot.height - 512 / 896) < 0.03);

  // Изображение без сильного сжатия (256×256 → 180×180 = 1.42×) не трогаем
  assert.equal(computeSmoothTargetSize({
    naturalWidth: 256, naturalHeight: 256,
    renderWidth: 180, renderHeight: 180,
    objectFit: "cover", dpr: 1
  }), null);

  // Слишком мелкий/скрытый элемент пропускается
  assert.equal(computeSmoothTargetSize({
    naturalWidth: 1024, naturalHeight: 1024,
    renderWidth: 0, renderHeight: 0
  }), null);
});

test("Регрессия: _splitTopLevel синхронно доступен на WarhammerCharacterSheet до ленивой загрузки PickerMixin", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const sheetSrc = readFileSync(path.join(root, "module/sheets/actor-sheet.mjs"), "utf8");
  const eliteSrc = readFileSync(path.join(root, "module/sheets/character/elite.mjs"), "utf8");
  const sharedSrc = readFileSync(path.join(root, "module/sheets/character/shared.mjs"), "utf8");

  assert.match(sharedSrc, /export function splitTopLevel\(/);
  assert.match(sheetSrc, /WarhammerCharacterSheet\.prototype\._splitTopLevel\s*=/);
  assert.match(eliteSrc, /import\s*\{[^}]*splitTopLevel[^}]*\}\s*from\s*"\.\/shared\.mjs"/);
});

test("Регрессия: legFormula даёт одинаковую базовую формулу соседним системам независимо от границы субсектора", () => {
  const twilight = { pos: [250, 345], region: "Рубеж Арктурия" };
  const threshold = { pos: [445, 435], region: "Рубеж Арктурия" };
  const mrakodol = { pos: [850, 375], region: "Рубеж Арктурия" };
  const bonePier = { pos: [1230, 445], region: "Кромка Упырей" };

  assert.equal(legFormula(twilight, threshold).formula, "1d5");
  assert.equal(legFormula(threshold, mrakodol).formula, "1d5");
  assert.equal(legFormula(mrakodol, bonePier).formula, "1d5", "Соседний прыжок через границу субсектора не должен взлетать до 2d10+10");
  assert.equal(legFormula(twilight, mrakodol).formula, "1d5+5", "Пропуск промежуточной системы (601px) = субсекторный переход");
  assert.equal(legFormula(twilight, bonePier).formula, "2d10+10", "Сквозной прямой прыжок через весь сектор (985px) = 2d10+10");
});

test("Регрессия: зоны рендерятся поверх субсекторов, ксеносы — полупрозрачные картографические эмблемы, а зелёная туманность доступна как вариант nebula", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const svgSrc = readFileSync(path.join(root, "module/apps/sector/map-svg.mjs"), "utf8");
  const bgSrc  = readFileSync(path.join(root, "module/apps/sector/map-backdrop.mjs"), "utf8");
  const insSrc = readFileSync(path.join(root, "module/apps/sector/inspector.mjs"), "utf8");

  assert.ok(svgSrc.indexOf('class="sx-l-subs"') < svgSrc.indexOf('class="sx-l-zones"'),
    "Слой зон sx-l-zones обязан рендериться ПОВЕРХ субсекторов sx-l-subs, чтобы зоны внутри субсекторов выбирались кликом");
  assert.match(bgSrc, /NEBULA_VARIANTS[\s\S]*emerald[\s\S]*nebulaEmerald/);
  assert.match(bgSrc, /XENOS_VARIANTS[\s\S]*ordo[\s\S]*drukhari[\s\S]*aeldari[\s\S]*orks[\s\S]*necrons[\s\S]*tau[\s\S]*tyranids/);
  assert.match(svgSrc, /z\.kind === "xenos"[\s\S]*xenos-emblem/);
  assert.ok(insSrc.includes("Космические зоны и угрозы"), "Инспектор сектора и субсектора обязан выводить кликабельный список зон");
});

test("Регрессия: все 15 новых живописных ассетов (7 медальонов Судьбы, 7 знаков ксеносов, монитор когитатора) на месте", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const expected = [
    ...["imperium", "night", "khorne", "nurgle", "tzeentch", "slaanesh", "undivided"].map(k => `assets/rogue-trader/sheet/fate-${k}.webp`),
    ...["ordo", "drukhari", "aeldari", "orks", "necrons", "tau", "tyranids"].map(k => `assets/rogue-trader/sector/xenos-${k}.webp`),
    "assets/rogue-trader/ui/rt-cogitator-pin.webp"
  ];
  for (const rel of expected) {
    assert.equal(existsSync(path.join(root, rel)), true, `Missing painted asset: ${rel}`);
  }
});

test("Когитатор: дедупликация встроенных ссылок и Barotrauma-лента (новые записи сверху, старые вниз)", () => {
  const page = {
    body: "ГЛАВНОЕ МЕНЮ:\n  【L:p1:1】[1] ПАЦИЕНТЫ【/L】\n  [2] КАРАНТИН",
    links: [
      { token: "[2]", command: "2", target: "p2" },
      { token: "", command: "secret", target: "p3" }
    ]
  };
  const inline = extractInlineLinkTargets(page, true);
  assert.equal(inline.has("p1"), true);
  assert.equal(inline.has("p2"), true);
  assert.equal(inline.has("p3"), false, "Скрытые пароли не помечаются как встроенные ссылки");

  let feed = [];
  feed = prependDiaryLogEntry(feed, { id: "e1", text: "Сообщение 1", stamp: "13.12 17:01", author: "Игрок" });
  feed = prependDiaryLogEntry(feed, { id: "e2", text: "Сообщение 2", stamp: "13.12 17:02", author: "Игрок" });
  feed = prependDiaryLogEntry(feed, { id: "e3", text: "Сообщение 3", stamp: "13.12 17:03", author: "Игрок" });
  assert.deepEqual(feed.map(e => e.text), ["Сообщение 3", "Сообщение 2", "Сообщение 1"],
    "Новые записи обязаны появляться сверху и сдвигать старые вниз");
  feed = removeDiaryLogEntry(feed, "e2");
  assert.deepEqual(feed.map(e => e.id), ["e3", "e1"]);
});

test("История изменений: реестр релизов, Markdown-экспорт и кнопка в сайдбаре настроек", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const manifest = JSON.parse(readFileSync(path.join(root, "system.json"), "utf8"));
  assert.ok(CHANGELOG_RELEASES.length >= 5);
  assert.equal(CHANGELOG_RELEASES[0].version, manifest.version, "Верхняя запись changelogs.mjs должна совпадать с system.json");
  const md = formatReleaseMarkdown(CHANGELOG_RELEASES[0]);
  assert.match(md, new RegExp(`## v${manifest.version.replace(/\./g, "\\.")}`));
  assert.equal(existsSync(path.join(root, "CHANGELOG.md")), true);
  const bootSrc = readFileSync(path.join(root, "module/apps/settings/boot.mjs"), "utf8");
  assert.match(bootSrc, /whs-sidebar-changelog/);
  assert.match(bootSrc, /openChangelog/);
});
