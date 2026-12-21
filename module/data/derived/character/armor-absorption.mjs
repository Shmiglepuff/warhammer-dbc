// module/data/derived/character/armor-absorption.mjs
// Stage 7: расчёт брони по зонам (раздельное накопление nonStackMax + stackSum
// независимо от порядка предметов; корректный расчёт armorRear через ap2[zone]
// с поддержкой apMult/modEff/qAdd/mongerAdd/histAdd и stacks) и system.absorption.

import { getArmorModEffects, armorModApForLocation } from "../../../combat/armor-mods.mjs";
import { shieldArmorByLocation } from "../../../combat/hand-shield.mjs";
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
  const noSoftBucket    = makeStackBucket();
  const noCondBucket    = makeStackBucket();
  const primStackSum    = emptyLocMap();
  const nonStackWinnerPrim = Object.fromEntries(HIT_LOCATIONS.map(k => [k, false]));
  const rearBucket      = makeStackBucket();
  let hasRearArmor      = false;

  const armorFlak  = emptyLocMap();
  const armorSuper = emptyLocMap();

  const armorVsType = { energy: 0, impact: 0, rending: 0, blast: 0 };
  const armorVsSub  = { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0, warp: 0, warpTorso: 0 };
  let armorVsSubWarpTorsoOnly = true;
  let armorHasVsSubWarp = false;
  let armorApVsWarpWeapon = false;
  let armorImmuneMelta = false;
  let armorImmuneDeflagrate = false;
  let armorImmuneBlinding = false;
  let armorCritLegMod = 0;
  const armorModForceFields = [];
  const effectiveArmorProps = [];
  const effectivePropRatings = {};
  const armorQualityMods = { agiMod: 0, jointApBonus: 0, jointAimMod: 0, visorAP: 0, runesOfProtection: 0, addsJoints: false };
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
    const calcOpts = { itemHelmetOff, isHardenedSkin, hardenedSkinAP, aFx, qArmor, hasArmourMonger, hist };

    const ap = {};
    for (const k of HIT_LOCATIONS) {
      ap[k] = calcLocationAP(Number(s[k]) || 0, k, calcOpts);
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
    if (qArmor.jointAimMod) armorQualityMods.jointAimMod = Math.min(armorQualityMods.jointAimMod, qArmor.jointAimMod);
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

    const fld = fieldModeEffects(item);
    if (fld.protective)      system.fieldProtective = fld.protective;
    if (fld.nimble != null)  system.fieldNimble  = fld.nimble;
    if (fld.blunted != null) system.fieldBlunted = fld.blunted;
    if (fld.psyMod)          system.fieldPsyMod  = fld.psyMod;
    if (fld.shield)          system.fieldShield  = fld.shield;

    const builtInSh = builtInArmorShieldFor(item);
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
    armorCritLegMod += aFx.critLegMod || 0;
    if (Array.isArray(aFx.forceFields) && aFx.forceFields.length) {
      for (const ff of aFx.forceFields) armorModForceFields.push(ff);
    }

    const rawProps = Array.isArray(s.properties) ? s.properties : [];
    const mergedProps = [...rawProps];
    for (const p of (aFx.addProps || [])) {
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
    const mergedRatings = { ...(s.propRatings || {}), ...(aFx.propRatings || {}) };
    for (const [pk, pv] of Object.entries(mergedRatings)) {
      if (pv === undefined || pv === null || pv === "") continue;
      if (itemHelmetOff && (pk === "sealed" || pk === "void")) continue;
      if (aFx.removeConductive && pk === "conductive") continue;
      const cur = effectivePropRatings[pk];
      const nv = Number(pv), cv = Number(cur);
      effectivePropRatings[pk] = (cur !== undefined && Number.isFinite(nv) && Number.isFinite(cv))
        ? Math.max(cv, nv)
        : pv;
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
    putStackBucket(fromItemsBucket, ap, stacks);
    if (!props.includes("soft"))       putStackBucket(noSoftBucket, ap, stacks);
    if (!props.includes("conductive")) putStackBucket(noCondBucket, ap, stacks);
    if (props.includes("flak")) {
      for (const k of HIT_LOCATIONS) armorFlak[k] = Math.max(armorFlak[k], ap[k]);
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

  const armorFromItems = combineStackBucket(fromItemsBucket);
  const armorNoSoft    = combineStackBucket(noSoftBucket);
  const armorNoCond    = combineStackBucket(noCondBucket);
  const armorPrim      = Object.fromEntries(HIT_LOCATIONS.map(k => [
    k, (nonStackWinnerPrim[k] ? fromItemsBucket.max[k] : 0) + primStackSum[k]
  ]));
  const armorRear      = hasRearArmor ? combineStackBucket(rearBucket) : null;

  const armorManual = system.armor || {};
  const shieldAP = shieldArmorByLocation(actor);
  system.shieldArmor = shieldAP;
  system.armorQualityMods = armorQualityMods;
  const carapaceAP = { body: system.physio?.carapace ? 4 : 0 };
  const wornAP = (k) => Math.max(armorFromItems[k], armorManual[k] || 0, carapaceAP[k] || 0);
  const apPen = diseaseApAllPenalty;

  const armorAP = {
    head:     Math.max(0, wornAP("head")     + (shieldAP.head     || 0) + traitArmourAll + traitArmorLoc.head     - apPen),
    body:     Math.max(0, wornAP("body")     + (shieldAP.body     || 0) + traitArmourAll + traitArmorLoc.body     - apPen),
    leftArm:  Math.max(0, wornAP("leftArm")  + (shieldAP.leftArm  || 0) + traitArmourAll + traitArmorLoc.leftArm  - apPen),
    rightArm: Math.max(0, wornAP("rightArm") + (shieldAP.rightArm || 0) + traitArmourAll + traitArmorLoc.rightArm - apPen),
    leftLeg:  Math.max(0, wornAP("leftLeg")  + (shieldAP.leftLeg  || 0) + traitArmourAll + traitArmorLoc.leftLeg  - apPen),
    rightLeg: Math.max(0, wornAP("rightLeg") + (shieldAP.rightLeg || 0) + traitArmourAll + traitArmorLoc.rightLeg - apPen)
  };

  const natural = Object.fromEntries(HIT_LOCATIONS.map(k => [k, traitArmourAll + traitArmorLoc[k]]));
  const withNat = (acc, useShield = true) => Object.fromEntries(HIT_LOCATIONS.map(k =>
    [k, Math.max(0, Math.max(acc[k] || 0, armorManual[k] || 0, carapaceAP[k] || 0) + (useShield ? (shieldAP[k] || 0) : 0) + natural[k] - apPen)]));

  const tbByZone = Object.fromEntries(HIT_LOCATIONS.map(k => [k, Math.max(0, tb + (traitTbLoc[k] || 0))]));

  system.absorption = {
    head:           armorAP.head     + tbByZone.head,
    body:           armorAP.body     + tbByZone.body,
    leftArm:        armorAP.leftArm  + tbByZone.leftArm,
    rightArm:       armorAP.rightArm + tbByZone.rightArm,
    leftLeg:        armorAP.leftLeg  + tbByZone.leftLeg,
    rightLeg:       armorAP.rightLeg + tbByZone.rightLeg,
    toughnessBonus: tb,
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
    critLegMod:     armorCritLegMod,
    haywireReduce:  armorHaywireReduce,
    modForceFields: armorModForceFields,
    armorBuiltInShields: system.armorBuiltInShields,
    noDodge:        armorNoDodge,
    armorProps:     effectiveArmorProps,
    propRatings:    effectivePropRatings,
    noShield:       withNat(armorFromItems, false),
    noSoft:         withNat(armorNoSoft),
    noConductive:   withNat(armorNoCond),
    flak:           armorFlak,
    primitive:      armorPrim,
    superAP:        armorSuper,
    rear:           armorRear ? withNat(armorRear) : null,
    natural
  };

  ctx.tb = tb;
}
