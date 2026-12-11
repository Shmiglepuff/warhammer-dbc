// ════════════════════════════════════════════════════════════════════════════
//  Каталог грузов для пустотных кораблей (Warhammer DBC).
//  Вдохновлён настольной игрой FFG Rogue Trader (Core, Into the Storm,
//  Hostile Acquisitions, Stars of Inequity), компьютерной Warhammer 40,000:
//  Rogue Trader (Owlcat) и Black Crusade / DoomBC.
// ════════════════════════════════════════════════════════════════════════════

import { CARGO_ICONS } from "./ship-cargo-icons.mjs";

const IMG_CRATE   = CARGO_ICONS.crate;
const IMG_ORE     = CARGO_ICONS.ore;
const IMG_SUPPLY  = CARGO_ICONS.supply;
const IMG_WEAPON  = CARGO_ICONS.weapon;
const IMG_TECH    = CARGO_ICONS.tech;
const IMG_RELIC   = CARGO_ICONS.relic;
const IMG_XENO    = CARGO_ICONS.xeno;
const IMG_HERETIC = CARGO_ICONS.heretic;
const IMG_LIVING  = CARGO_ICONS.living;
const IMG_SCROLL  = CARGO_ICONS.scroll;

/** Торговые фракции-покупатели (референс CRPG Rogue Trader + FFG Rogue Trader / Black Crusade). */
export const CARGO_FACTIONS = [
  { key: "navy",        label: "Имперский Флот",      short: "Флот",        desc: "Боевой флот сектора: трофеи пустоты, топливо, боеприпасы, запчасти, военная техника и карты маршрутов." },
  { key: "explorators", label: "Эксплораторы Механикус", short: "Механикус", desc: "Флоты Эксплораторов Марса: археотех, СШК, механизмы, флогистон, кибернетика и редкие минералы." },
  { key: "drusians",    label: "Друзиане / Экклезиархия", short: "Друзиане", desc: "Миссионеры и святые ордена: святые дары, реликвии, провизия, медикаменты, оружие и трофеи еретиков на сожжение." },
  { key: "fellowship",  label: "Братство Пустоты",    short: "Братство",    desc: "Вольные капитаны, пираты и теневые фактории: роскошь, амасек, лхо, контрабанда, оружие и трофеи." },
  { key: "kasballica",  label: "Миссия Касбаллика",   short: "Касбаллика",  desc: "Синдикат Холодной Торговли: ксеноартефакты, экзотическая фауна, редкие стимы/ювенат, ксено-роскошь и нелегал." },
  { key: "chaosMarket", label: "Чёрный рынок Хаоса",  short: "Чёрн. рынок", desc: "Порты Вопящего Вихря, Ока и Мальстрима: еретические реликвии, запретные тома, рабы, снаряжение Легионов и варп-артефакты." }
];

export const CARGO_FACTION_BY_KEY = Object.fromEntries(CARGO_FACTIONS.map(f => [f.key, f]));

/** Особые свойства / риски партий груза (флаги на Item type="cargo"). */
export const CARGO_TRAITS = [
  { key: "xenos",      label: "Ксено (+1 R)",       badge: "ксено",       cls: "cq-xenos",      tip: "Ксенотовар: +1 к итоговой R. У лоялистов без Хартии Вольного Торговца вызывает вопросы Инквизиции." },
  { key: "astartes",   label: "Астартес (+1 R)",    badge: "астартес",    cls: "cq-astartes",   tip: "Снаряжение Астартес: +1 к итоговой R." },
  { key: "archeotech", label: "Археотех (+2 R)",    badge: "археотех",    cls: "cq-archeo",     tip: "Реликвия Тёмной Эры Технологий: +2 к итоговой R; крайне желанна для Эксплораторов Механикус." },
  { key: "contraband", label: "Контрабанда",        badge: "контрабанда", cls: "cq-contraband", tip: "Нелегальный или подакцизный груз: риск изъятия и штрафов при таможенном обыске; требует тайных трюмов или взяток." },
  { key: "heretical",  label: "Ересь / Осквернён",  badge: "ересь",       cls: "cq-heretic",    tip: "Осквернённый или запрещённый Экклезиархией груз: смертельный риск при досмотре лоялистов и риск +DP кораблю вне стазиса." },
  { key: "perishable", label: "Хрупкий / Живой",    badge: "хрупкий",     cls: "cq-perish",     tip: "Скоропортящийся, хрупкий или живой груз: без специализированного/стазис-отсека провал Сохранности вдвое тяжелее." },
  { key: "volatile",   label: "Опасный / Взрывной", badge: "опасный",     cls: "cq-volatile",   tip: "Взрывоопасный, токсичный или нестабильный груз: при уроне трюму в бою риск пожара или детонации." }
];

/** Источники для быстрого генератора трофеев и торговых контрактов (RT + CRPG). */
export const CARGO_CONTRACT_SOURCES = [
  { key: "imperial",    label: "Имперский торговый караван", origin: "Имперский маршрут · Сектор Каликсис",
    types: ["minerals", "materials", "provisions", "fuel", "tools", "parts", "machinery", "medicaments", "armor", "weaponry"] },
  { key: "rogueTrader", label: "Торговый контракт Вольного Торговца", origin: "Экспансия Коронус · Футфол",
    types: ["luxury", "provisions", "rareMinerals", "archeotech", "xenoArtefacts", "dataCharts", "holyGifts", "medicaments", "xenoFauna"] },
  { key: "explorator",  label: "Экспедиция Эксплораторов Механикус", origin: "Мир-кузня / Экспедиция Механикус",
    types: ["archeotech", "machinery", "techComplex", "cybernetics", "rareMinerals", "rareMaterials", "plasma", "parts", "chemicals"] },
  { key: "ecclesiarchy",label: "Миссия Друзиан / Экклезиархия", origin: "Мир-храм / Миссия Друзиан",
    types: ["holyGifts", "provisions", "medicaments", "weaponry", "armor", "livingCargo", "dataCharts"] },
  { key: "coldTrade",   label: "Контрабандист Холодной Торговли (Касбаллика)", origin: "Теневые доки · Миссия Касбаллика",
    types: ["xenoArtefacts", "contraband", "xenoFauna", "luxury", "medicaments", "archeotech", "livingCargo"] },
  { key: "pirate",      label: "Пиратская добыча (Братство Пустоты)", origin: "Свободная фактория · Братство Пустоты",
    types: ["luxury", "weaponry", "ammo", "explosives", "contraband", "provisions", "voidTrophies", "fuel", "livingCargo"] },
  { key: "chaos",       label: "Трюм рейдеров Хаоса", origin: "Вопящий Вихрь / Око Ужаса",
    types: ["hereticTrophies", "livingCargo", "weaponry", "ammo", "explosives", "contraband", "voidTrophies", "xenoArtefacts"] },
  { key: "spaceHulk",   label: "Находка на Скитальце / Обломках пустоты", origin: "Космический Скиталец (Space Hulk)",
    types: ["voidTrophies", "archeotech", "xenoArtefacts", "hereticTrophies", "rareMaterials", "dataCharts", "armor", "parts"] }
];

// Папки компендиума warhammer-dbc.ship-components → «Торговые грузы»
const F_RAW     = ["Торговые грузы", "Сырьё и Колониальные ресурсы"];
const F_PROV    = ["Торговые грузы", "Провизия, Напитки и Медикаменты"];
const F_MIL     = ["Торговые грузы", "Военное снаряжение и Трофеи"];
const F_ARCHEO  = ["Торговые грузы", "Археотех и Дары Механикус"];
const F_HOLY    = ["Торговые грузы", "Святые Дары и Архивы"];
const F_XENO    = ["Торговые грузы", "Холодная Торговля и Ксеноартефакты"];
const F_HERETIC = ["Торговые грузы", "Еретические трофеи и Контрабанда"];
const F_LIVING  = ["Торговые грузы", "Живой груз и Экзотическая фауна"];

function formatBuyerLabels(keys = []) {
  return (keys || []).map(k => CARGO_FACTION_BY_KEY[k]?.short || k).filter(Boolean).join(", ");
}

/**
 * Конструктор записи готового груза для компендиума `warhammer-dbc.ship-components`
 * и диалога быстрого добавления в трюм корабля.
 */
function P(folder, name, o) {
  const buyerKeys = Array.isArray(o.buyers) ? o.buyers : [];
  return {
    name,
    type: "cargo",
    img: o.img || IMG_CRATE,
    folder,
    buyerKeys,
    system: {
      book: "void",
      source: o.src || "Rogue Trader · Торговые грузы",
      cargoType: o.ct || "equipment",
      lc: o.lc ?? 1,
      quantity: o.qty ?? 1,
      quality: o.q || "common",
      rarity: o.r ?? 0,
      rarityManual: true,
      baseRarity: o.baseR || String(o.r ?? 0),
      shipSupply: !!o.supply,
      inHold: !!o.inHold,
      xenos: !!o.xenos,
      astartes: !!o.astartes,
      archeotech: !!o.archeotech,
      contraband: !!o.contraband,
      heretical: !!o.heretical,
      perishable: !!o.perishable,
      volatile: !!o.volatile,
      price: o.price ?? 0,
      origin: o.origin || "",
      consignee: "",
      buyers: formatBuyerLabels(buyerKeys),
      description: o.desc || "",
      notes: o.notes || ""
    }
  };
}

/**
 * Библиотека готовых партий грузов (69 позиций) в 8 категориях:
 * референс FFG Rogue Trader + CRPG Warhammer 40,000: Rogue Trader + Black Crusade.
 */
export const SHIP_CARGO_PRESETS = [
  // ══════════════════ 1. СЫРЬЁ И КОЛОНИАЛЬНЫЕ РЕСУРСЫ ═══════════════════
  P(F_RAW, "Флогистон (контейнеры добычи)", {
    ct: "chemicals", lc: 2, r: 2, img: IMG_ORE, volatile: true, buyers: ["explorators", "navy"],
    origin: "Газовый гигант / Рудник Коронуса",
    desc: "Сверхценная горючая субстанция, добываемая на аномальных газовых гигантах и промышленных мирах Экспансии. Используется в алхимии Механикус, термоядерных реакторах и осадном вооружении. Крайне нестабильна при пробое контейнера."
  }),
  P(F_RAW, "Слитки пластали и армапласа", {
    ct: "materials", lc: 2, r: -2, img: IMG_ORE, buyers: ["navy", "explorators"],
    origin: "Мир-улей / Плавильный комплекс",
    desc: "Стандартный строительный и броневой прокат Империума. Основа верфей, бастионов и заводских линий; легко сбывается на любой развивающейся колонии."
  }),
  P(F_RAW, "Адамантиевая руда Коронуса", {
    ct: "minerals", lc: 3, r: 0, img: IMG_ORE, buyers: ["explorators", "navy"],
    origin: "Астероидный пояс / Шахтёрский мир",
    desc: "Неочищенная тяжелейшая руда глубокого залегания. После переплавки идёт на каркасы титанов, терминаторскую броню и бронепояса линкоров."
  }),
  P(F_RAW, "Керамитовые плиты бронирования", {
    ct: "materials", lc: 2, r: 0, img: IMG_ORE, buyers: ["navy", "explorators"],
    origin: "Мир-кузня",
    desc: "Термостойкие многослойные плиты керамита заводской отливки для ремонта корабельной обшивки, бронетехники и силовой брони."
  }),
  P(F_RAW, "Цистерны очищенного прометия", {
    ct: "fuel", lc: 2, r: -1, img: IMG_SUPPLY, volatile: true, buyers: ["navy", "fellowship"],
    origin: "Топливная станция / Мир-добыча",
    desc: "Высокооктановый имперский прометий для генераторов, огнемётов, бронетехники и атмосферных челноков. При попадании в незащищённый трюм грозит пожаром."
  }),
  P(F_RAW, "Топливные ячейки плазменных реакторов", {
    ct: "plasma", lc: 2, r: 1, img: IMG_TECH, volatile: true, buyers: ["navy", "explorators"],
    origin: "Орбитальный завод-переработчик",
    desc: "Экранированные магнитные колбы с дейтериево-плазменным топливом для корабельных двигателей и стационарных электростанций. Запрещено хранить без экранировки."
  }),
  P(F_RAW, "Ноктилитовые монолиты (Чёрный камень)", {
    ct: "rareMinerals", lc: 2, r: 4, img: IMG_ORE, contraband: true, buyers: ["explorators", "chaosMarket"],
    origin: "Древний склеп / Запретная система",
    desc: "Редчайший ксено-минерал, способный гасить либо усиливать потоки Имматериума в зависимости от полярности. За ним охотятся и Инквизиция, и архимагосы, и владыки Хаоса."
  }),
  P(F_RAW, "Слитки и лом Аурамита", {
    ct: "rareMaterials", lc: 1, r: 5, img: IMG_ORE, buyers: ["explorators", "kasballica"],
    origin: "Тайный аукцион / Древнее поле битвы",
    desc: "Почти неразрушимый золотистый сплав, секретом которого владеют лишь оружейники Терры. Даже пара килограммов лома оценивается в целое состояние."
  }),
  P(F_RAW, "Кристаллы варп-кварца и астролит", {
    ct: "rareMinerals", lc: 1, r: 3, img: IMG_ORE, buyers: ["explorators", "navy"],
    origin: "Аномальный мир / Край Варп-шторма",
    desc: "Резонансные кристаллы для калибровки астропатических хоров, полей Геллера и навигаторских консолей."
  }),
  P(F_RAW, "Промышленные кислоты, газы и хладагенты", {
    ct: "chemicals", lc: 2, r: 0, img: IMG_SUPPLY, volatile: true, buyers: ["explorators", "navy"],
    origin: "Хим-комбинат Мира-улья",
    desc: "Бочки травильных кислот, жидкого азота и реагентов для мануфакторумов и плазменных охладителей. Утечка разъедает переборки и палубный настил."
  }),

  // ══════════════════ 2. ПРОВИЗИЯ, НАПИТКИ И МЕДИКАМЕНТЫ ══════════════════
  P(F_PROV, "Брикеты трупного крахмала и пищевой пасты", {
    ct: "provisions", lc: 2, r: -3, img: IMG_SUPPLY, buyers: ["navy", "drusians"],
    origin: "Перерабатывающий улей",
    desc: "Безвкусные, но практически вечные рационы Империума. Кормят целые палубы пустотников, штрафные батальоны и осаждённые гарнизоны."
  }),
  P(F_PROV, "Зерно, саженцы и крио-семена Агромиров", {
    ct: "provisions", lc: 2, r: -1, img: IMG_SUPPLY, perishable: true, buyers: ["drusians", "fellowship"],
    origin: "Агромир (Каликсис / Янус)",
    desc: "Натуральные злаки, сушёные плоды и посевной фонд для колониальных миров. Без климат-контроля быстро отсыревают и гниют в дальнем переходе."
  }),
  P(F_PROV, "Бочки выдержанного амасека", {
    ct: "provisions", lc: 1, r: 0, img: IMG_SUPPLY, buyers: ["fellowship", "kasballica"],
    origin: "Винокурни Сцинтиллы / Доргуса",
    desc: "Благородный имперский дистиллят разной выдержки — универсальная валюта в офицерских кают-компаниях, на приёмах шпилей и в портах вольных капитанов."
  }),
  P(F_PROV, "Тюки лхо-палочек и табака Футфола", {
    ct: "provisions", lc: 1, r: -1, img: IMG_SUPPLY, buyers: ["fellowship", "navy"],
    origin: "Станция Футфол / Агроплантации",
    desc: "Ароматные травяные самокрутки, поддерживающие боевой дух гвардейцев и пустотников в долгих переходах. Стабильный и быстрый спрос в любом порту."
  }),
  P(F_PROV, "Крио-цистерны очищенной воды", {
    ct: "provisions", lc: 3, r: -2, img: IMG_SUPPLY, buyers: ["navy", "drusians"],
    origin: "Ледяная комета / Океанический мир",
    desc: "Критически важный груз для пустынных колоний, шахтёрских астероидов и судов с повреждённым жизнеобеспечением."
  }),
  P(F_PROV, "Деликатесы шпилей и редкие специи", {
    ct: "luxury", lc: 1, r: 2, img: IMG_CRATE, perishable: true, buyers: ["fellowship", "kasballica"],
    origin: "Столичный мир-улей / Райский мир",
    desc: "Пряности, редкие сыры, экзотические вина и парфюмерия для планетарных губернаторов и знатных домов. Требуют стазис-контейнеров в долгом переходе."
  }),
  P(F_PROV, "Военные медпакеты, бинты и синтеплоть", {
    ct: "medicaments", lc: 1, r: 0, img: IMG_CRATE, buyers: ["drusians", "navy"],
    origin: "Медикариум-мануфакторум",
    desc: "Ящики полевых аптечек, антисептиков, антибиотиков и баллонов синтеплоти. Бесценны на фронтах, в колониях и при эпидемиях."
  }),
  P(F_PROV, "Боевые стимуляторы (Френзон, Слон, Спазм)", {
    ct: "medicaments", lc: 1, r: 1, img: IMG_CRATE, contraband: true, buyers: ["fellowship", "kasballica"],
    origin: "Подпольная хим-лаборатория",
    desc: "Контейнеры с армейскими и уличными инъекторами для штрафников, гладиаторов и наёмников. В ряде систем подлежат строгому лицензированию."
  }),
  P(F_PROV, "Ампулы ювената (препараты омоложения)", {
    ct: "medicaments", lc: 1, r: 4, img: IMG_CRATE, perishable: true, buyers: ["kasballica", "fellowship"],
    origin: "Секретные клиники верхних шпилей",
    desc: "Сверхдорогие биологические сыворотки, продлевающие жизнь аристократам на десятилетия. Хранятся исключительно в стазис-пеналах; магнит для пиратов."
  }),

  // ══════════════════ 3. ВОЕННОЕ СНАРЯЖЕНИЕ И ТРОФЕИ ПУСТОТЫ ══════════════
  P(F_MIL, "Ящики лазганов и лазбатарей Муниторума", {
    ct: "weaponry", lc: 2, r: -1, img: IMG_WEAPON, buyers: ["drusians", "navy"],
    origin: "Склад Департаменто Муниторум",
    desc: "Сотни стандартных лазганов, штыков и зарядных батарей в промасленной бумаге. Достаточно, чтобы вооружить целый полк планетарной обороны."
  }),
  P(F_MIL, "Партия спецоружия (болтеры, плазма, мельта)", {
    ct: "weaponry", lc: 1, r: 2, img: IMG_WEAPON, buyers: ["navy", "fellowship"],
    origin: "Оружейная кузня / Арсенал",
    desc: "Ящики элитного штурмового вооружения, запасных плазма-колб и мельта-топлива. Особо востребованы наёмниками, гвардейскими ветеранами и гарнизонами границ."
  }),
  P(F_MIL, "Трофейные силовые клинки и офицерское оружие", {
    ct: "weaponry", lc: 1, r: 2, img: IMG_WEAPON, buyers: ["fellowship", "drusians"],
    origin: "Поле битвы / Оружейная знатного дома",
    desc: "Именные пиломечи, силовые сабли, дуэльные пистолеты и богато украшенные клинки, собранные в кампаниях Экспансии."
  }),
  P(F_MIL, "Комплекты флак- и панцирной брони", {
    ct: "armor", lc: 2, r: 0, img: IMG_CRATE, buyers: ["drusians", "navy"],
    origin: "Мануфакторум снаряжения",
    desc: "Контейнеры с армейскими шлемами, флак-жилетами, панцирными кирасами и разгрузками для имперских полков и корпоративной охраны."
  }),
  P(F_MIL, "Контейнер трофейной силовой брони (Астартес)", {
    ct: "armor", lc: 2, r: 4, img: IMG_CRATE, astartes: true, buyers: ["navy", "chaosMarket"],
    origin: "Поле боя / Космический Скиталец",
    desc: "Повреждённые доспехи, сервоприводы и реликвийные пластины Космодесанта. Ордена готовы заплатить золотом или клятвой за возврат реликвий; предатели — за запчасти."
  }),
  P(F_MIL, "Макроснаряды, гранаты и пром-взрывчатка", {
    ct: "explosives", lc: 2, r: 1, img: IMG_SUPPLY, volatile: true, buyers: ["navy", "fellowship"],
    origin: "Боеприпасный арсенал",
    desc: "Осадные заряды, фраг- и крак-гранаты, мины и мельта-бомбы. В незащищённом трюме любое удачное попадание противника грозит цепной детонацией."
  }),
  P(F_MIL, "Трофеи пустоты (обломки и реликвии кораблей)", {
    ct: "voidTrophies", lc: 2, r: 1, img: IMG_CRATE, buyers: ["navy", "explorators"],
    origin: "Кладбище кораблей / После абордажа",
    desc: "Срезанные гербы, чёрные ящики, орудийные замки, навигационные хронометры и бронзовые таблички с уничтоженных пустолётов — любимый трофей Боевого Флота."
  }),
  P(F_MIL, "Разобранная бронетехника («Химеры» / «Часовые»)", {
    ct: "milVehicles", lc: 4, r: 2, img: IMG_CRATE, buyers: ["navy", "drusians"],
    origin: "Танковый мануфакторум",
    desc: "Законсервированные в стальных фермах шагоходы, бронетранспортёры и полевая артиллерия для высадки и обороны колоний."
  }),
  P(F_MIL, "Узлы шаттлов и лёгких челноков (Аквила / Арвус)", {
    ct: "aviation", lc: 3, r: 2, img: IMG_TECH, buyers: ["navy", "explorators"],
    origin: "Орбитальная верфь",
    desc: "Турбины, посадочные шасси, фюзеляжные секции и авионика для сборки и восстановления орбитальных лихтеров и транспортных шаттлов."
  }),

  // ══════════════════ 4. АРХЕОТЕХ И ДАРЫ МЕХАНИКУС ═══════════════════════
  P(F_ARCHEO, "Священные механизмы и сервоприводы", {
    ct: "machinery", lc: 2, r: 1, img: IMG_TECH, buyers: ["explorators", "navy"],
    origin: "Мир-кузня (Кьява Гамма / Лати)",
    desc: "Сложные гидравлические узлы, сервоклапаны, микрореакторы и прецизионные шестерни — главный промышленный ресурс колоний и экспедиций."
  }),
  P(F_ARCHEO, "Когитаторные блоки, ауспики и вокс-ретрансляторы", {
    ct: "techComplex", lc: 1, r: 1, img: IMG_TECH, buyers: ["explorators", "navy"],
    origin: "Скрипторий-кузня Механикус",
    desc: "Запечатанные ящики с инфопланшетами, логис-когитаторами, полевыми сканерами и защищёнными вокс-станциями."
  }),
  P(F_ARCHEO, "Контейнер аугметики и бионических протезов", {
    ct: "cybernetics", lc: 1, r: 2, img: IMG_TECH, buyers: ["explorators", "drusians"],
    origin: "Генеторский храм Механикус",
    desc: "Стерильные капсулы с бионическими конечностями, оптическими имплантами, респираторами и нейроинтерфейсами МИУ."
  }),
  P(F_ARCHEO, "Реликвии Тёмной Эры (Археотех-узлы)", {
    ct: "archeotech", lc: 1, r: 4, img: IMG_TECH, archeotech: true, buyers: ["explorators", "kasballica"],
    origin: "Забытый бункер / Руины ТЭТ",
    desc: "Сохранившиеся стабилизаторы, микро-реакторы и непостижимые приборы Золотой Эпохи Человечества. Эксплораторы готовы обменять их на уникальные корабельные узлы."
  }),
  P(F_ARCHEO, "Фрагменты банков данных и отпечатки СШК", {
    ct: "archeotech", lc: 1, r: 5, img: IMG_SCROLL, archeotech: true, buyers: ["explorators"],
    origin: "Космический Скиталец / Заброшенная колония",
    desc: "Древние кристаллы памяти с частично уцелевшими чертежами Стандартных Шаблонных Конструкций. Даже фрагмент СШК способен вознести династию на вершину власти."
  }),
  P(F_ARCHEO, "Археотех-оружие и древние батареи-вечники", {
    ct: "archeotech", lc: 1, r: 4, img: IMG_WEAPON, archeotech: true, volatile: true, buyers: ["explorators", "kasballica"],
    origin: "Древнее хранилище / Тайник коллекционера",
    desc: "Штучные волькитовые, лазерные и гравитонные образцы ушедших тысячелетий вместе с самозаряжающимися энергоэлементами."
  }),
  P(F_ARCHEO, "Крио-капсулы имплантов Механикус", {
    ct: "cybernetics", lc: 1, r: 3, img: IMG_TECH, buyers: ["explorators"],
    origin: "Ковчег Механикус",
    desc: "Специализированные мехадендриты, катушки потенции, логис-импланты и электротатуировки, освящённые жрецами Омниссии."
  }),
  P(F_ARCHEO, "Корабельные запчасти, реле и плазмапроводы", {
    ct: "parts", lc: 2, r: 0, img: IMG_CRATE, supply: false, buyers: ["navy", "explorators"],
    origin: "Доки ремонта и снабжения",
    desc: "Секции бронированных кабелей, вентили плазменных магистралей, катушки пустотных щитов и ремонтные комплекты для экстренного восстановления в пути."
  }),

  // ══════════════════ 5. СВЯТЫЕ ДАРЫ И АРХИВЫ ═════════════════════════════
  P(F_HOLY, "Реликварии с мощами Имперских Святых", {
    ct: "holyGifts", lc: 1, r: 3, img: IMG_RELIC, buyers: ["drusians"],
    origin: "Мир-храм / Кафедральный собор",
    desc: "Кованые золотые ковчеги с костями мучеников, обрывками знамён и освящёнными печатями. Поднимают мораль верующих и ценятся Друзианами выше золота."
  }),
  P(F_HOLY, "Священные тексты, кадила и золотые аквилы", {
    ct: "holyGifts", lc: 1, r: 1, img: IMG_RELIC, buyers: ["drusians"],
    origin: "Скрипторий Экклезиархии",
    desc: "Переписанные вручную тома Лектицио Дивинитатус, серебряные аквилы, церковные облачения и утварь для новообращённых миров Экспансии."
  }),
  P(F_HOLY, "Благовония, ладан и освящённые масла", {
    ct: "holyGifts", lc: 1, r: 0, img: IMG_SUPPLY, buyers: ["drusians"],
    origin: "Монастырский мир",
    desc: "Ароматические смолы, восковые свечи из очищенного жира и елей для обрядов очищения палуб и богослужений в корабельных часовнях."
  }),
  P(F_HOLY, "Знамёна и реликвии Крестового похода", {
    ct: "holyGifts", lc: 1, r: 2, img: IMG_RELIC, buyers: ["drusians", "navy"],
    origin: "Реликварий Анжуйского / Махарианского похода",
    desc: "Пробитые осколками полковые штандарты, медали и именные латные наплечники павших героев Империума."
  }),
  P(F_HOLY, "Астропатические фокусы и пси-кристаллы", {
    ct: "dataCharts", lc: 1, r: 3, img: IMG_RELIC, buyers: ["navy", "drusians"],
    origin: "Станция Адептус Астра Телепатика",
    desc: "Настроенные резонаторы и серебряные решётки для усиления астропатических хоров и защиты от шума Эмпиреев."
  }),
  P(F_HOLY, "Архивы Администратума, патенты и печати", {
    ct: "dataCharts", lc: 1, r: 2, img: IMG_SCROLL, buyers: ["drusians", "navy"],
    origin: "Реестровый центр Сектора",
    desc: "Опечатанные свитки десятины, земельные грамоты, родословные аристократов и секретные шифрограммы — бесценный рычаг политического влияния."
  }),
  P(F_HOLY, "Древние звёздные карты Экспансии Коронус", {
    ct: "dataCharts", lc: 1, r: 3, img: IMG_SCROLL, buyers: ["navy", "explorators", "fellowship"],
    origin: "Частный архив Вольного Торговца",
    desc: "Схемы забытых варп-течений, координат неизведанных миров, тайных якорных стоянок и аномалий за Пастью."
  }),

  // ══════════════════ 6. ХОЛОДНАЯ ТОРГОВЛЯ И КСЕНОАРТЕФАКТЫ ═══════════════
  P(F_XENO, "Осколки психокости и аэльдарские реликвии", {
    ct: "xenoArtefacts", lc: 1, r: 3, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica"],
    origin: "Девичий мир / Руины Аэльдари",
    desc: "Изящные фрагменты поющей психокости, рунические таблички и хрустальные светильники. Высший сорт товара Холодной Торговли; смертельно опасны при встрече с корсарами."
  }),
  P(F_XENO, "Стазис-контейнер с Камнями Душ", {
    ct: "xenoArtefacts", lc: 1, r: 5, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica", "chaosMarket"],
    origin: "Разграбленный мир-корабль / Тайный аукцион",
    desc: "Мерцающие самоцветы, заключающие в себе бессмертные души эльдар. Невероятно ценны для тёмных коллекционеров и слуг Слаанеш — но навлекут беспощадную месть Аэльдари."
  }),
  P(F_XENO, "Трофеи и клинки Комморры (Друкхари)", {
    ct: "xenoArtefacts", lc: 1, r: 3, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica", "fellowship"],
    origin: "После налёта кабалитов",
    desc: "Осколочное оружие, изысканные доспехи из ксенокожи и бритвенно острые клинки тёмных сородичей. Популярны среди беспринципных наёмников и баронов шпилей."
  }),
  P(F_XENO, "Алхимические флаконы и яды Гемункулов", {
    ct: "xenoArtefacts", lc: 1, r: 4, img: IMG_XENO, xenos: true, contraband: true, volatile: true, buyers: ["kasballica", "chaosMarket"],
    origin: "Ковен Тёмного Города / Чёрная ярмарка",
    desc: "Ксено-эликсиры регенерации, боевые токсины и сыворотки боли в хрустальных ампулах. Неверная доза или разбитая колба убивают за секунды."
  }),
  P(F_XENO, "Импульсная оптика и дроны Империи Тау", {
    ct: "xenoArtefacts", lc: 1, r: 3, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica", "explorators"],
    origin: "Восточная Окраина / Контрабандный рейс",
    desc: "Высокотехнологичные прицельные матрицы, сенсорные дроны и импульсные батареи. Запрещены Ордо Ксенос, но тайно изучаются радикальными техножрецами."
  }),
  P(F_XENO, "Некродермисные пластины и гробничные глифы", {
    ct: "xenoArtefacts", lc: 1, r: 4, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica", "explorators"],
    origin: "Мёртвый мир-гробница",
    desc: "Самовосстанавливающийся тёмный металл, гаусс-стержни и светящиеся изумрудные обелиски древних некронов. Притягивают внимание Эксплораторов и пробудившихся стражей."
  }),
  P(F_XENO, "Орочий лом, жубы и шуты (трофеи)", {
    ct: "xenoArtefacts", lc: 2, r: 1, img: IMG_XENO, xenos: true, buyers: ["fellowship", "kasballica"],
    origin: "Сектор Вааагх! / Зачищенный скиталец",
    desc: "Грубое, но поразительно убойное орочье барахло, трофейные чоппы и мешки орочьих зубов, которые неожиданно хорошо идут как валюта на фронтире."
  }),
  P(F_XENO, "Загадочные артефакты Гало и Звёзд Ужаса", {
    ct: "xenoArtefacts", lc: 1, r: 5, img: IMG_XENO, xenos: true, contraband: true, heretical: true, buyers: ["kasballica", "chaosMarket"],
    origin: "Звёзды Гало (край Галактики)",
    desc: "Древнейшие непостижимые устройства нечеловеческой природы (вроде печально известных Устройств Гало). Даруют бессмертие ценой медленного чудовищного перерождения; строжайше запрещены."
  }),
  P(F_XENO, "Кристаллы Ю'Ват и трофеи Рак'Голов", {
    ct: "xenoArtefacts", lc: 1, r: 4, img: IMG_XENO, xenos: true, contraband: true, buyers: ["kasballica", "explorators"],
    origin: "Экспансия Коронус · Звёзды Язычников",
    desc: "Фосфоресцирующие варп-кристаллы вымерших Ю'Ват и радиоактивное оружие свирепых Рак'Голов — визитная карточка Холодной Торговли Коронуса."
  }),
  P(F_XENO, "Ксено-шелка, украшения и диковины шпилей", {
    ct: "luxury", lc: 1, r: 2, img: IMG_CRATE, xenos: true, contraband: true, perishable: true, buyers: ["kasballica", "fellowship"],
    origin: "Порт Странствий / Футфол",
    desc: "Переливающиеся ткани чужих миров, резная кость, поющие статуэтки и экзотические духи для закрытых салонов имперской знати."
  }),

  // ══════════════════ 7. ЕРЕТИЧЕСКИЕ ТРОФЕИ И КОНТРАБАНДА ═════════════════
  P(F_HERETIC, "Запретные гримуары и нечестивые тома", {
    ct: "hereticTrophies", lc: 1, r: 3, img: IMG_HERETIC, contraband: true, heretical: true, buyers: ["chaosMarket", "drusians"],
    origin: "Сожжённая библиотека / Тайный культ",
    desc: "Трактаты о демонологии, ритуалах Имматериума и истинных именах. Еретики скупают их на вес золота; Друзиане и Инквизиция щедро платят за передачу на очистительный костёр."
  }),
  P(F_HERETIC, "Осквернённые идолы и алтари Губительных Сил", {
    ct: "hereticTrophies", lc: 2, r: 3, img: IMG_HERETIC, heretical: true, buyers: ["chaosMarket", "drusians"],
    origin: "Захваченный культистский корабль",
    desc: "Медные черепа, костяные звёзды Хаоса и пропитанные кровью реликвии. Излучают тонкую скверну — лоялистам лучше держать их в освящённом стазис-отсеке."
  }),
  P(F_HERETIC, "Варп-артефакты и проклятые клинки", {
    ct: "hereticTrophies", lc: 1, r: 4, img: IMG_HERETIC, heretical: true, volatile: true, buyers: ["chaosMarket", "drusians"],
    origin: "Око Ужаса / Скиталец",
    desc: "Шепчущие мечи, амулеты нечестивых пактов и сгустки кристаллизованной энергии Варпа. Опасны для рассудка команды при длительном хранении."
  }),
  P(F_HERETIC, "Трофейные знамёна и доспехи Еретиков", {
    ct: "hereticTrophies", lc: 2, r: 2, img: IMG_HERETIC, heretical: true, buyers: ["drusians", "navy"],
    origin: "Поле боя против сил Хаоса",
    desc: "Сорванные штандарты предателей, рогатые шлемы и символы сломленных культов — доказательства побед для Друзиан, Флота и инквизиторских трибуналов."
  }),
  P(F_HERETIC, "Еретех-когитаторы и алгоритмы Тёмного Механикума", {
    ct: "hereticTrophies", lc: 1, r: 4, img: IMG_HERETIC, contraband: true, heretical: true, buyers: ["chaosMarket", "explorators"],
    origin: "Адская Кузня / Пиратский ковчег",
    desc: "Осквернённые логис-ядра, самообучающиеся скрипто-духи и запретные схемы модификации машин. Богохульство в глазах Марса, но лакомая добыча для радикалов и еретехов."
  }),
  P(F_HERETIC, "Нелегальный обскура, синька и флект-осколки", {
    ct: "contraband", lc: 1, r: 2, img: IMG_CRATE, contraband: true, heretical: true, buyers: ["fellowship", "kasballica", "chaosMarket"],
    origin: "Нижние уровни улья / Варп-осколки",
    desc: "Ящики наркотической обскуры и зеркальных флектов (осколков стекла из осквернённых витражей, вызывающих видения Варпа). Огромная прибыль, но смертный приговор при обыске Арбитрес."
  }),
  P(F_HERETIC, "Контрабандная мануфактура и поддельные хартии", {
    ct: "contraband", lc: 2, r: 1, img: IMG_CRATE, contraband: true, buyers: ["fellowship", "kasballica"],
    origin: "Вольный порт / Теневые верфи",
    desc: "Неучтённые партии имперского снаряжения без клейм десятины, фальшивые коносаменты и подкупленные печати гильдий."
  }),
  P(F_HERETIC, "Склянки демонического ихора и эссенц-капсулы", {
    ct: "hereticTrophies", lc: 1, r: 5, img: IMG_HERETIC, heretical: true, volatile: true, buyers: ["chaosMarket"],
    origin: "Демонический мир / Алхимический алтарь",
    desc: "Рунные сосуды с эссенцией нерождённых, используемой Варп-кузнецами и чародеями для ковки демонического оружия и ритуалов."
  }),

  // ══════════════════ 8. ЖИВОЙ ГРУЗ И ЭКЗОТИЧЕСКАЯ ФАУНА ══════════════════
  P(F_LIVING, "Переселенцы и колонисты Экспансии", {
    ct: "livingCargo", lc: 2, r: -1, img: IMG_LIVING, perishable: true, buyers: ["drusians", "navy"],
    origin: "Перенаселённый мир-улей",
    desc: "Сотни семей мастеровых, фермеров и техников, завербованных для основания новых поселений, рудников и аванпостов (ресурс «Люди»). Требуют жилых отсеков и запасов."
  }),
  P(F_LIVING, "Партия лоботомированных сервиторов", {
    ct: "livingCargo", lc: 2, r: 0, img: IMG_TECH, buyers: ["explorators", "navy"],
    origin: "Фабрика сервиторов Механикус",
    desc: "Погрузочные, ремонтные и орудийные сервиторы в стазис-стойках. Не требуют морали, но нуждаются в питательной пасте и техножреческом обслуживании."
  }),
  P(F_LIVING, "Штрафники, должники и каторжники-шахтёры", {
    ct: "livingCargo", lc: 2, r: -2, img: IMG_LIVING, perishable: true, buyers: ["navy", "fellowship"],
    origin: "Тюремный мир / Суд Арбитрес",
    desc: "Заключённые под охраной — дешёвая рабочая сила для рудников, пополнения нижних палуб или штрафных легионов."
  }),
  P(F_LIVING, "Кандальные рабы и гладиаторы ям", {
    ct: "livingCargo", lc: 2, r: 0, img: IMG_LIVING, contraband: true, perishable: true, buyers: ["fellowship", "chaosMarket"],
    origin: "Пиратский рейд / Невольничий рынок",
    desc: "Пленные бойцы и работники для подпольных арен, пиратских баз и варбанд Хаоса. Незаконная торговля в большинстве цивилизованных имперских миров."
  }),
  P(F_LIVING, "Стазис-клетки с экзотической ксено-фауной", {
    ct: "xenoFauna", lc: 2, r: 2, img: IMG_LIVING, xenos: true, perishable: true, volatile: true, buyers: ["kasballica", "fellowship"],
    origin: "Мир смерти / Охотничий сафари-рейд",
    desc: "Живые амбулы, карнодоны, саблезубые хищники или редкие рептилии для зверинцев знати и гладиаторских арен. Отказ стазиса превращает трюм в бойню."
  }),
  P(F_LIVING, "Стадо мясных гроксов и агро-скота", {
    ct: "xenoFauna", lc: 3, r: -1, img: IMG_LIVING, perishable: true, buyers: ["navy", "drusians"],
    origin: "Агромир / Пастбищная колония",
    desc: "Лоботомированные (для спокойствия) рептилии-гроксы — главный источник свежего мяса и прочной кожи в Галактике. Запах в трюме держится месяцами."
  }),
  P(F_LIVING, "Крио-колбы ксено-флоры, спор и био-образцов", {
    ct: "xenoFauna", lc: 1, r: 2, img: IMG_XENO, perishable: true, volatile: true, buyers: ["explorators", "kasballica"],
    origin: "Неизведанная планета / Био-экспедиция",
    desc: "Редкие хищные растения, мутагенные споры, железы ядовитых тварей и образцы ДНК для генеторов Механикус и подпольных алхимиков."
  }),
  P(F_LIVING, "Высокопоставленные пленники в стазис-капсулах", {
    ct: "livingCargo", lc: 1, r: 3, img: IMG_LIVING, contraband: true, perishable: true, buyers: ["kasballica", "chaosMarket", "fellowship"],
    origin: "Абордаж / Тайное похищение",
    desc: "Захваченные навигаторы, техножрецы, ксено-офицеры или знатные заложники в переносных стазис-гробах — предмет политического торга, выкупа или обмена."
  })
];

/** Подобрать случайные готовые партии груза по источнику контракта / трофея. */
export function rollRandomCargoLots(sourceKey = "rogueTrader", count = 2, rng = Math.random) {
  const src = CARGO_CONTRACT_SOURCES.find(s => s.key === sourceKey) || CARGO_CONTRACT_SOURCES[0];
  const typeSet = new Set(src.types);
  const pool = SHIP_CARGO_PRESETS.filter(p => typeSet.has(p.system.cargoType));
  const usePool = pool.length ? pool : SHIP_CARGO_PRESETS;
  const n = Math.max(1, Math.min(5, Number(count) || 2));
  const avail = [...usePool];
  const picked = [];
  const qualRoll = () => {
    const x = rng();
    if (x < 0.15) return "poor";
    if (x < 0.72) return "common";
    if (x < 0.94) return "good";
    return "best";
  };
  for (let i = 0; i < n && avail.length; i++) {
    const idx = Math.floor(rng() * avail.length);
    const [preset] = avail.splice(idx, 1);
    const qty = preset.system.rarity >= 4 ? 1 : (1 + Math.floor(rng() * 3));
    const quality = qualRoll();
    picked.push({
      preset,
      source: src,
      qty,
      quality,
      origin: preset.system.origin || src.origin
    });
  }
  return picked;
}
