// module/apps/hud.mjs
// Тонкий фасад боевого HUD Warhammer DBC. Декомпозирован в module/apps/hud/*.mjs.

export { handWeaponIds } from "../combat/hand-shield.mjs";
export { PSY_TARGETED, UNARMED_STRIKES, gunMeleeStrike, hudActor } from "./hud/model.mjs";
export { openSheet } from "./hud/wire.mjs";
export { refreshHUD, initHUD } from "./hud/lifecycle.mjs";
