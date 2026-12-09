// module/automation/combat/reactions/fatigue.mjs
// Фасад над единым каноническим расчётом штрафа Усталости из module/helpers/fatigue.mjs.

import { evaluateFatiguePenalty as _evaluateFatiguePenalty } from "../../../helpers/fatigue.mjs";

/**
 * Проверить штраф Усталости на указанную характеристику по канону DoomBC.
 * Возвращает `{ penalty, suppressed, immune, reason }` (совместимость со старым полем `immune`).
 */
export function evaluateFatiguePenalty(actor, charKey, opts = {}) {
  const res = _evaluateFatiguePenalty(actor, charKey, opts) || { penalty: 0, suppressed: false, reason: "" };
  const suppressed = Boolean(res.suppressed ?? res.immune);
  return {
    penalty: Number(res.penalty) || 0,
    suppressed,
    immune: suppressed,
    reason: String(res.reason || "")
  };
}
