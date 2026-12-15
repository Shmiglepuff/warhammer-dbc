// module/apps/relations/store.mjs
// Тонкий фасад мирового хранилища «Связи и Знакомые НПС» (реэкспорт из sanitize, queries, mutations).

export {
  NS,
  RELATIONS_SETTING,
  MAX_RELATIONS_LINKS,
  MAX_KNOWN_NPCS,
  MAX_FACTIONS,
  MAX_ALIASES,
  resolveActorPortrait,
  baseActorIdOf,
  sanitizeKnownNpc,
  sanitizeFaction,
  sanitizeAlias,
  sanitizeRelationLink,
  sanitizeRelationsRegistry
} from "./sanitize.mjs";

export {
  loadRelationsRegistry,
  invalidateRelationsCache,
  ownedActorIdsForUser,
  isNpcKnownToActor,
  isFactionVisibleToUser,
  canUserSeeNode,
  canUserSeeLink,
  getLinkableTargetsFor,
  canUserWriteLink,
  resolveNodeProfile,
  getVisibleFactions,
  getVisibleRegistry,
  getActorRelations
} from "./queries.mjs";

export {
  registerRelationsRefresher,
  unregisterRelationsRefresher,
  notifyRelationsRefresh,
  enqueueRelationsWrite,
  applyRelationsOpAsGM,
  setKnownNpc,
  batchSetKnownNpcScope,
  upsertRelationLink,
  deleteRelationLink,
  upsertFaction,
  deleteFaction,
  setFactionPlayerAttitude,
  saveRelationsLayout,
  createNodeAliases,
  updateNodeAlias,
  removeNodesFromBoard,
  restoreNodesToBoard,
  setNodesHidden,
  addGraphDrawing,
  deleteGraphDrawing,
  clearGraphDrawings,
  syncKnownNpcActorSnapshot,
  registerRelationsSync
} from "./mutations.mjs";
