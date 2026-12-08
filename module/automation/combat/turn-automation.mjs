// module/automation/combat/turn-automation.mjs
// Тонкий фасад (pure barrel) автоматизации черт и состояний на границах хода боя:
//   • turn/regeneration.mjs — Regeneration (X) / Haemonculus regen и подавление огнём/кислотой/варпом
//   • turn/immunities.mjs   — Stuff of Nightmares и иммунитет Ярости к Оглушению
//   • turn/undying.mjs      — обратный отсчёт Undying (1d10 раундов)
//   • turn/hooks.mjs        — оркестрация начала/конца хода и идемпотентные хуки Foundry

export { evalD100Test } from "../core/rules-math.mjs";

export {
  isUndyingExpired,
  actorHasUndying,
  resolveUndyingStatus
} from "./turn/undying.mjs";

export {
  getRegenerationRating,
  suppressRegeneration,
  clearRegenerationSuppression,
  detectRegenSuppressingDamage,
  resolveRegenerationTick
} from "./turn/regeneration.mjs";

export {
  actorHasStuffOfNightmares,
  sanitizeStuffOfNightmaresChanges,
  sanitizeFrenzyStunChanges,
  resolveFrenzyStunClear,
  resolveStuffOfNightmares
} from "./turn/immunities.mjs";

export {
  resolveActorByName,
  handleTurnStartAutomation,
  handleTurnEndAutomation,
  registerTurnAutomation
} from "./turn/hooks.mjs";
