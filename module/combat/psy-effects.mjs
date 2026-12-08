// module/combat/psy-effects.mjs
// Тонкий фасад движка оценки и применения эффектов психосил (реэкспорт из module/combat/psy/*).

export { evaluatePsyEffects } from "./psy/evaluate.mjs";
export { resolvePsyDurationRounds } from "./psy/duration.mjs";
export { hasPsyBuffEffect, buildPsyActiveEffectData } from "./psy/active-effect.mjs";
export { buildPsySummaryChips, buildPsyActionButtonsHtml } from "./psy/ui-chips.mjs";
export { applyPsyEffectToActor } from "./psy/apply.mjs";
export { dispatchPsyApply, registerPsySocketHandler } from "./psy/relay.mjs";
export {
  psySustainedTestModProvider,
  psySustainedAttackCtxProvider,
  psySustainedRollFxProvider,
  registerPsyProviders
} from "./psy/providers.mjs";
