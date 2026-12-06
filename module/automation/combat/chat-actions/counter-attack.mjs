// module/automation/combat/chat-actions/counter-attack.mjs
// Контратака (−20) после успешного Парирования с полным расчётом модов, свойств и Реакции.

import {
  NS,
  esc,
  formatSigned,
  getFlag,
  actorItems,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { _executeAttackRoll } from "../../../combat/attack.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../../combat/weapon-mods.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../../../combat/weapon-properties.mjs";
import {
  evaluateFatiguePenalty,
  guardAndConsumeReactionOnClick
} from "../reaction-tracker.mjs";
import { evalD100Test } from "../turn-automation.mjs";
import { degWord, failWord, unnaturalForChar, critFailThreshold } from "./card-parser.mjs";

const QUALITY_MELEE_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10
});

/** Проверка наличия таланта Counter Attack / Контратака. */
export function hasCounterAttack(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "counter-attack",
    pattern: /\bCounter Attack\b|Контратака/i,
    types: ["talent", "ability"]
  });
}

/** Собрать attackMod установленных модификаций оружия (fallback для среды без Foundry). */
function localModAttackMod(actor, weapon) {
  if (!actor || !weapon?.id) return 0;
  let sum = 0;
  for (const item of actorItems(actor)) {
    if (item.type === "weaponMod" && item.system?.installedOn === weapon.id) {
      sum += Number(item.system?.effects?.attackMod) || 0;
    }
  }
  return sum;
}

/**
 * Чистый расчёт порога Контратаки (свободная рукопашная атака после успешного Парирования, WS −20).
 */
export function computeCounterAttackThreshold(actor, weapon, opts = {}) {
  const wsTotal = Number(actor?.system?.characteristics?.ws?.total ?? actor?.system?.characteristics?.ws?.value ?? 0) || 0;
  const stanceWsBonus = actor?.system?.meleeStance === "aggressive" ? 10 : 0;
  const fat = evaluateFatiguePenalty(actor, "ws");
  const atkBonus = Number(weapon?.system?.attackBonus) || 0;
  const qMod = weapon ? (QUALITY_MELEE_MOD[String(weapon.system?.quality || "common").toLowerCase()] ?? 0) : 0;
  const modAttackMod = opts.modAttackMod !== undefined
    ? (Number(opts.modAttackMod) || 0)
    : localModAttackMod(actor, weapon);
  const wpAttackMod = Number(opts.wpAttackMod) || 0;
  const cond = actor?.system?.conditions || {};
  const pronePen = cond.prone ? -20 : 0;
  const blindedPen = cond.blinded ? -30 : 0;

  const threshold = wsTotal + atkBonus + qMod + modAttackMod + wpAttackMod
    + stanceWsBonus + fat.penalty + pronePen + blindedPen - 20;

  return {
    wsTotal,
    atkBonus,
    qMod,
    modAttackMod,
    wpAttackMod,
    stanceWsBonus,
    fatiguePenalty: fat.penalty,
    pronePen,
    blindedPen,
    threshold
  };
}

/** Выполнить Контратаку (свободная рукопашная атака со штрафом −20) после успешного Парирования. */
export async function performCounterAttack(actor, opts = {}) {
  if (!actor) return { ok: false, reason: "Актор не найден." };

  const consumeReaction = opts.consumeReaction !== undefined ? Boolean(opts.consumeReaction) : true;
  let reactionResult = null;
  if (consumeReaction) {
    reactionResult = await guardAndConsumeReactionOnClick(actor, "other", {
      combatant: opts.combatant,
      silent: opts.silent
    });
    if (!reactionResult.allowed) {
      return { ok: false, blocked: true, reason: reactionResult.reason };
    }
  }

  const items = actorItems(actor);
  const equippedMelee = items.filter(i => i.type === "weapon" && i.system?.equipped
    && (i.system?.weaponClass === "melee" || i.system?.weaponClass === "thrown"));
  const mainId = getFlag(actor, NS, "hudMainHand");
  const weapon = opts.weapon || equippedMelee.find(w => w.id === mainId) || equippedMelee[0] || null;

  let modAttackMod = opts.modAttackMod;
  let wpAttackMod = opts.wpAttackMod;
  if (weapon && (modAttackMod === undefined || wpAttackMod === undefined)) {
    try {
      const modFx = getModEffects(actor, weapon);
      if (modAttackMod === undefined) modAttackMod = Number(modFx?.attackMod) || 0;
      if (wpAttackMod === undefined) {
        const merged = mergeWeaponPropEntries(weapon, modFx);
        const wp = aggregateAuto(resolveWeaponPropsList(merged));
        wpAttackMod = Number(wp?.attackMod) || 0;
      }
    } catch {
      // Фоллбэк: локальный подсчёт модов в computeCounterAttackThreshold без Foundry global
    }
  }
  if (wpAttackMod === undefined) wpAttackMod = 0;

  const calc = computeCounterAttackThreshold(actor, weapon, { modAttackMod, wpAttackMod });

  if (!opts.rollFn && weapon && typeof _executeAttackRoll === "function" && typeof globalThis.Roll === "function") {
    await _executeAttackRoll(actor, weapon, "ws", calc.threshold, "free", null, {
      attackNote: "Контратака (свободная атака после успешного Парирования, WS −20)"
    });
    return { ok: true, usedSystem: true, threshold: calc.threshold, calc, reaction: reactionResult };
  }

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  const test = evalD100Test(dice.total, calc.threshold, {
    unnatural: unnaturalForChar(actor, "ws"),
    critFailAt: critFailThreshold(actor, "ws")
  });
  if (!opts.silent) {
    const modBits = [];
    if (calc.modAttackMod) modBits.push(`моды ${formatSigned(calc.modAttackMod)}`);
    if (calc.wpAttackMod) modBits.push(`свойства ${formatSigned(calc.wpAttackMod)}`);
    if (calc.fatiguePenalty) modBits.push(`усталость ${calc.fatiguePenalty}`);
    if (calc.pronePen) modBits.push(`лежит ${calc.pronePen}`);
    if (calc.blindedPen) modBits.push(`ослеплён ${calc.blindedPen}`);

    await postChatCard({
      actor,
      title: `⚔ Контратака (−20) — ${actor.name}`,
      subtitle: weapon ? `Оружие: ${esc(weapon.name)}` : "Безоружная контратака",
      lines: [
        `WS ${esc(calc.wsTotal)} − 20${modBits.length ? ` (${esc(modBits.join(", "))})` : ""} → Порог: <b>${esc(calc.threshold)}</b>`,
        `Бросок: <b>${esc(dice.total)}</b> — ${test.success
          ? `<span class="roll-success">Попадание (${esc(test.deg)} ${esc(degWord(test.deg))})</span>`
          : `<span class="roll-failure">Промах (${esc(test.deg)} ${esc(failWord(test.deg))})</span>`}`
      ],
      rolls: [dice.roll],
      cls: "wda-counter-card"
    });
  }
  return { ok: true, usedSystem: false, threshold: calc.threshold, roll: dice.total, test, calc, reaction: reactionResult };
}
