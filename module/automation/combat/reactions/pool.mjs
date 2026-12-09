// module/automation/combat/reactions/pool.mjs
// Тонкий фасад типизированных пулов Реакций:
//   • capacity.mjs   — расчёт максимального пула Реакций (расы, таланты, AE, Ярость)
//   • spend-math.mjs — чистая математика списания слотов и проверки Ярости
//   • state-sync.mjs — хранение, сброс и синхронизация пула с монотонным `seq`

export {
  isFrenziedActor,
  actorHasBattleRage,
  isReactionBlockedByCondition,
  readExtraReactionBonuses,
  calcDetailedReactions
} from "./capacity.mjs";

export {
  spendTypedReaction,
  checkFrenzyReactionBlock
} from "./spend-math.mjs";

export {
  getTypedReactions,
  resetTypedReactions,
  consumeActorReaction,
  checkTypedReactionAvailable,
  guardAndConsumeReactionOnClick,
  registerReactionHooks
} from "./state-sync.mjs";
