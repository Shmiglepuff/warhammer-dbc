// module/apps/settings/render-sections.mjs
// Генерация HTML всех 6 разделов настроек и экрана результатов поиска.

import { esc } from "../../helpers/html.mjs";
import { SCREEN_MODES, SCREEN_MODE_MAP, CORE_SCREEN_MODES, COLOR_SCREEN_MODES } from "../../ui/cogitator-terminal.mjs";
import {
  SETTING_ITEMS,
  SETTING_MAP,
  SEEDER_LABELS,
  coerceSettingValue
} from "./schema.mjs";
import {
  renderToggleRow,
  renderSegmentedRow,
  renderSliderRow,
  renderPresetStrip
} from "./render-controls.mjs";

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

export function renderAppearanceSection(values, { themes, accents, necronVariants = {} }) {
  const curTheme = coerceSettingValue(SETTING_MAP.uiTheme, values.uiTheme);
  const curAcc = coerceSettingValue(SETTING_MAP.uiAccent, values.uiAccent);
  const curNecronVar = coerceSettingValue(SETTING_MAP.uiNecronVariant, values.uiNecronVariant);
  const curScreen = coerceSettingValue(SETTING_MAP.uiScreenMode, values.uiScreenMode);
  const curSize = coerceSettingValue(SETTING_MAP.uiTextSize, values.uiTextSize);
  const accColor = accents[curAcc]?.[1] || "#e2412f";
  const screenMeta = SCREEN_MODE_MAP[curScreen] || SCREEN_MODES[0];
  const impColor = screenMeta?.border || "#4dffa6";
  const impBg = screenMeta?.bg || "#06150e";

  const themeCards = Object.entries(themes).map(([key, th]) => {
    const active = key === curTheme;
    const swatches = key === "chaos"
      ? th.swatches.map((c, i) => (i === 2 ? accColor : c))
      : (key === "imperium"
        ? th.swatches.map((c, i) => (i === 0 ? impBg : i === 1 ? `color-mix(in srgb, ${impColor} 28%, ${impBg})` : i === 2 ? impColor : c))
        : th.swatches);
    const style = key === "chaos"
      ? ` style="--wtm-chaos-acc:${esc(accColor)}"`
      : (key === "imperium"
        ? ` style="--wtm-imp-acc:${esc(impColor)};--wtm-imp-bg:${esc(impBg)}"`
        : "");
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

  const PILL_NAMES = {
    phosphor: "Изумруд",
    amber: "Янтарь",
    violet: "Фиолетовый",
    darkgreen: "Тёмно-зелёный"
  };
  const cogitatorPaletteSeals = SCREEN_MODES.map(sc => {
    const active = sc.key === curScreen && curTheme === "imperium";
    const selected = sc.key === curScreen;
    const pillName = PILL_NAMES[sc.key] || sc.label;
    return `<button type="button" class="whs-god-btn whs-cog-btn ${active ? "is-on" : ""} ${selected ? "is-picked" : ""}"
      data-act="pick-cogitator-color" data-value="${esc(sc.key)}"
      style="--whs-god:${esc(sc.border)}" aria-pressed="${active ? "true" : "false"}" title="${esc(`${sc.title} — ${sc.desc}`)}">
      <span class="whs-god-dot" style="background:${esc(sc.border)}"></span>
      <span>${esc(pillName)}</span>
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

  const necronSeals = Object.entries(necronVariants).map(([key, [name, color]]) => {
    const active = key === curNecronVar && curTheme === "necron";
    const selected = key === curNecronVar;
    return `<button type="button" class="whs-god-btn whs-nec-btn ${active ? "is-on" : ""} ${selected ? "is-picked" : ""}"
      data-act="pick-necron-variant" data-value="${esc(key)}"
      style="--whs-god:${esc(color)}" aria-pressed="${active ? "true" : "false"}">
      <span class="whs-god-dot" style="background:${esc(color)}"></span>
      <span>${esc(name)}</span>
    </button>`;
  }).join("");

  const renderScreenCard = sc => {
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
  };
  const screenCards = CORE_SCREEN_MODES.map(renderScreenCard).join("");
  const colorScreenCards = COLOR_SCREEN_MODES.map(renderScreenCard).join("");

  const textSizeItem = SETTING_MAP.uiTextSize;
  const textSizePx = curSize === "2" ? 15.5 : curSize === "1" ? 14 : 12.5;

  return `<section class="whs-block">
      <div class="whs-theme-grid">${themeCards}</div>
      <div class="whs-accent-bar is-imperium">
        <div class="whs-accent-meta">
          <span class="whs-row-label">Палитра Когитатора</span>
          <span class="whs-accent-sub">Цвет люминофора и подсветки для темы «Империум · Когитатор»</span>
        </div>
        <div class="whs-god-row" role="group" aria-label="Палитра Когитатора">${cogitatorPaletteSeals}</div>
      </div>
      <div class="whs-accent-bar">
        <div class="whs-accent-meta">
          <span class="whs-row-label">Акцент Скверны</span>
          <span class="whs-accent-sub">Палитра Бога Хаоса для темы «Скверна»</span>
        </div>
        <div class="whs-god-row" role="group" aria-label="Акцент Скверны">${godSeals}</div>
      </div>
      <div class="whs-accent-bar is-necron">
        <div class="whs-accent-meta">
          <span class="whs-row-label">Стиль Гробницы</span>
          <span class="whs-accent-sub">Чёрный каноничный Монолит с гауссом или светлый бронзовый Сарехан для темы «Некронтир»</span>
        </div>
        <div class="whs-god-row" role="group" aria-label="Стиль Гробницы">${necronSeals}</div>
      </div>
    </section>

    <section class="whs-block">
      <h3 class="whs-group-title">Экран и подсветка текста</h3>
      <div class="whs-screen-grid" role="group" aria-label="Базовые режимы экрана когитатора">${screenCards}</div>
      <div class="whs-screen-subhead">
        <span>Расширенная цветовая палитра подсветки</span>
        <small>Перекрашивает когитатор, окна, HUD и листы без перезагрузки</small>
      </div>
      <div class="whs-screen-grid is-color" role="group" aria-label="Дополнительные цветовые схемы подсветки текста">${colorScreenCards}</div>
      <div class="whs-list">
        ${renderSegmentedRow(textSizeItem, values, { isGM: true })}
      </div>
      <div class="whs-type-sample" style="font-size:${textSizePx}px">
        <span class="whs-sample-tag">Пример чтения</span>
        <span><strong class="whs-sample-hi">Болтер Mk IV</strong> · Попадание в корпус (<strong class="whs-sample-hi">31–70</strong>), пробитие 4. Выбранная схема подсветки и размер текста сразу применяются к окнам системы.</span>
      </div>
    </section>`;
}

export function renderAudioSection(values) {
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

export function renderInterfaceSection(values) {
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

export function renderCombatSection(values, { isGM }) {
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

export function renderRulesSection(values, { isGM }) {
  const coreMods = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "core-modules");
  const apoItems = SETTING_ITEMS.filter(i => i.section === "rules" && i.subgroup === "apothecarion");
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

    <section class="whs-block whs-apothecarion-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Корабельный Апотекарион Астартес</h3>
        <span class="whs-group-pill">DoomBC Core, стр. 485–490 · мгновенные тумблеры</span>
      </div>
      ${isGM ? renderPresetStrip("apothecarion", values, { title: "Профиль Апотекариона", locked: !isGM }) : ""}
      <div class="whs-list">
        ${apoItems.map(renderItem).join("")}
      </div>
    </section>

    <section class="whs-block whs-houserules-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Хоумрулы кампании</h3>
        <button type="button" class="whs-action-btn" data-act="open-homebrew-studio" title="Создать и настроить пользовательские архетипы, элиты, таланты, черты, происхождения и предметы мира">
          <i class="fa-solid fa-flask" aria-hidden="true"></i> Редактор Хоумрулов
        </button>
      </div>
      ${isGM ? renderPresetStrip("houserules", values, { title: "Быстрый профиль хоумрулов", locked: !isGM }) : ""}
      <h4 class="whs-subgroup-title">Усиление Астартес</h4>
      <div class="whs-list">
        ${hrAstartes.map(renderItem).join("")}
      </div>
      <h4 class="whs-subgroup-title">Дополнения «Адептус Тяпляпус» (Предсказания и Силовая броня)</h4>
      <div class="whs-list">
        ${hrExtra.map(renderItem).join("")}
      </div>
      <h4 class="whs-subgroup-title">Дополнительные библиотеки (Хоумрулы)</h4>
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

export function renderWorldSection(values, { isGM, seeders = [], seedBusy = false }) {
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

    <section class="whs-block">
      <div class="whs-group-head-row">
        <h3 class="whs-group-title">Мастер мира и Хроника сессии</h3>
      </div>
      <p class="whs-group-note">Быстрая первичная настройка кампании, темы, карты сектора и автоматическая сводка событий сессии.</p>
      <div class="whs-seed-actions">
        ${isGM ? `<button type="button" class="whs-action-btn is-primary" data-act="open-world-setup-wizard">
          <i class="fa-solid fa-wand-sparkles" aria-hidden="true"></i> Открыть Мастер настройки мира
        </button>` : ""}
        <button type="button" class="whs-action-btn" data-act="open-session-recap">
          <i class="fa-solid fa-book-bookmark" aria-hidden="true"></i> Хроника сессии
        </button>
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

export function renderSearchResults(items, values, { isGM, query, onlyModified }) {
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
    if (item.kind === "theme-cards" || item.kind === "accent-pills" || item.kind === "necron-pills" || item.kind === "screen-cards") {
      const val = String(coerceSettingValue(item, values[item.key]));
      const valLabel = item.kind === "screen-cards"
        ? (SCREEN_MODES.find(m => m.key === val)?.title || val)
        : val;
      return `<div class="whs-row" data-setting-row="${esc(item.key)}">
        <div class="whs-row-info">
          <div class="whs-row-head">
            <span class="whs-row-label">${esc(item.label)}</span>
            <span class="whs-sec-chip">Облик и тема</span>
          </div>
          <p class="whs-row-desc">${esc(item.desc)}</p>
        </div>
        <div class="whs-row-ctl">
          <button type="button" class="whs-action-btn" data-jump-section="appearance">Открыть (${esc(valLabel)})</button>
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
