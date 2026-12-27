// module/sheets/ship/context.mjs — подготовка контекста (getData) листа корабля.
import { effectiveWeapon, shipQualityMods, QUALITY_LABELS } from "../../constants/ship-quality.mjs";
import {
  SHIP_CHARS, SHIP_TYPES, getCargoType, CARGO_QUALITY, SHIP_WEAPON_ARCS,
  CARGO_TRADE, cargoRarity, WC_ORDER,
  CREW_POP_TABLE, CREW_MORALE_TABLE, CREW_RATING_TABLE, crewActiveRows, OFFICER_POSTS,
  crewActionsPerSR, moralePerInfluence
} from "../../constants/ship.mjs";
import { SHIP_DEFILEMENT_THRESHOLDS } from "../../constants/ship-corruption.mjs";
import {
  SHIP_MANEUVERS, SHIP_LONG_ACTIONS, TORPEDO_NAV_SYSTEMS, NODE_STATES, torpedoProfile
} from "../../constants/ship-combat.mjs";
import { SHIP_RELATIONS } from "../../constants/ship-tokens.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { resolveSheetItemIcon, resolveShipWeaponIcon } from "../../helpers/hud-icons.mjs";
import { buildBlueprint, schemImage, BLUEPRINT_ICONS } from "../ship-blueprint.mjs";
import { CRAFT_KINDS } from "../../constants/small-craft-enums.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  CRAFT_STATE, CRAFT_STRENGTH, CRAFT_LAUNCH, CRAFT_FUEL,
  KIND_LABELS, WTYPE_ICONS, KIND_ICONS, ARC_ABBR, WTYPE_LABELS,
  NODE_STATUS_LABELS, STASH_TYPE_LABELS, propLabel, isNodeDown
} from "./constants.mjs";
import { buildApothecarionContext } from "./apothecarion-context.mjs";
import { buildActorWalletVM } from "../../apps/trade/wallet-ui.mjs";
import { resolveShipWeaponProperties } from "../../combat/void-combat.mjs";

/** Сборка полного контекста шаблона ship-sheet.hbs. */
export function buildShipContext(sheet, context) {
  const actor = sheet.actor;
  const sys = actor.system;

  // Один проход по actor.items вместо 8+ повторных .filter() на каждый рендер листа корабля.
  const compItems = [];
  const storedCompItems = [];
  const weaponCompItems = [];
  const bayItems = [];
  const downCompItems = [];
  const cargoItems = [];
  const torpedoItems = [];
  const smallCraftItems = [];
  const otherStashItems = [];
  let hasHullItem = false;
  for (const i of actor.items) {
    if (i.type === "component") {
      if (i.system?.stored) {
        storedCompItems.push(i);
        continue;
      }
      compItems.push(i);
      const kind = i.system.kind;
      if (kind === "hull") hasHullItem = true;
      else if (isNodeDown(i.system)) downCompItems.push(i);
      if (kind === "weapon") {
        if (i.system.weapon?.wType === "bay") bayItems.push(i);
        else weaponCompItems.push(i);
      }
    } else if (i.type === "cargo") {
      cargoItems.push(i);
    } else if (i.type === "torpedo") {
      torpedoItems.push(i);
    } else if (i.type === "smallCraft") {
      smallCraftItems.push(i);
    } else {
      otherStashItems.push(i);
    }
  }

  if (sheet.isEditable && !actor.getFlag("warhammer-dbc", "setupDone") && !hasHullItem) {
    context.setupWelcome = {
      title: "Поставить корабль на учёт",
      description: "Начните с выбора корпуса: он задаст характеристики судна, энергию, пространство и орудийные позиции. Остальные узлы добавляются на полноценном листе.",
      icon: "fa-shuttle-space",
      buttonClass: "ship-hull-start",
      buttonIcon: "fa-book-open",
      buttonLabel: "Выбрать корпус корабля",
      hint: "После установки корпуса этот экран исчезнет автоматически."
    };
  }
  context.system        = sys;
  context.derived       = sys.derived || {};
  const isUnlinkedToken = Boolean(actor.isToken && !actor.token?.actorLink);
  const baseWorldActor = isUnlinkedToken ? (globalThis.game?.actors?.get?.(actor.id) ?? null) : null;
  context.unlinkedToken = isUnlinkedToken ? {
    sceneName: actor.token?.parent?.name || "",
    hasBaseActor: Boolean(baseWorldActor),
    canLink: Boolean(globalThis.game?.user?.isGM && actor.token && baseWorldActor)
  } : null;
  context.shipImg       = (actor.img && !/mystery-man\.svg|actor-icons\/ship\.svg|icons\/svg\/anchor\.svg/i.test(actor.img))
    ? actor.img
    : "systems/warhammer-dbc/assets/rogue-trader/icons/rt-ship-imperial.webp";
  context.shipTypes     = SHIP_TYPES;
  context.shipChars     = SHIP_CHARS;
  context.shipRelations = SHIP_RELATIONS;

  context.components = compItems
    .slice()
    .sort((a, b) => (a.system.kind === "hull" ? -1 : b.system.kind === "hull" ? 1 : a.name.localeCompare(b.name)))
    .map(i => ({
      id: i.id, name: i.name, img: resolveSheetItemIcon(i),
      kind: i.system.kind, kindLabel: KIND_LABELS[i.system.kind] || i.system.kind,
      kindIcon: KIND_ICONS[i.system.kind] || "fa-gear",
      isHull: i.system.kind === "hull",
      power: i.system.kind === "hull" ? "—" : (i.system.power ?? 0),
      space: i.system.kind === "hull" ? "—" : (i.system.space ?? 0),
      sp: i.system.sp ?? 0,
      external: !!i.system.external,
      damaged:  isNodeDown(i.system),
      aspects:  (i.system.shipProps || []).map(propLabel).filter(Boolean).join(", ")
                || i.system.aspects || ""
    }));

  // Запасные узлы корабля в трюме (не установлены на верфи: system.stored === true).
  context.storedComponents = storedCompItems
    .slice()
    .sort((a, b) => (a.system.kind || "").localeCompare(b.system.kind || "") || a.name.localeCompare(b.name, "ru"))
    .map(i => {
      const s = i.system || {};
      const isW = s.kind === "weapon";
      const ew = isW ? effectiveWeapon(s) : null;
      const wLbl = isW ? (WTYPE_LABELS[ew?.wType] || ew?.wType || "") : "";
      const weaponMeta = isW
        ? (ew?.wType === "bay"
          ? `Ангар · S ${ew.strength || 0}`
          : `${wLbl} · S ${ew?.strength ?? 0} · ${ew?.wType === "torpedo" ? "боеголовка" : (ew?.damage || "—")} · ${ew?.range ?? 0} ПЕ`)
        : "";
      return {
        id: i.id,
        name: i.name,
        img: isW ? resolveShipWeaponIcon(i) : resolveSheetItemIcon(i),
        kind: s.kind || "supplemental",
        kindLabel: KIND_LABELS[s.kind] || s.kind || "Узел",
        kindIcon: KIND_ICONS[s.kind] || "fa-gear",
        isHull: s.kind === "hull",
        isWeapon: isW,
        power: s.kind === "hull" ? (s.hull?.powerGen ?? 0) : (s.power ?? 0),
        space: s.kind === "hull" ? (s.hull?.spaceMax ?? 0) : (s.space ?? 0),
        sp: s.sp ?? 0,
        hulls: s.hulls || "",
        qualityLabel: s.quality && s.quality !== "common" ? (QUALITY_LABELS[s.quality] || s.quality) : "",
        weaponMeta,
        aspects: (s.shipProps || []).map(propLabel).filter(Boolean).join(", ") || s.aspects || ""
      };
    });
  context.storedComponentsCount = context.storedComponents.length;

  // Орудия для вкладки «Бой».
  const shipAimer = context.derived.aimer || 0;
  const slowReloadMap = context.derived.combat?.slowReloadMap || {};
  context.weapons = weaponCompItems
    .map(i => {
      const props = i.system.shipProps || [];
      const w  = effectiveWeapon(i.system);   // профиль с учётом качества узла
      const wp = resolveShipWeaponProperties(i, actor);
      const qm = shipQualityMods(i.system);
      const ownAimer = props.filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
      const arcKey = SHIP_WEAPON_ARCS[w.arc] ? w.arc : "";
      const effRange = Math.max(0, (Number(w.range) || 0) + wp.rangeBonus);
      const slowReloadLeft = Number(slowReloadMap[i.id]) || 0;
      return {
        id: i.id, name: i.name, img: resolveShipWeaponIcon(i), damaged: isNodeDown(i.system),
        wKey: w.wType || "other", wIcon: WTYPE_ICONS[w.wType] || "fa-burst",
        wType: WTYPE_LABELS[w.wType] || w.wType || "—",
        strength: w.strength || 0, damage: w.wType === "torpedo" ? "боеголовка" : (w.damage || "—"),
        crit: w.crit || 0, range: effRange, rangeBonus: wp.rangeBonus,
        slowReloadLeft,
        arcKey, arc: SHIP_WEAPON_ARCS[arcKey] || "— не назначено —",
        bsBonus: ownAimer + shipAimer,
        quality: i.system.quality, qualityLabel: QUALITY_LABELS[i.system.quality] || "",
        qualityNeed: qm.need,
        props: props.map(propLabel).filter(Boolean).join(", ")
      };
    });
  context.shipArcs = SHIP_WEAPON_ARCS;
  const wcRaw = context.derived.wc || { positions: [], over: false, unassigned: 0, locationWarnings: [] };
  context.wc = {
    over: wcRaw.over, unassigned: wcRaw.unassigned,
    locationWarnings: wcRaw.locationWarnings || [],
    positions: (wcRaw.positions || []).map(p => {
      const pips = [];
      const total = Math.max(p.max, p.used);
      for (let i = 0; i < total; i++) pips.push({ on: i < p.used && i < p.max, over: i >= p.max && i < p.used });
      return { ...p, pips };
    })
  };

  // Грузы: группируем по категории (Сырьё / Товары), внутри — по типу.
  // Объём в трюме = LC единицы × количество; припасы корабля трюм не занимают.
  const collapsed = sheet._cargoCollapse ??= {};
  const groupMap = new Map();
  for (const i of cargoItems) {
    const key = i.system.cargoType || "other";
    const t   = getCargoType(key);
    if (!groupMap.has(key)) groupMap.set(key, {
      key, group: t?.group || "Прочее", typeLabel: t?.label || key,
      rarity: t?.rarity || "—", examples: t?.examples || "",
      lcTotal: 0, supplyLc: 0, valueTotal: 0, units: 0, collapsed: !!collapsed[key], items: []
    });
    const g    = groupMap.get(key);
    const qty  = Number(i.system.quantity) || 0;
    const unit = Number(i.system.lc) || 0;
    const vol  = unit * qty;
    const val  = (Number(i.system.price) || 0) * qty;
    const rr   = cargoRarity(i.system);
    if (i.system.shipSupply) g.supplyLc += vol; else g.lcTotal += vol;
    g.valueTotal += val;
    g.units      += qty;
    g.items.push({
      id: i.id, name: i.name, img: resolveCargoIcon(i), unitLc: unit, volume: vol, quantity: qty,
      price: Number(i.system.price) || 0, value: val,
      shipSupply: !!i.system.shipSupply, inHold: !!i.system.inHold,
      origin: i.system.origin || "", consignee: i.system.consignee || "",
      quality: i.system.quality, qualityLabel: CARGO_QUALITY[i.system.quality] || i.system.quality,
      rarity: rr.value ?? (i.system.rarity ?? 0),
      rarityKnown: rr.known !== false,
      rarityManual: !!rr.manual,
      rarityDisplay: rr.known ? String(rr.value) : "?",
      xenos: !!i.system.xenos, astartes: !!i.system.astartes,
      archeotech: !!i.system.archeotech, contraband: !!i.system.contraband,
      heretical: !!i.system.heretical, perishable: !!i.system.perishable,
      volatile: !!i.system.volatile,
      buyers: i.system.buyers || t?.buyers || "",
      description: i.system.description || ""
    });
  }
  for (const g of groupMap.values()) g.items.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  context.cargoGroups = Array.from(groupMap.values())
    .sort((a, b) => a.group.localeCompare(b.group, "ru") || a.typeLabel.localeCompare(b.typeLabel, "ru"));
  context.cargoTrade = CARGO_TRADE;

  // Опции порога осквернения для броска искажения.
  const dpNow = Number(sys.defilement) || 0;
  const crossedNow = SHIP_DEFILEMENT_THRESHOLDS.filter(x => dpNow >= x.dp).pop();
  context.defileThresholdOptions = SHIP_DEFILEMENT_THRESHOLDS.map(t => {
    // По умолчанию выбираем наивысший уже пройденный порог.
    const sel = crossedNow && crossedNow.level === t.level ? " selected" : "";
    const mod = `${t.mod >= 0 ? "+" : ""}${t.mod}`;
    return `<option value="${t.level}"${sel}>${esc(t.name)} — ${t.dp} DP (мод ${mod})</option>`;
  }).join("");

  // Журнал искажений осквернения (для вкладки «Записи»).
  context.distortions = (sys.distortions || []).map(d => ({
    id: d.id, name: d.name, range: d.range, threshold: d.threshold,
    roll: d.roll, total: d.total, submut: d.submut, desc: d.desc,
    when: d.ts ? new Date(d.ts).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : ""
  })).reverse();   // новые сверху

  // Справочники для вкладки «Бой».
  context.shipManeuvers   = SHIP_MANEUVERS;
  context.shipLongActions = SHIP_LONG_ACTIONS;
  context.torpedoNav      = TORPEDO_NAV_SYSTEMS;
  context.nodeStates      = NODE_STATES;

  // Торпеды-боезапас на корабле (собранные: боеголовка + наведение).
  context.torpedoes = torpedoItems.map(i => {
    const p = torpedoProfile(i.system.warhead, i.system.navSystem);
    return {
      id: i.id, name: i.name, img: resolveSheetItemIcon(i), quantity: Number(i.system.quantity) || 0,
      label: p?.label || "—", dmg: p?.dmg || "—", crit: p?.crit || 0,
      navTR: p?.navTR || 0, tp: p?.tp || 0, rng: p?.rng || 0
    };
  });

  // Полуразрушен (Прочность 0 или Экипаж ≤ 20% — единый расчёт в derived.crippled).
  const hiVal = Number(sys.hullIntegrity?.value) || 0;
  const hiMax = Number(context.derived.hullIntegrityMax) || 0;
  context.halfWrecked = Boolean(context.derived?.crippled ?? (hiMax > 0 && hiVal <= 0));

  // ── Экипаж: активные пороговые эффекты ──
  const cpRaw = sys.crew?.population;
  const cmRaw = sys.crew?.morale;
  const cp = (cpRaw === "" || cpRaw == null || !Number.isFinite(Number(cpRaw))) ? 100 : Number(cpRaw);
  const cm = (cmRaw === "" || cmRaw == null || !Number.isFinite(Number(cmRaw))) ? 100 : Number(cmRaw);
  context.crewPop         = CREW_POP_TABLE;
  context.crewMorale      = CREW_MORALE_TABLE;
  context.crewRatingTable = CREW_RATING_TABLE;
  context.crewActions     = crewActionsPerSR(sys.crew?.rating || "");
  context.crewInfDie      = moralePerInfluence(sys.shipType);
  context.crewPopActive    = crewActiveRows(CREW_POP_TABLE, cp);
  context.crewMoraleActive = crewActiveRows(CREW_MORALE_TABLE, cm);
  context.crewPopVal = cp; context.crewMoraleVal = cm;

  // ── Офицеры: ростер по должностям (перетаскивание токена → занять место) ──
  const roster = Array.isArray(sys.officers) ? sys.officers : [];
  context.officers = roster.map(o => {
    let doc = null;
    if (o.uuid) { try { doc = fromUuidSync(o.uuid); } catch (e) { doc = null; } }
    const offActor = doc?.actor ?? doc;
    return {
      id: o.id, title: o.title || "Офицер",
      uuid: o.uuid || "", occupied: !!o.uuid,
      name: offActor?.name || o.name || (o.uuid ? "(недоступен)" : ""),
      img:  offActor?.img  || o.img  || "icons/svg/mystery-man.svg",
      missing: !!o.uuid && !offActor
    };
  });
  context.officerPosts = OFFICER_POSTS;

  // ── Ангар: отсеки (узлы wType=bay) и эскадрильи (МЛА на корабле) ──
  const bays = bayItems;
  context.hasHangar = bays.length > 0;
  if (context.hasHangar) {
    const activeCap = bays.filter(b => !isNodeDown(b.system)).reduce((a, b) => a + (Number(b.system.weapon?.strength) || 0), 0);
    const totalCap  = bays.reduce((a, b) => a + (Number(b.system.weapon?.strength) || 0), 0);
    context.hangar = {
      bays: bays.map(b => ({ id: b.id, name: b.name, s: Number(b.system.weapon?.strength) || 0, damaged: isNodeDown(b.system) })),
      capacity: activeCap,
      storageMax: totalCap * 3,   // до 3 эскадрилий на очко S
    };
    const craft = smallCraftItems;
    let stored = 0, prepared = 0;
    context.squadrons = craft.map(i => {
      const s = i.system; const qty = Math.max(1, Number(s.qty) || 1);
      const state = s.state || "stored";
      stored += qty; if (state === "prepared") prepared += qty;
      const fuel = CRAFT_FUEL[s.craftKind] || 4;
      const turns = Math.max(0, Number(s.turnsOut) || 0);
      return {
        id: i.id, name: i.name, img: resolveSheetItemIcon(i), qty,
        kind: CRAFT_KINDS[s.craftKind] || s.craftKind,
        launchKind: CRAFT_LAUNCH[s.craftKind] || "support",
        cr: s.cr || 0, crAlt: s.crAlt || 0, spd: s.spd || 0, size: s.squadronSize || 0,
        state, stateLabel: CRAFT_STATE[state] || "На борту",
        strength: s.strength || "full", strengthLabel: CRAFT_STRENGTH[s.strength] || "Полная",
        isStored: state === "stored", isPrepared: state === "prepared",
        isOut: state === "launched" || state === "returning", isRearming: state === "rearming",
        fuel, turns, fuelLow: (state === "launched" || state === "returning") && turns >= fuel - 1,
        destroyed: s.strength === "destroyed"
      };
    });
    context.hangar.stored = stored;
    context.hangar.prepared = prepared;
    context.hangar.storageOver = stored > context.hangar.storageMax;
    context.hangar.prepOver = prepared > activeCap;
  }

  // ── Бортовой склад: любые личные предметы / снаряжение (и МЛА без ангара) на корабле ──
  const stashRaw = context.hasHangar ? otherStashItems : [...otherStashItems, ...smallCraftItems];
  let stashWeight = 0;
  const stashItems = stashRaw.map(i => {
    const s = i.system || {};
    const hasQty = typeof s.quantity === "number" || (typeof s.quantity === "string" && s.quantity !== "");
    const qty = hasQty ? Math.max(1, Number(s.quantity) || 1) : 1;
    const w = Math.round(((Number(s.weight) || 0) * qty) * 100) / 100;
    stashWeight += w;
    const desc = String(s.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      id: i.id, name: i.name, img: resolveSheetItemIcon(i) || i.img || "icons/svg/item-bag.svg",
      type: i.type, typeLabel: STASH_TYPE_LABELS[i.type] || i.type,
      qualityLabel: s.quality ? (CARGO_QUALITY[s.quality] || QUALITY_LABELS[s.quality] || "") : "",
      hasQty, quantity: qty, weight: w,
      description: desc.length > 140 ? `${desc.slice(0, 140)}…` : desc,
      noHangar: i.type === "smallCraft" && !context.hasHangar
    };
  }).sort((a, b) => a.typeLabel.localeCompare(b.typeLabel, "ru") || a.name.localeCompare(b.name, "ru"));
  context.onboardStash = {
    count: stashItems.length,
    weight: Math.round(stashWeight * 100) / 100,
    items: stashItems
  };

  // ── Новый лист (shx): шкалы, щиты, дуги, группы ──
  const D = context.derived;
  const pctOf = (v, m) => (m > 0 ? Math.max(0, Math.min(100, Math.round((v / m) * 100))) : 0);
  const tone  = p => (p > 66 ? "ok" : p > 33 ? "warn" : "bad");
  const hiP   = pctOf(hiVal, hiMax);
  const hiSegN = Math.min(Math.max(hiMax, 1), 40);
  const vsBase = Number(D.voidShieldsBase) || 0, vsNow = Number(D.chars?.voidShields) || 0;
  const cpMax  = Number(D.cpMax) || (100 + (Number(D.crewMaxBonus) || 0));
  const cmMax  = (Number(sys.crew?.moraleMax) || 100) + (Number(D.moraleMaxBonus) || 0);
  const cpP = pctOf(cp || 0, cpMax), cmP = pctOf(cm || 0, cmMax);
  const budget = (key, label, icon, used, max) => ({
    key, label, icon, used: used || 0, max: max || 0, free: (max || 0) - (used || 0),
    pct: pctOf(used || 0, max || 0), over: (used || 0) > (max || 0)
  });
  const wcPos = Object.fromEntries((D.wc?.positions || []).map(p => [p.key, p]));
  const arcView = k => {
    const ws = context.weapons.filter(w => w.arcKey === k);
    const p  = wcPos[k];
    const used = p?.used ?? ws.length, max = p?.max ?? 0;
    const pips = [];
    for (let i = 0; i < Math.max(used, max); i++) pips.push({ on: i < used && i < max, over: i >= max });
    return {
      key: k || "none", abbr: ARC_ABBR[k] || "?", label: k ? SHIP_WEAPON_ARCS[k] : "Без позиции",
      used, max, over: !!p?.over || used > max, loose: !k, has: used > 0 || max > 0,
      weapons: ws, names: ws.map(w => w.name).join(", "), pips
    };
  };
  const crewMutiny = [...context.crewPopActive, ...context.crewMoraleActive].some(r => r.mutiny);
  const alerts = [];
  if (!D.hasHull) alerts.push({ cls: "warn", icon: "fa-triangle-exclamation", text: "Нет корпуса", tip: "Добавьте узел «Корпус» на вкладке «Узлы»" });
  if (context.halfWrecked) alerts.push({ cls: "crit", icon: "fa-skull", text: "Полуразрушен", tip: "Прочность 0: −10 MN и DT, SPD и S орудий вдвое, пробившие броню попадания — Критические" });
  if (D.voidShieldsDown) alerts.push({ cls: "warn", icon: "fa-shield-halved", text: "Щиты схлопнуты", tip: "VS = 0 до восстановления" });
  if (D.overBudget) alerts.push({ cls: "crit", icon: "fa-scale-unbalanced", text: "Перегруз", tip: "Не сходится энергия, пространство или очки корабля" });
  if (crewMutiny) alerts.push({ cls: "crit", icon: "fa-people-group", text: "Порог бунта", tip: "Мораль/численность на пороге бунта — нужен тест Command" });
  if (D.supplies?.empty) alerts.push({ cls: "crit", icon: "fa-wheat-awn", text: "Запасы кончились", tip: "Пополните запасы на вкладке «Трюм»" });
  else if (D.supplies?.low) alerts.push({ cls: "warn", icon: "fa-wheat-awn", text: "Мало запасов", tip: `${D.supplies.value} мес.` });
  if (D.lc?.over) alerts.push({ cls: "warn", icon: "fa-boxes-stacked", text: "Трюм переполнен", tip: "" });
  if (context.wc.locationWarnings?.length) alerts.push({ cls: "warn", icon: "fa-crosshairs", text: `Неверные слоты (${context.wc.locationWarnings.length})`, tip: context.wc.locationWarnings.map(w => `${w.name}: ${w.arcLabel} (нужно: ${w.allowedLabels.join("/")})`).join("; ") });
  if (D.defilement?.isDaemon) alerts.push({ cls: "crit", icon: "fa-skull-crossbones", text: "Демонический корабль", tip: "100+ DP" });

  // Узлы по видам: корпус первым, дальше в порядке KIND_LABELS.
  const kindOrder = Object.keys(KIND_LABELS);
  const compGroups = [];
  for (const k of kindOrder) {
    const list = context.components.filter(c => c.kind === k);
    if (list.length) compGroups.push({ key: k, label: KIND_LABELS[k], icon: KIND_ICONS[k] || "fa-gear", items: list });
  }
  const otherComps = context.components.filter(c => !kindOrder.includes(c.kind));
  if (otherComps.length) compGroups.push({ key: "x", label: "Прочее", icon: "fa-gear", items: otherComps });

  context.shx = {
    hi: {
      value: hiVal, max: hiMax, pct: hiP, tone: tone(hiP),
      segs: Array.from({ length: hiSegN }, (_, i) => ({ on: hiMax > 0 && i < Math.ceil(hiVal / hiMax * hiSegN) }))
    },
    vs: {
      now: vsNow, base: vsBase, down: !!D.voidShieldsDown,
      pips: Array.from({ length: vsBase }, (_, i) => ({ on: i < vsNow }))
    },
    crew: { cp: cp || 0, cpMax, cm: cm || 0, cmMax, cpPct: cpP, cmPct: cmP, cpTone: tone(cpP), cmTone: tone(cmP), mutiny: crewMutiny },
    budgets: [
      budget("power", "Энергия", "fa-bolt", D.power?.used, D.power?.generated),
      budget("space", "Пространство", "fa-cube", D.space?.used, D.space?.max),
      budget("sp", "Очки корабля", "fa-star", D.sp?.spent, D.sp?.budget)
    ],
    arcs: Object.fromEntries(WC_ORDER.map(k => [k, arcView(k)])),
    weaponGroups: [...WC_ORDER, ""].map(arcView).filter(g => g.weapons.length || g.max),
    alerts,
    // Шкала осквернения 0–100: заливка и засечки порогов (пройденные горят).
    dp: {
      pct: Math.max(0, Math.min(100, dpNow)), daemon: dpNow >= 100,
      ticks: SHIP_DEFILEMENT_THRESHOLDS.map(t => ({ at: Math.min(100, t.dp), on: dpNow >= t.dp, name: t.name }))
    },
    compGroups,
    damagedCount: context.components.filter(c => c.damaged).length,
    officersFilled: context.officers.filter(o => o.occupied).length,
    typeLabel: SHIP_TYPES[sys.shipType] || "",
    relation: SHIP_RELATIONS[sys.shipRelation]?.label || ""
  };

  // Чертёж корабля (вид модели сверху) — «Узлы» и схема «Мостика».
  if (sheet._bpSel?.t === "node") {
    const selNode = actor.items.get(sheet._bpSel.id);
    if (!selNode || selNode.system?.stored) sheet._bpSel = null;
  }
  const bp = buildBlueprint(actor, KIND_LABELS, sheet._bpSel, context.shx.arcs);
  // Мостик: батареи по дугам и готовность.
  const ARC_ORD = ["prow", "dorsal", "port", "star", "keel", ""];
  const downNodes = downCompItems
    .map(i => {
      const st = i.system.status && i.system.status !== "intact" ? i.system.status : "damaged";
      return { id: i.id, name: i.name, gi: (BLUEPRINT_ICONS[i.system.kind] || "cog"), state: NODE_STATUS_LABELS[st] || "повреждён" };
    });
  context.bridge = {
    arcs: ARC_ORD.map(k => ({
      key: k, abbr: ARC_ABBR[k] || "—", label: k ? SHIP_WEAPON_ARCS[k] : "Без позиции",
      guns: context.weapons.filter(w => (w.arcKey || "") === k)
    })).filter(g => g.guns.length),
    gunsReady: context.weapons.filter(w => !w.damaged).length,
    gunsDown: context.weapons.filter(w => w.damaged).length,
    downNodes,
    issues: context.shx.alerts.length + downNodes.length,
    ok: !context.shx.alerts.length && !downNodes.length
  };
  context.shx.ydSelKind = sheet._bpSel?.t === "slot" && !sheet._bpSel.arc ? sheet._bpSel.kind : "";
  context.shx.blueprint = bp;
  context.shx.schemImg = schemImage(bp.model);
  context.shx.modelChoice = sys.shipModel || "auto";

  // ── Корабельный Апотекарион Астартес и Корабельная Казна ──
  buildApothecarionContext(sheet, context);
  context.treasury = buildActorWalletVM(actor);

  // ── Wave 7B (P3.14): Таланты экипажа, приказы мостика, корабельная псайкана, варп-бой ──
  context.crewTalents = D.crewTalents || { matched: [] };
  context.activeBridgeEffects = (D.bridgeEffects?.list || []).map(e => ({
    id: e.id || e.key,
    key: e.key,
    name: e.name,
    label: e.data?.label || e.name,
    deg: e.deg || 1,
    turnsLeft: e.turnsLeft
  }));
  context.activeVoidPsychic = (D.voidPsychic?.list || []).map(e => ({
    key: e.key,
    name: e.name,
    label: e.data?.label || e.name,
    deg: e.deg || 1,
    turnsLeft: e.turnsLeft
  }));
  context.voidPsychicTempVS = Number(D.voidPsychic?.tempVS) || 0;
  context.warpCombat = D.warpCombat || { active: false, dtPenalty: 0, noOrdnance: false, noBoarding: false };
  context.burningCount = compItems.filter(c => c.system?.status === "fire").length;

  return context;
}
