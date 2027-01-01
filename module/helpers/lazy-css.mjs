// module/helpers/lazy-css.mjs
// Ленивая подгрузка вторичных CSS-бандлов (активна в релизной сборке dist/warhammer-dbc,
// где :root задаёт --wh-lazy-css: 1; в dev-режиме со всеми @import мгновенно резолвится без сети).

const _loaded = new Map();
const _nodes = new Map();
let _lazyMode = null;
let _coreLayer = null;

/**
 * Бандлы, чьи исходные файлы подключаются ДО `themes.css` / `cogitator-hardware.css` / `*-reliquary.css`
 * в `styles/warhammer-dbc.css`. В релизной сборке вставляются ПЕРЕД core-бандлом, чтобы порядок каскада
 * полностью совпадал с dev-режимом и не затирал тематические/аппаратные правила.
 */
export const PRE_CORE_BUNDLES = new Set([
  "shx", "chargen", "veil", "vehicle", "bestiary", "battle-hq", "ship-hud", "vehicle-hud",
  "action-wheel", "elite-dialogs", "actor-sheet-pre", "nightlords",
  "actor-nav", "actor-tech", "actor-psy", "actor-faith", "actor-possession", "actor-haemonculus", "actor-necron"
]);

/** Соответствие редких вкладок листа персонажа ленивым CSS-бандлам. */
export const ACTOR_TAB_CSS_BUNDLE = Object.freeze({
  nav: "actor-nav",
  tech: "actor-tech",
  psy: "actor-psy",
  faith: "actor-faith",
  possession: "actor-possession",
  haemonculus: "actor-haemonculus",
  necron: "actor-necron",
  cryptek: "actor-necron",
  relations: "relations"
});

const CORE_CSS_RE = /@import\s+(?:url\(\s*)?["']?[^"')\s]*styles\/warhammer-dbc\.css[^"')\s]*["']?\s*\)?\s*(?:layer\(\s*([^)]+)\s*\))?/i;

/**
 * Находит основной узел `styles/warhammer-dbc.css` и его CSS Cascade Layer (в Foundry v13/v14 core
 * оборачивает стили системы в `@layer system` — без того же слоя ленивые стили перебивают весь Реликварий).
 */
export function findCoreStylesheet(doc = globalThis.document) {
  if (!doc) return { node: null, layer: "" };
  try {
    for (const sheet of doc.styleSheets || []) {
      const href = String(sheet?.href || "");
      if (href.includes("styles/warhammer-dbc.css")) {
        let layer = String(sheet.ownerRule?.layerName || sheet.ownerNode?.getAttribute?.("layer") || "").trim();
        if (!layer) {
          try {
            const rules = sheet.cssRules;
            if (rules?.length === 1 && rules[0]?.name && rules[0]?.cssRules) layer = String(rules[0].name).trim();
          } catch { /* ignore cross-origin rules */ }
        }
        return { node: sheet.ownerNode || null, layer };
      }
      try {
        for (const rule of sheet.cssRules || []) {
          if (rule?.href?.includes?.("styles/warhammer-dbc.css")) {
            return { node: sheet.ownerNode || null, layer: String(rule.layerName || "").trim() };
          }
        }
      } catch { /* ignore cross-origin rules */ }
    }
  } catch { /* ignore */ }

  const link = doc.head?.querySelector?.('link[href*="styles/warhammer-dbc.css"]');
  if (link) return { node: link, layer: String(link.getAttribute?.("layer") || "").trim() };

  for (const styleEl of doc.head?.querySelectorAll?.("style") || []) {
    const m = CORE_CSS_RE.exec(styleEl.textContent || "");
    if (m) return { node: styleEl, layer: String(m[1] || "").trim() };
  }
  return { node: null, layer: "" };
}

/**
 * Определяет активный CSS-слой `warhammer-dbc.css`: сначала по CSSOM/DOM (`findCoreStylesheet`),
 * а при его отсутствии — надёжной CSSOM-пробой: если неслоёный `:root{--wh-lazy-css:2}` в начале `<head>`
 * побеждает `warhammer-dbc.css`, значит стили системы загружены в CSS-слой (`"system"`).
 */
export function detectCoreCssLayer(doc = globalThis.document, core = findCoreStylesheet(doc)) {
  const isGlobal = doc === globalThis.document;
  if (isGlobal && _coreLayer !== null) return _coreLayer;
  const detected = String(core?.layer || "").trim();
  if (detected) {
    if (isGlobal) _coreLayer = detected;
    return detected;
  }
  if (typeof getComputedStyle !== "function" || !doc?.head || !doc?.documentElement || typeof doc.createElement !== "function") {
    return "";
  }
  try {
    if (getComputedStyle(doc.documentElement).getPropertyValue("--wh-lazy-css").trim() !== "1") return "";
    const probe = doc.createElement("style");
    probe.textContent = ":root{--wh-lazy-css:2}";
    doc.head.insertBefore(probe, doc.head.firstChild);
    const val = getComputedStyle(doc.documentElement).getPropertyValue("--wh-lazy-css").trim();
    probe.remove();
    const res = val === "2" ? "system" : "";
    if (isGlobal) _coreLayer = res;
    return res;
  } catch {
    return "";
  }
}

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

function insertRelativeToCore(el, coreNode, preCore, key = "") {
  if (coreNode?.parentNode && preCore) coreNode.parentNode.insertBefore(el, coreNode);
  else if (coreNode?.parentNode) {
    let anchor = coreNode.nextSibling;
    // Не-темные post-core бандлы (actor-sheet-rt, sector, ship...) вставляем ПОСЛЕ lazy-theme-*,
    // чтобы порядок каскада (tokens/themes -> reliquary) точно совпадал с dev-режимом.
    if (!String(key).startsWith("theme-")) {
      while (anchor && String(anchor.dataset?.whLazyCss || "").startsWith("theme-")) {
        anchor = anchor.nextSibling;
      }
    }
    if (anchor) coreNode.parentNode.insertBefore(el, anchor);
    else coreNode.parentNode.appendChild(el);
  } else (document.head || document.documentElement).appendChild(el);
}

/**
 * Гарантирует загрузку ленивого CSS-бандла `styles/lazy-<bundleName>.css`
 * (в релизной сборке). В dev-режиме и в Node-тестах — мгновенный no-op.
 */
export function ensureStyle(bundleName) {
  if (!bundleName || !isLazyCssActive()) return Promise.resolve(false);
  const key = String(bundleName);
  const cachedNode = _nodes.get(key);
  if (cachedNode?.isConnected === false) {
    _loaded.delete(key);
    _nodes.delete(key);
  }
  const existing = _loaded.get(key);
  if (existing) {
    setStyleEnabled(key, true);
    return existing;
  }

  const existingEl = document.head?.querySelector?.(`[data-wh-lazy-css="${key}"]`);
  if (existingEl) {
    _nodes.set(key, existingEl);
    setStyleEnabled(key, true);
    const p = Promise.resolve(true);
    _loaded.set(key, p);
    return p;
  }

  const relPath = `systems/warhammer-dbc/styles/lazy-${key}.css`;
  const href = globalThis.foundry?.utils?.getRoute?.(relPath) ?? `/${relPath}`;
  const core = findCoreStylesheet(document);
  const layer = detectCoreCssLayer(document, core);

  const p = new Promise(resolve => {
    let settled = false;
    let pollTimer = null;
    // The map relies on absolute canvas sizing. On slow connections do not
    // discard its stylesheet while the sector's JS chunks are still loading.
    const timer = setTimeout(() => done(false), key === "sector" ? 15000 : 2500);
    function done(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (!ok) {
        const failedNode = _nodes.get(key);
        failedNode?.remove?.();
        _nodes.delete(key);
        _loaded.delete(key);
      }
      resolve(ok);
    }
    const preCore = PRE_CORE_BUNDLES.has(key);

    if (layer) {
      const el = document.createElement("style");
      el.dataset.whLazyCss = key;
      const safeHref = String(href).replace(/[\\"]/g, "\\$&");
      const safeLayer = String(layer).replace(/[^a-zA-Z0-9_.-]/g, "") || "system";
      el.textContent = `@import url("${safeHref}") layer(${safeLayer});`;
      const checkImportReady = () => {
        if (settled) return;
        try {
          const count = el.sheet?.cssRules?.[0]?.styleSheet?.cssRules?.length;
          if (count >= (key === "sector" ? 1 : 0)) done(true);
        } catch { /* ignore pending @import */ }
      };
      el.addEventListener("load", () => {
        if (key !== "sector") return done(true);
        // A style element can finish loading even when its @import failed.
        checkImportReady();
        if (!settled) done(false);
      }, { once: true });
      el.addEventListener("error", () => done(false), { once: true });
      _nodes.set(key, el);
      insertRelativeToCore(el, core.node, preCore, key);
      if (settled) return;
      queueMicrotask(checkImportReady);
      // В Chromium/Electron <style>@import ... layer(...)</style> может не стрельнуть load из кеша — опрашиваем sheet раз в 25 мс вместо ожидания 2500 мс.
      pollTimer = setInterval(checkImportReady, 25);
      pollTimer?.unref?.();
      return;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.whLazyCss = key;
    link.addEventListener("load", () => done(true), { once: true });
    link.addEventListener("error", () => done(false), { once: true });
    const checkLinkReady = () => {
      if (!settled && link.sheet) done(true);
    };
    _nodes.set(key, link);
    insertRelativeToCore(link, core.node, preCore, key);
    if (settled) return;
    queueMicrotask(checkLinkReady);
    pollTimer = setInterval(checkLinkReady, 25);
    pollTimer?.unref?.();
  });

  if (_nodes.has(key)) _loaded.set(key, p);
  return p;
}

/** В режиме разработки все стили уже входят в основной файл. */
export async function ensureRequiredStyle(bundleName) {
  if (!isLazyCssActive()) return;
  if (await ensureStyle(bundleName)) return;
  if (await ensureStyle(bundleName)) return;
  throw new Error(`Не удалось загрузить стили ${bundleName}. Повторите открытие.`);
}

/** Включить или временно отключить уже загруженный ленивый CSS-бандл (например, неактивную тему). */
export function setStyleEnabled(bundleName, enabled) {
  if (!bundleName || typeof document === "undefined") return;
  const key = String(bundleName);
  const el = _nodes.get(key) || document.head?.querySelector?.(`[data-wh-lazy-css="${key}"]`);
  if (!el) return;
  _nodes.set(key, el);
  try {
    if ("disabled" in el) el.disabled = !enabled;
    if (el.sheet && "disabled" in el.sheet) el.sheet.disabled = !enabled;
  } catch { /* ignore */ }
}

/** Предзагрузка нескольких CSS-бандлов параллельно (fire-and-forget или await). */
export function ensureStyles(bundleNames = []) {
  if (!Array.isArray(bundleNames) || !bundleNames.length) return Promise.resolve([]);
  return Promise.all(bundleNames.map(ensureStyle));
}

/** Ленивая подгрузка CSS для редкой вкладки листа персонажа (мгновенный no-op для базовых вкладок). */
export function ensureActorTabStyle(tab) {
  const bundle = ACTOR_TAB_CSS_BUNDLE[tab];
  return bundle ? ensureStyle(bundle) : Promise.resolve(false);
}
