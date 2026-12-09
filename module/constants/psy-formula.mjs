// module/constants/psy-formula.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистый L0 формульный движок психосил и техночудес (урон, пробитие, рейтинги
//  свойств, баффы/щиты/исцеление/длительности) + унифицированный парсер weaponProps.
//  Зависит ТОЛЬКО от ./weapon-properties.mjs (ноль импортов из helpers/combat).
//  100% работает и в Foundry, и в чистом Node (без зависимости от Roll.safeEval).
// ═════════════════════════════════════════════════════════════════════════════

import { WEAPON_PROPERTIES } from "./weapon-properties.mjs";

// Канонические сокращения бонусов характеристик (Warhammer FFG).
const _CHAR_BONUS_KEYS = Object.freeze({
  ws: "ws", bs: "bs", s: "s", t: "t",
  a: "ag", ag: "ag",
  i: "int", int: "int",
  p: "per", per: "per",
  w: "wp", wp: "wp",
  f: "fel", fel: "fel",
  inf: "inf",
  cor: "__cor"
});

function _resolveCharFormula(formula, chars, corB = 0) {
  return String(formula ?? "").replace(
    /(?<![A-Za-z])(Int|Inf|Cor|Per|Fel|WS|BS|Ag|WP|S|T|A|I|P|W|F)\.b(?![A-Za-z0-9])/gi,
    (_m, tok) => {
      const key = _CHAR_BONUS_KEYS[tok.toLowerCase()];
      if (key === "__cor") return corB;
      return chars?.[key]?.bonus ?? 0;
    }
  );
}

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
  m["power-field"] = "powerField";
  m["power field"] = "powerField";
  m["razor-sharp"] = "razorSharp";
  m["razor sharp"] = "razorSharp";
  m["twin-linked"] = "twinLinked";
  m["twin linked"] = "twinLinked";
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
    const fnMatch = s.slice(pos).match(/^(ceil|floor|round|max|min)\(/i);
    if (fnMatch) {
      const fn = fnMatch[1].toLowerCase();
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

  // Снимаем хвостовой кэп «, макс. N» / «, максимум +N» → min(..., N)
  let capVal = null;
  const capMatch = s.match(/,\s*макс(?:имум)?\.?\s*\+?(\d+)\s*$/i);
  if (capMatch) {
    capVal = Number(capMatch[1]);
    s = s.slice(0, capMatch.index).trim();
  }
  s = s
    .replace(/окр\.?\s*вверх/gi, "окр.▲")
    .replace(/окр\.?\s*вниз/gi, "окр.▼");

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
    .replace(/\u00d7/g, "*")
    .replace(/\u00f7/g, "/")
    .replace(/([1-9]|\d{2,}|\))x(?=\d|\(|P|П|б|э|т|W|T|S|A|I|P|F|У|С)/gi, "$1*")
    .replace(/Ins\.b\.?/gi, `(${insB})`)
    .replace(/Cor\.b\.?/gi, `(${corB})`);

  const ironIbDelta = Number(c.ironIbDelta) || 0;
  let charObj = actor?.system?.characteristics || (c.bonuses
    ? Object.fromEntries(Object.entries(c.bonuses).map(([k, v]) => [k, { bonus: Number(v) || 0 }]))
    : null);
  if (ironIbDelta !== 0) {
    const baseIntBonus = Number(charObj?.int?.bonus) || 0;
    charObj = {
      ...(charObj || {}),
      int: { ...(charObj?.int || {}), bonus: Math.max(0, baseIntBonus + ironIbDelta) }
    };
  }
  s = _resolveCharFormula(s, charObj, corB);

  // Подстановка сырых значений характеристик (I, T, W, S, A, P, F, WS, BS, Inf) при allowRawChars === true.
  // Выполняется до сжатия пробелов, чтобы «½I окр.▲ + 10» сохранял границу перед «окр.▲».
  if (c.allowRawChars === true) {
    const rawTotals = Object.create(null);
    const chSrc = actor?.system?.characteristics || {};
    const totSrc = c.charTotals || {};
    for (const [tok, key] of [
      ["WS", "ws"], ["BS", "bs"], ["Inf", "inf"],
      ["Int", "int"], ["Ag", "ag"], ["Per", "per"], ["WP", "wp"], ["Fel", "fel"],
      ["S", "s"], ["T", "t"], ["A", "ag"], ["I", "int"], ["P", "per"], ["W", "wp"], ["F", "fel"]
    ]) {
      const fromMap = totSrc[key] ?? totSrc[tok] ?? totSrc[tok.toLowerCase()];
      if (fromMap != null && Number.isFinite(Number(fromMap))) {
        rawTotals[tok] = Number(fromMap);
      } else {
        const ch = chSrc[key];
        rawTotals[tok] = Number(ch?.total ?? ch?.value ?? ch?.base) || 0;
      }
    }
    s = s.replace(
      /(?<![A-Za-zА-Яа-яЁё.])(WS|BS|Inf|Int|Ag|Per|WP|Fel|S|T|A|I|P|W|F)(?![A-Za-z.]|(?!окр\.)[А-Яа-яЁё])/g,
      (_, tok) => `(${rawTotals[tok] ?? 0})`
    );
  }

  // Сжимаем пробелы; группируем «2*PRd10» → «(2*PR)d10» и «Xd10» до подстановки
  // Сначала подставляем Успехи/Провалы/Размер, чтобы регистронезависимый [PП][RР] не задел кириллическое «Провал».
  s = s
    .replace(/\s+/g, "")
    .replace(/Успех(?:и|ов|а)?|СУ|DoS/gi, `(${Number(deg) || 0})`)
    .replace(/Провал(?:ы|ов|а)?|СП|DoF/gi, `(${Number(dof) || 0})`)
    .replace(/Размер|Size/gi, `(${actorSize})`)
    .replace(/(\d+)\*([бbэeтt]?[PП][RР]|[XХ])d(\d+)/gi, "($1*$2)d$3")
    .replace(/(?<![A-Za-zА-Яа-яЁё])([бb])[PП][RР](?=$|[^A-Za-zА-Яа-яЁё]|[dDкК]\d)/gi, `(${bPR})`)
    .replace(/(?<![A-Za-zА-Яа-яЁё])([эe])[PП][RР](?=$|[^A-Za-zА-Яа-яЁё]|[dDкК]\d)/gi, `(${effPR})`)
    .replace(/(?<![A-Za-zА-Яа-яЁё])([тt])[PП][RР](?=$|[^A-Za-zА-Яа-яЁё]|[dDкК]\d)/gi, `(${tPR})`)
    .replace(/(?<![A-Za-zА-Яа-яЁё])[PП][RР](?=$|[^A-Za-zА-Яа-яЁё]|[dDкК]\d)/gi, `(${effPR})`);

  if (x != null && Number.isFinite(Number(x))) {
    const xv = `(${Number(x)})`;
    s = s
      .replace(/(?<![A-Za-zА-Яа-яЁё0-9])[XХ][dDкК](\d+)/g, `${xv}d$1`)
      .replace(/(?<![A-Za-zА-Яа-яЁё0-9])[XХ](?![A-Za-zА-Яа-яЁё0-9])/g, xv);
  }

  // Сворачивает безкубовые скобки и вызовы ceil/floor/round/min/max (до 8 проходов).
  const collapseParenMath = (str) => {
    let cur = str;
    for (let i = 0; i < 8 && /(?:ceil|floor|round|min|max|\()/i.test(cur); i++) {
      const next = cur.replace(/(ceil|floor|round|min|max)?\(([\d.+\-*/,]+)\)/gi, (m, fn, inner) => {
        const exprToEval = fn ? `${fn.toLowerCase()}(${inner})` : inner;
        const v = safeMathEval(exprToEval);
        return Number.isFinite(v) ? String(v) : m;
      });
      if (next === cur) break;
      cur = next;
    }
    return cur;
  };

  // Предварительно сворачиваем подвыражения в скобках («½(PR)» → «½5», «½(PR+2)» → «½6»)
  s = collapseParenMath(s);

  // Обработка всех вариантов ½ (в том числе «½(окр.▲)(6)», «½(6)(окр.▲)», «½6окр.▲», «½(6)▲», «½6», «½-2»)
  const NUM_AFTER_HALF = "(\\(-?\\d+(?:\\.\\d+)?\\)|-?\\d+(?:\\.\\d+)?)";
  const NUM_BEFORE_ROUND = "(\\(-?\\d+(?:\\.\\d+)?\\)|\\d+(?:\\.\\d+)?)";
  s = s
    .replace(new RegExp(`½(?:\\(окр\\.▲\\)|окр\\.▲|▲)${NUM_AFTER_HALF}`, "gi"), "ceil($1/2)")
    .replace(new RegExp(`½(?:\\(окр\\.▼\\)|окр\\.▼|▼)${NUM_AFTER_HALF}`, "gi"), "floor($1/2)")
    .replace(new RegExp(`½${NUM_AFTER_HALF}(?:\\(окр\\.▲\\)|окр\\.▲|▲)`, "gi"), "ceil($1/2)")
    .replace(new RegExp(`½${NUM_AFTER_HALF}(?:\\(окр\\.▼\\)|окр\\.▼|▼)`, "gi"), "floor($1/2)")
    .replace(new RegExp(`½${NUM_AFTER_HALF}`, "g"), "floor($1/2)")
    .replace(new RegExp(`${NUM_BEFORE_ROUND}(?:\\(окр\\.▲\\)|окр\\.▲|▲)`, "gi"), "ceil($1)")
    .replace(new RegExp(`${NUM_BEFORE_ROUND}(?:\\(окр\\.▼\\)|окр\\.▼|▼)`, "gi"), "floor($1)")
    // Сокращения вроде «2d10» с русской «к» → «2d10»
    .replace(/(\d|\))к(\d+)/gi, "$1d$2");

  // Сворачиваем все оставшиеся безкубовые функции и скобки в числа
  s = collapseParenMath(s);

  // Остались неизвестные символы? (допускаем d в кубах и имена функций ceil/floor/round/min/max)
  const checkClean = s
    .replace(/\b(?:ceil|floor|round|min|max)\b/gi, "")
    .replace(/\d*d\d+/gi, "");
  if (/[A-Za-zА-Яа-яЁё?½▲▼]/.test(checkClean)) return null;

  // Если всё выражение чистое число без кубов — досчитываем и применяем макс.-кэп
  if (!/\d*d\d+/i.test(s)) {
    const val = safeMathEval(s);
    if (!Number.isFinite(val)) return null;
    const rounded = Math.round(val);
    return String(capVal != null ? Math.min(capVal, rounded) : rounded);
  } else {
    // Упрощаем умножения/деления в не-кубовых слагаемых (напр. "3d10+5*3" → "3d10+15"),
    // не трогая множители перед кубами ("1d10+2*35d5" не должно откатываться на "2*3" + "5d5").
    s = s
      .replace(/([+-])(\d+(?:\.\d+)?(?:[*/]\d+(?:\.\d+)?)+)(?![\d.dD])/g, (_, sign, term) => {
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

/** Разбивает строку по разделителю sep только на верхнем уровне скобок (depth === 0). */
function _splitTopLevel(str, sep) {
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  parts.push(cur.trim());
  return parts;
}

/**
 * Унифицированный парсер строки свойств оружия/психосилы в массив
 * `{ key, rating, rating2, ratingF?, rating2F? }`.
 */
export function parsePsyProps(str) {
  const raw = String(str ?? "").trim();
  if (!raw) return [];

  const normalized = raw.replace(/\.\s+(?=[A-ZА-ЯЁ])/g, ", ");
  const tokens = _splitTopLevel(normalized, ",").filter(Boolean);

  const out = [];
  for (const tok of tokens) {
    const m = tok.match(/^(.*?)\s*\((.*)\)\s*$/);
    const name = (m ? m[1] : tok).trim();
    const key = PROP_KEY[name.toLowerCase()];
    if (!key) continue;

    const e = { key, rating: 0 };
    if (m) {
      const inner = m[2].trim();
      const hasRating2Slash = Boolean(WEAPON_PROPERTIES[key]?.rating2);
      const slashParts = hasRating2Slash ? _splitTopLevel(inner, "/") : [inner];
      let parts;
      if (slashParts.length > 1) {
        parts = slashParts;
      } else if (!/макс/i.test(inner)) {
        const commaParts = _splitTopLevel(inner, ",");
        parts = commaParts.length > 1 ? commaParts : [inner];
      } else {
        parts = [inner];
      }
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
 * Свойства атаки психосилы с посчитанными рейтингами. Формулы с кубами или
 * переменными оцениваются через psyExpr (напр. Rad (Xd5) при X=3 → "3d5").
 */
export function resolvePsyProps(list, ctx = {}) {
  return (list ?? []).map(p => {
    const e = { ...p };
    if (p.ratingF) {
      const v = psyValue(p.ratingF, ctx);
      if (v != null) e.rating = v; else e.ratingText = psyExpr(p.ratingF, ctx) ?? p.ratingF;
    }
    if (p.rating2F) {
      const v = psyValue(p.rating2F, ctx);
      if (v != null) e.rating2 = v; else e.rating2Text = psyExpr(p.rating2F, ctx) ?? p.rating2F;
    }
    return e;
  });
}
