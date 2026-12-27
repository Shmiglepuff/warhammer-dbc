// module/sheets/item/context-ship-space.mjs
// Подготовка контекста для космических и корабельных предметов: component, cargo, torpedo, celestialBody.

import { shipQualityMods, qualityOptionsFor, effectiveWeapon,
         clampQuality, QUALITY_LABELS }                     from "../../constants/ship-quality.mjs";
import { SHIP_PROPERTIES, SHIP_PROPERTIES_LIST }            from "../../constants/ship-properties.mjs";
import { buildCargoTypeOptions, getCargoType, cargoRarity, SHIP_MOD_CHARS } from "../../constants/ship.mjs";
import { CARGO_FACTIONS } from "../../constants/ship-cargo-catalog.mjs";
import { TORPEDO_WARHEADS, TORPEDO_NAV_SYSTEMS,
         torpedoProfile }                                   from "../../constants/ship-combat.mjs";
import { BODY_TYPES, ZONES, STAR_CLASSES, BODY_SIZES, GRAVITY,
         ATMOSPHERE_PRESENCE, ATMOSPHERE_TYPE, CLIMATE, HABITABILITY, ALLEGIANCE,
         XENOS_SPECIES, RESOURCE_TYPES, RESOURCE_ICONS,
         WORLD_CLASSES, WORLD_ENVIRONMENTS, TITHE_GRADES }  from "../../constants/star-system.mjs";
import { STAR_SIZE_TIERS, STAR_COLOR_PRESETS, resolveStarAppearance } from "../../constants/star-appearance.mjs";

const COMP_KINDS = [
  ["hull", "Корпус", "Корпус", "space-shuttle"], ["drive", "Плазм. двигатель", "Двигатель", "rocket-thruster"],
  ["warp", "Варп-двигатель", "Варп", "vortex"], ["gellar", "Поле Геллера", "Геллер", "magic-shield"],
  ["voidShield", "Пустотные щиты", "Щиты", "energy-shield"], ["bridge", "Мостик", "Мостик", "watchtower"],
  ["lifeSustainer", "Жизнеобеспечение", "Жизнеоб.", "lungs"], ["quarters", "Жилые отсеки", "Отсеки", "night-sleep"],
  ["occulum", "Оккулум навигатора", "Оккулум", "third-eye"], ["astropath", "Астропатический узел", "Астропат", "radar-dish"],
  ["augur", "Ауспики", "Ауспики", "radar-dish"], ["weapon", "Орудие", "Орудие", "crosshair"],
  ["hold", "Трюм / отсек", "Трюм", "cargo-crate"], ["supplemental", "Улучшение", "Улучшение", "spanner"],
  ["history", "Странность корабля", "Странность", "cog"], ["other", "Прочее", "Прочее", "cog"]
];
const COMP_ESSENTIAL = new Set(["drive", "warp", "gellar", "voidShield", "bridge", "lifeSustainer", "quarters", "augur", "occulum", "astropath"]);
const COMP_ARCS = [["prow", "Н", "Нос"], ["dorsal", "НП", "Надпалубная"], ["port", "ЛБ", "Левый борт"], ["star", "ПБ", "Правый борт"], ["keel", "К", "Киль"]];
const COMP_STAT_HINTS = {
  intact:        "узел работает",
  unpowered:     "обесточен — не работает, чинится",
  damaged:       "повреждён — не работает, чинится",
  fire:          "пожар — не работает, требует тушения",
  depressurized: "разгерметизирован — работает в пустотных костюмах",
  destroyed:     "уничтожен — только замена"
};
const HULL_CHAR_ABBR  = { speed: "SPD", manoeuvrability: "MN", detection: "DT", voidShields: "VS", armour: "ARM", turretRating: "TR" };
const HULL_CHAR_LABEL = { speed: "Скорость", manoeuvrability: "Манёвренность", detection: "Обнаружение", voidShields: "Пустотные щиты", armour: "Броня", turretRating: "Класс турелей" };
const COMP_WTYPES = [
  ["macrobattery", "Макробатарея", "bright-explosion"], ["lance", "Лэнс", "lightning-helix"],
  ["nova", "Нова", "sun"], ["torpedo", "Торпеды", "rocket"], ["bay", "Ангар", "jet-fighter"], ["other", "Прочее", "crosshair"]
];
const COMP_WTYPE_LABELS = {
  macrobattery: "Макробатарея", lance: "Лэнс", nova: "Нова-орудие",
  torpedo: "Торпедный аппарат", bay: "Ангарный отсек", other: "Прочее"
};
const COMP_STATUSES = [
  ["intact", "Невредим", "checked-shield"], ["unpowered", "Обесточен", "battery-25"],
  ["damaged", "Повреждён", "hazard-sign"], ["fire", "Пожар", "flamer"],
  ["depressurized", "Разгерметиз.", "tornado"], ["destroyed", "Уничтожен", "skull-crossed-bones"]
];

/** Заполнить контекст корабельных и космических предметов. */
export function applyShipSpaceContext(item, context) {
  const sys = context.system;

  // ── Узел корабля: свойства (Aspects), качество и паспорт узла (cmx) ────────
  if (item.type === "component") {
    const active     = sys.shipProps || [];
    const activeKeys = new Set(active.map(p => p.key));
    context.shipPropsActive = active
      .map(p => ({ key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0, def: SHIP_PROPERTIES[p.key] }))
      .filter(p => p.def);
    context.shipPropsAvailable = SHIP_PROPERTIES_LIST.filter(d => !activeKeys.has(d.key));

    // Качество узла: выбор модификаторов и итоговые значения.
    const q        = sys.quality || "common";
    const def      = qualityOptionsFor(sys);
    const qm       = shipQualityMods(sys);
    const picked   = new Set(qm.picks.map(p => p.key));
    const isWeapon = sys.kind === "weapon";
    const ew       = isWeapon ? effectiveWeapon(sys) : null;
    context.quality = {
      show: q !== "common", label: QUALITY_LABELS[q] || q,
      sp: qm.sp, need: qm.need, custom: !!sys.qualityCustom, isWeapon,
      fixed:    def.fixed || [],
      options:  (def.options || []).map(o => ({ ...o, on: picked.has(o.key) })),
      effPower: clampQuality(sys.power, qm.power),
      effSpace: clampQuality(sys.space, qm.space),
      effSp:    (Number(sys.sp) || 0) + qm.sp,
      effS:     ew?.strength ?? 0, effDmg: ew?.damage || "—",
      effCrit:  ew?.crit ?? 0, effRng: ew?.range ?? 0
    };

    // «Паспорт узла» (cmx): плитки видов, качества, орудия, состояния.
    const kind = sys.kind || "supplemental", pw = Number(sys.power) || 0;
    const wt   = sys.weapon?.wType || "macrobattery", arc = sys.weapon?.arc || "";
    context.cmx = {
      isHull:     kind === "hull", isWeapon: kind === "weapon", isTorpedo: kind === "weapon" && wt === "torpedo",
      kindLabel:  (COMP_KINDS.find(k => k[0] === kind) || COMP_KINDS.at(-1))[1],
      kinds:      COMP_KINDS.map(([key, label, short, gi]) => ({ key, label, short, gi, on: key === kind, essential: COMP_ESSENTIAL.has(key) })),
      powerMode:  pw > 0 ? `потребляет ${pw}` : pw < 0 ? `вырабатывает ${-pw}` : "энергию не тратит",
      powerTone:  pw < 0 ? "gen" : pw > 0 ? "use" : "",
      qualities:  [["poor", "Poor"], ["common", "Common"], ["good", "Good"], ["best", "Best"]]
        .map(([key, label]) => ({ key, label, on: key === q })),
      hullChars:  ["speed", "manoeuvrability", "detection", "voidShields", "armour", "turretRating"].map(key => ({
        key, value: sys.chars?.[key] ?? 0, abbr: HULL_CHAR_ABBR[key], label: HULL_CHAR_LABEL[key]
      })),
      wtypes:     COMP_WTYPES.map(([key, label, gi]) => ({ key, label, gi, on: key === wt })),
      wtypeLabel: COMP_WTYPE_LABELS[wt] || "",
      arcs:       COMP_ARCS.map(([key, abbr, label]) => ({ key, abbr, label, on: key === arc })),
      statuses:   COMP_STATUSES.map(([key, label, gi]) => ({ key, label, gi, on: key === (sys.status || "intact") })),
      statusHint: COMP_STAT_HINTS[sys.status || "intact"] || ""
    };
    context.shipModChars = SHIP_MOD_CHARS;
  }

  // ── Груз корабля ───────────────────────────────────────────────────────────
  if (item.type === "cargo") {
    context.cargoTypeOptions = buildCargoTypeOptions(sys.cargoType);
    context.cargoTypeInfo    = getCargoType(sys.cargoType);
    context.cargoRarityInfo  = cargoRarity(sys);
    context.cargoFactions    = CARGO_FACTIONS;
    const qty = Math.max(0, Number(sys.quantity) || 0);
    context.cargoTotalLc    = (Number(sys.lc) || 0) * qty;
    context.cargoTotalPrice = (Number(sys.price) || 0) * qty;
  }

  // ── Торпеда (боеголовка + система наведения) ───────────────────────────────
  if (item.type === "torpedo") {
    context.torpedoWarheadOptions = TORPEDO_WARHEADS.map(t =>
      `<option value="${t.id}"${t.id === sys.warhead ? " selected" : ""}>${t.label}</option>`).join("");
    context.torpedoNavOptions = TORPEDO_NAV_SYSTEMS.map(n =>
      `<option value="${n.id}"${n.id === sys.navSystem ? " selected" : ""}>${n.label}</option>`).join("");
    context.torpedoProfile = torpedoProfile(sys.warhead, sys.navSystem);

    // Запасы боеголовок/систем наведения в грузах корабля-носителя.
    const parent    = item.parent;
    const whLabel   = (TORPEDO_WARHEADS.find(t => t.id === sys.warhead) || {}).label || "";
    const navLabel  = (TORPEDO_NAV_SYSTEMS.find(n => n.id === sys.navSystem) || {}).label || "";
    const navNeeded = sys.navSystem !== "standard";   // Стандартная — в комплекте с боеголовкой
    if (parent && parent.type === "ship") {
      const whCargo  = parent.items.find(i => i.type === "cargo" && i.name === `Боеголовка: ${whLabel}`);
      const navCargo = parent.items.find(i => i.type === "cargo" && i.name === `Система наведения: ${navLabel}`);
      context.torpedoStock = {
        onShip: true, navNeeded,
        whName: `Боеголовка: ${whLabel}`, navName: `Система наведения: ${navLabel}`,
        whHas: !!whCargo, whQty: whCargo ? (Number(whCargo.system.quantity) || 0) : 0,
        navHas: !!navCargo, navQty: navCargo ? (Number(navCargo.system.quantity) || 0) : 0
      };
    } else {
      context.torpedoStock = { onShip: false, navNeeded };
    }
  }

  // ── Небесное тело (звёздная система) ───────────────────────────────────────
  if (item.type === "celestialBody") {
    const opts = (obj) => Object.entries(obj).map(([key, v]) => ({ key, label: v.label ?? v }));
    context.cbBodyTypes    = Object.entries(BODY_TYPES).map(([key, v]) => ({ key, label: v.label, icon: v.icon }));
    context.cbZones        = opts(ZONES);
    context.cbStarClasses  = opts(STAR_CLASSES);
    const starApp = resolveStarAppearance({
      starClass: sys.starClass || "yellowDwarf",
      starColorPreset: sys.starColorPreset || "",
      starCustomColor: sys.starCustomColor || "",
      starSize: sys.starSize || 0
    });
    if (sys.starSize === undefined || sys.starSize === null) sys.starSize = 0;
    context.cbStarApp = starApp;
    context.cbStarColorPresets = Object.values(STAR_COLOR_PRESETS).map(p => ({ key: p.key, label: p.label, hex: p.hex, group: p.group }));
    context.cbStarSizeTiers = Object.values(STAR_SIZE_TIERS).map(t => ({
      tier: t.tier,
      label: starApp.isSingularity ? t.holeLabel : t.label
    }));
    context.cbBodySizes    = opts(BODY_SIZES);
    context.cbGravity      = opts(GRAVITY);
    context.cbAtmPres      = opts(ATMOSPHERE_PRESENCE);
    context.cbAtmType      = opts(ATMOSPHERE_TYPE);
    context.cbClimate      = opts(CLIMATE);
    context.cbHabit        = opts(HABITABILITY);
    context.cbAllegiance   = opts(ALLEGIANCE);
    context.cbXenos        = opts(XENOS_SPECIES);
    context.cbWorldClasses = opts(WORLD_CLASSES);
    context.cbWorldEnv     = opts(WORLD_ENVIRONMENTS);
    context.cbTithe        = opts(TITHE_GRADES);

    // Улучшения, видимые зрителю (открытые — всегда; скрытые — после разведки; тайные — после раскрытия).
    const gm      = game.user.isGM;
    const visImps = (sys.improvements || []).filter(im => gm || (im.secret ? sys.revealed : (im.hidden ? sys.scouted : true)));
    const impBonus = {};
    for (const im of visImps) {
      for (const k in (im.res || {})) {
        if (im.cat === "military" && k === "weapons") continue;
        impBonus[k] = (impBonus[k] || 0) + Number(im.res[k] || 0);
      }
    }
    context.cbResources = Object.entries(RESOURCE_TYPES).map(([key, v]) => ({
      key, label: v.label, cat: v.cat, icon: RESOURCE_ICONS[key] || "", bonus: impBonus[key] || 0
    }));
    context.cbImprovements = visImps.map(im => ({
      name:  im.name, desc: im.desc,
      flag:  gm ? (im.secret ? "Тайное" : im.hidden ? "скрыто до разведки" : "") : "",
      dim:   gm && (im.secret ? !sys.revealed : (im.hidden ? !sys.scouted : false)),
      bonus: Object.entries(RESOURCE_TYPES).filter(([k]) => Number(im.res?.[k])).map(([k, v]) => `${v.label} +${im.res[k]}`).join(", ")
    }));

    // Родитель (орбита): другие небесные тела этой же системы.
    const host = item.parent;
    context.cbParents = (host?.items ?? [])
      .filter(i => i.type === "celestialBody" && i.id !== item.id)
      .map(i => ({
        id: i.id,
        name: (!gm && i.system?.signal && !i.system?.scouted) ? "Неопознанный сигнал" : i.name
      }));
    context.cbHasXenos = sys.allegiance === "xenos" || sys.xenosSpecies;
    // Разведка: ГМ видит всё; игрок — только после разведки тела.
    context.cbIsGM    = gm;
    context.cbScouted = gm || !!sys.scouted;
    context.cbMasked  = !gm && !!sys.signal && !sys.scouted;
    // Секретные данные (оборона / истинная природа) — видит ГМ всегда, игрок — после раскрытия.
    context.cbShowSecret = gm || !!sys.revealed;
  }
}
