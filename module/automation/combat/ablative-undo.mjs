// module/automation/combat/ablative-undo.mjs
// Тонкий фасад (pure barrel) подсистемы временных аблативных Ран и отката урона (Undo Damage):
//   • ablative/layers.mjs       — слои аблативных Ран, AE-пул и reconcileAeAblativeUsed
//   • ablative/snapshots.mjs    — кольцевой буфер снимков, TTL-кэш preUpdate и атомарный откат
//   • ablative/interception.mjs — перехват клика урона и preUpdateActor-поглощение
//   • ablative/hooks.mjs        — идемпотентная регистрация хуков Foundry

export {
  reconcileAeAblativeUsed,
  getAblativeLayers,
  getAeAblativeRemaining,
  totalAblativeWounds,
  addAblativeLayer,
  removeAblativeLayer,
  expireAblativeLayers,
  consumeAblativeLayers,
  consumeAllAblativePools
} from "./ablative/layers.mjs";

export {
  MAX_UNDO_SNAPSHOTS,
  registerRecentSnapshot,
  getRecentSnapshots,
  claimRecentSnapshotByName,
  clearRecentSnapshots,
  captureActorDamageState,
  getDamageSnapshots,
  getLatestDamageSnapshot,
  getPendingSnapshot,
  appendSnapshotRing,
  recordDamageSnapshot,
  recordActionUndoSnapshot,
  popDamageSnapshot,
  undoDamageFromSnapshot,
  undoLastCombatAction
} from "./ablative/snapshots.mjs";

export {
  estimateNetDamageForTarget,
  installAblativeChatInterception,
  interceptApplyDamageClick,
  interceptWoundLossWithAblative,
  applyAblativeInterceptionToChanges
} from "./ablative/interception.mjs";

export {
  consumeDamageWithAblative,
  registerAblativeHooks
} from "./ablative/hooks.mjs";
