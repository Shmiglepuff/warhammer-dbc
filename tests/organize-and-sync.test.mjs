import test from "node:test";
import assert from "node:assert/strict";
import { BOOKS, normalizeBookKey, bookOf, nameSets } from "../module/seed/organize.mjs";
import { stripBookFolderPrefix } from "../module/sheets/character/creation.mjs";
import { applyCatalogOverlay } from "../module/constants/catalog/apply-catalog.mjs";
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
  "houserules"
];

test("BOOKS содержит все 12 канонических книг и normalizeBookKey нормализует ключи и алиасы", () => {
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

test("applyCatalogOverlay идемпотентен и сохраняет поля автоматизации Foundry", () => {
  const existingWeaponProps = [{ key: "tearing", rating: 0, rating2: 0 }];
  const existingOffProfile = { enabled: true, damage: "1d10+4" };
  const existingRig = { comfort: "normal", backSlot: true, slots: [{ size: "2x1", count: 2 }], magLocks: [] };
  const existingEffects = { charBonusStat: "int", charBonusValue: 5 };
  const existingShipProps = [{ key: "fast", rating: 1 }];
  const existingVehicleMount = { isMounted: true, operator: "gunner", mount: "turret", hArc: "360°" };

  // Используем реальный патченный предмет из каталога (Тяжёлый Болт Пистолет), но добавляем поля автоматизации
  const baseItems = [
    {
      name: "Тяжёлый Болт Пистолет",
      type: "weapon",
      system: {
        penetration: 4,
        damageType: "impact",
        weaponProps: existingWeaponProps,
        offProfile: existingOffProfile,
        vehicleMount: existingVehicleMount,
        slug: "custom-heavy-bolt-pistol"
      }
    },
    {
      name: "Mindstrike / Удар Разума",
      type: "weapon",
      system: {
        damageType: "explosive"
      }
    },
    {
      name: "Кастомная Разгрузка Тест",
      type: "gear",
      system: {
        rig: existingRig,
        linkedWeapon: "Linked Test Pistol",
        slug: "custom-rig"
      }
    },
    {
      name: "Кастомный Имплант Тест",
      type: "implant",
      system: {
        effects: existingEffects,
        linkedWeapon: "Linked Implant Claw",
        slug: "custom-implant"
      }
    },
    {
      name: "Кастомный Узел Корабля Тест",
      type: "component",
      system: {
        shipProps: existingShipProps
      }
    }
  ];

  const extra = [
    {
      name: "Новый Тестовый Предмет Оверлея",
      type: "gear",
      folder: ["Разное"],
      system: { book: "core", description: "Тест идемпотентности.", gearCategory: "misc" }
    }
  ];

  const once = applyCatalogOverlay(baseItems, { pack: "weapons", extra });
  const twice = applyCatalogOverlay(once, { pack: "weapons", extra });

  assert.equal(once.length, baseItems.length + 1);
  assert.equal(twice.length, once.length, "повторный вызов applyCatalogOverlay не должен дублировать extra");
  assert.equal(
    twice.filter(i => i.name === "Новый Тестовый Предмет Оверлея").length,
    1
  );

  const bolt = twice.find(i => i.name === "Тяжёлый Болт Пистолет");
  assert.equal(bolt.system.penetration, 5, "патч каталога должен обновлять незащищённые поля");
  assert.equal(bolt.system.book, "core");
  assert.deepEqual(bolt.system.weaponProps, existingWeaponProps);
  assert.deepEqual(bolt.system.offProfile, existingOffProfile);
  assert.deepEqual(bolt.system.vehicleMount, existingVehicleMount);
  assert.equal(bolt.system.slug, "custom-heavy-bolt-pistol");

  const mindstrike = twice.find(i => i.name === "Mindstrike / Удар Разума");
  assert.equal(mindstrike.system.damageType, "blast", "explosive должен нормализоваться в blast при патче");

  const rig = twice.find(i => i.name === "Кастомная Разгрузка Тест");
  assert.deepEqual(rig.system.rig, existingRig);
  assert.equal(rig.system.linkedWeapon, "Linked Test Pistol");
  assert.equal(rig.system.slug, "custom-rig");

  const imp = twice.find(i => i.name === "Кастомный Имплант Тест");
  assert.deepEqual(imp.system.effects, existingEffects);
  assert.equal(imp.system.linkedWeapon, "Linked Implant Claw");
  assert.equal(imp.system.slug, "custom-implant");

  const comp = twice.find(i => i.name === "Кастомный Узел Корабля Тест");
  assert.deepEqual(comp.system.shipProps, existingShipProps);
});
