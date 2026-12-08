// module/combat/auto-combat.mjs
// Тонкий фасад Боевого Режиссёра (реэкспорт из module/combat/auto-combat/*).

export {
  eldarAgilityRanks,
  calcMaxAP,
  calcMaxReactions,
  actionCostForRof,
  getCombatantForActor,
  getTurnBudget,
  setTurnBudget,
  resetTurnBudget,
  runWithoutAPSpend,
  spendAP,
  spendReaction
} from "./auto-combat/budget.mjs";

export { maybeMarkDefeated } from "./auto-combat/defeated.mjs";

export {
  computeRemainingHits,
  chooseBestDefense,
  isAutoCombatResolveOn,
  saveAttackResolution,
  extractAttackHits,
  handleDefenseFromCard,
  autoResolveAttackMessage
} from "./auto-combat/resolution.mjs";

export { executeQuickAttack } from "./auto-combat/quick-attack.mjs";

export { registerAutoCombat } from "./auto-combat/hooks.mjs";
