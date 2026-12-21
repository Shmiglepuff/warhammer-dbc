// module/sheets/item/context-combat.mjs
// Подготовка контекста для боевых предметов: оружие, доп. профили, демоническое оружие, броня, моды и силовые поля.

import { availableFieldModes, fieldSuitFor, builtInArmorShieldFor } from "../../constants/drukhari-armor-fields.mjs";
import { ARMOR_PROPERTIES, WEAPON_MOD_GROUPS,
         ARMOR_MOD_GROUPS }                  from "../../constants/items.mjs";
import { SHIELD_NATURES, SHIELD_TYPES,
         SHIELD_STATUS }                     from "../../constants/shield-enums.mjs";
import { WEAPON_PROPERTIES,
         WEAPON_PROPERTIES_LIST }            from "../../constants/weapon-properties.mjs";
import { CHARACTERISTICS }                   from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }      from "../../constants/skills.mjs";
import { DW_GODS_MAP }                       from "../../constants/demon-weapon.mjs";
import { itemHasMech }                       from "../../constants/mech-slugs.mjs";
import { resolveHardenedSkinAP }             from "../../constants/haemonculus-stages.mjs";
import { applyArmorHistoryContext }          from "./armor-history.mjs";

const RATED_ARMOR_PROPS = new Set(["gorget", "blinders", "protective"]);

function buildSkillKeyOptions() {
  const opts = [];
  for (const [k, d] of Object.entries(SKILLS_DEF)) opts.push({ key: k, label: `${d.label} (${k})` });
  for (const [k, d] of Object.entries(GROUP_SKILLS_DEF)) opts.push({ key: k, label: `${d.label} (${k})` });
  for (const [k, m] of Object.entries(CHARACTERISTICS)) opts.push({ key: k, label: `${m.abbr} — ${m.label} (${k})` });
  opts.push(
    { key: "fear",    label: "Страх (fear)" },
    { key: "pinning", label: "Подавление (pinning)" },
    { key: "evade",   label: "Избегание (evade)" },
    { key: "attack",  label: "Атаки (attack)" },
    { key: "all",     label: "Все тесты (all)" }
  );
  return opts;
}

function mapWeaponPropEntry(p) {
  const key = typeof p === "string" ? p : p?.key;
  const def = WEAPON_PROPERTIES[key];
  if (!def) return null;
  const rawR1 = typeof p === "object" ? p?.rating  : undefined;
  const rawR2 = typeof p === "object" ? p?.rating2 : undefined;
  return {
    key,
    rating:  def.ratingDice  ? (rawR1 ?? "") : (rawR1 ?? 0),
    rating2: def.rating2Dice ? (rawR2 ?? "") : (rawR2 ?? 0),
    def
  };
}

/** Заполнить боевой контекст для weapon, psychicPower (weaponProps), weaponMod, armor, armorMod, forcefield. */
export function applyCombatContext(item, context) {
  const sys = context.system;

  // ── Броня: генератор поля Друкхари + особые свойства брони ─────────────────
  // Амортизирующее требует Good.Q, Подавляющее — Best.Q; закрытые режимы
  // показываем неактивными, чтобы было видно, что даёт качество брони.
  if (item.type === "armor") {
    const suit = fieldSuitFor(item);
    if (suit) {
      context.fieldSuit      = suit.label;
      context.fieldSuitLabel = suit.uiLabel || "Поле брони";
      context.fieldModes     = availableFieldModes(item);
    }
    context.builtInArmorShield = builtInArmorShieldFor(item, item.parent || null);

    const activeProps = sys.properties || [];
    // Как у оружия: активные свойства — чипами, остальные — в выпадающем «добавить».
    context.armorPropsActive = activeProps
      .filter(key => ARMOR_PROPERTIES[key])
      .map(key => ({ key, def: ARMOR_PROPERTIES[key] }));
    context.armorPropsAvailable = Object.entries(ARMOR_PROPERTIES)
      .filter(([key]) => !activeProps.includes(key))
      .map(([key, def]) => ({ key, label: def.label }));

    context.armorWoundsBonusValue = Number(sys.woundsBonus) || Number(sys.wpBonus) || 0;
    context.isHardenedSkinItem = itemHasMech(item, "hardened-skin");
    context.hardenedSkinPreview = (context.isHardenedSkinItem && item.parent)
      ? resolveHardenedSkinAP(item.parent, item)
      : null;
    applyArmorHistoryContext(item, context);
  }

  // ── Оружие: особые свойства атаки (для psychicPower готовит psy-constructor.mjs) ──
  if (item.type === "weapon") {
    const active     = sys.weaponProps || [];
    const activeKeys = new Set(active.map(p => p.key));
    context.weaponPropsActive = active
      .map(p => ({
        key:      p.key,
        rating:   p.rating  ?? 0,
        rating2:  p.rating2 ?? 0,
        ratingF:  p.ratingF  ?? "",   // формула психосилы (PR, ½PR (окр.▲)…) — главнее числа
        rating2F: p.rating2F ?? "",
        def:      WEAPON_PROPERTIES[p.key]
      }))
      .filter(p => p.def);
    context.weaponPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !activeKeys.has(d.key));
  }

  // ── Оружие: доп. профили ББ и Демоническое Оружие ──────────────────────────
  if (item.type === "weapon") {
    context.weaponProfiles = (sys.profiles || []).map((prof, idx) => {
      const pActive     = Array.isArray(prof.weaponProps) ? prof.weaponProps : [];
      const pActiveKeys = new Set(pActive.map(p => p.key));
      return {
        idx,
        num:         idx + 2,
        label:       prof.label ?? "",
        damage:      prof.damage ?? "",
        damageType:  prof.damageType ?? "impact",
        penetration: prof.penetration ?? 0,
        range:       prof.range ?? "",
        propsActive: pActive
          .map(p => ({ key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0, def: WEAPON_PROPERTIES[p.key] }))
          .filter(p => p.def),
        propsAvailable: WEAPON_PROPERTIES_LIST.filter(d => !pActiveKeys.has(d.key))
      };
    });

    if (sys.daemonWeapon?.bound) {
      const dw = sys.daemonWeapon;
      const g  = DW_GODS_MAP[dw.god] || null;
      context.daemonWeaponColor    = g?.color || "#b477ff";
      context.daemonWeaponGodLabel = g?.label || "Неделимый";
      (dw.properties || []).forEach(dp => { dp.godLabel = (DW_GODS_MAP[dp.god]?.label) || "Неделимый"; });
    }
  }

  // ── Модификация оружия ─────────────────────────────────────────────────────
  if (item.type === "weaponMod") {
    if (!sys.effects) sys.effects = {};
    const e = sys.effects;
    if (e.rangeMult  === undefined) e.rangeMult  = 1;
    if (e.clipMult   === undefined) e.clipMult   = 1;
    if (e.reloadMult === undefined) e.reloadMult = 1;
    if (e.rofSemiSet === undefined) e.rofSemiSet = -1;
    if (e.rofFullSet === undefined) e.rofFullSet = -1;
    if (!Array.isArray(e.addProps))    e.addProps    = [];
    if (!Array.isArray(e.removeProps)) e.removeProps = [];
    if (!Array.isArray(e.propDeltas))  e.propDeltas  = [];
    if (!Array.isArray(e.condMods))    e.condMods    = [];

    const cat = sys.category || "ranged";
    context.modCategory     = cat;
    context.modGroupOptions = Object.entries(WEAPON_MOD_GROUPS[cat] || {})
      .map(([k, label]) => ({ key: k, label }));

    // Установка на оружие (только когда модификация принадлежит актору)
    const parentActor = item.parent;
    context.modInstallTargets = (parentActor?.items ?? [])
      .filter(i => i.type === "weapon")
      .map(i => ({ id: i.id, name: i.name, equipped: i.system.equipped }));

    // Даруемые свойства
    const addKeys = new Set(e.addProps.map(p => (typeof p === "string" ? p : p?.key)).filter(Boolean));
    context.modAddPropsActive = e.addProps.map(mapWeaponPropEntry).filter(Boolean);
    context.modAddPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !addKeys.has(d.key));

    // Убираемые свойства
    const remKeys = new Set(e.removeProps);
    context.modRemovePropsActive = e.removeProps
      .map(k => ({ key: k, def: WEAPON_PROPERTIES[k] }))
      .filter(p => p.def);
    context.modRemovePropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !remKeys.has(d.key));

    // Дельты рейтингов свойств (propDeltas)
    const deltaKeys = new Set(e.propDeltas.map(p => p?.key).filter(Boolean));
    context.modPropDeltasActive = e.propDeltas
      .filter(p => p?.key)
      .map(p => ({
        key:   p.key,
        delta: Number(p.delta ?? p.rating ?? 0) || 0,
        label: WEAPON_PROPERTIES[p.key]?.label ?? p.key,
        desc:  WEAPON_PROPERTIES[p.key]?.desc  ?? ""
      }));
    context.modPropDeltasAvailable = WEAPON_PROPERTIES_LIST.filter(d => d.rating && !deltaKeys.has(d.key));

    // Условные модификаторы (condMods)
    context.modCondMods = e.condMods.map((c, idx) => ({
      idx,
      label:   c?.label ?? "",
      atk:     Number(c?.atk)     || 0,
      dmg:     Number(c?.dmg)     || 0,
      pen:     Number(c?.pen)     || 0,
      dmgDice: Number(c?.dmgDice) || 0,
      note:    c?.note ?? ""
    }));

    context.weaponModHasAdvanced = Boolean(
      e.singleShotMod || e.semiMod || e.fullMod || e.aimMod || e.calledShotMod ||
      e.singleDmgMod || e.semiDmgMod || e.fullDmgMod ||
      e.reloadMod || (Number(e.reloadMult ?? 1) !== 1) ||
      e.clipSet || (Number(e.rofSemiSet ?? -1) >= 0) || (Number(e.rofFullSet ?? -1) >= 0) ||
      e.pointBlankRange || e.critFailMod || e.critBonus ||
      e.targetEvadeMod || e.shieldRatingPenalty ||
      e.damageTypeOverride || e.damageSubtype || e.shieldBlastDouble ||
      e.propDeltas.length || e.condMods.length
    );
  }

  // ── Боеприпасы (ammo) ──────────────────────────────────────────────────────
  if (item.type === "ammo") {
    if (sys.rangeMultiplier === undefined) sys.rangeMultiplier = 1;
    if (sys.clipMult        === undefined) sys.clipMult        = 1;
    if (!Array.isArray(sys.properties))  sys.properties  = [];
    if (!Array.isArray(sys.removeProps)) sys.removeProps = [];
    if (!Array.isArray(sys.condMods))    sys.condMods    = [];

    const addKeys = new Set(sys.properties.map(p => (typeof p === "string" ? p : p?.key)).filter(Boolean));
    context.ammoPropsActive = sys.properties.map(mapWeaponPropEntry).filter(Boolean);
    context.ammoPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !addKeys.has(d.key));

    const remKeys = new Set(sys.removeProps);
    context.ammoRemovePropsActive = sys.removeProps
      .map(k => ({ key: k, def: WEAPON_PROPERTIES[k] }))
      .filter(p => p.def);
    context.ammoRemovePropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !remKeys.has(d.key));

    context.ammoCondMods = sys.condMods.map((c, idx) => ({
      idx,
      label:    c?.label ?? "",
      atk:      Number(c?.atk)     || 0,
      dmg:      Number(c?.dmg)     || 0,
      pen:      Number(c?.pen)     || 0,
      dmgDice:  Number(c?.dmgDice) || 0,
      note:     c?.note ?? "",
      wpLabels: (Array.isArray(c?.wp) ? c.wp : []).map(k => WEAPON_PROPERTIES[k]?.label || k).join(", ")
    }));
  }

  // ── Модификация брони ──────────────────────────────────────────────────────
  if (item.type === "armorMod") {
    if (!sys.effects) sys.effects = {};
    const e = sys.effects;
    if (!Array.isArray(e.addProps))         e.addProps         = [];
    if (!Array.isArray(e.charBonuses))      e.charBonuses      = [];
    if (!Array.isArray(e.charValueBonuses)) e.charValueBonuses = [];
    if (!Array.isArray(e.skillBonuses))     e.skillBonuses     = [];
    if (!e.propRatings || typeof e.propRatings !== "object" || Array.isArray(e.propRatings)) e.propRatings = {};
    if (!e.forceField || typeof e.forceField !== "object") e.forceField = { rating: 0, rearRating: 0, kind: "", zones: "" };
    if (e.apMult === undefined) e.apMult = 1;

    const cat = sys.category || "armor";
    context.armorModCategory     = cat;
    context.armorModGroupOptions = Object.entries(ARMOR_MOD_GROUPS[cat] || {})
      .map(([k, label]) => ({ key: k, label }));
    context.armorModIsPower = cat === "powerSystem";

    // Установка на броню (для систем — силовая, аспектная или друкхарская)
    const parentActor = item.parent;
    context.armorInstallTargets = (parentActor?.items ?? [])
      .filter(i => i.type === "armor" && (cat !== "powerSystem" || i.system.armorType === "power" || i.system.armorType === "aspect" || i.system.armorType === "drukhari"))
      .map(i => ({ id: i.id, name: i.name, equipped: i.system.equipped }));

    // Даруемые свойства брони (чекбоксы + рейтинги для рейтинговых свойств)
    const activePropKeys = [];
    const mergedRatings = { ...e.propRatings };
    for (const p of e.addProps) {
      const k = typeof p === "string" ? p : p?.key;
      if (!k) continue;
      if (!activePropKeys.includes(k)) activePropKeys.push(k);
      if (p && typeof p === "object" && p.rating !== undefined && p.rating !== null && !(k in mergedRatings)) {
        mergedRatings[k] = p.rating;
      }
    }
    context.armorModProps = Object.entries(ARMOR_PROPERTIES).map(([key, def]) => ({
      key, label: def.label, desc: def.desc, active: activePropKeys.includes(key)
    }));
    context.armorModRatedPropsActive = activePropKeys
      .filter(k => RATED_ARMOR_PROPS.has(k) || (k in mergedRatings))
      .map(k => ({
        key:    k,
        label:  ARMOR_PROPERTIES[k]?.label ?? k,
        desc:   ARMOR_PROPERTIES[k]?.desc  ?? "",
        rating: mergedRatings[k] ?? ""
      }));

    // Бонусы характеристик (Unnatural + плоские значения)
    context.charBonusOptions = Object.entries(CHARACTERISTICS)
      .map(([k, m]) => ({ key: k, abbr: m.abbr, label: m.label }));
    context.charBonusesActive = e.charBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
    context.charValueBonusesActive = e.charValueBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));

    // Бонусы навыков и тестов
    context.skillKeyOptions = buildSkillKeyOptions();
    context.armorModSkillBonuses = e.skillBonuses.map((sb, idx) => ({
      idx,
      skill: sb?.skill ?? sb?.target ?? "",
      value: Number(sb?.value ?? sb?.mod ?? 0) || 0,
      cond:  sb?.cond ?? sb?.note ?? ""
    }));

    context.armorModHasAdvanced = Boolean(
      e.woundsBonus || e.initMod || e.speedMod || e.fearRating || e.sizeMod ||
      e.carrySBonus || e.flyer || e.weightPct || (Number(e.apMult ?? 1) !== 1) ||
      e.maxAgilityCap || e.superAP || e.critLegMod || e.haywireReduce ||
      e.forceField?.rating || e.forceField?.rearRating ||
      e.apVsWarpWeapon || e.immuneMelta || e.immuneDeflagrate || e.immuneBlinding ||
      e.noRun || e.noMove || e.noDodge || e.stripUnnaturalAg || e.removeConductive
    );
  }

  // ── Силовой щит ────────────────────────────────────────────────────────────
  if (item.type === "forcefield") {
    context.shieldNatures = Object.entries(SHIELD_NATURES).map(([k, v]) => ({ key: k, label: v }));
    context.shieldTypes   = Object.entries(SHIELD_TYPES).map(([k, v])   => ({ key: k, label: v }));

    if (sys.isSpecialRating) {
      context.ratingDisplay = "особый";
    } else {
      context.ratingDisplay = `${sys.ratingMin}–${sys.ratingMax}`;
      context.ratingDisplay += sys.overloadThreshold > 0
        ? `/${sys.overloadThreshold}` : "/−";
    }
    context.statusInfo = SHIELD_STATUS[sys.status] || SHIELD_STATUS.inactive;
  }

  // ── Оснащение техники (vehicleGear) ────────────────────────────────────────
  if (item.type === "vehicleGear") {
    if (!sys.effects || typeof sys.effects !== "object") sys.effects = {};
    if (!Array.isArray(sys.effects.grantTraits)) sys.effects.grantTraits = [];
    context.vehicleGearGrantTraits = sys.effects.grantTraits.join(", ");
    context.vehicleGearCategories = {
      general:     "Общее",
      dreadnought: "Дредноут",
      throne:      "Книга Трона",
      aeldari:     "Аэльдари",
      drukhari:    "Друкхари",
      harlequin:   "Арлекины",
      exodite:     "Экзодиты",
      daemonShell: "Демоническая оболочка"
    };
    context.vehicleGearRamTypes = {
      "":        "— (стандарт I(Cr))",
      impact:    "Ударный (I)",
      rending:   "Разрывной (R)",
      blast:     "Взрывной (X)",
      energy:    "Энергетический (E)"
    };
    context.hasActiveGearEffects = Object.values(sys.effects).some(v =>
      Array.isArray(v) ? v.length > 0 : Boolean(v)
    );
  }
}
