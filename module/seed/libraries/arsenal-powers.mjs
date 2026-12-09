// module/seed/libraries/arsenal-powers.mjs — псайкана, техночудеса, миграция иконок и силы навигатора.
import { registerSeeder, seedMode } from "../runner.mjs";
import { isManagedImg, itemIconFor } from "../../constants/item-icons.mjs";
import {
  CATALOG_WATCH_FILES, TECH_POWER_SYNC_KEYS, seedLog,
  _diffSystemFields, _diffEffects, _canonicalEffects, _matchesWantPath,
  _ensureWeaponFolder, _purgeMalformedFolders, _purgeEmptyFolders,
  _unlockPack, _indexMissing, _batchCreate, _batchUpdate
} from "./common.mjs";

const ICON_PACKS = [
  "weapons", "ammunition", "armor", "shields", "armor-mods",
  "weapon-mods", "traits", "talents", "implants", "psychic-powers", "tech-powers",
  "navigator-powers", "chemistry", "ship-components", "diseases", "armour-systems",
  "gear", "tools", "vehicle-equipment", "vehicle-traits", "vehicle-weapons",
  "small-craft", "mutations"
];

/** Заливка психосил, техночудес и синхронизация иконок (вторая часть сидера "arsenal"). */
export async function seedArsenalPowers() {
  const { PSYCHIC_POWERS_LIBRARY } = await import("../../constants/psychic-powers-library.mjs");
  const { TECH_POWERS_LIBRARY } = await import("../../constants/tech-powers-library.mjs");
  const failures = [];

  // ── Псайкана (психосилы) ──
  try {
    const pack = game.packs.get("warhammer-dbc.psychic-powers");
    if (!pack) throw new Error("Компендиум 'psychic-powers' не найден.");
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, PSYCHIC_POWERS_LIBRARY);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const p of missing) {
          const folderId = await _ensureWeaponFolder(pack, p.folder, cache);
          toAdd.push({ name: p.name, type: p.type, img: p.img, folder: folderId, system: p.system });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Псайкана: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const psyJoinedFolders = new Set(
        PSYCHIC_POWERS_LIBRARY
          .filter(p => Array.isArray(p.folder) && p.folder.length > 1)
          .map(p => p.folder.join(","))
      );
      await _purgeMalformedFolders(pack, psyJoinedFolders);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      const SYNC = ["cost", "prRequired", "testMod", "testChar", "action", "range", "powerType",
                    "extraTypes", "requirement", "duration", "targetMode", "maxTargets",
                    "sustainable", "sustainCost", "sustainAction", "damage", "damageType",
                    "penetration", "effect", "description", "notes", "discipline", "subtype",
                    "penFormula", "opposed", "weaponProps", "damageSubtype", "shootSubtype",
                    "cycle", "charDamageStat", "charDamageFormula",
                    "profiles", "variants", "book", "source"];
      for (const p of PSYCHIC_POWERS_LIBRARY) {
        const ex = byName.get(p.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, p.folder, cache);
          toAdd.push({ name: p.name, type: p.type, img: p.img, folder: folderId, system: p.system });
          continue;
        }
        const upd = { _id: ex.id };
        if (p.folder && !_matchesWantPath(pack, ex, p.folder)) {
          upd.folder = await _ensureWeaponFolder(pack, p.folder, cache);
        }
        _diffSystemFields(ex.system, p.system, SYNC, upd);
        if (_diffEffects(ex.system?.effects, p.system?.effects)) upd["system.effects"] = p.system.effects;
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      await _purgeEmptyFolders(pack);
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Псайкана: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека Псайканы:", e); failures.push(e); }

  // ── Техночудеса ──
  try {
    const pack = game.packs.get("warhammer-dbc.tech-powers");
    if (!pack) throw new Error("Компендиум 'tech-powers' не найден.");
    if (!seedMode.sync) {
      const missing = await _indexMissing(pack, TECH_POWERS_LIBRARY);
      if (missing.length) {
        await _unlockPack(pack);
        const cache = {}, toAdd = [];
        for (const p of missing) {
          const folderId = await _ensureWeaponFolder(pack, p.folder, cache);
          toAdd.push({ name: p.name, type: p.type, img: p.img, folder: folderId, system: p.system });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Техночудеса: добавлено ${toAdd.length}.`);
      }
    } else {
      await _unlockPack(pack);
      const docs   = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));
      const cache  = {};
      const toAdd = [], toUpdate = [];
      for (const p of TECH_POWERS_LIBRARY) {
        const ex = byName.get(p.name);
        if (!ex) {
          const folderId = await _ensureWeaponFolder(pack, p.folder, cache);
          toAdd.push({ name: p.name, type: p.type, img: p.img, folder: folderId, system: p.system });
          continue;
        }
        const upd = { _id: ex.id };
        if (p.folder && !_matchesWantPath(pack, ex, p.folder)) {
          upd.folder = await _ensureWeaponFolder(pack, p.folder, cache);
        }
        _diffSystemFields(ex.system, p.system, TECH_POWER_SYNC_KEYS, upd, "techPower");
        if (_diffEffects(ex.system?.effects, p.system?.effects, "techPower")) {
          upd["system.effects"] = _canonicalEffects("techPower", p.system?.effects);
        }
        if (Object.keys(upd).length > 1) toUpdate.push(upd);
      }
      if (toAdd.length)    { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
      if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
      await _purgeEmptyFolders(pack);
      if (toAdd.length || toUpdate.length)
        seedLog(`Warhammer DBC | Техночудеса: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Библиотека Техночудес:", e); failures.push(e); }

  // ── Миграция иконок (только при ручной синхронизации — иначе грузит все Item-паки на старте) ──
  if (seedMode.sync) try {
    let total = 0;
    for (const pn of ICON_PACKS) {
      const pack = game.packs.get("warhammer-dbc." + pn);
      if (!pack) continue;
      await _unlockPack(pack);
      const docs = await pack.getDocuments();
      const upd = [];
      for (const d of docs) {
        if (!isManagedImg(d.img)) continue;            // не трогаем кастомные иконки
        const icon = itemIconFor(d.type, d.system);
        if (icon && icon !== d.img) upd.push({ _id: d.id, img: icon });
      }
      if (upd.length) { await _batchUpdate(Item, upd, pack); total += upd.length; }
    }
    if (total) {
      seedMode.changed += total;
      seedLog(`Warhammer DBC | Иконки предметов: обновлено ${total}.`);
    }
  } catch (e) { console.error("Warhammer DBC | Миграция иконок:", e); failures.push(e); }

  if (failures.length) throw failures[0];
}

/** Сидер сил навигатора («Книга Пустоты», стр. 181–184) — регистрируется последним. */
export function registerNavigatorPowersSeeder() {
  registerSeeder("navigator-powers", ["navigator-powers.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { NAVIGATOR_POWER_LIBRARY } = await import("../../constants/navigator-powers.mjs");
    if (!game.user.isGM) return;
    const pack = game.packs.get("warhammer-dbc.navigator-powers");
    if (!pack) {
      console.warn("Warhammer DBC | Компендиум 'navigator-powers' не найден.");
      return;
    }
    const NAV_SYNC_KEYS = [
      "description", "notes", "xpCost", "requirement", "action", "sustainable",
      "testChar", "testMod", "opposed", "range", "powerKind",
      "damage", "damageType", "penetration", "effect", "book", "source"
    ];
    try {
      const index = await pack.getIndex();
      const existing = new Set(index.map(entry => entry.name));
      const toAdd = NAVIGATOR_POWER_LIBRARY.filter(item => !existing.has(item.name));
      if (!seedMode.sync && !toAdd.length) return;
      await _unlockPack(pack);
      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Силы навигатора: добавлено ${toAdd.length}.`);
        ui.notifications?.info(`Warhammer DBC: добавлено сил навигатора: ${toAdd.length}.`);
      }
      if (seedMode.sync) {
        const libByName = new Map(NAVIGATOR_POWER_LIBRARY.map(d => [d.name, d]));
        const docs = await pack.getDocuments();
        const updates = [];
        for (const doc of docs) {
          const lib = libByName.get(doc.name);
          if (!lib) continue;
          const upd = { _id: doc.id };
          _diffSystemFields(doc.system, lib.system, NAV_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) updates.push(upd);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Силы навигатора: обновлено ${updates.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить силы навигатора:", e);
      throw e;
    }
  });
}
