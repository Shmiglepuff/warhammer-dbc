// module/constants/haemonculus-stages.mjs
// Лёгкие машинные ступени и предикат Гемункула (без 29 КБ текстовых описаний haemonculus.mjs).

import { hasElite } from "../helpers/elites.mjs";
import { itemHasMech } from "./mech-slugs.mjs";

export const HAEM_STAGE_GRANTS = Object.freeze([
  { stage: 0, grants: { unnaturalI: 2, fear: 0, wounds: 0, regen: 0 } },
  { stage: 1, grants: { unnaturalI: 2, fear: 1, wounds: "I.b", regen: "½ I.b" } },
  { stage: 2, grants: { unnaturalI: 2, fear: 0, wounds: 0, regen: 0 } },
  { stage: 3, grants: { unnaturalI: 3, fear: 1, wounds: 0, regen: 0 } },
  { stage: 4, grants: { unnaturalI: 3, fear: 0, wounds: 0, regen: 0 } },
  { stage: 5, grants: { unnaturalI: 3, fear: 1, wounds: 0, regen: 0 } }
]);

/** Гемункул ли персонаж — по Элитному архетипу в шапке листа. */
export function isHaemonculus(actor) {
  return hasElite(actor, /гемункул|haemoncul/i);
}

/**
 * Рассчитывает базовый AP брони «Затвердевшая Кожа / Gnarlskin» для всех локаций тела:
 *  - Базовое правило («Книга Аэльдари: Ответвления», Броня): AP = T.b носителя (макс. 8).
 *  - Элитный архетип «Гемункул» (Стадия 1+, «Идеал Плоти»): меняет AP на Unnatural I + 2 (макс. 12).
 * Возвращает null для любой другой брони.
 */
export function resolveHardenedSkinAP(actor, item, opts = {}) {
  if (!item || !itemHasMech(item, "hardened-skin")) return null;
  const sys = actor?.system || {};
  const haem = opts.haemActive ?? sys.haemActive ?? null;
  const isHaem = Boolean(haem) || (actor ? isHaemonculus(actor) : false);
  const stage = isHaem
    ? Math.max(0, Math.min(5, Number(haem?.stage ?? sys.haemonculus?.stage) || 0))
    : 0;

  if (isHaem && stage >= 1) {
    let totalUnI = Number(opts.totalUnnaturalI);
    if (!Number.isFinite(totalUnI)) {
      if (Number.isFinite(Number(haem?.totalUnnaturalI))) {
        totalUnI = Number(haem.totalUnnaturalI);
      } else {
        let stageUnI = 0;
        for (const st of HAEM_STAGE_GRANTS) {
          if (st.stage > stage) break;
          stageUnI += st.grants.unnaturalI || 0;
        }
        const rawUnI = Number(haem?.unnaturalI);
        const baseUnI = Number.isFinite(rawUnI) ? rawUnI : stageUnI;
        totalUnI = baseUnI + (Number(sys.characteristics?.int?.supernatural) || 0);
      }
    }
    totalUnI = Math.max(0, Math.floor(totalUnI));
    const baseAP = Math.max(0, Math.min(12, totalUnI + 2));
    return {
      mode: "haemonculus",
      stage,
      unnaturalI: totalUnI,
      baseAP,
      cap: 12,
      formula: `Un.I (${totalUnI}) + 2`,
      label: `Гемункул (Ст. ${stage}): Unnatural I (${totalUnI}) + 2 = ${baseAP} AP (макс. 12)`
    };
  }

  const rawTb = opts.tb !== undefined ? Number(opts.tb) : Number(sys.characteristics?.t?.bonus);
  const tb = Number.isFinite(rawTb) ? Math.max(0, Math.floor(rawTb)) : 0;
  const baseAP = Math.max(0, Math.min(8, tb));
  return {
    mode: "toughness",
    stage,
    tb,
    baseAP,
    cap: 8,
    formula: `T.b (${tb})`,
    label: `Затвердевшая кожа: T.b (${tb}) = ${baseAP} AP (макс. 8)`
  };
}
