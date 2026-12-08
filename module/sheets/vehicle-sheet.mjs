// module/sheets/vehicle-sheet.mjs
// Тонкий фасад листа техники: делегирует контекст, диалоги и слушатели модулям в module/sheets/vehicle/.

import { WhActorSheetBase } from "./v2/legacy-sheet.mjs";
import { ensureVehicleTemplates } from "../helpers/template-loader.mjs";
import { closeContextMenu } from "./v2/dom-compat.mjs";
import { prepareVehicleContext } from "./vehicle/context.mjs";
import {
  persistVehicleStations,
  handleDropActor,
  migrateLegacyCrew,
  bindVehicleCrewListeners
} from "./vehicle/listeners-crew.mjs";
import {
  reloadVehicleWeapon,
  bindVehicleCombatListeners
} from "./vehicle/listeners-combat.mjs";
import { bindVehicleRulesListeners } from "./vehicle/listeners-rules.mjs";
import { showVehicleFireDialog } from "./vehicle/fire-dialog.mjs";
import { showVehiclePresetPicker } from "./vehicle/preset-picker.mjs";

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
    await ensureVehicleTemplates();
    return super._prepareContext(options);
  }

  getData() {
    return prepareVehicleContext(this, super.getData());
  }

  // Разрешаем drop всем (в т.ч. игрокам-не-владельцам техники), чтобы игрок мог сам сесть в транспорт.
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) {
    let data = null;
    try { data = JSON.parse(event?.dataTransfer?.getData("text/plain") || "null"); } catch { /* нет данных */ }
    if (data && (data.type === "Token" || data.type === "Actor")) {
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
    return persistVehicleStations(this.actor, stations);
  }

  async _onDropActor(event, data) {
    return handleDropActor(this, event, data);
  }

  async _migrateCrew() {
    return migrateLegacyCrew(this.actor);
  }

  async _showVehiclePresetPicker() {
    return showVehiclePresetPicker(this.actor);
  }

  async _reloadVehicleWeapon(item) {
    return reloadVehicleWeapon(this.actor, item);
  }

  _showVehicleFireDialog(item) {
    return showVehicleFireDialog(this.actor, item);
  }

  _closeCtxMenu() {
    closeContextMenu();
  }

  async close(options) {
    this._closeCtxMenu();
    return super.close(options);
  }

  activateListeners(html) {
    super.activateListeners(html);

    bindVehicleCrewListeners(this, html, { isEditable: this.isEditable });
    bindVehicleRulesListeners(this, html, { isEditable: this.isEditable });

    if (!this.isEditable) return;

    html.find(".vehicle-preset-start").on("click", async ev => {
      ev.preventDefault();
      await this._showVehiclePresetPicker();
    });

    bindVehicleCombatListeners(this, html);
  }
}
