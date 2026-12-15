// module/sheets/character/fatigue.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { rollIcon } from "../../constants/roll-icons.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";
import { Dialog } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  SLOW_CHAR_DAMAGE_FLAG,
  computeRestCharDamageRecovery,
  hasAnyCharDamage
} from "../../helpers/char-damage-recovery.mjs";

const SYS = "warhammer-dbc";

// Двусторонняя синхронизация усталости регистрируется в module/hooks/document-lifecycle.mjs.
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
    const charDmg = this.actor.system.charDamage || {};
    const slowPools = this.actor.getFlag?.(SYS, SLOW_CHAR_DAMAGE_FLAG) || [];
    const hasCd = hasAnyCharDamage(charDmg);
    if (current <= 0 && !hasCd) {
      ui.notifications.info(`${this.actor.name}: Усталость и урон в характеристики и так 0.`);
      return;
    }

    let after = current;
    let removed = 0;
    if (current > 0) {
      after = await this._removeFatigue(1);
      removed = Math.max(0, current - after);
    }

    const rec = computeRestCharDamageRecovery(charDmg, slowPools, 1);
    const cdUpd = { ...rec.updates };
    if (rec.nextPools.length) {
      cdUpd[`flags.${SYS}.${SLOW_CHAR_DAMAGE_FLAG}`] = rec.nextPools;
    } else if (Array.isArray(slowPools) && slowPools.length) {
      cdUpd[`flags.${SYS}.-=${SLOW_CHAR_DAMAGE_FLAG}`] = null;
    }
    if (Object.keys(cdUpd).length) {
      await this.actor.update(cdUpd);
    }

    const lines = [];
    if (removed > 0) {
      lines.push(`<span class="roll-success">Снято Усталости: <b>${removed}</b>. Осталось: <b>${after}</b>.</span>`);
    }
    if (rec.healedByStat.length) {
      const list = rec.healedByStat.map(h => `<b>${esc(h.abbr)}</b> −${h.healed} (${h.before} → ${h.after})`).join(", ");
      lines.push(`<span class="roll-success">Урон в характеристики (1/ч): ${list}.</span>`);
    }
    if (rec.slowNotes.length) {
      lines.push(`<div class="roll-threshold" style="font-size:0.86em;">Замедленное восстановление: ${rec.slowNotes.map(n => esc(n)).join(" · ")}.</div>`);
    }
    if (!lines.length) {
      lines.push(`<span class="roll-success">Час отдыха завершён.</span>`);
    }

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(this.actor.name)} — Час отдыха (1 ч)</div>
        <div class="roll-outcome">${lines.join("<br/>")}</div>
      </div>`
    }, rollMode));
  }

  async _fatigueSleep() {
    const current = this.actor.system.fatigue?.value ?? 0;
    const charDmg = this.actor.system.charDamage || {};
    const slowPools = this.actor.getFlag?.(SYS, SLOW_CHAR_DAMAGE_FLAG) || [];
    // Полноценный сон = 8 часов: снимает всю Усталость, восстанавливает до 8 ед. обычного урона
    // в характеристики (1/ч по корбуку Doom BC) и продвигает замедленный урон (Импровизированная Руна: 1/8 ч).
    const rec = computeRestCharDamageRecovery(charDmg, slowPools, 8);
    const updates = {
      "system.fatigue.value":            0,
      "system.conditions.fatigued":      false,
      "system.conditions.fatiguedLevel": 0,
      "system.conditions.unconscious":   false,
      ...rec.updates
    };
    if (rec.nextPools.length) {
      updates[`flags.${SYS}.${SLOW_CHAR_DAMAGE_FLAG}`] = rec.nextPools;
    } else if (Array.isArray(slowPools) && slowPools.length) {
      updates[`flags.${SYS}.-=${SLOW_CHAR_DAMAGE_FLAG}`] = null;
    }
    await this.actor.update(updates);

    const lines = [
      `<span class="roll-success">Вся Усталость снята (было: <b>${current}</b>).</span>`
    ];
    if (rec.healedByStat.length) {
      const list = rec.healedByStat.map(h => `<b>${esc(h.abbr)}</b> −${h.healed} (${h.before} → ${h.after})`).join(", ");
      lines.push(`<span class="roll-success">Урон в характеристики (8 ч): ${list}.</span>`);
    }
    if (rec.slowNotes.length) {
      lines.push(`<div class="roll-threshold" style="font-size:0.86em;">Замедленное восстановление: ${rec.slowNotes.map(n => esc(n)).join(" · ")}.</div>`);
    }

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(this.actor.name)} — Полноценный сон (8 ч)</div>
        <div class="roll-outcome">${lines.join("<br/>")}</div>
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
