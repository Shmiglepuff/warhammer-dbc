// module/seed/world-sync.mjs
// Тонкий фасад синхронизации готовых персонажей (актёров и непривязанных токенов)
// со встроенными библиотеками системы. Декомпозирован в module/seed/world-sync/*.mjs.

export { ELITE_RENAMES, ITEM_RENAMES, ACTOR_SYNC_KEYS } from "./world-sync/config.mjs";
export { normSyncName, enHalf, ruHalf } from "./world-sync/utils.mjs";
export { buildCanonicalCatalog, loadCanonicalCatalog } from "./world-sync/catalog.mjs";
export { resolveCanonicalItem } from "./world-sync/match-diff.mjs";
export { planActorSync } from "./world-sync/plan.mjs";
export { syncActorFromLibraries, syncWorldActors } from "./world-sync/runner.mjs";
