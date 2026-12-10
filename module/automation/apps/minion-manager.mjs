// module/automation/apps/minion-manager.mjs
// Фасад (pure barrel) Менеджера Миньонов и Кибермастифов (Owner ↔ Minion Linker & Tactical Console):
//   • minions/links.mjs      — привязка/отвязка, резолв UUID и глобальная очистка удалённых ссылок
//   • minions/rules.mjs      — лимиты стаи Загонщика, Лояльность Знати и правила зверей Экзодита
//   • minions/initiative.mjs — расчёт и синхронизация общей инициативы в Combat Tracker
//   • minions/view.mjs       — ApplicationV2 UI (ленивая сборка, безопасно в Node.js)

export { canEditActor } from "../core/actor-access.mjs";

export {
  ROLE_LABELS,
  getLinkedMinions,
  linkMinion,
  unlinkMinion,
  setMinionInitiativeSync,
  setMinionRole,
  resolveMinionActor,
  pruneDeletedMinionLinks,
  registerMinionCleanupHooks
} from "./minions/links.mjs";

export {
  homeworldMinionLoyaltyBonus,
  effectiveMinionLoyalty,
  calcOwnerReactions,
  validateZagonshchikPackLimits,
  isExoditeOwner,
  isBeastMinion,
  getEffectiveMinionTraits,
  evaluateExoditeBeastMinions,
  applyExoditeBeastSuppression,
  restoreExoditeBeastSuppression
} from "./minions/rules.mjs";

export {
  computeSharedInitiativeOrder,
  syncPackInitiativeInCombat
} from "./minions/initiative.mjs";

export {
  createMinionManagerClass,
  openMinionManager
} from "./minions/view.mjs";
