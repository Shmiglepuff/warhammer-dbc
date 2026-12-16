// module/apps/sector-system.mjs
// Тонкий фасад слоя звёздной системы. Декомпозирован в module/apps/sector/system-*.mjs.

export {
  STAR_TINT,
  bodyLook,
  objectSprite,
  systemBackdrop,
  bodyIcon
} from "./sector/system-look.mjs";

export {
  keyWorlds,
  canComplete,
  completeSystem
} from "./sector/system-layout.mjs";

export {
  systemLayerHTML,
  bodyDossierHTML,
  bodiesListHTML,
  systemZoneDossierHTML
} from "./sector/system-render.mjs";
