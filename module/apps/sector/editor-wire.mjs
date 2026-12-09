// module/apps/sector/editor-wire.mjs
// Тонкий фасад событийной обвязки и горячих клавиш Картографа сектора.

import { D, CB, editing } from "./state-storage.mjs";
import { cancelViewAnim, exitSystem, drawDraft } from "./map-render.mjs";
import { safeAsync } from "./editor-dialogs.mjs";
import { select, finishPolygon } from "./editor-map-actions.mjs";
import { wirePanelEvents } from "./editor-panel-wire.mjs";
import { wireCanvasPointers } from "./editor-canvas-pointer.mjs";

export { select };

async function installSilenceReachPreset() {
  const mod = await import("./preset-silence-reach.mjs");
  await mod.installSilenceReachSector();
}

export function wireSectorDrawer(el) {
  const svgOf = () => el.querySelector(".sx-map");
  wirePanelEvents(el, { installSilenceReachPreset });
  wireCanvasPointers(el);

  document.addEventListener("keydown", safeAsync("keydown", async ev => {
    if (!D.open || ev.target?.isContentEditable || ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (document.querySelector("dialog[open], .application.dialog, #context-menu, #wh-select-popup.is-open")) return;
    if (!editing() && ev.key === "Escape") {
      if (D.ruler) { D.ruler = false; D.rulerFrom = null; D.rulerTo = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.course) { D.course = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.layer === "system") { if (D.body) { D.body = null; CB.refresh(); } else exitSystem(); ev.stopPropagation(); }
      else { cancelViewAnim(); CB.toggle(false); ev.stopPropagation(); }
      return;
    }
    if (!editing()) return;
    if (ev.key === "Escape" && (D.pts.length || D.routeFrom || D.placing)) {
      D.pts = []; D.routeFrom = null; D.placing = null; D.cursor = null;
      CB.refresh();
      ev.stopPropagation();
    } else if (ev.key === "Enter" && D.pts.length >= 3) {
      await finishPolygon();
    } else if (ev.key === "Backspace" && D.pts.length) {
      D.pts.pop();
      drawDraft(svgOf());
      ev.preventDefault();
    }
  }), true);
}
