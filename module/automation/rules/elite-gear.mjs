// module/automation/rules/elite-gear.mjs
// Фасад (pure barrel) кастомного элитного архетипа «Загонщик» и авто-выдачи стартового снаряжения:
//   • elite/zagonshchik.mjs     — реэкспорт ZAGONSHCHIK_ELITE / CUSTOM_ELITES, билдеры и регистрация
//   • elite/compendium-seed.mjs — идемпотентная заливка кастомных элиток в компендиумы Foundry
//   • elite/gear-parser.mjs     — парсер строк снаряжения и резолвер по компендиумам
//   • elite/gear-grant.mjs      — выдача найденного снаряжения актору с дедупликацией имплантов

export {
  ZAGONSHCHIK_ELITE,
  COLD_TRADER_ELITE,
  CUSTOM_ELITES,
  buildEliteTraitItems,
  buildEliteTalentItems,
  registerCustomElites
} from "./elite/zagonshchik.mjs";

export {
  seedCustomElitesToCompendiums
} from "./elite/compendium-seed.mjs";

export {
  extractGearQuality,
  parseGearTokens,
  normalizeGearName,
  resolveGearFromPacks
} from "./elite/gear-parser.mjs";

export {
  grantResolvedEliteGear
} from "./elite/gear-grant.mjs";
