// module/sheets/item-sheet.mjs
// Фасад листа предмета: оркестрирует контекст и слушатели, делегируя логику модулям в module/sheets/item/.

import { WhItemSheetBase }                                   from "./v2/legacy-sheet.mjs";
import { buildItemHeader, applyQualityReminders, wrapIxFields } from "./item/header-chrome.mjs";
import { applyCombatContext }                                from "./item/context-combat.mjs";
import { applyShipSpaceContext }                             from "./item/context-ship-space.mjs";
import { applyCharacterContext }                             from "./item/context-character.mjs";
import { bindCombatFieldMode, bindCombatListeners }          from "./item/listeners-combat.mjs";
import { assembleTorpedo, bindShipQualityListeners,
         bindMetaListeners }                                 from "./item/listeners-meta.mjs";

export class WarhammerItemSheet extends WhItemSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes:  ["warhammer-dbc", "sheet", "item", "wh-holo"],
      template: "systems/warhammer-dbc/templates/item/item-sheet.hbs",
      width:    680,
      height:   720,
      tabs:     [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "info" }]
    });
  }

  getData() {
    const context  = super.getData();
    context.system = foundry.utils.deepClone(this.item.system);
    Object.assign(context, buildItemHeader(this.item));

    context.system.balanceStr      = String(context.system.balance      ?? "0");
    // availabilityStr всегда строка для корректного сравнения в HBS
    context.system.availabilityStr = String(context.system.availability ?? "0");
    context.system.weaponTypesRaw  = (context.system.weaponTypes || []).join(", ");

    applyCombatContext(this.item, context);
    applyShipSpaceContext(this.item, context);
    applyCharacterContext(this.item, context);
    applyQualityReminders(this.item, context);

    return context;
  }

  async _assembleTorpedo(n) {
    return assembleTorpedo(this.item, n);
  }

  _ixHeader() {
    return buildItemHeader(this.item);
  }

  _ixWrapFields(root) {
    wrapIxFields(root);
  }

  activateListeners(html) {
    wrapIxFields(html[0] ?? html);
    super.activateListeners(html);

    // Голо-тема для листа небесного тела (планеты/станции).
    if (this.item.type === "celestialBody") this.element?.classList?.add("wh-holo");
    if (!this.isEditable) return;

    bindCombatFieldMode(this, html);
    bindShipQualityListeners(this, html);
    bindMetaListeners(this, html);
    bindCombatListeners(this, html);
  }
}
