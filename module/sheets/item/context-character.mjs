// module/sheets/item/context-character.mjs
// Подготовка контекста для персонажных предметов: disease, implant, trait, talent, psychicPower, techPower, drug, gear, tool.

import { DRUG_CATEGORIES, DRUG_DELIVERY, DRUG_CHAR_KEYS,
         GEAR_CATEGORIES, TOOL_CATEGORIES,
         RIG_COMFORT, RIG_SLOT_SIZES }           from "../../constants/items.mjs";
import { implantMech }                           from "../../constants/implant-mechanics.mjs";
import { WEAPON_PROPERTIES,
         WEAPON_PROPERTIES_LIST }                from "../../constants/weapon-properties.mjs";
import { DISEASE_GODS }                          from "../../constants/diseases.mjs";
import { PSY_POWER_TYPES }                       from "../../constants/psyker.mjs";
import { TECH_MIRACLE_TYPES }                    from "../../constants/tech.mjs";
import { SKILLS_DEF }                            from "../../constants/skills.mjs";
import { CHARACTERISTICS, APTITUDES }            from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES,
         buildDisciplineContext }                from "../../constants/disciplines.mjs";
import { typeLabel }                             from "./header-chrome.mjs";

const IMPLANT_LOC = { head: "голова", body: "торс", arms: "руки", legs: "ноги", all: "всё тело" };
const PSY_DAMAGE_TYPE_OPTIONS = {
  energy: "Энергетический", impact: "Ударный", rending: "Режущий", blast: "Взрывной", chemical: "Химический"
};

/** Заполнить контекст персонажных предметов (болезни, импланты, черты, таланты, силы, химия, снаряжение). */
export function applyCharacterContext(item, context) {
  const sys = context.system;

  // ── Болезнь ────────────────────────────────────────────────────────────────
  if (item.type === "disease") {
    context.diseaseGodOptions = DISEASE_GODS;
  }

  // ── Имплант: роспись механик (авто-числовое + Качество + памятка) ──────────
  if (item.type === "implant") {
    const mech = implantMech(item.name);
    if (mech) {
      const auto = [];
      if (mech.un)  for (const [k, v] of Object.entries(mech.un))  auto.push(`Unnatural ${k.toUpperCase()} (${v > 0 ? "+" : ""}${v})`);
      if (mech.val) for (const [k, v] of Object.entries(mech.val)) auto.push(`${v > 0 ? "+" : ""}${v} к ${k.toUpperCase()}`);
      if (mech.ap)  for (const [k, v] of Object.entries(mech.ap))  auto.push(`+${v} AP ${IMPLANT_LOC[k] || k}`);
      context.implantMech = {
        auto,
        traits: mech.traits || [],
        skills: mech.skills || [],
        q:      (mech.q && Object.keys(mech.q).length) ? mech.q : null,
        note:   mech.note || "",
        any:    auto.length || (mech.traits || []).length || (mech.skills || []).length || mech.note || (mech.q && Object.keys(mech.q).length)
      };
    }
  }

  // ── Талант: склонности ─────────────────────────────────────────────────────
  if (item.type === "talent") {
    const active = sys.aptitudes || [];
    const used   = new Set(active);
    context.aptitudesActive = active
      .filter(k => APTITUDES[k])
      .map(k => ({ key: k, label: APTITUDES[k] }));
    context.aptitudesAvailable = Object.entries(APTITUDES)
      .filter(([k]) => !used.has(k))
      .map(([k, label]) => ({ key: k, label }));
  }

  // ── Психосилы / Техночудеса: доп. типы, навык, бонус характеристики ────────
  if (item.type === "psychicPower" || item.type === "techPower") {
    const isTech  = item.type === "techPower";
    const TYPES   = isTech ? TECH_MIRACLE_TYPES : PSY_POWER_TYPES;
    const primary = isTech ? sys.miracleType : sys.powerType;
    const active  = sys.extraTypes || [];

    context.extraTypesActive = active.map(e => ({
      type: e.type, x: e.x ?? 0, label: typeLabel(TYPES, e.type)
    }));
    const used = new Set([primary, ...active.map(e => e.type)]);
    context.extraTypesAvailable = Object.keys(TYPES)
      .filter(k => !used.has(k))
      .map(k => ({ key: k, label: typeLabel(TYPES, k) }));

    context.charBonusOptions = Object.entries(CHARACTERISTICS)
      .map(([k, m]) => ({ key: k, abbr: m.abbr, label: m.label }));
    if (!sys.effects) sys.effects = {};
    if (!Array.isArray(sys.effects.charBonuses)) sys.effects.charBonuses = [];
    context.charBonusesActive = sys.effects.charBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0,
      abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));

    // Усиление оружия от психосилы (только для психосил): свойства как у оружия.
    if (item.type === "psychicPower") {
      if (!sys.effects.weaponBuff)
        sys.effects.weaponBuff = { enabled: false, scope: "equipped", damageMod: 0, penMod: 0, rangeMod: 0, addProps: [] };
      const wb = sys.effects.weaponBuff;
      if (!Array.isArray(wb.addProps)) wb.addProps = [];
      const wbKeys = new Set(wb.addProps.map(p => p.key));
      context.weaponBuffPropsActive = wb.addProps
        .map(p => ({ key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0, def: WEAPON_PROPERTIES[p.key] }))
        .filter(p => p.def);
      context.weaponBuffPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !wbKeys.has(d.key));

      // Доп. профили атаки и вариации броска.
      if (!Array.isArray(sys.profiles)) sys.profiles = [];
      if (!Array.isArray(sys.variants)) sys.variants = [];
      context.psyProfiles = sys.profiles.map((p, i) => ({
        idx: i, label: p.label ?? "", damage: p.damage ?? "",
        damageType: p.damageType ?? "energy", penetration: p.penetration ?? 0,
        propsText: p.propsText ?? "", charDamageStat: p.charDamageStat ?? "",
        charDamageFormula: p.charDamageFormula ?? ""
      }));
      context.psyVariants = sys.variants.map((v, i) => ({
        idx: i, label: v.label ?? "", testMod: v.testMod ?? 0, note: v.note ?? ""
      }));
      context.psyDamageTypeOptions = PSY_DAMAGE_TYPE_OPTIONS;
    }

    if (isTech) {
      context.techSkillOptions = Object.entries(SKILLS_DEF)
        .map(([k, d]) => ({ key: k, label: d.label }));
    }

    // Дисциплина → зависимый подтип
    const REG = isTech ? TECH_DISCIPLINES : PSY_DISCIPLINES;
    const dc  = buildDisciplineContext(REG, sys.discipline);
    context.disciplineGroups   = dc.groups;
    context.disciplineSubtypes = dc.subtypes;
  }

  // ── Импланты / Черты: множественные бонусы характеристик (как у психосил) ──
  if (item.type === "implant" || item.type === "trait") {
    if (!sys.effects) sys.effects = {};
    if (!Array.isArray(sys.effects.charBonuses))      sys.effects.charBonuses = [];
    if (!Array.isArray(sys.effects.charValueBonuses)) sys.effects.charValueBonuses = [];
    context.charBonusOptions = Object.entries(CHARACTERISTICS)
      .map(([k, m]) => ({ key: k, abbr: m.abbr, label: m.label }));
    context.charBonusesActive = sys.effects.charBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
    // Бонусы к ЗНАЧЕНИЮ характеристики (обычный +X, не Unnatural)
    context.charValueBonusesActive = sys.effects.charValueBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
  }

  // ── Препараты / Химия ──────────────────────────────────────────────────────
  if (item.type === "drug") {
    // availabilityStr для drug — отдельно, гарантируем строку
    sys.availabilityStr = String(sys.availability ?? "0");

    // Гарантируем все вложенные объекты
    if (!sys.statMods) sys.statMods = {
      ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0
    };
    if (!sys.specialEffects) sys.specialEffects = {
      removesBleedingLevels:  0,
      removesFatigueLevels:   0,
      removesWounds:          0,
      healsWoundsPerRound:    "",
      woundsToToughness:      false,
      removesCondition:       "",
      removesConditionLevel:  0,
      grantsCondition:        "",
      grantsConditionLevel:   1,
      immuneToPoisons:        false,
      counteractsDrugs:       false,
      removesRadiation:       false,
      bonusVsPoisons:         0,
      reduceDamageOnHit:      0,
      noSleepNeeded:          false,
      noFatigueFromMarch:     false,
      customEffect:           ""
    };

    // Гарантируем новые поля если их нет (старые предметы)
    if (sys.specialEffects.removesConditionLevel === undefined)
      sys.specialEffects.removesConditionLevel = 0;
    if (sys.specialEffects.grantsConditionLevel === undefined)
      sys.specialEffects.grantsConditionLevel  = 1;

    if (!sys.addiction) sys.addiction = {
      hasAddiction: false, minDose: 0,
      testChar: "t", testMod: 0, frequency: "", penalty: ""
    };
    if (!sys.activeEffect) sys.activeEffect = {
      isActive: false, appliedAt: null, expiresAt: null, roundsRemaining: 0,
      charDamageStat: "", charDamageAmount: 0
    };
    if (!sys.afterEffectCharDamage) sys.afterEffectCharDamage = { stat: "", formula: "" };
    if (!sys.afterEffectSpecial)    sys.afterEffectSpecial    = {};

    // Новые поля движка мульти-эффектов — для старых предметов
    for (const block of [sys.specialEffects, sys.afterEffectSpecial]) {
      if (!block) continue;
      if (block.removesHaemorrhagingLevels === undefined) block.removesHaemorrhagingLevels = 0;
      if (block.grantsFatigue === undefined)              block.grantsFatigue = 0;
      if (block.woundDamage === undefined)                block.woundDamage = "";
    }
    if (sys.specialEffects && sys.specialEffects.healFormula === undefined)
      sys.specialEffects.healFormula = "";
    if (!Array.isArray(sys.poisonVector)) sys.poisonVector = [];
    if (!sys.quality) sys.quality = "common";

    // Краткое отображение модов характеристик
    const modParts = [];
    for (const [k, v] of Object.entries(sys.statMods)) {
      if (v && v !== 0) {
        modParts.push(`${DRUG_CHAR_KEYS[k] ?? k} ${v > 0 ? "+" : ""}${v}`);
      }
    }
    context.statModsDisplay = modParts.join(", ") || "";
    context.drugCategories  = DRUG_CATEGORIES;
    context.drugDelivery    = DRUG_DELIVERY;
  }

  // ── Снаряжение / Инструменты: качество + разгрузка ─────────────────────────
  if (item.type === "gear" || item.type === "tool") {
    sys.availabilityStr = String(sys.availability ?? "0");
    if (!sys.quality) sys.quality = "common";
    if (!sys.qualityEffects) sys.qualityEffects = { poor: "", good: "", best: "" };

    if (item.type === "gear") {
      if (!sys.gearCategory) sys.gearCategory = "misc";
      if (!sys.rig) sys.rig = { comfort: "normal", backSlot: false, slots: [], magLocks: [] };
      if (!Array.isArray(sys.rig.slots))    sys.rig.slots = [];
      if (!Array.isArray(sys.rig.magLocks)) sys.rig.magLocks = [];
      context.gearCategories = GEAR_CATEGORIES;
      context.rigComfort     = RIG_COMFORT;
      context.rigSlotSizes   = RIG_SLOT_SIZES;
    } else {
      if (!sys.toolCategory) sys.toolCategory = "general";
      context.toolCategories = TOOL_CATEGORIES;
    }
  }
}
