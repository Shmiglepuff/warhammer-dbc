// module/apps/settings/wire.mjs
// Навешивание DOM-обработчиков, шорткатов поиска, пресетов, аудио и сбросов для WarhammerSettingsApp.

import { SETTINGS_SECTIONS, SETTINGS_PRESETS, SETTING_ITEMS, SETTING_MAP } from "./schema.mjs";
import { currentTheme } from "../../ui/themes.mjs";
import { playSfx } from "../../ui/sfx.mjs";
import { playCue } from "../../ui/cogitator-audio.mjs";
import { wireWorldActions } from "./actions-world.mjs";
import { openHomebrewStudio } from "../homebrew-studio.mjs";
import { openQuickReference } from "../quick-reference.mjs";

const VALID_SECTIONS = new Set(SETTINGS_SECTIONS.map(s => s.id));

export function wireSettingsListeners(app, el, { readAllValues, nowTimeStr }) {
  // ── Глобальный шорткат `/` и `Ctrl+K` внутри окна → фокус в поиск ──
  if (!app._keyHandler || app._keyEl !== el) {
    if (app._keyHandler && app._keyEl) {
      app._keyEl.removeEventListener("keydown", app._keyHandler);
    }
    app._keyEl = el;
    app._keyHandler = (ev) => {
      if (!app.element) return;
      const target = ev.target;
      const inInput = target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable]");
      if ((ev.key === "/" && !inInput) || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k")) {
        ev.preventDefault();
        const inp = app.element.querySelector(".whs-search");
        inp?.focus();
        inp?.select();
      } else if (ev.key === "Escape" && inInput && target.classList.contains("whs-search") && app._searchQuery) {
        ev.preventDefault();
        ev.stopPropagation();
        app._searchQuery = "";
        app.render();
      }
    };
    el.addEventListener("keydown", app._keyHandler);
  }

  // ── Навигация по разделам ──
  el.querySelectorAll("[data-section]").forEach(btn => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.section;
      if (!VALID_SECTIONS.has(next)) return;
      app._activeSection = next;
      app._searchQuery = "";
      app._onlyModified = false;
      const stage = el.querySelector(".whs-stage");
      if (stage) stage.scrollTop = 0;
      app.render();
    });
  });

  el.querySelectorAll("[data-jump-section]").forEach(btn => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.jumpSection;
      if (!VALID_SECTIONS.has(next)) return;
      app._activeSection = next;
      app._searchQuery = "";
      app._onlyModified = false;
      app.render();
    });
  });

  // ── Поиск ──
  const searchInput = el.querySelector(".whs-search");
  searchInput?.addEventListener("input", () => {
    app._searchQuery = searchInput.value;
    app.render();
  });
  el.querySelector('[data-act="clear-search"]')?.addEventListener("click", async () => {
    app._searchQuery = "";
    await app.render();
    app.element?.querySelector(".whs-search")?.focus();
  });
  el.querySelector('[data-act="clear-filter"]')?.addEventListener("click", () => {
    app._searchQuery = "";
    app._onlyModified = false;
    app.render();
  });
  el.querySelector('[data-act="toggle-modified"]')?.addEventListener("click", () => {
    app._onlyModified = !app._onlyModified;
    app.render();
  });

  // ── Переключатели (role="switch") ──
  el.querySelectorAll("[data-setting-toggle]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.settingToggle;
      const next = btn.getAttribute("aria-checked") !== "true";
      if (await app._writeSetting(key, next)) app.render();
    });
  });

  // ── Сегментированные кнопки и карточки тем/экрана ──
  el.querySelectorAll("[data-setting-choice]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.settingChoice;
      const val = btn.dataset.value;
      if (await app._writeSetting(key, val)) {
        if (key === "uiTheme") playSfx(`pause-${val}`);
        app.render();
      }
    });
  });

  // ── Палитра Когитатора (с автопереключением на тему Империум · Когитатор) ──
  el.querySelectorAll('[data-act="pick-cogitator-color"]').forEach(btn => {
    btn.addEventListener("click", async () => {
      const mode = btn.dataset.value;
      await app._writeSetting("uiScreenMode", mode, { silentToast: true });
      if (currentTheme() !== "imperium") {
        await app._writeSetting("uiTheme", "imperium", { silentToast: true });
      }
      app._lastSavedText = `Сохранено: Палитра Когитатора (${nowTimeStr()})`;
      app.render();
    });
  });

  // ── Акцент Скверны (с автопереключением на тему Скверна) ──
  el.querySelectorAll('[data-act="pick-accent"]').forEach(btn => {
    btn.addEventListener("click", async () => {
      const acc = btn.dataset.value;
      await app._writeSetting("uiAccent", acc, { silentToast: true });
      if (currentTheme() !== "chaos") {
        await app._writeSetting("uiTheme", "chaos", { silentToast: true });
      }
      app._lastSavedText = `Сохранено: Акцент Скверны (${nowTimeStr()})`;
      app.render();
    });
  });

  // ── Стиль Гробницы (Монолит / Светлый Сарехан, с автопереключением на Некронтир) ──
  el.querySelectorAll('[data-act="pick-necron-variant"]').forEach(btn => {
    btn.addEventListener("click", async () => {
      const variant = btn.dataset.value;
      await app._writeSetting("uiNecronVariant", variant, { silentToast: true });
      if (currentTheme() !== "necron") {
        await app._writeSetting("uiTheme", "necron", { silentToast: true });
      }
      app._lastSavedText = `Сохранено: Стиль Гробницы (${nowTimeStr()})`;
      app.render();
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
      if (v > 0) app._muteMemory.set(key, v);
      if (await app._writeSetting(key, v)) app.render();
    });
  });

  // ── Мьют / анмьют конкретной шины громкости ──
  el.querySelectorAll('[data-act="toggle-mute"]').forEach(btn => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      const item = SETTING_MAP[key];
      if (!item) return;
      const cur = Number(readAllValues()[key] ?? item.default);
      let target;
      if (cur > 0) {
        app._muteMemory.set(key, cur);
        target = 0;
      } else {
        target = app._muteMemory.get(key) || (item.default > 0 ? item.default : 50);
      }
      if (await app._writeSetting(key, target)) app.render();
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
        await app._writeSetting(k, v, { silentToast: true });
      }
      app._lastSavedText = `Применён профиль «${preset.label}» (${nowTimeStr()})`;
      playCue("step-confirm");
      app.render();
    });
  });

  // ── Сброс одной настройки ──
  el.querySelectorAll('[data-act="reset-one"]').forEach(btn => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      const item = SETTING_MAP[key];
      if (!item) return;
      if (await app._writeSetting(key, item.default)) app.render();
    });
  });

  // ── Сброс личных настроек / текущего раздела ──
  el.querySelector('[data-act="reset-client"]')?.addEventListener("click", async () => {
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: "Сбросить личные настройки?" },
      content: "<p>Тема, режим экрана, размер текста, громкость и настройки интерфейса на этом компьютере вернутся к значениям по умолчанию.</p>"
    });
    if (!ok) return;
    for (const item of SETTING_ITEMS.filter(i => i.scope === "client")) {
      await app._writeSetting(item.key, item.default, { silentToast: true });
    }
    app._lastSavedText = `Личные настройки сброшены (${nowTimeStr()})`;
    if (app.rendered) app.render();
  });

  el.querySelector('[data-act="reset-section"]')?.addEventListener("click", async () => {
    const sec = SETTINGS_SECTIONS.find(s => s.id === app._activeSection);
    if (!sec) return;
    const items = SETTING_ITEMS.filter(i => i.section === sec.id && (i.scope === "client" || game.user?.isGM));
    if (!items.length) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: `Сбросить «${sec.label}»?` },
      content: `<p>Все параметры раздела <b>${sec.label}</b> (${items.length} шт.) вернутся к значениям по умолчанию.</p>`
    });
    if (!ok) return;
    for (const item of items) {
      await app._writeSetting(item.key, item.default, { silentToast: true });
    }
    app._lastSavedText = `Раздел «${sec.label}» сброшен (${nowTimeStr()})`;
    if (app.rendered) app.render();
  });

  // ── Библиотеки компендиумов (только ГМ) ──
  wireWorldActions(app, el, nowTimeStr);

  // ── Перезагрузка мира (только при смене bootstrap-модулей) ──
  el.querySelector('[data-act="reload-world"]')?.addEventListener("click", () => {
    foundry.utils.debouncedReload?.() ?? window.location.reload();
  });

  // ── Студия Хоумрулов и Шпаргалка правил 40k ──
  el.querySelectorAll('[data-act="open-homebrew-studio"]').forEach(btn => {
    btn.addEventListener("click", () => openHomebrewStudio());
  });
  el.querySelectorAll('[data-act="open-quick-reference"]').forEach(btn => {
    btn.addEventListener("click", () => openQuickReference());
  });
  el.querySelectorAll('[data-act="open-world-setup-wizard"]').forEach(btn => {
    btn.addEventListener("click", () => import("../world-setup-wizard.mjs").then(m => m.openWorldSetupWizard?.()));
  });
  el.querySelectorAll('[data-act="open-session-recap"]').forEach(btn => {
    btn.addEventListener("click", () => import("../session-recap.mjs").then(m => m.openSessionRecapDialog?.()));
  });

  // ── Стандартное окно настроек Foundry и сторонних модулей ──
  el.querySelector('[data-act="open-foundry-settings"]')?.addEventListener("click", () => {
    game.settings?.sheet?.render?.({ force: true }) ?? game.settings?.sheet?.render?.(true);
  });
}
