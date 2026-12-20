// module/constants/loyalists.mjs
// Данные «Книги Трона Revised» вынесены в data/libraries/loyalists.json для ленивой загрузки.
import { loadJsonData } from "../helpers/json-data.mjs";

const _data = await loadJsonData("libraries/loyalists.json");
export const GOD_CLAIM_TEXT = _data.GOD_CLAIM_TEXT;
export const GOD_TYRANNY = _data.GOD_TYRANNY;
export const GUARD_REGIMENTS = _data.GUARD_REGIMENTS;
export const LOYALIST_ARCHETYPES = _data.LOYALIST_ARCHETYPES;
export const LOYALIST_ELITES = _data.LOYALIST_ELITES;
export const LOYALIST_ORIGINS = _data.LOYALIST_ORIGINS;
export const LOYALIST_PRAYERS_LIBRARY = _data.LOYALIST_PRAYERS_LIBRARY;
export const LOYALIST_TALENTS_LIBRARY = _data.LOYALIST_TALENTS_LIBRARY;
export const LOYALIST_TRAITS_LIBRARY = _data.LOYALIST_TRAITS_LIBRARY;
export const LOYAL_MINDSETS = _data.LOYAL_MINDSETS;
export const MINOR_ORDOS = _data.MINOR_ORDOS;
export const SORORITAS_ORDERS = _data.SORORITAS_ORDERS;
