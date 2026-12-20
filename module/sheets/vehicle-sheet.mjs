// module/sheets/vehicle-sheet.mjs
// Тонкий фасад листа техники: лениво подгружает ./vehicle/runtime.mjs (~92 КБ, 9 файлов).

import { WhActorSheetBase, claimDropEvent } from "./v2/legacy-sheet.mjs";
import { ensureVehicleTemplates } from "../helpers/template-loader.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { closeContextMenu } from "./v2/dom-compat.mjs";

let _vehRt = null;
let _vehRtPromise = null;
async function _ensureVehicleRuntime() {
  if (_vehRt) return _vehRt;
  if (!_vehRtPromise) {
    _vehRtPromise = import("./vehicle/runtime.mjs")
      .then(m => (_vehRt = m))
      .catch(err => { _vehRtPromise = null; throw err; });
  }
  return _vehRtPromise;
}

export class WarhammerVehicleSheet extends WhActorSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "vehicle", "wh-holo", "wh-shx", "wh-vhx"],
      template: "systems/warhammer-dbc/templates/actor/vehicle-sheet.hbs",
      width: 1020,
      height: 880,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }]
    });
  }

  async _prepareContext(options) {
    await Promise.all([ensureStyles(["shx", "vehicle"]), ensureVehicleTemplates(), _ensureVehicleRuntime()]);
    return super._prepareContext(options);
  }

  async getData() {
    const rt = await _ensureVehicleRuntime();
    return rt.prepareVehicleContext(this, super.getData());
  }

  // Разрешаем drop всем (в т.ч. игрокам-не-владельцам техники), чтобы игрок мог сам сесть в транспорт.
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) {
    let data = null;
    try { data = JSON.parse(event?.dataTransfer?.getData("text/plain") || "null"); } catch { /* нет данных */ }
    if (data && (data.type === "Token" || data.type === "Actor")) {
      if (!claimDropEvent(event)) return false;
      return this._onDropActor(event, data);
    }
    return super._onDrop(event);
  }

  async _onDropItem(event, data) {
    if (!this.actor.isOwner) {
      ui.notifications.warn("Добавлять снаряжение/орудия на технику может только её владелец или ГМ.");
      return false;
    }
    return super._onDropItem(event, data);
  }

  async _persistStations(stations) {
    return (await _ensureVehicleRuntime()).persistVehicleStations(this.actor, stations);
  }

  async _onDropActor(event, data) {
    return (await _ensureVehicleRuntime()).handleDropActor(this, event, data);
  }

  async _migrateCrew() {
    return (await _ensureVehicleRuntime()).migrateLegacyCrew(this.actor);
  }

  async _showVehiclePresetPicker() {
    return (await _ensureVehicleRuntime()).showVehiclePresetPicker(this.actor);
  }

  async _reloadVehicleWeapon(item) {
    return (await _ensureVehicleRuntime()).reloadVehicleWeapon(this.actor, item);
  }

  async _showVehicleFireDialog(item) {
    return (await _ensureVehicleRuntime()).showVehicleFireDialog(this.actor, item);
  }

  _closeCtxMenu() {
    closeContextMenu();
  }

  async close(options) {
    this._closeCtxMenu();
    return super.close(options);
  }

  _onClose(options) {
    this._closeCtxMenu();
    return super._onClose?.(options);
  }

  activateListeners(html) {
    super.activateListeners(html);
    const wire = (rt) => {
      rt.bindVehicleCrewListeners(this, html, { isEditable: this.isEditable });
      rt.bindVehicleRulesListeners(this, html, { isEditable: this.isEditable });
      if (!this.isEditable) return;
      html.find(".vehicle-preset-start").on("click", async ev => {
        ev.preventDefault();
        await this._showVehiclePresetPicker();
      });
      rt.bindVehicleCombatListeners(this, html);
    };
    if (_vehRt) wire(_vehRt);
    else _ensureVehicleRuntime().then(wire).catch(err => console.error("warhammer-dbc | vehicle listeners:", err));
  }
}
