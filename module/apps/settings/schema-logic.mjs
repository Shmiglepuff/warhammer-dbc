// module/apps/settings/schema-logic.mjs
// Композиция списка настроек и чистая логика приведения типов, поиска, статистики и пресетов.

import { SETTINGS_SECTIONS } from "./schema-sections.mjs";
import { CLIENT_SETTING_ITEMS } from "./schema-items-client.mjs";
import { WORLD_SETTING_ITEMS } from "./schema-items-world.mjs";

export const SETTING_ITEMS = Object.freeze([
  ...CLIENT_SETTING_ITEMS,
  ...WORLD_SETTING_ITEMS
]);

export const SETTING_MAP = Object.freeze(
  Object.fromEntries(SETTING_ITEMS.map(item => [item.key, item]))
);

/** Нормализовать значение настройки с учётом её типа. */
export function coerceSettingValue(item, raw) {
  if (!item) return raw;
  if (item.valueType === "boolean") {
    if (typeof raw === "boolean") return raw;
    return raw === "true" || raw === 1 || raw === "1";
  }
  if (item.valueType === "number") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : item.default;
  }
  return raw == null ? String(item.default ?? "") : String(raw);
}

/** Сравнить текущее значение настройки со значением по умолчанию. */
export function isSettingModified(item, value) {
  return coerceSettingValue(item, value) !== coerceSettingValue(item, item.default);
}

/** Фильтровать настройки по поисковой строке и/или признаку «только изменённые». */
export function filterSettings(values, { query = "", onlyModified = false, isGM = true } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  return SETTING_ITEMS.filter(item => {
    if (onlyModified && !isSettingModified(item, values[item.key])) return false;
    if (!tokens.length) return true;
    const haystack = `${item.label} ${item.desc} ${item.keywords || ""} ${item.key}`.toLowerCase();
    return tokens.every(tok => haystack.includes(tok));
  }).map(item => ({
    ...item,
    locked: item.scope === "world" && !isGM
  }));
}

/** Посчитать число изменённых настроек по разделам и в целом. */
export function computeSettingsStats(values) {
  const bySection = Object.fromEntries(SETTINGS_SECTIONS.map(s => [s.id, { total: 0, modified: 0 }]));
  let totalModified = 0;
  let clientModified = 0;
  let worldModified = 0;
  for (const item of SETTING_ITEMS) {
    const mod = isSettingModified(item, values[item.key]);
    bySection[item.section].total++;
    if (mod) {
      bySection[item.section].modified++;
      totalModified++;
      if (item.scope === "client") clientModified++;
      else worldModified++;
    }
  }
  return { bySection, totalModified, clientModified, worldModified };
}

/** Проверить, совпадают ли текущие значения с конкретным пресетом. */
export function isPresetActive(preset, values) {
  if (!preset?.values) return false;
  return Object.entries(preset.values).every(([key, target]) => {
    const item = SETTING_MAP[key];
    return item ? coerceSettingValue(item, values[key]) === coerceSettingValue(item, target) : false;
  });
}
