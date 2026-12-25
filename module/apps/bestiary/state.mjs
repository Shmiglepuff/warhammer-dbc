// module/apps/bestiary/state.mjs
// Состояние, фильтрация и общие утилиты «Кузницы Бестиария».

import { forgeCatalog, FORGE_THREATS } from "../../constants/bestiary-forge.mjs";
import { scaleBestiaryRecord } from "../bestiary-engine.mjs";
import { sfDefaults } from "../ship-forge.mjs";
import { esc } from "../../helpers/html.mjs";

export const NS = "warhammer-dbc";
export const LIST_STEP = 150;
export const roman = value => ["0", "I", "II", "III", "IV", "V", "VI"][Number(value)] || "I";
export const number = value => Number(value) || 0;
export const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11) ? one : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? few : many;

export const CHARS = [
  ["ws", "WS", "Мастерство"], ["bs", "BS", "Меткость"], ["s", "S", "Сила"], ["t", "T", "Стойкость"], ["ag", "A", "Ловкость"],
  ["int", "I", "Интеллект"], ["per", "P", "Восприятие"], ["wp", "W", "Воля"], ["fel", "F", "Общительность"], ["inf", "Inf", "Влияние"]
];
export const THREAT_SHORT = { 1: "Мелкая", 2: "Рядовая", 3: "Обученная", 4: "Элитная", 5: "Мастерская", 6: "Легендарная" };

let CATALOG;
let BROWSE;

export function initialState(options = {}) {
  return {
    tab: options.tab || "catalog", query: "", faction: "", origin: "", role: "", threat: 0, source: "forge",
    limit: LIST_STEP, openFactions: new Set(), selectedId: "marine:loyal:line", variants: {},
    detailThreat: 0, detailName: "", count: 1, variance: true, busy: false, kit: null,
    generated: [], sf: sfDefaults(),
    gen: { faction: "", origin: "", role: "", threat: 0, count: 4, name: "", seed: "", variance: true, placeToken: false, preset: "squad" }
  };
}

export function catalog() {
  CATALOG ||= forgeCatalog();
  return CATALOG;
}

/** Каталог для просмотра: варианты одного шаблона (роль × подфракция) сведены в одну запись. */
export function browse() {
  if (BROWSE) return BROWSE;
  const out = [], byTemplate = new Map();
  for (const entry of catalog()) {
    if (!entry.templateId) { out.push(entry); continue; }
    let t = byTemplate.get(entry.templateId);
    if (!t) {
      t = {
        id: entry.templateId, template: true, name: entry.templateName, faction: entry.faction, subfaction: entry.family,
        role: entry.role, threat: entry.threat, forge: true, img: entry.img, tokenImg: entry.tokenImg, thumbImg: entry.thumbImg, variants: []
      };
      byTemplate.set(entry.templateId, t);
      out.push(t);
    }
    t.variants.push(entry);
  }
  for (const t of byTemplate.values()) {
    t.search = `${t.name} ${t.faction} ${t.subfaction} ${t.role} ${t.variants.map(v => `${v.variantLabel} ${v.variantGroup}`).join(" ")}`.toLowerCase();
  }
  BROWSE = out;
  return BROWSE;
}

export function byId(id) {
  return browse().find(entry => entry.id === id)
    || catalog().find(entry => entry.id === id)
    || browse().find(entry => entry.forge)
    || browse()[0];
}

/** Выбранный вариант шаблона (или сама запись, если это не шаблон). */
export function variantOf(state, entry) {
  if (!entry?.template) return entry;
  return entry.variants.find(v => v.id === state.variants[entry.id]) || entry.variants[0];
}

export function options(values, current, empty = "") {
  return `${empty ? `<option value="">${esc(empty)}</option>` : ""}${values.map(value => {
    const v = typeof value === "object" ? value.value : value;
    const label = typeof value === "object" ? value.label : value;
    return `<option value="${esc(v)}" ${String(v) === String(current) ? "selected" : ""}>${esc(label)}</option>`;
  }).join("")}`;
}

export function threatOptions(current, any = false) {
  return options(FORGE_THREATS.map(t => ({ value: t.value, label: t.label })), current, any ? "Любая угроза" : "");
}

export function seg(name, value, label, current) {
  return `<button type="button" data-action="${esc(name)}" data-value="${esc(value)}" class="${String(value) === String(current) ? "on" : ""}">${esc(label)}</button>`;
}

export function sourceMatch(state, entry) {
  return state.source === "all" || (state.source === "classic" ? entry.classic : entry.forge);
}

export function queryMatch(entry, query) {
  return !query || entry.search?.includes(query) || `${entry.name} ${entry.faction} ${entry.subfaction} ${entry.role}`.toLowerCase().includes(query);
}

/** Всё, что проходит источник, угрозу, роль и поиск — основа для счётчиков дерева. */
export function baseFiltered(state) {
  const query = state.query.trim().toLowerCase();
  return browse().filter(entry => sourceMatch(state, entry)
    && (!state.threat || entry.threat === state.threat)
    && (!state.role || entry.role === state.role)
    && queryMatch(entry, query));
}

export function filteredCatalog(state) {
  return baseFiltered(state).filter(entry => (!state.faction || entry.faction === state.faction) && (!state.origin || entry.subfaction === state.origin));
}

export function selectedEntry(state) {
  return byId(state.selectedId);
}

export function selectedBase(state) {
  return variantOf(state, selectedEntry(state));
}

export function selectedRecord(state) {
  const record = selectedBase(state);
  return scaleBestiaryRecord(record, { threat: state.detailThreat || record.threat, name: state.detailName, variance: false });
}

/** «Тактический десантник · Тёмные Ангелы» внутри группы «Тёмные Ангелы» → «Тактический десантник». */
export function shortName(entry) {
  const sub = entry.subfaction;
  return sub && entry.name.endsWith(` · ${sub}`) ? entry.name.slice(0, -(sub.length + 3)) : entry.name;
}
