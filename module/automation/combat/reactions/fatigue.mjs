// module/automation/combat/reactions/fatigue.mjs
// Канонический расчёт штрафа Усталости DoomBC (включая Добывающий мир «Потом и кровью»,
// Ярость, Stuff of Nightmares, Tireless, Mental Fortitude и Feast of Fear).

import { NS, hasItemBySlugOrPattern } from "../../core/utils.mjs";
import { resolveFrenzyState } from "../../core/actor-access.mjs";
import { miningFatigueThreshold } from "../../../data/derived/character/predicates.mjs";

const PHYSICAL_FATIGUE_CHARS = new Set(["ws", "bs", "s", "ag"]);
const EXEMPT_FATIGUE_CHARS = new Set(["t", "inf", "cor", "cog", "pf"]);

/**
 * Проверить штраф Усталости на указанную характеристику по канону DoomBC:
 *   • T, Inf, Cor, Cog, PF: не штрафуются Усталостью.
 *   • Добывающий мир («Потом и кровью»): штрафы начинаются лишь при Усталости ≥ T.b.
 *   • Ярость (Frenzy): игнорирует штраф −10 от Усталости.
 *   • Stuff of Nightmares: полный иммунитет к Усталости.
 *   • Tireless: снимает штраф ТОЛЬКО с физических тестов (WS, BS, S, Ag), но НЕ с ментальных (Int, Per, WP, Fel).
 *   • Mental Fortitude: снимает штраф со ВСЕХ тестов, пока `fatigue.value <= wp.bonus`.
 *   • Feast of Fear: снимает штраф при Ужасе сцены ≥ 6 + shift.
 */
export function evaluateFatiguePenalty(actor, charKey, opts = {}) {
  const fatVal = Number(actor?.system?.fatigue?.value) || 0;
  if (fatVal < 1) return { penalty: 0, immune: false, reason: "" };

  const k = String(charKey || "").toLowerCase();
  if (EXEMPT_FATIGUE_CHARS.has(k)) {
    return { penalty: 0, immune: true, reason: "Характеристика не штрафуется Усталостью" };
  }

  const tChar = actor?.system?.characteristics?.t;
  const tb = (tChar?.bonus !== undefined && tChar?.bonus !== null && Number.isFinite(Number(tChar.bonus)))
    ? Number(tChar.bonus)
    : Math.floor((Number(tChar?.total ?? tChar?.value) || 0) / 10);
  const miningThr = miningFatigueThreshold(actor, tb);
  if (fatVal < miningThr) {
    return { penalty: 0, immune: true, reason: `Потом и кровью (Усталость ${fatVal} < T.b ${miningThr})` };
  }

  if (resolveFrenzyState(actor)) {
    return { penalty: 0, immune: true, reason: "Ярость (Frenzy): игнорирует штраф −10 от Усталости" };
  }

  const hasStuff = hasItemBySlugOrPattern(actor, {
    slug: "stuff-of-nightmares",
    pattern: /\bStuff of Nightmares\b|Существо из Кошмаров/i,
    types: ["trait", "ability"]
  });
  if (hasStuff) {
    return { penalty: 0, immune: true, reason: "Stuff of Nightmares (иммунитет к Усталости)" };
  }

  const hasTireless = hasItemBySlugOrPattern(actor, {
    slug: "tireless",
    pattern: /\bTireless\b|Неутомим/i,
    types: ["talent"]
  });
  if (hasTireless && PHYSICAL_FATIGUE_CHARS.has(k)) {
    return { penalty: 0, immune: true, reason: "Tireless (физические тесты без штрафа Усталости)" };
  }

  const hasMentalFort = hasItemBySlugOrPattern(actor, {
    slug: "mental-fortitude",
    pattern: /\bMental Fortitude\b|Ментальная Стойкость/i,
    types: ["talent"]
  });
  if (hasMentalFort) {
    const wpChar = actor?.system?.characteristics?.wp;
    const wpBonus = wpChar?.bonus !== undefined && wpChar?.bonus !== null
      ? (Number(wpChar.bonus) || 0)
      : Math.floor((Number(wpChar?.total ?? wpChar?.value) || 0) / 10);
    if (fatVal <= wpBonus) {
      return { penalty: 0, immune: true, reason: `Mental Fortitude (Усталость ${fatVal} ≤ W.b ${wpBonus})` };
    }
  }

  const hasFeastOfFear = hasItemBySlugOrPattern(actor, {
    slug: "feast-of-fear",
    pattern: /\bFeast of Fear\b|Пир Страха/i,
    types: ["talent"]
  });
  if (hasFeastOfFear) {
    const sceneNight = globalThis.canvas?.scene?.getFlag?.(NS, "night");
    const terror = opts.nightTerror ?? (sceneNight ? Number(sceneNight.terror) : null);
    const shift = opts.nightShift ?? (sceneNight ? Number(sceneNight.shift) || 0 : 0);
    if (terror != null && Number.isFinite(Number(terror)) && Number(terror) >= 6 + Number(shift)) {
      return { penalty: 0, immune: true, reason: "Feast of Fear (Ужас ночи снимает штраф Усталости)" };
    }
  }

  return { penalty: -10, immune: false, reason: "Усталость −10" };
}
