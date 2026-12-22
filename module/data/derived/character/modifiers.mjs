import { xenosNaturalArmor } from "../../../elite/xenos-passives.mjs";
import { chaosNaturalArmor } from "../../../elite/chaos-passives.mjs";
// module/data/derived/character/modifiers.mjs
// Stage 2: эффекты от черт, установленных имплантов/кибернетики, талантов,
// активных техносил/модов брони/снаряжения, проход 1 поддерживаемых психосил,
// расширенные болезни, хоумрул Астартес, одержимость, гемункул (до Int),
// поля клонирования/голо, физиология и проворность, разрешение Natural Armour vs Machine.

import { IMPROVEMENT_BONUS } from "../../../constants/characteristics.mjs";
import { HAEM_STAGE_GRANTS, isHaemonculus } from "../../../constants/haemonculus-stages.mjs";
import { isActiveGearOrTool, armorAcceptsPowerSystems } from "../../../combat/armor-mods.mjs";
import { cloneFieldTier } from "../../../constants/drukhari-clone-field.mjs";
import { classifyImplant } from "../../../constants/body-map.mjs";
import {
  effectiveImplantQuality,
  implantMech,
  ironModForQuality,
  isImplantToggleActive,
  resolveActorFrameState,
  resolveImplantEffects
} from "../../../constants/implant-mechanics.mjs";
import { manifestProfile } from "../../../constants/possession.mjs";
import { physiology, effectiveNimble } from "../../../helpers/physiology.mjs";
import { getAstartesHouseruleMods, isExpandedDiseasesEnabled } from "../../../helpers/houserules.mjs";
import { isHelmetModSuppressed } from "../../../constants/power-armour-history.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { evaluatePsyEffects } from "../../../combat/psy-effects.mjs";
import { evaluateTechEffects } from "../../../combat/tech-effects.mjs";
import { isItemWorn } from "../../../helpers/utils.mjs";
import { isAeldariBranch } from "../../../constants/aeldari-branches.mjs";
import { _getFlag, _findItem, _hasChaosPatron } from "./predicates.mjs";

export function collectCharacterModifiers(ctx) {
  const {
    actor, system, actorType, items, itemsById, buckets, chars,
    drugCharMods, psyBasePR, psyScaleCurPR, preCharBonuses
  } = ctx;

  const traitCharBonus = {};
  const traitUnnaturalFloor = {};
  const traitCharValueBonus = {};
  let traitArmourAll = 0;
  let natArmourAP = 0;
  let machineAP = 0;
  const natArmourLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const traitArmorLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const traitTbLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const frameState = resolveActorFrameState(buckets.installedImplants);
  let bionicArmAutoSide = "right";
  let bionicLegAutoSide = "right";
  let fleshArmAutoSide = "right";
  let fleshLegAutoSide = "right";
  let traitFearRating = 0;
  let traitSizeMod = 0;
  let traitSizeCategory = null;
  let traitSizeMin = null;
  let traitInitMod = 0;
  let daemonicTb = 0;
  let traitSpeedMod = 0;
  let traitWoundsBonus = 0;
  if (ctx.elite?.has("contracts")) traitCharValueBonus.inf = 3;
  if (ctx.elite?.has("chains")) traitCharBonus.wp = 2;
  for (const body of ["fleshmetal", "giant"]) {
    if (ctx.elite?.has(body)) traitWoundsBonus += 10;
  }
  let hasFortitudeOmen = false;
  let implantEnergyMax = 0;
  let implantCogRegenBonus = 0;
  let implantCompBonus = 0;
  const techFocusInstalled = [];
  let implantRegen = 0;
  let implantRegenMod = 0;
  let implantTbMult = 1;
  let implantProtectiveTb = false;
  let implantHalfTbAp = false;
  const implantSuperAP = { head: 0, body: 0, arms: 0, legs: 0 };
  const implantVsType = { energy: 0, impact: 0, rending: 0, blast: 0 };
  const implantVsSub = { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0 };
  let implantImmuneFl = false;
  let implantHalfFlPostSoak = false;
  let implantImmuneBleeding = false;
  let implantImmuneBurnPanic = false;
  let implantAutoClearStun = false;
  let implantBlocksPsy = false;
  let implantPariah = false;
  let implantPsyResistBonus = 0;
  let implantGrantsPsychicHood = false;
  let implantHaywireReduce = 0;
  let implantArmorAgReduce = 0;
  let implantArmorMaxAgBonus = 0;
  let implantPainLimitTb = false;
  let implantRearApBonus = 0;
  let implantRearTbBonus = 0;
  let implantCritHeadMod = 0;
  let implantCritBodyMod = 0;
  let implantCritLimbsMod = 0;
  let implantCritIxMod = 0;
  let implantCritRMod = 0;
  let implantIgnoreHeadCrit = false;
  let implantIgnoreHeadCritMax = 0;
  let implantHollowBonesCritMod = 0;
  let implantHollowBonesCritReduce = 0;
  let implantOssifiedUnarmoredUnnatT = false;
  const implantWraithboneLimbs = { leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  let itemFlyerRating = 0;
  let itemFlyerAgMult = 0;
  let itemReactionsMod = 0;
  let extraRuneSlots = 0;
  let sleepInArmor = false;
  let armorPhaseActive = false;
  let appliedTormentStacks = false;
  const sustainedSelfPowers = [];
  const sustainedTechPowers = [];
  const sustainedPsyPreEvals = new Map();
  const sustainedTechPreEvals = new Map();
  let preCharTotals = null;
  const corValNow = Number(system.corruption?.value) || 0;
  const saintSuppressed = corValNow > 0 || !!_getFlag(actor, "warhammer-dbc", "saintSuppressed");
  const omenSuppressed  = corValNow > 20 || !!_getFlag(actor, "warhammer-dbc", "omenFrozen");

  let _psyPreActorView = null;
  let _techPreActorView = null;
  for (const item of items) {
    const t = item.type;
    const isActivePower =
      (t === "psychicPower" && item.system?.isSustained) ||
      (t === "techPower" && (item.system?.sustained || item.system?.miracleType === "passive"));
    const modHostArmor = (t === "armorMod" && item.system?.installedOn)
      ? _findItem(actor?.items, items, item.system.installedOn, itemsById)
      : null;
    const isActiveArmorMod = Boolean(
      modHostArmor &&
      (!modHostArmor.type || modHostArmor.type === "armor") &&
      modHostArmor.system?.equipped &&
      !(item.system?.category === "powerSystem" && !armorAcceptsPowerSystems(modHostArmor)) &&
      !(item.system?.activatable && !item.system?.active) &&
      !isHelmetModSuppressed(modHostArmor, item)
    );
    const isImplantType = t === "implant" || t === "cybernetic";
    const isActiveGearTool = (t === "gear" || t === "tool") && isActiveGearOrTool(item);
    if (t !== "trait" && !isImplantType && t !== "talent" && !isActivePower && !isActiveArmorMod && !isActiveGearTool) continue;
    if (_getFlag(item, "warhammer-dbc", "saintNature") && saintSuppressed) continue;
    const omenKey = _getFlag(item, "warhammer-dbc", "loyalOmen");
    if (omenKey && omenSuppressed) continue;
    if (omenKey === "fortitude") hasFortitudeOmen = true;
    if (isImplantType && !_getFlag(item, "warhammer-dbc", "installed")) continue;

    if (isImplantType) {
      const impFx = resolveImplantEffects(item, { qualityBoost: frameState.qualityBoost, frameState });

      // Бионическая конечность: +2 AP к этой руке/ноге (при отсутствии явного bodySide — чередуем прав./лев.)
      if (item.system?.category === "bionic") {
        const k = classifyImplant(item.name, item.system?.installed)?.kind;
        const rawSide = _getFlag(item, "warhammer-dbc", "bodySide");
        const isWraithLimb = /психокост|wraithbone/i.test(String(item.name || ""));
        if (k === "arm" && !impFx.apArms) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (bionicArmAutoSide === side) bionicArmAutoSide = side === "right" ? "left" : "right";
          } else {
            side = bionicArmAutoSide;
            bionicArmAutoSide = side === "right" ? "left" : "right";
          }
          const locKey = side === "left" ? "leftArm" : "rightArm";
          traitArmorLoc[locKey] += 2;
          if (isWraithLimb) implantWraithboneLimbs[locKey] += 2;
        } else if (k === "leg" && !impFx.apLegs) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (bionicLegAutoSide === side) bionicLegAutoSide = side === "right" ? "left" : "right";
          } else {
            side = bionicLegAutoSide;
            bionicLegAutoSide = side === "right" ? "left" : "right";
          }
          const locKey = side === "left" ? "leftLeg" : "rightLeg";
          traitArmorLoc[locKey] += 2;
          if (isWraithLimb) implantWraithboneLimbs[locKey] += 2;
        }
      }

      // Биологическая конечность Друкхари (Flesh-Crafted Arm / Leg): +1 к эфф. T.b поглощения этой частью тела
      if (item.system?.category === "bioimplant") {
        const nm = String(item.name || "");
        const rawSide = _getFlag(item, "warhammer-dbc", "bodySide");
        if (/flesh-?crafted\s+arm|биологическ[а-яё]*\s+рук/i.test(nm)) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (fleshArmAutoSide === side) fleshArmAutoSide = side === "right" ? "left" : "right";
          } else {
            side = fleshArmAutoSide;
            fleshArmAutoSide = side === "right" ? "left" : "right";
          }
          traitTbLoc[side === "left" ? "leftArm" : "rightArm"] += 1;
        } else if (/flesh-?crafted\s+leg|биологическ[а-яё]*\s+ног/i.test(nm)) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (fleshLegAutoSide === side) fleshLegAutoSide = side === "right" ? "left" : "right";
          } else {
            side = fleshLegAutoSide;
            fleshLegAutoSide = side === "right" ? "left" : "right";
          }
          traitTbLoc[side === "left" ? "leftLeg" : "rightLeg"] += 1;
        }
      }

      // Нечисловые метаданные импланта (энергия, реген когниции, компенсаторы, технофокусы с учётом +1Q Максимуса)
      const mech = implantMech(item.name, item.system?.category);
      if (mech) {
        const effQ = effectiveImplantQuality(item, frameState.qualityBoost);
        const q = effQ === "artisan" ? "best" : effQ;
        if (mech.energyMax) {
          const eVal = typeof mech.energyMax === "object" ? (mech.energyMax[q] ?? 0) : mech.energyMax;
          implantEnergyMax += Number(eVal) || 0;
        }
        if (mech.compensator && (!mech.compensatorRequiresToggle || isImplantToggleActive(item, mech))) {
          const cVal = Number(mech.compensator[q]) || 0;
          if (cVal > implantCompBonus) implantCompBonus = cVal;
        }
        if (mech.cognitionRegen && (!mech.cognitionRegenRequiresToggle || isImplantToggleActive(item, mech))) {
          const rVal = typeof mech.cognitionRegen === "object" ? (mech.cognitionRegen[q] ?? 0) : mech.cognitionRegen;
          implantCogRegenBonus += Number(rVal) || 0;
        }
        if (mech.ironFocus) {
          techFocusInstalled.push({ name: item.name, quality: q, mod: ironModForQuality(q) });
        }
      }

      // Разрешённые числовые эффекты импланта (с учётом Качества и ручных правок ГМа)
      for (const [ck, cv] of Object.entries(impFx.charBonuses)) {
        if (cv) traitCharBonus[ck] = (traitCharBonus[ck] || 0) + cv;
      }
      for (const [ck, fv] of Object.entries(impFx.unnaturalFloor)) {
        if (fv > 0) traitUnnaturalFloor[ck] = Math.max(traitUnnaturalFloor[ck] || 0, fv);
      }
      for (const [ck, cv] of Object.entries(impFx.charValueBonuses)) {
        if (cv) traitCharValueBonus[ck] = (traitCharValueBonus[ck] || 0) + cv;
      }
      if (impFx.naturalArmour) natArmourAP = Math.max(natArmourAP, impFx.naturalArmour);
      if (impFx.naturalArmourLoc) {
        if (impFx.naturalArmourLoc.head) natArmourLoc.head = Math.max(natArmourLoc.head, impFx.naturalArmourLoc.head);
        if (impFx.naturalArmourLoc.body) natArmourLoc.body = Math.max(natArmourLoc.body, impFx.naturalArmourLoc.body);
        if (impFx.naturalArmourLoc.arms) {
          natArmourLoc.leftArm  = Math.max(natArmourLoc.leftArm,  impFx.naturalArmourLoc.arms);
          natArmourLoc.rightArm = Math.max(natArmourLoc.rightArm, impFx.naturalArmourLoc.arms);
        }
        if (impFx.naturalArmourLoc.legs) {
          natArmourLoc.leftLeg  = Math.max(natArmourLoc.leftLeg,  impFx.naturalArmourLoc.legs);
          natArmourLoc.rightLeg = Math.max(natArmourLoc.rightLeg, impFx.naturalArmourLoc.legs);
        }
      }
      if (impFx.machine) machineAP = Math.max(machineAP, impFx.machine);
      if (impFx.armourAll) traitArmourAll += impFx.armourAll;
      if (impFx.apAll)  { for (const loc of Object.keys(traitArmorLoc)) traitArmorLoc[loc] += impFx.apAll; }
      if (impFx.apHead) traitArmorLoc.head += impFx.apHead;
      if (impFx.apBody) traitArmorLoc.body += impFx.apBody;
      if (impFx.apArms) { traitArmorLoc.leftArm += impFx.apArms; traitArmorLoc.rightArm += impFx.apArms; }
      if (impFx.apLegs) { traitArmorLoc.leftLeg += impFx.apLegs; traitArmorLoc.rightLeg += impFx.apLegs; }
      if (impFx.tbAbsorption) {
        for (const loc of Object.keys(traitTbLoc)) traitTbLoc[loc] += impFx.tbAbsorption;
      }
      if (impFx.tbAbsorptionBody) traitTbLoc.body += impFx.tbAbsorptionBody;
      if (impFx.tbAbsorptionLimbsBody) {
        for (const loc of ["body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
          traitTbLoc[loc] += impFx.tbAbsorptionLimbsBody;
        }
      }
      if (impFx.fearRating)  traitFearRating = Math.max(traitFearRating, impFx.fearRating);
      if (impFx.sizeMod)     traitSizeMod   += impFx.sizeMod;
      if (impFx.sizeMin > 0) traitSizeMin = Math.max(traitSizeMin ?? -99, impFx.sizeMin);
      if (impFx.initMod)     traitInitMod   += impFx.initMod;
      if (impFx.speedMod)    traitSpeedMod  += impFx.speedMod;
      if (impFx.woundsBonus) traitWoundsBonus += impFx.woundsBonus;
      if (impFx.flyer > 0)   itemFlyerRating = Math.max(itemFlyerRating, impFx.flyer);
      if (impFx.reactionsMod) itemReactionsMod += impFx.reactionsMod;

      // Расширенные боевые/защитные/псайкерские механики имплантов (Гемункулы, Друкхари, Ядро)
      if (impFx.regeneration > 0) implantRegen = Math.max(implantRegen, impFx.regeneration);
      if (impFx.regenTestMod)     implantRegenMod = Math.max(implantRegenMod, impFx.regenTestMod);
      if (impFx.tbMult > 1)       implantTbMult = Math.max(implantTbMult, impFx.tbMult);
      if (impFx.protectiveTb)     implantProtectiveTb = true;
      if (impFx.halfTbAp)         implantHalfTbAp = true;
      if (impFx.superAP) {
        for (const zk of ["head", "body", "arms", "legs"]) {
          implantSuperAP[zk] = Math.max(implantSuperAP[zk], Number(impFx.superAP[zk]) || 0);
        }
      }
      if (impFx.vsType) {
        for (const [tk, tv] of Object.entries(impFx.vsType)) {
          if (tk in implantVsType) implantVsType[tk] += Number(tv) || 0;
        }
      }
      if (impFx.vsSub) {
        for (const [sk, sv] of Object.entries(impFx.vsSub)) {
          if (sk in implantVsSub) implantVsSub[sk] += Number(sv) || 0;
        }
      }
      if (impFx.immuneFl)           implantImmuneFl = true;
      if (impFx.halfFlPostSoak)     implantHalfFlPostSoak = true;
      if (impFx.immuneBleeding)     implantImmuneBleeding = true;
      if (impFx.immuneBurnPanic)    implantImmuneBurnPanic = true;
      if (impFx.autoClearStun)      implantAutoClearStun = true;
      if (impFx.blocksPsy)          implantBlocksPsy = true;
      if (impFx.isPariah)           implantPariah = true;
      if (impFx.psyResistBonus > 0) implantPsyResistBonus = Math.max(implantPsyResistBonus, impFx.psyResistBonus);
      if (impFx.grantsPsychicHood)  implantGrantsPsychicHood = true;
      if (impFx.haywireReduce > 0)  implantHaywireReduce += impFx.haywireReduce;
      if (impFx.armorAgReduce > 0)  implantArmorAgReduce = Math.max(implantArmorAgReduce, impFx.armorAgReduce);
      if (impFx.armorMaxAgBonus > 0) implantArmorMaxAgBonus = Math.max(implantArmorMaxAgBonus, impFx.armorMaxAgBonus);
      if (impFx.painLimitTb)        implantPainLimitTb = true;
      if (impFx.rearApBonus > 0)    implantRearApBonus = Math.max(implantRearApBonus, impFx.rearApBonus);
      if (impFx.rearTbBonus > 0)    implantRearTbBonus = Math.max(implantRearTbBonus, impFx.rearTbBonus);
      if (impFx.critHeadMod)        implantCritHeadMod += impFx.critHeadMod;
      if (impFx.critBodyMod)        implantCritBodyMod += impFx.critBodyMod;
      if (impFx.critLimbsMod)       implantCritLimbsMod += impFx.critLimbsMod;
      if (impFx.critIxMod)          implantCritIxMod += impFx.critIxMod;
      if (impFx.critRMod)           implantCritRMod += impFx.critRMod;
      if (impFx.ignoreHeadCrit)     implantIgnoreHeadCrit = true;
      if (impFx.ignoreHeadCritMax > 0) implantIgnoreHeadCritMax = Math.max(implantIgnoreHeadCritMax, impFx.ignoreHeadCritMax);
      if (impFx.hollowBonesCritMod > 0) implantHollowBonesCritMod = Math.max(implantHollowBonesCritMod, impFx.hollowBonesCritMod);
      if (impFx.hollowBonesCritReduce > 0) implantHollowBonesCritReduce = Math.max(implantHollowBonesCritReduce, impFx.hollowBonesCritReduce);
      if (impFx.ossifiedUnarmoredUnnatT) implantOssifiedUnarmoredUnnatT = true;

      continue;
    }

    const e = item.system?.effects || {};

    // Поддерживаемые психосилы (проход 1): модификаторы характеристик; не-хар-к эффекты считаются в проходе 2 на финальных бонусах.
    if (t === "psychicPower") {
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      if (!_psyPreActorView) {
        _psyPreActorView = {
          system: {
            ...system,
            characteristics: Object.fromEntries(
              Object.entries(chars).map(([ck, cObj]) => [ck, { ...(cObj || {}), bonus: preCharBonuses[ck] ?? 0 }])
            )
          }
        };
      }
      const pev = evaluatePsyEffects(item, {
        pr: Number(item.system?.manifestedEPR) || psyScaleCurPR || psyBasePR,
        basePR: psyBasePR,
        currentPR: psyScaleCurPR,
        deg: Number(item.system?.manifestedDoS) || 1,
        actor: _psyPreActorView
      });
      for (const cb of pev.charBonuses) {
        traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cb.value;
      }
      for (const cb of pev.charValueBonuses) {
        traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cb.value;
      }
      sustainedPsyPreEvals.set(item, pev);
      sustainedSelfPowers.push(item);
      continue;
    }

    // Поддерживаемые / пассивные Техночудеса (проход 1): модификаторы характеристик (включая формульные)
    // и плоская натуральная / локационная броня; не-хар-к эффекты считаются в проходе 2 на финальном I / I.b.
    if (t === "techPower") {
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      if (!_techPreActorView) {
        preCharTotals = {};
        _techPreActorView = {
          system: {
            ...system,
            characteristics: Object.fromEntries(
              Object.entries(chars).map(([ck, cObj]) => {
                const baseVal = Number(cObj?.base) || 0;
                const advVal  = Number(cObj?.advance) || 0;
                const impVal  = IMPROVEMENT_BONUS[cObj?.improvement] || 0;
                const drugVal = drugCharMods?.[ck] || 0;
                const rawTot  = baseVal > 0
                  ? Math.min(ck === "inf" ? 999 : 100, Math.max(0, baseVal + advVal + impVal + drugVal))
                  : (Number(cObj?.total ?? cObj?.value) || 0);
                preCharTotals[ck] = rawTot;
                return [ck, { ...(cObj || {}), total: rawTot, bonus: preCharBonuses[ck] ?? 0 }];
              })
            )
          }
        };
      }
      const tev = evaluateTechEffects(item, {
        actor: _techPreActorView,
        x: Number(item.system?.activatedX) || Number(item.system?.rating) || 1,
        deg: Number(item.system?.activatedDoS) || 1,
        ironIbDelta: Number(item.system?.activatedIbDelta) || 0
      });
      for (const cb of tev.charBonuses) {
        traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cb.value;
      }
      for (const cb of tev.charValueBonuses) {
        traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cb.value;
      }
      const eNatArm = Number(e.naturalArmour) || 0;
      if (eNatArm) natArmourAP = Math.max(natArmourAP, eNatArm);
      if (e.apAll)  { for (const k of Object.keys(traitArmorLoc)) traitArmorLoc[k] += Number(e.apAll) || 0; }
      if (e.apHead) traitArmorLoc.head += Number(e.apHead) || 0;
      if (e.apBody) traitArmorLoc.body += Number(e.apBody) || 0;
      if (e.apArms) { traitArmorLoc.leftArm += Number(e.apArms) || 0; traitArmorLoc.rightArm += Number(e.apArms) || 0; }
      if (e.apLegs) { traitArmorLoc.leftLeg += Number(e.apLegs) || 0; traitArmorLoc.rightLeg += Number(e.apLegs) || 0; }
      sustainedTechPreEvals.set(item, tev);
      sustainedTechPowers.push(item);
      continue;
    }

    const cStat = e.charBonusStat || (itemHasMech(item, "beyond-human") ? item.system?.aptSource : "");
    const cVal = Number(e.charBonusValue) || 0;
    if (cStat && cVal !== 0) {
      traitCharBonus[cStat] = (traitCharBonus[cStat] || 0) + cVal;
    }
    if (Array.isArray(e.charBonuses)) {
      for (const cb of e.charBonuses) {
        const cv = Number(cb?.value) || 0;
        if (cb?.stat && cv !== 0) {
          traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cv;
        }
      }
    }
    if (Array.isArray(e.charValueBonuses)) {
      for (const cb of e.charValueBonuses) {
        const cv = Number(cb?.value) || 0;
        if (cb?.stat && cv !== 0) {
          traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cv;
        }
      }
    }
    // AP от armorMod учитывается через getArmorModEffects на надетой броне (без двойного счёта).
    if (t === "armorMod") {
      const modNm = String(item.name || "");
      extraRuneSlots += Number(e.extraRuneSlot) || (/Рунические\s+Каналы|Rune\s+Channels/i.test(modNm) ? 1 : 0);
      if (e.sleepInArmor || /Психопластиковая\s+Подкладка|Psychoplastic\s+Padding/i.test(modNm)) sleepInArmor = true;
      if (e.grantsPhase || /Фазово-Шаговая\s+Ткань|Phase-?Step\s+Weave/i.test(modNm)) armorPhaseActive = true;
      if ((e.chaosMod === "torment" || /Робы\s+Мучения/i.test(modNm)) && !appliedTormentStacks && _hasChaosPatron(actor, "slaanesh")) {
        const stacks = Math.min(6, Math.max(0, Number(_getFlag(actor, "warhammer-dbc", "tormentStacks")) || 0));
        if (stacks > 0) {
          const bon = stacks * 5;
          for (const st of ["ws", "bs", "s", "ag"]) {
            traitCharValueBonus[st] = (traitCharValueBonus[st] || 0) + bon;
          }
          appliedTormentStacks = true;
        }
      }
      if ((e.chaosMod === "fury" || /Сбруя\s+Ярости/i.test(modNm)) && _hasChaosPatron(actor, "khorne") && system.conditions?.frenzy) {
        implantRegen = Math.max(implantRegen, 4);
      }
    } else {
      const eArmAll  = Number(e.armourAll) || 0;
      const eNatArm  = Number(e.naturalArmour) || 0;
      const eMachArm = Number(e.machine) || 0;
      if (eNatArm)  natArmourAP = Math.max(natArmourAP, eNatArm);
      if (eMachArm) machineAP   = Math.max(machineAP, eMachArm);
      if (eArmAll) {
        if (itemHasMech(item, "natural-armour")) natArmourAP = Math.max(natArmourAP, eArmAll);
        else if (itemHasMech(item, "machine"))   machineAP   = Math.max(machineAP, eArmAll);
        else traitArmourAll += eArmAll;
      }
      const apAll  = Number(e.apAll)  || 0;
      const apHead = Number(e.apHead) || 0;
      const apBody = Number(e.apBody) || 0;
      const apArms = Number(e.apArms) || 0;
      const apLegs = Number(e.apLegs) || 0;
      if (apAll)  { for (const k of Object.keys(traitArmorLoc)) traitArmorLoc[k] += apAll; }
      if (apHead) traitArmorLoc.head += apHead;
      if (apBody) traitArmorLoc.body += apBody;
      if (apArms) { traitArmorLoc.leftArm += apArms; traitArmorLoc.rightArm += apArms; }
      if (apLegs) { traitArmorLoc.leftLeg += apLegs; traitArmorLoc.rightLeg += apLegs; }
    }
    if (itemHasMech(item, "daemonic")) {
      if (e.charBonusStat === "t") daemonicTb += Number(e.charBonusValue) || 0;
      if (Array.isArray(e.charBonuses)) {
        for (const cb of e.charBonuses) {
          if (cb?.stat === "t") daemonicTb += Number(cb.value) || 0;
        }
      }
    }
    let fearVal = Number(e.fearRating) || 0;
    if (!fearVal && t === "trait" && /^(?:Fear|Страх)\b/i.test(String(item.name || "").trim())) {
      fearVal = Number(item.system?.rating) || Number(String(item.name || "").match(/\(\+?(\d+)\)/)?.[1]) || 0;
    }
    if (fearVal) traitFearRating = Math.max(traitFearRating, fearVal);

    const nmTrim = String(item.name || "").trim();
    const isCatSize = t === "trait"
      && /^(?:Size|Размер)(?:\s*\(\s*-?\d+\s*\))?(?:\s*\/\s*(?:Размер|Size)(?:\s*\(\s*(?:-?\d+|X)\s*\))?)?$/i.test(nmTrim);
    const isDeltaSizeTrait = t === "trait" && !isCatSize && /^(?:Size|Размер)\s*\(\s*[+-]\d+\s*\)/i.test(nmTrim);
    let sVal = Number(e.sizeMod) || 0;
    if (!sVal && (isCatSize || isDeltaSizeTrait)) {
      const parsed = nmTrim.match(/\(\s*([+-]?\d+)\s*\)/)?.[1];
      sVal = Number(item.system?.rating) || (parsed != null ? Number(parsed) : 0);
    }
    if (sVal) {
      if (isCatSize) {
        traitSizeCategory = traitSizeCategory === null
          ? sVal
          : (Math.abs(sVal) >= Math.abs(traitSizeCategory) ? sVal : traitSizeCategory);
      } else {
        traitSizeMod += sVal;
      }
    }
    if (e.initMod)     traitInitMod   += e.initMod;
    if (e.speedMod)    traitSpeedMod  += e.speedMod;
    if (e.woundsBonus) traitWoundsBonus += Number(e.woundsBonus) || 0;
    let flyerVal = t !== "armorMod" ? (Number(e.flyer) || 0) : 0;
    let flyerAgMult = t !== "armorMod" ? (Number(e.flyerAgMult) || 0) : 0;
    if (t === "trait" && /^(?:Flyer|Пол[ёе]т|Летун)(?:$|[^а-яёa-z])/i.test(nmTrim)) {
      const agMultM = nmTrim.match(/\(\s*(?:A\.?b\s*[×x*]\s*(\d+)|(\d+)\s*[×x*]\s*A\.?b)\s*\)/i);
      if (agMultM) {
        flyerAgMult = Math.max(flyerAgMult, Number(agMultM[1] || agMultM[2]) || 0);
        flyerVal = 0;
      } else if (!flyerVal) {
        flyerVal = Number(item.system?.rating) || Number(nmTrim.match(/\(\s*(\d+)\s*\)/)?.[1]) || 0;
      }
    }
    if (flyerVal > 0) itemFlyerRating = Math.max(itemFlyerRating, flyerVal);
    if (flyerAgMult > 0) itemFlyerAgMult = Math.max(itemFlyerAgMult, flyerAgMult);
    if (e.reactionsMod) itemReactionsMod += Number(e.reactionsMod) || 0;
  }

  // ── Хоумрул «Расширенные Болезни» (только при включённом тумблере мира) ───
  let diseaseAcrobaticsMod = 0;
  let diseaseApAllPenalty = 0;
  let diseaseFearless = false;
  const diseaseNotes = [];
  const expandedDiseasesOn = isExpandedDiseasesEnabled();
  const isNurglePatron = (expandedDiseasesOn && buckets.disease.length > 0) ? _hasChaosPatron(actor, "nurgle") : false;
  if (expandedDiseasesOn && buckets.disease.length > 0) {
    for (const item of buckets.disease) {
      if (item.system?.active !== true) continue;
      const nm = String(item.name || "");
      const isHrDis = item.system?.houserule === "expandedDiseases";
      if (!isHrDis && !/Бесконечное Нагноение|Ползучая Оспа|Ооазепокс|Цветение/i.test(nm)) continue;

      if (/Бесконечное Нагноение/i.test(nm)) {
        traitCharValueBonus.t = (traitCharValueBonus.t || 0) + 5;
        traitWoundsBonus += 5;
        diseaseNotes.push(`Бесконечное Нагноение: +5 T, +5 Ран${isNurglePatron ? " (дар Нургла)" : ""}`);
      }
      if (/Ползучая Оспа/i.test(nm) && !isNurglePatron) {
        traitSpeedMod -= 1;
        diseaseNotes.push("Ползучая Оспа: −1 SPD");
      }
      if (/Ооазепокс/i.test(nm) && !isNurglePatron) {
        diseaseAcrobaticsMod += 20;
        diseaseNotes.push("Ооазепокс: +20 Акробатика");
      }
      if (/Цветение/i.test(nm)) {
        const strain = String(item.system?.strain || "").trim().toLowerCase();
        if (isNurglePatron) {
          if (strain === "poksus") {
            traitCharValueBonus.fel = (traitCharValueBonus.fel || 0) + 20;
            traitCharValueBonus.wp  = (traitCharValueBonus.wp  || 0) + 20;
            diseaseNotes.push("Цветение (Поксус, Нургл): +20 F/W (+49 против психосил и убеждения сдаться)");
          } else if (strain === "nekrosus") {
            natArmourAP += 1;
            diseaseNotes.push("Цветение (Некросус, Нургл): +1 Естественная Броня (до 7 в бою)");
          } else if (strain === "dolorus") {
            diseaseFearless = true;
            diseaseNotes.push("Цветение (Долорус, Нургл): Бесстрашие (иммунитет к Страху, Шоку, Подавлению и Боли)");
          }
        } else {
          if (strain === "poksus") {
            traitCharValueBonus.fel = (traitCharValueBonus.fel || 0) - 20;
            traitCharValueBonus.wp  = (traitCharValueBonus.wp  || 0) - 20;
            diseaseNotes.push("Цветение (Поксус): −20 F/W (соц.), макс. PR 7");
          } else if (strain === "nekrosus") {
            diseaseApAllPenalty += 1;
            diseaseNotes.push("Цветение (Некросус): −1 AP всей брони (без T.b/Machine в поглощении)");
          } else if (strain === "dolorus") {
            diseaseNotes.push("Цветение (Долорус): при непоглощённом уроне — W+0 или Ступор (1+Провалы раундов)");
          }
        }
      }
    }
  }
  system.expandedDiseaseMods = {
    active: diseaseNotes.length > 0,
    isNurgle: isNurglePatron,
    acrobaticsMod: diseaseAcrobaticsMod,
    apPenalty: diseaseApAllPenalty,
    fearless: diseaseFearless,
    notes: diseaseNotes
  };

  // ── Хоумрул усиления Астартес ────────────────────────────────────────────
  const hrAstartes = actorType === "character"
    ? getAstartesHouseruleMods(actor)
    : { active: false, reactions: 0, unAg: 0, init: 0, wounds: 0 };
  system.houseruleMods = hrAstartes;
  system.houseruleWoundsBonus = hrAstartes.wounds;

  // ── Одержимый: авто-эффекты Проявления (DoomBC 129-132) ──────────────────
  system.possessionActive = null;
  if (system.possessed && system.possession?.manifested && system.alignment === "heretic" && !isAeldariBranch(system.race)) {
    const cor  = system.corruption?.value ?? 0;
    const corB = Math.floor(cor / 10);
    const prof = manifestProfile(cor);
    const applied = [];
    traitCharBonus.s = (traitCharBonus.s || 0) + prof.unnaturalS;
    traitCharBonus.t = (traitCharBonus.t || 0) + prof.daemonic;
    daemonicTb += prof.daemonic;
    traitFearRating = Math.max(traitFearRating, prof.fear);
    applied.push(`Unnatural S +${prof.unnaturalS}`, `Daemonic ${prof.daemonic} (T.b)`, `Fear ${prof.fear}`);
    const giftNames = new Set(buckets.talent.map(i => i.name));
    const hasGift = (n) => giftNames.has(`Дар: ${n}`);
    if (hasGift("Панцирь"))               { natArmourAP = Math.max(natArmourAP, corB); applied.push(`Панцирь: Natural Armour ${corB}`); }
    if (hasGift("Гигант"))                { traitSizeMod += 1; traitSpeedMod -= 1; traitWoundsBonus += 10; traitCharValueBonus.s = (traitCharValueBonus.s || 0) + 10; applied.push("Гигант: +1 Размер (без +1 SPD), +10 S, +10 Ран"); }
    if (hasGift("Демоническая Скорость")) { const a = Math.floor(corB / 2); traitCharBonus.ag = (traitCharBonus.ag || 0) + a; applied.push(`Демон. Скорость: Unnatural A +${a}`); }
    system.possessionActive = { prof, corB, applied };
  }

  // ── Гемункул: прибавки открытых ступеней (0–5, до финального Int) ────────
  if (actorType === "character" && isHaemonculus(actor)) {
    const hStage = Math.max(0, Math.min(5, Number(system.haemonculus?.stage) || 0));
    let hUnI = 0, hFear = 0;
    for (const st of HAEM_STAGE_GRANTS) {
      if (st.stage > hStage) break;
      hUnI  += st.grants.unnaturalI || 0;
      hFear += st.grants.fear       || 0;
    }
    traitCharBonus.int = (traitCharBonus.int || 0) + hUnI;
    traitFearRating    = Math.max(traitFearRating, hFear);
    const hFlesh = hStage >= 1 && Array.isArray(system.haemonculus?.flesh) ? system.haemonculus.flesh : [];
    const hWarp  = hStage >= 4 && Array.isArray(system.haemonculus?.warp)  ? system.haemonculus.warp  : [];
    for (const e of hFlesh) {
      if (e.key === "size") {
        const rawSize = (e.ranks === undefined || e.ranks === null || e.ranks === "") ? 1 : Number(e.ranks);
        const signedRk = Number.isFinite(rawSize) ? rawSize : 1;
        traitSizeMod += Math.max(-1, Math.min(2, signedRk));
        continue;
      }
      const rk = Math.max(1, Number(e.ranks) || 1);
      if (e.key === "natArmour") natArmourAP = Math.max(natArmourAP, rk);
      else if (e.key === "unnatural" && e.stat && e.stat !== "int") traitCharBonus[e.stat] = (traitCharBonus[e.stat] || 0) + rk;
    }
    for (const e of hWarp) {
      const rk = Math.max(1, Number(e.ranks) || 1);
      if (e.key === "daemonic") { traitCharBonus.t = (traitCharBonus.t || 0) + rk; daemonicTb += rk; }
    }
    system.haemActive = {
      stage: hStage, unnaturalI: hUnI, fear: hFear, woundBonus: 0, regen: 0,
      calcPointsMax: hStage >= 2 ? hUnI : 0,
      hardenedSkinAP: hStage >= 1 ? Math.min(12, hUnI + 2) : 0
    };
  } else {
    system.haemActive = null;
  }

  // ── Клонирующее Поле и Голо-Поле Эльдар (учитывают LooseStringField "false" через isItemWorn) ─
  {
    const cf = items.find(i => itemHasMech(i, "clone-field") && isItemWorn(i) && i.system?.equipped !== false);
    system.cloneField = cf
      ? cloneFieldTier(cf.system?.availability ?? 2, cf.system?.quality)
      : null;
    const hf = items.find(i => (
      itemHasMech(i, "holo-field")
      || (i.type === "armor" && i.system?.equipped && /Голокостюм|Dathedi|Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment|Униформа\s+Шута\s+Смерти|Death\s+Jester\s+Uniform/i.test(String(i.name || "")))
    ) && isItemWorn(i) && i.system?.equipped !== false);
    if (hf) {
      const qRaw = String(hf.system?.quality || "common").toLowerCase();
      const isStarmist = /Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment/i.test(String(hf.name || ""));
      const holoR = isStarmist ? 5 : (qRaw === "poor" ? 1 : qRaw === "good" ? 4 : (qRaw === "best" || qRaw === "artisan") ? 5 : 3);
      system.holoField = { dodgeBonus: 20, rangedPenalty: -20, rating: holoR, name: hf.name };
    } else {
      system.holoField = null;
    }
  }

  // ── Физиология (Астартес) и Проворность ──────────────────────────────────
  const physOpts = { traits: buckets.trait, equippedArmor: buckets.equippedArmor, frameState };
  const phys = actorType === "character" ? physiology(actor, physOpts) : null;
  if (phys?.astartes) {
    traitCharBonus.s = (traitCharBonus.s || 0) + phys.delta.s;
    traitCharBonus.t = (traitCharBonus.t || 0) + phys.delta.t;
    traitSizeMod    += phys.delta.size;
    if (phys.delta.wounds) traitWoundsBonus += phys.delta.wounds;
    for (const [k, v] of Object.entries(phys.muts?.val || {})) traitCharValueBonus[k] = (traitCharValueBonus[k] || 0) + v;
    traitInitMod    += phys.muts?.init || 0;
  }
  if (hrAstartes.unAg) {
    traitCharBonus.ag = (traitCharBonus.ag || 0) + hrAstartes.unAg;
  }
  if (system.harlequinMasque === "twistedPath") {
    const agUnnat = (Number(chars.ag?.supernatural) || 0)
      + Math.max(traitCharBonus.ag || 0, Math.max(0, (traitUnnaturalFloor.ag || 0) - (Number(chars.ag?.supernatural) || 0)));
    const wantFelFloor = Math.floor(agUnnat / 2);
    if (wantFelFloor > 0) traitUnnaturalFloor.fel = Math.max(traitUnnaturalFloor.fel || 0, wantFelFloor);
  }
  for (const [k, floorVal] of Object.entries(traitUnnaturalFloor)) {
    if (floorVal > 0) {
      const sup = Math.max(0, Number(chars[k]?.supernatural) || 0);
      traitCharBonus[k] = Math.max(traitCharBonus[k] || 0, Math.max(0, floorVal - sup));
    }
  }
  system.physio = phys ? {
    astartes: phys.astartes, bleedD20: phys.bleedD20, bleedStop: phys.bleedStop, healAsMarine: phys.healAsMarine,
    carapace: phys.carapace, blindCap: phys.blindCap, susan: phys.susan, betcher: phys.betcher,
    delta: phys.delta, val: phys.muts?.val || {}, init: phys.muts?.init || 0, off: [...phys.off], lost: [...phys.lost]
  } : null;
  system.nimble = effectiveNimble(actor, phys || physiology(actor, physOpts), physOpts);

  // ── Разрешение Natural Armour vs Machine ─────────────────────────────────
  const hasTermOrExo = buckets.equippedArmor.some(i => {
    const s = i.system;
    return s.armorType === "terminator" || s.armorType === "exosuit"
      || s.apSecond?.kind === "super"
      || /терминатор|экзо[\s-]?костюм|terminator|exo[\s-]?suit/i.test(String(i.name || ""));
  });
  ({ machineAP, natArmourAP } = chaosNaturalArmor(ctx, machineAP, natArmourAP));
  natArmourAP = xenosNaturalArmor(ctx, natArmourAP);
  const effMachineAP = hasTermOrExo ? Math.min(3, machineAP) : machineAP;
  // Развалина Друкхари (Wrack's Body, Ответвления #131): броня Machine и Natural Armour складывается.
  const stacksNatAndMachine = system.subrace === "wrack"
    || buckets.trait.some(i => (
      i.system?.effects?.stacksNaturalArmourWithMachine
      || i.system?.stacksNaturalArmourWithMachine
      || /Wrack.?s Body|Тело Развалины/i.test(String(i.name || ""))
    ));
  for (const k of Object.keys(traitArmorLoc)) {
    const locNat = Math.max(natArmourAP, natArmourLoc[k] || 0);
    const locBonus = stacksNatAndMachine
      ? (locNat + effMachineAP)
      : Math.max(locNat, effMachineAP);
    traitArmorLoc[k] += locBonus;
  }

  // ── Окостенелый Двигатель Best #2: без брони с AP > 3 поднимает Unnatural T с (+2) до (+4) ─
  if (implantOssifiedUnarmoredUnnatT) {
    const hasHeavyArmor = buckets.equippedArmor.some(a => {
      const s = a.system || {};
      return Math.max(Number(s.head) || 0, Number(s.body) || 0, Number(s.leftArm) || 0, Number(s.rightArm) || 0, Number(s.leftLeg) || 0, Number(s.rightLeg) || 0) > 3;
    });
    if (!hasHeavyArmor) {
      traitCharBonus.t = (traitCharBonus.t || 0) + 2;
    }
  }

  // ── Имплантные флаги на системе (Регенерация, Пария, Пси-защита, Авто-эффекты хода) ─
  system.implantRegen             = implantRegen;
  system.implantRegenMod          = implantRegenMod;
  system.implantBlocksPsy         = implantBlocksPsy;
  system.implantPariah            = implantPariah;
  system.implantPsyResistBonus    = implantPsyResistBonus;
  system.implantGrantsPsychicHood = implantGrantsPsychicHood;
  system.implantImmuneBleeding    = implantImmuneBleeding;
  system.implantImmuneBurnPanic   = implantImmuneBurnPanic;
  system.implantAutoClearStun     = implantAutoClearStun;
  system.implantPainLimitTb       = implantPainLimitTb;
  if (implantPariah) system.isBlank = true;

  // ── Фреймы Механикум (Доминус −20 A пешком, Максимус +5⚡, Лексмеханик −2⚡, Эксплоратор −20 Комп.) ─
  if (frameState.dominusAgPenalty) {
    traitCharValueBonus.ag = (traitCharValueBonus.ag || 0) + frameState.dominusAgPenalty;
  }
  implantEnergyMax += frameState.energyMaxMod;
  implantCompBonus += frameState.compBonusMod;
  system.frameState = frameState;

  system.traitCharBonus      = traitCharBonus;
  system.daemonicTb          = daemonicTb;
  system.traitCharValueBonus = traitCharValueBonus;
  const nlClaw = _getFlag(actor, "warhammer-dbc", "nlClaw");
  const activeCombatId = globalThis.game?.combat?.id || null;
  const clawValid = Boolean(nlClaw?.fearBonus) && (!globalThis.game?.combats || (activeCombatId && (!nlClaw.cid || nlClaw.cid === activeCombatId)));
  const clawFear = clawValid ? (Number(nlClaw.fearBonus) || 0) : 0;
  const applyClawFear = (base) => (clawFear > 0 ? Math.max(base, Math.min(4, base + clawFear)) : base);
  system.fearRating     = applyClawFear(traitFearRating);
  system.talentInitMod  = traitInitMod;
  system.traitSpeedMod  = traitSpeedMod;

  system.extraRuneSlots = extraRuneSlots;
  system.sleepInArmor = sleepInArmor;
  system.armorPhaseActive = armorPhaseActive;

  Object.assign(ctx, {
    frameState,
    traitCharBonus,
    traitCharValueBonus,
    traitArmourAll,
    traitArmorLoc,
    traitTbLoc,
    traitFearRating,
    clawFear,
    applyClawFear,
    traitSizeMod,
    traitSizeCategory,
    traitSizeMin,
    traitInitMod,
    traitSpeedMod,
    traitWoundsBonus,
    hasFortitudeOmen,
    implantEnergyMax,
    implantCogRegenBonus,
    implantCompBonus,
    techFocusInstalled,
    implantRegen,
    implantRegenMod,
    implantTbMult,
    implantProtectiveTb,
    implantHalfTbAp,
    implantSuperAP,
    implantVsType,
    implantVsSub,
    implantImmuneFl,
    implantHalfFlPostSoak,
    implantImmuneBleeding,
    implantImmuneBurnPanic,
    implantAutoClearStun,
    implantBlocksPsy,
    implantPariah,
    implantPsyResistBonus,
    implantGrantsPsychicHood,
    implantHaywireReduce,
    implantArmorAgReduce,
    implantArmorMaxAgBonus,
    implantPainLimitTb,
    implantRearApBonus,
    implantRearTbBonus,
    implantCritHeadMod,
    implantCritBodyMod,
    implantCritLimbsMod,
    implantCritIxMod,
    implantCritRMod,
    implantIgnoreHeadCrit,
    implantIgnoreHeadCritMax,
    implantHollowBonesCritMod,
    implantHollowBonesCritReduce,
    implantWraithboneLimbs,
    itemFlyerRating,
    itemFlyerAgMult,
    itemReactionsMod,
    sustainedSelfPowers,
    sustainedTechPowers,
    sustainedPsyPreEvals,
    sustainedTechPreEvals,
    preCharTotals,
    diseaseAcrobaticsMod,
    diseaseApAllPenalty,
    hrAstartes
  });
}
