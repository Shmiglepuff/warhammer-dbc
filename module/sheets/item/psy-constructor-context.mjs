// module/sheets/item/psy-constructor-context.mjs
// Подготовка контекста визуального конструктора психосилы для шаблона templates/item/parts/psychic-power.hbs.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { WEAPON_PROPERTIES, WEAPON_PROPERTIES_LIST } from "../../constants/weapon-properties.mjs";
import { BOOKS } from "../../constants/books.mjs";
import { summarizePsyPowerBadges } from "../../helpers/psy-preview.mjs";
import {
  PSY_DAMAGE_TYPE_OPTIONS,
  PSY_DAMAGE_SUBTYPES,
  PSY_TARGET_MODES,
  PSY_TARGET_SCOPES,
  PSY_CAST_CHAR_OPTIONS,
  PSY_OPPOSED_CHAR_OPTIONS,
  PSY_CONDITIONS_MAP,
  PSY_CONDITION_OPTIONS,
  PSY_TEST_MOD_SCOPE_OPTIONS,
  PSY_REROLL_OPTIONS,
  PSY_EXTRA_TYPE_LABELS,
  PSY_WEAPON_BUFF_SCOPES,
  createBlankPsyEffects,
  PSY_POWER_PRESETS
} from "../../constants/psy-constructor.mjs";

function displayHybridNumFormula(val, formula) {
  const f = String(formula || "").trim();
  if (f) return f;
  const n = Number(val) || 0;
  return n ? String(n) : "0";
}

function formatPropDisplay(p, _def, slot) {
  const isSecond = slot === 2;
  const f = String(isSecond ? (p.rating2F || "") : (p.ratingF || "")).trim();
  if (f) return f;
  const v = isSecond ? p.rating2 : p.rating;
  if (v === undefined || v === null || v === "") return "";
  return String(v);
}

function mapPsyWeaponProps(rawProps) {
  const keys = new Set(rawProps.map(p => p.key));
  const active = rawProps
    .map(p => {
      const def = WEAPON_PROPERTIES[p.key];
      if (!def) return null;
      return {
        key: p.key,
        rating: p.rating ?? 0,
        rating2: p.rating2 ?? 0,
        ratingF: p.ratingF ?? "",
        rating2F: p.rating2F ?? "",
        hasRating: Boolean(def.rating || p.ratingF),
        hasRating2: Boolean(def.rating2 || p.rating2F),
        ratingDisplay: formatPropDisplay(p, def, 1),
        rating2Display: formatPropDisplay(p, def, 2),
        def
      };
    })
    .filter(Boolean);
  const available = WEAPON_PROPERTIES_LIST.filter(d => !keys.has(d.key));
  return { active, available };
}

/** Заполнить контекст конструктора психосилы для листа предмета psychicPower. */
export function preparePsyConstructorContext(item, ctx) {
  const sys = ctx.system;
  const blankEf = createBlankPsyEffects();
  sys.effects = {
    ...blankEf,
    ...(sys.effects || {}),
    weaponBuff: { ...blankEf.weaponBuff, ...(sys.effects?.weaponBuff || {}) }
  };
  if (!sys.opposed || typeof sys.opposed !== "object") {
    sys.opposed = { char: "", mod: 0, safe: false };
  }
  const ef = sys.effects;
  if (!Array.isArray(ef.charBonuses))       ef.charBonuses = [];
  if (!Array.isArray(ef.charValueBonuses))  ef.charValueBonuses = [];
  if (!Array.isArray(ef.clearConditions))   ef.clearConditions = [];
  if (!Array.isArray(ef.inflictConditions)) ef.inflictConditions = [];
  if (!Array.isArray(ef.testMods))          ef.testMods = [];
  if (!Array.isArray(ef.weaponBuff.addProps)) ef.weaponBuff.addProps = [];
  if (!Array.isArray(sys.extraTypes))       sys.extraTypes = [];
  if (!Array.isArray(sys.weaponProps))      sys.weaponProps = [];
  if (!Array.isArray(sys.profiles))         sys.profiles = [];
  if (!Array.isArray(sys.variants))         sys.variants = [];

  // Пресеты и живые бейджи автоматизации
  ctx.psyPresets = Object.values(PSY_POWER_PRESETS).map(({ key, label, icon, desc }) => ({ key, label, icon, desc }));
  ctx.automationBadges = summarizePsyPowerBadges(sys);

  // Справочники селектов
  ctx.psyBookOptions = [
    { key: "", label: "— не указана —" },
    ...Object.entries(BOOKS).map(([key, label]) => ({ key, label }))
  ];
  ctx.psyTargetModeOptions      = PSY_TARGET_MODES;
  ctx.psyTargetScopeOptions     = PSY_TARGET_SCOPES;
  ctx.psyTestCharOptions        = PSY_CAST_CHAR_OPTIONS;
  ctx.psyOpposedCharOptions     = PSY_OPPOSED_CHAR_OPTIONS;
  ctx.psyDamageTypeOptions      = PSY_DAMAGE_TYPE_OPTIONS;
  ctx.psyDamageSubtypeOptions   = PSY_DAMAGE_SUBTYPES;
  ctx.psyWeaponBuffScopeOptions = PSY_WEAPON_BUFF_SCOPES;
  ctx.psyTestModScopeOptions    = PSY_TEST_MOD_SCOPE_OPTIONS;
  ctx.psyConditionOptions       = PSY_CONDITION_OPTIONS;
  ctx.psyRerollOptions          = PSY_REROLL_OPTIONS;

  // Доп. типы (учитываем и PSY_POWER_TYPES, и расширенные теги компилятора)
  ctx.extraTypesActive = sys.extraTypes.map((e, idx) => ({
    idx,
    type: e.type,
    x: e.x ?? "",
    label: e.label || PSY_EXTRA_TYPE_LABELS[e.type] || e.type
  }));
  const usedTypes = new Set([sys.powerType, ...sys.extraTypes.map(e => e.type)]);
  ctx.extraTypesAvailable = Object.entries(PSY_EXTRA_TYPE_LABELS)
    .filter(([k]) => !usedTypes.has(k))
    .map(([key, label]) => ({ key, label }));

  // Свойства атаки и усиления оружия (с поддержкой числовых и формульных рейтингов)
  const attackProps = mapPsyWeaponProps(sys.weaponProps);
  ctx.weaponPropsActive    = attackProps.active;
  ctx.weaponPropsAvailable = attackProps.available;

  const buffProps = mapPsyWeaponProps(ef.weaponBuff.addProps);
  ctx.weaponBuffPropsActive    = buffProps.active;
  ctx.weaponBuffPropsAvailable = buffProps.available;

  // Бонусы характеристик (Unnatural и плоские/PR +/-)
  ctx.charBonusOptions = Object.entries(CHARACTERISTICS)
    .map(([key, m]) => ({ key, abbr: m.abbr, label: m.label }));
  ctx.charBonusesActive = ef.charBonuses.map((cb, idx) => ({
    idx,
    stat: cb.stat,
    value: cb.value ?? 0,
    formula: cb.formula ?? "",
    displayVal: displayHybridNumFormula(cb.value, cb.formula),
    abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
  }));
  ctx.charValueBonusesActive = ef.charValueBonuses.map((cv, idx) => ({
    idx,
    stat: cv.stat,
    value: cv.value ?? 0,
    formula: cv.formula ?? "",
    displayVal: displayHybridNumFormula(cv.value, cv.formula),
    abbr: CHARACTERISTICS[cv.stat]?.abbr ?? cv.stat
  }));

  // Очищение состояний
  const clrSet = new Set(ef.clearConditions);
  ctx.clearConditionsActive = ef.clearConditions.map(key => ({
    key,
    label: PSY_CONDITIONS_MAP[key] || key
  }));
  ctx.clearConditionsAvailable = PSY_CONDITION_OPTIONS.filter(c => !clrSet.has(c.key));

  // Накладываемые состояния
  ctx.inflictConditionsActive = ef.inflictConditions.map((ic, idx) => ({
    idx,
    key: ic.key || "stunned",
    label: PSY_CONDITIONS_MAP[ic.key] || ic.key || "—",
    rounds: ic.rounds ?? "",
    level: ic.level ?? "",
    resistChar: ic.resistChar ?? "",
    resistMod: ic.resistMod ?? 0,
    note: ic.note ?? ""
  }));

  // Модификаторы тестов
  ctx.testModsActive = ef.testMods.map((tm, idx) => ({
    idx,
    scope: tm.scope || "all",
    label: tm.label ?? "",
    mod: tm.mod ?? 0,
    formula: tm.formula ?? "",
    modDisplay: displayHybridNumFormula(tm.mod, tm.formula),
    adv: Boolean(tm.adv),
    dis: Boolean(tm.dis)
  }));

  // Доп. профили атаки и вариации
  ctx.psyProfiles = sys.profiles.map((p, idx) => ({
    idx,
    label: p.label ?? "",
    damage: p.damage ?? "",
    damageType: p.damageType ?? "energy",
    damageSubtype: p.damageSubtype ?? "",
    penetration: p.penetration ?? 0,
    penFormula: p.penFormula ?? "",
    propsText: p.propsText ?? "",
    charDamageStat: p.charDamageStat ?? "",
    charDamageFormula: p.charDamageFormula ?? ""
  }));
  ctx.psyVariants = sys.variants.map((v, idx) => ({
    idx,
    label: v.label ?? "",
    testMod: v.testMod ?? 0,
    note: v.note ?? ""
  }));

  // Состояние раскрытия секций (боевой блок всегда доступен, открыт если есть боевые поля)
  ctx.psyHasCombatProfile = Boolean(
    ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) ||
    sys.damage || sys.opposed?.char || sys.charDamageStat ||
    sys.weaponProps.length || sys.profiles.length
  );
  ctx.psyHasStatsDef = Boolean(
    ef.charBonuses.length || ef.charValueBonuses.length ||
    ef.armourAll || ef.armourFormula || ef.forceFieldFormula || ef.ablativeFormula ||
    ef.woundsBonus || ef.woundsFormula || ef.initMod || ef.initFormula ||
    ef.speedMod || ef.speedFormula || ef.flyerFormula || ef.sizeMod || ef.extraReactions
  );
  ctx.psyHasHeal = Boolean(ef.healFormula || ef.clearFatigue || ef.clearConditions.length);
  ctx.psyHasControl = Boolean(
    ef.inflictConditions.length || ef.fearRating || ef.fearFormula || ef.fearAura ||
    ef.fatigueTarget || ef.corTarget || ef.insanityTarget
  );
  ctx.psyHasTestWarp = Boolean(
    ef.testMods.length || ef.veilDelta || ef.phenomenaMod ||
    ef.corGain || ef.fatigueSelf || ef.rerollRule || ef.grantedTraits
  );
  ctx.psyHasWeaponBuff = Boolean(ef.weaponBuff?.enabled || sys.powerType === "psychicBlade");
}
