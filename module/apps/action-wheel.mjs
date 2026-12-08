// module/apps/action-wheel.mjs
// Тонкий фасад Колеса действий (тактическое радиальное меню токена).
// Декомпозирован в module/apps/action-wheel/*.mjs.

export { shipArcAngles, showShipWeaponArc } from "./action-wheel/canvas-overlays.mjs";
export { closeWheel, openWheel, registerActionWheel } from "./action-wheel/controller.mjs";
