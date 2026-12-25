// module/apps/settings/boot.mjs
// Лёгкий загрузчик «Настроек Warhammer DBC»: регистрирует кнопку в сайдбаре, баннер
// в SettingsConfig и пункт registerMenu, а полный модуль ../system-settings.mjs
// (~108 КБ, 12 файлов) подгружает лениво при первом открытии пульта.

import { registerThemeMenuOpener } from "../../ui/themes.mjs";

const SETTINGS_NS = "warhammer-dbc";
const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};

let _mod = null;
let _loading = null;
let _clMod = null;
let _clLoading = null;
let _registered = false;

async function _loadSettings() {
  if (_mod) return _mod;
  if (!_loading) {
    _loading = import("../system-settings.mjs")
      .then(m => (_mod = m))
      .catch(err => {
        _loading = null;
        throw err;
      });
  }
  return _loading;
}

async function _loadChangelog() {
  if (_clMod) return _clMod;
  if (!_clLoading) {
    _clLoading = import("../changelog.mjs")
      .then(m => (_clMod = m))
      .catch(err => {
        _clLoading = null;
        throw err;
      });
  }
  return _clLoading;
}

export async function openSystemSettings(options = {}) {
  const m = await _loadSettings();
  return m.openSystemSettings(options);
}

export async function openChangelog(options = {}) {
  const m = await _loadChangelog();
  return m.openChangelog(options);
}

function mountSettingsSidebarButton(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;

  let settingsBtn = root.querySelector(".whs-sidebar-launch");
  if (!settingsBtn) {
    settingsBtn = document.createElement("button");
    settingsBtn.type = "button";
    settingsBtn.className = "whs-sidebar-launch";
    settingsBtn.dataset.tooltip = "Единый пульт настроек системы Warhammer DBC";
    settingsBtn.innerHTML = `<span class="whs-sl-sigil" aria-hidden="true"></span>
      <span class="whs-sl-text">
        <strong>Настройки Warhammer DBC</strong>
        <small>Облик · Звук · Бой · Правила · Архив</small>
      </span>
      <i class="fa-solid fa-chevron-right whs-sl-arr" aria-hidden="true"></i>`;
    settingsBtn.addEventListener("click", ev => {
      ev.preventDefault();
      openSystemSettings();
    });

    const anchor = root.querySelector("section.settings, #settings-game, .settings-sidebar .settings");
    if (anchor) {
      const firstBtn = anchor.querySelector("button");
      if (firstBtn) firstBtn.before(settingsBtn);
      else anchor.prepend(settingsBtn);
    } else {
      root.prepend(settingsBtn);
    }
  }

  if (!root.querySelector(".whs-sidebar-changelog")) {
    const ver = String(globalThis.game?.system?.version || "").trim();
    const clBtn = document.createElement("button");
    clBtn.type = "button";
    clBtn.className = "whs-sidebar-launch whs-sidebar-changelog";
    clBtn.dataset.tooltip = "История изменений и заметки крупных релизов Warhammer DBC";
    clBtn.innerHTML = `<span class="whs-sl-ico" aria-hidden="true"><i class="fa-solid fa-scroll"></i></span>
      <span class="whs-sl-text">
        <strong>История изменений${ver ? ` · v${ver}` : ""}</strong>
        <small>Нововведения · Улучшения · Исправления</small>
      </span>
      <i class="fa-solid fa-chevron-right whs-sl-arr" aria-hidden="true"></i>`;
    clBtn.addEventListener("click", ev => {
      ev.preventDefault();
      openChangelog();
    });
    settingsBtn.after(clBtn);
  }
}

export const SETTINGS_CONFIG_PANE_SELECTOR = [
  'section.tab[data-tab="system"]',
  'section.category[data-category="system"]',
  'section.tab[data-category="warhammer-dbc"]',
  'section.category[data-category-id="warhammer-dbc"]',
  '.categories .tab[data-tab="system"]',
  '.categories .category[data-category-id="warhammer-dbc"]'
].join(", ");

function mountSettingsConfigBanner(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;
  // Защита от попадания баннера в левую навигацию (<a data-tab="system">)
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

/** Тонкий прокси для `game.settings.registerMenu`: открывает лениво загружаемый пульт. */
class LazySystemSettingsLauncher extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "wh-settings-hub-launcher" };
  async render() {
    try {
      return await openSystemSettings();
    } catch (err) {
      console.error("warhammer-dbc | openSystemSettings:", err);
      return this;
    }
  }
}

class LazyChangelogLauncher extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "wh-changelog-menu-launcher" };
  render() {
    openChangelog().catch(err => console.error("warhammer-dbc | openChangelog:", err));
    return this;
  }
}

const _bootHookIds = [];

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
        type: LazySystemSettingsLauncher,
        restricted: false
      });
      game.settings.registerMenu(SETTINGS_NS, "changelogViewer", {
        name: "История изменений Warhammer DBC",
        label: "Открыть журнал релизов",
        hint: "Подробные чейнджлоги крупных и текущих обновлений системы.",
        icon: "fa-solid fa-scroll",
        type: LazyChangelogLauncher,
        restricted: false
      });
    } catch (err) {
      console.warn("warhammer-dbc | registerMenu systemSettingsHub:", err);
    }
  });

  if (globalThis.Hooks?.on) {
    _bootHookIds.push(["renderSettings", Hooks.on("renderSettings", (_app, element) => mountSettingsSidebarButton(element))]);
    _bootHookIds.push(["renderSettingsConfig", Hooks.on("renderSettingsConfig", (_app, element) => mountSettingsConfigBanner(element))]);
  }

  globalThis.Hooks?.once?.("ready", () => {
    game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
      openSettings: openSystemSettings,
      openSystemSettings,
      openChangelog
    });
    const existingSidebar = document.getElementById("settings");
    if (existingSidebar) mountSettingsSidebarButton(existingSidebar);
  });
}
