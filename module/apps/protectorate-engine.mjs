// module/apps/protectorate-engine.mjs
// Тонкий фасад движка Протектората. Декомпозирован в module/apps/protectorate/*.mjs.

export {
  hasExtractium,
  extractiumList,
  normalizeProtectorateState,
  collectEdictModifiers
} from "./protectorate/state.mjs";

export { computeSupplyNetwork } from "./protectorate/supply.mjs";

export {
  defaultTierForBody,
  computeProtectorateSnapshot
} from "./protectorate/snapshot.mjs";

export {
  computeAcquisitionTarget,
  resolveCycleTransition,
  computeShipResupplyCost,
  computeShipRepairCost,
  canAffordStockpile,
  deductStockpile
} from "./protectorate/cycle-math.mjs";

export {
  invalidateProtectorateCache,
  registerProtectorateSettings,
  getProtectorateState,
  saveProtectorateState,
  extractLiveInputs,
  getLiveProtectorate
} from "./protectorate/store.mjs";

export {
  addDaysToCycle,
  adjustDaysInCycle,
  setDaysInCycle,
  setTrackTravelDays,
  syncProfitFactorToActors,
  executeProtectorateCycle,
  rollbackProtectorateCycle,
  clearProtectorateHistory,
  deleteProtectorateHistoryEntry,
  performAcquisitionRoll,
  enqueueBuild,
  upgradeColonyTier,
  pacifyWorld,
  colonizeBodyFromProtectorate,
  resolveProtectorateCrisis,
  resupplyShipAtProtectorate,
  repairShipAtProtectorate
} from "./protectorate/actions.mjs";
