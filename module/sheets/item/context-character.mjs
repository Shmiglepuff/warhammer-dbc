// module/sheets/item/context-character.mjs
// Подготовка контекста для персонажных предметов: disease, implant, trait, talent, psychicPower, techPower, drug, gear, tool.

import { DRUG_CATEGORIES, DRUG_DELIVERY, DRUG_CHAR_KEYS,
         GEAR_CATEGORIES, TOOL_CATEGORIES,
         RIG_COMFORT, RIG_SLOT_SIZES }           from "../../constants/items.mjs";
import { implantMech, formatImplantAutoChips }     from "../../constants/implant-mechanics.mjs";
import { DISEASE_GODS, DISEASE_TYPES, BLOOM_STRAINS } from "../../constants/diseases.mjs";
import { TECH_MIRACLE_TYPES }                    from "../../constants/tech.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }          from "../../constants/skills.mjs";
import { CHARACTERISTICS, APTITUDES }            from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES,
         buildDisciplineContext }                from "../../constants/disciplines.mjs";
import { typeLabel }                             from "./header-chrome.mjs";
import { preparePsyConstructorContext }          from "./psy-constructor.mjs";

/** Заполнить контекст персонажных предметов (болезни, импланты, черты, таланты, силы, химия, снаряжение). */
export function applyCharacterContext(item, context) {
  const sys = context.system;

  // ── Болезнь ────────────────────────────────────────────────────────────────
  if (item.type === "disease") {
    context.diseaseGodOptions   = DISEASE_GODS;
    context.diseaseTypeOptions  = DISEASE_TYPES;
    context.isHouseruleDisease  = Boolean(sys.houserule);
    context.isBloomDisease      = /цветен/i.test(String(item.name || ""));
    context.bloomStrains        = BLOOM_STRAINS;
    context.selectedBloomStrain = BLOOM_STRAINS.find(s => s.key === sys.strain) || null;
  }

  // ── Имплант / Кибернетика: роспись механик (активные авто-эффекты + Качество + памятка) ──
  const isImplantType = item.type === "implant" || item.type === "cybernetic";
  if (isImplantType) {
    if (!sys.effects || typeof sys.effects !== "object") sys.effects = {};
    if (!sys.shield || typeof sys.shield !== "object") {
      sys.shield = { enabled: false, status: "inactive", currentRating: 0 };
    }
    const mech   = implantMech(item.name, item.system?.category);
    const auto   = typeof formatImplantAutoChips === "function" ? (formatImplantAutoChips(item) || []) : [];
    const traits = mech?.traits || [];
    const skills = mech?.skills || [];
    const q      = (mech?.q && Object.keys(mech.q).length) ? mech.q : null;
    const note   = mech?.note || "";
    const any    = Boolean(auto.length || traits.length || skills.length || note || q);
    if (any) {
      context.implantMech = { auto, traits, skills, q, note, any };
    }
    context.hasLegacyCharBonus = Boolean(sys.effects.charBonusStat || Number(sys.effects.charBonusValue));
    context.hasLegacyArmourAll = Boolean(Number(sys.effects.armourAll));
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

  // ── Психосилы: визуальный механический конструктор (psy-constructor.mjs) ───
  if (item.type === "psychicPower") {
    preparePsyConstructorContext(item, context);
    const dc = buildDisciplineContext(PSY_DISCIPLINES, sys.discipline);
    context.disciplineGroups   = dc.groups;
    context.disciplineSubtypes = dc.subtypes;
  }

  // ── Техночудеса: доп. типы, навык, бонус характеристики ────────────────────
  if (item.type === "techPower") {
    const TYPES   = TECH_MIRACLE_TYPES;
    const primary = sys.miracleType;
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

    context.techSkillOptions = Object.entries(SKILLS_DEF)
      .map(([k, d]) => ({ key: k, label: d.label }));

    // Дисциплина → зависимый подтип
    const dc = buildDisciplineContext(TECH_DISCIPLINES, sys.discipline);
    context.disciplineGroups   = dc.groups;
    context.disciplineSubtypes = dc.subtypes;
  }

  // ── Импланты / Черты: множественные бонусы характеристик (как у психосил) ──
  if (isImplantType || item.type === "trait") {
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

  // ── Снаряжение / Инструменты: качество + разгрузка + автоматизация ─────────
  if (item.type === "gear" || item.type === "tool") {
    sys.availabilityStr = String(sys.availability ?? "0");
    if (!sys.quality) sys.quality = "common";
    if (!sys.qualityEffects) sys.qualityEffects = { poor: "", good: "", best: "" };
    if (!Array.isArray(sys.bonuses)) sys.bonuses = [];
    if (!sys.effects || typeof sys.effects !== "object") sys.effects = {};
    if (!Array.isArray(sys.effects.charBonuses))      sys.effects.charBonuses = [];
    if (!Array.isArray(sys.effects.charValueBonuses)) sys.effects.charValueBonuses = [];

    context.charBonusOptions = Object.entries(CHARACTERISTICS)
      .map(([k, m]) => ({ key: k, abbr: m.abbr, label: m.label }));
    context.charBonusesActive = sys.effects.charBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
    context.charValueBonusesActive = sys.effects.charValueBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
    context.gearBonusesActive = sys.bonuses.map((b, idx) => ({
      idx,
      skill: b?.skill ?? b?.target ?? "",
      value: Number(b?.value ?? b?.mod ?? 0) || 0,
      cond:  b?.cond ?? b?.note ?? ""
    }));
    context.gearSkillOptions = [
      ...Object.entries(SKILLS_DEF).map(([k, d]) => ({ key: k, label: `${d.label} (${k})` })),
      ...Object.entries(GROUP_SKILLS_DEF).map(([k, d]) => ({ key: k, label: `${d.label} (${k})` })),
      ...Object.entries(CHARACTERISTICS).map(([k, m]) => ({ key: k, label: `${m.abbr} — ${m.label} (${k})` })),
      { key: "fear",    label: "Страх (fear)" },
      { key: "pinning", label: "Подавление (pinning)" },
      { key: "evade",   label: "Избегание (evade)" },
      { key: "attack",  label: "Атаки (attack)" },
      { key: "all",     label: "Все тесты (all)" }
    ];
    const e = sys.effects;
    context.gearHasAutomation = Boolean(
      sys.bonuses.length ||
      e.woundsBonus || e.initMod || e.speedMod || e.fearRating || e.flyer ||
      e.reactionsMod || e.apAll || e.apHead || e.apBody || e.apArms || e.apLegs ||
      e.armourAll || e.naturalArmour || e.sizeMod || e.charBonusValue ||
      e.charBonuses.length || e.charValueBonuses.length
    );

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
