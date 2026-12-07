// module/combat/psy-formula.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Единый формульный движок психосил (урон, пробитие, рейтинги свойств,
//  баффы/щиты/исцеление/длительности) + унифицированный парсер weaponProps.
//  100% работает и в Foundry, и в чистом Node (без зависимости от Roll.safeEval).
// ═════════════════════════════════════════════════════════════════════════════

import { resolveCharFormula } from "../helpers/utils.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";

// Карта имён свойств оружия (EN/RU + без суффикса "(X)" + алиасы опечаток из книг).
const PROP_KEY = (() => {
  const m = Object.create(null);
  const add = (raw, key) => {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return;
    m[s] = key;
    const stripped = s.replace(/\s*\([^)]*\)\s*$/g, "").trim();
    if (stripped) m[stripped] = key;
  };
  for (const d of Object.values(WEAPON_PROPERTIES)) {
    add(d.key, d.key);
    add(d.label, d.key);
    if (d.en) add(d.en, d.key);
  }
  m["warp-weapon"] = "warpWeapon";
  m["warp weapon"] = "warpWeapon";
  m["варп-оружие"] = "warpWeapon";
  m["penetrating"] = "razorSharp";
  return m;
})();

/**
 * Безопасный рекурсивный вычислитель простых арифметических выражений
 * (+, -, *, /, скобки, ceil, floor, round, max, min). Не использует eval/Function.
 */
export function safeMathEval(expr) {
  const s = String(expr ?? "").replace(/\s+/g, "");
  if (!s) return NaN;
  let pos = 0;

  const peek = () => s[pos] || "";
  const parseExpr = () => {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = s[pos++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = () => {
    let left = parseUnary();
    while (peek() === "*" || peek() === "/") {
      const op = s[pos++];
      const right = parseUnary();
      left = op === "*" ? left * right : (right === 0 ? 0 : left / right);
    }
    return left;
  };
  const parseUnary = () => {
    if (peek() === "+") { pos++; return parseUnary(); }
    if (peek() === "-") { pos++; return -parseUnary(); }
    return parsePrimary();
  };
  const parsePrimary = () => {
    if (peek() === "(") {
      pos++;
      const v = parseExpr();
      if (peek() === ")") pos++;
      return v;
    }
    const fnMatch = s.slice(pos).match(/^(ceil|floor|round|max|min)\(/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length + 1;
      const args = [parseExpr()];
      while (peek() === ",") {
        pos++;
        args.push(parseExpr());
      }
      if (peek() === ")") pos++;
      if (fn === "ceil")  return Math.ceil(args[0]);
      if (fn === "floor") return Math.floor(args[0]);
      if (fn === "round") return Math.round(args[0]);
      if (fn === "max")   return Math.max(...args);
      if (fn === "min")   return Math.min(...args);
    }
    const numMatch = s.slice(pos).match(/^\d+(?:\.\d+)?/);
    if (numMatch) {
      pos += numMatch[0].length;
      return Number(numMatch[0]);
    }
    return NaN;
  };

  const val = parseExpr();
  return pos === s.length && Number.isFinite(val) ? val : NaN;
}

/**
 * Подставляет PR / бPR / эPR / тPR / бонусы хар-к / Успехи / Провалы / Размер / X
 * и сворачивает ½ / окр.▲ / окр.▼ / ceil / floor / min / max в чистую формулу
 * для Foundry Roll (может содержать кубы, например "1d10+6" или "3d10+9").
 * Возвращает null, если осталась неизвестная переменная ("?").
 */
export function psyExpr(expr, ctx = {}) {
  const c = ctx || {};
  const pr = c.pr ?? c.ePR ?? 0;
  const basePR = c.basePR ?? c.bPR ?? null;
  const currentPR = c.currentPR ?? c.tPR ?? null;
  const deg = c.deg ?? c.dos ?? 0;
  const dof = c.dof ?? 0;
  const x = c.x ?? null;
  const size = c.size ?? null;
  const actor = c.actor ?? null;

  let s = String(expr ?? "").trim();
  if (!s) return null;
  if (/^[–−—-]$/.test(s)) return "0";
  if (s === "∞") return "999";

  // Снимаем хвостовой кэп «, макс. N» → min(..., N)
  let capVal = null;
  const capMatch = s.match(/,\s*макс\.?\s*(\d+)\s*$/i);
  if (capMatch) {
    capVal = Number(capMatch[1]);
    s = s.slice(0, capMatch.index).trim();
  }

  const effPR = Number(pr) || 0;
  const bPR = basePR != null ? Number(basePR) || 0 : (Number(actor?.system?.psyker?.rating) || effPR);
  const tPR = currentPR != null ? Number(currentPR) || 0 : (Number(actor?.system?.psyker?.currentRating) || effPR);
  const actorSize = size != null ? Number(size) || 0 : (Number(actor?.system?.sizeTotal ?? actor?.system?.size) || 0);
  const corB = Number(actor?.system?.corruptionBonus ?? c.bonuses?.cor ?? Math.floor((Number(actor?.system?.corruption?.value) || 0) / 10)) || 0;
  const insB = Number(actor?.system?.insanityBonus ?? c.bonuses?.ins ?? Math.floor((Number(actor?.system?.insanity?.value) || 0) / 10)) || 0;

  // Нормализация типографики и русских обозначений
  // Заменяем русские десятичные запятые («0,5», «1,5») на точку, не трогая аргументы min(...)/max(...)
  const hasMinMax = /\b(?:min|max)\s*\(/i.test(s);
  s = s.replace(/[–−—]/g, "-");
  if (!hasMinMax) {
    s = s.replace(/(\d),(\d)/g, "$1.$2");
  } else {
    let out = "";
    const stack = [];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "(") {
        const before = s.slice(Math.max(0, i - 4), i);
        stack.push(/\b(?:min|max)\s*$/i.test(before));
        out += ch;
      } else if (ch === ")") {
        stack.pop();
        out += ch;
      } else if (ch === "," && !stack[stack.length - 1] && i > 0 && /\d/.test(s[i - 1]) && /\d/.test(s[i + 1] || "")) {
        out += ".";
      } else {
        out += ch;
      }
    }
    s = out;
  }
  s = s
    .replace(/[×]/g, "*")
    .replace(/(\d|\))x(?=\d|\(|P|П|б|э|т|W|T|S|A|I|P|F|У|С)/gi, "$1*")
    .replace(/Ins\.b\.?/gi, `(${insB})`)
    .replace(/Cor\.b\.?/gi, `(${corB})`);

  const charObj = actor?.system?.characteristics || (c.bonuses
    ? Object.fromEntries(Object.entries(c.bonuses).map(([k, v]) => [k, { bonus: Number(v) || 0 }]))
    : null);
  s = resolveCharFormula(s, charObj, corB);

  // Сжимаем пробелы; группируем «2*PRd10» → «(2*PR)d10» и «Xd10» до подстановки
  s = s
    .replace(/\s+/g, "")
    .replace(/(\d+)\*([бbэeтt]?[PП][RР]|[XХ])d(\d+)/gi, "($1*$2)d$3")
    .replace(/([бb])[PП][RР]/gi, `(${bPR})`)
    .replace(/([эe])[PП][RР]/gi, `(${effPR})`)
    .replace(/([тt])[PП][RР]/gi, `(${tPR})`)
    .replace(/[PП][RР]/g, `(${effPR})`)
    .replace(/Успех(?:и|ов|а)?|СУ|DoS/gi, `(${Number(deg) || 0})`)
    .replace(/Провал(?:ы|ов|а)?|СП|DoF/gi, `(${Number(dof) || 0})`)
    .replace(/Размер|Size/gi, `(${actorSize})`);

  if (x != null && Number.isFinite(Number(x))) {
    const xv = `(${Number(x)})`;
    s = s
      .replace(/(?<![A-Za-zА-Яа-яЁё])[XХ]d(\d+)/g, `${xv}d$1`)
      .replace(/(?<![A-Za-zА-Яа-яЁё])[XХ](?![A-Za-zА-Яа-яЁё])/g, xv);
  }

  // Обработка всех вариантов ½ (в том числе «½(окр.▲)(6)», «½(6)(окр.▲)», «½(6)▲», «½(6)(окр.▼)», «½(6)»)
  s = s
    .replace(/½\(окр\.▲\)(\(\d+\)|\d+)/g, "ceil($1/2)")
    .replace(/½\(окр\.▼\)(\(\d+\)|\d+)/g, "floor($1/2)")
    .replace(/½(\(\d+\)|\d+)\(окр\.▲\)/g, "ceil($1/2)")
    .replace(/½(\(\d+\)|\d+)\(окр\.▼\)/g, "floor($1/2)")
    .replace(/½(\(\d+\)|\d+)▲/g, "ceil($1/2)")
    .replace(/½(\(\d+\)|\d+)▼/g, "floor($1/2)")
    .replace(/½(\(\d+\)|\d+)/g, "floor($1/2)")
    .replace(/(\(\d+\)|\d+)▲/g, "ceil($1)")
    .replace(/(\(\d+\)|\d+)▼/g, "floor($1)")
    // Сокращения вроде «2d10» с русской «к» → «2d10»
    .replace(/(\d|\))к(\d+)/gi, "$1d$2");

  // Сворачиваем все безкубовые функции и скобки в числа (до 8 проходов)
  for (let i = 0; i < 8 && /(?:ceil|floor|round|min|max|\()/.test(s); i++) {
    const next = s.replace(/(ceil|floor|round|min|max)?\(([\d.+\-*/,]+)\)/g, (m, fn, inner) => {
      const exprToEval = fn ? `${fn}(${inner})` : inner;
      const v = safeMathEval(exprToEval);
      return Number.isFinite(v) ? String(v) : m;
    });
    if (next === s) break;
    s = next;
  }

  // Остались неизвестные символы? (допускаем d в кубах и имена функций ceil/floor/round/min/max)
  const checkClean = s
    .replace(/\b(?:ceil|floor|round|min|max)\b/g, "")
    .replace(/\d*d\d+/g, "");
  if (/[A-Za-zА-Яа-яЁё?]/.test(checkClean)) return null;

  // Если всё выражение чистое число без кубов — досчитываем и применяем макс.-кэп
  if (!/\d*d\d+/i.test(s)) {
    const val = safeMathEval(s);
    if (Number.isFinite(val)) {
      const rounded = Math.round(val);
      return String(capVal != null ? Math.min(capVal, rounded) : rounded);
    }
  } else {
    // Упрощаем умножения/деления в не-кубовых слагаемых (напр. "3d10+5*3" → "3d10+15")
    s = s
      .replace(/([+-])(\d+(?:\.\d+)?(?:[*/]\d+(?:\.\d+)?)+)(?!d)/g, (_, sign, term) => {
        const v = safeMathEval(term);
        return Number.isFinite(v) ? `${sign}${Math.round(v)}` : `${sign}${term}`;
      })
      .replace(/\+-/g, "-")
      .replace(/--/g, "+");
    if (capVal != null) return `min(${s},${capVal})`;
  }

  return s;
}

/** Числовое значение формулы (без кубов) или null. */
export function psyValue(expr, ctx = {}) {
  if (typeof expr === "number") return Number.isFinite(expr) ? expr : null;
  const s = psyExpr(expr, ctx);
  if (s == null || /\d*d\d+/i.test(s)) return null;
  const v = safeMathEval(s);
  return Number.isFinite(v) ? Math.round(v) : null;
}

/**
 * Унифицированный парсер строки свойств оружия/психосилы в массив
 * `{ key, rating, rating2, ratingF?, rating2F? }`.
 * Понимает:
 *  • запятые вне скобок и опечатку «Shocking. Warp Weapon»
 *  • слэш-рейтинги «Arc (6/2d10+PR)» и запятые внутри скобок «Haywire (0, PR)», «Toxic (PR, 2d10+PR)»
 *  • алиасы «Warp-Weapon», «Bane (1)», «Change (PR)», «Penetrating (Armour)»
 */
export function parsePsyProps(str) {
  const raw = String(str ?? "").trim();
  if (!raw) return [];

  // Исправляем известную опечатку «. » между двумя названиями свойств (не внутри чисел/сокращений)
  const normalized = raw.replace(/\.\s+(?=[A-ZА-ЯЁ])/g, ", ");

  const tokens = [];
  let depth = 0, cur = "";
  for (const ch of normalized) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) tokens.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) tokens.push(cur.trim());

  const out = [];
  for (const tok of tokens) {
    const m = tok.match(/^(.*?)\s*\((.*)\)\s*$/);
    const name = (m ? m[1] : tok).trim();
    const key = PROP_KEY[name.toLowerCase()];
    if (!key) continue;

    const e = { key, rating: 0 };
    if (m) {
      const inner = m[2].trim();
      // Разделитель второго рейтинга: "/" или ", " (для Haywire (0, PR), Toxic (PR, 2d10+PR))
      const parts = inner.includes("/")
        ? inner.split("/").map(x => x.trim())
        : (inner.includes(",") && !/макс/i.test(inner) ? inner.split(",").map(x => x.trim()) : [inner]);
      const r1 = parts[0] || "";
      const r2 = parts[1];
      const normInt = (v) => v.replace(/[–−]/g, "-");
      if (/^-?\d+$/.test(normInt(r1))) e.rating = Number(normInt(r1));
      else if (r1 && !/^armour$/i.test(r1)) e.ratingF = r1;
      if (r2 != null && r2 !== "") {
        if (/^-?\d+$/.test(normInt(r2))) e.rating2 = Number(normInt(r2));
        else e.rating2F = r2;
      }
    }
    out.push(e);
  }
  return out;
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
