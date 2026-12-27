// module/seed/organize.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Раскладка компендиумов по книгам: в каждом паке, где есть записи из разных
//  книг, верхний уровень — папка книги («Корбук DoomBC», «Книга Трона»,
//  «Liber Noctis», …), под ней — прежние папки категорий. Папки сортируются
//  по алфавиту, корбук всегда первым. Пустые папки удаляются.
//  Запуск: Настройки → «Библиотеки компендиумов» → «Разложить по книгам»,
//  game.warhammerDBC.organizeLibraries(), и сам после каждой заливки библиотек.
//  Идемпотентно: запись, уже лежащая в папке своей книги, не трогается.
// ════════════════════════════════════════════════════════════════════════════
import { freshPackRows } from "../helpers/pack-cache.mjs";
import { withUnlockedPack } from "./runner.mjs";
import { BOOKS, BOOK_ORDER as ORDER, normalizeBookKey } from "../constants/books.mjs";

export { BOOKS, normalizeBookKey };

const NS = "warhammer-dbc";
/** Максимальная глубина папок в компендиуме Foundry: CONST.FOLDER_MAX_DEPTH - 1 (в v13/v14 = 3). */
function packMaxDepth(pack) {
  if (Number.isFinite(Number(pack?.maxFolderDepth)) && Number(pack.maxFolderDepth) > 0) {
    return Number(pack.maxFolderDepth);
  }
  const worldMax = (typeof globalThis.CONST !== "undefined" ? globalThis.CONST?.FOLDER_MAX_DEPTH : undefined) ?? 4;
  return Math.max(1, worldMax - 1);
}

/** Прежние корневые папки, которые и есть книга — при переносе их уровень сливается с папкой книги. */
const BOOK_ROOTS = {
  noctis:             /^Повелители Ночи$/i,
  toad:               /^Жабья Книга/i,
  throne:             /^Книга Трона$/i,
  void:               /^Книга Пустоты$/i,
  aeldari:            /^(?:Книга Аэльдари|АЭЛЬДАРИ)$/i,
  "aeldari-branches": /^Книга Аэльдари:\s*Ответвления$/i,
  "aeldari-tech":     /^Книга Аэльдари:\s*Техника$/i,
  machines:           /^DoomBC Machines$/i,
  mechanicum:         /^(?:Механикум и Сервиторы|Арсенал Механикум|Механикум)$/i,
  deathcult:          /^(?:Ассасин и Культ Смерти|Культ[ы]? Смерти)$/i,
  necrons:            /^(?:Liber Aeternum|Книга Некронтир|Книга Некрон|Некронтир|Некроны)$/i,
  houserules:         /^Хоумрулы$/i
};
const AELDARI_ROOT = /Азуриан|Аэльдари|Эльдар|Арлекин|Иннари|Экзодит|Корсар|Курноус|Друкхари|Drukhari|Гемункул|Кабал|Культ Ведьм/i;
const AELDARI_BRANCH_ROOT = /Друкхари|Drukhari|Гемункул|Кабал|Культ Ведьм|Арлекин|Harlequin|Иннари|Ynnari|Экзодит|Exodite/i;
const VOID_PACKS = new Set(["ship-components", "small-craft", "navigator-powers"]);
const MACHINES_PACKS = new Set(["vehicle-equipment", "vehicle-traits", "vehicle-weapons", "vehicles"]);
const BOOK_NAMES = new Set(Object.values(BOOKS));

const PACK_DEFAULT_TYPE = {
  weapons: "weapon",
  ammunition: "ammo",
  armor: "armor",
  shields: "forcefield",
  "ship-components": "component",
  "vehicle-equipment": "vehicleGear",
  "vehicle-traits": "vehicleTrait",
  vehicles: "vehicle",
  "small-craft": "smallCraft",
  diseases: "disease",
  "armour-systems": "armorMod",
  "armor-mods": "armorMod",
  "weapon-mods": "weaponMod",
  "psychic-powers": "psychicPower",
  "tech-powers": "techPower",
  "navigator-powers": "navigatorPower",
  gear: "gear",
  tools: "tool",
  traits: "trait",
  talents: "talent",
  implants: "implant",
  chemistry: "drug",
  mutations: "mutation",
  bestiary: "character"
};

/** Имена записей книг, у которых нет пометки источника в тексте (с ключом `${type}::${name}`). */
let _sets = null;
export async function nameSets() {
  if (_sets) return _sets;
  const typed = (list, fallbackType) => (list || [])
    .filter(x => x?.name)
    .map(x => `${x.type || fallbackType}::${x.name}`);
  const nested = (elites) => (elites || []).flatMap(e => [
    ...(e.talents || []).map(t => Array.isArray(t) ? t[0] : t?.name).filter(Boolean).map(n => `talent::${n}`),
    ...(e.traits || []).map(t => Array.isArray(t) ? t[0] : t?.name).filter(Boolean).map(n => `trait::${n}`)
  ]);
  const NLL = await import("../constants/nightlords-library.mjs");
  const LOY = await import("../constants/loyalists.mjs");
  const IMP = await import("../constants/imperial-arsenal.mjs");
  const NCR_CORE = await import("../constants/necrons/core.mjs");
  const NCR_EL   = await import("../constants/necrons/elites.mjs");
  const NCR_ARS  = await import("../constants/necrons/arsenal.mjs");
  const NCR_ARC  = await import("../constants/necrons/arcana.mjs");
  const NCR_TAL  = await import("../constants/necrons/talents.mjs");
  const NCR_AUG  = await import("../constants/necrons/augments.mjs");
  const NCR_SHP  = await import("../constants/necrons/ships.mjs");
  _sets = {
    noctis: new Set([
      ...typed(NLL.NL_TALENTS_LIBRARY, "talent"),
      ...typed(NLL.NL_TRAITS_LIBRARY, "trait"),
      ...typed(NLL.NL_WEAPONS, "weapon"),
      ...typed(NLL.NL_ARMOR_MODS, "armorMod"),
      ...typed(NLL.NL_GEAR, "gear"),
      ...typed(NLL.NL_SHIP_COMPONENTS, "component"),
      ...typed(NLL.NL_CRYPTEK_RITES, "techPower"),
      ...typed(NLL.NL_BESTIARY, "character"),
      ...nested(NLL.NL_ELITES)
    ]),
    necrons: new Set([
      ...typed(NCR_CORE.NECRON_CORE_TRAITS_LIBRARY, "trait"),
      ...typed([NCR_EL.NECRO_FRAME_TRAIT, NCR_EL.NECRO_CARAPACE_TRAIT, ...NCR_EL.NECRO_STAGE_TRAITS], "trait"),
      ...typed(NCR_TAL.NECRON_TALENT_ITEMS, "talent"),
      ...typed([...NCR_ARS.NECRON_WEAPONS, ...NCR_ARS.NECRON_GRENADES], "weapon"),
      ...typed(NCR_ARS.NECRON_WEAPON_MODS, "weaponMod"),
      ...typed(NCR_ARS.NECRON_ARTIFACTS, "gear"),
      ...typed(NCR_ARS.NECRON_SHIELDS, "forcefield"),
      ...typed(NCR_AUG.NECRON_ALL_AUGMENTS, "implant"),
      ...typed([...NCR_SHP.NECRON_VOIDSHIPS, ...NCR_SHP.NECRON_SHIP_COMPONENTS], "component"),
      ...typed(NCR_ARC.NECRON_ARCANA_LIBRARY, "techPower"),
      ...nested(NCR_EL.NECRON_ELITES)
    ]),
    throne: new Set([
      ...typed(LOY.LOYALIST_TALENTS_LIBRARY, "talent"),
      ...typed(LOY.LOYALIST_TRAITS_LIBRARY, "trait"),
      ...typed(LOY.LOYALIST_PRAYERS_LIBRARY, "talent"),
      ...nested(LOY.LOYALIST_ELITES),
      ...typed(IMP.IMPERIAL_WEAPONS, "weapon"),
      ...typed(IMP.IMPERIAL_ARMOR, "armor"),
      ...typed(IMP.IMPERIAL_GEAR, "gear")
    ])
  };
  return _sets;
}

function inSet(set, doc, packName) {
  if (!set || !doc?.name) return false;
  const type = doc.type || PACK_DEFAULT_TYPE[packName] || "";
  if (type && set.has(`${type}::${doc.name}`)) return true;
  if (packName === "bestiary" && set.has(`character::${doc.name}`)) return true;
  return set.has(doc.name);
}

/** Текст, по которому видно источник записи. */
function sourceText(d) {
  const s = d?.system || {};
  return [s.source, s.notes, s.specialization, s.requirement, typeof s.description === "string" ? s.description.slice(0, 400) : ""].filter(Boolean).join(" ");
}

/** Книга записи: system.book → явная пометка в тексте → известные списки → корень папки → пак → корбук. */
export function bookOf(doc, packName, rootName, sets) {
  const explicit = normalizeBookKey(doc?.system?.book);
  if (explicit) return explicit;

  const s = doc?.system || {};
  const src = String(s.source || "");
  const root = String(rootName || "");
  const t = sourceText(doc);

  if (s.houserule || /^Хоумрул/i.test(src) || BOOK_ROOTS.houserules.test(root)) return "houserules";
  if (/Liber Aeternum|Книга Некронтир|Книга Некрон/i.test(t) || BOOK_ROOTS.necrons.test(root) || inSet(sets?.necrons, doc, packName)) return "necrons";
  if (/Liber Noctis/i.test(t) || BOOK_ROOTS.noctis.test(root) || inSet(sets?.noctis, doc, packName)) return "noctis";
  if (/Жаб(ья|ьей) Книг/i.test(t) || BOOK_ROOTS.toad.test(root)) return "toad";
  if (/Книг[аиуе] Трона/i.test(t) || BOOK_ROOTS.throne.test(root) || inSet(sets?.throne, doc, packName)) return "throne";

  if (/Книг[аиуе] Аэльдари:\s*Техник/i.test(t)
      || BOOK_ROOTS["aeldari-tech"].test(root)) {
    return "aeldari-tech";
  }
  if (/Книг[аиуе] Аэльдари:\s*Ответвлени/i.test(t)
      || /^Ответвлени/i.test(src)
      || BOOK_ROOTS["aeldari-branches"].test(root)
      || s.drukhari === true
      || AELDARI_BRANCH_ROOT.test(src)
      || AELDARI_BRANCH_ROOT.test(root)) {
    return "aeldari-branches";
  }
  if (/Книг[аиуе] Аэльдари/i.test(t) || BOOK_ROOTS.aeldari.test(root) || AELDARI_ROOT.test(root)) return "aeldari";
  if (/Книг[аиуе] Пустоты/i.test(t) || BOOK_ROOTS.void.test(root) || VOID_PACKS.has(packName)) return "void";
  if (/Механикум и Сервиторы|Арсенал Механикум/i.test(t) || BOOK_ROOTS.mechanicum.test(root)) return "mechanicum";
  if (/DoomBC Machines/i.test(t) || BOOK_ROOTS.machines.test(root) || MACHINES_PACKS.has(packName)) return "machines";
  if (/Ассасин и Культ Смерти|Культ[аы]? Смерти/i.test(t) || BOOK_ROOTS.deathcult.test(root)) return "deathcult";
  return "core";
}

/**
 * Разложить паки по книгам. quiet — без уведомлений.
 * Возвращает { moved, packs } — сколько записей перенесено и в скольких паках.
 */
let _busy = false;
export async function organizeLibraries({ quiet = false } = {}) {
  if (!game.user.isGM || _busy) return { moved: 0, packs: 0 };
  _busy = true;
  try { return await _organizeAll(quiet); } finally { _busy = false; _sets = null; }
}
/**
 * Паки системы без папки в боковой панели → папка из packFolders system.json.
 * (Настройка мира compendiumConfiguration с folder:null перекрывает system.json —
 * так «Мутации и Дары Богов» висели отдельно от остальных библиотек.)
 */
export async function ensurePackFolders() {
  const roots = game.system.packFolders ?? game.system.toObject?.().packFolders ?? [];
  const folderByPack = new Map();
  const ensureTree = async (list, parentId = null) => {
    for (const def of list || []) {
      let folder = game.folders.find(f =>
        f.type === "Compendium"
        && f.name === def.name
        && ((f.folder?.id ?? null) === parentId)
      );
      if (!folder && typeof Folder?.create === "function") {
        folder = await Folder.create({
          name: def.name,
          type: "Compendium",
          sorting: def.sorting || "m",
          ...(parentId ? { folder: parentId } : {})
        });
      }
      if (!folder) continue;
      for (const p of def.packs || []) folderByPack.set(p, folder);
      if (Array.isArray(def.folders) && def.folders.length) {
        await ensureTree(def.folders, folder.id);
      }
    }
  };
  await ensureTree(roots, null);
  for (const pack of game.packs.filter(p => p.metadata.packageName === NS)) {
    if (pack.folder) continue;
    const folder = folderByPack.get(pack.metadata.name);
    if (folder) await pack.configure({ folder: folder.id });
  }
}

async function _organizeAll(quiet) {
  try { await ensurePackFolders(); } catch (e) { console.warn("Warhammer DBC | Папки компендиумов:", e); }
  const sets = await nameSets();
  let moved = 0, touched = 0;
  for (const pack of game.packs.filter(p => p.metadata.packageName === NS && ["Item", "Actor"].includes(p.documentName))) {
    try {
      const r = await organizePack(pack, sets);
      moved += r.moved; if (r.moved || r.cleaned) touched++;
    } catch (e) { console.error(`Warhammer DBC | Раскладка ${pack.collection}:`, e); }
    await new Promise(r => setTimeout(r, 16));
  }
  if (!quiet && moved) ui.notifications?.info(`Библиотеки разложены по книгам: перенесено ${moved} записей в ${touched} компендиумах.`);
  if (moved) console.log(`Warhammer DBC | Раскладка по книгам: ${moved} записей, ${touched} компендиумов.`);
  return { moved, packs: touched };
}

const BOOK_FIELDS = [
  "system.book", "system.source", "system.notes", "system.specialization",
  "system.requirement", "system.description", "system.houserule", "system.drukhari"
];

const folderId = d => d.folder?.id ?? d.folder ?? null;

export async function organizePack(pack, sets) {
  const docs = await freshPackRows(pack, BOOK_FIELDS);
  const folders = () => pack.folders.contents;
  const byId = () => new Map(folders().map(f => [f.id, f]));
  const chainOf = (fid, map) => { const out = []; let f = map.get(fid); while (f) { out.unshift(f); f = f.folder ? map.get(f.folder.id ?? f.folder) : null; } return out; };

  let map = byId();
  const entries = docs.map(d => {
    const chain = chainOf(folderId(d), map);
    const root = (chain[0]?.name === BOOKS.core && chain[1]?.name) ? chain[1].name : chain[0]?.name;
    return { d, chain, names: chain.map(f => f.name), book: bookOf(d, pack.metadata.name, root, sets) };
  });
  const books = new Set(entries.map(e => e.book));
  // Один источник на пак — уровень книги не нужен; только чистка пустых папок.
  if (books.size < 2) return { moved: 0, cleaned: await cleanEmpty(pack, docs) };

  return await withUnlockedPack(pack, async () => {
    // Папки книг: корбук первым, остальные по порядку ORDER.
    const bookFolder = {};
    for (const key of ORDER.filter(k => books.has(k))) {
      const name = BOOKS[key];
      let f = folders().find(x => !x.folder && x.name === name);
      if (!f) [f] = await Folder.createDocuments([{ name, type: pack.documentName, sorting: "a", sort: ORDER.indexOf(key) * 1000 }], { pack: pack.collection });
      else if (f.sorting !== "a" || f.sort !== ORDER.indexOf(key) * 1000) await f.update({ sorting: "a", sort: ORDER.indexOf(key) * 1000 });
      bookFolder[key] = f.id;
    }
    map = byId();
    const pathCache = new Map();
    const ensurePath = async (bookKey, segs) => {
      let parent = bookFolder[bookKey], key = bookKey;
      for (const name of segs) {
        key += `/${name}`;
        if (pathCache.has(key)) { parent = pathCache.get(key); continue; }
        let f = folders().find(x => x.name === name && (x.folder?.id ?? x.folder) === parent);
        if (!f) [f] = await Folder.createDocuments([{ name, type: pack.documentName, folder: parent, sorting: "a" }], { pack: pack.collection });
        pathCache.set(key, f.id); parent = f.id;
      }
      return parent;
    };

    const maxDepth = packMaxDepth(pack);
    const updates = [];
    for (const e of entries) {
      const bookName = BOOKS[e.book];
      const hasRedundantBookRoot = e.names.length > 1 && BOOK_ROOTS[e.book]?.test(e.names[1]);
      if (e.names[0] === bookName && e.names.length <= maxDepth && !hasRedundantBookRoot) continue; // уже на месте и в пределах глубины Foundry
      let segs = [...e.names];
      while (segs.length && (BOOK_ROOTS[e.book]?.test(segs[0]) || BOOK_NAMES.has(segs[0]))) segs.shift();
      // Глубина компендиума Foundry ограничена pack.maxFolderDepth (= 3): книга + не больше maxDepth−1 уровней, хвост склеивается.
      if (segs.length > maxDepth - 1) segs = [...segs.slice(0, maxDepth - 2), segs.slice(maxDepth - 2).join(" · ")];
      const target = await ensurePath(e.book, segs);
      if (target !== folderId(e.d)) updates.push({ _id: e.d._id ?? e.d.id, folder: target });
    }
    if (updates.length) {
      const cls = pack.documentClass;
      for (let i = 0; i < updates.length; i += 200) await cls.updateDocuments(updates.slice(i, i + 200), { pack: pack.collection });
    }
    const cleaned = await cleanEmpty(pack, updates.length ? null : docs);
    // Подпапки — по алфавиту.
    const fix = folders().filter(f => f.folder && f.sorting !== "a").map(f => ({ _id: f.id, sorting: "a" }));
    if (fix.length) await Folder.updateDocuments(fix, { pack: pack.collection });
    return { moved: updates.length, cleaned };
  });
}

/** Удалить пустые папки (снизу вверх). На первом проходе переиспользуем уже загруженные docs. */
async function cleanEmpty(pack, initialDocs = null) {
  let removed = 0;
  const findEmpty = async (pass) => {
    const docs = (pass === 0 && initialDocs) ? initialDocs : await freshPackRows(pack);
    const used = new Set(docs.map(folderId).filter(Boolean));
    const fl = pack.folders.contents;
    const hasChild = new Set(fl.map(f => f.folder?.id ?? f.folder).filter(Boolean));
    return fl.filter(f => !used.has(f.id) && !hasChild.has(f.id));
  };
  const firstEmpty = await findEmpty(0);
  if (!firstEmpty.length) return 0;
  await withUnlockedPack(pack, async () => {
    let empty = firstEmpty;
    for (let pass = 0; pass < 6; pass++) {
      if (pass > 0) empty = await findEmpty(pass);
      if (!empty.length) break;
      await Folder.deleteDocuments(empty.map(f => f.id), { pack: pack.collection, deleteContents: false, deleteSubfolders: false });
      removed += empty.length;
    }
  });
  return removed;
}
