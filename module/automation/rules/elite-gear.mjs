// module/automation/rules/elite-gear.mjs
// Кастомный элитный архетип «Загонщик» (DoomBC Core, Вариант Б / 3000 XP),
// билдеры и идемпотентная регистрация в ELITE_ARCHETYPES / ELITE_TRAITS_LIBRARY / ELITE_TALENTS_LIBRARY,
// а также автоматический парсер + резолвер стартового снаряжения из компендиумов.
// ВАЖНО: не импортирует elite-archetypes.mjs или seed/* во избежание циклических зависимостей.

import { NS, esc, isActiveGM, postChatCard, toSlug } from "../core/utils.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { classifyImplant } from "../../constants/body-map.mjs";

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
//  1. Каноничный элитный архетип «Загонщик» (DoomBC Core · Отступники, 3000 XP)
// ═══════════════════════════════════════════════════════════════════════════

export const ZAGONSHCHIK_ELITE = {
  name: "Загонщик",
  god: "",
  race: "Человек",
  group: "Ренегаты / Падшие Арбитры",
  req: "Раса: Человек, Без Покровительства Бога Хаоса и без Метки Хаоса, P 45, I 35, Survival+10, Tech-Use+10, Common Lore (Adeptus Arbites)+0 или Scholastic Lore (Judgement)+0, Takedown или Double Team; 3000 xp",
  charBonus: "+5 P, +3 I, +2 T",
  freeTalents: "Enemy 1 (Adeptus Arbites), Light Sleeper (если уже есть — Paranoia)",
  freeTraits: "Unnatural P (+2)",
  gear: "2 Кибермастифа-Ренегата, Vox-Legi Shotgun (Good.Q) или Arcus Shock Maul, Arbites Carapace со спиленной аквилой, Combi-tool",
  costOfPath: "Broken Aquila / Спиленная Аквила: Загонщик опирается на строгую дисциплину Схолы и чистоту разума от демонических сделок. Если он когда-либо принимает Покровительство Бога Хаоса или получает Метку Хаоса, тонкая калибровка нейромоста сгорает — он навсегда теряет Трейт Триангуляция Загона (сохраняя свору и купленные Таланты).",
  note: "Кибермастиф-Ренегат (Обычный Миньон · Размер 0 · Раны 12): WS 35, BS 20, S 40, T 40, A 40, I 15, P 45, W 30, F 05 · Броня: Машина 2 + панцирный кожух 2 (4/4/4/4), T.b 4, Погл. 8/8/8/8 · Укус: 1d10+3 R, Pen 2, Reinforced, Tearing · Навыки: Awareness+10, Athletics, Survival+10 (в «Звере») · Трейты: Bestial (только в «Звере»), Dark Sight, Machine (2), Natural Weapons (Укус), Quadruped (0).\nПримечания DoomBC Core: у Доп. Талантов Загонщика нет Склонностей — в системе Склонностей они всегда Нейтральные (250 / 500 / 750 xp), в системе Покровительства имеют Бога Неделимый (для лоялистов «Книги Трона» эквивалент Добродетели Вера). Траты на Закон Бродячей Стаи оплачиваются Очками Бесчестия (Core) либо Очками Судьбы («Книга Трона»). Unnatural P (+2) отражает сенсорную синхронизацию со сворой и не связан с Варпом.",
  lore: "Не каждый Арбитр, сорвавший имперскую аквилу с панциря, падает на колени перед Разрушительными Силами. Одни бегут от несправедливого приговора Судьи, другие сами переступают букву Лекс Империалис ради мести, выживания или контрабанды в подулье, а третьи превращаются в безжалостных охотников за головами на границах сектора. Всё, что они выносят из участков-крепостей Схолы Прогениум, — жёсткая тактическая выучка и боевые кибермастифы, которых больше не сдерживают имперские коды безопасности.\nОтрезанный от арсеналов и поддержки Прецинкта, Загонщик учится срастаться со своей сворой на уровне рефлексов. Взломав кортикальный ограничитель псов, он превращает их в гибрид живого хищника и тактической машины: одним переключателем меняя режим от слепой звериной ярости к холодной телеметрии, он загоняет добычу в каменные мешки и узкие коридоры, где число всегда бьёт силу одиночек.",
  become: "Аспирант должен окончательно разорвать связь с Адептус Арбитрес (дезертировать, сжечь или бросить Значок, уйти от Внутренней Проверки или казни), сохранив при себе минимум двух кибермастифов — либо собрав их из списанных и ворованных шасси. Затем он лично или с помощью подпольного технаря взламывает кортикальный ограничитель псов (Tech-Use−10, 1 смена): протоколы нелетального задержания и опознавания участка стираются, открывая прямой мост между органическим мозгом зверя и боевым когитатором.",
  traits: [
    [
      "Broken Aquila / Спиленная Аквила",
      "Загонщик опирается на строгую дисциплину Схолы и чистоту разума от демонических сделок. Если он когда-либо принимает Покровительство Бога Хаоса или получает Метку Хаоса, тонкая калибровка нейромоста сгорает — он навсегда теряет Трейт Триангуляция Загона (сохраняя свору и купленные Таланты).\nЗнание имперских уставов и изнанки подулья даёт ему +10 на Короткие Команды, приёмы задержания (Повалить, Захват, Обезоруживание) и тесты Intimidate против арбитров, силовиков, гвардейцев и банд, а также 1 переброс за сцену проваленного теста Security, Stealth или ухода от погони в имперских городах и на кораблях."
    ],
    [
      "Dual-Cortex Link / Двойной Контур",
      "Загонщик получает двух Кибермастифов-Ренегатов как Обычных Миньонов, игнорируя требования по Inf для этих двух слотов. Дополнительных мастифов можно брать через Талант Minion of Chaos (Core, стр. 111), рассчитывая лимит Миньонов по большему из P.b и I.b. Команды в пределах вокс-связи отдаются без штрафов; ремонт проводится через Tech-Use по правилам Трейта Machine (Core, стр. 108).\nВ начале своего Хода Загонщик может переключить одного мастифа между двумя контурами управления за свободное действие (или всю свору сразу за Полудействие):\n• Режим «Зверь»: мастиф считается Миньоном-Зверем (Лояльность = P хозяина), получает +2 SPD, Unnatural P (+2) и может совершить бесплатное полудвижение вслед за целью в ближнем бою, пытающейся выполнить Выход из боя, если цель не превзошла P мастифа тестом Acrobatics или Stealth.\n• Режим «Машина»: мастиф считается Миньоном-Машиной (Лояльность = I хозяина), получает Трейты From Beyond и Sturdy, но теряет 1 SPD из-за жёстких боевых алгоритмов; может принимать Короткие и Детальные Команды хозяина через Command или Tech-Use(I), а его телеметрия снимает с Загонщика штрафы за тьму, дым и лёгкое укрытие по целям в радиусе 5 м от пса.\nПовторное переключение одного мастифа чаще чем раз в 2 Раунда перегревает кортикальный мост: пёс получает 1 Усталость (переход в «Зверя») или 1d5 непоглощаемого E урона в голову (переход в «Машину»)."
    ],
    [
      "Triangulation / Триангуляция Загона",
      "Когда Загонщик и хотя бы один его мастиф (или двое его мастифов) окружают врага — находятся с противоположных сторон либо под углом не менее 90° друг к другу в пределах досягаемости атак, — цель попадает в Кольцо Загона.\n• Каждый раз, когда цель в Кольце успешно Избегает атаки одного участника Кольца, другой участник Кольца в досягаемости может потратить Реакцию, чтобы немедленно провести по ней Свободную Атаку или рукопашный приём (Повалить, Захват, Обезоруживание) с бонусом +10 (не более 1 раза за Раунд против одной и той же цели).\n• Раз в Ход, когда цель в Кольце Загона (Размера не выше +1, т.е. не более чем на 1 выше Размера мастифа) начинает движение или отступление, Загонщик может потратить Реакцию и пройти встречный тест Command(P) или Tech-Use(I) против A цели: при успехе свора отрезает пути отхода и смещает вектор движения цели (к стене, в тупик или под огонь союзников) не дальше её Полудвижения."
    ]
  ],
  talents: [
    // Tier 1 (Бог: Неделимый, без Склонностей → Нейтральные 250 XP)
    [
      "Split-Second Relay / Ретранслятор Рефлексов",
      1,
      "P 45",
      "Оптимизация ретрансляторов поводка позволяет Загонщику и его мастифам действовать как единый организм. В начале боя они совершают один общий бросок Инициативы, используя лучший из модификаторов A.b или P.b, а внутри общего Хода Загонщик может свободно чередовать свои Полудействия и действия мастифов в любом порядке (например: движение пса → выстрел Загонщика → атака пса).",
      "Неделимый"
    ],
    [
      "Vicious Tether / Стальной Поводок",
      1,
      "WS 40 или S 40",
      "Загонщик соединяет свой наруч и ошейник одного из мастифов выдвижным тросом с мотор-лебёдкой (длина до 6 м, AP 6, 6 Ран, Reinforced; сматывание и сброс — свободное действие). Когда мастиф на тросе держит цель в Захвате или Укусе, Загонщик может за Полудействие пройти тест S+10 vs S цели: при Успехе рывком подтягивает цель (Размера не выше своего) к себе на расстояние до S.b м и сбивает её с ног, либо использует пса как живой якорь и подтягивается к нему сам, игнорируя Трудный Ландшафт.",
      "Неделимый"
    ],
    // Tier 2 (Бог: Неделимый, без Склонностей → Нейтральные 500 XP)
    [
      "Acoustic Blindspot / Акустическая Тень",
      2,
      "Tech-Use+10, Stealth+10",
      "Вокс-эмиттеры пса глушат шаги и лязг брони хозяина встречной звуковой волной. Пока хотя бы один мастиф в Режиме «Машина» находится в пределах 15 м, все тесты слуха и показания аудио-сенсоров против Загонщика получают штраф −30. Кроме того, за Полудействие Загонщик может заставить пса выбросить ложный вокс-сигнал или рык: противники в 20 м, не видящие Загонщика напрямую, проходят тест Awareness(P)−10 или разворачиваются в сторону мастифа, теряя линию обзора на хозяина до начала своего следующего Хода.",
      "Неделимый"
    ],
    [
      "Cannibalize Chassis / Потрошение Хрома",
      2,
      "Tech-Use+20, Trade (Armourer или Technomat)+0",
      "Загонщик пускает в дело узлы сбитых боевых машин. Потратив 10 минут на разборку поверженного сервитора, автоматона или киборга тестом Tech-Use+0, он добывает 1 трофейный узел (до 3 узлов в запасе). За 1 час работы и тест Tech-Use−10 он вживляет узел в мастифа (не более 1 узла на пса; при Критическом Эффекте в торс узел выходит из строя и требует ремонта). Доступны три модификации на выбор:\n• Спинная турель: монтирует пистолет или компактное оружие (SP, Las или Stub) Редкости не выше R1 (1 магазин без перезарядки в бою); стреляет по BS мастифа (+10 в Режиме «Машина»).\n• Снятый модуль: передаёт псу один физический Трейт машины-донора на выбор ГМа — Sonar Sense, Auto-Stabilized, Sturdy или +1 к рейтингу Machine.\n• Электрокожух: 3 раза за бой поражает атакующего в рукопашной или Борьбе разрядом 1d5+2 E(El) со свойством Shocking.",
      "Неделимый"
    ],
    [
      "Cortical Override / Перегрузка Моста",
      2,
      "I 45, Tech-Use+20",
      "Загонщик снимает ограничители напряжения с кортикального моста. Раз за бой за свободное действие он вводит одного мастифа в «Синхронный Срыв» на I.b Раундов: в это время пёс получает преимущества обоих режимов («Зверь» и «Машина») одновременно и +1 дополнительную Реакцию в Раунд. По окончании эффекта перегретый контур выключается — пёс получает 1d10 непоглощаемого E урона в голову и не может переключать режимы, пока не пройдёт смену ремонта (Tech-Use−10).",
      "Неделимый"
    ],
    // Tier 3 (Бог: Неделимый, без Склонностей → Нейтральные 750 XP)
    [
      "Hound of the Precinct / Пёс Превосходства",
      3,
      "Inf 55, Survival+20, Tech-Use+20",
      "Один из кибермастифов становится Превосходящим Миньоном (Core, стр. 113) без покупки отдельного Таланта и может устанавливать до 1 элемента человеческой бионики/кибернетики по правилам Трейта Machine. Пока Загонщик извлекает его кортикальный блок в течение часа после гибели шасси, потеря репутации снижается с 1d5 Inf до 1 Inf, а личность и весь накопленный опыт пса переносятся в новое шасси мастифа за 1 смену работы (тест Tech-Use−20).",
      "Неделимый"
    ],
    [
      "Law of the Stray / Закон Бродячей Стаи",
      3,
      "Inf 40, P 50, Split-Second Relay",
      "Раз за Раунд в пределах вокс-связи Загонщик может передать 1 неиспользованную Реакцию от не-оглушённого мастифа себе либо свою — мастифу (не более 2 Реакций на одно существо за Раунд). Кроме того, раз за бой при срабатывании Триангуляции Загона Загонщик может потратить 1 Очко Судьбы / Бесчестия, чтобы запустить «Цепную Травлю»: каждая успешная атака или приём участника Кольца Загона даёт следующему участнику Кольца в досягаемости бесплатную Свободную Атаку по той же цели, пока предыдущая атака попадает — до 2 дополнительных атак (не более 3 ударов в цепи суммарно, по разу от разных участников Кольца; цель не может менять позицию между ударами цепи).",
      "Неделимый"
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
  return elite.talents.map(([name, tier, req, text, godOverride, aptsOverride]) => ({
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
      aptitudes: Array.isArray(aptsOverride) ? aptsOverride : [],
      god: godOverride || godFromReq(req, elite.god),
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
        const wantApts = Array.isArray(wantSys.aptitudes) && wantSys.aptitudes.length ? wantSys.aptitudes : ["general"];
        const curApts = Array.isArray(sys.aptitudes) ? sys.aptitudes : [];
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
const QUALITY_TAG_RE = /\(\s*(poor|common|good|best)\.?\s*q(?:uality)?\s*\)/i;
const ALL_GEAR_CATEGORIES = [
  "weapons",
  "armor",
  "shields",
  "gear",
  "tools",
  "implants",
  "ammunition",
  "chemistry",
  "armour-systems",
  "armor-mods",
  "weapon-mods"
];

/** Извлечь качество предмета (`poor` | `common` | `good` | `best` | `null`) из строки снаряжения. */
export function extractGearQuality(text) {
  const s = String(text || "");
  const m = s.match(QUALITY_TAG_RE);
  if (m) return m[1].toLowerCase();
  if (/плох\w*\s+качеств/i.test(s)) return "poor";
  if (/хорош\w*\s+качеств/i.test(s)) return "good";
  if (/лучш\w*\s+качеств/i.test(s)) return "best";
  return null;
}

function stripInlineQualityTags(str) {
  return String(str || "").replace(/\s*\(\s*(?:poor|common|good|best)\.?\s*q(?:uality)?\s*\)\s*/gi, " ").replace(/\s+/g, " ").trim();
}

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
  const preferredOrder = ALL_GEAR_CATEGORIES;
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
    // Поддержка альтернатив вида "Vox-Legi Shotgun (Good.Q) или Arcus Shock Maul"
    const alternatives = token.name.split(/\s+(?:или|or)\s+/i).map(s => s.trim()).filter(Boolean);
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
    for (const altRaw of (alternatives.length ? alternatives : [token.name])) {
      const altQuality = extractGearQuality(altRaw) || extractGearQuality(token.raw);
      const cleanAlt = stripInlineQualityTags(altRaw);
      const primaryQueries = [cleanAlt];
      if (cleanAlt !== altRaw) primaryQueries.push(altRaw);
      if (cleanAlt.includes(" / ")) {
        for (const p of cleanAlt.split(" / ")) {
          if (p.trim()) primaryQueries.push(p.trim());
        }
      }
      // Описательный хвост вроде "Arbites Carapace со спиленной аквилой"
      const flavorSplit = cleanAlt.match(/^(.+?)\s+со?\s+[а-яё]/i);
      if (flavorSplit && flavorSplit[1].trim().length >= 4) {
        primaryQueries.push(flavorSplit[1].trim());
      }

      for (const entry of indexedDocs) {
        const m = evaluateCandidateMatch(primaryQueries, aliasQueries, entry.candidates);
        if (!m) continue;
        if (!winner || m.score > winner.score ||
          (m.score === winner.score && MATCH_PRIORITY[m.matchType] > MATCH_PRIORITY[winner.matchType])) {
          winner = {
            packKey: entry.packKey,
            doc: entry.doc,
            matchType: m.matchType,
            score: m.score,
            quality: altQuality
          };
        }
      }
    }

    if (winner) {
      const rec = {
        token,
        doc: winner.doc,
        packKey: winner.packKey,
        matchType: winner.matchType,
        qty: token.qty
      };
      if (winner.quality) rec.quality = winner.quality;
      matched.push(rec);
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
    const entries = await Promise.all(ALL_GEAR_CATEGORIES.map(async cat => {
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
  const PAIRED_IMPLANT_KINDS = new Set(["eye", "arm", "leg"]);
  const existingItems = Array.isArray(actor.items) ? actor.items
    : (actor.items?.contents ? actor.items.contents : (actor.items ? [...actor.items] : []));
  const implantCounts = new Map();
  for (const it of existingItems) {
    if (it?.type !== "implant" && it?.type !== "cybernetic") continue;
    const k = normalizeGearName(it.name);
    if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
  }

  for (const m of matched) {
    const base = typeof m.doc.toObject === "function" ? m.doc.toObject() : { ...m.doc };
    delete base._id;
    base.system = { ...(base.system || {}) };
    const quality = m.quality || extractGearQuality(m.token?.raw);
    if (quality) {
      base.system.quality = quality;
    }
    const isImplant = base.type === "implant" || base.type === "cybernetic";
    if (grantFlag || isImplant) {
      base.flags = {
        ...(base.flags || {}),
        [NS]: {
          ...(base.flags?.[NS] || {}),
          ...(grantFlag ? { eliteGrant: grantFlag } : {}),
          ...(isImplant ? { installed: true } : {})
        }
      };
    }
    if (isImplant) {
      const k = normalizeGearName(base.name);
      const kind = classifyImplant(base.name, base.system?.installed)?.kind || null;
      const limit = PAIRED_IMPLANT_KINDS.has(kind) ? 2 : 1;
      const have = implantCounts.get(k) || 0;
      const wantQty = Math.max(1, Number(m.qty) || 1);
      const addCount = Math.max(0, Math.min(wantQty, limit - have));
      for (let i = 0; i < addCount; i++) {
        toCreate.push(i === 0 ? base : structuredClone(base));
      }
      if (addCount > 0 && k) implantCounts.set(k, have + addCount);
      continue;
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
