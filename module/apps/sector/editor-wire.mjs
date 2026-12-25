// module/apps/sector/editor-wire.mjs
// Тонкий фасад событийной обвязки и горячих клавиш Картографа сектора.

import { D, RT, CB, editing, setProtZoom } from "./state-storage.mjs";
import { applyProtectorateZoom } from "./protectorate-tab.mjs";
import { cancelViewAnim, exitSystem, isHololithMode, holoExportPng } from "./map-render.mjs";
import { exportSystemById } from "./system3d/export-handout.mjs";
import { safeAsync } from "./editor-dialogs.mjs";
import { select, handleEditorKeydown } from "./editor-map-actions.mjs";
import { wirePanelEvents } from "./editor-panel-wire.mjs";
import { wireCanvasPointers } from "./editor-canvas-pointer.mjs";
import { wireSectorFlight } from "./map-camera.mjs";

export { select };
const installSilenceReachPreset = async () => (await import("./preset-silence-reach.mjs")).installSilenceReachSector();
const installImperiumGalaxyPreset = async () => (await import("./preset-imperium.mjs")).installImperiumGalaxyPreset();
let _wiredEl = null, _keyAbort = null;
export function unwireSectorDrawer() { _keyAbort?.abort(); _keyAbort = null; _wiredEl = null; }

export function wireSectorDrawer(el) {
  if (!el || _wiredEl === el) return;
  _keyAbort?.abort(); _wiredEl = el;
  _keyAbort = typeof AbortController === "function" ? new AbortController() : null;
  const svgOf = () => el.querySelector(".sx-map");
  wirePanelEvents(el, { installSilenceReachPreset, installImperiumGalaxyPreset });
  wireCanvasPointers(el);
  wireSectorFlight(el);
  document.addEventListener("keydown", safeAsync("keydown", async ev => {
    if (!D.open || ev.target?.isContentEditable || ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (document.querySelector("dialog[open], .application.dialog, #context-menu, #wh-select-popup.is-open")) return;
    if (D.tab === "prot" && (ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      if (ev.key === "=" || ev.key === "+") { ev.preventDefault(); applyProtectorateZoom(el, setProtZoom((Number(D.protZoom) || 1) + 0.1)); return; }
      if (ev.key === "-" || ev.key === "_") { ev.preventDefault(); applyProtectorateZoom(el, setProtZoom((Number(D.protZoom) || 1) - 0.1)); return; }
      if (ev.key === "0") { ev.preventDefault(); applyProtectorateZoom(el, setProtZoom(1)); return; }
    }
    if (ev.key === "/" && !editing() && D.tab === "map" && D.layer === "sector") {
      ev.preventDefault();
      if (D.archiveOpen === false) { D.archiveOpen = true; CB.refresh(); }
      const inp = el.querySelector('[data-act="archive-search"]'); inp?.focus?.(); inp?.select?.();
      return;
    }
    if ((ev.key === "e" || ev.key === "E" || ev.code === "KeyE") && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !editing() && D.tab === "map") {
      if (D.layer === "sector" && isHololithMode()) { holoExportPng("sector-hololith.png"); return; }
      if (D.layer === "system" && D.sysId) { await exportSystemById(D.sysId, RT.ctx); return; }
    }
    if (!editing() && ev.key === "Escape") {
      // Во вкладке Паутины Escape обрабатывает собственный контроллер (сначала отмена кисти/коридора/диорамы, и только потом закрытие шторки)
      if (D.tab === "webway") return;
      if (D.layersOpen) { D.layersOpen = false; CB.refresh(); ev.stopPropagation(); }
      else if (D.ruler) { D.ruler = false; D.rulerFrom = null; D.rulerTo = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.course) { D.course = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.layer === "system") { if (D.body) { D.body = null; CB.refresh(); } else exitSystem(); ev.stopPropagation(); }
      else { cancelViewAnim(); CB.toggle(false); ev.stopPropagation(); }
      return;
    }
    if (D.tab !== "map" || !editing()) return;
    await handleEditorKeydown(ev, svgOf);
  }), _keyAbort ? { capture: true, signal: _keyAbort.signal } : true);
}
