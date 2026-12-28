// module/seed/libraries/nightlords-implants.mjs — сидеры Liber Noctis (Повелители Ночи) и библиотеки имплантов.
import { registerSeeder, seedMode } from "../runner.mjs";
import { BOOKS, normalizeBookKey } from "../organize.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, IMPLANT_SYNC_KEYS,
  SHIP_COMPONENT_SYNC_KEYS, TECH_POWER_SYNC_KEYS, BOOK_FOLDER_NAMES,
  BOOK_ROOT_STRIP_BY_NAME, seedLog,
  _valEqual, _diffSystemFields, _applyEffectsPatch, _withSlug,
  _matchesWantPath, _ensureWeaponFolder, _unlockPack, _fillModLibrary,
  _batchCreate, _batchUpdate
} from "./common.mjs";

export function registerNightlordsAndImplantSeeders() {
  // ─── «Liber Noctis»: Повелители Ночи ───────────────────────────────────────
  // Таланты Ужаса/Рока, черты (Происхождения, слуги, Некрокузнец), оружие и
  // реликвии, модификации брони, снаряжение, узлы и предыстории кораблей.
  registerSeeder("nightlords", ["nightlords-data.mjs", "nightlords-library.mjs", "nightlords-chargen.mjs", "ship-components.mjs", "elite-archetypes.mjs", ...CATALOG_WATCH_FILES], async () => {
    const L = await import("../../constants/nightlords-library.mjs");
    if (!game.user.isGM) return;
    await _fillModLibrary("warhammer-dbc.talents", L.NL_TALENTS_LIBRARY);
    await _fillModLibrary("warhammer-dbc.traits", L.NL_TRAITS_LIBRARY);
    // Элитные таланты и черты книги — тут же, чтобы синхронизация «nightlords» доносила правки книги,
    // не трогая остальные элитки (общий сидер talents/traits+mutations их тоже добавляет).
    const { ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY } = await import("../../constants/elite-archetypes.mjs");
    const nlElite = new Set(L.NL_ELITES.map(e => e.name));
    await _fillModLibrary("warhammer-dbc.talents", ELITE_TALENTS_LIBRARY.filter(t => nlElite.has(t.folder)));
    await _fillModLibrary("warhammer-dbc.traits", ELITE_TRAITS_LIBRARY.filter(t => nlElite.has(t.folder)));
    await _fillModLibrary("warhammer-dbc.armor-mods", L.NL_ARMOR_MODS);
    await _fillModLibrary("warhammer-dbc.gear", L.NL_GEAR);

    // Некрокузнец и переименованные реликвии Liber Noctis v3: чистка устаревших записей.
    const failures = [];
    for (const [packId, names] of [
      ["warhammer-dbc.traits", L.NL_NECRO_OBSOLETE.traits],
      ["warhammer-dbc.talents", L.NL_NECRO_OBSOLETE.talents],
      ["warhammer-dbc.weapons", L.NL_WEAPONS_OBSOLETE || []]
    ]) {
      try {
        const pack = game.packs.get(packId); if (!pack || !seedMode.sync) continue;
        const gone = (await pack.getIndex()).filter(e => names.includes(e.name)).map(e => e._id);
        if (gone.length) {
          await _unlockPack(pack);
          await Item.deleteDocuments(gone, { pack: pack.collection });
          seedMode.changed += gone.length;
          seedLog(`Warhammer DBC | Некрокузнец: убрано устаревших записей из ${packId}: ${gone.length}.`);
        }
      } catch (e) { console.error("Warhammer DBC | Некрокузнец — чистка:", e); failures.push(e); }
    }
    // Liber Noctis Revised: убрать переименованные/слитые черты и таланты строго в папках соответствующих элиток.
    for (const grp of (L.NL_ELITES_OBSOLETE || [L.NL_CLAWLORD_OBSOLETE])) {
      for (const [packId, names] of [["warhammer-dbc.traits", grp.traits], ["warhammer-dbc.talents", grp.talents]]) {
        if (!names?.length) continue;
        try {
          const pack = game.packs.get(packId); if (!pack || !seedMode.sync) continue;
          const idx = await pack.getIndex({ fields: ["folder"] });
          const fid = new Set((pack.folders?.contents ?? []).filter(f => f.name === grp.folder).map(f => f.id));
          const gone = idx.filter(e => names.includes(e.name) && fid.has(e.folder)).map(e => e._id);
          if (gone.length) {
            await _unlockPack(pack);
            await Item.deleteDocuments(gone, { pack: pack.collection });
            seedMode.changed += gone.length;
            seedLog(`Warhammer DBC | ${grp.folder}: убрано устаревших записей из ${packId}: ${gone.length}.`);
          }
        } catch (e) { console.error(`Warhammer DBC | ${grp.folder} — чистка:`, e); failures.push(e); }
      }
    }
    for (const [packId, list, syncKeys, defType] of [
      ["warhammer-dbc.weapons", L.NL_WEAPONS, WEAPON_SYNC_KEYS, "weapon"],
      ["warhammer-dbc.ship-components", L.NL_SHIP_COMPONENTS, SHIP_COMPONENT_SYNC_KEYS, "component"],
      ["warhammer-dbc.tech-powers", L.NL_CRYPTEK_RITES, TECH_POWER_SYNC_KEYS, "techPower"]
    ]) {
      try {
        const pack = game.packs.get(packId); if (!pack) continue;
        const cache = {};
        if (!seedMode.sync) {
          const index = await pack.getIndex(), have = new Set(index.map(e => e.name));
          const missing = list.filter(d => !have.has(d.name));
          if (!missing.length) continue;
          await _unlockPack(pack);
          const toAdd = [];
          for (const d of missing) {
            const sys = defType === "weapon" ? _withSlug(d, "weapon") : d.system;
            toAdd.push({ name: d.name, type: d.type, img: d.img, folder: await _ensureWeaponFolder(pack, d.folder, cache), system: sys });
          }
          await _batchCreate(Item, toAdd, pack);
          seedMode.changed += toAdd.length;
          seedLog(`Warhammer DBC | Liber Noctis → ${packId}: добавлено ${toAdd.length}.`);
          continue;
        }
        await _unlockPack(pack);
        const docs = await pack.getDocuments();
        const byName = new Map(docs.map(d => [d.name, d]));
        const toAdd = [], toUpdate = [];
        for (const d of list) {
          const wantSys = defType === "weapon" ? _withSlug(d, "weapon") : (d.system || {});
          const ex = byName.get(d.name);
          if (!ex) {
            toAdd.push({ name: d.name, type: d.type, img: d.img, folder: await _ensureWeaponFolder(pack, d.folder, cache), system: wantSys });
            continue;
          }
          const upd = { _id: ex.id };
          if (d.folder && !_matchesWantPath(pack, ex, d.folder)) {
            upd.folder = await _ensureWeaponFolder(pack, d.folder, cache);
          }
          _diffSystemFields(ex.system, wantSys, syncKeys, upd, defType);
          if (defType === "techPower" && !("system.effects" in upd)) {
            _applyEffectsPatch(ex.system?.effects, wantSys.effects, upd, "techPower");
          }
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
        }
        if (toAdd.length) {
          await _batchCreate(Item, toAdd, pack);
          seedMode.changed += toAdd.length;
        }
        if (toUpdate.length) {
          await _batchUpdate(Item, toUpdate, pack);
          seedMode.changed += toUpdate.length;
        }
        if (toAdd.length || toUpdate.length) {
          seedLog(`Warhammer DBC | Liber Noctis → ${packId}: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
        }
      } catch (e) { console.error(`Warhammer DBC | Liber Noctis → ${packId}:`, e); failures.push(e); }
    }
    if (failures.length) throw failures[0];
  });

  // ─── Библиотека Имплантов: вложенная структура (Адептус Механикус → …) ──────
  // Всё, что связано с Механикус/Механикум/Скитариями/мехадендритами — в одной
  // родительской папке с подпапками. Старые плоские папки мигрируются и удаляются.
  registerSeeder("implants", ["implants.mjs", "necro-implants.mjs", "nightlords-data.mjs", "drukhari-bio.mjs", "mechanicum-arsenal.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { IMPLANT_LIBRARY } = await import("../../constants/implants.mjs");
    if (!game.user.isGM) return;
    const pack = game.packs.get("warhammer-dbc.implants");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'implants' не найден.");

    const MECH = "Адептус Механикус";
    const IMPL_PATHS = {
      mechanicus:    [MECH, "Импланты Механикус"],
      skitarii:      [MECH, "Кибернетика Скитарии"],
      mechEnergy:    [MECH, "Кибернетика Механикум", "Энергосистемы"],
      mechFocus:     [MECH, "Кибернетика Механикум", "Технофокусы"],
      mechOther:     [MECH, "Кибернетика Механикум", "Прочее"],
      mechadendrite: [MECH, "Мехадендриты"],
      bionic:        ["Бионика"],
      cybernetic:    ["Кибернетика"],
      psybernetic:   ["Псибернетика"],
      archeotech:    ["Археотех"],
      bioimplant:    ["Биоимпланты (Друкхари)"],
      necrodermal:   ["Гробничная кибернетика (Некрокузнец)"]
    };
    const pathFor = cat => IMPL_PATHS[cat] || ["Кибернетика"];
    // Старые плоские папки верхнего уровня — удаляем после миграции (если пусты).
    const LEGACY = new Set(["Механикус", "Импланты Механикус", "Кибернетика Механикум",
      "Кибернетика Скитарии", "Мехадендриты", "Механикум — Энергосистемы",
      "Механикум — Технофокусы", "Механикум — Прочее"]);

    // Путь папки предмета: явный folderPath из данных (для подпапок биоимплантов)
    // имеет приоритет над папкой по категории.
    const libByName = new Map(IMPLANT_LIBRARY.map(d => [d.name, d]));
    const pathOfDoc = d => {
      const entry = libByName.get(d.name);
      return (entry && Array.isArray(entry.folderPath) && entry.folderPath.length)
        ? entry.folderPath : pathFor(d.system?.category);
    };

    try {
      const cache = {};
      // Если пак уже разложен по корневым папкам книг («Корбук DoomBC», «Книга Трона», …),
      // кладём добавляемые записи сразу внутрь нужной книжной папки (с соблюдением packMaxDepth
      // в _ensureWeaponFolder), чтобы seedMode.sync = false не плодил дубли папок верхнего уровня.
      const hasBookRoots = (pack.folders?.contents ?? [])
        .some(f => !(f.folder?.id ?? f.folder) && BOOK_FOLDER_NAMES.has(f.name));
      const bookKeyFor = d => {
        const explicit = normalizeBookKey(d.system?.book);
        if (explicit) return explicit;
        if (d.system?.drukhari || d.system?.category === "bioimplant") return "aeldari-branches";
        if (d.system?.category === "necrodermal") return "necrons";
        if (/Liber Noctis/i.test(String(d.system?.source || ""))) return "noctis";
        if (/Книг[аиуе] Трона/i.test(String(d.system?.source || ""))) return "throne";
        return "core";
      };
      const targetPathFor = (d, rawPath) => {
        const segs = Array.isArray(rawPath) ? [...rawPath] : [rawPath].filter(Boolean);
        if (!hasBookRoots) return segs;
        const bookName = BOOKS[bookKeyFor(d)] || BOOKS.core;
        const stripRe = BOOK_ROOT_STRIP_BY_NAME.get(bookName);
        while (segs.length && (BOOK_FOLDER_NAMES.has(segs[0]) || stripRe?.test(segs[0]))) segs.shift();
        return [bookName, ...segs];
      };
      if (!seedMode.sync) {
        const index = await pack.getIndex();
        const existing = new Set(index.map(e => e.name));
        const missing = IMPLANT_LIBRARY.filter(d => !existing.has(d.name));
        if (!missing.length) return;
        await _unlockPack(pack);
        const toAdd = [];
        for (const d of missing) {
          const path = Array.isArray(d.folderPath) && d.folderPath.length ? d.folderPath : pathFor(d.system?.category);
          const folder = await _ensureWeaponFolder(pack, targetPathFor(d, path), cache);
          toAdd.push({ name: d.name, type: d.type, img: d.img, system: _withSlug(d, d.type || "implant"), folder });
        }
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Импланты: добавлено ${toAdd.length}.`);
        return;
      }
      await _unlockPack(pack);
      let docs = await pack.getDocuments();
      const byName = new Map(docs.map(d => [d.name, d]));

      // 1) Добавляем недостающие в правильные вложенные папки.
      const toAdd = [];
      for (const d of IMPLANT_LIBRARY) {
        if (byName.has(d.name)) continue;
        const path = Array.isArray(d.folderPath) && d.folderPath.length ? d.folderPath : pathFor(d.system?.category);
        const folder = await _ensureWeaponFolder(pack, targetPathFor(d, path), cache);
        toAdd.push({ name: d.name, type: d.type, img: d.img, system: _withSlug(d, d.type || "implant"), folder });
      }
      if (toAdd.length) {
        await _unlockPack(pack);
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        docs = await pack.getDocuments();
      }

      // 2) Миграция: переносим в правильные вложенные папки (не вытаскивая из папок книг)
      //    и синхронизируем поля существующих имплантов, сохраняя quality и flags.installed.
      const updates = [];
      for (const d of docs) {
        if (d.type !== "implant") continue;
        // Пропускаем кастомные импланты ГМа, отсутствующие в библиотеке — не мигрируем их папки!
        const entry = libByName.get(d.name);
        if (!entry) continue;
        const wantPath = pathOfDoc(d);
        const upd = { _id: d.id };
        if (!_matchesWantPath(pack, d, wantPath)) {
          const target = await _ensureWeaponFolder(pack, wantPath, cache);
          if ((d.folder?.id ?? null) !== target) upd.folder = target;
        }
        const wantSys = _withSlug(entry, "implant");
        _diffSystemFields(d.system, wantSys, IMPLANT_SYNC_KEYS, upd, "implant");
        if (wantSys.book === "necrons" && d.system.book !== "necrons") upd["system.book"] = "necrons";
        if (!("system.effects" in upd)) {
          _applyEffectsPatch(d.system?.effects, wantSys.effects, upd, "implant");
        }
        if (wantSys.shield !== undefined && !_valEqual(d.system?.shield, wantSys.shield)) {
          upd["system.shield"] = wantSys.shield;
        }
        if (Object.keys(upd).length > 1) updates.push(upd);
      }
      if (updates.length) {
        await _unlockPack(pack);
        await _batchUpdate(Item, updates, pack);
        seedMode.changed += updates.length;
      }

      // 3) Удаляем старые пустые плоские папки верхнего уровня.
      const keep         = new Set(Object.values(cache));
      const fresh        = await pack.getDocuments();
      const usedFolders  = new Set(fresh.map(d => d.folder?.id).filter(Boolean));
      const folders      = pack.folders?.contents ?? [];
      const usedAsParent = new Set(folders.map(f => f.folder?.id).filter(Boolean));
      const toDelete = folders
        .filter(f => (f.folder?.id ?? null) === null && LEGACY.has(f.name)
                  && !keep.has(f.id) && !usedFolders.has(f.id) && !usedAsParent.has(f.id))
        .map(f => f.id);
      if (toDelete.length) {
        await _unlockPack(pack);
        await Folder.deleteDocuments(toDelete, { pack: pack.collection });
      }

      const parts = [];
      if (toAdd.length)    parts.push(`добавлено ${toAdd.length}`);
      if (updates.length)  parts.push(`обновлено ${updates.length}`);
      if (toDelete.length) parts.push(`удалено папок ${toDelete.length}`);
      if (parts.length) seedLog(`Warhammer DBC | Импланты: ${parts.join(", ")}.`);
    } catch (e) {
      console.error("Warhammer DBC | Не удалось обновить библиотеку имплантов:", e);
      throw e;
    }
  });
}
