// module/automation/rules/talent-pack.mjs
// Фасад (pure barrel) расширенного пакета механик талантов и провайдеров автоматизации:
//   • talents/extra-mech.mjs — расширенный реестр EXTRA_TALENT_MECH (40+ записей)
//   • talents/helpers.mjs    — Dark Sight (реэкспорт из core/rules-math.mjs), Brutal Charge и формулы кубов
//   • talents/providers.mjs  — провайдеры TEST_MOD / ATTACK_CTX / ROLL_FX / PSY_FX и registerTalentPack

export { EXTRA_TALENT_MECH } from "./talents/extra-mech.mjs";

export {
  hasDarkSightUniversal,
  extractBrutalChargeBonus,
  rollBonusDiceFormula,
  upgradeToggleDiceFormulas
} from "./talents/helpers.mjs";

export {
  wdaTestModProvider,
  wdaAttackCtxProvider,
  wdaRollFxProvider,
  wdaPsyFxProvider,
  registerTalentPack
} from "./talents/providers.mjs";
