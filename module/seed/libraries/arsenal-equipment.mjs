// module/seed/libraries/arsenal-equipment.mjs — сидер арсенала: оружие, боеприпасы, броня, щиты, узлы кораблей, техника и МЛА.
import { registerSeeder, seedMode } from "../runner.mjs";
import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, AMMO_SYNC_KEYS, ARMOR_SYNC_KEYS,
  SHIP_COMPONENT_SYNC_KEYS, SHIELD_SYNC_KEYS, CARGO_SYNC_KEYS, VE_SYNC_KEYS,
  VT_SYNC_KEYS, SC_SYNC_KEYS, seedLog,
  _diffSystemFields, _withSlug, _folderChainNames, _normalizeWantPath,
  _matchesWantPath, _ensureWeaponFolder, _unlockPack, _batchCreate, _batchUpdate
} from "./common.mjs";
import { seedItemPack } from "./pack-seeder.mjs";

const ARSENAL_WATCH_FILES = [
  "aeldari-armor.mjs", "aeldari-weapons.mjs", "imperial-arsenal.mjs",
  "aeldari-arsenal-ext.mjs", "aeldari-gear-ext.mjs", "drukhari-gear.mjs",
  "toad-extra.mjs", "ammo-library.mjs", "psychic-powers-library.mjs",
  "aeldari-psy-library.mjs", "data/libraries/aeldari-psy.json", "toad-psy-library.mjs", "data/libraries/toad-psy.json", "shields.mjs",
  "ship-components.mjs", "void-ship-tables.mjs", "void-warheads.mjs", "void-psychic.mjs", "ship-properties.mjs", "ship-cargo-catalog.mjs", "small-craft.mjs", "tech-powers-library.mjs", "tech-effects-compiler.mjs",
  "vehicle-equipment.mjs", "vehicle-traits.mjs", "vehicle-weapons-library.mjs",
  "aeldari-vehicles-book.mjs", "data/libraries/aeldari-vehicles-book.json", "houserule-daemon-shells.mjs", "death-cult.mjs", "mechanicum-arsenal.mjs",
  ...CATALOG_WATCH_FILES
];

function sysFromShield(s, isEldar = false) {
  const base = {
    shieldNature: s.shieldNature, shieldType: s.shieldType,
    ratingMin: s.ratingMin, ratingMax: s.ratingMax, overloadThreshold: s.overloadThreshold,
    isSpecialRating: s.isSpecialRating, currentRating: 0, equipped: false, status: "inactive",
    quality: "common", availability: s.availability, weight: s.weight, description: s.description,
    ...(s.drukhari !== undefined ? { drukhari: s.drukhari } : {}),
    ...(s.book !== undefined ? { book: s.book } : (isEldar ? { book: "aeldari" } : {})),
    ...(s.source !== undefined ? { source: s.source } : {}),
    ...(s.slug ? { slug: s.slug } : {})
  };
  const slug = base.slug || inferMechSlug({ name: s.name, type: "forcefield", system: base });
  if (slug) base.slug = slug;
  return base;
}

function veFolderPath(e) {
  const s = e.system || {};
  if (s.book === "houserules" || s.houserule === "daemonShells") return ["Хоумрулы", "Демонические Оболочки"];
  if (s.book === "throne") return ["Книга Трона"];
  if (s.book === "aeldari-tech") {
    const fArr = Array.isArray(e.folder) ? e.folder : [];
    if (fArr.some(seg => /Вариант/i.test(String(seg || ""))) || s.category === "exodite") return ["Книга Аэльдари: Техника", "Опции и Варианты"];
    if (s.category === "drukhari") return ["Книга Аэльдари: Техника", "Модификации Друкхари"];
    return ["Книга Аэльдари: Техника", "Модификации Аэльдари"];
  }
  return ["DoomBC Machines"];
}

async function seedShipComponentsPack(SHIP_COMPONENTS, SHIP_EQUIPMENT) {
  const pack = game.packs.get("warhammer-dbc.ship-components");
  if (!pack) throw new Error("Компендиум 'ship-components' не найден.");
  if (!seedMode.sync) {
    const index = await pack.getIndex();
    const idxCount = new Map(), libCount = new Map();
    for (const e of index) idxCount.set(e.name, (idxCount.get(e.name) || 0) + 1);
    for (const c of [...SHIP_COMPONENTS, ...SHIP_EQUIPMENT]) libCount.set(c.name, (libCount.get(c.name) || 0) + 1);
    if ([...libCount].every(([name, need]) => (idxCount.get(name) || 0) >= need)) return;
  }

  await _unlockPack(pack);
  const docs = await pack.getDocuments();
  const byName = new Map(docs.map(d => [d.name, d]));
  const byVoidId = new Map(docs.filter(d => d.system?.voidId).map(d => [d.system.voidId, d]));
  const cache = {}, toAdd = [], toUpdate = [], usedShip = new Set();

  for (const c of SHIP_COMPONENTS) {
    const path = _normalizeWantPath(c.folder);
    const twins = SHIP_COMPONENTS.filter(x => x.name === c.name).length > 1;
    const ex = byVoidId.get(c.system.voidId) || (twins
      ? (docs.find(d => d.name === c.name && !usedShip.has(d.id) && _matchesWantPath(pack, d, path))
         || docs.find(d => d.name === c.name && !usedShip.has(d.id) && _folderChainNames(pack, d.folder).at(-1) === path.at(-1)))
      : byName.get(c.name));
    if (ex) {
      usedShip.add(ex.id);
      if (seedMode.sync) {
        const upd = { _id: ex.id };
        if (path.length && !_matchesWantPath(pack, ex, path)) upd.folder = await _ensureWeaponFolder(pack, path, cache);
        _diffSystemFields(ex.system, c.system, SHIP_COMPONENT_SYNC_KEYS, upd);
        if (c.system.weapon?.wType === "torpedo" && (ex.system.weapon?.damage || "") !== "") upd["system.weapon.damage"] = "";
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
    } else {
      toAdd.push({ name: c.name, type: c.type, img: c.img, folder: await _ensureWeaponFolder(pack, path, cache), system: c.system });
    }
  }

  for (const e of SHIP_EQUIPMENT) {
    const path = _normalizeWantPath(e.folder);
    const ex = byVoidId.get(e.system.voidId) || byName.get(e.name);
    if (!ex) {
      toAdd.push({ name: e.name, type: e.type, img: e.img, folder: await _ensureWeaponFolder(pack, path, cache), system: e.system });
    } else if (seedMode.sync) {
      const upd = { _id: ex.id };
      if (path.length && !_matchesWantPath(pack, ex, path)) upd.folder = await _ensureWeaponFolder(pack, path, cache);
      _diffSystemFields(ex.system, e.system, CARGO_SYNC_KEYS, upd);
      if (Object.keys(upd).length > 1) toUpdate.push(upd);
    }
  }

  if (toAdd.length) { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
  if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
  if (toAdd.length || toUpdate.length) seedLog(`Warhammer DBC | Корабельные узлы/снаряжение: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);

  if (seedMode.sync) {
    const legacyFolders = (pack.folders?.contents ?? []).filter(f => /^(Орудия|Корпуса)\s+—\s+/.test(f.name));
    if (legacyFolders.length) {
      const legacyIds = new Set(legacyFolders.map(f => f.id));
      const staleIds = (await pack.getDocuments()).filter(d => legacyIds.has(d.folder?.id)).map(d => d.id);
      if (staleIds.length) { await Item.deleteDocuments(staleIds, { pack: pack.collection }); seedMode.changed += staleIds.length; }
      for (const f of legacyFolders) await f.delete();
      seedLog(`Warhammer DBC | Корабельные узлы: удалено плоских папок ${legacyFolders.length}, устаревших узлов ${staleIds.length}.`);
    }
  }
}

/** Последовательная заливка паков снаряжения/оружия/кораблей/техники в рамках сидера "arsenal". */
export async function seedArsenalEquipment() {
  const [
    { AELDARI_ARMOR }, { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS }, { IMPERIAL_WEAPONS, IMPERIAL_ARMOR },
    { AMMO_LIBRARY }, { ELDAR_SHIELDS, SHIELD_COMPENDIUM, SHIELD_NATURES }, { SHIP_COMPONENTS, SHIP_EQUIPMENT },
    { SMALL_CRAFT }, { VEHICLE_EQUIPMENT }, { VEHICLE_TRAITS }, { VEHICLE_WEAPONS }, { DEATH_CULT_WEAPONS },
    { MECHANICUM_WEAPONS, MECHANICUM_ARMOR }
  ] = await Promise.all([
    import("../../constants/aeldari-armor.mjs"), import("../../constants/aeldari-weapons.mjs"),
    import("../../constants/imperial-arsenal.mjs"), import("../../constants/ammo-library.mjs"),
    import("../../constants/shields.mjs"), import("../../constants/ship-components.mjs"),
    import("../../constants/small-craft.mjs"), import("../../constants/vehicle-equipment.mjs"),
    import("../../constants/vehicle-traits.mjs"), import("../../constants/vehicle-weapons-library.mjs"),
    import("../../constants/death-cult.mjs"), import("../../constants/mechanicum-arsenal.mjs")
  ]);

  const failures = [];
  const run = async (tag, fn) => {
    try { await fn(); } catch (e) { console.error(`Warhammer DBC | ${tag}:`, e); failures.push(e); }
  };

  await run("Библиотека оружия", () => seedItemPack({
    packId: "warhammer-dbc.weapons", label: "Оружие",
    items: [...AELDARI_WEAPONS, ...MECHADENDRITE_WEAPONS, ...IMPERIAL_WEAPONS, ...DEATH_CULT_WEAPONS, ...MECHANICUM_WEAPONS],
    syncKeys: WEAPON_SYNC_KEYS, defaultType: "weapon", applyRenames: true, pruneDuplicates: true,
    getSystem: (w) => _withSlug(w, w.type || "weapon")
  }));

  await run("Библиотека боеприпасов", () => seedItemPack({
    packId: "warhammer-dbc.ammunition", label: "Боеприпасы",
    items: AMMO_LIBRARY, syncKeys: AMMO_SYNC_KEYS, typeKey: "ammo"
  }));

  await run("Библиотека брони", () => seedItemPack({
    packId: "warhammer-dbc.armor", label: "Броня",
    items: [...AELDARI_ARMOR, ...IMPERIAL_ARMOR, ...MECHANICUM_ARMOR],
    syncKeys: ARMOR_SYNC_KEYS, defaultType: "armor",
    getSystem: (a) => _withSlug(a, a.type || "armor"),
    syncExtra: (doc, want, upd) => {
      const s = doc.system || {};
      if (want.ablative !== undefined && (s.ablative?.max ?? 0) !== (want.ablative?.max ?? 0)) {
        upd["system.ablative.max"] = want.ablative.max ?? 0;
        if ((s.ablative?.max ?? 0) === 0 && (s.ablative?.value ?? 0) === 0) {
          upd["system.ablative.value"] = want.ablative.value ?? want.ablative.max ?? 0;
        }
      }
    }
  }));

  const shieldEntries = [
    ...SHIELD_COMPENDIUM.map(s => ({ s, path: [SHIELD_NATURES[s.shieldNature] || "Прочие"], isEldar: false })),
    ...ELDAR_SHIELDS.map(s => ({ s, path: ["Азуриане"], isEldar: true }))
  ];
  await run("Библиотека щитов", () => seedItemPack({
    packId: "warhammer-dbc.shields", label: "Щиты", items: shieldEntries,
    syncKeys: SHIELD_SYNC_KEYS, defaultType: "forcefield",
    getName: (e) => e.s.name, getType: () => "forcefield", getImg: (e) => e.s.img,
    getPath: (e) => e.path, getSystem: (e) => sysFromShield(e.s, e.isEldar)
  }));

  await run("Библиотека корабельных узлов", () => seedShipComponentsPack(SHIP_COMPONENTS, SHIP_EQUIPMENT));

  await run("Библиотека снаряжения техники", () => seedItemPack({
    packId: "warhammer-dbc.vehicle-equipment", label: "Снаряжение техники",
    items: VEHICLE_EQUIPMENT, syncKeys: VE_SYNC_KEYS, typeKey: "vehicleGear",
    getPath: veFolderPath, getSystem: (e) => _withSlug(e, "vehicleGear")
  }));

  await run("Библиотека орудий техники", () => seedItemPack({
    packId: "warhammer-dbc.vehicle-weapons", label: "Орудия техники",
    items: VEHICLE_WEAPONS, syncKeys: [...WEAPON_SYNC_KEYS, "vehicleMount"],
    defaultType: "weapon", applyRenames: true, pruneDuplicates: true,
    getSystem: (w) => _withSlug(w, w.type || "weapon")
  }));

  await run("Библиотека черт техники", () => seedItemPack({
    packId: "warhammer-dbc.vehicle-traits", label: "Черты техники",
    items: VEHICLE_TRAITS, syncKeys: VT_SYNC_KEYS, typeKey: "vehicleTrait",
    useFolders: false, applyRenames: true, pruneDuplicates: true, ensureEffects: true
  }));

  await run("Библиотека малых судов", () => seedItemPack({
    packId: "warhammer-dbc.small-craft", label: "Малые суда",
    items: SMALL_CRAFT, syncKeys: SC_SYNC_KEYS
  }));

  if (failures.length) throw failures[0];
}

export function registerArsenalSeeder(afterEquipment = null) {
  registerSeeder("arsenal", ARSENAL_WATCH_FILES, async () => {
    if (!game.user.isGM) return;
    await seedArsenalEquipment();
    if (typeof afterEquipment === "function") await afterEquipment();
  });
}
