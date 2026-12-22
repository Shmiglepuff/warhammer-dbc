// module/automation/combat/chat-actions/counter-attack.mjs
// Контратака (−10, 1/Раунд, без траты Реакции) после успешного Парирования.

import {
  NS,
  MODULE_ID,
  esc,
  formatSigned,
  getFlag,
  setFlag,
  unsetFlag,
  getAutoFlag,
  actorItems,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import {
  evalD100Test,
  degWord,
  failWord,
  unnaturalForChar,
  critFailThreshold,
  QUALITY_MELEE_MOD
} from "../../core/rules-math.mjs";
import { _executeAttackRoll } from "../../../combat/attack.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../../combat/weapon-mods.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../../../combat/weapon-properties.mjs";
import {
  evaluateFatiguePenalty,
  guardAndConsumeReactionOnClick
} from "../reaction-tracker.mjs";

const FLAG_COUNTER_USED = "counterAttackUsed";

function resolveCounterContext(opts = {}) {
  const combat = globalThis.game?.combat;
  return {
    round: opts.round !== undefined ? opts.round : (combat?.started ? combat.round : null),
    combatId: opts.combatId !== undefined ? opts.combatId : (combat?.started ? (combat.id || null) : null),
    messageId: opts.messageId !== undefined ? opts.messageId : null
  };
}

/** Проверить, доступна ли Контратака (лимит 1/Раунд по правилам DoomBC). */
export function isCounterAttackAvailable(actor, opts = {}) {
  if (!actor) return false;
  const used = getAutoFlag(actor, FLAG_COUNTER_USED);
  if (!used || typeof used !== "object") return true;
  const ctx = resolveCounterContext(opts);
  if (ctx.round != null && used.round != null) {
    if (ctx.combatId && used.combatId && ctx.combatId !== used.combatId) return true;
    return used.round !== ctx.round;
  }
  if (ctx.round != null && used.round == null) return true;
  if (ctx.round == null && used.round != null) return true;
  if (ctx.round == null && ctx.messageId != null && used.messageId != null) {
    return used.messageId !== ctx.messageId;
  }
  if (ctx.round == null && ctx.messageId != null && used.messageId == null) return true;
  return false;
}

/** Сбросить трекер использованной Контратаки. */
export async function resetCounterAttackUsage(actor) {
  if (!actor || !canEditActor(actor)) return;
  await unsetFlag(actor, MODULE_ID, FLAG_COUNTER_USED);
}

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
 * Чистый расчёт порога Контратаки (базовая рукопашная атака после успешного Парирования, WS −10, 1/Раунд).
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
    + stanceWsBonus + fat.penalty + pronePen + blindedPen - 10;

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

/**
 * Выполнить Контратаку (базовая рукопашная атака со штрафом −10 после успешного Парирования).
 * По правилам DoomBC НЕ тратит Реакцию/действия, но ограничена 1/Раунд.
 */
export async function performCounterAttack(actor, opts = {}) {
  if (!actor) return { ok: false, reason: "Актор не найден." };
  if (!canEditActor(actor)) {
    const reason = "Нет прав на Контратаку для этого актора.";
    if (!opts.silent) globalThis.ui?.notifications?.warn?.(`${actor.name || "Персонаж"}: ${reason}`);
    return { ok: false, blocked: true, reason };
  }

  const enforceLimit = opts.enforceLimit !== undefined ? Boolean(opts.enforceLimit) : true;
  if (enforceLimit && !isCounterAttackAvailable(actor, opts)) {
    const reason = "Контратака уже использована в этом Раунде (лимит 1/Раунд).";
    if (!opts.silent) globalThis.ui?.notifications?.warn?.(`${actor.name}: ${reason}`);
    return { ok: false, blocked: true, reason };
  }

  const consumeReaction = opts.consumeReaction !== undefined ? Boolean(opts.consumeReaction) : false;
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

  const markUsed = async () => {
    if (enforceLimit && !opts.dryRun && canEditActor(actor)) {
      const ctx = resolveCounterContext(opts);
      await setFlag(actor, MODULE_ID, FLAG_COUNTER_USED, {
        round: ctx.round,
        combatId: ctx.combatId,
        messageId: ctx.messageId,
        target: opts.counterTarget?.actor?.uuid || [...(globalThis.game?.user?.targets ?? [])][0]?.actor?.uuid || "",
        ts: Date.now()
      });
    }
  };

  const items = actorItems(actor);
  const equippedMelee = items.filter(i => i.type === "weapon" && i.system?.equipped
    && (i.system?.weaponClass === "melee" || i.system?.weaponClass === "thrown")
    && i.system?.weaponType !== "grenade");
  const mainId = getFlag(actor, NS, "hudMainHand");
  const offId = getFlag(actor, NS, "hudOffHand");
  const weapon = opts.weapon
    || equippedMelee.find(w => w.id === mainId)
    || equippedMelee.find(w => w.id === offId)
    || equippedMelee[0]
    || null;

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
    const atkRes = await _executeAttackRoll(actor, weapon, "ws", calc.threshold, "free", null, {
      attackNote: opts.counterTarget ? "Прерогатива Удара · Контратака WS −10" + (enforceLimit ? "" : " · −1 Реакция")
        : "Контратака (базовая атака после успешного Парирования, WS −10, 1/Раунд, без траты Реакции)",
      ...(opts.counterTarget ? {skipAP:true,succubusCounter:true} : {})
    },opts.counterTarget ? [opts.counterTarget] : null);
    if (atkRes === false || atkRes === null) return { ok:false, blocked:true, reason:"Контратака отменена.", reaction:reactionResult };
    await markUsed();
    return { ok: true, usedSystem: true, threshold: calc.threshold, calc, reaction: reactionResult };
  }

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  await markUsed();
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
      title: `⚔ Контратака (−10) — ${actor.name}`,
      subtitle: weapon ? `Оружие: ${esc(weapon.name)}` : "Безоружная контратака",
      lines: [
        `WS ${esc(calc.wsTotal)} − 10${modBits.length ? ` (${esc(modBits.join(", "))})` : ""} → Порог: <b>${esc(calc.threshold)}</b>`,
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
