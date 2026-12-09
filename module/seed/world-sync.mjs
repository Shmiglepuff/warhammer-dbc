// module/seed/world-sync.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Автоматическая и ручная синхронизация ГОТОВЫХ ПЕРСОНАЖЕЙ (актёров и
//  непривязанных токенов на сценах) со встроенными библиотеками системы.
//
//  При обновлении версии системы (system.json) или по нажатию кнопки ГМа
//  аккуратно подтягивает на существующих актёров:
//   • обновлённые статы/свойства/описания оружия, брони, щитов, боеприпасов,
//     снаряжения, инструментов, химии, имплантов, модов, систем брони,
//     талантов, черт, мутаций, болезней, психосил, техночудес, сил Навигатора,
//     узлов кораблей и оборудования/трейтов техники;
//   • обновления Элитных Архетипов (переименования, маркер и бонусы хар-к /
//     фиксированных Ран с сохранением выбора игрока «X или Y», обновление
//     особых трейтов архетипа, добавление новых трейтов архетипа и снятие
//     устаревших, удалённых из новой редакции книги).
//
//  Строго СОХРАНЯЕТ пользовательское состояние экземпляров:
//   • equipped, installed, magazineCur (только кламп по новому max),
//     ablative.value, quantity, quality, loadedAmmoId, installedOn,
//     player-chosen specialization таланта, rating/rating2 параметрических
//     черт (Unnatural/Fear/Daemonic/Size/Natural Armour), sustained, stage,
//     damaged, spentElite XP, пользовательские предметы и флаги lockSync.
//
//  Чистое ядро (buildCanonicalCatalog, planActorSync) не требует глобалов
//  Foundry и покрывается юнит-тестами в Node.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { eliteEmblemPath } from "../constants/elite-icons.mjs";
import { inferMechSlug } from "../constants/mech-slugs.mjs";
import { isManagedImg, itemIconFor } from "../constants/item-icons.mjs";
import { SYSTEM_DEFAULTS } from "../data/defaults.mjs";
import { actorEliteEntries, formatEliteSummary } from "../helpers/elites.mjs";
import { esc } from "../helpers/html.mjs";

const NS = "warhammer-dbc";

// Обозначения характеристик из строк charBonus / freeTraits книг.
const CHAR_MAP = {
  WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", "А": "ag",
  I: "int", "І": "int", P: "per", "Р": "per", W: "wp", F: "fel", Inf: "inf"
};

/** Переименования элитных архетипов между редакциями книг (старое → новое). */
export const ELITE_RENAMES = Object.freeze({
  "караул смерти": "Ветеран Караула Смерти",
  "орден сигиллитов": "Сигиллит",
  "агент сигиллитов": "Сигиллит"
});

/** Переименования предметов между редакциями книг (type → { normOldName → canonicalName }). */
export const ITEM_RENAMES = Object.freeze({
  weapon: Object.freeze({
    "лонгглаз": "Лонглаз",
    "плазменный калибер": "Плазменный Каливер",
    "плазменный калибер (астартес)": "Плазменный Каливер (Астартес)",
    "волькитовый калибер": "Волькитовый Каливер",
    "стаб карабин [скитарии]": "Стаб Карабин",
    "дробовик отбивная [альт]": "Дробовик Отбивная",
    "дробовик вокс-леги [альт]": "Дробовик Вокс-Леги",
    "дротикомёт": "Дротикомёт Вененум / Venenum Dartcaster",
    "дротикомет": "Дротикомёт Вененум / Venenum Dartcaster",
    "psychotroke / психотронная": "Psychotroke / Психотронная граната",
    "heavy psycannon / тяжёлая психопушка": "Heavy Psycannon / Тяжёлая Псипушка",
    "heavy psycannon / тяжелая психопушка": "Heavy Psycannon / Тяжёлая Псипушка",
    "gatling psilencer / гатлинг-псиглушитель": "Gatling Psylencer / Псиглушитель Гатлинга",
    "heavy incinerator / тяжёлый испепелитель": "Heavy Incinerator / Тяжёлый Сжигатель",
    "heavy incinerator / тяжелый испепелитель": "Heavy Incinerator / Тяжёлый Сжигатель"
  }),
  armor: Object.freeze({
    "nemesis dreadknight / немезис дредноут рыцарь": "Nemesis Dreadknight / Немезис Дреднайт"
  }),
  gear: Object.freeze({
    "simulacrum nullifcatus / симулякрум нуллифкатус": "Simulacrum Nullificatus / Симулякрум Нуллификатус",
    "phase-steel / фазовое железо": "Phase-Steel Restraints / Оковы из Фазового Железа"
  }),
  ammo: Object.freeze({
    "nullbot / нульболт": "Nullbolt / Нульболт"
  }),
  forcefield: Object.freeze({
    "icon of just / икона правосудия": "Icon of the Just / Икона Правосудия"
  }),
  talent: Object.freeze({
    "jaw of the claw / хватка когтя": "Pincer / Клещи",
    "jaw of the claw": "Pincer / Клещи",
    "хватка когтя": "Pincer / Клещи"
  })
});

/**
 * Поля system.<key>, синхронизируемые на предметах ГОТОВЫХ АКТЁРОВ.
 * Намеренно исключены все поля состояния экземпляра и потраченного опыта:
 * equipped, installed, magazineCur, ablative.value, quantity, quality,
 * loadedAmmoId, installedOn, granted, cost, xpCost, rating/rating2, specialization (особая логика),
 * sustained, active, status, currentRating, stage, damaged, notes пользователя.
 */
export const ACTOR_SYNC_KEYS = Object.freeze({
  weapon: Object.freeze([
    "weaponClass", "weaponType", "category", "range", "reach", "rof_single", "rof_semi", "rof_full",
    "damage", "damageType", "damageSubtype", "penetration", "magazineMax", "reload",
    "availability", "weight", "attackBonus", "special", "description", "weaponProps",
    "rangeBands", "balance", "profiles", "profileLabel", "grips",
    "offProfile", "gripProps2h", "corEffects",
    "shieldAP", "shieldZones", "shieldForm", "drukhari", "houserule", "book", "source", "slug"
  ]),
  armor: Object.freeze([
    "armorType", "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
    "maxAgility", "strengthBonus", "wpBonus", "availability", "weight",
    "properties", "propRatings", "apSecond", "agPenalty", "unS", "sizeMin",
    "special", "description", "drukhari", "auramite", "book", "source", "slug"
  ]),
  forcefield: Object.freeze([
    "description", "shieldNature", "shieldType", "ratingMin", "ratingMax",
    "overloadThreshold", "isSpecialRating", "availability", "weight",
    "drukhari", "book", "source", "slug"
  ]),
  ammo: Object.freeze([
    "description", "weaponTypes", "ammoCategory", "rarity", "weight",
    "availability", "attackMod", "damageMod", "damageDiceMod",
    "damageTypeOverride", "damageSubtype", "penetrationMod", "rangeMod",
    "rangeMultiplier", "reliabilityMod", "clipMult", "clipMod", "clipSet",
    "rofSemiMod", "rofFullMod", "rofSemiSet", "rofFullSet",
    "semiMod", "fullMod", "aimMod", "critBonus", "targetEvadeMod",
    "shieldRatingPenalty", "noDamage", "dieSizeOverride", "tearingExtra",
    "special", "properties", "removeProps", "propDeltas", "condMods",
    "drukhari", "book", "source"
  ]),
  gear: Object.freeze([
    "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
    "description", "gearCategory", "qualityEffects",
    "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "eldar", "book", "source", "slug"
  ]),
  tool: Object.freeze([
    "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
    "description", "toolCategory", "qualityEffects",
    "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "book", "source", "slug"
  ]),
  drug: Object.freeze([
    "description", "effect", "afterEffect", "drugCategory", "deliveryMethod",
    "statMods", "afterEffectStatMods", "specialEffects", "afterEffectSpecial",
    "addiction", "duration", "availability", "weight", "hasAfterEffect",
    "afterEffectDice", "afterEffectCharDamage", "poisonVector",
    "poisonTestChar", "poisonTestMod", "poisonEffect", "drukhari", "book", "source"
  ]),
  implant: Object.freeze([
    "effect", "description", "availability", "weight", "category",
    "linkedWeapon", "effects", "bonuses", "book", "source", "slug"
  ]),
  armorMod: Object.freeze([
    "description", "benefit", "requirement", "availability", "weight",
    "modGroup", "category", "special", "drukhari", "activatable",
    "book", "source", "slug", "weaponProps", "effects",
    "body", "head", "leftArm", "leftLeg", "rightArm", "rightLeg",
    "maxAgility", "strengthBonus", "wpBonus", "stacks"
  ]),
  weaponMod: Object.freeze([
    "description", "benefit", "requirement", "availability", "weight",
    "modGroup", "category", "special", "drukhari", "activatable",
    "book", "source", "slug", "weaponProps", "effects",
    "attackBonus", "damage", "damageType", "damageSubtype", "grips",
    "magazineMax", "penetration", "profileLabel", "range", "reload",
    "rof_full", "rof_semi", "rof_single", "sacred", "daemonWeapon",
    "legacyWeapon", "weaponClass", "weaponType", "stacks"
  ]),
  talent: Object.freeze([
    "tier", "aptitudes", "requirement", "benefit", "description", "god",
    "book", "source", "slug", "weaponProps", "testChar", "testMod"
  ]),
  trait: Object.freeze([
    "description", "benefit", "requirement", "source", "book", "slug",
    "hasRating", "hasRating2", "weaponProps"
  ]),
  mutation: Object.freeze([
    "description", "benefit", "roll", "god", "source", "book", "slug",
    "tier", "testChar", "testMod"
  ]),
  disease: Object.freeze([
    "diseaseType", "severity", "god", "contagion", "incubation",
    "symptoms", "vectors", "cure", "description",
    "houserule", "fanmade", "poxFamily", "book", "source"
  ]),
  psychicPower: Object.freeze([
    "prRequired", "testMod", "testChar", "action", "range", "powerType",
    "extraTypes", "requirement", "duration", "targetMode", "maxTargets",
    "sustainable", "sustainCost", "sustainAction", "damage", "damageType",
    "penetration", "effect", "description", "discipline", "subtype",
    "penFormula", "opposed", "weaponProps", "damageSubtype", "shootSubtype",
    "cycle", "charDamageStat", "charDamageFormula",
    "profiles", "variants", "book", "source"
  ]),
  techPower: Object.freeze([
    "miracleType", "rating", "cognitionCost", "energyCost", "sustainCost", "sustainAction",
    "testSkill", "testMod", "action", "range", "damage", "damageType",
    "penetration", "effect", "description", "discipline", "subtype",
    "iron", "extraTypes", "book", "source"
  ]),
  navigatorPower: Object.freeze([
    "description", "requirement", "action", "sustainable",
    "testChar", "testMod", "opposed", "range", "powerKind",
    "damage", "damageType", "penetration", "effect", "book", "source"
  ]),
  component: Object.freeze([
    "kind", "power", "space", "sp", "rarity", "hulls", "aspects",
    "description", "essential", "external", "lcBonus", "pcBonus",
    "modChar", "modValue", "shipProps", "hull", "chars", "weapon", "book", "source"
  ]),
  cargo: Object.freeze([
    "description", "rarity", "sp", "space", "book", "source"
  ]),
  vehicleGear: Object.freeze([
    "description", "availability", "category", "compatible",
    "houserule", "book", "source", "slug", "effects"
  ]),
  vehicleTrait: Object.freeze([
    "description", "benefit", "ratingLabel", "book", "source", "effects"
  ])
});

// Поля определения встроенного щита импланта (runtime-поля status, currentRating, equipped сохраняются).
const IMPLANT_SHIELD_DEF_KEYS = Object.freeze([
  "enabled", "shieldNature", "shieldType", "ratingMin",
  "ratingMax", "overloadThreshold", "isSpecialRating"
]);

// ── Нормализация и глубокое сравнение (чистые утилиты без Foundry globals) ──

export function normSyncName(s) {
  return String(s ?? "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function enHalf(name) {
  const raw = String(name ?? "").trim();
  const slash = raw.indexOf("/");
  const part = slash >= 0 ? raw.slice(0, slash) : raw;
  return normSyncName(part);
}

export function ruHalf(name) {
  const raw = String(name ?? "").trim();
  const slash = raw.indexOf("/");
  if (slash < 0) return "";
  return normSyncName(raw.slice(slash + 1));
}

function halfTokens(s) {
  return normSyncName(s)
    .split(/[^a-zа-я0-9]+/i)
    .filter(w => w.length >= 3)
    .map(w => w.slice(0, 4));
}

function halvesCompatible(a, b) {
  const na = normSyncName(a);
  const nb = normSyncName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = halfTokens(na);
  const tb = halfTokens(nb);
  if (!ta.length || !tb.length) return na === nb;
  const setB = new Set(tb);
  const overlap = ta.filter(t => setB.has(t)).length;
  if (overlap === 0) return false;
  return overlap / Math.max(ta.length, tb.length) >= 0.4;
}

const TRAIT_FX0 = Object.freeze({
  charBonusStat: "",
  charBonusValue: 0,
  charBonuses: [],
  charValueBonuses: [],
  armourAll: 0,
  naturalArmour: 0,
  apAll: 0,
  apHead: 0,
  apBody: 0,
  apArms: 0,
  apLegs: 0,
  fearRating: 0,
  sizeMod: 0,
  initMod: 0,
  speedMod: 0,
  woundsBonus: 0
});

const TRAIT_SYSTEM_RESET = Object.freeze({
  slug: "",
  description: "",
  benefit: "",
  book: "",
  source: "",
  requirement: "",
  hasRating: false,
  rating: 0,
  hasRating2: false,
  rating2: 0,
  weaponProps: []
});

function deepEqual(a, b) {
  if (a === b) return true;
  if ((a === undefined || a === null) && (b === undefined || b === null)) return true;
  if (typeof a === "object" || typeof b === "object") {
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  }
  return false;
}

function cloneVal(v) {
  if (v === null || typeof v !== "object") return v;
  return JSON.parse(JSON.stringify(v));
}

function getFlagSafe(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

function splitTopLevel(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Разбор строки charBonus элитки (совпадает с eliteCharParts в elite-become.mjs). */
function parseEliteCharParts(charBonus) {
  const parts = [];
  const norm = String(charBonus || "").replace(/\s*,?\s*а\s+также\s+/gi, ", ");
  for (const raw of norm.split(",")) {
    const m = raw.trim().match(/^([+−–-])\s?(\d+(?:d\d+)?)\s*(?:к\s+)?(.+)$/);
    if (!m) continue;
    const sign = m[1] === "+" ? 1 : -1;
    const amount = m[2];
    const what = m[3].split(/\.\s/)[0].trim();
    if (/^Cor$/i.test(what)) parts.push({ kind: "cor", sign, amount });
    else if (/^(Ins|Insanity|Безумие|Безумия)$/i.test(what)) parts.push({ kind: "ins", sign, amount });
    else if (/^Ран/i.test(what)) parts.push({ kind: "wounds", sign, amount: Number(amount) || 0 });
    else if (/характеристик/i.test(what)) {
      parts.push({ kind: "char", sign, amount: Number(amount) || 0, stats: Object.keys(CHARACTERISTICS).filter(k => k !== "inf") });
    } else {
      const stats = what.split(/\s+или\s+|\s*\/\s*/).map(w => CHAR_MAP[w.trim()]).filter(Boolean);
      if (stats.length) parts.push({ kind: "char", sign, amount: Number(amount) || 0, stats });
    }
  }
  return parts;
}

/** Привести сырую запись щита (SHIELD_COMPENDIUM / ELDAR_SHIELDS) к формату Item. */
function normalizeShieldEntry(s, isEldar = false) {
  if (s?.type === "forcefield" && s?.system) return s;
  const sys = {
    shieldNature: s.shieldNature,
    shieldType: s.shieldType,
    ratingMin: s.ratingMin,
    ratingMax: s.ratingMax,
    overloadThreshold: s.overloadThreshold,
    isSpecialRating: s.isSpecialRating,
    availability: s.availability,
    weight: s.weight,
    description: s.description,
    ...(s.drukhari !== undefined ? { drukhari: s.drukhari } : {}),
    ...(s.book !== undefined ? { book: s.book } : (isEldar ? { book: "aeldari" } : {})),
    ...(s.source !== undefined ? { source: s.source } : {}),
    ...(s.slug ? { slug: s.slug } : {})
  };
  const slug = sys.slug || inferMechSlug({ name: s.name, type: "forcefield", system: sys });
  if (slug) sys.slug = slug;
  return { name: s.name, type: "forcefield", img: s.img, system: sys };
}

function withResolvedSlug(entry, fallbackType) {
  const type = entry?.type || fallbackType || "";
  const sys = entry?.system ? { ...entry.system } : {};
  if (!sys.slug && type) {
    const slug = inferMechSlug({ ...entry, type, system: sys });
    if (slug) sys.slug = slug;
  }
  if (type === "talent" && !(sys.aptitudes || []).filter(Boolean).length) {
    sys.aptitudes = ["general"];
  }
  return { ...entry, type, system: sys };
}

// ── Построение канонического каталога (чистая функция) ──────────────────────

function addToBucket(map, key, val) {
  if (!key) return;
  let arr = map.get(key);
  if (!arr) { arr = []; map.set(key, arr); }
  arr.push(val);
}

/**
 * Собрать быстрый индекс канонических записей из всех библиотек системы.
 * @param {object} sources — словарь массивов библиотек (см. loadCanonicalCatalog)
 */
export function buildCanonicalCatalog(sources = {}) {
  const byType = new Map();       // type → { exact: Map, en: Map, ru: Map, list: [] }
  const elitesByName = new Map(); // normName → entry
  const eliteTraitsByElite = new Map();   // normEliteName → [traitItem, ...]
  const eliteTalentsByElite = new Map();  // normEliteName → [talentItem, ...]
  const obsoleteEliteTraitsByElite = new Map(); // normEliteName → Set(normTraitName)

  const bucketOf = (type) => {
    let b = byType.get(type);
    if (!b) {
      b = { exact: new Map(), en: new Map(), ru: new Map(), list: [] };
      byType.set(type, b);
    }
    return b;
  };

  const registerItems = (items, fallbackType, { isVehicleWeapon = false } = {}) => {
    for (const raw of (items || [])) {
      if (!raw?.name) continue;
      const item = withResolvedSlug(raw, fallbackType);
      if (isVehicleWeapon && item.type === "weapon") {
        item.system = { ...item.system, vehicleMount: true };
      }
      const b = bucketOf(item.type);
      b.list.push(item);
      const nk = normSyncName(item.name);
      addToBucket(b.exact, nk, item);
      const ek = enHalf(item.name);
      if (ek && ek !== nk) addToBucket(b.en, ek, item);
      else if (ek) addToBucket(b.en, ek, item);
      const rk = ruHalf(item.name);
      if (rk) addToBucket(b.ru, rk, item);
    }
  };

  registerItems(sources.weapons, "weapon");
  registerItems(sources.vehicleWeapons, "weapon", { isVehicleWeapon: true });
  registerItems(sources.armor, "armor");
  registerItems((sources.shields || []).map(s => normalizeShieldEntry(s, false)), "forcefield");
  registerItems((sources.eldarShields || []).map(s => normalizeShieldEntry(s, true)), "forcefield");
  registerItems(sources.ammo, "ammo");
  registerItems(sources.gear, "gear");
  registerItems(sources.tools, "tool");
  registerItems(sources.drugs, "drug");
  registerItems(sources.implants, "implant");
  registerItems(sources.armorMods, "armorMod");
  registerItems(sources.weaponMods, "weaponMod");
  registerItems(sources.talents, "talent");
  registerItems(sources.traits, "trait");
  registerItems(sources.mutations, "mutation");
  registerItems(sources.diseases, "disease");
  registerItems(sources.psychicPowers, "psychicPower");
  registerItems(sources.techPowers, "techPower");
  registerItems(sources.navigatorPowers, "navigatorPower");
  registerItems(sources.shipComponents, "component");
  registerItems(sources.shipEquipment, "cargo");
  registerItems(sources.vehicleEquipment, "vehicleGear");
  registerItems(sources.vehicleTraits, "vehicleTrait");

  for (const arch of (sources.elites || [])) {
    if (!arch?.name) continue;
    elitesByName.set(normSyncName(arch.name), arch);
  }
  for (const tr of (sources.eliteTraits || [])) {
    const src = String(tr?.system?.source || "");
    const m = src.match(/^Элитный\s+архетип\s*:\s*(.+)$/i);
    const ename = m ? m[1].trim() : String(tr?.folder || "").trim();
    if (ename) addToBucket(eliteTraitsByElite, normSyncName(ename), withResolvedSlug(tr, "trait"));
  }
  for (const tl of (sources.eliteTalents || [])) {
    const spec = String(tl?.system?.specialization || "");
    const m = spec.match(/^Элитный\s+архетип\s*:\s*(.+)$/i);
    const ename = m ? m[1].trim() : String(tl?.folder || "").trim();
    if (ename) addToBucket(eliteTalentsByElite, normSyncName(ename), withResolvedSlug(tl, "talent"));
  }

  for (const grp of (sources.obsoleteElites || [])) {
    if (!grp?.folder || !Array.isArray(grp.traits)) continue;
    const key = normSyncName(grp.folder);
    let set = obsoleteEliteTraitsByElite.get(key);
    if (!set) { set = new Set(); obsoleteEliteTraitsByElite.set(key, set); }
    for (const tn of grp.traits) set.add(normSyncName(tn));
  }

  const vehicles = { exact: new Map(), en: new Map(), ru: new Map(), cls: new Map(), list: [] };
  for (const v of (sources.vehicles || [])) {
    if (!v?.name) continue;
    vehicles.list.push(v);
    const nk = normSyncName(v.name);
    addToBucket(vehicles.exact, nk, v);
    const ek = enHalf(v.name);
    if (ek) addToBucket(vehicles.en, ek, v);
    const rk = ruHalf(v.name);
    if (rk) addToBucket(vehicles.ru, rk, v);
    const ck = normSyncName(v.system?.vehicleClass || "");
    if (ck) addToBucket(vehicles.cls, ck, v);
  }

  return {
    byType,
    vehicles,
    elitesByName,
    eliteTraitsByElite,
    eliteTalentsByElite,
    obsoleteEliteTraitsByElite
  };
}

// ── Сопоставление предмета актёра с канонической записью ────────────────────

function pickBestCandidate(item, candidates, { actorType = "" } = {}) {
  if (!candidates?.length) return null;
  if (candidates.length === 1) return candidates[0];

  const sys = item.system || {};
  const isVeh = actorType === "vehicle" || Boolean(sys.vehicleMount);

  // 1. Для оружия разводим бортовое (vehicleMount) и личное.
  let pool = candidates;
  if (item.type === "weapon") {
    const vehMatch = pool.filter(c => Boolean(c.system?.vehicleMount) === isVeh);
    if (vehMatch.length) pool = vehMatch;
    if (pool.length === 1) return pool[0];
  }
  // 1б. Для имплантов и кибернетики разводим одноимённые записи по категории (напр. cybernetic vs bioimplant).
  if (item.type === "implant" || item.type === "cybernetic") {
    const itemCat = String(sys.category || "").trim().toLowerCase();
    if (itemCat) {
      const byCat = pool.filter(c => String(c.system?.category || "").trim().toLowerCase() === itemCat);
      if (byCat.length === 1) return byCat[0];
      if (byCat.length) pool = byCat;
    }
  }

  // 2. Совпадение по eliteGrant / specialization «Элитный архетип: …» / source.
  const eliteGrant = String(getFlagSafe(item, "eliteGrant") || "").trim();
  const itemSrc = normSyncName(sys.source || "");
  const itemSpec = normSyncName(sys.specialization || "");
  if (eliteGrant) {
    const wantSrc = normSyncName(`Элитный архетип: ${eliteGrant}`);
    const byElite = pool.filter(c =>
      normSyncName(c.system?.source || "") === wantSrc
      || normSyncName(c.system?.specialization || "") === wantSrc
      || normSyncName(c.folder || "") === normSyncName(eliteGrant)
    );
    if (byElite.length === 1) return byElite[0];
    if (byElite.length) pool = byElite;
  }
  if (itemSrc) {
    const bySrc = pool.filter(c => normSyncName(c.system?.source || "") === itemSrc);
    if (bySrc.length === 1) return bySrc[0];
    if (bySrc.length) pool = bySrc;
  }
  if (itemSpec && itemSpec.startsWith("элитный архетип:")) {
    const bySpec = pool.filter(c => normSyncName(c.system?.specialization || "") === itemSpec);
    if (bySpec.length === 1) return bySpec[0];
    if (bySpec.length) pool = bySpec;
  }

  // 3. Совпадение по Богу (Дары Богов, мутации, таланты).
  const itemGod = normSyncName(sys.god || "");
  if (itemGod) {
    const byGod = pool.filter(c => normSyncName(c.system?.god || "") === itemGod);
    if (byGod.length === 1) return byGod[0];
    if (byGod.length) pool = byGod;
  }

  // 4. Совпадение по книге (если уже проставлена).
  const itemBook = String(sys.book || "").trim();
  if (itemBook) {
    const byBook = pool.filter(c => (c.system?.book || "") === itemBook);
    if (byBook.length === 1) return byBook[0];
  }

  // 5. Для базовых черт/талантов без элитного источника предпочитаем НЕ-элитную запись.
  if (!eliteGrant && !itemSrc.startsWith("элитный архетип:") && !itemSpec.startsWith("элитный архетип:")) {
    const nonElite = pool.filter(c =>
      !normSyncName(c.system?.source || "").startsWith("элитный архетип:")
      && !normSyncName(c.system?.specialization || "").startsWith("элитный архетип:")
    );
    if (nonElite.length === 1) return nonElite[0];
  }

  // Неоднозначно — не угадываем вслепую.
  return null;
}

/** Найти каноническую запись в каталоге для встроенного предмета актёра. */
export function resolveCanonicalItem(item, catalog, { actorType = "" } = {}) {
  if (!item?.name || !catalog?.byType) return null;
  const rawType = item.type === "cybernetic" ? "implant" : item.type;
  const bucket = catalog.byType.get(rawType);
  if (!bucket) return null;

  const nk = normSyncName(item.name);
  // Защита старой корбучной кибернетики «Voidskin / Пустотная Кожа» от перезаписи друкхарским биоимплантом.
  if (
    rawType === "implant"
    && nk === normSyncName("Voidskin / Пустотная Кожа")
    && String(item.system?.category || "").trim().toLowerCase() === "cybernetic"
  ) {
    const cyb = pickBestCandidate(item, bucket.exact.get(normSyncName("Voidskin / Пустотная Кожа (Кибернетика)")), { actorType });
    if (cyb) return { canonical: cyb, renamed: true };
    const sameCat = (bucket.exact.get(nk) || []).filter(c => String(c.system?.category || "").trim().toLowerCase() === "cybernetic");
    const fallback = pickBestCandidate(item, sameCat, { actorType });
    return fallback ? { canonical: fallback, renamed: false } : null;
  }

  const renameTarget = ITEM_RENAMES[rawType]?.[nk];
  if (renameTarget) {
    const hit = pickBestCandidate(item, bucket.exact.get(normSyncName(renameTarget)), { actorType });
    if (hit) return { canonical: hit, renamed: true };
  }

  // Точное нормализованное совпадение имени.
  const exact = pickBestCandidate(item, bucket.exact.get(nk), { actorType });
  if (exact) return { canonical: exact, renamed: false };

  // Фоллбэк по английской или русской половине (если пара однозначна).
  // Если имя предмета содержит « / » (двуязычное или кастомное «База / Именное»),
  // допускаем совпадение ТОЛЬКО с каноническими записями, которые тоже содержат « / »
  // и не расходятся по второй половине (так «Болтер / Именной болтер капитана» не
  // перезапишется стоковым «Болтер»).
  const itemHasSlash = String(item.name).includes(" / ");
  const ek = enHalf(item.name);
  const rk = ruHalf(item.name);
  if (ek) {
    let pool = bucket.en.get(ek);
    if (itemHasSlash && pool?.length) {
      pool = pool.filter(c => String(c.name || "").includes(" / ") && halvesCompatible(rk, ruHalf(c.name)));
    }
    const byEn = pickBestCandidate(item, pool, { actorType });
    if (byEn) return { canonical: byEn, renamed: false };
  }
  if (rk) {
    let pool = bucket.ru.get(rk);
    if (itemHasSlash && pool?.length) {
      pool = pool.filter(c => String(c.name || "").includes(" / ") && halvesCompatible(ek, enHalf(c.name)));
    }
    const byRu = pickBestCandidate(item, pool, { actorType });
    if (byRu) return { canonical: byRu, renamed: false };
  }

  return null;
}

// ── Признак параметрической черты (rating / effects заданы экземпляром) ─────

const PARAMETRIC_TRAIT_RE = /^(?:Unnatural\s+|Сверхъест|Fear\b|Страх\b|Daemonic\b|Демонич|Natural\s+Armou?r\b|Естеств\.\s*Брон|Size\b|Размер\b|Regeneration\b|Регенерац|Brutal\s+Charge\b|Жестокий\s+Натиск|Flyer\b|Пол[её]т\b|Hoverer\b|Парение\b|Auto-?Stabilised|Machine\b|Машина\b|Psyker\b|Псайкер\b|Touched\s+by\s+the\s+Fates?)/i;

function isParametricTrait(item) {
  if (item?.type !== "trait") return false;
  if (PARAMETRIC_TRAIT_RE.test(String(item.name || ""))) return true;
  if (item.system?.hasRating && Number(item.system?.rating) > 0) return true;
  return false;
}

function canonicalEffectsFor(typeKey, rawEffects) {
  const defFx = SYSTEM_DEFAULTS.Item?.[typeKey]?.effects;
  if (!defFx || typeof defFx !== "object") {
    return rawEffects && typeof rawEffects === "object" ? cloneVal(rawEffects) : null;
  }
  const base = cloneVal(defFx);
  if (rawEffects && typeof rawEffects === "object") {
    for (const [ek, ev] of Object.entries(rawEffects)) {
      if (ev === undefined) continue;
      if (
        ev && typeof ev === "object" && !Array.isArray(ev) &&
        base[ek] && typeof base[ek] === "object" && !Array.isArray(base[ek])
      ) {
        base[ek] = { ...base[ek], ...cloneVal(ev) };
      } else {
        base[ek] = cloneVal(ev);
      }
    }
  }
  return base;
}

function diffItemPatch(item, canonical, { renameName = false } = {}) {
  const cur = item.system || {};
  const want = canonical.system || {};
  const typeKey = item.type === "cybernetic" ? "implant" : item.type;
  const keys = ACTOR_SYNC_KEYS[typeKey];
  if (!keys) return null;

  const upd = { _id: item.id ?? item._id };
  let renamed = false;

  if (renameName && canonical.name && canonical.name !== item.name) {
    upd.name = canonical.name;
    renamed = true;
  }

  for (const k of keys) {
    if (k === "effects") {
      if (isParametricTrait(item)) continue;
      const wantFull = canonicalEffectsFor(typeKey, want.effects);
      const curFull  = canonicalEffectsFor(typeKey, cur.effects);
      const hasStaleExtra = Boolean(
        wantFull && cur.effects && typeof cur.effects === "object" &&
        Object.keys(cur.effects).some(ek => !(ek in wantFull))
      );
      if (wantFull && (!deepEqual(curFull, wantFull) || hasStaleExtra)) {
        upd["system.effects"] = wantFull;
      }
      continue;
    }
    if (want[k] === undefined) continue;
    // Пустой ratingLabel в библиотеке vehicleTrait не должен затирать рейтинговую метку экземпляра (напр. "½" / "E").
    if (typeKey === "vehicleTrait" && k === "ratingLabel" && !String(want[k] || "").trim()) continue;
    if (!deepEqual(cur[k], want[k])) {
      upd[`system.${k}`] = cloneVal(want[k]);
    }
  }

  // Импланты: синхронизируем только поля определения встроенного щита,
  // сохраняя runtime-состояние экземпляра (status, currentRating, equipped).
  if (typeKey === "implant" && want.shield && typeof want.shield === "object") {
    for (const sk of IMPLANT_SHIELD_DEF_KEYS) {
      if (want.shield[sk] === undefined) continue;
      if (!deepEqual(cur.shield?.[sk], want.shield[sk])) {
        upd[`system.shield.${sk}`] = cloneVal(want.shield[sk]);
      }
    }
  }

  // Оружие: если магазин уменьшился — мягко клампим magazineCur до нового magazineMax.
  if (typeKey === "weapon" && want.magazineMax > 0) {
    const curMag = Number(cur.magazineCur);
    if (Number.isFinite(curMag) && curMag > want.magazineMax) {
      upd["system.magazineCur"] = want.magazineMax;
    }
  }

  // Броня: обновляем ablative.max, не затирая уже потраченные ablative.value.
  if (typeKey === "armor" && want.ablative !== undefined) {
    const wantMax = Number(want.ablative?.max) || 0;
    const curMax = Number(cur.ablative?.max) || 0;
    const curVal = Number(cur.ablative?.value) || 0;
    if (curMax !== wantMax) {
      upd["system.ablative.max"] = wantMax;
      if (curMax === 0 && curVal === 0 && wantMax > 0) {
        upd["system.ablative.value"] = Number(want.ablative?.value ?? wantMax) || wantMax;
      } else if (curVal > wantMax) {
        upd["system.ablative.value"] = wantMax;
      }
    }
  }

  // Таланты: specialization синхронизируем ТОЛЬКО если она пустая или элитная
  // (никогда не затираем выбор игрока вроде «Болтеры» или «Орки»).
  if (typeKey === "talent" && want.specialization !== undefined) {
    const curSpec = String(cur.specialization || "").trim();
    const wantSpec = String(want.specialization || "").trim();
    const canSyncSpec = !curSpec || /^Элитный\s+архетип\s*:/i.test(curSpec);
    if (canSyncSpec && curSpec !== wantSpec) {
      upd["system.specialization"] = wantSpec;
    }
  }

  // Эффекты (system.effects): для типов, у которых effects не входит в ACTOR_SYNC_KEYS
  // (пропускаем на параметрических чертах — Unnatural/Fear/Daemonic/Natural Armour).
  if (!("system.effects" in upd) && !keys.includes("effects") && want.effects && typeof want.effects === "object" && !isParametricTrait(item)) {
    const differs = Object.entries(want.effects).some(([ek, ev]) => !deepEqual(cur.effects?.[ek], ev));
    if (differs) {
      upd["system.effects"] = { ...(cur.effects ? cloneVal(cur.effects) : {}), ...cloneVal(want.effects) };
    }
  }

  // Иконка: обновляем только системные/дефолтные иконки (кастомные картинки игрока не трогаем).
  if (isManagedImg(item.img)) {
    const wantImg = canonical.img || itemIconFor(typeKey, want);
    if (wantImg && wantImg !== item.img) {
      upd.img = wantImg;
    }
  }

  return Object.keys(upd).length > 1 ? { upd, renamed } : null;
}

// ── Синхронизация Элитных Архетипов персонажа ───────────────────────────────

function computeUpdatedMarkerBonuses(charParts, prevBonuses = []) {
  const usedPrev = new Set();
  const charOnly = charParts.filter(p => p.kind === "char");
  // Сначала бронируем совпадения для фиксированных (однозначных) бонусов,
  // чтобы выбор «X или Y» / «любой характеристики» не перехватил чужой слот.
  for (const p of charOnly) {
    if (p.stats.length !== 1) continue;
    for (let i = 0; i < prevBonuses.length; i++) {
      if (usedPrev.has(i)) continue;
      if (prevBonuses[i]?.stat === p.stats[0]) { usedPrev.add(i); break; }
    }
  }
  const out = [];
  for (const p of charOnly) {
    const val = p.sign * p.amount;
    if (p.stats.length === 1) {
      out.push({ stat: p.stats[0], value: val });
      continue;
    }
    // Выбор «X или Y» / «любой характеристики»: сохраняем ранее выбранную игроком характеристику!
    let picked = null;
    for (let i = 0; i < prevBonuses.length; i++) {
      if (usedPrev.has(i)) continue;
      if (p.stats.includes(prevBonuses[i]?.stat)) {
        picked = prevBonuses[i].stat;
        usedPrev.add(i);
        break;
      }
    }
    out.push({ stat: picked || p.stats[0], value: val });
  }
  return out;
}

function matchEliteTraitToCanonical(item, wantTraits) {
  const nk = normSyncName(item.name);
  const ek = enHalf(item.name);
  const rk = ruHalf(item.name);
  return wantTraits.find(t => normSyncName(t.name) === nk)
    || (ek ? wantTraits.find(t => enHalf(t.name) === ek) : null)
    || (rk ? wantTraits.find(t => ruHalf(t.name) === rk) : null)
    || null;
}

function isFixedFreeTraitName(item, freeTokens) {
  const nk = normSyncName(item.name);
  const ek = enHalf(item.name);
  for (const tok of freeTokens) {
    const base = tok.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const bn = normSyncName(base);
    if (bn && (nk.startsWith(bn) || ek === bn || ek.startsWith(bn))) return true;
  }
  return false;
}

// ── Сопоставление актёра Техники с канонической записью библиотеки ──────────

const VEHICLE_ACTOR_META_KEYS = Object.freeze([
  "book", "source", "houserule", "faction", "subfaction", "dimensions",
  "lore", "factionRules", "specialRules", "availableEquipment"
]);
const VEHICLE_DAEMON_SHELL_STATIC_KEYS = Object.freeze([
  "enabled", "god", "allowedDaemons", "modifiers", "resourceLabel", "resourceMax"
]);

function resolveCanonicalVehicle(actor, catalog) {
  const vb = catalog?.vehicles;
  if (!actor || !vb?.list?.length) return null;
  const pickUnique = (arr) => (Array.isArray(arr) && arr.length === 1 ? arr[0] : null);
  const nk = normSyncName(actor.name || "");
  if (nk) {
    const hit = pickUnique(vb.exact.get(nk));
    if (hit) return hit;
  }
  const ek = enHalf(actor.name || "");
  if (ek) {
    const hit = pickUnique(vb.en.get(ek));
    if (hit) return hit;
  }
  const rk = ruHalf(actor.name || "");
  if (rk) {
    const hit = pickUnique(vb.ru.get(rk));
    if (hit) return hit;
  }
  const ck = normSyncName(actor.system?.vehicleClass || "");
  if (ck) {
    const hit = pickUnique(vb.cls.get(ck));
    if (hit) return hit;
  }
  return null;
}

function mergeToggleableEntries(curList, wantList) {
  const curArr = Array.isArray(curList) ? curList : [];
  const activeById = new Map();
  const activeByName = new Map();
  for (const co of curArr) {
    if (!co || typeof co !== "object") continue;
    if (co.id) activeById.set(String(co.id), Boolean(co.active));
    if (co.name) activeByName.set(normSyncName(co.name), Boolean(co.active));
  }
  return wantList.map(wo => {
    const cloned = cloneVal(wo);
    if (wo?.id && activeById.has(String(wo.id))) {
      cloned.active = activeById.get(String(wo.id));
    } else if (wo?.name && activeByName.has(normSyncName(wo.name))) {
      cloned.active = activeByName.get(normSyncName(wo.name));
    } else {
      cloned.active = Boolean(wo?.active);
    }
    return cloned;
  });
}

/**
 * Спланировать все обновления одного актёра (чистая функция, без записей в БД).
 * Возвращает { actorPatch, itemUpdates, itemCreates, itemDeletes, stats }.
 */
export function planActorSync(actor, catalog, { syncItems = true, syncElites = true } = {}) {
  const stats = {
    itemsUpdated: 0,
    itemsRenamed: 0,
    vehiclesSynced: 0,
    elitesSynced: 0,
    eliteTraitsAdded: 0,
    eliteTraitsUpdated: 0,
    eliteTraitsRemoved: 0,
    markerUpdated: 0,
    woundsDelta: 0,
    skippedLocked: 0
  };
  const empty = { actorPatch: {}, itemUpdates: [], itemCreates: [], itemDeletes: [], stats };
  if (!actor || !catalog) return empty;
  if (getFlagSafe(actor, "lockSync") === true) {
    stats.skippedLocked++;
    return empty;
  }

  const actorPatch = {};
  const updatesById = new Map(); // itemId → patchObj
  const itemCreates = [];
  const deleteIds = new Set();
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? [])];
  const actorType = actor.type || "character";

  const mergeItemUpdate = (patch) => {
    if (!patch?._id) return;
    const prev = updatesById.get(patch._id) || { _id: patch._id };
    Object.assign(prev, patch);
    updatesById.set(patch._id, prev);
  };

  const handledEliteTraitIds = new Set();

  // ── 0. Очистка фантомных склонностей (leadership / inf — не существуют в книге) ─
  if (actorType === "character" && Array.isArray(actor.system?.aptitudes) && actor.system.aptitudes.length) {
    const PHANTOM_APT = /^(?:leadership|лидерство|inf|влияние(?:\s*\(inf\))?|influence)$/i;
    const cleaned = actor.system.aptitudes.filter(a => !PHANTOM_APT.test(String(a || "").trim()));
    if (cleaned.length !== actor.system.aptitudes.length) {
      actorPatch["system.aptitudes"] = cleaned;
    }
  }

  // ── 0b. Неразрушающая синхронизация метаданных Actor.vehicle из библиотеки ──
  // Сохраняет structure.value, damageStates, stations, fireRounds, notes,
  // пользовательские флаги active у options/variants и daemonShell.resourceValue.
  if (actorType === "vehicle" && catalog.vehicles) {
    const canonVeh = resolveCanonicalVehicle(actor, catalog);
    if (canonVeh?.system) {
      const curSys = actor.system || {};
      const wantSys = canonVeh.system;
      let vehChanged = false;
      for (const k of VEHICLE_ACTOR_META_KEYS) {
        if (wantSys[k] === undefined) continue;
        if (!deepEqual(curSys[k], wantSys[k])) {
          actorPatch[`system.${k}`] = cloneVal(wantSys[k]);
          vehChanged = true;
        }
      }
      if (Array.isArray(wantSys.options)) {
        const mergedOpts = mergeToggleableEntries(curSys.options, wantSys.options);
        if (!deepEqual(Array.isArray(curSys.options) ? curSys.options : [], mergedOpts)) {
          actorPatch["system.options"] = mergedOpts;
          vehChanged = true;
        }
      }
      if (Array.isArray(wantSys.variants)) {
        const mergedVars = mergeToggleableEntries(curSys.variants, wantSys.variants);
        if (!deepEqual(Array.isArray(curSys.variants) ? curSys.variants : [], mergedVars)) {
          actorPatch["system.variants"] = mergedVars;
          vehChanged = true;
        }
      }
      if (wantSys.daemonShell && typeof wantSys.daemonShell === "object") {
        const curDS = curSys.daemonShell || {};
        const wantDS = wantSys.daemonShell;
        for (const dk of VEHICLE_DAEMON_SHELL_STATIC_KEYS) {
          if (wantDS[dk] === undefined) continue;
          if (!deepEqual(curDS[dk], wantDS[dk])) {
            actorPatch[`system.daemonShell.${dk}`] = cloneVal(wantDS[dk]);
            vehChanged = true;
          }
        }
      }
      if (vehChanged) stats.vehiclesSynced = 1;
    }
  }

  // ── 1. Синхронизация Элитных Архетипов (только character) ──────────────────
  if (syncElites && actorType === "character") {
    const rawEntries = actorEliteEntries(actor);
    if (rawEntries.length) {
      let eliteListChanged = false;
      const nextEntries = rawEntries.map(e => {
        const renamed = ELITE_RENAMES[normSyncName(e.name)];
        if (renamed && renamed !== e.name) {
          eliteListChanged = true;
          return { ...e, name: renamed, _prevName: e.name };
        }
        return { ...e, _prevName: e.name };
      });

      if (eliteListChanged) {
        const cleanList = nextEntries.map(({ name, xp, order }) => ({ name, xp, order }));
        actorPatch["system.eliteArchetypes"] = cleanList;
        actorPatch["system.eliteArchetype"] = formatEliteSummary(cleanList);
      }

      let totalWoundsDelta = 0;

      for (const eEntry of nextEntries) {
        const arch = catalog.elitesByName.get(normSyncName(eEntry.name));
        if (!arch) continue;

        const prevName = eEntry._prevName;
        const newName = arch.name;
        const nameVariants = new Set([normSyncName(prevName), normSyncName(newName)]);
        let thisEliteTouched = prevName !== newName;

        // Переименовать флаг eliteGrant на всех предметах переименованного архетипа.
        if (prevName !== newName) {
          for (const it of items) {
            const g = getFlagSafe(it, "eliteGrant");
            if (g && normSyncName(g) === normSyncName(prevName)) {
              mergeItemUpdate({ _id: it.id ?? it._id, [`flags.${NS}.eliteGrant`]: newName });
            }
          }
        }

        // 1a. Маркер-трейт «Элитный архетип: <name>» (бонусы хар-к, фиксированные Раны, описание, герб).
        const marker = items.find(it => {
          if (it.type !== "trait") return false;
          if (getFlagSafe(it, "lockSync") === true) return false;
          const mk = getFlagSafe(it, "eliteMarker");
          const gr = getFlagSafe(it, "eliteGrant");
          if (mk && gr && nameVariants.has(normSyncName(gr))) return true;
          const nm = normSyncName(it.name);
          return nm === normSyncName(`Элитный архетип: ${prevName}`)
            || nm === normSyncName(`Элитный архетип: ${newName}`);
        });

        if (marker) {
          handledEliteTraitIds.add(marker.id ?? marker._id);
          const charParts = parseEliteCharParts(arch.charBonus);
          const wantBonuses = computeUpdatedMarkerBonuses(charParts, marker.system?.effects?.charValueBonuses || []);
          const wantBenefit = [
            arch.charBonus && `Характеристики: ${arch.charBonus}`,
            arch.gear && `Снаряжение: ${arch.gear}`,
            arch.note
          ].filter(Boolean).join(". ");
          const wantImg = eliteEmblemPath(arch);
          const wantMarkerName = `Элитный архетип: ${newName}`;

          const mkUpd = { _id: marker.id ?? marker._id };
          if (marker.name !== wantMarkerName) mkUpd.name = wantMarkerName;
          if (wantImg && marker.img !== wantImg && isManagedImg(marker.img)) mkUpd.img = wantImg;
          if ((marker.system?.benefit ?? "") !== wantBenefit) mkUpd["system.benefit"] = wantBenefit;
          if (!deepEqual(marker.system?.effects?.charValueBonuses ?? [], wantBonuses)) {
            mkUpd["system.effects.charValueBonuses"] = wantBonuses;
          }

          // Дельта фиксированных Ран (только если ранее маркер записывал eliteMarker).
          const oldMkFlag = getFlagSafe(marker, "eliteMarker");
          if (oldMkFlag && typeof oldMkFlag === "object") {
            const wantWounds = charParts
              .filter(p => p.kind === "wounds")
              .reduce((acc, p) => acc + p.sign * p.amount, 0);
            const oldWounds = Number(oldMkFlag.wounds) || 0;
            if (wantWounds !== oldWounds) {
              totalWoundsDelta += (wantWounds - oldWounds);
              mkUpd[`flags.${NS}.eliteMarker`] = { ...oldMkFlag, wounds: wantWounds };
            }
          }

          if (Object.keys(mkUpd).length > 1) {
            mergeItemUpdate(mkUpd);
            stats.markerUpdated++;
            thisEliteTouched = true;
          }
        }

        // 1b. Особые трейты элитного архетипа (entry.traits).
        const wantTraits = catalog.eliteTraitsByElite.get(normSyncName(newName)) || [];
        const obsoleteSet = catalog.obsoleteEliteTraitsByElite.get(normSyncName(newName)) || new Set();
        const freeTokens = splitTopLevel(arch.freeTraits || "");

        const actorEliteTraits = items.filter(it => {
          if (it.type !== "trait") return false;
          if (handledEliteTraitIds.has(it.id ?? it._id)) return false;
          if (getFlagSafe(it, "lockSync") === true) return false;
          const gr = normSyncName(getFlagSafe(it, "eliteGrant") || "");
          const src = normSyncName(it.system?.source || "");
          const isOwnedByElite = (gr && nameVariants.has(gr))
            || src === normSyncName(`Элитный архетип: ${prevName}`)
            || src === normSyncName(`Элитный архетип: ${newName}`);
          return isOwnedByElite;
        });

        const matchedCanonical = new Set();
        const unmatchedOwnedSpecial = [];

        for (const it of actorEliteTraits) {
          const hit = matchEliteTraitToCanonical(it, wantTraits);
          if (hit && !matchedCanonical.has(hit)) {
            matchedCanonical.add(hit);
            handledEliteTraitIds.add(it.id ?? it._id);
            const res = diffItemPatch(it, hit, { renameName: true });
            if (res) {
              mergeItemUpdate(res.upd);
              stats.eliteTraitsUpdated++;
              thisEliteTouched = true;
            }
            continue;
          }

          // Проверяем: это собственный (устаревший) спец-трейт архетипа или стартовый freeTrait?
          const src = normSyncName(it.system?.source || "");
          const isSpecialSource = src === normSyncName(`Элитный архетип: ${prevName}`)
            || src === normSyncName(`Элитный архетип: ${newName}`);
          const isExplicitObsolete = obsoleteSet.has(normSyncName(it.name));
          if ((isSpecialSource || isExplicitObsolete) && !isFixedFreeTraitName(it, freeTokens)) {
            unmatchedOwnedSpecial.push(it);
          }
        }

        // Недостающие особые трейты архетипа (проверяем также, нет ли их без флага eliteGrant).
        const missingTraits = [];
        for (const wt of wantTraits) {
          if (matchedCanonical.has(wt)) continue;
          const loose = items.find(it =>
            it.type === "trait"
            && !handledEliteTraitIds.has(it.id ?? it._id)
            && !deleteIds.has(it.id ?? it._id)
            && (normSyncName(it.name) === normSyncName(wt.name) || (enHalf(it.name) && enHalf(it.name) === enHalf(wt.name)))
          );
          if (loose) {
            if (getFlagSafe(loose, "lockSync") !== true) {
              handledEliteTraitIds.add(loose.id ?? loose._id);
              const res = diffItemPatch(loose, wt, { renameName: true });
              if (res) {
                mergeItemUpdate(res.upd);
                stats.eliteTraitsUpdated++;
                thisEliteTouched = true;
              }
            }
            continue;
          }
          missingTraits.push(wt);
        }

        // Атомарная замена 1-в-1 (устаревший спец-трейт → новый), чтобы избежать лишних delete+create.
        // Явно обнуляем все механические поля (effects/FX0, hasRating/rating, weaponProps),
        // чтобы глубокий merge Foundry не оставлял «призрачных» ключей старой черты.
        while (unmatchedOwnedSpecial.length && missingTraits.length) {
          const oldIt = unmatchedOwnedSpecial.shift();
          const newTr = missingTraits.shift();
          const oldId = oldIt.id ?? oldIt._id;
          handledEliteTraitIds.add(oldId);
          const newSys = cloneVal(newTr.system || {});
          const resetSystem = {
            ...cloneVal(TRAIT_SYSTEM_RESET),
            ...newSys,
            effects: {
              ...cloneVal(TRAIT_FX0),
              ...(newSys.effects && typeof newSys.effects === "object" ? newSys.effects : {})
            }
          };
          mergeItemUpdate({
            _id: oldId,
            name: newTr.name,
            img: newTr.img || eliteEmblemPath(arch),
            system: resetSystem,
            [`flags.${NS}.eliteGrant`]: newName
          });
          stats.eliteTraitsUpdated++;
          thisEliteTouched = true;
        }

        // Оставшиеся устаревшие спец-трейты снимаем, а новые — добавляем.
        for (const oldIt of unmatchedOwnedSpecial) {
          const id = oldIt.id ?? oldIt._id;
          handledEliteTraitIds.add(id);
          deleteIds.add(id);
          stats.eliteTraitsRemoved++;
          thisEliteTouched = true;
        }
        for (const newTr of missingTraits) {
          itemCreates.push({
            name: newTr.name,
            type: "trait",
            img: newTr.img || eliteEmblemPath(arch),
            system: cloneVal(newTr.system),
            flags: { [NS]: { eliteGrant: newName } }
          });
          stats.eliteTraitsAdded++;
          thisEliteTouched = true;
        }

        // 1c. Фиксированные Unnatural X (+N) и Fear (N) из freeTraits (обновляем рейтинг, если изменился в книге).
        for (const rawTok of freeTokens) {
          if (/\s+или\s+/i.test(rawTok)) continue;
          const fm = rawTok.match(/^Fear\s*\(\+?(\d+)\)$/i);
          if (fm) {
            const wantFear = Number(fm[1]) || 0;
            const ex = items.find(it =>
              it.type === "trait"
              && !handledEliteTraitIds.has(it.id ?? it._id)
              && getFlagSafe(it, "lockSync") !== true
              && nameVariants.has(normSyncName(getFlagSafe(it, "eliteGrant") || ""))
              && /^(?:Fear|Страх)\b/i.test(it.name || "")
            );
            const curFear = Number(ex?.system?.effects?.fearRating) || Number(ex?.system?.rating) || 0;
            if (ex && wantFear > 0 && curFear !== wantFear) {
              handledEliteTraitIds.add(ex.id ?? ex._id);
              mergeItemUpdate({
                _id: ex.id ?? ex._id,
                name: `Fear (${wantFear}) / Страх (${wantFear})`,
                "system.hasRating": true,
                "system.rating": wantFear,
                "system.effects.fearRating": wantFear
              });
              stats.eliteTraitsUpdated++;
              thisEliteTouched = true;
            }
            continue;
          }
          const m = rawTok.match(/^Unnatural\s+(\S+)\s*\(\+?(\d+)\)$/i);
          if (!m || !CHAR_MAP[m[1]]) continue;
          const statKey = CHAR_MAP[m[1]];
          const wantVal = Number(m[2]) || 0;
          const ex = items.find(it =>
            it.type === "trait"
            && !handledEliteTraitIds.has(it.id ?? it._id)
            && getFlagSafe(it, "lockSync") !== true
            && nameVariants.has(normSyncName(getFlagSafe(it, "eliteGrant") || ""))
            && it.system?.effects?.charBonusStat === statKey
            && /^Unnatural\s+/i.test(it.name || "")
          );
          if (ex && Number(ex.system?.effects?.charBonusValue) !== wantVal) {
            handledEliteTraitIds.add(ex.id ?? ex._id);
            const abbr = CHARACTERISTICS[statKey]?.abbr || m[1];
            const label = CHARACTERISTICS[statKey]?.label || m[1];
            mergeItemUpdate({
              _id: ex.id ?? ex._id,
              name: `Unnatural ${m[1]} (+${wantVal}) / Сверхъест. ${label}`,
              "system.benefit": `+${wantVal} к бонусу ${abbr} (Unnatural).`,
              "system.effects.charBonusValue": wantVal
            });
            stats.eliteTraitsUpdated++;
            thisEliteTouched = true;
          }
        }

        if (thisEliteTouched) stats.elitesSynced++;
      }

      if (totalWoundsDelta !== 0) {
        const curBaseMax = Number(actor._source?.system?.wounds?.max ?? actor.system?.wounds?.max) || 0;
        const curVal = Number(actor.system?.wounds?.value) || 0;
        const nextBaseMax = Math.max(0, curBaseMax + totalWoundsDelta);
        const derivedMax = nextBaseMax + (Number(actor.system?.woundsBonusTotal) || 0);
        const nextVal = Math.max(0, Math.min(derivedMax, curVal + totalWoundsDelta));
        actorPatch["system.wounds.max"] = nextBaseMax;
        actorPatch["system.wounds.value"] = nextVal;
        stats.woundsDelta = totalWoundsDelta;
      }
    }
  }

  // ── 2. Синхронизация всех встроенных предметов актёра ──────────────────────
  if (syncItems) {
    for (const item of items) {
      const id = item.id ?? item._id;
      if (handledEliteTraitIds.has(id) || deleteIds.has(id)) continue;
      if (getFlagSafe(item, "lockSync") === true) {
        stats.skippedLocked++;
        continue;
      }
      const match = resolveCanonicalItem(item, catalog, { actorType });
      if (!match) continue;
      const res = diffItemPatch(item, match.canonical, { renameName: match.renamed });
      if (!res) continue;
      mergeItemUpdate(res.upd);
      stats.itemsUpdated++;
      if (res.renamed) stats.itemsRenamed++;
    }
  }

  const itemUpdates = [...updatesById.values()].filter(u => Object.keys(u).length > 1);
  const itemDeletes = [...deleteIds];

  return { actorPatch, itemUpdates, itemCreates, itemDeletes, stats };
}

// ── Ленивая загрузка всех библиотек системы (только при вызове синхронизации) ─

let _cachedCatalog = null;

export async function loadCanonicalCatalog({ forceReload = false } = {}) {
  if (_cachedCatalog && !forceReload) return _cachedCatalog;

  const [
    wepMod,
    armMod,
    impMod,
    ammoMod,
    shMod,
    gearMod,
    toolMod,
    chemMod,
    implMod,
    aModsMod,
    wModsMod,
    pasMod,
    talMod,
    trMod,
    mutMod,
    disMod,
    psyMod,
    techMod,
    navMod,
    shipMod,
    vWepMod,
    vEqMod,
    vTrMod,
    vLibMod,
    loyMod,
    possMod,
    eliteMod,
    nlMod
  ] = await Promise.all([
    import("../constants/aeldari-weapons.mjs"),
    import("../constants/aeldari-armor.mjs"),
    import("../constants/imperial-arsenal.mjs"),
    import("../constants/ammo-library.mjs"),
    import("../constants/shields.mjs"),
    import("../constants/gear-library.mjs"),
    import("../constants/tools-library.mjs"),
    import("../constants/chemistry-library.mjs"),
    import("../constants/implants.mjs"),
    import("../constants/armor-mods-library.mjs"),
    import("../constants/weapon-mods-library.mjs"),
    import("../constants/power-armour-systems.mjs"),
    import("../constants/talents-library.mjs"),
    import("../constants/traits-library.mjs"),
    import("../constants/mutations.mjs"),
    import("../constants/diseases.mjs"),
    import("../constants/psychic-powers-library.mjs"),
    import("../constants/tech-powers-library.mjs"),
    import("../constants/navigator-powers.mjs"),
    import("../constants/ship-components.mjs"),
    import("../constants/vehicle-weapons-library.mjs"),
    import("../constants/vehicle-equipment.mjs"),
    import("../constants/vehicle-traits.mjs"),
    import("../constants/vehicle-library.mjs"),
    import("../constants/loyalists.mjs"),
    import("../constants/possession.mjs"),
    import("../constants/elite-archetypes.mjs"),
    import("../nightlords/library.mjs")
  ]);

  const obsoleteElites = [
    ...(nlMod.NL_ELITES_OBSOLETE || []),
    ...(nlMod.NL_NECRO_OBSOLETE ? [{ folder: "Некрокузнец", traits: nlMod.NL_NECRO_OBSOLETE.traits }] : [])
  ];

  _cachedCatalog = buildCanonicalCatalog({
    weapons: [...(wepMod.AELDARI_WEAPONS || []), ...(wepMod.MECHADENDRITE_WEAPONS || []), ...(impMod.IMPERIAL_WEAPONS || []), ...(nlMod.NL_WEAPONS || [])],
    vehicleWeapons: vWepMod.VEHICLE_WEAPONS || [],
    armor: [...(armMod.AELDARI_ARMOR || []), ...(impMod.IMPERIAL_ARMOR || [])],
    shields: shMod.SHIELD_COMPENDIUM || [],
    eldarShields: shMod.ELDAR_SHIELDS || [],
    ammo: ammoMod.AMMO_LIBRARY || [],
    gear: [...(gearMod.GEAR_LIBRARY || []), ...(nlMod.NL_GEAR || [])],
    tools: toolMod.TOOLS_LIBRARY || [],
    drugs: chemMod.CHEMISTRY_LIBRARY || [],
    implants: implMod.IMPLANT_LIBRARY || [],
    armorMods: [...(aModsMod.ARMOR_MODS_LIBRARY || []), ...(nlMod.NL_ARMOR_MODS || []), ...(pasMod.POWER_ARMOUR_SYSTEMS || [])],
    weaponMods: wModsMod.WEAPON_MODS_LIBRARY || [],
    talents: [
      ...(talMod.TALENT_LIBRARY || []),
      ...(loyMod.LOYALIST_TALENTS_LIBRARY || []),
      ...(loyMod.LOYALIST_PRAYERS_LIBRARY || []),
      ...(possMod.POSSESSION_LIBRARY || []),
      ...(eliteMod.ELITE_TALENTS_LIBRARY || []),
      ...(nlMod.NL_TALENTS_LIBRARY || [])
    ],
    traits: [
      ...(trMod.TRAIT_LIBRARY || []),
      ...(trMod.BEASTMAN_RACE_TRAITS || []),
      ...(loyMod.LOYALIST_TRAITS_LIBRARY || []),
      ...(eliteMod.ELITE_TRAITS_LIBRARY || []),
      ...(nlMod.NL_TRAITS_LIBRARY || [])
    ],
    mutations: [...(mutMod.MUTATION_LIBRARY || []), ...(mutMod.GOD_GIFT_LIBRARY || [])],
    diseases: disMod.DISEASE_LIBRARY || [],
    psychicPowers: psyMod.PSYCHIC_POWERS_LIBRARY || [],
    techPowers: [...(techMod.TECH_POWERS_LIBRARY || []), ...(nlMod.NL_CRYPTEK_RITES || [])],
    navigatorPowers: navMod.NAVIGATOR_POWER_LIBRARY || [],
    shipComponents: [...(shipMod.SHIP_COMPONENTS || []), ...(nlMod.NL_SHIP_COMPONENTS || [])],
    shipEquipment: shipMod.SHIP_EQUIPMENT || [],
    vehicleEquipment: vEqMod.VEHICLE_EQUIPMENT || [],
    vehicleTraits: vTrMod.VEHICLE_TRAITS || [],
    vehicles: vLibMod.VEHICLE_LIBRARY || [],
    elites: eliteMod.ELITE_ARCHETYPES || [],
    eliteTraits: eliteMod.ELITE_TRAITS_LIBRARY || [],
    eliteTalents: eliteMod.ELITE_TALENTS_LIBRARY || [],
    obsoleteElites
  });

  return _cachedCatalog;
}

// ── Применение плана на одного актёра (Foundry runtime) ─────────────────────

export async function syncActorFromLibraries(actor, {
  catalog = null,
  syncItems = true,
  syncElites = true,
  dryRun = false,
  notify = false
} = {}) {
  if (!actor) return { changed: false, stats: null };
  if (!actor.isOwner && !globalThis.game?.user?.isGM) {
    if (notify) globalThis.ui?.notifications?.warn("Недостаточно прав для обновления этого актёра.");
    return { changed: false, stats: null };
  }

  const cat = catalog || await loadCanonicalCatalog();
  const plan = planActorSync(actor, cat, { syncItems, syncElites });
  const hasActorPatch = Object.keys(plan.actorPatch).length > 0;
  const changed = hasActorPatch
    || plan.itemUpdates.length > 0
    || plan.itemCreates.length > 0
    || plan.itemDeletes.length > 0;

  if (!dryRun && changed) {
    // Сначала применяем actorPatch (вкл. woundsDelta), и только потом itemUpdates (eliteMarker.wounds),
    // чтобы частичный сбой записи не мог навсегда потерять дельту Ран.
    if (hasActorPatch) await actor.update(plan.actorPatch);
    if (plan.itemUpdates.length) await actor.updateEmbeddedDocuments("Item", plan.itemUpdates);
    if (plan.itemCreates.length) await actor.createEmbeddedDocuments("Item", plan.itemCreates);
    if (plan.itemDeletes.length) await actor.deleteEmbeddedDocuments("Item", plan.itemDeletes);
  }

  if (notify) {
    if (!changed) {
      globalThis.ui?.notifications?.info(`${actor.name}: все предметы и элитки уже актуальны.`);
    } else {
      const s = plan.stats;
      const parts = [];
      if (s.itemsUpdated) parts.push(`предметов: ${s.itemsUpdated}`);
      if (s.elitesSynced) parts.push(`элиток: ${s.elitesSynced}`);
      if (s.eliteTraitsAdded) parts.push(`новых черт: ${s.eliteTraitsAdded}`);
      if (s.eliteTraitsUpdated) parts.push(`обновл. черт: ${s.eliteTraitsUpdated}`);
      if (s.eliteTraitsRemoved) parts.push(`снято устар. черт: ${s.eliteTraitsRemoved}`);
      globalThis.ui?.notifications?.info(`${actor.name} обновлён (${parts.join(", ") || "данные синхронизированы"}).`);
    }
  }

  return { changed, ...plan };
}

// ── Массовая синхронизация всех актёров мира и непривязанных токенов ────────

let _worldSyncBusy = false;

export async function syncWorldActors({
  includeTokens = true,
  syncItems = true,
  syncElites = true,
  dryRun = false,
  quiet = false,
  postReport = true,
  reason = "manual",
  fromVersion = "",
  toVersion = ""
} = {}) {
  const g = globalThis.game;
  if (!g?.user?.isGM) {
    if (reason === "manual" && !quiet) {
      globalThis.ui?.notifications?.warn("Синхронизацию актёров мира может запускать только ГМ.");
    }
    return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0 };
  }
  const activeGM = g.users?.activeGM;
  if (activeGM && activeGM !== g.user && activeGM.id !== g.user.id) {
    if (!quiet) {
      globalThis.ui?.notifications?.warn(
        `Синхронизацию актёров должен выполнять активный ГМ (${activeGM.name || activeGM.id}), чтобы избежать гонки записей.`
      );
    }
    return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0, skippedNonActiveGM: true };
  }
  if (_worldSyncBusy) return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0, busy: true };

  _worldSyncBusy = true;
  const t0 = performance.now();
  const report = {
    actorsChecked: 0,
    actorsUpdated: 0,
    tokensUpdated: 0,
    itemsUpdated: 0,
    itemsRenamed: 0,
    elitesSynced: 0,
    eliteTraitsAdded: 0,
    eliteTraitsUpdated: 0,
    eliteTraitsRemoved: 0,
    errors: 0,
    details: []
  };

  try {
    const catalog = await loadCanonicalCatalog();

    // 1. Все актёры мира (персонажи, техника, корабли, демоны, орды).
    const worldActors = [...(g.actors?.values?.() ?? g.actors ?? [])];
    for (const actor of worldActors) {
      report.actorsChecked++;
      try {
        const res = await syncActorFromLibraries(actor, { catalog, syncItems, syncElites, dryRun, notify: false });
        if (res.changed) {
          report.actorsUpdated++;
          report.itemsUpdated += res.stats.itemsUpdated;
          report.itemsRenamed += res.stats.itemsRenamed;
          report.elitesSynced += res.stats.elitesSynced;
          report.eliteTraitsAdded += res.stats.eliteTraitsAdded;
          report.eliteTraitsUpdated += res.stats.eliteTraitsUpdated;
          report.eliteTraitsRemoved += res.stats.eliteTraitsRemoved;
          report.details.push({ name: actor.name, kind: "actor", stats: res.stats });
        }
      } catch (err) {
        report.errors++;
        console.error(`Warhammer DBC | Ошибка синхронизации актёра «${actor?.name}»:`, err);
      }
      await new Promise(r => setTimeout(r, 0));
    }

    // 2. Непривязанные (unlinked) синтетические токены на сценах.
    if (includeTokens) {
      for (const scene of (g.scenes?.values?.() ?? g.scenes ?? [])) {
        for (const tok of (scene.tokens?.values?.() ?? scene.tokens ?? [])) {
          if (tok.actorLink || !tok.actor) continue;
          report.actorsChecked++;
          try {
            const res = await syncActorFromLibraries(tok.actor, { catalog, syncItems, syncElites, dryRun, notify: false });
            if (res.changed) {
              report.tokensUpdated++;
              report.itemsUpdated += res.stats.itemsUpdated;
              report.itemsRenamed += res.stats.itemsRenamed;
              report.elitesSynced += res.stats.elitesSynced;
              report.eliteTraitsAdded += res.stats.eliteTraitsAdded;
              report.eliteTraitsUpdated += res.stats.eliteTraitsUpdated;
              report.eliteTraitsRemoved += res.stats.eliteTraitsRemoved;
              report.details.push({ name: `${tok.name || tok.actor.name} (${scene.name})`, kind: "token", stats: res.stats });
            }
          } catch (err) {
            report.errors++;
            console.error(`Warhammer DBC | Ошибка синхронизации токена «${tok?.name}»:`, err);
          }
        }
        await new Promise(r => setTimeout(r, 0));
      }
    }

    const ms = Math.round(performance.now() - t0);
    const totalTouched = report.actorsUpdated + report.tokensUpdated;
    console.log(
      `Warhammer DBC | Синхронизация актёров (${reason}): проверено ${report.actorsChecked}, ` +
      `обновлено актёров=${report.actorsUpdated}, токенов=${report.tokensUpdated}, ` +
      `предметов=${report.itemsUpdated}, элиток=${report.elitesSynced} (${ms} мс).`
    );

    if (!quiet) {
      if (totalTouched === 0) {
        if (reason === "manual") {
          globalThis.ui?.notifications?.info("Warhammer DBC: все персонажи и элитки уже актуальны.");
        }
      } else {
        const verStr = toVersion ? ` (v${toVersion})` : "";
        globalThis.ui?.notifications?.info(
          `Warhammer DBC${verStr}: обновлено актёров: ${report.actorsUpdated}` +
          (report.tokensUpdated ? `, токенов: ${report.tokensUpdated}` : "") +
          ` · предметов: ${report.itemsUpdated}` +
          (report.elitesSynced ? ` · элиток: ${report.elitesSynced}` : "") + "."
        );
      }
    }

    // Краткая сводка в чат шёпотом ГМу, если были реальные изменения.
    if (postReport && !dryRun && totalTouched > 0 && globalThis.ChatMessage?.create) {
      const gmIds = [...(g.users?.values?.() ?? [])].filter(u => u.isGM).map(u => u.id);
      const rows = report.details.slice(0, 20).map(d => {
        const s = d.stats;
        const bits = [];
        if (s.itemsUpdated) bits.push(`предм. ${s.itemsUpdated}`);
        if (s.elitesSynced) bits.push(`элиток ${s.elitesSynced}`);
        if (s.eliteTraitsAdded) bits.push(`+${s.eliteTraitsAdded} черт`);
        if (s.eliteTraitsUpdated) bits.push(`~${s.eliteTraitsUpdated} черт`);
        if (s.eliteTraitsRemoved) bits.push(`−${s.eliteTraitsRemoved} устар.`);
        return `<li><b>${esc(d.name)}</b>: ${esc(bits.join(", ") || "обновлено")}</li>`;
      }).join("");
      const more = report.details.length > 20 ? `<div style="opacity:.75;font-size:11px">…и ещё ${report.details.length - 20}</div>` : "";
      const head = reason === "upgrade"
        ? `Автообновление мира → v${esc(toVersion || g.system?.version || "")}`
        : "Синхронизация актёров с библиотеками";
      const sub = fromVersion && toVersion ? `Версия системы: v${esc(fromVersion)} → v${esc(toVersion)}. ` : "";
      await globalThis.ChatMessage.create({
        whisper: gmIds,
        content: `<div class="wh-roll-result"><div class="roll-header">${head}</div>
          <div class="roll-threshold" style="font-size:12px">${sub}Обновлено актёров: <b>${report.actorsUpdated}</b>${report.tokensUpdated ? `, токенов: <b>${report.tokensUpdated}</b>` : ""} · предметов: <b>${report.itemsUpdated}</b>${report.elitesSynced ? ` · элиток: <b>${report.elitesSynced}</b>` : ""}. Состояние игроков (надетое, патроны, качество, опыт, свои предметы) сохранено.</div>
          <ul style="margin:6px 0 0 16px;padding:0;font-size:12px">${rows}</ul>${more}</div>`
      });
    }
  } finally {
    _worldSyncBusy = false;
  }

  return report;
}
