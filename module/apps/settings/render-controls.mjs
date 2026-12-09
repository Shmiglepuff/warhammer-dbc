// module/apps/settings/render-controls.mjs
// Примитивы HTML-рендера контролов окна настроек (переключатели, сегменты, слайдеры, пресеты).

import { esc } from "../../helpers/html.mjs";
import {
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  coerceSettingValue,
  isSettingModified,
  isPresetActive
} from "./schema.mjs";

export function renderResetButton(item, modified, locked) {
  if (!modified || locked) return "";
  return `<button type="button" class="whs-reset-one" data-act="reset-one" data-key="${esc(item.key)}"
    title="Вернуть значение по умолчанию" aria-label="Сбросить «${esc(item.label)}»">
    <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
  </button>`;
}

export function renderScopeBadge(item, locked) {
  if (locked) {
    return `<span class="whs-badge is-lock" title="Изменять настройки мира может только ГМ"><i class="fa-solid fa-lock" aria-hidden="true"></i> ГМ</span>`;
  }
  if (item.requiresReload) {
    return `<span class="whs-badge is-reload" title="После изменения потребуется перезагрузка мира"><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i> перезагрузка</span>`;
  }
  return "";
}

export function renderToggleRow(item, values, { isGM, showSectionTag = false } = {}) {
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

export function renderSegmentedRow(item, values, { isGM, showSectionTag = false } = {}) {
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

export function renderSliderRow(item, values, { isGM, showSectionTag = false } = {}) {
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

export function renderPresetStrip(presetGroup, values, { title, locked = false } = {}) {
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
