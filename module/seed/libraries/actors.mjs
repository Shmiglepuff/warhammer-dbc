// module/seed/libraries/actors.mjs — Actor-сидеры: «Техника» и «Бестиарий».
import { selectedPackDocs } from "../../helpers/pack-cache.mjs";
import { registerSeeder, seedMode } from "../runner.mjs";
import { BOOKS, normalizeBookKey } from "../organize.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, BOOK_FOLDER_NAMES,
  BOOK_ROOT_STRIP_BY_NAME, RENAMES, seedLog,
  _diffSystemFields, _diffEffects, _applyEffectsPatch, _withSlug, _matchesWantPath,
  _ensureWeaponFolder, _unlockPack, _batchCreate, _batchUpdate
} from "./common.mjs";

export function registerActorSeeders() {
  // ─── Автозаполнение компендиума «Техника» (Actor) ───────────────────────────
  // Неразрушающе по имени. Орудия и черты резолвятся из библиотек-констант
  // (VEHICLE_WEAPONS/VEHICLE_TRAITS) по EN-подстроке — детерминированно, без
  // зависимости от порядка наполнения паков. Места (stations) создаются из crew,
  // орудия привязываются к первому месту своей роли.
  registerSeeder("vehicles", [
    "vehicle-library.mjs", "vehicle-traits.mjs", "vehicle-weapons-library.mjs",
    "vehicle-equipment.mjs", "necrons/vehicles.mjs",
    "aeldari-vehicles-book.mjs", "data/libraries/aeldari-vehicles-book.json", "houserule-daemon-shells.mjs", "mechanicum-arsenal.mjs",
    ...CATALOG_WATCH_FILES
  ], async () => {
    const { VEHICLE_LIBRARY } = await import("../../constants/vehicle-library.mjs");
    const { VEHICLE_TRAITS } = await import("../../constants/vehicle-traits.mjs");
    const { VEHICLE_WEAPONS } = await import("../../constants/vehicle-weapons-library.mjs");
    const { VEHICLE_EQUIPMENT } = await import("../../constants/vehicle-equipment.mjs");
    if (!game.user.isGM) return;
    const pack = game.packs.get("warhammer-dbc.vehicles");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'vehicles' не найден.");

    const normTok = (s) => String(s || "")
      .replace(/[’‘`]/g, "'")
      .replace(/[–—−]/g, "-")
      .replace(/ё/gi, "е")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const nameHalves = (name) => String(name || "").split("/").map(normTok).filter(Boolean);
    const matchByToken = (list, token) => {
      const t = normTok(token);
      if (!t) return null;
      return list.find(x => normTok(x.name) === t)
          || list.find(x => nameHalves(x.name).includes(t))
          || list.find(x => normTok(x.name).includes(t))
          || null;
    };
    // Резолв данных предмета по нормализованному EN/RU имени.
    const resolveWeapon = (token) => matchByToken(VEHICLE_WEAPONS, token);
    const resolveTrait  = (token) => matchByToken(VEHICLE_TRAITS, token);
    let _vePackDocs = null;
    const resolveGear = async (token) => {
      const fromLib = matchByToken(VEHICLE_EQUIPMENT, token);
      if (fromLib) return foundry.utils.deepClone(fromLib);
      if (_vePackDocs === null) {
        const vePack = game.packs.get("warhammer-dbc.vehicle-equipment");
        _vePackDocs = vePack ? await vePack.getDocuments() : [];
      }
      const fromPack = matchByToken(_vePackDocs, token);
      if (!fromPack) return null;
      const o = fromPack.toObject();
      delete o._id; delete o.folder; delete o.ownership;
      return o;
    };

    // Один разъём = ОДНО орудие (стандартное, `w`) + список вариантов для свапа
    // в vehicleMount.options. Альтернативы НЕ ставятся отдельными стволами.
    const buildSlotWeapons = (v, firstByRole) => {
      const items = [];
      for (const wp of (v._weapons || [])) {
        const src = resolveWeapon(wp.w);
        if (!src) { console.warn(`Warhammer DBC | Техника «${v.name}»: орудие '${wp.w}' не найдено — пропущено.`); continue; }
        // Список опций — резолвнутые имена [w, ...alt] (только реально найденные).
        const options = [wp.w, ...(wp.alt || [])]
          .map(t => resolveWeapon(t)?.name).filter(Boolean);
        const obj = foundry.utils.deepClone(src);
        delete obj.folder;
        obj.system = obj.system || {};
        obj.system.vehicleMount = {
          isMounted: true,
          stationId: firstByRole[wp.role] || "",
          mount: wp.mount || "turret",
          hArc: wp.hArc || "", vArc: wp.vArc || "",
          standard: !!wp.std, reloads: 10,
          slotId: foundry.utils.randomID(),
          options
        };
        items.push(obj);
      }
      return items;
    };

    // Черты машины (копии из библиотеки или заглушки; рейтинг X и строковый ratingLabel).
    const buildTraits = (v) => {
      const items = [];
      for (const traitSpec of (v._traits || [])) {
        const isObj  = typeof traitSpec !== "string";
        const tk     = isObj ? traitSpec.name : traitSpec;
        const r1     = isObj ? traitSpec.rating  : null;
        const r2     = isObj ? traitSpec.rating2 : null;
        const r3     = isObj ? traitSpec.rating3 : null;
        const rLabel = isObj ? (traitSpec.ratingLabel ?? "") : "";
        const applyRatings = (sys) => {
          if (r1 != null) { sys.hasRating  = true; sys.rating  = r1; }
          if (r2 != null) { sys.hasRating2 = true; sys.rating2 = r2; }
          if (r3 != null) { sys.hasRating3 = true; sys.rating3 = r3; }
          if (rLabel)     { sys.hasRating  = true; sys.ratingLabel = String(rLabel); }
          return sys;
        };
        const src = resolveTrait(tk);
        if (src) {
          const o = foundry.utils.deepClone(src); delete o.folder;
          o.system = applyRatings(o.system || {});
          items.push(o);
        } else {
          console.warn(`Warhammer DBC | Техника «${v.name}»: черта '${tk}' не найдена — вложена заглушка.`);
          items.push({ name: tk, type: "vehicleTrait", img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg",
                       system: applyRatings({}) });
        }
      }
      return items;
    };

    // Штатное оснащение машины (`_gear`: Шипы, Вокс Кастер, Медные Руны Кхорна и др.).
    const buildGear = async (v) => {
      const items = [];
      for (const gearSpec of (v._gear || [])) {
        const isObj = typeof gearSpec !== "string";
        const tk = isObj ? gearSpec.name : gearSpec;
        const obj = await resolveGear(tk);
        if (!obj) {
          console.warn(`Warhammer DBC | Техника «${v.name}»: оснащение '${tk}' не найдено — пропущено.`);
          continue;
        }
        delete obj.folder;
        obj.system = obj.system || {};
        if (isObj && gearSpec.active !== undefined) obj.system.active = Boolean(gearSpec.active);
        else if (obj.system.active === undefined) obj.system.active = true;
        items.push(obj);
      }
      return items;
    };

    const buildStations = (v) => {
      const stations = [], firstByRole = {};
      for (const c of (v._crew || [])) {
        const role = typeof c === "string" ? c : c.role;
        const n    = typeof c === "string" ? 1 : (c.n || 1);
        for (let i = 0; i < n; i++) {
          const st = { id: foundry.utils.randomID(), role, uuid: "", name: "", img: "" };
          stations.push(st);
          if (!firstByRole[role]) firstByRole[role] = st.id;
        }
      }
      return { stations, firstByRole };
    };

    const VEH_STAT_KEYS = [
      "vehicleClass", "vehicleType", "origin", "manoeuvrability", "operate",
      "size", "chassis", "armour", "ammoReloads", "availability",
      "notes", "gmNotes", "openTopped", "traits",
      "book", "source", "houserule", "faction", "subfaction", "dimensions",
      "lore", "factionRules", "specialRules", "options", "variants",
      "availableEquipment", "daemonShell"
    ];
    const VEH_EMB_WEAPON_KEYS = WEAPON_SYNC_KEYS.filter(k => k !== "book" && k !== "source")
      .concat(["attackBonus", "book", "source"]);
    const VEH_EMB_TRAIT_KEYS = [
      "description", "notes", "benefit", "hasRating", "rating", "ratingLabel",
      "hasRating2", "rating2", "hasRating3", "rating3", "book", "source"
    ];
    const VEH_EMB_GEAR_KEYS = [
      "availability", "description", "notes", "book", "source",
      "houserule", "category", "compatible"
    ];

    // В 0.9.21 числовые параметры попали в имя заглушки. Исправляем только
    // известные пустые экземпляры, сохраняя их ID и все остальные документы.
    const legacyName = s => s.effects?.autonomous ? `Autonomous (${s.rating}/${s.rating2}/${s.rating3})`
      : s.effects?.multiLegged ? `Multi-Legged (${s.rating})` : null;
    const locked = d => {
      const flags = d?.flags?.["warhammer-dbc"];
      return flags?.lockSync || flags?.manualFields?.length;
    };
    const repairTraits = async index => {
      for (const v of VEHICLE_LIBRARY.filter(d => d.system?.book === "necrons" &&
        d._traits?.some(t => ["Autonomous","Multi-Legged"].includes(t.name)))) {
        const ref = index.find(i => i.name === v.name);
        if (!ref) continue;
        const actor = await pack.getDocument(ref._id ?? ref.id);
        if (!actor || locked(actor) || actor.system?.book !== "necrons") continue;
        const changes = [];
        for (const wt of buildTraits(v)) {
          const key = legacyName(wt.system);
          if (!key || actor.items.some(i => i.type === "vehicleTrait" && i.name === wt.name)) continue;
          const old = actor.items.find(i => i.type === "vehicleTrait" && i.name === key);
          if (!old || locked(old) || old.system.hasRating || old.system.rating || old.system.description ||
            old.system.effects?.autonomous || old.system.effects?.multiLegged) continue;
          const update = {_id:old.id, name:wt.name};
          _diffSystemFields(old.system, wt.system, VEH_EMB_TRAIT_KEYS, update);
          _applyEffectsPatch(old.system.effects, wt.system.effects, update, "vehicleTrait");
          changes.push(update);
        }
        if (!changes.length) continue;
        await _unlockPack(pack);
        await actor.updateEmbeddedDocuments("Item", changes);
        seedMode.changed += changes.length;
      }
    };
    try {
      const folderCache = {};
      if (!seedMode.sync) {
        const index = await pack.getIndex();
        const existing = new Set(index.map(e => e.name));
        await repairTraits(index);
        const missing = VEHICLE_LIBRARY.filter(v => !existing.has(v.name));
        if (!missing.length) return;
        await _unlockPack(pack);
        const toAdd = [];
        for (const v of missing) {
          const folderId = v.folder ? await _ensureWeaponFolder(pack, v.folder, folderCache) : null;
          const { stations, firstByRole } = buildStations(v);
          const gearItems = await buildGear(v);
          const items = [...buildSlotWeapons(v, firstByRole), ...buildTraits(v), ...gearItems];
          toAdd.push({
            name: v.name, type: "vehicle",
            img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg",
            folder: folderId,
            system: { ...v.system, stations },
            items
          });
        }
        await _batchCreate(Actor, toAdd, pack, 20);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Техника: добавлено ${toAdd.length}.`);
        ui.notifications?.info(`Warhammer DBC: техника — добавлено ${toAdd.length}.`);
        return;
      }

      await _unlockPack(pack);
      const docs      = await pack.getDocuments();
      const byName    = new Map(docs.map(d => [d.name, d]));
      const vwByName  = new Map(VEHICLE_WEAPONS.map(w => [w.name, w]));
      const toAdd     = [];
      let migrated    = 0;

      for (const v of VEHICLE_LIBRARY) {
        const actor = byName.get(v.name);

        // ── Уже существует: синхронизация папки, статов и вложенных предметов ──
        if (actor) {
          let changed = false;
          const actorUpd = {};
          if (v.folder && !_matchesWantPath(pack, actor, v.folder)) {
            const wantFolder = await _ensureWeaponFolder(pack, v.folder, folderCache);
            if ((actor.folder?.id ?? null) !== wantFolder) actorUpd.folder = wantFolder;
          }
          const curSys = actor.system || {}, wantSys = v.system || {};
          _diffSystemFields(curSys, wantSys, VEH_STAT_KEYS, actorUpd);
          if (wantSys.structure?.max !== undefined && (curSys.structure?.max ?? 0) !== wantSys.structure.max) {
            actorUpd["system.structure.max"] = wantSys.structure.max;
            if ((curSys.structure?.max ?? 0) === 0 && (curSys.structure?.value ?? 0) === 0 && wantSys.structure.value !== undefined) {
              actorUpd["system.structure.value"] = wantSys.structure.value;
            }
          }
          if (wantSys.voidShields?.max !== undefined && (curSys.voidShields?.max ?? 0) !== wantSys.voidShields.max) {
            actorUpd["system.voidShields.max"] = wantSys.voidShields.max;
            if ((curSys.voidShields?.max ?? 0) === 0 && (curSys.voidShields?.count ?? 0) === 0 && wantSys.voidShields.count !== undefined) {
              actorUpd["system.voidShields.count"] = wantSys.voidShields.count;
            }
          }
          if (wantSys.dreadnought) {
            if (wantSys.dreadnought.enabled !== undefined && Boolean(curSys.dreadnought?.enabled) !== Boolean(wantSys.dreadnought.enabled)) {
              actorUpd["system.dreadnought.enabled"] = Boolean(wantSys.dreadnought.enabled);
            }
            if (wantSys.dreadnought.sanityMax !== undefined && curSys.dreadnought?.sanityMax !== wantSys.dreadnought.sanityMax) {
              actorUpd["system.dreadnought.sanityMax"] = wantSys.dreadnought.sanityMax;
            }
            if (wantSys.dreadnought.sarcophagus !== undefined && curSys.dreadnought?.sarcophagus !== wantSys.dreadnought.sarcophagus) {
              actorUpd["system.dreadnought.sarcophagus"] = wantSys.dreadnought.sarcophagus;
            }
          }
          let stations = actor.system.stations || [];
          if (!stations.length && (v._crew || []).length) {
            stations = buildStations(v).stations;
            actorUpd["system.stations"] = stations;
          }
          if (Object.keys(actorUpd).length) {
            await actor.update(actorUpd);
            changed = true;
          }

          const firstByRole = {};
          for (const s of stations) if (!firstByRole[s.role]) firstByRole[s.role] = s.id;
          const weps = actor.items.filter(i => i.type === "weapon");
          const needsRebuild = weps.some(w => !(w.system?.vehicleMount?.options?.length))
            || weps.length !== (v._weapons || []).length;
          if (needsRebuild) {
            const newWeapons = buildSlotWeapons(v, firstByRole);
            if (weps.length) await actor.deleteEmbeddedDocuments("Item", weps.map(w => w.id));
            if (newWeapons.length) await actor.createEmbeddedDocuments("Item", newWeapons);
            changed = true;
          } else if (weps.length) {
            const vwRenames = RENAMES["warhammer-dbc.vehicle-weapons"] || {};
            const embWUpd = [];
            for (const w of weps) {
              const renamedW = vwRenames[w.name];
              const libW = (renamedW ? vwByName.get(renamedW) : null) || vwByName.get(w.name) || resolveWeapon(w.name);
              if (!libW) continue;
              const u = { _id: w.id };
              if (renamedW && libW.name && w.name !== libW.name) u.name = libW.name;
              const curOpts = w.system?.vehicleMount?.options;
              if (Array.isArray(curOpts) && curOpts.some(o => vwRenames[o])) {
                u["system.vehicleMount.options"] = curOpts.map(o => vwRenames[o] || o);
              }
              _diffSystemFields(w.system, _withSlug(libW, "weapon"), VEH_EMB_WEAPON_KEYS, u);
              if (Object.keys(u).length > 1) embWUpd.push(u);
            }
            if (embWUpd.length) {
              await actor.updateEmbeddedDocuments("Item", embWUpd);
              changed = true;
            }
          }

          const vtRenames = RENAMES["warhammer-dbc.vehicle-traits"] || {};
          const wantTraits = buildTraits(v);
          const curTraits = actor.items.filter(i => i.type === "vehicleTrait");
          const curTraitByName = new Map(curTraits.map(t => [t.name, t]));
          const usedTraitIds = new Set();
          const addTraits = [], updTraits = [];
          for (const wt of wantTraits) {
            let exT = curTraitByName.get(wt.name);
            if (!exT) {
              exT = curTraits.find(t => !usedTraitIds.has(t.id) && vtRenames[t.name] === wt.name) || null;
            }
            // При полной синхронизации обновляем старый документ по его ID.
            if (!exT && v.system?.book === "necrons") {
              exT = curTraitByName.get(legacyName(wt.system));
            }
            if (!exT) { addTraits.push(wt); continue; }
            usedTraitIds.add(exT.id);
            if (locked(exT) || locked(actor)) continue;
            const u = { _id: exT.id };
            if (exT.name !== wt.name) u.name = wt.name;
            _diffSystemFields(exT.system, wt.system, VEH_EMB_TRAIT_KEYS, u);
            _applyEffectsPatch(exT.system?.effects, wt.system?.effects, u, "vehicleTrait");
            if (Object.keys(u).length > 1) updTraits.push(u);
          }
          if (addTraits.length) { await actor.createEmbeddedDocuments("Item", addTraits); changed = true; }
          if (updTraits.length) { await actor.updateEmbeddedDocuments("Item", updTraits); changed = true; }

          const wantGear = await buildGear(v);
          if (wantGear.length) {
            const curGear = actor.items.filter(i => i.type === "vehicleGear");
            const curGearByName = new Map(curGear.map(g => [g.name, g]));
            const addGear = [], updGear = [];
            for (const wg of wantGear) {
              const exG = curGearByName.get(wg.name);
              if (!exG) { addGear.push(wg); continue; }
              const u = { _id: exG.id };
              _diffSystemFields(exG.system, wg.system, VEH_EMB_GEAR_KEYS, u);
              _applyEffectsPatch(exG.system?.effects, wg.system?.effects, u, "vehicleGear");
              if (Object.keys(u).length > 1) updGear.push(u);
            }
            if (addGear.length) { await actor.createEmbeddedDocuments("Item", addGear); changed = true; }
            if (updGear.length) { await actor.updateEmbeddedDocuments("Item", updGear); changed = true; }
          }

          if (changed) migrated++;
          continue;
        }

        // ── Новой машины нет: создаём (места + орудия + черты + оснащение) ──
        const folderId = v.folder ? await _ensureWeaponFolder(pack, v.folder, folderCache) : null;
        const { stations, firstByRole } = buildStations(v);
        const gearItems = await buildGear(v);
        const items = [...buildSlotWeapons(v, firstByRole), ...buildTraits(v), ...gearItems];
        toAdd.push({
          name: v.name, type: "vehicle",
          img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg",
          folder: folderId,
          system: { ...v.system, stations },
          items
        });
      }

      if (toAdd.length) {
        await _unlockPack(pack);
        await _batchCreate(Actor, toAdd, pack, 20);
        seedMode.changed += toAdd.length;
      }
      if (migrated) seedMode.changed += migrated;
      if (toAdd.length || migrated) {
        seedLog(`Warhammer DBC | Техника: добавлено ${toAdd.length}, обновлено ${migrated} машин.`);
        ui.notifications?.info(`Warhammer DBC: техника — добавлено ${toAdd.length}, обновлено ${migrated}.`);
      }
    } catch (e) { console.error("Warhammer DBC | Не удалось заполнить «Технику»:", e); throw e; }
  });

  // ─── Автозаполнение Бестиария (Actor-компендиум) ────────────────────────────
  // Неразрушающе по имени. Снаряжение/способности (kit) резолвятся из уже
  // существующих компендиумов по гибкому совпадению имени (RU/EN токены) и
  // вкладываются копиями в актора. Отсутствующее пропускается с предупреждением.
  registerSeeder("bestiary", ["nightlords-data.mjs", "nightlords-library.mjs", "aeldari-weapons.mjs", "bestiary-library.mjs", "aeldari-beasts-ext.mjs", "drukhari-bestiary.mjs", "bestiary-portraits.mjs", "toad-npcs.mjs", "death-cult.mjs", "mechanicum-arsenal.mjs", "mechanicum-bestiary.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } = await import("../../constants/aeldari-weapons.mjs");
    const { BESTIARY_LIBRARY } = await import("../../constants/bestiary-library.mjs");
    const { resolveBestiaryArt, isPlaceholderArt, bestiaryTokenDim } = await import("../../constants/bestiary-portraits.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.bestiary");
    if (!pack) throw new Error("Warhammer DBC | Компендиум 'bestiary' не найден.");

    // В новый бестиарий копируются лишь несколько предметов из каждого пака.
    const kitQueries = new Map();
    const _packCache = {};
    // Гибкий поиск: точное (ci) → подстрока (ci) → пустой токен = первый в паке.
    const _resolve = (docs, tokens) => {
      const lc = (s) => (s || "").toLowerCase();
      for (const tk of tokens) { const t = lc(tk); if (!t) continue;
        const h = docs.find(d => lc(d.name) === t); if (h) return h; }
      for (const tk of tokens) { const t = lc(tk); if (!t) continue;
        const h = docs.find(d => lc(d.name).includes(t)); if (h) return h; }
      if (tokens.some(t => t === "")) return docs[0] ?? null;
      return null;
    };

    const _getPackDocs = async (key) => {
      if (_packCache[key]) return _packCache[key];
      const p = game.packs.get(`warhammer-dbc.${key}`);
      _packCache[key] = p ? await selectedPackDocs(p, rows => {
        const chosen = new Set(kitQueries.get(key).map(q => _resolve(rows, q)));
        return rows.filter(r => chosen.has(r));
      }) : [];
      if (!p) console.warn(`Warhammer DBC | Бестиарий: компендиум '${key}' не найден.`);
      return _packCache[key];
    };

    // Собирает массив вложенных предметов актора из его kit.
    const _buildItems = async (actorName, kit) => {
      const items = [];
      for (const entry of (kit || [])) {
        if (entry.inline) {
          const obj = foundry.utils.deepClone(entry.inline);
          if (obj.type === "implant" || obj.type === "cybernetic") {
            foundry.utils.setProperty(obj, "flags.warhammer-dbc.installed", true);
          }
          items.push(obj);
          continue;
        }
        const docs = await _getPackDocs(entry.pack);
        const hit  = _resolve(docs, entry.q || []);
        if (!hit) {
          console.warn(`Warhammer DBC | Бестиарий: для «${actorName}» не найден предмет `
                     + `[${entry.pack}] по токенам ${JSON.stringify(entry.q)} — пропущено.`);
          continue;
        }
        const obj = hit.toObject();
        delete obj._id; delete obj.folder; delete obj.ownership;
        obj.system = obj.system || {};
        if (entry.equipped !== undefined && "equipped" in obj.system) obj.system.equipped = entry.equipped;
        if (entry.stacks !== undefined && "stacks" in obj.system) obj.system.stacks = entry.stacks;
        if (entry.qty !== undefined && "quantity" in obj.system) obj.system.quantity = entry.qty;
        if (obj.type === "implant" || obj.type === "cybernetic") {
          foundry.utils.setProperty(obj, "flags.warhammer-dbc.installed", true);
        }
        items.push(obj);
      }
      return items;
    };

    try {
      const index    = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const missing  = BESTIARY_LIBRARY.filter(d => !existing.has(d.name));
      if (!missing.length && !seedMode.sync) return;

      // 1) Папки (тип Actor): если Бестиарий уже разложен по книгам (BOOK_FOLDER_NAMES),
      //    кладём добавляемые записи внутрь соответствующей книжной папки, не плодя дубликаты корней.
      const hasBookRoots = (pack.folders?.contents ?? [])
        .some(f => !(f.folder?.id ?? f.folder) && BOOK_FOLDER_NAMES.has(f.name));
      const bookKeyForBestiary = (d) => {
        const explicit = normalizeBookKey(d.system?.book);
        if (explicit) return explicit;
        const root = String(d.folderParent || d.folder || "");
        const src = String(d.system?.source || d.system?.notes || "");
        if (/Повелители Ночи|Liber Noctis/i.test(`${root} ${src}`)) return "noctis";
        if (/Жаб(ья|ьей) Книг/i.test(`${root} ${src}`)) return "toad";
        if (/Книг[аиуе] Трона/i.test(`${root} ${src}`)) return "throne";
        if (/Друкхар|Арлекин|Экзодит|Иннари|Ответвлени/i.test(`${root} ${src}`) || d.system?.drukhari) return "aeldari-branches";
        if (/Аэльдари|Эльдар|Азуриан/i.test(`${root} ${src}`)) return "aeldari";
        if (/Книг[аиуе] Пустоты/i.test(`${root} ${src}`)) return "void";
        if (/Ассасин и Культ Смерти|Культ[аы]? Смерти/i.test(`${root} ${src}`)) return "deathcult";
        return "core";
      };
      const bestiaryPathFor = (d) => {
        const segs = [d.folderParent, d.folder].filter(Boolean);
        if (!hasBookRoots) return segs;
        const bookName = BOOKS[bookKeyForBestiary(d)] || BOOKS.core;
        const stripRe = BOOK_ROOT_STRIP_BY_NAME.get(bookName);
        while (segs.length && (BOOK_FOLDER_NAMES.has(segs[0]) || stripRe?.test(segs[0]))) segs.shift();
        return [bookName, ...segs];
      };
      const folderCache = {};
      const ensureActorFolder = async (d) => {
        const segs = bestiaryPathFor(d);
        if (!segs.length) return null;
        await _unlockPack(pack);
        return _ensureWeaponFolder(pack, segs, folderCache);
      };

      // 2) Неразрушающе добавляем недостающих акторов (по имени).
      const toAdd    = [];
      for (const d of missing) {
        for (const entry of d.kit || []) {
          if (entry.inline) continue;
          if (!kitQueries.has(entry.pack)) kitQueries.set(entry.pack, []);
          kitQueries.get(entry.pack).push(entry.q || []);
        }
      }
      for (const d of missing) {
        const items = await _buildItems(d.name, d.kit);
        const art = resolveBestiaryArt(d);
        const tokDim = bestiaryTokenDim(d);
        const pt = d.prototypeToken || {};
        const folderId = await ensureActorFolder(d);
        toAdd.push({
          name: d.name, type: d.type ?? "character", img: art.img,
          folder: folderId, system: d.system, items,
          prototypeToken: { ...pt, displayName: pt.displayName ?? 30, width: pt.width || tokDim, height: pt.height || tokDim, texture: { ...(pt.texture || {}), src: art.token } },
          flags: { "warhammer-dbc": { setupDone: true } }
        });
      }
      if (toAdd.length) {
        await _unlockPack(pack);
        await _batchCreate(Actor, toAdd, pack, 20);
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Бестиарий: добавлено ${toAdd.length} акт.`);
        ui.notifications?.info(`Warhammer DBC: в бестиарий добавлено ${toAdd.length} существ.`);
      }

      // 3–4) Миграция уже засеянных акторов (оружие и портреты/токены) — только при sync
      if (seedMode.sync) {
        const wByName = new Map(
          [...AELDARI_WEAPONS, ...MECHADENDRITE_WEAPONS].map(w => [w.name, w.system]));
        const allActors = await pack.getDocuments();
        for (const actor of allActors) {
          const embUpd = [];
          for (const it of actor.items) {
            if (it.type !== "weapon") continue;
            const src = wByName.get(it.name);
            if (!src) continue;
            const u = { _id: it.id };
            if ((it.system?.weaponType  ?? "") !== (src.weaponType  ?? "")) u["system.weaponType"]  = src.weaponType;
            if ((it.system?.weaponClass ?? "") !== (src.weaponClass ?? "")) u["system.weaponClass"] = src.weaponClass;
            if (Object.keys(u).length > 1) embUpd.push(u);
          }
          if (embUpd.length) {
            await _unlockPack(pack);
            await actor.updateEmbeddedDocuments("Item", embUpd);
            seedMode.changed += 1;
          }
        }
        const byNameLib = new Map(BESTIARY_LIBRARY.map(d => [d.name, d]));
        const artUpdates = [];
        for (const actor of allActors) {
          const lib = byNameLib.get(actor.name) || { name: actor.name, type: actor.type, img: actor.img, folderParent: actor.folder?.folder?.name || "", folder: actor.folder?.name || "", system: actor.system };
          const art = resolveBestiaryArt(lib);
          const curTok = actor.prototypeToken?.texture?.src || "";
          const needImg = isPlaceholderArt(actor.img);
          const needTok = isPlaceholderArt(curTok) || (needImg && curTok === actor.img);
          if (needImg || needTok) {
            const u = { _id: actor.id };
            if (needImg) u.img = art.img;
            if (needTok) u["prototypeToken.texture.src"] = art.token;
            artUpdates.push(u);
          }
        }
        if (artUpdates.length) {
          await _unlockPack(pack);
          await _batchUpdate(Actor, artUpdates, pack, 20);
          seedMode.changed += artUpdates.length;
          seedLog(`Warhammer DBC | Бестиарий: обновлены портреты/токены у ${artUpdates.length} акт.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить бестиарий:", e);
      throw e;
    }
  });
}
