// ════════════════════════════════════════════════════════════════════════
//  ПЕРСОНАЖИ СТАНЦИИ «СУМЕРЕЧНЫЙ КРЮК» — СОВЕТ ТРЁХ КЛЕЙМ (12 NPC)
//  Три правящих синдиката (Клейма) станции отступников:
//    1. Охотники Пустоты — ксенотех, контрабанда, ксенотрофеи
//    2. Пепельный Завет  — культ Хаоса с советником из XVII Легиона (Несущие Слово)
//    3. Железная Сеча    — варвары-разорители, бойцовская Яма и абордажи
// ════════════════════════════════════════════════════════════════════════

import { buildBestiaryItems } from "../bestiary-engine.mjs";

const NS = "warhammer-dbc";
const STATION_FOLDER = "Станция «Сумеречный Крюк»";
const ART_BASE = "systems/warhammer-dbc/assets/sector/npcs/twilight-hook";
const portrait = (k) => `${ART_BASE}/portraits/${k}.webp`;
const tokenImg = (k) => `${ART_BASE}/tokens/${k}.webp`;

export const BRAND_FOLDERS = [
  { key: "xeno",    name: "1. Охотники Пустоты (Ксенотех)", color: "#27423c" },
  { key: "cult",    name: "2. Пепельный Завет (Культ)",     color: "#4d1c20" },
  { key: "raiders", name: "3. Железная Сеча (Разорители)",  color: "#463529" }
];

const CH = (m) => {
  const o = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const base = m[k] ?? 25;
    o[k] = { base, advance: 0, supernatural: 0, improvement: "none",
             total: base, bonus: Math.floor(base / 10), cost: 0 };
  }
  return o;
};

const SK = (m) => {
  const o = {};
  for (const [k, rank] of Object.entries(m)) o[k] = { rank, cost: 0, total: 0 };
  return o;
};

const FX0 = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };
const TRAIT = (name, benefit, effects = {}, rating = 0, hasRating = false, source = "особенность") => ({
  inline: {
    name, type: "trait", img: "icons/svg/item-bag.svg",
    system: {
      description: "", benefit, source,
      hasRating, rating, hasRating2: false, rating2: 0,
      effects: { ...FX0, ...effects }
    }
  }
});

const FEAR = (n, note = "") => ({
  inline: {
    name: `Fear (${n}) / Страх (${n})`, type: "trait", img: "icons/svg/terror.svg",
    system: {
      description: note, benefit: `Вызывает Страх (${n}) — цели проходят тест Воли.`,
      source: "", hasRating: true, rating: n, hasRating2: false, rating2: 0,
      effects: { ...FX0, fearRating: n }
    }
  }
});

const DTAL = (name, benefit, tier = 2) => ({
  inline: {
    name, type: "talent", img: "icons/svg/aura.svg",
    system: { description: "", benefit, tier, aptitude1: "", aptitude2: "" }
  }
});

const IMPLANT_INLINE = (name, slot, benefit, quality = "good") => ({
  inline: {
    name, type: "implant", img: "icons/svg/eye.svg",
    flags: { [NS]: { installed: true } },
    system: { description: benefit, benefit, slot, quality, equipped: true }
  }
});

const ASTARTES_TRAITS = [
  TRAIT("Nimble / Проворный", "Атакующим по нему −Ag.b к попаданию.", {}, 10, true, "раса"),
  TRAIT("Size (1) / Размер (1)", "Размер +1 к SPD.", { sizeMod: 1 }, 1, true, "раса"),
  TRAIT("Unnatural Strength (4) / Сверхъестественная Сила (4)", "+4 к Бонусу Силы.",
        { charBonusStat: "s", charBonusValue: 4 }, 4, true, "раса"),
  TRAIT("Unnatural Toughness (4) / Сверхъестественная Стойкость (4)", "+4 к Бонусу Стойкости.",
        { charBonusStat: "t", charBonusValue: 4 }, 4, true, "раса"),
  TRAIT("Gene-Seed / Геносемя", "Открывает преимущества имплантов Геносемени XVII Легиона.", {}, 0, false, "раса")
];

const OGRYN_TRAITS = [
  TRAIT("Size (1) / Размер (1)", "Размер +1: ±10 к попаданию по нему за уровень, сдвиг SPD.", { sizeMod: 1 }, 1, true, "раса"),
  TRAIT("Unnatural Strength (6) / Сверхъестественная Сила (6)", "+6 к Бонусу Силы.",
        { charBonusStat: "s", charBonusValue: 6 }, 6, true, "раса"),
  TRAIT("Unnatural Toughness (6) / Сверхъестественная Стойкость (6)", "+6 к Бонусу Стойкости.",
        { charBonusStat: "t", charBonusValue: 6 }, 6, true, "раса"),
  TRAIT("Brute Physiology / Физиология Громилы",
        "Регенерация (1 Рана/мин при лёгких, 1/10 мин при тяжёлых); не умирает от кровотечения; в конце хода сам снимает Оглушение.",
        {}, 0, false, "раса"),
  TRAIT("BONE-Head / Костеголов",
        "Говорит простыми фразами; любой тест Интеллекта — полное действие и не более 1 успеха.",
        {}, 0, false, "раса")
];

const gun   = (q, extra = {}) => ({ pack: "weapons", q, equipped: true, ...extra });
const melee = (q, extra = {}) => ({ pack: "weapons", q, equipped: true, ...extra });
const armr  = (q, extra = {}) => ({ pack: "armor", q, equipped: true, ...extra });
const tal   = (q) => ({ pack: "talents", q });
const imp   = (q) => ({ pack: "implants", q });
const tec   = (q) => ({ pack: "tech-powers", q });
const psy   = (q) => ({ pack: "psychic-powers", q });

/** 12 готовых профилей персонажей трёх правящих банд станции «Сумеречный Крюк». */
export const TWILIGHT_HOOK_NPCS = [
  // ════════════════════════════════════════════════════════════════════════
  //  КЛЕЙМО I — «ОХОТНИКИ ПУСТОТЫ» (Ксенотех, контрабанда, ксенотрофеи)
  // ════════════════════════════════════════════════════════════════════════
  {
    key: "vex",
    brand: "xeno",
    name: "Векс «Чужой Глаз»",
    role: "Член Совета Трёх Клейм · Барон «Охотников Пустоты»",
    threat: 4,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic",
      archetype: "Барон-контрабандист · Совет Трёх Клейм",
      characteristics: CH({ ws: 44, bs: 50, s: 36, t: 40, ag: 46, int: 46, per: 50, wp: 42, fel: 52, inf: 48 }),
      wounds: { value: 16, max: 16, critical: 0, firstAidUsed: false },
      fate:   { value: 2, max: 2 },
      corruption: { value: 25, threshold: 0 }, insanity: { value: 15, threshold: 0 },
      skills: SK({ commerce: "veteran", deceive: "expert", awareness: "expert", scrutiny: "expert",
                   charm: "trained", dodge: "trained", inquiry: "trained", techUse: "knows", parry: "knows" }),
      notes: "<p><b>Клеймо I — «Охотники Пустоты» (Член Совета Трёх Клейм).</b> Хладнокровный барон-контрабандист и главный оценщик чёрного рынка «Ржавая Арка». Левая глазница заменена трофейной ксено-линзой неясного происхождения, а на плече на цепи висит костяной наплечник павшего кабалита.</p>"
           + "<p><b>Мотивы и крючки:</b> торгует запретным ксенотехом, звёздными лоциями и редкими реагентами. Держит под рукой каналы связи с ковенами Друкхари из Багрового Кокона и скупщиками Тау у Шрама Сомниум. Ненавидит фанатизм «Пепельного Завета» и осторожно держит «Первый Полумрак» на расстоянии деловой вежливости.</p>"
    },
    kit: [
      gun(["Splinter Pistol", "Осколочный Пистолет"]),
      melee(["Power Sword", "Силовой меч", "Sword", "Меч"], { equipped: false }),
      armr(["Void Carapace", "Пустотный Панцирь", "Carapace", "Панцир"]),
      IMPLANT_INLINE("Ксено-линза «Чужой Глаз»", "eyes", "Трофейная ксено-оптика: +10 к Восприятию и Бдительности, игнорирует штрафы темноты и дыма."),
      tal(["Quick Draw", "Быстрое обнажение", "Молниеносное обнажение"]),
      tal(["Marksman", "Меткий стрелок"]),
      tal(["Air of Authority", "Iron Discipline", "Железная Дисциплина"]),
      tal(["Jaded", "Пресыщенный"])
    ]
  },
  {
    key: "vorn",
    brand: "xeno",
    name: "Архитектон Ворн-9",
    role: "Ксено-еретех · Владыка доков «Чрево Левиафана»",
    threat: 4,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic",
      isTechpriest: true,
      cognition: { value: 10, max: 10, regen: 2 },
      energy:    { value: 8, max: 8 },
      archetype: "Ксено-еретех · Мастер доков",
      characteristics: CH({ ws: 38, bs: 44, s: 40, t: 46, ag: 30, int: 54, per: 46, wp: 46, fel: 28, inf: 42 }),
      wounds: { value: 18, max: 18, critical: 0, firstAidUsed: false },
      fate:   { value: 2, max: 2 },
      corruption: { value: 38, threshold: 0 }, insanity: { value: 28, threshold: 0 },
      skills: SK({ techUse: "veteran", logic: "expert", medicae: "trained", awareness: "trained",
                   scrutiny: "trained", security: "trained", commerce: "knows", parry: "knows" }),
      notes: "<p><b>Клеймо I — «Охотники Пустоты».</b> Изгнанный с Феррум-Ноктис магос-еретех, который держит сухие стапели, реакторы и жизнеобеспечение «Сумеречного Крюка». Вживил себе гибридные змеевидные мехадендриты из чужого металла и вооружён переделанным импульсным карабином.</p>"
           + "<p><b>Мотивы и крючки:</b> единственный, кто умеет чинить боевые корабли с минимальным расходом пластали и перебивать имперские транспондеры. Заправляет тайным причалом «Тёмный Шлюз». Одержим образцами археотеха и ксенотеха (готов щедро торговаться с техно-мастерами и за сведения о Пасти Безмолвия).</p>"
    },
    kit: [
      gun(["Pulse Carbine", "Импульсный Карабин"]),
      melee(["Omnissiah Axe", "Топор Омнисс", "Power Axe", "Силовой топор"], { equipped: false }),
      armr(["Вулканизированный плащ", "Vulcanised Cloak"], { stacks: true }),
      armr(["Enforcer Carapace", "Панцирь Силовиков", "Carapace", "Панцир"], { stacks: true }),
      imp(["Servo-Arm", "Серво-Рука"]),
      imp(["Mechadendrite", "Мехадендрит"]),
      imp(["Mind Impulse", "МИУ", "MIU"]),
      imp(["Respirator", "Респиратор"]),
      imp(["Potentia", "Потенциа"]),
      tal(["Mechadendrite Use", "Использование Мехадендритов", "Мехадендрит"]),
      tal(["Weapon-Tech", "Оружейная Технология", "Оружейный Техник"]),
      tal(["Technical Knock", "Технический Удар"]),
      tec(["Luminen Shock", "Люминен Шок"]),
      tec(["Luminen Smite", "Люминен Сокрушение"]),
      FEAR(1, "Искажённый ксено-аугметикой силуэт и скрежет чужих мехадендритов тревожат смертных.")
    ]
  },
  {
    key: "sira",
    brand: "xeno",
    name: "Сира «Стеклянная Игла»",
    role: "Охотница за ксенотрофеями и проводница · Клеймо I",
    threat: 3,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "female", race: "human", alignment: "heretic",
      archetype: "Ксено-охотница · Разведчица",
      characteristics: CH({ ws: 42, bs: 52, s: 34, t: 36, ag: 50, int: 38, per: 50, wp: 40, fel: 32, inf: 30 }),
      wounds: { value: 14, max: 14, critical: 0, firstAidUsed: false },
      fate:   { value: 1, max: 1 },
      corruption: { value: 15, threshold: 0 }, insanity: { value: 18, threshold: 0 },
      skills: SK({ stealth: "veteran", awareness: "expert", dodge: "expert", acrobatics: "trained",
                   survival: "trained", scrutiny: "trained", parry: "knows" }),
      notes: "<p><b>Клеймо I — «Охотники Пустоты».</b> Лучший следопыт и добытчица ксенотрофеев барона Векса. Пережила два рейда в Полосу Пропавших; носит пересобранные пластины друкхарской брони, ожерелье из костяных осколков и трофейную осколочную винтовку.</p>"
           + "<p><b>Роль в бою и игре:</b> смертоносный снайпер-засадчик и проводник по заброшенным остовам, дрейфующим ксено-кораблям и скрытым проходам «Ржавой Арки». Знает тайные тропы мимо дозоров в Пороге Скорби.</p>"
    },
    kit: [
      gun(["Splinter Rifle", "Осколочная Винтовка"]),
      melee(["Knife", "Нож"], { equipped: false }),
      armr(["Scout Carapace", "Панцирь Скаутов", "Carapace", "Панцир"]),
      tal(["Marksman", "Меткий стрелок"]),
      tal(["Deadeye Shot", "Меткий выстрел"]),
      tal(["Quick Draw", "Быстрое обнажение"]),
      DTAL("Охотница за Трофеями", "+10 к тестам Бдительности и Выживания при выслеживании ксеносов и осмотре чужих остовов.", 2)
    ]
  },
  {
    key: "stalker",
    brand: "xeno",
    name: "Ксено-сталкер «Охотников Пустоты»",
    role: "Рядовой стрелок и дозорный рынка · Клеймо I",
    threat: 2,
    actorLink: false,
    disposition: -1,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic",
      archetype: "Рядовой боец · Клеймо I",
      characteristics: CH({ ws: 34, bs: 40, s: 33, t: 35, ag: 40, int: 32, per: 40, wp: 32, fel: 26, inf: 20 }),
      wounds: { value: 11, max: 11, critical: 0, firstAidUsed: false },
      fate:   { value: 0, max: 0 },
      corruption: { value: 10, threshold: 0 }, insanity: { value: 10, threshold: 0 },
      skills: SK({ stealth: "trained", awareness: "trained", dodge: "knows", techUse: "knows", survival: "knows" }),
      notes: "<p><b>Клеймо I — «Охотники Пустоты» (рядовой боец).</b> Охранник караванов «Ржавой Арки» и мародёр мёртвых кораблей. Носит латаную броню со срезанными ксено-щитками, трофейную маску-визор, карабин и тяжёлый разделочный нож.</p>"
    },
    kit: [
      gun(["Autogun", "Автоган"]),
      melee(["Knife", "Нож"], { equipped: false }),
      armr(["Reinforced Flak", "Укрепленный Флак", "Full Flak Armour", "Полная Флак Броня", "Flak", "Флак"]),
      tal(["Rapid Reload", "Быстрая Перезарядка"])
    ]
  },

  // ════════════════════════════════════════════════════════════════════════
  //  КЛЕЙМО II — «ПЕПЕЛЬНЫЙ ЗАВЕТ» (Религиозные фанатики + Несущий Слово)
  // ════════════════════════════════════════════════════════════════════════
  {
    key: "marta",
    brand: "cult",
    name: "Проповедница Марта Пепельная",
    role: "Член Совета Трёх Клейм · Верховная Демагог «Пепельного Завета»",
    threat: 4,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "female", race: "human", alignment: "heretic", patronGod: "undivided",
      archetype: "Демагог Хаоса · Совет Трёх Клейм",
      characteristics: CH({ ws: 42, bs: 38, s: 36, t: 42, ag: 36, int: 44, per: 42, wp: 54, fel: 56, inf: 50 }),
      wounds: { value: 16, max: 16, critical: 0, firstAidUsed: false },
      fate:   { value: 2, max: 2 },
      corruption: { value: 55, threshold: 0 }, insanity: { value: 35, threshold: 0 },
      skills: SK({ charm: "veteran", command: "veteran", intimidate: "expert", deceive: "expert",
                   scrutiny: "trained", parry: "trained", awareness: "knows" }),
      notes: "<p><b>Клеймо II — «Пепельный Завет» (Член Совета Трёх Клейм).</b> Харизматичная и беспощадная проповедница нижних палуб, сплотившая тысячи пустотников, дезертиров и каторжников в единую паству Изначальной Истины. Прибивает пергаменты литаний гвоздями прямо к железным наплечникам и носит дымящуюся жаровню-крозиус.</p>"
           + "<p><b>Мотивы и крючки:</b> в открытом Совете говорит от имени «Пепельного Завета», скрывая, что за её спиной стоит советник из XVII Легиона — Тёмный Проповедник Кор-Малек. Держит под контролем рабочие бригады и тайные молельни, способна поднять мятеж на станции одним словом.</p>"
    },
    kit: [
      melee(["Power Maul", "Силовая дубин", "Shock Maul", "Шоковая палица", "Crozius Arcanum", "Крозиус"]),
      gun(["Bolt Pistol", "Болт Пистолет", "Autopistol", "Автопистолет"], { equipped: false }),
      armr(["Carapace", "Панцир"]),
      tal(["Air of Authority", "Iron Discipline", "Железная Дисциплина"]),
      tal(["Fearless", "Бесстрашный"]),
      tal(["Hatred", "Ненависть"]),
      tal(["Nerves of Steel", "Стальные Нервы"]),
      DTAL("Пепельная Проповедь", "За Полудействие (тест Обаяния/Командования) дарует фанатикам Завета в 15 м +10 к Воле и иммунитет к Подавлению до следующего хода.", 3)
    ]
  },
  {
    key: "kormalek",
    brand: "cult",
    name: "Тёмный Проповедник Кор-Малек",
    role: "Советник из XVII Легиона Несущих Слово · Теневой наставник Завета",
    threat: 5,
    actorLink: true,
    disposition: 0,
    tokenDim: 1.5,
    system: {
      bodyType: "male", race: "astartes", alignment: "heretic", patronGod: "undivided",
      geneSeed: { origin: "", legion: "XVII", chapter: "" },
      archetype: "Тёмный Апостол · Несущие Слово (XVII)",
      characteristics: CH({ ws: 56, bs: 50, s: 46, t: 46, ag: 45, int: 48, per: 46, wp: 58, fel: 54, inf: 55 }),
      wounds: { value: 32, max: 32, critical: 0, firstAidUsed: false },
      fate:   { value: 3, max: 3 },
      deadMight: { value: 0, max: 0 },
      corruption: { value: 80, threshold: 0 }, insanity: { value: 40, threshold: 0 },
      skills: SK({ command: "veteran", intimidate: "expert", deceive: "expert", charm: "expert",
                   parry: "veteran", dodge: "trained", awareness: "trained", scrutiny: "trained", athletics: "trained" }),
      notes: "<p><b>Клеймо II — «Пепельный Завет» · Советник из XVII Легиона «Несущие Слово» (Астартес).</b> Древний воин-священник, чья испещрённая колхидскими письменами багровая броня хранит шрамы Долгой Войны. Не заседает в Совете Трёх Клейм открыто — направляет Марту Пепельную из глубины катакомбных капищ.</p>"
           + "<p><b>«Изначальная Истина» (культура XVII Легиона):</b> раз за сцену может перебросить тест Знаний о Хаосе/Ереси/Демонах, Обаяния или Обмана. Относится к Повелителям Ночи с холодным презрением проповедника к циничным наёмникам, но готов на временный союз против Тёмных Ангелов и лоялистов.</p>"
    },
    kit: [
      ...ASTARTES_TRAITS,
      FEAR(2, "Отмеченный Тёмными Богами проповедник XVII Легиона, чей голос сотрясает волю смертных."),
      melee(["Accursed Crozius", "Проклятый Крозиус", "Crozius Arcanum", "Крозиус"]),
      gun(["Bolt Pistol", "Болт Пистолет"], { equipped: false }),
      armr(["Power Armour", "Силовая броня", "Mk"]),
      tal(["Nerves of Steel", "Стальные Нервы"]),
      tal(["Fearless", "Бесстрашный"]),
      tal(["Hatred", "Ненависть"]),
      tal(["Air of Authority", "Iron Discipline", "Железная Дисциплина"]),
      tal(["Blademaster", "Мастер Клинка"]),
      DTAL("Тёмная Литания Слова", "За Полудействие (тест Обаяния/Устрашения) вдохновляет союзников Хаоса в 15 м: +10 к атакам и иммунитет к Подавлению до следующего хода.", 3)
    ]
  },
  {
    key: "savl",
    brand: "cult",
    name: "Брат Савл «Клеймёный»",
    role: "Псайкер-еретик и исповедник · Клеймо II",
    threat: 3,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic", patronGod: "undivided",
      isPsyker: true,
      psyker: { class: "unbound", rating: 3, sustain: 0, currentRating: 3 },
      archetype: "Псайкер-исповедник · Клеймо II",
      characteristics: CH({ ws: 32, bs: 30, s: 30, t: 36, ag: 34, int: 46, per: 44, wp: 52, fel: 38, inf: 34 }),
      wounds: { value: 13, max: 13, critical: 0, firstAidUsed: false },
      fate:   { value: 1, max: 1 },
      corruption: { value: 60, threshold: 0 }, insanity: { value: 50, threshold: 0 },
      skills: SK({ psyniscience: "veteran", deceive: "trained", intimidate: "trained",
                   awareness: "trained", scrutiny: "trained", dodge: "knows" }),
      notes: "<p><b>Клеймо II — «Пепельный Завет».</b> Измождённый несвязанный псайкер в ржавом покаянном ошейнике с вкрученными в виски кустарными заклёпками пси-капюшона. Проводит обряды «испытания веры» и высматривает чужаков в варп-отблесках вокруг станции.</p>"
           + "<p><b>Роль в бою и игре:</b> поддержка культа с Пси-Рейтингом 3; чувствует приближение кораблей в варпе и присутствие других псайкеров или Навигаторов (опасен для тайн Рипсидии).</p>"
    },
    kit: [
      melee(["Force Staff", "Силовой посох", "Staff", "Посох", "Club"]),
      gun(["Autopistol", "Автопистолет", "Laspistol", "Лазпистолет"], { equipped: false }),
      armr(["Leather", "Роба", "Flak", "Флак"]),
      tal(["Psy Rating", "Пси-Рейтинг", "Псайкер"]),
      tal(["Nerves of Steel", "Стальные Нервы"]),
      psy(["Doombolt", "Молния", "Bolt", "Огонь", ""]),
      psy(["Mind", "Страх", "Шёпот", "Ужас", "Шок", ""])
    ]
  },
  {
    key: "zealot",
    brand: "cult",
    name: "Фанатик «Пепельного Завета»",
    role: "Рядовой культист-ополченец · Клеймо II",
    threat: 2,
    actorLink: false,
    disposition: -1,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic", patronGod: "undivided",
      archetype: "Рядовой фанатик · Клеймо II",
      characteristics: CH({ ws: 36, bs: 34, s: 34, t: 36, ag: 34, int: 26, per: 32, wp: 40, fel: 28, inf: 18 }),
      wounds: { value: 11, max: 11, critical: 0, firstAidUsed: false },
      fate:   { value: 0, max: 0 },
      corruption: { value: 35, threshold: 0 }, insanity: { value: 25, threshold: 0 },
      skills: SK({ intimidate: "knows", parry: "knows", awareness: "knows", athletics: "knows" }),
      notes: "<p><b>Клеймо II — «Пепельный Завет» (рядовой боец).</b> Вооружённый ополченец нижних палуб в багровом капюшоне и железной черепной маске-респираторе. Идёт в бой с литаниями на устах, не страшась потерь, пока рядом проповедники Завета.</p>"
    },
    kit: [
      gun(["Autogun", "Автоган"]),
      melee(["Chainsword", "Пиломеч", "Цепной меч"], { equipped: false }),
      armr(["Full Flak Armour", "Полная Флак Броня", "Flak", "Флак"]),
      tal(["Frenzy", "Ярость"]),
      tal(["Hatred", "Ненависть"])
    ]
  },

  // ════════════════════════════════════════════════════════════════════════
  //  КЛЕЙМО III — «ЖЕЛЕЗНАЯ СЕЧА» (Варвары-разорители, Яма и абордажи)
  // ════════════════════════════════════════════════════════════════════════
  {
    key: "torg",
    brand: "raiders",
    name: "Вождь Торг «Кровавый Борт»",
    role: "Член Совета Трёх Клейм · Атаман «Железной Сечи»",
    threat: 4,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic", patronGod: "khorne",
      archetype: "Вождь-разоритель · Совет Трёх Клейм",
      characteristics: CH({ ws: 54, bs: 40, s: 50, t: 48, ag: 40, int: 34, per: 40, wp: 46, fel: 44, inf: 48 }),
      wounds: { value: 20, max: 20, critical: 0, firstAidUsed: false },
      fate:   { value: 2, max: 2 },
      corruption: { value: 40, threshold: 0 }, insanity: { value: 20, threshold: 0 },
      skills: SK({ parry: "veteran", intimidate: "veteran", athletics: "expert",
                   command: "trained", dodge: "trained", awareness: "trained", survival: "knows" }),
      notes: "<p><b>Клеймо III — «Железная Сеча» (Член Совета Трёх Клейм).</b> Суровый атаман абордажных команд и хозяин бойцовской Ямы «Последний Варп-прыжок». Закован в пробитые корабельные бронелисты с наваренными шипами и носит огромный двуручный пилотопор.</p>"
           + "<p><b>Мотивы и крючки:</b> презирает торговлю Векса и молитвы Марты — уважает только силу, кровь и честную резню в абордаже. Держит в руках пушки станции и абордажные роты; с ним проще всего договориться о совместном налёте на конвои Марки Рэнос — или схлестнуться на арене Ямы.</p>"
    },
    kit: [
      melee(["Chainaxe", "Пилотопор", "Цепной топор", "Eviscerator"]),
      gun(["Heavy Bolt Pistol", "Тяжелый Болт Пистолет", "Bolt Pistol", "Болт Пистолет"], { equipped: false }),
      armr(["Void Carapace", "Пустотный Панцирь", "Carapace", "Панцир"]),
      tal(["Frenzy", "Ярость"]),
      tal(["Berserk Charge", "Натиск Берсерка"]),
      tal(["Battle Rage", "Боевой Гнев"]),
      tal(["Swift Attack", "Быстрая Атака"]),
      tal(["Nerves of Steel", "Стальные Нервы"])
    ]
  },
  {
    key: "irida",
    brand: "raiders",
    name: "Ирида «Железная Глотка»",
    role: "Чемпионка Ямы и бригадир абордажников · Клеймо III",
    threat: 3,
    actorLink: true,
    disposition: 0,
    tokenDim: 1,
    system: {
      bodyType: "female", race: "human", alignment: "heretic", patronGod: "khorne",
      archetype: "Чемпионка Ямы · Абордажница",
      characteristics: CH({ ws: 50, bs: 38, s: 44, t: 44, ag: 46, int: 34, per: 40, wp: 44, fel: 38, inf: 34 }),
      wounds: { value: 17, max: 17, critical: 0, firstAidUsed: false },
      fate:   { value: 1, max: 1 },
      corruption: { value: 30, threshold: 0 }, insanity: { value: 20, threshold: 0 },
      skills: SK({ parry: "expert", dodge: "expert", intimidate: "expert",
                   athletics: "trained", acrobatics: "trained", awareness: "trained" }),
      notes: "<p><b>Клеймо III — «Железная Сеча».</b> Правая рука Торга и непобеждённая чемпионка клетки «Последнего Варп-прыжка». После ранения в абордаже заменила нижнюю челюсть клепаной стальной скобой и носит на цепи жетоны убитых сержантов Имперского Флота.</p>"
           + "<p><b>Роль в бою и игре:</b> яростный дуэлянт ближнего боя; следит за порядком в Яме и собирает отряды налётчиков для вылазок. Готова выйти в клетку против любого дерзкого гостя станции.</p>"
    },
    kit: [
      melee(["Chainsword", "Пиломеч", "Цепной меч"]),
      gun(["Assault Shotgun", "Штурмовой Дробовик", "Combat Shotgun", "Дробовик"], { equipped: false }),
      armr(["Carapace", "Панцир"]),
      IMPLANT_INLINE("Стальная Челюсть", "head", "Клепаный стальной протез нижней челюсти: +10 к Устрашению и +10 к тестам Стойкости против Оглушения."),
      tal(["Frenzy", "Ярость"]),
      tal(["Swift Attack", "Быстрая Атака"]),
      tal(["Iron Jaw", "Железная Челюсть"]),
      tal(["Ambidextrous", "Амбидекстр"])
    ]
  },
  {
    key: "grokk",
    brand: "raiders",
    name: "Грокк «Пушечное Мясо»",
    role: "Огрин-таран «Железной Сечи» · Клеймо III",
    threat: 4,
    actorLink: true,
    disposition: 0,
    tokenDim: 1.5,
    system: {
      bodyType: "male", race: "ogryn", alignment: "heretic",
      archetype: "Огрин-налётчик · Штурмовой таран",
      characteristics: CH({ ws: 44, bs: 32, s: 56, t: 58, ag: 24, int: 14, per: 28, wp: 34, fel: 20, inf: 22 }),
      wounds: { value: 36, max: 36, critical: 0, firstAidUsed: false },
      fate:   { value: 1, max: 1 },
      corruption: { value: 25, threshold: 0 }, insanity: { value: 15, threshold: 0 },
      skills: SK({ athletics: "expert", intimidate: "trained", awareness: "knows" }),
      notes: "<p><b>Клеймо III — «Железная Сеча» (Огрин · Размер 1.5×1.5).</b> Исполинский абхуман-громила, которого Торг выкупил с разбитой тюремной баржи и приковал к его плечам листы корабельной брони. Идёт первым сквозь пробитые переборки с тяжёлой пушкой-потрошителем наперевес.</p>"
           + "<p><b>Роль в бою и игре:</b> живой таран и телохранитель Торга с огромным запасом Ран и Сверхъестественной Силой/Стойкостью (6). Предан тому, кто громче орёт, кормит мясом и пускает в драку первым.</p>"
    },
    kit: [
      ...OGRYN_TRAITS,
      gun(["Ripper Gun", "Пушка Потрошитель"]),
      melee(["Club", "Дубина"], { equipped: false }),
      armr(["Carapace", "Панцир", "Reinforced Flak", "Укрепленный Флак"]),
      tal(["Bulging Biceps", "Могучие Бицепсы"]),
      tal(["Hardy", "Живучий"]),
      tal(["Iron Jaw", "Железная Челюсть"]),
      tal(["Berserk Charge", "Натиск Берсерка"]),
      tal(["Frenzy", "Ярость"])
    ]
  },
  {
    key: "reaver",
    brand: "raiders",
    name: "Разоритель «Железной Сечи»",
    role: "Рядовой абордажник-варвар · Клеймо III",
    threat: 2,
    actorLink: false,
    disposition: -1,
    tokenDim: 1,
    system: {
      bodyType: "male", race: "human", alignment: "heretic",
      archetype: "Рядовой абордажник · Клеймо III",
      characteristics: CH({ ws: 40, bs: 34, s: 38, t: 38, ag: 36, int: 26, per: 32, wp: 34, fel: 24, inf: 18 }),
      wounds: { value: 12, max: 12, critical: 0, firstAidUsed: false },
      fate:   { value: 0, max: 0 },
      corruption: { value: 20, threshold: 0 }, insanity: { value: 12, threshold: 0 },
      skills: SK({ athletics: "trained", intimidate: "knows", parry: "knows", dodge: "knows" }),
      notes: "<p><b>Клеймо III — «Железная Сеча» (рядовой боец).</b> Закалённый пустотный мародёр в клёпаной абордажной каске и шипастом флаке. Врывается в отсеки с залпом помпового дробовика и добивает выживших ржавым пилотопором.</p>"
    },
    kit: [
      gun(["Pump-Action Shotgun", "Помповый Дробовик", "Shotgun", "Дробовик"]),
      melee(["Chainaxe", "Пилотопор", "Цепной топор"], { equipped: false }),
      armr(["Full Flak Armour", "Полная Флак Броня", "Flak", "Флак"]),
      tal(["Frenzy", "Ярость"]),
      tal(["Berserk Charge", "Натиск Берсерка"])
    ]
  }
];

async function ensureActorFolder(name, parent = null, color = "#3a2e1a") {
  const pid = parent?.id || null;
  const existing = game.folders.find(f => f.type === "Actor" && f.name === name && (f.folder?.id || null) === pid);
  if (existing) return existing;
  return await Folder.create({ name, type: "Actor", folder: pid, color });
}

/**
 * Идемпотентно создаёт или обновляет папку «Станция «Сумеречный Крюк»» (3 подпапки банд)
 * и всех 12 игровых персонажей Совета Трёх Клейм с полным снаряжением из компендиумов.
 */
export async function ensureTwilightHookNPCs() {
  if (!game.user?.isGM) return [];
  const root = await ensureActorFolder(STATION_FOLDER, null, "#3a2e1a");
  const subFolders = {};
  for (const bf of BRAND_FOLDERS) {
    subFolders[bf.key] = await ensureActorFolder(bf.name, root, bf.color);
  }

  const results = [];
  const missingReport = [];

  for (const spec of TWILIGHT_HOOK_NPCS) {
    const folderId = subFolders[spec.brand]?.id || root?.id || null;
    const pImg = portrait(spec.key);
    const tImg = tokenImg(spec.key);
    const dim = spec.tokenDim || 1;

    const existing = game.actors.find(a =>
      a.type === "character" && (
        a.getFlag?.(NS, "twilightHookNpcId") === spec.key || a.name === spec.name
      )
    );

    if (existing) {
      await existing.update({
        name: spec.name,
        img: pImg,
        folder: folderId,
        "system.archetype": spec.system.archetype,
        "system.notes": spec.system.notes,
        "prototypeToken.name": spec.name,
        "prototypeToken.actorLink": spec.actorLink,
        "prototypeToken.disposition": spec.disposition,
        "prototypeToken.width": dim,
        "prototypeToken.height": dim,
        "prototypeToken.texture.src": tImg,
        [`flags.${NS}.twilightHookNpcId`]: spec.key,
        [`flags.${NS}.twilightHookBrand`]: spec.brand
      });
      // Если предметы были пусты — досыпаем набор из компендиума
      if (!existing.items.size) {
        const { items, missing } = await buildBestiaryItems(spec);
        for (const it of items) {
          if (it.type === "implant") {
            it.flags ||= {};
            it.flags[NS] = { ...(it.flags[NS] || {}), installed: true };
          }
        }
        if (items.length) await existing.createEmbeddedDocuments("Item", items);
        if (missing.length) missingReport.push({ npc: spec.name, missing });
      }
      results.push(existing);
      continue;
    }

    const { items, missing } = await buildBestiaryItems(spec);
    for (const it of items) {
      if (it.type === "implant") {
        it.flags ||= {};
        it.flags[NS] = { ...(it.flags[NS] || {}), installed: true };
      }
    }
    if (missing.length) missingReport.push({ npc: spec.name, missing });

    const created = await Actor.create({
      name: spec.name,
      type: "character",
      img: pImg,
      folder: folderId,
      system: foundry.utils.deepClone(spec.system),
      items,
      prototypeToken: {
        name: spec.name,
        actorLink: spec.actorLink,
        disposition: spec.disposition,
        displayName: 30,
        width: dim,
        height: dim,
        texture: { src: tImg }
      },
      flags: {
        [NS]: {
          setupDone: true,
          twilightHookNpcId: spec.key,
          twilightHookBrand: spec.brand,
          twilightHookRole: spec.role
        }
      }
    });
    if (created) results.push(created);
  }

  if (missingReport.length) {
    console.warn(`[${NS}] Twilight Hook NPCs — не найдены в компендиумах:`, missingReport);
  }
  return results;
}
