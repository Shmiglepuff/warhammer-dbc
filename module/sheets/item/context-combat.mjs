// module/sheets/item/context-combat.mjs
// Подготовка контекста для боевых предметов: оружие, доп. профили, демоническое оружие, броня, моды и силовые поля.

import { availableFieldModes, fieldSuitFor } from "../../constants/drukhari-armor-fields.mjs";
import { ARMOR_PROPERTIES, WEAPON_MOD_GROUPS,
         ARMOR_MOD_GROUPS }                  from "../../constants/items.mjs";
import { SHIELD_NATURES, SHIELD_TYPES,
         SHIELD_STATUS }                     from "../../constants/shield-enums.mjs";
import { WEAPON_PROPERTIES,
         WEAPON_PROPERTIES_LIST }            from "../../constants/weapon-properties.mjs";
import { CHARACTERISTICS }                   from "../../constants/characteristics.mjs";
import { DW_GODS_MAP }                       from "../../constants/demon-weapon.mjs";
import { applyArmorHistoryContext }          from "./armor-history.mjs";

/** Заполнить боевой контекст для weapon, psychicPower (weaponProps), weaponMod, armor, armorMod, forcefield. */
export function applyCombatContext(item, context) {
  const sys = context.system;

  // ── Броня: генератор поля Друкхари + особые свойства брони ─────────────────
  // Амортизирующее требует Good.Q, Подавляющее — Best.Q; закрытые режимы
  // показываем неактивными, чтобы было видно, что даёт качество брони.
  if (item.type === "armor") {
    const suit = fieldSuitFor(item);
    if (suit) {
      context.fieldSuit  = suit.label;
      context.fieldModes = availableFieldModes(item);
    }

    const activeProps = sys.properties || [];
    // Как у оружия: активные свойства — чипами, остальные — в выпадающем «добавить».
    context.armorPropsActive = activeProps
      .filter(key => ARMOR_PROPERTIES[key])
      .map(key => ({ key, def: ARMOR_PROPERTIES[key] }));
    context.armorPropsAvailable = Object.entries(ARMOR_PROPERTIES)
      .filter(([key]) => !activeProps.includes(key))
      .map(([key, def]) => ({ key, label: def.label }));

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
    if (!Array.isArray(sys.effects.addProps))    sys.effects.addProps = [];
    if (!Array.isArray(sys.effects.removeProps)) sys.effects.removeProps = [];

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
    const addKeys = new Set(sys.effects.addProps.map(p => p.key));
    context.modAddPropsActive = sys.effects.addProps
      .map(p => ({ key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0, def: WEAPON_PROPERTIES[p.key] }))
      .filter(p => p.def);
    context.modAddPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !addKeys.has(d.key));

    // Убираемые свойства
    const remKeys = new Set(sys.effects.removeProps);
    context.modRemovePropsActive = sys.effects.removeProps
      .map(k => ({ key: k, def: WEAPON_PROPERTIES[k] }))
      .filter(p => p.def);
    context.modRemovePropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !remKeys.has(d.key));
  }

  // ── Модификация брони ──────────────────────────────────────────────────────
  if (item.type === "armorMod") {
    if (!sys.effects) sys.effects = {};
    if (!Array.isArray(sys.effects.addProps))    sys.effects.addProps = [];
    if (!Array.isArray(sys.effects.charBonuses)) sys.effects.charBonuses = [];

    const cat = sys.category || "armor";
    context.armorModCategory     = cat;
    context.armorModGroupOptions = Object.entries(ARMOR_MOD_GROUPS[cat] || {})
      .map(([k, label]) => ({ key: k, label }));
    context.armorModIsPower = cat === "powerSystem";

    // Установка на броню (для систем — силовая или аспектная)
    const parentActor = item.parent;
    context.armorInstallTargets = (parentActor?.items ?? [])
      .filter(i => i.type === "armor" && (cat !== "powerSystem" || i.system.armorType === "power" || i.system.armorType === "aspect"))
      .map(i => ({ id: i.id, name: i.name, equipped: i.system.equipped }));

    // Даруемые свойства брони (чекбоксы)
    const activeProps = sys.effects.addProps;
    context.armorModProps = Object.entries(ARMOR_PROPERTIES).map(([key, def]) => ({
      key, label: def.label, desc: def.desc, active: activeProps.includes(key)
    }));

    // Бонусы характеристик
    context.charBonusOptions = Object.entries(CHARACTERISTICS)
      .map(([k, m]) => ({ key: k, abbr: m.abbr, label: m.label }));
    context.charBonusesActive = sys.effects.charBonuses.map(cb => ({
      stat: cb.stat, value: cb.value ?? 0, abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
    }));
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
