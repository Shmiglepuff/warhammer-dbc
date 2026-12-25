// module/apps/settings/app.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Окно «Настройки Warhammer DBC» (ApplicationV2) + интеграция в сайдбар и
//  стандартный SettingsConfig Foundry VTT v13/v14.
// ═══════════════════════════════════════════════════════════════════════════

import {
  SETTINGS_NS,
  SETTINGS_SECTIONS,
  SETTING_ITEMS,
  SETTING_MAP,
  coerceSettingValue,
  filterSettings,
  computeSettingsStats
} from "./schema.mjs";
import { renderSettingsHubHTML } from "./render.mjs";
import { THEMES, ACCENTS, NECRON_VARIANTS, registerThemeMenuOpener } from "../../ui/themes.mjs";
import { setScreenMode } from "../../ui/cogitator-terminal.mjs";
import { loadSeederStatuses } from "./actions-world.mjs";
import { wireSettingsListeners } from "./wire.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";

const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};
const VALID_SECTIONS = new Set(SETTINGS_SECTIONS.map(s => s.id));

function readAllValues() {
  const out = {};
  for (const item of SETTING_ITEMS) {
    let raw = item.default;
    try {
      if (game.settings?.settings?.has?.(`${SETTINGS_NS}.${item.key}`)) {
        raw = game.settings.get(SETTINGS_NS, item.key);
      }
    } catch { /* fallback to default */ }
    out[item.key] = coerceSettingValue(item, raw);
  }
  return out;
}

function nowTimeStr() {
  try {
    return new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

export class WarhammerSettingsApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-settings-hub",
    classes: ["warhammer-dbc", "wh-settings-hub"],
    window: {
      title: "Настройки Warhammer DBC",
      icon: "fa-solid fa-sliders",
      resizable: true
    },
    position: {
      width: 960,
      height: 680
    }
  };

  constructor(options = {}) {
    super(options);
    this._activeSection = VALID_SECTIONS.has(options.tab) ? options.tab : "appearance";
    this._searchQuery = "";
    this._onlyModified = false;
    this._seeders = [];
    this._seedersLoaded = false;
    this._seedBusy = false;
    this._lastSavedText = "";
    this._muteMemory = new Map();
    this._initialReloadSnap = null;
    this._keyHandler = null;
  }

  setSection(tab) {
    if (VALID_SECTIONS.has(tab)) {
      this._activeSection = tab;
      this._searchQuery = "";
      this._onlyModified = false;
    }
  }

  _ensureReloadSnapshot(values) {
    if (this._initialReloadSnap) return;
    this._initialReloadSnap = {};
    for (const item of SETTING_ITEMS) {
      if (item.requiresReload) this._initialReloadSnap[item.key] = values[item.key];
    }
  }

  _needsReload(values) {
    if (!this._initialReloadSnap) return false;
    return Object.entries(this._initialReloadSnap).some(([k, orig]) => values[k] !== orig);
  }

  async _ensureSeeders() {
    if (!game.user?.isGM || this._seedersLoaded) return;
    try {
      const res = await loadSeederStatuses();
      if (res.ok) {
        this._seeders = res.list;
        this._seedersLoaded = true;
      }
    } catch (err) {
      console.warn("warhammer-dbc | Не удалось прочитать статус сидеров:", err);
    }
  }

  async _writeSetting(key, rawValue, { silentToast = false } = {}) {
    const item = SETTING_MAP[key];
    if (!item) return false;
    if (item.scope === "world" && !game.user?.isGM) {
      ui.notifications?.warn("Изменять мировые настройки может только ГМ.");
      return false;
    }
    const value = coerceSettingValue(item, rawValue);
    try {
      if (key === "uiScreenMode") {
        await setScreenMode(value);
      } else {
        await game.settings.set(SETTINGS_NS, key, value);
      }
      if (!silentToast) {
        this._lastSavedText = `Сохранено: ${item.label} (${nowTimeStr()})`;
      }
      return true;
    } catch (err) {
      console.error(`warhammer-dbc | Ошибка сохранения настройки ${key}:`, err);
      ui.notifications?.error(`Не удалось сохранить «${item.label}».`);
      return false;
    }
  }

  async _renderHTML() {
    await ensureStyle("settings");
    if (this._activeSection === "world" && game.user?.isGM && !this._seedersLoaded) {
      await this._ensureSeeders();
    }
    const values = readAllValues();
    this._ensureReloadSnapshot(values);
    const stats = computeSettingsStats(values);
    const isGM = Boolean(game.user?.isGM);
    const isFiltering = Boolean(this._searchQuery.trim() || this._onlyModified);
    const filteredItems = isFiltering
      ? filterSettings(values, { query: this._searchQuery, onlyModified: this._onlyModified, isGM })
      : [];

    return renderSettingsHubHTML({
      activeSection: this._activeSection,
      values,
      stats,
      searchQuery: this._searchQuery,
      onlyModified: this._onlyModified,
      filteredItems,
      isGM,
      themes: THEMES,
      accents: ACCENTS,
      necronVariants: NECRON_VARIANTS,
      seeders: this._seeders,
      seedBusy: this._seedBusy,
      needsReload: this._needsReload(values),
      lastSavedText: this._lastSavedText,
      systemVersion: game.system?.version || "0.1.0"
    });
  }

  _replaceHTML(html, content) {
    const prevStage = content.querySelector(".whs-stage");
    const prevScroll = prevStage ? prevStage.scrollTop : 0;
    const activeEl = document.activeElement;
    const wasSearch = activeEl instanceof HTMLInputElement && activeEl.classList.contains("whs-search");
    const selStart = wasSearch ? activeEl.selectionStart : null;
    const selEnd = wasSearch ? activeEl.selectionEnd : null;

    content.innerHTML = html;

    const nextStage = content.querySelector(".whs-stage");
    if (nextStage && prevScroll > 0) nextStage.scrollTop = prevScroll;

    if (wasSearch) {
      const nextSearch = content.querySelector(".whs-search");
      if (nextSearch instanceof HTMLInputElement) {
        nextSearch.focus({ preventScroll: true });
        if (selStart != null && selEnd != null) {
          try { nextSearch.setSelectionRange(selStart, selEnd); } catch { /* ignore */ }
        }
      }
    }
  }

  _onRender() {
    const el = this.element;
    if (!el) return;
    wireSettingsListeners(this, el, { readAllValues, nowTimeStr });
  }

  _onClose(options) {
    if (this._keyHandler && this._keyEl) {
      this._keyEl.removeEventListener("keydown", this._keyHandler);
    }
    this._keyHandler = null;
    this._keyEl = null;
    this._muteMemory?.clear?.();
    if (super._onClose) super._onClose(options);
  }
}

/** Открыть единое окно настроек Warhammer DBC (с опциональной вкладкой). */
export function openSystemSettings({ tab } = {}) {
  const existing = foundry.applications.instances.get("wh-settings-hub");
  if (existing instanceof WarhammerSettingsApp) {
    if (tab) existing.setSection(tab);
    existing.render({ force: true });
    existing.bringToFront?.();
    return existing;
  }
  const app = new WarhammerSettingsApp({ tab });
  app.render({ force: true });
  return app;
}

registerThemeMenuOpener(openSystemSettings);

/** Кнопка-лаунчер в правом сайдбаре Foundry (#settings). */
function mountSettingsSidebarButton(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root || root.querySelector(".whs-sidebar-launch")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "whs-sidebar-launch";
  btn.innerHTML = `<span class="whs-sl-sigil" aria-hidden="true"></span>
    <span class="whs-sl-text">
      <strong>Настройки Warhammer DBC</strong>
      <small>Облик · Звук · Бой · Правила · Архив</small>
    </span>
    <i class="fa-solid fa-chevron-right whs-sl-arr" aria-hidden="true"></i>`;
  btn.addEventListener("click", ev => {
    ev.preventDefault();
    openSystemSettings();
  });

  const anchor = root.querySelector("section.settings, #settings-game, .settings-sidebar .settings");
  if (anchor) {
    const firstBtn = anchor.querySelector("button");
    if (firstBtn) firstBtn.before(btn);
    else anchor.prepend(btn);
  } else {
    root.prepend(btn);
  }
}

const SETTINGS_CONFIG_PANE_SELECTOR = [
  'section.tab[data-tab="system"]',
  'section.category[data-category="system"]',
  'section.tab[data-category="warhammer-dbc"]',
  'section.category[data-category-id="warhammer-dbc"]',
  '.categories .tab[data-tab="system"]',
  '.categories .category[data-category-id="warhammer-dbc"]'
].join(", ");

/** Баннер быстрого перехода внутри стандартного SettingsConfig на вкладке системы. */
function mountSettingsConfigBanner(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;
  root.querySelectorAll("nav .whs-config-banner, a .whs-config-banner, button .whs-config-banner").forEach(el => el.remove());
  const sysTab = root.querySelector(SETTINGS_CONFIG_PANE_SELECTOR);
  if (!sysTab || sysTab.matches("a, button, nav") || sysTab.closest("nav") || sysTab.querySelector(".whs-config-banner")) return;

  const banner = document.createElement("div");
  banner.className = "whs-config-banner";
  banner.innerHTML = `<div class="whs-cb-copy">
      <strong>Обновлённый пульт настроек Warhammer DBC</strong>
      <span>Удобные разделы, живой поиск, микшер звука, пресеты «Жабьей Книги» и мгновенное сохранение без прокрутки.</span>
    </div>
    <button type="button" class="whs-cb-btn">
      <i class="fa-solid fa-sliders" aria-hidden="true"></i> Открыть пульт
    </button>`;
  banner.querySelector(".whs-cb-btn")?.addEventListener("click", ev => {
    ev.preventDefault();
    openSystemSettings();
  });
  sysTab.prepend(banner);
}

/** Тонкий класс-прокси для `game.settings.registerMenu`. */
class SystemSettingsMenuLauncher extends WarhammerSettingsApp {}

let _registered = false;
const _settingsHookIds = [];

/** Зарегистрировать меню настроек и хуки сайдбара Foundry. */
export function registerSystemSettingsUI() {
  if (_registered || globalThis.__whSettingsUiRegistered) return;
  _registered = true;
  globalThis.__whSettingsUiRegistered = true;
  registerThemeMenuOpener(openSystemSettings);

  globalThis.Hooks?.once?.("init", () => {
    try {
      game.settings.registerMenu(SETTINGS_NS, "systemSettingsHub", {
        name: "Пульт настроек Warhammer DBC",
        label: "Открыть пульт",
        hint: "Единое удобное окно: темы, экран, микшер звука, производительность, бой, Жабья Книга и библиотеки.",
        icon: "fa-solid fa-sliders",
        type: SystemSettingsMenuLauncher,
        restricted: false
      });
    } catch (err) {
      console.warn("warhammer-dbc | registerMenu systemSettingsHub:", err);
    }
  });

  if (globalThis.Hooks?.on) {
    _settingsHookIds.push(["renderSettings", Hooks.on("renderSettings", (_app, element) => mountSettingsSidebarButton(element))]);
    _settingsHookIds.push(["renderSettingsConfig", Hooks.on("renderSettingsConfig", (_app, element) => mountSettingsConfigBanner(element))]);
  }

  globalThis.Hooks?.once?.("ready", () => {
    game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
      openSettings: openSystemSettings,
      openSystemSettings
    });
    const existingSidebar = document.getElementById("settings");
    if (existingSidebar) mountSettingsSidebarButton(existingSidebar);
  });
}
