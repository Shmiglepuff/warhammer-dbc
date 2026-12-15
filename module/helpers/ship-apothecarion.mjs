// module/helpers/ship-apothecarion.mjs
// Тонкий фасад чистой логики Корабельного Апотекариона Астартес (модули в ./apothecarion/*).

export {
  APOTHECARION_SETTING_DEFAULTS,
  getApothecarionConfig,
  inspectShipApothecarion,
  CHIEF_APOTHECARY_POST_TITLE,
  RE_SENIOR_APOTHECARY_POST,
  RE_APOTHECARY_POST,
  resolveChiefApothecary,
  planAssignChiefApothecary,
  planClearChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  removeApothecarionLogEntry,
  resolveChimericVaultPartners,
  validateChimericSpliceSelection
} from "./apothecarion/state-nodes.mjs";

export {
  addVaultBatch,
  consumeVaultUnits,
  cultivateProgenoid,
  cleanseVaultBatch,
  degradeStasisVault,
  buildCargoPayloadFromBatch,
  buildBatchFromCargoItem
} from "./apothecarion/vault.mjs";

export {
  createAspirant,
  screenAspirant,
  applyImplantOperation,
  applyFastProtocol,
  applyHypnoSession,
  resolveCohortRun,
  harvestGeneFarm,
  buildAstartesActorData
} from "./apothecarion/pipeline.mjs";

export {
  evaluateRubiconOperation,
  evaluateProgenoidExtraction
} from "./apothecarion/surgery.mjs";
