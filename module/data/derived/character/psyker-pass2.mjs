// module/data/derived/character/psyker-pass2.mjs
// Stage 5: проход 2 поддерживаемых психосил на финальных бонусах характеристик
// + расчёт финальных psyker.sustain / currentRating (без повторного обхода items).

import { evaluatePsyEffects } from "../../../combat/psy-effects.mjs";

export function evaluatePsykerPass2(ctx) {
  const {
    actor, system, sustainedSelfPowers,
    psyBasePR, psySustainedCost, psyScaleCurPR, ancientMastery,
    baseFearRating, paFearRating, clawFear
  } = ctx;

  let psyArmourAll = 0;
  let psyInitMod = 0;
  let psySpeedMod = 0;
  let psyWoundsBonus = 0;
  let psyFearRating = 0;
  let psySizeMod = 0;
  let psyFlyerRating = 0;
  let psyExtraReactions = 0;
  let psyForceFieldRating = 0;
  let psyForceFieldLabel = "";
  const psySpecialTags = new Set();

  for (const pItem of sustainedSelfPowers) {
    const pevFinal = evaluatePsyEffects(pItem, {
      pr: Number(pItem.system?.manifestedEPR) || psyScaleCurPR || psyBasePR,
      basePR: psyBasePR,
      currentPR: psyScaleCurPR,
      deg: Number(pItem.system?.manifestedDoS) || 1,
      actor
    });
    if (pevFinal.armourAll) psyArmourAll += pevFinal.armourAll;
    if (pevFinal.initMod) psyInitMod += pevFinal.initMod;
    if (pevFinal.speedMod) psySpeedMod += pevFinal.speedMod;
    if (pevFinal.flyerRating > psyFlyerRating) psyFlyerRating = pevFinal.flyerRating;
    if (pevFinal.woundsBonus) psyWoundsBonus += pevFinal.woundsBonus;
    if (pevFinal.fearRating > psyFearRating) psyFearRating = pevFinal.fearRating;
    if (pevFinal.sizeMod) psySizeMod += pevFinal.sizeMod;
    if (pevFinal.extraReactions > 0) psyExtraReactions += pevFinal.extraReactions;
    if (pevFinal.forceFieldRating > psyForceFieldRating) {
      psyForceFieldRating = pevFinal.forceFieldRating;
      psyForceFieldLabel = pItem.name || "Пси-щит";
    }
    for (const tag of pevFinal.specialTags) psySpecialTags.add(tag);
  }

  if (psyArmourAll) ctx.traitArmourAll += psyArmourAll;
  if (psyInitMod) {
    ctx.traitInitMod += psyInitMod;
    system.talentInitMod = ctx.traitInitMod;
  }
  if (psySpeedMod) {
    ctx.traitSpeedMod += psySpeedMod;
    system.traitSpeedMod = ctx.traitSpeedMod;
  }
  if (psySizeMod) ctx.traitSizeMod += psySizeMod;
  if (psyFearRating > 0) {
    const combinedFear = Math.max(baseFearRating, psyFearRating);
    ctx.traitFearRating = paFearRating > 0 ? Math.min(4, combinedFear + paFearRating) : combinedFear;
    system.fearRating = clawFear > 0
      ? Math.max(ctx.traitFearRating, Math.min(2, ctx.traitFearRating + clawFear))
      : ctx.traitFearRating;
  }
  if (psyWoundsBonus) ctx.traitWoundsBonus += psyWoundsBonus;

  system.psyFlyerRating = psyFlyerRating;
  system.psyExtraReactions = psyExtraReactions;
  const psyFF = psyForceFieldRating > 0
    ? { rating: psyForceFieldRating, label: psyForceFieldLabel || "Пси-щит" }
    : null;
  system.psyForceField = psyFF;
  system.derived ??= {};
  system.derived.psyForceField = psyFF;
  system.psySpecialTags = [...psySpecialTags];

  // ── Финальный Пси-Рейтинг (использует psySustainedCost из Stage 1) ───────
  if (system.psyker) {
    system.psyker.sustain = psySustainedCost;
    const rawCurrentPR = psyBasePR - psySustainedCost;
    // Древнее Мастерство (Книга Аэльдари #2853): тPR может опускаться ниже 0 ценой 1 непоглощаемого E/ход.
    system.psyker.currentRating = ancientMastery ? rawCurrentPR : Math.max(0, rawCurrentPR);
    system.psyker.negativeSustain = ancientMastery && rawCurrentPR < 0;
    system.psyker.negativeSustainNote = system.psyker.negativeSustain
      ? "Древнее Мастерство (тPR < 0): 1 непоглощаемый E урон каждый ход до 0 Ран (затем принудительное развеивание)."
      : "";
  }

  ctx.psyFlyerRating = psyFlyerRating;
  ctx.psyExtraReactions = psyExtraReactions;
}
