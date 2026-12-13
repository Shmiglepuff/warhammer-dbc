// module/apps/cogitator.mjs
// Тонкий фасад системы когитаторов. Декомпозирован в module/apps/cogitator/*.mjs.

export { getCog, isCog, listCogitators } from "./cogitator/model.mjs";
export { CogitatorManager, openCogitatorManager } from "./cogitator/manager.mjs";
export { CogitatorConsole, openCogitator } from "./cogitator/console.mjs";
export { CogCast, castShow } from "./cogitator/cast.mjs";
export {
  listSceneCogPins, addSceneCogPin, startPinPlacement,
  refreshSceneCogPins, scheduleRepositionSceneCogPins, teardownSceneCogPins
} from "./cogitator/scene-pins.mjs";
