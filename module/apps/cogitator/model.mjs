// module/apps/cogitator/model.mjs
// Модель данных когитаторов, работа с JournalEntry/Folder и общий реестр открытых окон.

import { COG_SECURITY } from "../cogitator-gen.mjs";

export const NS = "warhammer-dbc";
export const FLAG = "cogitator";

export const secMod = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).mod;
export const secLabel = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).label;
export const rid = () => globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);

export const MAX_PAGE_FOLDER_DEPTH = 6;

export function newPageFolder(name = "Новая папка", parentId = "") {
  return {
    id: rid(),
    name: String(name || "Новая папка").trim() || "Новая папка",
    parentId: String(parentId || "").trim()
  };
}

export function newPage(name = "Новая страница", folderId = "") {
  return {
    id: rid(),
    name,
    folderId: String(folderId || "").trim(),
    title: name.toUpperCase(),
    body: "=========================================\n  " + name.toUpperCase() + "\n=========================================\n\n  Текст страницы...\n",
    color: "",
    prompt: "ВВЕДИТЕ КОМАНДУ:",
    links: [],
    actions: [],
    image: "",
    input: false,
    inputMode: "log",
    inputShared: false,
    inputText: "",
    entries: {},
    logEntries: [],
    userLogs: {}
  };
}

export function newCogAction(type = "toggle") {
  const defaults = {
    toggle:     { label: "Блокировка шлюза", onLabel: "ОТКРЫТ", offLabel: "ЗАПЕРТ", state: false, text: "Состояние системы переключено через терминал.", locked: true },
    clue:       { label: "Выгрузить разведданные", text: "Расшифрованные координаты и коды доступа переданы в вокс-ленту.", locked: false, claimed: false },
    sceneDoors: { label: "Разблокировать переборки сцены", onLabel: "ОТКРЫТЫ", offLabel: "ЗАПЕРТЫ", state: false, text: "Переборки и шлюзы на текущей палубе переведены по команде когитатора.", locked: true },
    alarm:      { label: "Сирена тревоги", onLabel: "ТРЕВОГА", offLabel: "ШТАТНО", state: false, text: "По палубе разносится воющий сигнал боевой тревоги!", locked: false }
  };
  return { id: rid(), type, ...(defaults[type] || defaults.toggle) };
}

export function countCogActions(cog) {
  return (cog?.pages || []).reduce((n, p) => n + (Array.isArray(p?.actions) ? p.actions.length : 0), 0);
}

/** Команда ссылки: явная `command`, иначе выводим из токена (без скобок/пробелов). */
export function linkCommand(link) {
  const c = (link?.command || "").trim();
  if (c) return c.toLowerCase();
  return (link?.token || "").replace(/[\[\]\s]/g, "").toLowerCase();
}

export function defaultCogitator(title = "НОВЫЙ КОГИТАТОР") {
  const p = newPage("Главное меню");
  return {
    title,
    theme: { fg: "#33ff66", bg: "#020a04", accent: "#8dffb0", crt: true },
    clickableTokens: true,
    infoWard: 0,
    ownerUserId: "",
    ownerUserIds: [],
    hackedPages: [],
    binaryAccess: { techpriest: true, users: [] },
    startPage: p.id,
    folders: [],
    pages: [p]
  };
}

// ── Иерархия папок и подпапок страниц внутри редактора когитатора ───────────

/** Возвращает true, если `candidateId` совпадает с `ancestorId` или находится внутри его поддерева. */
export function isFolderDescendant(folders = [], candidateId = "", ancestorId = "") {
  const target = String(ancestorId || "").trim();
  let cur = String(candidateId || "").trim();
  if (!target || !cur) return false;
  if (cur === target) return true;
  const byId = new Map((folders || []).filter(f => f?.id).map(f => [f.id, f]));
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const f = byId.get(cur);
    if (!f) return false;
    const pid = String(f.parentId || "").trim();
    if (pid === target) return true;
    cur = pid;
  }
  return false;
}

/** Список предков папки от корня к непосредственному родителю. */
export function getFolderAncestors(folders = [], folderId = "") {
  const byId = new Map((folders || []).filter(f => f?.id).map(f => [f.id, f]));
  const out = [];
  const seen = new Set();
  let cur = String(folderId || "").trim();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const f = byId.get(cur);
    if (!f) break;
    const pid = String(f.parentId || "").trim();
    if (pid && byId.has(pid) && !seen.has(pid)) out.unshift(pid);
    cur = pid;
  }
  return out;
}

/** Глубина папки (0 — корневая папка, 1 — подпапка, и т.д.). */
export function getFolderDepth(folders = [], folderId = "") {
  return getFolderAncestors(folders, folderId).length;
}

/** Максимальная высота поддерева папки (0 — нет подпапок). */
function folderSubtreeHeight(folders = [], folderId = "") {
  const kids = new Map();
  for (const f of (folders || [])) {
    if (!f?.id) continue;
    const pid = String(f.parentId || "").trim();
    if (!kids.has(pid)) kids.set(pid, []);
    kids.get(pid).push(f.id);
  }
  const walk = (id, seen) => {
    let best = 0;
    for (const cid of (kids.get(id) || [])) {
      if (seen.has(cid)) continue;
      seen.add(cid);
      best = Math.max(best, 1 + walk(cid, seen));
    }
    return best;
  };
  return walk(folderId, new Set([folderId]));
}

/** Полный путь папки в виде `Архив / Логи / 2026`. */
export function getFolderPathLabel(folders = [], folderId = "") {
  const fid = String(folderId || "").trim();
  if (!fid) return "";
  const byId = new Map((folders || []).filter(f => f?.id).map(f => [f.id, f]));
  if (!byId.has(fid)) return "";
  const chain = [...getFolderAncestors(folders, fid), fid];
  return chain.map(id => byId.get(id)?.name || "").filter(Boolean).join(" / ");
}

/**
 * Нормализует `cog.folders` и `page.folderId`: удаляет дубликаты ID, разрывает циклы
 * и сбрасывает битые ссылки `parentId` / `folderId` в корень (`""`).
 */
export function normalizePageFolders(cog) {
  if (!cog || typeof cog !== "object") return cog;
  const raw = Array.isArray(cog.folders) ? cog.folders : [];
  const clean = [];
  const seen = new Set();
  for (const f of raw) {
    if (!f || typeof f !== "object") continue;
    const id = String(f.id || "").trim() || rid();
    if (seen.has(id)) continue;
    seen.add(id);
    clean.push({
      id,
      name: String(f.name || "Новая папка").trim() || "Новая папка",
      parentId: String(f.parentId || "").trim()
    });
  }
  const byId = new Map(clean.map(f => [f.id, f]));
  for (const f of clean) {
    if (!f.parentId || f.parentId === f.id || !byId.has(f.parentId)) {
      f.parentId = "";
      continue;
    }
    // Проверка на цикл
    const vis = new Set([f.id]);
    let cur = f.parentId;
    let cyclic = false;
    while (cur) {
      if (vis.has(cur)) { cyclic = true; break; }
      vis.add(cur);
      const next = byId.get(cur);
      if (!next) { cyclic = true; break; }
      cur = next.parentId;
    }
    if (cyclic) f.parentId = "";
  }
  // Ограничение глубины вложенности
  for (const f of clean) {
    if (f.parentId && getFolderDepth(clean, f.id) >= MAX_PAGE_FOLDER_DEPTH) {
      f.parentId = "";
    }
  }
  cog.folders = clean;
  if (Array.isArray(cog.pages)) {
    for (const p of cog.pages) {
      if (!p || typeof p !== "object") continue;
      const fid = String(p.folderId || "").trim();
      p.folderId = (fid && byId.has(fid)) ? fid : "";
    }
  }
  return cog;
}

/** Список опций для `<select>` папок в порядке дерева (с опциональным исключением поддерева). */
export function buildFolderSelectOptions(folders = [], { excludeSubtreeOf = "", maxDepth = MAX_PAGE_FOLDER_DEPTH } = {}) {
  const byParent = new Map();
  for (const f of (folders || [])) {
    if (!f?.id) continue;
    const pid = String(f.parentId || "").trim();
    if (!byParent.has(pid)) byParent.set(pid, []);
    byParent.get(pid).push(f);
  }
  const out = [];
  const walk = (pid, depth, prefix) => {
    for (const f of (byParent.get(pid) || [])) {
      if (excludeSubtreeOf && isFolderDescendant(folders, f.id, excludeSubtreeOf)) continue;
      if (depth >= maxDepth) continue;
      const pathLabel = prefix ? `${prefix} / ${f.name}` : f.name;
      out.push({ id: f.id, name: f.name, depth, pathLabel });
      walk(f.id, depth + 1, pathLabel);
    }
  };
  walk("", 0, "");
  return out;
}

/** Строит плоский упорядоченный список строк дерева (папки + подпапки + страницы) для шаблона редактора. */
export function buildPageTreeRows(cog, { selectedPageId = "", collapsedIds = null } = {}) {
  const folders = Array.isArray(cog?.folders) ? cog.folders : [];
  const pages = Array.isArray(cog?.pages) ? cog.pages : [];
  const collapsed = collapsedIds instanceof Set ? collapsedIds : new Set(Array.isArray(collapsedIds) ? collapsedIds : []);
  const startPage = cog?.startPage || "";

  const foldersByParent = new Map();
  const folderById = new Map();
  for (const f of folders) {
    if (!f?.id) continue;
    folderById.set(f.id, f);
    const pid = (f.parentId && folders.some(x => x?.id === f.parentId)) ? f.parentId : "";
    if (!foldersByParent.has(pid)) foldersByParent.set(pid, []);
    foldersByParent.get(pid).push(f);
  }

  const pagesByFolder = new Map();
  for (const p of pages) {
    if (!p?.id) continue;
    const fid = (p.folderId && folderById.has(p.folderId)) ? p.folderId : "";
    if (!pagesByFolder.has(fid)) pagesByFolder.set(fid, []);
    pagesByFolder.get(fid).push(p);
  }

  const countMemo = new Map();
  const countSubtreePages = (fid) => {
    if (countMemo.has(fid)) return countMemo.get(fid);
    let total = (pagesByFolder.get(fid) || []).length;
    for (const sub of (foldersByParent.get(fid) || [])) {
      total += countSubtreePages(sub.id);
    }
    countMemo.set(fid, total);
    return total;
  };

  const rows = [];
  const emitPages = (fid, depth, ancestorIds, hiddenByCollapse, pathPrefix) => {
    const list = pagesByFolder.get(fid) || [];
    const ancStr = ancestorIds.join(",");
    list.forEach((p, idx) => {
      const pathLabel = pathPrefix ? `${pathPrefix} / ${p.name}` : p.name;
      rows.push({
        isFolder: false,
        isPage: true,
        id: p.id,
        name: p.name,
        folderId: fid,
        depth,
        ancestors: ancStr,
        hiddenByCollapse,
        pathLabel,
        searchText: `${pathLabel} ${p.title || ""}`.toLowerCase(),
        selected: p.id === selectedPageId,
        isStart: p.id === startPage,
        hasInput: !!p.input,
        actionsCount: (p.actions || []).length,
        linksCount: (p.links || []).length,
        isFirst: idx === 0,
        isLast: idx === list.length - 1
      });
    });
  };

  const emitFolder = (f, depth, ancestorIds, hiddenByCollapse, parentPath, sibIdx, sibLen) => {
    const isCol = collapsed.has(f.id);
    const pathLabel = parentPath ? `${parentPath} / ${f.name}` : f.name;
    const totalPages = countSubtreePages(f.id);
    const subFolders = foldersByParent.get(f.id) || [];
    rows.push({
      isFolder: true,
      isPage: false,
      id: f.id,
      name: f.name,
      parentId: f.parentId || "",
      depth,
      ancestors: ancestorIds.join(","),
      hiddenByCollapse,
      collapsed: isCol,
      totalPages,
      hasChildren: totalPages > 0 || subFolders.length > 0,
      canAddSub: depth < MAX_PAGE_FOLDER_DEPTH - 1,
      isFirst: sibIdx === 0,
      isLast: sibIdx === sibLen - 1,
      pathLabel,
      searchText: pathLabel.toLowerCase()
    });
    const nextAnc = [...ancestorIds, f.id];
    const childHidden = hiddenByCollapse || isCol;
    subFolders.forEach((sub, idx) => {
      emitFolder(sub, depth + 1, nextAnc, childHidden, pathLabel, idx, subFolders.length);
    });
    emitPages(f.id, depth + 1, nextAnc, childHidden, pathLabel);
  };

  // Сначала корневые страницы (Главное меню всегда на виду сверху), затем дерево папок
  emitPages("", 0, [], false, "");
  const rootFolders = foldersByParent.get("") || [];
  rootFolders.forEach((rootF, idx) => {
    emitFolder(rootF, 0, [], false, "", idx, rootFolders.length);
  });
  return rows;
}

/** Перемещает папку выше/ниже среди соседей с тем же parentId (сохраняя порядок в других ветках). */
export function moveFolderInParent(cog, folderId, dir) {
  if (!Array.isArray(cog?.folders) || !dir) return false;
  const step = dir < 0 ? -1 : 1;
  const curIdx = cog.folders.findIndex(f => f?.id === folderId);
  if (curIdx < 0) return false;
  const pid = String(cog.folders[curIdx].parentId || "").trim();
  const siblingIndices = [];
  cog.folders.forEach((f, idx) => {
    if (String(f?.parentId || "").trim() === pid) siblingIndices.push(idx);
  });
  const pos = siblingIndices.indexOf(curIdx);
  const nextPos = pos + step;
  if (pos < 0 || nextPos < 0 || nextPos >= siblingIndices.length) return false;
  const swapIdx = siblingIndices[nextPos];
  const tmp = cog.folders[curIdx];
  cog.folders[curIdx] = cog.folders[swapIdx];
  cog.folders[swapIdx] = tmp;
  return true;
}

/**
 * Переставляет папку до (`"before"`) или после (`"after"`) целевой папки,
 * принимая её `parentId` (с проверкой циклов и максимальной глубины).
 */
export function reorderFolderRelative(cog, folderId, targetFolderId, pos = "before") {
  if (!Array.isArray(cog?.folders) || !folderId || !targetFolderId || folderId === targetFolderId) {
    return { ok: false, reason: "invalid" };
  }
  const srcIdx = cog.folders.findIndex(f => f?.id === folderId);
  const tgt = cog.folders.find(f => f?.id === targetFolderId);
  if (srcIdx < 0 || !tgt) return { ok: false, reason: "missing" };
  const nextParentId = String(tgt.parentId || "").trim();
  if (nextParentId) {
    if (isFolderDescendant(cog.folders, nextParentId, folderId)) return { ok: false, reason: "cycle" };
    const targetDepth = getFolderDepth(cog.folders, nextParentId);
    const subH = folderSubtreeHeight(cog.folders, folderId);
    if (targetDepth + 1 + subH >= MAX_PAGE_FOLDER_DEPTH) return { ok: false, reason: "depth" };
  }
  const [moved] = cog.folders.splice(srcIdx, 1);
  moved.parentId = nextParentId;
  const newTgtIdx = cog.folders.findIndex(f => f?.id === targetFolderId);
  const insertAt = pos === "after" ? newTgtIdx + 1 : newTgtIdx;
  cog.folders.splice(Math.max(0, insertAt), 0, moved);
  return { ok: true, parentId: nextParentId };
}

/** Перемещает страницу выше/ниже среди соседей в той же папке (сохраняя порядок в других папках). */
export function movePageInFolder(cog, pageId, dir) {
  if (!Array.isArray(cog?.pages) || !dir) return false;
  const step = dir < 0 ? -1 : 1;
  const curIdx = cog.pages.findIndex(p => p?.id === pageId);
  if (curIdx < 0) return false;
  const fid = String(cog.pages[curIdx].folderId || "").trim();
  const siblingIndices = [];
  cog.pages.forEach((p, idx) => {
    if (String(p?.folderId || "").trim() === fid) siblingIndices.push(idx);
  });
  const pos = siblingIndices.indexOf(curIdx);
  const nextPos = pos + step;
  if (pos < 0 || nextPos < 0 || nextPos >= siblingIndices.length) return false;
  const swapIdx = siblingIndices[nextPos];
  const tmp = cog.pages[curIdx];
  cog.pages[curIdx] = cog.pages[swapIdx];
  cog.pages[swapIdx] = tmp;
  return true;
}

/** Назначает странице папку (или `""` для корня). */
export function assignPageFolder(cog, pageId, nextFolderId = "") {
  if (!Array.isArray(cog?.pages)) return false;
  const p = cog.pages.find(x => x?.id === pageId);
  if (!p) return false;
  const target = String(nextFolderId || "").trim();
  const valid = !target || (Array.isArray(cog.folders) && cog.folders.some(f => f?.id === target));
  if (!valid) return false;
  p.folderId = target;
  return true;
}

/** Переносит папку в другую родительскую папку (или в корень `""`) с защитой от циклов и переполнения глубины. */
export function reparentFolder(cog, folderId, nextParentId = "") {
  if (!Array.isArray(cog?.folders)) return { ok: false, reason: "missing" };
  const f = cog.folders.find(x => x?.id === folderId);
  if (!f) return { ok: false, reason: "missing" };
  const target = String(nextParentId || "").trim();
  if (!target) {
    f.parentId = "";
    return { ok: true };
  }
  if (!cog.folders.some(x => x?.id === target)) return { ok: false, reason: "invalid-target" };
  if (isFolderDescendant(cog.folders, target, folderId)) return { ok: false, reason: "cycle" };
  const targetDepth = getFolderDepth(cog.folders, target);
  const subH = folderSubtreeHeight(cog.folders, folderId);
  if (targetDepth + 1 + subH >= MAX_PAGE_FOLDER_DEPTH) return { ok: false, reason: "depth" };
  f.parentId = target;
  return { ok: true };
}

/** Удаляет папку, безопасно перенося её страницы и подпапки в родительскую папку (или корень). */
export function deletePageFolder(cog, folderId) {
  if (!Array.isArray(cog?.folders)) return false;
  const idx = cog.folders.findIndex(f => f?.id === folderId);
  if (idx < 0) return false;
  const parentId = String(cog.folders[idx].parentId || "").trim();
  cog.folders.splice(idx, 1);
  for (const f of cog.folders) {
    if (f && String(f.parentId || "").trim() === folderId) f.parentId = parentId;
  }
  for (const p of (cog.pages || [])) {
    if (p && String(p.folderId || "").trim() === folderId) p.folderId = parentId;
  }
  normalizePageFolders(cog);
  return true;
}

/** Нормализованный массив ID игроков-владельцев (совместим со старым одиночным ownerUserId). */
export function getCogOwnerIds(cog) {
  const out = [];
  const seen = new Set();
  const push = (v) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (s && !seen.has(s)) { seen.add(s); out.push(s); }
  };
  if (Array.isArray(cog?.ownerUserIds)) {
    for (const id of cog.ownerUserIds) push(id);
  }
  push(cog?.ownerUserId);
  return out;
}

/** Собрать патч `ownership.*` для JournalEntry при обновлении списка владельцев-игроков. */
export function buildOwnerOwnershipPatch(prevIds = [], nextIds = [], { makePrivate = null } = {}) {
  const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS || { NONE: 0, OBSERVER: 2, OWNER: 3, INHERIT: -1 };
  const prevSet = new Set((prevIds || []).filter(Boolean));
  const nextSet = new Set((nextIds || []).filter(Boolean));
  const patch = {};
  for (const uid of prevSet) {
    if (!nextSet.has(uid)) patch[`ownership.${uid}`] = L.INHERIT ?? -1;
  }
  for (const uid of nextSet) {
    patch[`ownership.${uid}`] = L.OWNER ?? 3;
  }
  if (makePrivate === true) patch["ownership.default"] = L.NONE ?? 0;
  else if (makePrivate === false) patch["ownership.default"] = L.OBSERVER ?? 2;
  return patch;
}

/** Может ли пользователь редактировать когитатор (ГМ или любой из назначенных владельцев-игроков). */
export function canEditCogitator(journal, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!journal) return false;
  const cog = getCog(journal);
  if (getCogOwnerIds(cog).includes(user.id)) return true;
  const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return Boolean(journal.isOwner || journal.testUserPermission?.(user, L));
}

/** Целевые страницы, которые уже представлены кликабельными ссылками в тексте экрана (чтобы не дублировать их кнопками снизу). */
export function extractInlineLinkTargets(page, clickableTokens = true) {
  const targets = new Set();
  if (!clickableTokens || !page) return targets;
  const body = String(page.body || "");
  const re = /【L:([^:】]+):([^】]*)】[\s\S]*?【\/L】/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[1]) targets.add(m[1]);
  }
  for (const l of (page.links || [])) {
    const tok = String(l?.token || "").trim();
    if (tok && l?.target && body.includes(tok)) targets.add(l.target);
  }
  return targets;
}

/** Формат компактной метки времени для ленты когитатора-дневника. */
export function formatCogTimestamp(ts = Date.now()) {
  const d = new Date(Number(ts) || Date.now());
  const p2 = n => String(n).padStart(2, "0");
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** Вставить новую запись на вершину ленты (сверху вниз, как журнал Barotrauma). */
export function prependDiaryLogEntry(list, entry, max = 300) {
  const prev = Array.isArray(list) ? list : [];
  const text = String(entry?.text ?? "").trim().slice(0, 4000);
  if (!text) return [...prev];
  const ts = Number(entry?.ts) || Date.now();
  const next = {
    id: String(entry?.id || `${ts.toString(36)}-${Math.random().toString(36).slice(2, 7)}`),
    ts,
    stamp: String(entry?.stamp || formatCogTimestamp(ts)),
    authorId: String(entry?.authorId || ""),
    author: String(entry?.author || ""),
    text
  };
  return [next, ...prev].slice(0, Math.max(1, max));
}

/** Удалить запись из ленты по id. */
export function removeDiaryLogEntry(list, entryId) {
  const prev = Array.isArray(list) ? list : [];
  if (!entryId) return [...prev];
  return prev.filter(e => e && e.id !== entryId);
}

/**
 * Видит ли текущий пользователь защищённый (техножрец) текст?
 * ГМ — всегда; иначе техножрец (по умолчанию) или явно допущенный «знаток Бинарного Канта».
 */
export function userQualifiesBinary(cog) {
  if (game.user.isGM) return true;
  const acc = cog?.binaryAccess || {};
  if (Array.isArray(acc.users) && acc.users.includes(game.user.id)) return true;
  if (acc.techpriest !== false) {
    return game.actors.some(a => a.type === "character" && a.isOwner && a.system?.isTechpriest);
  }
  return false;
}

/** Все команды страницы: скрытые (links) + встроенные маркер-ссылки 【L:page:cmd】текст【/L】. */
export function pageCommands(page) {
  const cmds = [];
  for (const l of (page?.links || [])) if (l.target) cmds.push({ cmd: linkCommand(l), target: l.target });
  const re = /【L:([^:】]+):([^】]*)】([\s\S]*?)【\/L】/g;
  let m;
  while ((m = re.exec(page?.body || ""))) {
    const cmd = (m[2] || "").trim().toLowerCase() || m[3].replace(/[\[\]\s]/g, "").toLowerCase();
    cmds.push({ cmd, target: m[1] });
  }
  return cmds;
}

export function getCog(journal) { return journal?.getFlag(NS, FLAG) || null; }
export function isCog(j) { return !!j?.getFlag?.(NS, FLAG); }
export function listCogitators() {
  return game.journal.filter(j => isCog(j) && (game.user.isGM || j.testUserPermission(game.user, "OBSERVER")));
}

export function cogRoot() {
  return game.folders.find(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot")) || null;
}

export function cogSubfolders(root) {
  return root ? game.folders.filter(f => f.folder?.id === root.id) : [];
}

let _cogRootPromise = null;
export async function ensureCogRoot() {
  if (!game.user.isGM) return cogRoot();
  if (_cogRootPromise) return _cogRootPromise;
  _cogRootPromise = (async () => {
    const all = game.folders.filter(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot"));
    let root = all[0] || await Folder.create({ name: "КОГИТАТОРЫ", type: "JournalEntry", flags: { [NS]: { cogRoot: true } } });
    for (const dup of all.filter(f => f.id !== root.id)) {
      const childFolders = game.folders.filter(f => f.folder?.id === dup.id);
      if (childFolders.length) await Folder.updateDocuments(childFolders.map(f => ({ _id: f.id, folder: root.id })));
      const js = game.journal.filter(j => j.folder?.id === dup.id);
      if (js.length) await JournalEntry.updateDocuments(js.map(j => ({ _id: j.id, folder: root.id })));
      await dup.delete();
    }
    const valid = new Set([root.id, ...game.folders.filter(f => f.folder?.id === root.id).map(f => f.id)]);
    const strays = game.journal.filter(j => isCog(j) && !(j.folder && valid.has(j.folder.id)));
    if (strays.length) await JournalEntry.updateDocuments(strays.map(j => ({ _id: j.id, folder: root.id })));
    return root;
  })();
  try { return await _cogRootPromise; } finally { _cogRootPromise = null; }
}

export async function createCogitator(folderId) {
  const root = await ensureCogRoot();
  const data = defaultCogitator();
  return JournalEntry.create({
    name: "Когитатор: " + data.title,
    folder: folderId || root?.id || null,
    flags: { [NS]: { [FLAG]: data } }
  });
}

// ── Общий реестр открытых консолей и менеджера (без циклических импортов) ──
export const _consoles = new Map();
let _managerRef = null;
export function getCogManager() { return _managerRef; }
export function setCogManager(mgr) { _managerRef = mgr; }
export function refreshCogManager() { if (_managerRef?.rendered) _managerRef.render(false); }
