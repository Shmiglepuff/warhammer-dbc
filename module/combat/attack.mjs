import { beastAttack, recordPackAttack } from "../elite/beast-master.mjs";
import { prepareSuccubusAttack, noteSuccubusAttack } from "../elite/succubus-active.mjs";
import { refusesEnergy } from "../elite/passive-rules.mjs";
// module/combat/attack.mjs
// Оркестратор конвейера атаки: профиль → бросок попадания → броски урона → карточка чата → списание ОД.

import { buildAttackProfile } from "./attack/profile.mjs";
import { resolveAttackHit }   from "./attack/hit-roll.mjs";
import { rollAttackDamages }  from "./attack/damage-roll.mjs";
import { publishAttackCard }  from "./attack/card-builder.mjs";

export async function _executeAttackRoll(actor, item, charKey, threshold, rofMode, aimTarget, opts = {}, attackTargets = null, beforeRoll = null) {
  const ctx = { charKey, threshold, rofMode, aimTarget, opts, attackTargets: attackTargets ?? [...(globalThis.game?.user?.targets ?? [])] };

  // 1. Эффективный профиль оружия (свойства, моды, боеприпасы, таланты, качество, режимы)
  const profile = buildAttackProfile(actor, item, rofMode, { ...opts, aimTarget });

  if (refusesEnergy(actor, profile)) {
    globalThis.ui?.notifications?.warn("Отвергни Пламя · это оружие наносит энергетический урон.");
    return false;
  }
  const beast = beastAttack(actor, ctx.attackTargets);
  if (beast.blocked) {
    globalThis.ui?.notifications?.warn(beast.blocked);
    return false;
  }
  if (beast.bonus && !opts.forcedRoll) ctx.threshold += beast.bonus;
  if (await prepareSuccubusAttack(actor, item, profile, ctx) === false) return false;
  if (beforeRoll && await beforeRoll() === false) return false;

  // 2. Бросок попадания, проверка заклинивания/перегрева, локация, число попаданий и расход патронов
  const hitResult = await resolveAttackHit(actor, item, profile, ctx);
  if (!opts.forcedRoll && beast.pack) await recordPackAttack(actor, ctx.attackTargets);
  if (hitResult.jammed) return;

  // 3. Расчёт пробития, модификаторов формулы и броски урона по каждому попаданию
  const dmgResult = await rollAttackDamages(actor, item, profile, hitResult, ctx);

  // 4. Формирование и публикация карточки атаки в чат (плюс флаги Судьбы и целей)
  await publishAttackCard(actor, item, profile, hitResult, dmgResult, ctx);

  await noteSuccubusAttack(actor, item, profile, ctx, hitResult);

  // 5. Авто-учёт ОД в текущем бою (если атака не была вызвана перебросом за ОС/ОБ или с skipAP)
  if (!opts.forcedRoll && !opts.skipAP) {
    try {
      const { spendAP, actionCostForRof } = await import("./auto-combat.mjs");
      const cost = opts.fullAction ? 2 : actionCostForRof(rofMode, { isSwift: !!opts.isSwift, isLightning: !!opts.isLightning });
      if (cost > 0) await spendAP(actor, cost);
    } catch (e) {
      console.warn("warhammer-dbc | spendAP:", e);
    }
  }
}
