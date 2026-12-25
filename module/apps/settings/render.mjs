// module/apps/settings/render.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Чистая генерация HTML для окна «Настройки Warhammer DBC».
//  Все динамические строки проходят через esc(). Не обращается к DOM/Foundry.
// ═══════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import { SETTINGS_SECTIONS } from "./schema.mjs";
import {
  renderAppearanceSection,
  renderAudioSection,
  renderInterfaceSection,
  renderCombatSection,
  renderRulesSection,
  renderWorldSection,
  renderSearchResults
} from "./render-sections.mjs";

/** Собрать полный HTML окна настроек. */
export function renderSettingsHubHTML({
  activeSection = "appearance",
  values = {},
  stats,
  searchQuery = "",
  onlyModified = false,
  filteredItems = [],
  isGM = true,
  themes = {},
  accents = {},
  necronVariants = {},
  seeders = [],
  seedBusy = false,
  needsReload = false,
  lastSavedText = "",
  systemVersion = "0.1.0"
}) {
  const isFiltering = Boolean(searchQuery.trim() || onlyModified);
  const section = SETTINGS_SECTIONS.find(s => s.id === activeSection) || SETTINGS_SECTIONS[0];

  const navGroup = (grpId, heading) => {
    const items = SETTINGS_SECTIONS.filter(s => s.group === grpId).map(s => {
      const modCount = stats?.bySection?.[s.id]?.modified || 0;
      const isActive = !isFiltering && s.id === section.id;
      return `<button type="button" class="whs-nav-btn ${isActive ? "is-active" : ""}"
        data-section="${esc(s.id)}" aria-current="${isActive ? "page" : "false"}">
        <i class="${esc(s.icon)}" aria-hidden="true"></i>
        <span class="whs-nav-label">${esc(s.label)}</span>
        ${modCount > 0 ? `<span class="whs-nav-count" title="Изменено параметров: ${modCount}">${modCount}</span>` : ""}
      </button>`;
    }).join("");
    return `<div class="whs-nav-group">
      <div class="whs-nav-heading">${esc(heading)}</div>
      ${items}
    </div>`;
  };

  let stageBody;
  if (isFiltering) {
    stageBody = renderSearchResults(filteredItems, values, { isGM, query: searchQuery, onlyModified });
  } else {
    let bodyContent;
    if (section.id === "appearance") bodyContent = renderAppearanceSection(values, { themes, accents, necronVariants });
    else if (section.id === "audio") bodyContent = renderAudioSection(values);
    else if (section.id === "interface") bodyContent = renderInterfaceSection(values);
    else if (section.id === "combat") bodyContent = renderCombatSection(values, { isGM });
    else if (section.id === "rules") bodyContent = renderRulesSection(values, { isGM });
    else bodyContent = renderWorldSection(values, { isGM, seeders, seedBusy });

    stageBody = `<header class="whs-stage-head">
      <h2>${esc(section.title)}</h2>
      <p>${esc(section.subtitle)}</p>
    </header>
    ${bodyContent}`;
  }

  const totalMod = stats?.totalModified || 0;
  const resetScopeLabel = section.group === "world" && isGM
    ? "Сбросить раздел"
    : "Сбросить личные";
  const resetAction = section.group === "world" && isGM ? "reset-section" : "reset-client";

  return `<div class="whs-shell">
    <aside class="whs-rail" aria-label="Разделы настроек">
      <div class="whs-brand">
        <span class="whs-brand-sigil" aria-hidden="true"></span>
        <div class="whs-brand-txt">
          <strong>Warhammer DBC</strong>
          <span>Пульт системы · v${esc(systemVersion)}</span>
        </div>
      </div>

      <div class="whs-search-wrap">
        <i class="fa-solid fa-magnifying-glass whs-search-ico" aria-hidden="true"></i>
        <input type="search" class="whs-search" value="${esc(searchQuery)}"
          placeholder="Поиск настроек…" aria-label="Поиск по настройкам"/>
        ${searchQuery ? `<button type="button" class="whs-search-clear" data-act="clear-search" aria-label="Очистить поиск"><i class="fa-solid fa-xmark"></i></button>` : `<kbd class="whs-kbd" aria-hidden="true">/</kbd>`}
      </div>

      <nav class="whs-nav">
        ${navGroup("personal", "Личные")}
        ${navGroup("world", isGM ? "Мир (ГМ)" : "Правила мира")}
      </nav>

      <div class="whs-rail-foot">
        <button type="button" class="whs-filter-mod ${onlyModified ? "is-on" : ""}"
          data-act="toggle-modified" aria-pressed="${onlyModified ? "true" : "false"}">
          <i class="fa-solid fa-sliders" aria-hidden="true"></i>
          <span>Изменённые</span>
          <span class="whs-nav-count">${totalMod}</span>
        </button>
        <button type="button" class="whs-foundry-btn" data-act="open-homebrew-studio"
          title="Открыть Студию Хоумрулов мира (архетипы, элиты, таланты, черты, происхождения, предметы)">
          <i class="fa-solid fa-flask" aria-hidden="true"></i>
          <span>Редактор Хоумрулов</span>
        </button>
        <button type="button" class="whs-foundry-btn" data-act="open-quick-reference"
          title="Открыть интерактивную шпаргалку правил 40k с калькулятором модификаторов">
          <i class="fa-solid fa-book-open" aria-hidden="true"></i>
          <span>Шпаргалка правил 40k</span>
        </button>
        <button type="button" class="whs-foundry-btn" data-act="open-foundry-settings"
          title="Открыть стандартное окно настроек Foundry и сторонних модулей">
          <i class="fa-solid fa-cubes" aria-hidden="true"></i>
          <span>Настройки Foundry и модулей</span>
        </button>
      </div>
    </aside>

    <main class="whs-stage" tabindex="-1">
      <div class="whs-stage-inner">${stageBody}</div>
    </main>

    <footer class="whs-footer ${needsReload ? "is-reload" : ""}">
      <div class="whs-status">
        ${needsReload
          ? `<span class="whs-status-dot is-warn"></span>
             <span>Изменены модули запуска — перезагрузите мир, чтобы переподключить хуки.</span>
             <button type="button" class="whs-reload-btn" data-act="reload-world"><i class="fa-solid fa-rotate-right"></i> Перезагрузить сейчас</button>`
          : `<span class="whs-status-dot ${lastSavedText ? "is-saved" : ""}"></span>
             <span class="whs-status-msg">${esc(lastSavedText || "Все изменения сохраняются и применяются автоматически")}</span>`
        }
      </div>
      <div class="whs-footer-actions">
        ${(!isFiltering && (section.group === "personal" || isGM))
          ? `<button type="button" class="whs-ghost-btn" data-act="${esc(resetAction)}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${esc(resetScopeLabel)}</button>`
          : ""}
      </div>
    </footer>
  </div>`;
}
