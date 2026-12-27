// module/sheets/vehicle/context.mjs
// Подготовка полного view-model листа техники (фасад поверх context-weapons и context-crew-rules).

import {
  CHASSIS_TYPES, CHASSIS_NOTES, VEHICLE_TYPES, CREW_ROLES,
  MOUNT_TYPES, ARMOUR_SIDES, VEHICLE_ALTITUDE_BANDS,
  VEHICLE_HIT_LOCATIONS, CREW_ACTIONS, VEHICLE_CRITS, VEHICLE_CRIT_LABEL,
  VEHICLE_BREAKAGES, VEHICLE_STATUS_EFFECTS,
  REPAIR_CONDITIONS, REPAIR_REQUIREMENTS, REQUISITION_NOTES
} from "../../constants/vehicle.mjs";
import { getAllowedAltitudeBands } from "../../combat/vehicle.mjs";
import {
  formatTraitRating,
  formatTraitEffectChips,
  resolveDefenseBadges,
  buildVehicleWeaponsContext
} from "./context-weapons.mjs";
import {
  normGearKey,
  matchesGearName,
  formatGearEffectChips,
  buildVehicleCrewAndRulesContext,
  buildVehicleAlertsContext
} from "./context-crew-rules.mjs";

export {
  normGearKey,
  matchesGearName,
  formatTraitRating,
  formatTraitEffectChips,
  formatGearEffectChips
};

export const FACTION_LABELS = Object.freeze({
  civilian: "Гражданские",
  "imperial-guard": "Астра Милитарум",
  astartes: "Адептус Астартес",
  dreadnought: "Дредноуты",
  "daemon-engine": "Демонические Машины",
  chaos: "Хаос",
  mechanicus: "Адептус Механикус",
  emplacements: "Орудийные Платформы",
  asuryani: "Аэльдари · Азуриане",
  drukhari: "Друкхари",
  harlequins: "Арлекины",
  exodites: "Экзодиты",
  necrons: "Некроны"
});

export const BOOK_LABELS = Object.freeze({
  machines: "DoomBC Machines",
  "aeldari-tech": "Книга Техники Аэльдари",
  necrons: "Liber Aeternum",
  houserules: "Хоумрул",
  throne: "Книга Трона",
  core: "Корбук"
});

export const RARITY_LABELS = Object.freeze({
  "-5": "Повсеместно", "-4": "Распространено", "-3": "Изобильно", "-2": "Обычно",
  "-1": "Средне", "0": "Дефицит", "1": "Редко", "2": "Очень редко",
  "3": "Чрезвычайно редко", "4": "Почти уникально", "5": "Уникально"
});

export const GOD_LABELS = Object.freeze({
  khorne: "Кхорн",
  nurgle: "Нургл",
  tzeentch: "Тзинч",
  slaanesh: "Слаанеш",
  undivided: "Неделимый Хаос"
});

export const RULE_TAG_LABELS = Object.freeze({
  faction: "Фракция",
  subfaction: "Подфракция",
  mobility: "Мобильность",
  defense: "Защита",
  combat: "Бой",
  note: "Примечание",
  transport: "Транспорт",
  shell: "Оболочка",
  passive: "Пассивное",
  aura: "Аура",
  death: "Гибель",
  active: "Активное",
  resource: "Ресурс",
  mount: "Крепление",
  psy: "Психика"
});

export const GEAR_CATEGORY_LABELS = Object.freeze({
  general: "Общее",
  dreadnought: "Дредноут",
  throne: "Книга Трона",
  aeldari: "Аэльдари",
  drukhari: "Друкхари",
  harlequin: "Арлекины",
  exodite: "Экзодиты",
  necrons: "Некроны",
  daemonShell: "Дем. оболочка"
});

const AELDARI_FACTIONS = new Set(["asuryani", "drukhari", "harlequins", "exodites"]);

export function formatRarity(avail) {
  const n = Number(avail);
  if (!Number.isFinite(n)) return { badge: "R 0", label: RARITY_LABELS["0"] };
  const clamped = Math.max(-5, Math.min(5, Math.round(n)));
  return {
    badge: `R ${clamped > 0 ? `+${clamped}` : clamped}`,
    label: RARITY_LABELS[String(clamped)] || ""
  };
}

/** Превратить устаревший HTML-блок в читаемый чистый текст без порчи сохранённых данных. */
export function stripHtmlToPlain(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(?:p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function prepareVehicleContext(sheet, context) {
  const actor = sheet.actor;
  const sys = actor.system;
  const derived = sys.derived || {};

  if (sheet.isEditable && !actor.getFlag("warhammer-dbc", "setupDone") && !sys.vehicleClass && !actor.items.size) {
    context.setupWelcome = {
      title: "Сформировать боевую машину",
      description: "Выберите готовый шаблон техники: характеристики, броня, места экипажа, орудия, черты, особые правила и снаряжение будут перенесены одним действием.",
      icon: "fa-truck-monster",
      buttonClass: "vehicle-preset-start",
      buttonIcon: "fa-book-open",
      buttonLabel: "Выбрать готовую технику",
      hint: "Все данные шаблона можно изменить после переноса."
    };
  }

  context.system = sys;
  context.derived = derived;
  context.isGM = Boolean(globalThis.game?.user?.isGM ?? context.isGM);
  context.isEditable = Boolean(sheet.isEditable);

  context.chassisTypes = CHASSIS_TYPES;
  context.chassisNote = CHASSIS_NOTES[sys.chassis?.type] || "";
  context.vehicleTypes = VEHICLE_TYPES;
  context.armourSides = ARMOUR_SIDES;
  context.crewRoles = CREW_ROLES;
  context.mountTypes = MOUNT_TYPES;
  context.hitLocations = VEHICLE_HIT_LOCATIONS;
  context.crewActions = CREW_ACTIONS;
  context.isWalker = sys.chassis?.type === "walker";

  const rar = formatRarity(sys.availability);
  context.headerMeta = {
    faction: sys.faction || "",
    factionLabel: FACTION_LABELS[sys.faction] || sys.subfaction || "",
    subfaction: sys.subfaction || "",
    book: sys.book || "",
    bookLabel: sys.source || BOOK_LABELS[sys.book] || "",
    houserule: Boolean(sys.houserule),
    rarityBadge: rar.badge,
    rarityLabel: rar.label,
    dimensions: sys.dimensions || ""
  };

  // Дредноут никогда не показывается на шагоходах Аэльдари и Демонических Оболочках.
  const isAeldari = AELDARI_FACTIONS.has(sys.faction) || sys.book === "aeldari-tech";
  const isDaemonShell = Boolean(sys.daemonShell?.enabled || sys.houserule === "daemonShells");
  if (typeof derived.isDreadnought === "boolean") {
    context.isDreadnought = derived.isDreadnought;
  } else {
    context.isDreadnought = !isAeldari && !isDaemonShell && Boolean(
      sys.dreadnought?.enabled
      || sys.faction === "dreadnought"
      || /дредноут|dreadnought/i.test(`${actor.name || ""} ${sys.vehicleClass || ""}`)
    );
  }

  const ds = sys.daemonShell || {};
  context.daemonShell = ds.enabled ? {
    enabled: true,
    god: ds.god || "",
    godLabel: GOD_LABELS[ds.god] || ds.god || "Хаос",
    allowedDaemons: ds.allowedDaemons || "",
    modifiers: ds.modifiers || "",
    hasResource: Boolean(ds.resourceLabel || Number(ds.resourceMax) > 0),
    resourceLabel: ds.resourceLabel || "Ресурс",
    resourceValue: Number(ds.resourceValue) || 0,
    resourceMax: Number(ds.resourceMax) || 0
  } : null;

  const st = sys.structure || {};
  const sMax = Number(derived.structureMax ?? st.max) || 0;
  const sVal = Number(st.value) || 0;
  context.structPct = sMax > 0 ? Math.max(0, Math.min(100, Math.round(sVal / sMax * 100))) : 0;
  context.structLevel = sMax <= 0 ? "na"
    : sVal <= 0 ? "dead"
    : context.structPct <= 33 ? "crit"
    : context.structPct <= 66 ? "warn" : "ok";
  context.structStatus = {
    na: "НЕ ЗАДАНА", dead: "УНИЧТОЖЕНА", crit: "КРИТИЧЕСКОЕ",
    warn: "ПОВРЕЖДЕНА", ok: "В НОРМЕ"
  }[context.structLevel];

  const def = resolveDefenseBadges(actor, sys, derived);
  context.defenseBadges = def.badges;
  context.deflector = def.deflector;
  context.deflectorDaemonic = def.deflectorDaemonic;
  context.flickerfield = def.hasFlicker || def.hasHolo;
  context.voidShields = def.vsMax > 0 ? {
    count: def.vsActive,
    max: def.vsMax,
    activeStructure: Number(sys.voidShields?.activeStructure ?? 20)
  } : null;
  context.autonomous = derived.autonomous
    ? { bs: derived.autonomousBS, operate: derived.autonomousOperate, aware: derived.autonomousAwareness }
    : null;

  context.critTables = Object.entries(VEHICLE_CRITS).map(([key, rows]) => ({
    key, label: VEHICLE_CRIT_LABEL[key] || key,
    rows: rows.map((text, i) => ({ level: i + 1, isMax: i === rows.length - 1, text }))
  }));
  context.breakages = VEHICLE_BREAKAGES;
  context.statusEffects = VEHICLE_STATUS_EFFECTS;
  context.repairConditions = REPAIR_CONDITIONS;
  context.repairRequirements = REPAIR_REQUIREMENTS;
  context.requisitionNotes = REQUISITION_NOTES;

  context.damageStates = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  context.stateOptions = [
    ...VEHICLE_BREAKAGES.map((b, i) => ({ value: `breakage:${i}`, label: `Поломка: ${b.name}` })),
    ...VEHICLE_STATUS_EFFECTS.map((s, i) => ({ value: `effect:${i}`, label: `Эффект: ${s.name}` }))
  ];

  const { stations, labelById } = buildVehicleCrewAndRulesContext(actor, sys, context, {
    formatRarity, stripHtmlToPlain, RULE_TAG_LABELS, GEAR_CATEGORY_LABELS
  });
  context.weapons = buildVehicleWeaponsContext(actor, stations, labelById);
  context.vhx = buildVehicleAlertsContext(sys, derived, context, stations, sMax, sVal);

  // Эшелон высоты и Крушение (для Скиммеров, Самолётов, Летунов, VTOL, Космолётов, Орбитальной высадки).
  const allowedAlt = getAllowedAltitudeBands(actor);
  const curAlt = String(derived.altitude || sys.altitude || "ground");
  const curAltBand = VEHICLE_ALTITUDE_BANDS[curAlt] || VEHICLE_ALTITUDE_BANDS.ground;
  context.altitudeControl = {
    canFly: allowedAlt.canFly,
    current: curAlt,
    currentLabel: curAltBand.label,
    rangedMod: curAltBand.rangedFromGroundMod,
    options: allowedAlt.bands.map(k => ({
      key: k,
      label: VEHICLE_ALTITUDE_BANDS[k]?.label || k,
      selected: k === curAlt
    }))
  };

  // Щит Волнореза (пассивная защита Лба/Бортов + активный Разряд / Перезарядка).
  const hasWS = Boolean(derived.waveSerpentShield || derived.traitFlags?.waveSerpentShield);
  context.waveSerpent = hasWS ? {
    present: true,
    discharged: Boolean(derived.waveSerpentDischarged || derived.traitFlags?.waveSerpentDischarged),
    strength: Number(derived.waveSerpentStrength || derived.traitFlags?.waveSerpentStrength) || 1,
    deflector: Number(derived.waveSerpentDeflector || derived.traitFlags?.waveSerpentDeflector) || 0,
    rechargeRounds: Number(
      actor.getFlag?.("warhammer-dbc", "waveSerpentRechargeRounds")
      ?? actor.flags?.["warhammer-dbc"]?.waveSerpentRechargeRounds
      ?? 0
    ) || 0
  } : null;

  // Бейджи ключевых систем наведения/шасси на вкладке «Бой».
  const combatFeatureBadges = [];
  if (derived.multiTargeter || derived.traitFlags?.multiTargeter) {
    combatFeatureBadges.push({ cls: "ok", icon: "fa-crosshairs", text: "Мультиприцел", tip: "Стрельба по разным целям без штрафа за разделение огня." });
  }
  if (derived.legion || derived.traitFlags?.legion) {
    combatFeatureBadges.push({
      cls: derived.legionPenalty < 0 ? "warn" : "cy",
      icon: "fa-helmet-safety",
      text: derived.legionSynergy ? "Легион (Астартес)" : "Легион",
      tip: derived.legionNote || "Техника Адептус Астартес."
    });
  }
  if (derived.indestructibleChassis || derived.traitFlags?.indestructibleChassis) {
    combatFeatureBadges.push({ cls: "ok", icon: "fa-shield-halved", text: "Неразрушимое Шасси", tip: "Крит −1; восстановление после уничтожения." });
  }
  context.combatFeatureBadges = combatFeatureBadges;
  context.hasTacticalStrip = Boolean(
    context.altitudeControl.canFly || context.waveSerpent || combatFeatureBadges.length
  );

  context.vehImg = (actor.img && !/mystery-man\.svg|actor-icons\/vehicle\.svg/i.test(actor.img))
    ? actor.img
    : "systems/warhammer-dbc/assets/rogue-trader/icons/rt-vehicle-tank.webp";

  return context;
}
