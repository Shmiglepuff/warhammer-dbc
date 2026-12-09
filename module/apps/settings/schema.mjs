// module/apps/settings/schema.mjs
// Тонкий фасад декларативной схемы настроек Warhammer DBC.
// Декомпозирован в schema-sections, schema-items-client, schema-items-world и schema-logic.

export {
  SETTINGS_NS,
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  SEEDER_LABELS
} from "./schema-sections.mjs";

export {
  SETTING_ITEMS,
  SETTING_MAP,
  coerceSettingValue,
  isSettingModified,
  filterSettings,
  computeSettingsStats,
  isPresetActive
} from "./schema-logic.mjs";
