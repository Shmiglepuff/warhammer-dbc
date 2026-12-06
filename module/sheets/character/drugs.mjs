// module/sheets/character/drugs.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode, resolveCharFormula } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";
import { _computeWoundHealing, _applyEffectExtras } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";

export class DrugMixin {
  async _rollAddictionTest(item, charKey = "t", testMod = 0) {
    const charTotal   = this.actor.system.characteristics[charKey]?.total ?? 0;
    const fatigue     = this._getFatiguePenalty(charKey);
    const eff         = charTotal + testMod + fatigue;
    const wasAddicted = item?.system?.addiction?.isAddicted || false;

    const roll    = await new Roll("1d100").evaluate();
    const rv      = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал.
    const _t      = evalTest(rv, eff);
    const success = _t.success;
    const deg     = _t.deg;
    const abbr    = CHARACTERISTICS[charKey]?.abbr ?? charKey.toUpperCase();
    const name    = item?.name ?? "Наркотик";

    let outcome;
    if (success) {
      if (wasAddicted && item) {
        // Срыв зависимости — избавление
        await item.update({ "system.addiction.isAddicted": false });
        const still = this.actor.items.some(i =>
          i.type === "drug" && i.id !== item.id &&
          i.system.addiction?.hasAddiction && i.system.addiction?.isAddicted
        );
        if (!still) await this.actor.update({ "system.conditions.addicted": false });
        outcome = `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Зависимость преодолена!</span>`;
      } else {
        outcome = `<span class="roll-success">Сопротивление успешно — ${deg} ${_degWord(deg)}</span>`;
      }
    } else {
      // Провал → персонаж зависим от ЭТОГО препарата
      if (item) await item.update({ "system.addiction.isAddicted": true });
      await this.actor.update({ "system.conditions.addicted": true });
      outcome = wasAddicted
        ? `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Зависимость сохраняется.</span>`
        : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Персонаж стал зависим!</span>`;
    }

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("warn","#ffb84d")}Тест Зависимости — ${esc(name)}</div>
          <div class="roll-threshold">
            ${abbr}: <b>${charTotal}</b>${testMod !== 0 ? ` ${testMod >= 0 ? "+" : ""}${testMod}` : ""}${fatigue !== 0 ? ` 😓 ${fatigue}` : ""}
            → Порог: <b>${eff}</b>
          </div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcome}</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── ПСАЙКАНА
  // ══════════════════════════════════════════════════════════════════════════

  async _applyDrug(item, recipient = null) {
    const sys          = item.system;
    const owner        = this.actor;           // владелец препарата — расходует дозу
    const actor        = recipient || owner;   // получатель эффекта
    const applyToOther = actor !== owner;
    const qty          = (sys.quantity || 0) - 1;

    if (qty < 0) {
      ui.notifications.warn(`Препарат «${item.name}» закончился!`);
      return;
    }

    // ── Автоматический бросок длительности ───────────────────────────────────
    let resolvedRounds  = 0;
    let durationRollStr = "";
    let durationRoll    = null;

    if (sys.duration) {
      const chars = actor.system.characteristics;
      const resolvedFormula = resolveCharFormula(sys.duration, chars, actor.system.corruptionBonus ?? 0);

      try {
        durationRoll = await new Roll(resolvedFormula).evaluate();
        const roll = durationRoll;
        resolvedRounds = roll.total;

        // Строим строку с результатами кубиков [X]+Y
        if (roll.terms) {
          const parts = [];
          for (const term of roll.terms) {
            if (term.results) {
              const s = term.results
                .filter(r => r.active)
                .reduce((a, r) => a + r.result, 0);
              parts.push(`[${s}]`);
            } else if (term.operator !== undefined) {
              parts.push(term.operator);
            } else if (term.number !== undefined) {
              parts.push(String(term.number));
            }
          }
          durationRollStr = parts.join("") + ` = ${resolvedRounds}`;
        } else {
          durationRollStr = String(resolvedRounds);
        }
      } catch(e) {
        console.warn(`Не удалось бросить формулу длительности: ${sys.duration}`, e);
        durationRollStr = sys.duration;
      }
    }

    // ── Обновляем предмет ─────────────────────────────────────────────────────
    const itemUpdates = {
      "system.quantity":                      qty,
      "system.activeEffect.isActive":         true,
      "system.activeEffect.isAfterEffect":    false,
      "system.activeEffect.appliedAt":        game.time.worldTime,
      "system.activeEffect.roundsRemaining":  resolvedRounds,
      // сброс возможного урона в характеристику от прошлого пост-эффекта
      "system.activeEffect.charDamageStat":   "",
      "system.activeEffect.charDamageAmount": 0
    };

    // ── Применяем эффекты на актора ───────────────────────────────────────────
    const actorUpdates = {};
    const fx = sys.specialEffects || {};

    // Снять уровни кровотечения
    if (fx.removesBleedingLevels > 0) {
      const cur    = actor.system.conditions?.bleedingLevel || 0;
      const newVal = Math.max(0, cur - fx.removesBleedingLevels);
      actorUpdates["system.conditions.bleedingLevel"] = newVal;
      actorUpdates["system.conditions.bleeding"]      = newVal > 0;
    }

    // Снять усталость
    if (fx.removesFatigueLevels > 0) {
      const cur    = actor.system.conditions?.fatiguedLevel || 0;
      const newVal = Math.max(0, cur - fx.removesFatigueLevels);
      actorUpdates["system.conditions.fatiguedLevel"] = newVal;
      actorUpdates["system.conditions.fatigued"]      = newVal > 0;
      const fatVal = actor.system.fatigue?.value || 0;
      actorUpdates["system.fatigue.value"] = Math.max(0, fatVal - fx.removesFatigueLevels);
    }

    // Снять раны (ЛЕЧЕНИЕ: восстанавливаем здоровье — сначала критический урон, затем текущие до максимума)
    if (fx.removesWounds > 0) {
      Object.assign(actorUpdates, _computeWoundHealing(actor.system, fx.removesWounds));
    }

    // Снять состояние
    if (fx.removesCondition) {
      const condDef     = CONDITIONS_DEF[fx.removesCondition];
      const lvlToRemove = fx.removesConditionLevel || 0;

      if (condDef?.hasLevel && condDef.levelField && lvlToRemove > 0) {
        const curLvl = actor.system.conditions?.[condDef.levelField] || 0;
        const newLvl = Math.max(0, curLvl - lvlToRemove);
        actorUpdates[`system.conditions.${condDef.levelField}`]  = newLvl;
        actorUpdates[`system.conditions.${fx.removesCondition}`] = newLvl > 0;
        if (fx.removesCondition === "fatigued") {
          const fatVal = actor.system.fatigue?.value || 0;
          actorUpdates["system.fatigue.value"] = Math.max(0, fatVal - lvlToRemove);
        }
      } else {
        actorUpdates[`system.conditions.${fx.removesCondition}`] = false;
        if (condDef?.hasLevel && condDef.levelField) {
          actorUpdates[`system.conditions.${condDef.levelField}`] = 0;
        }
        if (fx.removesCondition === "fatigued") {
          actorUpdates["system.fatigue.value"] = 0;
        }
      }
    }

    // Снять радиацию
    if (fx.removesRadiation) {
      actorUpdates["system.conditions.radiation"]      = false;
      actorUpdates["system.conditions.radiationLevel"] = 0;
    }

    // Наложить состояние
    if (fx.grantsCondition) {
      const condDef    = CONDITIONS_DEF[fx.grantsCondition];
      const lvlToGrant = fx.grantsConditionLevel ?? 1;
      actorUpdates[`system.conditions.${fx.grantsCondition}`] = true;
      if (condDef?.hasLevel && condDef.levelField) {
        const curLvl = actor.system.conditions?.[condDef.levelField] || 0;
        actorUpdates[`system.conditions.${condDef.levelField}`] = curLvl + lvlToGrant;
      }
      if (fx.grantsCondition === "fatigued") {
        const fatVal = actor.system.fatigue?.value || 0;
        actorUpdates["system.fatigue.value"] = fatVal + lvlToGrant;
      }
    }

    // Нейтрализует препараты
    if (fx.counteractsDrugs) {
      for (const drugItem of actor.items.filter(
        i => i.type === "drug" && i.id !== item.id && i.system.activeEffect?.isActive
      )) {
        await drugItem.update({
          "system.activeEffect.isActive":        false,
          "system.activeEffect.isAfterEffect":   false,
          "system.activeEffect.roundsRemaining": 0,
          "system.activeEffect.charDamageStat":   "",
          "system.activeEffect.charDamageAmount": 0
        });
      }
    }

    // Доп. (мульти-) эффекты: Обескровливание, лечение/урон по формуле, доп. Усталость
    const extras = await _applyEffectExtras(actor, fx);
    Object.assign(actorUpdates, extras.updates);

    if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);

    if (applyToOther) {
      // Владелец всегда расходует дозу.
      await item.update({ "system.quantity": qty });

      // Длящийся эффект (модификаторы характеристик или пост-эффект) нужно
      // отслеживать в листе ЦЕЛИ — создаём активную копию препарата у неё.
      // Для чисто мгновенных медикаментов (лечение/снятие состояний) копия не
      // нужна — эффекты уже применены к цели выше.
      const hasOngoing =
        sys.hasAfterEffect ||
        Object.values(sys.statMods || {}).some(v => typeof v === "number" && v !== 0);

      if (hasOngoing) {
        const drugData = item.toObject();
        delete drugData._id;
        drugData.system.quantity     = 0; // доза уже «в» цели, переприменить нельзя
        drugData.system.activeEffect = {
          isActive:         true,
          isAfterEffect:    false,
          appliedAt:        game.time.worldTime,
          expiresAt:        null,
          roundsRemaining:  resolvedRounds,
          charDamageStat:   "",
          charDamageAmount: 0
        };
        try {
          await Item.create(drugData, { parent: actor });
        } catch(e) {
          ui.notifications.error(`Не удалось применить «${item.name}» на ${actor.name} (нет прав на изменение цели?).`);
          console.error(e);
        }
      }
    } else {
      await item.update(itemUpdates);
    }

    // ── Сообщение в чат ───────────────────────────────────────────────────────
    const categoryIcon = {
      medicine: "💊", narcotic: "💉", poison: "☠️", elixir: "⚗️"
    }[sys.drugCategory] || "💊";

    const DELIVERY_RU = {
      injection: "Инъекция", gas: "Газ/Аэрозоль", liquid: "Жидкость",
      smoke: "Курение", patch: "Припарка", pill: "Таблетка",
      food: "Еда", wound: "Рана", contact: "Контакт",
      gas_contact: "Газ-Контакт", gas_eye: "Газ-Глаза"
    };

    // Модификаторы характеристик
    const statModParts = [];
    for (const [k, v] of Object.entries(sys.statMods || {})) {
      if (v && v !== 0) statModParts.push(
        `${k.toUpperCase()} ${v > 0 ? "+" : ""}${v}`
      );
    }

    let chatContent = `<div class="wh-roll-result">
      <div class="roll-header">${categoryIcon} ${esc(item.name)}</div>`;

    if (applyToOther)
      chatContent += `<div class="roll-threshold">${rollIcon("target","#4dffa6")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>`;

    if (sys.deliveryMethod)
      chatContent += `<div class="roll-threshold">Приём: <b>${DELIVERY_RU[sys.deliveryMethod] ?? sys.deliveryMethod}</b></div>`;

    // Длительность с результатом броска
    if (sys.duration) {
      if (durationRollStr) {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${sys.duration}</b> → <b>${durationRollStr}</b> раундов/минут</div>`;
      } else {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${sys.duration}</b></div>`;
      }
    }

    if (sys.effect)
      chatContent += `<div class="roll-outcome"><span class="roll-success">${rollIcon("bolt","#ffb84d")}Эффект: ${sys.effect}</span></div>`;

    if (statModParts.length > 0)
      chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${statModParts.join(", ")}</b></div>`;

    if (fx.removesBleedingLevels > 0)
      chatContent += `<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
    if (fx.removesFatigueLevels > 0)
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
    if (fx.removesWounds > 0)
      chatContent += `<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Восстановлено Ран: <b>${fx.removesWounds}</b></div>`;
    for (const l of extras.lines)
      chatContent += `<div class="roll-threshold">${l}</div>`;
    if (fx.removesCondition) {
      const lvl = fx.removesConditionLevel || 0;
      chatContent += `<div class="roll-threshold">Снято${lvl > 0 ? ` ${lvl} ур.` : ""}: <b>${fx.removesCondition}</b></div>`;
    }
    if (fx.removesRadiation)
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Радиация снята</div>`;
    if (fx.grantsCondition) {
      const lvl = fx.grantsConditionLevel ?? 1;
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${fx.grantsCondition}</b></div>`;
    }
    if (fx.counteractsDrugs)
      chatContent += `<div class="roll-threshold">${rollIcon("spark","#6fe6ff")}Нейтрализует все активные препараты</div>`;
    if (fx.immuneToPoisons)
      chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Иммунитет к ядам активен</div>`;
    if (fx.bonusVsPoisons && fx.bonusVsPoisons !== 0)
      chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Бонус против ядов: <b>+${fx.bonusVsPoisons}</b></div>`;
    if (fx.customEffect)
      chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;

    // Пост-эффект — превью
    if (sys.hasAfterEffect) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}Пост-эффект: ${sys.afterEffect || "—"}`;
      if (sys.afterEffectDice) chatContent += ` [${sys.afterEffectDice}]`;
      chatContent += `</span></div>`;
    }

    chatContent += `<div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">
      Осталось: ${qty}
    </div></div>`;

    const rollMode = chatMode();
    const allRolls = [...(durationRoll ? [durationRoll] : []), ...extras.rolls];
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: owner }),
      content: chatContent,
      ...(allRolls.length ? { rolls: allRolls } : {}),
      sound:   CONFIG.sounds.dice
    }, rollMode));
  }
}
