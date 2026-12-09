// module/sheets/v2/legacy-tabs.mjs
// Контроллер вкладок V1 (nav[data-tab] + .tab[data-tab]) для листов ApplicationV2:
// сохраняет активную вкладку при перерисовке и запускает ленивую достройку вкладок.

import { syncTerminalCasing } from "../../ui/cogitator-terminal.mjs";

/** Инициализирует все группы вкладок из `defaultOptions.tabs` внутри `root`. */
export function activateLegacyTabs(sheet, root) {
  for (const cfg of (sheet.constructor.defaultOptions.tabs || [])) {
    const nav = root.querySelector(cfg.navSelector);
    const content = cfg.contentSelector ? root.querySelector(cfg.contentSelector) : root;
    if (!nav || !content) continue;
    const group = nav.dataset.group || cfg.group || "primary";
    const items = [...nav.querySelectorAll("[data-tab]")];
    const getPanes = () => [...content.querySelectorAll(".tab[data-tab]")]
      .filter(p => !p.dataset.group || p.dataset.group === group)
      .filter(p => p.closest(cfg.contentSelector || "*") === content || !cfg.contentSelector);
    const names = new Set(items.map(i => i.dataset.tab));
    let active = sheet._legacyTabs[group];
    if (!active || !names.has(active)) active = names.has(cfg.initial) ? cfg.initial : items[0]?.dataset.tab;

    const apply = (tab, { fromRender = false } = {}) => {
      const prev = sheet._legacyTabs[group];
      const sameTabRender = fromRender && prev === tab;
      sheet._legacyTabs[group] = tab;
      if (group === "primary" && prev && prev !== tab) sheet._whWarm = [tab, prev];
      const panes = getPanes();
      for (const i of items) i.classList.toggle("active", i.dataset.tab === tab);
      for (const p of panes) {
        const isAct = p.dataset.tab === tab;
        if (isAct && sameTabRender) p.dataset.noEnter = "1";
        else delete p.dataset.noEnter;
        p.classList.toggle("active", isAct);
      }
      const lazyPane = panes.find(p => p.dataset.tab === tab && p.dataset.lazy);
      if (lazyPane) {
        // Точечная достройка одной вкладки на месте без перерисовки всего окна.
        if (typeof sheet._hydrateLazyTab === "function") sheet._hydrateLazyTab(lazyPane, tab);
        else sheet.render({ force: true });
      }
      if (tab) {
        sheet.element.setAttribute(`data-tab-${String(group).toLowerCase().replace(/[^a-z0-9-]/g, "")}`, tab);
      }
      if (group === "primary") {
        syncTerminalCasing(sheet.element, {
          actor: sheet.document || null,
          activeTab: tab || "",
          onXpClick: () => sheet.activateLegacyTab("advance")
        });
      }
      sheet._onLegacyTabChange?.(tab, group);
    };

    apply(active, { fromRender: true });
    for (const i of items) i.addEventListener("click", ev => {
      ev.preventDefault();
      if (i.dataset.tab !== sheet._legacyTabs[group]) apply(i.dataset.tab);
    });
  }
}

/** Программное переключение вкладки (аналог V1 `this._tabs[0].activate`). */
export function activateLegacyTab(sheet, tab, group = "primary") {
  const root = sheet.element;
  const safeTab = String(tab ?? "").replace(/"/g, '\\"');
  let el = null;
  if (root && group) {
    const safeGroup = String(group).replace(/"/g, '\\"');
    el = root.querySelector(`nav[data-group="${safeGroup}"] [data-tab="${safeTab}"], nav [data-group="${safeGroup}"][data-tab="${safeTab}"]`);
    if (!el && group === "primary") {
      el = root.querySelector(`nav:not([data-group]) [data-tab="${safeTab}"]:not([data-group])`);
    }
  } else if (root) {
    el = root.querySelector(`nav [data-tab="${safeTab}"]`);
  }
  if (el) el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  else sheet._legacyTabs[group] = tab; // окно ещё не отрисовано — вкладка при рендере
}
