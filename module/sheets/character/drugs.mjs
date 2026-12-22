import { hasNectar, switchDependence } from "../../elite/passive-rules.mjs";
// module/sheets/character/drugs.mjs — препараты, зависимости и пост-эффекты листа персонажа
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode, resolveCharFormula } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";
import { _computeWoundHealing, _applyEffectExtras } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";

const CATEGORY_ICON = { medicine: "💊", narcotic: "💉", poison: "☠️", elixir: "⚗️" };
const DELIVERY_RU = {
  injection: "Инъекция", gas: "Газ/Аэрозоль", liquid: "Жидкость",
  smoke: "Курение", patch: "Припарка", pill: "Таблетка",
  food: "Еда", wound: "Рана", contact: "Контакт",
  gas_contact: "Газ-Контакт", gas_eye: "Газ-Глаза"
};

function _formatDiceTerms(roll, fallback = "") {
  if (!roll?.terms) return fallback;
  const parts = [];
  for (const term of roll.terms) {
    if (term.results) {
      const s = term.results.filter(r => r.active).reduce((a, r) => a + r.result, 0);
      parts.push(`[${s}]`);
    } else if (term.operator !== undefined) parts.push(term.operator);
    else if (term.number !== undefined) parts.push(String(term.number));
  }
  return parts.join("");
}

/** Применяет композиционно (без затирания fatigue.value) общие эффекты блока fx в actorUpdates. */
function _mergeConditionAndFatigueEffects(actor, fx, actorUpdates, { allowRemovals = true } = {}) {
  const curFatVal = () => actorUpdates["system.fatigue.value"] ?? (actor.system.fatigue?.value || 0);
  const curCondLvl = (field) => actorUpdates[`system.conditions.${field}`] ?? (actor.system.conditions?.[field] || 0);

  if (fx.removesBleedingLevels > 0) {
    const newVal = Math.max(0, curCondLvl("bleedingLevel") - fx.removesBleedingLevels);
    actorUpdates["system.conditions.bleedingLevel"] = newVal;
    actorUpdates["system.conditions.bleeding"] = newVal > 0;
  }

  if (fx.removesFatigueLevels > 0) {
    const newLvl = Math.max(0, curCondLvl("fatiguedLevel") - fx.removesFatigueLevels);
    actorUpdates["system.conditions.fatiguedLevel"] = newLvl;
    actorUpdates["system.conditions.fatigued"] = newLvl > 0;
    actorUpdates["system.fatigue.value"] = Math.max(0, curFatVal() - fx.removesFatigueLevels);
  }

  if (fx.removesWounds > 0) {
    Object.assign(actorUpdates, _computeWoundHealing(actor.system, fx.removesWounds));
  }

  if (allowRemovals && fx.removesCondition) {
    const condDef = CONDITIONS_DEF[fx.removesCondition];
    const lvlToRemove = fx.removesConditionLevel || 0;
    if (condDef?.hasLevel && condDef.levelField && lvlToRemove > 0) {
      const newLvl = Math.max(0, curCondLvl(condDef.levelField) - lvlToRemove);
      actorUpdates[`system.conditions.${condDef.levelField}`] = newLvl;
      actorUpdates[`system.conditions.${fx.removesCondition}`] = newLvl > 0;
      if (fx.removesCondition === "fatigued") {
        actorUpdates["system.fatigue.value"] = Math.max(0, curFatVal() - lvlToRemove);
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

  if (allowRemovals && fx.removesRadiation) {
    actorUpdates["system.conditions.radiation"] = false;
    actorUpdates["system.conditions.radiationLevel"] = 0;
  }

  if (fx.grantsCondition) {
    const condDef = CONDITIONS_DEF[fx.grantsCondition];
    const lvlToGrant = fx.grantsConditionLevel ?? 1;
    actorUpdates[`system.conditions.${fx.grantsCondition}`] = true;
    if (condDef?.hasLevel && condDef.levelField) {
      actorUpdates[`system.conditions.${condDef.levelField}`] = curCondLvl(condDef.levelField) + lvlToGrant;
    }
    if (fx.grantsCondition === "fatigued") {
      actorUpdates["system.fatigue.value"] = curFatVal() + lvlToGrant;
    }
  }
}

/** Сливает extras.updates в actorUpdates без затирания уже вычисленной усталости. */
function _mergeExtrasUpdates(actorUpdates, extrasUpdates, fx) {
  const prevFat = actorUpdates["system.fatigue.value"];
  Object.assign(actorUpdates, extrasUpdates);
  if (fx?.grantsFatigue > 0 && prevFat !== undefined) {
    actorUpdates["system.fatigue.value"] = prevFat + fx.grantsFatigue;
  }
}

export class DrugMixin {
  async _rollAddictionTest(item, charKey = "t", testMod = 0) {
    const charTotal   = this.actor.system.characteristics[charKey]?.total ?? 0;
    const fatigue     = this._getFatiguePenalty(charKey);
    const eff         = charTotal + testMod + fatigue;
    const wasAddicted = item?.system?.addiction?.isAddicted || false;

    const roll    = await new Roll("1d100").evaluate();
    const rv      = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал, плюс Unnatural / Poisoned.
    const _t      = evalTest(rv, eff, testOpts(this.actor, charKey));
    const success = _t.success;
    const deg     = _t.deg;
    const abbr    = CHARACTERISTICS[charKey]?.abbr ?? charKey.toUpperCase();
    const name    = item?.name ?? "Наркотик";

    let outcome;
    if (success) {
      if (wasAddicted && item) {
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
            ${esc(abbr)}: <b>${charTotal}</b>${testMod !== 0 ? ` ${testMod >= 0 ? "+" : ""}${testMod}` : ""}${fatigue !== 0 ? ` 😓 ${fatigue}` : ""}
            → Порог: <b>${eff}</b>
          </div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcome}</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));
  }

  async _applyDrug(item, recipient = null) {
    const sys          = item.system;
    const owner        = this.actor;
    const actor        = recipient || owner;
    const applyToOther = actor !== owner;
    const qty          = (sys.quantity || 0) - 1;

    if (qty < 0) {
      ui.notifications.warn(`Препарат «${item.name}» закончился!`);
      return;
    }

    let resolvedRounds  = 0;
    let durationRollStr = "";
    let durationRoll    = null;

    if (sys.duration) {
      const chars = actor.system.characteristics;
      const resolvedFormula = resolveCharFormula(sys.duration, chars, actor.system.corruptionBonus ?? 0);
      try {
        durationRoll = await new Roll(resolvedFormula).evaluate();
        resolvedRounds = durationRoll.total;
        const termsStr = _formatDiceTerms(durationRoll);
        durationRollStr = termsStr ? `${termsStr} = ${resolvedRounds}` : String(resolvedRounds);
      } catch (e) {
        console.warn(`Не удалось бросить формулу длительности: ${sys.duration}`, e);
        durationRollStr = sys.duration;
      }
    }

    const itemUpdates = {
      "system.quantity":                      qty,
      "system.activeEffect.isActive":         true,
      "system.activeEffect.isAfterEffect":    false,
      "system.activeEffect.appliedAt":        game.time.worldTime,
      "system.activeEffect.roundsRemaining":  resolvedRounds,
      "system.activeEffect.charDamageStat":   "",
      "system.activeEffect.charDamageAmount": 0
    };

    const actorUpdates = {};
    const fx = sys.specialEffects || {};
    _mergeConditionAndFatigueEffects(actor, fx, actorUpdates, { allowRemovals: true });

    const extras = await _applyEffectExtras(actor, fx);
    _mergeExtrasUpdates(actorUpdates, extras.updates, fx);

    const clearActiveDrugsOnTarget = async () => {
      if (!fx.counteractsDrugs) return;
      const toClear = actor.items.filter(
        i => i.type === "drug" && i.id !== item.id && i.system.activeEffect?.isActive
      );
      if (!toClear.length) return;
      const patch = {
        "system.activeEffect.isActive":        false,
        "system.activeEffect.isAfterEffect":   false,
        "system.activeEffect.roundsRemaining": 0,
        "system.activeEffect.charDamageStat":   "",
        "system.activeEffect.charDamageAmount": 0
      };
      if (typeof actor.updateEmbeddedDocuments === "function") {
        await actor.updateEmbeddedDocuments("Item", toClear.map(d => ({ _id: d.id, ...patch })));
      } else {
        for (const drugItem of toClear) await drugItem.update(patch);
      }
    };

    const nectar = hasNectar(actor, item);
    let consumed = item;
    let gmAssisted = false;
    let remainingQty = qty;
    if (applyToOther && !actor.isOwner) {
      gmAssisted = true;
      remainingQty = sys.quantity || 0;
      ui.notifications.warn(`Нет прав на изменение «${actor.name}»: отправлена карточка для ГМа/владельца, количество «${item.name}» не списано.`);
    } else if (applyToOther) {
      try {
        await clearActiveDrugsOnTarget();
        if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);
        const hasOngoing =
          nectar || sys.hasAfterEffect ||
          Object.values(sys.statMods || {}).some(v => typeof v === "number" && v !== 0);
        if (hasOngoing) {
          const drugData = item.toObject();
          delete drugData._id;
          delete drugData.folder;
          delete drugData.sort;
          drugData.system.quantity     = 0;
          drugData.system.activeEffect = {
            isActive:         true,
            isAfterEffect:    false,
            appliedAt:        game.time.worldTime,
            expiresAt:        null,
            roundsRemaining:  resolvedRounds,
            charDamageStat:   "",
            charDamageAmount: 0
          };
          consumed = await Item.create(drugData, { parent: actor });
        }
        await item.update({ "system.quantity": qty });
      } catch (e) {
        ui.notifications.error(`Не удалось применить «${item.name}» на ${actor.name} (нет прав на изменение цели?). Количество не списано.`);
        console.error(e);
        return;
      }
    } else {
      await clearActiveDrugsOnTarget();
      if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);
      await item.update(itemUpdates);
    }

    if (!gmAssisted && nectar && consumed) await switchDependence(actor, consumed);
    const categoryIcon = CATEGORY_ICON[sys.drugCategory] || "💊";
    const statModParts = [];
    for (const [k, v] of Object.entries(sys.statMods || {})) {
      if (v && v !== 0) statModParts.push(`${esc(k.toUpperCase())} ${v > 0 ? "+" : ""}${v}`);
    }

    let chatContent = `<div class="wh-roll-result">
      <div class="roll-header">${categoryIcon} ${esc(item.name)}</div>`;

    if (applyToOther) {
      chatContent += `<div class="roll-threshold">${rollIcon("target","#4dffa6")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>`;
    }
    if (sys.deliveryMethod) {
      chatContent += `<div class="roll-threshold">Приём: <b>${esc(DELIVERY_RU[sys.deliveryMethod] ?? sys.deliveryMethod)}</b></div>`;
    }
    if (sys.duration) {
      if (durationRollStr) {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${esc(sys.duration)}</b> → <b>${esc(durationRollStr)}</b> раундов/минут</div>`;
      } else {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${esc(sys.duration)}</b></div>`;
      }
    }
    if (sys.effect) {
      chatContent += `<div class="roll-outcome"><span class="roll-success">${rollIcon("bolt","#ffb84d")}Эффект: ${esc(sys.effect)}</span></div>`;
    }
    if (statModParts.length > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${statModParts.join(", ")}</b></div>`;
    }
    if (fx.removesBleedingLevels > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
    }
    if (fx.removesFatigueLevels > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
    }
    if (fx.removesWounds > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Восстановлено Ран: <b>${fx.removesWounds}</b></div>`;
    }
    for (const l of extras.lines) {
      chatContent += `<div class="roll-threshold">${l}</div>`;
    }
    if (fx.removesCondition) {
      const lvl = fx.removesConditionLevel || 0;
      const condName = CONDITIONS_DEF[fx.removesCondition]?.label || fx.removesCondition;
      chatContent += `<div class="roll-threshold">Снято${lvl > 0 ? ` ${lvl} ур.` : ""}: <b>${esc(condName)}</b></div>`;
    }
    if (fx.removesRadiation) {
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Радиация снята</div>`;
    }
    if (fx.grantsCondition) {
      const lvl = fx.grantsConditionLevel ?? 1;
      const condName = CONDITIONS_DEF[fx.grantsCondition]?.label || fx.grantsCondition;
      chatContent += `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${esc(condName)}</b></div>`;
    }
    if (fx.counteractsDrugs) {
      chatContent += `<div class="roll-threshold">${rollIcon("spark","#6fe6ff")}Нейтрализует все активные препараты</div>`;
    }
    if (fx.immuneToPoisons) {
      chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Иммунитет к ядам активен</div>`;
    }
    if (fx.bonusVsPoisons && fx.bonusVsPoisons !== 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Бонус против ядов: <b>+${fx.bonusVsPoisons}</b></div>`;
    }
    if (fx.customEffect) {
      chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${esc(fx.customEffect)}</div>`;
    }
    if (nectar && !gmAssisted) {
      chatContent += '<div class="roll-threshold">Нектар Богов · прежняя зависимость заменена, пост-эффект не применяется.</div>';
    } else if (sys.hasAfterEffect) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}Пост-эффект: ${esc(sys.afterEffect || "—")}`;
      if (sys.afterEffectDice) chatContent += ` [${esc(sys.afterEffectDice)}]`;
      chatContent += `</span></div>`;
    }
    if (gmAssisted) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}Требуется помощь ГМа / владельца «${esc(actor.name)}» для применения эффектов (количество не списано).</span></div>`;
    }
    chatContent += `<div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">Осталось: ${remainingQty}</div></div>`;

    const rollMode = chatMode();
    const allRolls = [...(durationRoll ? [durationRoll] : []), ...extras.rolls];
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: owner }),
      content: chatContent,
      ...(allRolls.length ? { rolls: allRolls } : {}),
      sound:   CONFIG.sounds.dice
    }, rollMode));
  }

  async _triggerAfterEffect(item) {
    const sys = item.system;
    if (!sys.hasAfterEffect) return;

    const actor = this.actor;
    if (hasNectar(actor, item)) {
      await item.update({"system.activeEffect.isActive":false,"system.activeEffect.isAfterEffect":false,"system.activeEffect.roundsRemaining":0});
      ui.notifications.info("Нектар Богов · пост-эффект не применяется.");
      return;
    }
    const fx    = sys.afterEffectSpecial || {};

    const actorUpdates = {};
    _mergeConditionAndFatigueEffects(actor, fx, actorUpdates, { allowRemovals: false });
    const extras = await _applyEffectExtras(actor, fx);
    _mergeExtrasUpdates(actorUpdates, extras.updates, fx);

    if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);

    const cd = sys.afterEffectCharDamage || {};
    let charDamageStat    = "";
    let charDamageAmount  = 0;
    let charDamageRoll    = null;
    let charDamageDiceStr = "";
    if (cd.stat && cd.formula) {
      const chars = actor.system.characteristics;
      const resolved = resolveCharFormula(cd.formula, chars, actor.system.corruptionBonus ?? 0);
      try {
        charDamageRoll    = await new Roll(resolved).evaluate();
        charDamageAmount  = Math.max(0, charDamageRoll.total);
        charDamageStat    = cd.stat;
        charDamageDiceStr = _formatDiceTerms(charDamageRoll);
      } catch (e) {
        ui.notifications.warn(`Не удалось бросить формулу урона в характеристику: ${cd.formula}`);
        console.error(e);
      }
    }

    await item.update({
      "system.activeEffect.isActive":         true,
      "system.activeEffect.isAfterEffect":    true,
      "system.activeEffect.roundsRemaining":  0,
      "system.activeEffect.charDamageStat":   charDamageStat,
      "system.activeEffect.charDamageAmount": charDamageAmount
    });

    const categoryIcon = CATEGORY_ICON[sys.drugCategory] || "💊";
    let chatContent = `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("warn","#ffb84d")}Пост-эффект: ${categoryIcon} ${esc(item.name)}</div>`;

    const afterModParts = [];
    for (const [k, v] of Object.entries(sys.afterEffectStatMods || {})) {
      if (v && v !== 0) afterModParts.push(`${esc(k.toUpperCase())} ${v > 0 ? "+" : ""}${v}`);
    }
    if (afterModParts.length > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${afterModParts.join(", ")}</b></div>`;
    }

    if (charDamageStat && charDamageAmount > 0) {
      const lbl = CHARACTERISTICS[charDamageStat]?.abbr ?? charDamageStat.toUpperCase();
      chatContent += `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Урон в характеристику <b>${esc(lbl)}</b>: ${charDamageDiceStr ? `${esc(charDamageDiceStr)} = ` : ""}<b style="color:#ff7a6b;">−${charDamageAmount}</b> <span style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">(действует, пока активен пост-эффект)</span></div>`;
    }

    for (const l of extras.lines) {
      chatContent += `<div class="roll-threshold">${l}</div>`;
    }

    if (sys.afterEffect) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}${esc(sys.afterEffect)}</span></div>`;
    }

    // Применённые спецэффекты пост-эффекта выводятся ВСЕГДА, независимо от наличия afterEffectDice.
    const specialLines = [];
    if (fx.removesBleedingLevels > 0) {
      specialLines.push(`<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`);
    }
    if (fx.removesFatigueLevels > 0) {
      specialLines.push(`<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`);
    }
    if (fx.removesWounds > 0) {
      specialLines.push(`<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Снято Ран: <b>${fx.removesWounds}</b></div>`);
    }
    if (fx.grantsCondition) {
      const lvl = fx.grantsConditionLevel ?? 1;
      const condName = CONDITIONS_DEF[fx.grantsCondition]?.label || fx.grantsCondition;
      specialLines.push(`<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${esc(condName)}</b></div>`);
    }
    if (fx.customEffect) {
      specialLines.push(`<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${esc(fx.customEffect)}</div>`);
    }

    const rollMode = chatMode();
    const postRolls = [...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls];

    if (sys.afterEffectDice) {
      try {
        const chars = actor.system.characteristics;
        const resolvedFormula = resolveCharFormula(sys.afterEffectDice, chars, actor.system.corruptionBonus ?? 0);
        const roll = await new Roll(resolvedFormula).evaluate();
        const diceStr = _formatDiceTerms(roll, resolvedFormula);

        chatContent += `<div class="roll-threshold">
          ${rollIcon("dice","#6fe6ff")}Формула: <b>${esc(sys.afterEffectDice)}</b> → ${esc(diceStr)} =
          <b style="color:#ff7a6b;">${roll.total}</b>
        </div>`;
        chatContent += specialLines.join("") + `</div>`;

        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: chatContent,
          rolls:   [roll, ...postRolls],
          sound:   CONFIG.sounds.dice
        }, rollMode));
      } catch (e) {
        chatContent += specialLines.join("") + `</div>`;
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: chatContent,
          ...(postRolls.length ? { rolls: postRolls, sound: CONFIG.sounds.dice } : {})
        }, rollMode));
        ui.notifications.warn(`Не удалось бросить формулу пост-эффекта: ${sys.afterEffectDice}`);
        console.error(e);
      }
    } else {
      chatContent += specialLines.join("") + `</div>`;
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: chatContent,
        ...(postRolls.length ? { rolls: postRolls, sound: CONFIG.sounds.dice } : {})
      }, rollMode));
    }

    ui.notifications.info(`${item.name}: пост-эффект активирован.`);
  }
}
