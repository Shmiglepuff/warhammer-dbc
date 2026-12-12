// module/sheets/item/runtime.mjs
// Единый ленивый бандл подсистем листа предмета (~420 КБ, 19 файлов: звёздные тела,
// грузы корабля, кибер-ноосфера, конструкторы психосил/техночудес). Подгружается
// ровно один раз при первом открытии любого листа предмета.

export { buildItemHeader, applyQualityReminders, wrapIxFields } from "./header-chrome.mjs";
export { applyCombatContext } from "./context-combat.mjs";
export { applyShipSpaceContext } from "./context-ship-space.mjs";
export { applyCharacterContext } from "./context-character.mjs";
export { applyCyberContext } from "./context-cyber.mjs";
export { bindCombatFieldMode, bindCombatListeners } from "./listeners-combat.mjs";
export {
  assembleTorpedo,
  applyItemSkinToWindow,
  bindItemSkinListeners,
  bindShipQualityListeners,
  bindMetaListeners
} from "./listeners-meta.mjs";
