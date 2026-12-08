// module/automation/combat/reaction-tracker.mjs
// Тонкий фасад (pure barrel) типизированных Реакций, штрафов Усталости и точной защиты:
//   • reactions/pool.mjs          — пулы Реакций, списание, права и блокировка гонок
//   • reactions/fatigue.mjs       — каноничные штрафы Усталости (вкл. Добывающий мир)
//   • reactions/defense-score.mjs — калькулятор лучшей защиты (Уклонение / Парирование / Вираж)

export { SKILL_RANK_BONUS } from "../core/rules-math.mjs";

export {
  isFrenziedActor,
  actorHasBattleRage,
  isReactionBlockedByCondition,
  calcDetailedReactions,
  spendTypedReaction,
  getTypedReactions,
  resetTypedReactions,
  consumeActorReaction,
  checkTypedReactionAvailable,
  guardAndConsumeReactionOnClick,
  registerReactionHooks
} from "./reactions/pool.mjs";

export {
  evaluateFatiguePenalty
} from "./reactions/fatigue.mjs";

export {
  STANCE_DEFENSE_MODS,
  BALANCE_PARRY_MOD,
  computeAccurateDefenseScores,
  chooseAccurateBestDefense
} from "./reactions/defense-score.mjs";
