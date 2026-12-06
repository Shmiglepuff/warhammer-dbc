// module/automation/rules/elite-gear.mjs
// Кастомный элитный архетип «Загонщик» (DoomBC Core, Вариант Б / 3000 XP),
// билдеры и идемпотентная регистрация в ELITE_ARCHETYPES / ELITE_TRAITS_LIBRARY / ELITE_TALENTS_LIBRARY,
// а также автоматический парсер + резолвер стартового снаряжения из компендиумов.
// ВАЖНО: не импортирует elite-archetypes.mjs или seed/* во избежание циклических зависимостей.

import { NS, esc, isActiveGM, postChatCard, toSlug } from "../core/utils.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";

const IMG_TRAIT = "systems/warhammer-dbc/assets/elite-icons/elite-houndmaster.webp";
const IMG_TALENT = "systems/warhammer-dbc/assets/elite-icons/elite-houndmaster.webp";
const ROOT_FOLDER = "Элитные архетипы";

const FX0 = Object.freeze({
  charBonusStat: "",
  charBonusValue: 0,
  charBonuses: [],
  charValueBonuses: [],
  armourAll: 0,
  fearRating: 0,
  sizeMod: 0,
  initMod: 0,
  speedMod: 0
});

const KNOWN_GODS = new Set([
  "Кхорн", "Слаанеш", "Нургл", "Тзинч", "Неделимый",
  "Доблесть", "Стойкость", "Чистота", "Совершенство", "Прозрение", "Вера"
]);

function godFromReq(req, fallback) {
  const first = String(req || "").split(",")[0].trim();
  return KNOWN_GODS.has(first) ? first : (fallback || "");
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. Каноничный элитный архетип «Загонщик» (DoomBC Core, Вариант Б, 3000 XP)
// ═══════════════════════════════════════════════════════════════════════════

export const ZAGONSHCHIK_ELITE = {
  name: "Загонщик",
  god: "",
  race: "Человек",
  group: "Ренегаты / Падшие Арбитры",
  req: "BS 45, P 45, Survival +10, Command +10, Tech-Use +0, Бывший или падший Арбитр (не присягнувший Хаосу), 3000 xp",
  charBonus: "+5 BS, +5 P",
  freeTalents: "Heightened Senses (Слух) или Heightened Senses (Зрение), Marksman",
  freeTraits: "Unnatural P (+2)",
  gear: "Дробовик Арбитрес (Боевой Дробовик), Карапаксная Броня, Вокс-свисток наведения, 2 Кибермастифа (компаньоны)",
  note: "Баланс-правка (3000 XP): максимум 2 активных кибермастифа в бою; Триангуляция работает по целям Размера ≤ 1 (или +1 за второго пса); стационарная турель мастифа ограничена кинетическим/болтерным/огнемётным оружием (без плазмы/мельты); общий пул командных Реакций стаи не превышает Реакции Загонщика.",
  lore: "Падший Арбитр, сорвавший имперскую инсигнию, но не преклонивший колени перед Губительными Силами. Он охотится на беглецов, банды улья и нечистых на руку судей вместе со стаей боевых кибермастифов, превращая закоулки в смертельный коридор перекрёстного огня.",
  become: "Персонаж должен иметь прошлое Арбитра или карателя-ренегата, сохранить трезвый рассудок без присяги богам Хаосу и обучить либо перепрошить пару кибермастифов на личный вокс-свисток наведения.",
  traits: [
    [
      "Cyber-Kennel / Киберпсарня (Лимит стаи)",
      "Загонщик ведёт в бой до 2 активных кибермастифов одновременно (жёсткий боевой лимит стаи — не более 2 активных псов на сцене). Кибермастифы действуют как верные Миньоны с вокс-привязкой; стационарная оружейная турель на платформе мастифа ограничена кинетическим, болтерным или огнемётным оружием (плазма, мельта и тяжёлая экзотика несовместимы с шасси)."
    ],
    [
      "Vox-Guidance Channel / Вокс-канал Наведения",
      "За Свободное действие раз в Ход через вокс-свисток наведения (дальность до 50 м) Загонщик помечает приоритетную добычу. Пока хотя бы один кибермастиф держит визуальный или ауспик-контакт с целью, Загонщик получает ситуативный бонус +10 к Survival и Awareness по её следу, а также +10 к атакам по цели во фланге у стаи (для целей Размера ≤ 1; при участии второго пса порог Размера +1)."
    ],
    [
      "Wolf Clamp / Волчья Хватка (Общая Реакция)",
      "Кибермастифы синхронизированы с инстинктом охотника и перехватывают бегущую добычу, но общий пул командных Реакций всей стаи за Раунд не превышает число Реакций самого Загонщика. По цели, схваченной или подавленной кибермастифами, Загонщик может применить Согласованную травлю стаи (+2 Dmg)."
    ],
    [
      "Renegade's Cold Calculation / Холодный Расчёт Отступника",
      "Отрекшийся от бюрократии, но не продавший душу Хаосу, Загонщик сохраняет суровую выучку Арбитрес. Пока он не присягнул Губительным Силам, он получает +10 к сопротивлению вербовке и социальным манипуляциям (Charm/Deceive противников), а раз в сцену может перебросить проваленный тест Command при управлении собственной стаей."
    ]
  ],
  talents: [
    // Tier 1 (300 XP — без склонностей, нейтральная сетка DoomBC Core)
    [
      "Punitive Whistle / Карательный Свист",
      1,
      "Command +10, Загонщик",
      "При отдаче тактической команды кибермастифам через вокс-свисток Загонщик получает +10 к тесту Command и может перенацелить обоих псов одним Полудействием."
    ],
    [
      "Leash of Iron / Железный Поводок",
      1,
      "Tech-Use +0, Загонщик",
      "Загонщик получает +20 к тестам Tech-Use и Medicae при ремонте, замене сервоприводов и полевом восстановлении кибермастифов; плановое обслуживание стаи между боями занимает вдвое меньше времени."
    ],
    // Tier 2 (450 XP)
    [
      "Scorched Trail / Выжженный След",
      2,
      "P 45, Survival +10, Загонщик",
      "При выслеживании отмеченной добычи Загонщик получает +20 и +1 дополнительный Успех (при успехе) к тестам Survival и Awareness; сенсоры стаи читают след вдвое дольше обычного."
    ],
    [
      "Pack Ambush / Засада Стаи",
      2,
      "BS 45, Загонщик",
      "В 1-м Раунде боя или по застигнутой врасплох цели Загонщик получает +10 к попаданию и может активировать согласованный выстрел/удар стаи на +2 Dmg."
    ],
    [
      "Lex Broken, Fang Whole / Сломанный Лекс, Целый Клык",
      2,
      "W 35, Загонщик",
      "Пока в строю хотя бы 1 активный кибермастиф, Загонщик получает +10 к тестам Intimidate и Interrogate и может перебрасывать проваленные тесты Страха и Подавления."
    ],
    // Tier 3 (600 XP)
    [
      "Triangulation of Barrels / Триангуляция Ствола",
      3,
      "BS 50, Punitive Whistle, Загонщик",
      "При стрельбе по цели Размера ≤ 1 (или +1 за второго пса), взятой во фланг кибермастифами, Загонщик получает +10 к попаданию и может применить перекрёстную пристрелку (+2 Pen)."
    ],
    [
      "Kill-Order: Clamp / Приказ: Мёртвая Хватка",
      3,
      "BS 50, Pack Ambush, Загонщик",
      "Против цели, удерживаемой в Захвате или Подавленной кибермастифами, атаки Загонщика (стрелковые и рукопашные) наносят +1 к уровню Критического эффекта (+1 critBonus)."
    ]
  ]
};

export const CUSTOM_ELITES = [ZAGONSHCHIK_ELITE];

// ═══════════════════════════════════════════════════════════════════════════
//  2. Билдеры записей для ELITE_TRAITS_LIBRARY / ELITE_TALENTS_LIBRARY
// ═══════════════════════════════════════════════════════════════════════════

export function buildEliteTraitItems(elite) {
  if (!elite?.name || !Array.isArray(elite.traits)) return [];
  return elite.traits.map(([name, text]) => ({
    name,
    type: "trait",
    img: IMG_TRAIT,
    folderParent: ROOT_FOLDER,
    folder: elite.name,
    system: {
      description: "",
      notes: "",
      benefit: text,
      source: `Элитный архетип: ${elite.name}`,
      hasRating: false,
      rating: 0,
      hasRating2: false,
      rating2: 0,
      effects: { ...FX0 }
    }
  }));
}

export function buildEliteTalentItems(elite) {
  if (!elite?.name || !Array.isArray(elite.talents)) return [];
  return elite.talents.map(([name, tier, req, text]) => ({
    name,
    type: "talent",
    img: IMG_TALENT,
    folderParent: ROOT_FOLDER,
    folder: elite.name,
    system: {
      description: "",
      notes: "",
      benefit: text,
      tier,
      requirement: req,
      aptitudes: [],
      god: godFromReq(req, elite.god),
      specialization: `Элитный архетип: ${elite.name}`,
      effects: {
        charBonusStat: "",
        charBonusValue: 0,
        initMod: 0,
        fearRating: 0
      }
    }
  }));
}

/**
 * Идемпотентно зарегистрировать `CUSTOM_ELITES` в реестрах `elite-archetypes.mjs`:
 * `ELITE_ARCHETYPES`, `ELITE_TRAITS_LIBRARY` и `ELITE_TALENTS_LIBRARY`.
 */
export function registerCustomElites(eliteMod, elites = CUSTOM_ELITES) {
  const summary = { addedElites: [], addedTraits: 0, addedTalents: 0 };
  if (!eliteMod || typeof eliteMod !== "object") return summary;

  const list = Array.isArray(eliteMod.ELITE_ARCHETYPES)
    ? eliteMod.ELITE_ARCHETYPES
    : null;
  const traitsLib = Array.isArray(eliteMod.ELITE_TRAITS_LIBRARY)
    ? eliteMod.ELITE_TRAITS_LIBRARY
    : null;
  const talentsLib = Array.isArray(eliteMod.ELITE_TALENTS_LIBRARY)
    ? eliteMod.ELITE_TALENTS_LIBRARY
    : null;

  for (const elite of (elites || [])) {
    if (!elite?.name) continue;

    if (list && !list.some(e => e?.name === elite.name)) {
      list.push(elite);
      summary.addedElites.push(elite.name);
    }

    if (traitsLib) {
      for (const item of buildEliteTraitItems(elite)) {
        const exists = traitsLib.some(x => x?.folder === elite.name && x?.name === item.name);
        if (!exists) {
          traitsLib.push(item);
          summary.addedTraits += 1;
        }
      }
    }

    if (talentsLib) {
      for (const item of buildEliteTalentItems(elite)) {
        const exists = talentsLib.some(x => x?.folder === elite.name && x?.name === item.name);
        if (!exists) {
          talentsLib.push(item);
          summary.addedTalents += 1;
        }
      }
    }
  }

  return summary;
}

// ═══════════════════════════════════════════════════════════════════════════
//  2.5. Идемпотентная заливка кастомных элиток в компендиумы Foundry
// ═══════════════════════════════════════════════════════════════════════════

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

function prepareSeedDocument(item, packId, folderId) {
  const sys = { ...(item.system || {}) };
  if (packId === `${NS}.talents`) {
    if (!Array.isArray(sys.aptitudes) || !sys.aptitudes.filter(Boolean).length) {
      sys.aptitudes = ["general"];
    }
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
 * Защищено `isActiveGM()`; временно разблокирует заблокированный пак и гарантированно
 * возвращает блокировку в `finally`. После записи сбрасывает кэш `pack-cache.mjs`.
 */
export async function seedCustomElitesToCompendiums(elites = CUSTOM_ELITES, opts = {}) {
  const result = {
    seeded: false,
    skippedReason: "",
    packs: {}
  };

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

    const docs = typeof pack.getDocuments === "function" ? await pack.getDocuments() : [];
    let rootFolder = findPackFolder(pack, ROOT_FOLDER, null);

    // Предварительно оцениваем, есть ли недостающие папки или документы (быстрый выход без unlock)
    const elitePlans = validElites.map(elite => {
      const wantedItems = target.build(elite);
      const childFolder = rootFolder ? findPackFolder(pack, elite.name, folderIdOf(rootFolder)) : null;
      const missingItems = wantedItems.filter(item =>
        !docs.some(d => d?.name === item.name && docInEliteFolder(d, elite.name, folderIdOf(childFolder)))
      );
      return {
        elite,
        wantedItems,
        childFolder,
        missingItems
      };
    });

    const needRoot = !rootFolder && elitePlans.some(p => p.wantedItems.length > 0);
    const needAnyChild = elitePlans.some(p => p.wantedItems.length > 0 && !p.childFolder);
    const needAnyItems = elitePlans.some(p => p.missingItems.length > 0);

    if (!needRoot && !needAnyChild && !needAnyItems) {
      result.packs[target.packId] = { missing: false, createdFolders: 0, createdItems: 0, alreadyUpToDate: true };
      continue;
    }

    let createdFolders = 0;
    let createdItems = 0;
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

    if (createdFolders > 0 || createdItems > 0) {
      modifiedPackIds.push(target.packId);
    }
    result.packs[target.packId] = { missing: false, createdFolders, createdItems };
  }

  if (modifiedPackIds.length) {
    result.seeded = true;
    const packCache = opts.packCache ?? await import("../../helpers/pack-cache.mjs").catch(() => null);
    if (typeof packCache?.invalidatePack === "function") {
      for (const packId of modifiedPackIds) {
        packCache.invalidatePack(packId);
      }
    } else {
      console.info(
        `${NS} | Залиты кастомные элитные архетипы в компендиумы: ${modifiedPackIds.join(", ")}`
      );
    }
  }

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. Парсер и резолвер стартового снаряжения из компендиумов
// ═══════════════════════════════════════════════════════════════════════════

const NON_ALIAS_NOTES = /^(?:(?:poor|common|good|best)\.?\s*q(?:uality)?|компаньон[ыа]?|companion[s]?|шт\.?|x\d+|×\d+|\+\w+)$/i;

/** Разбить строку по запятым/точкам с запятой верхнего уровня (уважая вложенные скобки). */
function splitTopLevelGear(str) {
  const parts = [];
  let buf = "";
  let depth = 0;
  for (const ch of String(str || "")) {
    if (ch === "(" || ch === "[" || ch === "«") {
      depth += 1;
      buf += ch;
    } else if (ch === ")" || ch === "]" || ch === "»") {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if ((ch === "," || ch === ";") && depth === 0) {
      if (buf.trim()) parts.push(buf.trim());
      buf = "";
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

/**
 * Разобрать строку стартового снаряжения на структурированные токены:
 * `"Дробовик Арбитрес (Боевой Дробовик), Карапаксная Броня, 2 Кибермастифа (компаньоны)"`
 * → `[{ raw, name, alias, qty }, ...]`.
 *
 * @param {string} gearString
 * @returns {Array<{ raw: string, name: string, alias: string, qty: number }>}
 */
export function parseGearTokens(gearString) {
  if (typeof gearString !== "string" || !gearString.trim()) return [];
  const rawTokens = splitTopLevelGear(gearString);
  const out = [];

  for (const raw0 of rawTokens) {
    const raw = raw0.replace(/[.]+$/, "").trim();
    if (!raw) continue;

    let work = raw;
    let qty = 1;
    let alias = "";

    // 1) Выделяем все скобки в хвосте (поддерживаем "(Боевой Дробовик)", "(x3)", "(Good.Q)")
    const parens = [];
    while (true) {
      const pm = work.match(/\s*\(([^()]*)\)\s*$/);
      if (!pm) break;
      parens.unshift(pm[1].trim());
      work = work.slice(0, pm.index).trim();
    }

    for (const p of parens) {
      const qm = p.match(/^[xх×]\s*(\d+)$/i) || p.match(/^(\d+)\s*(?:шт\.?|x|×)$/i);
      if (qm) {
        qty = Math.max(1, Number(qm[1]) || 1);
        continue;
      }
      if (!alias) alias = p;
    }

    // 2) Хвостовой множитель: "Фраг-граната ×3" / "Frag Grenade x2"
    const tailQty = work.match(/\s*[×xх]\s*(\d+)$/i);
    if (tailQty) {
      qty = Math.max(1, Number(tailQty[1]) || 1);
      work = work.slice(0, tailQty.index).trim();
    }

    // 3) Ведущее количество: "2 Кибермастифа", "3x Frag Grenade", "4× Фраг-гранаты"
    const leadQty = work.match(/^(\d+)\s*(?:[×xх]\s*)?(.+)$/i);
    if (leadQty) {
      const parsedQty = Number(leadQty[1]);
      if (Number.isFinite(parsedQty) && parsedQty >= 1 && leadQty[2].trim()) {
        qty = Math.floor(parsedQty);
        work = leadQty[2].trim();
      }
    }

    const name = work.trim();
    if (!name) continue;
    out.push({ raw, name, alias, qty });
  }

  return out;
}

/** Нормализовать название предмета для сравнения (нижний регистр, ё→е, без знаков препинания). */
export function normalizeGearName(str) {
  return String(str ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[-–—/«»"'.,()[\]:;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Мягкое отбрасывание частых окончаний русского множественного/родительного падежа для длинных слов. */
function russianSoftStem(normalized) {
  return normalized
    .split(" ")
    .map(w => {
      if (w.length < 6 || !/[а-я]/.test(w)) return w;
      return w.replace(/(?:ов|ев|ей|ам|ям|ах|ях|ами|ями|ой|ий|ый|ая|ое|ые|ие|[аяыиуео])$/, "");
    })
    .join(" ")
    .trim();
}

function docNameCandidates(doc) {
  const rawName = String(doc?.name || "").trim();
  if (!rawName) return [];
  const candidates = new Set([rawName]);

  // Формат "EN / RU" — добавляем обе части отдельно
  if (rawName.includes(" / ")) {
    for (const part of rawName.split(" / ")) {
      const p = part.trim();
      if (p) candidates.add(p);
    }
  }
  // Варианты без хвостовых скобок
  for (const c of [...candidates]) {
    const stripped = c.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (stripped) candidates.add(stripped);
  }
  if (Array.isArray(doc?.system?.aliases)) {
    for (const a of doc.system.aliases) {
      const s = String(a || "").trim();
      if (s) candidates.add(s);
    }
  }
  return [...candidates];
}

function iterableDocs(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (Array.isArray(value.contents)) return value.contents;
  if (typeof value[Symbol.iterator] === "function") return [...value];
  return [];
}

const MATCH_PRIORITY = Object.freeze({
  exact: 4,
  normalized: 3,
  alias: 2,
  substring: 1
});

function evaluateCandidateMatch(queries, aliasQueries, docCandidates) {
  let best = null;
  const pick = (matchType, score) => {
    if (!best || score > best.score) best = { matchType, score };
  };

  for (const dc of docCandidates) {
    const dcLower = dc.toLowerCase();
    const dcNorm = normalizeGearName(dc);
    const dcStem = russianSoftStem(dcNorm);
    if (!dcNorm) continue;

    // 1 & 2) Primary queries: exact / normalized
    for (const q of queries) {
      const qLower = q.toLowerCase();
      const qNorm = normalizeGearName(q);
      if (!qNorm) continue;
      if (dcLower === qLower) {
        pick("exact", 400);
        continue;
      }
      if (dcNorm === qNorm) {
        pick("normalized", 300);
        continue;
      }
      const qStem = russianSoftStem(qNorm);
      if (qStem.length >= 5 && dcStem === qStem) {
        pick("normalized", 290);
      }
    }

    // 3) Alias queries: exact / normalized via alias
    for (const aq of aliasQueries) {
      const aqLower = aq.toLowerCase();
      const aqNorm = normalizeGearName(aq);
      if (!aqNorm) continue;
      if (dcLower === aqLower || dcNorm === aqNorm) {
        pick("alias", 250);
        continue;
      }
      const aqStem = russianSoftStem(aqNorm);
      if (aqStem.length >= 5 && dcStem === aqStem) {
        pick("alias", 240);
      }
    }

    // 4) Substring & Russian inflection stem match (с защитой от ложных совпадений по коротким словам)
    const allSubQueries = [...queries, ...aliasQueries];
    for (const sq of allSubQueries) {
      const sqNorm = normalizeGearName(sq);
      const sqStem = russianSoftStem(sqNorm);
      if (sqNorm.length < 4 || dcNorm.length < 4) continue;

      const pairChecks = [
        [sqNorm, dcNorm],
        [sqStem, dcStem]
      ];
      for (const [a, b] of pairChecks) {
        if (a.length < 4 || b.length < 4) continue;
        const shorter = a.length <= b.length ? a : b;
        const longer = a.length <= b.length ? b : a;
        if (!longer.includes(shorter)) continue;
        const ratio = shorter.length / longer.length;
        // Требуем достаточную долю совпадения длины, чтобы короткое общее слово не давало ложных матчей
        if (ratio >= 0.45) {
          pick("substring", 100 + Math.round(ratio * 90));
        }
      }
    }
  }

  return best;
}

/**
 * Сопоставить токены строки снаряжения с документами компендиумов
 * (`weapons`, `armor`, `gear`, `tools`, `implants` либо полные ключи пакетов).
 *
 * @param {string} gearString
 * @param {Record<string, Iterable<object>>} packDocsMap
 * @returns {{ matched: Array<{ token: object, doc: object, packKey: string, matchType: string, qty: number }>, unmatched: Array<{ raw: string, name: string, alias: string, qty: number }> }}
 */
export function resolveGearFromPacks(gearString, packDocsMap) {
  const tokens = parseGearTokens(gearString);
  const matched = [];
  const unmatched = [];

  if (!tokens.length) return { matched, unmatched };
  if (!packDocsMap || typeof packDocsMap !== "object") {
    return { matched, unmatched: tokens };
  }

  // Индексируем документы всех переданных паков в стабильном порядке приоритета категорий
  const preferredOrder = ["weapons", "armor", "gear", "tools", "implants"];
  const allKeys = Object.keys(packDocsMap);
  const orderedKeys = [
    ...preferredOrder.filter(k => allKeys.includes(k)),
    ...allKeys.filter(k => !preferredOrder.includes(k))
  ];

  const indexedDocs = [];
  for (const packKey of orderedKeys) {
    for (const doc of iterableDocs(packDocsMap[packKey])) {
      if (!doc?.name) continue;
      indexedDocs.push({
        packKey,
        doc,
        candidates: docNameCandidates(doc)
      });
    }
  }

  if (!indexedDocs.length) return { matched, unmatched: tokens };

  for (const token of tokens) {
    const primaryQueries = [token.name];
    if (token.name.includes(" / ")) {
      for (const p of token.name.split(" / ")) {
        if (p.trim()) primaryQueries.push(p.trim());
      }
    }

    const aliasQueries = [];
    if (token.alias) {
      const aliasParts = [token.alias, ...token.alias.split(/[,/]/)]
        .map(p => p.trim())
        .filter(p => p && !NON_ALIAS_NOTES.test(p));
      for (const p of new Set(aliasParts)) {
        aliasQueries.push(p);
      }
    }

    let winner = null;
    for (const entry of indexedDocs) {
      const m = evaluateCandidateMatch(primaryQueries, aliasQueries, entry.candidates);
      if (!m) continue;
      if (!winner || m.score > winner.score ||
        (m.score === winner.score && MATCH_PRIORITY[m.matchType] > MATCH_PRIORITY[winner.matchType])) {
        winner = {
          packKey: entry.packKey,
          doc: entry.doc,
          matchType: m.matchType,
          score: m.score
        };
      }
    }

    if (winner) {
      matched.push({
        token,
        doc: winner.doc,
        packKey: winner.packKey,
        matchType: winner.matchType,
        qty: token.qty
      });
    } else {
      unmatched.push(token);
    }
  }

  return { matched, unmatched };
}

/**
 * Foundry-хелпер: выдать актору найденное стартовое снаряжение элитного архетипа
 * и опционально опубликовать в чат экранированную сводку о выданных и ненайденных позициях.
 * Если передан `grantFlag`, помечает созданные предметы флагом `flags[NS].eliteGrant = grantFlag`.
 */
export async function grantResolvedEliteGear(actor, gearString, {
  eliteName = "",
  grantFlag = "",
  packDocsMap = null,
  postChat = true,
  packDocsFn = packDocs
} = {}) {
  if (!actor || (!actor.isOwner && !isActiveGM())) {
    return { created: [], matched: [], unmatched: parseGearTokens(gearString) };
  }

  let packsMap = packDocsMap;
  if (!packsMap && globalThis.game?.packs) {
    const categories = ["weapons", "armor", "gear", "tools", "implants"];
    const entries = await Promise.all(categories.map(async cat => {
      const id = `${NS}.${cat}`;
      const pack = globalThis.game.packs.get(id);
      if (!pack || typeof pack.getDocuments !== "function") return [cat, []];
      const docs = await packDocsFn(id).catch(() => []);
      return [cat, docs];
    }));
    packsMap = Object.fromEntries(entries);
  }

  const { matched, unmatched } = resolveGearFromPacks(gearString, packsMap || {});
  const toCreate = [];

  for (const m of matched) {
    const base = typeof m.doc.toObject === "function" ? m.doc.toObject() : { ...m.doc };
    delete base._id;
    base.system = { ...(base.system || {}) };
    if (grantFlag) {
      base.flags = {
        ...(base.flags || {}),
        [NS]: {
          ...(base.flags?.[NS] || {}),
          eliteGrant: grantFlag
        }
      };
    }
    if (m.qty > 1) {
      if ("quantity" in base.system || base.type === "gear" || base.type === "ammo") {
        base.system.quantity = m.qty;
      } else {
        for (let i = 0; i < m.qty; i++) {
          toCreate.push(structuredClone(base));
        }
        continue;
      }
    }
    toCreate.push(base);
  }

  let created = [];
  if (toCreate.length && typeof actor.createEmbeddedDocuments === "function") {
    created = await actor.createEmbeddedDocuments("Item", toCreate);
  }

  if (postChat) {
    const titleName = eliteName || grantFlag;
    const lines = [];
    if (matched.length) {
      lines.push(`Выдано автоматически: ${matched.map(m => `${esc(m.doc.name)}${m.qty > 1 ? ` ×${m.qty}` : ""}`).join(", ")}`);
    }
    if (unmatched.length) {
      lines.push(`Выдать вручную / как компаньонов: ${unmatched.map(u => esc(u.raw)).join(", ")}`);
    }
    await postChatCard({
      actor,
      title: titleName ? `Снаряжение архетипа: ${titleName}` : "Выдача стартового снаряжения",
      lines,
      cls: "wda-elite-gear-card"
    });
  }

  return { created, matched, unmatched };
}
