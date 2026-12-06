// module/seed/libraries/actors.mjs — Actor-сидеры: «Техника» и «Бестиарий».
import { registerSeeder, seedMode } from "../runner.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, seedLog,
  _diffSystemFields, _diffEffects, _withSlug, _matchesWantPath, _unlockPack
} from "./common.mjs";

export function registerActorSeeders() {
  // ─── Автозаполнение компендиума «Техника» (Actor) ───────────────────────────
  // Неразрушающе по имени. Орудия и черты резолвятся из библиотек-констант
  // (VEHICLE_WEAPONS/VEHICLE_TRAITS) по EN-подстроке — детерминированно, без
  // зависимости от порядка наполнения паков. Места (stations) создаются из crew,
  // орудия привязываются к первому месту своей роли.
  registerSeeder("vehicles", ["vehicle-library.mjs", "vehicle-traits.mjs", "vehicle-weapons-library.mjs", "aeldari-vehicles-ext.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { VEHICLE_LIBRARY } = await import("../../constants/vehicle-library.mjs");
    const { VEHICLE_TRAITS } = await import("../../constants/vehicle-traits.mjs");
    const { VEHICLE_WEAPONS } = await import("../../constants/vehicle-weapons-library.mjs");
    if (!game.user.isGM) return;
    const pack = game.packs.get("warhammer-dbc.vehicles");
    if (!pack) { console.warn("Warhammer DBC | Компендиум 'vehicles' не найден."); return; }

    const lc = (s) => (s || "").toLowerCase();
    // Резолв данных предмета по EN-подстроке имени «EN / RU».
    const resolveWeapon = (token) => {
      const t = lc(token);
      return VEHICLE_WEAPONS.find(w => lc(w.name) === t)
          || VEHICLE_WEAPONS.find(w => lc(w.name).includes(t));
    };
    const resolveTrait = (token) => {
      const t = lc(token);
      return VEHICLE_TRAITS.find(w => lc(w.name).includes(t));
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

    // Черты машины (копии из библиотеки или заглушки; рейтинг X — дефлектор и т.п.).
    const buildTraits = (v) => {
      const items = [];
      for (const traitSpec of (v._traits || [])) {
        const isObj  = typeof traitSpec !== "string";
        const tk     = isObj ? traitSpec.name : traitSpec;
        const r1 = isObj ? traitSpec.rating  : null;
        const r2 = isObj ? traitSpec.rating2 : null;
        const r3 = isObj ? traitSpec.rating3 : null;
        const applyRatings = (sys) => {
          if (r1 != null) { sys.hasRating  = true; sys.rating  = r1; }
          if (r2 != null) { sys.hasRating2 = true; sys.rating2 = r2; }
          if (r3 != null) { sys.hasRating3 = true; sys.rating3 = r3; }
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
      "notes", "gmNotes", "openTopped", "traits", "book", "source"
    ];
    const VEH_EMB_WEAPON_KEYS = WEAPON_SYNC_KEYS.filter(k => k !== "book" && k !== "source")
      .concat(["attackBonus", "book", "source"]);
    const VEH_EMB_TRAIT_KEYS = [
      "description", "notes", "benefit", "hasRating", "rating",
      "hasRating2", "rating2", "hasRating3", "rating3"
    ];

    try {
      if (!seedMode.sync) {
        const index = await pack.getIndex();
        const existing = new Set(index.map(e => e.name));
        const missing = VEHICLE_LIBRARY.filter(v => !existing.has(v.name));
        if (!missing.length) return;
        await _unlockPack(pack);
        const folders = pack.folders?.contents ?? [];
        const idByName = {};
        for (const f of folders) if (!f.folder) idByName[f.name] = f.id;
        for (const fn of [...new Set(missing.map(v => v.folder).filter(Boolean))]) {
          if (idByName[fn]) continue;
          const [cf] = await Folder.createDocuments([{ name: fn, type: "Actor", sorting: "m" }], { pack: pack.collection });
          idByName[fn] = cf.id;
        }
        const toAdd = missing.map(v => {
          const { stations, firstByRole } = buildStations(v);
          const items = [...buildSlotWeapons(v, firstByRole), ...buildTraits(v)];
          return {
            name: v.name, type: "vehicle",
            img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg",
            folder: idByName[v.folder] ?? null,
            system: { ...v.system, stations },
            items
          };
        });
        await Actor.createDocuments(toAdd, { pack: pack.collection });
        seedMode.changed += toAdd.length;
        seedLog(`Warhammer DBC | Техника: добавлено ${toAdd.length}.`);
        ui.notifications?.info(`Warhammer DBC: техника — добавлено ${toAdd.length}.`);
        return;
      }

      await _unlockPack(pack);
      const folders = pack.folders?.contents ?? [];
      const idByName = {};
      for (const f of folders) if (!f.folder) idByName[f.name] = f.id;
      for (const fn of [...new Set(VEHICLE_LIBRARY.map(v => v.folder).filter(Boolean))]) {
        if (idByName[fn]) continue;
        const [cf] = await Folder.createDocuments([{ name: fn, type: "Actor", sorting: "m" }], { pack: pack.collection });
        idByName[fn] = cf.id;
      }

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
          if (v.folder && !_matchesWantPath(pack, actor, [v.folder])) {
            const wantFolder = idByName[v.folder] ?? null;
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
            const embWUpd = [];
            for (const w of weps) {
              const libW = vwByName.get(w.name) || resolveWeapon(w.name);
              if (!libW) continue;
              const u = { _id: w.id };
              _diffSystemFields(w.system, _withSlug(libW, "weapon"), VEH_EMB_WEAPON_KEYS, u);
              if (Object.keys(u).length > 1) embWUpd.push(u);
            }
            if (embWUpd.length) {
              await actor.updateEmbeddedDocuments("Item", embWUpd);
              changed = true;
            }
          }

          const wantTraits = buildTraits(v);
          const curTraits = actor.items.filter(i => i.type === "vehicleTrait");
          const curTraitByName = new Map(curTraits.map(t => [t.name, t]));
          const addTraits = [], updTraits = [];
          for (const wt of wantTraits) {
            const exT = curTraitByName.get(wt.name);
            if (!exT) { addTraits.push(wt); continue; }
            const u = { _id: exT.id };
            _diffSystemFields(exT.system, wt.system, VEH_EMB_TRAIT_KEYS, u);
            if (_diffEffects(exT.system?.effects, wt.system?.effects)) u["system.effects"] = wt.system.effects;
            if (Object.keys(u).length > 1) updTraits.push(u);
          }
          if (addTraits.length) { await actor.createEmbeddedDocuments("Item", addTraits); changed = true; }
          if (updTraits.length) { await actor.updateEmbeddedDocuments("Item", updTraits); changed = true; }

          if (changed) migrated++;
          continue;
        }

        // ── Новой машины нет: создаём (места + орудия + черты) ──
        const { stations, firstByRole } = buildStations(v);
        const items = [...buildSlotWeapons(v, firstByRole), ...buildTraits(v)];
        toAdd.push({
          name: v.name, type: "vehicle",
          img: "systems/warhammer-dbc/assets/actor-icons/vehicle.svg",
          folder: idByName[v.folder] ?? null,
          system: { ...v.system, stations },
          items
        });
      }

      if (toAdd.length) {
        await _unlockPack(pack);
        await Actor.createDocuments(toAdd, { pack: pack.collection });
        seedMode.changed += toAdd.length;
      }
      if (migrated) seedMode.changed += migrated;
      if (toAdd.length || migrated) {
        seedLog(`Warhammer DBC | Техника: добавлено ${toAdd.length}, обновлено ${migrated} машин.`);
        ui.notifications?.info(`Warhammer DBC: техника — добавлено ${toAdd.length}, обновлено ${migrated}.`);
      }
    } catch (e) { console.error("Warhammer DBC | Не удалось заполнить «Технику»:", e); }
  });

  // ─── Автозаполнение Бестиария (Actor-компендиум) ────────────────────────────
  // Неразрушающе по имени. Снаряжение/способности (kit) резолвятся из уже
  // существующих компендиумов по гибкому совпадению имени (RU/EN токены) и
  // вкладываются копиями в актора. Отсутствующее пропускается с предупреждением.
  registerSeeder("bestiary", ["nightlords-data.mjs", "nightlords/library.mjs", "aeldari-weapons.mjs", "bestiary-library.mjs", "aeldari-beasts-ext.mjs", "drukhari-bestiary.mjs", "bestiary-portraits.mjs", "toad-npcs.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { AELDARI_WEAPONS, MECHADENDRITE_WEAPONS } = await import("../../constants/aeldari-weapons.mjs");
    const { BESTIARY_LIBRARY } = await import("../../constants/bestiary-library.mjs");
    const { resolveBestiaryArt, isPlaceholderArt, bestiaryTokenDim } = await import("../../constants/bestiary-portraits.mjs");
    if (!game.user.isGM) return;

    const pack = game.packs.get("warhammer-dbc.bestiary");
    if (!pack) { console.warn("Warhammer DBC | Компендиум 'bestiary' не найден."); return; }

    // Кэш документов исходных компендиумов (для резолва снаряжения).
    const _packCache = {};
    const _getPackDocs = async (key) => {
      if (_packCache[key]) return _packCache[key];
      const p = game.packs.get(`warhammer-dbc.${key}`);
      _packCache[key] = p ? await p.getDocuments() : [];
      if (!p) console.warn(`Warhammer DBC | Бестиарий: компендиум '${key}' не найден.`);
      return _packCache[key];
    };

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

    // Собирает массив вложенных предметов актора из его kit.
    const _buildItems = async (actorName, kit) => {
      const items = [];
      for (const entry of (kit || [])) {
        if (entry.inline) { items.push(foundry.utils.deepClone(entry.inline)); continue; }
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
        items.push(obj);
      }
      return items;
    };

    try {
      const index    = await pack.getIndex();
      const existing = new Set(index.map(e => e.name));
      const missing  = BESTIARY_LIBRARY.filter(d => !existing.has(d.name));
      if (!missing.length && !seedMode.sync) return;

      // 1) Папки (тип Actor): родитель + листья по составному ключу «Родитель/Лист».
      const folders = pack.folders?.contents ?? [];
      const byId    = new Map(folders.map(f => [f.id, f]));
      const parentName = (f) => {
        const p = (typeof f.folder === "string") ? byId.get(f.folder) : f.folder;
        return p?.name ?? null;
      };
      const idByKey = {};
      for (const f of folders) {
        const pn = parentName(f);
        idByKey[pn ? `${pn}/${f.name}` : f.name] = f.id;
      }
      const keyFor = (d) => d.folderParent ? `${d.folderParent}/${d.folder}` : d.folder;
      const folderSource = seedMode.sync ? BESTIARY_LIBRARY : missing;
      const parents = [...new Set(folderSource.map(d => d.folderParent).filter(Boolean))];
      for (const pn of parents) {
        if (idByKey[pn]) continue;
        await _unlockPack(pack);
        const [cf] = await Folder.createDocuments([{ name: pn, type: "Actor", sorting: "m" }], { pack: pack.collection });
        idByKey[pn] = cf.id; byId.set(cf.id, cf);
      }
      for (const key of [...new Set(folderSource.map(keyFor))]) {
        if (!key || idByKey[key]) continue;
        const d = folderSource.find(x => keyFor(x) === key);
        await _unlockPack(pack);
        const data = { name: d.folder, type: "Actor", sorting: "m" };
        if (d.folderParent) data.folder = idByKey[d.folderParent];
        const [cf] = await Folder.createDocuments([data], { pack: pack.collection });
        idByKey[key] = cf.id;
      }

      // 2) Неразрушающе добавляем недостающих акторов (по имени).
      const toAdd    = [];
      for (const d of missing) {
        const items = await _buildItems(d.name, d.kit);
        const art = resolveBestiaryArt(d);
        const tokDim = bestiaryTokenDim(d);
        const pt = d.prototypeToken || {};
        toAdd.push({
          name: d.name, type: d.type ?? "character", img: art.img,
          folder: idByKey[keyFor(d)] ?? null, system: d.system, items,
          prototypeToken: { ...pt, width: pt.width || tokDim, height: pt.height || tokDim, texture: { ...(pt.texture || {}), src: art.token } }
        });
      }
      if (toAdd.length) {
        await _unlockPack(pack);
        await Actor.createDocuments(toAdd, { pack: pack.collection });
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
          const needTok = isPlaceholderArt(curTok) || curTok === actor.img;
          if (needImg || needTok) {
            const u = { _id: actor.id };
            if (needImg) u.img = art.img;
            if (needTok) u["prototypeToken.texture.src"] = art.token;
            artUpdates.push(u);
          }
        }
        if (artUpdates.length) {
          await _unlockPack(pack);
          await Actor.updateDocuments(artUpdates, { pack: pack.collection });
          seedMode.changed += artUpdates.length;
          seedLog(`Warhammer DBC | Бестиарий: обновлены портреты/токены у ${artUpdates.length} акт.`);
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Не удалось заполнить бестиарий:", e);
    }
  });
}
