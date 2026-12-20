// module/constants/aeldari-vehicles-book.mjs
// Данные вынесены в data/libraries/aeldari-vehicles-book.json для ленивой загрузки без JS-парсинга.
import { loadJsonData } from "../helpers/json-data.mjs";

const _data = await loadJsonData("libraries/aeldari-vehicles-book.json");
export const AELDARI_FACTION_RULES = _data.AELDARI_FACTION_RULES;
export const AELDARI_BOOK_WEAPONS = _data.AELDARI_BOOK_WEAPONS;
export const AELDARI_BOOK_VEHICLES = _data.AELDARI_BOOK_VEHICLES;
