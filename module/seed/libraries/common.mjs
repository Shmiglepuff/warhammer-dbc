// module/seed/libraries/common.mjs
// Тонкий фасад общих утилит сидеров библиотек:
//   • sync-keys.mjs        — таблицы ключей синхронизации, переименования и книжные корни
//   • diff-helpers.mjs     — сравнение полей, канонические эффекты (с -= удалением) и slug
//   • pack-ops.mjs         — блокировки паков, батч-записи и иерархии папок
//   • fill-mod-library.mjs — универсальный заливщик библиотек модификаций/талантов/черт

export {
  seedLog,
  BOOK_FOLDER_NAMES,
  BOOK_ROOT_STRIP_BY_NAME,
  CATALOG_WATCH_FILES,
  WEAPON_SYNC_KEYS,
  AMMO_SYNC_KEYS,
  GEAR_SYNC_KEYS,
  ARMOR_SYNC_KEYS,
  MOD_SYNC_KEYS,
  TALENT_SYNC_KEYS,
  TRAIT_SYNC_KEYS,
  MUTATION_SYNC_KEYS,
  IMPLANT_SYNC_KEYS,
  SHIP_COMPONENT_SYNC_KEYS,
  TECH_POWER_SYNC_KEYS,
  SHIELD_SYNC_KEYS,
  CARGO_SYNC_KEYS,
  VE_SYNC_KEYS,
  VT_SYNC_KEYS,
  SC_SYNC_KEYS,
  RENAMES,
  CONDITIONAL_RENAMES
} from "./sync-keys.mjs";

export {
  _valEqual,
  _canonicalEffects,
  _diffEffects,
  _applyEffectsPatch,
  _diffSystemFields,
  _withSlug
} from "./diff-helpers.mjs";

export {
  withUnlockedPack,
  _folderChainNames,
  _normalizeWantPath,
  _matchesWantPath,
  _unlockPack,
  _batchCreate,
  _batchUpdate,
  _applyRenames,
  _rankCanonicalDocs,
  _ensureWeaponFolder,
  _purgeMalformedFolders,
  _purgeEmptyFolders,
  _indexMissing
} from "./pack-ops.mjs";

export { _fillModLibrary } from "./fill-mod-library.mjs";
