// module/automation/rules/talents/helpers.mjs
// Универсальные чистые хелперы пакета талантов: реэкспорт единого Dark Sight, Brutal Charge и формулы бонусных кубов.

import {
  findItemsBySlugOrPattern,
  extractTraitRating
} from "../../core/utils.mjs";
import { hasDarkSightUniversal } from "../../core/rules-math.mjs";

export { hasDarkSightUniversal };

const bonus = (actor, key) => Number(actor?.system?.characteristics?.[key]?.bonus) || 0;

const CHAR_ABBR_TO_KEY = Object.freeze({
  ws: "ws",
  bs: "bs",
  s: "s",
  t: "t",
  a: "ag",
  ag: "ag",
  i: "int",
  int: "int",
  p: "per",
  per: "per",
  w: "wp",
  wp: "wp",
  f: "fel",
  fel: "fel",
  inf: "inf"
});

const UPGRADED_DICE_FLAG = Symbol.for("wda.diceFormulaUpgraded");

/**
 * Извлечь суммарный (наибольший) бонус урона черты `Brutal Charge (X)` / `Брутальный Натиск (X)` /
 * `Жестокий Натиск (X)` из черт, способностей и мутаций — поддерживает числовой рейтинг и ссылки на бонус хар-ки (`WS.b`).
 */
export function extractBrutalChargeBonus(actor) {
  if (!actor) return 0;
  let best = 0;
  const resolveExpr = (item) => {
    // До новой редакции выдавался тот же документ без ½. Остальные источники WS.b остаются полными.
    if (/\(\s*½\s*WS\.b\s*\)/i.test(item.name) ||
        (item.flags?.["warhammer-dbc"]?.eliteGrant === "Суккуб" && /\(\s*WS\.b\s*\)/i.test(item.name))) {
      return Math.ceil(Math.max(0, bonus(actor, "ws")) / 2);
    }
    const numeric = extractTraitRating(item, 0);
    if (numeric > 0) return numeric;
    const m = String(item?.name || "").match(/\(\s*([A-Za-z]+)\.b\s*\)/i);
    if (m) {
      const charKey = CHAR_ABBR_TO_KEY[m[1].toLowerCase()];
      if (charKey) return Math.max(0, bonus(actor, charKey));
    }
    return 0;
  };

  const sources = findItemsBySlugOrPattern(actor, {
    slug: "brutal-charge",
    pattern: /Brutal Charge|Брутальн[а-яё]*\s+Натиск|Жесток[а-яё]*\s+Натиск/i,
    types: ["trait", "ability", "mutation"]
  });
  for (const item of sources) {
    const val = resolveExpr(item);
    if (val > best) best = val;
  }

  if (best === 0 && typeof actor.system?.traits === "string") {
    const sm = actor.system.traits.match(/(?:Brutal Charge|Брутальн[а-яё]*\s+Натиск|Жесток[а-яё]*\s+Натиск)\s*\(\s*([+-]?\d+)\s*\)/i);
    if (sm) best = Math.max(0, Number(sm[1]) || 0);
  }
  return best;
}

/**
 * Синхронно вычислить простую формулу бонусных кубов (напр. `"1d5"`, `"2d5+1"`, `"1d10-1"`, `"3"`).
 * Используется в toggle-талантах с `bonusDiceFormula` вместо захардкоженной константы `+3`.
 *
 * @param {string|number} formula
 * @param {(sides: number) => number} [rollFn] Детерминируемый генератор для тестов (1..sides)
 * @returns {{ formula: string, total: number, rolls: Array<{ count: number, sides: number, sign: number, values: number[] }> }}
 */
export function rollBonusDiceFormula(formula, rollFn) {
  const clean = String(formula ?? "0").trim();
  if (!clean) return { formula: "0", total: 0, rolls: [] };

  const rng = typeof rollFn === "function"
    ? rollFn
    : (sides) => Math.floor(Math.random() * sides) + 1;

  const compact = clean.replace(/\s+/g, "");
  const tokens = compact.match(/[+-]?[^+-]+/g) || [];
  let total = 0;
  const rolls = [];

  for (const tok of tokens) {
    const sign = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    const dm = body.match(/^(\d*)d(\d+)$/i);
    if (dm) {
      const count = dm[1] === "" ? 1 : Math.max(0, Number(dm[1]) || 0);
      const sides = Math.max(1, Number(dm[2]) || 1);
      const values = [];
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const raw = Number(rng(sides));
        const die = Number.isFinite(raw) ? raw : 1;
        values.push(die);
        sum += die;
      }
      rolls.push({ count, sides, sign, values });
      total += sign * sum;
    } else {
      const num = Number(body);
      if (Number.isFinite(num)) total += sign * num;
    }
  }

  return { formula: clean, total, rolls };
}

/**
 * @deprecated Нативный конвейер `talent-mechanics.mjs` + `attack.mjs` уже поддерживает `bonusFormula: "1d5"`.
 * Оставлено для обратной совместимости с внешними/тестовыми `bonusDiceFormula` toggle-записями;
 * по умолчанию НЕ вызывается при стартовой регистрации `registerTalentPack`.
 */
export function upgradeToggleDiceFormulas(talentMech, { rollFn } = {}) {
  const upgraded = [];
  if (!talentMech || typeof talentMech !== "object") return upgraded;

  for (const [key, entry] of Object.entries(talentMech)) {
    const toggle = entry?.toggle;
    if (!toggle || typeof toggle.fx !== "function") continue;
    if (toggle.fx[UPGRADED_DICE_FLAG]) continue;

    const formula = typeof toggle.bonusDiceFormula === "string" ? toggle.bonusDiceFormula.trim() : "";
    if (!formula && typeof toggle.bonusFormula === "string" && toggle.bonusFormula.trim()) {
      // Уже использует нативный Roll bonusFormula в talent-mechanics.mjs + attack.mjs
      continue;
    }
    if (!formula) continue;

    const origFx = toggle.fx;
    const wrappedFx = (actor, ctx) => {
      const base = origFx(actor, ctx) || {};
      if (base.bonusFormula && typeof rollFn !== "function") {
        return base;
      }
      const rolled = rollBonusDiceFormula(base.bonusFormula || formula, rollFn);
      const sign = rolled.total >= 0 ? "+" : "−";
      const label = `${key}: ${sign}${Math.abs(rolled.total)} (${rolled.formula}) урона`;
      const out = {
        ...base,
        dmg: rolled.total,
        rolledDice: rolled,
        label
      };
      if (base.bonusFormula) delete out.bonusFormula;
      return out;
    };
    wrappedFx[UPGRADED_DICE_FLAG] = true;

    entry.toggle = {
      ...toggle,
      bonusDiceFormula: formula,
      fx: wrappedFx
    };
    upgraded.push(key);
  }

  return upgraded;
}
