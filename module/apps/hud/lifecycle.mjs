// module/apps/hud/lifecycle.mjs
// Жизненный цикл, планировщик перерисовок, хуки Foundry (включая ActiveEffect) и инициализация HUD.

import { TPL, EL_ID, hudActor, hudEnv } from "./model.mjs";
import { hudData, HUD_ICON_DIR } from "./view-data.mjs";
import { wire, pinSocketPopup, clearPinnedSocketPopup } from "./wire.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";

let _shipHudMod = null;
let _vehHudMod = null;
const _loadShipHud = () => _shipHudMod ? Promise.resolve(_shipHudMod) : import("../ship-hud.mjs").then(m => (_shipHudMod = m));
const _loadVehHud  = () => _vehHudMod  ? Promise.resolve(_vehHudMod)  : import("../vehicle-hud.mjs").then(m => (_vehHudMod = m));

let _busy = false, _again = false, _raf = 0, _debounceT = 0;
let _lastActorKey = null, _lastHtml = "", _lastRenderedKey = null;
let _boardDown = false, _pendingAfterBoard = false;

function _hudActorKey(actor) {
  return actor ? `${actor.type}:${actor.uuid || actor.id}` : "idle";
}

export function scheduleHUD({ onlyIfActorChanged = false, defer = 0 } = {}) {
  if (onlyIfActorChanged && _lastActorKey !== null && _hudActorKey(hudActor()) === _lastActorKey) return;
  if (_boardDown) { _pendingAfterBoard = true; return; }
  if (defer > 0) {
    if (_debounceT) clearTimeout(_debounceT);
    _debounceT = setTimeout(() => {
      _debounceT = 0;
      scheduleHUD({ onlyIfActorChanged });
    }, defer);
    return;
  }
  if (_raf) return;
  _raf = requestAnimationFrame(() => {
    _raf = 0;
    refreshHUD();
  });
}

export async function refreshHUD() {
  const el = document.getElementById(EL_ID);
  if (!el) return;
  if (_busy) { _again = true; return; }
  _busy = true;
  try {
    const actor = hudActor();
    const key = _hudActorKey(actor);
    _lastActorKey = key;
    if (actor?.type === "ship") {
      const [{ SHIP_TPL, shipHudData, wireShipHud }] = await Promise.all([
        _loadShipHud(),
        ensureStyle("ship-hud")
      ]);
      const html = await foundry.applications.handlebars.renderTemplate(SHIP_TPL, shipHudData(actor));
      if (html === _lastHtml && key === _lastRenderedKey) return;
      clearPinnedSocketPopup(el);
      _lastHtml = html; _lastRenderedKey = key;
      el.innerHTML = html;
      wireShipHud(el, actor);
      return;
    }
    if (actor?.type === "vehicle") {
      const [{ VEH_TPL, vehicleHudData, wireVehicleHud }] = await Promise.all([
        _loadVehHud(),
        ensureStyle("vehicle-hud")
      ]);
      const html = await foundry.applications.handlebars.renderTemplate(VEH_TPL, vehicleHudData(actor));
      if (html === _lastHtml && key === _lastRenderedKey) return;
      clearPinnedSocketPopup(el);
      _lastHtml = html; _lastRenderedKey = key;
      el.innerHTML = html;
      wireVehicleHud(el, actor);
      return;
    }
    const data = actor ? hudData(actor) : { idle: true, isGM: !!game.user?.isGM, hudIconDir: HUD_ICON_DIR };
    data.env = hudEnv();
    let drawer = "";
    try { drawer = localStorage.getItem("wh-hud-drawer") || ""; } catch { /* приватный режим */ }
    data.drawer = drawer;
    const html = await foundry.applications.handlebars.renderTemplate(TPL, data);
    if (html === _lastHtml && key === _lastRenderedKey) return;
    const sameActor = key === _lastRenderedKey;
    const hoveredSock = sameActor ? el.querySelector(".whx-socket.is-pop-open, .whx-socket:hover") : null;
    const keepSlot = sameActor
      ? (el.dataset.keepPopSlot || (hoveredSock?.classList.contains("is-off") ? "off" : (hoveredSock?.classList.contains("is-main") ? "main" : "")))
      : "";
    clearPinnedSocketPopup(el);
    _lastHtml = html; _lastRenderedKey = key;
    el.innerHTML = html;
    wire(el, actor);
    if (keepSlot) pinSocketPopup(el, keepSlot);
  } catch (err) {
    console.error("warhammer-dbc | HUD refresh:", err);
  } finally {
    _busy = false;
    if (_again) { _again = false; scheduleHUD(); }
  }
}

export function initHUD() {
  if (document.getElementById(EL_ID)) return;
  const el = document.createElement("div");
  el.id = EL_ID;
  (document.getElementById("ui-bottom") ?? document.getElementById("interface") ?? document.body)
    .appendChild(el);
  document.body.classList.add("wh-hud-on");
  refreshHUD();

  const mine = (a) => {
    const cur = hudActor();
    if (!a || !cur) return false;
    const aKey = a.uuid || a.id;
    const cKey = cur.uuid || cur.id;
    return Boolean(aKey && aKey === cKey);
  };
  Hooks.on("updateActor", (a) => { if (mine(a)) scheduleHUD(); });
  for (const h of ["createItem", "updateItem", "deleteItem"]) {
    Hooks.on(h, (it) => { if (mine(it?.parent)) scheduleHUD(); });
  }
  for (const h of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(h, (ef) => { if (mine(ef?.parent)) scheduleHUD(); });
  }

  // P1 FIX: обновления, пришедшие пока мышь зажата на #board (урон/эффекты/предметы),
  // не должны отбрасываться фильтром onlyIfActorChanged после отпускания мыши.
  const endBoard = () => {
    if (!_boardDown) return;
    _boardDown = false;
    if (_pendingAfterBoard) {
      _pendingAfterBoard = false;
      scheduleHUD();
    }
  };
  document.addEventListener("pointerdown", (ev) => {
    if (ev.target?.id === "board") _boardDown = true;
  }, { capture: true, passive: true });
  window.addEventListener("pointerup", endBoard, { capture: true, passive: true });
  window.addEventListener("pointercancel", endBoard, { capture: true, passive: true });
  window.addEventListener("blur", endBoard, { passive: true });

  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || ev.defaultPrevented) return;
    const bar = document.querySelector(`#${EL_ID} .whx-bar`);
    const openKey = bar?.dataset?.open;
    if (!openKey) return;
    if (document.getElementById("wh-select-popup")?.classList.contains("is-open")) return;
    if (document.querySelector("dialog[open], .application.dialog, .app.dialog, .dialog.window-app, [role='dialog']:not(#wh-hud), [role='alertdialog'], #context-menu")) return;
    const active = document.activeElement;
    if (active && (active.matches?.("input, textarea, select, [contenteditable]") || active.closest?.("[contenteditable]"))) return;
    const escKey = typeof CSS?.escape === "function" ? CSS.escape(openKey) : openKey.replace(/["\\]/g, "\\$&");
    if (!bar.querySelector(`.whx-drawer[data-panel="${escKey}"]`)) return;
    bar.dataset.open = "";
    document.querySelectorAll(`#${EL_ID} [data-drawer]`).forEach(x => x.classList.remove("active"));
    const storageKey = bar.classList.contains("whx-veh")
      ? "wh-hud-veh-drawer"
      : (bar.classList.contains("whx-ship") ? "wh-hud-ship-drawer" : "wh-hud-drawer");
    try { localStorage.setItem(storageKey, ""); } catch { /* приватный режим */ }
    ev.preventDefault();
    ev.stopPropagation();
  });

  Hooks.on("controlToken", () => scheduleHUD({ onlyIfActorChanged: true, defer: 55 }));
  document.addEventListener("wh-env-changed", () => scheduleHUD());
  Hooks.on("updateScene", (scene, diff) => {
    if (scene.id === canvas?.scene?.id && foundry.utils.hasProperty(diff, "flags.warhammer-dbc.night")) scheduleHUD();
  });
  Hooks.on("canvasReady", () => { _lastHtml = ""; scheduleHUD(); });
}
