import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
// module/data/derived/character/characteristics.mjs
// Stage 4: расчёт характеристик, интоксикация ДО капов armorMaxAg и 100
// (чтобы ограниченная бронёй Ловкость не штрафовалась дважды), явный сброс
// armorCapped, финальный bonus и обновление woundBonus/regen Гемункула.

import { IMPROVEMENT_BONUS } from "../../../constants/characteristics.mjs";
import { intoxEffects } from "../../../constants/intoxication.mjs";
import { vitalCharMods } from "../../../constants/vitals.mjs";
import {
  getCyberneticaCortex,
  hasHydraulicClaw,
  hasDominusSecutorOrArchmagosFrame
} from "../../../helpers/mechanicum.mjs";

export function computeCharacteristics(ctx) {
  const {
    actor, system, actorType, chars, drugCharMods,
    traitCharBonus, traitCharValueBonus,
    pathPassives, armorCharBonus, armorUnS, armorStripUnnaturalAg,
    frameState, traitSizeCategory = null, traitSizeMod = 0, traitSizeMin = null, armorSize = null
  } = ctx;

  // Кибернетическая Кора / Гидравлическая Клешня: −10 A при Размере ≤ 0 без Фрейма Доминуса/Секутора/Архимагоса.
  // Применяется в Stage 4 (ДО armorMaxAg, расчёта ag.bonus с Unnatural A, навыков, движения и инициативы).
  let mechAgPen = 0;
  if (actorType === "character" && actor) {
    const baseFieldSize = Number(system.size) || 0;
    let baseSize = baseFieldSize;
    if (traitSizeCategory !== null) {
      if (baseFieldSize === 0) baseSize = traitSizeCategory;
      else if ((baseFieldSize > 0 && traitSizeCategory > 0) || (baseFieldSize < 0 && traitSizeCategory < 0)) {
        baseSize = baseFieldSize > 0 ? Math.max(baseFieldSize, traitSizeCategory) : Math.min(baseFieldSize, traitSizeCategory);
      } else baseSize = baseFieldSize + traitSizeCategory;
    }
    const effSize = Math.max(baseSize + traitSizeMod, armorSize ?? -99, traitSizeMin ?? -99) + (frameState?.sizeNonSpdMod || 0);
    if (effSize <= 0 && !hasDominusSecutorOrArchmagosFrame(actor)) {
      if (getCyberneticaCortex(actor)) mechAgPen -= 10;
      if (hasHydraulicClaw(actor)) mechAgPen -= 10;
    }
  }

  const charDamage = system.charDamage || {};
  const vitalMods = actorType === "character" ? vitalCharMods(system.vitals) : {};
  const rawTotals = {};

  for (const [key, char] of Object.entries(chars)) {
    const impBonus = IMPROVEMENT_BONUS[char.improvement] || 0;
    const drugMod  = drugCharMods[key] || 0;
    const armorMod = armorCharBonus[key] || 0;
    const valueMod = (traitCharValueBonus[key] || 0) + (key === "ag" ? mechAgPen : 0);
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
    const impBonus = IMPROVEMENT_BONUS[char.improvement] || 0;
    const drugMod  = drugCharMods[key] || 0;
    const armorMod = armorCharBonus[key] || 0;
    const valueMod = (traitCharValueBonus[key] || 0) + (key === "ag" ? mechAgPen : 0);
    const dmgMod   = charDamage[key] || 0;
    const vitalMod = vitalMods[key] || 0;
    const traitMod = (key === "s" && armorUnS > 0)
      ? Math.max(traitCharBonus.s || 0, armorUnS)
      : (traitCharBonus[key] || 0);
    const pathMod = pathPassives.charBonus[key] || 0;
    let total = (rawTotals[key] || 0) + intoxCharMod + aet(actor,key) + (key==="inf"?0:aet(actor,"all"))
      + (["int","per","wp","fel"].includes(key)?aet(actor,"mental"):0)
      + (["ws","bs"].includes(key)?aet(actor,"attack"):0);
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
    const rawUnBonus = (char.supernatural || 0) + traitMod + pathMod;
    char.bonus = Math.floor(char.total / 10) + (stripUnAg ? 0 : rawUnBonus);

    // Детальная расшифровка источников и штрафов для наглядного тултипа на карточке характеристики
    const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
    const bd = [`База ${char.base || 0}`];
    if (char.advance) bd.push(`прокачка ${sgn(char.advance)}`);
    if (impBonus) bd.push(`улучш. ${sgn(impBonus)}`);
    if (armorMod) bd.push(`броня ${sgn(armorMod)}`);
    if (valueMod) bd.push(`черты/импланты ${sgn(valueMod)}`);
    if (drugMod) bd.push(`препараты ${sgn(drugMod)}`);
    if (dmgMod) bd.push(`урон х-ке −${dmgMod}`);
    if (vitalMod) bd.push(`голод/жажда −${vitalMod}`);
    if (intoxCharMod) bd.push(`интоксикация ${sgn(intoxCharMod)}`);
    if (char.armorCapped != null) bd.push(`кап брони (Max Ag ${system.armorMaxAg}, без капа ${char.armorCapped})`);
    if (stripUnAg && rawUnBonus > 0) bd.push(`броня снимает Сверхъест. Ag (+${rawUnBonus})`);
    char.modBreakdown = bd.join(" · ");
    char.hasModPenalty = Boolean(
      dmgMod > 0 || vitalMod > 0 || intoxCharMod < 0 || drugMod < 0
      || armorMod < 0 || valueMod < 0 || char.armorCapped != null || (stripUnAg && rawUnBonus > 0)
    );
    char.hasModBonus = Boolean(
      !char.hasModPenalty && (armorMod > 0 || valueMod > 0 || drugMod > 0)
    );
  }

  // Гемункул: бонус к Ранам, Регенерации, Очкам Расчёта и Затвердевшей Коже от финальных Int/Unnatural I.
  if (system.haemActive) {
    const totalUnI = Math.max(0, (chars.int?.supernatural || 0) + (traitCharBonus.int || 0) + (pathPassives.charBonus.int || 0));
    system.haemActive.totalUnnaturalI = totalUnI;
    if (system.haemActive.stage >= 1) {
      const ib = Math.max(0, chars.int?.bonus || 0);
      system.haemActive.woundBonus     = ib;
      system.haemActive.regen          = Math.ceil(ib / 2);
      system.haemActive.hardenedSkinAP = Math.min(12, totalUnI + 2);
    }
    if (system.haemActive.stage >= 2) {
      system.haemActive.calcPointsMax  = totalUnI;
    }
  }
}
