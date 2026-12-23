// module/automation/rules/elite/compendium-seed.mjs
// Идемпотентная заливка трейтов и талантов кастомных элитных архетипов в компендиумы Foundry.

import { NS, isActiveGM, getSetting, toSlug } from "../../core/utils.mjs";
import { invalidatePack, selectedPackDocs } from "../../../helpers/pack-cache.mjs";
import {
  CUSTOM_ELITES,
  ROOT_FOLDER,
  buildEliteTraitItems,
  buildEliteTalentItems
} from "./zagonshchik.mjs";

const COMPENDIUM_TARGETS = Object.freeze([
  { packId: `${NS}.traits`, kind: "traits", build: buildEliteTraitItems },
  { packId: `${NS}.talents`, kind: "talents", build: buildEliteTalentItems }
]);

function folderIdOf(ref) {
  if (!ref) return null;
  if (typeof ref === "string") return ref;
  return ref.id ?? ref._id ?? null;
}

function packFolderList(pack) {
  const f = pack?.folders;
  if (!f) return [];
  if (Array.isArray(f)) return f;
  if (Array.isArray(f.contents)) return f.contents;
  if (typeof f[Symbol.iterator] === "function") return [...f];
  return [];
}

function findPackFolder(pack, name, parentId) {
  const wantParent = parentId ?? null;
  return packFolderList(pack).find(f => f?.name === name && (folderIdOf(f?.folder) ?? null) === wantParent) || null;
}

function docInEliteFolder(doc, eliteName, childFolderId) {
  if (!doc) return false;
  if (childFolderId && folderIdOf(doc.folder) === childFolderId) return true;
  if (doc.folder && typeof doc.folder === "object") {
    return doc.folder.name === eliteName && doc.folder.folder?.name === ROOT_FOLDER;
  }
  return false;
}

function normalizeAptitudes(raw) {
  return Array.isArray(raw) ? raw.filter(Boolean) : [];
}

function prepareSeedDocument(item, packId, folderId) {
  const sys = { ...(item.system || {}) };
  if (packId === `${NS}.talents`) {
    // Уважаем намеренно пустые aptitudes: [] для Нейтральных талантов (250/500/750 XP, напр. Загонщик).
    sys.aptitudes = normalizeAptitudes(sys.aptitudes);
    if (!sys.slug) {
      const slug = toSlug(item.name);
      if (slug) sys.slug = slug;
    }
  }
  return {
    name: item.name,
    type: item.type,
    img: item.img,
    folder: folderId,
    system: sys
  };
}

/**
 * Идемпотентно залить трейты и таланты кастомных элитных архетипов в компендиумы
 * `warhammer-dbc.traits` и `warhammer-dbc.talents` в папку `Элитные архетипы → <имя>`,
 * чтобы `elite-become.mjs` находил их через `packDocs("warhammer-dbc.traits")`.
 *
 * Защищено `isActiveGM()` и настройкой `enableCustomElites`; временно разблокирует
 * заблокированный пак и гарантированно возвращает блокировку в `finally`.
 * После записи сбрасывает кэш `pack-cache.mjs`.
 */
export async function seedCustomElitesToCompendiums(elites = CUSTOM_ELITES, opts = {}) {
  const result = {
    seeded: false,
    skippedReason: "",
    packs: {}
  };

  if (!getSetting("enableCustomElites", true)) {
    result.skippedReason = "custom-elites-disabled";
    return result;
  }

  if (!isActiveGM()) {
    result.skippedReason = "not-active-gm";
    return result;
  }

  const packsSource = opts.packs ?? globalThis.game?.packs;
  if (!packsSource || typeof packsSource.get !== "function") {
    result.skippedReason = "no-packs";
    return result;
  }

  const FolderCls = opts.FolderClass ?? globalThis.Folder;
  const ItemCls = opts.ItemClass ?? globalThis.Item;
  if (!FolderCls || !ItemCls) {
    result.skippedReason = "missing-document-classes";
    return result;
  }

  const validElites = (Array.isArray(elites) ? elites : []).filter(e => e?.name);
  if (!validElites.length) {
    result.skippedReason = "no-elites";
    return result;
  }

  const modifiedPackIds = [];

  for (const target of COMPENDIUM_TARGETS) {
    const pack = packsSource.get(target.packId);
    if (!pack) {
      result.packs[target.packId] = { missing: true, createdFolders: 0, createdItems: 0 };
      continue;
    }

    let rootFolder = findPackFolder(pack, ROOT_FOLDER, null);
    const roots = new Set(packFolderList(pack).filter(f => f.name === ROOT_FOLDER).map(folderIdOf));
    const groups = new Set(validElites.map(e => e.name));
    const children = new Set(packFolderList(pack)
      .filter(f => groups.has(f.name) && (roots.has(folderIdOf(f.folder)) || (!rootFolder && !f.folder)))
      .map(folderIdOf));
    const docs = typeof pack.getDocuments === "function"
      ? await selectedPackDocs(pack, rows => rows.filter(row => children.has(row.folder)))
      : [];

    // Предварительно оцениваем недостающие, изменившиеся и устаревшие документы в папке элитки (быстрый выход без unlock)
    const elitePlans = validElites.map(elite => {
      const wantedItems = target.build(elite);
      const wantedNames = new Set(wantedItems.map(i => i.name));
      const childFolder = rootFolder ? findPackFolder(pack, elite.name, folderIdOf(rootFolder)) : null;
      const folderDocs = docs.filter(d => docInEliteFolder(d, elite.name, folderIdOf(childFolder)));
      const missingItems = wantedItems.filter(item => !folderDocs.some(d => d?.name === item.name));
      const updateItems = [];
      for (const item of wantedItems) {
        const cur = folderDocs.find(d => d?.name === item.name);
        if (!cur) continue;
        const sys = cur.system || {};
        const wantSys = item.system || {};
        const wantApts = normalizeAptitudes(wantSys.aptitudes);
        const curApts = normalizeAptitudes(sys.aptitudes);
        const changed = (sys.benefit || "") !== (wantSys.benefit || "")
          || (target.kind === "talents" && (
            Number(sys.tier) !== Number(wantSys.tier)
            || (sys.requirement || "") !== (wantSys.requirement || "")
            || (sys.god || "") !== (wantSys.god || "")
            || JSON.stringify(curApts) !== JSON.stringify(wantApts)
          ));
        if (changed) updateItems.push({ cur, item });
      }
      const staleDocs = folderDocs.filter(d => !wantedNames.has(d?.name));
      return {
        elite,
        wantedItems,
        childFolder,
        missingItems,
        updateItems,
        staleDocs
      };
    });

    const needRoot = !rootFolder && elitePlans.some(p => p.wantedItems.length > 0);
    const needAnyChild = elitePlans.some(p => p.wantedItems.length > 0 && !p.childFolder);
    const needAnyItems = elitePlans.some(p => p.missingItems.length > 0 || p.updateItems.length > 0 || p.staleDocs.length > 0);

    if (!needRoot && !needAnyChild && !needAnyItems) {
      result.packs[target.packId] = { missing: false, createdFolders: 0, createdItems: 0, updatedItems: 0, deletedItems: 0, alreadyUpToDate: true };
      continue;
    }

    let createdFolders = 0;
    let createdItems = 0;
    let updatedItems = 0;
    let deletedItems = 0;
    const wasLocked = Boolean(pack.locked);

    if (wasLocked && typeof pack.configure === "function") {
      await pack.configure({ locked: false });
    }

    try {
      const packType = pack.documentName || "Item";
      const packCollection = pack.collection || target.packId;

      if (!rootFolder) {
        rootFolder = await FolderCls.create(
          { name: ROOT_FOLDER, type: packType, folder: null, sorting: "m" },
          { pack: packCollection }
        );
        createdFolders += 1;
      }

      const rootId = folderIdOf(rootFolder);
      const docsToCreate = [];
      const docsToUpdate = [];
      const idsToDelete = [];

      for (const plan of elitePlans) {
        if (!plan.wantedItems.length) continue;
        let childFolder = plan.childFolder ?? findPackFolder(pack, plan.elite.name, rootId);
        if (!childFolder) {
          childFolder = await FolderCls.create(
            { name: plan.elite.name, type: packType, folder: rootId, sorting: "m" },
            { pack: packCollection }
          );
          createdFolders += 1;
        }
        const childId = folderIdOf(childFolder);
        for (const item of plan.missingItems) {
          docsToCreate.push(prepareSeedDocument(item, target.packId, childId));
        }
        for (const { cur, item } of plan.updateItems) {
          const prep = prepareSeedDocument(item, target.packId, childId);
          docsToUpdate.push({ _id: cur.id ?? cur._id, img: prep.img, system: prep.system });
        }
        for (const stale of plan.staleDocs) {
          const sid = stale?.id ?? stale?._id;
          if (sid) idsToDelete.push(sid);
        }
      }

      if (idsToDelete.length && typeof ItemCls.deleteDocuments === "function") {
        await ItemCls.deleteDocuments(idsToDelete, { pack: packCollection });
        deletedItems = idsToDelete.length;
      }
      if (docsToUpdate.length && typeof ItemCls.updateDocuments === "function") {
        await ItemCls.updateDocuments(docsToUpdate, { pack: packCollection });
        updatedItems = docsToUpdate.length;
      }
      if (docsToCreate.length) {
        if (typeof ItemCls.createDocuments === "function") {
          await ItemCls.createDocuments(docsToCreate, { pack: packCollection });
        } else if (typeof ItemCls.create === "function") {
          for (const d of docsToCreate) {
            await ItemCls.create(d, { pack: packCollection });
          }
        }
        createdItems = docsToCreate.length;
      }
    } finally {
      if (wasLocked && !pack.locked && typeof pack.configure === "function") {
        await pack.configure({ locked: true }).catch(err =>
          console.warn(`${NS} | Не удалось заново заблокировать '${target.packId}':`, err)
        );
      }
    }

    if (createdFolders > 0 || createdItems > 0 || updatedItems > 0 || deletedItems > 0) {
      modifiedPackIds.push(target.packId);
    }
    result.packs[target.packId] = { missing: false, createdFolders, createdItems, updatedItems, deletedItems };
  }

  if (modifiedPackIds.length) {
    result.seeded = true;
    const invalidateFn = opts.packCache?.invalidatePack ?? invalidatePack;
    if (typeof invalidateFn === "function") {
      for (const packId of modifiedPackIds) {
        invalidateFn(packId);
      }
    } else {
      console.info(
        `${NS} | Залиты кастомные элитные архетипы в компендиумы: ${modifiedPackIds.join(", ")}`
      );
    }
  }

  return result;
}
