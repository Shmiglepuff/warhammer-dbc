// tools/import-catalog.mjs
// Генератор каталожных оверлеев warhammer-dbc/module/constants/catalog/{item-patches,new-items,vehicle-patches}.mjs
// из внешнего каталога <source>/index.mjs и (опционально) сверенных машин.
// Использование:
//   node tools/import-catalog.mjs --source <dir> [--vehicles <json>]
//   WH_CATALOG_DIR=<dir> node tools/import-catalog.mjs

globalThis.__DBC_RAW_CONSTANTS__ = true;

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "module", "constants", "catalog");

function printUsage(stream = process.stdout) {
  stream.write(
    [
      "Usage: node tools/import-catalog.mjs --source <catalog-dir> [--vehicles <vehicles.json>]",
      "",
      "Options:",
      "  --source <dir>      Path to external items catalog directory containing index.mjs",
      "                      (or set environment variable WH_CATALOG_DIR)",
      "  --vehicles <file>   Optional JSON file with reconciled vehicles (or WH_VEHICLES_JSON)",
      "  -h, --help          Show this help message"
    ].join("\n") + "\n"
  );
}

function parseArgs(argv) {
  const opts = {
    source: process.env.WH_CATALOG_DIR || "",
    vehicles: process.env.WH_VEHICLES_JSON || "",
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--source" || arg === "--catalog") {
      if (i + 1 < argv.length) opts.source = argv[++i];
    } else if (arg.startsWith("--source=")) {
      opts.source = arg.slice("--source=".length);
    } else if (arg.startsWith("--catalog=")) {
      opts.source = arg.slice("--catalog=".length);
    } else if (arg === "--vehicles") {
      if (i + 1 < argv.length) opts.vehicles = argv[++i];
    } else if (arg.startsWith("--vehicles=")) {
      opts.vehicles = arg.slice("--vehicles=".length);
    }
  }
  return opts;
}

const cli = parseArgs(process.argv.slice(2));
if (cli.help) {
  printUsage(process.stdout);
  process.exit(0);
}

if (!cli.source) {
  process.stderr.write("Error: catalog source directory is required (--source <dir> or WH_CATALOG_DIR).\n\n");
  printUsage(process.stderr);
  process.exit(1);
}

const CATALOG_DIR = path.resolve(cli.source);
const CATALOG_ENTRY = path.join(CATALOG_DIR, "index.mjs");
if (!fs.existsSync(CATALOG_ENTRY)) {
  process.stderr.write(`Error: catalog entry not found: ${CATALOG_ENTRY}\n\n`);
  printUsage(process.stderr);
  process.exit(1);
}

const VEHICLES_JSON = cli.vehicles ? path.resolve(cli.vehicles) : "";

const { SYSTEM_DEFAULTS } = await import(pathToFileURL(path.join(ROOT, "module/data/defaults.mjs")).href);
const { WEAPON_PROPERTIES } = await import(pathToFileURL(path.join(ROOT, "module/constants/weapon-properties.mjs")).href);
const { WEAPON_TYPES, DAMAGE_TYPES, ARMOR_PROPERTIES } = await import(pathToFileURL(path.join(ROOT, "module/constants/items.mjs")).href);
const { AMMO_CATEGORIES } = await import(pathToFileURL(path.join(ROOT, "module/constants/ammo.mjs")).href);
const { MECH_SLUGS } = await import(pathToFileURL(path.join(ROOT, "module/constants/mech-slugs.mjs")).href);
const { CRAFT_KINDS } = await import(pathToFileURL(path.join(ROOT, "module/constants/small-craft.mjs")).href);

const catalogMod = await import(pathToFileURL(CATALOG_ENTRY).href);
const ALL_ITEMS = catalogMod.ALL_ITEMS || [];
let ALL_VEHICLES = catalogMod.ALL_VEHICLES || [];
if (!ALL_VEHICLES.length && VEHICLES_JSON && fs.existsSync(VEHICLES_JSON)) {
  ALL_VEHICLES = JSON.parse(fs.readFileSync(VEHICLES_JSON, "utf8"))
    .map(v => ({ ...v, _book: "aeldari-tech" }));
}

const { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } = await import(pathToFileURL(path.join(ROOT, "module/constants/aeldari-weapons.mjs")).href);
const { AELDARI_ARMOR } = await import(pathToFileURL(path.join(ROOT, "module/constants/aeldari-armor.mjs")).href);
const { IMPERIAL_WEAPONS, IMPERIAL_ARMOR, IMPERIAL_GEAR } = await import(pathToFileURL(path.join(ROOT, "module/constants/imperial-arsenal.mjs")).href);
const { AMMO_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/ammo-library.mjs")).href);
const { SHIELD_COMPENDIUM, ELDAR_SHIELDS } = await import(pathToFileURL(path.join(ROOT, "module/constants/shields.mjs")).href);
const { POWER_ARMOUR_SYSTEMS } = await import(pathToFileURL(path.join(ROOT, "module/constants/power-armour-systems.mjs")).href);
const { ARMOR_MODS_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/armor-mods-library.mjs")).href);
const { WEAPON_MODS_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/weapon-mods-library.mjs")).href);
const { GEAR_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/gear-library.mjs")).href);
const { TOOLS_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/tools-library.mjs")).href);
const { CHEMISTRY_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/chemistry-library.mjs")).href);
const { IMPLANT_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/implants.mjs")).href);
const { SHIP_COMPONENTS, SHIP_EQUIPMENT } = await import(pathToFileURL(path.join(ROOT, "module/constants/ship-components.mjs")).href);
const { SMALL_CRAFT } = await import(pathToFileURL(path.join(ROOT, "module/constants/small-craft.mjs")).href);
const { VEHICLE_EQUIPMENT } = await import(pathToFileURL(path.join(ROOT, "module/constants/vehicle-equipment.mjs")).href);
const { VEHICLE_WEAPONS } = await import(pathToFileURL(path.join(ROOT, "module/constants/vehicle-weapons-library.mjs")).href);
const { VEHICLE_LIBRARY } = await import(pathToFileURL(path.join(ROOT, "module/constants/vehicle-library.mjs")).href);
const { NL_WEAPONS, NL_ARMOR_MODS, NL_GEAR, NL_SHIP_COMPONENTS } = await import(pathToFileURL(path.join(ROOT, "module/nightlords/library.mjs")).href);

// ── Константы нормализации ──────────────────────────────────────────────────
const BOOK_MAP = {
  "core": "core",
  "loyalists": "throne",
  "nightlords": "noctis",
  "void-ships": "void",
  "aeldari": "aeldari",
  "aeldari-branches": "aeldari-branches",
  "aeldari-tech": "aeldari-tech",
  "toad-psyker": "toad",
  "machines": "machines"
};

const DRUKHARI_ARTIFACTS = new Set([
  "Vexator Mask / Маска Мучителя",
  "Parasite's Kiss / Поцелуй Паразита",
  "Helm of Spite / Шлем Злобы"
]);

const VEHICLE_INFANTRY_BLOCKED_NAMES = new Set([
  "Shuriken Cannon / Сюрикен Пушка",
  "Scatter Laser / Рассеивающий Лазер",
  "Eldar Rocket Launcher / Эльдарская Ракетница",
  "Bright Lance / Сияющее Копье",
  "Starcannon / Звездная Пушка",
  "Dragon’s Breath Flamer / Огнемет Драконьего Дыхания",
  "Heavy Dragon’s Breath Flamer / Тяжелый Огнемет Драконьего Дыхания",
  "Pulse Laser / Импульсный Лазер",
  "Disintegrator Cannon / Дезинтегратор"
]);

const PROTECTED_KEYS = new Set([
  "weaponProps", "offProfile", "rig", "bonuses", "effects",
  "shipProps", "vehicleMount", "linkedWeapon", "profiles",
  "apSecond", "ablative", "shieldAP", "shieldForm", "shieldZones", "slug"
]);

const VALID_WEAPON_PROP_KEYS = new Set(Object.keys(WEAPON_PROPERTIES));
const VALID_WEAPON_TYPES = new Set(Object.keys(WEAPON_TYPES));
const VALID_DAMAGE_TYPES = new Set(Object.keys(DAMAGE_TYPES));
const VALID_AMMO_CATS = new Set(Object.keys(AMMO_CATEGORIES));
const VALID_GEAR_CATS = new Set(["rig", "mobility", "head", "misc", "mystic"]);
const VALID_DELIVERY = new Set(["injection", "inhalation", "food", "liquid", "contact", "gas", "implant", "patch", "smoke", "pill", "wound", "gas_eye"]);

const normText = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const normFolder = (f) => Array.isArray(f) ? f.map(normText).filter(Boolean).join("/") : normText(f);
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.trunc(Number(n) || 0)));

function cleanHtmlText(str, { stripAllAngleBrackets = false } = {}) {
  let s = String(str ?? "");
  s = s.replace(/<\/p>\s*<p>/gi, " ").replace(/<br\s*\/?>/gi, " ");
  if (stripAllAngleBrackets) {
    s = s.replace(/<[^>]*>/g, "");
  } else {
    s = s.replace(/<\/?(?:p|b|i|strong|em|br|ul|ol|li|div|span|h[1-6]|table|tr|td|th|hr|a)\b[^>]*>/gi, "");
  }
  return s.replace(/\s+/g, " ").trim();
}

function cleanItemName(name, type) {
  let n = String(name ?? "").trim();
  n = n.replace(/^R:\s*[–\-]\s*\|\s*/i, "");
  if (type === "component") {
    n = n.replace(/\s*\[Корпуса \/ [^\]]+\]$/, "");
  }
  return n;
}

function canonicalBook(rawBook, itemName) {
  if (DRUKHARI_ARTIFACTS.has(itemName)) return "aeldari-branches";
  return BOOK_MAP[rawBook] || "core";
}

function inferMechSlugForItem(item) {
  const name = String(item?.name || "");
  const type = item?.type || "";
  for (const [slug, def] of Object.entries(MECH_SLUGS)) {
    if (slug === "talent" || (def.types && !def.types.includes(type))) continue;
    if (def.pattern.test(name)) return slug;
  }
  return "";
}

function inferWeaponType(name, curType, special, desc) {
  if (curType && curType !== "vehicle" && VALID_WEAPON_TYPES.has(curType)) return curType;
  const hay = `${name} ${special} ${desc}`.toLowerCase();
  if (/decimator claw|клешня дециматора/.test(hay)) return "power";
  if (/lascannon|stormlaser|лазпушк|штормлазер|\blaser\b|лазер/.test(hay)) return "laser";
  if (/plasma|плазм/.test(hay)) return "plasma";
  if (/melta|мельта/.test(hay)) return "melta";
  if (/flamer|огнем[её]т|flame/.test(hay)) return "flame";
  if (/bolter|болтер|bolt/.test(hay)) return "bolt";
  if (/shuriken|сюрикен/.test(hay)) return "shuriken";
  if (/fusion|фузион/.test(hay)) return "fusion";
  if (/prisma|призм/.test(hay)) return "prisma";
  if (/monofilament|мононит|моносет/.test(hay)) return "monofilament";
  if (/missile|rocket|launcher|ракет|претор|молотобой|адский удар|буря|цербер/.test(hay)) return "rocket";
  if (/grenade|гранат/.test(hay)) return "grenade";
  if (/autocannon|stubber|автопушк|стаббер/.test(hay)) return "solid";
  if (/chain|цепн/.test(hay)) return "chain";
  if (/power|силов/.test(hay)) return "power";
  return "exotic";
}

function cleanDamageFormula(dmg) {
  const s = String(dmg ?? "").replace(/\s+/g, "").replace(/[EIRXC]$/i, "").trim();
  return s;
}

function avgDiceValue(formula) {
  const s = String(formula || "").replace(/\s+/g, "");
  const m = s.match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!m) return 0;
  return Number(m[1]) * ((Number(m[2]) + 1) / 2) + (Number(m[3]) || 0);
}

function normalizeWeaponProps(props) {
  if (!Array.isArray(props)) return [];
  const out = [];
  const seen = new Set();
  for (const p of props) {
    const key = typeof p === "string" ? p : p?.key;
    if (!key || !VALID_WEAPON_PROP_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      rating: Number.isFinite(Number(p?.rating)) ? Number(p.rating) : 0,
      rating2: Number.isFinite(Number(p?.rating2)) ? Number(p.rating2) : 0
    });
  }
  return out;
}

// ── Пересборка синтезированных описаний (Правило 7) ─────────────────────────
function buildSmallCraftDescription(item, book) {
  const s = item.system || {};
  const kindLabel = CRAFT_KINDS[s.craftKind] || s.craftKind || "МЛА";
  const parts = [`Малый летательный аппарат (${kindLabel})`];
  if (s.faction) parts[0] += `, фракция: ${s.faction}`;
  const stats = [
    `SPD: ${Number(s.spd) || 0}`,
    `CR: ${Number(s.cr) || 0}${s.crAlt ? ` / альт. ${s.crAlt}` : ""}`,
    `Эскадрилья: ${Number(s.squadronSize) || 0}`,
    `Роль: ${s.role || "independent"}`,
    `Редкость (R): ${Number(s.rarity) || 0}`
  ];
  if (s.props && !/^нет$/i.test(String(s.props).trim())) {
    stats.push(`Свойства: ${s.props}`);
  }
  const bookTitle = book === "aeldari" ? "«Книга Аэльдари»" : "«Книга Пустоты v.2»";
  return `${parts[0]} (${bookTitle}). ${stats.join(", ")}.`;
}

function isBrokenComponentDesc(item) {
  // Пересобираем все синтезированные описания корабельных узлов чисто и единообразно.
  return /^Корабельный узел из книги/.test(String(item?.system?.description || ""));
}

function buildComponentDescription(item) {
  const s = item.system || {};
  const d = String(s.description || "");
  const headerM = d.match(/^(Корабельный узел из книги «[^»]+»(?:\s*\([^)]+\))?)\./);
  const prefix = headerM ? headerM[1] : "Корабельный узел";
  const hullsText = s.hulls ? s.hulls : "Все";
  const p = Number(s.power) || 0;
  const spc = Number(s.space) || 0;
  const sp = Number(s.sp) || 0;
  const r = Number(s.rarity) || 0;
  const parts = [
    `${prefix}. Допустимые корпуса: ${hullsText}.`,
    `Энергия: ${p > 0 ? `+${p}` : p}, Пространство (SPC): ${spc}, Стоимость (SP): ${sp}, Редкость (R): ${r}.`
  ];
  const w = s.weapon;
  if (w && (Number(w.strength) > 0 || w.damage || Number(w.range) > 0)) {
    const wTypeMap = { macrobattery: "Макробатарея", lance: "Лэнс", torpedo: "Торпеды", nova: "Нова-орудие", hangar: "Ангар" };
    const wt = wTypeMap[w.wType] || w.wType || "Орудие";
    const wParts = [wt];
    if (w.strength) wParts.push(`Сила ${w.strength}`);
    if (w.damage) wParts.push(`Урон ${w.damage}`);
    if (w.crit) wParts.push(`Крит ${w.crit}`);
    if (w.range) wParts.push(`Дальность ${w.range}`);
    if (w.arc) wParts.push(`Сектор ${w.arc}`);
    parts.push(`Вооружение: ${wParts.join(", ")}.`);
  }
  const h = s.hull;
  if (h && (h.spaceMax || h.hullIntegrity || h.weaponCapacity)) {
    const hParts = [];
    if (h.spaceMax) hParts.push(`Пространство ${h.spaceMax}`);
    if (h.hullIntegrity) hParts.push(`Целостность ${h.hullIntegrity}`);
    if (h.turnArc) hParts.push(`Манёвр ${h.turnArc}`);
    if (h.weaponCapacity) hParts.push(`Слоты: ${h.weaponCapacity}`);
    parts.push(`Корпус: ${hParts.join(", ")}.`);
  }
  const ch = s.chars;
  if (ch && Object.values(ch).some(v => Number(v) !== 0)) {
    const cParts = [];
    if (ch.speed) cParts.push(`SPD ${ch.speed > 0 ? `+${ch.speed}` : ch.speed}`);
    if (ch.manoeuvrability) cParts.push(`MN ${ch.manoeuvrability > 0 ? `+${ch.manoeuvrability}` : ch.manoeuvrability}`);
    if (ch.detection) cParts.push(`Обнаружение ${ch.detection > 0 ? `+${ch.detection}` : ch.detection}`);
    if (ch.voidShields) cParts.push(`Щиты ${ch.voidShields}`);
    if (ch.armour) cParts.push(`Броня ${ch.armour > 0 ? `+${ch.armour}` : ch.armour}`);
    if (ch.turretRating) cParts.push(`Турели ${ch.turretRating}`);
    if (cParts.length) parts.push(`Модификаторы: ${cParts.join(", ")}.`);
  }
  if (s.aspects && !/^нет$/i.test(String(s.aspects).trim())) {
    parts.push(`Аспекты: ${s.aspects}.`);
  } else if (Array.isArray(s.shipProps) && s.shipProps.length) {
    const keys = s.shipProps.map(spItem => spItem.rating != null ? `${spItem.key}(${spItem.rating})` : spItem.key);
    parts.push(`Свойства узла: ${keys.join(", ")}.`);
  }
  return parts.join(" ");
}

function isSynthesizedArmorDesc(item) {
  return /^Броня\/защитное снаряжение из книги/.test(String(item.system?.description || ""));
}

function buildArmorDescription(item) {
  const s = item.system || {};
  const d = String(s.description || "");
  const headerM = d.match(/^(Броня\/защитное снаряжение из книги «[^»]+»(?:\s*\[[^\]]+\])?)\./);
  const prefix = headerM ? headerM[1] : "Броня";
  const parts = [
    `${prefix}. Показатели AP: Г:${Number(s.head) || 0} / Т:${Number(s.body) || 0} / Р:${Number(s.leftArm) || 0} / Н:${Number(s.leftLeg) || 0}.`
  ];
  const maxAg = Number(s.maxAgility);
  if (Number.isFinite(maxAg) && maxAg > 0 && maxAg < 100) {
    parts.push(`Макс. Ловкость: ${maxAg}.`);
  }
  if (Number(s.strengthBonus)) parts.push(`Бонус Силы: +${s.strengthBonus}.`);
  if (Number(s.wpBonus)) parts.push(`Бонус Силы Воли: +${s.wpBonus}.`);
  if (Array.isArray(s.properties) && s.properties.length) {
    const labels = s.properties.map(k => {
      const lbl = ARMOR_PROPERTIES[k]?.label?.split(" / ")[0] || k;
      const r = s.propRatings?.[k];
      return r != null && r !== "" ? `${lbl} (${r})` : lbl;
    });
    parts.push(`Свойства: ${labels.join(", ")}.`);
  }
  parts.push(`Вес: ${Number(s.weight) || 0} кг, R: ${Number(s.availability) || 0}.`);
  if (s.special) parts.push(`Особое: ${cleanHtmlText(s.special)}.`);
  return parts.join(" ");
}

// ── Построение карты базовых предметов по пакам ─────────────────────────────
const PACK_SOURCES = [
  { pack: "weapons", libs: [AELDARI_WEAPONS, MECHADENDRITE_WEAPONS, IMPERIAL_WEAPONS, NL_WEAPONS], type: "weapon" },
  { pack: "vehicle-weapons", libs: [VEHICLE_WEAPONS], type: "weapon" },
  { pack: "armor", libs: [AELDARI_ARMOR, IMPERIAL_ARMOR], type: "armor" },
  { pack: "ammunition", libs: [AMMO_LIBRARY], type: "ammo" },
  { pack: "shields", libs: [SHIELD_COMPENDIUM, ELDAR_SHIELDS], type: "forcefield", isRawShield: true },
  { pack: "armour-systems", libs: [POWER_ARMOUR_SYSTEMS], type: "armorMod" },
  { pack: "armor-mods", libs: [ARMOR_MODS_LIBRARY, NL_ARMOR_MODS], type: "armorMod" },
  { pack: "weapon-mods", libs: [WEAPON_MODS_LIBRARY], type: "weaponMod" },
  { pack: "gear", libs: [GEAR_LIBRARY, IMPERIAL_GEAR, NL_GEAR], type: "gear" },
  { pack: "tools", libs: [TOOLS_LIBRARY], type: "tool" },
  { pack: "chemistry", libs: [CHEMISTRY_LIBRARY], type: "drug" },
  { pack: "implants", libs: [IMPLANT_LIBRARY], type: "implant" },
  { pack: "ship-components", libs: [SHIP_COMPONENTS, SHIP_EQUIPMENT, NL_SHIP_COMPONENTS], type: null },
  { pack: "small-craft", libs: [SMALL_CRAFT], type: "smallCraft" },
  { pack: "vehicle-equipment", libs: [VEHICLE_EQUIPMENT], type: "vehicleGear" }
];

const baselineByTypeName = new Map();
const baselineTwinComponents = new Map();

for (const src of PACK_SOURCES) {
  for (const lib of src.libs) {
    for (const item of lib) {
      const t = item.type || src.type;
      const entry = { pack: src.pack, item, isRawShield: !!src.isRawShield, type: t };
      const key = `${t}|${item.name}`;
      if (!baselineByTypeName.has(key)) baselineByTypeName.set(key, []);
      baselineByTypeName.get(key).push(entry);

      if (t === "component") {
        const fKey = `${t}|${item.name}|${normFolder(item.folder)}`;
        baselineTwinComponents.set(fKey, entry);
      }
    }
  }
}

// ── Санитизация и распределение предметов ───────────────────────────────────
const ITEM_PATCHES = {};
const NEW_ITEMS = {};
for (const src of PACK_SOURCES) {
  ITEM_PATCHES[src.pack] = {};
}
for (const p of ["weapons", "vehicle-weapons", "ammunition", "gear", "chemistry", "implants", "vehicle-equipment"]) {
  NEW_ITEMS[p] = [];
}

function setPatch(pack, patchKey, patchVal) {
  ITEM_PATCHES[pack][patchKey] = patchVal;
}

function buildNewItemDefaults(type) {
  const def = SYSTEM_DEFAULTS.Item?.[type];
  return def ? JSON.parse(JSON.stringify(def)) : {};
}

function normalizeNewItem(catItem, book) {
  const type = catItem.type;
  const name = cleanItemName(catItem.name, type);
  const baseSys = buildNewItemDefaults(type);
  const rawSys = catItem.system || {};
  const sys = { ...baseSys };

  for (const [k, v] of Object.entries(rawSys)) {
    if (v === null || v === undefined) continue;
    if (typeof v === "number" && Number.isNaN(v)) continue;
    sys[k] = JSON.parse(JSON.stringify(v));
  }

  for (const tf of ["description", "special", "notes", "effect", "benefit"]) {
    if (typeof sys[tf] === "string") {
      sys[tf] = cleanHtmlText(sys[tf], { stripAllAngleBrackets: true });
    }
  }
  sys.book = book;

  let folder = Array.isArray(catItem.folder) ? [...catItem.folder] : (catItem.folder ? [catItem.folder] : []);
  let targetPack = null;

  if (type === "weapon") {
    sys.rangeBands = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
    sys.availability = clamp(sys.availability ?? 0, -5, 5);
    sys.balance = clamp(sys.balance ?? 0, -2, 2);
    sys.damage = cleanDamageFormula(sys.damage);
    if (sys.damageType === "explosive" || !VALID_DAMAGE_TYPES.has(sys.damageType)) {
      sys.damageType = sys.damageType === "explosive" ? "blast" : "impact";
    }
    sys.weaponType = inferWeaponType(name, sys.weaponType, sys.special, sys.description);

    // Move standalone "Ls" from special to damageSubtype
    if (typeof sys.special === "string" && /\bLs\b/.test(sys.special)) {
      sys.damageSubtype = "Ls";
      sys.special = sys.special.replace(/\bLs\b/g, "").replace(/^\s*[.,;:]\s*|\s*[.,;:]\s*$/g, "").trim();
    }

    sys.weaponProps = normalizeWeaponProps(sys.weaponProps);

    if (/Decimator Claw/i.test(name)) {
      sys.weaponClass = "melee";
      sys.weaponType = "power";
    }
    if (/Anvilus Heavy Autocannon/i.test(name)) {
      sys.special = "Very Reliable";
      const filtered = sys.weaponProps.filter(p => p.key !== "reliable" && p.key !== "veryReliable");
      filtered.unshift({ key: "veryReliable", rating: 0, rating2: 0 });
      sys.weaponProps = filtered;
    }

    if (typeof sys.description === "string") {
      sys.description = sys.description
        .replace(/,\s*тип vehicle\b/g, `, тип ${sys.weaponType}`)
        .replace(/Особые правила:\s*(?:Very|Ls)\./g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    const isVehicleWeapon = book === "machines" || book === "aeldari-tech";
    if (isVehicleWeapon) {
      sys.vehicleMount = {
        isMounted: true, operator: "gunner", stationId: "",
        mount: "turret", hArc: "", vArc: "",
        standard: true, reloads: 10, options: [], slotId: ""
      };
      targetPack = "vehicle-weapons";
      if (book === "machines" && (!folder.length || folder[0] === "Техника")) {
        folder = ["Техника"];
      }
    } else {
      targetPack = "weapons";
    }
  } else if (type === "ammo") {
    const isTox = /Tox Spray|Токс Спрэй/i.test(name);
    if (isTox) {
      sys.ammoCategory = "flame_fuel";
      sys.weaponTypes = ["flame", "exotic"];
      folder = ["Специальные · Огнемёт"];
    } else {
      if (sys.ammoCategory === "special" || !VALID_AMMO_CATS.has(sys.ammoCategory)) {
        sys.ammoCategory = "arrows";
      }
      if (!Array.isArray(sys.weaponTypes) || sys.weaponTypes.includes("primitive")) {
        sys.weaponTypes = ["lowtech"];
      }
    }
    const rNum = clamp(sys.availability ?? sys.rarity ?? 0, -5, 5);
    sys.availability = rNum;
    sys.rarity = rNum;
    targetPack = "ammunition";
  } else if (type === "drug") {
    if (sys.deliveryMethod === "Жидкость") sys.deliveryMethod = "liquid";
    if (sys.deliveryMethod === "oral") sys.deliveryMethod = "food";
    if (!VALID_DELIVERY.has(sys.deliveryMethod)) sys.deliveryMethod = "liquid";
    if (!sys.addiction || typeof sys.addiction !== "object") {
      sys.addiction = { ...SYSTEM_DEFAULTS.Item.drug.addiction };
    }
    sys.availability = clamp(sys.availability ?? 0, -5, 5);
    if (/Wyerder|Вирдитель/i.test(name)) {
      sys.effect = "Не-псайкер: Ступор на 2d5 минут. Псайкер (W.b+5 минут): без усиления, вместо Прорыва — 2 Феномена (без модификаторов, переброс 75+).";
      sys.hasAfterEffect = true;
      sys.afterEffect = "Наносит 1d10 урона в W.";
      sys.afterEffectCharDamage = { stat: "wp", formula: "1d10" };
    }
    // Replace any null in activeEffect with schema-safe defaults
    if (sys.activeEffect) {
      sys.activeEffect = { ...SYSTEM_DEFAULTS.Item.drug.activeEffect, ...sys.activeEffect };
    }
    targetPack = "chemistry";
  } else if (type === "gear") {
    if (sys.gearCategory === "rune") sys.gearCategory = "mystic";
    else if (sys.gearCategory === "general" || !VALID_GEAR_CATS.has(sys.gearCategory)) sys.gearCategory = "misc";
    sys.worn = typeof sys.worn === "string" ? sys.worn : "";
    sys.qualityEffects = (sys.qualityEffects && typeof sys.qualityEffects === "object")
      ? { poor: sys.qualityEffects.poor || "", good: sys.qualityEffects.good || "", best: sys.qualityEffects.best || "" }
      : { poor: "", good: "", best: "" };
    sys.bonuses = Array.isArray(sys.bonuses) ? sys.bonuses : [];
    sys.linkedWeapon = typeof sys.linkedWeapon === "string" ? sys.linkedWeapon : "";
    sys.quantity = Number(sys.quantity) > 0 ? Number(sys.quantity) : 1;
    sys.availability = clamp(sys.availability ?? 0, -5, 5);
    sys.slug = inferMechSlugForItem({ name, type, system: sys });
    targetPack = "gear";
  } else if (type === "implant") {
    sys.installed = typeof sys.installed === "string" ? sys.installed : "";
    sys.effects = {
      charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
      armourAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
      fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0
    };
    sys.linkedWeapon = "";
    sys.availability = clamp(sys.availability ?? 0, -5, 5);
    sys.slug = "";
    folder = ["Адептус Механикус", "Импланты Механикус"];
    targetPack = "implants";
  } else if (type === "vehicleGear") {
    sys.availability = clamp(sys.availability ?? 0, -5, 5);
    sys.quality = sys.quality || "common";
    sys.active = sys.active !== false;
    sys.notes = typeof sys.notes === "string" ? sys.notes : "";
    targetPack = "vehicle-equipment";
  }

  return {
    targetPack,
    item: {
      name,
      type,
      img: catItem.img || "icons/svg/item-bag.svg",
      ...(folder.length ? { folder } : {}),
      system: sys
    }
  };
}

function buildVehicleWeaponPatch(catItem, baseEntry, book) {
  const baseSys = baseEntry.item.system || {};
  const catSys = catItem.system || {};
  const patchSys = { book };
  const name = catItem.name;

  // Всегда обновляем чистое описание (если в каталоге оно не короче/содержательное)
  if (catSys.description) {
    patchSys.description = cleanHtmlText(catSys.description);
  }

  // Правило 4: никогда не заменяем vehicle-характеристики пехотной таблицей
  const isBlockedNamed = VEHICLE_INFANTRY_BLOCKED_NAMES.has(name);
  const isPsychicLance = /Psychic Lance|Психическое Копье/i.test(name);
  const allowAeldariTechUpgrade = book === "aeldari-tech" && !isPsychicLance;

  if (allowAeldariTechUpgrade) {
    // Для Disintegrator Cannon из 9 названных: только явно увеличенные/согласованные характеристики (и никогда weight!)
    // Для остальных из 8 названных (Shuriken Cannon, Scatter Laser, Eldar Rocket Launcher, Bright Lance, Starcannon, Flamer x2, Pulse Laser): оставляем базовые статы!
    if (!isBlockedNamed || /Disintegrator Cannon/i.test(name)) {
      if (Number(catSys.range) > Number(baseSys.range || 0)) {
        patchSys.range = Number(catSys.range);
      }
      if (avgDiceValue(catSys.damage) > avgDiceValue(baseSys.damage)) {
        patchSys.damage = cleanDamageFormula(catSys.damage);
      }
      if (Number(catSys.penetration) > Number(baseSys.penetration || 0)) {
        patchSys.penetration = Number(catSys.penetration);
      }
      if (Number(baseSys.magazineMax || 0) > 0 && Number(catSys.magazineMax) > Number(baseSys.magazineMax)) {
        patchSys.magazineMax = Number(catSys.magazineMax);
        patchSys.magazineCur = Number(catSys.magazineMax);
      }
      if (Number(catSys.rof_full) > Number(baseSys.rof_full || 0)) {
        patchSys.rof_full = Number(catSys.rof_full);
      }
    }
  }

  return { system: patchSys };
}

function buildStandardItemPatch(catItem, baseEntry, book) {
  const { item: base, isRawShield, type } = baseEntry;
  const cleanName = cleanItemName(catItem.name, type);
  const catSys = catItem.system || {};

  if (isRawShield) {
    const patch = { book };
    for (const k of ["weight", "availability", "description"]) {
      if (catSys[k] !== undefined && catSys[k] !== base[k]) {
        patch[k] = k === "description" ? cleanHtmlText(catSys[k]) : catSys[k];
      }
    }
    return patch;
  }

  const baseSys = base.system || {};
  const patchSys = { book };

  // Пересобранные описания (Правило 7)
  if (type === "smallCraft") {
    patchSys.description = buildSmallCraftDescription(base, book);
  } else if (type === "component" && isBrokenComponentDesc(catItem)) {
    patchSys.description = buildComponentDescription(catItem);
  } else if (type === "armor" && isSynthesizedArmorDesc(catItem)) {
    patchSys.description = buildArmorDescription(catItem);
  } else if (typeof catSys.description === "string" && catSys.description.trim()) {
    const cleaned = cleanHtmlText(catSys.description);
    if (cleaned && cleaned !== baseSys.description) patchSys.description = cleaned;
  }

  // Точечные числовые/типовые поля (без перезаписи защищённых ключей автоматизации)
  const SCALAR_FIELDS = [
    "weaponClass", "weaponType", "range", "balance", "reload",
    "magazineCur", "magazineMax", "rof_single", "rof_semi", "rof_full",
    "damage", "damageType", "damageSubtype", "penetration",
    "availability", "weight", "armorType", "maxAgility",
    "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
    "strengthBonus", "wpBonus",
    "ammoCategory", "rarity", "attackMod", "damageMod", "damageDiceMod",
    "penetrationMod", "rangeMod", "rangeMultiplier", "damageTypeOverride",
    "drugCategory", "deliveryMethod", "addiction",
    "gearCategory", "toolCategory", "category", "modGroup", "activatable",
    "kind", "power", "space", "sp", "hulls", "aspects"
  ];

  for (const k of SCALAR_FIELDS) {
    if (PROTECTED_KEYS.has(k)) continue;
    // Не затираем подкатегории имплантов (mechEnergy/mechFocus/mechOther/skitarii/bioimplant/necrodermal/mechadendrite)
    if (type === "implant" && k === "category" && baseSys.category && baseSys.category !== "mechanicus") continue;
    if (catSys[k] === undefined || catSys[k] === null) continue;
    if (typeof catSys[k] === "number" && Number.isNaN(catSys[k])) continue;

    let val = catSys[k];
    if (type === "weapon" && k === "damageType" && val === "explosive") val = "blast";
    if (type === "weapon" && k === "damage") val = cleanDamageFormula(val);
    if (type === "weapon" && k === "availability") val = clamp(val, -5, 5);
    if (type === "drug" && k === "deliveryMethod") {
      if (val === "Жидкость") val = "liquid";
      else if (val === "oral") val = "food";
    }
    if (type === "drug" && k === "addiction" && typeof val !== "object") {
      val = {
        hasAddiction: true, isAddicted: false, minDose: 1,
        testChar: "wp", testMod: 30, frequency: "1 день",
        penalty: cleanHtmlText(String(val))
      };
    }
    if (JSON.stringify(val) !== JSON.stringify(baseSys[k])) {
      patchSys[k] = val;
    }
  }

  // Правило 2: гарантируем "blast" вместо "explosive" на loyalists
  if (type === "weapon" && baseSys.damageType === "explosive") {
    patchSys.damageType = "blast";
  }

  // Правило 5: обход багов парсера аудита
  if (cleanName === "Мантия Смеющегося Бога" && type === "armor") {
    patchSys.head = 0; patchSys.body = 0; patchSys.leftArm = 0;
    patchSys.rightArm = 0; patchSys.leftLeg = 0; patchSys.rightLeg = 0;
  }
  if (cleanName === "Броня Экзарха" && type === "armor") {
    patchSys.head = 0; patchSys.body = 0; patchSys.leftArm = 0;
    patchSys.rightArm = 0; patchSys.leftLeg = 0; patchSys.rightLeg = 0;
  }
  if (cleanName === "Граната: Ядовитая Осколкбомба" && type === "weapon") {
    patchSys.weight = 0.2;
  }
  if (cleanName === "Ядовитый Пистолет" && type === "weapon") {
    patchSys.availability = 2;
  }
  if (cleanName === "Плюющийся Ядом" && type === "weapon") {
    patchSys.availability = 3;
  }

  // Правило 3: armorMod.effects.addProps — только плоские строки
  if (type === "armorMod" && Array.isArray(baseSys.effects?.addProps)) {
    const hasObj = baseSys.effects.addProps.some(x => typeof x !== "string");
    if (hasObj) {
      patchSys.effects = {
        ...baseSys.effects,
        addProps: baseSys.effects.addProps.map(x => (typeof x === "string" ? x : x?.key || "")).filter(Boolean)
      };
    }
  }

  const out = { system: patchSys };
  if (cleanName !== base.name) out.name = cleanName;
  return out;
}

// Обрабатываем все предметы из каталога
for (const catItem of ALL_ITEMS) {
  const type = catItem.type;
  const cleanName = cleanItemName(catItem.name, type);
  const book = canonicalBook(catItem._book, cleanName);

  let matches = [];
  if (type === "component") {
    const twinKey = `${type}|${cleanName}|${normFolder(catItem.folder)}`;
    if (baselineTwinComponents.has(twinKey)) {
      matches = [baselineTwinComponents.get(twinKey)];
    } else {
      matches = baselineByTypeName.get(`${type}|${cleanName}`) || [];
    }
  } else {
    matches = baselineByTypeName.get(`${type}|${cleanName}`) || [];
  }

  if (matches.length) {
    for (const baseEntry of matches) {
      const isVehWeapon = baseEntry.pack === "vehicle-weapons" || baseEntry.item.system?.vehicleMount?.isMounted;
      const patch = isVehWeapon
        ? buildVehicleWeaponPatch(catItem, baseEntry, book)
        : buildStandardItemPatch(catItem, baseEntry, book);

      const pKey = (type === "component" && (baselineByTypeName.get(`${type}|${cleanName}`)?.length || 0) > 1)
        ? `${type}|${cleanName}|${normFolder(baseEntry.item.folder)}`
        : (baseEntry.isRawShield ? baseEntry.item.name : `${type}|${baseEntry.item.name}`);

      setPatch(baseEntry.pack, pKey, patch);
    }
  } else {
    const { targetPack, item } = normalizeNewItem(catItem, book);
    if (targetPack && NEW_ITEMS[targetPack]) {
      NEW_ITEMS[targetPack].push(item);
    }
  }
}

// Для 11 мехадендритов-имплантов из IMPLANT_LIBRARY (в каталоге они только как weapon) проставляем book: "core"
for (const imp of IMPLANT_LIBRARY) {
  const key = `implant|${imp.name}`;
  if (!ITEM_PATCHES.implants[key]) {
    ITEM_PATCHES.implants[key] = { system: { book: "core" } };
  }
}

// ── Патчи техники (VEHICLE_LIBRARY) ─────────────────────────────────────────
const VEHICLE_PATCHES = {};
const baseVehiclesByName = new Map(VEHICLE_LIBRARY.map(v => [v.name, v]));

for (const cv of ALL_VEHICLES) {
  const bv = baseVehiclesByName.get(cv.name);
  if (!bv) continue;
  const cs = cv.system || {};
  const sysPatch = {
    book: canonicalBook(cv._book || "aeldari-tech", cv.name),
    availability: Number(cs.availability ?? bv.system?.availability ?? 0),
    manoeuvrability: Number(cs.manoeuvrability ?? bv.system?.manoeuvrability ?? 0),
    size: Number(cs.size ?? bv.system?.size ?? 0),
    chassis: { spd: Number(cs.chassis?.spd ?? bv.system?.chassis?.spd ?? 0) },
    armour: {
      front: Number(cs.armour?.front ?? bv.system?.armour?.front ?? 0),
      side: Number(cs.armour?.side ?? bv.system?.armour?.side ?? 0),
      rear: Number(cs.armour?.rear ?? bv.system?.armour?.rear ?? 0)
    },
    structure: {
      value: Number(cs.structure?.max ?? bv.system?.structure?.max ?? 0),
      max: Number(cs.structure?.max ?? bv.system?.structure?.max ?? 0),
      critical: 0
    }
  };
  if (cs.notes) sysPatch.notes = cs.notes;
  VEHICLE_PATCHES[cv.name] = {
    _rarity: sysPatch.availability,
    system: sysPatch
  };
}

// ── Детерминированная запись ESM-модулей ────────────────────────────────────
function sortKeysDeep(val) {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = sortKeysDeep(val[k]);
    }
    return out;
  }
  return val;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const patchesContent =
`// module/constants/catalog/item-patches.mjs
// АВТОГЕНЕРАЦИЯ: node tools/import-catalog.mjs
// Патчи характеристик, описаний и system.book для существующих предметов.

export const ITEM_PATCHES = ${JSON.stringify(sortKeysDeep(ITEM_PATCHES), null, 2)};
`;

const newItemsContent =
`// module/constants/catalog/new-items.mjs
// АВТОГЕНЕРАЦИЯ: node tools/import-catalog.mjs
// Новые нормализованные предметы, отсутствовавшие в базовых библиотеках.

export const NEW_ITEMS = ${JSON.stringify(sortKeysDeep(NEW_ITEMS), null, 2)};
`;

const vehiclePatchesContent =
`// module/constants/catalog/vehicle-patches.mjs
// АВТОГЕНЕРАЦИЯ: node tools/import-catalog.mjs
// Сверенные характеристики техники Аэльдари и Друкхари.

export const VEHICLE_PATCHES = ${JSON.stringify(sortKeysDeep(VEHICLE_PATCHES), null, 2)};
`;

fs.writeFileSync(path.join(OUT_DIR, "item-patches.mjs"), patchesContent, "utf8");
fs.writeFileSync(path.join(OUT_DIR, "new-items.mjs"), newItemsContent, "utf8");
fs.writeFileSync(path.join(OUT_DIR, "vehicle-patches.mjs"), vehiclePatchesContent, "utf8");

console.log("Generated catalog overlays in", OUT_DIR);
for (const [pack, map] of Object.entries(ITEM_PATCHES)) {
  const added = NEW_ITEMS[pack]?.length || 0;
  console.log(`  ${pack.padEnd(20)} patched=${String(Object.keys(map).length).padStart(4)} added=${added}`);
}
console.log(`  vehicles             patched=${Object.keys(VEHICLE_PATCHES).length}`);
