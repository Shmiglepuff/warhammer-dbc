// module/constants/bestiary-daemons.mjs
// Полный реестр Демонов Варпа для Кузницы Бестиария:
//  • Все 32 официальных демона из «DoomBC: Книга Хаоса» (стр. 7–40) — выведены
//    в основную Кузницу (forge: true) с выверенными уровнями угрозы I–VI,
//    реальным psyker.rating (природа «daemonic»), активными варп-щитами и ролями
//    для генератора отрядов.
//  • +10 культовых высших/кавалерийских форм: 5 Демон-Принцев (type: "demonPrince",
//    корбук стр. 462–464), Кровокрушитель, Чумной Трутень, Искательница Слаанеш,
//    Огненная Колесница Тзинча и Осквернитель Душ (Soul Grinder).

import { BESTIARY_LIBRARY } from "./bestiary-library.mjs";
import { createBestiaryBuilders } from "./bestiary-builders.mjs";

const {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
} = createBestiaryBuilders({
  traitSource: "Книга Хаоса",
  abilitySpec: "Демоны Варпа",
  defaultWeaponType: "exotic",
  defaultWeaponDamage: "1d10+6",
  defaultWeaponPen: 4,
  defaultWeaponAvail: 5,
  defaultWeaponSpecial: "Демоническое вооружение Варпа.",
  useClip: false,
  ffImg: "icons/svg/shield.svg",
  ffOverload: 0,
  ffDesc: max => `Чародейский барьер Варпа 1–${max}.`,
  natBenefit: n => `Естественная броня ${n} на всех локациях.`
});
const DIMG = sigil => `systems/warhammer-dbc/assets/${sigil}.png`;
const DTOK = (sigil, dim = 1) => ({ width: dim, height: dim, texture: { src: DIMG(sigil) }, actorLink: false });
const daemonic = n => dTrait(`Daemonic (${n}) / Демонический (${n})`, `+${n} к T.b (игнорируется Force, Sanctified, Warp Weapon и психосилами); иммунитет к ядам и болезням.`, { charBonusStat: "t", charBonusValue: n }, n);

// Выверенные угрозы, роли, PR и щиты для всех 32 официальных демонов из Книги Хаоса (стр. 7–40).
const DAEMON_META = {
  "Фантом":               { threat: 1, role: "Мелкий демон (разведка)" },
  "Призрак":              { threat: 1, role: "Мелкий демон (диверсант)" },
  "Нурглинги":            { threat: 2, role: "Мелкий демон (рой)", disease: "Гниль Нургла" },
  "Серный Ужас":          { threat: 2, role: "Мелкий демон (стрелок)", shield: [35, "Чародейский Барьер (1-35)"] },
  "Синий Ужас":           { threat: 2, role: "Мелкий демон (стрелок)", pr: 1, shield: [35, "Чародейский Барьер (1-35)"] },
  "Фурия":                { threat: 3, role: "Низший демон (летун)" },
  "Катарт":               { threat: 3, role: "Низший демон (ближний бой)" },
  "Розовый Ужас":         { threat: 3, role: "Низший демон (колдун)", pr: 3, shield: [35, "Чародейский Барьер (1-35)"] },
  "Скакун Слаанеш":       { threat: 3, role: "Демонический зверь" },
  "Гнильная Муха":        { threat: 3, role: "Демонический зверь (летун)", disease: "Гниль Нургла" },
  "Гончая Плоти":         { threat: 3, role: "Демонический зверь (охотник)" },
  "Крикун":               { threat: 3, role: "Демонический зверь (летун)", shield: [35, "Чародейский Барьер (1-35)"] },
  "Диск Тзинча":          { threat: 3, role: "Демонический скакун", shield: [50, "Чародейский Барьер (1-50)"] },
  "Паланкин Нургла":      { threat: 3, role: "Демонический скакун", disease: "Гниль Нургла" },
  "Демонетка":            { threat: 4, role: "Низший демон (ближний бой)" },
  "Чумонос":              { threat: 4, role: "Низший демон (ближний бой)", disease: "Гниль Нургла" },
  "Кровопускатель":       { threat: 4, role: "Низший демон (ближний бой)" },
  "Изверг Слаанеш":       { threat: 4, role: "Высший зверь" },
  "Тварь Нургла":         { threat: 4, role: "Высший зверь", disease: "Гниль Нургла" },
  "Чумная Жаба":          { threat: 4, role: "Высший зверь", disease: "Гниль Нургла" },
  "Джаггернаут":          { threat: 4, role: "Высший зверь (таран)", shield: [15, "Медный Оберег Кхорна (1-15)", "deflector"] },
  "Огневик":              { threat: 4, role: "Высший зверь (стрелок)", pr: 2, shield: [35, "Чародейский Барьер (1-35)"] },
  "Возвышенный Огневик":  { threat: 5, role: "Высший зверь (элита)", pr: 4, shield: [35, "Чародейский Барьер (1-35)"] },
  "Герольд Пантеона":     { threat: 5, role: "Герольд-командир", pr: 5 },
  "Герольд Слаанеш":      { threat: 5, role: "Герольд-командир", pr: 5 },
  "Герольд Нургла":       { threat: 5, role: "Герольд-командир", pr: 5, disease: "Гниль Нургла" },
  "Герольд Кхорна":       { threat: 5, role: "Герольд-командир" },
  "Герольд Тзинча":       { threat: 5, role: "Герольд-командир", pr: 6, shield: [35, "Чародейский Барьер (1-35)"] },
  "Хранитель Секретов":   { threat: 6, role: "Высший Демон (босс)", pr: 6 },
  "Великий Нечистый":     { threat: 6, role: "Высший Демон (босс)", pr: 7, disease: "Гниль Нургла" },
  "Кровожад":             { threat: 6, role: "Высший Демон (босс)", shield: [15, "Медный Оберег Кхорна (1-15)", "deflector"] },
  "Повелитель Перемен":   { threat: 6, role: "Высший Демон (босс)", pr: 9, shield: [35, "Чародейский Барьер (1-35)"] }
};

const GOD_SUB = {
  khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", undivided: "Неделимый"
};

/** Промоция всех 32 официальных демонов из BESTIARY_LIBRARY в полноценные записи Кузницы. */
function promotedCoreDaemons() {
  return BESTIARY_LIBRARY.filter(e => e.folderParent === "Демоны Хаоса").map((entry, idx) => {
    const meta = DAEMON_META[entry.name] || { threat: 4, role: "Демон Варпа" };
    const sys = { ...(entry.system || {}) };
    if (meta.pr) {
      sys.isPsyker = true;
      sys.psyker = { class: "daemonic", rating: meta.pr, currentRating: meta.pr, sustain: 0 };
    }
    const kit = [...(entry.kit || [])];
    const hasShield = kit.some(k => k.inline?.type === "forcefield" || k.pack === "shields");
    if (meta.shield && !hasShield) {
      kit.push(dShield(meta.shield[1], meta.shield[0], "warp", meta.shield[2] || "dome"));
    }
    if (meta.disease && !kit.some(k => k.pack === "diseases")) {
      kit.push(disRef(meta.disease));
    }
    const sub = entry.folder || GOD_SUB[sys.allegiance] || "Неделимый";
    return {
      ...entry,
      id: `daemon:book:${idx}`,
      faction: "Демоны Варпа",
      subfaction: sub,
      folderParent: "Демоны Варпа",
      folder: sub,
      role: meta.role,
      threat: meta.threat,
      forge: true,
      classic: true,
      tags: ["демоны", "варп", "хаос", sub.toLocaleLowerCase("ru"), sys.rank || "daemon", "Демоны Варпа", meta.role],
      system: sys,
      kit
    };
  });
}

// ── 5 Демон-Принцев (type: "demonPrince", корбук стр. 462–464) ────────────────
function daemonPrinceEntries() {
  const CORE_DP_TRAITS = [
    daemonic(5), unnat("s", 5, "Сила"), unnat("t", 4, "Стойкость"),
    sizeTr(2), fear(3),
    dTrait("Daemonic Presence (20/20) / Демоническое Присутствие", "В 20 м смертные получают штраф к Воле."),
    dTrait("Dark Sight / Ночное Зрение", "Видит во тьме без штрафов."),
    dTrait("From Beyond / Не От Мира Сего", "Иммунитет к Страху, Подавлению и Безумию."),
    dTrait("Stuff of Nightmares / Существо из Кошмаров", "Иммунитет к ядам, вакууму, болезням и критическому кровотечению."),
    dTrait("Warp Instability / Варп-Нестабильность", "При провале боя без нанесения урона проходит тест W или получает урон стабильности."),
    dTrait("Warp Sight / Варп-Зрение", "Видит потоки Варпа, души и невидимых сущностей.")
  ];
  const defs = [
    ["undivided", "Демон-Принц Неделимого Хаоса", "Неделимый", "Chaos", 6,
      { ws: 68, bs: 54, s: 64, t: 62, ag: 52, int: 56, per: 54, wp: 66, fel: 58, inf: 75 }, 115, 5,
      [natArm(6), dTrait("Flyer (10) / Летун (10)", "Крылья Варпа — полёт 10.", {}, 10),
       dWeapon("Адский Клинок Принца", { damage: "2d10+12", damageType: "energy", pen: 8, props: [{ key: "warpWeapon", rating: 0 }, { key: "tearing", rating: 0 }, { key: "razorSharp", rating: 0 }], special: "Слит с истинной формой (Могущество Принца)." }),
       dWeapon("Когти Вознесения", { damage: "2d10+8", damageType: "rending", pen: 5, props: [{ key: "tearing", rating: 0 }] }),
       talRef("Lightning Attack"), talRef("Blademaster"), talRef("Step Aside"), talRef("Combat Master"),
       psyRef("Doombolt / Снаряд Рока"), psyRef("Warptime / Искажение Времени"), psyRef("Dark Summoning / Тёмный Призыв")],
      "Применяет полёт и варп-колдовство, разрывает построение врага и лично сокрушает чемпионов."],
    ["khorne", "Демон-Принц Кхорна", "Кхорн", "Khorne", 6,
      { ws: 78, bs: 40, s: 74, t: 68, ag: 54, int: 46, per: 54, wp: 66, fel: 46, inf: 78 }, 135, 0,
      [natArm(8), unnat("ws", 2, "Мастерство Боя"), unnat("s", 3, "Сила"),
       dTrait("Flyer (12) / Летун (12)", "Кожаные крылья Кровавого Бога — полёт 12.", {}, 12),
       dTrait("Blood for the Blood God / Кровь Богу Крови", "+20 против психосил; не ослабевает в ближнем бою."),
       dAbility("Гнев Кхорна и Неистовство", "Входит в Ярость Свободным действием; бонус Натиска даже стоя вплотную к врагу.", 4),
       dShield("Медный Оберег Кхорна (1-15)", 15, "warp", "deflector"),
       dWeapon("Топор Кровавой Жатвы", { damage: "3d10+12", damageType: "rending", pen: 9, props: [{ key: "bane", rating: 0 }, { key: "tearing", rating: 0 }, { key: "felling", rating: 4 }], special: "Кровавый артефакт Кхорна: разрубает бронетехнику и терминаторов." }),
       talRef("Lightning Attack"), talRef("Frenzy"), talRef("Crushing Blow"), talRef("Thunder Charge"), talRef("Combat Master")],
      "Врезается в самый сильный узел врага с воздуха, вызывает лидера на поединок и рубит без остановки."],
    ["nurgle", "Демон-Принц Нургла", "Нургл", "Nurgle", 6,
      { ws: 64, bs: 48, s: 66, t: 76, ag: 36, int: 54, per: 50, wp: 66, fel: 52, inf: 75 }, 155, 5,
      [natArm(7), unnat("t", 4, "Стойкость"),
       dTrait("Mockery of Life / Насмешка Над Жизнью", "Иммунитет к болезням, токсинам и Усталости."),
       dTrait("Disgustingly Resilient / Отвратительно Живучий", "−2 входящего урона (мин. 1); игнор боли."),
       dTrait("Contagion Aura (10) / Аура Заражения (10)", "В 10 м смертные проходят тест T или получают Усталость и Гниль Нургла.", {}, 10),
       dTrait("Regeneration (4) / Регенерация (4)", "Восстанавливает 4 Раны каждый раунд при успешном тесте T.", {}, 4),
       dAbility("Аура Мора и Противоестественная Стойкость", "Врагам в 20 м −10 на тесты T; Принц перебрасывает проваленные тесты T.", 4),
       dWeapon("Чумной Меч Разложения", { damage: "2d10+12", damageType: "rending", pen: 6, props: [{ key: "toxic", rating: 4 }, { key: "corrosive", rating: 0 }, { key: "tainted", rating: 0 }] }),
       dWeapon("Чумной Плевок", { class: "basic", range: 25, rof: [1, 0, 0], damage: "2d10+6", damageType: "energy", pen: 4, props: [{ key: "spray", rating: 0 }, { key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
       disRef("Гниль Нургла"),
       talRef("True Grit"), talRef("Crushing Blow"), talRef("Counter Attack"),
       psyRef("Nurgle's Rot / Гниль Нургла"), psyRef("Miasma Of Pestilence / Миазмы Чумы"), psyRef("Putrescent Vitality / Гнилостная Жизненная Сила"), psyRef("Plague Wind / Чумной Ветер")],
      "Неумолимо шагает сквозь любой огонь, ослабляет строй аурой мора и топит поле боя в болезнях."],
    ["tzeentch", "Демон-Принц Тзинча", "Тзинч", "Tzeentch", 6,
      { ws: 60, bs: 62, s: 58, t: 58, ag: 58, int: 74, per: 64, wp: 76, fel: 62, inf: 78 }, 110, 7,
      [natArm(5), unnat("wp", 4, "Воля"), unnat("int", 3, "Интеллект"),
       dTrait("Flyer (12) / Летун (12)", "Пылающие крылья Перемен — полёт 12.", {}, 12),
       dTrait("Sorcerous Barrier / Чародейский Барьер", "Защищён неперегружаемым варп-щитом."),
       dAbility("Архиколдун и Мастер Судьбы", "Перебрасывает неудачные психотесты; +3 к Феноменам за +1 PR в усиленном режиме.", 4),
       dShield("Чародейский Барьер (1-50)", 50, "warp", "dome"),
       dWeapon("Посох Изменяющего Пути", { damage: "2d10+10", damageType: "energy", pen: 8, props: [{ key: "force", rating: 0 }, { key: "warpWeapon", rating: 0 }, { key: "change", rating: 0 }] }),
       dWeapon("Варп-Пламя Принца", { class: "basic", range: 50, rof: [1, 3, 0], damage: "2d10+8", damageType: "energy", pen: 6, props: [{ key: "flame", rating: 0 }, { key: "change", rating: 0 }, { key: "warpWeapon", rating: 0 }] }),
       talRef("Favoured by the Warp"), talRef("Strong Minded"), talRef("Step Aside"),
       psyRef("Bolt of Change / Снаряд Перемен"), psyRef("Storm of Change / Шторм Перемен"), psyRef("Flicker / Мерцание"), psyRef("Warp-Flame Ward / Оберег Варп-Пламени"), psyRef("Temporal Manipulation / Темпоральная Манипуляция")],
      "Парит над полем боя, искажает вероятности, жжёт строй штормом перемен и ускользает от ответных ударов."],
    ["slaanesh", "Демон-Принц Слаанеш", "Слаанеш", "Slaanesh", 6,
      { ws: 76, bs: 54, s: 62, t: 58, ag: 74, int: 58, per: 62, wp: 66, fel: 74, inf: 76 }, 115, 5,
      [natArm(5), unnat("ag", 5, "Ловкость"), unnat("ws", 3, "Мастерство Боя"),
       dTrait("Flyer (12) / Летун (12)", "Крылья соблазна — полёт 12.", {}, 12),
       dTrait("Alluring Presence / Чарующее Присутствие", "Врагам в ауре −10 на тесты Воли и Избегания."),
       dTrait("Nimble (10) / Проворный (10)", "Атакующим по нему −A.b к попаданию.", {}, 10),
       dAbility("Чарующая Аура и Невозможно Убедительный", "Врагам в 20 м −10 на W и Избегания; перебрасывает социальные тесты.", 4),
       dWeapon("Парные Клинки Излишеств", { damage: "2d10+10", damageType: "rending", pen: 8, balance: 2, props: [{ key: "razorSharp", rating: 0 }, { key: "dreaming", rating: 0 }, { key: "tearing", rating: 0 }] }),
       dWeapon("Плеть Агонии", { range: 6, damage: "1d10+10", damageType: "rending", pen: 5, props: [{ key: "flexible", rating: 0 }, { key: "snare", rating: 2 }, { key: "shocking", rating: 0 }] }),
       talRef("Lightning Attack"), talRef("Blademaster"), talRef("Step Aside"), talRef("Ambidextrous"),
       psyRef("Lash of Submission / Плеть Подчинения"), psyRef("Hellshriek / Адский Вопль"), psyRef("Symphony of Pain / Симфония Боли"), psyRef("Hysterical Frenzy / Истерическое Безумие")],
      "Неуловимо скользит сквозь строй, парализует жертву чарующей аурой и рассекает чемпионов серией молниеносных ударов."]
  ];
  return defs.map(([alg, name, sub, sigil, threat, c, wounds, pr, kit, tactics]) => ({
    id: `daemon:prince:${alg}`,
    name, type: "demonPrince", faction: "Демоны Варпа", subfaction: sub,
    folderParent: "Демоны Варпа", folder: sub,
    role: "Демон-Принц (босс)", threat, forge: true,
    img: DIMG(sigil), prototypeToken: DTOK(sigil, 2),
    tags: ["демоны", "демон-принц", "варп", "хаос", sub.toLocaleLowerCase("ru"), "Демоны Варпа", "Демон-Принц (босс)"],
    special: "Возвышенный Демон-Принц (корбук, стр. 462–464). Ранг Высшего Демона в иерархии Варпа.",
    system: {
      alignment: "heretic", allegiance: alg, patronGod: alg, rank: "prince", form: "trueForm",
      instabilityRating: 6, isDaemon: true, isPsyker: pr > 0, size: 2,
      psyker: pr > 0 ? { class: "daemonic", rating: pr, currentRating: pr, sustain: 0 } : { class: "daemonic", rating: 0, currentRating: 0, sustain: 0 },
      characteristics: CH(c),
      wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
      corruption: { value: 100, threshold: 0 },
      infamyPoints: 4,
      skills: SK({ awareness: "expert", athletics: "expert", command: "expert", dodge: "expert", intimidate: "master", parry: "expert", psyniscience: "trained", deceive: "trained" }),
      notes: `Боевая роль: Демон-Принц (босс).\n\nТактика: ${tactics}\n\nИсточник: Корбук DoomBC (стр. 462–464) + Книга Хаоса.`
    },
    kit: [...CORE_DP_TRAITS, ...kit]
  }));
}

// ── Кавалерия Варпа, Колесница и Осквернитель Душ (5 культовых форм) ──────────
function warEngineAndCavalryDaemons() {
  const BASE_D = [
    dTrait("Dark Sight / Ночное Зрение", "Видит во тьме без штрафов."),
    dTrait("From Beyond / Не От Мира Сего", "Иммунитет к Страху, Подавлению и Безумию."),
    dTrait("Stuff of Nightmares / Существо из Кошмаров", "Иммунитет к ядам, вакууму и болезням."),
    dTrait("Warp Instability / Варп-Нестабильность", "Риск изгнания при провале боя без урона."),
    dTrait("Warp Sight / Варп-Зрение", "Видит Варп и души.")
  ];
  const defs = [
    ["bloodcrusher", "Кровокрушитель Кхорна", "Кхорн", "khorne", "Khorne", "greaterBeast", 5, "Ударная кавалерия", 2, 46, 0,
      { ws: 56, bs: 20, s: 60, t: 58, ag: 36, int: 28, per: 42, wp: 50, fel: 24, inf: 45 },
      [daemonic(4), unnat("s", 5, "Сила"), unnat("t", 2, "Стойкость"), natArm(8), sizeTr(2), fear(2),
       dTrait("Blood for the Blood God / Кровь Богу Крови", "+20 против психосил."),
       dTrait("Brutal Charge (4) / Брутальный Натиск (4)", "+4 урона при Натиске.", {}, 4),
       dShield("Медный Оберег Кхорна (1-15)", 15, "warp", "deflector"),
       dWeapon("Адский Клинок Кровопускателя", { damage: "1d10+12", damageType: "rending", pen: 7, props: [{ key: "bane", rating: 0 }, { key: "warpWeapon", rating: 0 }] }),
       dWeapon("Медный Таран Джаггернаута", { damage: "2d10+10", damageType: "impact", pen: 5, props: [{ key: "concussive", rating: 2 }, { key: "tearing", rating: 0 }] }),
       talRef("Thunder Charge"), talRef("Frenzy"), talRef("Swift Attack"), talRef("Crushing Blow")],
      "Кровопускатель верхом на бронированном Джаггернауте: сминает пехоту и баррикады на полном скаку."],
    ["plaguedrone", "Чумной Трутень Нургла", "Нургл", "nurgle", "Nurgle", "greaterBeast", 5, "Воздушная кавалерия", 2, 48, 0,
      { ws: 48, bs: 40, s: 50, t: 60, ag: 38, int: 32, per: 44, wp: 50, fel: 24, inf: 42 },
      [daemonic(4), unnat("s", 2, "Сила"), unnat("t", 4, "Стойкость"), natArm(4), sizeTr(2), fear(2),
       dTrait("Flyer (9) / Летун (9)", "Крылья Гнильной Мухи — полёт 9.", {}, 9),
       dTrait("Mockery of Life / Насмешка Над Жизнью", "Иммунитет к болезням и усталости."),
       dTrait("Cloud of Flies / Облако Мух", "−10 к стрельбе по всаднику и мухе."),
       dWeapon("Чумной Меч Всадника", { damage: "1d10+9", damageType: "rending", pen: 5, props: [{ key: "toxic", rating: 3 }, { key: "corrosive", rating: 0 }] }),
       dWeapon("Мёртвые Головы (Граната)", { class: "thrown", range: 15, rof: [1, 0, 0], damage: "1d10+6", damageType: "explosive", pen: 2, props: [{ key: "blast", rating: 3 }, { key: "toxic", rating: 3 }] }),
       dWeapon("Жало и Челюсти Гнильной Мухи", { damage: "1d10+8", damageType: "rending", pen: 3, props: [{ key: "toxic", rating: 2 }] }),
       disRef("Гниль Нургла"), talRef("Swift Attack"), talRef("True Grit")],
      "Чумонос верхом на гигантской Гнильной Мухе: облетает линию фронта, забрасывает тылы Мёртвыми Головами и вязнет в ближнем бою."],
    ["seeker", "Искательница Слаанеш", "Слаанеш", "slaanesh", "Slaanesh", "beast", 4, "Стремительная кавалерия", 1, 28, 0,
      { ws: 56, bs: 25, s: 40, t: 38, ag: 64, int: 36, per: 50, wp: 44, fel: 48, inf: 35 },
      [daemonic(3), unnat("ag", 5, "Ловкость"), sizeTr(1), fear(1),
       dTrait("Alluring Presence / Чарующее Присутствие", "Врагам −10 на тесты W и Избегания."),
       dTrait("Quadruped / Четвероногий", "Удвоенная скорость бега Скакуна."),
       dWeapon("Клешни Демонетки", { damage: "1d10+6", damageType: "rending", pen: 5, props: [{ key: "razorSharp", rating: 0 }, { key: "dreaming", rating: 0 }] }),
       dWeapon("Ядовитый Язык Скакуна", { range: 2, damage: "1d10+4", damageType: "rending", pen: 2, props: [{ key: "toxic", rating: 2 }, { key: "snare", rating: 1 }] }),
       talRef("Lightning Attack"), talRef("Step Aside"), talRef("Sprint")],
      "Демонетка верхом на Скакуне Слаанеш: преодолевает поле боя за один раунд и вырезает расчёты тяжёлого оружия и псайкеров."],
    ["chariot", "Огненная Колесница Тзинча", "Тзинч", "tzeentch", "Tzeentch", "greaterBeast", 5, "Летающая огневая платформа", 2, 52, 0,
      { ws: 44, bs: 54, s: 46, t: 50, ag: 52, int: 46, per: 52, wp: 54, fel: 36, inf: 48 },
      [daemonic(4), unnat("t", 3, "Стойкость"), natArm(4), sizeTr(2), fear(2),
       dTrait("Flyer (12) / Летун (12)", "Упряжка Крикунов несёт колесницу по воздуху (полёт 12).", {}, 12),
       dTrait("Sorcerous Barrier / Чародейский Барьер", "Неперегружаемый варп-щит 1–35."),
       dShield("Чародейский Барьер (1-35)", 35, "warp", "dome"),
       dWeapon("Синий и Розовый Огонь Возвышенного Огневика", { class: "heavy", range: 35, rof: [1, 3, 0], damage: "2d10+8", damageType: "energy", pen: 6, props: [{ key: "spray", rating: 0 }, { key: "flame", rating: 0 }, { key: "change", rating: 0 }, { key: "warpWeapon", rating: 0 }] }),
       dWeapon("Бивни Упряжки Крикунов", { damage: "2d10+7", damageType: "rending", pen: 6, props: [{ key: "razorSharp", rating: 0 }] }),
       talRef("Hip Shooting"), talRef("Hard Target")],
      "Возвышенный Огневик на парящем диске в упряжке Крикунов: выжигает укрытия варп-пламенем и таранит строй с пикирования."],
    ["soulgrinder", "Осквернитель Душ (Soul Grinder)", "Неделимый", "undivided", "Chaos", "greater", 6, "Демон-машина (босс)", 3, 145, 0,
      { ws: 58, bs: 50, s: 76, t: 74, ag: 28, int: 36, per: 46, wp: 58, fel: 24, inf: 60 },
      [daemonic(5), unnat("s", 8, "Сила"), unnat("t", 6, "Стойкость"),
       dTrait("Machine (10) / Машина (10)", "Демонический корпус Кузницы Душ: 10 AP на всех локациях, иммунитет к вакууму и ядам.", { armourAll: 10 }, 10),
       sizeTr(3), fear(3), dTrait("Auto-Stabilized / Авто-Стабилизированный", "Стреляет из тяжёлого оружия на ходу без штрафа."),
       dWeapon("Железная Клешня Кузницы Душ", { damage: "3d10+14", damageType: "rending", pen: 10, props: [{ key: "wrecker", rating: 0 }, { key: "tearing", rating: 0 }, { key: "warpWeapon", rating: 0 }] }),
       dWeapon("Автопушка «Жнец»", { class: "heavy", weaponType: "solid", range: 150, rof: [0, 3, 6], damage: "2d10+6", damageType: "impact", pen: 6, props: [{ key: "twinLinked", rating: 0 }, { key: "devastating", rating: 2 }] }),
       dWeapon("Рвота Варп-Огня", { class: "heavy", weaponType: "flame", range: 30, rof: [1, 0, 0], damage: "2d10+6", damageType: "energy", pen: 5, props: [{ key: "spray", rating: 0 }, { key: "flame", rating: 0 }, { key: "corrosive", rating: 0 }] }),
       talRef("Crushing Blow"), talRef("Thunder Charge"), talRef("Fearless")],
      "Колоссальный паукообразный демон-ходун из Кузницы Душ: ведёт подавляющий огонь «Жнецом» и разрывает бронетехнику железной клешнёй."]
  ];
  return defs.map(([id, name, sub, alg, sigil, rank, threat, role, sz, wounds, pr, c, kit, tactics]) => ({
    id: `daemon:ext:${id}`,
    name, type: "daemon", faction: "Демоны Варпа", subfaction: sub,
    folderParent: "Демоны Варпа", folder: sub,
    role, threat, forge: true,
    img: DIMG(sigil), prototypeToken: DTOK(sigil, sz >= 3 ? 3 : sz === 2 ? 2 : 1),
    tags: ["демоны", "варп", "хаос", sub.toLocaleLowerCase("ru"), id, "Демоны Варпа", role],
    special: "Расширенный профиль Демонов Варпа (Кузница Бестиария).",
    system: {
      alignment: "heretic", allegiance: alg, rank, form: "trueForm",
      instabilityRating: threat >= 6 ? 6 : 4, isDaemon: true, isPsyker: pr > 0, size: sz,
      psyker: { class: "daemonic", rating: pr, currentRating: pr, sustain: 0 },
      characteristics: CH(c),
      wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
      corruption: { value: 100, threshold: 0 },
      skills: SK({ awareness: "trained", athletics: "trained", intimidate: "expert", dodge: "knows", parry: "trained" }),
      notes: `Боевая роль: ${role}.\n\nТактика: ${tactics}\n\nПрофиль создан Кузницей Бестиария.`
    },
    kit: [...BASE_D, ...kit]
  }));
}

export function daemonEntries() {
  return [...promotedCoreDaemons(), ...daemonPrinceEntries(), ...warEngineAndCavalryDaemons()];
}
