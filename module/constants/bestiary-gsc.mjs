// module/constants/bestiary-gsc.mjs
// Фракция «Культ Генокрадов» для Кузницы Бестиария:
//  • 17 профилей от Угрозы I до VI в 3 подфракциях:
//    «Неофиты и Подполье», «Аколиты, Метаморфы и Аберранты», «Лидеры и Агенты Культа».
//  • 4 Кредо Культа (Культ Четырёхрукого Императора, Улей-Спираль, Ржавый Коготь,
//    Кровавый Зуб) как переключаемые варианты шаблона.
//  • Используются реальные психосилы «Разум Выводка» (toadBroodMind) из компендиумов!

import { createBestiaryBuilders } from "./bestiary-builders.mjs";

const {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, unnat, nat, fear, sizeTr
} = createBestiaryBuilders({
  traitSource: "Культ Генокрадов",
  abilitySpec: "Культ Генокрадов",
  defaultWeaponSpecial: "Вооружение Культа Генокрадов.",
  defaultArmorType: "flak",
  defaultArmorAvail: 3,
  defaultArmorSpecial: "Защитный костюм Культа.",
  natBenefit: n => `Хитиновая кожа/панцирь ${n} AP на всех локациях.`
});

const CULT_AMBUSH = tr("Cult Ambush / Засада Культа", "+20 к Скрытности перед боем и +2 к Инициативе в первом раунде.");
const BROOD_TELE = tr("Brood Telepathy / Телепатия Выводка", "Беззвучная телепатическая связь с Выводком в 100 м и иммунитет к Страху рядом с Патриархом/Магусом.");
const UNQUESTIONING = tr("Unquestioning Loyalty / Беспрекословная Верность", "Находясь в 2 м от лидера Культа, может Реакцией принять успешное попадание на себя.");
const KISS = tr("Genestealer's Kiss / Поцелуй Генокрада", "При захвате или укусе может ввести генетическую заразу (тест T −20).");
const DARK_SIGHT = tr("Dark Sight / Ночное Зрение", "Видит в темноте шахт и туннелей без штрафов.");

const HAZARD_SUIT = arm("Шахтёрский Скафандр Гибрида", 3, { bodyBonus: 1, properties: ["sealed"], special: "Усиленный промышленный комбинезон с респиратором (AP 3, тело 4)." });
const CULT_CARAPACE = arm("Панцирный Доспех Культа", 5, { armorType: "carapace", bodyBonus: 1, special: "Подпольная панцирная броня офицеров и агентов Выводка (AP 5, тело 6)." });

const CULT_CREEDS = [
  ["fourarmed", "Культ Четырёхрукого Императора", "Великие Культы", { ag: 3, int: 2 }, "Мастера засад, инфильтрации и восстаний в ульях."],
  ["twisted",   "Улей-Спираль (Twisted Helix)",   "Великие Культы", { s: 4, t: 3 },   "Медицинский картель: алхимические стимуляторы и чудовищные аберранты."],
  ["rusted",    "Ржавый Коготь (Rusted Claw)",    "Великие Культы", { bs: 3, per: 3 }, "Кочевники-подрывники: взрывчатка, засады в пустошах и бронебойные удары."],
  ["pauper",    "Кровавый Зуб (Bladed Cog)",      "Великие Культы", { ws: 3, wp: 3 }, "Фанатики-киборги миров-кузниц и яростные рукопашники."]
];

// [id, name, sub, threat, role, size, wounds, c, sk, pr, kit, tactics]
const GSC_DEFS = [
  // ── 1. Неофиты и Подполье ──
  ["broodbro", "Заражённый Брат-Рабочий", "Неофиты и Подполье", 1, "Толпа восставших", 0, 9,
    { ws: 28, bs: 26, s: 32, t: 30, ag: 28, int: 26, per: 28, wp: 34, fel: 24, inf: 5 },
    { stealth: "knows", athletics: "knows" }, 0,
    [CULT_AMBUSH, BROOD_TELE, UNQUESTIONING,
     gun("Стаб Револьвер"), wp("Промышленный Гаечный Ключ", { damage: "1d10+2", damageType: "impact", pen: 0, props: [{ key: "primitive", rating: 0 }] }),
     tal("Double Team"), tal("Street Fighting")],
    "Выглядит как обычный рабочий улья, пока не наступает День Вознесения: давит числом и прикрывает гибридов."],

  ["neophyte", "Неофит-Гибрид (4-е поколение)", "Неофиты и Подполье", 2, "Линейный боец", 0, 12,
    { ws: 34, bs: 36, s: 34, t: 34, ag: 34, int: 30, per: 34, wp: 38, fel: 26, inf: 10 },
    { awareness: "trained", stealth: "trained", dodge: "knows", security: "knows" }, 0,
    [CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT,
     gun("Автоган"), gun("Помповый Дробовик", { equipped: false }),
     gun("Фраг", { equipped: false }), gun("Боевой Нож", { equipped: false }),
     HAZARD_SUIT, tal("Rapid Reload")],
    "Почти неотличим от человека: проникает в гарнизоны, бьёт из засады залпами автоганов и бросает взрывпакеты."],

  ["neophyte_heavy", "Неофит с Шахтёрским Лазером / Сейсмопушкой", "Неофиты и Подполье", 3, "Тяжёлая огневая поддержка", 0, 14,
    { ws: 32, bs: 40, s: 38, t: 36, ag: 30, int: 32, per: 36, wp: 38, fel: 24, inf: 10 },
    { awareness: "trained", stealth: "knows", techUse: "knows" }, 0,
    [CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT,
     wp("Тяжёлый Шахтёрский Лазер", { class: "heavy", weaponType: "laser", range: 90, rof: [1, 0, 0], damage: "2d10+7", damageType: "energy", pen: 9, clip: 10, reload: "2", props: [{ key: "felling", rating: 2 }, { key: "wrecker", rating: 0 }], special: "Промышленный резак — прожигает силовую броню и БТР." }),
     wp("Сейсмопушка (Запасная)", { class: "heavy", weaponType: "exotic", range: 70, rof: [1, 3, 0], damage: "2d10+3", damageType: "impact", pen: 4, clip: 12, reload: "2", props: [{ key: "concussive", rating: 2 }, { key: "blast", rating: 3 }], equipped: false }),
     HAZARD_SUIT, tal("Bulging Biceps"), tal("Deadeye Shot")],
    "Открывает огонь из скрытой огневой точки, мгновенно уничтожая тяжёлую броню и транспорт противника."],

  ["neophyte_leader", "Вожак Неофитов", "Неофиты и Подполье", 3, "Командир ячейки", 0, 15,
    { ws: 40, bs: 40, s: 36, t: 36, ag: 36, int: 36, per: 38, wp: 44, fel: 40, inf: 20 },
    { awareness: "trained", command: "trained", stealth: "trained", deceive: "trained", dodge: "trained" }, 0,
    [CULT_AMBUSH, BROOD_TELE, DARK_SIGHT,
     gun("Болт Пистолет"),
     wp("Силовая Кирка Шахтёра", { weaponType: "power", damage: "1d10+6", damageType: "rending", pen: 6, props: [{ key: "powerField", rating: 0 }, { key: "tearing", rating: 0 }] }),
     HAZARD_SUIT, tal("Air of Authority"), tal("Quick Draw")],
    "Координирует ячейку неофитов по телепатии и скрытым каналам, задаёт момент засады."],

  // ── 2. Аколиты, Метаморфы и Аберранты ──
  ["acolyte", "Аколит-Гибрид (1–2 поколение)", "Аколиты, Метаморфы и Аберранты", 3, "Ударный боец-гибрид", 0, 16,
    { ws: 44, bs: 32, s: 40, t: 38, ag: 42, int: 24, per: 40, wp: 42, fel: 14, inf: 10 },
    { stealth: "trained", athletics: "trained", dodge: "trained", parry: "knows" }, 0,
    [CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT, nat(2),
     tr("Multiple Arms (3) / Многорукий (3)", "Три руки: стреляет из пистолета и рвёт когтями одновременно.", {}, 3),
     gun("Автопистолет"),
     wp("Когти Культа и Нож", { damage: "1d10+5", damageType: "rending", pen: 4, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }] }),
     HAZARD_SUIT, tal("Swift Attack"), tal("Two Weapon Wielder")],
    "Трёхрукий гибрид ранних поколений: выскакивает из люков и канализации и сметает охрану в ближнем бою."],

  ["acolyte_saw", "Аколит с Тяжёлой Горной Пилой", "Аколиты, Метаморфы и Аберранты", 4, "Бронебойный штурмовик", 0, 19,
    { ws: 48, bs: 26, s: 46, t: 42, ag: 40, int: 24, per: 40, wp: 44, fel: 12, inf: 10 },
    { stealth: "trained", athletics: "expert", intimidate: "trained" }, 0,
    [CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT, nat(2), unnat("s", 2, "Сила"),
     tr("Multiple Arms (3) / Многорукий (3)", "Дополнительная конечность стабилизирует тяжёлый инструмент.", {}, 3),
     wp("Тяжёлая Горная Пила (Heavy Rock Saw)", { weaponType: "chain", damage: "2d10+8", damageType: "rending", pen: 8, balance: -1, props: [{ key: "tearing", rating: 0 }, { key: "wrecker", rating: 0 }, { key: "felling", rating: 2 }], special: "Промышленная алмазная пила — распиливает силовую броню и дредноуты." }),
     HAZARD_SUIT, tal("Crushing Blow"), tal("Swift Attack"), tal("Frenzy")],
    "Скрывается за братьями-аколитами до контакта, затем распиливает самых бронированных врагов."],

  ["metamorph", "Гибрид-Метаморф", "Аколиты, Метаморфы и Аберранты", 4, "Мутант-штурмовик", 0, 20,
    { ws: 52, bs: 20, s: 46, t: 42, ag: 48, int: 20, per: 44, wp: 44, fel: 10, inf: 0 },
    { stealth: "trained", athletics: "expert", dodge: "expert", intimidate: "trained" }, 0,
    [unnat("ag", 2, "Ловкость"), unnat("s", 2, "Сила"), nat(3), fear(1),
     CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT,
     wp("Коготь-Метаморф и Биокнут", { damage: "1d10+7", damageType: "rending", pen: 5, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }, { key: "flexible", rating: 0 }] }),
     wp("Ручной Огнемёт Культа", { class: "pistol", weaponType: "flame", range: 15, rof: [1, 0, 0], damage: "1d10+4", damageType: "energy", pen: 2, props: [{ key: "spray", rating: 0 }, { key: "flame", rating: 0 }], equipped: false }),
     tal("Lightning Attack"), tal("Frenzy"), tal("Hard Target")],
    "Гибрид, чья ДНК уже перестроилась перед прибытием Флота-Улья: фанатично врывается в рукопашную."],

  ["aberrant", "Аберрант", "Аколиты, Метаморфы и Аберранты", 4, "Тяжёлый громила-таран", 1, 32,
    { ws: 46, bs: 10, s: 56, t: 54, ag: 28, int: 14, per: 30, wp: 42, fel: 8, inf: 0 },
    { athletics: "expert", intimidate: "expert" }, 0,
    [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), nat(4), sizeTr(1), fear(1),
     BROOD_TELE, DARK_SIGHT,
     tr("Bestial / Зверь", "Примитивный разум; иммунитет к Страху ниже 3."),
     ab("Толстокожий Мутант", "Уменьшает входящий урон после поглощения на 2 (мин. 1).", 3),
     wp("Силовая Кувалда Аберранта", { weaponType: "power", damage: "2d10+8", damageType: "impact", pen: 6, balance: -1, props: [{ key: "powerField", rating: 0 }, { key: "concussive", rating: 2 }, { key: "wrecker", rating: 0 }] }),
     tal("Crushing Blow"), tal("Frenzy"), tal("True Grit")],
    "Огромный тупой мутант из чанов Культа: ломает ворота, баррикады и тяжёлую пехоту силовой кувалдой."],

  ["abominant", "Абоминант", "Аколиты, Метаморфы и Аберранты", 5, "Чудовищный вожак аберрантов", 2, 48,
    { ws: 52, bs: 10, s: 64, t: 62, ag: 30, int: 18, per: 34, wp: 50, fel: 10, inf: 0 },
    { athletics: "master", intimidate: "master" }, 0,
    [unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), nat(6), sizeTr(2), fear(2),
     BROOD_TELE, DARK_SIGHT,
     tr("Regeneration (2) / Регенерация (2)", "Восстанавливает 2 Раны в раунд; после первой гибели поднимается с 1d10+5 Ран.", {}, 2),
     ab("Разумный Фамильяр", "Крошечный генокрад-фамильяр направляет удары Абоминанта и предупреждает об угрозах (+10 к Восприятию и WS).", 3),
     wp("Силовой Молот Абоминанта", { weaponType: "power", damage: "2d10+12", damageType: "energy", pen: 8, balance: -1, props: [{ key: "powerField", rating: 0 }, { key: "concussive", rating: 3 }, { key: "wrecker", rating: 0 }, { key: "felling", rating: 3 }] }),
     tal("Crushing Blow"), tal("Thunder Charge"), tal("True Grit"), tal("Fearless")],
    "Возглавляет отряд аберрантов, сокрушает бронетехнику и возвращается в бой даже после смертельных ран."],

  // ── 3. Лидеры и Агенты Культа ──
  ["kelermorph", "Келерморф (Стрелок-Виртуоз)", "Лидеры и Агенты Культа", 5, "Стрелок-убийца", 0, 24,
    { ws: 44, bs: 64, s: 38, t: 40, ag: 60, int: 38, per: 58, wp: 48, fel: 46, inf: 35 },
    { awareness: "master", dodge: "master", stealth: "expert", sleightOfHand: "master", acrobatics: "expert" }, 0,
    [unnat("bs", 4, "Меткость"), unnat("ag", 4, "Ловкость"), CULT_AMBUSH, BROOD_TELE, DARK_SIGHT,
     tr("Multiple Arms (3) / Многорукий (3)", "Три руки с тремя револьверами — стреляет с обеих сторон без штрафа.", {}, 3),
     ab("Герой Восстания", "При убийстве цели выстрелом все союзные гибриды в 20 м получают +10 к атакам до конца раунда.", 4),
     wp("Три Авторевольвера «Освободитель»", { class: "pistol", weaponType: "solid", range: 35, rof: [1, 3, 6], damage: "1d10+6", damageType: "rending", pen: 4, clip: 18, reload: "1", props: [{ key: "accurate", rating: 0 }, { key: "tearing", rating: 0 }, { key: "reliable", rating: 0 }] }),
     CULT_CARAPACE, tal("Gunslinger"), tal("Deadeye Shot"), tal("Hip Shooting"), tal("Quick Draw"), tal("Hard Target")],
    "Трёхрукий символ восстания: появляется из толпы, выкашивает офицеров шквалом точных выстрелов и уходит с линии огня."],

  ["sanctus", "Санктус (Ассасин Культа)", "Лидеры и Агенты Культа", 5, "Снайпер и антипсайкер", 0, 22,
    { ws: 56, bs: 58, s: 38, t: 38, ag: 58, int: 42, per: 60, wp: 52, fel: 22, inf: 25 },
    { stealth: "master", awareness: "master", dodge: "expert", parry: "expert", security: "trained" }, 0,
    [unnat("ag", 3, "Ловкость"), unnat("per", 3, "Восприятие"), CULT_AMBUSH, BROOD_TELE, DARK_SIGHT,
     ab("Охотник на Псайкеров и Душелов", "Выстрел из Биовинтовки по псайкеру автоматически вызывает Феномен Варпа и наносит +1d10 урона.", 4),
     wp("Снайперская Биовинтовка Санктуса", { class: "basic", weaponType: "exotic", range: 200, rof: [1, 0, 0], damage: "2d10+5", damageType: "rending", pen: 6, clip: 6, reload: "1", props: [{ key: "accurate", rating: 0 }, { key: "toxic", rating: 4 }, { key: "felling", rating: 2 }] }),
     wp("Биокинжал Санктуса", { damage: "1d10+6", damageType: "rending", pen: 5, props: [{ key: "toxic", rating: 4 }, { key: "razorSharp", rating: 0 }], equipped: false }),
     CULT_CARAPACE, tal("Marksman"), tal("Deadeye Shot"), tal("Assassin Strike"), tal("Hard Target")],
    "Бесшумный палач Патриарха: ликвидирует инквизиторов, псайкеров и офицеров с предельной дистанции."],

  ["biophagus", "Биофагус (Генетический Алхимик)", "Лидеры и Агенты Культа", 4, "Алхимик-поддержка", 0, 20,
    { ws: 36, bs: 36, s: 34, t: 40, ag: 36, int: 58, per: 46, wp: 48, fel: 34, inf: 25 },
    { medicae: "master", logic: "expert", techUse: "trained", awareness: "trained", deceive: "trained" }, 0,
    [CULT_AMBUSH, BROOD_TELE, DARK_SIGHT,
     ab("Геномный Коктейль", "Раз в раунд вводит союзному аберранту/аколиту сыворотку: +10 S/T и Regeneration (2) до конца боя.", 3),
     wp("Инъекторный Посох Алхимика", { damage: "1d10+4", damageType: "rending", pen: 4, props: [{ key: "toxic", rating: 5 }, { key: "corrosive", rating: 0 }] }),
     gun("Автопистолет"), HAZARD_SUIT, tal("Resistance")],
    "Держится за спинами аберрантов, разгоняет их боевыми мутагенами и травит прорвавшихся врагов инъектором."],

  ["locus", "Локус (Телохранитель Культа)", "Лидеры и Агенты Культа", 5, "Телохранитель-дуэлянт", 0, 26,
    { ws: 64, bs: 30, s: 44, t: 42, ag: 58, int: 38, per: 52, wp: 52, fel: 26, inf: 20 },
    { parry: "master", dodge: "master", awareness: "expert", stealth: "expert", athletics: "trained" }, 0,
    [unnat("ws", 4, "Мастерство Боя"), unnat("ag", 4, "Ловкость"), CULT_AMBUSH, BROOD_TELE, UNQUESTIONING, DARK_SIGHT,
     ab("Смертельный Перехват", "Когда враг атакует Магуса или Примуса в 3 м, Локус немедленно наносит встречную атаку первым.", 4),
     wp("Парные Кинжалы Локуса", { weaponType: "power", damage: "1d10+7", damageType: "rending", pen: 6, balance: 2, props: [{ key: "razorSharp", rating: 0 }, { key: "powerField", rating: 0 }, { key: "defensive", rating: 0 }] }),
     CULT_CARAPACE, tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Counter Attack")],
    "Неотступная тень Магуса и Примуса: перехватывает убийц и дуэлянтов, разрубая их быстрее, чем они успевают ударить."],

  ["primus", "Примус (Полководец Культа)", "Лидеры и Агенты Культа", 5, "Командир и тактик", 0, 28,
    { ws: 58, bs: 48, s: 44, t: 44, ag: 50, int: 50, per: 52, wp: 54, fel: 52, inf: 45 },
    { command: "master", awareness: "expert", parry: "expert", dodge: "expert", stealth: "expert", deceive: "trained", intimidate: "expert" }, 0,
    [unnat("ws", 2, "Мастерство Боя"), unnat("ag", 2, "Ловкость"), CULT_AMBUSH, BROOD_TELE, DARK_SIGHT,
     tr("Multiple Arms (3) / Многорукий (3)", "Три руки: меч, игольный пистолет и токсичный коготь.", {}, 3),
     ab("Тщательно Спланированное Восстание", "Союзные отряды Культа в 30 м перебрасывают промахи 91–00 и получают +10 к атакам из засады.", 4),
     wp("Меч из Кости Тиранида", { damage: "1d10+9", damageType: "rending", pen: 7, balance: 1, props: [{ key: "razorSharp", rating: 0 }, { key: "felling", rating: 2 }] }),
     wp("Игольный Пистолет Примуса", { class: "pistol", weaponType: "exotic", range: 30, rof: [1, 2, 0], damage: "1d10+3", damageType: "rending", pen: 4, props: [{ key: "toxic", rating: 4 }, { key: "accurate", rating: 0 }] }),
     wp("Токсичный Коготь", { damage: "1d10+5", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 3 }], equipped: false }),
     CULT_CARAPACE, tal("Air of Authority"), tal("Combat Master"), tal("Blademaster"), tal("Step Aside")],
    "Военный гений восстания: управляет всеми ячейками на поле боя, затем лично завершает схватку костяным мечом."],

  ["magus", "Магус (Пророк Выводка)", "Лидеры и Агенты Культа", 5, "Псайкер-командир", 0, 24,
    { ws: 44, bs: 36, s: 34, t: 38, ag: 44, int: 54, per: 54, wp: 66, fel: 62, inf: 55 },
    { charm: "master", deceive: "master", command: "expert", psyniscience: "master", scrutiny: "expert", awareness: "expert" }, 5,
    [unnat("wp", 3, "Воля"), CULT_AMBUSH, BROOD_TELE, DARK_SIGHT, fear(1),
     wp("Психосиловой Посох Магуса", { weaponType: "psychic", damage: "1d10+6", damageType: "impact", pen: 5, props: [{ key: "force", rating: 0 }] }),
     gun("Автопистолет"), CULT_CARAPACE,
     psy("Mind Control / Контроль Сознание"), psy("Mass Hypnosis / Массовый Гипноз"),
     psy("Psionic Blast / Псионический Взрыв"), psy("Psionic Shield / Псионический Щит"), psy("Mental Onslaught / Ментальный Натиск"),
     tal("Psy Rating"), tal("Air of Authority"), tal("Strong Minded")],
    "Голос Патриарха среди людей: гипнотизирует охрану, перехватывает контроль над бойцами врага и прикрывается Локусом."],

  ["cult_stealer", "Чистокровный Генокрад Культа", "Лидеры и Агенты Культа", 4, "Ударный хищник Культа", 0, 22,
    { ws: 58, bs: 10, s: 46, t: 42, ag: 58, int: 34, per: 52, wp: 48, fel: 10, inf: 0 },
    { stealth: "expert", awareness: "expert", dodge: "expert", athletics: "expert", parry: "trained" }, 0,
    [unnat("ag", 4, "Ловкость"), unnat("ws", 2, "Мастерство Боя"), unnat("s", 2, "Сила"),
     nat(4), fear(1), CULT_AMBUSH, BROOD_TELE, KISS, DARK_SIGHT,
     tr("Nimble (10) / Проворный (10)", "Атакующим по нему −A.b к попаданию.", {}, 10),
     wp("Когти-Разрыватели", { damage: "1d10+7", damageType: "rending", pen: 6, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }] }),
     tal("Lightning Attack"), tal("Step Aside"), tal("Hard Target")],
    "Священная элита Культа: охраняет Патриарха в подземельях и разрывает тяжёлую броню в засаде."],

  ["patriarch", "Патриарх Генокрадов", "Лидеры и Агенты Культа", 6, "Патриарх-босс (Синапс)", 2, 74,
    { ws: 72, bs: 10, s: 64, t: 58, ag: 66, int: 58, per: 62, wp: 68, fel: 45, inf: 75 },
    { stealth: "master", awareness: "master", dodge: "master", athletics: "master", parry: "master", intimidate: "master", psyniscience: "master" }, 6,
    [unnat("ws", 4, "Мастерство Боя"), unnat("s", 6, "Сила"), unnat("t", 4, "Стойкость"), unnat("ag", 6, "Ловкость"), unnat("wp", 4, "Воля"),
     nat(7), sizeTr(2), fear(3), CULT_AMBUSH, BROOD_TELE, KISS, DARK_SIGHT,
     tr("Synapse (60) / Синапсис (60)", "Весь Культ в 60 м бесстрашен и действует единой волей Патриарха.", {}, 60),
     tr("Shadow in the Warp (40) / Тень в Варпе (40)", "В 40 м вражеским псайкерам −20 к тестам и +20 к Феноменам.", {}, 40),
     tr("Nimble (10) / Проворный (10)", "Атакующим −A.b к попаданию.", {}, 10),
     wp("Чудовищные Когти Патриарха", { damage: "2d10+11", damageType: "rending", pen: 9, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }, { key: "felling", rating: 4 }] }),
     psy("Mind Control / Контроль Сознание"), psy("Might From Beyond / Сила Не От Мира Сего"),
     psy("Mass Hypnosis / Массовый Гипноз"), psy("Psychic Stimulus / Психические Стимулы"),
     psy("Psionic Blast / Псионический Взрыв"), psy("Mental Onslaught / Ментальный Натиск"),
     tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Combat Master"), tal("Psy Rating")],
    "Живой бог и прародитель Культа: сокрушает разум врага телепатией, обрушивается из темноты и разрывает даже терминаторов."]
];

export function gscEntries() {
  const out = [];
  for (const [id, name, sub, threat, role, sz, wounds, baseC, sk, pr, kit, tactics] of GSC_DEFS) {
    const templateId = `gsc:${id}`;
    for (const [cid, cname, cgroup, cmod, cnote] of CULT_CREEDS) {
      const c = { ...baseC };
      for (const [k, v] of Object.entries(cmod)) c[k] = Math.max(1, (c[k] || 0) + v);
      out.push({
        id: `${templateId}:${cid}`,
        templateId, templateName: name, family: sub,
        variantLabel: cname, variantGroup: cgroup,
        name: `${name} · ${cname}`,
        faction: "Культ Генокрадов", subfaction: sub,
        folderParent: "Культ Генокрадов", folder: sub,
        role, threat, forge: true,
        tags: ["культ генокрадов", "генокрады", "гибриды", "ксеносы", id, cid, cname.toLocaleLowerCase("ru"), "Культ Генокрадов", role],
        special: cnote,
        system: {
          race: "", alignment: "heretic", size: sz,
          characteristics: CH(c),
          wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
          fate: { value: threat >= 6 ? 3 : threat === 5 ? 1 : 0, max: threat >= 6 ? 3 : threat === 5 ? 1 : 0 },
          corruption: { value: 0, threshold: 0 }, insanity: { value: 0, threshold: 0 },
          skills: SK(sk),
          isPsyker: pr > 0,
          ...(pr > 0 ? { psyker: { class: "unbound", rating: pr, currentRating: pr, sustain: 0 } } : {}),
          notes: `Боевая роль: ${role}.\n\nТактика: ${tactics}\n\nКредо Культа: ${cname} — ${cnote}\n\nПрофиль создан Кузницей Бестиария.`
        },
        kit
      });
    }
  }
  return out;
}
