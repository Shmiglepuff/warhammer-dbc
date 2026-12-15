// module/ui/directory-icons.mjs
// Подмена стоковых зелёных SVG-заглушек на живописные 40k-иконки (.webp)
// в окнах компендиумов (библиотеках) и во вкладке «Предметы» сайдбара (Foundry v13 и v14).
// Пользовательский арт вне assets/item-icons/*.svg и icons/svg/*.svg никогда не затрагивается.

import { isStockSystemIcon, resolveSheetItemIcon } from "../helpers/hud-icons.mjs";

const SKINNED_ITEM_TYPES = new Set([
  "weapon", "armor", "forcefield", "psychicPower", "techPower", "navigatorPower",
  "gear", "tool", "drug", "disease", "implant", "cybernetic", "mechadendrite",
  "ammo", "weaponMod", "armorMod", "vehicleGear", "vehicleTrait",
  "component", "smallCraft", "torpedo", "talent", "trait", "ability",
  "mutation", "mentalDisorder", "celestialBody"
]);

function buildFolderPathMap(collection) {
  const map = new Map();
  const folders = collection?.folders;
  if (!folders) return map;
  const byId = new Map();
  for (const f of folders) {
    if (f?.id || f?._id) byId.set(f.id || f._id, f);
  }
  const resolvePath = (id, depth = 0) => {
    if (!id || depth > 8) return "";
    if (map.has(id)) return map.get(id);
    const f = byId.get(id);
    if (!f) return "";
    const parentId = typeof f.folder === "string" ? f.folder : (f.folder?.id || f.folder?._id || "");
    const parentPath = parentId ? resolvePath(parentId, depth + 1) : "";
    const full = parentPath ? `${parentPath} · ${f.name || ""}` : String(f.name || "");
    map.set(id, full);
    return full;
  };
  for (const id of byId.keys()) resolvePath(id);
  return map;
}

function folderPathFromDom(li, cache = null) {
  const folder = li?.closest?.("li.folder");
  if (!folder) return "";
  if (cache?.has(folder)) return cache.get(folder);
  const names = [];
  let cur = folder;
  let guard = 0;
  while (cur && guard++ < 8) {
    if (cache?.has(cur)) {
      const cached = cache.get(cur);
      if (cached) names.unshift(cached);
      break;
    }
    const hdr = cur.querySelector(":scope > .folder-header h3, :scope > header h3, :scope > .folder-header .folder-name");
    const txt = hdr?.textContent?.trim();
    if (txt) names.unshift(txt);
    cur = cur.parentElement?.closest?.("li.folder");
  }
  const full = names.join(" · ");
  if (cache) cache.set(folder, full);
  return full;
}

/** Пробегает по строкам директории (Compendium / ItemDirectory) и заменяет стоковые SVG на 40k-иконки. */
export function enhanceDirectoryIcons(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;

  const col = app?.collection;
  const docName = col?.documentName || app?.options?.collection?.documentName || (app?.id === "items" ? "Item" : "");
  if (docName && docName !== "Item") return;

  const isCompendium = Boolean(col?.index && typeof col.index.get === "function");
  const folderMap = isCompendium ? buildFolderPathMap(col) : null;
  const packTitle = String(col?.metadata?.label || col?.title || "");
  const domFolderCache = new Map();

  const rows = root.querySelectorAll("li.directory-item[data-entry-id], li.directory-item[data-document-id]");
  if (!rows.length) return;

  for (const li of rows) {
    const img = li.querySelector("img.thumbnail, img");
    if (!img) continue;
    const curSrc = img.getAttribute("data-src") || img.getAttribute("src") || "";
    if (li.dataset.whDirDone === curSrc && curSrc) continue;
    if (curSrc && !isStockSystemIcon(curSrc)) {
      li.dataset.whDirDone = curSrc;
      continue;
    }

    const id = li.dataset.entryId || li.dataset.documentId || "";
    if (!id) continue;

    let entry = null;
    let folderHint = "";
    if (isCompendium) {
      entry = col.index.get(id) || null;
      const fId = typeof entry?.folder === "string" ? entry.folder : (entry?.folder?.id || "");
      folderHint = (fId && folderMap?.get(fId)) || folderPathFromDom(li, domFolderCache) || packTitle;
    } else {
      entry = globalThis.game?.items?.get?.(id) || null;
      folderHint = folderPathFromDom(li, domFolderCache);
    }
    if (!entry) continue;
    if (!SKINNED_ITEM_TYPES.has(entry.type)) continue;

    const resolved = resolveSheetItemIcon(entry, { folderHint });
    if (!resolved || resolved === curSrc) {
      if (curSrc) li.dataset.whDirDone = curSrc;
      continue;
    }

    if (!img.hasAttribute("loading")) img.setAttribute("loading", "lazy");
    if (!img.hasAttribute("decoding")) img.setAttribute("decoding", "async");
    if (img.hasAttribute("data-src")) img.setAttribute("data-src", resolved);
    img.setAttribute("src", resolved);
    img.classList.add("wh-dir-art");
    li.dataset.whDirDone = resolved;
  }
}

let _installed = false;
const _rootObservers = new WeakMap();
const _appObservers = new Map();

function disconnectObserverForRoot(root) {
  const entry = root ? _rootObservers.get(root) : null;
  if (!entry) return;
  if (entry.raf) { cancelAnimationFrame(entry.raf); entry.raf = 0; }
  entry.obs.disconnect();
  _rootObservers.delete(root);
  if (root.dataset) delete root.dataset.whDirObs;
}

function disconnectObserverForApp(app) {
  const entry = app ? _appObservers.get(app) : null;
  if (!entry) return;
  _appObservers.delete(app);
  disconnectObserverForRoot(entry.root);
}

/** Идемпотентная регистрация хуков иконок для всех компендиумов и вкладки Предметов (v13 & v14). */
export function initDirectoryIcons() {
  if (_installed || typeof globalThis.Hooks?.on !== "function") return;
  _installed = true;

  const onRender = (app, html) => {
    try {
      const col = app?.collection;
      const docName = col?.documentName || app?.options?.collection?.documentName || (app?.id === "items" ? "Item" : "");
      if (docName && docName !== "Item") return;
      enhanceDirectoryIcons(app, html);
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (root && !_rootObservers.has(root) && typeof MutationObserver === "function") {
        // Если у того же app ранее был другой root DOM — отключаем старый observer.
        if (app && _appObservers.has(app)) disconnectObserverForApp(app);
        root.dataset.whDirObs = "1";
        const state = { root, obs: null, raf: 0 };
        const obs = new MutationObserver(() => {
          if (!root.isConnected) {
            disconnectObserverForRoot(root);
            if (app && _appObservers.get(app) === state) _appObservers.delete(app);
            return;
          }
          if (state.raf) return;
          state.raf = requestAnimationFrame(() => {
            state.raf = 0;
            if (!root.isConnected) {
              disconnectObserverForRoot(root);
              if (app && _appObservers.get(app) === state) _appObservers.delete(app);
              return;
            }
            try { enhanceDirectoryIcons(app, root); } catch { /* ignore */ }
          });
        });
        state.obs = obs;
        _rootObservers.set(root, state);
        if (app) _appObservers.set(app, state);
        obs.observe(root, { childList: true, subtree: true });
      }
    } catch (err) {
      console.warn("warhammer-dbc | directory-icons:", err);
    }
  };

  const onClose = (app) => disconnectObserverForApp(app);

  Hooks.on("renderCompendium", onRender);
  Hooks.on("renderItemDirectory", onRender);
  Hooks.on("renderItemTab", onRender);
  Hooks.on("renderDocumentDirectory", (app, html) => {
    const docName = app?.collection?.documentName || app?.documentName || "";
    if (docName === "Item") onRender(app, html);
  });
  Hooks.on("closeCompendium", onClose);
  Hooks.on("closeItemDirectory", onClose);
  Hooks.on("closeDocumentDirectory", onClose);
  Hooks.on("closeApplicationV2", onClose);
}
