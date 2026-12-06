// module/combat/psy-formula.mjs
// Формулы профилей психосил из книги: «1d10+2×PR», «PRd10», «½PR (окр.▲)d10+9»,
// «Cor.b», «1+Успехи» — в уроне, Pen (penFormula) и рейтингах свойств
// (Blast (PR), Arc (6/2d10+PR)). Считаются при манифестации от эPR урона.
// Foundry Roll не понимает «×» и функции перед «d», поэтому всё сводится к
// чистой формуле вида «1d10+6».
import { resolveCharFormula } from "../helpers/utils.mjs";

/**
 * Подставляет PR/бонусы/Успехи и сворачивает ½/ceil/floor в числа. Возвращает
 * формулу для Roll (может содержать кубы) или null, если осталась неизвестная
 * величина (выбираемый игроком «X», «?»).
 */
export function psyExpr(expr, { pr = 0, deg = 0, actor = null } = {}) {
  let s = String(expr ?? "").trim();
  if (!s) return null;
  s = resolveCharFormula(s, actor?.system?.characteristics, Number(actor?.system?.corruptionBonus) || 0)
    .replace(/\s+/g, "").replace(/[–−]/g, "-").replace(/[×x]/g, "*")
    .replace(/Успех(?:и|ов|а)?/g, `(${deg})`)
    .replace(/PR/g, `(${pr})`)
    .replace(/½(\(\d+\)|\d+)\(окр\.▲\)/g, "ceil($1/2)")
    .replace(/½(\(\d+\)|\d+)/g, "floor($1/2)");
  // Остались буквы, кроме d (кубы) и ceil/floor, — неизвестная величина.
  if (/[A-Za-zА-Яа-яЁё?]/.test(s.replace(/ceil|floor/g, "").replace(/(\d|\))d(\d)/g, "$1$2"))) return null;
  // Числовые подвыражения (ceil/floor и скобки) сворачиваем в числа.
  for (let i = 0; i < 6 && /ceil|floor|\(/.test(s); i++) {
    s = s.replace(/(ceil|floor)?\(([\d+\-*/]+)\)/g, (_, fn, inner) => {
      const v = Number(Roll.safeEval(inner));
      return String(fn === "ceil" ? Math.ceil(v) : fn === "floor" ? Math.floor(v) : v);
    });
  }
  return s;
}

/** Числовое значение формулы (без кубов) или null. */
export function psyValue(expr, ctx = {}) {
  if (typeof expr === "number") return expr;
  const s = psyExpr(expr, ctx);
  if (s == null || /\dd\d/.test(s)) return null;
  try { return Math.round(Number(Roll.safeEval(s))) || 0; } catch { return null; }
}

/**
 * Свойства атаки психосилы с посчитанными рейтингами. Формулы, которые не
 * удалось посчитать (выбор игрока), остаются в тексте метки (ratingText).
 */
export function resolvePsyProps(list, ctx = {}) {
  return (list ?? []).map(p => {
    const e = { ...p };
    if (p.ratingF) {
      const v = psyValue(p.ratingF, ctx);
      if (v != null) e.rating = v; else e.ratingText = p.ratingF;
    }
    if (p.rating2F) {
      const v = psyValue(p.rating2F, ctx);
      if (v != null) e.rating2 = v; else e.rating2Text = psyExpr(p.rating2F, ctx) ?? p.rating2F;
    }
    return e;
  });
}
