// module/seed/libraries/pack-ops.mjs
// Операции над компендиумами: разблокировка, порционная запись, иерархии папок,
// сопоставление путей под книжными корнями, переименования и безопасная чистка пустых/битых папок.

import { seedMode, unlockSeedPack, withUnlockedPack } from "../runner.mjs";
import { BOOK_FOLDER_NAMES, BOOK_ROOT_STRIP_BY_NAME, RENAMES, CONDITIONAL_RENAMES, seedLog } from "./sync-keys.mjs";

export { withUnlockedPack };

const _folderMapCache = new WeakMap();

export function _folderChainNames(pack, folderRef) {
  const list = pack.folders?.contents ?? [];
  let entry = _folderMapCache.get(list);
  if (!entry || entry.len !== list.length) {
    entry = { len: list.length, byId: new Map(list.map(f => [f.id, f])) };
    _folderMapCache.set(list, entry);
  }
  const byId = entry.byId;
  const out = [];
  let cur = byId.get(folderRef?.id ?? folderRef);
  while (cur) {
    out.unshift(cur.name);
    const pid = typeof cur.folder === "string" ? cur.folder : cur.folder?.id;
    cur = pid ? byId.get(pid) : null;
  }
  return out;
}

export function _normalizeWantPath(pathVal) {
  if (Array.isArray(pathVal)) return pathVal.flat(Infinity).filter(Boolean).map(String);
  if (typeof pathVal === "string" && pathVal.trim()) return [pathVal.trim()];
  return [];
}

export function _matchesWantPath(pack, doc, wantPath) {
  const want = _normalizeWantPath(wantPath);
  const chain = _folderChainNames(pack, doc.folder);
  const packDepth = Number.isFinite(Number(pack?.maxFolderDepth)) && Number(pack.maxFolderDepth) > 0
    ? Number(pack.maxFolderDepth)
    : Math.max(1, ((globalThis.CONST?.FOLDER_MAX_DEPTH ?? 4) - 1));
  const sameSegs = (a, b, maxSegs) => {
    if (a.length === b.length && a.every((v, i) => v === b[i])) return true;
    // organize.mjs склеивает хвост через " · " при глубине > packMaxDepth - 1 (2 уровня под книгой).
    if (b.length > maxSegs && a.length === maxSegs) {
      const collapsed = [...b.slice(0, maxSegs - 1), b.slice(maxSegs - 1).join(" · ")];
      return collapsed.every((v, i) => v === a[i]);
    }
    return false;
  };
  if (chain.length && BOOK_FOLDER_NAMES.has(chain[0])) {
    const stripped = chain.slice(1);
    const maxUnderBook = Math.max(1, packDepth - 1);
    if (sameSegs(stripped, want, maxUnderBook)) return true;
    const stripRe = BOOK_ROOT_STRIP_BY_NAME.get(chain[0]);
    if (want.length && stripRe?.test(want[0]) && sameSegs(stripped, want.slice(1), maxUnderBook)) return true;
    return false;
  }
  return sameSegs(chain, want, packDepth);
}

/** Надёжная разблокировка пака (избегаем гонки настроек блокировки). */
export async function _unlockPack(pack) {
  return unlockSeedPack(pack);
}

/** Порционная запись в компендиум (избегаем переполнения буфера Socket.IO при 1000+ записях). */
export async function _batchCreate(cls, list, pack, chunkSize = 80) {
  if (!Array.isArray(list) || !list.length) return;
  for (let i = 0; i < list.length; i += chunkSize) {
    await cls.createDocuments(list.slice(i, i + chunkSize), { pack: pack.collection });
  }
}

/** Порционное обновление записей компендиума (избегаем переполнения Socket.IO). */
export async function _batchUpdate(cls, list, pack, chunkSize = 80) {
  if (!Array.isArray(list) || !list.length) return;
  for (let i = 0; i < list.length; i += chunkSize) {
    await cls.updateDocuments(list.slice(i, i + chunkSize), { pack: pack.collection });
  }
}

export async function _applyRenames(pack, { renamedIds = null } = {}) {
  const map = RENAMES[pack.collection];
  const condMap = CONDITIONAL_RENAMES[pack.collection];
  if ((!map && !condMap) || !seedMode.sync) return 0;
  const idx0 = await pack.getIndex();
  const ren = [];
  if (map) {
    for (const e of idx0) {
      if (map[e.name]) ren.push({ _id: e._id, name: map[e.name] });
    }
  }
  if (condMap) {
    const condCands = idx0.filter(e => condMap[e.name]);
    if (condCands.length) {
      const docs = await pack.getDocuments();
      const byId = new Map(docs.map(d => [d.id ?? d._id, d]));
      for (const e of condCands) {
        const rule = condMap[e.name];
        const doc = byId.get(e._id);
        if (doc && rule?.to && typeof rule.when === "function" && rule.when(doc)) {
          ren.push({ _id: e._id, name: rule.to });
        }
      }
    }
  }
  if (!ren.length) return 0;
  if (renamedIds instanceof Set) {
    for (const r of ren) renamedIds.add(r._id);
  }
  await _unlockPack(pack);
  await _batchUpdate(Item, ren, pack);
  seedMode.changed += ren.length;
  seedLog(`Warhammer DBC | ${pack.collection}: переименовано ${ren.length}.`);
  return ren.length;
}

/**
 * Детерминированно упорядочить дубликаты одного имени от наиболее каноничного к устаревшему:
 *  1. Запись уже имела каноничное имя до `_applyRenames` (не в `renamedIds`).
 *  2. Находится в целевой папке (`_matchesWantPath`).
 *  3. Имеет нормальную системную иконку, а не стандартную заглушку `icons/svg/`.
 *  4. Самая свежая по `_stats.modifiedTime`.
 */
export function _rankCanonicalDocs(pack, docs, wantPath = null, renamedIds = null) {
  if (!Array.isArray(docs) || docs.length <= 1) return Array.isArray(docs) ? [...docs] : [];
  const hasRenamed = renamedIds instanceof Set && renamedIds.size > 0;
  const isPlaceholderImg = (d) => !d?.img || String(d.img).startsWith("icons/svg/");
  return [...docs].sort((a, b) => {
    if (hasRenamed) {
      const aRen = renamedIds.has(a.id ?? a._id) ? 1 : 0;
      const bRen = renamedIds.has(b.id ?? b._id) ? 1 : 0;
      if (aRen !== bRen) return aRen - bRen;
    }
    if (wantPath) {
      const aPath = _matchesWantPath(pack, a, wantPath) ? 0 : 1;
      const bPath = _matchesWantPath(pack, b, wantPath) ? 0 : 1;
      if (aPath !== bPath) return aPath - bPath;
    }
    const aPh = isPlaceholderImg(a) ? 1 : 0;
    const bPh = isPlaceholderImg(b) ? 1 : 0;
    if (aPh !== bPh) return aPh - bPh;
    return (b._stats?.modifiedTime || 0) - (a._stats?.modifiedTime || 0);
  });
}

/** Идемпотентное создание вложенной иерархии папок по пути pathArr (с учётом pack.maxFolderDepth = 3). */
export async function _ensureWeaponFolder(pack, pathArr, cache) {
  let segs = _normalizeWantPath(pathArr);
  if (!segs.length) return null;
  const maxDepth = Number.isFinite(Number(pack?.maxFolderDepth)) && Number(pack.maxFolderDepth) > 0
    ? Number(pack.maxFolderDepth)
    : Math.max(1, ((globalThis.CONST?.FOLDER_MAX_DEPTH ?? 4) - 1));
  if (segs.length > maxDepth) {
    segs = [...segs.slice(0, maxDepth - 1), segs.slice(maxDepth - 1).join(" · ")];
  }
  let parentId = null;
  let key = "";
  for (const name of segs) {
    key = key ? `${key}/${name}` : name;
    if (cache[key]) { parentId = cache[key]; continue; }
    let folder = (pack.folders?.contents ?? [])
      .find(f => f.name === name && (f.folder?.id ?? null) === parentId);
    if (!folder) {
      folder = await Folder.create(
        { name, type: pack.documentName || "Item", folder: parentId, sorting: "m" },
        { pack: pack.collection }
      );
    }
    cache[key] = folder.id;
    parentId = folder.id;
  }
  return parentId;
}

const MALFORMED_PSY_FOLDER_RE = /^(?:ПСИХОСИЛЫ|ФУНДАМЕНТАЛЬНЫЕ ДИСЦИПЛИНЫ|БОЖЕСТВЕННЫЕ ДИСЦИПЛИНЫ|РЕДКИЕ ДИСЦИПЛИНЫ|АЭЛЬДАРИ|ЖАБЬЯ КНИГА),[^,\s][^,]*(?:,[^,\s][^,]*)*$/;

/** Битые папки от старого билдера с именем-массивом через запятую (только точные исторические дисциплины, НИКОГДА deleteContents: true). */
export async function _purgeMalformedFolders(pack, knownJoinedNames = null) {
  if (!seedMode.sync) return;
  const docs = await pack.getDocuments();
  const isMalformed = (name) => {
    const s = String(name || "");
    if (knownJoinedNames instanceof Set && knownJoinedNames.has(s)) return true;
    return MALFORMED_PSY_FOLDER_RE.test(s);
  };
  const bad = (pack.folders?.contents ?? []).filter(f => isMalformed(f.name));
  if (!bad.length) return;
  const badIds = new Set(bad.map(f => f.id));
  const toEvacuate = docs
    .filter(d => badIds.has(d.folder?.id ?? d.folder))
    .map(d => ({ _id: d.id, folder: null }));
  if (toEvacuate.length) {
    const cls = pack.documentClass || Item;
    await _batchUpdate(cls, toEvacuate, pack);
  }
  const childFolders = (pack.folders?.contents ?? [])
    .filter(f => !badIds.has(f.id) && badIds.has(f.folder?.id ?? f.folder))
    .map(f => ({ _id: f.id, folder: null }));
  if (childFolders.length) {
    await Folder.updateDocuments(childFolders, { pack: pack.collection });
  }
  const freshDocs = toEvacuate.length ? await pack.getDocuments() : docs;
  const stillUsed = new Set(freshDocs.map(d => d.folder?.id ?? d.folder).filter(Boolean));
  const stillParent = new Set((pack.folders?.contents ?? []).map(f => f.folder?.id ?? f.folder).filter(Boolean));
  const emptyBad = bad.filter(f => !stillUsed.has(f.id) && !stillParent.has(f.id));
  if (emptyBad.length) {
    await Folder.deleteDocuments(emptyBad.map(f => f.id),
      { pack: pack.collection, deleteSubfolders: false, deleteContents: false });
    seedLog(`Warhammer DBC | Удалено битых папок (${pack.collection}): ${emptyBad.length} (перенесено документов: ${toEvacuate.length})`);
  }
}

/** Удаляем пустые папки (нет предметов и нет вложенных папок). Только при sync! */
export async function _purgeEmptyFolders(pack) {
  if (!seedMode.sync) return;
  let removed = 0;
  // Удаление пустых папок не меняет ссылки документов на папки — достаточно одного getDocuments() до цикла.
  const curUsed = new Set((await pack.getDocuments()).map(d => d.folder?.id ?? d.folder).filter(Boolean));
  for (let pass = 0; pass < 8; pass++) {
    const cur = pack.folders?.contents ?? [];
    const curPar  = new Set(cur.map(f => f.folder?.id ?? f.folder).filter(Boolean));
    const empty = cur.filter(f => !curUsed.has(f.id) && !curPar.has(f.id));
    if (!empty.length) break;
    await Folder.deleteDocuments(empty.map(f => f.id), { pack: pack.collection });
    removed += empty.length;
  }
  if (removed) seedLog(`Warhammer DBC | Удалено пустых папок (${pack.collection}): ${removed}`);
}

/** Быстрый поиск записей библиотеки, отсутствующих в индексе пака по имени. */
export async function _indexMissing(pack, list) {
  const index = await pack.getIndex();
  const existing = new Set(index.map(e => e.name));
  return list.filter(x => !existing.has(x.name));
}
