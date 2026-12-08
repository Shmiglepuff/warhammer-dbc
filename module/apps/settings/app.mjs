// module/apps/settings/app.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Окно «Настройки Warhammer DBC» (ApplicationV2) + интеграция в сайдбар и
//  стандартный SettingsConfig Foundry VTT v13/v14.
// ═══════════════════════════════════════════════════════════════════════════

import {
  SETTINGS_NS,
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  SETTING_ITEMS,
  SETTING_MAP,
  coerceSettingValue,
  filterSettings,
  computeSettingsStats
} from "./schema.mjs";
import { renderSettingsHubHTML } from "./render.mjs";
import { THEMES, ACCENTS, currentTheme, registerThemeMenuOpener } from "../../ui/themes.mjs";
import { playSfx } from "../../ui/sfx.mjs";
import { playCue } from "../../ui/cogitator-audio.mjs";
import { setScreenMode } from "../../ui/cogitator-terminal.mjs";

const { ApplicationV2 } = foundry.applications.api;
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
      const mod = await import("../../seed/runner.mjs");
      if (typeof mod.getSeederStatuses === "function") {
        this._seeders = await mod.getSeederStatuses();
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

    // ── Глобальный шорткат `/` и `Ctrl+K` внутри окна → фокус в поиск ──
    if (!this._keyHandler || this._keyEl !== el) {
      if (this._keyHandler && this._keyEl) {
        this._keyEl.removeEventListener("keydown", this._keyHandler);
      }
      this._keyEl = el;
      this._keyHandler = (ev) => {
        if (!this.element) return;
        const target = ev.target;
        const inInput = target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable]");
        if ((ev.key === "/" && !inInput) || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k")) {
          ev.preventDefault();
          const inp = this.element.querySelector(".whs-search");
          inp?.focus();
          inp?.select();
        } else if (ev.key === "Escape" && inInput && target.classList.contains("whs-search") && this._searchQuery) {
          ev.preventDefault();
          ev.stopPropagation();
          this._searchQuery = "";
          this.render();
        }
      };
      el.addEventListener("keydown", this._keyHandler);
    }

    // ── Навигация по разделам ──
    el.querySelectorAll("[data-section]").forEach(btn => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.section;
        if (!VALID_SECTIONS.has(next)) return;
        this._activeSection = next;
        this._searchQuery = "";
        this._onlyModified = false;
        const stage = el.querySelector(".whs-stage");
        if (stage) stage.scrollTop = 0;
        this.render();
      });
    });

    el.querySelectorAll("[data-jump-section]").forEach(btn => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.jumpSection;
        if (!VALID_SECTIONS.has(next)) return;
        this._activeSection = next;
        this._searchQuery = "";
        this._onlyModified = false;
        this.render();
      });
    });

    // ── Поиск ──
    const searchInput = el.querySelector(".whs-search");
    searchInput?.addEventListener("input", () => {
      this._searchQuery = searchInput.value;
      this.render();
    });
    el.querySelector('[data-act="clear-search"]')?.addEventListener("click", () => {
      this._searchQuery = "";
      this.render();
      this.element?.querySelector(".whs-search")?.focus();
    });
    el.querySelector('[data-act="clear-filter"]')?.addEventListener("click", () => {
      this._searchQuery = "";
      this._onlyModified = false;
      this.render();
    });
    el.querySelector('[data-act="toggle-modified"]')?.addEventListener("click", () => {
      this._onlyModified = !this._onlyModified;
      this.render();
    });

    // ── Переключатели (role="switch") ──
    el.querySelectorAll("[data-setting-toggle]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.settingToggle;
        const next = btn.getAttribute("aria-checked") !== "true";
        if (await this._writeSetting(key, next)) this.render();
      });
    });

    // ── Сегментированные кнопки и карточки тем/экрана ──
    el.querySelectorAll("[data-setting-choice]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.settingChoice;
        const val = btn.dataset.value;
        if (await this._writeSetting(key, val)) {
          if (key === "uiTheme") playSfx(`pause-${val}`);
          this.render();
        }
      });
    });

    // ── Акцент Скверны (с автопереключением на тему Скверна) ──
    el.querySelectorAll('[data-act="pick-accent"]').forEach(btn => {
      btn.addEventListener("click", async () => {
        const acc = btn.dataset.value;
        await this._writeSetting("uiAccent", acc, { silentToast: true });
        if (currentTheme() !== "chaos") {
          await this._writeSetting("uiTheme", "chaos", { silentToast: true });
        }
        this._lastSavedText = `Сохранено: Акцент Скверны (${nowTimeStr()})`;
        this.render();
      });
    });

    // ── Слайдеры громкости (без ререндера на drag, сохранение на change) ──
    el.querySelectorAll("[data-setting-range]").forEach(range => {
      const key = range.dataset.settingRange;
      const item = SETTING_MAP[key];
      const wrap = range.closest(".whs-range-wrap");
      const out = el.querySelector(`[data-range-out="${CSS.escape(key)}"]`);
      range.addEventListener("input", () => {
        const v = Number(range.value);
        if (item && wrap) {
          const pct = Math.max(0, Math.min(100, ((v - item.min) / Math.max(1, item.max - item.min)) * 100));
          wrap.style.setProperty("--whs-pct", `${pct}%`);
        }
        if (out) out.textContent = `${v}${item?.unit || ""}`;
      });
      range.addEventListener("change", async () => {
        const v = Number(range.value);
        if (v > 0) this._muteMemory.set(key, v);
        if (await this._writeSetting(key, v)) this.render();
      });
    });

    // ── Мьют / анмьют конкретной шины громкости ──
    el.querySelectorAll('[data-act="toggle-mute"]').forEach(btn => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.key;
        const item = SETTING_MAP[key];
        if (!item) return;
        const cur = Number(readAllValues()[key] ?? item.default);
        let target = 0;
        if (cur > 0) {
          this._muteMemory.set(key, cur);
          target = 0;
        } else {
          target = this._muteMemory.get(key) || (item.default > 0 ? item.default : 50);
        }
        if (await this._writeSetting(key, target)) this.render();
      });
    });

    // ── Прослушивание звуков темы и шин когитатора ──
    el.querySelectorAll("[data-sfx-theme]").forEach(btn => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.sfxTheme;
        playSfx(`${kind}-${currentTheme()}`, 1);
      });
    });
    el.querySelectorAll("[data-sfx-cue]").forEach(btn => {
      btn.addEventListener("click", () => {
        playCue(btn.dataset.sfxCue, { volumeScale: 1 });
      });
    });

    // ── Быстрые пресеты ──
    el.querySelectorAll("[data-preset-group]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const group = btn.dataset.presetGroup;
        const id = btn.dataset.presetId;
        const preset = (SETTINGS_PRESETS[group] || []).find(p => p.id === id);
        if (!preset) return;
        for (const [k, v] of Object.entries(preset.values)) {
          await this._writeSetting(k, v, { silentToast: true });
        }
        this._lastSavedText = `Применён профиль «${preset.label}» (${nowTimeStr()})`;
        playCue("step-confirm");
        this.render();
      });
    });

    // ── Сброс одной настройки ──
    el.querySelectorAll('[data-act="reset-one"]').forEach(btn => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.key;
        const item = SETTING_MAP[key];
        if (!item) return;
        if (await this._writeSetting(key, item.default)) this.render();
      });
    });

    // ── Сброс личных настроек / текущего раздела ──
    el.querySelector('[data-act="reset-client"]')?.addEventListener("click", async () => {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Сбросить личные настройки?" },
        content: "<p>Тема, режим экрана, размер текста, громкость и настройки интерфейса на этом компьютере вернутся к значениям по умолчанию.</p>"
      });
      if (!ok) return;
      for (const item of SETTING_ITEMS.filter(i => i.scope === "client")) {
        await this._writeSetting(item.key, item.default, { silentToast: true });
      }
      this._lastSavedText = `Личные настройки сброшены (${nowTimeStr()})`;
      if (this.rendered) this.render();
    });

    el.querySelector('[data-act="reset-section"]')?.addEventListener("click", async () => {
      const sec = SETTINGS_SECTIONS.find(s => s.id === this._activeSection);
      if (!sec) return;
      const items = SETTING_ITEMS.filter(i => i.section === sec.id && (i.scope === "client" || game.user?.isGM));
      if (!items.length) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: `Сбросить «${sec.label}»?` },
        content: `<p>Все параметры раздела <b>${sec.label}</b> (${items.length} шт.) вернутся к значениям по умолчанию.</p>`
      });
      if (!ok) return;
      for (const item of items) {
        await this._writeSetting(item.key, item.default, { silentToast: true });
      }
      this._lastSavedText = `Раздел «${sec.label}» сброшен (${nowTimeStr()})`;
      if (this.rendered) this.render();
    });

    // ── Библиотеки компендиумов (только ГМ) ──
    el.querySelector('[data-act="seed-add"]')?.addEventListener("click", async () => {
      if (!game.user?.isGM || this._seedBusy) return;
      this._seedBusy = true;
      this.render();
      try {
        const mod = await import("../../seed/runner.mjs");
        const ran = await mod.runSeeding({ force: true });
        this._seeders = await mod.getSeederStatuses();
        this._lastSavedText = ran ? `Добавлены записи из ${ran} библиотек (${nowTimeStr()})` : "Все библиотеки уже актуальны";
      } catch (err) {
        console.error("warhammer-dbc | Ошибка заполнения библиотек:", err);
        ui.notifications?.error(`Ошибка заполнения библиотек: ${err?.message || err}`);
      } finally {
        this._seedBusy = false;
        if (this.rendered) this.render();
      }
    });

    el.querySelector('[data-act="seed-organize"]')?.addEventListener("click", async () => {
      if (!game.user?.isGM || this._seedBusy) return;
      this._seedBusy = true;
      this.render();
      try {
        const { organizeLibraries } = await import("../../seed/organize.mjs");
        const r = await organizeLibraries();
        if (!r?.moved) ui.notifications?.info("Библиотеки уже разложены по книгам.");
        this._lastSavedText = r?.moved ? `Библиотеки разложены по книгам (${nowTimeStr()})` : "Раскладка по книгам уже актуальна";
      } catch (err) {
        console.error("warhammer-dbc | Ошибка раскладки библиотек:", err);
        ui.notifications?.error(`Ошибка раскладки библиотек: ${err?.message || err}`);
      } finally {
        this._seedBusy = false;
        if (this.rendered) this.render();
      }
    });

    el.querySelector('[data-act="seed-sync"]')?.addEventListener("click", async () => {
      if (!game.user?.isGM || this._seedBusy) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Синхронизировать компендиумы?" },
        content: "<p>Существующие записи компендиумов будут <b>перезаписаны</b> данными встроенных библиотек (статы, тексты, иконки, папки). Ваши ручные правки в этих записях пропадут.</p>"
      });
      if (!ok || this._seedBusy) return;
      this._seedBusy = true;
      if (this.rendered) this.render();
      try {
        const mod = await import("../../seed/runner.mjs");
        await mod.runSeeding({ force: true, sync: true });
        this._seeders = await mod.getSeederStatuses();
        this._lastSavedText = `Компендиумы синхронизированы (${nowTimeStr()})`;
      } catch (err) {
        console.error("warhammer-dbc | Ошибка синхронизации компендиумов:", err);
        ui.notifications?.error(`Ошибка синхронизации компендиумов: ${err?.message || err}`);
      } finally {
        this._seedBusy = false;
        if (this.rendered) this.render();
      }
    });

    el.querySelector('[data-act="sync-world-actors"]')?.addEventListener("click", async () => {
      if (!game.user?.isGM || this._seedBusy) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Обновить готовых персонажей?" },
        content: "<p>Все актёры мира и непривязанные токены на сценах получат актуальные статы и тексты элитных архетипов, предметов, талантов, черт и психосил из библиотек системы.</p><p>Надетое снаряжение, патроны, качество, опыт, раны и пользовательские предметы <b>сохранятся</b>.</p>"
      });
      if (!ok || this._seedBusy) return;
      this._seedBusy = true;
      if (this.rendered) this.render();
      try {
        const { syncWorldActors } = await import("../../seed/world-sync.mjs");
        const rep = await syncWorldActors({ reason: "manual" });
        const touched = (rep?.actorsUpdated || 0) + (rep?.tokensUpdated || 0);
        this._lastSavedText = touched
          ? `Обновлено актёров: ${rep.actorsUpdated}${rep.tokensUpdated ? `, токенов: ${rep.tokensUpdated}` : ""} (${nowTimeStr()})`
          : `Все персонажи уже актуальны (${nowTimeStr()})`;
      } catch (err) {
        console.error("warhammer-dbc | Ошибка обновления актёров мира:", err);
        ui.notifications?.error(`Ошибка обновления актёров: ${err?.message || err}`);
      } finally {
        this._seedBusy = false;
        if (this.rendered) this.render();
      }
    });

    // ── Перезагрузка мира (только при смене bootstrap-модулей) ──
    el.querySelector('[data-act="reload-world"]')?.addEventListener("click", () => {
      foundry.utils.debouncedReload?.() ?? window.location.reload();
    });

    // ── Стандартное окно настроек Foundry и сторонних модулей ──
    el.querySelector('[data-act="open-foundry-settings"]')?.addEventListener("click", () => {
      game.settings?.sheet?.render?.({ force: true }) ?? game.settings?.sheet?.render?.(true);
    });
  }

  _onClose(options) {
    if (this._keyHandler && this._keyEl) {
      this._keyEl.removeEventListener("keydown", this._keyHandler);
    }
    this._keyHandler = null;
    this._keyEl = null;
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

  // Вставляем на самое видное место в секции настроек (поддерживает и v13, и v14).
  const anchor = root.querySelector("section.settings, #settings-game, .settings-sidebar .settings");
  if (anchor) {
    const firstBtn = anchor.querySelector("button");
    if (firstBtn) firstBtn.before(btn);
    else anchor.prepend(btn);
  } else {
    root.prepend(btn);
  }
}

/** Баннер быстрого перехода внутри стандартного SettingsConfig на вкладке системы. */
function mountSettingsConfigBanner(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;
  const sysTab = root.querySelector('[data-tab="system"], section.tab[data-category="warhammer-dbc"], .category[data-category-id="warhammer-dbc"]');
  if (!sysTab || sysTab.querySelector(".whs-config-banner")) return;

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

/** Зарегистрировать меню настроек и хуки сайдбара Foundry. */
export function registerSystemSettingsUI() {
  if (_registered) return;
  _registered = true;
  registerThemeMenuOpener(openSystemSettings);

  Hooks.once("init", () => {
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

  Hooks.on("renderSettings", (_app, element) => mountSettingsSidebarButton(element));
  Hooks.on("renderSettingsConfig", (_app, element) => mountSettingsConfigBanner(element));

  Hooks.once("ready", () => {
    game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
      openSettings: openSystemSettings,
      openSystemSettings
    });
    // Если сайдбар уже успел отрендериться до подписки — монтируем кнопку сразу.
    const existingSidebar = document.getElementById("settings");
    if (existingSidebar) mountSettingsSidebarButton(existingSidebar);
  });
}
