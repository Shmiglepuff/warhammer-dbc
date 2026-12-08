// module/automation/apps/hotbar-macros.mjs
// Фасад (pure barrel) Hotbar Drag-and-Drop (`hotbarDrop`), безопасной генерации макросов и Scene Controls:
//   • hotbar/spec-builder.mjs — чистый билдер спецификаций макросов и предикат перехвата drop
//   • hotbar/executors.mjs    — runtime-исполнители макросов (оружие, навыки, силы, препараты, действия)
//   • hotbar/hooks.mjs        — регистрация хуков `getSceneControlButtons` и `hotbarDrop`

export {
  CUSTOM_ACTION_SPECS,
  parseItemUuid,
  isHandledHotbarDrop,
  buildHotbarMacroSpec
} from "./hotbar/spec-builder.mjs";

export {
  resolveActorForMacro,
  executeWeaponMacro,
  executeSkillMacro,
  executePowerMacro,
  executeDrugMacro,
  executeItemMacro,
  executeCustomAction
} from "./hotbar/executors.mjs";

export {
  addSceneControlTools,
  registerSceneControlButtons,
  registerHotbarMacros
} from "./hotbar/hooks.mjs";
