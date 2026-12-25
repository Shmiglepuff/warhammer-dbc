// module/combat/vehicle.mjs
// Тонкий фасад боевых автоматизаций Техники (реэкспорт из module/combat/vehicle/*).

export { _performSwerve } from "./vehicle/swerve.mjs";
export { showTerrainDialog } from "./vehicle/terrain.mjs";
export { showRamDialog, resolveRam, calculateRamCounterDamage, detectTargetRamAbsorption } from "./vehicle/ram.mjs";
export { applyDamageToVehicle, extractCritDamageStates } from "./vehicle/damage.mjs";
export { tickVehicleFire } from "./vehicle/fire.mjs";
export { showRepairDialog } from "./vehicle/repair.mjs";
export {
  getAllowedAltitudeBands,
  setVehicleAltitude,
  calculateVehicleCrash,
  applyVehicleCrash,
  showVehicleCrashDialog,
  dischargeWaveSerpentShield,
  rechargeWaveSerpentShield
} from "./vehicle/altitude-crash.mjs";
