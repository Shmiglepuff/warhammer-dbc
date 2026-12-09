// module/combat/damage.mjs
// Тонкий фасад подсистемы применения урона (реэкспорт всех публичных API из module/combat/damage/*).

export { evaluateDistortionShield } from "./damage/shield-roll.mjs";
export { vehicleSideFrom } from "./damage/absorption.mjs";
export { applyDamageToActor, registerAblativeDamageConsumer } from "./damage/apply-character.mjs";
export { applyVolleyToHorde } from "./damage/apply-horde.mjs";
export { applyDamageToToken, registerDamageRelay, damageCandidates } from "./damage/relay.mjs";
export { showApplyDamageDialog } from "./damage/dialog.mjs";
