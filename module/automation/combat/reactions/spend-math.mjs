// module/automation/combat/reactions/spend-math.mjs
// Чистая математика списания типизированной Реакции и проверки блокировки Яростью (Frenzy).

import { isFrenziedActor, actorHasBattleRage } from "./capacity.mjs";

/** Чистое списание Реакции из типизированного пула. */
export function spendTypedReaction(pool, kind = "other") {
  const cur = {
    base: Math.max(0, Math.floor(Number(pool?.base) || 0)),
    evadeOnly: Math.max(0, Math.floor(Number(pool?.evadeOnly) || 0)),
    dodgeOnly: Math.max(0, Math.floor(Number(pool?.dodgeOnly) || 0)),
    parryOnly: Math.max(0, Math.floor(Number(pool?.parryOnly) || 0)),
    painOnly: Math.max(0, Math.floor(Number(pool?.painOnly) || 0))
  };
  cur.total = cur.base + cur.evadeOnly + cur.dodgeOnly + cur.parryOnly + cur.painOnly;

  const normKind = String(kind || "other").trim().toLowerCase();
  const next = { ...cur };
  let spentSlot = null;

  if (normKind === "dodge" || normKind === "swerve") {
    if (next.dodgeOnly > 0) {
      next.dodgeOnly -= 1;
      spentSlot = "dodgeOnly";
    } else if (next.evadeOnly > 0) {
      next.evadeOnly -= 1;
      spentSlot = "evadeOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: cur.parryOnly > 0
          ? "Специализированный слот Парирования нельзя потратить на Уклонение."
          : "Нет доступных Реакций для Уклонения."
      };
    }
  } else if (normKind === "parry") {
    if (next.parryOnly > 0) {
      next.parryOnly -= 1;
      spentSlot = "parryOnly";
    } else if (next.evadeOnly > 0) {
      next.evadeOnly -= 1;
      spentSlot = "evadeOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: cur.dodgeOnly > 0
          ? "Специализированный слот Уклонения/Виража нельзя потратить на Парирование."
          : "Нет доступных Реакций для Парирования."
      };
    }
  } else if (normKind === "pain") {
    if (next.painOnly > 0) {
      next.painOnly -= 1;
      spentSlot = "painOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: "Нет доступных Реакций для таланта Боли."
      };
    }
  } else {
    if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: "Нет базовой Реакции (слот «Шаг в Сторону» / специализированные слоты Избегания или Боли не подходят)."
      };
    }
  }

  next.total = next.base + next.evadeOnly + next.dodgeOnly + next.parryOnly + next.painOnly;
  return { ok: true, spentSlot, nextPool: next, reason: "" };
}

/** Проверка запрета Уклонения / Парирования в состоянии Ярости (Frenzy). */
export function checkFrenzyReactionBlock(actor, kind) {
  if (!isFrenziedActor(actor)) return null;
  const normKind = String(kind || "other").trim().toLowerCase();
  if (normKind === "dodge" || normKind === "swerve") {
    return "В состоянии Ярости (Frenzy) нельзя совершать Уклонение.";
  }
  if (normKind === "parry" && !actorHasBattleRage(actor)) {
    return "В состоянии Ярости (Frenzy) нельзя Парировать (нужен талант Battle Rage / Боевой Гнев).";
  }
  return null;
}
