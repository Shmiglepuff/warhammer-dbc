// module/sheets/vehicle/context-crew-rules.mjs
// Экипаж, правила, черты, оснащение, опции и тревоги техники.

import { CHASSIS_TYPES, VEHICLE_TYPES, CREW_ROLES } from "../../constants/vehicle.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { formatTraitRating, formatTraitEffectChips } from "./context-weapons.mjs";

const ROLE_ORDER = ["commander", "driver", "gunner", "loader", "pilot", "passenger"];
const ROLE_ICON = {
  commander: "fa-star", driver: "fa-car", gunner: "fa-crosshairs",
  loader: "fa-box-open", pilot: "fa-plane", passenger: "fa-user"
};
const sgn = n => (n > 0 ? `+${n}` : `${n}`);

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

export function buildVehicleCrewAndRulesContext(actor, sys, context, deps) {
  const { formatRarity, stripHtmlToPlain, RULE_TAG_LABELS, GEAR_CATEGORY_LABELS } = deps;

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
        id: i.id, name: i.name, img: resolveSheetItemIcon(i), displayRating,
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
      id: i.id, name: i.name, img: resolveSheetItemIcon(i),
      active: s.active !== false,
      rarity: gr.badge, rarityLabel: gr.label,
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
      idx, id: o?.id || `opt-${idx}`, name: o?.name || "Опция",
      text: String(o?.text || "").trim(), active: Boolean(o?.active),
      rarityBadge: or.badge, rarityLabel: or.label, gearName: o?.gearName || "",
      effectChips: o?.effects ? formatGearEffectChips(o.effects) : []
    };
  });
  context.vehVariants = (Array.isArray(sys.variants) ? sys.variants : []).map((v, idx) => {
    const vr = formatRarity(v?.rarity ?? 0);
    return {
      idx, id: v?.id || `var-${idx}`, name: v?.name || "Вариант",
      text: String(v?.text || "").trim(), active: Boolean(v?.active),
      rarityBadge: vr.badge, rarityLabel: vr.label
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

  const rawLore = String(sys.lore || "").trim();
  const rawNotes = String(sys.notes || "");
  context.loreText = rawLore || (/<[a-z][^>]*>/i.test(rawNotes) ? stripHtmlToPlain(rawNotes) : "");

  // ── Активные таланты экипажа и пилота Дредноута ──
  const ct = sys.derived?.crewTalents || {};
  const matched = Array.isArray(ct.matched) ? ct.matched.map(m => ({
    ...m,
    roleLabel: CREW_ROLES[m.role] || (m.role === "dreadnought" ? "Дредноут" : "Экипаж"),
    icon: ROLE_ICON[m.role] || "fa-user-gear"
  })) : [];
  const summaryChips = [];
  if (ct.spdBonus)         summaryChips.push({ text: `SPD ${sgn(ct.spdBonus)}`, tone: "ok" });
  if (ct.manoeuvreBonus)   summaryChips.push({ text: `Манёвр ${sgn(ct.manoeuvreBonus)}`, tone: "ok" });
  if (ct.swerveBonus)      summaryChips.push({ text: `Вираж ${sgn(ct.swerveBonus)}`, tone: "ok" });
  if (ct.swerveReroll)     summaryChips.push({ text: "Вираж ♻", tone: "ok" });
  if (ct.bsBonus)          summaryChips.push({ text: `BS ${sgn(ct.bsBonus)}`, tone: "ok" });
  if (ct.wsBonus)          summaryChips.push({ text: `WS ${sgn(ct.wsBonus)}`, tone: "ok" });
  if (ct.twinLinkedBonus)  summaryChips.push({ text: `Спаренн. +${ct.twinLinkedBonus} попад.`, tone: "cy" });
  if (ct.ramBonusDice || ct.ramBonusFlat || ct.ramPen) {
    const rb = ["Таран"];
    if (ct.ramBonusDice) rb.push(`+${ct.ramBonusDice}d10`);
    if (ct.ramBonusFlat) rb.push(sgn(ct.ramBonusFlat));
    if (ct.ramPen) rb.push(`Pen +${ct.ramPen}`);
    summaryChips.push({ text: rb.join(" "), tone: "warn" });
  }
  if (ct.ramCounterReduce) summaryChips.push({ text: `Ответн. Таран −${ct.ramCounterReduce}`, tone: "ok" });
  if (ct.critReduce)       summaryChips.push({ text: `Крит −${ct.critReduce}`, tone: "ok" });
  if (ct.apAllBonus)       summaryChips.push({ text: `AP Все ${sgn(ct.apAllBonus)}`, tone: "ok" });
  if (ct.apFrontBonus)     summaryChips.push({ text: `AP Лоб ${sgn(ct.apFrontBonus)}`, tone: "ok" });
  if (ct.siegeBonusPen || ct.siegeBonusDmg) {
    summaryChips.push({ text: `Осада +${ct.siegeBonusDmg || 0} Dmg / +${ct.siegeBonusPen || 0} Pen`, tone: "warn" });
  }
  if (ct.extraReaction)    summaryChips.push({ text: `+${ct.extraReaction} Реакция`, tone: "cy" });
  if (ct.commandAuraBonus) summaryChips.push({ text: `Команд. ${sgn(ct.commandAuraBonus)}`, tone: "cy" });
  if (ct.ignoreTerrainPenalty) summaryChips.push({ text: "Игнор ландшафта", tone: "ok" });
  if (ct.sanityLossHalved) summaryChips.push({ text: "Потеря Рассудка ÷2", tone: "cy" });
  context.crewTalents = {
    count: matched.length,
    matched,
    summaryChips,
    notes: Array.isArray(ct.notes) ? ct.notes : []
  };

  return { stations, labelById };
}

export function buildVehicleAlertsContext(sys, derived, context, stations, sMax, sVal) {
  const st = sys.structure || {};
  const tone = { ok: "ok", warn: "warn", crit: "bad", dead: "bad", na: "warn" }[context.structLevel] || "ok";
  const segN = Math.min(Math.max(sMax, 1), 30);
  const alerts = [];
  if (context.structLevel === "dead") alerts.push({ cls: "crit", icon: "fa-skull", text: "Уничтожена", tip: "Структура 0 или ниже" });
  else if (derived.halfWrecked) alerts.push({ cls: "crit", icon: "fa-car-burst", text: "Полуразрушена", tip: "" });
  if (Number(st.critical) > 0) alerts.push({ cls: "crit", icon: "fa-explosion", text: `Крит. урон ${st.critical}`, tip: "Отрицательная Структура" });
  if (derived.spdDamaged || Number(sys.chassis?.spdDamage) > 0) alerts.push({ cls: "warn", icon: "fa-gears", text: `Ходовая −${sys.chassis?.spdDamage || 0} SPD`, tip: "Повреждения ходовой" });
  if (derived.swerveDisabled) alerts.push({ cls: "warn", icon: "fa-ban", text: "Вираж недоступен", tip: "" });
  if (context.damageStates.length) alerts.push({ cls: "warn", icon: "fa-screwdriver-wrench", text: `Поломок: ${context.damageStates.length}`, tip: context.damageStates.map(x => x.label).join(", ") });
  if (derived.altitude && derived.altitude !== "ground") {
    alerts.push({ cls: "warn", icon: "fa-plane-up", text: derived.altitudeLabel || derived.altitude, tip: `Эшелон высоты: наземный огонь ${derived.altitudeRangedMod || 0}` });
  }
  if (derived.waveSerpentShield && derived.waveSerpentDischarged) {
    alerts.push({ cls: "warn", icon: "fa-wave-square", text: "Щит Волнореза разряжен", tip: "Пассивная защита отключена до перезарядки" });
  }
  if (Number(derived.legionPenalty) < 0) {
    alerts.push({ cls: "warn", icon: "fa-helmet-safety", text: `Легион ${derived.legionPenalty}`, tip: derived.legionNote || "" });
  }
  const crewFilled = stations.filter(x => x.occupied).length;
  if (stations.length && !crewFilled) alerts.push({ cls: "warn", icon: "fa-user-slash", text: "Нет экипажа", tip: "Посадите персонажей на вкладке «Экипаж»" });

  return {
    tone,
    segs: Array.from({ length: segN }, (_, i) => ({ on: sMax > 0 && i < Math.ceil(Math.max(0, sVal) / sMax * segN) })),
    alerts,
    crewFilled,
    crewTotal: stations.length,
    typeLabel: VEHICLE_TYPES[sys.vehicleType] || "",
    chassisLabel: CHASSIS_TYPES[sys.chassis?.type] || ""
  };
}
