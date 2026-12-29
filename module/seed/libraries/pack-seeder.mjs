// module/seed/libraries/pack-seeder.mjs
// Универсальный заливщик однородных Item-компендиумов арсенала:
//   • в режиме !seedMode.sync проверяет индекс ДО разблокировки пака (не трогает lock без нужды);
//   • сохраняет `img` записей библиотеки при создании;
//   • в режиме seedMode.sync обновляет папки, поля syncKeys, канонические эффекты (с -= удалением)
//     и дополнительные поля через `syncExtra`.

import { seedMode } from "../runner.mjs";
import { seedLog } from "./sync-keys.mjs";
import { _diffSystemFields, _applyEffectsPatch } from "./diff-helpers.mjs";
import {
  _matchesWantPath, _applyRenames, _rankCanonicalDocs, _ensureWeaponFolder,
  _unlockPack, _indexMissing, _batchCreate, _batchUpdate
} from "./pack-ops.mjs";

export async function seedItemPack({
  packId,
  label,
  items,
  syncKeys,
  defaultType = "",
  typeKey = "",
  useFolders = true,
  applyRenames = false,
  pruneDuplicates = false,
  ensureEffects = false,
  getName = (x) => x.name,
  getType = (x) => x.type || defaultType,
  getImg = (x) => x.img,
  getPath = (x) => x.folder,
  getSystem = (x) => x.system,
  syncExtra = null
}) {
  const pack = game.packs.get(packId);
  if (!pack) throw new Error(`Компендиум '${packId.replace(/^warhammer-dbc\./, "")}' не найден.`);

  const buildCreatePayload = async (entry, cache) => {
    const type = getType(entry);
    const img = getImg(entry);
    const path = useFolders ? getPath(entry) : null;
    const folder = (useFolders && path) ? await _ensureWeaponFolder(pack, path, cache) : undefined;
    return {
      name: getName(entry),
      type,
      ...(img ? { img } : {}),
      ...(folder !== undefined ? { folder } : {}),
      system: getSystem(entry)
    };
  };

  if (!seedMode.sync) {
    const namedItems = items.map(e => ({ name: getName(e), entry: e }));
    const missing = await _indexMissing(pack, namedItems);
    if (!missing.length) return;
    await _unlockPack(pack);
    const cache = {};
    const toAdd = [];
    for (const { entry } of missing) {
      toAdd.push(await buildCreatePayload(entry, cache));
    }
    await _batchCreate(Item, toAdd, pack);
    seedMode.changed += toAdd.length;
    seedLog(`Warhammer DBC | ${label}: добавлено ${toAdd.length}.`);
    return;
  }

  await _unlockPack(pack);
  const renamedIds = new Set();
  if (applyRenames) await _applyRenames(pack, { renamedIds });

  const docs = await pack.getDocuments();
  const docsByName = new Map();
  for (const d of docs) {
    const arr = docsByName.get(d.name);
    if (arr) arr.push(d); else docsByName.set(d.name, [d]);
  }
  const matchedIds = new Set();
  const wantSourcesByName = new Map();
  const cache = {};
  const toAdd = [];
  const toUpdate = [];

  for (const entry of items) {
    const name = getName(entry);
    const wantSys = getSystem(entry);
    if (!wantSourcesByName.has(name)) wantSourcesByName.set(name, new Set());
    wantSourcesByName.get(name).add(wantSys?.source || "");
    const cands = (docsByName.get(name) || []).filter(d => !matchedIds.has(d.id));
    const wantPath = useFolders ? getPath(entry) : null;
    const ex = _rankCanonicalDocs(pack, cands, wantPath, renamedIds)[0] || null;
    if (!ex) {
      toAdd.push(await buildCreatePayload(entry, cache));
      continue;
    }
    matchedIds.add(ex.id);
    const upd = { _id: ex.id };
    if (useFolders) {
      if (wantPath && !_matchesWantPath(pack, ex, wantPath)) {
        upd.folder = await _ensureWeaponFolder(pack, wantPath, cache);
      }
    }
    _diffSystemFields(ex.system, wantSys, syncKeys, upd, typeKey);
    if (ensureEffects && !("system.effects" in upd)) {
      _applyEffectsPatch(ex.system?.effects, wantSys?.effects, upd, typeKey || getType(entry));
    }
    if (typeof syncExtra === "function") {
      syncExtra(ex, wantSys, upd, entry);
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
  let removedDups = 0;
  if (pruneDuplicates) {
    const dupIds = [];
    for (const d of docs) {
      if (matchedIds.has(d.id)) continue;
      const knownSources = wantSourcesByName.get(d.name);
      if (!knownSources) continue;
      const docSrc = d.system?.source || "";
      if (docSrc && !knownSources.has(docSrc)) continue;
      dupIds.push(d.id);
    }
    if (dupIds.length) {
      await Item.deleteDocuments(dupIds, { pack: pack.collection });
      removedDups = dupIds.length;
      seedMode.changed += removedDups;
    }
  }
  if (toAdd.length || toUpdate.length || removedDups) {
    seedLog(`Warhammer DBC | ${label}: добавлено ${toAdd.length}, обновлено ${toUpdate.length}${removedDups ? `, удалено дубликатов ${removedDups}` : ""}.`);
  }
}
