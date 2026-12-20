// module/apps/gm-console/adapter.mjs
// Тонкий фасад SystemAdapter для warhammer-dbc (навыки/проверки, действия, встроенные таблицы 40k).

export {
  resolveSkillKey,
  resolveStatusId,
  getPartyActors,
  computeSkillInfo,
  getHeroCardData,
  getSkillsList,
  rollSkillCheck,
  verifyCheckMessage
} from "./adapter-skills.mjs";

export {
  applyDamage,
  applyHealing,
  getConditions,
  toggleCondition,
  getAwardFields,
  grantAward,
  extractLootFromActor,
  IMPROV_TIERS_40K,
  createImprovNpc,
  getPlayerPaletteEntries,
  getCombatantMiniStatblock,
  transferPartyToScene
} from "./adapter-actions.mjs";

export {
  BUILTIN_TABLES_40K,
  rollBuiltin40kTable
} from "./adapter-tables.mjs";
