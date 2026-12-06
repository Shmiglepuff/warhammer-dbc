// module/constants/bestiary-tyranids.mjs
// Фракция «Тираниды» (Флот-Улей) для Кузницы Бестиария:
//  • 20 полноценных биоформ от Угрозы I до VI, сгруппированных по 3 ветвям:
//    «Флот-Улей: Рой и Разведка», «Флот-Улей: Ударные и Охотники»,
//    «Флот-Улей: Синапс и Чудовища».
//  • 5 Флотов-Ульев (Бегемот, Кракен, Левиафан, Кронос, Йормунгандр) как
//    переключаемые варианты шаблона (как ордена/кабалы в Кузнице).
//  • Используются реальные психосилы «Воля Коллективного Разума» (toadHiveMind)
//    и варп-щиты из компендиумов системы.

import { createBestiaryBuilders } from "./bestiary-builders.mjs";

const {
  CH, SK, tr, ab, wp, tal, psy, unnat, nat, fear, sizeTr
} = createBestiaryBuilders({
  traitSource: "Тираниды",
  abilitySpec: "Тираниды",
  defaultWeaponType: "exotic",
  defaultWeaponAvail: 5,
  defaultWeaponSpecial: "Биооружие Флота-Улья (Живые Боеприпасы).",
  useClip: false,
  natBenefit: n => `Хитиновый панцирь ${n} AP на всех локациях.`
});
const warpField = (max = 45) => ({ inline: {
  name: `Warp Field (1-${max}) / Варп-Поле Улья (1-${max})`, type: "forcefield", img: "icons/svg/shield.svg",
  system: {
    shieldNature: "warp", shieldType: "dome", ratingMin: 1, ratingMax: max, overloadThreshold: 5,
    isSpecialRating: false, currentRating: 0, equipped: true, status: "active",
    quality: "common", availability: 5, weight: 0, description: `Психический барьер Разума Улья (рейтинг 1–${max}).`
  }
}, equipped: true });

const SYNAPSE = (r = 25) => tr(`Synapse (${r}) / Синапсис (${r})`, `Узел Разума Улья (${r} м): союзные тираниды в зоне иммунны к Страху, Подавлению и Инстинктивному Поведению.`, {}, r);
const SHADOW = (r = 35) => tr(`Shadow in the Warp (${r}) / Тень в Варпе (${r})`, `В ${r} м не-тиранидские псайкеры получают −20 к психотестам и +20 к броскам Феноменов Варпа.`, {}, r);
const INSTINCT = tr("Instinctive Behaviour / Инстинктивное Поведение", "Вне зоны Синапсиса проходит тест W или действует по примитивному инстинкту (охота/бегство).");
const LIVING_AMMO = tr("Living Ammunition / Живые Боеприпасы", "Биооружие не расходует обычные патроны и не заклинивает.");
const DARK_SIGHT = tr("Dark Sight / Ночное Зрение", "Видит во тьме и дыму без штрафов.");
const ACID_BLOOD = (x = 2) => tr(`Acid Blood (${x}) / Кислотная Кровь (${x})`, `При непоглощённой ране в ближнем бою брызги наносят атакующему 1d10+${x} E (Pen ${x}, Corrosive).`, {}, x);

const HIVE_FLEETS = [
  ["leviathan", "Флот-Улей Левиафан", "Основные Флоты-Ульи", { t: 3, wp: 3 }, 2, "Колоссальный флот: плотная синаптическая сеть и повышенная живучесть."],
  ["behemoth",  "Флот-Улей Бегемот",  "Основные Флоты-Ульи", { ws: 3, s: 4 }, 0, "Таранная ярость: сокрушительные натиски и крупные чудовища."],
  ["kraken",    "Флот-Улей Кракен",   "Основные Флоты-Ульи", { ag: 4, per: 3 }, 0, "Стремительные стаи охотников, ликторов и генокрадов."],
  ["kronos",    "Флот-Улей Кронос",   "Специализированные Флоты", { bs: 4, wp: 4 }, 0, "Охотники на Варп и Хаос: усиленная Тень в Варпе и шквальный биоогонь."],
  ["jormungandr", "Флот-Улей Йормунгандр", "Специализированные Флоты", { t: 4, ag: -2 }, 1, "Подземные туннели и сверхпрочный хитин (+1 к панцирю в укрытии)."]
];

// [id, name, sub, threat, role, size, wounds, c, sk, pr, kit, tactics]
const TYRANID_DEFS = [
  // ── Рой и Разведка ──
  ["ripper", "Рой Пожирателей (Ripper Swarm)", "Флот-Улей: Рой и Разведка", 1, "Стая-рой", 0, 16,
    { ws: 30, bs: 5, s: 24, t: 28, ag: 34, int: 6, per: 30, wp: 25, fel: 5, inf: 0 },
    { stealth: "knows", athletics: "knows" }, 0,
    [nat(1), INSTINCT, tr("Swarm / Рой", "Десятки мелких тварей действуют единой массой; устойчив к точечным выстрелам, уязвим к Blast/Spray."),
     tr("Burrower (4) / Бурильщик (4)", "Может прорываться под землёй и атаковать с тыла.", {}, 4),
     wp("Мириады Зубов Пожирателей", { damage: "1d10+2", damageType: "rending", pen: 0, props: [{ key: "tearing", rating: 0 }, { key: "snare", rating: 1 }] }),
     tal("Double Team"), tal("Furious Assault")],
    "Кишит по траншеям и подвалам, связывает стрелков и пожирает павших на биомассу."],

  ["termagant", "Термагаунт (с Плотоядом)", "Флот-Улей: Рой и Разведка", 2, "Стая стрелков", 0, 11,
    { ws: 30, bs: 34, s: 28, t: 30, ag: 40, int: 10, per: 34, wp: 28, fel: 5, inf: 0 },
    { awareness: "knows", dodge: "knows", stealth: "knows" }, 0,
    [nat(2), INSTINCT, LIVING_AMMO, DARK_SIGHT,
     wp("Плотояд (Fleshborer)", { class: "basic", range: 35, rof: [1, 2, 0], damage: "1d10+4", damageType: "rending", pen: 2, props: [{ key: "tearing", rating: 0 }], special: "Выстреливает хищных жуков-точильщиков." }),
     wp("Когти Термагаунта", { damage: "1d5+2", damageType: "rending", pen: 0 }),
     tal("Double Team"), tal("Sprint")],
    "Накатывает волнами в синапсисе Воина, прижимает пехоту роем жуков-плотоядов и обходит с флангов."],

  ["termagant_dev", "Термагаунт (с Пожирателем)", "Флот-Улей: Рой и Разведка", 2, "Стая шквального огня", 0, 11,
    { ws: 28, bs: 36, s: 28, t: 30, ag: 40, int: 10, per: 34, wp: 28, fel: 5, inf: 0 },
    { awareness: "knows", dodge: "knows" }, 0,
    [nat(2), INSTINCT, LIVING_AMMO, DARK_SIGHT,
     wp("Пожиратель (Devourer)", { class: "basic", range: 45, rof: [1, 3, 6], damage: "1d10+3", damageType: "rending", pen: 1, props: [{ key: "tearing", rating: 0 }, { key: "storm", rating: 0 }], special: "Град мозговых червей, вгрызающихся в нервы." }),
     tal("Hip Shooting"), tal("Double Team")],
    "Засыпает пехоту и укрытия очередями плотоядных личинок с короткой и средней дистанции."],

  ["hormagaunt", "Гормагаунт", "Флот-Улей: Рой и Разведка", 2, "Стая ближнего боя", 0, 12,
    { ws: 42, bs: 5, s: 32, t: 32, ag: 48, int: 10, per: 36, wp: 30, fel: 5, inf: 0 },
    { athletics: "trained", dodge: "trained", awareness: "knows" }, 0,
    [unnat("ag", 2, "Ловкость"), nat(2), INSTINCT, DARK_SIGHT,
     tr("Brutal Charge (2) / Брутальный Натиск (2)", "Прыжок на 6+ м добавляет +2 урона в натиске.", {}, 2),
     wp("Серпо-Когти", { damage: "1d10+3", damageType: "rending", pen: 2, props: [{ key: "tearing", rating: 0 }], special: "Парное естественное оружие." }),
     tal("Swift Attack"), tal("Frenzy")],
    "Захлёстывает позиции скачущей волной, перепрыгивает баррикады и рвёт изолированные цели."],

  ["gargoyle", "Гаргулья Флота-Улья", "Флот-Улей: Рой и Разведка", 2, "Воздушный рой", 0, 11,
    { ws: 32, bs: 34, s: 28, t: 28, ag: 46, int: 10, per: 38, wp: 28, fel: 5, inf: 0 },
    { awareness: "trained", dodge: "trained" }, 0,
    [nat(2), INSTINCT, LIVING_AMMO, DARK_SIGHT,
     tr("Flyer (9) / Летун (9)", "Перепончатые крылья — полёт 9.", {}, 9),
     wp("Плотояд (Fleshborer)", { class: "basic", range: 35, rof: [1, 2, 0], damage: "1d10+4", damageType: "rending", pen: 2, props: [{ key: "tearing", rating: 0 }] }),
     wp("Ослепляющий Яд", { class: "pistol", range: 12, rof: [1, 0, 0], damage: "1d5+2", damageType: "energy", pen: 0, props: [{ key: "blinding", rating: 0 }, { key: "toxic", rating: 1 }] }),
     tal("Hard Target"), tal("Double Team")],
    "Пикирует на позиции снайперов и артиллерии, ослепляет защитников едким плевком и уходит ввысь."],

  ["genestealer", "Чистокровный Генокрад", "Флот-Улей: Рой и Разведка", 4, "Элитный убийца", 0, 22,
    { ws: 58, bs: 10, s: 46, t: 42, ag: 58, int: 34, per: 52, wp: 48, fel: 10, inf: 0 },
    { stealth: "expert", awareness: "expert", dodge: "expert", athletics: "expert", parry: "trained" }, 0,
    [unnat("ag", 4, "Ловкость"), unnat("ws", 2, "Мастерство Боя"), unnat("s", 2, "Сила"),
     nat(4), fear(1), DARK_SIGHT,
     tr("Nimble (10) / Проворный (10)", "Атакующим по нему −A.b к попаданию.", {}, 10),
     tr("Multiple Arms (4) / Многорукий (4)", "Четыре конечности — дополнительная атака когтями.", {}, 4),
     tr("Genestealer's Kiss / Поцелуй Генокрада", "При захвате или укусе может заразить жертву Выводком (тест T −20)."),
     wp("Когти-Разрыватели (Rending Claws)", { damage: "1d10+7", damageType: "rending", pen: 6, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }], special: "Режут даже терминаторский доспех при высоких степенях успеха." }),
     tal("Lightning Attack"), tal("Step Aside"), tal("Hard Target")],
    "Крадётся по вентиляции и теням, вырезает элитную пехоту и терминаторов за один раунд молниеносными когтями."],

  // ── Ударные и Охотники ──
  ["warrior_melee", "Воин-Тиранид (Ближний Бой)", "Флот-Улей: Ударные и Охотники", 4, "Синаптический командир", 1, 32,
    { ws: 52, bs: 38, s: 48, t: 48, ag: 42, int: 34, per: 44, wp: 50, fel: 15, inf: 0 },
    { awareness: "trained", athletics: "trained", parry: "expert", dodge: "trained", intimidate: "trained" }, 0,
    [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), nat(5), sizeTr(1), fear(1),
     SYNAPSE(30), SHADOW(25), DARK_SIGHT,
     tr("Multiple Arms (4) / Многорукий (4)", "Две пары боевых конечностей.", {}, 4),
     wp("Парные Костяные Мечи", { damage: "1d10+9", damageType: "rending", pen: 6, balance: 1, props: [{ key: "razorSharp", rating: 0 }, { key: "felling", rating: 2 }], special: "Живые психически резонирующие клинки." }),
     wp("Биокнут (Lash Whip)", { range: 4, damage: "1d10+5", damageType: "impact", pen: 2, props: [{ key: "flexible", rating: 0 }, { key: "snare", rating: 2 }] }),
     tal("Swift Attack"), tal("Blademaster"), tal("Two Weapon Wielder")],
    "Держит стаи гаунтов в синапсисе, связывает чемпионов биокнутом и разрубает броню костяными мечами."],

  ["warrior_gun", "Воин-Тиранид (Биопушка)", "Флот-Улей: Ударные и Охотники", 4, "Синаптическая поддержка", 1, 30,
    { ws: 44, bs: 48, s: 46, t: 48, ag: 38, int: 34, per: 46, wp: 50, fel: 15, inf: 0 },
    { awareness: "expert", athletics: "trained", parry: "knows" }, 0,
    [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), nat(5), sizeTr(1), fear(1),
     SYNAPSE(30), SHADOW(25), LIVING_AMMO, DARK_SIGHT,
     wp("Ядовитая Пушка (Venom Cannon)", { class: "heavy", range: 120, rof: [1, 0, 0], damage: "2d10+6", damageType: "explosive", pen: 6, props: [{ key: "blast", rating: 3 }, { key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
     wp("Плеватель Смерти (Deathspitter)", { class: "basic", range: 60, rof: [1, 3, 0], damage: "1d10+6", damageType: "rending", pen: 4, props: [{ key: "tearing", rating: 0 }], equipped: false }),
     wp("Когти Воина", { damage: "1d10+6", damageType: "rending", pen: 3 }),
     tal("Mighty Shot"), tal("True Grit")],
    "Удерживает синаптический коридор с возвышенности и пробивает лёгкую технику и элиту Ядовитой Пушкой."],

  ["ravener", "Поглотитель (Ravener)", "Флот-Улей: Ударные и Охотники", 4, "Подземный засадник", 1, 28,
    { ws: 52, bs: 36, s: 46, t: 44, ag: 54, int: 18, per: 46, wp: 38, fel: 5, inf: 0 },
    { stealth: "trained", athletics: "expert", dodge: "expert", awareness: "trained" }, 0,
    [unnat("ag", 4, "Ловкость"), unnat("s", 4, "Сила"), nat(4), sizeTr(1), fear(1),
     INSTINCT, LIVING_AMMO, DARK_SIGHT,
     tr("Burrower (10) / Бурильщик (10)", "Прорывается под землёй со скоростью 10 и выскакивает в тылу.", {}, 10),
     wp("Четыре Серпо-Когтя", { damage: "1d10+7", damageType: "rending", pen: 4, props: [{ key: "tearing", rating: 0 }, { key: "razorSharp", rating: 0 }] }),
     wp("Грудная Биопушка (Спинокулак / Пожиратель)", { class: "pistol", range: 30, rof: [1, 3, 0], damage: "1d10+4", damageType: "rending", pen: 2, props: [{ key: "tearing", rating: 0 }] }),
     tal("Lightning Attack"), tal("Frenzy")],
    "Вырывается из-под земли прямо посреди тыловых расчётов и расчленяет цели серией когтевых ударов."],

  ["lictor", "Ликтор", "Флот-Улей: Ударные и Охотники", 5, "Невидимый охотник-убийца", 1, 36,
    { ws: 62, bs: 20, s: 52, t: 46, ag: 60, int: 42, per: 58, wp: 52, fel: 5, inf: 0 },
    { stealth: "master", awareness: "master", dodge: "expert", athletics: "expert", parry: "expert", survival: "expert" }, 0,
    [unnat("s", 4, "Сила"), unnat("ag", 4, "Ловкость"), unnat("per", 3, "Восприятие"),
     nat(4), sizeTr(1), fear(2), DARK_SIGHT,
     tr("Chameleonic Skin / Хамелеоновая Кожа", "+30 к Скрытности; −20 к стрельбе по Ликтору с >15 м."),
     ab("Феромонный След и Пожирание Мозга", "Привлекает подкрепления Флота-Улья; выпив мозг жертвы, усваивает все её тактические знания.", 4),
     wp("Когти Богомола (Mantis Talons)", { damage: "2d10+7", damageType: "rending", pen: 7, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }, { key: "felling", rating: 2 }] }),
     wp("Пожирающие Щупальца (Feeder Tendrils)", { range: 2, damage: "1d10+5", damageType: "rending", pen: 3, props: [{ key: "snare", rating: 3 }, { key: "toxic", rating: 3 }] }),
     wp("Плотяные Крюки (Flesh Hooks)", { class: "pistol", range: 15, rof: [1, 2, 0], damage: "1d10+5", damageType: "rending", pen: 2, props: [{ key: "snare", rating: 2 }] }),
     tal("Lightning Attack"), tal("Assassin Strike"), tal("Step Aside"), tal("Hard Target")],
    "Действует в одиночку в глубоком тылу: подстерегает командиров и псайкеров в невидимости и исчезает после убийства."],

  ["venomthrope", "Веномтроп", "Флот-Улей: Ударные и Охотники", 4, "Токсичная поддержка", 1, 30,
    { ws: 40, bs: 10, s: 40, t: 48, ag: 36, int: 20, per: 40, wp: 42, fel: 5, inf: 0 },
    { awareness: "trained", stealth: "trained" }, 0,
    [unnat("t", 4, "Стойкость"), nat(4), sizeTr(1), fear(2), INSTINCT, DARK_SIGHT,
     tr("Spore Cloud (12) / Облако Спор (12)", "В 12 м стрельба по тиранидам получает −20, а живые враги проходят тест T (−10) или получают 1d5 Toxic урона.", {}, 12),
     wp("Ядовитые Плети (Toxic Lashes)", { range: 4, damage: "1d10+5", damageType: "rending", pen: 2, props: [{ key: "flexible", rating: 0 }, { key: "toxic", rating: 4 }, { key: "snare", rating: 2 }, { key: "poison", rating: 0 }].filter(p => p.key !== "poison") }),
     tal("True Grit")],
    "Плывёт за передовыми стаями, накрывая их токсичной завесой спор и парализуя прорвавшихся врагов плетями."],

  ["biovore", "Биовор", "Флот-Улей: Ударные и Охотники", 4, "Живая артиллерия", 1, 32,
    { ws: 32, bs: 44, s: 44, t: 52, ag: 22, int: 16, per: 40, wp: 36, fel: 5, inf: 0 },
    { awareness: "trained" }, 0,
    [unnat("t", 4, "Стойкость"), nat(6), sizeTr(1), INSTINCT, LIVING_AMMO, DARK_SIGHT,
     wp("Споровая Миномётная Пушка", { class: "heavy", range: 250, rof: [1, 0, 0], damage: "2d10+5", damageType: "explosive", pen: 3, props: [{ key: "blast", rating: 5 }, { key: "arcing", rating: 0 }, { key: "toxic", rating: 3 }], special: "Стреляет живыми Споровыми Минами навесом; неразорвавшаяся мина дрейфует к врагу." }),
     tal("Bulging Biceps")],
    "Прячется за складками местности и засыпает позиции защитников дрейфующими споровыми минами."],

  ["tyrantguard", "Страж Тирана (Tyrant Guard)", "Флот-Улей: Ударные и Охотники", 5, "Тяжёлый телохранитель", 2, 48,
    { ws: 50, bs: 10, s: 58, t: 62, ag: 26, int: 14, per: 34, wp: 48, fel: 5, inf: 0 },
    { athletics: "expert", parry: "trained", intimidate: "expert" }, 0,
    [unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), nat(8), sizeTr(2), fear(2), DARK_SIGHT,
     tr("Blind / Слепой", "Ориентируется синаптически и по вибрации, иммунен к ослеплению."),
     ab("Живой Щит Тирана", "Находясь в 3 м от Тирана Улья или синаптического босса, может перехватывать направленные в него атаки.", 4),
     wp("Крушащие Когти Стража", { damage: "2d10+9", damageType: "rending", pen: 7, props: [{ key: "tearing", rating: 0 }, { key: "wrecker", rating: 0 }] }),
     tal("True Grit"), tal("Crushing Blow"), tal("Fearless")],
    "Шагает стеной живого хитина перед Тираном Улья, принимая бронебойный огонь на панцирь и сокрушая прорвавшихся."],

  // ── Синапс, Псайкеры и Чудовища ──
  ["zoanthrope", "Зоантроп", "Флот-Улей: Синапс и Чудовища", 5, "Психическая артиллерия", 1, 28,
    { ws: 26, bs: 20, s: 32, t: 44, ag: 28, int: 50, per: 52, wp: 66, fel: 10, inf: 0 },
    { psyniscience: "master", awareness: "expert" }, 6,
    [unnat("wp", 4, "Воля"), nat(4), sizeTr(1), fear(2),
     SYNAPSE(40), SHADOW(40), DARK_SIGHT,
     tr("Hoverer (6) / Парящий (6)", "Парит над землёй на психической тяге.", {}, 6),
     warpField(45),
     wp("Пси-Когти Зоантропа", { damage: "1d10+2", damageType: "rending", pen: 2, props: [{ key: "warpWeapon", rating: 0 }], special: "Атрофированные когти, усиленные вспышкой варп-энергии." }),
     psy("Warp Blast / Варп-Взрыв"), psy("Warp Lance / Варп Копье"), psy("Psychic Scream / Психический Крик (Жаба)"),
     psy("Catalyst / Катализатор"), psy("Warp Field / Варп Поле"),
     tal("Psy Rating"), tal("Strong Minded")],
    "Парит за спинами Воинов, защищён Варп-Полем 1–45 и прожигает бронетехнику Варп-Копьём."],

  ["neurothrope", "Нейротроп", "Флот-Улей: Синапс и Чудовища", 5, "Старший синапс-псайкер", 1, 36,
    { ws: 30, bs: 20, s: 34, t: 48, ag: 30, int: 56, per: 56, wp: 74, fel: 10, inf: 0 },
    { psyniscience: "master", awareness: "master" }, 7,
    [unnat("wp", 6, "Воля"), nat(5), sizeTr(1), fear(2),
     SYNAPSE(60), SHADOW(60), DARK_SIGHT,
     tr("Hoverer (6) / Парящий (6)", "Психическая левитация.", {}, 6),
     warpField(50),
     wp("Когти Поглотителя Душ", { damage: "1d10+4", damageType: "energy", pen: 4, props: [{ key: "warpWeapon", rating: 0 }], special: "Резонируют с психическим полем Нейротропа." }),
     ab("Поглотитель Душ", "Убив врага психосилой, восстанавливает себе или соседнему Зоантропу 1d10 Ран.", 4),
     psy("Warp Lance / Варп Копье"), psy("Leech Essence / Эссенция Пиявки"), psy("Synaptic Pulse / Синаптический Импульс"),
     psy("Dominion / Доминион"), psy("Psychic Scream / Психический Крик (Жаба)"), psy("The Horror / Кошмар"),
     tal("Psy Rating"), tal("Strong Minded"), tal("Favoured by the Warp")],
    "Координирует стаю Зоантропов, выжигает разум защитников и лечится вытянутой жизненной эссенцией."],

  ["broodlord", "Повелитель Выводка (Broodlord)", "Флот-Улей: Синапс и Чудовища", 5, "Синаптический хищник-босс", 2, 52,
    { ws: 68, bs: 10, s: 58, t: 52, ag: 62, int: 46, per: 58, wp: 60, fel: 20, inf: 0 },
    { stealth: "master", awareness: "master", dodge: "expert", athletics: "expert", parry: "master", psyniscience: "trained" }, 4,
    [unnat("ws", 4, "Мастерство Боя"), unnat("s", 5, "Сила"), unnat("ag", 5, "Ловкость"), unnat("t", 3, "Стойкость"),
     nat(6), sizeTr(2), fear(2), SYNAPSE(40), SHADOW(35), DARK_SIGHT,
     tr("Nimble (10) / Проворный (10)", "Атакующим −A.b к попаданию.", {}, 10),
     tr("Genestealer's Kiss / Поцелуй Генокрада", "Заражает Выводком при захвате/укусе."),
     wp("Чудовищные Когти-Разрыватели", { damage: "2d10+9", damageType: "rending", pen: 8, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }, { key: "felling", rating: 3 }] }),
     psy("Hypnotic Gaze / Гипнотический Взгляд"), psy("The Horror / Кошмар"), psy("Onslaught / Натиск"), psy("Catalyst / Катализатор"),
     tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Combat Master")],
    "Возглавляет стаю генокрадов, парализует сильнейшего врага Гипнотическим Взглядом и разрывает его на части."],

  ["carnifex", "Карнифекс", "Флот-Улей: Синапс и Чудовища", 6, "Живой танк", 3, 78,
    { ws: 48, bs: 26, s: 72, t: 68, ag: 24, int: 14, per: 34, wp: 44, fel: 5, inf: 0 },
    { athletics: "expert", intimidate: "master" }, 0,
    [unnat("s", 8, "Сила"), unnat("t", 6, "Стойкость"), nat(9), sizeTr(3), fear(2),
     INSTINCT, ACID_BLOOD(3), DARK_SIGHT,
     tr("Brutal Charge (6) / Брутальный Натиск (6)", "Живой таран: +6 урона при Натиске, сносит лёгкие укрытия.", {}, 6),
     wp("Чудовищные Крушащие Когти", { damage: "2d10+12", damageType: "rending", pen: 9, props: [{ key: "wrecker", rating: 0 }, { key: "tearing", rating: 0 }, { key: "reinforced", rating: 0 }] }),
     wp("Биоплазма (Крикун-Убийца)", { class: "heavy", range: 45, rof: [1, 0, 0], damage: "2d10+8", damageType: "energy", pen: 7, props: [{ key: "blast", rating: 3 }, { key: "maximal", rating: 0 }], equipped: false }),
     tal("Thunder Charge"), tal("Crushing Blow"), tal("Frenzy"), tal("Swift Attack")],
    "Проламывает бункеры и бронетехнику тараном, принимает противотанковый огонь на панцирь 9 AP и плюётся биоплазмой."],

  ["trygon", "Тригон", "Флот-Улей: Синапс и Чудовища", 6, "Подземное чудовище (босс)", 3, 94,
    { ws: 56, bs: 36, s: 74, t: 68, ag: 40, int: 18, per: 46, wp: 48, fel: 5, inf: 0 },
    { athletics: "master", intimidate: "master", awareness: "trained" }, 0,
    [unnat("s", 8, "Сила"), unnat("t", 6, "Стойкость"), unnat("ag", 2, "Ловкость"),
     nat(8), sizeTr(3), fear(3), INSTINCT, ACID_BLOOD(3), DARK_SIGHT,
     tr("Burrower (12) / Бурильщик (12)", "Прокладывает огромный туннель, через который в тыл врага выходят целые стаи гаунтов.", {}, 12),
     wp("Три Пары Массивных Серпо-Когтей", { damage: "2d10+12", damageType: "rending", pen: 7, props: [{ key: "tearing", rating: 0 }, { key: "razorSharp", rating: 0 }] }),
     wp("Биоэлектрический Импульс", { class: "heavy", range: 40, rof: [1, 3, 6], damage: "2d10+5", damageType: "energy", pen: 4, props: [{ key: "shocking", rating: 0 }, { key: "storm", rating: 0 }] }),
     tal("Lightning Attack"), tal("Crushing Blow"), tal("Frenzy")],
    "Взламывает землю посреди обороны, расчищает площадку биоэлектрическим разрядом и выводит подкрепления Улья из туннеля."],

  ["hivetyrant", "Тиран Улья (Hive Tyrant)", "Флот-Улей: Синапс и Чудовища", 6, "Верховный синаптический босс", 2, 105,
    { ws: 68, bs: 54, s: 68, t: 66, ag: 46, int: 62, per: 58, wp: 70, fel: 20, inf: 65 },
    { awareness: "master", athletics: "master", parry: "master", dodge: "expert", intimidate: "master", psyniscience: "master" }, 6,
    [unnat("ws", 4, "Мастерство Боя"), unnat("s", 8, "Сила"), unnat("t", 6, "Стойкость"), unnat("wp", 4, "Воля"),
     nat(9), sizeTr(2), fear(3), SYNAPSE(80), SHADOW(60), ACID_BLOOD(3), LIVING_AMMO, DARK_SIGHT,
     tr("Multiple Arms (4) / Многорукий (4)", "Четыре мощные боевые конечности.", {}, 4),
     wp("Чудовищный Костяной Меч и Биокнут", { damage: "2d10+12", damageType: "rending", pen: 9, balance: 2, props: [{ key: "razorSharp", rating: 0 }, { key: "felling", rating: 4 }, { key: "snare", rating: 2 }] }),
     wp("Тяжёлая Ядовитая Пушка", { class: "heavy", range: 150, rof: [1, 2, 0], damage: "2d10+9", damageType: "explosive", pen: 8, props: [{ key: "blast", rating: 3 }, { key: "toxic", rating: 4 }, { key: "corrosive", rating: 0 }] }),
     psy("Catalyst / Катализатор"), psy("Onslaught / Натиск"), psy("Paroxysm / Пароксизм"),
     psy("Psychic Scream / Психический Крик (Жаба)"), psy("The Horror / Кошмар"), psy("Dominion / Доминион"),
     tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Combat Master"), tal("Psy Rating")],
    "Гениальный полководец Флота-Улья: подавляет вражеских псайкеров Тенью в Варпе, ведёт стаю синапсисом и сокрушает любого чемпиона."],

  ["flyrant", "Крылатый Тиран Улья", "Флот-Улей: Синапс и Чудовища", 6, "Воздушный синаптический босс", 2, 95,
    { ws: 68, bs: 54, s: 64, t: 62, ag: 58, int: 62, per: 60, wp: 70, fel: 20, inf: 65 },
    { awareness: "master", athletics: "master", parry: "master", dodge: "master", intimidate: "master", psyniscience: "master" }, 6,
    [unnat("ws", 4, "Мастерство Боя"), unnat("s", 7, "Сила"), unnat("t", 5, "Стойкость"), unnat("ag", 4, "Ловкость"), unnat("wp", 4, "Воля"),
     nat(8), sizeTr(2), fear(3), SYNAPSE(80), SHADOW(60), LIVING_AMMO, DARK_SIGHT,
     tr("Flyer (14) / Летун (14)", "Гигантские крылья Тирана — стремительный полёт 14.", {}, 14),
     wp("Чудовищные Серпо-Когти Тирана", { damage: "2d10+11", damageType: "rending", pen: 8, props: [{ key: "razorSharp", rating: 0 }, { key: "tearing", rating: 0 }, { key: "felling", rating: 3 }] }),
     wp("Сдвоенный Пожиратель с Мозговыми Червями", { class: "heavy", range: 60, rof: [0, 4, 8], damage: "1d10+6", damageType: "rending", pen: 3, props: [{ key: "twinLinked", rating: 0 }, { key: "tearing", rating: 0 }, { key: "storm", rating: 0 }] }),
     psy("Onslaught / Натиск"), psy("Catalyst / Катализатор"), psy("Paroxysm / Пароксизм"), psy("The Horror / Кошмар"), psy("Warp Blast / Варп-Взрыв"),
     tal("Lightning Attack"), tal("Step Aside"), tal("Hard Target"), tal("Psy Rating")],
    "Пикирует на командные узлы и тяжёлые батареи, накрывает их шквалом Пожирателей и исчезает в облаках."]
];

export function tyranidEntries() {
  const out = [];
  for (const [id, name, sub, threat, role, sz, wounds, baseC, sk, pr, kit, tactics] of TYRANID_DEFS) {
    const templateId = `tyranid:${id}`;
    for (const [fid, fname, fgroup, fmod, fw, fnote] of HIVE_FLEETS) {
      const c = { ...baseC };
      for (const [k, v] of Object.entries(fmod)) c[k] = Math.max(1, (c[k] || 0) + v);
      const w = Math.max(1, wounds + fw * (threat >= 5 ? 3 : 1));
      out.push({
        id: `${templateId}:${fid}`,
        templateId, templateName: name, family: sub,
        variantLabel: fname, variantGroup: fgroup,
        name: `${name} · ${fname}`,
        faction: "Тираниды", subfaction: sub,
        folderParent: "Тираниды", folder: sub,
        role, threat, forge: true,
        tags: ["тираниды", "флот-улей", "ксеносы", id, fid, fname.toLocaleLowerCase("ru"), "Тираниды", role],
        special: fnote,
        system: {
          race: "", alignment: "heretic", size: sz,
          characteristics: CH(c),
          wounds: { value: w, max: w, critical: 0, firstAidUsed: false },
          fate: { value: threat >= 6 ? 2 : threat === 5 ? 1 : 0, max: threat >= 6 ? 2 : threat === 5 ? 1 : 0 },
          corruption: { value: 0, threshold: 0 }, insanity: { value: 0, threshold: 0 },
          skills: SK(sk),
          isPsyker: pr > 0,
          ...(pr > 0 ? { psyker: { class: "unbound", rating: pr, currentRating: pr, sustain: 0 } } : {}),
          notes: `Боевая роль: ${role}.\n\nТактика: ${tactics}\n\nФлот-Улей: ${fname} — ${fnote}\n\nПрофиль создан Кузницей Бестиария.`
        },
        kit
      });
    }
  }
  return out;
}
