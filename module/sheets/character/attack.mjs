// module/sheets/character/attack.mjs — тонкий фасад атак (реэкспорт хелперов + AttackMixin).

import { beginTargeting } from "../../combat/aim.mjs";
import { buildAttackDialogModel } from "./attack-calc.mjs";
import { renderAttackDialogContent } from "./attack-dialog-view.mjs";
import { wireAttackDialog } from "./attack-dialog-wire.mjs";
import { executeAttackFromDialog, showAttackDialogNoWeapon, showAttackDialogWithTechnique } from "./attack-execute.mjs";

export { deathWorldNoSurprise, fortressRangedHatredMods } from "../../combat/attack/profile.mjs";
export { computeAimBonus, computeRangeZones, classifyRangeDistance } from "./attack-calc.mjs";

export class AttackMixin {
  async _showAttackDialog(item, techniqueOpts = {}) {
    const model = buildAttackDialogModel(this, item, techniqueOpts);
    const content = renderAttackDialogContent(model);
    const state = { autoFail: false };

    const holder = document.createElement("div");
    holder.innerHTML = content;
    const result = await foundry.applications.api.DialogV2.wait({
      window: {
        title: `Атака: ${item.name}`,
        icon: model.isMelee ? "fa-solid fa-hand-fist" : "fa-solid fa-crosshairs",
        resizable: true
      },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-atk-dialog", "wh-atk3-dialog"],
      position: { width: 600, height: "auto" },
      content: holder,
      buttons: [
        {
          action: "roll", label: "Бросок!", icon: "fa-solid fa-dice-d20", default: true, class: "a3-roll",
          callback: (_ev, _btn, dialog) => executeAttackFromDialog(this, dialog.element, model, state)
        },
        ...(canvas?.ready ? [{
          action: "retarget", label: model.targetTok ? "Сменить цель" : "Выбрать цель",
          icon: "fa-solid fa-crosshairs", class: "a3-retarget",
          callback: () => "retarget"
        }] : []),
        { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", type: "button", class: "a3-cancel" }
      ],
      rejectClose: false,
      render: (_ev, dialog) => wireAttackDialog(dialog, this, model, state)
    });

    if (state.reopen) {
      return this._showAttackDialog(item, { ...techniqueOpts, ...state.reopen });
    }
    if (result === "retarget") {
      beginTargeting(this.actor, item, () => this._showAttackDialog(item, techniqueOpts), techniqueOpts.techniqueLabel || "");
      return null;
    }
    return result === true ? true : null;
  }

  _showAttackDialogWithTechnique(item, techDef, stanceDef, techKey = "") {
    return showAttackDialogWithTechnique(this, item, techDef, stanceDef, techKey);
  }

  _showAttackDialogNoWeapon(techDef) {
    return showAttackDialogNoWeapon(this, techDef);
  }
}
