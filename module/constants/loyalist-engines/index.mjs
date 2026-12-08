// module/constants/loyalist-engines/index.mjs
// Сводный индекс 52 элитных двигателей «Книги Трона Revised» (гл. III, Приложение стр. 213).
// Разделён по имперским фракциям; гарантирует дефолтный `key: "eng"` на каждой записи.

import { ASTARTES_CUSTODES_ENGINES } from "./astartes-custodes.mjs";
import { ECCLESIARCHY_SORORITAS_ENGINES } from "./ecclesiarchy-sororitas.mjs";
import { INQUISITION_ROGUE_TRADERS_ENGINES } from "./inquisition-rogue-traders.mjs";
import { PSYKERS_SILENCE_ENGINES } from "./psykers-silence.mjs";
import { MECHANICUS_ENGINES } from "./mechanicus.mjs";
import { ASSASSINS_ENGINES } from "./assassins.mjs";
import { ARBITES_GUARD_ENGINES } from "./arbites-guard.mjs";

const RAW_ENGINES = {
  ...ASTARTES_CUSTODES_ENGINES,
  ...ECCLESIARCHY_SORORITAS_ENGINES,
  ...INQUISITION_ROGUE_TRADERS_ENGINES,
  ...PSYKERS_SILENCE_ENGINES,
  ...MECHANICUS_ENGINES,
  ...ASSASSINS_ENGINES,
  ...ARBITES_GUARD_ENGINES
};

export const LOYAL_ENGINES = Object.fromEntries(
  Object.entries(RAW_ENGINES).map(([name, entry]) => [
    name,
    { key: "eng", ...entry }
  ])
);

const LEGACY_ALIASES = {
  "Караул Смерти": "Ветеран Караула Смерти"
};

/** Найти элитный двигатель Книги Трона по названию архетипа (с поддержкой старых псевдонимов). */
export function findLoyalEngine(name) {
  if (!name) return null;
  const raw = String(name).trim();
  const key = LEGACY_ALIASES[raw] || raw;
  return LOYAL_ENGINES[key] || null;
}

export {
  ASTARTES_CUSTODES_ENGINES,
  ECCLESIARCHY_SORORITAS_ENGINES,
  INQUISITION_ROGUE_TRADERS_ENGINES,
  PSYKERS_SILENCE_ENGINES,
  MECHANICUS_ENGINES,
  ASSASSINS_ENGINES,
  ARBITES_GUARD_ENGINES
};
