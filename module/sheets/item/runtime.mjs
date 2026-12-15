// module/sheets/item/runtime.mjs
// Базовый ленивый бандл листа предмета; тяжёлые модули корабельных/космических узлов
// и конструкторов психосил/техночудес догружаются адресно по item.type.

export { buildItemHeader, applyQualityReminders, wrapIxFields } from "./header-chrome.mjs";
export { applyCombatContext } from "./context-combat.mjs";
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

const SHIP_SPACE_TYPES = new Set(["component", "cargo", "torpedo", "celestialBody"]);
let _shipSpaceMod = null, _psyCtorMod = null, _techCtorMod = null;

/** Адресная ленивая подгрузка тяжёлых подмодулей по типу предмета. */
export async function ensureItemTypeAddon(type) {
  if (SHIP_SPACE_TYPES.has(type)) return (_shipSpaceMod ??= await import("./context-ship-space.mjs"));
  if (type === "psychicPower") return (_psyCtorMod ??= await import("./psy-constructor.mjs"));
  if (type === "techPower") return (_techCtorMod ??= await import("./tech-constructor.mjs"));
  return null;
}

export async function applyShipSpaceContext(item, context) {
  if (!SHIP_SPACE_TYPES.has(item?.type)) return;
  const m = await ensureItemTypeAddon(item.type);
  m?.applyShipSpaceContext?.(item, context);
}

export function getLoadedItemAddons() {
  return {
    preparePsyConstructorContext: _psyCtorMod?.preparePsyConstructorContext,
    prepareTechConstructorContext: _techCtorMod?.prepareTechConstructorContext,
    bindPsyConstructorListeners: _psyCtorMod?.bindPsyConstructorListeners,
    bindTechConstructorListeners: _techCtorMod?.bindTechConstructorListeners
  };
}
