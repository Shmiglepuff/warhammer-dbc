import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BOOKS, normalizeBookKey, bookOf, nameSets } from "../module/seed/organize.mjs";
import { stripBookFolderPrefix } from "../module/sheets/character/creation.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";

const CANONICAL_BOOKS = [
  "core",
  "throne",
  "noctis",
  "void",
  "aeldari",
  "aeldari-branches",
  "aeldari-tech",
  "toad",
  "machines",
  "mechanicum",
  "deathcult",
  "necrons",
  "houserules"
];

test("BOOKS содержит все 13 канонических книг и normalizeBookKey нормализует ключи и алиасы", () => {
  assert.deepEqual(Object.keys(BOOKS), CANONICAL_BOOKS);

  for (const key of CANONICAL_BOOKS) {
    assert.equal(normalizeBookKey(key), key);
    assert.equal(normalizeBookKey(`  ${key.toUpperCase()}  `), key);
  }

  assert.equal(normalizeBookKey("loyalists"), "throne");
  assert.equal(normalizeBookKey("nightlords"), "noctis");
  assert.equal(normalizeBookKey("toad-psyker"), "toad");
  assert.equal(normalizeBookKey("void-ships"), "void");
  assert.equal(normalizeBookKey("aeldari-tech"), "aeldari-tech");
  assert.equal(normalizeBookKey("houserule"), "houserules");
  assert.equal(normalizeBookKey("hr"), "houserules");
  assert.equal(normalizeBookKey("хоумрулы"), "houserules");
  assert.equal(normalizeBookKey("death-cult"), "deathcult");
  assert.equal(normalizeBookKey("mechanicum"), "mechanicum");
  assert.equal(normalizeBookKey("механикум"), "mechanicum");
  assert.equal(normalizeBookKey("сервиторы"), "mechanicum");
  assert.equal(normalizeBookKey("liber aeternum"), "necrons");
  assert.equal(normalizeBookKey("некроны"), "necrons");

  assert.equal(normalizeBookKey("unknown-book"), "");
  assert.equal(normalizeBookKey(""), "");
  assert.equal(normalizeBookKey(null), "");
  assert.equal(normalizeBookKey(undefined), "");
});

test("bookOf соблюдает приоритет system.book, источников и не допускает кросс-пак коллизий", async () => {
  const sets = await nameSets();

  // 1. Явный system.book (включая алиасы) побеждает всё, даже drukhari/source/root/pack
  assert.equal(
    bookOf(
      { name: "X", type: "gear", system: { book: "loyalists", drukhari: true, source: "Книга Пустоты" } },
      "vehicle-weapons",
      "DoomBC Machines",
      sets
    ),
    "throne"
  );
  assert.equal(
    bookOf(
      { name: "Y", type: "weapon", system: { book: "core", drukhari: true } },
      "weapons",
      "Друкхари",
      sets
    ),
    "core"
  );

  // 2. Друкхари → aeldari-branches
  assert.equal(
    bookOf({ name: "Splinter Rifle", type: "weapon", system: { drukhari: true } }, "weapons", "", sets),
    "aeldari-branches"
  );
  assert.equal(
    bookOf({ name: "Some Relic", type: "gear", system: { source: "Книга Аэльдари: Ответвления (Друкхари)" } }, "gear", "", sets),
    "aeldari-branches"
  );
  assert.equal(
    bookOf({ name: "Haemonculus Tool", type: "tool", system: {} }, "tools", "Друкхари", sets),
    "aeldari-branches"
  );

  // 3. Кросс-пак изоляция по type::name: Teleport Homer (tool) → core, Teleport Calibration (talent) → throne;
  //    Regeneration (psychicPower) → core, (trait) → noctis
  assert.equal(
    bookOf({ name: "Teleport Homer / Телепортационный Маяк", type: "tool", system: {} }, "tools", "", sets),
    "core"
  );
  assert.equal(
    bookOf({ name: "Teleport Calibration / Калибровка Телепортариума", type: "talent", system: {} }, "talents", "", sets),
    "throne"
  );
  assert.equal(
    bookOf({ name: "Regeneration / Регенерация", type: "psychicPower", system: {} }, "psychic-powers", "", sets),
    "core"
  );
  assert.equal(
    bookOf({ name: "Regeneration (1) / Регенерация (1)", type: "trait", system: {} }, "traits", "", sets),
    "noctis"
  );

  // 4. Книжные пометки в тексте/корне/паке
  assert.equal(
    bookOf({ name: "Void Talent", type: "talent", system: { source: "Книга Пустоты" } }, "talents", "", sets),
    "void"
  );
  assert.equal(
    bookOf({ name: "Machine Gun", type: "weapon", system: { source: "DoomBC Machines" } }, "weapons", "", sets),
    "machines"
  );
  assert.equal(
    bookOf({ name: "Falcon Turret", type: "weapon", system: { source: "Книга Аэльдари: Техника" } }, "vehicle-weapons", "", sets),
    "aeldari-tech"
  );
  assert.equal(
    bookOf({ name: "Questor / Квестор", type: "vehicle", system: { houserule: "daemonShells" } }, "vehicles", "", sets),
    "houserules"
  );
  assert.equal(
    bookOf({ name: "Цветение", type: "disease", system: { book: "houserules", houserule: "expandedDiseases" } }, "diseases", "", sets),
    "houserules"
  );
});

test("stripBookFolderPrefix снимает ведущую папку любой из 11 книг и не трогает обычные категории", () => {
  for (const title of Object.values(BOOKS)) {
    assert.deepEqual(stripBookFolderPrefix([title, "Оружие", "Пистолеты"]), ["Оружие", "Пистолеты"]);
    assert.deepEqual(stripBookFolderPrefix([title.toUpperCase(), "Подпапка"]), ["Подпапка"]);
  }
  assert.deepEqual(stripBookFolderPrefix(["Имперское", "Астартес"]), ["Имперское", "Астартес"]);
  assert.deepEqual(stripBookFolderPrefix([]), []);
  assert.deepEqual(stripBookFolderPrefix(null), []);
});

test("SYSTEM_DEFAULTS.Item объявляет book и source на всех предметах каталога и поля импланта", () => {
  const catalogedItemTypes = [
    "weapon",
    "weaponMod",
    "ammo",
    "armor",
    "armorMod",
    "forcefield",
    "gear",
    "drug",
    "tool",
    "implant",
    "component",
    "smallCraft",
    "vehicleGear"
  ];
  for (const t of catalogedItemTypes) {
    const def = SYSTEM_DEFAULTS.Item[t];
    assert.ok(def, `SYSTEM_DEFAULTS.Item.${t} должен существовать`);
    assert.equal(typeof def.book, "string", `SYSTEM_DEFAULTS.Item.${t}.book должен быть строкой`);
    assert.equal(typeof def.source, "string", `SYSTEM_DEFAULTS.Item.${t}.source должен быть строкой`);
  }

  const imp = SYSTEM_DEFAULTS.Item.implant;
  assert.ok("availability" in imp, "implant.availability должен быть объявлен");
  assert.ok("weight" in imp, "implant.weight должен быть объявлен");
  assert.ok("linkedWeapon" in imp, "implant.linkedWeapon должен быть объявлен");
  assert.equal(typeof imp.availability, "number");
  assert.equal(typeof imp.weight, "number");
  assert.equal(typeof imp.linkedWeapon, "string");
});

test("патч-оверлей module/constants/catalog/ удалён, а правки запечены напрямую в библиотеки", () => {
  const catalogDir = path.resolve(import.meta.dirname, "../module/constants/catalog");
  assert.equal(fs.existsSync(catalogDir), false, "module/constants/catalog/ не должен существовать");

  const bolt = AELDARI_WEAPONS.find(i => i.name === "Тяжёлый Болт Пистолет");
  assert.ok(bolt, "Тяжёлый Болт Пистолет должен присутствовать в AELDARI_WEAPONS");
  assert.equal(bolt.system.penetration, 5);
  assert.equal(bolt.system.book, "core");
  assert.ok(Array.isArray(bolt.system.rangeBands));

  const mindstrike = AELDARI_WEAPONS.find(i => i.name === "Mindstrike / Удар Разума");
  assert.ok(mindstrike, "Mindstrike / Удар Разума должен присутствовать в AELDARI_WEAPONS");
  assert.equal(mindstrike.system.damageType, "blast");
});
