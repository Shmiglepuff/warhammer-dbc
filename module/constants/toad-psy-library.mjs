// module/constants/toad-psy-library.mjs
// Данные вынесены в data/libraries/toad-psy.json для ленивой загрузки без JS-парсинга.
import { loadJsonData } from "../helpers/json-data.mjs";

export const TOAD_PSY_RAW = await loadJsonData("libraries/toad-psy.json");
