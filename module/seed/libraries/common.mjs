// module/seed/libraries/common.mjs — общие хелперы, таблицы синхронизации и заполнитель паков.
import { seedMode, unlockSeedPack, withUnlockedPack } from "../runner.mjs";
import { BOOKS } from "../organize.mjs";
import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import { SYSTEM_DEFAULTS } from "../../data/defaults.mjs";
import { deepEqual } from "../world-sync/utils.mjs";

export { withUnlockedPack };

export const seedLog = (...args) => {
  let dbg = false;
  try { dbg = !!globalThis.game?.settings?.get?.("warhammer-dbc", "debugLogging"); } catch (e) {}
  if (seedMode.sync || dbg) console.log(...args);
};

export const BOOK_FOLDER_NAMES = new Set(Object.values(BOOKS));

export const BOOK_ROOT_STRIP_BY_NAME = new Map([
  [BOOKS.noctis,              /^Повелители Ночи$/i],
  [BOOKS.toad,                /^Жабья Книга/i],
  [BOOKS.throne,              /^Книга Трона$/i],
  [BOOKS.void,                /^Книга Пустоты$/i],
  [BOOKS.aeldari,             /^(?:Книга Аэльдари|АЭЛЬДАРИ)$/i],
  [BOOKS["aeldari-branches"], /^Книга Аэльдари:\s*Ответвления$/i],
  [BOOKS["aeldari-tech"],     /^Книга Аэльдари:\s*Техника$/i],
  [BOOKS.machines,            /^DoomBC Machines$/i],
  [BOOKS.houserules,          /^Хоумрулы$/i]
]);

export const CATALOG_WATCH_FILES = [
  "constants/catalog/item-patches.mjs",
  "constants/catalog/new-items.mjs"
];

// Поля профиля оружия, которые синхронизатор подтягивает из библиотеки в
// компендиум. Состояние экземпляра (magazineCur, quality, installedOn, equipped, loadedAmmoId) — нет.
export const WEAPON_SYNC_KEYS = [
  "weaponClass", "weaponType", "category", "range", "reach", "rof_single", "rof_semi", "rof_full",
  "damage", "damageType", "damageSubtype", "penetration", "magazineMax", "reload",
  "availability", "weight", "attackBonus", "special", "description", "notes", "weaponProps",
  "rangeBands", "balance", "profiles", "profileLabel", "grips",
  "offProfile", "gripProps2h", "corEffects",
  "shieldAP", "shieldZones", "shieldForm", "drukhari", "book", "source", "houserule", "slug"
];

// Поля боеприпасов, которые синхронизатор подтягивает из библиотеки в компендиум.
export const AMMO_SYNC_KEYS = [
  "description", "weaponTypes", "ammoCategory", "rarity", "weight",
  "availability", "attackMod", "damageMod", "damageDiceMod",
  "damageTypeOverride", "damageSubtype", "penetrationMod", "rangeMod",
  "rangeMultiplier", "reliabilityMod", "clipMult", "clipMod", "clipSet",
  "rofSemiMod", "rofFullMod", "rofSemiSet", "rofFullSet",
  "semiMod", "fullMod", "aimMod", "critBonus", "targetEvadeMod",
  "shieldRatingPenalty", "noDamage", "dieSizeOverride", "tearingExtra",
  "special", "properties", "removeProps", "propDeltas", "condMods",
  "drukhari", "book", "source"
];

// Поля снаряжения и инструментов, которые подтягиваются из библиотеки.
export const GEAR_SYNC_KEYS = [
  "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
  "description", "gearCategory", "toolCategory", "qualityEffects",
  "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "eldar", "book", "source", "slug"
];

// Поля профиля брони, которые синхронизатор подтягивает из библиотеки.
// Качество, надетость и ablative.value — состояние экземпляра, их не трогаем.
export const ARMOR_SYNC_KEYS = [
  "armorType", "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
  "maxAgility", "strengthBonus", "wpBonus", "availability", "weight",
  "properties", "propRatings", "apSecond", "agPenalty", "unS", "sizeMin",
  "special", "description", "drukhari", "auramite", "book", "source", "slug"
];

export const MOD_SYNC_KEYS = [
  "availability", "weight", "modGroup", "category", "special", "drukhari",
  "activatable", "book", "weaponProps", "body", "head", "leftArm", "leftLeg",
  "rightArm", "rightLeg", "maxAgility", "strengthBonus", "wpBonus", "stacks",
  "attackBonus", "damage", "damageType", "damageSubtype", "grips", "magazineMax",
  "penetration", "profileLabel", "range", "reload", "rof_full", "rof_semi",
  "rof_single", "sacred", "daemonWeapon", "legacyWeapon", "weaponClass", "weaponType"
];

export const TALENT_SYNC_KEYS = [
  "tier", "aptitudes", "specialization", "book", "weaponProps", "testChar", "testMod", "cost"
];

export const TRAIT_SYNC_KEYS = [
  "hasRating", "rating", "hasRating2", "rating2", "weaponProps", "book", "requirement"
];

export const MUTATION_SYNC_KEYS = [
  "roll", "god", "source", "book", "tier", "specialization", "testChar", "testMod"
];

export const IMPLANT_SYNC_KEYS = [
  "effect", "description", "availability", "weight", "category",
  "linkedWeapon", "bonuses", "book", "source", "slug"
];

export const SHIP_COMPONENT_SYNC_KEYS = [
  "kind", "power", "space", "sp", "rarity", "hulls", "aspects",
  "description", "notes", "essential", "external", "lcBonus", "pcBonus",
  "modChar", "modValue", "shipProps", "hull", "chars", "weapon", "book", "source"
];

export const TECH_POWER_SYNC_KEYS = [
  "miracleType", "rating", "cost", "requirement", "iron", "ironOptional", "extraTypes",
  "variableX", "xLabel", "xMin", "xMax",
  "cognitionCost", "cognitionCostFormula", "energyCost", "energyCostFormula",
  "sustainable", "sustainCost", "sustainHalf", "sustainEnergyCost", "sustainFormula", "sustainConditional", "sustainAction",
  "requiresTest", "testSkill", "testMod", "action", "range", "duration",
  "targetMode", "maxTargets", "shootSubtype",
  "damage", "damageType", "damageSubtype", "penetration", "penFormula",
  "opposed", "weaponProps", "charDamageStat", "charDamageFormula",
  "profiles", "variants",
  "effect", "description", "notes", "discipline", "subtype", "book", "source"
];

// Переименования предметов в компендиумах (старое имя → новое). Нужны, чтобы
// исправление названия не оставляло в паке предмет-сироту со старым профилем.
export const RENAMES = {
  "warhammer-dbc.weapons": {
    "Лонгглаз": "Лонглаз",
    "Плазменный Калибер": "Плазменный Каливер",
    "Плазменный Калибер (Астартес)": "Плазменный Каливер (Астартес)",
    "Волькитовый Калибер": "Волькитовый Каливер",
    "Стаб Карабин [Скитарии]": "Стаб Карабин",
    "Дробовик Отбивная [Альт]": "Дробовик Отбивная",
    "Дробовик Вокс-Леги [Альт]": "Дробовик Вокс-Леги",
    // Разведение одинаковых названий между корбуком и книгой друкхари.
    // В уже засеянном паке под этими именами лежат ИМЕННО друкхарские записи:
    // они идут в библиотеке раньше имперских, поэтому создались первыми, а
    // имперские тёзки просто не добавлялись. Переименование освобождает имя.
    "Бласт Пистолет": "Бласт Пистолет (Друкхари)",
    "Гекатрийский Клинок": "Гекатрийский Клинок (Друкхари)"
  }
};

export function _valEqual(a, b) {
  return deepEqual(a, b);
}

export function _canonicalEffects(typeKey, rawEffects) {
  const defFx = typeKey ? SYSTEM_DEFAULTS.Item?.[typeKey]?.effects : null;
  if (!defFx || typeof defFx !== "object") {
    return rawEffects && typeof rawEffects === "object" ? JSON.parse(JSON.stringify(rawEffects)) : null;
  }
  const base = JSON.parse(JSON.stringify(defFx));
  if (rawEffects && typeof rawEffects === "object") {
    for (const [k, v] of Object.entries(rawEffects)) {
      if (v === undefined) continue;
      if (
        v && typeof v === "object" && !Array.isArray(v) &&
        base[k] && typeof base[k] === "object" && !Array.isArray(base[k])
      ) {
        base[k] = { ...base[k], ...JSON.parse(JSON.stringify(v)) };
      } else {
        base[k] = JSON.parse(JSON.stringify(v));
      }
    }
  }
  return base;
}

export function _diffSystemFields(cur = {}, want = {}, keys, patch = {}, typeKey = "") {
  for (const k of keys) {
    if (k === "effects") {
      if ("system.effects" in patch) continue;
      if (_diffEffects(cur.effects, want.effects, typeKey)) {
        const fullFx = typeKey ? _canonicalEffects(typeKey, want.effects) : want.effects;
        if (fullFx) patch["system.effects"] = fullFx;
      }
      continue;
    }
    if (want[k] === undefined) continue;
    if (!_valEqual(cur[k], want[k])) patch[`system.${k}`] = want[k];
  }
  return patch;
}

const EFFECTS_OWNER_TYPES = new Set([
  "weaponMod", "armorMod", "implant", "gear", "tool",
  "vehicleGear", "vehicleTrait", "trait", "talent", "mutation",
  "psychicPower", "techPower"
]);

export function _diffEffects(curEffects, wantEffects, typeKey = "") {
  if (typeKey && SYSTEM_DEFAULTS.Item?.[typeKey]?.effects) {
    if (wantEffects === undefined && !EFFECTS_OWNER_TYPES.has(typeKey)) return false;
    const wantFull = _canonicalEffects(typeKey, wantEffects);
    const curFull  = _canonicalEffects(typeKey, curEffects);
    if (!_valEqual(curFull, wantFull)) return true;
    if (curEffects && typeof curEffects === "object") {
      for (const k of Object.keys(curEffects)) {
        if (!(k in wantFull)) return true;
      }
    }
    return false;
  }
  if (!wantEffects || typeof wantEffects !== "object") return false;
  const keys = new Set([
    ...Object.keys(wantEffects),
    ...(curEffects && typeof curEffects === "object" ? Object.keys(curEffects) : [])
  ]);
  for (const k of keys) {
    if (!(k in wantEffects)) {
      const cv = curEffects?.[k];
      if (cv !== undefined && cv !== null && cv !== "" && cv !== 0 && cv !== false
        && !(Array.isArray(cv) && cv.length === 0)
        && !(typeof cv === "object" && !Array.isArray(cv) && Object.keys(cv).length === 0)) {
        return true;
      }
      continue;
    }
    if (!_valEqual(curEffects?.[k], wantEffects[k])) return true;
  }
  return false;
}

export function _withSlug(entry, defaultType) {
  const sys = entry?.system || {};
  if (sys.slug) return sys;
  const slug = inferMechSlug({ ...entry, type: entry?.type || defaultType, system: sys });
  return slug ? { ...sys, slug } : sys;
}

export function _folderChainNames(pack, folderRef) {
  const byId = new Map((pack.folders?.contents ?? []).map(f => [f.id, f]));
  const out = [];
  let cur = byId.get(folderRef?.id ?? folderRef);
  while (cur) {
    out.unshift(cur.name);
    const pid = typeof cur.folder === "string" ? cur.folder : cur.folder?.id;
    cur = pid ? byId.get(pid) : null;
  }
  return out;
}

export function _normalizeWantPath(pathVal) {
  if (Array.isArray(pathVal)) return pathVal.filter(Boolean).map(String);
  if (typeof pathVal === "string" && pathVal.trim()) return [pathVal.trim()];
  return [];
}

export function _matchesWantPath(pack, doc, wantPath) {
  const want = _normalizeWantPath(wantPath);
  const chain = _folderChainNames(pack, doc.folder);
  const packDepth = Number.isFinite(Number(pack?.maxFolderDepth)) && Number(pack.maxFolderDepth) > 0
    ? Number(pack.maxFolderDepth)
    : Math.max(1, ((globalThis.CONST?.FOLDER_MAX_DEPTH ?? 4) - 1));
  const sameSegs = (a, b, maxSegs) => {
    if (a.length === b.length && a.every((v, i) => v === b[i])) return true;
    // organize.mjs склеивает хвост через " · " при глубине > packMaxDepth - 1 (2 уровня под книгой).
    if (b.length > maxSegs && a.length === maxSegs) {
      const collapsed = [...b.slice(0, maxSegs - 1), b.slice(maxSegs - 1).join(" · ")];
      return collapsed.every((v, i) => v === a[i]);
    }
    return false;
  };
  if (chain.length && BOOK_FOLDER_NAMES.has(chain[0])) {
    const stripped = chain.slice(1);
    const maxUnderBook = Math.max(1, packDepth - 1);
    if (sameSegs(stripped, want, maxUnderBook)) return true;
    const stripRe = BOOK_ROOT_STRIP_BY_NAME.get(chain[0]);
    if (want.length && stripRe?.test(want[0]) && sameSegs(stripped, want.slice(1), maxUnderBook)) return true;
    return false;
  }
  return sameSegs(chain, want, packDepth);
}

/** Надёжная разблокировка пака (избегаем гонки настроек блокировки). */
export async function _unlockPack(pack) {
  return unlockSeedPack(pack);
}

/** Порционная запись в компендиум (избегаем переполнения буфера Socket.IO при 1000+ записях). */
export async function _batchCreate(cls, list, pack, chunkSize = 80) {
  if (!Array.isArray(list) || !list.length) return;
  for (let i = 0; i < list.length; i += chunkSize) {
    await cls.createDocuments(list.slice(i, i + chunkSize), { pack: pack.collection });
  }
}

/** Порционное обновление записей компендиума (избегаем переполнения Socket.IO). */
export async function _batchUpdate(cls, list, pack, chunkSize = 80) {
  if (!Array.isArray(list) || !list.length) return;
  for (let i = 0; i < list.length; i += chunkSize) {
    await cls.updateDocuments(list.slice(i, i + chunkSize), { pack: pack.collection });
  }
}

export async function _applyRenames(pack) {
  const map = RENAMES[pack.collection];
  if (!map || !seedMode.sync) return 0;
  const idx0 = await pack.getIndex();
  const ren = idx0.filter(e => map[e.name]).map(e => ({ _id: e._id, name: map[e.name] }));
  if (!ren.length) return 0;
  await _unlockPack(pack);
  await _batchUpdate(Item, ren, pack);
  seedMode.changed += ren.length;
  seedLog(`Warhammer DBC | ${pack.collection}: переименовано ${ren.length}.`);
  return ren.length;
}

/** Идемпотентное создание вложенной иерархии папок по пути pathArr (с учётом pack.maxFolderDepth = 3). */
export async function _ensureWeaponFolder(pack, pathArr, cache) {
  let segs = _normalizeWantPath(pathArr);
  if (!segs.length) return null;
  const maxDepth = Number.isFinite(Number(pack?.maxFolderDepth)) && Number(pack.maxFolderDepth) > 0
    ? Number(pack.maxFolderDepth)
    : Math.max(1, ((globalThis.CONST?.FOLDER_MAX_DEPTH ?? 4) - 1));
  if (segs.length > maxDepth) {
    segs = [...segs.slice(0, maxDepth - 1), segs.slice(maxDepth - 1).join(" · ")];
  }
  let parentId = null;
  let key = "";
  for (const name of segs) {
    key = key ? `${key}/${name}` : name;
    if (cache[key]) { parentId = cache[key]; continue; }
    let folder = (pack.folders?.contents ?? [])
      .find(f => f.name === name && (f.folder?.id ?? null) === parentId);
    if (!folder) {
      folder = await Folder.create(
        { name, type: pack.documentName || "Item", folder: parentId, sorting: "m" },
        { pack: pack.collection }
      );
    }
    cache[key] = folder.id;
    parentId   = folder.id;
  }
  return parentId;
}

const MALFORMED_PSY_FOLDER_RE = /^(?:ПСИХОСИЛЫ|ФУНДАМЕНТАЛЬНЫЕ ДИСЦИПЛИНЫ|БОЖЕСТВЕННЫЕ ДИСЦИПЛИНЫ|РЕДКИЕ ДИСЦИПЛИНЫ|АЭЛЬДАРИ|ЖАБЬЯ КНИГА),[^,\s][^,]*(?:,[^,\s][^,]*)*$/;

/** Битые папки от старого билдера с именем-массивом через запятую (только точные исторические дисциплины, НИКОГДА deleteContents: true). */
export async function _purgeMalformedFolders(pack, knownJoinedNames = null) {
  if (!seedMode.sync) return;
  // Гидратируем содержимое пака — иначе pack.folders.contents может быть пуст.
  const docs = await pack.getDocuments();
  const isMalformed = (name) => {
    const s = String(name || "");
    if (knownJoinedNames instanceof Set && knownJoinedNames.has(s)) return true;
    return MALFORMED_PSY_FOLDER_RE.test(s);
  };
  const bad = (pack.folders?.contents ?? []).filter(f => isMalformed(f.name));
  if (!bad.length) return;
  const badIds = new Set(bad.map(f => f.id));
  // Сначала переносим все документы из битых папок в корень (folder: null), чтобы ничего не удалить.
  const toEvacuate = docs
    .filter(d => badIds.has(d.folder?.id ?? d.folder))
    .map(d => ({ _id: d.id, folder: null }));
  if (toEvacuate.length) {
    const cls = pack.documentClass || Item;
    await _batchUpdate(cls, toEvacuate, pack);
  }
  const childFolders = (pack.folders?.contents ?? [])
    .filter(f => !badIds.has(f.id) && badIds.has(f.folder?.id ?? f.folder))
    .map(f => ({ _id: f.id, folder: null }));
  if (childFolders.length) {
    await Folder.updateDocuments(childFolders, { pack: pack.collection });
  }
  // Удаляем только подтверждённо пустые битые папки (deleteContents: false).
  const freshDocs = toEvacuate.length ? await pack.getDocuments() : docs;
  const stillUsed = new Set(freshDocs.map(d => d.folder?.id ?? d.folder).filter(Boolean));
  const stillParent = new Set((pack.folders?.contents ?? []).map(f => f.folder?.id ?? f.folder).filter(Boolean));
  const emptyBad = bad.filter(f => !stillUsed.has(f.id) && !stillParent.has(f.id));
  if (emptyBad.length) {
    await Folder.deleteDocuments(emptyBad.map(f => f.id),
      { pack: pack.collection, deleteSubfolders: false, deleteContents: false });
    seedLog(`Warhammer DBC | Удалено битых папок (${pack.collection}): ${emptyBad.length} (перенесено документов: ${toEvacuate.length})`);
  }
}

/** Удаляем пустые папки (нет предметов и нет вложенных папок). Только при sync! */
export async function _purgeEmptyFolders(pack) {
  if (!seedMode.sync) return;
  let removed = 0;
  for (let pass = 0; pass < 8; pass++) {
    const cur = pack.folders?.contents ?? [];
    const curUsed = new Set((await pack.getDocuments()).map(d => d.folder?.id).filter(Boolean));
    const curPar  = new Set(cur.map(f => f.folder?.id).filter(Boolean));
    const empty = cur.filter(f => !curUsed.has(f.id) && !curPar.has(f.id));
    if (!empty.length) break;
    await Folder.deleteDocuments(empty.map(f => f.id), { pack: pack.collection });
    removed += empty.length;
  }
  if (removed) seedLog(`Warhammer DBC | Удалено пустых папок (${pack.collection}): ${removed}`);
}

/** Быстрый поиск записей библиотеки, отсутствующих в индексе пака по имени. */
export async function _indexMissing(pack, list) {
  const index = await pack.getIndex();
  const existing = new Set(index.map(e => e.name));
  return list.filter(x => !existing.has(x.name));
}

/** Универсальный заливщик библиотек модификаций, талантов, черт, мутаций и др. */
export async function _fillModLibrary(packId, library) {
  const defaultType = packId === "warhammer-dbc.traits" ? "trait"
    : packId === "warhammer-dbc.talents" ? "talent"
    : packId === "warhammer-dbc.implants" ? "implant"
    : packId === "warhammer-dbc.gear" ? "gear"
    : "";
  library = library.map(t => {
    let sys = t?.system || {};
    let changed = false;
    // Талант без склонностей получает «Общую» — иначе движок цен считал его враждебным.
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
  if (!pack) { console.warn(`Warhammer DBC | Компендиум '${packId}' не найден.`); return; }
  // Тело наполнения. Разблокировка делается прямо перед записью, чтобы пережить
  // гонку параллельных ready-хуков (все configure пишут общий настроечный объект
  // core.compendiumConfiguration и могут затирать разблокировку друг друга).
  const pathOf = (d) => [d.folderParent, d.folder].filter(Boolean);
  const keyFor = (d) => pathOf(d).join("/");
  const run = async () => {
    // Быстрый путь без синхронизации: проверяем индекс пака по числу вхождений имён —
    // если все записи библиотеки уже на месте, вообще не разблокируем пак и не грузим документы.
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
    const folderCache = {};
    const ensurePathId = async (d) => {
      const p = pathOf(d);
      return p.length ? _ensureWeaponFolder(pack, p, folderCache) : null;
    };

    // Одноимённые записи (Дар разных Богов, черта нескольких архетипов) различаем
    // по source → god → папке (включая обёртку книгами) → порядку; иначе синхронизация сводит их в одну.
    const matchDocs = (docs) => {
      const groups = new Map();
      for (const d of library) { const g = groups.get(d.name); g ? g.push(d) : groups.set(d.name, [d]); }
      const byDoc = new Map(), taken = new Set();
      const libPaths = library.map(pathOf);
      const docMatchesAnyLib = (doc) => libPaths.some(p => _matchesWantPath(pack, doc, p));
      const passes = [
        (doc, d) => !!d.system?.source && doc.system?.source === d.system.source,
        (doc, d) => !!d.system?.god && doc.system?.god === d.system.god && _matchesWantPath(pack, doc, pathOf(d)),
        (doc, d) => _matchesWantPath(pack, doc, pathOf(d)),
        (doc) => !docMatchesAnyLib(doc)
      ];
      for (const test of passes) {
        for (const doc of docs) {
          if (byDoc.has(doc.id)) continue;
          const d = (groups.get(doc.name) ?? []).find(e => !taken.has(e) && test(doc, e));
          if (!d) continue;
          taken.add(d);
          // Тёзка из другой библиотеки (свой source, напр. черта корбука vs элитная):
          // запись считаем покрытой, но чужой документ не синхронизируем и не двигаем.
          const foreign = d.system?.source && doc.system?.source && d.system.source !== doc.system.source;
          if (!foreign) byDoc.set(doc.id, d);
        }
      }
      return { byDoc, missing: library.filter(d => !taken.has(d)) };
    };
    const before = await pack.getDocuments();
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
      if (_diffEffects(cur.effects, want.effects, doc.type)) {
        const fullFx = _canonicalEffects(doc.type, want.effects);
        if (fullFx) upd["system.effects"] = fullFx;
      }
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
    // Миграция папок: переносим существующие предметы в их целевые (вложенные)
    // папки, не вытаскивая записи, уже правильно лежащие внутри папок книг.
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
    // Чистка устаревших пустых папок (старый плоский слой вне папок книг).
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
    // Скорее всего гонка разблокировки между хуками — форсируем и повторяем.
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
