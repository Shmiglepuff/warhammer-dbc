// module/apps/homebrew-studio.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Визуальная «Студия Хоумрулов» (ApplicationV2, Reliquary).
//  Создание, редактирование, дублирование, вкл/выкл, удаление, выдача в мир
//  или на токен, экспорт и импорт JSON с валидацией.
// ═══════════════════════════════════════════════════════════════════════════

import {
  MAX_ENTRIES_PER_CATEGORY, MAX_IMPORT_BYTES,
  HOMEBREW_NS,
  HOMEBREW_SETTING,
  HOMEBREW_CATEGORIES,
  HOMEBREW_CATEGORY_ORDER,
  HOMEBREW_RACE_OPTIONS,
  HOMEBREW_ALIGN_OPTIONS,
  HOMEBREW_APTITUDE_OPTIONS,
  HOMEBREW_ORIGIN_BRANCHES,
  HOMEBREW_ITEM_TYPES,
  emptyHomebrewRegistry,
  normalizeHomebrewEntry,
  normalizeHomebrewRegistry,
  readHomebrewRegistry,
  exportHomebrewJson,
  parseHomebrewImportJson,
  combineHomebrewRegistries,
  buildFoundryItemDataFromHomebrew
} from "../constants/homebrew-registry.mjs";
import { esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";

const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};

const OPT_MAPS = {
  race:     Object.fromEntries(HOMEBREW_RACE_OPTIONS.map(o => [o.value, o.label])),
  align:    Object.fromEntries(HOMEBREW_ALIGN_OPTIONS.map(o => [o.value, o.label])),
  apt1:     Object.fromEntries(HOMEBREW_APTITUDE_OPTIONS.map(o => [o.value, o.label])),
  apt2:     Object.fromEntries(HOMEBREW_APTITUDE_OPTIONS.map(o => [o.value, o.label])),
  branch:   Object.fromEntries(HOMEBREW_ORIGIN_BRANCHES.map(o => [o.value, o.label])),
  itemType: Object.fromEntries(HOMEBREW_ITEM_TYPES.map(o => [o.value, o.label]))
};

let _settingRegistered = false;

/** Регистрирует мировую настройку `homebrewRegistry` (идемпотентно). */
export function registerHomebrewSetting() {
  if (_settingRegistered) return;
  try {
    if (!globalThis.game?.settings?.register) return;
    if (globalThis.game.settings.settings?.has?.(`${HOMEBREW_NS}.${HOMEBREW_SETTING}`)) {
      _settingRegistered = true;
      return;
    }
    globalThis.game.settings.register(HOMEBREW_NS, HOMEBREW_SETTING, {
      name: "Реестр хоумрулов мира",
      hint: "Пользовательские архетипы, элиты, таланты, черты, происхождения и предметы мира.",
      scope: "world",
      config: false,
      type: Object,
      default: emptyHomebrewRegistry()
    });
    _settingRegistered = true;
  } catch (err) {
    console.warn("warhammer-dbc | registerHomebrewSetting:", err);
  }
}

const _isGM = () => Boolean(globalThis.game?.user?.isGM);

function _controlledActor() {
  const list = globalThis.canvas?.tokens?.controlled;
  return (Array.isArray(list) && list.length > 0 && list[0]?.actor) ? list[0].actor : null;
}

function _entrySummary(cat, e) {
  if (!e) return "";
  if (cat === "archetype") return `${OPT_MAPS.race[e.race] || e.race} · ${OPT_MAPS.align[e.align] || e.align} · Раны ${e.wounds || "10+1d5"}`;
  if (cat === "elite") return `${e.xpCost} XP · Черт: ${e.traits?.length || 0} · Талантов: ${e.talents?.length || 0}`;
  if (cat === "talent") {
    const apts = [OPT_MAPS.apt1[e.apt1], OPT_MAPS.apt2[e.apt2]].filter(Boolean).join(", ");
    return `Ур. ${e.tier}${apts ? ` · ${apts}` : ""}`;
  }
  if (cat === "trait") return e.value ? `Рейтинг (${e.value})` : "Без рейтинга";
  if (cat === "origin") {
    const b = OPT_MAPS.branch[e.branch] || e.branch;
    return e.mods ? `${b} · ${e.mods}` : b;
  }
  const rar = e.rarity >= 0 ? `R+${e.rarity}` : `R${e.rarity}`;
  return `${OPT_MAPS.itemType[e.itemType] || e.itemType} · ${rar} · ${e.weight || 0} кг`;
}

function _defaultDraft(cat) {
  const draft = { id: "", enabled: true, source: "Хоумрул мира" };
  for (const f of HOMEBREW_CATEGORIES[cat]?.fields || []) {
    draft[f.key] = f.type === "lines" ? [] : (f.default ?? "");
  }
  return draft;
}

function _matchesQuery(cat, e, q) {
  if (!q) return true;
  const hay = [
    e.name, e.source, e.description, e.benefit, e.requirement, e.reqs,
    e.skills, e.gear, e.trait, e.mods, e.bonus, e.damage,
    Array.isArray(e.traits) ? e.traits.join(" ") : "",
    Array.isArray(e.talents) ? e.talents.join(" ") : e.talents,
    _entrySummary(cat, e)
  ].filter(Boolean).join(" ").toLowerCase();
  return hay.includes(q);
}

function _formatFieldDisplay(cat, field, entry) {
  const raw = entry?.[field.key];
  if (raw === undefined || raw === null || raw === "") return "";
  if (field.type === "select") return OPT_MAPS[field.key]?.[raw] || String(raw);
  if (field.type === "lines") return Array.isArray(raw) && raw.length ? raw.map(l => `• ${l}`).join("\n") : "";
  if (field.key === "xpCost") return `${raw} XP`;
  if (field.key === "tier") return `Уровень ${raw}`;
  if (field.key === "rarity") return Number(raw) >= 0 ? `R+${raw}` : `R${raw}`;
  if (field.key === "weight") return `${raw} кг`;
  if (field.key === "ap" && cat === "item") return String(raw);
  return String(raw).trim();
}

function _renderFieldInput(field, draft) {
  const val = draft?.[field.key];
  const reqMark = field.required ? `<span class="whhb-req" aria-hidden="true">*</span>` : "";
  if (field.type === "select") {
    const opts = (field.options || []).map(o => {
      const sel = String(val ?? field.default ?? "") === String(o.value) ? " selected" : "";
      return `<option value="${esc(o.value)}"${sel}>${esc(o.label)}</option>`;
    }).join("");
    return `<label class="whhb-field"><span class="whhb-field-lbl">${esc(field.label)}${reqMark}</span><select class="whhb-input" name="${esc(field.key)}">${opts}</select></label>`;
  }
  if (field.type === "number") {
    const minA = field.min !== undefined ? ` min="${field.min}"` : "";
    const maxA = field.max !== undefined ? ` max="${field.max}"` : "";
    const stepA = field.step !== undefined ? ` step="${field.step}"` : "";
    return `<label class="whhb-field"><span class="whhb-field-lbl">${esc(field.label)}${reqMark}</span><input type="number" class="whhb-input" name="${esc(field.key)}" value="${esc(val ?? field.default ?? 0)}"${minA}${maxA}${stepA}/></label>`;
  }
  if (field.type === "textarea" || field.type === "lines") {
    const txt = field.type === "lines" && Array.isArray(val) ? val.join("\n") : String(val ?? "");
    return `<label class="whhb-field is-wide"><span class="whhb-field-lbl">${esc(field.label)}${reqMark}</span><textarea class="whhb-textarea" name="${esc(field.key)}" rows="${field.rows || 3}" placeholder="${esc(field.placeholder || "")}">${esc(txt)}</textarea></label>`;
  }
  return `<label class="whhb-field ${field.key === "name" ? "is-wide" : ""}"><span class="whhb-field-lbl">${esc(field.label)}${reqMark}</span><input type="text" class="whhb-input" name="${esc(field.key)}" value="${esc(val ?? "")}" placeholder="${esc(field.placeholder || "")}"${field.required ? " required" : ""}/></label>`;
}

function _renderDossier(cat, entry, { isGM, targetActor }) {
  const catDef = HOMEBREW_CATEGORIES[cat];
  if (!entry) {
    return `<div class="whhb-empty-stage">
      <i class="${esc(catDef.icon)}" aria-hidden="true"></i>
      <h3>${esc(catDef.label)}</h3>
      <p>${esc(catDef.subtitle)}</p>
      ${isGM ? `<button type="button" class="whhb-btn is-primary" data-act="create-new"><i class="fa-solid fa-plus" aria-hidden="true"></i> Создать «${esc(catDef.singular)}»</button>` : `<p>В этом разделе пока нет активных хоумрулов.</p>`}
    </div>`;
  }

  const rows = catDef.fields
    .filter(f => f.key !== "name")
    .map(f => {
      const txt = _formatFieldDisplay(cat, f, entry);
      if (!txt) return "";
      const lbl = (f.key === "ap" && cat === "item")
        ? (entry.itemType === "armor" ? "Броня (AP)" : "Пробитие (Pen) / Рейтинг")
        : f.label;
      return `<div class="whhb-kv"><span class="whhb-k">${esc(lbl)}</span><div class="whhb-v">${esc(txt).replace(/\n/g, "<br/>")}</div></div>`;
    })
    .filter(Boolean)
    .join("");

  const instButtons = (isGM && catDef.canInstantiate)
    ? `<div class="whhb-inst-bar">
        <button type="button" class="whhb-btn is-accent" data-act="instantiate-world" data-id="${esc(entry.id)}">
          <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Создать в мире
        </button>
        <button type="button" class="whhb-btn" data-act="instantiate-token" data-id="${esc(entry.id)}" ${targetActor ? "" : "disabled"}
          title="${targetActor ? esc(`Выдать на токен: ${targetActor.name}`) : "Выделите токен на сцене, чтобы выдать предмет"}">
          <i class="fa-solid fa-user-plus" aria-hidden="true"></i> ${targetActor ? `На токен: ${esc(targetActor.name)}` : "Выдать на токен"}
        </button>
      </div>`
    : "";

  const gmActions = isGM
    ? `<div class="whhb-head-actions">
        <button type="button" class="whhb-btn is-primary" data-act="edit-entry" data-id="${esc(entry.id)}"><i class="fa-solid fa-pen" aria-hidden="true"></i> Изменить</button>
        <button type="button" class="whhb-btn" data-act="duplicate-entry" data-id="${esc(entry.id)}"><i class="fa-solid fa-copy" aria-hidden="true"></i> Дубль</button>
        <button type="button" class="whhb-btn" data-act="toggle-entry" data-id="${esc(entry.id)}">
          <i class="fa-solid ${entry.enabled ? "fa-eye-slash" : "fa-eye"}" aria-hidden="true"></i> ${entry.enabled ? "Отключить" : "Включить"}
        </button>
        <button type="button" class="whhb-btn is-danger" data-act="delete-entry" data-id="${esc(entry.id)}" aria-label="Удалить"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
      </div>`
    : "";

  return `<article class="whhb-dossier">
    <header class="whhb-dossier-head">
      <div class="whhb-dossier-title">
        <span class="whhb-pill ${entry.enabled ? "is-on" : "is-off"}">${entry.enabled ? "Активен" : "Отключён"}</span>
        <h3>${esc(entry.name)}</h3>
        <div class="whhb-dossier-meta">${esc(_entrySummary(cat, entry))} · Источник: ${esc(entry.source || "Хоумрул мира")}</div>
      </div>
      ${gmActions}
    </header>
    ${instButtons}
    <div class="whhb-kv-list">${rows}</div>
  </article>`;
}

function _renderEditorForm(cat, draft, isNew) {
  const catDef = HOMEBREW_CATEGORIES[cat];
  const fieldsHtml = catDef.fields.map(f => _renderFieldInput(f, draft)).join("");
  return `<form class="whhb-editor" data-form="homebrew-edit">
    <header class="whhb-editor-head">
      <h3><i class="${esc(catDef.icon)}" aria-hidden="true"></i> ${isNew ? "Новый" : "Редактирование"}: ${esc(catDef.singular)}</h3>
      <div class="whhb-head-actions">
        <button type="button" class="whhb-btn" data-act="cancel-edit">Отмена</button>
        <button type="submit" class="whhb-btn is-primary"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Сохранить</button>
      </div>
    </header>
    <div class="whhb-form-grid">
      ${fieldsHtml}
      <label class="whhb-field">
        <span class="whhb-field-lbl">Источник / Метка кампании</span>
        <input type="text" class="whhb-input" name="source" value="${esc(draft.source || "Хоумрул мира")}" placeholder="Хоумрул мира"/>
      </label>
      <label class="whhb-field whhb-check-field">
        <input type="checkbox" name="enabled"${draft.enabled !== false ? " checked" : ""}/>
        <span>Включён и виден игрокам</span>
      </label>
    </div>
  </form>`;
}

function _renderImportPane(importText, importMode, preview) {
  let previewHtml = `<div class="whhb-import-hint">Вставьте JSON из экспорта «Студии Хоумрулов» или загрузите файл <code>.json</code> для предпросмотра.</div>`;
  if (importText.trim()) {
    if (preview?.ok) {
      const pills = HOMEBREW_CATEGORY_ORDER
        .filter(c => (preview.countsByCategory?.[c] || 0) > 0)
        .map(c => `<span class="whhb-pill is-on">${esc(HOMEBREW_CATEGORIES[c].label)}: ${preview.countsByCategory[c]}</span>`)
        .join("");
      previewHtml = `<div class="whhb-import-ok"><strong><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Валидация пройдена · записей: ${preview.count}</strong><div class="whhb-pill-row">${pills}</div></div>`;
    } else if (preview) {
      previewHtml = `<div class="whhb-import-err"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ${esc(preview.error || "Некорректный JSON")}</div>`;
    }
  }
  return `<section class="whhb-import">
    <header class="whhb-editor-head">
      <h3><i class="fa-solid fa-file-import" aria-hidden="true"></i> Импорт хоумрулов из JSON</h3>
      <button type="button" class="whhb-btn" data-act="cancel-edit">Закрыть</button>
    </header>
    <div class="whhb-import-tools">
      <label class="whhb-btn"><i class="fa-solid fa-upload" aria-hidden="true"></i> Выбрать файл .json<input type="file" accept=".json,application/json" data-act="import-file" hidden/></label>
      <div class="whhb-seg">
        <button type="button" class="whhb-seg-btn ${importMode === "merge" ? "is-on" : ""}" data-import-mode="merge">Объединить (merge)</button>
        <button type="button" class="whhb-seg-btn ${importMode === "replace" ? "is-on" : ""}" data-import-mode="replace">Заменить всё (replace)</button>
      </div>
    </div>
    <textarea class="whhb-textarea whhb-json-box" rows="10" data-act="import-text" placeholder='{"archetype": [...], "talent": [...]}'>${esc(importText)}</textarea>
    ${previewHtml}
    <div class="whhb-import-foot">
      <button type="button" class="whhb-btn is-primary" data-act="commit-import" ${preview?.ok ? "" : "disabled"}>
        <i class="fa-solid fa-check" aria-hidden="true"></i> ${importMode === "replace" ? "Заменить реестр" : "Импортировать и объединить"}
      </button>
    </div>
  </section>`;
}

export class HomebrewStudioApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-homebrew-studio",
    classes: ["warhammer-dbc", "wh-homebrew-studio"],
    window: { title: "Студия Хоумрулов · Warhammer DBC", icon: "fa-solid fa-flask", resizable: true },
    position: { width: 1020, height: 690 }
  };

  constructor(options = {}) {
    super(options);
    this._category = (options.category && HOMEBREW_CATEGORIES[options.category]) ? options.category : "archetype";
    this._search = "";
    this._selectedId = "";
    this._mode = "view";
    this._draft = null;
    this._isNew = false;
    this._importText = "";
    this._importMode = "merge";
    this._importPreview = null;
  }

  setCategory(cat) {
    if (!HOMEBREW_CATEGORIES[cat]) return;
    this._category = cat;
    this._selectedId = "";
    this._mode = "view";
    this._draft = null;
  }

  async _saveRegistry(nextReg) {
    if (!_isGM()) {
      globalThis.ui?.notifications?.warn("Редактировать хоумрулы мира может только ГМ.");
      return false;
    }
    registerHomebrewSetting();
    try {
      if (HOMEBREW_CATEGORY_ORDER.some(k => nextReg[k]?.length > MAX_ENTRIES_PER_CATEGORY)) {
        globalThis.ui?.notifications?.warn("В категории уже 500 записей. Сохранение отменено.");
        return false;
      }
      const normalized = normalizeHomebrewRegistry(nextReg);
      if (new TextEncoder().encode(exportHomebrewJson(normalized)).length > MAX_IMPORT_BYTES) {
        globalThis.ui?.notifications?.warn("Размер экспорта превысит 64 МБ. Сохранение отменено.");
        return false;
      }
      await globalThis.game.settings.set(HOMEBREW_NS, HOMEBREW_SETTING, normalized);
      return true;
    } catch (err) {
      console.error("warhammer-dbc | Ошибка сохранения хоумрулов:", err);
      globalThis.ui?.notifications?.error("Не удалось сохранить реестр хоумрулов.");
      return false;
    }
  }

  async _renderHTML() {
    await ensureStyle("homebrew");
    registerHomebrewSetting();

    const isGM = _isGM();
    const reg = readHomebrewRegistry();
    const cat = this._category;
    const rawList = reg[cat] || [];
    const visibleAll = isGM ? rawList : rawList.filter(e => e.enabled !== false);
    const q = this._search.trim().toLowerCase();
    const filtered = visibleAll.filter(e => _matchesQuery(cat, e, q));

    const selected = filtered.find(e => e.id === this._selectedId)
      || visibleAll.find(e => e.id === this._selectedId)
      || filtered[0]
      || null;
    this._selectedId = selected?.id || "";

    const tabsHtml = HOMEBREW_CATEGORY_ORDER.map(key => {
      const def = HOMEBREW_CATEGORIES[key];
      const cnt = isGM ? reg[key].length : reg[key].filter(e => e.enabled !== false).length;
      const active = key === cat;
      return `<button type="button" class="whhb-tab ${active ? "is-active" : ""}" data-cat="${esc(key)}" aria-selected="${active ? "true" : "false"}">
        <i class="${esc(def.icon)}" aria-hidden="true"></i><span>${esc(def.label)}</span><span class="whhb-count">${cnt}</span>
      </button>`;
    }).join("");

    const listHtml = filtered.length
      ? filtered.map(e => {
          const isSel = selected && e.id === selected.id && this._mode === "view";
          return `<div class="whhb-item ${isSel ? "is-selected" : ""} ${e.enabled ? "" : "is-disabled"}" data-select-id="${esc(e.id)}">
            <div class="whhb-item-main">
              <strong class="whhb-item-name">${esc(e.name)}</strong>
              <span class="whhb-item-sub">${esc(_entrySummary(cat, e))}</span>
            </div>
            <div class="whhb-item-meta">
              <span class="whhb-dot ${e.enabled ? "is-on" : "is-off"}" title="${e.enabled ? "Включён" : "Отключён"}"></span>
              ${isGM ? `<button type="button" class="whhb-ico-btn" data-act="toggle-entry" data-id="${esc(e.id)}" title="${e.enabled ? "Отключить" : "Включить"}"><i class="fa-solid ${e.enabled ? "fa-toggle-on" : "fa-toggle-off"}" aria-hidden="true"></i></button>` : ""}
            </div>
          </div>`;
        }).join("")
      : `<div class="whhb-list-empty">${q ? "По запросу ничего не найдено." : "Записей пока нет."}</div>`;

    const rightHtml = (this._mode === "edit" && isGM)
      ? _renderEditorForm(cat, this._draft || _defaultDraft(cat), this._isNew)
      : (this._mode === "import" && isGM)
        ? _renderImportPane(this._importText, this._importMode, this._importPreview)
        : _renderDossier(cat, selected, { isGM, targetActor: _controlledActor() });

    const totalCount = HOMEBREW_CATEGORY_ORDER.reduce(
      (acc, k) => acc + (isGM ? reg[k].length : reg[k].filter(x => x.enabled !== false).length), 0
    );

    return `<div class="whhb-shell">
      <header class="whhb-topbar">
        <div class="whhb-brand">
          <i class="fa-solid fa-flask" aria-hidden="true"></i>
          <div>
            <h2>Студия Хоумрулов</h2>
            <span>${isGM ? `Редактор мира · всего записей: ${totalCount}` : `Каталог хоумрулов мира (чтение) · доступно: ${totalCount}`}</span>
          </div>
        </div>
        <div class="whhb-top-actions">
          <button type="button" class="whhb-btn" data-act="export-json" title="Скопировать и скачать JSON-файл хоумрулов"><i class="fa-solid fa-file-export" aria-hidden="true"></i> Экспорт JSON</button>
          ${isGM ? `<button type="button" class="whhb-btn ${this._mode === "import" ? "is-primary" : ""}" data-act="open-import"><i class="fa-solid fa-file-import" aria-hidden="true"></i> Импорт JSON</button>` : `<span class="whhb-pill is-ro"><i class="fa-solid fa-lock" aria-hidden="true"></i> Только чтение</span>`}
        </div>
      </header>
      <nav class="whhb-tabs" role="tablist" aria-label="Категории хоумрулов">${tabsHtml}</nav>
      <div class="whhb-body">
        <aside class="whhb-list-pane">
          <div class="whhb-list-tools">
            <div class="whhb-search-box">
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <input type="search" class="whhb-search" value="${esc(this._search)}" placeholder="Поиск в категории…"/>
            </div>
            ${isGM ? `<button type="button" class="whhb-btn is-primary" data-act="create-new"><i class="fa-solid fa-plus" aria-hidden="true"></i> Создать</button>` : ""}
          </div>
          <div class="whhb-list-scroll">${listHtml}</div>
        </aside>
        <main class="whhb-detail-pane">${rightHtml}</main>
      </div>
    </div>`;
  }

  _replaceHTML(html, content) {
    const prevList = content.querySelector(".whhb-list-scroll")?.scrollTop || 0;
    const prevDet = content.querySelector(".whhb-detail-pane")?.scrollTop || 0;
    const act = document.activeElement;
    const refocusSel = (act instanceof HTMLInputElement && act.classList.contains("whhb-search"))
      ? ".whhb-search"
      : (act instanceof HTMLTextAreaElement && act.classList.contains("whhb-json-box") ? ".whhb-json-box" : "");
    const ss = refocusSel ? act.selectionStart : null;
    const se = refocusSel ? act.selectionEnd : null;

    content.innerHTML = html;

    const nextList = content.querySelector(".whhb-list-scroll");
    if (nextList && prevList > 0) nextList.scrollTop = prevList;
    const nextDet = content.querySelector(".whhb-detail-pane");
    if (nextDet && prevDet > 0) nextDet.scrollTop = prevDet;

    if (refocusSel) {
      const target = content.querySelector(refocusSel);
      target?.focus?.({ preventScroll: true });
      if (ss != null && se != null) {
        try { target?.setSelectionRange?.(ss, se); } catch { /* ignore */ }
      }
    }
  }

  _onRender() {
    const el = this.element;
    if (!el) return;

    el.querySelector(".whhb-search")?.addEventListener("input", ev => {
      const editor = el.querySelector('[data-form="homebrew-edit"]');
      if (editor && this._draft) {
        const fields = new FormData(editor);
        for (const f of HOMEBREW_CATEGORIES[this._category].fields) {
          const value = String(fields.get(f.key) ?? "");
          this._draft[f.key] = f.type === "lines" ? value.split(/\r?\n/) : value;
        }
        this._draft.enabled = fields.has("enabled");
        this._draft.source = String(fields.get("source") ?? "");
      }
      this._search = ev.currentTarget.value;
      this.render();
    });
    el.querySelector('[data-act="import-text"]')?.addEventListener("input", ev => {
      this._importText = ev.currentTarget.value;
      this._importPreview = this._importText.trim() ? parseHomebrewImportJson(this._importText) : null;
      this.render();
    });
    el.querySelector('[data-act="import-file"]')?.addEventListener("change", async ev => {
      const file = ev.currentTarget.files?.[0];
      if (!file) return;
      try {
        this._importText = await file.text();
        this._importPreview = parseHomebrewImportJson(this._importText);
        this.render();
      } catch (err) {
        globalThis.ui?.notifications?.error(`Не удалось прочитать файл: ${err.message}`);
      }
    });
    el.querySelector('[data-form="homebrew-edit"]')?.addEventListener("submit", ev => this._handleSaveForm(ev));

    el.querySelector(".whhb-shell")?.addEventListener("click", async ev => {
      const catBtn = ev.target.closest("[data-cat]");
      if (catBtn) { this.setCategory(catBtn.dataset.cat); return this.render(); }

      const modeBtn = ev.target.closest("[data-import-mode]");
      if (modeBtn) { this._importMode = modeBtn.dataset.importMode === "replace" ? "replace" : "merge"; return this.render(); }

      const actBtn = ev.target.closest("[data-act]");
      if (actBtn) return this._dispatchAction(actBtn.dataset.act, actBtn.dataset.id || "");

      const row = ev.target.closest("[data-select-id]");
      if (row) {
        this._selectedId = row.dataset.selectId;
        this._mode = "view";
        this._draft = null;
        this.render();
      }
    });
  }

  async _dispatchAction(act, id) {
    if (act === "export-json") return this._handleExport();
    if (act === "cancel-edit") { this._mode = "view"; this._draft = null; return this.render(); }
    if (!_isGM()) return;

    if (act === "open-import") { this._mode = this._mode === "import" ? "view" : "import"; return this.render(); }
    if (act === "create-new") { this._draft = _defaultDraft(this._category); this._isNew = true; this._mode = "edit"; return this.render(); }
    if (act === "edit-entry") {
      const entry = readHomebrewRegistry()[this._category]?.find(e => e.id === id);
      if (!entry) return;
      this._draft = { ...entry }; this._isNew = false; this._mode = "edit";
      return this.render();
    }
    if (act === "toggle-entry") {
      const reg = readHomebrewRegistry();
      const entry = reg[this._category]?.find(e => e.id === id);
      if (!entry) return;
      entry.enabled = !entry.enabled;
      entry.updatedAt = new Date().toISOString();
      if (await this._saveRegistry(reg)) this.render();
      return;
    }
    if (act === "duplicate-entry") {
      const reg = readHomebrewRegistry();
      const orig = reg[this._category]?.find(e => e.id === id);
      if (!orig) return;
      const copy = normalizeHomebrewEntry(this._category, { ...orig, id: "", name: `${orig.name} (копия)`, updatedAt: new Date().toISOString() }, {
        existingIds: new Set(reg[this._category].map(e => e.id))
      });
      if (!copy) return;
      reg[this._category].unshift(copy);
      if (await this._saveRegistry(reg)) {
        this._selectedId = copy.id;
        globalThis.ui?.notifications?.info(`Создана копия: «${copy.name}».`);
        this.render();
      }
      return;
    }
    if (act === "delete-entry") {
      const category = this._category;
      const orig = readHomebrewRegistry()[category]?.find(e => e.id === id);
      if (!orig) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: "Удалить хоумрул?" },
        content: `<p>Удалить запись <b>${esc(orig.name)}</b> из реестра мира?</p>`
      });
      if (!ok) return;
      const reg = readHomebrewRegistry();
      if (JSON.stringify(reg[category]?.find(e => e.id === id)) !== JSON.stringify(orig)) {
        return globalThis.ui?.notifications?.warn("Запись изменилась. Подтвердите удаление заново.");
      }
      reg[category] = reg[category].filter(e => e.id !== id);
      if (await this._saveRegistry(reg)) {
        this._selectedId = "";
        globalThis.ui?.notifications?.info(`Удалено: «${orig.name}».`);
        this.render();
      }
      return;
    }
    if (act === "instantiate-world") return this._instantiateItem(id, null);
    if (act === "instantiate-token") {
      const actor = _controlledActor();
      if (!actor) return globalThis.ui?.notifications?.warn("Выделите токен на сцене.");
      return this._instantiateItem(id, actor);
    }
    if (act === "commit-import" && this._importPreview?.ok) {
      const merged = combineHomebrewRegistries(readHomebrewRegistry(), this._importPreview.registry, this._importMode);
      if (await this._saveRegistry(merged)) {
        globalThis.ui?.notifications?.info(`${this._importMode === "replace" ? "Реестр заменён" : "Импорт объединён"}: ${this._importPreview.count} записей.`);
        this._importText = ""; this._importPreview = null; this._mode = "view";
        this.render();
      }
    }
  }

  async _handleSaveForm(ev) {
    ev.preventDefault();
    if (!_isGM()) return;
    const form = ev.currentTarget;
    const fd = new FormData(form);
    const cat = this._category;
    const raw = {
      id: this._isNew ? "" : (this._draft?.id || ""),
      enabled: form.querySelector('input[name="enabled"]')?.checked !== false,
      source: String(fd.get("source") || "").trim() || "Хоумрул мира",
      updatedAt: new Date().toISOString()
    };
    for (const f of HOMEBREW_CATEGORIES[cat].fields) {
      const v = fd.get(f.key);
      raw[f.key] = f.type === "lines" ? String(v || "").split(/\r?\n/) : String(v ?? "");
    }
    const reg = readHomebrewRegistry();
    const norm = normalizeHomebrewEntry(cat, raw, { existingIds: new Set(reg[cat].filter(e => e.id !== raw.id).map(e => e.id)) });
    if (!norm) return globalThis.ui?.notifications?.warn("Укажите название записи.");
    const idx = reg[cat].findIndex(e => e.id === norm.id);
    if (idx >= 0) reg[cat][idx] = norm;
    else reg[cat].unshift(norm);

    if (await this._saveRegistry(reg)) {
      this._selectedId = norm.id; this._mode = "view"; this._draft = null;
      globalThis.ui?.notifications?.info(`Сохранено: «${norm.name}».`);
      this.render();
    }
  }

  async _instantiateItem(id, targetActor) {
    if (!_isGM()) return;
    const entry = readHomebrewRegistry()[this._category]?.find(e => e.id === id);
    const payload = entry ? buildFoundryItemDataFromHomebrew(this._category, entry) : null;
    if (!payload) return;
    try {
      if (targetActor) {
        const created = await targetActor.createEmbeddedDocuments("Item", [payload]);
        globalThis.ui?.notifications?.info(`Выдано на «${targetActor.name}»: ${created?.[0]?.name || payload.name}.`);
      } else {
        const created = await Item.create(payload);
        globalThis.ui?.notifications?.info(`Создан предмет мира: ${created?.name || payload.name}.`);
        created?.sheet?.render?.({ force: true });
      }
    } catch (err) {
      console.error("warhammer-dbc | instantiate homebrew item:", err);
      globalThis.ui?.notifications?.error("Не удалось создать предмет Foundry.");
    }
  }

  async _handleExport() {
    const json = exportHomebrewJson(readHomebrewRegistry());
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(json); copied = true; }
    } catch { /* ignore */ }
    try {
      const filename = "warhammer-dbc-homebrew.json";
      if (typeof globalThis.foundry?.utils?.saveDataToFile === "function") {
        globalThis.foundry.utils.saveDataToFile(json, "application/json", filename);
      } else if (typeof globalThis.saveDataToFile === "function") {
        globalThis.saveDataToFile(json, "application/json", filename);
      } else if (typeof document !== "undefined") {
        const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err) {
      console.warn("warhammer-dbc | exportHomebrewJson download:", err);
    }
    globalThis.ui?.notifications?.info(copied ? "Хоумрулы экспортированы в файл и скопированы в буфер обмена." : "Хоумрулы экспортированы в JSON-файл.");
  }
}

/** Открыть окно «Студия Хоумрулов» (singleton) на выбранной категории. */
export function openHomebrewStudio(initialCategory = "archetype") {
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-homebrew-studio");
  if (existing instanceof HomebrewStudioApp) {
    if (initialCategory) existing.setCategory(initialCategory);
    existing.render({ force: true });
    existing.bringToFront?.();
    return existing;
  }
  const app = new HomebrewStudioApp({ category: initialCategory });
  app.render({ force: true });
  return app;
}
