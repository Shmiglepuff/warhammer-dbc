// module/automation/combat/chat-actions.mjs
// Фасад (pure barrel) интерактивных боевых действий в чат-карточках warhammer-dbc:
//   • card-parser.mjs    — разбор порогов, провалов, типа карточки и корреляция урона
//   • rerolls.mjs        — таланты бесплатного переброса и трекинг лимитов
//   • psy-defense.mjs    — усиленный встречный психотест и «Отринуть Ведьму»
//   • fear.mjs           — Аура Страха и расчёт теста Страха / Шока
//   • counter-attack.mjs — Контратака (−10, 1/Раунд) после успешного Парирования
//   • inject.mjs         — хуки createChatMessage и renderChatMessageHTML

export {
  parseThresholdFromCardText,
  isFailedRollCard,
  correlateDamageMessageToSnapshot,
  detectCardKind
} from "./chat-actions/card-parser.mjs";

export {
  REROLL_TALENTS,
  isRerollAvailable,
  markRerollUsed,
  resetRerollUsage,
  detectRerollCandidates,
  executeTalentReroll
} from "./chat-actions/rerolls.mjs";

export {
  buildEnhancedPsyOpposedData,
  rollEnhancedPsyOpposed,
  rollDenyTheWitch
} from "./chat-actions/psy-defense.mjs";

export {
  extractActorFearRating,
  resolveFearTest,
  requestFearTestCard
} from "./chat-actions/fear.mjs";

export {
  hasCounterAttack,
  isCounterAttackAvailable,
  resetCounterAttackUsage,
  computeCounterAttackThreshold,
  performCounterAttack
} from "./chat-actions/counter-attack.mjs";

export {
  registerChatActions
} from "./chat-actions/inject.mjs";
