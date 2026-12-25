// module/data/derived/character/armor-absorption.mjs
// Stage 7: расчёт брони по зонам (раздельное накопление nonStackMax + stackSum
// независимо от порядка предметов; корректный расчёт armorRear через ap2[zone]
// с поддержкой apMult/modEff/qAdd/mongerAdd/histAdd и stacks) и system.absorption.

import { getArmorModEffects, armorModApForLocation } from "../../../combat/armor-mods.mjs";
import { shieldArmorByLocation } from "../../../combat/hand-shield.mjs";
import { getCorrosiveDegradation, checkHardArmorOverlap } from "../../../combat/weapon-fx-wave4.mjs";
import { qualityEffects } from "../../../constants/quality.mjs";
import { fieldModeEffects, builtInArmorShieldFor } from "../../../constants/drukhari-armor-fields.mjs";
import { isHelmetOffEffective } from "../../../constants/power-armour-history.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { resolveHardenedSkinAP } from "../../../constants/haemonculus-stages.mjs";
import { HIT_LOCATIONS, SECOND_KEY } from "./predicates.mjs";

function emptyLocMap() {
  return Object.fromEntries(HIT_LOCATIONS.map(k => [k, 0]));
}

function makeStackBucket() {
  return { max: emptyLocMap(), stack: emptyLocMap() };
}

function putStackBucket(bucket, apMap, stacks) {
  if (stacks) {
    for (const k of HIT_LOCATIONS) bucket.stack[k] += apMap[k] || 0;
  } else {
    for (const k of HIT_LOCATIONS) bucket.max[k] = Math.max(bucket.max[k], apMap[k] || 0);
  }
}

function combineStackBucket(bucket) {
  return Object.fromEntries(HIT_LOCATIONS.map(k => [k, bucket.max[k] + bucket.stack[k]]));
}

function calcLocationAP(rawBase, loc, opts) {
  if (loc === "head" && opts.itemHelmetOff && !opts.isHardenedSkin) return 0;
  const base = opts.isHardenedSkin ? opts.hardenedSkinAP : rawBase;
  const locMod = armorModApForLocation(opts.aFx, loc);
  const modEff = base > 0 ? locMod : Math.max(0, locMod - (opts.aFx.apAll || 0));
  const qAdd = (base > 0 && opts.qArmor.apAll) ? opts.qArmor.apAll : 0;
  const mongerAdd = (base > 0 && opts.hasArmourMonger) ? 2 : 0;
  const histAdd = (base > 0 && opts.hist?.active)
    ? (Number(opts.hist.apAll) || 0) + (Number(opts.hist.apZones?.[SECOND_KEY[loc]]) || 0)
    : 0;
  let val = Math.max(0, base + modEff + qAdd + mongerAdd + histAdd);
  if (opts.aFx.apMult && opts.aFx.apMult !== 1) {
    val = Math.max(0, Math.round(val * opts.aFx.apMult));
  }
  return val;
}

export function prepareArmorAbsorption(ctx) {
  const {
    actor, system, items, buckets, chars,
    traitArmourAll, traitArmorLoc, traitTbLoc,
    diseaseApAllPenalty,
    armorModFxByArmor, paHistoriesByArmor, helmetlessEnabled,
    armorHaywireReduce, armorNoDodge
  } = ctx;

  system.fieldProtective = null;
  system.fieldNimble     = null;
  system.fieldBlunted    = null;
  system.fieldPsyMod     = null;
  system.fieldShield     = null;
  system.hardenedSkin    = null;
  system.armorBuiltInShields = [];

  const tb = chars.t?.bonus ?? 0;

  // Раздельные корзины nonStackMax + stackSum устраняют зависимость от порядка предметов.
  const fromItemsBucket = makeStackBucket();
  let terminatorBody = 0;
  const noSoftBucket    = makeStackBucket();
  const noCondBucket    = makeStackBucket();
  const noRodsBucket    = makeStackBucket();
  const primStackSum    = emptyLocMap();
  const nonStackWinnerPrim = Object.fromEntries(HIT_LOCATIONS.map(k => [k, false]));
  const rearBucket      = makeStackBucket();
  let hasRearArmor      = false;

  const armorFlak       = emptyLocMap();
  const armorFireDragon = emptyLocMap();
  const armorSuper      = emptyLocMap();
  const hardCountByZone = emptyLocMap();
  let hasClosedHeadArmor = false;
  let hasOpenHeadArmor   = false;
  let gorgetRating       = 0;
  let headRedirectToBody = false;
  let headRedirectSource = "";
  let kataphronOverheatSink = false;
  let hasDathedi         = false;
  let hasAgaith          = false;

  const armorVsType = { energy: 0, impact: 0, rending: 0, blast: 0 };
  const armorVsSub  = { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0, warp: 0, warpTorso: 0 };
  let armorVsSubWarpTorsoOnly = true;
  let armorHasVsSubWarp = false;
  let armorApVsWarpWeapon = false;
  let armorImmuneMelta = false;
  let armorImmuneDeflagrate = false;
  let armorImmuneBlinding = false;
  let armorCritLegMod = 0;
  let armorSpiked = false;
  let armorSealRetain = false;
  let chaosTorment = false;
  let chaosRust = false;
  let chaosFury = false;
  let chaosFeathers = false;
  const ablativeModIds = [];
  const armorModForceFields = [];
  const effectiveArmorProps = [];
  const effectivePropRatings = {};
  const armorQualityMods = { agiMod: 0, jointApBonus: 0, jointAimMod: 0, headAimMod: 0, visorAP: 0, runesOfProtection: 0, addsJoints: false };
  let qualJointAimMod = 0;
  let modJointAimMod = 0;
  const hasArmourMonger = items.some(i => itemHasMech(i, "armour-monger"));

  for (const item of buckets.equippedArmor) {
    const s = item.system;
    const itemHelmetOff = isHelmetOffEffective(item, { enabled: helmetlessEnabled });
    const hist = paHistoriesByArmor.get(item) || null;
    const aFx = armorModFxByArmor.get(item) || getArmorModEffects(actor, item);
    const qArmor = qualityEffects(item).auto;
    const hsInfo = resolveHardenedSkinAP(actor, item, {
      tb,
      totalUnnaturalI: system.haemActive?.totalUnnaturalI,
      haemActive: system.haemActive
    });
    const isHardenedSkin = Boolean(hsInfo);
    const hardenedSkinAP = hsInfo ? hsInfo.baseAP : 0;
    const itemName = String(item.name || "");
    const fld = fieldModeEffects(item);
    const isLaughingGodMantle = /Мантия\s+Смеющегося\s+Бога|Mantle\s+of\s+the\s+Laughing\s+God/i.test(itemName);
    const laughingGodBaseAP = isLaughingGodMantle ? Math.max(0, (chars.ag?.bonus ?? 0) - 4) : 0;
    const fldApAll = Number(fld.apAll) || 0;
    const effAFx = fldApAll ? { ...aFx, apAll: (Number(aFx.apAll) || 0) + fldApAll } : aFx;
    const calcOpts = { itemHelmetOff, isHardenedSkin, hardenedSkinAP, aFx: effAFx, qArmor, hasArmourMonger, hist };

    const ap = {};
    for (const k of HIT_LOCATIONS) {
      const rawVal = Number(s[k]) || 0;
      const effBase = (isLaughingGodMantle && rawVal === 0) ? laughingGodBaseAP : rawVal;
      const corroded = getCorrosiveDegradation(item, k);
      ap[k] = Math.max(0, calcLocationAP(effBase, k, calcOpts) - corroded);
    }
    if (hsInfo) {
      system.hardenedSkin = {
        ...hsInfo,
        itemId: item.id ?? item._id ?? "",
        name: item.name || "",
        effectiveAP: ap.body
      };
    }

    if (qArmor.agiTestMod) armorQualityMods.agiMod = Math.min(armorQualityMods.agiMod, qArmor.agiTestMod);
    if (qArmor.apJoints)   armorQualityMods.jointApBonus = Math.max(armorQualityMods.jointApBonus, qArmor.apJoints);
    if (qArmor.runesOfProtection) armorQualityMods.runesOfProtection = Math.max(armorQualityMods.runesOfProtection, Number(qArmor.runesOfProtection) || 0);
    if (qArmor.jointAimMod) qualJointAimMod = Math.min(qualJointAimMod, qArmor.jointAimMod);
    if (aFx.jointAimMod)    modJointAimMod += Number(aFx.jointAimMod) || 0;
    if (aFx.headAimMod)     armorQualityMods.headAimMod += Number(aFx.headAimMod) || 0;
    if (qArmor.addsJoints)  armorQualityMods.addsJoints = true;
    if (!itemHelmetOff) {
      let vis = Number(s.visorAP) || 0;
      if (!vis && (s.head || 0) > 0) {
        if (itemHasMech(item, "artificer-armour") && s.armorType === "power") vis = 8;
        else if (itemHasMech(item, "transteel")) vis = 4;
        else if (s.armorType === "power" || s.armorType === "terminator" || s.armorType === "exosuit") vis = 2;
      }
      if (aFx.visorAP > 0) vis = Math.max(vis, aFx.visorAP);
      armorQualityMods.visorAP = Math.max(armorQualityMods.visorAP, vis);
    }

    if (fld.protective)      system.fieldProtective = fld.protective;
    if (fld.nimble != null)  system.fieldNimble  = fld.nimble;
    if (fld.blunted != null) system.fieldBlunted = fld.blunted;
    if (fld.psyMod)          system.fieldPsyMod  = fld.psyMod;
    if (fld.shield)          system.fieldShield  = fld.shield;
    if (fld.headToBody) {
      headRedirectToBody = true;
      headRedirectSource = `${itemName} (закрытый горжет)`;
    }
    if (/Боевой\s+Доспех\s+Парагон|Paragon\s+Warsuit/i.test(itemName)) {
      headRedirectToBody = true;
      headRedirectSource = "Боевой Доспех Парагон (поле смещения)";
    }
    if (/Полулаты\s+Катафрон|Kataphron\s+Demiplate/i.test(itemName)) {
      kataphronOverheatSink = true;
    }
    if (/Голокостюм|Dathedi|Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment/i.test(itemName)) hasDathedi = true;
    if (/Ложное\s+Лицо|Agaith|Маска\s+Секретов|Mask\s+of\s+Secrets/i.test(itemName)) hasAgaith = true;
    if (/Броня\s+Эгида|Терминатор\s+Эгида|Aegis\s+(?:Armou?r|Terminator)|Рунная\s+Броня|Rune\s+Armou?r|Броня\s+Эльданеша|Броня\s+Фортуны|Броня\s+Азуриана|Броня\s+Идранель/i.test(itemName)) {
      armorApVsWarpWeapon = true;
    }

    const builtInSh = builtInArmorShieldFor(item, actor);
    if (builtInSh) {
      system.armorBuiltInShields.push({
        sourceId: item.id ?? item._id ?? "",
        armorName: item.name || "",
        ...builtInSh
      });
    }

    armorVsType.energy  += aFx.vs.energy;
    armorVsType.impact  += aFx.vs.impact;
    armorVsType.rending += aFx.vs.rending;
    armorVsType.blast   += aFx.vs.blast;

    armorVsSub.El += aFx.vsSub?.El || 0;
    armorVsSub.Ls += aFx.vsSub?.Ls || 0;
    armorVsSub.Fl += aFx.vsSub?.Fl || 0;
    armorVsSub.Cr += aFx.vsSub?.Cr || 0;
    armorVsSub.Fr += aFx.vsSub?.Fr || 0;
    if ((aFx.vsSub?.warp || 0) > 0 || (aFx.vsSub?.warpTorso || 0) > 0) {
      armorVsSub.warp += aFx.vsSub?.warp || 0;
      armorVsSub.warpTorso += aFx.vsSub?.warpTorso || 0;
      armorHasVsSubWarp = true;
      if ((aFx.vsSub?.warp || 0) > 0 || !aFx.vsSubWarpTorsoOnly) armorVsSubWarpTorsoOnly = false;
    }
    if (aFx.apVsWarpWeapon)   armorApVsWarpWeapon = true;
    if (aFx.immuneMelta)      armorImmuneMelta = true;
    if (aFx.immuneDeflagrate) armorImmuneDeflagrate = true;
    if (aFx.immuneBlinding)   armorImmuneBlinding = true;
    if (aFx.spikedArmor)      armorSpiked = true;
    if (aFx.sealRetainOnPierce) armorSealRetain = true;
    if (aFx.chaosMods?.torment)  chaosTorment = true;
    if (aFx.chaosMods?.rust)     chaosRust = true;
    if (aFx.chaosMods?.fury)     chaosFury = true;
    if (aFx.chaosMods?.feathers) chaosFeathers = true;
    for (const abId of (aFx.ablativeModIds || [])) {
      if (abId && !ablativeModIds.includes(abId)) ablativeModIds.push(abId);
    }
    armorCritLegMod += aFx.critLegMod || 0;
    if (Array.isArray(aFx.forceFields) && aFx.forceFields.length) {
      for (const ff of aFx.forceFields) armorModForceFields.push(ff);
    }

    const rawProps = Array.isArray(s.properties) ? s.properties : [];
    const mergedProps = [...rawProps];
    for (const p of [...(aFx.addProps || []), ...(fld.addProps || [])]) {
      if (p && !mergedProps.includes(p)) mergedProps.push(p);
    }
    let props = itemHelmetOff
      ? mergedProps.filter(p => p !== "sealed" && p !== "void")
      : mergedProps;
    if (aFx.removeConductive) {
      props = props.filter(p => p !== "conductive");
    }
    for (const p of props) {
      if (!effectiveArmorProps.includes(p)) effectiveArmorProps.push(p);
    }
    const mergedRatings = { ...(s.propRatings || {}), ...(aFx.propRatings || {}), ...(fld.propRatings || {}) };
    for (const [pk, pv] of Object.entries(mergedRatings)) {
      if (pv === undefined || pv === null || pv === "") continue;
      if (itemHelmetOff && (pk === "sealed" || pk === "void")) continue;
      if (aFx.removeConductive && pk === "conductive") continue;
      const cur = effectivePropRatings[pk];
      const nv = Number(pv), cv = Number(cur);
      if (pk === "gorget" && Number.isFinite(nv) && nv > 0) {
        effectivePropRatings[pk] = (cur !== undefined && Number.isFinite(cv) && cv > 0) ? Math.min(cv, nv) : nv;
      } else {
        effectivePropRatings[pk] = (cur !== undefined && Number.isFinite(nv) && Number.isFinite(cv))
          ? Math.max(cv, nv)
          : pv;
      }
    }
    if (props.includes("gorget")) {
      const gVal = Number(mergedRatings.gorget) || Number(String(s.special || s.description || "").match(/Gorget\s*\(\s*(\d+)\s*\)/i)?.[1]) || 0;
      if (gVal > 0) gorgetRating = gorgetRating > 0 ? Math.min(gorgetRating, gVal) : gVal;
    }
    if (ap.head > 0) {
      if (props.includes("open")) hasOpenHeadArmor = true;
      else hasClosedHeadArmor = true;
    }
    if (props.includes("hard")) {
      for (const k of HIT_LOCATIONS) {
        if (ap[k] > 0) hardCountByZone[k]++;
      }
    }

    const stacks = Boolean(s.stacks);
    const isPrimArmor = props.includes("primitive") && !qArmor.losesPrimitive;
    if (!stacks) {
      for (const k of HIT_LOCATIONS) {
        const curMax = fromItemsBucket.max[k];
        if (ap[k] > curMax) nonStackWinnerPrim[k] = isPrimArmor;
        else if (ap[k] === curMax && ap[k] > 0 && !isPrimArmor) nonStackWinnerPrim[k] = false;
      }
    } else if (isPrimArmor) {
      for (const k of HIT_LOCATIONS) primStackSum[k] += ap[k];
    }
    if (s.armorType === "terminator") terminatorBody = Math.max(terminatorBody, ap.body || 0);
    putStackBucket(fromItemsBucket, ap, stacks);
    if (!props.includes("soft"))       putStackBucket(noSoftBucket, ap, stacks);
    if (!props.includes("conductive")) putStackBucket(noCondBucket, ap, stacks);
    if (!props.includes("rods"))       putStackBucket(noRodsBucket, ap, stacks);
    if (props.includes("flak")) {
      for (const k of HIT_LOCATIONS) armorFlak[k] = Math.max(armorFlak[k], ap[k]);
    }
    if (/Броня\s+Огненного\s+Дракона|Fire\s+Dragon\s+Armou?r/i.test(itemName)) {
      for (const k of HIT_LOCATIONS) armorFireDragon[k] = Math.max(armorFireDragon[k], ap[k]);
    }

    const ap2 = s.apSecond || {};
    if (ap2.kind === "super") {
      for (const k of HIT_LOCATIONS) {
        if (k === "head" && itemHelmetOff) continue;
        armorSuper[k] = Math.max(armorSuper[k], Number(ap2[SECOND_KEY[k]]) || 0);
      }
    }
    if (aFx.superAP > 0) {
      for (const k of HIT_LOCATIONS) {
        if (k === "head" && itemHelmetOff) continue;
        if (ap[k] > 0) armorSuper[k] = Math.max(armorSuper[k], aFx.superAP);
      }
    }
    if (ap2.kind === "rear") {
      hasRearArmor = true;
      const rearAp = {};
      for (const k of HIT_LOCATIONS) {
        rearAp[k] = calcLocationAP(Number(ap2[SECOND_KEY[k]]) || 0, k, calcOpts);
      }
      putStackBucket(rearBucket, rearAp, stacks);
    } else {
      putStackBucket(rearBucket, ap, stacks);
    }
  }

  // Голокостюм (Dathedi) + Ложное Лицо (Agaith) в комплекте дают Sealed и Void.
  if (hasDathedi && hasAgaith) {
    if (!effectiveArmorProps.includes("sealed")) effectiveArmorProps.push("sealed");
    if (!effectiveArmorProps.includes("void")) effectiveArmorProps.push("void");
  }

  // Вычисление числового рейтинга Protective (X) брони (включая A.b / T.b / «4/+1»).
  let envProtective = 0;
  if (effectiveArmorProps.includes("protective")) {
    const rawProt = String(effectivePropRatings.protective ?? "").trim();
    if (/^a\.?b$/i.test(rawProt)) envProtective = Math.max(0, Number(chars.ag?.bonus) || 0);
    else if (/^t\.?b$/i.test(rawProt)) envProtective = Math.max(0, tb);
    else {
      const mP = rawProt.match(/^(\d+)/);
      if (mP) envProtective = Number(mP[1]) || 0;
    }
  }
  const hardOverlapZones = HIT_LOCATIONS.filter(k => hardCountByZone[k] > 1);

  const armorFromItems = combineStackBucket(fromItemsBucket);
  if (ctx.chaos?.has("warpPlate")) {
    for (const k of HIT_LOCATIONS) armorFromItems[k] = Math.max(armorFromItems[k] || 0, 12);
  }
  const armorNoSoft    = combineStackBucket(noSoftBucket);
  const armorNoCond    = combineStackBucket(noCondBucket);
  const armorNoRods    = combineStackBucket(noRodsBucket);
  const armorPrim      = Object.fromEntries(HIT_LOCATIONS.map(k => [
    k, (nonStackWinnerPrim[k] ? fromItemsBucket.max[k] : 0) + primStackSum[k]
  ]));
  const armorRear      = hasRearArmor ? combineStackBucket(rearBucket) : null;

  armorQualityMods.jointAimMod = qualJointAimMod + modJointAimMod;
  let safeGuardArmAp = 0;
  const equippedMeleeIds = new Set(
    items.filter(i => i?.type === "weapon" && i.system?.equipped !== false && i.system?.weaponClass === "melee")
      .map(i => i.id ?? i._id).filter(Boolean)
  );
  for (const m of items) {
    if (m?.type !== "weaponMod" || !equippedMeleeIds.has(m.system?.installedOn)) continue;
    const sg = Number(m.system?.effects?.safeGuardArmAp) || (/Безопасная\s+Гарда/i.test(String(m.name || "")) ? 2 : 0);
    if (sg > safeGuardArmAp) safeGuardArmAp = sg;
  }
  const chaosFuryActive = Boolean(chaosFury && (system.conditions?.frenzied || system.conditions?.frenzy));

  const armorManual = system.armor || {};
  const shieldAP = shieldArmorByLocation(actor);
  system.shieldArmor = shieldAP;
  system.armorQualityMods = armorQualityMods;
  const carapaceAP = { body: system.physio?.carapace ? 4 : 0 };
  const manualAP = (k) => Math.max(0, (Number(armorManual[k]) || 0) - getCorrosiveDegradation(actor, k));
  const wornAP = (k) => Math.max(armorFromItems[k], manualAP(k), carapaceAP[k] || 0);
  const apPen = diseaseApAllPenalty;

  // Имплантные добавки брони/поглощения, зависящие от финального T.b и качества (Гемункулы, Друкхари, Ядро)
  const halfTbApBonus = ctx.implantHalfTbAp ? Math.floor(tb / 2) : 0;
  const effTraitArmourAll = traitArmourAll + halfTbApBonus;
  if (ctx.implantProtectiveTb && tb > 0) {
    system.fieldProtective = Math.max(Number(system.fieldProtective) || 0, tb);
    system.implantProtectiveTb = true;
  } else {
    system.implantProtectiveTb = false;
  }
  if (ctx.implantSuperAP) {
    for (const k of HIT_LOCATIONS) {
      const impSup = Number(ctx.implantSuperAP[SECOND_KEY[k]]) || 0;
      if (impSup > 0) armorSuper[k] = Math.max(armorSuper[k], impSup);
    }
  }
  if (ctx.implantVsType) {
    for (const tk of Object.keys(armorVsType)) {
      armorVsType[tk] += Number(ctx.implantVsType[tk]) || 0;
    }
  }
  if (ctx.implantVsSub) {
    for (const sk of ["El", "Ls", "Fl", "Cr", "Fr"]) {
      armorVsSub[sk] += Number(ctx.implantVsSub[sk]) || 0;
    }
  }

  const armorAP = {
    head:     Math.max(0, wornAP("head")     + (shieldAP.head     || 0) + effTraitArmourAll + traitArmorLoc.head     - apPen),
    body:     Math.max(0, wornAP("body")     + (shieldAP.body     || 0) + effTraitArmourAll + traitArmorLoc.body     - apPen),
    leftArm:  Math.max(0, wornAP("leftArm")  + (shieldAP.leftArm  || 0) + effTraitArmourAll + traitArmorLoc.leftArm  - apPen),
    rightArm: Math.max(0, wornAP("rightArm") + (shieldAP.rightArm || 0) + effTraitArmourAll + traitArmorLoc.rightArm - apPen),
    leftLeg:  Math.max(0, wornAP("leftLeg")  + (shieldAP.leftLeg  || 0) + effTraitArmourAll + traitArmorLoc.leftLeg  - apPen),
    rightLeg: Math.max(0, wornAP("rightLeg") + (shieldAP.rightLeg || 0) + effTraitArmourAll + traitArmorLoc.rightLeg - apPen)
  };

  const natural = Object.fromEntries(HIT_LOCATIONS.map(k => [k, effTraitArmourAll + traitArmorLoc[k]]));
  const withNat = (acc, useShield = true) => Object.fromEntries(HIT_LOCATIONS.map(k =>
    [k, Math.max(0, Math.max(acc[k] || 0, manualAP(k), carapaceAP[k] || 0) + (useShield ? (shieldAP[k] || 0) : 0) + natural[k] - apPen)]));

  const tbMult = Math.max(1, Number(ctx.implantTbMult) || 1);
  const effSoakTb = tb * tbMult;
  const tbByZone = Object.fromEntries(HIT_LOCATIONS.map(k => [k, Math.max(0, effSoakTb + (traitTbLoc[k] || 0))]));

  const totalHaywireReduce = (Number(armorHaywireReduce) || 0) + (Number(ctx.implantHaywireReduce) || 0);
  const hollowBonesNetCrit = Math.max(0, (Number(ctx.implantHollowBonesCritMod) || 0) - (Number(ctx.implantHollowBonesCritReduce) || 0));

  system.absorption = {
    terminatorBody,
    head:           armorAP.head     + tbByZone.head,
    body:           armorAP.body     + tbByZone.body,
    leftArm:        armorAP.leftArm  + tbByZone.leftArm,
    rightArm:       armorAP.rightArm + tbByZone.rightArm,
    leftLeg:        armorAP.leftLeg  + tbByZone.leftLeg,
    rightLeg:       armorAP.rightLeg + tbByZone.rightLeg,
    toughnessBonus: effSoakTb,
    baseToughnessBonus: tb,
    tbMult,
    tbByZone,
    armorOnly:      armorAP,
    vsType:         armorVsType,
    vsSub:          armorVsSub,
    vsSubWarpTorsoOnly: armorHasVsSubWarp ? armorVsSubWarpTorsoOnly : false,
    apVsWarpWeapon: armorApVsWarpWeapon,
    visorAP:        armorQualityMods.visorAP,
    runesOfProtection: armorQualityMods.runesOfProtection,
    immuneMelta:    armorImmuneMelta,
    immuneDeflagrate: armorImmuneDeflagrate,
    immuneBlinding: armorImmuneBlinding,
    immuneFl:       Boolean(ctx.implantImmuneFl),
    halfFlPostSoak: Boolean(ctx.implantHalfFlPostSoak),
    wraithboneLimbs: ctx.implantWraithboneLimbs || { leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
    rearApBonus:    Number(ctx.implantRearApBonus) || 0,
    rearTbBonus:    Number(ctx.implantRearTbBonus) || 0,
    critLegMod:     armorCritLegMod,
    critHeadMod:    Number(ctx.implantCritHeadMod) || 0,
    critBodyMod:    Number(ctx.implantCritBodyMod) || 0,
    critLimbsMod:   Number(ctx.implantCritLimbsMod) || 0,
    critIxMod:      Number(ctx.implantCritIxMod) || 0,
    critRMod:       Number(ctx.implantCritRMod) || 0,
    ignoreHeadCrit: Boolean(ctx.implantIgnoreHeadCrit),
    ignoreHeadCritMax: Number(ctx.implantIgnoreHeadCritMax) || 0,
    hollowBonesCritMod: hollowBonesNetCrit,
    haywireReduce:  totalHaywireReduce,
    modForceFields: armorModForceFields,
    armorBuiltInShields: system.armorBuiltInShields,
    noDodge:        armorNoDodge,
    armorProps:     effectiveArmorProps,
    propRatings:    effectivePropRatings,
    envProtective,
    gorgetRating,
    openHelmet:     hasOpenHeadArmor && !hasClosedHeadArmor,
    wraithboneRegen: effectiveArmorProps.includes("wraithboneRegen"),
    hardOverlapZones,
    hardOverlapWarning: checkHardArmorOverlap(actor, { helmetlessEnabled }).warning || "",
    headRedirectToBody,
    headRedirectSource,
    kataphronOverheatSink,
    spikedArmor:    armorSpiked,
    sealRetainOnPierce: armorSealRetain,
    ablativeModIds,
    chaosTorment,
    chaosRust,
    chaosFuryActive,
    chaosFeathers,
    frenzyCritReduce: chaosFuryActive ? 20 : 0,
    safeGuardArmAp,
    noShield:       withNat(armorFromItems, false),
    noSoft:         withNat(armorNoSoft),
    noConductive:   withNat(armorNoCond),
    noRods:         withNat(armorNoRods),
    flak:           armorFlak,
    fireDragonFl:   armorFireDragon,
    primitive:      armorPrim,
    superAP:        armorSuper,
    rear:           armorRear ? withNat(armorRear) : null,
    natural
  };

  ctx.tb = tb;
}
