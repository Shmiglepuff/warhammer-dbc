// module/apps/veil.mjs
// Тонкий фасад окна «Завеса и Мистика». Декомпозирован в module/apps/veil/*.mjs.

export {
  VEIL_MIN,
  VEIL_MAX,
  VEIL_FLAG,
  readVeil,
  writeVeil,
  sceneVeilTotal,
  veilShift
} from "../helpers/veil-state.mjs";

export {
  VeilMystic,
  openVeilMystic,
  openTarotReader,
  refreshVeilWindow,
  openCardImage
} from "./veil/app.mjs";
