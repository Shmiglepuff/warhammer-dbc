// module/sheets/ship/apothecarion-ops.mjs
// Тонкий фасад операций Корабельного Апотекариона (Генный Свод, Когорты/Фермы, Операционный стол).

export {
  withApoLock,
  persistApoState,
  postApoChat,
  lineageSelectOptions,
  openActorPickerDialog
} from "./apothecarion-ops-shared.mjs";

export {
  openAddVaultDialog,
  runCultivateBatch,
  runCloneProgenoid,
  runAssessBatch,
  runCleanseBatch,
  runMoveBatchToCargo,
  runImportCargoToVault,
  runStasisDegradeTick
} from "./apothecarion-ops-vault.mjs";

export {
  openAddCohortDialog,
  runCohortCycle,
  graduateCohortBrother,
  openAddFarmDialog,
  runHarvestFarm
} from "./apothecarion-ops-cohorts.mjs";

export {
  runRubiconPrimaris,
  openRestoreOrganDialog,
  openChimericGraftDialog,
  openExtractProgenoidDialog,
  runSusanRevive,
  runIntensiveCare
} from "./apothecarion-ops-surgery.mjs";
