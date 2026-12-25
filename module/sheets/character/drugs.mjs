import { hasNectar, switchDependence } from "../../elite/passive-rules.mjs";
// module/sheets/character/drugs.mjs — препараты, яды, зависимости, интоксикация и пост-эффекты листа персонажа
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { extractDurationFormula } from "../../constants/poison-alchemy-rules.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import {
  applyDrukhariIntoxicationOnUse,
  applyPoisonToActor,
  buildDeactivateDrugPatch,
  burnPainForToxicity,
  decayActorToxicityDay,
  formatDiceTerms,
  mergeDrugEffectsIntoActorUpdates,
  triggerDrugAfterEffect
} from "../../helpers/drug-runtime.mjs";
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode, resolveCharFormula } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";

const CATEGORY_ICON = { medicine: "💊", narcotic: "💉", poison: "☠️", elixir: "⚗️" };
const DELIVERY_RU = {
  injection: "Инъекция", gas: "Газ/Аэрозоль", liquid: "Жидкость",
  smoke: "Курение", patch: "Припарка", pill: "Таблетка",
  food: "Еда", wound: "Рана", contact: "Контакт",
  gas_contact: "Газ-Контакт", gas_eye: "Газ-Глаза"
};

/** Сливает эффекты Интоксикации в actorUpdates без затирания усталости от самого препарата. */
function _mergeIntoxActorUpdates(actor, actorUpdates, intoxUpdates) {
  if (!intoxUpdates) return;
  for (const [key, val] of Object.entries(intoxUpdates)) {
    if (key === "system.fatigue.value") {
      const baseFat = Number(actor?.system?.fatigue?.value) || 0;
      const delta = (Number(val) || 0) - baseFat;
      const cur = actorUpdates[key] ?? baseFat;
      actorUpdates[key] = Math.max(0, cur + delta);
    } else if (key === "system.conditions.fatiguedLevel") {
      const baseLvl = Number(actor?.system?.conditions?.fatiguedLevel) || 0;
      const delta = (Number(val) || 0) - baseLvl;
      const cur = actorUpdates[key] ?? baseLvl;
      actorUpdates[key] = Math.max(0, cur + delta);
    } else {
      actorUpdates[key] = val;
    }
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
          <div class="roll-header">${rollIcon("warn", "#ffb84d")}Тест Зависимости — ${esc(name)}</div>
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
    if (actor?.type === "vehicle" || actor?.type === "ship") {
      const hay = `${item.name || ""} ${sys.effect || ""} ${sys.specialEffects?.customEffect || ""}`;
      const isCorrosiveAntiVeh = sys.drugCategory === "poison"
        && /металлотоксин|metallotoxin|corrosive|разъедающ|тп-?iii|tp-?iii|кислот/i.test(hay);
      if (!isCorrosiveAntiVeh) {
        ui.notifications?.warn?.(`Препарат «${item.name}» нельзя применить к технике или кораблю («${actor.name}»).`);
        return;
      }
    }
    const qty          = (sys.quantity || 0) - 1;

    if (qty < 0) {
      ui.notifications.warn(`Препарат «${item.name}» закончился!`);
      return;
    }

    // ── Универсальный движок Ядов (все 40+ ядов, векторы, броня, Контртокс) ──
    if (sys.drugCategory === "poison") {
      if (applyToOther && !actor.isOwner) {
        ui.notifications.warn(`Нет прав на изменение «${actor.name}»: отправлена карточка для ГМа/владельца, количество «${item.name}» не списано.`);
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor: owner }),
          content: `<div class="wh-roll-result">
            <div class="roll-header">☠️ ${esc(item.name)}</div>
            <div class="roll-threshold">${rollIcon("target", "#ff6b6b")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>
            <div class="roll-outcome"><span class="roll-failure">${rollIcon("warn", "#ffb84d")}Требуется помощь ГМа / владельца «${esc(actor.name)}» для теста против яда (количество не списано).</span></div>
          </div>`
        }, chatMode()));
        return;
      }

      const poisonRes = await applyPoisonToActor(actor, item, { owner });
      const hasOngoingPoison = !poisonRes.blocked && !poisonRes.resisted && (
        poisonRes.resolvedRounds > 0
        || Object.values(poisonRes.profile?.statMods || {}).some(v => typeof v === "number" && v !== 0)
      );

      if (hasOngoingPoison) {
        if (applyToOther) {
          const pData = item.toObject();
          delete pData._id;
          delete pData.folder;
          delete pData.sort;
          pData.system.quantity = 0;
          if (Object.values(poisonRes.profile?.statMods || {}).some(v => typeof v === "number" && v !== 0)) {
            pData.system.statMods = { ...(pData.system.statMods || {}), ...poisonRes.profile.statMods };
          }
          pData.system.activeEffect = {
            isActive:         true,
            isAfterEffect:    false,
            appliedAt:        game.time?.worldTime ?? null,
            expiresAt:        null,
            roundsRemaining:  poisonRes.resolvedRounds || 0,
            charDamageStat:   "",
            charDamageAmount: 0
          };
          await Item.create(pData, { parent: actor });
          await item.update({ "system.quantity": qty });
        } else {
          const selfPatch = {
            "system.quantity":                     qty,
            "system.activeEffect.isActive":        true,
            "system.activeEffect.isAfterEffect":   false,
            "system.activeEffect.appliedAt":       game.time?.worldTime ?? null,
            "system.activeEffect.roundsRemaining": poisonRes.resolvedRounds || 0
          };
          for (const [k, v] of Object.entries(poisonRes.profile?.statMods || {})) {
            if (typeof v === "number" && v !== 0) selfPatch[`system.statMods.${k}`] = v;
          }
          await item.update(selfPatch);
        }
      } else {
        await item.update({ "system.quantity": qty });
      }
      return;
    }

    // ── Обычные препараты: медикаменты, наркотики, алхимия Друкхари, эликсиры ──
    let resolvedRounds  = 0;
    let durationRollStr = "";
    let durationRoll    = null;

    if (sys.duration) {
      const durFormula = extractDurationFormula(sys.duration);
      if (durFormula) {
        const chars = actor.system.characteristics;
        const resolvedFormula = resolveCharFormula(durFormula, chars, actor.system.corruptionBonus ?? 0);
        try {
          durationRoll = await new Roll(resolvedFormula).evaluate();
          resolvedRounds = durationRoll.total;
          const termsStr = formatDiceTerms(durationRoll);
          durationRollStr = termsStr ? `${termsStr} = ${resolvedRounds}` : String(resolvedRounds);
        } catch (e) {
          console.warn(`Не удалось бросить формулу длительности: ${sys.duration}`, e);
          durationRollStr = sys.duration;
        }
      } else {
        durationRollStr = sys.duration;
      }
    }

    const intoxRes = applyDrukhariIntoxicationOnUse(actor, item);
    const detoxBlocked = Boolean(intoxRes.detoxBlocked);
    const fx = sys.specialEffects || {};
    const nectar = hasNectar(actor, item);
    const hasStatMods = Object.values(sys.statMods || {}).some(v => typeof v === "number" && v !== 0);
    const hasContinuousFx = !fx.counteractsDrugs && Boolean(
      fx.immuneToPoisons || Number(fx.bonusVsPoisons) || Number(fx.regenerationPerRound)
      || fx.regenWounds || fx.haemogenesis || fx.medusaeFruit
    );
    const hasOngoing = !detoxBlocked && (
      nectar
      || (sys.hasAfterEffect && !intoxRes.skipStunAfterEffect)
      || resolvedRounds > 0
      || hasStatMods
      || hasContinuousFx
    );

    const resetPatch = buildDeactivateDrugPatch(item);
    const itemUpdates = {
      ...resetPatch,
      "system.quantity":                      qty,
      "system.activeEffect.isActive":         hasOngoing,
      "system.activeEffect.isAfterEffect":    false,
      "system.activeEffect.appliedAt":        hasOngoing ? (game.time?.worldTime ?? null) : null,
      "system.activeEffect.roundsRemaining":  hasOngoing ? resolvedRounds : 0,
      "system.activeEffect.charDamageStat":   "",
      "system.activeEffect.charDamageAmount": 0
    };

    const actorUpdates = {};
    const extras = detoxBlocked
      ? { lines: [], rolls: [] }
      : await mergeDrugEffectsIntoActorUpdates(actor, fx, actorUpdates, { allowRemovals: true, mult: 1 });

    if (!detoxBlocked && intoxRes.actorUpdates) {
      _mergeIntoxActorUpdates(actor, actorUpdates, intoxRes.actorUpdates);
    }

    const clearActiveDrugsOnTarget = async () => {
      if (!fx.counteractsDrugs || detoxBlocked) return;
      const toClear = actor.items.filter(
        i => i.type === "drug" && i.id !== item.id && i.system.activeEffect?.isActive
      );
      if (!toClear.length) return;
      if (typeof actor.updateEmbeddedDocuments === "function") {
        await actor.updateEmbeddedDocuments("Item", toClear.map(d => ({ _id: d.id, ...buildDeactivateDrugPatch(d) })));
      } else {
        for (const drugItem of toClear) await drugItem.update(buildDeactivateDrugPatch(drugItem));
      }
    };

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
        if (hasOngoing) {
          const drugData = item.toObject();
          delete drugData._id;
          delete drugData.folder;
          delete drugData.sort;
          drugData.system.quantity     = 0;
          drugData.system.activeEffect = {
            isActive:         true,
            isAfterEffect:    false,
            appliedAt:        game.time?.worldTime ?? null,
            expiresAt:        null,
            roundsRemaining:  resolvedRounds,
            charDamageStat:   "",
            charDamageAmount: 0,
            afterEffectMult:  1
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

    if (!gmAssisted && !detoxBlocked && nectar && consumed) await switchDependence(actor, consumed);
    const categoryIcon = CATEGORY_ICON[sys.drugCategory] || "💊";
    const statModParts = [];
    for (const [k, v] of Object.entries(sys.statMods || {})) {
      if (v && v !== 0) statModParts.push(`${esc(k.toUpperCase())} ${v > 0 ? "+" : ""}${v}`);
    }

    let chatContent = `<div class="wh-roll-result">
      <div class="roll-header">${categoryIcon} ${esc(item.name)}</div>`;

    if (applyToOther) {
      chatContent += `<div class="roll-threshold">${rollIcon("target", "#4dffa6")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>`;
    }
    if (sys.deliveryMethod) {
      chatContent += `<div class="roll-threshold">Приём: <b>${esc(DELIVERY_RU[sys.deliveryMethod] ?? sys.deliveryMethod)}</b></div>`;
    }
    if (sys.duration && !detoxBlocked) {
      if (durationRollStr) {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${esc(sys.duration)}</b> → <b>${esc(durationRollStr)}</b> раундов/минут</div>`;
      } else {
        chatContent += `<div class="roll-threshold">⏱ Длительность: <b>${esc(sys.duration)}</b></div>`;
      }
    }
    if (sys.effect && !detoxBlocked) {
      chatContent += `<div class="roll-outcome"><span class="roll-success">${rollIcon("bolt", "#ffb84d")}Эффект: ${esc(sys.effect)}</span></div>`;
    }
    if (!detoxBlocked && statModParts.length > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("chart", "#8fd0ff")}Модификаторы: <b>${statModParts.join(", ")}</b></div>`;
    }
    if (!detoxBlocked && fx.removesBleedingLevels > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("blood", "#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
    }
    if (!detoxBlocked && fx.removesFatigueLevels > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("warn", "#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
    }
    if (!detoxBlocked && fx.removesWounds > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("heart", "#ff8a8a")}Восстановлено Ран: <b>${fx.removesWounds}</b></div>`;
    }
    for (const l of extras.lines) {
      chatContent += `<div class="roll-threshold">${l}</div>`;
    }
    if (!detoxBlocked && fx.removesCondition) {
      const lvl = fx.removesConditionLevel || 0;
      const condName = CONDITIONS_DEF[fx.removesCondition]?.label || fx.removesCondition;
      chatContent += `<div class="roll-threshold">Снято${lvl > 0 ? ` ${lvl} ур.` : ""}: <b>${esc(condName)}</b></div>`;
    }
    if (!detoxBlocked && fx.removesRadiation) {
      chatContent += `<div class="roll-threshold">${rollIcon("warn", "#ffb84d")}Радиация снята</div>`;
    }
    if (!detoxBlocked && fx.grantsCondition) {
      const lvl = fx.grantsConditionLevel ?? 1;
      const condName = CONDITIONS_DEF[fx.grantsCondition]?.label || fx.grantsCondition;
      chatContent += `<div class="roll-threshold">${rollIcon("warn", "#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${esc(condName)}</b></div>`;
    }
    if (fx.counteractsDrugs && !detoxBlocked) {
      chatContent += `<div class="roll-threshold">${rollIcon("spark", "#6fe6ff")}Нейтрализует все активные препараты</div>`;
    }
    if (!detoxBlocked && fx.immuneToPoisons) {
      chatContent += `<div class="roll-threshold">${rollIcon("shield", "#4dffa6")}Иммунитет к ядам активен</div>`;
    }
    if (!detoxBlocked && fx.bonusVsPoisons && fx.bonusVsPoisons !== 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("shield", "#4dffa6")}Бонус против ядов: <b>+${fx.bonusVsPoisons}</b></div>`;
    }
    if (!detoxBlocked && fx.customEffect) {
      chatContent += `<div class="roll-threshold">${rollIcon("target", "#8fd0ff")}${esc(fx.customEffect)}</div>`;
    }
    for (const il of (intoxRes.lines || [])) {
      chatContent += `<div class="roll-threshold">${il}</div>`;
    }
    if (nectar && !gmAssisted) {
      chatContent += '<div class="roll-threshold">Нектар Богов · прежняя зависимость заменена, пост-эффект не применяется.</div>';
    } else if (sys.hasAfterEffect && !detoxBlocked && !intoxRes.skipStunAfterEffect) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn", "#ffb84d")}Пост-эффект: ${esc(sys.afterEffect || "—")}`;
      if (sys.afterEffectDice) chatContent += ` [${esc(sys.afterEffectDice)}]`;
      chatContent += `</span></div>`;
    }
    if (gmAssisted) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn", "#ffb84d")}Требуется помощь ГМа / владельца «${esc(actor.name)}» для применения эффектов (количество не списано).</span></div>`;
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
    return await triggerDrugAfterEffect(this.actor, item);
  }

  async _burnPainForToxicity(amount = 1, opts = {}) {
    return await burnPainForToxicity(this.actor, amount, opts);
  }

  async _decayIntoxicationDay(days = 1) {
    return await decayActorToxicityDay(this.actor, days);
  }
}
