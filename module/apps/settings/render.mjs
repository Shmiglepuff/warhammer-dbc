// module/apps/settings/render.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Чистая генерация HTML для окна «Настройки Warhammer DBC».
//  Все динамические строки проходят через esc(). Не обращается к DOM/Foundry.
// ═══════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import {
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  SETTING_ITEMS,
  SETTING_MAP,
  SEEDER_LABELS,
  coerceSettingValue,
  isSettingModified,
  isPresetActive
} from "./schema.mjs";

const SCREEN_PREVIEW_META = [
  { key: "phosphor", title: "Зелёный люминофор", desc: "Классический изумрудный CRT", bg: "#06150e", border: "#4dffa6", fg: "#9dffc9" },
  { key: "amber",    title: "Янтарный логис",     desc: "Тёплый монохромный янтарь",  bg: "#171005", border: "#f2b84b", fg: "#ffe19c" },
  { key: "contrast", title: "Высокий контраст",   desc: "Максимум чёткости и линий",   bg: "#050708", border: "#e6f5ee", fg: "#ffffff" }
];

const AUDIO_SOUNDBOARD = [
  { id: "click",          kind: "theme", label: "Клик",     icon: "fa-solid fa-computer-mouse" },
  { id: "tab",            kind: "theme", label: "Вкладка",  icon: "fa-solid fa-folder-open" },
  { id: "open",           kind: "theme", label: "Окно",     icon: "fa-solid fa-window-maximize" },
  { id: "pause",          kind: "theme", label: "Пауза",    icon: "fa-solid fa-circle-pause" },
  { id: "unpause",        kind: "theme", label: "Старт",    icon: "fa-solid fa-circle-play" },
  { id: "map-ping",       kind: "cue",   label: "Ауспекс",  icon: "fa-solid fa-radar" },
  { id: "craft-complete", kind: "cue",   label: "Кузница",  icon: "fa-solid fa-hammer" },
  { id: "alert-warn",     kind: "cue",   label: "Тревога",  icon: "fa-solid fa-triangle-exclamation" }
];

function renderResetButton(item, modified, locked) {
  if (!modified || locked) return "";
  return `<button type="button" class="whs-reset-one" data-act="reset-one" data-key="${esc(item.key)}"
    title="Вернуть значение по умолчанию" aria-label="Сбросить «${esc(item.label)}»">
    <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
  </button>`;
}

function renderScopeBadge(item, locked) {
  if (locked) {
    return `<span class="whs-badge is-lock" title="Изменять настройки мира может только ГМ"><i class="fa-solid fa-lock" aria-hidden="true"></i> ГМ</span>`;
  }
  if (item.requiresReload) {
    return `<span class="whs-badge is-reload" title="После изменения потребуется перезагрузка мира"><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i> перезагрузка</span>`;
  }
  return "";
}

function renderToggleRow(item, values, { isGM, showSectionTag = false } = {}) {
  const checked = Boolean(coerceSettingValue(item, values[item.key]));
  const locked = item.scope === "world" && !isGM;
  const modified = isSettingModified(item, checked);
  const sec = showSectionTag ? SETTINGS_SECTIONS.find(s => s.id === item.section) : null;

  return `<div class="whs-row ${modified ? "is-mod" : ""} ${locked ? "is-locked" : ""}" data-setting-row="${esc(item.key)}">
    <div class="whs-row-info">
      <div class="whs-row-head">
        ${modified ? `<span class="whs-mod-dot" title="Отличается от значения по умолчанию"></span>` : ""}
        <span class="whs-row-label">${esc(item.label)}</span>
        ${sec ? `<span class="whs-sec-chip">${esc(sec.label)}</span>` : ""}
        ${renderScopeBadge(item, locked)}
      </div>
      <p class="whs-row-desc">${esc(item.desc)}</p>
    </div>
    <div class="whs-row-ctl">
      ${renderResetButton(item, modified, locked)}
      <button type="button" class="whs-switch ${checked ? "is-on" : ""}"
        role="switch" aria-checked="${checked ? "true" : "false"}"
        aria-label="${esc(item.label)}"
        data-setting-toggle="${esc(item.key)}"
        ${locked ? "disabled" : ""}>
        <span class="whs-switch-track"><span class="whs-switch-thumb"></span></span>
        <span class="whs-switch-txt">${checked ? "Вкл" : "Выкл"}</span>
      </button>
    </div>
  </div>`;
}

function renderSegmentedRow(item, values, { isGM, showSectionTag = false } = {}) {
  const cur = coerceSettingValue(item, values[item.key]);
  const locked = item.scope === "world" && !isGM;
  const modified = isSettingModified(item, cur);
  const sec = showSectionTag ? SETTINGS_SECTIONS.find(s => s.id === item.section) : null;

  const opts = (item.options || []).map(opt => {
    const active = coerceSettingValue(item, opt.value) === cur;
    return `<button type="button" class="whs-seg-btn ${active ? "is-on" : ""}"
      aria-pressed="${active ? "true" : "false"}"
      data-setting-choice="${esc(item.key)}"
      data-value="${esc(String(opt.value))}"
      ${locked ? "disabled" : ""}>${esc(opt.label)}</button>`;
  }).join("");

  return `<div class="whs-row whs-row-seg ${modified ? "is-mod" : ""} ${locked ? "is-locked" : ""}" data-setting-row="${esc(item.key)}">
    <div class="whs-row-info">
      <div class="whs-row-head">
        ${modified ? `<span class="whs-mod-dot" title="Отличается от значения по умолчанию"></span>` : ""}
        <span class="whs-row-label">${esc(item.label)}</span>
        ${sec ? `<span class="whs-sec-chip">${esc(sec.label)}</span>` : ""}
        ${renderScopeBadge(item, locked)}
      </div>
      <p class="whs-row-desc">${esc(item.desc)}</p>
    </div>
    <div class="whs-row-ctl">
      ${renderResetButton(item, modified, locked)}
      <div class="whs-seg" role="group" aria-label="${esc(item.label)}">${opts}</div>
    </div>
  </div>`;
}

function renderSliderRow(item, values, { isGM, showSectionTag = false } = {}) {
  const val = Number(coerceSettingValue(item, values[item.key]));
  const locked = item.scope === "world" && !isGM;
  const modified = isSettingModified(item, val);
  const muted = val <= 0;
  const sec = showSectionTag ? SETTINGS_SECTIONS.find(s => s.id === item.section) : null;
  const pct = Math.max(0, Math.min(100, ((val - item.min) / Math.max(1, item.max - item.min)) * 100));

  return `<div class="whs-row whs-row-slider ${modified ? "is-mod" : ""} ${muted ? "is-muted" : ""}" data-setting-row="${esc(item.key)}">
    <div class="whs-row-info">
      <div class="whs-row-head">
        ${modified ? `<span class="whs-mod-dot" title="Отличается от значения по умолчанию"></span>` : ""}
        <span class="whs-row-label">${esc(item.label)}</span>
        ${sec ? `<span class="whs-sec-chip">${esc(sec.label)}</span>` : ""}
      </div>
      <p class="whs-row-desc">${esc(item.desc)}</p>
    </div>
    <div class="whs-slider-ctl">
      ${renderResetButton(item, modified, locked)}
      <button type="button" class="whs-icon-btn whs-mute-btn ${muted ? "is-muted" : ""}"
        data-act="toggle-mute" data-key="${esc(item.key)}"
        title="${muted ? "Вернуть громкость" : "Заглушить до 0%"}"
        aria-label="${muted ? "Включить громкость" : "Заглушить"}"
        ${locked ? "disabled" : ""}>
        <i class="fa-solid ${muted ? "fa-volume-xmark" : "fa-volume-high"}" aria-hidden="true"></i>
      </button>
      <div class="whs-range-wrap" style="--whs-pct:${pct}%">
        <input type="range" class="whs-range"
          min="${item.min}" max="${item.max}" step="${item.step}" value="${val}"
          data-setting-range="${esc(item.key)}"
          aria-label="${esc(item.label)}"
          ${locked ? "disabled" : ""}/>
      </div>
      <output class="whs-range-val" data-range-out="${esc(item.key)}">${val}${esc(item.unit || "")}</output>
      ${item.testCue ? `<button type="button" class="whs-icon-btn whs-play-btn"
        data-sfx-cue="${esc(item.testCue)}" data-no-click-sfx
        title="Прослушать сигнал этой шины" aria-label="Прослушать ${esc(item.label)}">
        <i class="fa-solid fa-play" aria-hidden="true"></i>
      </button>` : ""}
    </div>
  </div>`;
}

function renderPresetStrip(presetGroup, values, { title, locked = false } = {}) {
  const presets = SETTINGS_PRESETS[presetGroup] || [];
  if (!presets.length) return "";
  const buttons = presets.map(pr => {
    const on = isPresetActive(pr, values);
    return `<button type="button" class="whs-preset-btn ${on ? "is-on" : ""}"
      data-preset-group="${esc(presetGroup)}" data-preset-id="${esc(pr.id)}"
      title="${esc(pr.hint)}" aria-pressed="${on ? "true" : "false"}"
      ${locked ? "disabled" : ""}>
      <span class="whs-preset-name">${esc(pr.label)}</span>
      <span class="whs-preset-hint">${esc(pr.hint)}</span>
    </button>`;
  }).join("");
  return `<div class="whs-presets">
    ${title ? `<div class="whs-presets-title">${esc(title)}</div>` : ""}
    <div class="whs-presets-grid">${buttons}</div>
  </div>`;
}

function renderAppearanceSection(values, { themes, accents }) {
  const curTheme = coerceSettingValue(SETTING_MAP.uiTheme, values.uiTheme);
  const curAcc = coerceSettingValue(SETTING_MAP.uiAccent, values.uiAccent);
  const curScreen = coerceSettingValue(SETTING_MAP.uiScreenMode, values.uiScreenMode);
  const curSize = coerceSettingValue(SETTING_MAP.uiTextSize, values.uiTextSize);
  const accColor = accents[curAcc]?.[1] || "#e2412f";

  const themeCards = Object.entries(themes).map(([key, th]) => {
    const active = key === curTheme;
    const swatches = key === "chaos"
      ? th.swatches.map((c, i) => (i === 2 ? accColor : c))
      : th.swatches;
    const style = key === "chaos" ? ` style="--wtm-chaos-acc:${esc(accColor)}"` : "";
    return `<button type="button" class="whs-theme-card whs-tc-${esc(key)} ${active ? "is-on" : ""}"
      data-setting-choice="uiTheme" data-value="${esc(key)}" aria-pressed="${active ? "true" : "false"}"${style}>
      <span class="whs-tc-top">
        <span class="whs-tc-title">${esc(th.label)}</span>
        ${active ? `<span class="whs-tc-active"><i class="fa-solid fa-check" aria-hidden="true"></i> Активна</span>` : ""}
      </span>
      <span class="whs-tc-body">
        <span class="whs-tc-desc">${esc(th.desc)}</span>
        <span class="whs-tc-sigil" aria-hidden="true"></span>
        <span class="whs-tc-swatches">${swatches.map(c => `<i style="background:${esc(c)}"></i>`).join("")}</span>
      </span>
    </button>`;
  }).join("");

  const godSeals = Object.entries(accents).map(([key, [name, color]]) => {
    const active = key === curAcc && curTheme === "chaos";
    const selected = key === curAcc;
    return `<button type="button" class="whs-god-btn ${active ? "is-on" : ""} ${selected ? "is-picked" : ""}"
      data-act="pick-accent" data-value="${esc(key)}"
      style="--whs-god:${esc(color)}" aria-pressed="${active ? "true" : "false"}">
      <span class="whs-god-dot" style="background:${esc(color)}"></span>
      <span>${esc(name)}</span>
    </button>`;
  }).join("");

  const screenCards = SCREEN_PREVIEW_META.map(sc => {
    const active = sc.key === curScreen;
    return `<button type="button" class="whs-screen-card ${active ? "is-on" : ""}"
      data-setting-choice="uiScreenMode" data-value="${esc(sc.key)}"
      aria-pressed="${active ? "true" : "false"}"
      style="--sc-bg:${sc.bg};--sc-b:${sc.border};--sc-fg:${sc.fg}">
      <span class="whs-sc-swatch" aria-hidden="true"><span>Aa</span></span>
      <span class="whs-sc-meta">
        <strong>${esc(sc.title)}</strong>
        <small>${esc(sc.desc)}</small>
      </span>
    </button>`;
  }).join("");

  const textSizeItem = SETTING_MAP.uiTextSize;
  const textSizePx = curSize === "2" ? 15.5 : curSize === "1" ? 14 : 12.5;

  return `<section class="whs-block">
      <div class="whs-theme-grid">${themeCards}</div>
      <div class="whs-accent-bar">
        <div class="whs-accent-meta">
          <span class="whs-row-label">Акцент Скверны</span>
          <span class="whs-accent-sub">Палитра Бога Хаоса для темы «Скверна»</span>
        </div>
        <div class="whs-god-row" role="group" aria-label="Акцент Скверны">${godSeals}</div>
      </div>
    </section>

    <section class="whs-block">
      <h3 class="whs-group-title">Экран и типографика</h3>
      <div class="whs-screen-grid" role="group" aria-label="Режим экрана когитатора">${screenCards}</div>
      <div class="whs-list">
        ${renderSegmentedRow(textSizeItem, values, { isGM: true })}
      </div>
      <div class="whs-type-sample" style="font-size:${textSizePx}px">
        <span class="whs-sample-tag">Пример чтения</span>
        <span>Болтер Mk IV · Попадание в корпус (31–70), пробитие 4. Текущий размер текста сразу применяется ко всем листам системы.</span>
      </div>
    </section>`;
}

function renderAudioSection(values) {
  const switches = SETTING_ITEMS.filter(i => i.section === "audio" && i.subgroup === "switches");
  const sliders = SETTING_ITEMS.filter(i => i.section === "audio" && i.subgroup === "mixer");
  const audioOn = Boolean(coerceSettingValue(SETTING_MAP.cogAudioEnabled, values.cogAudioEnabled));

  const pads = AUDIO_SOUNDBOARD.map(p => `<button type="button" class="whs-pad-btn"
    ${p.kind === "theme" ? `data-sfx-theme="${esc(p.id)}"` : `data-sfx-cue="${esc(p.id)}"`}
    data-no-click-sfx>
    <i class="${esc(p.icon)}" aria-hidden="true"></i>
    <span>${esc(p.label)}</span>
  </button>`).join("");

  return `<section class="whs-block">
      <h3 class="whs-group-title">Питание и клики</h3>
      <div class="whs-list">
        ${switches.map(i => renderToggleRow(i, values, { isGM: true })).join("")}
      </div>
    </section>

    <section class="whs-block ${audioOn ? "" : "is-dimmed"}">
      <h3 class="whs-group-title">Микшер шин громкости</h3>
      <div class="whs-list">
        ${sliders.map(i => renderSliderRow(i, values, { isGM: true })).join("")}
      </div>
    </section>

    <section class="whs-block">
      <h3 class="whs-group-title">Проверка сигналов</h3>
      <p class="whs-group-note">Нажмите, чтобы услышать звук текущей темы и когитатора с выбранной громкостью.</p>
      <div class="whs-soundboard">${pads}</div>
    </section>`;
}

function renderInterfaceSection(values) {
  const perfItems = SETTING_ITEMS.filter(i => i.section === "interface" && i.subgroup === "perf");
  const ctlItems = SETTING_ITEMS.filter(i => i.section === "interface" && i.subgroup === "controls");
  return `<section class="whs-block">
      ${renderPresetStrip("interface", values, { title: "Быстрый профиль производительности" })}
      <div class="whs-list">
        ${perfItems.map(i => renderSegmentedRow(i, values, { isGM: true })).join("")}
      </div>
    </section>

    <section class="whs-block">
      <h3 class="whs-group-title">Управление на сцене</h3>
      <div class="whs-list">
        ${ctlItems.map(i => renderToggleRow(i, values, { isGM: true })).join("")}
      </div>
    </section>`;
}

function renderCombatSection(values, { isGM }) {
  const coreItems = SETTING_ITEMS.filter(i => i.section === "combat" && i.subgroup === "combat-core");
  const autoItems = SETTING_ITEMS.filter(i => i.section === "combat" && i.subgroup === "combat-auto");
  return `${!isGM ? `<div class="whs-gm-banner"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>Настройки боя задаёт ГМ — ниже показаны активные правила текущей кампании.</span></div>` : ""}
    <section class="whs-block">
      ${isGM ? renderPresetStrip("combat", values, { title: "Стиль ведения боя", locked: !isGM }) : ""}
      <h3 class="whs-group-title">Ход боя, инициатива и урон</h3>
      <div class="whs-list">
        ${coreItems.map(i => renderToggleRow(i, values, { isGM })).join("")}
      </div>
    </section>

    <section class="whs-block">
      <h3 class="whs-group-title">Автоматика карточек, реакций и состояний</h3>
      <div class="whs-list">
        ${autoItems.map(i => renderToggleRow(i, values, { isGM })).join("")}
      </div>
    </section>`;
}

function renderRulesSection(values, { isGM }) {
  const coreMods = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "core-modules");
  const hrAstartes = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "houserules-astartes");
  const hrExtra = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "houserules-extra");
  const hrContent = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "houserules-content");
  const toadItems = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "toad");
  const renderItem = (i) => i.kind === "segmented"
    ? renderSegmentedRow(i, values, { isGM })
    : renderToggleRow(i, values, { isGM });

  return `${!isGM ? `<div class="whs-gm-banner"><i class="fa-solid fa-book-open" aria-hidden="true"></i><span>Правила мира настраивает ГМ — здесь видно, какие опциональные правила включены в вашей игре.</span></div>` : ""}
    <section class="whs-block">
      <h3 class="whs-group-title">Встроенные модули механик</h3>
      <div class="whs-list">
        ${coreMods.map(renderItem).join("")}
      </div>
    </section>

    <section class="whs-block whs-houserules-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Хоумрулы кампании</h3>
        <span class="whs-group-pill">Включаются отдельно · без перезагрузки</span>
      </div>
      ${isGM ? renderPresetStrip("houserules", values, { title: "Быстрый профиль хоумрулов", locked: !isGM }) : ""}
      <h4 class="whs-subgroup-title" style="margin:10px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.78">Усиление Астартес</h4>
      <div class="whs-list">
        ${hrAstartes.map(renderItem).join("")}
      </div>
      <h4 class="whs-subgroup-title" style="margin:12px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.78">Дополнения «Адептус Тяпляпус» (Предсказания и Силовая броня)</h4>
      <div class="whs-list">
        ${hrExtra.map(renderItem).join("")}
      </div>
      <h4 class="whs-subgroup-title" style="margin:12px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.78">Дополнительные библиотеки (Хоумрулы)</h4>
      <div class="whs-list">
        ${hrContent.map(renderItem).join("")}
      </div>
    </section>

    <section class="whs-block whs-toad-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Жабья Книга Псайкеров</h3>
        <span class="whs-group-pill">Опциональные правила</span>
      </div>
      ${isGM ? renderPresetStrip("toad", values, { locked: !isGM }) : ""}
      <div class="whs-list">
        ${toadItems.map(renderItem).join("")}
      </div>
    </section>`;
}

function renderWorldSection(values, { isGM, seeders = [], seedBusy = false }) {
  const sceneItems = SETTING_ITEMS.filter(i => i.section === "world");
  const renderItem = (i) => i.kind === "segmented"
    ? renderSegmentedRow(i, values, { isGM })
    : renderToggleRow(i, values, { isGM });

  const doneCount = seeders.filter(s => s.done).length;
  const seederList = seeders.map(s => `<li class="whs-seed-item ${s.done ? "is-done" : ""}" title="${esc((s.files || []).join(", "))}">
      <i class="fa-solid ${s.done ? "fa-circle-check" : "fa-circle-dot"}" aria-hidden="true"></i>
      <span>${esc(SEEDER_LABELS[s.id] || s.id)}</span>
    </li>`).join("");

  return `${!isGM ? `<div class="whs-gm-banner"><i class="fa-solid fa-lock" aria-hidden="true"></i><span>Параметры сцены и библиотек доступны только ГМу.</span></div>` : ""}
    <section class="whs-block">
      <h3 class="whs-group-title">Карта, токены и отладка</h3>
      <div class="whs-list">
        ${sceneItems.map(renderItem).join("")}
      </div>
    </section>

    ${isGM ? `<section class="whs-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Библиотеки компендиумов</h3>
        <span class="whs-group-pill">${doneCount} / ${seeders.length || 15} залито</span>
      </div>
      <p class="whs-group-note">Компендиумы — главный источник: ваши правки в Foundry не перезаписываются при добавлении недостающего.</p>
      <ul class="whs-seed-grid">${seederList}</ul>
      <div class="whs-seed-actions">
        <button type="button" class="whs-action-btn is-primary" data-act="seed-add" ${seedBusy ? "disabled" : ""}>
          <i class="fa-solid fa-plus" aria-hidden="true"></i> Добавить недостающее
        </button>
        <button type="button" class="whs-action-btn" data-act="seed-organize" ${seedBusy ? "disabled" : ""}>
          <i class="fa-solid fa-book-bookmark" aria-hidden="true"></i> Разложить по книгам
        </button>
        <button type="button" class="whs-action-btn" data-act="sync-world-actors" ${seedBusy ? "disabled" : ""} title="Подтянуть обновления элиток, предметов, талантов и психосил на всех готовых персонажей и токены (сохраняя надетое, патроны, качество и опыт)">
          <i class="fa-solid fa-users-gear" aria-hidden="true"></i> Обновить персонажей…
        </button>
        <button type="button" class="whs-action-btn is-danger" data-act="seed-sync" ${seedBusy ? "disabled" : ""}>
          <i class="fa-solid fa-rotate" aria-hidden="true"></i> Синхронизировать…
        </button>
      </div>
    </section>` : ""}`;
}

function renderSearchResults(items, values, { isGM, query, onlyModified }) {
  if (!items.length) {
    const msg = query
      ? `По запросу «${esc(query)}» ничего не найдено.`
      : "Все настройки сейчас стоят по умолчанию.";
    return `<div class="whs-empty">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <p>${msg}</p>
      <button type="button" class="whs-action-btn" data-act="clear-filter">Показать все разделы</button>
    </div>`;
  }

  const rows = items.map(item => {
    if (item.kind === "slider") return renderSliderRow(item, values, { isGM, showSectionTag: true });
    if (item.kind === "segmented") return renderSegmentedRow(item, values, { isGM, showSectionTag: true });
    if (item.kind === "theme-cards" || item.kind === "accent-pills" || item.kind === "screen-cards") {
      const val = String(coerceSettingValue(item, values[item.key]));
      return `<div class="whs-row" data-setting-row="${esc(item.key)}">
        <div class="whs-row-info">
          <div class="whs-row-head">
            <span class="whs-row-label">${esc(item.label)}</span>
            <span class="whs-sec-chip">Облик и тема</span>
          </div>
          <p class="whs-row-desc">${esc(item.desc)}</p>
        </div>
        <div class="whs-row-ctl">
          <button type="button" class="whs-action-btn" data-jump-section="appearance">Открыть (${esc(val)})</button>
        </div>
      </div>`;
    }
    return renderToggleRow(item, values, { isGM, showSectionTag: true });
  }).join("");

  const title = query
    ? `Результаты поиска: ${items.length}`
    : `Изменённые настройки (${items.length})`;

  return `<header class="whs-stage-head">
      <div class="whs-stage-head-row">
        <h2>${esc(title)}</h2>
        <button type="button" class="whs-link-btn" data-act="clear-filter">Сбросить фильтр</button>
      </div>
      <p>${onlyModified ? "Показаны только параметры, отличающиеся от значений по умолчанию." : "Настройки из всех разделов, подходящие под запрос."}</p>
    </header>
    <section class="whs-block"><div class="whs-list">${rows}</div></section>`;
}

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

  let stageBody = "";
  if (isFiltering) {
    stageBody = renderSearchResults(filteredItems, values, { isGM, query: searchQuery, onlyModified });
  } else {
    let bodyContent = "";
    if (section.id === "appearance") bodyContent = renderAppearanceSection(values, { themes, accents });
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
