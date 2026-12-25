// module/helpers/fatigue.mjs
// Канонический чистый L1-расчёт штрафа Усталости DoomBC (без зависимостей от data/combat/automation):
// Добывающий мир («Потом и кровью»), Ярость (Frenzy), Stuff of Nightmares, Tireless,
// Mental Fortitude и Feast of Fear.

import { hasHomeworld } from "../constants/homeworlds.mjs";
import { resolveCombatTraits } from "../constants/combat-traits-mechanics.mjs";
import { actorItemsArray } from "./utils.mjs";

const NS = "warhammer-dbc";
const LEGACY_NS = "warhammer-dbc-automation";

const PHYSICAL_FATIGUE_CHARS = new Set(["ws", "bs", "s", "ag"]);
const EXEMPT_FATIGUE_CHARS = new Set(["t", "inf", "cor", "cog", "pf"]);

function _readFlag(doc, scope, key) {
  if (!doc) return undefined;
  if (scope !== LEGACY_NS && typeof doc.getFlag === "function") {
    try { return doc.getFlag(scope, key); } catch { /* fallback to raw flags */ }
  }
  return doc.flags?.[scope]?.[key];
}

function _getAutoFlag(doc, key) {
  const primary = _readFlag(doc, NS, key);
  if (primary !== undefined) return primary;
  return _readFlag(doc, LEGACY_NS, key);
}

function _toSlug(name) {
  let en = String(name ?? "").split(" / ")[0].trim();
  en = en.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  return en.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function _hasItemBySlugOrPattern(actor, { slug = "", pattern = null, types = null } = {}) {
  const normSlug = String(slug || "").trim().toLowerCase();
  for (const item of actorItemsArray(actor)) {
    if (!item) continue;
    if (types && !types.includes(item.type)) continue;
    const itemSlug = String(item.system?.slug || "").trim().toLowerCase();
    if (normSlug && itemSlug && (itemSlug === normSlug || itemSlug.endsWith(`:${normSlug}`))) {
      return true;
    }
    if (normSlug && _toSlug(item.name) === normSlug) return true;
    if (pattern && pattern.test(String(item.name || ""))) return true;
  }
  return false;
}

function _resolveFrenzyState(actor) {
  if (!actor || typeof actor !== "object") return false;
  const sysCond = actor.system?.conditions;
  if (sysCond && Object.prototype.hasOwnProperty.call(sysCond, "frenzied") && sysCond.frenzied === true) {
    return true;
  }
  const srcCond = actor._source?.system?.conditions;
  if (srcCond && Object.prototype.hasOwnProperty.call(srcCond, "frenzied") && typeof srcCond.frenzied === "boolean") {
    return srcCond.frenzied;
  }
  const flag = _getAutoFlag(actor, "frenzied");
  if (flag !== undefined && flag !== null) return Boolean(flag);
  return Boolean(sysCond?.frenzied);
}

function _miningFatigueThreshold(actor, tb) {
  const tBonus = tb != null
    ? (Number(tb) || 0)
    : (Number(actor?.system?.characteristics?.t?.bonus) || 0);
  return hasHomeworld(actor, "mining") ? Math.max(1, tBonus) : 1;
}

/**
 * Проверить штраф Усталости на указанную характеристику по канону DoomBC:
 *   • T, Inf, Cor, Cog, PF: не штрафуются Усталостью.
 *   • Добывающий мир («Потом и кровью»): штрафы начинаются лишь при Усталости ≥ T.b.
 *   • Ярость (Frenzy): игнорирует штраф −10 от Усталости.
 *   • Stuff of Nightmares: полный иммунитет к Усталости.
 *   • Tireless: снимает штраф ТОЛЬКО с физических тестов (WS, BS, S, Ag), но НЕ с ментальных (Int, Per, WP, Fel).
 *   • Mental Fortitude: снимает штраф со ВСЕХ тестов, пока `fatigue.value <= wp.bonus`.
 *   • Feast of Fear: снимает штраф при Ужасе сцены ≥ 6 + shift.
 *
 * Возвращает `{ penalty, immune, suppressed, reason }`.
 */
export function evaluateFatiguePenalty(actor, charKey, opts = {}) {
  const fatVal = Number(actor?.system?.fatigue?.value) || 0;
  if (fatVal < 1) return { penalty: 0, immune: false, suppressed: false, reason: "" };

  const k = String(charKey || "").toLowerCase();
  if (EXEMPT_FATIGUE_CHARS.has(k)) {
    return { penalty: 0, immune: true, suppressed: true, reason: "Характеристика не штрафуется Усталостью" };
  }

  const tChar = actor?.system?.characteristics?.t;
  const tb = (tChar?.bonus !== undefined && tChar?.bonus !== null && Number.isFinite(Number(tChar.bonus)))
    ? Number(tChar.bonus)
    : Math.floor((Number(tChar?.total ?? tChar?.value) || 0) / 10);
  const miningThr = _miningFatigueThreshold(actor, tb);
  if (fatVal < miningThr) {
    return {
      penalty: 0,
      immune: true,
      suppressed: true,
      reason: `Потом и кровью (Усталость ${fatVal} < T.b ${miningThr})`
    };
  }

  if (_resolveFrenzyState(actor)) {
    return {
      penalty: 0,
      immune: true,
      suppressed: true,
      reason: "Ярость (Frenzy): игнорирует штраф −10 от Усталости"
    };
  }

  // Бесконечный Крестовый Поход (Чудо Веры I Круга): игнорирует штрафы от первых 2 уровней Усталости
  // (не игнорирует неблокируемую усталость после «Духа Мученика»).
  if (!_readFlag(actor, NS, "martyrFatigueLock")) {
    let miracleIgnoreFat = 0;
    for (const ef of (actor?.effects || [])) {
      if (!ef || ef.disabled) continue;
      const fm = _readFlag(ef, NS, "faithMiracle");
      if (Number(fm?.ignoreFatigueLevels) > miracleIgnoreFat) {
        miracleIgnoreFat = Number(fm.ignoreFatigueLevels);
      }
    }
    if (miracleIgnoreFat > 0 && fatVal <= miracleIgnoreFat) {
      return {
        penalty: 0,
        immune: true,
        suppressed: true,
        reason: `Бесконечный Крестовый Поход (Усталость ${fatVal} ≤ ${miracleIgnoreFat})`
      };
    }
  }

  const ctFatigue = resolveCombatTraits(actor);
  if (ctFatigue.fatigueIgnoreLevels > 0 && fatVal <= ctFatigue.fatigueIgnoreLevels && !_readFlag(actor, NS, "martyrFatigueLock")) {
    return {
      penalty: 0,
      immune: true,
      suppressed: true,
      reason: `Отвратительная Стойкость (Усталость ${fatVal} ≤ ${ctFatigue.fatigueIgnoreLevels})`
    };
  }

  const hasStuff = _hasItemBySlugOrPattern(actor, {
    slug: "stuff-of-nightmares",
    pattern: /\bStuff of Nightmares\b|Существо из Кошмаров/i,
    types: ["trait", "ability"]
  });
  if (hasStuff) {
    return {
      penalty: 0,
      immune: true,
      suppressed: true,
      reason: "Stuff of Nightmares (иммунитет к Усталости)"
    };
  }

  const hasTireless = _hasItemBySlugOrPattern(actor, {
    slug: "tireless",
    pattern: /\bTireless\b|Неутомим/i,
    types: ["talent"]
  });
  if (hasTireless && PHYSICAL_FATIGUE_CHARS.has(k)) {
    return {
      penalty: 0,
      immune: true,
      suppressed: true,
      reason: "Tireless (физические тесты без штрафа Усталости)"
    };
  }

  const hasMentalFort = _hasItemBySlugOrPattern(actor, {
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
      return {
        penalty: 0,
        immune: true,
        suppressed: true,
        reason: `Mental Fortitude (Усталость ${fatVal} ≤ W.b ${wpBonus})`
      };
    }
  }

  const hasFeastOfFear = _hasItemBySlugOrPattern(actor, {
    slug: "feast-of-fear",
    pattern: /\bFeast of Fear\b|Пир Страха/i,
    types: ["talent"]
  });
  if (hasFeastOfFear) {
    const sceneNight = opts.nightFlag ?? globalThis.canvas?.scene?.getFlag?.(NS, "night");
    const terror = opts.nightTerror ?? (sceneNight ? Number(sceneNight.terror) : null);
    const shift = opts.nightShift ?? (sceneNight ? Number(sceneNight.shift) || 0 : 0);
    if (terror != null && Number.isFinite(Number(terror)) && Number(terror) >= 6 + Number(shift)) {
      return {
        penalty: 0,
        immune: true,
        suppressed: true,
        reason: "Feast of Fear (Ужас ночи снимает штраф Усталости)"
      };
    }
  }

  // Sanctus Vigour / Санктус Рвение: штраф Усталости снижается вдвое (−5 вместо −10).
  const hasSanctusVigour = actorItemsArray(actor).some(
    i => i?.type === "techPower" && i.system?.sustained && /Sanctus Vigour|Санктус Рвение/i.test(String(i.name || ""))
  );
  if (hasSanctusVigour) {
    return { penalty: -5, immune: false, suppressed: false, reason: "Усталость −5 (Санктус Рвение)" };
  }

  return { penalty: -10, immune: false, suppressed: false, reason: "Усталость −10" };
}
