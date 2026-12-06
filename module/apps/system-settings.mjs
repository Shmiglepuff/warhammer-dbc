// module/apps/system-settings.mjs
// Публичный фасад окна «Настройки Warhammer DBC».
export { WarhammerSettingsApp, openSystemSettings, registerSystemSettingsUI } from "./settings/app.mjs";
export {
  SETTINGS_NS,
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  SETTING_ITEMS,
  SETTING_MAP,
  SEEDER_LABELS,
  coerceSettingValue,
  isSettingModified,
  filterSettings,
  computeSettingsStats,
  isPresetActive
} from "./settings/schema.mjs";
