// module/data/derived/character.mjs
import { IMPROVEMENT_BONUS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { HAEM_STAGES, isHaemonculus } from "../../constants/haemonculus.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { _calcMaxCarry } from "../../helpers/utils.mjs";
import { getArmorModEffects, armorModApForLocation, isActiveGearOrTool, POWER_SYSTEM_ARMOR_TYPES } from "../../combat/armor-mods.mjs";
import { shieldArmorByLocation } from "../../combat/hand-shield.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { fieldModeEffects } from "../../constants/drukhari-armor-fields.mjs";
import { cloneFieldTier } from "../../constants/drukhari-gear.mjs";
import { intoxEffects } from "../../constants/intoxication.mjs";
import { classifyImplant } from "../../constants/body-map.mjs";
import { implantMech, ironModForQuality, resolveImplantEffects } from "../../constants/implant-mechanics.mjs";
import { computePathPassives } from "../../constants/aeldari-paths.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { ANCIENT_MASTERY_RACES } from "../../constants/races.mjs";
import { getHarlequinRoleMask } from "../../constants/harlequin-masques.mjs";
import { manifestProfile } from "../../constants/possession.mjs";
import { vitalCharMods } from "../../constants/vitals.mjs";
import { physiology, effectiveNimble } from "../../helpers/physiology.mjs";
import {
  getAstartesHouseruleMods,
  isExpandedDiseasesEnabled,
  isHelmetlessEnabled,
  isPowerArmourHistoriesEnabled
} from "../../helpers/houserules.mjs";
import {
  isPowerArmourItem,
  isHelmetCapableArmor,
  isHelmetOffEffective,
  isHelmetModSuppressed,
  resolveArmorHistories
} from "../../constants/power-armour-history.mjs";
import { itemHasMech } from "../../constants/mech-slugs.mjs";
import { hasElite } from "../../helpers/elites.mjs";
import { calcMovement } from "./movement.mjs";
import { evaluatePsyEffects } from "../../combat/psy-effects.mjs";
import { actorHomeworldKey, hasHomeworld, homeworldByKey } from "../../constants/homeworlds.mjs";
import { talentFatigueRules } from "../../constants/talent-mechanics.mjs";

/** Феодальный мир («Житие тяжкое»): +1 к S.b для расчёта грузоподъёмности. */
export function feudalCarryBonusForActor(actor) {
  return hasHomeworld(actor, "feudal") ? 1 : 0;
}

/** Добывающий мир («Потом и кровью»): порог Усталости, с которого начинаются штрафы (T.b, мин. 1). */
export function miningFatigueThreshold(actor, tb = null) {
  const tBonus = tb != null
    ? (Number(tb) || 0)
    : (Number(actor?.system?.characteristics?.t?.bonus) || 0);
  return hasHomeworld(actor, "mining") ? Math.max(1, tBonus) : 1;
}

/**
 * Штраф Усталости для броска характеристики/навыка (чистая функция, тестируема в Node).
 * Освобождены: T, Inf, Cor (и не-тесты cog/pf).
 * Добывающий мир («Потом и кровью»): штрафы начинаются лишь при накоплении T.b Усталости (fat < T.b → 0).
 */
export function fatiguePenaltyForActor(actor, charKey, opts = {}) {
  if (!actor?.system) return 0;
  const fatigueExempt = ["t", "inf", "cor", "cog", "pf"];
  const fat = Number(actor.system.fatigue?.value) || 0;
  if (fat < 1) return 0;
  const k = String(charKey ?? "").toLowerCase();
  if (fatigueExempt.includes(k)) return 0;
  // Добывающий мир («Потом и кровью»): штрафы за усталость начинаются лишь при fat >= T.b.
  if (hasHomeworld(actor, "mining")) {
    const tb = Number(actor.system.characteristics?.t?.bonus) || 0;
    if (fat < tb) return 0;
  }
  // Таланты (стр. 67): Tireless — без штрафа на физические тесты;
  // Mental Fortitude — без штрафов, пока Усталость не выше W.b;
  // Liber Noctis (Feast of Fear): при Ужасе сцены 6+ — без штрафов Усталости.
  const rules = talentFatigueRules(actor);
  if (rules.has("tireless") && ["ws", "bs", "s", "ag"].includes(k)) return 0;
  if (rules.has("mentalFortitude") && fat <= (Number(actor.system.characteristics?.wp?.bonus) || 0)) return 0;
  const night = opts.nightFlag ?? globalThis.canvas?.scene?.getFlag?.("warhammer-dbc", "night");
  const actorItems = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  if ((night?.terror || 0) >= 6 + (Number(night?.shift) || 0)
    && actorItems.some(i => i.type === "talent" && /^Feast of Fear\b/i.test(i.name))) return 0;
  return -10;
}

/** Реестр расширений расчёта производных данных персонажа (плагины/модули). */
export const DERIVED_ACTOR_PROVIDERS = [];

/**
 * Зарегистрировать провайдер производных данных персонажа.
 * Повторная регистрация с тем же id заменяет предыдущую. Возвращает функцию снятия.
 */
export function registerDerivedActorProvider(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const idx = DERIVED_ACTOR_PROVIDERS.findIndex(p => p.id === id);
  const entry = { id, fn };
  if (idx >= 0) DERIVED_ACTOR_PROVIDERS[idx] = entry;
  else DERIVED_ACTOR_PROVIDERS.push(entry);
  return () => {
    const i = DERIVED_ACTOR_PROVIDERS.findIndex(p => p.id === id && p.fn === fn);
    if (i >= 0) DERIVED_ACTOR_PROVIDERS.splice(i, 1);
  };
}

// Armour Training (стр. 86): специализация таланта (в имени или поле) по основе слова.
export function armorTrainingFits(t, s, terminator) {
  if (s.drukhari) return /друкх|drukh/.test(t);
  if (terminator && /термин|termin/.test(t)) return true;
  switch (s.armorType) {
    case "power":
    case "terminator":
    case "exosuit":  return /силов|power/.test(t);
    case "carapace": return /панцир|carapace/.test(t);
    case "flak":     return /флак|flak/.test(t);
    case "simple":   return /примит|primitive/.test(t);
    default:         return /экзот|exotic|аспект|aspect|ячеист|mesh/.test(t);
  }
}

function _getFlag(doc, scope, key) {
  if (typeof doc?.getFlag === "function") return doc.getFlag(scope, key);
  const parts = String(key || "").split(".");
  let cur = doc?.flags?.[scope];
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function _findItem(actorItems, items, id) {
  if (!id) return undefined;
  if (typeof actorItems?.get === "function") return actorItems.get(id);
  return items.find(i => i?.id === id || i?._id === id);
}

const CHAOS_PATRON_RE = Object.freeze({
  nurgle:   /\bnurgle\b|нургл/i,
  khorne:   /\bkhorne\b|кхорн/i,
  tzeentch: /\btzeentch\b|тзинч/i,
  slaanesh: /\bslaanesh\b|слаанеш/i
});
const CHAOS_PATRON_ITEM_RE = /покровительств|метк|mark\s+of|посвящ|dedicated|devoted|patron|чемпион|champion|благослов|blessed\s+by|присяг/i;

/** Проверить покровительство бога Хаоса (Nurgle/Khorne/Tzeentch/Slaanesh) по полям актёра и чертам/талантам. */
export function _hasChaosPatron(actor, god) {
  const g = String(god || "").trim().toLowerCase();
  const re = CHAOS_PATRON_RE[g];
  if (!re || !actor) return false;
  const sys = actor.system || {};
  for (const val of [sys.patronGod, sys.patron, sys.chaosGod, sys.allegiance, sys.alignment]) {
    if (val && re.test(String(val))) return true;
  }
  const list = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  for (const it of list) {
    if (!it || (it.type !== "trait" && it.type !== "talent" && it.type !== "mutation")) continue;
    const slug = String(it.system?.slug || "").toLowerCase();
    if (slug === `mark-of-${g}` || slug === `patron-${g}` || slug === `dedicated-${g}`) return true;
    const nm = String(it.name || "");
    if (re.test(nm) && (CHAOS_PATRON_ITEM_RE.test(nm) || it.system?.god === g)) return true;
    if (it.system?.god === g && CHAOS_PATRON_ITEM_RE.test(nm)) return true;
  }
  return false;
}

/** Проверить наличие Природы Дара «Древнее Мастерство» (Азуриане/Иннари/Арлекин/Экзодит или явный трейт/класс). */
export function hasAncientMastery(actor) {
  const sys = actor?.system || {};
  if (ANCIENT_MASTERY_RACES.includes(sys.race)) return true;
  if (sys.psyker?.class === "ancientMastery") return true;
  const list = Array.isArray(actor?.items) ? actor.items : [...(actor?.items?.values?.() ?? actor?.items ?? [])];
  return list.some(i => i?.type === "trait" && /Ancient Mastery|Древнее Мастерство/i.test(String(i.name || "")));
}

/** Расчёт всех производных полей персонажа, демона, демон-принца и NPC. */
export function prepareCharacterData(actor, system = actor.system) {
  const actorType = actor?.type || "character";
  const items = [...(actor?.items || [])];
  const chars = system.characteristics || (system.characteristics = {});
  system.encumbrance ??= { current: 0, max: 0 };
  system.experience  ??= { total: 0, spentChar: 0, spentSkills: 0, spentTalents: 0, spentPsy: 0, spentElite: 0, spentOther: 0, spent: 0, current: 0 };
  system.movement    ??= { halfMove: 0, move: 0, charge: 0, run: 0 };

  if (system.aptitudes && !Array.isArray(system.aptitudes)) {
    system.aptitudes = Object.values(system.aptitudes);
  }
  if (system.advanceTalents && !Array.isArray(system.advanceTalents)) {
    system.advanceTalents = Object.values(system.advanceTalents);
  }
  if (system.paths && !Array.isArray(system.paths)) {
    system.paths = Object.values(system.paths);
  }

  // Расовые замки (Ответвления): Арлекин Cor = 0 (Will of Cegorach), Друкхари Ins = 0 (Druchiiten).
  if (actorType === "character" && system.race === "harlequin" && system.corruption) {
    if (!_getFlag(actor, "warhammer-dbc", "allowCorOverride")) {
      system.corruption.value = 0;
    }
    system.corruption.locked = true;
  } else if (system.corruption && system.corruption.locked) {
    system.corruption.locked = false;
  }
  if (actorType === "character" && system.race === "drukhari" && system.insanity) {
    if (!_getFlag(actor, "warhammer-dbc", "allowInsOverride")) {
      system.insanity.value = 0;
    }
    system.insanity.locked = true;
  } else if (system.insanity && system.insanity.locked) {
    system.insanity.locked = false;
  }

  // Вычисляем бонусы Безумия и Порчи заранее, чтобы формулы поддерживаемых психосил видели актуальные значения.
  system.insanityBonus   = Math.floor((Number(system.insanity?.value)   || 0) / 10);
  system.corruptionBonus = Math.floor((Number(system.corruption?.value) || 0) / 10);

  // ── Модификаторы от активных препаратов ────────────────────────────────
  const drugCharMods = {};
  for (const item of items) {
    if (item.type !== "drug") continue;
    const ae = item.system?.activeEffect;
    if (!ae?.isActive) continue;
    const mods = ae.isAfterEffect
      ? (item.system.afterEffectStatMods || {})
      : (item.system.statMods || {});
    for (const [k, v] of Object.entries(mods)) {
      if (typeof v === "number" && v !== 0) {
        drugCharMods[k] = (drugCharMods[k] || 0) + v;
      }
    }
    if (ae.isAfterEffect && ae.charDamageStat && (ae.charDamageAmount || 0) > 0) {
      const stat = ae.charDamageStat;
      drugCharMods[stat] = (drugCharMods[stat] || 0) - ae.charDamageAmount;
    }
  }
  system.drugCharMods = drugCharMods;

  // ── Предварительный расчёт Пси-Рейтинга для масштабирования поддерживаемых сил ─
  const ancientMastery = hasAncientMastery(actor);
  const psyBasePR = Number(system.psyker?.rating) || 0;
  let psySustainedCost = 0;
  for (const it of items) {
    if (it.type === "psychicPower" && it.system?.isSustained && !it.system?.cycleFree) {
      psySustainedCost += (it.system.sustainCost ?? 1);
    }
  }
  const psyCurPR = ancientMastery
    ? (psyBasePR - psySustainedCost)
    : Math.max(0, psyBasePR - psySustainedCost);
  const psyScaleCurPR = Math.max(0, psyCurPR);
  const preCharBonuses = {};
  for (const [ck, cObj] of Object.entries(chars)) {
    const existingB = Number(cObj?.bonus);
    preCharBonuses[ck] = existingB > 0
      ? existingB
      : Math.floor(((Number(cObj?.base) || 0) + (Number(cObj?.advance) || 0)) / 10) + (Number(cObj?.supernatural) || 0);
  }

  // ── Эффекты от черт (трейтов), имплантов, талантов и сил ─────────────────
  const traitCharBonus = {};
  const traitUnnaturalFloor = {};
  const traitCharValueBonus = {};
  let traitArmourAll = 0;
  let natArmourAP = 0, machineAP = 0;
  const natArmourLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const traitArmorLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const traitTbLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  let bionicArmAutoSide = "right";
  let bionicLegAutoSide = "right";
  let traitFearRating = 0;
  let traitSizeMod = 0;
  let traitSizeCategory = null;
  let traitSizeMin = null;
  let traitInitMod = 0;
  let daemonicTb = 0;
  let traitSpeedMod = 0;
  let traitWoundsBonus = 0;
  let hasFortitudeOmen = false;
  let implantEnergyMax = 0;
  let implantCompBonus = 0;
  const techFocusInstalled = [];
  let psyFlyerRating = 0;
  let itemFlyerRating = 0;
  let itemReactionsMod = 0;
  let psyExtraReactions = 0;
  let psyForceFieldRating = 0;
  let psyForceFieldLabel = "";
  const psySpecialTags = new Set();
  const sustainedSelfPowers = [];
  const corValNow = Number(system.corruption?.value) || 0;
  const saintSuppressed = corValNow > 0 || !!_getFlag(actor, "warhammer-dbc", "saintSuppressed");
  const omenSuppressed  = corValNow > 20 || !!_getFlag(actor, "warhammer-dbc", "omenFrozen");

  for (const item of items) {
    const t = item.type;
    const isActivePower =
      (t === "psychicPower" && item.system?.isSustained) ||
      (t === "techPower" && (item.system?.sustained || item.system?.miracleType === "passive"));
    const modHostArmor = (t === "armorMod" && item.system?.installedOn)
      ? _findItem(actor?.items, items, item.system.installedOn)
      : null;
    const isActiveArmorMod = Boolean(
      modHostArmor &&
      (!modHostArmor.type || modHostArmor.type === "armor") &&
      modHostArmor.system?.equipped &&
      !(item.system?.category === "powerSystem" && !POWER_SYSTEM_ARMOR_TYPES.has(modHostArmor.system?.armorType)) &&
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
      const impFx = resolveImplantEffects(item);

      // Бионическая конечность: +2 AP к этой руке/ноге (при отсутствии явного bodySide — чередуем прав./лев.)
      if (item.system?.category === "bionic") {
        const k = classifyImplant(item.name, item.system?.installed)?.kind;
        const rawSide = _getFlag(item, "warhammer-dbc", "bodySide");
        if (k === "arm" && !impFx.apArms) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (bionicArmAutoSide === side) bionicArmAutoSide = side === "right" ? "left" : "right";
          } else {
            side = bionicArmAutoSide;
            bionicArmAutoSide = side === "right" ? "left" : "right";
          }
          traitArmorLoc[side === "left" ? "leftArm" : "rightArm"] += 2;
        } else if (k === "leg" && !impFx.apLegs) {
          let side;
          if (rawSide === "left" || rawSide === "right") {
            side = rawSide;
            if (bionicLegAutoSide === side) bionicLegAutoSide = side === "right" ? "left" : "right";
          } else {
            side = bionicLegAutoSide;
            bionicLegAutoSide = side === "right" ? "left" : "right";
          }
          traitArmorLoc[side === "left" ? "leftLeg" : "rightLeg"] += 2;
        }
      }

      // Нечисловые метаданные импланта (энергия, компенсаторы, технофокусы)
      const mech = implantMech(item.name, item.system?.category);
      if (mech) {
        const rawQ = String(item.system?.quality || "common").trim().toLowerCase();
        const q = rawQ === "artisan" ? "best" : rawQ;
        if (mech.energyMax) implantEnergyMax += mech.energyMax;
        if (mech.compensator && (mech.compensator[q] ?? 0) > implantCompBonus) {
          implantCompBonus = mech.compensator[q] ?? 0;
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
      if (impFx.fearRating)  traitFearRating = Math.max(traitFearRating, impFx.fearRating);
      if (impFx.sizeMod)     traitSizeMod   += impFx.sizeMod;
      if (impFx.sizeMin > 0) traitSizeMin = Math.max(traitSizeMin ?? -99, impFx.sizeMin);
      if (impFx.initMod)     traitInitMod   += impFx.initMod;
      if (impFx.speedMod)    traitSpeedMod  += impFx.speedMod;
      if (impFx.woundsBonus) traitWoundsBonus += impFx.woundsBonus;
      if (impFx.flyer > 0)   itemFlyerRating = Math.max(itemFlyerRating, impFx.flyer);
      if (impFx.reactionsMod) itemReactionsMod += impFx.reactionsMod;

      continue;
    }

    const e = item.system?.effects || {};

    // Поддерживаемые психосилы (проход 1): модификаторы характеристик; не-хар-к эффекты считаются в проходе 2 на финальных бонусах.
    if (t === "psychicPower") {
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      const preActorView = {
        system: {
          ...system,
          characteristics: Object.fromEntries(
            Object.entries(chars).map(([ck, cObj]) => [ck, { ...(cObj || {}), bonus: preCharBonuses[ck] ?? 0 }])
          )
        }
      };
      const pev = evaluatePsyEffects(item, {
        pr: Number(item.system?.manifestedEPR) || psyScaleCurPR || psyBasePR,
        basePR: psyBasePR,
        currentPR: psyScaleCurPR,
        deg: Number(item.system?.manifestedDoS) || 1,
        actor: preActorView
      });
      for (const cb of pev.charBonuses) {
        traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cb.value;
      }
      for (const cb of pev.charValueBonuses) {
        traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cb.value;
      }
      sustainedSelfPowers.push(item);
      continue;
    }

    const cStat = e.charBonusStat || (itemHasMech(item, "beyond-human") ? item.system?.aptSource : "");
    if (cStat && (e.charBonusValue || 0) !== 0) {
      traitCharBonus[cStat] = (traitCharBonus[cStat] || 0) + e.charBonusValue;
    }
    if (Array.isArray(e.charBonuses)) {
      for (const cb of e.charBonuses) {
        if (cb?.stat && (cb.value || 0) !== 0) {
          traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cb.value;
        }
      }
    }
    if (Array.isArray(e.charValueBonuses)) {
      for (const cb of e.charValueBonuses) {
        if (cb?.stat && (cb.value || 0) !== 0) {
          traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cb.value;
        }
      }
    }
    // AP от armorMod учитывается через getArmorModEffects на надетой броне (без двойного счёта).
    if (t !== "armorMod") {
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
      if (e.apAll)  { for (const k of Object.keys(traitArmorLoc)) traitArmorLoc[k] += e.apAll; }
      if (e.apHead) traitArmorLoc.head += e.apHead;
      if (e.apBody) traitArmorLoc.body += e.apBody;
      if (e.apArms) { traitArmorLoc.leftArm += e.apArms; traitArmorLoc.rightArm += e.apArms; }
      if (e.apLegs) { traitArmorLoc.leftLeg += e.apLegs; traitArmorLoc.rightLeg += e.apLegs; }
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
    if (t !== "armorMod" && Number(e.flyer) > 0) itemFlyerRating = Math.max(itemFlyerRating, Number(e.flyer) || 0);
    if (e.reactionsMod) itemReactionsMod += Number(e.reactionsMod) || 0;
  }
  // ── Хоумрул «Расширенные Болезни» (только при включённом тумблере мира) ───
  let diseaseAcrobaticsMod = 0;
  let diseaseApAllPenalty = 0;
  let diseaseFearless = false;
  const diseaseNotes = [];
  const isNurglePatron = isExpandedDiseasesEnabled() ? _hasChaosPatron(actor, "nurgle") : false;
  if (isExpandedDiseasesEnabled()) {
    for (const item of items) {
      if (item.type !== "disease" || item.system?.active !== true) continue;
      const nm = String(item.name || "");
      const isHrDis = item.system?.houserule === "expandedDiseases";
      if (!isHrDis && !/Бесконечное Нагноение|Ползучая Оспа|Ооазепокс|Цветение/i.test(nm)) continue;

      // Бесконечное Нагноение: +5 T и +5 макс. Ран (даже для последователей Нургла).
      if (/Бесконечное Нагноение/i.test(nm)) {
        traitCharValueBonus.t = (traitCharValueBonus.t || 0) + 5;
        traitWoundsBonus += 5;
        diseaseNotes.push(`Бесконечное Нагноение: +5 T, +5 Ран${isNurglePatron ? " (дар Нургла)" : ""}`);
      }
      // Ползучая Оспа (не-Нургл): −1 SPD.
      if (/Ползучая Оспа/i.test(nm) && !isNurglePatron) {
        traitSpeedMod -= 1;
        diseaseNotes.push("Ползучая Оспа: −1 SPD");
      }
      // Ооазепокс (не-Нургл): +20 к Акробатике.
      if (/Ооазепокс/i.test(nm) && !isNurglePatron) {
        diseaseAcrobaticsMod += 20;
        diseaseNotes.push("Ооазепокс: +20 Акробатика");
      }
      // Цветение: эффекты и дары по штамму (item.system.strain).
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

  // ── Хоумрул усиления Астартес (включается отдельно по 4 тумблерам в настройках) ─
  const hrAstartes = actorType === "character" ? getAstartesHouseruleMods(actor) : { active: false, reactions: 0, unAg: 0, init: 0, wounds: 0 };
  system.houseruleMods = hrAstartes;
  system.houseruleWoundsBonus = hrAstartes.wounds;

  // ── Одержимый: авто-эффекты Проявления (DoomBC 129-132) ─────────────────
  system.possessionActive = null;
  if (system.possessed && system.possession?.manifested && system.alignment === "heretic") {
    const cor  = system.corruption?.value ?? 0;
    const corB = Math.floor(cor / 10);
    const prof = manifestProfile(cor);
    const applied = [];
    traitCharBonus.s = (traitCharBonus.s || 0) + prof.unnaturalS;
    traitCharBonus.t = (traitCharBonus.t || 0) + prof.daemonic;
    daemonicTb += prof.daemonic;
    traitFearRating = Math.max(traitFearRating, prof.fear);
    applied.push(`Unnatural S +${prof.unnaturalS}`, `Daemonic ${prof.daemonic} (T.b)`, `Fear ${prof.fear}`);
    const giftNames = new Set(items.filter(i => i.type === "talent").map(i => i.name));
    const hasGift = (n) => giftNames.has(`Дар: ${n}`);
    if (hasGift("Панцирь"))               { traitArmourAll += corB; applied.push(`Панцирь: Natural Armour ${corB}`); }
    if (hasGift("Гигант"))                { traitSizeMod += 1; traitCharValueBonus.s = (traitCharValueBonus.s || 0) + 10; applied.push("Гигант: +1 Размер, +10 S"); }
    if (hasGift("Демоническая Скорость")) { const a = Math.floor(corB / 2); traitCharBonus.ag = (traitCharBonus.ag || 0) + a; applied.push(`Демон. Скорость: Unnatural A +${a}`); }
    system.possessionActive = { prof, corB, applied };
  }

  // ── Гемункул: прибавки открытых ступеней (0–5) ────────────────────────
  if (actorType === "character" && isHaemonculus(actor)) {
    const hStage = Math.max(0, Math.min(5, Number(system.haemonculus?.stage) || 0));
    let hUnI = 0, hFear = 0;
    for (const st of HAEM_STAGES) {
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

  // ── Клонирующее Поле и Голо-Поле Эльдар ──────────────────────────────
  {
    const cf = items.find(i => itemHasMech(i, "clone-field") && i.system?.worn !== false);
    system.cloneField = cf
      ? cloneFieldTier(cf.system?.availability ?? 2, cf.system?.quality)
      : null;
    const hf = items.find(i => itemHasMech(i, "holo-field") && i.system?.worn !== false && i.system?.equipped !== false);
    system.holoField = hf ? { dodgeBonus: 20, rangedPenalty: -20, name: hf.name } : null;
  }

  // ── Физиология (Астартес) ─────────────────────────────────────────────
  const phys = actorType === "character" ? physiology(actor) : null;
  if (phys?.astartes) {
    traitCharBonus.s = (traitCharBonus.s || 0) + phys.delta.s;
    traitCharBonus.t = (traitCharBonus.t || 0) + phys.delta.t;
    traitSizeMod    += phys.delta.size;
    for (const [k, v] of Object.entries(phys.muts?.val || {})) traitCharValueBonus[k] = (traitCharValueBonus[k] || 0) + v;
    traitInitMod    += phys.muts?.init || 0;
  }
  if (hrAstartes.unAg) {
    traitCharBonus.ag = (traitCharBonus.ag || 0) + hrAstartes.unAg;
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
  system.nimble = effectiveNimble(actor, phys || physiology(actor));

  const hasTermOrExo = items.some(i => {
    if (i.type !== "armor" || !i.system?.equipped) return false;
    const s = i.system;
    return s.armorType === "terminator" || s.armorType === "exosuit"
      || s.apSecond?.kind === "super"
      || /терминатор|экзо[\s-]?костюм|terminator|exo[\s-]?suit/i.test(String(i.name || ""));
  });
  const effMachineAP = hasTermOrExo ? Math.min(3, machineAP) : machineAP;
  // Развалина Друкхари (Wrack's Body, Ответвления #131): броня Machine и Natural Armour складывается.
  const stacksNatAndMachine = system.subrace === "wrack"
    || items.some(i => i.type === "trait" && (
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
  system.traitCharBonus      = traitCharBonus;
  system.daemonicTb          = daemonicTb;
  system.traitCharValueBonus = traitCharValueBonus;
  const clawFear = Number(_getFlag(actor, "warhammer-dbc", "nlClaw.fearBonus")) || 0;
  const applyClawFear = (base) => (clawFear > 0 ? Math.max(base, Math.min(4, base + clawFear)) : base);
  system.fearRating     = applyClawFear(traitFearRating);
  system.talentInitMod  = traitInitMod;
  system.traitSpeedMod  = traitSpeedMod;

  // ── Пассивные авто-бонусы от Путей Аэльдари ─────────────────────────────
  const pathPassives = computePathPassives(system.paths);
  system.pathCharBonus = pathPassives.charBonus;

  // ── Бонусы от надетой брони к характеристикам и особенностям силовой брони ──
  const armorCharBonus = { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0 };
  let armorMaxAg = Infinity;
  let hasAuramite = false;
  let armorUnS = 0, armorSize = null;
  let armorStripUnnaturalAg = false;
  let armorCarrySBonus = 0;
  let armorModFlyer = 0;
  let armorNoRun = false;
  let armorNoMove = false;
  let armorNoDodge = false;
  let armorHaywireReduce = 0;
  const armorModFxByArmor = new Map();
  const helmetlessEnabled = isHelmetlessEnabled();
  const historiesEnabled  = isPowerArmourHistoriesEnabled();
  const paHistoriesByArmor = new Map();
  let paInitMod = 0, paFearRating = 0, paMeleeFearBonus = 0;
  let paCohesionMod = 0, paCritDamageBonus = 0, paHordeMagBonus = 0;
  let paFearless = false, paHelmetOff = false, paPowerHelmetOff = false;
  let paHasHelmetCapable = false, paEquippedId = "", paPowerArmorId = "";
  let paPristineActive = false, paPristineSoiled = false;
  let paHeroTranceMode = "", paUnknownRoll = 0;
  let paHasPristine = false, paHasHeroSpirit = false, paHasUnknownOrigin = false;
  const paEntries = [], paActiveStates = [], paNotes = [];

  const trainings = items.filter(i => itemHasMech(i, "armour-training"))
    .map(i => `${i.name} ${i.system?.specialization || ""}`.toLowerCase());
  const gracefulGiant = items.some(i => itemHasMech(i, "graceful-giant"));
  for (const item of items) {
    if (item.type !== "armor" || !item.system?.equipped) continue;
    const s = item.system;
    const itemId = item.id ?? item._id ?? "";
    const isPower = isPowerArmourItem(item);
    const isHelmetCap = isHelmetCapableArmor(item);
    const itemHelmetOff = isHelmetOffEffective(item, { enabled: helmetlessEnabled });

    if (isPower && !paPowerArmorId) paPowerArmorId = itemId;
    if (isHelmetCap) {
      paHasHelmetCapable = true;
      if (!paEquippedId || isPower) paEquippedId = itemId;
    }
    if (itemHelmetOff) {
      paHelmetOff = true;
      if (isPower) paPowerHelmetOff = true;
    }

    if (historiesEnabled && isPower) {
      const h = resolveArmorHistories(actor, item, { enabled: true, helmetOff: itemHelmetOff });
      paHistoriesByArmor.set(item, h);
      if (h.active) {
        for (const ck of Object.keys(armorCharBonus)) {
          armorCharBonus[ck] += h.charValueBonus[ck] || 0;
        }
        paInitMod         += h.initMod;
        paFearRating      += h.fearRating;
        paMeleeFearBonus  += h.meleeFearBonus;
        paCohesionMod     += h.cohesionMod;
        paCritDamageBonus += h.critDamageBonus;
        paHordeMagBonus   += h.hordeMagBonus;
        if (h.fearless) paFearless = true;
        if (h.pristineActive) paPristineActive = true;
        if (h.pristineSoiled) paPristineSoiled = true;
        if (h.heroTranceMode) paHeroTranceMode = h.heroTranceMode;
        if (h.unknownRoll) paUnknownRoll = h.unknownRoll;
        for (const e of h.entries) {
          paEntries.push({ ...e, armorId: itemId, armorName: item.name || "" });
          if (e.id === "pristine") paHasPristine = true;
          if (e.id === "heros_spirit") paHasHeroSpirit = true;
          if (e.id === "unknown_origin") paHasUnknownOrigin = true;
        }
        for (const st of h.activeStates) paActiveStates.push({ ...st, armorId: itemId });
        paNotes.push(...h.notes);
      }
    }

    if (s.auramite) hasAuramite = true;
    armorCharBonus.s  += s.strengthBonus || 0;
    armorCharBonus.wp += s.wpBonus       || 0;
    const aFx = getArmorModEffects(actor, item);
    armorModFxByArmor.set(item, aFx);
    const terminator = s.armorType === "terminator" || s.armorType === "exosuit" || (s.armorType === "power" && s.apSecond?.kind === "super");
    const trained = trainings.some(t => armorTrainingFits(t, s, terminator));
    const giant   = gracefulGiant && terminator;
    // В листах и пресетах maxAgility <= 0 / пусто означает «без ограничения Ловкости» (100).
    const rawMaxAg = (s.maxAgility === undefined || s.maxAgility === null || s.maxAgility === "") ? 100 : Number(s.maxAgility);
    const baseMaxAg = (Number.isFinite(rawMaxAg) && rawMaxAg > 0) ? rawMaxAg : 100;
    let cap = baseMaxAg + (qualityEffects(item).auto.maxAgiMod || 0)
              + (aFx.maxAgilityMod || 0)
              + (trained ? 10 : 0) + (giant ? 10 : 0);
    if (aFx.maxAgilityCap > 0) cap = Math.min(cap, aFx.maxAgilityCap);
    if (cap < 100) armorMaxAg = Math.min(armorMaxAg, Math.max(0, cap));
    if (aFx.stripUnnaturalAg) armorStripUnnaturalAg = true;
    armorCarrySBonus   += aFx.carrySBonus || 0;
    armorModFlyer       = Math.max(armorModFlyer, aFx.flyer || 0);
    if (aFx.noRun)        armorNoRun = true;
    if (aFx.noMove)       armorNoMove = true;
    if (aFx.noDodge)      armorNoDodge = true;
    armorHaywireReduce += aFx.haywireReduce || 0;
    const pen = Math.max(0, (Number(s.agPenalty) || 0) - (trained ? 5 : 0) - (giant ? 10 : 0));
    armorCharBonus.ag -= pen;
    armorUnS = Math.max(armorUnS, Number(s.unS) || 0);
    if (Number(s.sizeMin) > 0) armorSize = Math.max(armorSize ?? -99, Number(s.sizeMin));
  }
  const baseFearRating = traitFearRating;
  if (paInitMod) {
    traitInitMod += paInitMod;
    system.talentInitMod = traitInitMod;
  }
  if (paFearRating > 0) {
    traitFearRating = Math.min(4, traitFearRating + paFearRating);
    system.fearRating = applyClawFear(traitFearRating);
  }
  system.powerArmour = {
    equippedId: paEquippedId,
    powerArmorId: paPowerArmorId,
    hasPowerArmour: Boolean(paPowerArmorId),
    hasHelmetCapable: paHasHelmetCapable,
    helmetOff: paHelmetOff,
    powerHelmetOff: paPowerHelmetOff,
    helmetlessEnabled,
    historiesEnabled,
    histories: paEntries,
    activeStates: paActiveStates,
    initMod: paInitMod,
    fearRating: paFearRating,
    meleeFearBonus: paMeleeFearBonus,
    cohesionMod: paCohesionMod,
    critDamageBonus: paCritDamageBonus,
    hordeMagBonus: paHordeMagBonus,
    fearless: paFearless,
    pristineActive: paPristineActive,
    pristineSoiled: paPristineSoiled,
    heroTranceMode: paHeroTranceMode,
    unknownRoll: paUnknownRoll,
    hasPristine: paHasPristine,
    hasHeroSpirit: paHasHeroSpirit,
    hasUnknownOrigin: paHasUnknownOrigin,
    notes: paNotes
  };
  system.armorCharBonus = armorCharBonus;
  system.armorMaxAg = Number.isFinite(armorMaxAg) ? armorMaxAg : null;
  system.armorStripUnnaturalAg = armorStripUnnaturalAg;
  system.armorUnS = armorUnS;
  system.auramite = hasAuramite;

  // ── Характеристики ────────────────────────────────────────────────────
  const charDamage = system.charDamage || {};
  const vitalMods = actorType === "character" ? vitalCharMods(system.vitals) : {};
  for (const [key, char] of Object.entries(chars)) {
    const impBonus = IMPROVEMENT_BONUS[char.improvement] || 0;
    const drugMod  = drugCharMods[key] || 0;
    const traitMod = (key === "s" && armorUnS > 0) ? Math.max(traitCharBonus.s || 0, armorUnS) : (traitCharBonus[key] || 0);
    const pathMod  = pathPassives.charBonus[key] || 0;
    const armorMod = armorCharBonus[key] || 0;
    const valueMod = traitCharValueBonus[key] || 0;
    const dmgMod   = charDamage[key] || 0;
    const vitalMod = vitalMods[key] || 0;
    char.drugMod    = drugMod;
    char.charDamage = dmgMod;
    char.vitalMod   = vitalMod;
    char.total   = (char.base || 0) + (char.advance || 0) + impBonus + drugMod + armorMod + valueMod - dmgMod - vitalMod;
    char.uncapped = char.total;
    if (char.total < 0) char.total = 0;
    if (key !== "inf" && char.total > 100) char.total = 100;
    if (key === "ag" && system.armorMaxAg != null && char.total > system.armorMaxAg) {
      char.armorCapped = char.total;
      char.total = system.armorMaxAg;
    }
    const stripUnAg = key === "ag" && armorStripUnnaturalAg;
    char.bonus = Math.floor(char.total / 10) + (stripUnAg ? 0 : ((char.supernatural || 0) + traitMod + pathMod));
  }

  // ── Интоксикация ──────────────────────────────────────────────────────
  if (actorType === "character") {
    const tb = chars.t?.bonus || 0;
    system.intoxication = intoxEffects(system.toxicity, tb);
    const cm = system.intoxication.fx.charMod;
    if (cm) {
      for (const [key, c] of Object.entries(chars)) {
        c.total = Math.max(0, (c.total || 0) + cm);
        const trB = (key === "s" && armorUnS > 0) ? Math.max(traitCharBonus.s || 0, armorUnS) : (traitCharBonus[key] || 0);
        const stripUnAg = key === "ag" && armorStripUnnaturalAg;
        c.bonus = Math.floor(c.total / 10) + (stripUnAg ? 0 : ((c.supernatural || 0) + trB + (pathPassives.charBonus[key] || 0)));
      }
    }
  } else {
    system.intoxication = null;
  }

  // Гемункул: бонус к Ранам и Регенерации от финального I.b (учитывая интоксикацию).
  if (system.haemActive?.stage >= 1) {
    const ib = Math.max(0, chars.int?.bonus || 0);
    system.haemActive.woundBonus = ib;
    system.haemActive.regen      = Math.ceil(ib / 2);
  }

  // Проход 2 оценки поддерживаемых психосил на финальных бонусах характеристик (с полным сбросом).
  let psyArmourAll = 0;
  let psyInitMod = 0;
  let psySpeedMod = 0;
  let psyWoundsBonus = 0;
  let psyFearRating = 0;
  let psySizeMod = 0;
  psyFlyerRating = 0;
  psyExtraReactions = 0;
  psyForceFieldRating = 0;
  psyForceFieldLabel = "";
  psySpecialTags.clear();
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
  if (psyArmourAll) traitArmourAll += psyArmourAll;
  if (psyInitMod) {
    traitInitMod += psyInitMod;
    system.talentInitMod = traitInitMod;
  }
  if (psySpeedMod) {
    traitSpeedMod += psySpeedMod;
    system.traitSpeedMod = traitSpeedMod;
  }
  if (psySizeMod) traitSizeMod += psySizeMod;
  if (psyFearRating > 0) {
    const combinedFear = Math.max(baseFearRating, psyFearRating);
    traitFearRating = paFearRating > 0 ? Math.min(4, combinedFear + paFearRating) : combinedFear;
    system.fearRating = applyClawFear(traitFearRating);
  }
  if (psyWoundsBonus) traitWoundsBonus += psyWoundsBonus;

  const haemWoundsBonus = system.haemActive?.woundBonus || 0;
  const woundsBonusTotal = traitWoundsBonus + hrAstartes.wounds + haemWoundsBonus;
  system.traitWoundsBonus = traitWoundsBonus;
  system.woundsBonusTotal = woundsBonusTotal;
  if (system.wounds && (woundsBonusTotal !== 0 || actor?._source?.system?.wounds?.max != null)) {
    const baseW = Number(actor?._source?.system?.wounds?.max ?? system.wounds.max) || 0;
    system.wounds.max = Math.max(0, baseW + woundsBonusTotal);
  }

  system.psyFlyerRating = psyFlyerRating;
  system.psyExtraReactions = psyExtraReactions;
  // Реакции от активного снаряжения/инструментов (effects.reactionsMod): идемпотентно добавляем в system.extraReactions.
  const prevItemReactions = Number(system._itemReactionsApplied) || 0;
  if (typeof system.extraReactions === "object" && system.extraReactions !== null) {
    const baseR = Math.max(0, (Number(system.extraReactions.base) || 0) - prevItemReactions);
    system.extraReactions = { ...system.extraReactions, base: Math.max(0, baseR + itemReactionsMod) };
  } else {
    const baseR = Math.max(0, (Number(system.extraReactions) || 0) - prevItemReactions);
    if (baseR + itemReactionsMod > 0 || prevItemReactions > 0) {
      system.extraReactions = Math.max(0, baseR + itemReactionsMod);
    }
  }
  system._itemReactionsApplied = itemReactionsMod;
  system.itemReactionsMod = itemReactionsMod;
  const psyFF = psyForceFieldRating > 0
    ? { rating: psyForceFieldRating, label: psyForceFieldLabel || "Пси-щит" }
    : null;
  system.psyForceField = psyFF;
  system.derived ??= {};
  system.derived.psyForceField = psyFF;
  system.psySpecialTags = [...psySpecialTags];

  if (system.corruption) {
    system.corruption.limit = 100 + (pathPassives.corLimit || 0);
  }
  // Экзодит (Ответвления #3298): порог Безумия 120 (но не Порчи).
  const isExodite = system.race === "exodite"
    || (system.race === "ynnari" && system.ynnariPast === "exodite")
    || items.some(i => i.type === "trait" && /^Exodite\s*(\/|$)|^Экзодит\s*$/i.test(String(i.name || "").trim()));
  if (system.insanity) {
    system.insanity.limit = isExodite ? 120 : 100;
  }

  // Порог Усталости = T.b + W.b (с Mental Fortitude: T.b + 2×W.b; со Знамением Стойкости: +T.b).
  // Добывающий мир («Потом и кровью»): штрафы начинаются при накоплении T.b Усталости.
  if (system.fatigue) {
    const hasMentalFort = items.some(i => itemHasMech(i, "mental-fortitude"));
    const tbF = chars.t?.bonus ?? 0;
    const wbF = chars.wp?.bonus ?? 0;
    system.fatigue.max = Math.max(0, tbF + wbF * (hasMentalFort ? 2 : 1) + (hasFortitudeOmen ? tbF : 0));
    system.fatigue.penaltyThreshold = miningFatigueThreshold(actor, tbF);
  }

  if (system.deadMight) {
    system.deadMight.max = Math.max(0, (chars.wp?.bonus ?? 0) * 3);
    if ((system.deadMight.value ?? 0) > system.deadMight.max) {
      system.deadMight.value = system.deadMight.max;
    }
  }

  // ── Очки Судьбы / Очки Веры / Бесчестья / Боли ──────────────────────────
  system.painActive   = false;
  system.fateMaxAuto  = false;
  system.hasTrueFaith = items.some(i => itemHasMech(i, "true-faith"));
  // Книга Трона Revised (гл. I, VI, Приложение): 3 Очка Веры от True Faith — ОТДЕЛЬНАЯ шкала!
  if (!system.faithPoints || typeof system.faithPoints !== "object") system.faithPoints = { value: 0, max: 0 };
  system.faithPoints.max = system.hasTrueFaith ? 3 : 0;
  system.faithPoints.value = Math.max(0, Math.min(system.faithPoints.max, Number(system.faithPoints.value) || 0));
  system.faithFateBonus = 0;
  if (system.fate && system.race !== "drukhari") {
    let base = actor?._source?.system?.fate?.max ?? system.fate.max ?? 0;
    const corNow = Number(system.corruption?.value) || 0;
    const saintSup = corNow > 0 || !!_getFlag(actor, "warhammer-dbc", "saintSuppressed");
    const burned = Math.max(0, Number(system.fate?.burned) || 0);
    const fateMaxMod = Number(_getFlag(actor, "warhammer-dbc", "fateMaxMod")) || 0;
    let computedMax = base;
    if (isAeldariBranch(system.race)) {
      // Канон Аэльдари (Азуриане, Экзодиты, Арлекины, Иннари): базово 1 Очко Судьбы
      // (не привязано к Inf.b и не получает имперский штраф −1 при Порче 40+ из Книги Трона).
      const aelBase = Math.max(1, Number(actor?._source?.system?.fate?.base ?? system.fate?.base) || 1);
      const aelTouched = items
        .filter(i => itemHasMech(i, "touched-by-fate")
          || (i.type === "talent" && /Touched by the Fate|Избранный Судьбой/i.test(String(i.name || ""))))
        .reduce((best, i) => Math.max(best, Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
      const echoOfFate = Math.min(6, items
        .filter(i => (i.type === "talent" || i.type === "trait") && /Echo of Fate|Эхо Судьбы/i.test(String(i.name || "")))
        .reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating) || 1), 0));
      const eldanarFate = (system.subrace === "eldanar"
        || items.some(i => i.type === "trait" && /Blood of Eldanesh|Кровь Эльданеша/i.test(String(i.name || "")))) ? 1 : 0;
      const altansarFate = system.world === "altansar" ? 1 : 0;
      const crowSpiritsFate = (system.band === "crowSpirits" || system.band === "ravenSpirits") ? -2 : 0;
      const gazeOfFate = (/Аэльдарии|Aeldarii/i.test(String(system.archetype || ""))
        || items.some(i => i.type === "trait" && /Gaze of Fate|Взор Судьбы|Just Civilian|Просто Гражданский/i.test(String(i.name || "")))) ? 1 : 0;
      const eternalExile = (/^Изгнанник(?=$|[\s(/:—–-])|Eternal Exile/i.test(String(system.archetype || ""))
        || items.some(i => i.type === "trait" && /Eternal Exile|Вечное Изгнание/i.test(String(i.name || "")))) ? 1 : 0;
      computedMax = Math.max(0, aelBase + aelTouched + echoOfFate + eldanarFate + altansarFate + crowSpiritsFate + gazeOfFate + eternalExile);
    } else if (system.alignment === "loyalist") {
      // Touched by the Fate не складывается из нескольких источников — берётся максимум (Книга Трона Revised, гл. I, стр. 9).
      let touched = items.filter(i => itemHasMech(i, "touched-by-fate") && !(_getFlag(i, "warhammer-dbc", "saintNature") && saintSup))
        .reduce((best, i) => Math.max(best, Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
      // Фолбэк для старых листов Живого Святого без черты Touched by the Fates (+5) — без двойного сложения.
      if ((Number(system.sainthood) || 0) >= 3 && !saintSup) touched = Math.max(touched, 5);
      // Независимые бонусы +1 (Кровь Святого, Золотая Кровь, Blessed при Cor ≤ 20) — суммарно не более +2.
      const goldBlood = items.some(i => itemHasMech(i, "golden-blood")) ? 1 : 0;
      const saintBlood = (system.subrace === "saintBlood" || items.some(i => itemHasMech(i, "saint-blood"))) ? 1 : 0;
      const blessed = (corNow <= 20 && items.some(i => itemHasMech(i, "blessed"))) ? 1 : 0;
      const indepCap = Math.min(2, goldBlood + saintBlood + blessed);
      computedMax = Math.max(base, (chars.inf?.bonus ?? 0) + touched + indepCap);
      // Знак Скверны «Тень на душе» (Cor 40+): −1 к максимуму Очков Судьбы (до минимума 1, стр. 194).
      if (corNow >= 40) computedMax = Math.max(1, computedMax - 1);
    } else {
      const heir = system.subrace === "heir" ? 1 : 0;
      const stepchild = (system.race === "beastman" && system.subrace !== "tzaangor") ? 1 : 0;
      const blunted = items.filter(i => itemHasMech(i, "blunted"))
        .reduce((m, i) => Math.max(m, Number(i.system?.rating) || Number(String(i.name).match(/\((\d+)\)/)?.[1]) || 1), 0);
      const calcInfMax = Math.max(1, (chars.inf?.bonus ?? 0) + heir - stepchild - blunted);
      base = Math.max(base, calcInfMax);
      const blessed = items.some(i => itemHasMech(i, "blessed")) ? 1 : 0;
      computedMax = base + blessed;
    }
    // Постоянные штрафы/модификаторы (сжигание Очков Судьбы и «Пустая Оболочка» Некрокузнеца Стадий 3/5)
    // применяются ПОСЛЕ расчёта базы, чтобы авто-порог от Inf.b их не откатывал.
    let finalMax = computedMax;
    if (fateMaxMod !== 0) {
      const modFloor = (finalMax > 0 && fateMaxMod < 0) ? 1 : 0;
      finalMax = Math.max(modFloor, finalMax + fateMaxMod);
    }
    if (burned > 0) {
      finalMax = Math.max(0, finalMax - burned);
    }
    system.fate.max = Math.max(0, finalMax);
  }
  if (system.race === "drukhari" && system.fate) {
    const wb = chars.wp?.bonus ?? 0;
    const bottomless = Math.min(3, items
      .filter(i => itemHasMech(i, "bottomless-soul"))
      .reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating) || 1), 0));
    const touchedPain = items
      .filter(i => itemHasMech(i, "touched-by-fate")
        || (i.type === "talent" && /Touched by the Fate|Избранный Судьбой/i.test(String(i.name || ""))))
      .reduce((sum, i) => sum + 2 * (Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
    const psyPain = system.isPsyker ? 2 * (Number(system.psyker?.rating) || 0) : 0;
    const archMult = (/Архонт|Archon|Повелитель Боли|Master of Pain/i.test(String(system.archetype || ""))
      || hasElite(actor, /Архонт|Archon|Повелитель Боли|Master of Pain/i)) ? 2 : 1;
    system.fate.max = Math.max(0, (wb * (1 + bottomless) + touchedPain + psyPain) * archMult);
    if ((system.fate.value ?? 0) > system.fate.max) system.fate.value = system.fate.max;
    system.painActive  = true;
    system.fateMaxAuto = true;
  }

  system.fieldProtective = null;
  system.fieldNimble     = null;
  system.fieldBlunted    = null;
  system.fieldPsyMod     = null;
  system.fieldShield     = null;

  const tb = chars.t?.bonus ?? 0;

  // ── Броня ─────────────────────────────────────────────────────────────
  const armorFromItems = {
    head: 0, body: 0,
    leftArm: 0, rightArm: 0,
    leftLeg: 0, rightLeg: 0
  };
  const LOCS = Object.keys(armorFromItems);
  const armorNoSoft = Object.fromEntries(LOCS.map(k => [k, 0]));
  const armorNoCond = Object.fromEntries(LOCS.map(k => [k, 0]));
  const armorFlak   = Object.fromEntries(LOCS.map(k => [k, 0]));
  const armorPrim   = Object.fromEntries(LOCS.map(k => [k, 0]));
  const armorSuper  = Object.fromEntries(LOCS.map(k => [k, 0]));
  const armorRear   = {};
  const SECOND_KEY  = { head: "head", body: "body", leftArm: "arms", rightArm: "arms", leftLeg: "legs", rightLeg: "legs" };

  const armorVsType = { energy: 0, impact: 0, rending: 0, blast: 0 };
  const armorVsSub  = { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0, warp: 0 };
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
  const armorQualityMods = { agiMod: 0, jointApBonus: 0, jointAimMod: 0, visorAP: 0 };
  const hasArmourMonger = items.some(i => itemHasMech(i, "armour-monger"));

  for (const item of items) {
    if (item.type !== "armor" || !item.system?.equipped) continue;
    const s = item.system;
    const itemHelmetOff = isHelmetOffEffective(item, { enabled: helmetlessEnabled });
    const hist = paHistoriesByArmor.get(item) || null;
    const aFx = armorModFxByArmor.get(item) || getArmorModEffects(actor, item);
    const qArmor = qualityEffects(item).auto;
    const isHardenedSkin = system.haemActive?.hardenedSkinAP > 0 && itemHasMech(item, "hardened-skin");
    const ap = {};
    for (const k of LOCS) {
      if (k === "head" && itemHelmetOff) {
        ap[k] = 0;
        continue;
      }
      const rawBaseK = Number(s[k]) || 0;
      const baseK = (isHardenedSkin && rawBaseK > 0) ? system.haemActive.hardenedSkinAP : rawBaseK;
      const locMod = armorModApForLocation(aFx, k);
      const modEff = baseK > 0 ? locMod : Math.max(0, locMod - (aFx.apAll || 0));
      const qAdd = (baseK > 0 && qArmor.apAll) ? qArmor.apAll : 0;
      const mongerAdd = (baseK > 0 && hasArmourMonger) ? 2 : 0;
      const histAdd = (baseK > 0 && hist?.active)
        ? (Number(hist.apAll) || 0) + (Number(hist.apZones?.[SECOND_KEY[k]]) || 0)
        : 0;
      let apK = Math.max(0, baseK + modEff + qAdd + mongerAdd + histAdd);
      if (aFx.apMult && aFx.apMult !== 1) {
        apK = Math.max(0, Math.round(apK * aFx.apMult));
      }
      ap[k] = apK;
    }
    if (qArmor.agiTestMod) armorQualityMods.agiMod = Math.min(armorQualityMods.agiMod, qArmor.agiTestMod);
    if (qArmor.apJoints)   armorQualityMods.jointApBonus = Math.max(armorQualityMods.jointApBonus, qArmor.apJoints);
    if (s.quality === "good" || s.quality === "best") armorQualityMods.jointAimMod = Math.min(armorQualityMods.jointAimMod, -10);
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

    armorVsType.energy  += aFx.vs.energy;
    armorVsType.impact  += aFx.vs.impact;
    armorVsType.rending += aFx.vs.rending;
    armorVsType.blast   += aFx.vs.blast;

    armorVsSub.El += aFx.vsSub?.El || 0;
    armorVsSub.Ls += aFx.vsSub?.Ls || 0;
    armorVsSub.Fl += aFx.vsSub?.Fl || 0;
    armorVsSub.Cr += aFx.vsSub?.Cr || 0;
    armorVsSub.Fr += aFx.vsSub?.Fr || 0;
    if ((aFx.vsSub?.warp || 0) > 0) {
      armorVsSub.warp += aFx.vsSub.warp;
      armorHasVsSubWarp = true;
      if (!aFx.vsSubWarpTorsoOnly) armorVsSubWarpTorsoOnly = false;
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
    const put = (acc) => {
      if (s.stacks) { for (const k of LOCS) acc[k] += ap[k]; }
      else          { for (const k of LOCS) acc[k] = Math.max(acc[k], ap[k]); }
    };
    put(armorFromItems);
    if (!props.includes("soft"))       put(armorNoSoft);
    if (!props.includes("conductive")) put(armorNoCond);
    if (props.includes("flak")) for (const k of LOCS) armorFlak[k] = Math.max(armorFlak[k], ap[k]);
    if (props.includes("primitive") && !qArmor.losesPrimitive) put(armorPrim);
    const ap2 = s.apSecond || {};
    if (ap2.kind === "super") for (const k of LOCS) {
      if (k === "head" && itemHelmetOff) continue;
      armorSuper[k] = Math.max(armorSuper[k], Number(ap2[SECOND_KEY[k]]) || 0);
    }
    if (aFx.superAP > 0) for (const k of LOCS) {
      if (k === "head" && itemHelmetOff) continue;
      if (ap[k] > 0) armorSuper[k] = Math.max(armorSuper[k], aFx.superAP);
    }
    if (ap2.kind === "rear") for (const k of LOCS) {
      if (k === "head" && itemHelmetOff) {
        armorRear[k] = armorRear[k] ?? 0;
        continue;
      }
      armorRear[k]  = Math.max(armorRear[k] ?? 0, (Number(ap2[SECOND_KEY[k]]) || 0) + (ap[k] - (Number(s[k]) || 0)));
    }
  }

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
    rightLeg: Math.max(0, wornAP("rightLeg") + (shieldAP.rightLeg || 0) + traitArmourAll + traitArmorLoc.rightLeg - apPen),
  };

  const natural = Object.fromEntries(LOCS.map(k => [k, traitArmourAll + traitArmorLoc[k]]));
  const withNat = (acc, useShield = true) => Object.fromEntries(LOCS.map(k =>
    [k, Math.max(0, Math.max(acc[k] || 0, armorManual[k] || 0, carapaceAP[k] || 0) + (useShield ? (shieldAP[k] || 0) : 0) + natural[k] - apPen)]));

  const tbByZone = Object.fromEntries(LOCS.map(k => [k, Math.max(0, tb + (traitTbLoc[k] || 0))]));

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
    immuneMelta:    armorImmuneMelta,
    immuneDeflagrate: armorImmuneDeflagrate,
    immuneBlinding: armorImmuneBlinding,
    critLegMod:     armorCritLegMod,
    haywireReduce:  armorHaywireReduce,
    modForceFields: armorModForceFields,
    noDodge:        armorNoDodge,
    armorProps:     effectiveArmorProps,
    propRatings:    effectivePropRatings,
    noShield:       withNat(armorFromItems, false),
    noSoft:         withNat(armorNoSoft),
    noConductive:   withNat(armorNoCond),
    flak:           armorFlak,
    primitive:      armorPrim,
    superAP:        armorSuper,
    rear:           Object.keys(armorRear).length ? withNat(armorRear) : null,
    natural
  };

  // ── Навыки ────────────────────────────────────────────────────────────
  const skills = system.skills || {};
  for (const [key, sk] of Object.entries(skills)) {
    const def     = SKILLS_DEF[key];
    const charVal = def ? (chars[def.char]?.total ?? 0) : 0;
    const misc    = (key === "acrobatics") ? diseaseAcrobaticsMod : 0;
    if (misc) sk.miscBonus = misc;
    sk.total = charVal + (SKILL_RANKS[sk.rank]?.bonus ?? -20) + misc;
  }

  // ── Групповые навыки ──────────────────────────────────────────────────
  const groupSkills = system.groupSkills || {};
  for (const [groupKey, entries] of Object.entries(groupSkills)) {
    if (!Array.isArray(entries)) continue;
    const def = GROUP_SKILLS_DEF[groupKey];
    for (const entry of entries) {
      const entryChar = entry.char || def?.char;
      const charVal   = entryChar ? (chars[entryChar]?.total ?? 0) : 0;
      entry.total = charVal + (SKILL_RANKS[entry.rank]?.bonus ?? -20);
    }
  }

  // ── Вес ───────────────────────────────────────────────────────────────
  const POWER_ARMOR_TYPES = new Set(["power", "aspect", "terminator", "exosuit"]);
  let totalWeight = 0;
  for (const item of items) {
    const s = item.system || {};
    const w = parseFloat(s.weight) || 0;
    if (item.type === "armor" && s.equipped && POWER_ARMOR_TYPES.has(s.armorType)) {
      continue;
    }
    if (item.type === "armor" && s.equipped) {
      const aFx = armorModFxByArmor.get(item) || getArmorModEffects(actor, item);
      const pct = Number(aFx.weightPct) || 0;
      totalWeight += pct ? Math.max(0, w * (1 + pct / 100)) : w;
      continue;
    }
    if (item.type === "armorMod" && s.installedOn) {
      const host = _findItem(actor?.items, items, s.installedOn);
      if (host && (!host.type || host.type === "armor") && host.system?.equipped && POWER_ARMOR_TYPES.has(host.system?.armorType)) {
        continue;
      }
    }
    if (["gear", "drug", "tool", "ammo"].includes(item.type)) {
      const rawQty = (s.quantity === undefined || s.quantity === null || s.quantity === "") ? 1 : Number(s.quantity);
      const qty = Number.isFinite(rawQty) ? Math.max(0, Math.floor(rawQty)) : 1;
      totalWeight += w * qty;
    } else {
      totalWeight += w;
    }
  }
  system.encumbrance.current = Math.round(totalWeight * 100) / 100;

  const sb = chars.s?.bonus ?? 0;
  const feudalCarryBonus = feudalCarryBonusForActor(actor);
  system.armorCarrySBonus = armorCarrySBonus;
  system.encumbrance.max = _calcMaxCarry(sb + feudalCarryBonus + armorCarrySBonus + tb);

  // ── Родной мир (производные метаданные) ───────────────────────────────
  const hwKey = actorHomeworldKey(actor);
  system.homeworldKey = hwKey;
  if (hwKey) {
    const hwEntry = homeworldByKey(hwKey);
    if (hwEntry && system.bio && !String(system.bio.homeworld || "").trim()) {
      system.bio.homeworld = hwEntry.name;
    }
  }

  // ── Опыт ──────────────────────────────────────────────────────────────
  let autoCharCost = 0;
  for (const char of Object.values(chars)) {
    autoCharCost += (char.cost || 0);
  }
  system.experience.spentChar = autoCharCost;

  let autoSkillCost = 0;
  for (const sk of Object.values(skills)) autoSkillCost += (sk.cost || 0);
  for (const group of Object.values(groupSkills)) {
    if (Array.isArray(group)) {
      for (const entry of group) autoSkillCost += (entry.cost || 0);
    }
  }
  system.experience.spentSkills = autoSkillCost;

  let autoTalentCost = 0;
  if (Array.isArray(system.advanceTalents)) {
    for (const t of system.advanceTalents) autoTalentCost += (parseInt(t?.cost) || 0);
  }
  for (const it of items) {
    if (it.type === "talent") autoTalentCost += (parseInt(it.system?.cost) || 0);
  }
  system.experience.spentTalents = autoTalentCost;

  let autoPsyCost = 0;
  for (const it of items) {
    if (it.type === "psychicPower" || it.type === "techPower") autoPsyCost += (parseInt(it.system?.cost) || 0);
  }
  system.experience.spentPsy = autoPsyCost;

  const spentTotal =
    (system.experience.spentChar    || 0) +
    (system.experience.spentSkills  || 0) +
    (system.experience.spentTalents || 0) +
    (system.experience.spentPsy     || 0) +
    (system.experience.spentElite   || 0) +
    (system.experience.spentOther   || 0);

  system.experience.spent   = spentTotal;
  system.experience.current = (system.experience.total || 0) - spentTotal;

  // ── Мириада Масок Арлекина (Ответвления #2858–2864) ────────────────────
  const isHarlequin = system.race === "harlequin"
    || (system.race === "ynnari" && system.ynnariPast === "harlequin");
  const hasMyriadMasks = isHarlequin
    || items.some(i => i.type === "trait" && /Myriad Masks|Мириада Масок/i.test(String(i.name || "")));
  const roleMaskObj = hasMyriadMasks ? getHarlequinRoleMask(String(system.harlequinRoleMask || "").trim()) : null;
  const lightMaskBonus = roleMaskObj?.id === "light" ? 1 : 0;
  system.harlequinMaskPassive = roleMaskObj
    ? {
        id: roleMaskObj.id,
        name: roleMaskObj.name,
        rune: roleMaskObj.rune,
        spdMod: lightMaskBonus,
        initMod: lightMaskBonus,
        swiftLightningExtraHit: roleMaskObj.id === "light" ? 1 : 0,
        short: roleMaskObj.short,
        benefit: roleMaskObj.benefit
      }
    : null;

  // ── Движение (авторасчёт) ─────────────────────────────────────────────
  const agBonus = chars.ag?.bonus ?? 0;
  const baseFieldSize = Number(system.size) || 0;
  let baseSize = baseFieldSize;
  if (traitSizeCategory !== null) {
    if (baseFieldSize === 0) {
      baseSize = traitSizeCategory;
    } else if ((baseFieldSize > 0 && traitSizeCategory > 0) || (baseFieldSize < 0 && traitSizeCategory < 0)) {
      // Категория Размера задана и в system.size, и расовым трейтом Size (N) — не удваиваем (Кузница Бестиария).
      baseSize = baseFieldSize > 0
        ? Math.max(baseFieldSize, traitSizeCategory)
        : Math.min(baseFieldSize, traitSizeCategory);
    } else {
      baseSize = baseFieldSize + traitSizeCategory;
    }
  }
  const size    = Math.max(baseSize + traitSizeMod, armorSize ?? -99, traitSizeMin ?? -99);
  system.sizeMod   = size - baseFieldSize;
  system.sizeTotal = size;
  const stance = system.meleeStance || "standard";

  let { spd, halfMove, move, charge, run } = calcMovement(agBonus, size);

  if (traitSpeedMod) spd = Math.max(0.5, spd + traitSpeedMod);
  if (lightMaskBonus) spd = Math.max(0.5, spd + lightMaskBonus);
  if (items.some(i => itemHasMech(i, "quadruped"))) spd *= 2;
  if (items.some(i => itemHasMech(i, "amorphous"))) spd = Math.max(0.5, Math.ceil(spd / 2));
  if ((system.encumbrance?.current || 0) > (system.encumbrance?.max || 0) && (system.encumbrance?.max || 0) > 0) {
    spd = Math.max(0.5, spd - 1);
  }
  if (stance === "springing") spd = Math.max(0.5, spd - 2);
  const navigatorMutations = new Set(items.filter(item => item.type === "mutation")
    .map(item => _getFlag(item, "warhammer-dbc", "navigatorMutation.key")).filter(Boolean));
  if (navigatorMutations.has("witheredBody")) spd = Math.max(0.5, spd / 2);
  const isProne = !!system.conditions?.prone;
  if (isProne) spd = Math.max(0.5, spd / 2);

  // Арлекин — Acrobatic Mastery (Ответвления #2783, #2787):
  // Полудвижение SPD×2, Полное SPD×4, Натиск SPD×8, Бег SPD×14 (со Sprint — SPD×28).
  const hasAcrobaticMastery = isHarlequin
    || items.some(i => i.type === "trait" && /Acrobatic Mastery|Акробатическое Мастерство/i.test(String(i.name || "")));
  const hasSprintTalent = items.some(i => i.type === "talent"
    && /^Sprint\b|(?<![а-яё])Спринт(?![а-яё])/i.test(String(i.name || ""))
    && !/Psychic Sprint|Психический Рывок/i.test(String(i.name || "")));

  if (hasAcrobaticMastery) {
    halfMove = spd * 2;
    move     = spd * 4;
    charge   = (isProne || stance === "rapidstrike") ? 0 : spd * 8;
    run      = (isProne || stance === "rapidstrike" || navigatorMutations.has("bloatedBody"))
      ? 0
      : spd * (hasSprintTalent ? 28 : 14);
  } else {
    halfMove = spd;
    move     = spd * 2;
    charge   = (isProne || stance === "rapidstrike") ? 0 : spd * 3;
    run      = (isProne || stance === "rapidstrike" || navigatorMutations.has("bloatedBody")) ? 0 : spd * 6;
  }

  if (armorNoMove) {
    halfMove = 0;
    move     = 0;
    charge   = 0;
    run      = 0;
  } else if (armorNoRun) {
    run      = 0;
  }

  system.armorNoRun  = armorNoRun;
  system.armorNoMove = armorNoMove;
  system.movement.halfMove = halfMove;
  system.movement.move     = move;
  system.movement.charge   = charge;
  system.movement.run      = run;
  if (hasAcrobaticMastery && hasSprintTalent && run > 0) {
    system.movement.sprint = spd * 28;
  } else if ("sprint" in system.movement) {
    delete system.movement.sprint;
  }
  const effItemFlyer = Math.max(itemFlyerRating, armorModFlyer);
  system.itemFlyerRating = effItemFlyer;
  const effFlyer = Math.max(psyFlyerRating, effItemFlyer);
  if (effFlyer > 0) {
    system.movement.flyer = {
      spd: effFlyer,
      halfMove: effFlyer,
      move: effFlyer * 2,
      charge: effFlyer * 3,
      run: effFlyer * 6
    };
  } else if (system.movement.flyer && typeof system.movement.flyer === "object") {
    delete system.movement.flyer;
  }

  // ── Инициатива ────────────────────────────────────────────────────────
  system.initiative = agBonus + (traitInitMod || 0) + (hrAstartes.init || 0) + lightMaskBonus;

  // ── Когниция (Техножрец) ───────────────────────────────────────────────
  if (system.cognition) {
    const ib = chars.int?.bonus ?? 0;
    const virtMem = Math.min(3, items.filter(i => itemHasMech(i, "virtual-memory")).length);
    system.cognition.max   = ib + virtMem * 2;
    system.cognition.regen = Math.ceil(ib / 2);
  }

  // ── Энергия (Катушка Потенции) ────────────────────────────────────────
  if (system.energy) {
    const hasPowerCache = items.some(i => itemHasMech(i, "power-cache"));
    const powerCacheBonus = hasPowerCache ? Math.ceil((chars.int?.bonus ?? 0) / 2) : 0;
    system.energy.bonusMax = implantEnergyMax + powerCacheBonus;
    system.energy.maxTotal = Math.max(0, (system.energy.max || 0) + system.energy.bonusMax);
    if ((system.energy.value || 0) > system.energy.maxTotal) {
      system.energy.value = system.energy.maxTotal;
    }
  }
  system.techCompBonus = implantCompBonus;
  system.techFocus     = techFocusInstalled;

  // ── Пси-Рейтинг ────────────────────────────────────────────────────────
  if (system.psyker) {
    let sustainedCost = 0;
    for (const i of items) {
      if (i.type === "psychicPower" && i.system?.isSustained && !i.system?.cycleFree) {
        sustainedCost += (i.system.sustainCost ?? 1);
      }
    }
    system.psyker.sustain = sustainedCost;
    const rawCurrentPR = (Number(system.psyker.rating) || 0) - sustainedCost;
    // Древнее Мастерство (Книга Аэльдари #2853): тPR может опускаться ниже 0 ценой 1 непоглощаемого E/ход.
    system.psyker.currentRating = ancientMastery ? rawCurrentPR : Math.max(0, rawCurrentPR);
    system.psyker.negativeSustain = ancientMastery && rawCurrentPR < 0;
    system.psyker.negativeSustainNote = system.psyker.negativeSustain
      ? "Древнее Мастерство (тPR < 0): 1 непоглощаемый E урон каждый ход до 0 Ран (затем принудительное развеивание)."
      : "";
  }

  // ── Внешние провайдеры производных данных (API) ───────────────────────
  for (const p of DERIVED_ACTOR_PROVIDERS) {
    try {
      p.fn(actor, system);
    } catch (err) {
      console.error(`Warhammer DBC | Ошибка derived-провайдера '${p.id}':`, err);
    }
  }
}
