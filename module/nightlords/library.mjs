// module/nightlords/library.mjs
// Тонкий фасад обратной совместимости — чистые данные каталога перенесены в
// module/constants/nightlords-library.mjs для соблюдения строгой 7-слойной DAG.
export {
  NL_TALENTS_LIBRARY,
  originTrait,
  NL_ORIGINS,
  NL_CLOAKED_ORIGINS,
  NL_NECRO_GRANTS,
  NL_NECRO_TRAITS,
  NL_NECRO_FRAME,
  NL_NECRO_OBSOLETE,
  NL_CLAWLORD_OBSOLETE,
  NL_ELITES_OBSOLETE,
  NL_CRYPTEK_RITES,
  NL_TRAITS_LIBRARY,
  parseWeaponProps,
  NL_WEAPONS,
  NL_WEAPONS_OBSOLETE,
  NL_ARMOR_MODS,
  NL_GEAR,
  NL_SHIP_COMPONENTS,
  NL_ARCHETYPES,
  NL_ELITES,
  NL_BESTIARY
} from "../constants/nightlords-library.mjs";
