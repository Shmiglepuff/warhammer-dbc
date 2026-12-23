// module/helpers/pack-cache.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Кэш документов компендиумов. pack.getDocuments() каждый раз идёт на сервер
//  и собирает сотни документов — из-за этого пикеры талантов/черт/мутаций и
//  Хирургеон открывались с задержкой. Здесь результат держится в памяти и
//  сбрасывается, как только в компендиуме что-то создают, меняют или удаляют.
// ─────────────────────────────────────────────────────────────────────────────

const _cache = new Map();
const _indexCache = new Map();
const MAX_CACHED_PACKS = 6;
let _packCacheInstalled = false;

/** Все документы компендиума (LRU-кэш до 6 паков, чтобы не держать в памяти 100 МБ всех компендиумов сразу). */
export function packDocs(id) {
  const pack = game.packs.get(id);
  if (!pack) return Promise.resolve([]);
  let p = _cache.get(id);
  if (p) {
    // Продвигаем свежий ключ в конец Map (LRU)
    _cache.delete(id);
    _cache.set(id, p);
    return p;
  }
  p = pack.getDocuments().catch(err => {
    if (_cache.get(id) === p) _cache.delete(id);
    throw err;
  });
  _cache.set(id, p);
  while (_cache.size > MAX_CACHED_PACKS) {
    const oldestKey = _cache.keys().next().value;
    if (oldestKey === undefined || oldestKey === id) break;
    _cache.delete(oldestKey);
  }
  return p;
}

/** Лёгкий индекс компендиума (меньше трафика по Radmin VPN, дедупликация параллельных запросов). */
export function packIndex(id, fields = []) {
  const pack = game.packs.get(id);
  if (!pack) return Promise.resolve([]);
  const key = `${id}|${fields.slice().sort().join(",")}`;
  let p = _indexCache.get(key);
  if (!p) {
    p = pack.getIndex(fields.length ? { fields } : undefined).catch(err => {
      if (_indexCache.get(key) === p) _indexCache.delete(key);
      throw err;
    });
    _indexCache.set(key, p);
  }
  return p;
}

export function invalidatePack(id) {
  if (id) {
    _cache.delete(id);
    for (const k of _indexCache.keys()) if (k.startsWith(`${id}|`)) _indexCache.delete(k);
  } else {
    _cache.clear();
    _indexCache.clear();
  }
}

/** Сброс по изменениям в компендиумах (без фонового прогрева на старте — он вызывал фризы через 8–20с). */
export function installPackCache(_warm = []) {
  if (_packCacheInstalled) return;
  _packCacheInstalled = true;
  for (const type of ["Item", "Actor", "JournalEntry", "RollTable"]) {
    for (const ev of ["create", "update", "delete"]) {
      Hooks.on(ev + type, doc => { if (doc?.pack) invalidatePack(doc.pack); });
    }
  }
  Hooks.on("updateCompendium", pack => { if (pack?.collection) invalidatePack(pack.collection); });
}

/**
 * Свежие поля из БД Foundry без создания Item/Actor. Кэшированный pack.index
 * используем только для проверки полноты, его folder после переноса устаревает.
 * Неподдерживаемый запрос или неполный ответ — читаем обычные документы.
 */
export async function freshPackRows(pack, fields = []) {
  const cls = pack.documentClass;
  if (typeof cls?.database?.get === "function" && pack.index?.size) {
    try {
      const rows = await cls.database.get(cls, {
        query: {}, pack: pack.collection, index: true,
        indexFields: ["_id", "folder", "name", "type", ...fields]
      }, game.user);
      const ids = new Set();
      const complete = Array.isArray(rows) && rows.length === pack.index.size && rows.every(row => {
        if (!row?._id || ids.has(row._id) || !pack.index.has(row._id)) return false;
        if (row.folder !== null && typeof row.folder !== "string") return false;
        if (!row.name || !row.type || (fields.length && !row.system)) return false;
        ids.add(row._id);
        return true;
      });
      if (complete) return rows;
    } catch { /* несовместимый backend — полный запрос ниже */ }
  }
  return pack.getDocuments();
}

/** Загружаем документы только для выбранных строк, сохраняя порядок исходного списка. */
export async function selectedPackDocs(pack, select) {
  const rows = await freshPackRows(pack);
  if (!rows.length || rows[0].id != null) return rows;
  const wanted = select(rows);
  if (!wanted.length) return [];
  const ids = wanted.map(d => d._id);
  let docs;
  try { docs = await pack.getDocuments({ _id__in: ids }); }
  catch { return pack.getDocuments(); }
  const byId = new Map(docs.map(d => [d.id, d]));
  if (wanted.some(r => {
    const d = byId.get(r._id);
    return !d || d.name !== r.name || (d.folder?.id ?? d.folder ?? null) !== r.folder;
  })) return pack.getDocuments();
  return ids.map(id => byId.get(id));
}
