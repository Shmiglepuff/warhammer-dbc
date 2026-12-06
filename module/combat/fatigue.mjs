// module/combat/fatigue.mjs
// Чистый хелпер начисления Усталости без циклических зависимостей (разделено из turn-effects.mjs).

/** +N Усталости с потерей сознания на пороге fatigue.max (T.b + W.b, с Mental Fortitude = T.b + 2×W.b; стр. 43). */
export async function addFatigue(actor, amount = 1) {
  const s   = actor.system;
  const thr = Number(s.fatigue?.max) || ((s.characteristics?.t?.bonus ?? 0) + (s.characteristics?.wp?.bonus ?? 0));
  const val = (s.fatigue?.value ?? 0) + amount;
  const upd = { "system.fatigue.value": val };
  let ko = false;
  if (thr > 0 && val >= thr) { upd["system.conditions.unconscious"] = true; ko = true; }
  await actor.update(upd);
  return { val, thr, ko };
}
