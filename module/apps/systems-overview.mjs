// module/apps/systems-overview.mjs
// Тонкий фасад совместимости: окно «Обзор звёздных систем» перенесено
// во вкладку «Протекторат» шторки «Картограф сектора» и module/apps/protectorate/*.mjs.

export {
  canManageProtectorate,
  openContractDialog,
  openEditImprovementDialog,
  openTitheDialog
} from "./protectorate/dialogs.mjs";

export {
  openPlanetContextMenu,
  closePlanetContextMenu,
  openBuildImprovementDialog
} from "./protectorate/planet-menu.mjs";

import { ensureStyle } from "../helpers/lazy-css.mjs";

/** Открыть вкладку «Протекторат» шторки «Картограф сектора». */
export function openSystemsOverview() {
  return Promise.all([ensureStyle("sector"), import("./sector-drawer.mjs")])
    .then(([, m]) => m.openProtectorate?.())
    .catch(err => console.error("warhammer-dbc | openSystemsOverview:", err));
}

/** Авто-обновление открытой шторки Протектората при изменении систем/планет. */
export function refreshSystemsOverview() {
  return import("./sector-drawer.mjs")
    .then(m => m.refreshSectorDrawer?.())
    .catch(err => console.warn("warhammer-dbc | refreshSystemsOverview:", err));
}
