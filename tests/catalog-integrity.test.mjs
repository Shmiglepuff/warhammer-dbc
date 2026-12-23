import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { IMPERIAL_WEAPONS, IMPERIAL_ARMOR, IMPERIAL_GEAR } from "../module/constants/imperial-arsenal.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { SHIELD_COMPENDIUM, ELDAR_SHIELDS, SHIELD_NATURES, SHIELD_TYPES } from "../module/constants/shields.mjs";
import { POWER_ARMOUR_SYSTEMS } from "../module/constants/power-armour-systems.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { SHIP_COMPONENTS, SHIP_EQUIPMENT } from "../module/constants/ship-components.mjs";
import { SMALL_CRAFT } from "../module/constants/small-craft.mjs";
import { VEHICLE_EQUIPMENT } from "../module/constants/vehicle-equipment.mjs";
import { VEHICLE_WEAPONS } from "../module/constants/vehicle-weapons-library.mjs";
import { VEHICLE_LIBRARY } from "../module/constants/vehicle-library.mjs";
import { NL_WEAPONS, NL_ARMOR_MODS, NL_GEAR, NL_SHIP_COMPONENTS } from "../module/nightlords/library.mjs";

import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { SHIP_PROPERTIES } from "../module/constants/ship-properties.mjs";
import {
  WEAPON_CLASSES,
  WEAPON_TYPES,
  DAMAGE_TYPES,
  ARMOR_PROPERTIES,
  GEAR_CATEGORIES,
  TOOL_CATEGORIES,
  DRUG_DELIVERY
} from "../module/constants/items.mjs";
import { AMMO_CATEGORIES } from "../module/constants/ammo.mjs";
import { ITEM_QUALITY } from "../module/constants/quality.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { BOOKS } from "../module/seed/organize.mjs";

// Соседний каталог-источник присутствует только в локальном монорепозитории разработчика;
// в автономном GitHub-клоне / CI проверяем внутренние библиотеки системы без него.
const SIBLING_CATALOG = path.resolve(import.meta.dirname, "../../warhammer-dbc-items-catalog/index.mjs");
const externalCatalog = fs.existsSync(SIBLING_CATALOG)
  ? await import(pathToFileURL(SIBLING_CATALOG).href)
  : null;
const ALL_ITEMS = externalCatalog?.ALL_ITEMS ?? null;
const ALL_VEHICLES = externalCatalog?.ALL_VEHICLES ?? null;

const ITEM_LIBRARIES = [
  ["AELDARI_WEAPONS", AELDARI_WEAPONS],
  ["MECHADENDRITE_WEAPONS", MECHADENDRITE_WEAPONS],
  ["IMPERIAL_WEAPONS", IMPERIAL_WEAPONS],
  ["IMPERIAL_ARMOR", IMPERIAL_ARMOR],
  ["IMPERIAL_GEAR", IMPERIAL_GEAR],
  ["AELDARI_ARMOR", AELDARI_ARMOR],
  ["AMMO_LIBRARY", AMMO_LIBRARY],
  ["POWER_ARMOUR_SYSTEMS", POWER_ARMOUR_SYSTEMS],
  ["ARMOR_MODS_LIBRARY", ARMOR_MODS_LIBRARY],
  ["WEAPON_MODS_LIBRARY", WEAPON_MODS_LIBRARY],
  ["GEAR_LIBRARY", GEAR_LIBRARY],
  ["TOOLS_LIBRARY", TOOLS_LIBRARY],
  ["CHEMISTRY_LIBRARY", CHEMISTRY_LIBRARY],
  ["IMPLANT_LIBRARY", IMPLANT_LIBRARY],
  ["SHIP_COMPONENTS", SHIP_COMPONENTS],
  ["SHIP_EQUIPMENT", SHIP_EQUIPMENT],
  ["SMALL_CRAFT", SMALL_CRAFT],
  ["VEHICLE_EQUIPMENT", VEHICLE_EQUIPMENT],
  ["VEHICLE_WEAPONS", VEHICLE_WEAPONS],
  ["NL_WEAPONS", NL_WEAPONS],
  ["NL_ARMOR_MODS", NL_ARMOR_MODS],
  ["NL_GEAR", NL_GEAR],
  ["NL_SHIP_COMPONENTS", NL_SHIP_COMPONENTS]
];

const VALID_ITEM_TYPES = new Set(Object.keys(SYSTEM_DEFAULTS.Item || {}));
const VALID_BOOKS = new Set(Object.keys(BOOKS));
const VALID_ARMOR_TYPES = new Set(["simple", "flak", "mesh", "carapace", "power", "aspect", "drukhari"]);
const VALID_DAMAGE_SUBTYPES = new Set(["", "Cr", "Fr", "El", "Fl", "Ls", "Tx"]);
const HTML_TAG_RE = /<[a-z][\s\S]*>/i;

const normText = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const cleanCatalogName = (name, type) => {
  let n = String(name ?? "").trim().replace(/^R:\s*[–\-]\s*\|\s*/i, "");
  if (type === "component") n = n.replace(/\s*\[Корпуса \/ [^\]]+\]$/, "");
  return n;
};

function isPlainObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function collectInvalidNumbers(val, prefix, out) {
  if (typeof val === "number") {
    if (!Number.isFinite(val)) out.push(`${prefix}=${String(val)}`);
    return;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) collectInvalidNumbers(val[i], `${prefix}[${i}]`, out);
    return;
  }
  if (val && typeof val === "object") {
    for (const [k, sub] of Object.entries(val)) {
      collectInvalidNumbers(sub, `${prefix}.${k}`, out);
    }
  }
}

test("1. Количества библиотек и 0 потерянных записей из warhammer-dbc-items-catalog", () => {
  assert.ok(GEAR_LIBRARY.length >= 285, `GEAR_LIBRARY.length=${GEAR_LIBRARY.length} < 285`);
  assert.ok(VEHICLE_WEAPONS.length >= 241, `VEHICLE_WEAPONS.length=${VEHICLE_WEAPONS.length} < 241`);
  assert.ok(VEHICLE_EQUIPMENT.length >= 94, `VEHICLE_EQUIPMENT.length=${VEHICLE_EQUIPMENT.length} < 94`);
  assert.ok(IMPLANT_LIBRARY.length >= 271, `IMPLANT_LIBRARY.length=${IMPLANT_LIBRARY.length} < 271`);
  assert.ok(VEHICLE_LIBRARY.length >= 105, `VEHICLE_LIBRARY.length=${VEHICLE_LIBRARY.length} < 105`);
  assert.equal(SMALL_CRAFT.length, 17, `SMALL_CRAFT.length=${SMALL_CRAFT.length} !== 17`);

  if (!ALL_ITEMS || !ALL_VEHICLES) return;

  const liveByTypeName = new Set();
  for (const [, arr] of ITEM_LIBRARIES) {
    for (const item of arr) {
      liveByTypeName.add(`${item.type || ""}|${normText(item.name)}`);
    }
  }
  const liveShieldNames = new Set([...SHIELD_COMPENDIUM, ...ELDAR_SHIELDS].map(s => normText(s.name)));

  // Позиции старого каталога 1-й редакции, намеренно переименованные или перенесённые в профильные библиотеки
  // в Книге Трона Revised (гл. V и гл. VIII).
  const REVISED_SUPERSEDED = new Set([
    // Гл. VIII:
    "loyalists|weapon|Дротикомёт",      // → Дротикомёт Вененум / Venenum Dartcaster
    "loyalists|weapon|Щит-Плита",       // дубликат Slabshield в основном каталоге
    "loyalists|armor|Вратинская Броня", // дубликат Vratine Armour в основном каталоге
    "loyalists|armor|Мк X Гравис",      // дубликат Mk X Gravis в основном каталоге
    // Гл. V (Анти-варп, Серые Рыцари и Дредрыцарь Немезида — переименованы или разнесены по профильным библиотекам):
    "toad-psyker|weapon|Psychotroke / Психотронная",                  // → Психотроковая граната / Psychotroke Grenade
    "toad-psyker|weapon|Heavy Psycannon / Тяжёлая Психопушка",        // → Тяжёлая псипушка / Heavy Psycannon
    "toad-psyker|weapon|Gatling Psilencer / Гатлинг-Псиглушитель",    // → Гатлинг-псиленсер / Gatling Psylencer
    "toad-psyker|weapon|Heavy Incinerator / Тяжёлый Испепелитель",    // → Тяжёлый инсинератор / Heavy Incinerator
    "toad-psyker|armor|Nemesis Dreadknight / Немезис Дредноут Рыцарь",// → Дредрыцарь Немезида / Nemesis Dreadknight
    "toad-psyker|gear|Simulacrum Nullifcatus / Симулякрум Нуллифкатус",// → Симулякр Нуллификатус / Simulacrum Nullificatus
    "toad-psyker|gear|Empyreal Lance / Эмпирийное Копье",             // → Эмпирейское Копьё / Empyreal Lance (gear + weapon)
    "toad-psyker|gear|Psi-Tracker / Психический Трекер",              // → Пси-трекер / Psi-Tracker (gear + weapon)
    "toad-psyker|gear|Phase-Steel / Фазовое Железо",                  // → Фазовая Сталь / Phase-Steel
    "toad-psyker|gear|Purgatus / Пургатус",                           // → ammo-library.mjs
    "toad-psyker|gear|Nullbot / Нульболт",                            // → ammo-library.mjs (Nullbolt / Нульболт)
    "toad-psyker|gear|Noctic Shield / Ноктиковый Щит",                // → weapon-mods-library.mjs
    "toad-psyker|gear|Old Nemesis Pattern / Старый Паттерн Немезис Оружия", // → weapon-mods-library.mjs
    "toad-psyker|gear|Psi-Booster / Пси-Усилитель",                   // → implants.mjs (PSYBERNETICS)
    "toad-psyker|gear|Hexagrammic Wards / Гексаграммические Обереги", // → armor-mods-library.mjs
    "toad-psyker|gear|Pentagrammic Wards / Пентаграммические Обереги",// → armor-mods-library.mjs
    "toad-psyker|gear|Aegis Modification / Модификация Эгида",        // → armor-mods-library.mjs
    "toad-psyker|gear|Icon of Just / Икона Правосудия",               // → shields.mjs (Icon of the Just)
    "toad-psyker|gear|Aegis Pattern / Паттерн Эгида",                 // → vehicle-equipment.mjs
    "toad-psyker|gear|Vortimer Pattern / Паттерн Вортимер",           // → vehicle-equipment.mjs
    "toad-psyker|gear|Blessed / Благословенная",                      // → vehicle-equipment.mjs
    "toad-psyker|gear|Truesilver Armour / Истинносеребренная Броня",  // → vehicle-equipment.mjs
    "toad-psyker|gear|Warp Stabilization Field / Поле Стабилизации Варпа", // → vehicle-equipment.mjs
    // Дедуплицированные записи «Книги Техники Аэльдари» (v0.5.0):
    "aeldari-tech|weapon|Disintegration Cannon / Дезинтегратор",       // → Disintegrator Cannon / Дезинтегратор
    "aeldari-tech|weapon|Pulse-Disintegration / Импульсный Дезинтегратор", // → Pulse Disintegrators / Импульсные Дезинтеграторы
    "aeldari-tech|vehicleGear|Джетбайк Раптор (Друкхари)",             // → Джетбайк Раптор
    "aeldari-tech|vehicleGear|Рассеивающий Щит (Экзодиты)",            // → Рассеивающий Щит
    // Переименованное оружие техники «Книги Техники Аэльдари» (обновление Google Doc):
    'aeldari-tech|weapon|"Firestorm" Scatter Laser / Рассеивающий Лазер "Огнешторм"', // → "Firestorm" Scatter Laser / Рассеивающий Лазер "Огненный Шторм"
    "aeldari-tech|weapon|Deathshroud Cannon / Пушка Покрова Смерти",   // → Deathshroud Cannon / Пушка Саван Смерти
    "aeldari-tech|weapon|Twin Doomweaver / Сдвоенный Ткач Рока",       // → Twin Doomweaver / Сдвоенный Прядильщик Рока
    "aeldari-tech|weapon|Twin Pulse Laser / Сдвоенный Импульсный Лазер", // → Twin Phoenix Pulse Laser / Сдвоенный Импульсный Лазер Феникса
    "aeldari-tech|weapon|Voidspinner Array / Матрица Пустоткача",      // → Voidspinner Array / Матрица Пустотного Прядильщика
    // Дедуплицированные/некнижные записи «Книги Аэльдари» и «Ответвлений» (v0.5.6):
    "aeldari|weapon|Каэла Менша Шхелве, Песнь Кроваворукого",          // → Каэла Менша Шхелве
    "aeldari|weapon|Swooping Hawk Grenade Pack / Набор Гранат Пикирующие Ястреба", // → Набор Гранат Пикирующих Ястребов
    "aeldari|weapon|Haywire Rocket / ЭМИ Ракета",                      // → Ракета: ЭМИ
    "aeldari|weapon|Shadow–Wave Grenade / Теневолн",                   // → Теневолн
    "aeldari-branches|armor|Голо-Костюм",                              // → Голокостюм (Dathedi)
    "aeldari|gear|Banshee Mask / Маска Воющей Баньши",                 // → The Banshee Helmet / Шлем Баньши
    "aeldari|gear|Swooping Hawk Wings / Спектральные Крылья Ястребов", // → Spectral Wings / Спектральные Крылья
    "aeldari|gear|Mandiblasters / Мандибластеры Скорпионов",           // → Мандибластеры (оружие)
    "aeldari|gear|Wraithbone Singing Conduit / Резонатор Костопевца",  // некнижный предмет (tabletop)
    "aeldari|gear|Firesabre Focus / Фокус Пламенного Клинка",          // некнижный предмет (tabletop)
    "aeldari|gear|Cameleoline Cloak (Eldar) / Плащ-Хамелеон Следопыта",// некнижный предмет (tabletop)
    "aeldari|gear|Starlight Visor / Визор Звёздного Света",            // некнижный предмет (tabletop)
    "aeldari|gear|Soul-Seeker Compass / Компас Искателя Душ",          // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Warding / Руны Охранения",                  // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Clarity / Руны Ясности",                    // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Shielding / Руны Щита",                     // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Focus / Руны Сосредоточения",               // некнижный предмет (tabletop)
    "aeldari|gear|Runes of the Spirit / Руны Духа",                    // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Khaine / Руны Кхейна",                      // → Rune of Khaine / Руна Кхейна
    "aeldari|gear|Runes of Isha / Руны Иши",                           // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Vaul / Руны Ваула",                         // некнижный предмет (tabletop)
    "aeldari|gear|Runes of Asuryan / Руны Азуриана",                   // → Rune of Asurya / Руна Асурии
    "aeldari|gear|Runes of Kurnous / Руны Курноуса",                   // некнижный предмет (tabletop)
    "aeldari-branches|gear|Nightmare Doll / Кукла Кошмаров",           // → Nightmare Doll / Кошмарная Кукла
    "aeldari-branches|gear|Soul-Trap / Ловушка Душ",                   // → Soul-Trap / Душелов
    "aeldari-branches|gear|Knightsbane / Погибель Рыцарей (Яд)",       // → chemistry-library.mjs (Knightsbane / Погибель Рыцарей, R3)
    "aeldari-branches|gear|Phantasm Grenade Launcher / Гранатомёт Фантазм", // → Гранатомёт Фантазм (оружие)
    "aeldari-branches|gear|Combat Drugs Dispenser / Инъектор Боевых Наркотиков", // → Commorite Stimm-Rack / Комморитский Стим-Блок
    "aeldari-branches|gear|Webway Portal Generator / Портативный Портал Паутины", // → Webway Portal / Портал Паутины
    "aeldari-branches|gear|Flip Belt / Пояс Прыгуна Арлекина",         // → Geirgilath / Арлекинский Ремень Кувырков
    "aeldari-branches|gear|Holo-Suit / Голо-Костюм Арлекина",          // → Голокостюм (Dathedi)
    "aeldari-branches|gear|Mask of Secrets / Маска Тайн Арлекина",      // → Маска Секретов (броня)
    // Заменённая реликвия Liber Noctis DarkCore v3 (v0.7.0):
    "nightlords|weapon|Коготь Последней Ночи"                           // → «Милосердие» и «Прощение» (NL_WEAPONS_OBSOLETE)
  ]);

  const missingItems = [];
  for (const catItem of ALL_ITEMS) {
    const key = `${catItem._book}|${catItem.type}|${catItem.name}`;
    if (REVISED_SUPERSEDED.has(key)) continue;
    const cname = cleanCatalogName(catItem.name, catItem.type);
    if (catItem.type === "forcefield") {
      if (!liveShieldNames.has(normText(cname)) && !liveByTypeName.has(`forcefield|${normText(cname)}`)) {
        missingItems.push(key);
      }
    } else if (!liveByTypeName.has(`${catItem.type}|${normText(cname)}`)) {
      missingItems.push(key);
    }
  }
  assert.deepEqual(missingItems, [], `Потерянные предметы каталога (${missingItems.length}): ${missingItems.slice(0, 10).join("; ")}`);

  const liveVehicles = new Set(VEHICLE_LIBRARY.map(v => normText(v.name)));
  const missingVehicles = ALL_VEHICLES.filter(v => !liveVehicles.has(normText(v.name))).map(v => v.name);
  assert.deepEqual(missingVehicles, [], `Потерянная техника каталога: ${missingVehicles.join("; ")}`);
});

test("2. Базовая схема, типы, имена, книги, описания и отсутствие HTML/NaN/невалидных чисел", () => {
  const issues = [];

  for (const [libName, arr] of ITEM_LIBRARIES) {
    for (const item of arr) {
      const s = item?.system;
      const id = `${libName} -> ${item?.name ?? "<unnamed>"}`;

      if (!item?.type || item.type === "vehicleWeapon" || !VALID_ITEM_TYPES.has(item.type)) {
        issues.push(`${id}: invalid type=${JSON.stringify(item?.type)}`);
      }
      if (typeof item?.name !== "string" || !item.name.trim() || /^R:\s*[–\-]\s*\|/i.test(item.name)) {
        issues.push(`${id}: invalid name=${JSON.stringify(item?.name)}`);
      }
      if ("_book" in (item || {})) {
        issues.push(`${id}: leaked top-level _book=${JSON.stringify(item._book)}`);
      }
      if (!isPlainObj(s)) {
        issues.push(`${id}: missing system object`);
        continue;
      }

      const badNums = [];
      collectInvalidNumbers(s, "system", badNums);
      if (badNums.length) issues.push(`${id}: non-finite numbers: ${badNums.join(", ")}`);

      for (const tf of ["description", "notes", "effect", "benefit", "special", "aspects"]) {
        if (typeof s[tf] === "string" && HTML_TAG_RE.test(s[tf])) {
          issues.push(`${id}: HTML tag in system.${tf}=${JSON.stringify(s[tf].slice(0, 80))}`);
        }
      }

      if (typeof s.description !== "string" || !s.description.trim()) {
        issues.push(`${id}: empty system.description`);
      }
      if (!VALID_BOOKS.has(s.book)) {
        issues.push(`${id}: invalid system.book=${JSON.stringify(s.book)}`);
      }
    }
  }

  for (const [libName, arr] of [["SHIELD_COMPENDIUM", SHIELD_COMPENDIUM], ["ELDAR_SHIELDS", ELDAR_SHIELDS]]) {
    for (const sh of arr) {
      const id = `${libName} -> ${sh?.name ?? "<unnamed>"}`;
      if (typeof sh?.name !== "string" || !sh.name.trim() || /^R:\s*[–\-]\s*\|/i.test(sh.name)) {
        issues.push(`${id}: invalid name=${JSON.stringify(sh?.name)}`);
      }
      if ("_book" in (sh || {})) {
        issues.push(`${id}: leaked top-level _book=${JSON.stringify(sh._book)}`);
      }
      const badNums = [];
      collectInvalidNumbers(sh, "shield", badNums);
      if (badNums.length) issues.push(`${id}: non-finite numbers: ${badNums.join(", ")}`);
      if (typeof sh?.description !== "string" || !sh.description.trim() || HTML_TAG_RE.test(sh.description)) {
        issues.push(`${id}: invalid description=${JSON.stringify(sh?.description)}`);
      }
      if (!VALID_BOOKS.has(sh?.book)) {
        issues.push(`${id}: invalid book=${JSON.stringify(sh?.book)}`);
      }
    }
  }

  assert.deepEqual(issues, [], `Нарушения базовой схемы (${issues.length}):\n${issues.slice(0, 30).join("\n")}`);
});

test("3. Строгие enum-контракты, свойства, rangeBands, damage, типы полей и availability", () => {
  const issues = [];

  for (const [libName, arr] of ITEM_LIBRARIES) {
    for (const item of arr) {
      const s = item?.system || {};
      const id = `${libName}/${item?.type} -> ${item?.name}`;

      if (s.quality !== undefined && !ITEM_QUALITY[s.quality]) {
        issues.push(`${id}: invalid quality=${JSON.stringify(s.quality)}`);
      }

      if (s.availability !== undefined) {
        if (!Number.isInteger(s.availability) || s.availability < -5 || s.availability > 9) {
          issues.push(`${id}: invalid availability=${JSON.stringify(s.availability)}`);
        } else if (s.availability > 5 && !["core", "noctis", "throne"].includes(s.book)) {
          issues.push(`${id}: unexpected availability > 5 (${s.availability}) in book=${s.book}`);
        }
      }

      if (item.type === "weapon") {
        if (!WEAPON_CLASSES[s.weaponClass]) issues.push(`${id}: invalid weaponClass=${JSON.stringify(s.weaponClass)}`);
        if (s.weaponType === "vehicle" || !WEAPON_TYPES[s.weaponType]) {
          issues.push(`${id}: invalid weaponType=${JSON.stringify(s.weaponType)}`);
        }
        if (s.damageType === "explosive" || !DAMAGE_TYPES[s.damageType]) {
          issues.push(`${id}: invalid damageType=${JSON.stringify(s.damageType)}`);
        }
        if (s.damageSubtype !== undefined && !VALID_DAMAGE_SUBTYPES.has(s.damageSubtype)) {
          issues.push(`${id}: invalid damageSubtype=${JSON.stringify(s.damageSubtype)}`);
        }
        if (!Array.isArray(s.rangeBands)) {
          issues.push(`${id}: system.rangeBands must be Array, got ${typeof s.rangeBands}`);
        }
        if (typeof s.damage === "string" && s.damage.length > 0 && /\s/.test(s.damage)) {
          issues.push(`${id}: whitespace in system.damage=${JSON.stringify(s.damage)}`);
        }
        if (s.weaponProps !== undefined) {
          if (!Array.isArray(s.weaponProps)) {
            issues.push(`${id}: weaponProps not Array`);
          } else {
            for (const p of s.weaponProps) {
              if (!isPlainObj(p) || !WEAPON_PROPERTIES[p.key]) {
                issues.push(`${id}: invalid weaponProp=${JSON.stringify(p)}`);
              }
            }
          }
        }
      }

      if (item.type === "weaponMod" && s.effects?.addProps !== undefined) {
        for (const p of s.effects.addProps) {
          if (!isPlainObj(p) || !WEAPON_PROPERTIES[p.key]) {
            issues.push(`${id}: invalid weaponMod.effects.addProps entry=${JSON.stringify(p)}`);
          }
        }
      }

      if (item.type === "ammo") {
        if (s.ammoCategory === "special" || !AMMO_CATEGORIES[s.ammoCategory]) {
          issues.push(`${id}: invalid ammoCategory=${JSON.stringify(s.ammoCategory)}`);
        }
        if (s.properties !== undefined) {
          for (const p of s.properties) {
            if (!isPlainObj(p) || !WEAPON_PROPERTIES[p.key]) {
              issues.push(`${id}: invalid ammo.properties entry=${JSON.stringify(p)}`);
            }
          }
        }
      }

      if (item.type === "armor") {
        if (!VALID_ARMOR_TYPES.has(s.armorType)) {
          issues.push(`${id}: invalid armorType=${JSON.stringify(s.armorType)}`);
        }
        if (s.properties !== undefined) {
          for (const p of s.properties) {
            if (typeof p !== "string" || !ARMOR_PROPERTIES[p]) {
              issues.push(`${id}: invalid armor.properties entry=${JSON.stringify(p)}`);
            }
          }
        }
      }

      if (item.type === "armorMod" && s.effects?.addProps !== undefined) {
        for (const p of s.effects.addProps) {
          if (typeof p !== "string" || !ARMOR_PROPERTIES[p]) {
            issues.push(`${id}: invalid armorMod.effects.addProps entry=${JSON.stringify(p)}`);
          }
        }
      }

      if (item.type === "gear") {
        if (s.gearCategory === "rune" || s.gearCategory === "general" || !GEAR_CATEGORIES[s.gearCategory]) {
          issues.push(`${id}: invalid gearCategory=${JSON.stringify(s.gearCategory)}`);
        }
        if (s.worn !== undefined && typeof s.worn !== "string") {
          issues.push(`${id}: gear.worn must be string, got ${typeof s.worn} (${JSON.stringify(s.worn)})`);
        }
      }

      if (item.type === "tool") {
        if (!TOOL_CATEGORIES[s.toolCategory]) {
          issues.push(`${id}: invalid toolCategory=${JSON.stringify(s.toolCategory)}`);
        }
      }

      if (item.type === "drug") {
        if (s.deliveryMethod === "Жидкость" || s.deliveryMethod === "oral" || !DRUG_DELIVERY[s.deliveryMethod]) {
          issues.push(`${id}: invalid deliveryMethod=${JSON.stringify(s.deliveryMethod)}`);
        }
        if (s.addiction !== undefined && !isPlainObj(s.addiction)) {
          issues.push(`${id}: drug.addiction must be plain object, got ${typeof s.addiction}`);
        }
      }

      if (item.type === "implant") {
        if (s.installed !== undefined && typeof s.installed !== "string") {
          issues.push(`${id}: implant.installed must be string, got ${typeof s.installed}`);
        }
        if (!isPlainObj(s.effects)) {
          issues.push(`${id}: implant.effects must be plain object, got ${Array.isArray(s.effects) ? "array" : typeof s.effects}`);
        }
      }

      if (item.type === "component" && s.shipProps !== undefined) {
        for (const p of s.shipProps) {
          if (!isPlainObj(p) || !SHIP_PROPERTIES[p.key]) {
            issues.push(`${id}: invalid component.shipProps entry=${JSON.stringify(p)}`);
          }
        }
      }
    }
  }

  for (const [libName, arr] of [["SHIELD_COMPENDIUM", SHIELD_COMPENDIUM], ["ELDAR_SHIELDS", ELDAR_SHIELDS]]) {
    for (const sh of arr) {
      const id = `${libName} -> ${sh?.name}`;
      if (!SHIELD_NATURES[sh.shieldNature]) issues.push(`${id}: invalid shieldNature=${JSON.stringify(sh.shieldNature)}`);
      if (!SHIELD_TYPES[sh.shieldType]) issues.push(`${id}: invalid shieldType=${JSON.stringify(sh.shieldType)}`);
      if (!Number.isInteger(sh.availability) || sh.availability < -5 || sh.availability > 5) {
        issues.push(`${id}: invalid availability=${JSON.stringify(sh.availability)}`);
      }
    }
  }

  assert.deepEqual(issues, [], `Нарушения контрактов схемы (${issues.length}):\n${issues.slice(0, 30).join("\n")}`);
});

test("4. Точечные регрессии: техника Аэльдари, броня/гранаты/оружие корбука, артефакты Друкхари, МЛА и корпуса", () => {
  // 9 орудий техники Аэльдари/Друкхари сохранили профили техники (не пехотные)
  const expectedVehRanges = {
    "Bright Lance / Сияющее Копье": 800,
    "Scatter Laser / Рассеивающий Лазер": 500,
    "Starcannon / Звездная Пушка": 500,
    "Pulse Laser / Импульсный Лазер": 600,
    "Shuriken Cannon / Сюрикен Пушка": 300,
    "Eldar Rocket Launcher / Эльдарская Ракетница": 500,
    "Dragon’s Breath Flamer / Огнемет Драконьего Дыхания": 60,
    "Heavy Dragon’s Breath Flamer / Тяжелый Огнемет Драконьего Дыхания": 80
  };
  for (const [name, expectedRange] of Object.entries(expectedVehRanges)) {
    const found = VEHICLE_WEAPONS.filter(w => w.name === name);
    assert.ok(found.length >= 1, `${name} должен присутствовать в VEHICLE_WEAPONS`);
    for (const w of found) {
      assert.equal(w.system.range, expectedRange, `${name}: ожидалась дальность ${expectedRange}`);
      assert.equal(w.system.weight, 0, `${name}: вес орудия техники не должен перезаписываться пехотным`);
    }
  }
  const disintegrator = VEHICLE_WEAPONS.find(w => w.name === "Disintegrator Cannon / Дезинтегратор");
  assert.ok(disintegrator, "Disintegrator Cannon / Дезинтегратор должен присутствовать в VEHICLE_WEAPONS");
  assert.ok(disintegrator.system.range >= 150 && disintegrator.system.range !== 250, `Disintegrator Cannon range=${disintegrator.system.range}`);
  assert.equal(disintegrator.system.weight, 0);

  // Мантия Смеющегося Бога & Броня Экзарха: AP >= 0 по всем 6 локациям
  for (const armorName of ["Мантия Смеющегося Бога", "Броня Экзарха"]) {
    const a = AELDARI_ARMOR.find(x => x.name === armorName);
    assert.ok(a, `${armorName} должна присутствовать в AELDARI_ARMOR`);
    for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
      assert.ok(a.system[loc] >= 0, `${armorName}.${loc}=${a.system[loc]} < 0`);
    }
  }

  // Прочие точечные правки оружия и техники
  const allInfantryWeapons = [...AELDARI_WEAPONS, ...MECHADENDRITE_WEAPONS, ...IMPERIAL_WEAPONS, ...NL_WEAPONS];
  const findW = (arr, name) => {
    const w = arr.find(x => x.name === name);
    assert.ok(w, `${name} не найден`);
    return w;
  };

  assert.equal(findW(allInfantryWeapons, "Граната: Ядовитая Осколкбомба").system.weight, 5);
  assert.equal(findW(VEHICLE_WEAPONS, "Psychic Lance / Психическое Копье").system.range, 300);
  assert.notEqual(findW(VEHICLE_WEAPONS, "Anvilus Heavy Autocannon / Тяжелая Автопушка Анвилус").system.special, "Very");
  assert.equal(findW(VEHICLE_WEAPONS, "Decimator Claw / Клешня Дециматора + Тяжелый Огнемет").system.weaponClass, "melee");

  // Исправления корбука
  assert.equal(findW(allInfantryWeapons, "Тяжёлый Болт Пистолет").system.penetration, 5);
  assert.equal(findW(allInfantryWeapons, "Тяжёлая Болт Винтовка").system.rof_semi, 3);
  const plasmaAstartes = findW(allInfantryWeapons, "Плазменный Пистолет (Астартес)");
  assert.equal(plasmaAstartes.system.penetration, 8);
  assert.equal(plasmaAstartes.system.magazineMax, 12);
  assert.equal(findW(allInfantryWeapons, "Нанитный Репликатор").system.damage, "2d10+3");
  assert.equal(findW(allInfantryWeapons, "Сейсмическая Пушка").system.magazineMax, 60);

  // Отсутствие утекшей дальности в availability (Ядовитый Пистолет R4 по Книге Аэльдари DOCX)
  assert.equal(findW(allInfantryWeapons, "Ядовитый Пистолет").system.availability, 4);
  assert.equal(findW(allInfantryWeapons, "Плюющийся Ядом").system.availability, 3);

  // 3 артефакта Друкхари имеют book === "aeldari-branches"
  for (const name of [
    "Vexator Mask / Маска Мучителя",
    "Parasite's Kiss / Поцелуй Паразита",
    "Helm of Spite / Шлем Злобы"
  ]) {
    const item = GEAR_LIBRARY.find(x => x.name === name);
    assert.ok(item, `${name} не найден в GEAR_LIBRARY`);
    assert.equal(item.system.book, "aeldari-branches", `${name}.system.book=${item.system.book}`);
  }

  // Все 17 SMALL_CRAFT имеют непустые описания без «Скорость: 0, Манёвренность: 0»
  assert.equal(SMALL_CRAFT.length, 17);
  for (const sc of SMALL_CRAFT) {
    assert.ok(typeof sc.system.description === "string" && sc.system.description.trim().length > 0, `${sc.name}: пустое описание`);
    assert.ok(!sc.system.description.includes("Скорость: 0, Манёвренность: 0"), `${sc.name}: утекло нулевое описание`);
  }

  // Дубликаты корпусов Опустошение и Голиаф сохраняют чистые имена без суффикса [Корпуса / ...]
  const allComponents = [...SHIP_COMPONENTS, ...SHIP_EQUIPMENT, ...NL_SHIP_COMPONENTS];
  assert.equal(allComponents.filter(c => c.name === "Опустошение").length, 2);
  assert.equal(allComponents.filter(c => c.name === "Голиаф").length, 2);
  for (const c of allComponents) {
    assert.ok(!/\[Корпуса \//.test(c.name), `${c.name}: содержит утекший суффикс [Корпуса / ...]`);
  }
});
