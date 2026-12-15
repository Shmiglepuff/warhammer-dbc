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
