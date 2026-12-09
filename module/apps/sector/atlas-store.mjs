// module/apps/sector/atlas-store.mjs
// Тонкий фасад чистого хранилища мульти-атласа v3 и геометрии холста.

export {
  W, H, MIN_W, MAX_W, MIN_H, MAX_H, PRIMARY_ID, CANVAS_PRESETS,
  clampSize, atlasSize, fitViewRect, maxZoomW, distScale,
  blankAtlas, normalizeSingleAtlas
} from "./atlas-geometry.mjs";

export {
  listAtlasEntries,
  resolveActiveAtlasId,
  readAtlasFromEnvelope,
  writeAtlasIntoEnvelope,
  createAtlasInEnvelope,
  deleteAtlasFromEnvelope,
  setPrimaryAtlasInEnvelope
} from "./atlas-envelope.mjs";

export {
  placedElsewhereSet,
  findAtlasIdForShip,
  findAtlasIdForSystem,
  findSystemFlagAcrossAtlases,
  dedupeShipAcrossAtlases,
  mergeRoutesAndShips,
  purgeActorFromEnvelope,
  resizeAtlasData
} from "./atlas-transform.mjs";
