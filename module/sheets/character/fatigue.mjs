// module/sheets/character/fatigue.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { rollIcon } from "../../constants/roll-icons.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";
import { Dialog } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";

// Двусторонняя синхронизация system.fatigue.value ↔ system.conditions.fatigued / fatiguedLevel.
let _fatigueSyncInstalled = false;
function installFatigueSyncHook() {
  if (_fatigueSyncInstalled || typeof globalThis.Hooks?.on !== "function") return;
  _fatigueSyncInstalled = true;
  globalThis.Hooks.on("preUpdateActor", (actor, change) => {
    if (!["character", "daemon", "demonPrince"].includes(actor?.type)) return;
    const fu = globalThis.foundry?.utils;
    if (!fu) return;
    const hasFat  = fu.hasProperty(change, "system.fatigue.value");
    const hasCond = fu.hasProperty(change, "system.conditions.fatigued");
    const hasLvl  = fu.hasProperty(change, "system.conditions.fatiguedLevel");
    if (!hasFat && !hasCond && !hasLvl) return;

    const curFat  = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
    const curCond = Boolean(actor.system?.conditions?.fatigued);
    const curLvl  = Math.max(0, Number(actor.system?.conditions?.fatiguedLevel) || 0);

    const nextFat  = hasFat  ? Math.max(0, Number(fu.getProperty(change, "system.fatigue.value")) || 0) : curFat;
    const nextCond = hasCond ? Boolean(fu.getProperty(change, "system.conditions.fatigued")) : curCond;
    const nextLvl  = hasLvl  ? Math.max(0, Number(fu.getProperty(change, "system.conditions.fatiguedLevel")) || 0) : curLvl;

    const fatChanged  = hasFat  && nextFat  !== curFat;
    const condChanged = hasCond && nextCond !== curCond;
    const lvlChanged  = hasLvl  && nextLvl  !== curLvl;

    if (fatChanged || (hasFat && !condChanged && !lvlChanged)) {
      fu.setProperty(change, "system.conditions.fatigued", nextFat > 0);
      fu.setProperty(change, "system.conditions.fatiguedLevel", nextFat);
    } else if (condChanged) {
      const synced = nextCond ? Math.max(1, lvlChanged ? nextLvl : (curLvl || curFat || 1)) : 0;
      fu.setProperty(change, "system.fatigue.value", synced);
      fu.setProperty(change, "system.conditions.fatiguedLevel", synced);
    } else if (lvlChanged) {
      fu.setProperty(change, "system.fatigue.value", nextLvl);
      fu.setProperty(change, "system.conditions.fatigued", nextLvl > 0);
    }
  });
}
installFatigueSyncHook();

export class FatigueMixin {
  async _addFatigue(amount = 1) {
    const system   = this.actor.system;
    const tb        = system.characteristics?.t?.bonus  ?? 0;
    const wb        = system.characteristics?.wp?.bonus ?? 0;
    const threshold = Number(system.fatigue?.max) || (tb + wb);
    const current  = system.fatigue?.value ?? 0;
    const newVal   = current + amount;

    const updates = {
      "system.fatigue.value": newVal,
      "system.conditions.fatigued": newVal > 0,
      "system.conditions.fatiguedLevel": Math.max(0, newVal)
    };

    if (threshold > 0 && newVal >= threshold) {
      const unconsciousMinutes = Math.max(1, 10 - tb);
      updates["system.conditions.unconscious"] = true;

      await this.actor.update(updates);

      const rollMode = chatMode();
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${rollIcon("warn","#ff6b6b")}${esc(this.actor.name)} — Потеря сознания!</div>
          <div class="roll-threshold">
            Усталость: <b>${newVal}</b> ≥ порог (<b>${threshold}</b>) — превышен.
          </div>
          <div class="roll-outcome">
            <span class="roll-failure">
              Персонаж без сознания <b>${unconsciousMinutes}</b> мин.
              (10 − ${tb} = ${unconsciousMinutes}, мин. 1)
            </span>
          </div>
          <div class="roll-threshold" style="font-size:0.85em;">
            После прихода в себя Усталость снижается до порога − 1 = <b>${Math.max(0, threshold - 1)}</b> (стр. 43).
          </div>
        </div>`
      }, rollMode));

      ui.notifications.warn(`${this.actor.name} потерял сознание на ${unconsciousMinutes} минут!`);
    } else {
      await this.actor.update(updates);
      if (newVal >= 1 && current < 1) {
        ui.notifications.info(`${this.actor.name}: Усталость 1+ — штраф −10 на все тесты (кроме T, Inf, Cor).`);
      }
    }
  }

  async _removeFatigue(amount = 1) {
    const system   = this.actor.system;
    const current  = system.fatigue?.value ?? 0;
    const tb        = system.characteristics?.t?.bonus  ?? 0;
    const wb        = system.characteristics?.wp?.bonus ?? 0;
    const threshold = Number(system.fatigue?.max) || (tb + wb);
    // Стр. 43: при выходе из обморока от Усталости её уровень падает до (порог − 1).
    let newVal = Math.max(0, current - amount);
    if (system.conditions?.unconscious && threshold > 0 && current >= threshold) {
      newVal = Math.max(0, Math.min(newVal, threshold - 1));
    }

    const updates = {
      "system.fatigue.value": newVal,
      "system.conditions.fatigued": newVal > 0,
      "system.conditions.fatiguedLevel": Math.max(0, newVal)
    };

    if (system.conditions?.unconscious && newVal < threshold) {
      updates["system.conditions.unconscious"] = false;
    }

    await this.actor.update(updates);
    return newVal;
  }

  async _fatiguePeriodRest() {
    const current = this.actor.system.fatigue?.value ?? 0;
    if (current <= 0) {
      ui.notifications.info(`${this.actor.name}: Усталость и так 0.`);
      return;
    }
    const after = await this._removeFatigue(1);
    const removed = Math.max(0, current - after);

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(this.actor.name)} — Час отдыха</div>
        <div class="roll-outcome">
          <span class="roll-success">Снято Усталости: <b>${removed}</b>. Осталось: <b>${after}</b></span>
        </div>
      </div>`
    }, rollMode));
  }

  async _fatigueSleep() {
    const current = this.actor.system.fatigue?.value ?? 0;
    const tb      = this.actor.system.characteristics?.t?.bonus  ?? 0;
    const wb      = this.actor.system.characteristics?.wp?.bonus ?? 0;

    await this.actor.update({
      "system.fatigue.value":            0,
      "system.conditions.fatigued":      false,
      "system.conditions.fatiguedLevel": 0,
      "system.conditions.unconscious":   false
    });

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(this.actor.name)} — Полноценный сон</div>
        <div class="roll-outcome">
          <span class="roll-success">Вся Усталость снята (было: <b>${current}</b>).</span>
        </div>
      </div>`
    }, rollMode));
  }

  // ── Диалог добавления состояния ───────────────────────────────────────────

  _showAddConditionDialog() {
    const conds = this.actor.system.conditions || {};
    const inactive = Object.entries(CONDITIONS_DEF)
      .filter(([key]) => !conds[key])
      .map(([key, def]) =>
        `<label class="add-cond-label" style="--cond-color:${def.color || "#4dffa6"};">
          <input type="checkbox" class="add-cond-cb" data-condition="${key}"/>
          <span class="add-cond-icon">${def.svg || def.icon}</span>
          <span class="add-cond-name">${def.label}</span>
        </label>`
      ).join("");

    if (!inactive) {
      ui.notifications.info("Все состояния уже активны!");
      return;
    }

    new Dialog({
      title: "Добавить состояние",
      content: `
        <div class="wh-add-condition-form">
          <div class="add-cond-list">${inactive}</div>
        </div>`,
      buttons: {
        add: {
          icon: '<i class="fas fa-plus"></i>',
          label: "Добавить",
          callback: async html => {
            const updates = {};
            html.find(".add-cond-cb:checked").each((_, cb) => {
              const key = cb.dataset.condition;
              const def = CONDITIONS_DEF[key];
              updates[`system.conditions.${key}`] = true;
              if (def?.hasLevel && def.levelField) {
                const cur = Number(this.actor.system.conditions?.[def.levelField]) || 0;
                const nextLvl = Math.max(1, cur);
                updates[`system.conditions.${def.levelField}`] = nextLvl;
                if (key === "fatigued") {
                  const curFat = Number(this.actor.system.fatigue?.value) || 0;
                  const synced = Math.max(nextLvl, curFat);
                  updates["system.fatigue.value"] = synced;
                  updates[`system.conditions.${def.levelField}`] = synced;
                }
              }
            });
            if (Object.keys(updates).length > 0) {
              await this.actor.update(updates);
            }
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "add"
    }, { classes: ["dialog", "wh-add-condition-dialog", "warhammer-dbc", "wh-holo"], width: 360 }).render(true);
  }

  // ── Диалог атаки ─────────────────────────────────────────────────────────
}
