// module/automation/combat/two-weapon.mjs
// Тонкий фасад (pure barrel) подсистемы боя двумя оружиями, Rapid Reload и Quick Draw:
//   • two-weapon/classifiers.mjs — единые классификаторы оружия (реэкспорт из core/rules-math.mjs)
//   • two-weapon/rules.mjs       — штрафы парного боя, перезарядка, выхватывание и расчёт порога
//   • two-weapon/dialog.mjs      — DialogV2 и выполнение парной атаки

export {
  isMeleeWeapon,
  isRangedWeapon,
  isPistolWeapon,
  isThrownWeapon,
  isKnifeWeapon,
  isSwordWeapon,
  isFistOrUnarmedWeapon,
  isOneHandedWeapon
} from "./two-weapon/classifiers.mjs";

export {
  calcTwoWeaponPenalty,
  reloadActionCost,
  canQuickDraw,
  collectTwoWeaponPairs,
  validateRangedAttackReady,
  computeTwoWeaponAttackThreshold
} from "./two-weapon/rules.mjs";

export {
  openTwoWeaponDialog
} from "./two-weapon/dialog.mjs";
