// module/sheets/vehicle/context.mjs
// Подготовка полного view-model листа техники (без тяжёлых статических импортов каталогов).

import {
  CHASSIS_TYPES, CHASSIS_NOTES, VEHICLE_TYPES, CREW_ROLES,
  MOUNT_TYPES, MOUNT_NOTES, ARMOUR_SIDES,
  VEHICLE_HIT_LOCATIONS, CREW_ACTIONS, VEHICLE_CRITS, VEHICLE_CRIT_LABEL,
  VEHICLE_BREAKAGES, VEHICLE_STATUS_EFFECTS,
  REPAIR_CONDITIONS, REPAIR_REQUIREMENTS, REQUISITION_NOTES
} from "../../constants/vehicle.mjs";

const ROLE_ORDER = ["commander", "driver", "gunner", "loader", "pilot", "passenger"];
const ROLE_ICON = {
  commander: "fa-star", driver: "fa-car", gunner: "fa-crosshairs",
  loader: "fa-box-open", pilot: "fa-plane", passenger: "fa-user"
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
  exodites: "Экзодиты"
});

export const BOOK_LABELS = Object.freeze({
  machines: "DoomBC Machines",
  "aeldari-tech": "Книга Техники Аэльдари",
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
  daemonShell: "Дем. оболочка"
});

const AELDARI_FACTIONS = new Set(["asuryani", "drukhari", "harlequins", "exodites"]);

const sgn = n => (n > 0 ? `+${n}` : `${n}`);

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

export function normGearKey(name) {
  return String(name || "")
    .replace(/\([^)]*\)/g, "")
    .toLocaleLowerCase("ru")
    .replace(/[ё]/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim();
}

export function matchesGearName(installedName, candidateName) {
  const cKey = normGearKey(candidateName);
  if (!cKey) return false;
  const parts = String(installedName || "").split("/").map(normGearKey).filter(Boolean);
  const full = normGearKey(installedName);
  if (full === cKey || parts.includes(cKey)) return true;
  return parts.some(p => p.length >= 4 && (p.includes(cKey) || cKey.includes(p)));
}

export function formatTraitRating(sys) {
  const s = sys || {};
  const lbl = String(s.ratingLabel || "").trim();
  if (lbl) return lbl;
  const parts = [];
  if (s.hasRating) parts.push(s.rating);
  if (s.hasRating2) parts.push(s.rating2);
  if (s.hasRating3) parts.push(s.rating3);
  return parts.length ? parts.join("/") : "";
}

export function formatTraitEffectChips(item) {
  const s = item?.system || {};
  const e = s.effects || {};
  const chips = [];
  if (Number(e.spdMod)) chips.push({ text: `SPD ${sgn(Number(e.spdMod))}`, tone: "ok" });
  if (Number(e.manoeuvreMod)) chips.push({ text: `Ман. ${sgn(Number(e.manoeuvreMod))}`, tone: "ok" });
  if (Number(e.swerveMod)) chips.push({ text: `Вираж ${sgn(Number(e.swerveMod))}`, tone: "ok" });
  if (e.swerveReroll) chips.push({ text: "Вираж ♻", tone: "ok" });
  if (e.extraSwerveReaction) chips.push({ text: "+1 Реакция", tone: "ok" });
  if (e.holoField) chips.push({ text: "Голополе −20", tone: "warp" });
  else if (e.flickerfield) chips.push({ text: "Мерцание −20", tone: "warp" });
  if (e.nightShield) chips.push({ text: "Ночной Щит", tone: "warp" });
  if (e.warded) chips.push({ text: "Warded", tone: "cy" });
  if (e.wraithbone) chips.push({ text: "Психокость", tone: "ok" });
  else if (e.haywireImmune) chips.push({ text: "Иммун. ЭМИ", tone: "ok" });
  if (e.deflectorShield) {
    const r = Number(s.rating) || 0;
    chips.push({ text: r ? `Дефлектор 1–${r}` : "Дефлектор", tone: e.deflectorDaemonic ? "warp" : "cy" });
  }
  if (e.voidShields) {
    const r = Number(s.rating) || 1;
    chips.push({ text: `Пуст. щиты ${r}`, tone: "cy" });
  }
  if (e.autonomous) {
    const ops = [s.rating, s.rating2, s.rating3].filter(v => Number(v) > 0).join("/");
    chips.push({ text: ops ? `Автопилот ${ops}` : "Автопилот", tone: "cy" });
  }
  if (e.ceramite) chips.push({ text: "Керамит", tone: "cy" });
  if (e.conductive) chips.push({ text: "Проводящая", tone: "warn" });
  if (e.volatile) chips.push({ text: "Взрывоопасн.", tone: "bad" });
  if (e.damageControl) chips.push({ text: "Контроль повр.", tone: "ok" });
  if (e.heroicPresence) chips.push({ text: "Героич. прис.", tone: "ok" });
  if (e.eldarWalker) chips.push({ text: "Шагоход Эльдар", tone: "cy" });
  if (e.flyer) chips.push({ text: "Летун", tone: "cy" });
  if (e.openTopped) chips.push({ text: "Open Topped", tone: "warn" });
  if (e.noMove) chips.push({ text: "Неподвижна", tone: "bad" });
  if (e.swerveDisabled) chips.push({ text: "Без Виража", tone: "warn" });
  if (e.smallMoveOnly) chips.push({ text: "Только Малый ход", tone: "warn" });
  if (Number(e.fullMoveSpdMult) > 0) chips.push({ text: `Полный ×${e.fullMoveSpdMult}`, tone: "ok" });
  if (e.ignoreDifficultTerrain) chips.push({ text: "Игнор ландшафта", tone: "ok" });
  if (e.critHalved) chips.push({ text: "½ крита", tone: "ok" });
  if (e.trackHitsToHull) chips.push({ text: "Ходовая→Корпус", tone: "cy" });
  if (e.siege) chips.push({ text: "Осадная", tone: "cy" });
  if (e.reloadRapid) chips.push({ text: "Автозарядник", tone: "ok" });
  if (e.ignoreCrewCrits) chips.push({ text: "Экипаж: иммун. критов", tone: "ok" });
  if (Number(e.spdDamageReduce) > 0) chips.push({ text: `−${e.spdDamageReduce} урон ход.`, tone: "ok" });
  if (Number(e.commandBonus)) chips.push({ text: `Команд. ${sgn(Number(e.commandBonus))}`, tone: "ok" });
  if (Number(e.repairBonus)) chips.push({ text: `Ремонт ${sgn(Number(e.repairBonus))}`, tone: "ok" });
  if (Number(e.fearRating) > 0) chips.push({ text: `Страх (${e.fearRating})`, tone: "warp" });
  return chips;
}

export function formatGearEffectChips(itemOrFx) {
  const e = itemOrFx?.system ? (itemOrFx.system.effects || {}) : (itemOrFx || {});
  const chips = [];
  if (Number(e.apAll)) chips.push({ text: `${sgn(Number(e.apAll))} AP Все`, tone: "ok" });
  if (Number(e.apFront)) chips.push({ text: `${sgn(Number(e.apFront))} AP Лоб`, tone: "ok" });
  if (Number(e.apSide)) chips.push({ text: `${sgn(Number(e.apSide))} AP Борт`, tone: "ok" });
  if (Number(e.apRear)) chips.push({ text: `${sgn(Number(e.apRear))} AP Корма`, tone: "ok" });
  if (Number(e.apVsDaemons)) chips.push({ text: `${sgn(Number(e.apVsDaemons))} AP vs Демоны`, tone: "cy" });
  if (Number(e.apVsLaserCover)) chips.push({ text: `${sgn(Number(e.apVsLaserCover))} AP Лазер/Укр.`, tone: "cy" });
  if (Number(e.spdMod)) chips.push({ text: `SPD ${sgn(Number(e.spdMod))}`, tone: "ok" });
  if (Number(e.manoeuvreMod)) chips.push({ text: `Ман. ${sgn(Number(e.manoeuvreMod))}`, tone: "ok" });
  if (Number(e.swerveMod)) chips.push({ text: `Вираж ${sgn(Number(e.swerveMod))}`, tone: "ok" });
  if (Number(e.sizeModHit)) chips.push({ text: `Size(поп.) ${sgn(Number(e.sizeModHit))}`, tone: "cy" });
  if (Number(e.rangedHitPenalty)) chips.push({ text: `Стрельба по цели ${sgn(Number(e.rangedHitPenalty))}`, tone: "warp" });
  if (Number(e.deflector) > 0) chips.push({ text: `Дефлектор 1–${e.deflector}`, tone: e.deflectorDaemonic ? "warp" : "cy" });
  if (e.holoField) chips.push({ text: "Голополе −20", tone: "warp" });
  if (e.nightShield) chips.push({ text: "Ночной Щит", tone: "warp" });
  if (e.warded) chips.push({ text: "Warded", tone: "cy" });
  if (e.haywireImmune) chips.push({ text: "Иммун. ЭМИ", tone: "ok" });
  if (Number(e.terrainMod)) chips.push({ text: `Ландшафт ${sgn(Number(e.terrainMod))}`, tone: "ok" });
  if (Number(e.trackCritMod)) chips.push({ text: `Крит ходовой ${sgn(Number(e.trackCritMod))}`, tone: "ok" });
  if (e.ignoreWheelSpdDmg) chips.push({ text: "Без −SPD колёс", tone: "ok" });
  if (Number(e.extraArmourSave) > 0) chips.push({ text: `Доп. броня ${e.extraArmourSave}+`, tone: "ok" });
  if (Number(e.fireResistBonus)) chips.push({ text: `Тушение ${sgn(Number(e.fireResistBonus))}`, tone: "ok" });
  if (e.ramDamageType || Number(e.ramPen) || Number(e.ramBonusDice) || e.ramNoDodgeBonus) {
    const rParts = ["Таран"];
    if (e.ramDamageType === "rending" || e.ramDamageType === "R") rParts.push("R");
    else if (e.ramDamageType) rParts.push(String(e.ramDamageType));
    if (Number(e.ramPen)) rParts.push(`Pen ${e.ramPen}`);
    if (Number(e.ramBonusDice)) rParts.push(`+${e.ramBonusDice}d10`);
    if (e.ramNoDodgeBonus) rParts.push("без укл.+20");
    chips.push({ text: rParts.join(" "), tone: "warn" });
  }
  if (Number(e.commandBonus)) chips.push({ text: `Команд. ${sgn(Number(e.commandBonus))}`, tone: "ok" });
  if (Number(e.repairBonus)) chips.push({ text: `Ремонт ${sgn(Number(e.repairBonus))}`, tone: "ok" });
  if (Number(e.fearRating) > 0) chips.push({ text: `Страх (${e.fearRating})`, tone: "warp" });
  if (Array.isArray(e.grantTraits) && e.grantTraits.length) {
    for (const t of e.grantTraits) if (t) chips.push({ text: `+${t}`, tone: "cy" });
  }
  return chips;
}

function resolveDefenseBadges(actor, sys, derived) {
  const d = derived || {};
  const tf = d.traitFlags || {};
  const traits = actor.items.filter(i => i.type === "vehicleTrait");
  const activeGear = actor.items.filter(i => i.type === "vehicleGear" && i.system?.active !== false);

  const hasHolo = Boolean(
    d.holoField || tf.holoField
    || traits.some(t => t.system?.effects?.holoField)
    || activeGear.some(g => g.system?.effects?.holoField)
  );
  const isDomino = hasHolo && traits.some(t => /домино|domino/i.test(t.name));
  const hasFlicker = Boolean(
    d.flickerfield || tf.flickerfield
    || traits.some(t => t.system?.effects?.flickerfield)
  );
  const hasNightShield = Boolean(
    d.nightShield || tf.nightShield
    || traits.some(t => t.system?.effects?.nightShield)
    || activeGear.some(g => g.system?.effects?.nightShield)
  );
  const hasWarded = Boolean(
    d.warded || tf.warded
    || traits.some(t => t.system?.effects?.warded)
    || activeGear.some(g => g.system?.effects?.warded)
  );
  const hasWraithbone = Boolean(
    d.wraithbone || tf.wraithbone
    || traits.some(t => t.system?.effects?.wraithbone)
  );
  const hasHaywireImmune = Boolean(
    d.haywireImmune || tf.haywireImmune || hasWraithbone
    || traits.some(t => t.system?.effects?.haywireImmune)
    || activeGear.some(g => g.system?.effects?.haywireImmune)
  );
  const hasSwerveReroll = Boolean(
    d.swerveReroll || tf.swerveReroll
    || traits.some(t => t.system?.effects?.swerveReroll)
    || (sys.factionRules || []).some(r => r?.id === "global-aeldari-pilot")
  );
  const hasExtraSwerve = Boolean(
    d.extraSwerveReaction || tf.extraSwerveReaction
    || traits.some(t => t.system?.effects?.extraSwerveReaction)
    || (sys.factionRules || []).some(r => r?.id === "global-aeldari-pilot")
  );
  const gearDeflector = activeGear.reduce((m, g) => Math.max(m, Number(g.system?.effects?.deflector) || 0), 0);
  const deflector = Math.max(Number(d.deflector) || 0, gearDeflector);
  const deflectorDaemonic = Boolean(
    d.deflectorDaemonic || activeGear.some(g => (Number(g.system?.effects?.deflector) || 0) >= deflector && g.system?.effects?.deflectorDaemonic)
  );
  const apVsLaserCover = Number(d.apVsLaserCover)
    || activeGear.reduce((s, g) => s + (Number(g.system?.effects?.apVsLaserCover) || 0), 0);
  const vsMax = Number(d.voidShieldsMax) || Number(sys.voidShields?.max) || 0;
  const vsRaw = sys.voidShields?.count ?? d.voidShieldsActive ?? vsMax;
  const vsActive = vsMax > 0 ? Math.max(0, Math.min(vsMax, Number(vsRaw) || 0)) : 0;

  const badges = [];
  if (hasHolo) {
    badges.push({
      cls: "warp", icon: "fa-wand-sparkles",
      text: isDomino ? "Домино Поле −20" : "Голополе −20",
      tip: "Стрельба дальше «в упор» −20; Size для попаданий −2; нельзя Прицеливание и Избирательные атаки."
    });
  } else if (hasFlicker) {
    badges.push({
      cls: "warp", icon: "fa-wand-sparkles",
      text: "Мерцающее Поле −20",
      tip: "Стрельба дальше «в упор» −20; Size для попаданий −2; нельзя Прицеливание и Избирательные атаки."
    });
  }
  if (hasNightShield) {
    badges.push({
      cls: "warp", icon: "fa-moon",
      text: "Ночной Щит",
      tip: "Сдвигаемые шаблоны по машине смещаются на 1d10 м."
    });
  }
  if (hasWarded) {
    badges.push({
      cls: "cy", icon: "fa-star-of-life",
      text: "Ограждённая",
      tip: "Warded: сопротивление психосилам и варп-эффектам."
    });
  }
  if (hasWraithbone) {
    badges.push({
      cls: "ok", icon: "fa-shield-virus",
      text: "Психокость · Иммун. ЭМИ",
      tip: "Игнорирует техн. Haywire; авторемонт 1 Структуры / 6 ч и 1 поломки / 24 ч."
    });
  } else if (hasHaywireImmune) {
    badges.push({
      cls: "ok", icon: "fa-bolt-slash",
      text: "Иммунитет ЭМИ",
      tip: "Игнорирует эффекты Haywire."
    });
  }
  if (vsMax > 0) {
    badges.push({
      cls: "cy", icon: "fa-circle-dot",
      text: `Пустотные Щиты ${vsActive}/${vsMax}`,
      tip: `Активных Пустотных Щитов: ${vsActive} из ${vsMax}.`
    });
  }
  if (deflector > 0) {
    badges.push({
      cls: deflectorDaemonic ? "warp" : "cy", icon: "fa-shield",
      text: `Дефлектор 1–${deflector}`,
      tip: `${deflectorDaemonic ? "Колдовской" : "Технологический"} щит-дефлектор — попадание отражается на 1d100 ≤ ${deflector}.`
    });
  }
  if (apVsLaserCover > 0) {
    badges.push({
      cls: "cy", icon: "fa-sun",
      text: `Спектр. Поле +${apVsLaserCover} AP`,
      tip: `+${apVsLaserCover} AP против лазерного оружия / укрытия.`
    });
  }
  if (hasSwerveReroll || hasExtraSwerve) {
    badges.push({
      cls: "ok", icon: "fa-rotate",
      text: hasSwerveReroll && hasExtraSwerve ? "Вираж ♻ +1 Реакция" : hasSwerveReroll ? "Вираж ♻" : "+1 Реакция (Вираж)",
      tip: "Переброс Виража, Полного Хода и Хаотичного Маневрирования; +1 Реакция только на Вираж."
    });
  }
  if (d.autonomous) {
    badges.push({
      cls: "", icon: "fa-robot",
      text: "Автопилот",
      tip: `Автопилот: BS ${d.autonomousBS} · Operate ${d.autonomousOperate} · Awareness ${d.autonomousAwareness}`
    });
  }

  return { badges, deflector, deflectorDaemonic, hasFlicker, hasHolo, vsMax, vsActive };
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

  // ── Шапка: фракция, книга, редкость, габариты ──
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

  // ── Дредноут (НИКОГДА не показывается на шагоходах Аэльдари и Демонических Оболочках!) ──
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

  // ── Демоническая Оболочка (полоса параметров и ресурса) ──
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

  // ── Шкала Структуры ──
  const st = sys.structure || {};
  const sMax = Number(st.max) || 0;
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

  // ── Защитные поля и бейджи ──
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

  // ── Справочники повреждений ──
  context.critTables = Object.entries(VEHICLE_CRITS).map(([key, rows]) => ({
    key, label: VEHICLE_CRIT_LABEL[key] || key,
    rows: rows.map((text, i) => ({ level: i + 1, isMax: i === rows.length - 1, text }))
  }));
  context.breakages = VEHICLE_BREAKAGES;
  context.statusEffects = VEHICLE_STATUS_EFFECTS;
  context.repairConditions = REPAIR_CONDITIONS;
  context.repairRequirements = REPAIR_REQUIREMENTS;
  context.requisitionNotes = REQUISITION_NOTES;

  // ── Живой трекер состояний машины ──
  context.damageStates = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  context.stateOptions = [
    ...VEHICLE_BREAKAGES.map((b, i) => ({ value: `breakage:${i}`, label: `Поломка: ${b.name}` })),
    ...VEHICLE_STATUS_EFFECTS.map((s, i) => ({ value: `effect:${i}`, label: `Эффект: ${s.name}` }))
  ];

  // ── Экипаж (станции) ──
  const rawStations = Array.isArray(sys.stations) ? sys.stations : [];
  const perRoleTotal = {};
  rawStations.forEach(s => { perRoleTotal[s.role] = (perRoleTotal[s.role] || 0) + 1; });
  const perRoleSeen = {};
  const labelById = {};
  const stations = rawStations.map(s => {
    perRoleSeen[s.role] = (perRoleSeen[s.role] || 0) + 1;
    const base = CREW_ROLES[s.role] || s.role;
    const label = perRoleTotal[s.role] > 1 ? `${base}-${perRoleSeen[s.role]}` : base;
    labelById[s.id] = label;
    let doc = null;
    if (s.uuid) { try { doc = fromUuidSync(s.uuid); } catch { doc = null; } }
    const occActor = doc?.actor ?? doc;
    return {
      id: s.id, role: s.role, roleLabel: base, label,
      icon: ROLE_ICON[s.role] || "fa-user",
      uuid: s.uuid || "", occupied: !!s.uuid,
      name: occActor?.name || s.name || (s.uuid ? "(недоступен)" : ""),
      img: occActor?.img || s.img || "icons/svg/mystery-man.svg",
      bs: occActor?.system?.characteristics?.bs?.total ?? null,
      missing: !!s.uuid && !occActor
    };
  }).sort((a, b) =>
    (ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
    || a.label.localeCompare(b.label, undefined, { numeric: true }));
  context.stations = stations;
  context.weaponStations = stations
    .filter(s => s.role !== "passenger")
    .map(s => ({ id: s.id, label: s.label + (s.occupied ? ` — ${s.name}` : " (пусто)") }));

  // ── Фракционные и особые правила техники ──
  const mapRule = (kind) => (r, idx) => ({
    idx, kind,
    id: r?.id || `${kind}-${idx}`,
    name: r?.name || "Правило",
    tag: r?.tag || (kind === "faction" ? "faction" : "passive"),
    tagLabel: RULE_TAG_LABELS[r?.tag] || (kind === "faction" ? "Фракция" : "Особое"),
    text: String(r?.text || "").trim()
  });
  context.factionRules = (Array.isArray(sys.factionRules) ? sys.factionRules : []).map(mapRule("faction"));
  context.specialRules = (Array.isArray(sys.specialRules) ? sys.specialRules : []).map(mapRule("special"));
  context.totalRulesCount = context.factionRules.length + context.specialRules.length;

  // ── Черты техники (Item type=vehicleTrait) ──
  context.vehTraits = actor.items
    .filter(i => i.type === "vehicleTrait")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(i => {
      const s = i.system || {};
      const displayRating = formatTraitRating(s);
      return {
        id: i.id, name: i.name, img: i.img,
        displayRating,
        rating: displayRating ? `(${displayRating})` : "",
        benefit: s.benefit || "",
        description: s.description || "",
        effectChips: formatTraitEffectChips(i)
      };
    });

  // ── Установленное оснащение техники (Item type=vehicleGear) ──
  const gearItems = actor.items
    .filter(i => i.type === "vehicleGear")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  context.equipment = gearItems.map(i => {
    const s = i.system || {};
    const gr = formatRarity(s.availability);
    return {
      id: i.id, name: i.name, img: i.img,
      active: s.active !== false,
      rarity: gr.badge,
      rarityLabel: gr.label,
      category: s.category || "general",
      categoryLabel: GEAR_CATEGORY_LABELS[s.category] || "",
      compatible: s.compatible || "",
      houserule: Boolean(s.houserule),
      effectChips: formatGearEffectChips(i),
      description: s.description || ""
    };
  });
  context.vehGear = context.equipment;

  // ── Опции, Варианты и Доступное оснащение ──
  context.vehOptions = (Array.isArray(sys.options) ? sys.options : []).map((o, idx) => {
    const or = formatRarity(o?.rarity ?? 0);
    return {
      idx,
      id: o?.id || `opt-${idx}`,
      name: o?.name || "Опция",
      text: String(o?.text || "").trim(),
      active: Boolean(o?.active),
      rarityBadge: or.badge,
      rarityLabel: or.label,
      gearName: o?.gearName || "",
      effectChips: o?.effects ? formatGearEffectChips(o.effects) : []
    };
  });
  context.vehVariants = (Array.isArray(sys.variants) ? sys.variants : []).map((v, idx) => {
    const vr = formatRarity(v?.rarity ?? 0);
    return {
      idx,
      id: v?.id || `var-${idx}`,
      name: v?.name || "Вариант",
      text: String(v?.text || "").trim(),
      active: Boolean(v?.active),
      rarityBadge: vr.badge,
      rarityLabel: vr.label
    };
  });
  const installedGearNames = gearItems.map(g => g.name);
  context.availGearChips = (Array.isArray(sys.availableEquipment) ? sys.availableEquipment : [])
    .filter(Boolean)
    .map(name => ({
      name: String(name),
      installed: installedGearNames.some(inst => matchesGearName(inst, name))
    }));
  context.hasOptionsPanel = Boolean(
    context.vehOptions.length || context.vehVariants.length || context.availGearChips.length || context.isGM
  );

  // ── Лор / описание без сырого HTML ──
  const rawLore = String(sys.lore || "").trim();
  const rawNotes = String(sys.notes || "");
  context.loreText = rawLore || (/<[a-z][^>]*>/i.test(rawNotes) ? stripHtmlToPlain(rawNotes) : "");

  // ── Орудия (Item type=weapon) ──
  context.weapons = actor.items
    .filter(i => i.type === "weapon")
    .map(i => {
      const s = i.system;
      const vm = s.vehicleMount || {};
      const isMelee = s.weaponClass === "melee";
      const isThrown = s.weaponClass === "thrown";
      const stOp = stations.find(x => x.id === vm.stationId);
      return {
        id: i.id, name: i.name, img: i.img, isMelee, isThrown,
        magPct: (Number(s.magazineMax) || 0) > 0
          ? Math.max(0, Math.min(100, Math.round((Number(s.magazineCur) || 0) / Number(s.magazineMax) * 100))) : 0,
        magEmpty: !isMelee && !isThrown && (Number(s.magazineMax) || 0) > 0 && !(Number(s.magazineCur) > 0),
        damage: s.damage || "—",
        pen: s.penetration || 0,
        range: s.range || 0,
        mag: (Number(s.magazineCur) > 9999 || Number(s.magazineMax) > 9999) ? "∞" : `${s.magazineCur ?? 0}/${s.magazineMax ?? 0}`,
        rof: `${s.rof_single ?? 0}/${s.rof_semi ?? 0}/${s.rof_full ?? 0}`,
        stationId: vm.stationId || "",
        stationLabel: vm.stationId ? (labelById[vm.stationId] || "—") : "—",
        operator: stOp?.occupied ? stOp.name : "",
        operatorBs: stOp?.bs ?? null,
        mount: vm.mount || "turret",
        mountLabel: MOUNT_TYPES[vm.mount] || vm.mount || "",
        mountNote: MOUNT_NOTES[vm.mount] || "",
        hArc: vm.hArc || "",
        vArc: vm.vArc || "",
        standard: !!vm.standard,
        reloads: vm.reloads ?? 10,
        options: (vm.options || []).map(n => ({ name: n, sel: n === i.name })),
        hasOptions: (vm.options || []).length > 1
      };
    });

  // ── Сводка шапки и тревоги (vhx) ──
  const tone = { ok: "ok", warn: "warn", crit: "bad", dead: "bad", na: "warn" }[context.structLevel] || "ok";
  const segN = Math.min(Math.max(sMax, 1), 30);
  const alerts = [];
  if (context.structLevel === "dead") alerts.push({ cls: "crit", icon: "fa-skull", text: "Уничтожена", tip: "Структура 0 или ниже" });
  else if (derived.halfWrecked) alerts.push({ cls: "crit", icon: "fa-car-burst", text: "Полуразрушена", tip: "" });
  if (Number(st.critical) > 0) alerts.push({ cls: "crit", icon: "fa-explosion", text: `Крит. урон ${st.critical}`, tip: "Отрицательная Структура" });
  if (derived.spdDamaged || Number(sys.chassis?.spdDamage) > 0) alerts.push({ cls: "warn", icon: "fa-gears", text: `Ходовая −${sys.chassis?.spdDamage || 0} SPD`, tip: "Повреждения ходовой" });
  if (derived.swerveDisabled) alerts.push({ cls: "warn", icon: "fa-ban", text: "Вираж недоступен", tip: "" });
  if (context.damageStates.length) alerts.push({ cls: "warn", icon: "fa-screwdriver-wrench", text: `Поломок: ${context.damageStates.length}`, tip: context.damageStates.map(x => x.label).join(", ") });
  const crewFilled = stations.filter(x => x.occupied).length;
  if (stations.length && !crewFilled) alerts.push({ cls: "warn", icon: "fa-user-slash", text: "Нет экипажа", tip: "Посадите персонажей на вкладке «Экипаж»" });

  context.vhx = {
    tone,
    segs: Array.from({ length: segN }, (_, i) => ({ on: sMax > 0 && i < Math.ceil(Math.max(0, sVal) / sMax * segN) })),
    alerts,
    crewFilled,
    crewTotal: stations.length,
    typeLabel: VEHICLE_TYPES[sys.vehicleType] || "",
    chassisLabel: CHASSIS_TYPES[sys.chassis?.type] || ""
  };

  return context;
}
