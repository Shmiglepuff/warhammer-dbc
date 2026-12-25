// module/data/derived/character/modifiers-items.mjs
// Stage 2a: инициализация аккумуляторов и обход предметов персонажа (импланты, кибернетика,
// поддерживаемые психосилы и техночудеса прохода 1, черты, мутации, таланты, моды брони, снаряжение).

import { IMPROVEMENT_BONUS } from "../../../constants/characteristics.mjs";
import { isActiveGearOrTool, armorAcceptsPowerSystems } from "../../../combat/armor-mods.mjs";
import { resolveMutationEffects } from "../../../constants/mutation-effects.mjs";
import { classifyImplant } from "../../../constants/body-map.mjs";
import {
  effectiveImplantQuality,
  implantMech,
  ironModForQuality,
  isImplantToggleActive,
  resolveActorFrameState,
  resolveImplantEffects
} from "../../../constants/implant-mechanics.mjs";
import { isHelmetModSuppressed } from "../../../constants/power-armour-history.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { evaluatePsyEffects } from "../../../combat/psy-effects.mjs";
import { evaluateTechEffects } from "../../../combat/tech-effects.mjs";
import { _getFlag, _findItem, _hasChaosPatron } from "./predicates.mjs";

const LOC_KEYS = Object.freeze(["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);
const RE_WRAITH_LIMB = /психокост|wraithbone/i;
const RE_FLESH_ARM = /flesh-?crafted\s+arm|биологическ[а-яё]*\s+рук/i;
const RE_FLESH_LEG = /flesh-?crafted\s+leg|биологическ[а-яё]*\s+ног/i;
const RE_DELTA_DAEMONIC = /\(\s*\+\d+\s*\)/;
const RE_RUNE_CHANNELS = /Рунические\s+Каналы|Rune\s+Channels/i;
const RE_SLEEP_ARMOR = /Психопластиковая\s+Подкладка|Psychoplastic\s+Padding/i;
const RE_PHASE_WEAVE = /Фазово-Шаговая\s+Ткань|Phase-?Step\s+Weave/i;
const RE_TORMENT_ROBES = /Робы\s+Мучения/i;
const RE_FURY_HARNESS = /Сбруя\s+Ярости/i;
const RE_FEAR_TRAIT = /^(?:Fear|Страх)(?:$|[^а-яёa-z])/i;
const RE_FEAR_RATING = /\(\+?(\d+)\)/;
const RE_SIZE_CAT = /^(?:Size|Размер)(?:\s*\(\s*-?\d+\s*\))?(?:\s*\/\s*(?:Размер|Size)(?:\s*\(\s*(?:-?\d+|X)\s*\))?)?$/i;
const RE_SIZE_DELTA = /^(?:Size|Размер)\s*\(\s*[+-]\d+\s*\)/i;
const RE_SIZE_VAL = /\(\s*([+-]?\d+)\s*\)/;
const RE_FLYER_TRAIT = /^(?:Flyer|Пол[ёе]т|Летун)(?:$|[^а-яёa-z])/i;
const RE_FLYER_AG_MULT = /\(\s*(?:A\.?b\s*[×x*]\s*(\d+)|(\d+)\s*[×x*]\s*A\.?b)\s*\)/i;
const RE_FLYER_VAL = /\(\s*(\d+)\s*\)/;
const RE_DAEMONIC_NAME = /Daemonic(?![A-Za-z])|Демонический/i;

const _TRAIT_NAME_META_CACHE = new Map();
const _TRAIT_META_CACHE_MAX = 2048;

function _traitNameMeta(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return null;
  const hit = _TRAIT_NAME_META_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const nmTrim = rawName.trim();
  const isDaemonic = RE_DAEMONIC_NAME.test(rawName);
  const isDeltaDaemonic = isDaemonic && RE_DELTA_DAEMONIC.test(rawName);
  const isFear = RE_FEAR_TRAIT.test(nmTrim);
  const fearParsed = isFear ? (Number(nmTrim.match(RE_FEAR_RATING)?.[1]) || 0) : 0;
  const isCatSize = RE_SIZE_CAT.test(nmTrim);
  const isDeltaSize = !isCatSize && RE_SIZE_DELTA.test(nmTrim);
  let sizeParsed = null;
  if (isCatSize || isDeltaSize) {
    const m = nmTrim.match(RE_SIZE_VAL)?.[1];
    sizeParsed = m != null ? Number(m) : null;
  }
  const isFlyer = RE_FLYER_TRAIT.test(nmTrim);
  let flyerAgMult = 0;
  let flyerParsed = 0;
  if (isFlyer) {
    const agMultM = nmTrim.match(RE_FLYER_AG_MULT);
    if (agMultM) flyerAgMult = Number(agMultM[1] || agMultM[2]) || 0;
    else flyerParsed = Number(nmTrim.match(RE_FLYER_VAL)?.[1]) || 0;
  }
  const meta = (isDaemonic || isFear || isCatSize || isDeltaSize || isFlyer)
    ? { isDaemonic, isDeltaDaemonic, isFear, fearParsed, isCatSize, isDeltaSize, sizeParsed, isFlyer, flyerAgMult, flyerParsed }
    : null;
  if (_TRAIT_NAME_META_CACHE.size >= _TRAIT_META_CACHE_MAX) _TRAIT_NAME_META_CACHE.clear();
  _TRAIT_NAME_META_CACHE.set(rawName, meta);
  return meta;
}

export function createModifierState(ctx) {
  const { buckets } = ctx;
  const traitCharBonus = {};
  let traitWoundsBonus = 0;
  if (ctx.elite?.has("chains")) traitCharBonus.wp = 2;
  for (const body of ["fleshmetal", "giant"]) {
    if (ctx.elite?.has(body)) traitWoundsBonus += 10;
  }

  return {
    traitCharBonus,
    traitUnnaturalFloor: {},
    traitCharValueBonus: {},
    traitArmourAll: 0,
    natArmourAP: 0,
    machineAP: 0,
    natArmourLoc: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
    traitArmorLoc: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
    traitTbLoc: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
    frameState: resolveActorFrameState(buckets.installedImplants),
    traitFearRating: 0,
    mutationFearDelta: 0,
    mutationAblativeMax: 0,
    mutationAblativeRegen: 0,
    traitSizeMod: 0,
    traitSizeCategory: null,
    traitSizeMin: null,
    traitInitMod: 0,
    daemonicTb: 0,
    daemonicItemBase: 0,
    daemonicItemDelta: 0,
    traitSpeedMod: 0,
    traitWoundsBonus,
    hasFortitudeOmen: false,
    implantEnergyMax: 0,
    implantCogRegenBonus: 0,
    implantCompBonus: 0,
    techFocusInstalled: [],
    implantRegen: 0,
    implantRegenMod: 0,
    implantTbMult: 1,
    implantProtectiveTb: false,
    implantHalfTbAp: false,
    implantSuperAP: { head: 0, body: 0, arms: 0, legs: 0 },
    implantVsType: { energy: 0, impact: 0, rending: 0, blast: 0 },
    implantVsSub: { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0 },
    implantImmuneFl: false,
    implantHalfFlPostSoak: false,
    implantImmuneBleeding: false,
    implantImmuneBurnPanic: false,
    implantAutoClearStun: false,
    implantBlocksPsy: false,
    implantPariah: false,
    implantPsyResistBonus: 0,
    implantGrantsPsychicHood: false,
    implantHaywireReduce: 0,
    implantArmorAgReduce: 0,
    implantArmorMaxAgBonus: 0,
    implantPainLimitTb: false,
    implantRearApBonus: 0,
    implantRearTbBonus: 0,
    implantCritHeadMod: 0,
    implantCritBodyMod: 0,
    implantCritLimbsMod: 0,
    implantCritIxMod: 0,
    implantCritRMod: 0,
    implantIgnoreHeadCrit: false,
    implantIgnoreHeadCritMax: 0,
    implantHollowBonesCritMod: 0,
    implantHollowBonesCritReduce: 0,
    implantOssifiedUnarmoredUnnatT: false,
    implantWraithboneLimbs: { leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
    itemFlyerRating: 0,
    itemFlyerAgMult: 0,
    itemReactionsMod: 0,
    extraRuneSlots: 0,
    sleepInArmor: false,
    armorPhaseActive: false,
    appliedTormentStacks: false,
    sustainedSelfPowers: [],
    sustainedTechPowers: [],
    sustainedPsyPreEvals: new Map(),
    sustainedTechPreEvals: new Map(),
    preCharTotals: null
  };
}

function applyImplantItemModifiers(item, st, limbSides) {
  const { frameState } = st;
  const impFx = resolveImplantEffects(item, { qualityBoost: frameState.qualityBoost, frameState });

  // Бионическая конечность: +2 AP к этой руке/ноге (при отсутствии явного bodySide — чередуем прав./лев.)
  if (item.system?.category === "bionic") {
    const k = classifyImplant(item.name, item.system?.installed)?.kind;
    const rawSide = _getFlag(item, "warhammer-dbc", "bodySide");
    const isWraithLimb = RE_WRAITH_LIMB.test(String(item.name || ""));
    if (k === "arm" && !impFx.apArms) {
      let side;
      if (rawSide === "left" || rawSide === "right") {
        side = rawSide;
        if (limbSides.bionicArm === side) limbSides.bionicArm = side === "right" ? "left" : "right";
      } else {
        side = limbSides.bionicArm;
        limbSides.bionicArm = side === "right" ? "left" : "right";
      }
      const locKey = side === "left" ? "leftArm" : "rightArm";
      st.traitArmorLoc[locKey] += 2;
      if (isWraithLimb) st.implantWraithboneLimbs[locKey] += 2;
    } else if (k === "leg" && !impFx.apLegs) {
      let side;
      if (rawSide === "left" || rawSide === "right") {
        side = rawSide;
        if (limbSides.bionicLeg === side) limbSides.bionicLeg = side === "right" ? "left" : "right";
      } else {
        side = limbSides.bionicLeg;
        limbSides.bionicLeg = side === "right" ? "left" : "right";
      }
      const locKey = side === "left" ? "leftLeg" : "rightLeg";
      st.traitArmorLoc[locKey] += 2;
      if (isWraithLimb) st.implantWraithboneLimbs[locKey] += 2;
    }
  }

  // Биологическая конечность Друкхари (Flesh-Crafted Arm / Leg): +1 к эфф. T.b поглощения этой частью тела
  if (item.system?.category === "bioimplant") {
    const nm = String(item.name || "");
    const rawSide = _getFlag(item, "warhammer-dbc", "bodySide");
    if (RE_FLESH_ARM.test(nm)) {
      let side;
      if (rawSide === "left" || rawSide === "right") {
        side = rawSide;
        if (limbSides.fleshArm === side) limbSides.fleshArm = side === "right" ? "left" : "right";
      } else {
        side = limbSides.fleshArm;
        limbSides.fleshArm = side === "right" ? "left" : "right";
      }
      st.traitTbLoc[side === "left" ? "leftArm" : "rightArm"] += 1;
    } else if (RE_FLESH_LEG.test(nm)) {
      let side;
      if (rawSide === "left" || rawSide === "right") {
        side = rawSide;
        if (limbSides.fleshLeg === side) limbSides.fleshLeg = side === "right" ? "left" : "right";
      } else {
        side = limbSides.fleshLeg;
        limbSides.fleshLeg = side === "right" ? "left" : "right";
      }
      st.traitTbLoc[side === "left" ? "leftLeg" : "rightLeg"] += 1;
    }
  }

  // Нечисловые метаданные импланта (энергия, реген когниции, компенсаторы, технофокусы с учётом +1Q Максимуса)
  const mech = implantMech(item.name, item.system?.category);
  if (mech) {
    const effQ = effectiveImplantQuality(item, frameState.qualityBoost);
    const q = effQ === "artisan" ? "best" : effQ;
    if (mech.energyMax) {
      const eVal = typeof mech.energyMax === "object" ? (mech.energyMax[q] ?? 0) : mech.energyMax;
      st.implantEnergyMax += Number(eVal) || 0;
    }
    if (mech.compensator && (!mech.compensatorRequiresToggle || isImplantToggleActive(item, mech))) {
      const cVal = Number(mech.compensator[q]) || 0;
      if (cVal > st.implantCompBonus) st.implantCompBonus = cVal;
    }
    if (mech.cognitionRegen && (!mech.cognitionRegenRequiresToggle || isImplantToggleActive(item, mech))) {
      const rVal = typeof mech.cognitionRegen === "object" ? (mech.cognitionRegen[q] ?? 0) : mech.cognitionRegen;
      st.implantCogRegenBonus += Number(rVal) || 0;
    }
    if (mech.ironFocus) {
      st.techFocusInstalled.push({ name: item.name, quality: q, mod: ironModForQuality(q) });
    }
  }

  // Разрешённые числовые эффекты импланта (с учётом Качества и ручных правок ГМа)
  for (const [ck, cv] of Object.entries(impFx.charBonuses)) {
    if (cv) st.traitCharBonus[ck] = (st.traitCharBonus[ck] || 0) + cv;
  }
  for (const [ck, fv] of Object.entries(impFx.unnaturalFloor)) {
    if (fv > 0) st.traitUnnaturalFloor[ck] = Math.max(st.traitUnnaturalFloor[ck] || 0, fv);
  }
  for (const [ck, cv] of Object.entries(impFx.charValueBonuses)) {
    if (cv) st.traitCharValueBonus[ck] = (st.traitCharValueBonus[ck] || 0) + cv;
  }
  if (impFx.naturalArmour) st.natArmourAP = Math.max(st.natArmourAP, impFx.naturalArmour);
  if (impFx.naturalArmourLoc) {
    if (impFx.naturalArmourLoc.head) st.natArmourLoc.head = Math.max(st.natArmourLoc.head, impFx.naturalArmourLoc.head);
    if (impFx.naturalArmourLoc.body) st.natArmourLoc.body = Math.max(st.natArmourLoc.body, impFx.naturalArmourLoc.body);
    if (impFx.naturalArmourLoc.arms) {
      st.natArmourLoc.leftArm  = Math.max(st.natArmourLoc.leftArm,  impFx.naturalArmourLoc.arms);
      st.natArmourLoc.rightArm = Math.max(st.natArmourLoc.rightArm, impFx.naturalArmourLoc.arms);
    }
    if (impFx.naturalArmourLoc.legs) {
      st.natArmourLoc.leftLeg  = Math.max(st.natArmourLoc.leftLeg,  impFx.naturalArmourLoc.legs);
      st.natArmourLoc.rightLeg = Math.max(st.natArmourLoc.rightLeg, impFx.naturalArmourLoc.legs);
    }
  }
  if (impFx.machine) st.machineAP = Math.max(st.machineAP, impFx.machine);
  if (impFx.armourAll) st.traitArmourAll += impFx.armourAll;
  if (impFx.apAll)  { for (let i = 0; i < LOC_KEYS.length; i++) st.traitArmorLoc[LOC_KEYS[i]] += impFx.apAll; }
  if (impFx.apHead) st.traitArmorLoc.head += impFx.apHead;
  if (impFx.apBody) st.traitArmorLoc.body += impFx.apBody;
  if (impFx.apArms) { st.traitArmorLoc.leftArm += impFx.apArms; st.traitArmorLoc.rightArm += impFx.apArms; }
  if (impFx.apLegs) { st.traitArmorLoc.leftLeg += impFx.apLegs; st.traitArmorLoc.rightLeg += impFx.apLegs; }
  if (impFx.tbAbsorption) {
    for (let i = 0; i < LOC_KEYS.length; i++) st.traitTbLoc[LOC_KEYS[i]] += impFx.tbAbsorption;
  }
  if (impFx.tbAbsorptionBody) st.traitTbLoc.body += impFx.tbAbsorptionBody;
  if (impFx.tbAbsorptionLimbsBody) {
    for (const loc of ["body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
      st.traitTbLoc[loc] += impFx.tbAbsorptionLimbsBody;
    }
  }
  if (impFx.fearRating)  st.traitFearRating = Math.max(st.traitFearRating, impFx.fearRating);
  if (impFx.sizeMod)     st.traitSizeMod   += impFx.sizeMod;
  if (impFx.sizeMin > 0) st.traitSizeMin = Math.max(st.traitSizeMin ?? -99, impFx.sizeMin);
  if (impFx.initMod)     st.traitInitMod   += impFx.initMod;
  if (impFx.speedMod)    st.traitSpeedMod  += impFx.speedMod;
  if (impFx.woundsBonus) st.traitWoundsBonus += impFx.woundsBonus;
  if (impFx.flyer > 0)   st.itemFlyerRating = Math.max(st.itemFlyerRating, impFx.flyer);
  if (impFx.reactionsMod) st.itemReactionsMod += impFx.reactionsMod;

  // Расширенные боевые/защитные/псайкерские механики имплантов (Гемункулы, Друкхари, Ядро)
  if (impFx.regeneration > 0) st.implantRegen = Math.max(st.implantRegen, impFx.regeneration);
  if (impFx.regenTestMod)     st.implantRegenMod = Math.max(st.implantRegenMod, impFx.regenTestMod);
  if (impFx.tbMult > 1)       st.implantTbMult = Math.max(st.implantTbMult, impFx.tbMult);
  if (impFx.protectiveTb)     st.implantProtectiveTb = true;
  if (impFx.halfTbAp)         st.implantHalfTbAp = true;
  if (impFx.superAP) {
    for (const zk of ["head", "body", "arms", "legs"]) {
      st.implantSuperAP[zk] = Math.max(st.implantSuperAP[zk], Number(impFx.superAP[zk]) || 0);
    }
  }
  if (impFx.vsType) {
    for (const [tk, tv] of Object.entries(impFx.vsType)) {
      if (tk in st.implantVsType) st.implantVsType[tk] += Number(tv) || 0;
    }
  }
  if (impFx.vsSub) {
    for (const [sk, sv] of Object.entries(impFx.vsSub)) {
      if (sk in st.implantVsSub) st.implantVsSub[sk] += Number(sv) || 0;
    }
  }
  if (impFx.immuneFl)           st.implantImmuneFl = true;
  if (impFx.halfFlPostSoak)     st.implantHalfFlPostSoak = true;
  if (impFx.immuneBleeding)     st.implantImmuneBleeding = true;
  if (impFx.immuneBurnPanic)    st.implantImmuneBurnPanic = true;
  if (impFx.autoClearStun)      st.implantAutoClearStun = true;
  if (impFx.blocksPsy)          st.implantBlocksPsy = true;
  if (impFx.isPariah)           st.implantPariah = true;
  if (impFx.psyResistBonus > 0) st.implantPsyResistBonus = Math.max(st.implantPsyResistBonus, impFx.psyResistBonus);
  if (impFx.grantsPsychicHood)  st.implantGrantsPsychicHood = true;
  if (impFx.haywireReduce > 0)  st.implantHaywireReduce += impFx.haywireReduce;
  if (impFx.armorAgReduce > 0)  st.implantArmorAgReduce = Math.max(st.implantArmorAgReduce, impFx.armorAgReduce);
  if (impFx.armorMaxAgBonus > 0) st.implantArmorMaxAgBonus = Math.max(st.implantArmorMaxAgBonus, impFx.armorMaxAgBonus);
  if (impFx.painLimitTb)        st.implantPainLimitTb = true;
  if (impFx.rearApBonus > 0)    st.implantRearApBonus = Math.max(st.implantRearApBonus, impFx.rearApBonus);
  if (impFx.rearTbBonus > 0)    st.implantRearTbBonus = Math.max(st.implantRearTbBonus, impFx.rearTbBonus);
  if (impFx.critHeadMod)        st.implantCritHeadMod += impFx.critHeadMod;
  if (impFx.critBodyMod)        st.implantCritBodyMod += impFx.critBodyMod;
  if (impFx.critLimbsMod)       st.implantCritLimbsMod += impFx.critLimbsMod;
  if (impFx.critIxMod)          st.implantCritIxMod += impFx.critIxMod;
  if (impFx.critRMod)           st.implantCritRMod += impFx.critRMod;
  if (impFx.ignoreHeadCrit)     st.implantIgnoreHeadCrit = true;
  if (impFx.ignoreHeadCritMax > 0) st.implantIgnoreHeadCritMax = Math.max(st.implantIgnoreHeadCritMax, impFx.ignoreHeadCritMax);
  if (impFx.hollowBonesCritMod > 0) st.implantHollowBonesCritMod = Math.max(st.implantHollowBonesCritMod, impFx.hollowBonesCritMod);
  if (impFx.hollowBonesCritReduce > 0) st.implantHollowBonesCritReduce = Math.max(st.implantHollowBonesCritReduce, impFx.hollowBonesCritReduce);
  if (impFx.ossifiedUnarmoredUnnatT) st.implantOssifiedUnarmoredUnnatT = true;
}

export function collectItemModifiersPass(ctx, st) {
  const {
    actor, system, items, itemsById, chars,
    drugCharMods, psyBasePR, psyScaleCurPR, preCharBonuses
  } = ctx;

  const limbSides = { bionicArm: "right", bionicLeg: "right", fleshArm: "right", fleshLeg: "right" };
  const corValNow = Number(system.corruption?.value) || 0;
  const saintSuppressed = corValNow > 0 || !!_getFlag(actor, "warhammer-dbc", "saintSuppressed");
  const omenSuppressed  = corValNow > 20 || !!_getFlag(actor, "warhammer-dbc", "omenFrozen");

  let _psyPreActorView = null;
  let _techPreActorView = null;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const t = item.type;
    let isImplantType = false;
    if (t === "trait" || t === "mutation" || t === "talent") {
      // pass
    } else if (t === "implant" || t === "cybernetic") {
      isImplantType = true;
    } else if (t === "psychicPower") {
      if (!item.system?.isSustained) continue;
    } else if (t === "techPower") {
      if (!item.system?.sustained && item.system?.miracleType !== "passive") continue;
    } else if (t === "armorMod") {
      const hostId = item.system?.installedOn;
      if (!hostId) continue;
      const modHostArmor = _findItem(actor?.items, items, hostId, itemsById);
      if (!modHostArmor || (modHostArmor.type && modHostArmor.type !== "armor") || !modHostArmor.system?.equipped) continue;
      if (item.system?.category === "powerSystem" && !armorAcceptsPowerSystems(modHostArmor)) continue;
      if (item.system?.activatable && !item.system?.active) continue;
      if (isHelmetModSuppressed(modHostArmor, item)) continue;
    } else if (t === "gear" || t === "tool") {
      if (!isActiveGearOrTool(item)) continue;
    } else {
      continue;
    }
    if (_getFlag(item, "warhammer-dbc", "saintNature") && saintSuppressed) continue;
    const omenKey = _getFlag(item, "warhammer-dbc", "loyalOmen");
    if (omenKey && omenSuppressed) continue;
    if (omenKey === "fortitude") st.hasFortitudeOmen = true;
    if (isImplantType && !_getFlag(item, "warhammer-dbc", "installed")) continue;

    if (isImplantType) {
      applyImplantItemModifiers(item, st, limbSides);
      continue;
    }

    const e = t === "mutation" ? resolveMutationEffects(item, actor) : (item.system?.effects || {});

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
        st.traitCharBonus[cb.stat] = (st.traitCharBonus[cb.stat] || 0) + cb.value;
      }
      for (const cb of pev.charValueBonuses) {
        st.traitCharValueBonus[cb.stat] = (st.traitCharValueBonus[cb.stat] || 0) + cb.value;
      }
      st.sustainedPsyPreEvals.set(item, pev);
      st.sustainedSelfPowers.push(item);
      continue;
    }

    // Поддерживаемые / пассивные Техночудеса (проход 1): модификаторы характеристик (включая формульные)
    // и плоская натуральная / локационная броня; не-хар-к эффекты считаются в проходе 2 на финальном I / I.b.
    if (t === "techPower") {
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      if (!_techPreActorView) {
        st.preCharTotals = {};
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
                st.preCharTotals[ck] = rawTot;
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
        st.traitCharBonus[cb.stat] = (st.traitCharBonus[cb.stat] || 0) + cb.value;
      }
      for (const cb of tev.charValueBonuses) {
        st.traitCharValueBonus[cb.stat] = (st.traitCharValueBonus[cb.stat] || 0) + cb.value;
      }
      const eNatArm = Number(e.naturalArmour) || 0;
      if (eNatArm) st.natArmourAP = Math.max(st.natArmourAP, eNatArm);
      if (e.apAll)  { const apAllV = Number(e.apAll) || 0; for (let i = 0; i < LOC_KEYS.length; i++) st.traitArmorLoc[LOC_KEYS[i]] += apAllV; }
      if (e.apHead) st.traitArmorLoc.head += Number(e.apHead) || 0;
      if (e.apBody) st.traitArmorLoc.body += Number(e.apBody) || 0;
      if (e.apArms) { st.traitArmorLoc.leftArm += Number(e.apArms) || 0; st.traitArmorLoc.rightArm += Number(e.apArms) || 0; }
      if (e.apLegs) { st.traitArmorLoc.leftLeg += Number(e.apLegs) || 0; st.traitArmorLoc.rightLeg += Number(e.apLegs) || 0; }
      st.sustainedTechPreEvals.set(item, tev);
      st.sustainedTechPowers.push(item);
      continue;
    }

    const hasSlug = Boolean(item.system?.slug);
    const tMeta = t === "trait" ? _traitNameMeta(item.name) : null;
    const isDaemonicItem = hasSlug ? itemHasMech(item, "daemonic") : Boolean(tMeta?.isDaemonic);
    const isDeltaDaemonic = hasSlug
      ? (isDaemonicItem && RE_DELTA_DAEMONIC.test(String(item.name || "")))
      : Boolean(tMeta?.isDeltaDaemonic);
    const cStat = e.charBonusStat || (
      (item.system?.aptSource && (t === "talent" || hasSlug) && itemHasMech(item, "beyond-human"))
        ? item.system.aptSource
        : ""
    );
    const cVal = Number(e.charBonusValue) || 0;
    if (cStat && cVal !== 0) {
      if (isDaemonicItem && cStat === "t") {
        if (isDeltaDaemonic) st.daemonicItemDelta += cVal;
        else st.daemonicItemBase = Math.max(st.daemonicItemBase, cVal);
      } else {
        st.traitCharBonus[cStat] = (st.traitCharBonus[cStat] || 0) + cVal;
      }
    }
    if (Array.isArray(e.charBonuses)) {
      for (const cb of e.charBonuses) {
        const cv = Number(cb?.value) || 0;
        if (cb?.stat && cv !== 0) {
          if (isDaemonicItem && cb.stat === "t") {
            if (isDeltaDaemonic) st.daemonicItemDelta += cv;
            else st.daemonicItemBase = Math.max(st.daemonicItemBase, cv);
          } else {
            st.traitCharBonus[cb.stat] = (st.traitCharBonus[cb.stat] || 0) + cv;
          }
        }
      }
    }
    if (Array.isArray(e.charValueBonuses)) {
      for (const cb of e.charValueBonuses) {
        const cv = Number(cb?.value) || 0;
        if (cb?.stat && cv !== 0) {
          st.traitCharValueBonus[cb.stat] = (st.traitCharValueBonus[cb.stat] || 0) + cv;
        }
      }
    }
    // AP от armorMod учитывается через getArmorModEffects на надетой броне (без двойного счёта).
    if (t === "armorMod") {
      const modNm = String(item.name || "");
      st.extraRuneSlots += Number(e.extraRuneSlot) || (RE_RUNE_CHANNELS.test(modNm) ? 1 : 0);
      if (e.sleepInArmor || RE_SLEEP_ARMOR.test(modNm)) st.sleepInArmor = true;
      if (e.grantsPhase || RE_PHASE_WEAVE.test(modNm)) st.armorPhaseActive = true;
      if ((e.chaosMod === "torment" || RE_TORMENT_ROBES.test(modNm)) && !st.appliedTormentStacks && _hasChaosPatron(actor, "slaanesh")) {
        const stacks = Math.min(6, Math.max(0, Number(_getFlag(actor, "warhammer-dbc", "tormentStacks")) || 0));
        if (stacks > 0) {
          const bon = stacks * 5;
          for (const statKey of ["ws", "bs", "s", "ag"]) {
            st.traitCharValueBonus[statKey] = (st.traitCharValueBonus[statKey] || 0) + bon;
          }
          st.appliedTormentStacks = true;
        }
      }
      if ((e.chaosMod === "fury" || RE_FURY_HARNESS.test(modNm)) && _hasChaosPatron(actor, "khorne") && (system.conditions?.frenzied || system.conditions?.frenzy)) {
        st.implantRegen = Math.max(st.implantRegen, 4);
      }
    } else {
      const eArmAll  = Number(e.armourAll) || 0;
      const eNatArm  = Number(e.naturalArmour) || 0;
      const eMachArm = Number(e.machine) || 0;
      if (eNatArm)  st.natArmourAP = Math.max(st.natArmourAP, eNatArm);
      if (eMachArm) st.machineAP   = Math.max(st.machineAP, eMachArm);
      if (eArmAll) {
        if ((t === "trait" || hasSlug) && itemHasMech(item, "natural-armour")) st.natArmourAP = Math.max(st.natArmourAP, eArmAll);
        else if ((t === "trait" || hasSlug) && itemHasMech(item, "machine"))   st.machineAP   = Math.max(st.machineAP, eArmAll);
        else st.traitArmourAll += eArmAll;
      }
      const apAll  = Number(e.apAll)  || 0;
      const apHead = Number(e.apHead) || 0;
      const apBody = Number(e.apBody) || 0;
      const apArms = Number(e.apArms) || 0;
      const apLegs = Number(e.apLegs) || 0;
      const apLeftArm = Number(e.apLeftArm) || 0;
      const apRightArm = Number(e.apRightArm) || 0;
      if (apAll)  { for (let i = 0; i < LOC_KEYS.length; i++) st.traitArmorLoc[LOC_KEYS[i]] += apAll; }
      if (apHead) st.traitArmorLoc.head += apHead;
      if (apBody) st.traitArmorLoc.body += apBody;
      if (apArms) { st.traitArmorLoc.leftArm += apArms; st.traitArmorLoc.rightArm += apArms; }
      if (apLeftArm)  st.traitArmorLoc.leftArm += apLeftArm;
      if (apRightArm) st.traitArmorLoc.rightArm += apRightArm;
      if (apLegs) { st.traitArmorLoc.leftLeg += apLegs; st.traitArmorLoc.rightLeg += apLegs; }
    }
    if (t === "mutation") {
      if (!isDaemonicItem && Number(e.daemonic) > 0) st.daemonicTb += Number(e.daemonic);
      if (Number(e.fearDelta) > 0) st.mutationFearDelta += Number(e.fearDelta);
      if (Number(e.regen) > 0) st.implantRegen = Math.max(st.implantRegen, Number(e.regen));
      if (Number(e.ablativeWounds) > 0) st.mutationAblativeMax += Number(e.ablativeWounds);
      if (Number(e.ablativeRegen) > 0) st.mutationAblativeRegen = Math.max(st.mutationAblativeRegen, Number(e.ablativeRegen));
      if (e.sizeMin !== null && e.sizeMin !== undefined && e.sizeMin !== "") {
        const sm = Number(e.sizeMin);
        if (Number.isFinite(sm)) st.traitSizeMin = st.traitSizeMin === null ? sm : Math.max(st.traitSizeMin, sm);
      }
    }
    // Daemonic (N) абсолютный берёт максимум (напр. Мандрагора 3 + Ночной Демон 6 = 6), а Daemonic (+N) складывается поверх.
    // Для мутаций с fearDelta (напр. «Тёмная Душа»: +1 к Страху, мин. 1) прирост применяется один раз после цикла.
    let fearVal = (t === "mutation" && Number(e.fearDelta) > 0) ? 0 : (Number(e.fearRating) || 0);
    let sVal = Number(e.sizeMod) || 0;
    let isCatSize = false;
    let flyerVal = t !== "armorMod" ? (Number(e.flyer) || 0) : 0;
    let flyerAgMult = t !== "armorMod" ? (Number(e.flyerAgMult) || 0) : 0;
    if (tMeta) {
      if (!fearVal && tMeta.isFear) {
        fearVal = Number(item.system?.rating) || tMeta.fearParsed;
      }
      isCatSize = tMeta.isCatSize;
      if (!sVal && (isCatSize || tMeta.isDeltaSize)) {
        sVal = Number(item.system?.rating) || (tMeta.sizeParsed != null ? tMeta.sizeParsed : 0);
      }
      if (tMeta.isFlyer) {
        if (tMeta.flyerAgMult > 0) {
          flyerAgMult = Math.max(flyerAgMult, tMeta.flyerAgMult);
          flyerVal = 0;
        } else if (!flyerVal) {
          flyerVal = Number(item.system?.rating) || tMeta.flyerParsed;
        }
      }
    }
    if (fearVal) st.traitFearRating = Math.max(st.traitFearRating, fearVal);
    if (sVal) {
      if (isCatSize) {
        st.traitSizeCategory = st.traitSizeCategory === null
          ? sVal
          : (Math.abs(sVal) >= Math.abs(st.traitSizeCategory) ? sVal : st.traitSizeCategory);
      } else {
        st.traitSizeMod += sVal;
      }
    }
    if (e.initMod)     st.traitInitMod   += e.initMod;
    if (e.speedMod)    st.traitSpeedMod  += e.speedMod;
    if (e.woundsBonus) st.traitWoundsBonus += Number(e.woundsBonus) || 0;
    if (flyerVal > 0) st.itemFlyerRating = Math.max(st.itemFlyerRating, flyerVal);
    if (flyerAgMult > 0) st.itemFlyerAgMult = Math.max(st.itemFlyerAgMult, flyerAgMult);
    const rxMod = Number(e.reactionsMod) || Number(e.extraReactions) || 0;
    if (rxMod) st.itemReactionsMod += rxMod;
  }
}
