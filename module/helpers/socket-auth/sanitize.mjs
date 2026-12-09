// module/helpers/socket-auth/sanitize.mjs
// Чистые санитайзеры объектов, путей, чисел и пси-формул для серверного GM-релея.

export const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export const CHAR_KEYS  = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);
export const SAFE_REQ_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const DEFAULT_VALID_CONDITIONS = new Set([
  "bleeding", "haemorrhaging", "stunned", "fatigued", "poisoned", "prone",
  "unconscious", "blinded", "deafened", "burning", "radiation", "hallucinogenic",
  "pinned", "crippling", "addicted", "frenzied", "helpless", "stupor", "nullField"
]);

const VALID_DICE_SIDES = new Set([2, 3, 4, 5, 6, 8, 10, 12, 20, 100]);
const MAX_SANITIZE_DEPTH = 8;
const MAX_FORMULA_LEN = 48;
const MAX_FORMULA_DICE = 10;
const MAX_FORMULA_TERMS = 12;
const MAX_FORMULA_DEPTH = 3;
const NOMINAL_PR_MAX = 10;

function hasPlainPrototype(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === null || proto === Object.prototype;
}

/** Проверка, что значение — обычный JSON-объект без ключей prototype pollution. */
export function isPlainObject(v) {
  if (!hasPlainPrototype(v)) return false;
  for (const k of Object.keys(v)) {
    if (PROTO_KEYS.has(k)) return false;
  }
  return true;
}

function sanitizeValue(v, depth) {
  if (v === null || typeof v === "string" || typeof v === "boolean") {
    return v;
  }
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : undefined;
  }
  if (v === undefined || depth > MAX_SANITIZE_DEPTH) return undefined;
  if (Array.isArray(v)) {
    const arr = [];
    for (const item of v) {
      const clean = sanitizeValue(item, depth + 1);
      if (clean !== undefined) arr.push(clean);
    }
    return arr;
  }
  if (hasPlainPrototype(v)) {
    return sanitizePlainObject(v, null, depth + 1);
  }
  // Не-plain объекты (Date, RegExp, Map, Set, class instances, functions, symbols) отбрасываются.
  return undefined;
}

/**
 * Рекурсивная санитизация plain-объекта:
 * - всегда удаляет ключи prototype pollution (`__proto__`, `constructor`, `prototype`) на любой глубине;
 * - отбрасывает не-plain объекты (никогда не пропускает сырой объект через fallback);
 * - опционально ограничивает ключи верхнего уровня списком `allowedKeys`.
 */
export function sanitizePlainObject(obj, allowedKeys = null, depth = 0) {
  if (!hasPlainPrototype(obj) || depth > MAX_SANITIZE_DEPTH) return {};
  const out = {};
  for (const k of Object.keys(obj)) {
    if (PROTO_KEYS.has(k)) continue;
    if (allowedKeys && !allowedKeys.has(k)) continue;
    const sv = sanitizeValue(obj[k], depth + 1);
    if (sv !== undefined) out[k] = sv;
  }
  return out;
}

export function clampInt(val, lo, hi, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

export function isSafeImgPath(val) {
  if (typeof val !== "string") return false;
  const s = val.trim();
  if (!s || s.length > 260) return false;
  if (/^(?:javascript|vbscript|data):/i.test(s)) return false;
  if (/[<>"']/.test(s)) return false;
  return true;
}

export function resolveValidConditionsSet(validConditions) {
  if (!validConditions) return DEFAULT_VALID_CONDITIONS;
  if (validConditions instanceof Set) return validConditions;
  if (Array.isArray(validConditions)) {
    return new Set(validConditions.map(c => (typeof c === "string" ? c : c?.key)).filter(Boolean));
  }
  if (typeof validConditions === "object") return new Set(Object.keys(validConditions));
  return DEFAULT_VALID_CONDITIONS;
}

// ── Безопасный разбор и оценка границ пси-формул ─────────────────────────────

function tokenizePsyFormula(s) {
  const tokens = [];
  let i = 0;
  const len = s.length;
  while (i < len) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "(" || ch === ")" || ch === ",") {
      tokens.push({ type: ch });
      i++;
      continue;
    }
    const rest = s.slice(i);
    // Кубы: NdS (1..2 цифры, валидная гранность)
    const dm = rest.match(/^(\d{1,2})d(\d{1,3})(?![a-zA-Z0-9_])/i);
    if (dm) {
      const count = parseInt(dm[1], 10);
      const sides = parseInt(dm[2], 10);
      if (count < 1 || count > MAX_FORMULA_DICE || !VALID_DICE_SIDES.has(sides)) {
        return { ok: false, reason: `Invalid dice term: ${dm[0]}` };
      }
      tokens.push({ type: "dice", count, sides });
      i += dm[0].length;
      continue;
    }
    // Число (целое до 3 цифр, без букв сразу после)
    const nm = rest.match(/^(\d{1,3})(?![a-zA-Z0-9_.])/);
    if (nm) {
      tokens.push({ type: "num", val: parseInt(nm[1], 10) });
      i += nm[0].length;
      continue;
    }
    // Переменная PR (пси-рейтинг)
    const prm = rest.match(/^PR(?![a-zA-Z0-9_])/i);
    if (prm) {
      tokens.push({ type: "pr" });
      i += prm[0].length;
      continue;
    }
    // Безопасные функции min(...) / max(...)
    const fnm = rest.match(/^(min|max)(?=\s*\()/i);
    if (fnm) {
      tokens.push({ type: "fn", name: fnm[1].toLowerCase() });
      i += fnm[0].length;
      continue;
    }
    return { ok: false, reason: `Unsafe formula token near: ${rest.slice(0, 12)}` };
  }
  return { ok: true, tokens };
}

/**
 * Валидация числового значения или формулы пси-эффекта (с защитой от обхода границ `hi`
 * через `10d100`, `50+50+50+50`, инъекции и т.д.).
 * Поддерживает сигнатуры `(raw, lo, hi)` и `(raw, { lo, hi })`.
 */
export function sanitizePsyFormulaOrNum(raw, loOrOpts = 0, hiArg = 100) {
  let lo = 0;
  let hi = 100;
  if (loOrOpts && typeof loOrOpts === "object") {
    lo = Number.isFinite(loOrOpts.lo) ? loOrOpts.lo : 0;
    hi = Number.isFinite(loOrOpts.hi) ? loOrOpts.hi : 100;
  } else {
    lo = Number.isFinite(loOrOpts) ? loOrOpts : 0;
    hi = Number.isFinite(hiArg) ? hiArg : 100;
  }

  if (raw === undefined || raw === null || raw === "") return { ok: true, value: "" };
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return { ok: false, reason: "Non-finite numeric value" };
    return { ok: true, value: Math.max(lo, Math.min(hi, Math.round(raw))) };
  }
  if (typeof raw !== "string") return { ok: false, reason: "Malformed formula value" };
  const s = raw.trim();
  if (!s) return { ok: true, value: "" };
  if (s.length > MAX_FORMULA_LEN) return { ok: false, reason: "Formula too long" };
  if (/^[+-]?\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return { ok: true, value: String(Math.max(lo, Math.min(hi, n))) };
  }

  const lex = tokenizePsyFormula(s);
  if (!lex.ok) return lex;
  const tokens = lex.tokens;
  if (!tokens.length) return { ok: false, reason: "Empty formula" };

  let pos = 0;
  let totalDice = 0;
  let totalDiceMax = 0;
  let termCount = 0;

  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseExpr(depth) {
    if (depth > MAX_FORMULA_DEPTH) return { ok: false, reason: "Formula nesting too deep" };
    let left = parseTerm(depth);
    if (!left.ok) return left;
    while (peek() && (peek().type === "+" || peek().type === "-")) {
      const op = consume().type;
      const right = parseTerm(depth);
      if (!right.ok) return right;
      left = op === "+"
        ? { ok: true, min: left.min + right.min, max: left.max + right.max }
        : { ok: true, min: left.min - right.max, max: left.max - right.min };
    }
    return left;
  }

  function parseTerm(depth) {
    let left = parseUnary(depth);
    if (!left.ok) return left;
    while (peek() && peek().type === "*") {
      consume();
      const right = parseUnary(depth);
      if (!right.ok) return right;
      const prods = [
        left.min * right.min,
        left.min * right.max,
        left.max * right.min,
        left.max * right.max
      ];
      left = { ok: true, min: Math.min(...prods), max: Math.max(...prods) };
    }
    return left;
  }

  function parseUnary(depth) {
    if (peek()?.type === "+" || peek()?.type === "-") {
      const op = consume().type;
      const inner = parseUnary(depth);
      if (!inner.ok) return inner;
      return op === "-" ? { ok: true, min: -inner.max, max: -inner.min } : inner;
    }
    return parsePrimary(depth);
  }

  function parsePrimary(depth) {
    const tok = peek();
    if (!tok) return { ok: false, reason: "Unexpected end of formula" };
    if (++termCount > MAX_FORMULA_TERMS) {
      return { ok: false, reason: "Too many terms in formula" };
    }
    if (tok.type === "num") {
      consume();
      return { ok: true, min: tok.val, max: tok.val };
    }
    if (tok.type === "dice") {
      consume();
      totalDice += tok.count;
      const dMax = tok.count * tok.sides;
      totalDiceMax += dMax;
      if (totalDice > MAX_FORMULA_DICE) {
        return { ok: false, reason: "Too many dice in formula (>10)" };
      }
      return { ok: true, min: tok.count, max: dMax };
    }
    if (tok.type === "pr") {
      consume();
      return { ok: true, min: 1, max: NOMINAL_PR_MAX };
    }
    if (tok.type === "fn") {
      const fnName = consume().name;
      if (consume()?.type !== "(") return { ok: false, reason: `Missing '(' after ${fnName}` };
      const a = parseExpr(depth + 1);
      if (!a.ok) return a;
      if (consume()?.type !== ",") return { ok: false, reason: `${fnName}() requires 2 arguments` };
      const b = parseExpr(depth + 1);
      if (!b.ok) return b;
      if (consume()?.type !== ")") return { ok: false, reason: `Missing ')' after ${fnName}` };
      return fnName === "min"
        ? { ok: true, min: Math.min(a.min, b.min), max: Math.min(a.max, b.max) }
        : { ok: true, min: Math.max(a.min, b.min), max: Math.max(a.max, b.max) };
    }
    if (tok.type === "(") {
      consume();
      const inner = parseExpr(depth + 1);
      if (!inner.ok) return inner;
      if (consume()?.type !== ")") return { ok: false, reason: "Unclosed '(' in formula" };
      return inner;
    }
    return { ok: false, reason: `Unexpected token in formula: ${tok.type}` };
  }

  const parsed = parseExpr(0);
  if (!parsed.ok) return parsed;
  if (pos !== tokens.length) return { ok: false, reason: "Trailing tokens in formula" };

  const absCap = Math.max(Math.abs(lo), Math.abs(hi));
  if (totalDiceMax > Math.max(absCap * 2, 50)) {
    return { ok: false, reason: `Dice maximum exceeds bound (${totalDiceMax})` };
  }
  if (parsed.max > hi) {
    return { ok: false, reason: `Formula maximum exceeds bound (${parsed.max} > ${hi})` };
  }
  if (lo < 0) {
    if (parsed.min < lo) {
      return { ok: false, reason: `Formula minimum below bound (${parsed.min} < ${lo})` };
    }
  } else {
    if (parsed.max < lo) {
      return { ok: false, reason: `Formula result below bound (${parsed.max} < ${lo})` };
    }
  }

  return { ok: true, value: s };
}
