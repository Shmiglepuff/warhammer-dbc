// module/automation/apps/elite-hub/definitions.mjs
// Реестр интерактивных двигателей Элитных Архетипов (Core Chaos Pact + Расширения / Кастом)
// и резолверы определений с учётом настройки `enableCustomElites`.

import { getSetting, actorHasElite } from "../../core/utils.mjs";
import { DEFS_CORE } from "./defs-core.mjs";
import { DEFS_EXPANSIONS } from "./defs-expansions.mjs";

/** Словарь интерактивных двигателей для Core Chaos Elites + «Загонщик». */
export const CORE_ELITE_ENGINES = {
  ...DEFS_CORE,
  ...DEFS_EXPANSIONS
};

/**
 * Найти определение двигателя по ключу (русское имя, slug или нечёткое совпадение е/ё).
 */
export function resolveEngineDef(engineKeyOrDef) {
  if (!engineKeyOrDef) return null;
  if (typeof engineKeyOrDef === "object" && engineKeyOrDef.key && CORE_ELITE_ENGINES[engineKeyOrDef.key]) {
    return CORE_ELITE_ENGINES[engineKeyOrDef.key];
  }
  const raw = String(engineKeyOrDef).trim();
  if (!raw) return null;
  if (CORE_ELITE_ENGINES[raw]) return CORE_ELITE_ENGINES[raw];
  const norm = raw.toLowerCase().replace(/ё/g, "е");
  for (const def of Object.values(CORE_ELITE_ENGINES)) {
    if (def.slug === norm) return def;
    if (def.key.toLowerCase().replace(/ё/g, "е") === norm) return def;
    if (def.matcher?.test(raw)) return def;
  }
  return null;
}

/**
 * Вернуть список всех доступных двигателей с учётом настройки `enableCustomElites`.
 */
export function getAvailableEngineDefs() {
  const customEnabled = getSetting("enableCustomElites", true);
  return Object.values(CORE_ELITE_ENGINES).filter(d => customEnabled || (!d.isCustom && d.slug !== "zagonshchik"));
}

/**
 * Получить список всех двигателей CORE_ELITE_ENGINES, подходящих данному актору (поддержка мульти-элиток).
 */
export function getEngineDefsForActor(actor) {
  if (!actor) return [];
  const available = getAvailableEngineDefs();
  const matched = [];
  for (const def of available) {
    if (actorHasElite(actor, def.matcher)) {
      matched.push(def);
    }
  }
  return matched;
}
