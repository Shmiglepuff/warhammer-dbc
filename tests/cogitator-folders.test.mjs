// tests/cogitator-folders.test.mjs
// Проверка дерева папок и подпапок страниц внутри редактора когитатора.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_PAGE_FOLDER_DEPTH,
  defaultCogitator,
  newPage,
  newPageFolder,
  normalizePageFolders,
  isFolderDescendant,
  getFolderAncestors,
  getFolderDepth,
  getFolderPathLabel,
  buildFolderSelectOptions,
  buildPageTreeRows,
  movePageInFolder,
  assignPageFolder,
  reparentFolder,
  deletePageFolder
} from "../module/apps/cogitator/model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Папки и подпапки когитатора: дерево, вложенность, подсчёт страниц и сворачивание", () => {
  const cog = defaultCogitator("АРХИВ");
  const rootPage = cog.pages[0];

  const fArch = newPageFolder("Архивы", "");
  const fLogs = newPageFolder("Логи", fArch.id);
  const f2026 = newPageFolder("2026", fLogs.id);
  const fSec = newPageFolder("Секреты", "");
  cog.folders.push(fArch, fLogs, f2026, fSec);

  const p1 = newPage("Сводка", fArch.id);
  const p2 = newPage("Запись 01", f2026.id);
  const p3 = newPage("Запись 02", f2026.id);
  const p4 = newPage("Коды доступа", fSec.id);
  cog.pages.push(p1, p2, p3, p4);

  normalizePageFolders(cog);
  assert.equal(getFolderDepth(cog.folders, fArch.id), 0);
  assert.equal(getFolderDepth(cog.folders, fLogs.id), 1);
  assert.equal(getFolderDepth(cog.folders, f2026.id), 2);
  assert.deepEqual(getFolderAncestors(cog.folders, f2026.id), [fArch.id, fLogs.id]);
  assert.equal(getFolderPathLabel(cog.folders, f2026.id), "Архивы / Логи / 2026");

  // Плоский список строк дерева (развёрнуто)
  const rows = buildPageTreeRows(cog, { selectedPageId: p2.id });
  assert.equal(rows[0].isPage && rows[0].id === rootPage.id, true, "Корневая страница идёт первой");
  const rArch = rows.find(r => r.isFolder && r.id === fArch.id);
  const rLogs = rows.find(r => r.isFolder && r.id === fLogs.id);
  const r2026 = rows.find(r => r.isFolder && r.id === f2026.id);
  const rP2 = rows.find(r => r.isPage && r.id === p2.id);
  assert.equal(rArch.totalPages, 3, "Корневая папка считает страницы внутри всех своих подпапок");
  assert.equal(rLogs.totalPages, 2);
  assert.equal(r2026.totalPages, 2);
  assert.equal(rP2.depth, 3);
  assert.equal(rP2.selected, true);
  assert.equal(rP2.pathLabel, "Архивы / Логи / 2026 / Запись 01");
  assert.equal(rP2.ancestors, `${fArch.id},${fLogs.id},${f2026.id}`);
  assert.equal(rP2.hiddenByCollapse, false);

  // Сворачивание родительской папки скрывает все подпапки и вложенные страницы
  const colRows = buildPageTreeRows(cog, { selectedPageId: p2.id, collapsedIds: new Set([fArch.id]) });
  assert.equal(colRows.find(r => r.isFolder && r.id === fArch.id).hiddenByCollapse, false);
  assert.equal(colRows.find(r => r.isFolder && r.id === fLogs.id).hiddenByCollapse, true);
  assert.equal(colRows.find(r => r.isFolder && r.id === f2026.id).hiddenByCollapse, true);
  assert.equal(colRows.find(r => r.isPage && r.id === p2.id).hiddenByCollapse, true);
  assert.equal(colRows.find(r => r.isPage && r.id === p4.id).hiddenByCollapse, false);

  // Опции селекта папок с исключением поддерева
  const opts = buildFolderSelectOptions(cog.folders, { excludeSubtreeOf: fLogs.id });
  assert.deepEqual(opts.map(o => o.id), [fArch.id, fSec.id]);
});

test("Защита от циклов, лимит глубины, перестановка внутри папки и безопасное удаление", () => {
  const cog = defaultCogitator("ТЕСТ");
  const fA = newPageFolder("A", "");
  const fB = newPageFolder("B", fA.id);
  const fC = newPageFolder("C", fB.id);
  cog.folders.push(fA, fB, fC);

  // Нельзя перенести папку в саму себя или в своего потомка
  assert.equal(isFolderDescendant(cog.folders, fC.id, fA.id), true);
  assert.equal(reparentFolder(cog, fA.id, fA.id).ok, false);
  assert.equal(reparentFolder(cog, fA.id, fC.id).reason, "cycle");

  // Проверка лимита глубины MAX_PAGE_FOLDER_DEPTH
  let parent = fC.id;
  for (let d = 3; d < MAX_PAGE_FOLDER_DEPTH; d++) {
    const fn = newPageFolder(`D${d}`, parent);
    cog.folders.push(fn);
    parent = fn.id;
  }
  const extra = newPageFolder("Extra", "");
  cog.folders.push(extra);
  const tooDeep = reparentFolder(cog, extra.id, parent);
  assert.equal(tooDeep.ok, false);
  assert.equal(tooDeep.reason, "depth");

  // normalizePageFolders разрывает ручной цикл и чистит битый folderId
  const broken = {
    folders: [
      { id: "x1", name: "X1", parentId: "x2" },
      { id: "x2", name: "X2", parentId: "x1" },
      { id: "x3", name: "X3", parentId: "nonexistent" }
    ],
    pages: [{ id: "p1", name: "P1", folderId: "missing" }]
  };
  normalizePageFolders(broken);
  assert.equal(broken.folders.find(f => f.id === "x1").parentId, "");
  assert.equal(broken.folders.find(f => f.id === "x3").parentId, "");
  assert.equal(broken.pages[0].folderId, "");

  // movePageInFolder двигает только среди соседей той же папки, даже если страницы перемешаны
  const pA1 = newPage("A1", fA.id);
  const pB1 = newPage("B1", fB.id);
  const pA2 = newPage("A2", fA.id);
  cog.pages = [pA1, pB1, pA2];
  assert.equal(movePageInFolder(cog, pA2.id, -1), true);
  assert.deepEqual(cog.pages.filter(p => p.folderId === fA.id).map(p => p.id), [pA2.id, pA1.id]);
  assert.equal(cog.pages[1].id, pB1.id, "Страница другой папки не сместилась");

  // assignPageFolder переносит страницу в другую папку или в корень
  assert.equal(assignPageFolder(cog, pA1.id, fC.id), true);
  assert.equal(pA1.folderId, fC.id);
  assert.equal(assignPageFolder(cog, pA1.id, ""), true);
  assert.equal(pA1.folderId, "");

  // deletePageFolder безопасно поднимает дочерние страницы и подпапки на уровень родителя
  assert.equal(deletePageFolder(cog, fB.id), true);
  assert.equal(cog.folders.some(f => f.id === fB.id), false);
  assert.equal(fC.parentId, fA.id, "Подпапка C перешла к родителю A");
  assert.equal(pB1.folderId, fA.id, "Страница B1 перешла к родителю A");
});

test("Интеграция: cogitator.hbs (<300 LOC), console.mjs и authoring.mjs поддерживают папки, подпапки и компактное меню действий", () => {
  const hbs = readFileSync(path.join(ROOT, "templates/apps/cogitator.hbs"), "utf8");
  const auth = readFileSync(path.join(ROOT, "module/apps/cogitator/authoring.mjs"), "utf8");
  const cons = readFileSync(path.join(ROOT, "module/apps/cogitator/console.mjs"), "utf8");
  const css = readFileSync(path.join(ROOT, "styles/cog/cog-cogitator-reliquary.css"), "utf8");

  assert.ok(hbs.split(/\r?\n/).length < 300, `cogitator.hbs обязан быть < 300 строк (сейчас ${hbs.split(/\r?\n/).length})`);
  assert.ok(hbs.includes('data-act="addfolder"'), "Кнопка создания папки в сайдбаре");
  assert.ok(hbs.includes("data-folder-menu=") && hbs.includes("data-can-addsub="), "Компактная кнопка ⋯ меню папки с поддержкой подпапок");
  assert.ok(hbs.includes("data-page-menu="), "Компактная кнопка ⋯ меню страницы");
  assert.equal(hbs.includes("cge-factions"), false, "Строка папки не должна быть перегружена 6 inline-кнопками, сжимающими название");
  assert.ok(hbs.includes("data-drop-folder="), "Drag-and-drop зоны папок и корня");
  assert.ok(hbs.includes('name="page-folder"'), "Селект выбора папки страницы");
  assert.ok(auth.includes("showFolderContextMenu") && auth.includes("showPageContextMenu"), "Контекстные меню папки и страницы в authoring.mjs");
  assert.ok(auth.includes("Создать подпапку") && auth.includes("Новая страница в папке"), "Все действия папки доступны в контекстном меню");
  assert.ok(auth.includes("openFolderDialog") && auth.includes("reparentFolder"), "Диалог папок и drag-drop в authoring.mjs");
  assert.ok(cons.includes("buildPageTreeRows") && cons.includes("normalizePageFolders"), "Дерево и нормализация в console.mjs");
  assert.ok(css.includes(".cge-rowmenu") && css.includes("position: absolute"), "Кнопка ⋯ накладывается при наведении и не отнимает ширину у названия");
});
