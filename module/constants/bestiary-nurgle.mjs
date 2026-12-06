// module/constants/bestiary-nurgle.mjs
// Фракция «Нурглиты» для Кузницы Бестиария:
//  • «Чумная Нежить и Смертные Культы» (Threat I–V): Чумной Зомби (корбук стр. 471),
//    Чумной Бродяга / Поксволкер, Культист-Чумопоклонник, Чумной Кадильщик,
//    Чумной Монах (корбук стр. 152), Пестигор Плакальщик, Король Червей (стр. 134),
//    Отродье Нургла (стр. 461).
//  • «Гвардия Смерти (Чумные Астартес)» (Threat IV–VI, 10 ролей × 4 чумные роты):
//    Чумной Десантник (корбук стр. 116), Скверноплюй, Чумной Колун, Чумной Хирург,
//    Зловонный Носитель, Биологис-Гнилоносец, Злобный Чумной Колдун,
//    Терминатор Чумного Лорда, Терминатор Савана Смерти, Повелитель Заражения.

import { createBestiaryBuilders } from "./bestiary-builders.mjs";

const {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
} = createBestiaryBuilders({
  traitSource: "Нурглиты",
  abilitySpec: "Нургл",
  defaultWeaponSpecial: "Чумное вооружение Нургла.",
  defaultArmorType: "power",
  defaultArmorSpecial: "Сросшийся чумной доспех Гвардии Смерти.",
  natBenefit: n => `Естественная броня ${n} на всех локациях.`
});

const DISGUSTINGLY = tr("Disgustingly Resilient / Отвратительно Живучий", "−2 входящего не-святого урона (мин. 1); игнорирует штрафы от боли, Кровотечения и до 2 уровней Усталости.");
const CLOUD_FLIES = tr("Cloud of Flies / Облако Мух", "Рой чумных мух даёт −10 на стрельбу по носителю с >10 м и на тесты Восприятия рядом.");
const CONTAGION = (r = 5) => tr(`Contagion Aura (${r}) / Аура Заражения (${r})`, `В ${r} м живые смертные проходят тест T или получают 1 Усталость и риск заражения чумой.`, {}, r);
const PLAGUE_CARRIER = tr("Plague Carrier / Переносчик Чумы", "Непоглощённые раны от чумного оружия требуют тест T (−10) против болезни Нургла.");
const POX_CURSE = tr("Poxwalker Curse / Проклятие Чумного Бродяги", "Смертный, убитый атаками носителя, через 1d5 раундов поднимается как Чумной Бродяга.");

const DG_CORE = [
  tr("Nimble (10) / Проворный (10)", "Проворство 10; Чёрный Панцирь сросся с раздутой плотью.", {}, 10),
  sizeTr(1), unnat("s", 4, "Сила"), unnat("t", 6, "Стойкость"),
  tr("Gene-Seed / Геносемя", "Органы XIV Легиона: Оолитическая Почка и Благословение Отца Чумы."),
  DISGUSTINGLY, PLAGUE_CARRIER,
  tr("Undying / Неумирающий", "Игнорирует болезни, яды, кровотечение и усталость.")
];

function makeRec(id, name, sub, role, threat, race, c, wounds, sk, extra, kit, tactics, special = "") {
  return {
    id, name, faction: "Нурглиты", subfaction: sub,
    folderParent: "Нурглиты", folder: sub,
    role, threat, forge: true,
    tags: ["нургл", "нурглиты", "хаос", sub.toLocaleLowerCase("ru"), role.toLocaleLowerCase("ru"), "Нурглиты", role],
    special,
    system: {
      race, alignment: "heretic", patronGod: "nurgle", size: extra.size ?? 0,
      characteristics: CH(c),
      wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
      fate: { value: extra.fate ?? 0, max: extra.fate ?? 0 },
      corruption: { value: extra.corruption ?? 35, threshold: 0 },
      insanity: { value: 0, threshold: 0 },
      skills: SK(sk),
      ...(extra.geneSeed ? { geneSeed: extra.geneSeed } : {}),
      ...(extra.isPsyker ? { isPsyker: true, psyker: { class: "unbound", rating: extra.pr, currentRating: extra.pr, sustain: 0 } } : {}),
      notes: `Боевая роль: ${role}.\n\nТактика: ${tactics}${special ? `\n\nОсобенность: ${special}` : ""}\n\nПрофиль создан Кузницей Бестиария.`
    },
    kit
  };
}

// ── 1. Чумная Нежить и Смертные Культы (Threat I–V) ──────────────────────────
function mortalNurgleEntries() {
  const sub = "Чумная Нежить и Культы";
  return [
    makeRec("nurgle:mortal:zombie", "Чумной Зомби (Ходячий Мертвец)", sub, "Толпа нежити", 1, "human",
      { ws: 28, bs: 5, s: 32, t: 38, ag: 18, int: 5, per: 22, wp: 40, fel: 5, inf: 0 }, 13,
      { athletics: "knows" }, { corruption: 30 },
      [unnat("t", 2, "Стойкость"), tr("Undying / Неумирающий", "Не нуждается в дыхании/сне, иммунитет к ядам, болезням, боли и Страху."),
       tr("From Beyond / Не От Мира Сего", "Иммунитет к Страху, Подавлению и Безумию."),
       POX_CURSE, PLAGUE_CARRIER, dis("Чума Неверия"),
       wp("Гнилые Когти и Укус", { damage: "1d10+3", damageType: "rending", pen: 0, props: [{ key: "toxic", rating: 1 }, { key: "primitive", rating: 0 }], special: "Передаёт Чуму Неверия (корбук, стр. 471)." }),
       tal("Fearless"), tal("Die Hard")],
      "Бредёт толпой прямо на огонь, не обращая внимания на потери; давит массой и заражает живых.",
      "Корбук DoomBC, стр. 471 (Чума Неверия)."),

    makeRec("nurgle:mortal:poxwalker", "Чумной Бродяга (Поксволкер)", sub, "Толпа заражённых", 2, "human",
      { ws: 34, bs: 10, s: 36, t: 42, ag: 22, int: 12, per: 28, wp: 45, fel: 5, inf: 0 }, 16,
      { athletics: "knows", intimidate: "knows" }, { corruption: 40 },
      [unnat("t", 2, "Стойкость"), DISGUSTINGLY, POX_CURSE, PLAGUE_CARRIER,
       tr("From Beyond / Не От Мира Сего", "Иммунитет к Страху и Подавлению."),
       dis("Ходячая Оспа"),
       wp("Ржавый Инструмент и Когти", { damage: "1d10+4", damageType: "rending", pen: 1, props: [{ key: "toxic", rating: 2 }, { key: "tainted", rating: 0 }] }),
       tal("Frenzy")],
      "Улыбается сквозь раны, захлёстывает стрелков волнами и пополняет ряды за счёт павших противников.",
      "Некогда живые люди, запертые в сознании Ходячей Оспой."),

    makeRec("nurgle:mortal:cultist", "Культист-Чумопоклонник", sub, "Линейный боец", 2, "human",
      { ws: 32, bs: 32, s: 32, t: 40, ag: 26, int: 26, per: 28, wp: 36, fel: 22, inf: 10 }, 13,
      { awareness: "knows", stealth: "knows", dodge: "knows" }, { corruption: 25 },
      [CLOUD_FLIES, PLAGUE_CARRIER, dis("Вздох Смерти"),
       gun("Автоган"),
       wp("Ржавый Чумной Нож", { damage: "1d5+3", damageType: "rending", pen: 1, props: [{ key: "toxic", rating: 1 }] }),
       { pack: "armor", q: ["Флак Жилет", "Кожанка"], equipped: true },
       tal("Resistance")],
      "Прикрывает чумную нежить с дистанции, использует грязные патроны и не бежит при первых потерях."),

    makeRec("nurgle:mortal:censer", "Чумной Фанатик-Кадильщик", sub, "Штурмовик-заразитель", 3, "human",
      { ws: 40, bs: 24, s: 38, t: 46, ag: 28, int: 24, per: 30, wp: 44, fel: 24, inf: 15 }, 18,
      { athletics: "trained", intimidate: "trained", parry: "knows" }, { corruption: 45 },
      [unnat("t", 2, "Стойкость"), DISGUSTINGLY, CONTAGION(5), CLOUD_FLIES, fear(1), dis("Дыхание Нургла"),
       wp("Чумное Кадило-Цеп", { damage: "1d10+6", damageType: "impact", pen: 2, props: [{ key: "flexible", rating: 0 }, { key: "toxic", rating: 3 }, { key: "smoke", rating: 3 }], special: "Окутывает врага ядовитым дымом Нургла." }),
       { pack: "armor", q: ["Укреплённый Флак", "Флак Жилет"], equipped: true },
       tal("Frenzy"), tal("Swift Attack")],
      "Врывается в гущу боя, окутывает отряд ядовитым дымом кадила и ломает строй токсичным цепом."),

    makeRec("nurgle:mortal:monk", "Чумной Монах (Проповедник Мора)", sub, "Лидер культа", 3, "human",
      { ws: 40, bs: 30, s: 36, t: 48, ag: 28, int: 38, per: 36, wp: 52, fel: 44, inf: 28 }, 20,
      { charm: "trained", command: "trained", deceive: "trained", intimidate: "trained", medicae: "trained", awareness: "trained" },
      { corruption: 50, fate: 1 },
      [unnat("t", 2, "Стойкость"), DISGUSTINGLY, CONTAGION(5), PLAGUE_CARRIER, fear(1), dis("Гниль Нургла"),
       wp("Ржавая Коса Проповедника", { damage: "1d10+5", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
       gun("Автопистолет", { equipped: false }),
       { pack: "armor", q: ["Роба", "Флак Униформа"], equipped: true },
       tal("Air of Authority"), tal("Iron Discipline"), tal("Fearless")],
      "Ведёт проповедь разложения, удерживает культ и зомби от рассеивания и распространяет Гниль Нургла.",
      "Корбук DoomBC, стр. 152 (Чумной Монах)."),

    makeRec("nurgle:mortal:pestigor", "Пестигор Плакальщик", sub, "Ударный зверь-мутант", 4, "human",
      { ws: 48, bs: 26, s: 48, t: 54, ag: 34, int: 24, per: 38, wp: 42, fel: 18, inf: 20 }, 26,
      { athletics: "trained", intimidate: "trained", survival: "trained", parry: "knows" },
      { corruption: 55, size: 1 },
      [unnat("t", 3, "Стойкость"), unnat("s", 2, "Сила"), nat(3), sizeTr(1), fear(1), DISGUSTINGLY, PLAGUE_CARRIER,
       tr("Bestial / Зверь", "Звериные инстинкты; иммунитет к Страху ниже 3."),
       ab("Пестигор Плакальщик", "Раз за бой после непоглощённого урона снижает его до 1 и на 1 раунд удваивает свой T.b в поглощении.", 3),
       wp("Гнилая Алебарда Пестигора", { damage: "2d10+5", damageType: "rending", pen: 4, props: [{ key: "toxic", rating: 3 }, { key: "tearing", rating: 0 }] }),
       tal("Frenzy"), tal("Swift Attack"), tal("Crushing Blow")],
      "Несёт знамя чумы впереди стада, впитывает сокрушительный удар способностью Плакальщика и рубит алебардой."),

    makeRec("nurgle:mortal:wormking", "Король Червей (Червеносец)", sub, "Псайкер-мистик", 4, "human",
      { ws: 38, bs: 32, s: 38, t: 54, ag: 26, int: 46, per: 44, wp: 58, fel: 36, inf: 35 }, 24,
      { awareness: "trained", psyniscience: "expert", intimidate: "trained", deceive: "trained", logic: "knows" },
      { corruption: 65, fate: 1, isPsyker: true, pr: 4 },
      [unnat("t", 4, "Стойкость"), DISGUSTINGLY, CONTAGION(8), fear(2), dis("Гниль Нургла"),
       tr("Regeneration (2) / Регенерация (2)", "Рой личинок затягивает раны на 2 ХП в раунд.", {}, 2),
       wp("Посох Кишащего Роя", { damage: "1d10+6", damageType: "impact", pen: 3, props: [{ key: "toxic", rating: 3 }, { key: "snare", rating: 2 }] }),
       psy("Ward of Worms / Оберег Червей"), psy("Corpse Burst / Трупный Взрыв"), psy("Nurgle's Rot / Гниль Нургла"), psy("Rain of Foulness / Отвратный Дождь"),
       tal("Psy Rating"), tal("Strong Minded"), tal("Fearless")],
      "Управляет кишащей массой внутри собственного тела, взрывает трупы культистов и укрывается Оберегом Червей.",
      "Корбук DoomBC, стр. 134 (Король Червей)."),

    makeRec("nurgle:mortal:spawn", "Отродье Нургла (Chaos Spawn)", sub, "Чудовищный таран", 5, "human",
      { ws: 46, bs: 5, s: 58, t: 64, ag: 24, int: 8, per: 30, wp: 48, fel: 5, inf: 0 }, 54,
      { athletics: "trained", intimidate: "expert" }, { corruption: 95, size: 2 },
      [unnat("s", 4, "Сила"), unnat("t", 6, "Стойкость"), nat(4), sizeTr(2), fear(3),
       DISGUSTINGLY, CONTAGION(6), CLOUD_FLIES,
       tr("Regeneration (3) / Регенерация (3)", "Мутирующая плоть восстанавливает 3 Раны в раунд.", {}, 3),
       tr("From Beyond / Не От Мира Сего", "Иммунитет к Страху, Подавлению и Безумию."),
       wp("Разъедающие Щупальца и Пасть", { damage: "2d10+9", damageType: "rending", pen: 4, props: [{ key: "corrosive", rating: 0 }, { key: "toxic", rating: 4 }, { key: "tearing", rating: 0 }] }),
       dis("Гниль Нургла"), tal("Frenzy"), tal("Swift Attack"), tal("Crushing Blow")],
      "Неуправляемая гора гниющей плоти и щупалец: ломает баррикады, брызжет кислотной слизью и регенерирует раны.",
      "Корбук DoomBC, стр. 461 (Отродье Хаоса, метка Нургла).")
  ];
}

// ── 2. Гвардия Смерти — Чумные Астартес (10 ролей × 4 Чумные Роты) ───────────
const DG_COMPANIES = [
  ["unrelenting", "Неуморимые (1-я рота)", "Гвардия Смерти", { t: 3, wp: 2 }, "Несокрушимый строй терминаторов и ветеранов Осады."],
  ["inexorable",  "Неотвратимые (2-я рота)", "Гвардия Смерти", { bs: 3, s: 2 }, "Огневые валы скверноплюев и ржавой артиллерии."],
  ["apostles",    "Апостолы Заражения", "Варбанды Нургла", { wp: 4, fel: 3 }, "Фанатики чумы, ведущие орды Поксволкеров."],
  ["harbingers",  "Предвестники Тифуса", "Варбанды Нургла", { ws: 3, t: 2 }, "Разносчики Роя Разрушителя и Ходячей Оспы."]
];

function deathGuardEntries() {
  const DG_BASE = { ws: 48, bs: 46, s: 46, t: 54, ag: 34, int: 38, per: 40, wp: 48, fel: 30, inf: 35 };
  const DG_SK = { awareness: "trained", athletics: "trained", intimidate: "trained", parry: "trained", dodge: "knows" };
  const plagueArmour = arm("Чумной Силовой Доспех Mk III", 9, { bodyBonus: 1, strengthBonus: 20, maxAgility: 45, properties: ["sealed", "autoSenses"], special: "Сросшийся с плотью доспех Гвардии Смерти (+20 S, герметичен)." });
  const blightTermArmour = arm("Терминаторский Доспех Катафракт (Чумной)", 12, { bodyBonus: 2, strengthBonus: 30, maxAgility: 35, properties: ["sealed", "autoSenses"], special: "Катафракт Гвардии Смерти (+30 S, встроенная защита)." });

  // [id, name, threat, role, tactics, mod, wounds, skExtra, extra, kit]
  const roles = [
    ["plaguemarine", "Чумной Десантник", 4, "Линейный боец",
      "Медленно наступает сквозь огонь без укрытий, бьёт болтером на средней дистанции и добивает чумным ножом.",
      {}, 32, {}, {},
      [gun(["Болтер (Астартес)", "Болтер"]),
       wp("Чумной Нож", { damage: "1d10+5", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 3 }, { key: "tainted", rating: 0 }] }),
       wp("Чумная Граната", { class: "thrown", range: 15, rof: [1, 0, 0], damage: "1d10+6", damageType: "explosive", pen: 2, props: [{ key: "blast", rating: 3 }, { key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }], equipped: false }),
       plagueArmour, CLOUD_FLIES, dis("Вздох Смерти"), tal("True Grit"), tal("Fearless")]],

    ["spewer", "Чумной Десантник со Скверноплюем", 4, "Зачистка и спецвооружение",
      "Подходит вплотную под прикрытием братьев и заливает траншеи едкой чумной жижей Скверноплюя.",
      { bs: 3, t: 2 }, 34, {}, {},
      [wp("Скверноплюй (Plague Spewer)", { class: "heavy", weaponType: "flame", range: 25, rof: [1, 0, 0], damage: "2d10+5", damageType: "energy", pen: 5, clip: 20, reload: "2", props: [{ key: "spray", rating: 0 }, { key: "toxic", rating: 4 }, { key: "corrosive", rating: 0 }, { key: "linger", rating: 2 }], special: "Кислотно-чумная струя разъедает броню и отравляет воздух." }),
       wp("Чумной Нож", { damage: "1d10+5", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 3 }] }),
       plagueArmour, CLOUD_FLIES, tal("True Grit"), tal("Bulging Biceps")]],

    ["cleaver", "Чумной Десантник с Чумным Колуном", 4, "Штурмовик ближнего боя",
      "Врывается в укреплённую точку и разрубает силовую броню гигантским двуручным колуном.",
      { ws: 6, s: 6, t: 2, bs: -4 }, 36, { athletics: "expert", parry: "trained" }, {},
      [wp("Великий Чумной Колун", { damage: "2d10+7", damageType: "rending", pen: 7, balance: -1, props: [{ key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }, { key: "felling", rating: 2 }, { key: "tearing", rating: 0 }] }),
       gun(["Болт Пистолет (Астартес)", "Болт Пистолет"], { equipped: false }),
       plagueArmour, CONTAGION(4), tal("Crushing Blow"), tal("Swift Attack"), tal("True Grit")]],

    ["surgeon", "Чумной Хирург", 5, "Медик-поддержка",
      "Держится рядом с терминаторами и чемпионами, усиливает их стойкость сыворотками и извлекает геносемя павших.",
      { int: 10, t: 4, ws: 4 }, 38, { medicae: "master", logic: "trained" }, { fate: 1 },
      [wp("Тюремный Чумной Меч", { damage: "1d10+8", damageType: "rending", pen: 5, props: [{ key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
       gun(["Болт Пистолет (Астартес)", "Болт Пистолет"]),
       plagueArmour, CONTAGION(5), dis("Гниль Нургла"),
       ab("Осквернённый Нартеций", "Союзные Нурглиты в 6 м получают +1 к уменьшению урона от Отвратительно Живучего и +20 к тестам стойкости.", 4),
       tal("True Grit"), tal("Fearless"), tal("Step Aside")]],

    ["blightspawn", "Зловонный Носитель (Foul Blightspawn)", 5, "Огневая поддержка и контроль",
      "Срывает вражеские натиски тошнотворной аурой Зловония и растворяет тяжёлую технику Чумным Распылителем.",
      { bs: 6, t: 6, wp: 4 }, 40, { awareness: "expert" }, { fate: 1 },
      [wp("Чумной Распылитель (Plague Sprayer)", { class: "heavy", weaponType: "exotic", range: 30, rof: [1, 0, 0], damage: "2d10+9", damageType: "energy", pen: 8, clip: 12, reload: "3", props: [{ key: "spray", rating: 0 }, { key: "corrosive", rating: 0 }, { key: "toxic", rating: 5 }], special: "Концентрированная чумная жижа плавит керамит и плоть." }),
       plagueArmour, CONTAGION(8), fear(2), dis("Гниль Нургла"),
       ab("Омерзительное Зловоние", "Враги в 10 м не получают бонусов Натиска и бьют в ближнем бою последними в раунде.", 4),
       tal("True Grit"), tal("Bulging Biceps"), tal("Fearless")]],

    ["putrifier", "Биологис-Гнилоносец (Biologus Putrifier)", 5, "Химик-диверсант",
      "Раздаёт братьям гиперчумные гранаты и поражает цели ядовитым инъекторным пистолетом.",
      { int: 10, bs: 5, t: 4 }, 38, { medicae: "expert", techUse: "trained", awareness: "expert" }, { fate: 1 },
      [wp("Инъекторный Пистолет", { class: "pistol", weaponType: "exotic", range: 20, rof: [1, 0, 0], damage: "1d10+5", damageType: "rending", pen: 5, props: [{ key: "toxic", rating: 5 }, { key: "felling", rating: 2 }] }),
       wp("Гиперчумная Граната", { class: "thrown", range: 20, rof: [1, 0, 0], damage: "2d10+6", damageType: "explosive", pen: 4, props: [{ key: "blast", rating: 4 }, { key: "toxic", rating: 4 }, { key: "corrosive", rating: 0 }] }),
       wp("Чумной Нож", { damage: "1d10+6", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 4 }] }),
       plagueArmour, CONTAGION(6), dis("Дыхание Нургла"),
       ab("Смертоносные Смеси", "Союзные Чумные Десантники в 10 м усиливают Toxic своего оружия на +2 и гранаты получают +4 к урону.", 4),
       tal("True Grit"), tal("Fearless")]],

    ["plaguecaster", "Злобный Чумной Колдун (Malignant Plaguecaster)", 5, "Псайкер-командир",
      "Скрывает отряд Миазмами Чумы, усиливает терминаторов Гнилостной Силой и сносит строй Чумным Ветром.",
      { int: 10, wp: 16, t: 4 }, 38, { psyniscience: "master", awareness: "expert", intimidate: "expert" },
      { fate: 2, isPsyker: true, pr: 5 },
      [wp("Посох Разложения", { damage: "1d10+8", damageType: "impact", pen: 5, props: [{ key: "force", rating: 0 }, { key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
       gun(["Болт Пистолет (Астартес)", "Болт Пистолет"]),
       plagueArmour, CONTAGION(8), fear(2), dis("Гниль Нургла"),
       psy("Miasma Of Pestilence / Миазмы Чумы"), psy("Putrescent Vitality / Гнилостная Жизненная Сила"),
       psy("Plague Wind / Чумной Ветер"), psy("Nurgle's Rot / Гниль Нургла"), psy("Corpse Burst / Трупный Взрыв"),
       tal("Psy Rating"), tal("Strong Minded"), tal("Favoured by the Warp")]],

    ["blightlord", "Терминатор Чумного Лорда (Blightlord)", 5, "Тяжёлый штурмовик",
      "Телепортируется в ключевую точку и не сдвигается ни на шаг, поливая врага комби-болтером и рубя бубонным топором.",
      { ws: 8, bs: 6, s: 8, t: 8, wp: 8 }, 48, { athletics: "expert", intimidate: "expert", parry: "expert" }, { fate: 1 },
      [gun(["Шторм Болтер", "Болтер (Астартес)"]),
       wp("Бубонный Топор", { damage: "2d10+7", damageType: "rending", pen: 6, props: [{ key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }, { key: "powerField", rating: 0 }] }),
       blightTermArmour, CONTAGION(6), CLOUD_FLIES, fear(2), dis("Вздох Смерти"),
       tal("True Grit"), tal("Crushing Blow"), tal("Swift Attack"), tal("Fearless")]],

    ["deathshroud", "Терминатор Савана Смерти (Deathshroud)", 6, "Элитный телохранитель",
      "Хранит молчание и прикрывает Повелителя Заражения, сметая отряды широкими дугами Косы Человекожнеца.",
      { ws: 14, bs: 4, s: 10, t: 10, wp: 12 }, 56, { athletics: "expert", intimidate: "master", parry: "master" }, { fate: 2 },
      [wp("Коса Человекожнеца (Manreaper)", { damage: "2d10+10", damageType: "rending", pen: 8, balance: 1, props: [{ key: "powerField", rating: 0 }, { key: "toxic", rating: 4 }, { key: "razorSharp", rating: 0 }, { key: "felling", rating: 3 }], special: "Древняя коса элитной стражи Мортариона." }),
       wp("Чумная Перчатка (Plaguespurt Gauntlet)", { class: "pistol", weaponType: "flame", range: 15, rof: [1, 0, 0], damage: "1d10+6", damageType: "energy", pen: 3, props: [{ key: "spray", rating: 0 }, { key: "toxic", rating: 3 }] }),
       blightTermArmour, CONTAGION(8), CLOUD_FLIES, fear(2), dis("Гниль Нургла"),
       tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Combat Master"), tal("True Grit")]],

    ["lordcontagion", "Повелитель Заражения (Lord of Contagion)", 6, "Командир-босс",
      "Возглавляет штурм Гвардии Смерти, распространяет смертоносную ауру Даров Нургла и разрубает чемпионов Чумным Жнецом.",
      { ws: 18, bs: 6, s: 14, t: 14, wp: 16, fel: 12, inf: 25 }, 72,
      { awareness: "expert", athletics: "expert", command: "master", intimidate: "master", parry: "master" }, { fate: 3 },
      [wp("Чумной Жнец (Plaguereaper)", { damage: "2d10+12", damageType: "energy", pen: 9, props: [{ key: "powerField", rating: 0 }, { key: "toxic", rating: 4 }, { key: "corrosive", rating: 0 }, { key: "felling", rating: 4 }] }),
       blightTermArmour,
       { inline: { name: "Дар Нургла: Оберег Гнили (1-40)", type: "forcefield", img: "icons/svg/shield.svg",
         system: { shieldNature: "warp", shieldType: "dome", ratingMin: 1, ratingMax: 40, overloadThreshold: 0, isSpecialRating: false, currentRating: 0, equipped: true, status: "active", quality: "common", availability: 5, weight: 0, description: "Мистический щит разложения, защищающий чемпиона Нургла." } }, equipped: true },
       CONTAGION(12), CLOUD_FLIES, fear(3), dis("Гниль Нургла"),
       ab("Дар Заражения (Аура Босса)", "Все враги в 12 м получают 1d5 урона без брони в конце раунда, если провалят тест T (−10).", 4),
       tal("Lightning Attack"), tal("Blademaster"), tal("Air of Authority"), tal("Iron Discipline"), tal("Combat Master"), tal("True Grit")]],
  ];

  const out = [];
  for (const [rid, rname, threat, role, tactics, mod, wounds, skExtra, extra, kit] of roles) {
    const templateId = `nurgle:dg:${rid}`;
    for (const [cid, cname, cgroup, cmod, cnote] of DG_COMPANIES) {
      const c = { ...DG_BASE };
      for (const [k, v] of Object.entries(mod)) c[k] = (c[k] || 0) + v;
      for (const [k, v] of Object.entries(cmod)) c[k] = (c[k] || 0) + v;
      const rec = makeRec(
        `${templateId}:${cid}`, `${rname} · ${cname}`, "Гвардия Смерти (Чумные Астартес)", role, threat, "astartes",
        c, wounds, { ...DG_SK, ...skExtra },
        { size: 1, corruption: 70, geneSeed: { legion: "XIV", chapter: cname, lost: [] }, ...extra },
        [...DG_CORE, ...kit], tactics, cnote
      );
      rec.templateId = templateId;
      rec.templateName = rname;
      rec.family = "Гвардия Смерти (Чумные Астартес)";
      rec.variantLabel = cname;
      rec.variantGroup = cgroup;
      out.push(rec);
    }
  }
  return out;
}

export function nurgleEntries() {
  return [...mortalNurgleEntries(), ...deathGuardEntries()];
}
