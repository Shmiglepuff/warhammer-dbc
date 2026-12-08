// module/combat/psy/duration.mjs
// Разбор строки длительности психосилы в раунды боя или формулу броска.

import { psyExpr, psyValue } from "../psy-formula.mjs";

/**
 * Разбирает строку длительности психосилы («PR Раундов», «2*PR Раундов»,
 * «Успехи Раундов», «1 Раунд», «PR Ходов», «1d5 Раундов» и т.п.) в раунды боя
 * или формулу броска.
 */
export function resolvePsyDurationRounds(durationStr, ctx = {}) {
  const label = String(durationStr ?? "").trim();
  if (!label) return { rounds: null, rollFormula: null, label: "" };

  if (/(?:минут|час|дн[еяй]|суто?к|недел|месяц|год|лет|сцен|поддерж|постоян|мгновен|особ)/i.test(label)) {
    return { rounds: null, rollFormula: null, label };
  }

  const unitMatch = label.match(/^(.*?)\s*(?:Раунд(?:ов|а|ы)?|Ход(?:ов|а|ы)?|Rounds?|Turns?)(?=$|[\s.,;!?()—–-])/i);
  let exprRaw = unitMatch ? unitMatch[1].trim() : label;

  if (!exprRaw) return { rounds: null, rollFormula: null, label };

  exprRaw = exprRaw
    .replace(/½\s*([A-Za-zА-Яа-яЁё0-9._]+)\s*окр\.\s*▲/gi, "½$1(окр.▲)")
    .replace(/½\s*([A-Za-zА-Яа-яЁё0-9._]+)\s*окр\.\s*▼/gi, "½$1(окр.▼)")
    .replace(/\s*окр\.\s*▲/gi, "(окр.▲)")
    .replace(/\s*окр\.\s*▼/gi, "(окр.▼)");

  const numVal = psyValue(exprRaw, ctx);
  if (numVal != null && Number.isFinite(numVal)) {
    return { rounds: Math.max(0, Math.round(numVal)), rollFormula: null, label };
  }

  const exprVal = psyExpr(exprRaw, ctx);
  if (exprVal && /\d*d\d+/i.test(exprVal)) {
    return { rounds: null, rollFormula: exprVal, label };
  }

  return { rounds: null, rollFormula: null, label };
}
