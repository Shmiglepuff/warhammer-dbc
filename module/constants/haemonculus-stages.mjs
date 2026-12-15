// module/constants/haemonculus-stages.mjs
// Лёгкие машинные ступени и предикат Гемункула (без 29 КБ текстовых описаний haemonculus.mjs).

import { hasElite } from "../helpers/elites.mjs";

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
  return hasElite(actor, /гемункул/i);
}
