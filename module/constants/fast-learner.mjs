// module/constants/fast-learner.mjs
// Чистый расчёт бонуса опыта от трейта «Fast Learner (X) / Ловит на Лету (X)» (DoomBC Core, стр. 8–12).
// Действует на стартовый опыт и опыт за сессии/тренировки; поддерживает и отрицательные значения (напр. Fast Learner (−25)).

import { computeSpliceSummary } from "./splice-adaptations.mjs";

const FL_NAME_RE = /\bFast\s+Learner\b|Ловит\s+на\s+Лету/i;

/**
 * Извлекает целочисленный процент (±X) из одного описания/документа трейта Fast Learner.
 * Возвращает `0`, если трейт не является Fast Learner.
 */
export function parseFastLearnerTraitPct(trait) {
  if (!trait || typeof trait !== "object") return 0;
  const name = String(trait.name || "");
  if (!FL_NAME_RE.test(name)) return 0;

  const rawRating = trait.system?.rating ?? trait.rating;
  if (rawRating != null && rawRating !== "" && Number.isFinite(Number(rawRating)) && Number(rawRating) !== 0) {
    return Math.trunc(Number(rawRating));
  }

  const nm = name.match(/\(\s*([+−–-]?\s*\d+)\s*%?\s*\)/);
  if (nm) {
    const val = Number(nm[1].replace(/[−–]/g, "-").replace(/\s+/g, ""));
    if (Number.isFinite(val)) return Math.trunc(val);
  }

  const benefit = String(trait.system?.benefit ?? trait.benefit ?? "");
  const bm = benefit.match(/([+−–-]?\s*\d+)\s*%/);
  if (bm) {
    const val = Number(bm[1].replace(/[−–]/g, "-").replace(/\s+/g, ""));
    if (Number.isFinite(val)) return Math.trunc(val);
  }

  return 0;
}

/** Суммарный процент Fast Learner по списку трейтов (или embedded items актора). */
export function fastLearnerPctFromTraits(traits) {
  if (!traits) return 0;
  let total = 0;
  for (const t of traits) {
    if (!t) continue;
    if (t.type && t.type !== "trait") continue;
    total += parseFastLearnerTraitPct(t);
  }
  return total;
}

/** Суммарный процент Fast Learner на существующем актёре. */
export function fastLearnerPctFromActor(actor) {
  if (!actor) return 0;
  const items = actor.items ? [...actor.items] : [];
  return fastLearnerPctFromTraits(items);
}

/**
 * Процент Fast Learner при создании персонажа в Мастере (до записи трейтов на актёра).
 * Учитывает расу, субрасу (`removesTraits`), прошлое и обмен адаптаций Гено-Сплайса (15→10→5→0).
 */
export function fastLearnerPctFromCreation({ raceKey = "", race = null, past = null, sub = null, spliceAdaptations = null } = {}) {
  const removes = (Array.isArray(sub?.removesTraits) ? sub.removesTraits : [])
    .map(r => String(r || "").trim().toLowerCase())
    .filter(Boolean);
  const keep = (t) => {
    if (!removes.length) return true;
    const nm = String(t?.name || "").trim().toLowerCase();
    return !removes.some(rm => nm.startsWith(rm));
  };

  let pct = 0;
  if (raceKey === "splice") {
    const sum = computeSpliceSummary(spliceAdaptations?.base, spliceAdaptations?.extras);
    pct += Number(sum?.fastLearnerRating) || 0;
  } else {
    pct += fastLearnerPctFromTraits((race?.traits || []).filter(keep));
  }
  if (past?.traits?.length) pct += fastLearnerPctFromTraits(past.traits);
  if (sub?.traits?.length) pct += fastLearnerPctFromTraits(sub.traits);
  return pct;
}

/**
 * Применяет процент Fast Learner к положительному начислению опыта (стартовому или за сессию).
 * Отрицательные списания (штрафы/откаты) не масштабируются.
 */
export function applyFastLearnerXp(baseXp, pct = 0) {
  const base = Math.trunc(Number(baseXp) || 0);
  const rate = Math.trunc(Number(pct) || 0);
  if (base <= 0 || rate === 0) {
    return { base, pct: rate, bonus: 0, total: base };
  }
  const rawBonus = Math.round((base * rate) / 100);
  const total = Math.max(0, base + rawBonus);
  return { base, pct: rate, bonus: total - base, total };
}
