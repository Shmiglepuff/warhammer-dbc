// module/helpers/apothecarion/surgery.mjs
// Операционный стол Корабельного Апотекариона: Рубикон Примарис и извлечение прогеноида.

import { evalTest } from "../test.mjs";

/**
 * Расчёт операции «Рубикон Примарис» (3 комбинированных теста Medicae−50 + FL(AI)−20).
 */
export function evaluateRubiconOperation(steps = []) {
  if (!Array.isArray(steps) || steps.length !== 3) {
    return { ok: false, error: "Нужно ровно 3 этапа Рубикона Примарис." };
  }
  const results = steps.map((s, idx) => {
    const med = evalTest(s.medRoll, s.medThreshold, { unnatural: s.medUnnatural || 0 });
    const fl  = evalTest(s.flRoll,  s.flThreshold,  { unnatural: s.flUnnatural  || 0 });
    const pass = med.success && fl.success;
    const crit = med.critSuccess && fl.critSuccess;
    return { stage: idx + 1, med, fl, pass, crit };
  });
  const allPass = results.every(r => r.pass);
  const allCrit = results.every(r => r.crit);
  const outcome = !allPass ? "dead" : (allCrit ? "primarisClean" : "primarisNeedsMiracle");
  return { ok: true, results, allPass, allCrit, outcome };
}

/**
 * Извлечение прогеноида с пациента на столе (стр. 485).
 */
export function evaluateProgenoidExtraction({
  mode = "postmortem",
  daysDead = 0,
  rollVal,
  baseMed = 40,
  facilityMed = 0,
  toolBonus = 0,
  reductorBonus = 0,
  extraMod = 0,
  unnatural = 0
} = {}) {
  const modeMod = mode === "neck" ? -30
    : mode === "chest" ? -50
    : -(Math.max(0, Math.floor(Number(daysDead) || 0)) * 10);
  const threshold = baseMed + facilityMed + toolBonus + reductorBonus + modeMod + extraMod;
  const test = evalTest(rollVal, threshold, { unnatural });
  const dmgFormula = !test.success && (mode === "neck" || mode === "chest") ? `${test.deg}d10 в T` : "";
  const chestDestabilize = mode === "chest";
  return { mode, modeMod, threshold, test, dmgFormula, chestDestabilize };
}
