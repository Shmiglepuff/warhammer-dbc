// module/combat/attack.mjs
// Оркестратор конвейера атаки: профиль → бросок попадания → броски урона → карточка чата → списание ОД.

import { buildAttackProfile } from "./attack/profile.mjs";
import { resolveAttackHit }   from "./attack/hit-roll.mjs";
import { rollAttackDamages }  from "./attack/damage-roll.mjs";
import { publishAttackCard }  from "./attack/card-builder.mjs";

export async function _executeAttackRoll(actor, item, charKey, threshold, rofMode, aimTarget, opts = {}, attackTargets = null) {
  const ctx = { charKey, threshold, rofMode, aimTarget, opts, attackTargets: attackTargets ?? [...(globalThis.game?.user?.targets ?? [])] };

  // 1. Эффективный профиль оружия (свойства, моды, боеприпасы, таланты, качество, режимы)
  const profile = buildAttackProfile(actor, item, rofMode, { ...opts, aimTarget });

  // 2. Бросок попадания, проверка заклинивания/перегрева, локация, число попаданий и расход патронов
  const hitResult = await resolveAttackHit(actor, item, profile, ctx);
  if (hitResult.jammed) return;

  // 3. Расчёт пробития, модификаторов формулы и броски урона по каждому попаданию
  const dmgResult = await rollAttackDamages(actor, item, profile, hitResult, ctx);

  // 4. Формирование и публикация карточки атаки в чат (плюс флаги Судьбы и целей)
  await publishAttackCard(actor, item, profile, hitResult, dmgResult, ctx);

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
