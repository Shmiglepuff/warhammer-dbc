// module/helpers/lazy-css.mjs
// Ленивая подгрузка вторичных CSS-бандлов (активна в релизной сборке dist/warhammer-dbc,
// где :root задаёт --wh-lazy-css: 1; в dev-режиме со всеми @import мгновенно резолвится без сети).

const _loaded = new Map();
let _lazyMode = null;

/**
 * Бандлы, чьи исходные файлы подключаются ДО `themes.css` / `cogitator-hardware.css` / `*-reliquary.css`
 * в `styles/warhammer-dbc.css`. В релизной сборке вставляются ПЕРЕД core-бандлом, чтобы порядок каскада
 * полностью совпадал с dev-режимом и не затирал тематические/аппаратные правила.
 */
export const PRE_CORE_BUNDLES = new Set(["chargen", "veil", "vehicle", "bestiary", "battle-hq"]);

function isLazyCssActive() {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return false;
  if (_lazyMode === true) return true;
  if (_lazyMode === false && document.readyState === "complete") return false;
  try {
    const val = getComputedStyle(document.documentElement).getPropertyValue("--wh-lazy-css").trim();
    if (val === "1") {
      _lazyMode = true;
      return true;
    }
    if (document.readyState === "complete") _lazyMode = false;
  } catch {
    return false;
  }
  return false;
}

/**
 * Гарантирует загрузку ленивого CSS-бандла `styles/lazy-<bundleName>.css`
 * (в релизной сборке). В dev-режиме и в Node-тестах — мгновенный no-op.
 */
export function ensureStyle(bundleName) {
  if (!bundleName || !isLazyCssActive()) return Promise.resolve(false);
  const key = String(bundleName);
  const existing = _loaded.get(key);
  if (existing) return existing;

  const existingLink = document.head?.querySelector?.(`link[data-wh-lazy-css="${key}"]`);
  if (existingLink) {
    const p = Promise.resolve(true);
    _loaded.set(key, p);
    return p;
  }

  const relPath = `systems/warhammer-dbc/styles/lazy-${key}.css`;
  const href = globalThis.foundry?.utils?.getRoute?.(relPath) ?? `/${relPath}`;

  const p = new Promise(resolve => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.whLazyCss = key;
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 2500);
    link.addEventListener("load", () => done(true), { once: true });
    link.addEventListener("error", () => {
      _loaded.delete(key);
      done(false);
    }, { once: true });
    const coreLink = document.head?.querySelector?.('link[href*="styles/warhammer-dbc.css"]');
    if (coreLink && PRE_CORE_BUNDLES.has(key)) coreLink.parentNode.insertBefore(link, coreLink);
    else if (coreLink?.nextSibling) coreLink.parentNode.insertBefore(link, coreLink.nextSibling);
    else (document.head || document.documentElement).appendChild(link);
    queueMicrotask(() => {
      if (!settled && link.sheet) done(true);
    });
  });

  _loaded.set(key, p);
  return p;
}

/** Предзагрузка нескольких CSS-бандлов параллельно (fire-and-forget или await). */
export function ensureStyles(bundleNames = []) {
  if (!Array.isArray(bundleNames) || !bundleNames.length) return Promise.resolve([]);
  return Promise.all(bundleNames.map(ensureStyle));
}
