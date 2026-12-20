// module/helpers/json-data.mjs
// Универсальный ленивый загрузчик статических данных из data/*.json.
// В браузере (Foundry VTT): fetch() + нативный C++ JSON-парсер Chromium с кешем.
// В Node.js (тесты/инструменты): чтение с диска через встроенный node:fs/promises.

const _cache = new Map();

/**
 * Асинхронно загружает JSON-файл из каталога `data/` системы и кеширует промис.
 * @param {string} relPath — относительный путь внутри `data/`, например `"libraries/toad-psy.json"`.
 * @returns {Promise<any>}
 */
export function loadJsonData(relPath) {
  const norm = String(relPath || "").replace(/^\/+/, "");
  if (!norm) return Promise.reject(new Error("loadJsonData: empty path"));
  let promise = _cache.get(norm);
  if (!promise) {
    promise = _readJson(norm).catch(err => {
      _cache.delete(norm);
      throw err;
    });
    _cache.set(norm, promise);
  }
  return promise;
}

async function _readJson(relPath) {
  const isNode = typeof process !== "undefined" && Boolean(process.versions?.node) && typeof window === "undefined";
  if (isNode) {
    const fsPromises = typeof process.getBuiltinModule === "function"
      ? process.getBuiltinModule("node:fs/promises")
      : null;
    if (!fsPromises) throw new Error(`Warhammer DBC | node:fs/promises unavailable for data/${relPath}`);
    const basePrefix = (typeof __WH_BUNDLED__ !== "undefined" && __WH_BUNDLED__) ? "../data/" : "../../data/";
    const fileUrl = new URL(`${basePrefix}${relPath}`, import.meta.url);
    const raw = await fsPromises.readFile(fileUrl, "utf8");
    return JSON.parse(raw);
  }
  const route = globalThis.foundry?.utils?.getRoute?.(`systems/warhammer-dbc/data/${relPath}`)
    ?? `/systems/warhammer-dbc/data/${relPath}`;
  const res = await fetch(route);
  if (!res.ok) throw new Error(`Warhammer DBC | Failed to load data/${relPath}: HTTP ${res.status}`);
  return res.json();
}
