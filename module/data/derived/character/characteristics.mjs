// module/data/derived/character/characteristics.mjs
// Stage 4: расчёт характеристик, интоксикация ДО капов armorMaxAg и 100
// (чтобы ограниченная бронёй Ловкость не штрафовалась дважды), явный сброс
// armorCapped, финальный bonus и обновление woundBonus/regen Гемункула.

import { IMPROVEMENT_BONUS } from "../../../constants/characteristics.mjs";
import { intoxEffects } from "../../../constants/intoxication.mjs";
import { vitalCharMods } from "../../../constants/vitals.mjs";

export function computeCharacteristics(ctx) {
  const {
    system, actorType, chars, drugCharMods,
    traitCharBonus, traitCharValueBonus,
    pathPassives, armorCharBonus, armorUnS, armorStripUnnaturalAg
  } = ctx;

  const charDamage = system.charDamage || {};
  const vitalMods = actorType === "character" ? vitalCharMods(system.vitals) : {};
  const rawTotals = {};

  for (const [key, char] of Object.entries(chars)) {
    const impBonus = IMPROVEMENT_BONUS[char.improvement] || 0;
    const drugMod  = drugCharMods[key] || 0;
    const armorMod = armorCharBonus[key] || 0;
    const valueMod = traitCharValueBonus[key] || 0;
    const dmgMod   = charDamage[key] || 0;
    const vitalMod = vitalMods[key] || 0;
    char.drugMod    = drugMod;
    char.charDamage = dmgMod;
    char.vitalMod   = vitalMod;
    rawTotals[key]  = (char.base || 0) + (char.advance || 0) + impBonus + drugMod + armorMod + valueMod - dmgMod - vitalMod;
  }

  // ── Интоксикация (вычисляется от до-интоксикационного T.b, применяется ДО капов) ─
  let intoxCharMod = 0;
  if (actorType === "character") {
    const tChar = chars.t;
    const tClamped = Math.max(0, Math.min(100, rawTotals.t ?? 0));
    const preTb = tChar
      ? Math.floor(tClamped / 10) + ((tChar.supernatural || 0) + (traitCharBonus.t || 0) + (pathPassives.charBonus.t || 0))
      : 0;
    system.intoxication = intoxEffects(system.toxicity, preTb);
    intoxCharMod = system.intoxication.fx.charMod || 0;
  } else {
    system.intoxication = null;
  }

  for (const [key, char] of Object.entries(chars)) {
    const traitMod = (key === "s" && armorUnS > 0)
      ? Math.max(traitCharBonus.s || 0, armorUnS)
      : (traitCharBonus[key] || 0);
    const pathMod = pathPassives.charBonus[key] || 0;
    let total = (rawTotals[key] || 0) + intoxCharMod;
    char.uncapped = total;
    if (total < 0) total = 0;
    if (key !== "inf" && total > 100) total = 100;
    if (key === "ag" && system.armorMaxAg != null && total > system.armorMaxAg) {
      char.armorCapped = total;
      total = system.armorMaxAg;
    } else if ("armorCapped" in char) {
      delete char.armorCapped;
    }
    char.total = total;
    const stripUnAg = key === "ag" && armorStripUnnaturalAg;
    char.bonus = Math.floor(char.total / 10) + (stripUnAg ? 0 : ((char.supernatural || 0) + traitMod + pathMod));
  }

  // Гемункул: бонус к Ранам и Регенерации от финального I.b (учитывая интоксикацию).
  if (system.haemActive?.stage >= 1) {
    const ib = Math.max(0, chars.int?.bonus || 0);
    system.haemActive.woundBonus = ib;
    system.haemActive.regen      = Math.ceil(ib / 2);
  }
}
