// module/seed/libraries/items-core.mjs — базовые предметные сидеры: химия, снаряжение, инструменты, черты/мутации, болезни, системы силовой брони.
import { registerSeeder, seedMode } from "../runner.mjs";
import { GEAR_CATEGORIES, TOOL_CATEGORIES } from "../../constants/items.mjs";
import {
  BOOK_FOLDER_NAMES, CATALOG_WATCH_FILES, GEAR_SYNC_KEYS, seedLog,
  _diffSystemFields, _diffEffects, _canonicalEffects, _applyEffectsPatch, _withSlug, _folderChainNames,
  _normalizeWantPath, _matchesWantPath, _applyRenames, _rankCanonicalDocs,
  _ensureWeaponFolder, _unlockPack, _fillModLibrary, _batchCreate, _batchUpdate
} from "./common.mjs";

export function registerCoreItemSeeders() {
  // ─── Автозаполнение библиотеки химии ────────────────────────────────────────
  // При первом запуске система наполняет компендиум "chemistry" предметами из
  // CHEMISTRY_LIBRARY. Дальше они доступны через Drag-and-drop в лист персонажа.
  registerSeeder("chemistry", ["chemistry-library.mjs", "drukhari-bio.mjs", "death-cult.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { CHEMISTRY_LIBRARY } = await import("../../constants/chemistry-library.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.chemistry");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'chemistry' не найден.");

    const FOLDER_MAP = {
      medicine: "Медикаменты",
      narcotic: "Наркотики",
      elixir:   "Эликсиры",
      poison:   "Яды"
    };
    const CHEM_SYNC_KEYS = [
      "description", "effect", "afterEffect", "drugCategory", "deliveryMethod",
      "statMods", "afterEffectStatMods", "specialEffects", "afterEffectSpecial",
      "addiction", "duration", "availability", "weight", "hasAfterEffect",
      "afterEffectDice", "afterEffectCharDamage", "poisonVector",
      "poisonTestChar", "poisonTestMod", "poisonEffect", "drukhari", "book", "source"
    ];

    try {
      const index = await pack.getIndex();
      const existingNames = new Set(index.map(e => e.name));
      const missingItems = CHEMISTRY_LIBRARY.filter(d => !existingNames.has(d.name));
      if (!missingItems.length && !seedMode.sync) return;

      await _unlockPack(pack);
      const renamedChemIds = new Set();
      if (seedMode.sync) await _applyRenames(pack, { renamedIds: renamedChemIds });

      const folderByName = {};
      for (const f of (pack.folders?.contents ?? [])) {
        if (!f.folder) folderByName[f.name] = f.id;
      }
      if (seedMode.sync) {
        const missing = Object.values(FOLDER_MAP).filter(n => !folderByName[n]);
        if (missing.length) {
          const created = await Folder.createDocuments(
            missing.map(name => ({ name, type: "Item", sorting: "m" })),
            { pack: pack.collection }
          );
          for (const f of created) folderByName[f.name] = f.id;
        }
      }

      const folderPathFor = (d) => {
        const raw = Array.isArray(d.folder) ? d.folder.flat().filter(Boolean).map(String) : (d.folder ? [String(d.folder)] : []);
        if (raw.length) return raw.map(seg => FOLDER_MAP[seg] || seg);
        return [FOLDER_MAP[d.system?.drugCategory] || "Медикаменты"];
      };
      const cache = {};
      const libByName = new Map(CHEMISTRY_LIBRARY.map(d => [d.name, d]));

      const toAdd = [];
      const curIndex = seedMode.sync ? await pack.getIndex() : index;
      const curNames = new Set(curIndex.map(e => e.name));
      for (const d of CHEMISTRY_LIBRARY.filter(x => !curNames.has(x.name))) {
        const fp = folderPathFor(d);
        const fid = (fp.length === 1 && folderByName[fp[0]])
          ? folderByName[fp[0]]
          : await _ensureWeaponFolder(pack, fp, cache);
        toAdd.push({ ...d, folder: fid ?? null });
      }

      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека химии: добавлено ${toAdd.length} предм.`);
        ui.notifications?.info(`Warhammer DBC: в библиотеку химии добавлено ${toAdd.length} предметов.`);
      }

      if (seedMode.sync) {
        const docs = await pack.getDocuments();
        const docsByName = new Map();
        for (const doc of docs) {
          const arr = docsByName.get(doc.name);
          if (arr) arr.push(doc); else docsByName.set(doc.name, [doc]);
        }
        const updates = [];
        const dupIds = [];
        for (const [name, group] of docsByName) {
          const lib = libByName.get(name);
          if (!lib) continue;
          const wantPath = folderPathFor(lib);
          const ranked = _rankCanonicalDocs(pack, group, wantPath, renamedChemIds);
          const doc = ranked[0];
          for (const extra of ranked.slice(1)) {
            if (!extra.system?.source || extra.system.source === (lib.system?.source || "")) dupIds.push(extra.id);
          }
          const upd = { _id: doc.id };
          if (lib.img && (!doc.img || String(doc.img).startsWith("icons/svg/")) && doc.img !== lib.img) {
            upd.img = lib.img;
          }
          if (!_matchesWantPath(pack, doc, wantPath)) {
            upd.folder = (wantPath.length === 1 && folderByName[wantPath[0]])
              ? folderByName[wantPath[0]]
              : await _ensureWeaponFolder(pack, wantPath, cache);
          }
          _diffSystemFields(doc.system, lib.system, CHEM_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) updates.push(upd);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека химии: обновлено ${updates.length}.`);
        }
        if (dupIds.length) {
          await Item.deleteDocuments(dupIds, { pack: pack.collection });
          seedMode.changed += dupIds.length;
          seedLog(`Warhammer DBC | Библиотека химии: удалено дубликатов ${dupIds.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку химии:", e);
      throw e;
    }
  });

  // ─── Автозаполнение библиотеки Снаряжения ───────────────────────────────────
  // При первом запуске наполняет компендиум "gear" из GEAR_LIBRARY и раскладывает
  // по папкам категорий (или по явному d.folder). Неразрушающе (по имени).
  registerSeeder("gear", ["gear-library.mjs", "imperial-arsenal.mjs", "aeldari-gear-ext.mjs", "aeldari-gear-full.mjs", "drukhari-gear.mjs", "toad-extra.mjs", "death-cult.mjs", "mechanicum-arsenal.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { GEAR_LIBRARY } = await import("../../constants/gear-library.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.gear");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'gear' не найден.");

    const FOLDER_MAP = { ...GEAR_CATEGORIES }; // key → RU имя папки
    const wantPathFor = (d) => {
      const custom = _normalizeWantPath(d.folder);
      if (custom.length) return custom;
      return [FOLDER_MAP[d.system?.gearCategory] ?? GEAR_CATEGORIES.misc];
    };

    try {
      const index = await pack.getIndex();
      const existingNames = new Set(index.map(e => e.name));
      const missingItems = GEAR_LIBRARY.filter(d => !existingNames.has(d.name));
      if (!missingItems.length && !seedMode.sync) return;

      await _unlockPack(pack);
      const renamedGearIds = new Set();
      if (seedMode.sync) await _applyRenames(pack, { renamedIds: renamedGearIds });

      const folderByName = {};
      for (const f of (pack.folders?.contents ?? [])) {
        if (!f.folder) folderByName[f.name] = f.id;
      }
      if (seedMode.sync) {
        const missing = Object.values(FOLDER_MAP).filter(n => !folderByName[n]);
        if (missing.length) {
          const created = await Folder.createDocuments(
            missing.map(name => ({ name, type: "Item", sorting: "m" })),
            { pack: pack.collection }
          );
          for (const f of created) folderByName[f.name] = f.id;
        }
      }

      const cache = {};
      const ensurePathId = async (pathArr) => {
        if (pathArr.length === 1 && folderByName[pathArr[0]]) return folderByName[pathArr[0]];
        return _ensureWeaponFolder(pack, pathArr, cache);
      };

      const libByName = new Map(GEAR_LIBRARY.map(d => [d.name, d]));
      const curIndex = seedMode.sync ? await pack.getIndex() : index;
      const curNames = new Set(curIndex.map(e => e.name));
      const toAdd = [];
      for (const d of GEAR_LIBRARY.filter(x => !curNames.has(x.name))) {
        const folderId = await ensurePathId(wantPathFor(d));
        toAdd.push({ ...d, system: _withSlug(d, d.type || "gear"), folder: folderId });
      }

      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека снаряжения: добавлено ${toAdd.length} предм.`);
        ui.notifications?.info(`Warhammer DBC: в библиотеку снаряжения добавлено ${toAdd.length} предметов.`);
      }

      // Синхронизация уже засеянных предметов с библиотекой (только при sync)
      if (seedMode.sync) {
        const fresh = await pack.getDocuments();
        const docsByName = new Map();
        for (const doc of fresh) {
          const arr = docsByName.get(doc.name);
          if (arr) arr.push(doc); else docsByName.set(doc.name, [doc]);
        }
        const updates = [];
        const dupIds = [];
        for (const [name, group] of docsByName) {
          const lib = libByName.get(name);
          if (!lib) continue;
          const wantPath = wantPathFor(lib);
          const ranked = _rankCanonicalDocs(pack, group, wantPath, renamedGearIds);
          const doc = ranked[0];
          for (const extra of ranked.slice(1)) {
            if (!extra.system?.source || extra.system.source === (lib.system?.source || "")) dupIds.push(extra.id);
          }
          const patch = { _id: doc.id };
          if (lib.img && (!doc.img || String(doc.img).startsWith("icons/svg/")) && doc.img !== lib.img) {
            patch.img = lib.img;
          }
          if (!_matchesWantPath(pack, doc, wantPath)) {
            patch.folder = await ensurePathId(wantPath);
          }
          const wantSys = _withSlug(lib, lib.type || doc.type || "gear");
          _diffSystemFields(doc.system, wantSys, GEAR_SYNC_KEYS, patch, lib.type || doc.type || "gear");
          if (Object.keys(patch).length > 1) updates.push(patch);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека снаряжения: обновлено ${updates.length}.`);
        }
        if (dupIds.length) {
          await Item.deleteDocuments(dupIds, { pack: pack.collection });
          seedMode.changed += dupIds.length;
          seedLog(`Warhammer DBC | Библиотека снаряжения: удалено дубликатов ${dupIds.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку снаряжения:", e);
      throw e;
    }
  });

  // ─── Автозаполнение библиотеки Инструментов ─────────────────────────────────
  // При первом запуске наполняет компендиум "tools" из TOOLS_LIBRARY и раскладывает
  // по папкам категорий (по system.toolCategory). Неразрушающе (по имени).
  registerSeeder("tools", ["tools-library.mjs", "mechanicum-arsenal.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { TOOLS_LIBRARY } = await import("../../constants/tools-library.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.tools");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'tools' не найден.");

    const FOLDER_MAP = { ...TOOL_CATEGORIES }; // key → RU имя папки
    const wantPathFor = (d) => {
      const custom = _normalizeWantPath(d.folder);
      if (custom.length) return custom;
      return [FOLDER_MAP[d.system?.toolCategory] ?? TOOL_CATEGORIES.general];
    };

    try {
      if (!seedMode.sync) {
        const index0 = await pack.getIndex();
        const existing0 = new Set(index0.map(e => e.name));
        if (!TOOLS_LIBRARY.some(d => !existing0.has(d.name))) return;
      }

      await _unlockPack(pack);
      if (seedMode.sync) await _applyRenames(pack);

      const folderByName = {};
      for (const f of (pack.folders?.contents ?? [])) {
        if (!f.folder) folderByName[f.name] = f.id;
      }
      if (seedMode.sync) {
        const missing = Object.values(FOLDER_MAP).filter(n => !folderByName[n]);
        if (missing.length) {
          const created = await Folder.createDocuments(
            missing.map(name => ({ name, type: "Item", sorting: "m" })),
            { pack: pack.collection }
          );
          for (const f of created) folderByName[f.name] = f.id;
        }
      }

      const cache = {};
      const ensurePathId = async (pathArr) => {
        if (pathArr.length === 1 && folderByName[pathArr[0]]) return folderByName[pathArr[0]];
        return _ensureWeaponFolder(pack, pathArr, cache);
      };

      const libByName = new Map(TOOLS_LIBRARY.map(d => [d.name, d]));
      if (seedMode.sync) {
        const docs = await pack.getDocuments();
        // Два разных инструмента назывались одинаково. Переименовываем только запись
        // Астартес по её правилам извлечения геносемени; друкхарийский трофейный нож не трогаем.
        const reductorFixes = docs.filter(doc => doc.name === "Reductor / Редуктор"
          && /геносем/i.test(`${doc.system?.description || ""} ${doc.system?.effect || ""}`))
          .map(doc => ({ _id: doc.id, name: "Reductor / Редуктор (Астартес)" }));
        if (reductorFixes.length) {
          await _batchUpdate(Item, reductorFixes, pack);
          seedMode.changed += reductorFixes.length;
        }
      }

      const index = await pack.getIndex();
      const existingNames = new Set(index.map(e => e.name));
      const toAdd = [];
      for (const d of TOOLS_LIBRARY) {
        if (existingNames.has(d.name)) continue;
        const folderId = await ensurePathId(wantPathFor(d));
        toAdd.push({ ...d, system: _withSlug(d, d.type || "tool"), folder: folderId });
      }

      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека инструментов: добавлено ${toAdd.length} предм.`);
        ui.notifications?.info(`Warhammer DBC: в библиотеку инструментов добавлено ${toAdd.length} предметов.`);
      }

      if (seedMode.sync) {
        const fresh = await pack.getDocuments();
        const updates = [];
        for (const doc of fresh) {
          const lib = libByName.get(doc.name);
          if (!lib) continue;
          const patch = { _id: doc.id };
          const wantPath = wantPathFor(lib);
          if (!_matchesWantPath(pack, doc, wantPath)) {
            patch.folder = await ensurePathId(wantPath);
          }
          const wantSys = _withSlug(lib, lib.type || doc.type || "tool");
          _diffSystemFields(doc.system, wantSys, GEAR_SYNC_KEYS, patch, lib.type || doc.type || "tool");
          if (Object.keys(patch).length > 1) updates.push(patch);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека инструментов: обновлено ${updates.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку инструментов:", e);
      throw e;
    }
  });

  // ─── Автозаполнение библиотеки Черт (трейтов) ───────────────────────────────
  // Плоский пак для базовых черт; неразрушающе добавляет недостающие по имени.
  registerSeeder("traits", ["traits-library.mjs", "toad-extra.mjs", "death-cult.mjs", "mechanicum-arsenal.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { TRAIT_LIBRARY } = await import("../../constants/traits-library.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.traits");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'traits' не найден.");

    const BASE_TRAIT_SYNC_KEYS = [
      "description", "benefit", "source", "book", "slug",
      "hasRating", "rating", "hasRating2", "rating2", "requirement", "weaponProps"
    ];

    try {
      const index = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const missingTraits = TRAIT_LIBRARY.filter(d => !existing.has(d.name));
      if (!missingTraits.length && !seedMode.sync) return;

      await _unlockPack(pack);
      const folderCache = {};
      const toAdd = [];
      for (const d of missingTraits) {
        const wantPath = [d.folderParent, d.folder].flat().filter(Boolean);
        const folderId = wantPath.length ? await _ensureWeaponFolder(pack, wantPath, folderCache) : null;
        const { folderParent: _fp, folder: _f, ...rest } = d;
        toAdd.push({ ...rest, ...(folderId ? { folder: folderId } : {}), system: _withSlug(d, d.type || "trait") });
      }
      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека черт: добавлено ${toAdd.length} предм.`);
        ui.notifications?.info(`Warhammer DBC: в библиотеку черт добавлено ${toAdd.length}.`);
      }

      if (seedMode.sync) {
        const libByName = new Map(TRAIT_LIBRARY.map(d => [d.name, d]));
        const docs = await pack.getDocuments();
        const updates = [];
        for (const doc of docs) {
          const lib = libByName.get(doc.name);
          if (!lib) continue;
          // Не перезаписываем одноимённые черты из подпапок элитных архетипов/книг.
          const chain = _folderChainNames(pack, doc.folder);
          const stripped = (chain.length && BOOK_FOLDER_NAMES.has(chain[0])) ? chain.slice(1) : chain;
          const libWantPath = [lib.folderParent, lib.folder].flat().filter(Boolean);
          if (libWantPath.length) {
            if (!_matchesWantPath(pack, doc, libWantPath)) continue;
          } else if (stripped.length > 0) continue;
          if (doc.system?.source && lib.system?.source && doc.system.source !== lib.system.source) continue;

          const wantSys = _withSlug(lib, lib.type || "trait");
          const upd = { _id: doc.id };
          _diffSystemFields(doc.system, wantSys, BASE_TRAIT_SYNC_KEYS, upd, "trait");
          _applyEffectsPatch(doc.system?.effects, wantSys.effects, upd, "trait");
          if (Object.keys(upd).length > 1) updates.push(upd);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека черт: обновлено ${updates.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку черт:", e);
      throw e;
    }
  });

  // ─── Расовые Черты субрас (Зверолюды, Примарис) и Черты Книги Трона / Элитных архетипов ─
  registerSeeder("traits+mutations", ["nightlords-data.mjs", "nightlords-library.mjs", "elite-archetypes.mjs", "constants/elites/zagonshchik.mjs", "constants/elites/cold-trader.mjs", "constants/elites/death-cult-assassin.mjs", "elite-archetypes-aeldari.mjs", "mutations.mjs", "traits-library.mjs", "races.mjs", "toad-extra.mjs", "loyalists.mjs", "data/libraries/loyalists.json", ...CATALOG_WATCH_FILES], async () => {
    const { ELITE_TRAITS_LIBRARY } = await import("../../constants/elite-archetypes.mjs");
    const { LOYALIST_TRAITS_LIBRARY } = await import("../../constants/loyalists.mjs");
    const { GOD_GIFT_LIBRARY, MUTATION_LIBRARY } = await import("../../constants/mutations.mjs");
    const { BEASTMAN_RACE_TRAITS, PRIMARIS_RACE_TRAITS } = await import("../../constants/traits-library.mjs");
    if (!game.user.isGM) return;
    await _fillModLibrary("warhammer-dbc.traits", BEASTMAN_RACE_TRAITS);
    await _fillModLibrary("warhammer-dbc.traits", PRIMARIS_RACE_TRAITS);
    await _fillModLibrary("warhammer-dbc.traits", LOYALIST_TRAITS_LIBRARY);
    await _fillModLibrary("warhammer-dbc.traits", ELITE_TRAITS_LIBRARY);
    // Мутации (стр. 440-452) и Дары Богов (стр. 453-460) — общий компендиум,
    // раскладка по папкам «Общие мутации» / «Дары Богов → <Бог>».
    await _fillModLibrary("warhammer-dbc.mutations", MUTATION_LIBRARY);
    await _fillModLibrary("warhammer-dbc.mutations", GOD_GIFT_LIBRARY);
  });

  // ─── Автозаполнение библиотеки Болезней (базовые + хоумрул глубины ≤ 2) ─────
  registerSeeder("diseases", ["diseases.mjs", "houserule-diseases.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { DISEASE_LIBRARY } = await import("../../constants/diseases.mjs");
    if (!game.user.isGM) return;
    const packId = "warhammer-dbc.diseases";
    const pack = game.packs.get(packId);
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'diseases' не найден.");
    const DISEASE_SYNC_KEYS = [
      "diseaseType", "severity", "god", "contagion", "incubation",
      "symptoms", "vectors", "cure", "description", "notes",
      "book", "source", "houserule", "fanmade", "poxFamily"
    ];
    const diseaseFolderPath = (d) => {
      const baseFolder = d.folder || (d.system?.diseaseType === "common" ? "Обычные болезни" : "Варп-болезни");
      if (d.system?.houserule || d.system?.book === "houserules") {
        return ["Хоумрулы", baseFolder];
      }
      return [baseFolder];
    };
    try {
      if (!seedMode.sync) {
        const idx0 = await pack.getIndex();
        const have0 = new Set(idx0.map(e => e.name));
        if (!DISEASE_LIBRARY.some(d => !have0.has(d.name))) return;
      }
      await _unlockPack(pack);
      const cache = {};
      await _applyRenames(pack);
      const index = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const toAdd = [];
      for (const d of DISEASE_LIBRARY) {
        if (existing.has(d.name)) continue;
        const folderId = await _ensureWeaponFolder(pack, diseaseFolderPath(d), cache);
        toAdd.push({ name: d.name, type: d.type, img: d.img, folder: folderId, system: d.system });
      }
      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека болезней: добавлено ${toAdd.length}.`);
        ui.notifications?.info(`Warhammer DBC: в библиотеку болезней добавлено ${toAdd.length}.`);
      }
      if (seedMode.sync) {
        const libByName = new Map(DISEASE_LIBRARY.map(d => [d.name, d]));
        const docs = await pack.getDocuments();
        const updates = [];
        for (const doc of docs) {
          const lib = libByName.get(doc.name);
          if (!lib) continue;
          const upd = { _id: doc.id };
          const wantPath = diseaseFolderPath(lib);
          if (!_matchesWantPath(pack, doc, wantPath)) {
            upd.folder = await _ensureWeaponFolder(pack, wantPath, cache);
          }
          _diffSystemFields(doc.system, lib.system, DISEASE_SYNC_KEYS, upd);
          if (Object.keys(upd).length > 1) updates.push(upd);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека болезней: обновлено ${updates.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку болезней:", e);
      throw e;
    }
  });

  // ─── Автозаполнение библиотеки Систем Силовой Брони (папки по локациям) ─────
  registerSeeder("armour-systems", ["power-armour-systems.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { POWER_ARMOUR_SYSTEMS } = await import("../../constants/power-armour-systems.mjs");
    if (!game.user.isGM) return;
    const pack = game.packs.get("warhammer-dbc.armour-systems");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'armour-systems' не найден.");
    const PAS_SYNC_KEYS = [
      "description", "notes", "availability", "weight", "modGroup",
      "category", "requirement", "activatable", "book", "source"
    ];
    try {
      const index = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const missingItems = POWER_ARMOUR_SYSTEMS.filter(d => !existing.has(d.name));
      if (!missingItems.length && !seedMode.sync) return;

      await _unlockPack(pack);
      const byName = {};
      for (const f of (pack.folders?.contents ?? [])) {
        if (!f.folder) byName[f.name] = f.id;
      }
      const folderSrc = seedMode.sync ? POWER_ARMOUR_SYSTEMS : missingItems;
      const wanted = [...new Set(folderSrc.map(d => d.folder).filter(Boolean))];
      const missing = wanted.filter(n => !byName[n]);
      if (missing.length) {
        const created = await Folder.createDocuments(missing.map(name => ({ name, type: "Item", sorting: "m" })), { pack: pack.collection });
        for (const f of created) byName[f.name] = f.id;
      }
      const toAdd = missingItems
        .map(d => ({ name: d.name, type: d.type, img: d.img, folder: byName[d.folder] ?? null, system: d.system }));
      if (toAdd.length) {
        await _batchCreate(Item, toAdd, pack);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Библиотека систем силовой брони: добавлено ${toAdd.length}.`);
        ui.notifications?.info(`Warhammer DBC: систем силовой брони добавлено ${toAdd.length}.`);
      }
      if (seedMode.sync) {
        const libByName = new Map(POWER_ARMOUR_SYSTEMS.map(d => [d.name, d]));
        const docs = await pack.getDocuments();
        const cache = {};
        const updates = [];
        for (const doc of docs) {
          const lib = libByName.get(doc.name);
          if (!lib) continue;
          const upd = { _id: doc.id };
          if (lib.folder && !_matchesWantPath(pack, doc, [lib.folder])) {
            upd.folder = byName[lib.folder] ?? await _ensureWeaponFolder(pack, [lib.folder], cache);
          }
          _diffSystemFields(doc.system, lib.system, PAS_SYNC_KEYS, upd, "armorMod");
          _applyEffectsPatch(doc.system?.effects, lib.system?.effects, upd, "armorMod");
          if (Object.keys(upd).length > 1) updates.push(upd);
        }
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Библиотека систем силовой брони: обновлено ${updates.length}.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить библиотеку систем силовой брони:", e);
      throw e;
    }
  });
}
