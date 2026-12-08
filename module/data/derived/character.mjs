// module/data/derived/character.mjs
// Тонкий публичный фасад: реэкспортирует все предикаты и оркестратор производных данных персонажа.

export {
  feudalCarryBonusForActor,
  miningFatigueThreshold,
  fatiguePenaltyForActor,
  armorTrainingFits,
  _hasChaosPatron,
  hasAncientMastery
} from "./character/predicates.mjs";

export {
  DERIVED_ACTOR_PROVIDERS,
  registerDerivedActorProvider,
  prepareCharacterData
} from "./character/index.mjs";
