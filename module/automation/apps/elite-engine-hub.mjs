// module/automation/apps/elite-engine-hub.mjs
// Фасад (pure barrel) Хаба Двигателей Элитных Архетипов (Core Chaos Pact + Кастом «Загонщик»):
//   • elite-hub/definitions.mjs — статический реестр CORE_ELITE_ENGINES и резолверы определений
//   • elite-hub/state.mjs       — расчёт бонусов х-к, капов стадий и чтение/мутация состояния
//   • elite-hub/actions.mjs     — мутации стадий/счётчиков/тумблеров/списков и траты с чат-карточками
//   • elite-hub/view.mjs        — ApplicationV2 UI (ленивая сборка, безопасно в Node.js)

export { canEditActor } from "../core/actor-access.mjs";

export {
  CORE_ELITE_ENGINES,
  resolveEngineDef,
  getEngineDefsForActor
} from "./elite-hub/definitions.mjs";

export {
  getCharacteristicBonus,
  computeEngineCaps,
  getEngineState,
  mutateEngineCounter
} from "./elite-hub/state.mjs";

export {
  setEngineStage,
  updateEngineCounter,
  resetEngineState,
  toggleEngineFlag,
  addEngineListEntry,
  removeEngineListEntry,
  spendEngineAction
} from "./elite-hub/actions.mjs";

export {
  createEliteEngineHubClass,
  openEliteEngineHub
} from "./elite-hub/view.mjs";
