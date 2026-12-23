// module/apps/sector/webway/webway-controller.mjs
// Интерактивный контроллер подвкладки «Паутина» с 3D WebGL2-гололитом (по аналогии с 3D-картой сектора)
// и мгновенным переключением на классическую 2D-схему.

import {
  ST, CTRL_HOOKS, currentWebway, editableWebway, invalidateWebwayCache
} from "./controller/controller-state.mjs";
import { handleDioramaAction } from "./controller/controller-diorama.mjs";
import {
  drawFrame, startLoop, stopWebwayLoop, renderChromeAndCanvas,
  focusWebwayNode, resizeWebwayCanvas
} from "./controller/controller-render.mjs";
import { handleWebwayViewAction } from "./controller/controller-actions-view.mjs";
import { handleWebwayToolsAction } from "./controller/controller-actions-tools.mjs";
import { wireWebwayKeyboard, wireWebwayDomEvents } from "./controller/controller-events-dom.mjs";
import { wireWebwayStageEvents } from "./controller/controller-events-stage.mjs";

const READ_ONLY_ACTIONS = new Set([
  "toggle-neighborhood", "frame-route", "browse-webway", "guide-dossier", "reset-guide", "change-waypoint", "swap-waypoints", "pick-waypoint",
  "cam-preset", "cam-tilt", "cam-pause", "export-png", "toggle-engine",
  "fit", "zoom", "select-item", "toggle-path-mode", "set-path-width",
  "clear-path", "set-node-kind", "set-stability", "set-corridor-width",
  "set-zone-kind", "toggle-nexus-brush", "toggle-as-player",
  "toggle-edit-mode", "toggle-insp-collapse", "back-to-overview", "focus-selected",
  "quick-place-node", "route-from-node", "start-corridor-from", "cancel-corridor", "set-overview-filter", "clear-search",
  "set-node-owner", "set-node-layer", "toggle-node-autolink", "toggle-new-revealed", "set-corridor-bend", "toggle-corridor-chain",
  "set-zone-rot", "toggle-zone-reveal",
  "open-generator", "open-special", "term-chat", "jump-materium",
  "export-json", "import-json",
  "create-sector-gate", "open-pocket-3d", "pocket-constructor",
  "open-pocket-sheet", "special-chat",
  "enter-commorragh", "enter-diorama", "enter-diorama-builder", "exit-diorama",
  "diorama-dysjunction", "diorama-labels", "diorama-territories",
  "diorama-reset", "diorama-toggle-stratum", "diorama-select", "diorama-clear-sel",
  "diorama-toggle-edit", "diorama-open-place", "diorama-quick-preset", "diorama-open-generator", "diorama-set-stamp",
  "diorama-set-place-stratum", "diorama-set-place-glb", "diorama-set-place-arch", "diorama-set-place-fac",
  "diorama-toggle-autolink", "diorama-toggle-place-gmonly",
  "diorama-start-link", "diorama-cancel-link", "diorama-set-link-type", "diorama-toggle-link-chain"
]);

async function handleWebwayAction(act, el, host) {
  if (act?.startsWith("cc-")) {
    try {
      const {cityAction} = await import("./commorragh/actions.mjs");
      await cityAction(act, el, host);
    } catch (error) {
      console.error("DBC | Комморра", error);
      ui.notifications?.error(error.message);
    }
    return;
  }
  const isGM = Boolean(game.user?.isGM);
  const W = READ_ONLY_ACTIONS.has(act) ? currentWebway() : editableWebway();

  switch (act) {
    case "export-json": {
      if (!isGM) break;
      const { openSectorExportDialog } = await import("../sector-transfer-ui.mjs");
      await openSectorExportDialog({ defaultScope: "webway" });
      break;
    }
    case "import-json": {
      if (!isGM) break;
      const { openSectorImportDialog } = await import("../sector-transfer-ui.mjs");
      await openSectorImportDialog({
        defaultTarget: "webway",
        onAfterImport: async () => {
          ST.livePreviewW = null;
          ST.sel = null;
          ST.cam2d = null;
          ST.cam3dFitted = false;
          ST.pathFrom = null;
          ST.pathTo = null;
          ST.pathResult = null;
          invalidateWebwayCache();
          if (ST.host) renderChromeAndCanvas(ST.host, ST.ctx);
        }
      });
      break;
    }
    default: {
      if (await handleDioramaAction(act, el, host, W, isGM)) break;
      if (await handleWebwayViewAction(act, el, host, W, isGM)) break;
      await handleWebwayToolsAction(act, el, host, W, isGM);
      break;
    }
  }
}

if (globalThis.game?.user && !game.user.isGM && globalThis.indexedDB) {
  import("./commorragh/personal.mjs").then(({preparePersonal})=>preparePersonal());
}
// Recompute timed passage availability only on a deadline crossing, including clock rewinds.
globalThis.Hooks?.on?.("updateWorldTime", (time, delta) => {
  if (ST.level !== 2 || ST.dioramaKey !== "commorragh" || !ST.host?.isConnected) return;
  if (ST.city.source?.links?.some(l => l.expiresAt > 0 && (l.expiresAt <= time) !== (l.expiresAt <= time - delta))) {
    renderChromeAndCanvas(ST.host, ST.ctx);
    ST.dirtyFrame = true;
    drawFrame();
  }
});
CTRL_HOOKS.drawFrame = drawFrame;
CTRL_HOOKS.startLoop = startLoop;
CTRL_HOOKS.stopWebwayLoop = stopWebwayLoop;
CTRL_HOOKS.renderChromeAndCanvas = renderChromeAndCanvas;
CTRL_HOOKS.handleWebwayAction = handleWebwayAction;
CTRL_HOOKS.wireWebwayEvents = host => {
  wireWebwayStageEvents(host);
  wireWebwayDomEvents(host);
};
CTRL_HOOKS.wireWebwayKeyboard = wireWebwayKeyboard;

export { stopWebwayLoop, focusWebwayNode, resizeWebwayCanvas };

/** Главная точка рендера подвкладки Паутины. */
export function renderWebwayTab(el, ctx) {
  const host = el?.querySelector?.(".sx-webway");
  if (!host) return;
  ST.host = host;
  ST.ctx = ctx;
  renderChromeAndCanvas(host, ctx);
}
