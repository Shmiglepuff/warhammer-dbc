// module/seed/libraries/fill-mod-library.mjs
// Универсальный заливщик библиотек модификаций, талантов, черт, мутаций, снаряжения и др.

import { selectedPackDocs } from "../../helpers/pack-cache.mjs";
import { seedMode } from "../runner.mjs";
import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import {
  BOOK_FOLDER_NAMES, WEAPON_SYNC_KEYS, GEAR_SYNC_KEYS, ARMOR_SYNC_KEYS,
  MOD_SYNC_KEYS, TALENT_SYNC_KEYS, TRAIT_SYNC_KEYS, MUTATION_SYNC_KEYS,
  IMPLANT_SYNC_KEYS, seedLog
} from "./sync-keys.mjs";
import { _valEqual, _diffSystemFields, _applyEffectsPatch } from "./diff-helpers.mjs";
import {
  _folderChainNames, _matchesWantPath, _applyRenames, _rankCanonicalDocs, _unlockPack,
  _batchCreate, _batchUpdate, _ensureWeaponFolder
} from "./pack-ops.mjs";

export async function _fillModLibrary(packId, library, { pruneDuplicates = false } = {}) {
  const defaultType = packId === "warhammer-dbc.traits" ? "trait"
    : packId === "warhammer-dbc.talents" ? "talent"
    : packId === "warhammer-dbc.implants" ? "implant"
    : packId === "warhammer-dbc.gear" ? "gear"
    : "";
  library = library.map(t => {
    let sys = t?.system || {};
    let changed = false;
    if (packId === "warhammer-dbc.talents" && (t?.type === "talent" || !t?.type) && !(sys.aptitudes || []).filter(Boolean).length) {
      sys = { ...sys, aptitudes: ["general"] };
      changed = true;
    }
    if (!sys.slug && defaultType) {
      const slug = inferMechSlug({ ...t, type: t?.type || defaultType, system: sys });
      if (slug) {
        sys = { ...sys, slug };
        changed = true;
      }
    }
    return changed ? { ...t, system: sys } : t;
  });

  const pack = game.packs.get(packId);
  if (!pack) throw new Error(`Warhammer DBC | Компендиум '${packId}' не найден.`);

  const pathOf = (d) => [d.folderParent, d.folder].flat().filter(Boolean);
  const keyFor = (d) => pathOf(d).join("/");

  const run = async () => {
    if (!seedMode.sync) {
      const index = await pack.getIndex();
      const idxCount = new Map();
      for (const e of index) idxCount.set(e.name, (idxCount.get(e.name) || 0) + 1);
      const libCount = new Map();
      for (const d of library) libCount.set(d.name, (libCount.get(d.name) || 0) + 1);
      let anyMissing = false;
      for (const [name, need] of libCount) {
        if ((idxCount.get(name) || 0) < need) { anyMissing = true; break; }
      }
      if (!anyMissing) return;
    }
    await _unlockPack(pack);
    const renamedIds = new Set();
    if (seedMode.sync) await _applyRenames(pack, { renamedIds });
    const folderCache = {};
    const ensurePathId = async (d) => {
      const p = pathOf(d);
      return p.length ? _ensureWeaponFolder(pack, p, folderCache) : null;
    };

    const matchDocs = (docs) => {
      const orderedDocs = _rankCanonicalDocs(pack, docs, null, renamedIds);
      const groups = new Map();
      for (const d of library) { const g = groups.get(d.name); g ? g.push(d) : groups.set(d.name, [d]); }
      const byDoc = new Map(), taken = new Set();
      const libPaths = library.map(pathOf);
      const docMatchesAnyLib = (doc) => libPaths.some(p => _matchesWantPath(pack, doc, p));
      const passes = [
        (doc, d) => !!d.system?.source && doc.system?.source === d.system.source,
        (doc, d) => !!d.system?.god && doc.system?.god === d.system.god && _matchesWantPath(pack, doc, pathOf(d)),
        (doc, d) => _matchesWantPath(pack, doc, pathOf(d)),
        (doc) => !docMatchesAnyLib(doc),
        // Фолбэк для переехавшего в другую папку документа: сопоставляем по имени без конфликта source/god,
        // чтобы переместить существующую запись вместо создания дубликата.
        (doc, d) => !(d.system?.source && doc.system?.source && d.system.source !== doc.system.source)
          && (!d.system?.god || !doc.system?.god || d.system.god === doc.system.god)
      ];
      for (const test of passes) {
        for (const doc of orderedDocs) {
          if (byDoc.has(doc.id)) continue;
          const d = (groups.get(doc.name) ?? []).find(e => !taken.has(e) && test(doc, e));
          if (!d) continue;
          taken.add(d);
          const foreign = d.system?.source && doc.system?.source && d.system.source !== doc.system.source;
          if (!foreign) byDoc.set(doc.id, d);
        }
      }
      return { byDoc, missing: library.filter(d => !taken.has(d)) };
    };

    const before = seedMode.sync ? await pack.getDocuments() : await selectedPackDocs(pack, rows => {
      const names = new Set(library.map(d => d.name));
      return rows.filter(row => names.has(row.name));
    });
    const missing = matchDocs(before).missing;
    const toAdd = [];
    for (const d of missing) {
      const folder = await ensurePathId(d);
      toAdd.push({ name: d.name, type: d.type, img: d.img, folder, system: d.system });
    }
    if (toAdd.length) {
      await _unlockPack(pack);
      await _batchCreate(Item, toAdd, pack);
      seedMode.changed += toAdd.length;
      seedLog(`Warhammer DBC | ${packId}: добавлено ${toAdd.length}.`);
    }
    if (!seedMode.sync) return;

    const docs = toAdd.length ? await pack.getDocuments() : before;
    const { byDoc } = matchDocs(docs);
    const updates = [];
    for (const doc of docs) {
      const d = byDoc.get(doc.id);
      if (!d) continue;
      const cur = doc.system || {}, want = d.system || {};
      const upd = { _id: doc.id };
      _applyEffectsPatch(cur.effects, want.effects, upd, doc.type);
      if ((cur.description ?? "") !== (want.description ?? "")) upd["system.description"] = want.description ?? "";
      if ((cur.requirement ?? "") !== (want.requirement ?? "")) upd["system.requirement"] = want.requirement ?? "";
      if ((cur.benefit ?? "") !== (want.benefit ?? "")) upd["system.benefit"] = want.benefit ?? "";
      _diffSystemFields(cur, want, ["slug", "source", "god", "book"], upd, doc.type);

      if (doc.type === "armorMod" || doc.type === "weaponMod") {
        _diffSystemFields(cur, want, MOD_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "talent") {
        _diffSystemFields(cur, want, TALENT_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "trait") {
        _diffSystemFields(cur, want, TRAIT_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "mutation") {
        _diffSystemFields(cur, want, MUTATION_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "tool" || doc.type === "gear") {
        _diffSystemFields(cur, want, GEAR_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "armor") {
        _diffSystemFields(cur, want, ARMOR_SYNC_KEYS, upd, doc.type);
        if (want.ablative !== undefined && (cur.ablative?.max ?? 0) !== (want.ablative?.max ?? 0)) {
          upd["system.ablative.max"] = want.ablative.max ?? 0;
          if ((cur.ablative?.max ?? 0) === 0 && (cur.ablative?.value ?? 0) === 0) {
            upd["system.ablative.value"] = want.ablative.value ?? want.ablative.max ?? 0;
          }
        }
      } else if (doc.type === "weapon") {
        _diffSystemFields(cur, want, WEAPON_SYNC_KEYS, upd, doc.type);
      } else if (doc.type === "implant") {
        _diffSystemFields(cur, want, IMPLANT_SYNC_KEYS, upd, doc.type);
        if (want.shield !== undefined && !_valEqual(cur.shield, want.shield)) upd["system.shield"] = want.shield;
      }

      if (Object.keys(upd).length > 1) updates.push(upd);
    }
    if (updates.length) {
      await _unlockPack(pack);
      await _batchUpdate(Item, updates, pack);
      seedMode.changed += updates.length;
      seedLog(`Warhammer DBC | ${packId}: обновлено ${updates.length}.`);
    }

    const folderMoves = [];
    for (const doc of docs) {
      const d = byDoc.get(doc.id);
      if (!d) continue;
      if (_matchesWantPath(pack, doc, pathOf(d))) continue;
      const targetId = await ensurePathId(d);
      const curId = doc.folder?.id ?? doc.folder ?? null;
      if (curId !== targetId) folderMoves.push({ _id: doc.id, folder: targetId });
    }
    if (folderMoves.length) {
      await _unlockPack(pack);
      await _batchUpdate(Item, folderMoves, pack);
      seedMode.changed += folderMoves.length;
      seedLog(`Warhammer DBC | ${packId}: перенесено ${folderMoves.length} в новые папки.`);
    }

    if (pruneDuplicates) {
      const libSourcesByName = new Map();
      for (const d of library) {
        if (!libSourcesByName.has(d.name)) libSourcesByName.set(d.name, new Set());
        libSourcesByName.get(d.name).add(d.system?.source || "");
      }
      const dupIds = [];
      for (const doc of docs) {
        if (byDoc.has(doc.id)) continue;
        const knownSources = libSourcesByName.get(doc.name);
        if (!knownSources) continue;
        const docSrc = doc.system?.source || "";
        if (docSrc && !knownSources.has(docSrc)) continue;
        dupIds.push(doc.id);
      }
      if (dupIds.length) {
        await _unlockPack(pack);
        await Item.deleteDocuments(dupIds, { pack: pack.collection });
        seedMode.changed += dupIds.length;
        seedLog(`Warhammer DBC | ${packId}: удалено дубликатов ${dupIds.length}.`);
      }
    }

    const parents = [...new Set(library.map(d => d.folderParent).filter(Boolean))];
    const wantedKeys = new Set([...library.map(keyFor), ...parents]);
    const fresh = pack.folders?.contents ?? [];
    const allDocs = await pack.getDocuments();
    const usedFolderIds = new Set(allDocs.map(x => x.folder?.id ?? x.folder).filter(Boolean));
    const parentOfFolder = new Set(fresh.map(f => (typeof f.folder === "string") ? f.folder : f.folder?.id).filter(Boolean));
    const toPrune = fresh.filter(f => {
      const chain = _folderChainNames(pack, f.id);
      if (chain.length && BOOK_FOLDER_NAMES.has(chain[0])) return false;
      const key = chain.join("/");
      return !wantedKeys.has(key) && !usedFolderIds.has(f.id) && !parentOfFolder.has(f.id);
    });
    if (toPrune.length) {
      await _unlockPack(pack);
      await Folder.deleteDocuments(toPrune.map(f => f.id), { pack: pack.collection });
      seedLog(`Warhammer DBC | ${packId}: удалено пустых папок ${toPrune.length}.`);
    }
  };

  try {
    await run();
  } catch (e) {
    if (/locked/i.test(e?.message ?? "")) {
      try {
        await _unlockPack(pack);
        await run();
        return;
      } catch (e2) {
        console.error(`Warhammer DBC | Не удалось заполнить '${packId}' (повтор):`, e2);
        throw e2;
      }
    }
    console.error(`Warhammer DBC | Не удалось заполнить '${packId}':`, e);
    throw e;
  }
}
