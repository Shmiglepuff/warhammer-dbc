// module/loyalists/engines.mjs — фасад реэкспорта (module/constants/loyalist-engines/* + Wave 5A).
import * as _raw from "../constants/loyalist-engines/index.mjs";
import { enrichLoyalEnginesWave5 } from "../constants/loyalist-elites-wave5.mjs";

export const ASTARTES_CUSTODES_ENGINES = enrichLoyalEnginesWave5(_raw.ASTARTES_CUSTODES_ENGINES);
export const ECCLESIARCHY_SORORITAS_ENGINES = enrichLoyalEnginesWave5(_raw.ECCLESIARCHY_SORORITAS_ENGINES);
export const INQUISITION_ROGUE_TRADERS_ENGINES = enrichLoyalEnginesWave5(_raw.INQUISITION_ROGUE_TRADERS_ENGINES);
export const PSYKERS_SILENCE_ENGINES = enrichLoyalEnginesWave5(_raw.PSYKERS_SILENCE_ENGINES);
export const MECHANICUS_ENGINES = enrichLoyalEnginesWave5(_raw.MECHANICUS_ENGINES);
export const ASSASSINS_ENGINES = enrichLoyalEnginesWave5(_raw.ASSASSINS_ENGINES);
export const ARBITES_GUARD_ENGINES = enrichLoyalEnginesWave5(_raw.ARBITES_GUARD_ENGINES);
export const LOYAL_ENGINES = enrichLoyalEnginesWave5(_raw.LOYAL_ENGINES);

export function findLoyalEngine(name) {
  const raw = _raw.findLoyalEngine(name);
  if (!raw) return null;
  const key = Object.keys(_raw.LOYAL_ENGINES).find(k => _raw.LOYAL_ENGINES[k] === raw);
  return (key && LOYAL_ENGINES[key]) || raw;
}