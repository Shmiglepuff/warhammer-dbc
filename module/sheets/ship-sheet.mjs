// module/sheets/ship-sheet.mjs — фасад листа корабля; функциональные блоки в module/sheets/ship/*.mjs.
import { WhActorSheetBase } from "./v2/legacy-sheet.mjs";
import { closeContextMenu } from "./v2/dom-compat.mjs";
import { ensureShipTemplates } from "../helpers/template-loader.mjs";
import { injectVoidHunt } from "../nightlords/void-hunt.mjs";
import { buildShipContext } from "./ship/context.mjs";
import { ShipOfficersMixin, bindOfficerPublicListeners, bindOfficerEditListeners } from "./ship/officers-drop.mjs";
import { ShipyardMixin, bindShipyardPublicListeners, bindShipyardListeners } from "./ship/shipyard.mjs";
import { ShipWeaponsFireMixin, bindWeaponsFireListeners } from "./ship/weapons-fire.mjs";
import { ShipHangarCraftMixin, bindHangarPublicListeners, bindHangarListeners } from "./ship/hangar-craft.mjs";
import { ShipActionsCombatMixin, bindCombatPublicListeners, bindCombatActionsListeners } from "./ship/actions-combat.mjs";
import { ShipCrewCargoDefileMixin, bindCargoPublicListeners, bindCrewCargoDefileListeners } from "./ship/crew-cargo-defile.mjs";
import { ShipApothecarionMixin, bindApothecarionPublicListeners, bindApothecarionListeners } from "./ship/apothecarion.mjs";

const SHIP_NATIVE_TYPES = new Set(["component", "cargo", "torpedo", "smallCraft"]);

export class WarhammerShipSheet extends WhActorSheetBase {

  static SAFE_VIEW_SELECTOR = [
    ".shx-arc",
    "[data-yd-node]",
    "[data-yd-slot]",
    "[data-yd-goto]",
    "[data-yd-act='edit']",
    ".cargo-group-head",
    "[data-apo-subtab]",
    ".apo-filter",
    ".apo-open-actor"
  ].join(", ");

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "ship", "wh-holo", "wh-shx"],
      template: "systems/warhammer-dbc/templates/actor/ship-sheet.hbs",
      width: Math.min(1560, Math.max(1100, (globalThis.innerWidth || 1500) - 140)),
      height: Math.min(1020, Math.max(820, (globalThis.innerHeight || 1000) - 24)),
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }]
    });
  }

  async _prepareContext(options) {
    await ensureShipTemplates();
    return super._prepareContext(options);
  }

  getData() {
    return buildShipContext(this, super.getData());
  }

  // ── Посадка офицеров (перетаскивание токена/актора) ──
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) {
    const TextEditorCls = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    let data = TextEditorCls?.getDragEventData?.(event) ?? null;
    if (!data) {
      try { data = JSON.parse(event?.dataTransfer?.getData("text/plain") || ""); } catch (e) {}
    }
    if (data && (data.type === "Token" || data.type === "Actor")) {
      if (await this._onDropApothecarionActor(event, data)) return true;
      return this._onDropActor(event, data);
    }
    return super._onDrop(event);
  }

  async _onDropItem(event, data) {
    if (!this.actor.isOwner) {
      ui.notifications.warn("Добавлять узлы и грузы на корабль может только его владелец или ГМ.");
      return false;
    }
    const hadHull = this.actor.items.some(i => i.type === "component" && i.system.kind === "hull");
    const created = await super._onDropItem(event, data);
    const first = Array.isArray(created) ? created[0] : created;
    if (first) {
      if (first.type === "component" && first.system?.kind === "hull" && !hadHull) {
        const hiMax = Number(first.system?.hull?.hullIntegrity) || 0;
        if (hiMax > 0 && (Number(this.actor.system?.hullIntegrity?.value) || 0) <= 0) {
          await this.actor.update({ "system.hullIntegrity.value": hiMax });
        }
      } else if (!SHIP_NATIVE_TYPES.has(first.type)) {
        ui.notifications?.info(`«${first.name}» помещён на бортовой склад (вкладка «Трюм»).`);
      } else if (first.type === "smallCraft" && !this.actor.items.some(i => i.type === "component" && i.system.kind === "weapon" && i.system.weapon?.wType === "bay")) {
        ui.notifications?.info(`«${first.name}» помещено на бортовой склад (вкладка «Трюм») — установите ангарный отсек для запуска.`);
      }
    }
    return created;
  }

  close(options) {
    closeContextMenu();
    return super.close(options);
  }

  _onClose(options) {
    closeContextMenu();
    super._onClose?.(options);
  }

  activateListeners(html) {
    super.activateListeners(html);
    // Liber Noctis: панель «Охота в пустоте» на вкладке «Бой» (только кораблям с Узлами VIII).
    injectVoidHunt(this, html[0] ?? html);

    // Доступно всем (включая Наблюдателей): просмотр офицеров, верфи, дуг, трюма и эскадрилий.
    bindOfficerPublicListeners(this, html);
    bindShipyardPublicListeners(this, html);
    bindCargoPublicListeners(this, html);
    bindCombatPublicListeners(this, html);
    bindHangarPublicListeners(this, html);
    bindApothecarionPublicListeners(this, html);

    if (!this.isEditable) return;

    bindOfficerEditListeners(this, html);
    bindShipyardListeners(this, html);
    bindCrewCargoDefileListeners(this, html);
    bindCombatActionsListeners(this, html);
    bindWeaponsFireListeners(this, html);
    bindHangarListeners(this, html);
    bindApothecarionListeners(this, html);
  }
}

Object.assign(
  WarhammerShipSheet.prototype,
  ShipOfficersMixin,
  ShipyardMixin,
  ShipWeaponsFireMixin,
  ShipHangarCraftMixin,
  ShipActionsCombatMixin,
  ShipCrewCargoDefileMixin,
  ShipApothecarionMixin
);
