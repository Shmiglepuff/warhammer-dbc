// module/seed/libraries/arsenal-equipment.mjs — сидер арсенала: оружие, боеприпасы, броня, щиты, узлы кораблей, техника и МЛА.
import { registerSeeder, seedMode } from "../runner.mjs";
import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, ARMOR_SYNC_KEYS,
  SHIP_COMPONENT_SYNC_KEYS, seedLog,
  _diffSystemFields, _diffEffects, _withSlug, _folderChainNames,
  _normalizeWantPath, _matchesWantPath, _applyRenames,
  _ensureWeaponFolder, _unlockPack, _indexMissing, _batchCreate, _batchUpdate
} from "./common.mjs";

const ARSENAL_WATCH_FILES = [
  "aeldari-armor.mjs", "aeldari-weapons.mjs", "imperial-arsenal.mjs",
  "aeldari-arsenal-ext.mjs", "aeldari-gear-ext.mjs", "drukhari-gear.mjs",
  "toad-extra.mjs", "ammo-library.mjs", "psychic-powers-library.mjs",
  "aeldari-psy-library.mjs", "toad-psy-library.mjs", "shields.mjs",
  "ship-components.mjs", "small-craft.mjs", "tech-powers-library.mjs",
  "vehicle-equipment.mjs", "vehicle-traits.mjs", "vehicle-weapons-library.mjs",
  "aeldari-vehicles-book.mjs", "houserule-daemon-shells.mjs",
  ...CATALOG_WATCH_FILES
];

/** Последовательная заливка паков снаряжения/оружия/кораблей/техники в рамках сидера "arsenal". */
export async function seedArsenalEquipment() {
  const { AELDARI_ARMOR } = await import("../../constants/aeldari-armor.mjs");
  const { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } = await import("../../constants/aeldari-weapons.mjs");
  const { IMPERIAL_WEAPONS, IMPERIAL_ARMOR } = await import("../../constants/imperial-arsenal.mjs");
  const { AMMO_LIBRARY } = await import("../../constants/ammo-library.mjs");
  const { ELDAR_SHIELDS, SHIELD_COMPENDIUM, SHIELD_NATURES } = await import("../../constants/shields.mjs");
  const { SHIP_COMPONENTS, SHIP_EQUIPMENT } = await import("../../constants/ship-components.mjs");
  const { SMALL_CRAFT } = await import("../../constants/small-craft.mjs");
  const { VEHICLE_EQUIPMENT } = await import("../../constants/vehicle-equipment.mjs");
  const { VEHICLE_TRAITS } = await import("../../constants/vehicle-traits.mjs");
  const { VEHICLE_WEAPONS } = await import("../../constants/vehicle-weapons-library.mjs");
  const failures = [];

  // ── Оружие ──
  try {
    const pack = game.packs.get("warhammer-dbc.weapons");
    if (!pack) throw new Error("Компендиум 'weapons' не найден.");
    const allW = [...AELDARI_WEAPONS, ...MECHADENDRITE_WEAPONS, ...IMPERIAL_WEAPONS];
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, allW);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const w of missing) {
          const folderId = await _ensureWeaponFolder(pack, w.folder, cache);
          toAdd.push({ name: w.name, type: w.type, folder: folderId, system: _withSlug(w, w.type || "weapon") });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Оружие: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      await _applyRenames(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const w of allW) {
        const wantSys = _withSlug(w, w.type || "weapon");
        const doc = byName.get(w.name);
        if (doc) {
          const upd = { _id: doc.id };
          if (w.folder && !_matchesWantPath(pack, doc, w.folder)) {
            upd.folder = await _ensureWeaponFolder(pack, w.folder, cache);
          }
          _diffSystemFields(doc.system, wantSys, WEAPON_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
          continue;
        }
        const folderId = await _ensureWeaponFolder(pack, w.folder, cache);
        toAdd.push({ name: w.name, type: w.type, folder: folderId, system: wantSys });
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Оружие: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека оружия:", e); failures.push(e); }

  // ── Боеприпасы ──
  try {
    const pack = game.packs.get("warhammer-dbc.ammunition");
    if (!pack) throw new Error("Компендиум 'ammunition' не найден.");
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, AMMO_LIBRARY);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const a of missing) {
          const folderId = await _ensureWeaponFolder(pack, a.folder, cache);
          toAdd.push({ name: a.name, type: a.type, img: a.img, folder: folderId, system: a.system });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Боеприпасы: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      const SYNC = ["description", "weaponTypes", "ammoCategory", "rarity", "weight",
                    "availability", "attackMod", "damageMod", "damageDiceMod",
                    "damageTypeOverride", "penetrationMod", "rangeMod",
                    "rangeMultiplier", "special", "properties", "condMods",
                    "drukhari", "book", "source"];
      for (const a of AMMO_LIBRARY) {
        const ex = byName.get(a.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, a.folder, cache);
          toAdd.push({ name: a.name, type: a.type, img: a.img, folder: folderId, system: a.system });
          continue;
        }
        const upd = { _id: ex.id };
        if (a.folder && !_matchesWantPath(pack, ex, a.folder)) {
          upd.folder = await _ensureWeaponFolder(pack, a.folder, cache);
        }
        _diffSystemFields(ex.system, a.system, SYNC, upd);
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Боеприпасы: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека боеприпасов:", e); failures.push(e); }

  // ── Броня ──
  try {
    const pack = game.packs.get("warhammer-dbc.armor");
    if (!pack) throw new Error("Компендиум 'armor' не найден.");
    const allA = [...AELDARI_ARMOR, ...IMPERIAL_ARMOR];
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, allA);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const a of missing) {
          const folderId = await _ensureWeaponFolder(pack, a.folder, cache);
          toAdd.push({ name: a.name, type: a.type, folder: folderId, system: _withSlug(a, a.type || "armor") });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Броня: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const a of allA) {
        const w = _withSlug(a, a.type || "armor");
        const doc = byName.get(a.name);
        if (doc) {
          const s = doc.system || {};
          const upd = { _id: doc.id };
          if (a.folder && !_matchesWantPath(pack, doc, a.folder)) {
            upd.folder = await _ensureWeaponFolder(pack, a.folder, cache);
          }
          _diffSystemFields(s, w, ARMOR_SYNC_KEYS, upd);
          if (w.ablative !== undefined && (s.ablative?.max ?? 0) !== (w.ablative?.max ?? 0)) {
            upd["system.ablative.max"] = w.ablative.max ?? 0;
            if ((s.ablative?.max ?? 0) === 0 && (s.ablative?.value ?? 0) === 0) {
              upd["system.ablative.value"] = w.ablative.value ?? w.ablative.max ?? 0;
            }
          }
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
          continue;
        }
        const folderId = await _ensureWeaponFolder(pack, a.folder, cache);
        toAdd.push({ name: a.name, type: a.type, folder: folderId, system: w });
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Броня: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека брони:", e); failures.push(e); }

  // ── Силовые щиты ──
  try {
    const pack = game.packs.get("warhammer-dbc.shields");
    if (!pack) throw new Error("Компендиум 'shields' не найден.");
    await _unlockPack(pack);
    const SHIELD_SYNC_KEYS = [
      "description", "shieldNature", "shieldType", "ratingMin", "ratingMax",
      "overloadThreshold", "isSpecialRating", "availability", "weight",
      "drukhari", "book", "source", "slug"
    ];
    const sysFromShield = (s, isEldar = false) => {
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
    };
    const shieldEntries = [
      ...SHIELD_COMPENDIUM.map(s => ({ s, path: [SHIELD_NATURES[s.shieldNature] || "Прочие"], isEldar: false })),
      ...ELDAR_SHIELDS.map(s => ({ s, path: ["Азуриане"], isEldar: true }))
    ];
    const cache = {};
    if (!seedMode.sync) {
      const index    = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const toAdd = [];
      for (const { s, path, isEldar } of shieldEntries) {
        if (existing.has(s.name)) continue;
        const folderId = await _ensureWeaponFolder(pack, path, cache);
        toAdd.push({ name: s.name, type: "forcefield", folder: folderId, system: sysFromShield(s, isEldar) });
      }
      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Щиты: добавлено ${toAdd.length}.`);
      }
    } else {
      const docs = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const toAdd = [], toUpdate = [];
      for (const { s, path, isEldar } of shieldEntries) {
        const wantSys = sysFromShield(s, isEldar);
        const ex = byName.get(s.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, path, cache);
          toAdd.push({ name: s.name, type: "forcefield", folder: folderId, system: wantSys });
          continue;
        }
        const upd = { _id: ex.id };
        if (!_matchesWantPath(pack, ex, path)) {
          upd.folder = await _ensureWeaponFolder(pack, path, cache);
        }
        _diffSystemFields(ex.system, wantSys, SHIELD_SYNC_KEYS, upd);
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Щиты: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека щитов:", e); failures.push(e); }

  // ── Корабельные узлы ──
  try {
    const pack = game.packs.get("warhammer-dbc.ship-components");
    if (!pack) throw new Error("Компендиум 'ship-components' не найден.");
    let skipShips = false;
    if (!seedMode.sync) {
      const index = await pack.getIndex();
      const idxCount = new Map();
      for (const e of index) idxCount.set(e.name, (idxCount.get(e.name) || 0) + 1);
      const libCount = new Map();
      for (const c of [...SHIP_COMPONENTS, ...SHIP_EQUIPMENT]) libCount.set(c.name, (libCount.get(c.name) || 0) + 1);
      skipShips = true;
      for (const [name, need] of libCount) { if ((idxCount.get(name) || 0) < need) { skipShips = false; break; } }
    }
    if (!skipShips) {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      const usedShip = new Set();
      const CARGO_SYNC_KEYS = [
        "cargoType", "lc", "rarity", "baseRarity", "shipSupply",
        "xenos", "astartes", "price", "origin", "consignee",
        "description", "notes", "book", "source"
      ];
      for (const c of SHIP_COMPONENTS) {
        const path = _normalizeWantPath(c.folder);
        const twins = SHIP_COMPONENTS.filter(x => x.name === c.name).length > 1;
        const ex = twins
          ? (docs.find(d => d.name === c.name && !usedShip.has(d.id) && _matchesWantPath(pack, d, path))
             || docs.find(d => d.name === c.name && !usedShip.has(d.id) && _folderChainNames(pack, d.folder).at(-1) === path.at(-1)))
          : byName.get(c.name);
        if (ex) usedShip.add(ex.id);
        if (ex) {
          if (seedMode.sync) {
            const upd = { _id: ex.id };
            if (path.length && !_matchesWantPath(pack, ex, path)) {
              upd.folder = await _ensureWeaponFolder(pack, path, cache);
            }
            _diffSystemFields(ex.system, c.system, SHIP_COMPONENT_SYNC_KEYS, upd);
            if (c.system.weapon?.wType === "torpedo" && (ex.system.weapon?.damage || "") !== "") {
              upd["system.weapon.damage"] = "";
            }
            if (Object.keys(upd).length > 1) toUpdate.push(upd);
          }
        } else {
          const folderId = await _ensureWeaponFolder(pack, path, cache);
          toAdd.push({ name: c.name, type: c.type, img: c.img, folder: folderId, system: c.system });
        }
      }
      for (const e of SHIP_EQUIPMENT) {
        const path = _normalizeWantPath(e.folder);
        const ex = byName.get(e.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, path, cache);
          toAdd.push({ name: e.name, type: e.type, img: e.img, folder: folderId, system: e.system });
          continue;
        }
        if (seedMode.sync) {
          const upd = { _id: ex.id };
          if (path.length && !_matchesWantPath(pack, ex, path)) {
            upd.folder = await _ensureWeaponFolder(pack, path, cache);
          }
          _diffSystemFields(ex.system, e.system, CARGO_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
        }
      }

      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Корабельные узлы/снаряжение: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);

      if (seedMode.sync) {
        const legacyRe      = /^(Орудия|Корпуса)\s+—\s+/;
        const legacyFolders = (pack.folders?.contents ?? []).filter(f => legacyRe.test(f.name));
        if (legacyFolders.length) {
          const legacyIds = new Set(legacyFolders.map(f => f.id));
          const allDocs   = await pack.getDocuments();
          const staleIds  = allDocs.filter(d => legacyIds.has(d.folder?.id)).map(d => d.id);
          if (staleIds.length) {
            await Item.deleteDocuments(staleIds, { pack: pack.collection });
            seedMode.changed += staleIds.length;
          }
          for (const f of legacyFolders) await f.delete();
          seedLog(`Warhammer DBC | Корабельные узлы: удалено плоских папок ${legacyFolders.length}, устаревших узлов ${staleIds.length}.`);
        }
      }
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека корабельных узлов:", e); failures.push(e); }

  // ── Снаряжение техники ──
  try {
    const pack = game.packs.get("warhammer-dbc.vehicle-equipment");
    if (!pack) throw new Error("Компендиум 'vehicle-equipment' не найден.");
    const VE_SYNC_KEYS = [
      "availability", "description", "notes", "book", "source",
      "houserule", "category", "compatible", "effects"
    ];
    const veFolderPath = (e) => {
      const s = e.system || {};
      if (s.book === "houserules" || s.houserule === "daemonShells") return ["Хоумрулы", "Демонические Оболочки"];
      if (s.book === "throne") return ["Книга Трона"];
      if (s.book === "aeldari-tech") {
        const fArr = Array.isArray(e.folder) ? e.folder : [];
        const isVariant = fArr.some(seg => /Вариант/i.test(String(seg || "")));
        if (isVariant || s.category === "exodite") return ["Книга Аэльдари: Техника", "Опции и Варианты"];
        if (s.category === "drukhari") return ["Книга Аэльдари: Техника", "Модификации Друкхари"];
        return ["Книга Аэльдари: Техника", "Модификации Аэльдари"];
      }
      return ["DoomBC Machines"];
    };
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, VEHICLE_EQUIPMENT);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const e of missing) {
          const folderId = await _ensureWeaponFolder(pack, veFolderPath(e), cache);
          toAdd.push({ name: e.name, type: e.type, img: e.img, folder: folderId, system: e.system });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Снаряжение техники: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const e of VEHICLE_EQUIPMENT) {
        const wantPath = veFolderPath(e);
        const ex = byName.get(e.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, wantPath, cache);
          toAdd.push({ name: e.name, type: e.type, img: e.img, folder: folderId, system: e.system });
          continue;
        }
        const upd = { _id: ex.id };
        if (!_matchesWantPath(pack, ex, wantPath)) {
          upd.folder = await _ensureWeaponFolder(pack, wantPath, cache);
        }
        _diffSystemFields(ex.system, e.system, VE_SYNC_KEYS, upd);
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Снаряжение техники: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека снаряжения техники:", e); failures.push(e); }

  // ── Орудия техники ──
  try {
    const pack = game.packs.get("warhammer-dbc.vehicle-weapons");
    if (!pack) throw new Error("Компендиум 'vehicle-weapons' не найден.");
    const VW_SYNC_KEYS = [...WEAPON_SYNC_KEYS, "attackBonus", "vehicleMount"];
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, VEHICLE_WEAPONS);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const w of missing) {
          const folderId = await _ensureWeaponFolder(pack, w.folder, cache);
          toAdd.push({ name: w.name, type: w.type, img: w.img, folder: folderId, system: _withSlug(w, w.type || "weapon") });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Орудия техники: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const w of VEHICLE_WEAPONS) {
        const wantSys = _withSlug(w, w.type || "weapon");
        const ex = byName.get(w.name);
        if (ex) {
          const upd = { _id: ex.id };
          if (w.folder && !_matchesWantPath(pack, ex, w.folder)) {
            upd.folder = await _ensureWeaponFolder(pack, w.folder, cache);
          }
          _diffSystemFields(ex.system, wantSys, VW_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
          continue;
        }
        const folderId = await _ensureWeaponFolder(pack, w.folder, cache);
        toAdd.push({ name: w.name, type: w.type, img: w.img, folder: folderId, system: wantSys });
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Орудия техники: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека орудий техники:", e); failures.push(e); }

  // ── Черты техники ──
  try {
    const pack = game.packs.get("warhammer-dbc.vehicle-traits");
    if (!pack) throw new Error("Компендиум 'vehicle-traits' не найден.");
    const VT_SYNC_KEYS = [
      "description", "notes", "benefit", "availability",
      "hasRating", "rating", "ratingLabel", "hasRating2", "rating2", "hasRating3", "rating3",
      "book", "source", "effects"
    ];
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, VEHICLE_TRAITS);
      if (missing.length) {
        await _unlockPack(pack);
        const toAdd = missing.map(t => ({ name: t.name, type: t.type, img: t.img, system: t.system }));
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Черты техники: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const toAdd = [], toUpdate = [];
      for (const t of VEHICLE_TRAITS) {
        const ex = byName.get(t.name);
        if (!ex) { toAdd.push({ name: t.name, type: t.type, img: t.img, system: t.system }); continue; }
        const upd = { _id: ex.id };
        _diffSystemFields(ex.system, t.system, VT_SYNC_KEYS, upd);
        if (!("system.effects" in upd) && _diffEffects(ex.system?.effects, t.system?.effects)) {
          upd["system.effects"] = t.system.effects;
        }
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Черты техники: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека черт техники:", e); failures.push(e); }

  // ── Малые суда (МЛА) ──
  try {
    const pack = game.packs.get("warhammer-dbc.small-craft");
    if (!pack) throw new Error("Компендиум 'small-craft' не найден.");
    const SC_SYNC_KEYS = [
      "cr", "crAlt", "spd", "squadronSize", "craftKind", "props",
      "description", "notes", "faction", "rarity", "role", "book", "source"
    ];
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, SMALL_CRAFT);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const c of missing) {
          const folderId = await _ensureWeaponFolder(pack, c.folder, cache);
          toAdd.push({ name: c.name, type: c.type, img: c.img, folder: folderId, system: c.system });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Малые суда: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const c of SMALL_CRAFT) {
        const ex = byName.get(c.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, c.folder, cache);
          toAdd.push({ name: c.name, type: c.type, img: c.img, folder: folderId, system: c.system });
          continue;
        }
        const upd = { _id: ex.id };
        if (c.folder && !_matchesWantPath(pack, ex, c.folder)) {
          upd.folder = await _ensureWeaponFolder(pack, c.folder, cache);
        }
        _diffSystemFields(ex.system, c.system, SC_SYNC_KEYS, upd);
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Малые суда: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека малых судов:", e); failures.push(e); }

  if (failures.length) throw failures[0];
}

// Все библиотеки арсенала заполняются ПОСЛЕДОВАТЕЛЬНО в одном сидере, чтобы
// разблокировки паков не выполнялись параллельно и не затирали друг друга.
export function registerArsenalSeeder(afterEquipment = null) {
  registerSeeder("arsenal", ARSENAL_WATCH_FILES, async () => {
    if (!game.user.isGM) return;
    await seedArsenalEquipment();
    if (typeof afterEquipment === "function") await afterEquipment();
  });
}
