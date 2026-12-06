// module/sheets/ship-sheet.mjs — фасад листа корабля; функциональные блоки в module/sheets/ship/*.mjs.
import { WhActorSheetBase } from "./v2/legacy-sheet.mjs";
import { injectVoidHunt } from "../nightlords/void-hunt.mjs";
import { buildShipContext } from "./ship/context.mjs";
import { ShipOfficersMixin, bindOfficerPublicListeners, bindOfficerEditListeners } from "./ship/officers-drop.mjs";
import { ShipyardMixin, bindShipyardListeners } from "./ship/shipyard.mjs";
import { ShipWeaponsFireMixin, bindWeaponsFireListeners } from "./ship/weapons-fire.mjs";
import { ShipHangarCraftMixin, bindHangarListeners } from "./ship/hangar-craft.mjs";
import { ShipActionsCombatMixin, bindCombatActionsListeners } from "./ship/actions-combat.mjs";
import { ShipCrewCargoDefileMixin, bindCrewCargoDefileListeners } from "./ship/crew-cargo-defile.mjs";

export class WarhammerShipSheet extends WhActorSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "ship", "wh-holo", "wh-shx"],
      template: "systems/warhammer-dbc/templates/actor/ship-sheet.hbs",
      width: Math.min(1560, Math.max(1100, (globalThis.innerWidth || 1500) - 140)),
      height: Math.min(1020, Math.max(820, (globalThis.innerHeight || 1000) - 24)),
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }]
    });
  }

  getData() {
    return buildShipContext(this, super.getData());
  }

  // ── Посадка офицеров (перетаскивание токена/актора) ──
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) {
    let data = null;
    try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch (e) {}
    if (data && (data.type === "Token" || data.type === "Actor")) return this._onDropActor(event, data);
    return super._onDrop(event);
  }

  async _onDropItem(event, data) {
    if (!this.actor.isOwner) {
      ui.notifications.warn("Добавлять узлы на корабль может только его владелец или ГМ.");
      return false;
    }
    return super._onDropItem(event, data);
  }

  activateListeners(html) {
    super.activateListeners(html);
    // Liber Noctis: панель «Охота в пустоте» на вкладке «Бой» (только кораблям с Узлами VIII).
    injectVoidHunt(this, html[0] ?? html);

    // Доступно всем: открыть лист офицера и освободить своё место.
    bindOfficerPublicListeners(this, html);

    if (!this.isEditable) return;

    bindOfficerEditListeners(this, html);

    // Авто-удаление израсходованных грузов (количество 0) — например потраченных
    // боеголовок/систем наведения. Торпеды-сборки не трогаем (это переиспользуемый профиль).
    const spent = this.actor.items
      .filter(i => i.type === "cargo" && (Number(i.system.quantity) || 0) <= 0)
      .map(i => i.id);
    if (spent.length) { this.actor.deleteEmbeddedDocuments("Item", spent); return; }

    // У торпедных аппаратов урона нет (он от боеголовки) — чистим устаревшее значение.
    const badTorp = this.actor.items
      .filter(i => i.type === "component" && i.system.weapon?.wType === "torpedo" && (i.system.weapon?.damage || "") !== "")
      .map(i => ({ _id: i.id, "system.weapon.damage": "" }));
    if (badTorp.length) { this.actor.updateEmbeddedDocuments("Item", badTorp); return; }

    bindShipyardListeners(this, html);
    bindCrewCargoDefileListeners(this, html);
    bindCombatActionsListeners(this, html);
    bindWeaponsFireListeners(this, html);
    bindHangarListeners(this, html);
  }
}

Object.assign(
  WarhammerShipSheet.prototype,
  ShipOfficersMixin,
  ShipyardMixin,
  ShipWeaponsFireMixin,
  ShipHangarCraftMixin,
  ShipActionsCombatMixin,
  ShipCrewCargoDefileMixin
);
