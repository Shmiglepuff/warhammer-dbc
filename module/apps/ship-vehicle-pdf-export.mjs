// module/apps/ship-vehicle-pdf-export.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  КНИЖНЫЕ PDF-ДОСЬЕ КОРАБЛЕЙ И БОЕВОЙ ТЕХНИКИ DOOMBC (Warhammer DBC · L4).
//  • Чистые Node-тестируемые экстракторы (`buildShipPdfDossierModel`,
//    `buildVehiclePdfDossierModel`) для полных и неполных актёров;
//  • Книжный Canvas-рендерер на пергаменте `doombc-page-bg.webp` (сепия/обсидиан,
//    кованая латунь, диаграмма бронирования техники, пагинация таблиц орудий);
//  • Экспорт в PDF 1.4 через `pdf-writer.mjs` (0% Blob / createObjectURL).
// ═════════════════════════════════════════════════════════════════════════════

import { SHIP_TYPES, SHIP_WEAPON_ARCS, SHIP_COMPONENT_CATEGORIES, isShipNodeDown } from "../constants/ship.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import { base64ToBytes, encodeJpegPagesToPdf, saveFileDialogOrData, saveFileWithoutBlob } from "./pdf-writer.mjs";
import {
  F_SC, F_DISP, F_SERIF, F_COND, F_NUM,
  stripHtml, sanitizeCardText, fmtWeaponProp, fmtRof,
  fitSingleLine, wrapTextLines, drawChamferPanel, drawRibbonHeader,
  ensureDossierFonts, buildDossierPalette, loadDossierArtBundle, normalizeDossierMode
} from "./character-pdf-assets.mjs";
import { PAGE_W, PAGE_H, MARGIN_X, MARGIN_T, MARGIN_B, CONTENT_W } from "./character-pdf-sheet-p1.mjs";

const SHIP_TYPE_RU = Object.freeze({ ...SHIP_TYPES, escort: "Эскорт", grandCruiser: "Великий крейсер" });
const VEH_TYPE_RU = Object.freeze({ tank: "Танк", walker: "Шагоход", dreadnought: "Дредноут", flyer: "Летательный аппарат", skimmer: "Скиммер", wheeled: "Колёсная", tracked: "Гусеничная", bike: "Байк", knight: "Рыцарь", titan: "Титан", artillery: "Артиллерия", transport: "БТР / Транспорт" });
const CHASSIS_RU = Object.freeze({ tracked: "Гусеничное", wheeled: "Колёсное", walker: "Шагоход", skimmer: "Антиграв", flyer: "Аэродинамическое", plane: "Аэродинамическое", grav: "Гравитационное", hover: "Парящее" });
const ALTITUDE_RU = Object.freeze({ ground: "На земле", low: "Низкая высота", high: "Большая высота", skimming: "Бреющий полёт", orbit: "Орбита", submerged: "Под водой" });
const ARC_ABBR = Object.freeze({ prow: "Н", port: "ЛБ", star: "ПБ", dorsal: "НП", keel: "К", other: "—" });
const ARC_ORDER = Object.freeze(["prow", "port", "star", "dorsal", "keel", "other"]);
const ARC_ALIAS = Object.freeze({ prow: "prow", нос: "prow", н: "prow", port: "port", "левый борт": "port", лб: "port", star: "star", starboard: "star", "правый борт": "star", пб: "star", dorsal: "dorsal", надпалубное: "dorsal", нп: "dorsal", keel: "keel", килевое: "keel", к: "keel" });
const ESSENTIAL_KINDS = Object.freeze(new Set(["drive", "warp", "gellar", "voidShield", "bridge", "lifeSustainer", "quarters", "augur"]));
const STATUS_RU = Object.freeze({ operational: "Исправен", damaged: "Повреждён", unpowered: "Обесточен" });

const _normArcKey = (raw) => ARC_ALIAS[String(raw || "").trim().toLowerCase()] || "other";
const _fmtSigned = (n) => `${(Number(n) || 0) >= 0 ? "+" : ""}${Number(n) || 0}`;
const _safePdfBase = (name, fb = "dossier") => String(name || fb).replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").slice(0, 64) || fb;

function _componentStatus(sys) {
  if (!sys || typeof sys !== "object") return "operational";
  const st = String(sys.status || sys.condition || "").trim().toLowerCase();
  if (sys.voidPowerLost || st === "unpowered") return "unpowered";
  if (isShipNodeDown(sys) || (st && st !== "intact" && st !== "operational")) return "damaged";
  return "operational";
}

// ── 1. ЧИСТЫЕ ЭКСТРАКТОРЫ МОДЕЛЕЙ ДОСЬЕ (NODE + БРАУЗЕР) ─────────────────────

/** Извлекает полную структурированную модель книжного досье пустотного корабля. */
export function buildShipPdfDossierModel(actor) {
  const sys = actor?.system || {}, d = sys.derived || {}, items = actorItemsArray(actor);
  const chars = sys.chars || {}, hull = sys.hull || {}, hi = sys.hullIntegrity || {}, crew = sys.crew || {};
  const comps = items.filter(i => i.type === "component");
  const hullItem = comps.find(i => i.system?.kind === "hull") || null;
  const hullSys = hullItem?.system?.hull || {}, hullChars = hullItem?.system?.chars || {};

  let calcPUsed = 0, calcPGen = Number(hull.powerGen ?? hullSys.powerGen) || 0, calcSUsed = 0;
  const calcSMax = Number(hull.spaceMax ?? hullSys.spaceMax) || 0;
  for (const c of comps) {
    if (c === hullItem || c.system?.kind === "hull") continue;
    const pw = Number(c.system?.power) || 0;
    if (pw > 0) calcPUsed += pw; else if (pw < 0) calcPGen += -pw;
    if (!c.system?.external) calcSUsed += Math.max(0, Number(c.system?.space) || 0);
  }

  const powerMax = Number(d.power?.generated ?? calcPGen) || 0, powerUsed = Number(d.power?.used ?? calcPUsed) || 0;
  const spaceMax = Number(d.space?.max ?? calcSMax) || 0, spaceUsed = Number(d.space?.used ?? calcSUsed) || 0;
  const hiMax = Number(d.hullIntegrityMax ?? hi.max ?? hullSys.hullIntegrity) || 0, hiCur = Number(hi.value) || 0;
  const vsCur = Number(d.chars?.voidShields ?? chars.voidShields ?? hullChars.voidShields) || 0;
  const vsMax = Number(d.voidShieldsBase ?? chars.voidShields ?? hullChars.voidShields) || vsCur;
  const rawType = String(d.shipType || sys.shipType || hullSys.shipType || "transport");

  const weaponBatteries = [];
  const weaponsByArc = { prow: [], port: [], star: [], dorsal: [], keel: [], other: [] };
  for (const it of items) {
    const isCW = it.type === "component" && it.system?.kind === "weapon" && it.system?.weapon?.wType !== "bay";
    if (!isCW && it.type !== "weapon") continue;
    const s = it.system || {}, wp = isCW ? effectiveWeapon(s) : (s.weapon || s);
    const arcKey = _normArcKey(wp.arc || s.arc || s.slot), status = _componentStatus(s);
    const entry = {
      id: String(it.id || it._id || ""), name: String(it.name || "Батарея"),
      arcKey, arcLabel: SHIP_WEAPON_ARCS[arcKey] || "Без позиции", arcAbbr: ARC_ABBR[arcKey] || "—",
      wType: String(wp.wType || s.weaponClass || "macrobattery"), strength: wp.strength ?? s.strength ?? s.rof ?? "—",
      damage: String(wp.damage || s.damage || "—"), crit: wp.crit ?? s.critRating ?? s.penetration ?? "—",
      range: wp.range ?? s.range ?? "—", special: sanitizeCardText(s.aspects || s.special || s.description || s.notes, 110) || "Штатная батарея",
      status, statusLabel: STATUS_RU[status] || "Исправен", power: Number(s.power) || 0, space: Number(s.space) || 0
    };
    weaponBatteries.push(entry);
    weaponsByArc[arcKey].push(entry);
  }
  weaponBatteries.sort((a, b) => ARC_ORDER.indexOf(a.arcKey) - ARC_ORDER.indexOf(b.arcKey));

  const essentialComponents = [], supplementalComponents = [], quirks = [];
  for (const c of comps) {
    const cs = c.system || {}, kind = String(cs.kind || "").trim();
    if (kind === "hull" || (kind === "weapon" && cs.weapon?.wType !== "bay")) continue;
    if (kind === "history") {
      quirks.push({ kind: "quirk", title: String(c.name || "Странность Духа Машины"), desc: sanitizeCardText(cs.aspects || cs.effect || cs.description || cs.notes, 190) });
      continue;
    }
    const status = _componentStatus(cs);
    const entry = {
      id: String(c.id || c._id || ""), name: String(c.name || "Компонент"),
      kind: kind || "supplemental", category: String(cs.category || SHIP_COMPONENT_CATEGORIES[kind] || cs.slot || "Модуль"),
      power: Number(cs.power) || 0, space: Number(cs.space) || 0, status, statusLabel: STATUS_RU[status] || "Исправен",
      effect: sanitizeCardText(cs.effect || cs.aspects || cs.description || cs.notes, 190)
    };
    (cs.essential || ESSENTIAL_KINDS.has(kind) ? essentialComponents : supplementalComponents).push(entry);
  }
  for (const q of [sys.machineSpirit, ...(Array.isArray(sys.quirks) ? sys.quirks : []), ...(Array.isArray(sys.distortions) ? sys.distortions : [])]) {
    if (typeof q === "string" && q.trim()) quirks.push({ kind: "warp", title: q.trim(), desc: "" });
    else if (q && typeof q === "object" && (q.name || q.title)) quirks.push({ kind: "warp", title: String(q.name || q.title).trim(), desc: sanitizeCardText(q.effect || q.description || "", 180) });
  }

  const torpedoes = items.filter(i => i.type === "torpedo").map(t => ({
    id: String(t.id || t._id || ""), name: String(t.name || "Торпеды"), warhead: String(t.system?.warhead || "plasma"),
    navSystem: String(t.system?.navSystem || "standard"), quantity: Number(t.system?.quantity) || 0, notes: sanitizeCardText(t.system?.description || t.system?.notes, 110)
  }));
  const smallCraft = items.filter(i => i.type === "smallCraft").map(sc => ({
    id: String(sc.id || sc._id || ""), name: String(sc.name || "Эскадрилья"), craftKind: String(sc.system?.craftKind || "fighter"),
    qty: Number(sc.system?.qty) || 1, squadronSize: Number(sc.system?.squadronSize) || 0, spd: Number(sc.system?.spd) || 0,
    cr: Number(sc.system?.cr) || 0, strength: String(sc.system?.strength || "full"), state: String(sc.system?.state || "stored"),
    props: sanitizeCardText(sc.system?.props || sc.system?.description, 110)
  }));
  const cargo = items.filter(i => i.type === "cargo").map(cg => ({
    id: String(cg.id || cg._id || ""), name: String(cg.name || "Груз"), quantity: Math.max(1, Number(cg.system?.quantity) || 1),
    lc: Number(cg.system?.lc) || 0, quality: String(cg.system?.quality || "common"), price: Number(cg.system?.price) || 0,
    notes: sanitizeCardText(cg.system?.description || cg.system?.notes, 100)
  }));
  const officers = (Array.isArray(sys.officers) ? sys.officers : [])
    .filter(o => o && (o.name || o.actorName || o.role || o.title))
    .map(o => ({ name: String(o.name || o.actorName || "Офицер"), role: String(o.role || o.title || o.position || "Пост"), notes: sanitizeCardText(o.notes || o.bonus || "", 120) }));

  return {
    actorType: "ship", name: String(actor?.name || "Пустотный Корабль"), seal: "DOOMBC · ПУСТОТНЫЙ КОРАБЛЬ",
    hullClass: String(sys.shipClass || d.hullName || hullItem?.name || "—"), hullTypeKey: rawType, hullType: SHIP_TYPE_RU[rawType] || rawType || "—",
    origin: String(sys.origin || "—"), captain: String(sys.captain || "—"),
    relation: sys.crewIsChaos ? "Еретики Хаоса" : String(sys.shipRelation || "Нейтрал"),
    stats: {
      speed: Number(d.chars?.speed ?? chars.speed ?? hullChars.speed) || 0,
      manoeuvrability: Number(d.chars?.manoeuvrability ?? chars.manoeuvrability ?? hullChars.manoeuvrability) || 0,
      detection: Number(d.chars?.detection ?? chars.detection ?? hullChars.detection) || 0,
      armour: Number(d.chars?.armour ?? chars.armour ?? hullChars.armour) || 0,
      armourByArc: d.armourByArc || null, turretRating: Number(d.chars?.turretRating ?? chars.turretRating ?? hullChars.turretRating) || 0,
      voidShields: vsCur, voidShieldsMax: vsMax, voidShieldsDown: Boolean(sys.voidShieldsDown),
      hullIntegrity: { cur: hiCur, max: hiMax, crippled: Boolean(d.crippled ?? (hiMax > 0 && hiCur <= 0)) },
      crewPopulation: { cur: Number(crew.population ?? 100), max: Number(d.cpMax) || (100 + (Number(d.crewMaxBonus) || 0)) },
      crewMorale: { cur: Number(crew.morale ?? 100), max: (Number(crew.moraleMax ?? 100) || 100) + (Number(d.moraleMaxBonus) || 0) },
      crewRating: String(crew.rating || (d.crewRatingOverride ? `CR ${d.crewRatingOverride}` : "Обычный (30)")),
      turnArc: String(d.turnArc || hull.turnArc || hullSys.turnArc || "90°"),
      power: { used: powerUsed, max: powerMax, free: powerMax - powerUsed },
      space: { used: spaceUsed, max: spaceMax, free: spaceMax - spaceUsed },
      sp: { spent: Number(d.sp?.spent) || 0, budget: Number(d.sp?.budget ?? hull.sp ?? sys.spMax) || 0 },
      supplies: { cur: Number(d.supplies?.value ?? sys.supplies?.value) || 0, max: Number(d.supplies?.max) || 6 },
      weaponCapacity: String(d.weaponCapacity || hull.weaponCapacity || hullSys.weaponCapacity || "По классу"),
      defilement: Number(sys.defilement) || 0, passengersAboard: Number(sys.passengersAboard) || 0, influence: Number(sys.influence) || 0
    },
    weaponBatteries, weaponsByArc, essentialComponents, supplementalComponents, torpedoes, smallCraft, cargo,
    cargoSummary: { used: Number(d.lc?.used) || cargo.reduce((s, c) => s + c.lc * c.quantity, 0), max: Number(d.lc?.max) || spaceMax },
    quirks, officers, notes: stripHtml(sys.notes)
  };
}

/** Извлекает полную структурированную модель книжного техпаспорта боевой техники. */
export function buildVehiclePdfDossierModel(actor) {
  const sys = actor?.system || {}, d = sys.derived || {}, items = actorItemsArray(actor);
  const arm = sys.armour || {}, st = sys.structure || {}, ch = sys.chassis || {}, vs = sys.voidShields || {};
  const rawVehType = String(sys.vehicleType || "tank"), rawChassis = String(d.chassisType || ch.type || "tracked");
  const tacSpeed = Number(d.effSpd ?? ch.spd) || 0;
  const cruiseSpeed = Number(d.movement?.run ?? ch.cruisingSpd ?? (tacSpeed * (rawChassis === "walker" ? 4 : 6))) || 0;
  const front = Number(d.armour?.front ?? arm.front) || 0, side = Number(d.armour?.side ?? arm.side) || 0, rear = Number(d.armour?.rear ?? arm.rear) || 0;

  const stations = (Array.isArray(sys.stations) ? sys.stations : []).filter(Boolean).map(s => ({
    role: String(s.role || s.name || "Пост"), crewName: String(s.crewName || s.actorName || "Экипаж"), weapon: String(s.weapon || ""), arc: String(s.arc || "")
  }));
  const weapons = items.filter(i => i.type === "weapon").map(w => {
    const ws = w.system || {}, pArr = Array.isArray(ws.weaponProps) ? ws.weaponProps : (Array.isArray(ws.properties) ? ws.properties : []);
    const clipMax = Number(ws.clip?.max ?? ws.magazine?.max ?? ws.magazine) || 0;
    const clipVal = ws.clip?.value ?? ws.magazine?.value ?? clipMax;
    return {
      id: String(w.id || w._id || ""), name: String(w.name || "Орудие"), arc: String(ws.arc || ws.mount || ws.weaponClass || "Установка"),
      damage: String(ws.damage || "—"), pen: Number(ws.penetration) || 0, rof: String(ws.rof || fmtRof(ws) || "—"),
      range: String(ws.range || "—"), mag: clipMax > 0 ? `${clipVal}/${clipMax}` : "—",
      props: pArr.map(fmtWeaponProp).filter(Boolean).join(", ") || sanitizeCardText(ws.special || ws.description, 100) || "Штатное орудие техники"
    };
  });
  const gear = items.filter(i => i.type === "vehicleGear" || i.type === "gear").map(g => ({
    id: String(g.id || g._id || ""), name: String(g.name || "Оборудование"), category: String(g.system?.category || "Модуль"),
    active: g.system?.active !== false, effect: sanitizeCardText(g.system?.effect || g.system?.description || g.system?.notes, 170)
  }));
  const traits = items.filter(i => i.type === "vehicleTrait" || i.type === "trait").map(tr => ({
    id: String(tr.id || tr._id || ""), name: String(tr.name || "Черта"),
    rating: tr.system?.hasRating ? Number(tr.system.rating) || 0 : null, effect: sanitizeCardText(tr.system?.benefit || tr.system?.effect || tr.system?.description, 190)
  }));
  const rules = [...(Array.isArray(sys.specialRules) ? sys.specialRules : []), ...(Array.isArray(sys.factionRules) ? sys.factionRules : [])]
    .filter(Boolean).map(rl => typeof rl === "string" ? { title: rl, desc: "" } : { title: String(rl.name || rl.title || "Правило"), desc: sanitizeCardText(rl.text || rl.description || rl.effect || "", 200) });
  const damageStates = (Array.isArray(sys.damageStates) ? sys.damageStates : []).filter(Boolean)
    .map(ds => typeof ds === "string" ? ds : String(ds.label || ds.name || ds.key || ""));

  return {
    actorType: "vehicle", name: String(actor?.name || "Боевая Техника"), seal: "DOOMBC · БОЕВАЯ ТЕХНИКА",
    vehicleClass: String(sys.vehicleClass || "—"), vehicleTypeKey: rawVehType,
    vehicleType: VEH_TYPE_RU[rawVehType] || rawVehType || "—", chassisType: CHASSIS_RU[rawChassis] || rawChassis || "—",
    faction: [sys.faction, sys.subfaction].filter(Boolean).join(" · ") || "—",
    commander: String(sys.commander || "—"), dimensions: String(sys.dimensions || sys.origin || "—"),
    altitude: ALTITUDE_RU[sys.altitude] || sys.altitude || "На земле", book: String(sys.book || ""),
    stats: {
      tacticalSpeed: tacSpeed, cruisingSpeed: cruiseSpeed, fullMove: Number(d.movement?.fullMove ?? (tacSpeed * 2)) || 0,
      spdDamage: Number(ch.spdDamage) || 0, manoeuvrability: Number(d.manoeuvreMod ?? sys.manoeuvrability) || 0,
      operate: Number(d.effectiveOperate ?? sys.operate) || 0, size: Number(d.sizeTotal ?? sys.size) || 4,
      structuralIntegrity: { cur: Number(st.value) || 0, max: Number(d.structureMax ?? st.max) || 0, crit: Number(st.critical) || 0 },
      armour: { front, side, rear, roof: Number(d.armour?.roof ?? side) || 0, bottom: Number(d.armour?.bottom ?? rear) || 0 },
      voidShields: { cur: Number(d.voidShieldsActive ?? vs.count) || 0, max: Number(d.voidShieldsMax ?? vs.max) || 0 },
      openTopped: Boolean(d.openTopped ?? sys.openTopped), ammoReloads: Number(sys.ammoReloads) || 0,
      fireRounds: Number(sys.fireRounds) || 0, manoeuvreStatus: String(sys.manoeuvreStatus || "Штатный"),
      chassisStrength: Number(ch.strength) || 0, unnaturalS: Number(ch.unnaturalS) || 0
    },
    crew: {
      capacity: Math.max(Number(sys.crewCapacity ?? sys.carryingCapacity) || 0, stations.length), seats: stations,
      dreadnought: sys.dreadnought?.enabled ? { enabled: true, sarcophagus: Number(sys.dreadnought.sarcophagus) || 10, sanity: Number(sys.dreadnought.sanity) || 0, sanityMax: Number(sys.dreadnought.sanityMax) || 50, hibernating: Boolean(sys.dreadnought.hibernating) } : null,
      daemonShell: sys.daemonShell?.enabled ? { enabled: true, god: String(sys.daemonShell.god || "Хаос"), resourceLabel: String(sys.daemonShell.resourceLabel || "Ресурс"), resourceValue: Number(sys.daemonShell.resourceValue) || 0, resourceMax: Number(sys.daemonShell.resourceMax) || 0 } : null
    },
    weapons, gear, traits, builtinTraitsText: sanitizeCardText(sys.traits, 260),
    rules, damageStates, lore: stripHtml(sys.lore), notes: stripHtml(sys.notes)
  };
}

// ── 2. КНИЖНЫЕ CANVAS-ПРИМИТИВЫ DOOMBC ───────────────────────────────────────

function _drawKvRows(c, x, yStart, w, rows, rowH, pal, accentRow = -1) {
  let ry = yStart;
  rows.forEach(([k, v], ri) => {
    if (ri % 2 === 0) { c.fillStyle = pal.rowTint; c.fillRect(x + 6, ry - 4, w - 12, rowH); }
    c.fillStyle = pal.inkMuted; c.font = `700 11.5px ${F_COND}`; c.textAlign = "left";
    c.fillText(fitSingleLine(c, String(k), Math.floor(w * 0.48)), x + 12, ry + 11);
    c.fillStyle = ri === accentRow ? pal.redAccent : pal.ink; c.font = `700 12.5px ${F_SERIF}`; c.textAlign = "right";
    c.fillText(fitSingleLine(c, String(v ?? "—"), Math.floor(w * 0.46)), x + w - 12, ry + 11);
    c.textAlign = "left"; ry += rowH;
  });
}

function _drawBookMasthead(pg, pal, art, { name, seal, passport }) {
  const c = pg.getCtx(), topY = pg.getY(), hasP = Boolean(art?.portrait);
  const pW = hasP ? 132 : 0, pH = hasP ? 164 : 0, x0 = MARGIN_X + (hasP ? pW + 20 : 0), w0 = CONTENT_W - (hasP ? pW + 20 : 0);
  if (hasP) {
    c.save(); c.fillStyle = pal.vellumStrong; c.fillRect(MARGIN_X, topY, pW, pH);
    const iw = art.portrait.naturalWidth || art.portrait.width || 1, ih = art.portrait.naturalHeight || art.portrait.height || 1;
    const sc = Math.max(pW / iw, pH / ih), sw = pW / sc, sh = pH / sc;
    c.drawImage(art.portrait, Math.max(0, (iw - sw) / 2), Math.max(0, (ih - sh) / 2), sw, sh, MARGIN_X + 2, topY + 2, pW - 4, pH - 4);
    c.strokeStyle = pal.line; c.lineWidth = 2.2; c.strokeRect(MARGIN_X, topY, pW, pH);
    c.strokeStyle = pal.brassHi; c.lineWidth = 1; c.strokeRect(MARGIN_X + 4, topY + 4, pW - 8, pH - 8); c.restore();
  }
  const pad = pal.isPrint ? 0 : 78;
  c.fillStyle = pal.ink; c.font = `700 34px ${F_SC}`; c.textAlign = "left";
  c.fillText(fitSingleLine(c, name, w0 - 220 - pad), x0, topY + 30);
  c.fillStyle = pal.statBarBg; c.font = `700 11.5px ${F_COND}`; c.textAlign = "right";
  c.fillText(fitSingleLine(c, seal, 230), x0 + w0 - pad, topY + 26); c.textAlign = "left";
  c.strokeStyle = pal.crimsonRule; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x0, topY + 40); c.lineTo(x0 + w0, topY + 40); c.stroke();
  c.strokeStyle = pal.brassLine; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x0, topY + 43.5); c.lineTo(x0 + w0, topY + 43.5); c.stroke();

  const colW = Math.floor((w0 - 32) / 3);
  passport.slice(0, 6).forEach(([lbl, val], idx) => {
    const fx = x0 + (idx % 3) * (colW + 16), fy = topY + 54 + Math.floor(idx / 3) * 48;
    c.fillStyle = pal.inkMuted; c.font = `700 10.5px ${F_COND}`; c.fillText(String(lbl).toUpperCase(), fx, fy + 10);
    c.fillStyle = pal.ink; c.font = `700 13.5px ${F_SERIF}`; c.fillText(fitSingleLine(c, String(val || "—"), colW - 4), fx, fy + 29);
    c.strokeStyle = pal.lineSoft; c.lineWidth = 0.85; c.beginPath(); c.moveTo(fx, fy + 36); c.lineTo(fx + colW, fy + 36); c.stroke();
  });
  pg.setY(topY + Math.max(pH, 54 + Math.ceil(Math.min(6, passport.length) / 3) * 48) + 14);
}

function _drawBookStatStrip(pg, pal, cells, { title = "", subtitle = "" } = {}) {
  const hdrH = title ? 26 : 0, boxH = hdrH + 74, c = pg.ensureSpace(boxH + 10), x0 = MARGIN_X, y0 = pg.getY();
  drawChamferPanel(c, x0, y0, CONTENT_W, boxH, pal, { cut: 7, fill: pal.vellumFill });
  if (title) drawRibbonHeader(c, x0 + 2, y0 + 2, CONTENT_W - 4, 24, title, subtitle, pal);
  const sy = y0 + hdrH + 4, cellW = (CONTENT_W - 12) / Math.max(1, cells.length);
  cells.forEach((cell, idx) => {
    const cx = x0 + 6 + idx * cellW;
    c.fillStyle = pal.oliveBarBg; c.fillRect(cx + 1, sy, cellW - 2, 22);
    c.fillStyle = pal.oliveBarText; c.font = `700 11.5px ${F_COND}`; c.textAlign = "center";
    c.fillText(fitSingleLine(c, String(cell.label || "").toUpperCase(), cellW - 8), cx + cellW / 2, sy + 15);
    c.fillStyle = cell.accent ? pal.redAccent : pal.ink; c.font = `700 22px ${F_NUM}`;
    c.fillText(fitSingleLine(c, String(cell.value ?? "—"), cellW - 8), cx + cellW / 2, sy + 49);
    if (cell.sub) { c.fillStyle = pal.inkMuted; c.font = `700 10.5px ${F_COND}`; c.fillText(fitSingleLine(c, String(cell.sub), cellW - 8), cx + cellW / 2, sy + 64); }
    if (idx > 0) { c.strokeStyle = pal.lineSoft; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx, sy); c.lineTo(cx, sy + 66); c.stroke(); }
  });
  c.textAlign = "left"; pg.setY(y0 + boxH + 12);
}

function _drawDualPanel(pg, pal, leftPanel, rightPanel) {
  const rowH = 22, boxH = 48 + Math.max(leftPanel.rows.length, rightPanel.rows.length, 3) * rowH;
  const c = pg.ensureSpace(boxH + 10), y0 = pg.getY(), w = Math.floor((CONTENT_W - 18) / 2);
  [leftPanel, rightPanel].forEach((panel, pi) => {
    const px = MARGIN_X + pi * (w + 18);
    drawChamferPanel(c, px, y0, w, boxH, pal, { cut: 7, fill: pal.vellumFill });
    drawRibbonHeader(c, px + 2, y0 + 2, w - 4, 24, panel.title, panel.subtitle || "", pal);
    _drawKvRows(c, px, y0 + 36, w, panel.rows, rowH, pal);
  });
  pg.setY(y0 + boxH + 12);
}

/** Диаграмма бронирования по проекциям (Фронт/Борт/Корма/Верх-Низ) + ходовые и целостность. */
function _drawVehicleArmourDiagramPanel(pg, pal, model) {
  const boxH = 196, c = pg.ensureSpace(boxH + 12), y0 = pg.getY(), leftW = 468, rightW = CONTENT_W - leftW - 18;
  const s = model.stats, arm = s.armour;
  drawChamferPanel(c, MARGIN_X, y0, leftW, boxH, pal, { cut: 8, fill: pal.vellumFill });
  drawRibbonHeader(c, MARGIN_X + 2, y0 + 2, leftW - 4, 24, "Схема Бронирования Проекций", s.openTopped ? "Открытая рубка" : "Закрытый корпус", pal);

  const cx = MARGIN_X + leftW / 2, cy = y0 + 112;
  c.save(); c.fillStyle = pal.oliveSoft; c.strokeStyle = pal.line; c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(cx - 42, cy - 34); c.lineTo(cx + 42, cy - 34); c.lineTo(cx + 52, cy - 16); c.lineTo(cx + 52, cy + 32);
  c.lineTo(cx + 40, cy + 40); c.lineTo(cx - 40, cy + 40); c.lineTo(cx - 52, cy + 32); c.lineTo(cx - 52, cy - 16);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = pal.vellumStrong; c.beginPath(); c.arc(cx, cy + 2, 20, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = pal.statBarBg; c.lineWidth = 4; c.beginPath(); c.moveTo(cx, cy - 16); c.lineTo(cx, cy - 42); c.stroke(); c.restore();

  const badge = (bx, by, lbl, val) => {
    drawChamferPanel(c, bx - 48, by - 18, 96, 36, pal, { cut: 4, fill: pal.vellumStrong, inner: false });
    c.fillStyle = pal.inkMuted; c.font = `700 9.5px ${F_COND}`; c.textAlign = "center"; c.fillText(lbl, bx, by - 4);
    c.fillStyle = pal.statBarBg; c.font = `700 18px ${F_NUM}`; c.fillText(String(val), bx, by + 13); c.textAlign = "left";
  };
  badge(cx, y0 + 50, "ФРОНТ (AP)", arm.front);
  badge(cx - 134, cy + 4, "ЛЕВ. БОРТ", arm.side);
  badge(cx + 134, cy + 4, "ПР. БОРТ", arm.side);
  badge(cx, y0 + 172, "КОРМА (AP)", arm.rear);
  c.fillStyle = pal.inkMuted; c.font = `700 10.5px ${F_COND}`;
  c.fillText(`ВЕРХ: ${arm.roof} · ДНИЩЕ: ${arm.bottom}`, MARGIN_X + 12, y0 + boxH - 10);

  const rx = MARGIN_X + leftW + 18;
  drawChamferPanel(c, rx, y0, rightW, boxH, pal, { cut: 8, fill: pal.vellumFill });
  drawRibbonHeader(c, rx + 2, y0 + 2, rightW - 4, 24, "Ходовые и Структурные Показатели", `Размер ${s.size}`, pal);
  _drawKvRows(c, rx, y0 + 38, rightW, [
    ["Тактическая скорость", `${s.tacticalSpeed} м${s.spdDamage > 0 ? ` (−${s.spdDamage} повр.)` : ""}`],
    ["Маршевая / Полный ход", `${s.cruisingSpeed} м / ${s.fullMove} м`],
    ["Манёвренность / Оператор", `${_fmtSigned(s.manoeuvrability)} · Оп. ${_fmtSigned(s.operate)}`],
    ["Структурная целостность", `${s.structuralIntegrity.cur} / ${s.structuralIntegrity.max}${s.structuralIntegrity.crit > 0 ? ` (Крит ${s.structuralIntegrity.crit})` : ""}`],
    ["Пустотные щиты / Боекомплект", s.voidShields.max > 0 ? `Щиты ${s.voidShields.cur}/${s.voidShields.max} · БК ${s.ammoReloads}` : `Перезарядок БК: ${s.ammoReloads}`],
    ["Экипаж / Эшелон высоты", `Мест: ${model.crew.capacity || "Штатный"} · ${model.altitude}`]
  ], 24, pal, s.structuralIntegrity.crit > 0 ? 3 : -1);
  pg.setY(y0 + boxH + 12);
}

function _drawWeaponTableCards(pg, pal, title, cards) {
  if (!cards.length) return;
  drawRibbonHeader(pg.ensureSpace(124), MARGIN_X, pg.getY(), CONTENT_W, 25, title, `Орудий: ${cards.length}`, pal);
  pg.setY(pg.getY() + 31);
  const cols = cards.length === 1 ? 1 : 2, cardW = cols === 1 ? CONTENT_W : Math.floor((CONTENT_W - 14) / 2);
  for (let i = 0; i < cards.length; i += cols) {
    const pair = cards.slice(i, i + cols), c = pg.ensureSpace(96), y0 = pg.getY();
    pair.forEach((w, ci) => {
      const cx = MARGIN_X + ci * (cardW + 14);
      drawChamferPanel(c, cx, y0, cardW, 88, pal, { cut: 5, fill: pal.vellumFill, inner: false });
      c.fillStyle = w.damaged ? "rgba(156, 24, 29, 0.22)" : pal.oliveSoft; c.fillRect(cx + 2, y0 + 2, cardW - 4, 22);
      c.fillStyle = pal.ink; c.font = `700 13.5px ${F_DISP}`; c.fillText(fitSingleLine(c, w.name, cardW - 128), cx + 9, y0 + 17);
      c.fillStyle = w.damaged ? pal.redAccent : pal.inkMuted; c.font = `700 10.5px ${F_COND}`; c.textAlign = "right";
      c.fillText(fitSingleLine(c, w.badge || "", 116), cx + cardW - 8, y0 + 17); c.textAlign = "left";
      const stats = w.stats || [], sw = (cardW - 12) / Math.max(1, stats.length);
      stats.forEach(([sl, sv], si) => {
        const sx = cx + 6 + si * sw;
        c.fillStyle = pal.inkMuted; c.font = `700 9.5px ${F_COND}`; c.textAlign = "center"; c.fillText(String(sl).toUpperCase(), sx + sw / 2, y0 + 36);
        c.fillStyle = si === 2 ? pal.redAccent : pal.ink; c.font = `700 12.5px ${F_NUM}`; c.fillText(fitSingleLine(c, String(sv ?? "—"), sw - 4), sx + sw / 2, y0 + 52);
      });
      c.textAlign = "left"; c.strokeStyle = pal.lineSoft; c.lineWidth = 0.7; c.beginPath(); c.moveTo(cx + 6, y0 + 58); c.lineTo(cx + cardW - 6, y0 + 58); c.stroke();
      c.fillStyle = pal.inkSoft; c.font = `400 11px ${F_SERIF}`; c.fillText(fitSingleLine(c, w.note || "Штатное вооружение", cardW - 16), cx + 9, y0 + 75);
    });
    pg.setY(y0 + 97);
  }
}

// ── 3. ОТРИСОВКА ДОСЬЕ КОРАБЛЯ И ТЕХНИКИ НА ПАГИНАТОРЕ DOOMBC ────────────────

/** Отрисовывает полное книжное досье пустотного корабля на переданном пагинаторе DoomBC. */
export function drawShipBookOnPaginator({ pg, createFlow, pal, art, model }) {
  const s = model.stats;
  _drawBookMasthead(pg, pal, art, {
    name: model.name, seal: model.seal,
    passport: [
      ["Класс судна", model.hullClass], ["Тип корпуса", model.hullType], ["Происхождение", model.origin],
      ["Капитан / Командир", model.captain], ["Дуга разворота", s.turnArc], ["Отношение / Экипаж", model.relation]
    ]
  });
  _drawBookStatStrip(pg, pal, [
    { label: "Скорость", value: s.speed, sub: "а.е./ход" }, { label: "Манёвр.", value: _fmtSigned(s.manoeuvrability) },
    { label: "Обнаруж.", value: _fmtSigned(s.detection) },
    { label: "Щиты", value: `${s.voidShields}/${s.voidShieldsMax}`, sub: s.voidShieldsDown ? "СБИТЫ!" : "активны", accent: s.voidShieldsDown },
    { label: "Броня", value: s.armour }, { label: "Турели", value: s.turretRating },
    { label: "Корпус", value: `${s.hullIntegrity.cur}/${s.hullIntegrity.max}`, accent: s.hullIntegrity.crippled },
    { label: "Припасы", value: `${s.supplies.cur}/${s.supplies.max}`, sub: "мес." }
  ], { title: "Тактико-Технические Характеристики Судна", subtitle: `SP ${s.sp.spent}/${s.sp.budget}` });

  _drawDualPanel(pg, pal,
    { title: "Экипаж и Мораль", subtitle: s.crewRating, rows: [
      ["Численность (CP)", `${s.crewPopulation.cur} / ${s.crewPopulation.max}%`], ["Мораль (CM)", `${s.crewMorale.cur} / ${s.crewMorale.max}%`],
      ["Рейтинг выучки", s.crewRating], ["Пассажиры на борту", s.passengersAboard],
      ["Осквернение корпуса", s.defilement], ["Офицеры", model.officers.length ? `${model.officers.length} назнач.` : "Не указаны"]
    ] },
    { title: "Энергетика и Пространство", subtitle: `Свободно: Э ${s.power.free} · М ${s.space.free}`, rows: [
      ["Энергия (исп./макс.)", `${s.power.used} / ${s.power.max}`], ["Пространство (исп./макс.)", `${s.space.used} / ${s.space.max}`],
      ["Очки Корабля (SP)", `${s.sp.spent} / ${s.sp.budget}`], ["Орудийные слоты (WC)", s.weaponCapacity],
      ["Грузовместимость (LC)", `${model.cargoSummary.used} / ${model.cargoSummary.max}`], ["Странности / Варп", model.quirks.length]
    ] }
  );

  _drawWeaponTableCards(pg, pal, "Орудийные Батареи по Дугам Огня", model.weaponBatteries.map(w => ({
    name: w.name, badge: `${w.arcAbbr} · ${w.status !== "operational" ? w.statusLabel : w.arcLabel}`, damaged: w.status !== "operational",
    stats: [["Дуга", w.arcAbbr], ["Сила", w.strength], ["Урон", w.damage], ["Крит", w.crit], ["Дальн.", w.range]], note: w.special
  })));

  if (!(model.essentialComponents.length || model.supplementalComponents.length || model.torpedoes.length
    || model.smallCraft.length || model.cargo.length || model.quirks.length || model.officers.length || model.notes)) return;

  if (pg.getPageCount() === 1 && pg.getY() > 1250) pg.newPage(false);
  const flow = createFlow(pg, pal);
  const drawComps = (title, list) => {
    if (!list.length) return;
    flow.drawColSection(title, `Всего: ${list.length}`);
    for (const cp of list) {
      const meta = [cp.power ? `Энергия: ${cp.power}` : "", cp.space ? `Место: ${cp.space}` : "", `Статус: ${cp.statusLabel}`].filter(Boolean).join(" · ");
      flow.drawEntry({ title: cp.name, badge: cp.status !== "operational" ? cp.statusLabel : cp.category, badgeAccent: cp.status !== "operational", meta, desc: cp.effect, leftRule: true, maxLines: 3 });
    }
  };
  drawComps("Основные Корабельные Компоненты", model.essentialComponents);
  drawComps("Дополнительные Узлы и Отсеки", model.supplementalComponents);
  if (model.torpedoes.length || model.smallCraft.length) {
    flow.drawColSection("Торпеды и Малая Авиация", `Групп: ${model.torpedoes.length + model.smallCraft.length}`);
    for (const t of model.torpedoes) flow.drawEntry({ title: t.name, badge: `×${t.quantity}`, meta: `БЧ: ${t.warhead} · Навед.: ${t.navSystem}`, desc: t.notes, maxLines: 2 });
    for (const sc of model.smallCraft) flow.drawEntry({ title: sc.name, badge: `${sc.craftKind} ×${sc.qty}`, meta: `SPD ${sc.spd} · CR ${sc.cr} · Эск. ${sc.squadronSize || "—"}`, desc: sc.props, maxLines: 2 });
  }
  if (model.officers.length) {
    flow.maybeBalanceToRightCol(model.officers.length * 56 + 60);
    flow.drawColSection("Командный Состав", `Постов: ${model.officers.length}`);
    for (const ofr of model.officers) flow.drawEntry({ title: ofr.name, badge: ofr.role, desc: ofr.notes, maxLines: 2 });
  }
  if (model.cargo.length) {
    flow.drawColSection("Трюмы и Грузы", `Позиций: ${model.cargo.length}`);
    model.cargo.forEach((cg, idx) => flow.drawGearRow(`${cg.name}${cg.quantity > 1 ? ` ×${cg.quantity}` : ""}`, cg.lc ? `${cg.lc * cg.quantity} LC` : "—", idx));
  }
  if (model.quirks.length) {
    flow.drawColSection("Дух Машины и Искажения Варпа", `Всего: ${model.quirks.length}`);
    for (const q of model.quirks) flow.drawEntry({ title: q.title, badge: q.kind === "warp" ? "ВАРП" : "ДУХ", badgeAccent: q.kind === "warp", desc: q.desc, maxLines: 3 });
  }
  flow.finish();
  if (model.notes) {
    const c = pg.getCtx(); c.font = `400 13.5px ${F_SERIF}`;
    pg.drawCalloutBox("Корабельный Журнал и Заметки", [], wrapTextLines(c, model.notes, CONTENT_W - 92, 40));
  }
}

/** Отрисовывает полное книжное досье боевой техники на переданном пагинаторе DoomBC. */
export function drawVehicleBookOnPaginator({ pg, createFlow, pal, art, model }) {
  const s = model.stats;
  _drawBookMasthead(pg, pal, art, {
    name: model.name, seal: model.seal,
    passport: [
      ["Класс техники", model.vehicleClass], ["Тип машины", model.vehicleType], ["Фракция", model.faction],
      ["Шасси / Размер", `${model.chassisType} · Разм. ${s.size}`], ["Командир", model.commander], ["Габариты / Происх.", model.dimensions]
    ]
  });
  _drawVehicleArmourDiagramPanel(pg, pal, model);

  const leftRows = [
    ["Высота / Эшелон", model.altitude], ["Маневренный статус", s.manoeuvreStatus], ["Раундов пожара", s.fireRounds],
    ["Сила шасси", s.chassisStrength > 0 ? `${s.chassisStrength}${s.unnaturalS > 0 ? ` (+${s.unnaturalS})` : ""}` : "—"],
    ["Повреждения узлов", model.damageStates.length ? model.damageStates.slice(0, 2).join(", ") : "Нет критических"]
  ];
  const rightRows = [];
  if (model.crew.dreadnought) {
    const dr = model.crew.dreadnought;
    rightRows.push(["Саркофаг Дредноута", `Броня ${dr.sarcophagus}`], ["Рассудок Древнего", `${dr.sanity}/${dr.sanityMax}`], ["Стазис", dr.hibernating ? "Гибернация" : "Пробуждён"]);
  }
  if (model.crew.daemonShell) {
    const ds = model.crew.daemonShell;
    rightRows.push(["Демонич. оболочка", ds.god], [ds.resourceLabel, `${ds.resourceValue}/${ds.resourceMax}`]);
  }
  for (const seat of model.crew.seats.slice(0, 4)) rightRows.push([seat.role, [seat.crewName, seat.weapon].filter(Boolean).join(" · ")]);
  if (!rightRows.length) rightRows.push(["Вместимость экипажа", model.crew.capacity || "Штатный расчёт"], ["Рубка", s.openTopped ? "Открытая" : "Герметичная"]);

  _drawDualPanel(pg, pal,
    { title: "Боевой Статус Машины", subtitle: model.book, rows: leftRows },
    { title: model.crew.dreadnought ? "Саркофаг и Расчёт" : "Экипаж и Особые Системы", subtitle: `Мест: ${model.crew.capacity || "—"}`, rows: rightRows }
  );
  _drawWeaponTableCards(pg, pal, "Установленное Вооружение Машины", model.weapons.map(w => ({
    name: w.name, badge: w.arc, stats: [["Дальн.", w.range], ["Скор.", w.rof], ["Урон", w.damage], ["Проб.", w.pen], ["Маг.", w.mag]], note: w.props
  })));

  if (!(model.traits.length || model.builtinTraitsText || model.gear.length || model.rules.length || model.lore || model.notes)) return;
  if (pg.getPageCount() === 1 && pg.getY() > 1250) pg.newPage(false);
  const flow = createFlow(pg, pal);
  if (model.traits.length || model.builtinTraitsText) {
    flow.drawColSection("Черты Техники", `Всего: ${model.traits.length}`);
    if (model.builtinTraitsText) flow.drawCompactNote("Встроенные черты", model.builtinTraitsText);
    for (const tr of model.traits) flow.drawEntry({ title: tr.rating !== null ? `${tr.name} (${tr.rating})` : tr.name, desc: tr.effect, leftRule: true, maxLines: 4 });
  }
  if (model.gear.length) {
    flow.maybeBalanceToRightCol(model.gear.length * 56 + model.rules.length * 60 + 50);
    flow.drawColSection("Оборудование и Модули", `Всего: ${model.gear.length}`);
    for (const g of model.gear) flow.drawEntry({ title: g.name, badge: g.active ? g.category : "ВЫКЛ", badgeAccent: !g.active, desc: g.effect, maxLines: 3 });
  }
  if (model.rules.length) {
    flow.drawColSection("Специальные Правила", `Всего: ${model.rules.length}`);
    for (const rl of model.rules) flow.drawEntry({ title: rl.title, desc: rl.desc, maxLines: 4 });
  }
  flow.finish();
  const combined = [model.lore, model.notes].filter(Boolean).join("\n\n");
  if (combined) {
    const c = pg.getCtx(); c.font = `400 13.5px ${F_SERIF}`;
    pg.drawCalloutBox("Архив и Технические Заметки", [], wrapTextLines(c, combined, CONTENT_W - 92, 40));
  }
}

// ── 4. АВТОНОМНЫЙ CANVAS-ПАГИНАТОР И ПРЯМОЙ ЭКСПОРТ PDF 1.4 ──────────────────

function _createBookPaginator(pal, art, title, subtitle) {
  const pages = []; let ctx = null, y = MARGIN_T;
  const newPage = (isFirst = false) => {
    const canvas = document.createElement("canvas"); canvas.width = PAGE_W; canvas.height = PAGE_H;
    const c = canvas.getContext("2d"); c.fillStyle = pal.pageBg; c.fillRect(0, 0, PAGE_W, PAGE_H);
    if (art?.pageBg && !pal.isPrint) c.drawImage(art.pageBg, 0, 0, PAGE_W, PAGE_H);
    else if (pal.isPrint) { c.strokeStyle = "#8a7e5c"; c.lineWidth = 1.6; c.strokeRect(32, 32, PAGE_W - 64, PAGE_H - 64); }
    if (!isFirst) {
      c.fillStyle = pal.inkMuted; c.font = `italic 14px ${F_SERIF}`; c.textAlign = "center";
      c.fillText(fitSingleLine(c, `—  ${title} · ${subtitle}  —`, CONTENT_W - 220), PAGE_W / 2, 64); c.textAlign = "left";
      c.strokeStyle = pal.lineSoft; c.lineWidth = 0.9; c.beginPath(); c.moveTo(MARGIN_X + 70, 72); c.lineTo(PAGE_W - MARGIN_X - 70, 72); c.stroke();
    }
    pages.push({ canvas, ctx: c, dividerTop: null, dividerBot: 0 });
    ctx = c; y = isFirst ? MARGIN_T : (pal.isPrint ? MARGIN_T + 14 : 126); return c;
  };
  newPage(true);
  const ensureSpace = (h) => { if (y + h > PAGE_H - MARGIN_B) newPage(false); return ctx; };
  const drawCalloutBox = (boxTitle, _f, noteLines) => {
    if (!noteLines.length) return;
    const boxH = Math.min(PAGE_H - MARGIN_B - MARGIN_T, 76 + noteLines.length * 20), c = ensureSpace(Math.min(boxH, 160)), by = y;
    if (art?.calloutBg && !pal.isPrint) c.drawImage(art.calloutBg, MARGIN_X, by, CONTENT_W, boxH);
    else drawChamferPanel(c, MARGIN_X, by, CONTENT_W, boxH, pal, { cut: 10, fill: pal.calloutFallbackBg, stroke: pal.calloutBorder });
    c.fillStyle = pal.ink; c.font = `700 20px ${F_SC}`; c.textAlign = "center"; c.fillText(String(boxTitle || "").toUpperCase(), MARGIN_X + CONTENT_W / 2, by + 38); c.textAlign = "left";
    c.fillStyle = pal.inkSoft; c.font = `400 13.5px ${F_SERIF}`; noteLines.forEach((ln, i) => c.fillText(ln, MARGIN_X + 44, by + 62 + i * 20));
    y = by + boxH + 10;
  };
  const finalizePages = (q = 0.80) => pages.map((p, idx) => {
    const c = p.ctx;
    if (p.dividerTop !== null && p.dividerBot > p.dividerTop + 30) { c.strokeStyle = pal.lineSoft; c.lineWidth = 0.9; c.beginPath(); c.moveTo(PAGE_W / 2, p.dividerTop); c.lineTo(PAGE_W / 2, p.dividerBot); c.stroke(); }
    c.fillStyle = pal.ink; c.font = `700 18px ${F_SERIF}`; c.textAlign = "center"; c.fillText(String(idx + 1), PAGE_W / 2, PAGE_H - 48); c.textAlign = "left";
    const dataUrl = p.canvas.toDataURL("image/jpeg", q);
    return { canvas: p.canvas, dataUrl, jpegBytes: base64ToBytes(dataUrl), widthPx: PAGE_W, heightPx: PAGE_H, pageWpt: 595.28, pageHpt: 841.89 };
  });
  return { getCtx: () => ctx, getY: () => y, setY: (v) => { y = v; }, getPageCount: () => pages.length, curPage: () => pages[pages.length - 1], newPage, ensureSpace, drawCalloutBox, finalizePages };
}

function _createSimpleTwoColFlow(pg, pal) {
  const colW = Math.floor((CONTENT_W - 32) / 2); let startY = pg.getY(), col = 0, cy = startY, maxBot = startY;
  const track = (b) => { const p = pg.curPage(); if (p.dividerTop === null) p.dividerTop = startY + 2; if (b > p.dividerBot) p.dividerBot = b; if (b > maxBot) maxBot = b; };
  const ensure = (h) => {
    if (cy + h > PAGE_H - MARGIN_B) { if (col === 0) { col = 1; cy = startY; } else { pg.newPage(false); startY = pg.getY(); col = 0; cy = startY; maxBot = startY; } }
    return { ctx: pg.getCtx(), x: MARGIN_X + col * (colW + 32), y: cy };
  };
  return {
    drawColSection(t, r = "") { const { ctx, x, y } = ensure(74); drawRibbonHeader(ctx, x, y, colW, 25, t, r, pal); cy = y + 32; track(cy); },
    drawEntry({ title, badge = "", badgeAccent = false, meta = "", desc = "", leftRule = false, maxLines = 4 }) {
      const c0 = pg.getCtx(), padL = leftRule ? 10 : 4, tw = colW - padL - 6; c0.font = `400 13px ${F_SERIF}`;
      const dLines = desc ? wrapTextLines(c0, desc, tw, maxLines) : [], h = 32 + (meta ? 16 : 0) + dLines.length * 16.5, { ctx, x, y } = ensure(h);
      if (leftRule) { ctx.fillStyle = pal.statBarBg; ctx.fillRect(x + 1, y + 2, 3, h - 8); }
      ctx.fillStyle = pal.ink; ctx.font = `700 14.5px ${F_DISP}`; ctx.fillText(fitSingleLine(ctx, title, tw - (badge ? 92 : 0)), x + padL, y + 15);
      if (badge) { ctx.fillStyle = badgeAccent ? pal.redAccent : pal.inkMuted; ctx.font = `700 11px ${F_COND}`; ctx.textAlign = "right"; ctx.fillText(fitSingleLine(ctx, badge, 90), x + colW - 4, y + 15); ctx.textAlign = "left"; }
      let ty = y + 20;
      if (meta) { ctx.fillStyle = pal.statBarBg; ctx.font = `700 11.5px ${F_COND}`; ctx.fillText(fitSingleLine(ctx, meta, tw), x + padL, ty + 11); ty += 16; }
      ctx.fillStyle = pal.inkSoft; ctx.font = `400 13px ${F_SERIF}`; dLines.forEach((ln, i) => ctx.fillText(ln, x + padL, ty + 13 + i * 16.5));
      cy = y + h + 2; track(cy);
    },
    drawGearRow(name, val, idx) {
      const { ctx, x, y } = ensure(24); if (idx % 2 === 0) { ctx.fillStyle = pal.rowTint; ctx.fillRect(x, y, colW, 24); }
      ctx.fillStyle = pal.ink; ctx.font = `400 13.5px ${F_SERIF}`; ctx.fillText(fitSingleLine(ctx, name, colW - 70), x + 6, y + 16);
      ctx.fillStyle = pal.inkMuted; ctx.font = `700 12.5px ${F_COND}`; ctx.textAlign = "right"; ctx.fillText(String(val), x + colW - 6, y + 16); ctx.textAlign = "left";
      cy = y + 24; track(cy);
    },
    drawCompactNote(label, text) {
      const c0 = pg.getCtx(); c0.font = `400 12px ${F_SERIF}`;
      const ls = wrapTextLines(c0, `${label}: ${text}`, colW - 14, 5), h = ls.length * 15 + 12, { ctx, x, y } = ensure(h + 4);
      drawChamferPanel(ctx, x, y, colW, h, pal, { cut: 5, fill: pal.vellumFill, inner: false });
      ctx.fillStyle = pal.inkSoft; ctx.font = `400 12px ${F_SERIF}`; ls.forEach((ln, i) => ctx.fillText(ln, x + 8, y + 15 + i * 15));
      cy = y + h + 6; track(cy);
    },
    maybeBalanceToRightCol(estH) { if (col === 0 && (cy - startY) > 340 && estH <= PAGE_H - MARGIN_B - startY - 120) { col = 1; cy = startY; } },
    finish() { pg.setY(Math.max(maxBot, cy) + 12); }
  };
}

/** Рендерит A4-страницы книжного досье пустотного корабля на Canvas. */
export function renderShipBookPdfPages(modelOrActor, assets = {}, { mode = "doombc" } = {}) {
  if (typeof document === "undefined") throw new Error("renderShipBookPdfPages requires a browser/Canvas environment");
  const model = modelOrActor?.actorType === "ship" ? modelOrActor : buildShipPdfDossierModel(modelOrActor);
  const pal = assets.palette || buildDossierPalette({ seal: model.seal }, mode);
  const pg = _createBookPaginator(pal, assets, model.name, "Досье Корабля DoomBC");
  drawShipBookOnPaginator({ pg, createFlow: _createSimpleTwoColFlow, pal, art: assets, model });
  return pg.finalizePages();
}

/** Рендерит A4-страницы книжного техпаспорта боевой техники на Canvas. */
export function renderVehicleBookPdfPages(modelOrActor, assets = {}, { mode = "doombc" } = {}) {
  if (typeof document === "undefined") throw new Error("renderVehicleBookPdfPages requires a browser/Canvas environment");
  const model = modelOrActor?.actorType === "vehicle" ? modelOrActor : buildVehiclePdfDossierModel(modelOrActor);
  const pal = assets.palette || buildDossierPalette({ seal: model.seal }, mode);
  const pg = _createBookPaginator(pal, assets, model.name, "Техпаспорт Техники DoomBC");
  drawVehicleBookOnPaginator({ pg, createFlow: _createSimpleTwoColFlow, pal, art: assets, model });
  return pg.finalizePages();
}

/** Полный экспорт книжного PDF 1.4 для актёров `ship` или `vehicle` (без Blob/createObjectURL). */
export async function exportShipOrVehiclePdf(actor, { mode = "doombc" } = {}) {
  const target = actor || globalThis.canvas?.tokens?.controlled?.[0]?.actor || null;
  if (!target || (target.type !== "ship" && target.type !== "vehicle")) {
    globalThis.ui?.notifications?.warn?.("Выберите корабль или боевую технику для экспорта PDF-досье.");
    return { ok: false, reason: "invalid-actor" };
  }
  const cleanMode = normalizeDossierMode(mode);
  const model = target.type === "ship" ? buildShipPdfDossierModel(target) : buildVehiclePdfDossierModel(target);
  const filename = `${_safePdfBase(model.name, target.type)}-doombc.pdf`;
  if (typeof document === "undefined") return { ok: false, reason: "no-dom", model, filename };

  let pages = [];
  try {
    await ensureDossierFonts();
    const pal = buildDossierPalette({ seal: model.seal }, cleanMode);
    const art = await loadDossierArtBundle(target, pal);
    pages = target.type === "ship"
      ? renderShipBookPdfPages(model, { ...art, palette: pal }, { mode: cleanMode })
      : renderVehicleBookPdfPages(model, { ...art, palette: pal }, { mode: cleanMode });
    const pdfBytes = encodeJpegPagesToPdf(pages);
    const saved = await saveFileDialogOrData(pdfBytes, "application/pdf", filename);
    if (saved.ok) {
      globalThis.ui?.notifications?.info?.(`PDF-досье «${model.name}» сохранено (${pages.length} стр. A4).`);
      return { ok: true, filename: saved.filename, pages: pages.length, bytes: pdfBytes.length, method: saved.method };
    }
    if (saved.tooLargeForDataUrl) {
      globalThis.ui?.notifications?.warn?.("PDF-досье превышает лимит прямой загрузки браузера — сохраните через диалог ОС.");
      return { ok: false, tooLargeForDataUrl: true, filename, bytes: pdfBytes.length };
    }
    if (!saved.cancelled && saveFileWithoutBlob(pdfBytes, "application/pdf", filename)) {
      return { ok: true, filename, pages: pages.length, bytes: pdfBytes.length, method: "data" };
    }
    return { ok: false, cancelled: Boolean(saved.cancelled), filename };
  } catch (err) {
    console.error("warhammer-dbc | ship-vehicle PDF export:", err);
    globalThis.ui?.notifications?.error?.(`Ошибка экспорта PDF-досье: ${err?.message || "неизвестная ошибка"}`);
    return { ok: false, error: err?.message || String(err), filename };
  } finally {
    for (const p of pages) { if (p?.canvas) { p.canvas.width = 0; p.canvas.height = 0; } }
  }
}

// ── 5. XSS-БЕЗОПАСНАЯ ПЕЧАТНАЯ HTML-ВЁРСТКА ──────────────────────────────────

export function buildShipPrintHtmlBody(model, theme) {
  const m = model?.actorType === "ship" ? model : buildShipPdfDossierModel(model);
  const s = m.stats, comps = [...m.essentialComponents, ...m.supplementalComponents];
  const weapHtml = m.weaponBatteries.map(w => `<div class="wcard"><div class="wcard-h"><b>${esc(w.name)}</b><small>${esc(w.arcLabel)}</small></div><div class="wcard-props">${esc(w.damage)} · Сила ${esc(w.strength)} · Крит ${esc(w.crit)} · Дальн. ${esc(w.range)}</div></div>`).join("") || `<div class="muted">Орудия не установлены.</div>`;
  const compHtml = comps.map(cp => `<div class="wcard"><div class="wcard-h"><b>${esc(cp.name)}</b><small>${esc(cp.category)} · ${esc(cp.statusLabel)}</small></div><div class="wcard-props">${esc(cp.effect || `Энергия ${cp.power} · Место ${cp.space}`)}</div></div>`).join("") || `<div class="muted">Компоненты не указаны.</div>`;
  return `<div class="name-row"><h1 class="char-name">${esc(m.name)}</h1><span class="seal">${esc(theme?.seal || m.seal)}</span></div>
    <div class="passport"><div class="pf"><label>Класс</label><span>${esc(m.hullClass)}</span></div><div class="pf"><label>Тип</label><span>${esc(m.hullType)}</span></div><div class="pf"><label>Капитан</label><span>${esc(m.captain)}</span></div></div>
    <div class="statblock"><table class="sb-table"><thead><tr><th>Скорость</th><th>Манёвр</th><th>Обнаруж.</th><th>Щиты</th><th>Броня</th><th>Турели</th><th>Корпус</th><th>Экипаж</th></tr></thead>
    <tbody><tr><td><div class="sb-val">${esc(s.speed)}</div></td><td><div class="sb-val">${esc(s.manoeuvrability)}</div></td><td><div class="sb-val">${esc(s.detection)}</div></td><td><div class="sb-val">${esc(s.voidShields)}</div></td><td><div class="sb-val">${esc(s.armour)}</div></td><td><div class="sb-val">${esc(s.turretRating)}</div></td><td><div class="sb-val">${esc(s.hullIntegrity.cur)}/${esc(s.hullIntegrity.max)}</div></td><td><div class="sb-val">${esc(s.crewPopulation.cur)}%</div></td></tr></tbody></table></div>
    <div class="ribbon">Бортовое Вооружение <small>${esc(m.weaponBatteries.length)}</small></div><div class="w-grid">${weapHtml}</div>
    <div class="ribbon">Компоненты Корабля <small>${esc(comps.length)}</small></div><div class="w-grid">${compHtml}</div>`;
}

export function buildVehiclePrintHtmlBody(model, theme) {
  const m = model?.actorType === "vehicle" ? model : buildVehiclePdfDossierModel(model);
  const s = m.stats;
  const weapHtml = m.weapons.map(w => `<div class="wcard"><div class="wcard-h"><b>${esc(w.name)}</b><small>${esc(w.arc)}</small></div><div class="wcard-props">${esc(w.damage)} · Проб. ${esc(w.pen)} · Скор. ${esc(w.rof)} · Дальн. ${esc(w.range)}</div></div>`).join("") || `<div class="muted">Вооружение не установлено.</div>`;
  return `<div class="name-row"><h1 class="char-name">${esc(m.name)}</h1><span class="seal">${esc(theme?.seal || m.seal)}</span></div>
    <div class="passport"><div class="pf"><label>Класс</label><span>${esc(m.vehicleClass)}</span></div><div class="pf"><label>Тип</label><span>${esc(m.vehicleType)}</span></div><div class="pf"><label>Фракция</label><span>${esc(m.faction)}</span></div></div>
    <div class="statblock"><table class="sb-table"><thead><tr><th>Фронт</th><th>Борт</th><th>Корма</th><th>Целостн.</th><th>Скорость</th><th>Манёвр</th><th>Оператор</th><th>Размер</th></tr></thead>
    <tbody><tr><td><div class="sb-val">${esc(s.armour.front)}</div></td><td><div class="sb-val">${esc(s.armour.side)}</div></td><td><div class="sb-val">${esc(s.armour.rear)}</div></td><td><div class="sb-val">${esc(s.structuralIntegrity.cur)}/${esc(s.structuralIntegrity.max)}</div></td><td><div class="sb-val">${esc(s.tacticalSpeed)}</div></td><td><div class="sb-val">${esc(s.manoeuvrability)}</div></td><td><div class="sb-val">${esc(s.operate)}</div></td><td><div class="sb-val">${esc(s.size)}</div></td></tr></tbody></table></div>
    <div class="ribbon">Вооружение Техники <small>${esc(m.weapons.length)}</small></div><div class="w-grid">${weapHtml}</div>`;
}
