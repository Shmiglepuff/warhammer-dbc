// module/sheets/star-system/runtime.mjs
// Единый ленивый бандл подсистем листа звёздной системы (~185+ КБ, включая 156 КБ
// генератора аномалий/встреч star-system.mjs и диалоги колоний/генерации).

export { worldNames } from "../../constants/star-view.mjs";
export { generateAnomaly, generateEncounter } from "../../constants/star-system.mjs";
export { completeSystem } from "../../apps/sector-system.mjs";
export { buildStarSystemContext } from "./context-orbit.mjs";
export {
  colonyDevKey,
  openColonizeDialog,
  openExtractiumDialog,
  destroyCivilization,
  openColonyDevDialog
} from "./colony-dialog.mjs";
export { openCreateBodyDialog, openGenerateSystemDialog } from "./generator-dialog.mjs";
export { openStarGeneratorDialog } from "./star-generator-dialog.mjs";
export {
  openSystemZoneDialog,
  deleteSystemZone,
  updateSystemZoneField
} from "../../apps/sector/system-editor.mjs";
