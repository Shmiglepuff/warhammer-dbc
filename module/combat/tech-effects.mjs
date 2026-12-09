// module/combat/tech-effects.mjs
// Тонкий фасад движка оценки и применения эффектов Техночудес (паритет с psy-effects.mjs).

import { evaluatePsyEffects } from "./psy/evaluate.mjs";
import { resolvePsyDurationRounds } from "./psy/duration.mjs";
import { hasPsyBuffEffect, buildPsyActiveEffectData } from "./psy/active-effect.mjs";
import { buildPsySummaryChips, buildPsyActionButtonsHtml } from "./psy/ui-chips.mjs";

/**
 * Оценивает механические эффекты Техночуда с поддержкой сырых характеристик (I, T, ...),
 * переменной X и сдвига I.b от Качества Железа (`ironIbDelta`).
 */
export function evaluateTechEffects(itemOrSys, {
  x,
  deg,
  dof,
  size,
  ironIbDelta,
  bonuses,
  charTotals,
  actor
} = {}) {
  return evaluatePsyEffects(itemOrSys, {
    x,
    deg,
    dof,
    size,
    ironIbDelta,
    bonuses,
    charTotals,
    actor,
    sourceKind: "tech",
    allowRawChars: true
  });
}

/** Проверяет, содержит ли оценённый эффект Техночуда параметры баффа/дебаффа для ActiveEffect. */
export function hasTechBuffEffect(evaluated) {
  return hasPsyBuffEffect(evaluated);
}

/** Разбирает строку длительности Техночуда («½I.b(окр.▲) Раундов», «1 Раунд», «Успехи Раундов» и т.д.). */
export function resolveTechDurationRounds(durationStr, ctx = {}) {
  return resolvePsyDurationRounds(durationStr, { ...ctx, allowRawChars: true });
}

/** Строит данные ActiveEffect (`wda.*`, duration, `flags.warhammer-dbc.psyEffect`) для Техночуда. */
export function buildTechActiveEffectData(item, evaluated, {
  durationRounds = null,
  casterActorUuid = "",
  sourceLabel = ""
} = {}) {
  const ev = evaluated || evaluateTechEffects(item);
  return buildPsyActiveEffectData(item, ev, {
    durationRounds,
    casterActorUuid,
    sourceLabel,
    sourceKind: "tech"
  });
}

/** Формирует массив компактных сводных бейджей `{ icon, tone, text }` для карточки активации Техночуда. */
export function buildTechSummaryChips(evaluated, sys = {}) {
  const ev = evaluated
    ? {
        ...evaluated,
        sourceKind: evaluated.sourceKind || "tech",
        shieldNature: evaluated.shieldNature || "technological"
      }
    : {};
  return buildPsySummaryChips(ev, sys);
}

/** Формирует безопасный HTML блок 1-клик кнопок применения эффектов Техночуда в чате. */
export function buildTechActionButtonsHtml(item, evaluated, durationInfo = null, {
  casterActorUuid = "",
  targetActorUuids = null,
  durationLabel = "",
  charDamageStat = "",
  charDamageFormula = "",
  charDamageRolled = null
} = {}) {
  const ev = evaluated || evaluateTechEffects(item);
  return buildPsyActionButtonsHtml(item, ev, durationInfo, {
    casterActorUuid,
    targetActorUuids,
    durationLabel,
    charDamageStat,
    charDamageFormula,
    charDamageRolled,
    sourceKind: "tech"
  });
}
