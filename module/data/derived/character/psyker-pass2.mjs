import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
// module/data/derived/character/psyker-pass2.mjs
// Stage 5: проход 2 поддерживаемых психосил и техночудес на финальных бонусах характеристик
// + расчёт финальных psyker.sustain / currentRating (без повторного обхода items).

import { evaluatePsyEffects } from "../../../combat/psy-effects.mjs";
import { evaluateTechEffects } from "../../../combat/tech-effects.mjs";

export function evaluatePsykerPass2(ctx) {
  const {
    actor, system, sustainedSelfPowers,
    sustainedTechPowers = [],
    sustainedPsyPreEvals = null,
    sustainedTechPreEvals = null,
    preCharBonuses = null,
    preCharTotals = null,
    traitSizeMod = 0,
    traitSizeCategory = null,
    psyBasePR, psySustainedCost, psyScaleCurPR, ancientMastery,
    baseFearRating, paFearRating
  } = ctx;

  // Если финальные бонусы характеристик и размер не изменились после прохода 1, повторный полный evaluatePsyEffects не нужен.
  let bonusesUnchanged = Boolean(preCharBonuses && system?.characteristics && traitSizeMod === 0 && !traitSizeCategory);
  if (bonusesUnchanged) {
    for (const [ck, prevB] of Object.entries(preCharBonuses)) {
      if ((Number(system.characteristics?.[ck]?.bonus) || 0) !== (Number(prevB) || 0)) {
        bonusesUnchanged = false;
        break;
      }
    }
  }
  // Для техночудес формулы могут читать сырые характеристики (allowRawChars: true), поэтому сверяем ещё и totals.
  let techUnchanged = Boolean(bonusesUnchanged && preCharTotals);
  if (techUnchanged) {
    for (const [ck, prevT] of Object.entries(preCharTotals)) {
      if ((Number(system.characteristics?.[ck]?.total) || 0) !== (Number(prevT) || 0)) {
        techUnchanged = false;
        break;
      }
    }
  }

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
  let psyForceFieldNature = "warp";
  let psyForceFieldType = "dome";
  let psyForceFieldOverload = 0;
  let psyForceFieldSourceId = "";
  const psySpecialTags = new Set();

  for (const pItem of sustainedSelfPowers) {
    const pevFinal = (bonusesUnchanged && sustainedPsyPreEvals?.get(pItem)) || evaluatePsyEffects(pItem, {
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
    const isPsyShieldOverloaded = Boolean(pItem.flags?.["warhammer-dbc"]?.shieldOverloaded);
    if (!isPsyShieldOverloaded && pevFinal.forceFieldRating > psyForceFieldRating) {
      psyForceFieldRating = pevFinal.forceFieldRating;
      psyForceFieldLabel = pItem.name || "Пси-щит";
      psyForceFieldNature = pevFinal.shieldNature || "warp";
      psyForceFieldType = pevFinal.shieldType || "dome";
      psyForceFieldOverload = Math.max(0, Number(pevFinal.overloadThreshold) || 0);
      psyForceFieldSourceId = pItem.id || pItem._id || "";
    }
    for (const tag of pevFinal.specialTags) psySpecialTags.add(tag);
  }

  let techArmourAll = 0;
  let techInitMod = 0;
  let techSpeedMod = 0;
  let techWoundsBonus = 0;
  let techFearRating = 0;
  let techSizeMod = 0;
  let techFlyerRating = 0;
  let techExtraReactions = 0;
  let techForceFieldRating = 0;
  let techForceFieldLabel = "";
  let techForceFieldNature = "technological";
  let techForceFieldType = "dome";
  let techForceFieldOverload = 0;
  let techForceFieldSourceId = "";
  const techSpecialTags = new Set();

  for (const tItem of sustainedTechPowers) {
    const tevFinal = (techUnchanged && sustainedTechPreEvals?.get(tItem)) || evaluateTechEffects(tItem, {
      actor,
      x: Number(tItem.system?.activatedX) || Number(tItem.system?.rating) || 1,
      deg: Number(tItem.system?.activatedDoS) || 1,
      ironIbDelta: Number(tItem.system?.activatedIbDelta) || 0
    });
    if (tevFinal.armourAll) techArmourAll += tevFinal.armourAll;
    if (tevFinal.initMod) techInitMod += tevFinal.initMod;
    if (tevFinal.speedMod) techSpeedMod += tevFinal.speedMod;
    if (tevFinal.flyerRating > techFlyerRating) techFlyerRating = tevFinal.flyerRating;
    if (tevFinal.woundsBonus) techWoundsBonus += tevFinal.woundsBonus;
    if (tevFinal.fearRating > techFearRating) techFearRating = tevFinal.fearRating;
    if (tevFinal.sizeMod) techSizeMod += tevFinal.sizeMod;
    if (tevFinal.extraReactions > 0) techExtraReactions += tevFinal.extraReactions;
    const isShieldOverloaded = Boolean(tItem.flags?.["warhammer-dbc"]?.shieldOverloaded);
    if (!isShieldOverloaded && tevFinal.forceFieldRating > techForceFieldRating) {
      techForceFieldRating = tevFinal.forceFieldRating;
      techForceFieldLabel = tItem.name || "Техно-щит";
      techForceFieldNature = tevFinal.shieldNature || "technological";
      techForceFieldType = tevFinal.shieldType || "dome";
      techForceFieldOverload = Math.max(0, Number(tevFinal.overloadThreshold) || 0);
      techForceFieldSourceId = tItem.id || tItem._id || "";
    }
    for (const tag of (tevFinal.specialTags || [])) techSpecialTags.add(tag);
  }

  const totalArmourAll = psyArmourAll + techArmourAll;
  const totalInitMod = psyInitMod + techInitMod;
  const totalSpeedMod = psySpeedMod + techSpeedMod;
  const totalSizeMod = psySizeMod + techSizeMod;
  const totalFearRating = Math.max(psyFearRating, techFearRating);
  const totalWoundsBonus = psyWoundsBonus + techWoundsBonus;

  if (totalArmourAll) ctx.traitArmourAll += totalArmourAll;
  if (totalInitMod) {
    ctx.traitInitMod += totalInitMod;
    system.talentInitMod = ctx.traitInitMod;
  }
  if (totalSpeedMod) {
    ctx.traitSpeedMod += totalSpeedMod;
    system.traitSpeedMod = ctx.traitSpeedMod;
  }
  if (totalSizeMod) ctx.traitSizeMod += totalSizeMod;
  if (totalFearRating > 0) {
    const combinedFear = Math.max(baseFearRating, totalFearRating);
    ctx.traitFearRating = paFearRating > 0 ? Math.min(4, combinedFear + paFearRating) : combinedFear;
    system.fearRating = ctx.applyClawFear(ctx.traitFearRating);
  }
  if (totalWoundsBonus) ctx.traitWoundsBonus += totalWoundsBonus;

  system.psyFlyerRating = psyFlyerRating;
  system.psyExtraReactions = psyExtraReactions;
  const psyFF = psyForceFieldRating > 0
    ? {
        rating: psyForceFieldRating,
        label: psyForceFieldLabel || "Пси-щит",
        nature: psyForceFieldNature || "warp",
        shieldType: psyForceFieldType || "dome",
        overloadThreshold: psyForceFieldOverload || 0,
        sourceId: psyForceFieldSourceId || ""
      }
    : null;
  system.psyForceField = psyFF;
  system.derived ??= {};
  system.derived.psyForceField = psyFF;
  system.psySpecialTags = [...psySpecialTags];

  system.techFlyerRating = techFlyerRating;
  system.techExtraReactions = techExtraReactions;
  const timeField = aet(actor,"shield");
  if (timeField>techForceFieldRating) {
    techForceFieldRating=timeField;
    techForceFieldLabel="Хронометрический щит";
    techForceFieldNature="technological";
    techForceFieldType="dome";
    techForceFieldOverload=0;
    techForceFieldSourceId="";
  }
  const techFF = techForceFieldRating > 0
    ? {
        rating: techForceFieldRating,
        label: techForceFieldLabel || "Техно-щит",
        nature: techForceFieldNature || "technological",
        shieldType: techForceFieldType || "dome",
        overloadThreshold: techForceFieldOverload || 0,
        sourceId: techForceFieldSourceId || ""
      }
    : null;
  system.techForceField = techFF;
  system.derived.techForceField = techFF;
  system.techSpecialTags = [...techSpecialTags];

  // ── Финальный Пси-Рейтинг (использует psySustainedCost из Stage 1) ───────
  if (system.psyker) {
    system.psyker.sustain = psySustainedCost;
    const rawCurrentPR = psyBasePR - psySustainedCost;
    // Древнее Мастерство (Книга Аэльдари #2853): тPR может опускаться ниже 0 ценой 1 непоглощаемого E/ход.
    system.psyker.ancientMastery = Boolean(ancientMastery);
    system.psyker.currentRating = ancientMastery ? rawCurrentPR : Math.max(0, rawCurrentPR);
    system.psyker.negativeSustain = ancientMastery && rawCurrentPR < 0;
    system.psyker.negativeSustainNote = system.psyker.negativeSustain
      ? "Древнее Мастерство (тPR < 0): 1 непоглощаемый E урон каждый ход до 0 Ран (затем принудительное развеивание)."
      : "";
  }

  ctx.psyFlyerRating = psyFlyerRating;
  ctx.psyExtraReactions = psyExtraReactions;
  ctx.techFlyerRating = techFlyerRating;
  ctx.techExtraReactions = techExtraReactions;
}
