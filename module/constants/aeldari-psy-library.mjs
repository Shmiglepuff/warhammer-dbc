// module/constants/aeldari-psy-library.mjs
// Данные вынесены в data/libraries/aeldari-psy.json для ленивой загрузки без JS-парсинга.
import { loadJsonData } from "../helpers/json-data.mjs";

export const AELDARI_PSY_RAW = await loadJsonData("libraries/aeldari-psy.json");
