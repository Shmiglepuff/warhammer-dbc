// tests/audit-fixes-0923.test.mjs
// Регрессионные тесты по итогам аудита системы и привязок механик:
//  • детекция неалиасированных Dialog.confirm / Dialog.prompt в validate-system.mjs;
//  • отсутствие опечаток и дублей в chemistry/armor-mods/weapon-mods/vehicle-traits;
//  • строгий инвариант RENAMES ↔ ITEM_RENAMES ↔ исходные библиотеки (без петель переименования);
//  • world-sync миграция всех переименованных предметов на актёрах (включая условные друкхарские оружия);
//  • защита _fillModLibrary и seedItemPack от дублирования, условные переименования и детерминированный выбор каноничного документа;
//  • границы eager-бандла (necrons/boot, derived/ship, ship-sheet, context-vitals-sensors).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { scanV14Readiness } from "../tools/validate-system.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { VEHICLE_TRAITS } from "../module/constants/vehicle-traits.mjs";
import { VEHICLE_WEAPONS } from "../module/constants/vehicle-weapons-library.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { IMPERIAL_WEAPONS } from "../module/constants/imperial-arsenal.mjs";
import { DEATH_CULT_WEAPONS } from "../module/constants/death-cult.mjs";
import { MECHANICUM_WEAPONS } from "../module/constants/mechanicum-arsenal.mjs";
import { NL_WEAPONS, NL_ARMOR_MODS, NL_GEAR } from "../module/constants/nightlords-library.mjs";
import { NECRON_WEAPONS, NECRON_GRENADES, NECRON_WEAPON_MODS, NECRON_ARTIFACTS } from "../module/constants/necrons/arsenal.mjs";
import { gearNameRu } from "../module/constants/gear-localization.mjs";
import { RENAMES, CONDITIONAL_RENAMES } from "../module/seed/libraries/sync-keys.mjs";
import { seedMode } from "../module/seed/runner.mjs";
import { _fillModLibrary } from "../module/seed/libraries/fill-mod-library.mjs";
import { seedItemPack } from "../module/seed/libraries/pack-seeder.mjs";
import { _rankCanonicalDocs } from "../module/seed/libraries/pack-ops.mjs";
import { ITEM_RENAMES } from "../module/seed/world-sync/config.mjs";
import { loadCanonicalCatalog } from "../module/seed/world-sync/catalog.mjs";
import { resolveCanonicalItem, diffItemPatch } from "../module/seed/world-sync/match-diff.mjs";
import { planActorSync } from "../module/seed/world-sync/plan.mjs";
import { normSyncName, enHalf, ruHalf } from "../module/seed/world-sync/utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("validate-system scanV14Readiness flags raw Dialog.confirm/prompt but allows WhDialog alias", () => {
  const res = scanV14Readiness([
    { relPath: "module/bad.mjs", content: "async function x(){ await Dialog.confirm({ title: 'a' }); await Dialog.prompt({ title: 'b' }); }" },
    { relPath: "module/good.mjs", content: "import { WhDialog as Dialog } from './helpers/dialog.mjs';\nasync function y(){ await Dialog.confirm({ title: 'a' }); }" }
  ]);
  assert.equal(res.rawNewDialog, 2);
  assert.deepEqual(res.rawNewDialogFiles, [{ file: "module/bad.mjs", count: 2 }]);
  assert.equal(res.whDialog, 1);
});

test("Source libraries have fixed typos, EN/RU Mono symmetry, and strict RENAMES <-> ITEM_RENAMES parity", () => {
  const chemNames = CHEMISTRY_LIBRARY.map(x => x.name);
  assert.ok(!chemNames.includes("Wyerder / Вирдитель"), "Wyerder duplicate must be removed");
  assert.ok(chemNames.includes("Wyrder / Виридитель"));
  assert.ok(!chemNames.includes("Slaught / Тиск (Slaught)"));
  assert.ok(chemNames.includes("Slaught / Тиск"));
  assert.ok(!chemNames.includes("Barkweed Juice / Корольсовый Сок"));
  assert.ok(chemNames.includes("Barkweed Juice / Сок Коровника"));
  assert.equal(new Set(chemNames).size, chemNames.length, "CHEMISTRY_LIBRARY must have unique names");

  const amNames = ARMOR_MODS_LIBRARY.map(x => x.name);
  assert.ok(!amNames.includes("Ообтековые Ячейки"));
  assert.ok(amNames.includes("Ублек-Ячейки"));

  const wmNames = WEAPON_MODS_LIBRARY.map(x => x.name);
  assert.ok(!wmNames.includes("Mono"));
  assert.ok(!wmNames.includes("Монозаточка / Mono"));
  assert.ok(wmNames.includes("Mono / Монозаточка"));
  assert.equal(enHalf("Mono / Монозаточка"), "mono");
  assert.equal(ruHalf("Mono / Монозаточка"), "монозаточка");
  assert.equal(gearNameRu("Mono / Монозаточка"), "Монозаточка");

  const vtNames = VEHICLE_TRAITS.map(x => x.name);
  assert.ok(!vtNames.includes("Атоматические Щиты / Atomantic Shielding"));
  assert.ok(vtNames.includes("Атомантические Щиты / Atomantic Shielding"));

  // Строгий инвариант: для всех безусловных RENAMES:
  //  1) старое имя НЕ существует в библиотеке (иначе бесконечная петля rename -> delete -> recreate);
  //  2) целевое имя СУЩЕСТВУЕТ в библиотеке;
  //  3) та же пара переименования присутствует в ITEM_RENAMES для world-sync актёров.
  const libByPack = {
    "warhammer-dbc.weapons": new Set([
      ...AELDARI_WEAPONS, ...MECHADENDRITE_WEAPONS, ...IMPERIAL_WEAPONS,
      ...DEATH_CULT_WEAPONS, ...MECHANICUM_WEAPONS, ...NL_WEAPONS,
      ...NECRON_WEAPONS, ...NECRON_GRENADES
    ].map(x => x.name)),
    "warhammer-dbc.vehicle-weapons": new Set(VEHICLE_WEAPONS.map(x => x.name)),
    "warhammer-dbc.chemistry": new Set(CHEMISTRY_LIBRARY.map(x => x.name)),
    "warhammer-dbc.armor-mods": new Set([...ARMOR_MODS_LIBRARY, ...NL_ARMOR_MODS].map(x => x.name)),
    "warhammer-dbc.weapon-mods": new Set([...WEAPON_MODS_LIBRARY, ...NECRON_WEAPON_MODS].map(x => x.name)),
    "warhammer-dbc.vehicle-traits": new Set(VEHICLE_TRAITS.map(x => x.name)),
    "warhammer-dbc.gear": new Set([...GEAR_LIBRARY, ...NL_GEAR, ...NECRON_ARTIFACTS].map(x => x.name))
  };
  const packToWorldType = {
    "warhammer-dbc.weapons": "weapon",
    "warhammer-dbc.vehicle-weapons": "weapon",
    "warhammer-dbc.chemistry": "drug",
    "warhammer-dbc.armor-mods": "armorMod",
    "warhammer-dbc.weapon-mods": "weaponMod",
    "warhammer-dbc.vehicle-traits": "vehicleTrait",
    "warhammer-dbc.gear": "gear"
  };
  for (const [packId, map] of Object.entries(RENAMES)) {
    const names = libByPack[packId];
    assert.ok(names, `Unknown pack in RENAMES: ${packId}`);
    const worldMap = ITEM_RENAMES[packToWorldType[packId]] || {};
    for (const [oldName, newName] of Object.entries(map)) {
      assert.ok(!names.has(oldName), `RENAMES[${packId}] oldName "${oldName}" still exists in library (would loop on sync)`);
      assert.ok(names.has(newName), `RENAMES[${packId}] target "${newName}" missing from library`);
      assert.equal(worldMap[normSyncName(oldName)], newName, `ITEM_RENAMES.${packToWorldType[packId]} missing parity for "${oldName}" -> "${newName}"`);
    }
  }
  assert.ok(CONDITIONAL_RENAMES["warhammer-dbc.weapons"]["Бласт Пистолет"]);
  assert.ok(CONDITIONAL_RENAMES["warhammer-dbc.weapons"]["Гекатрийский Клинок"]);
});

test("world-sync cleanly resolves and renames all migrated items on live actors without breaking Imperial weapons", async () => {
  const catalog = await loadCanonicalCatalog({ forceReload: true });

  const cases = [
    ["armorMod", "Ообтековые Ячейки", "Ублек-Ячейки", "character"],
    ["weaponMod", "Mono", "Mono / Монозаточка", "character"],
    ["weaponMod", "Монозаточка / Mono", "Mono / Монозаточка", "character"],
    ["drug", "Wyerder / Вирдитель", "Wyrder / Виридитель", "character"],
    ["drug", "Slaught / Тиск (Slaught)", "Slaught / Тиск", "character"],
    ["drug", "Barkweed Juice / Корольсовый Сок", "Barkweed Juice / Сок Коровника", "character"],
    ["vehicleTrait", "Атоматические Щиты / Atomantic Shielding", "Атомантические Щиты / Atomantic Shielding", "vehicle"],
    ["gear", "Медкит Эльдар / Eldar Medkit", "Eldar Medkit / Медкит Эльдар", "character"],
    ["gear", "Водоросли (Корм Экзодитов) / Exodite Algae Feed", "Exodite Algae Feed / Водоросли (Корм Экзодитов)", "character"],
    ["gear", "Вокс-Бусина Друкхари / Drukhari Vox-Bead", "Drukhari Vox-Bead / Вокс-Бусина Друкхари", "character"],
    ["gear", "Вокс-Бусина Эльдар / Eldar Vox-Bead", "Eldar Vox-Bead / Вокс-Бусина Эльдар", "character"],
    ["gear", "Медкит Друкхари / Drukhari Medkit", "Drukhari Medkit / Медкит Друкхари", "character"]
  ];

  for (const [type, oldName, wantName, actorType] of cases) {
    const item = { id: `i_${type}`, type, name: oldName, system: {} };
    const hit = resolveCanonicalItem(item, catalog, { actorType });
    assert.ok(hit, `Expected canonical match for [${type}] "${oldName}"`);
    assert.equal(hit.canonical.name, wantName);
    assert.equal(hit.renamed, true);
    const patch = diffItemPatch(item, hit.canonical, { renameName: hit.renamed });
    assert.ok(patch && patch.upd.name === wantName, `Expected rename patch to "${wantName}"`);
  }

  // Имперский «Бласт Пистолет» остаётся имперским, а друкхарский мигрирует в «Бласт Пистолет (Друкхари)».
  const impBlast = resolveCanonicalItem({ id: "w_imp", type: "weapon", name: "Бласт Пистолет", system: { drukhari: false } }, catalog);
  assert.ok(impBlast);
  assert.equal(impBlast.canonical.name, "Бласт Пистолет");
  assert.equal(impBlast.renamed, false);

  const druBlast = resolveCanonicalItem({ id: "w_dru", type: "weapon", name: "Бласт Пистолет", system: { drukhari: true } }, catalog);
  assert.ok(druBlast);
  assert.equal(druBlast.canonical.name, "Бласт Пистолет (Друкхари)");
  assert.equal(druBlast.renamed, true);

  // Реальный сценарий актёра-техники (Контемптор): переименовывает черту, сохраняя рейтинг 40.
  const dreadPlan = planActorSync({
    name: "Контемптор",
    type: "vehicle",
    system: {},
    items: [
      { _id: "vt_atom", type: "vehicleTrait", name: "Атоматические Щиты / Atomantic Shielding", system: { hasRating: true, rating: 40, effects: { deflectorShield: true } } }
    ]
  }, catalog);
  const vtUpd = dreadPlan.itemUpdates.find(u => u._id === "vt_atom");
  assert.ok(vtUpd);
  assert.equal(vtUpd.name, "Атомантические Щиты / Atomantic Shielding");
  assert.equal("system.rating" in vtUpd, false, "Instance rating 40 must be preserved");
});

function createMockPack(collection, initialDocs, initialFolders) {
  const folders = initialFolders.map(f => ({ ...f }));
  const docs = initialDocs.map(d => ({ ...d, system: structuredClone(d.system || {}) }));
  let seq = 1;
  const pack = {
    collection,
    documentName: "Item",
    locked: false,
    maxFolderDepth: 3,
    folders: { contents: folders },
    async configure(opts) { if ("locked" in opts) this.locked = !!opts.locked; },
    async getIndex() { return docs.map(d => ({ _id: d.id, name: d.name })); },
    async getDocuments() { return [...docs]; }
  };
  const ItemMock = {
    async createDocuments(list) {
      for (const raw of list) {
        const id = `new_${seq++}`;
        docs.push({ id, _id: id, ...structuredClone(raw) });
      }
    },
    async updateDocuments(list) {
      for (const u of list) {
        const doc = docs.find(d => d.id === u._id);
        if (!doc) continue;
        for (const [k, v] of Object.entries(u)) {
          if (k === "_id") continue;
          if (k.startsWith("system.")) {
            doc.system[k.slice(7)] = v;
          } else {
            doc[k] = v;
          }
        }
      }
    },
    async deleteDocuments(ids) {
      const drop = new Set(ids);
      for (let i = docs.length - 1; i >= 0; i--) {
        if (drop.has(docs[i].id)) docs.splice(i, 1);
      }
    }
  };
  const FolderMock = {
    async create(data) {
      const f = { id: `fld_${seq++}`, name: data.name, folder: data.folder ? { id: data.folder } : null };
      folders.push(f);
      return f;
    },
    async deleteDocuments(ids) {
      const drop = new Set(ids);
      for (let i = folders.length - 1; i >= 0; i--) {
        if (drop.has(folders[i].id)) folders.splice(i, 1);
      }
    }
  };
  return { pack, docs, folders, ItemMock, FolderMock };
}

test("_fillModLibrary moves relocated items instead of cloning and prunes surplus duplicates on sync", async () => {
  const prevGame = globalThis.game;
  const prevItem = globalThis.Item;
  const prevFolder = globalThis.Folder;
  const prevSync = seedMode.sync;
  const prevChanged = seedMode.changed;

  try {
    const { pack, docs, ItemMock, FolderMock } = createMockPack(
      "warhammer-dbc.weapon-mods",
      [
        // Relocated item currently in folder "f_other" (still an active library folder!)
        { id: "d_move", name: "Гарда Духа", type: "weaponMod", folder: "f_other", system: { description: "old", modGroup: "materials", book: "aeldari" } },
        // Old renamed item + pre-existing canonical duplicate copy
        { id: "d_mono_old", name: "Mono", type: "weaponMod", img: "icons/svg/item-bag.svg", folder: "f_mat", system: { description: "mono", modGroup: "materials", book: "core" }, _stats: { modifiedTime: 100 } },
        { id: "d_mono_canon", name: "Mono / Монозаточка", type: "weaponMod", img: "systems/warhammer-dbc/assets/item-icons/weaponmod.svg", folder: "f_mat", system: { description: "mono", modGroup: "materials", book: "core" }, _stats: { modifiedTime: 200 } },
        // Custom user item with foreign source must be preserved
        { id: "d_custom", name: "Гарда Духа", type: "weaponMod", folder: "f_other", system: { description: "hb", source: "homebrew-custom" } },
        // Legitimate item living in f_other
        { id: "d_stay", name: "Молот", type: "weaponMod", folder: "f_other", system: { description: "ok", modGroup: "blunt", book: "core" } }
      ],
      [
        { id: "f_other", name: "Дробящее", folder: null },
        { id: "f_blades", name: "Клинки", folder: null },
        { id: "f_mat", name: "Материалы", folder: null }
      ]
    );
    globalThis.game = { packs: new Map([[pack.collection, pack]]), settings: { get: () => false } };
    globalThis.Item = ItemMock;
    globalThis.Folder = FolderMock;
    seedMode.sync = true;
    seedMode.changed = 0;

    const library = [
      { name: "Гарда Духа", type: "weaponMod", folder: "Клинки", system: { description: "new", modGroup: "blades", book: "aeldari" } },
      { name: "Mono / Монозаточка", type: "weaponMod", folder: "Материалы", system: { description: "mono", modGroup: "materials", book: "core" } },
      { name: "Молот", type: "weaponMod", folder: "Дробящее", system: { description: "ok", modGroup: "blunt", book: "core" } }
    ];

    await _fillModLibrary("warhammer-dbc.weapon-mods", library, { pruneDuplicates: true });

    // Гарда Духа was moved (not cloned), while foreign-source homebrew copy survived
    const gardas = docs.filter(d => d.name === "Гарда Духа");
    assert.equal(gardas.length, 2);
    const officialGarda = gardas.find(d => d.id === "d_move");
    assert.ok(officialGarda, "Original doc should be moved rather than duplicated");
    assert.equal(officialGarda.folder, "f_blades");
    assert.ok(gardas.some(d => d.id === "d_custom"), "Foreign-source item must not be pruned");

    // Mono renamed -> merged with Mono / Монозаточка and canonical copy wins deterministically
    const monos = docs.filter(d => d.name === "Mono / Монозаточка");
    assert.equal(monos.length, 1);
    assert.equal(monos[0].id, "d_mono_canon", "Pre-existing canonical doc must survive over renamed legacy duplicate");
    assert.equal(docs.filter(d => d.name === "Mono").length, 0);
  } finally {
    globalThis.game = prevGame;
    globalThis.Item = prevItem;
    globalThis.Folder = prevFolder;
    seedMode.sync = prevSync;
    seedMode.changed = prevChanged;
  }
});

test("seedItemPack preserves Imperial Blast Pistol while conditionally migrating legacy Drukhari Blast Pistol", async () => {
  const prevGame = globalThis.game;
  const prevItem = globalThis.Item;
  const prevFolder = globalThis.Folder;
  const prevSync = seedMode.sync;
  const prevChanged = seedMode.changed;

  try {
    const { pack, docs, ItemMock, FolderMock } = createMockPack(
      "warhammer-dbc.weapons",
      [
        { id: "w_imp_id", name: "Бласт Пистолет", type: "weapon", folder: "f_imp", system: { drukhari: false, book: "core", damage: "2d10+6" } },
        { id: "w_dru_legacy", name: "Бласт Пистолет", type: "weapon", folder: "f_dru", system: { drukhari: true, book: "aeldari-branches", damage: "2d10+7" } },
        { id: "w_dru_canon", name: "Бласт Пистолет (Друкхари)", type: "weapon", folder: "f_dru", system: { drukhari: true, book: "aeldari-branches", damage: "2d10+7" }, _stats: { modifiedTime: 500 } }
      ],
      [
        { id: "f_imp", name: "Имперское", folder: null },
        { id: "f_dru", name: "Друкхари", folder: null }
      ]
    );
    globalThis.game = { packs: new Map([[pack.collection, pack]]), settings: { get: () => false } };
    globalThis.Item = ItemMock;
    globalThis.Folder = FolderMock;
    seedMode.sync = true;
    seedMode.changed = 0;

    await seedItemPack({
      packId: "warhammer-dbc.weapons",
      label: "Оружие",
      items: [
        { name: "Бласт Пистолет", type: "weapon", folder: ["Имперское"], system: { drukhari: false, book: "core", damage: "2d10+6" } },
        { name: "Бласт Пистолет (Друкхари)", type: "weapon", folder: ["Друкхари"], system: { drukhari: true, book: "aeldari-branches", damage: "2d10+7" } }
      ],
      syncKeys: ["drukhari", "book", "damage"],
      defaultType: "weapon",
      applyRenames: true,
      pruneDuplicates: true
    });

    assert.equal(docs.length, 2);
    const imp = docs.find(d => d.name === "Бласт Пистолет");
    const dru = docs.find(d => d.name === "Бласт Пистолет (Друкхари)");
    assert.ok(imp && imp.id === "w_imp_id", "Imperial Blast Pistol must keep its original _id and never be renamed");
    assert.ok(dru && dru.id === "w_dru_canon", "Canonical Drukhari Blast Pistol must survive while legacy Drukhari duplicate is pruned");
  } finally {
    globalThis.game = prevGame;
    globalThis.Item = prevItem;
    globalThis.Folder = prevFolder;
    seedMode.sync = prevSync;
    seedMode.changed = prevChanged;
  }
});

test("seedItemPack renames and prunes surplus duplicate copies on sync with deterministic canonical ranking", async () => {
  const prevGame = globalThis.game;
  const prevItem = globalThis.Item;
  const prevFolder = globalThis.Folder;
  const prevSync = seedMode.sync;
  const prevChanged = seedMode.changed;

  try {
    const { pack, docs, ItemMock, FolderMock } = createMockPack(
      "warhammer-dbc.vehicle-traits",
      [
        { id: "vt1", name: "Атоматические Щиты / Atomantic Shielding", type: "vehicleTrait", img: "icons/svg/item-bag.svg", system: { description: "old" }, _stats: { modifiedTime: 999 } },
        { id: "vt2", name: "Атомантические Щиты / Atomantic Shielding", type: "vehicleTrait", img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg", system: { description: "new" }, _stats: { modifiedTime: 200 } }
      ],
      []
    );
    globalThis.game = { packs: new Map([[pack.collection, pack]]), settings: { get: () => false } };
    globalThis.Item = ItemMock;
    globalThis.Folder = FolderMock;
    seedMode.sync = true;
    seedMode.changed = 0;

    await seedItemPack({
      packId: "warhammer-dbc.vehicle-traits",
      label: "Черты техники",
      items: [{ name: "Атомантические Щиты / Atomantic Shielding", type: "vehicleTrait", system: { description: "canonical" } }],
      syncKeys: ["description"],
      typeKey: "vehicleTrait",
      useFolders: false,
      applyRenames: true,
      pruneDuplicates: true
    });

    assert.equal(docs.length, 1);
    assert.equal(docs[0].id, "vt2", "Already-canonical doc must beat renamed legacy doc even if renamed had higher modifiedTime");
    assert.equal(docs[0].name, "Атомантические Щиты / Atomantic Shielding");
    assert.equal(docs[0].system.description, "canonical");

    // _rankCanonicalDocs prefers non-placeholder icon over icons/svg/ when both share canonical name & folder
    const ranked = _rankCanonicalDocs(pack, [
      { id: "a", img: "icons/svg/item-bag.svg", _stats: { modifiedTime: 500 } },
      { id: "b", img: "systems/warhammer-dbc/assets/item-icons/gear.svg", _stats: { modifiedTime: 100 } }
    ]);
    assert.equal(ranked[0].id, "b");
  } finally {
    globalThis.game = prevGame;
    globalThis.Item = prevItem;
    globalThis.Folder = prevFolder;
    seedMode.sync = prevSync;
    seedMode.changed = prevChanged;
  }
});

test("Eager boot boundaries keep necron console/protocols, ship-models, and wallet-ui out of static core", () => {
  const necronBoot = fs.readFileSync(path.join(ROOT, "module/necrons/boot.mjs"), "utf8");
  assert.doesNotMatch(necronBoot, /from\s+["']\.\/(?:console|protocols|effects|fields|draizen-migration)\.mjs["']/);

  const shipDerived = fs.readFileSync(path.join(ROOT, "module/data/derived/ship.mjs"), "utf8");
  const shipSheet = fs.readFileSync(path.join(ROOT, "module/sheets/ship-sheet.mjs"), "utf8");
  assert.doesNotMatch(shipDerived, /ship-tokens\.mjs|ship-models\.mjs/);
  assert.doesNotMatch(shipSheet, /ship-tokens\.mjs|ship-models\.mjs/);

  const vitalsCtx = fs.readFileSync(path.join(ROOT, "module/sheets/actor/context-vitals-sensors.mjs"), "utf8");
  assert.doesNotMatch(vitalsCtx, /wallet-ui\.mjs/);
});
