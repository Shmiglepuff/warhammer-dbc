// module/constants/bestiary-expanded-xenos.mjs
// Расширение Кузницы Бестиария: 40 новых каноничных профилей Ксеносов и Лиг Вотанна
// (Орки +9, Тау и союзники +9, Некроны +8, Лиги Вотанна +6, Аэльдари и Арлекины +8).

import { createBestiaryBuilders } from "./bestiary-builders.mjs";
import { isAeldariBranch } from "./aeldari-branches.mjs";

const {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
} = createBestiaryBuilders({
  traitSource: "Бестиарий",
  abilitySpec: "Бестиарий",
  weaponImg: "icons/svg/sword.svg",
  weaponClassKey: "cls",
  weaponTypeKey: "wtype",
  defaultWeaponType: "exotic",
  rangeKey: "rng",
  balanceKey: "bl",
  dmgKey: "dmg",
  dmgTypeKey: "type",
  defaultWeaponSpecial: "Оружие ксеносов.",
  mapWeaponProps: true,
  armorImg: "icons/svg/shield.svg",
  defaultArmorType: "carapace"
});
const DARK_SIGHT = tr("Dark Sight / Тёмное Зрение", "Видит в темноте без штрафов.");
const REANIM = ab("Реанимационные Протоколы", "В начале хода живой металл восстанавливает 1d5 Ран; при гибели на 5+ (1d10) восстаёт с 1d10 Ранами, если тело не уничтожено полностью.", 3);
const MACHINE = n => tr(`Machine (${n}) / Машина (${n})`, `Механизм: иммунитет к ядам, болезням, удушью, вакууму и Страху; броня ${n} AP (не складывается с Natural Armour).`, { armourAll: n }, n);
const ELDAR_CORE = [
  DARK_SIGHT,
  tr("Nimble (10) / Проворный (10)", "Атакующим по нему −A.b к попаданию.", {}, 10),
  unnat("ag", 4, "Ловкость"), unnat("per", 4, "Восприятие")
];

function makeRec(id, name, faction, sub, role, threat, race, c, wounds, sk, extra, kit, tactics, special = "") {
  return {
    id, name, faction, subfaction: sub, folderParent: faction, folder: sub,
    role, threat, forge: true,
    tags: [faction.toLocaleLowerCase("ru"), sub.toLocaleLowerCase("ru"), role.toLocaleLowerCase("ru"), id.split(":")[1] || "xenos"],
    special,
    system: {
      race, alignment: isAeldariBranch(race) ? "" : (extra.alignment ?? "renegade"), size: extra.size ?? 0,
      characteristics: CH(c),
      wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
      fate: { value: extra.fate ?? 0, max: extra.fate ?? 0 },
      corruption: { value: 0, threshold: 0 }, insanity: { value: 0, threshold: 0 },
      skills: SK(sk),
      ...(extra.groupSkills ? { groupSkills: extra.groupSkills } : {}),
      ...(extra.isPsyker ? { isPsyker: true, psyker: { class: extra.psyClass || "unbound", rating: extra.pr, currentRating: extra.pr, sustain: 0 } } : {}),
      notes: `Боевая роль: ${role}.\n\nТактика: ${tactics}${special ? `\n\nОсобенность: ${special}` : ""}\n\nПрофиль создан Кузницей Бестиария.`
    },
    kit
  };
}

// ── 1. ОРКИ (+9) ─────────────────────────────────────────────────────────────
function orkEntries() {
  const f = "Орки", s = "Кланы";
  return [
    makeRec("xenos:ork:grot", "Грот (Гретчин)", f, s, "Толпа и прислуга", 1, "",
      { ws: 24, bs: 32, s: 20, t: 22, ag: 38, int: 22, per: 34, wp: 18, fel: 18, inf: 5 }, 7,
      { stealth: "trained", dodge: "knows", awareness: "knows" }, { size: -1 },
      [sizeTr(-1), DARK_SIGHT,
       wp("Грот-Бласта", { cls: "pistol", wtype: "solid", rng: 20, rof: [1, 0, 0], dmg: "1d10+2", type: "impact", pen: 0, clip: 6, props: ["unreliable"] }),
       wp("Заточка Грота", { dmg: "1d5+1", type: "rending", pen: 0, equipped: false }),
       tal("Sprint"), tal("Double Team")],
      "Прячется за спинами орков, стреляет в спину и разбегается при первых потерях."),

    makeRec("xenos:ork:stormboy", "Орк-Стормбой", f, s, "Штурмовик с роккит-ранцем", 3, "",
      { ws: 44, bs: 26, s: 44, t: 44, ag: 36, int: 20, per: 30, wp: 36, fel: 24, inf: 15 }, 20,
      { athletics: "trained", acrobatics: "trained", dodge: "knows", intimidate: "trained" }, {},
      [unnat("t", 2, "Стойкость"), nat(2), tr("Flyer (12) / Роккит-Ранец (12)", "Прыжковый ранец с риском перегрева: полёт 12 м; при двойном провале 1d10 E.", {}, 12),
       wp("Слагга (Орочий Пистолет)", { cls: "pistol", wtype: "solid", rng: 25, rof: [1, 2, 0], dmg: "1d10+4", type: "impact", pen: 0, clip: 12 }),
       wp("Чоппа", { dmg: "1d10+3", type: "rending", pen: 2 }),
       tal("Frenzy"), tal("Berserk Charge"), tal("Swift Attack")],
      "Взлетает на ревущем роккит-ранце и обрушивается на стрелков и артиллерию с неба."),

    makeRec("xenos:ork:kommando", "Орк-Коммандос", f, s, "Диверсант и засадчик", 3, "",
      { ws: 46, bs: 32, s: 44, t: 44, ag: 38, int: 26, per: 38, wp: 36, fel: 24, inf: 18 }, 21,
      { stealth: "expert", awareness: "trained", survival: "trained", security: "knows", dodge: "trained" }, {},
      [unnat("t", 2, "Стойкость"), nat(2), DARK_SIGHT,
       ab("Хитрый, но Жестокий", "+20 к Скрытности в руинах/джунглях; при атаке из засады +1d10 урона.", 2),
       wp("Слагга с Глушителем", { cls: "pistol", wtype: "solid", rng: 25, rof: [1, 2, 0], dmg: "1d10+4", type: "impact", pen: 0, clip: 12 }),
       wp("Крупный Тесак Коммандос", { dmg: "1d10+4", type: "rending", pen: 3, props: ["tearing"] }),
       wp("Стиккбомба (Орочья Граната)", { cls: "thrown", wtype: "explosive", rng: 12, rof: [1, 0, 0], dmg: "2d10+2", type: "blast", pen: 2, props: [{ key: "blast", rating: 4 }], equipped: false }),
       tal("Assassin Strike"), tal("Frenzy")],
      "Подкрадывается вплотную под видом кучи металлолома, закидывает стиккбомбами и режет расчёты."),

    makeRec("xenos:ork:mek", "Орк-Мек (Мекбой)", f, s, "Техник и полевой инженер", 3, "",
      { ws: 40, bs: 34, s: 44, t: 46, ag: 30, int: 36, per: 34, wp: 36, fel: 28, inf: 22 }, 22,
      { techUse: "expert", awareness: "trained", intimidate: "knows" }, {},
      [unnat("t", 2, "Стойкость"), nat(3), ff("Кустомное Силовое Поле Мека (1-35)", 35, "tech", "dome", "Прикрывает Мека и союзников в 4 м от стрельбы."),
       ab("Мек-Починка", "За Полное действие (Tech-Use) чинит 1d5 Структуры технике или снимает заклинивание.", 2),
       wp("Кустом Мега-Бласта", { cls: "basic", wtype: "plasma", rng: 50, rof: [1, 0, 0], dmg: "2d10+6", type: "energy", pen: 8, clip: 8, props: ["overheats", { key: "blast", rating: 2 }] }),
       wp("Силовой Гаечный Ключ", { dmg: "1d10+5", type: "impact", pen: 3, props: ["concussive"] }),
       tal("Weapon-Tech"), tal("Bulging Biceps")],
      "Прикрывает орков кустомным полем, чинит багги под огнём и палит из нестабильной мега-бласты."),

    makeRec("xenos:ork:painboy", "Орк-Пейнбой (Док)", f, s, "Полевой хирург-мясник", 4, "",
      { ws: 46, bs: 26, s: 48, t: 50, ag: 32, int: 34, per: 34, wp: 40, fel: 24, inf: 26 }, 26,
      { medicae: "expert", intimidate: "trained", parry: "knows" }, {},
      [unnat("t", 4, "Стойкость"), nat(3),
       ab("Док-Пришивание", "За Полудействие (Medicae) восстанавливает орку 1d10 Ран; провал наносит 1d5 и даёт Frenzy.", 3),
       wp("Инъектор Урти-Шприц", { dmg: "1d10+3", type: "rending", pen: 4, props: [{ key: "toxic", rating: 4 }] }),
       wp("Силовая Клешня Дока", { dmg: "2d10+6", type: "rending", pen: 7, props: ["powerField", "unwieldy"] }),
       tal("Frenzy"), tal("True Grit"), tal("Fearless")],
      "Бежит за Нобами, латает их скрепками и втыкает ядовитый шприц в уцелевших врагов."),

    makeRec("xenos:ork:flashgit", "Орк-Флеш-Гиц (Пират-Багатей)", f, s, "Тяжёлая огневая элита", 4, "",
      { ws: 46, bs: 42, s: 50, t: 50, ag: 30, int: 24, per: 34, wp: 38, fel: 32, inf: 32 }, 28,
      { awareness: "trained", intimidate: "trained", athletics: "trained" }, { size: 1 },
      [unnat("s", 2, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1), arm("Богатая «Эви Армор»", 6, { bodyBonus: 1 }),
       wp("Сназзган (Кустомная Мега-Шута)", { cls: "heavy", wtype: "solid", rng: 70, rof: [1, 4, 8], dmg: "1d10+7", type: "impact", pen: 4, clip: 60, props: ["storm", "tearing"], special: "Ослепительно блестящая пушка с кучей прицелов и дикой отдачей." }),
       wp("Пиратская Чоппа", { dmg: "1d10+4", type: "rending", pen: 3 }),
       tal("Bulging Biceps"), tal("Mighty Shot"), tal("Hip Shooting")],
      "Хвастается самым громким сназзганом в секторе и заливает позиции врага ураганным огнём."),

    makeRec("xenos:ork:meganob", "Орк-Меганоб", f, s, "Тяжёлый штурмовой терминатор", 5, "",
      { ws: 52, bs: 30, s: 58, t: 56, ag: 24, int: 24, per: 30, wp: 44, fel: 34, inf: 36 }, 40,
      { intimidate: "expert", athletics: "expert", parry: "trained" }, { size: 1, fate: 1 },
      [unnat("s", 6, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1), fear(1),
       arm("Мега-Броня Орка", 10, { armorType: "power", bodyBonus: 2, maxAgility: 30, strengthBonus: 15, special: "Огромный шагающий панцирь с гидравликой." }),
       wp("Силовая Клешня (Power Klaw)", { dmg: "2d10+10", type: "rending", pen: 9, props: ["powerField", "wrecker", "unwieldy"] }),
       wp("Комби-Шута / Скорча", { cls: "basic", wtype: "solid", rng: 45, rof: [1, 3, 6], dmg: "1d10+5", type: "impact", pen: 2, clip: 40, props: ["flame"], special: "Имеет подствольный огнемёт (15 м, 1d10+5 E, Spray, Flame)." }),
       tal("Crushing Blow"), tal("True Grit"), tal("Fearless"), tal("Bulging Biceps")],
      "Ломится сквозь перекрёстный огонь в мега-броне AP 10/12 и вскрывает танки силовой клешнёй."),

    makeRec("xenos:ork:squiggoth", "Сквиггот", f, s, "Живой осадный танк", 5, "",
      { ws: 46, bs: 10, s: 72, t: 70, ag: 22, int: 8, per: 28, wp: 42, fel: 5, inf: 0 }, 74,
      { athletics: "expert", intimidate: "master" }, { size: 3 },
      [unnat("s", 8, "Сила"), unnat("t", 6, "Стойкость"), nat(8), sizeTr(3), fear(2),
       tr("Bestial / Звериный", "Дикий колосс-зверь, ведомый погонщиками."),
       tr("Brutal Charge (6) / Брутальный Натиск (6)", "+6 урона при Натиске, сносит укрепления.", {}, 6),
       wp("Бивни и Топот Сквиггота", { rng: 3, dmg: "2d10+12", type: "impact", pen: 6, props: [{ key: "concussive", rating: 3 }, "wrecker", "reinforced"] }),
       wp("Башенная Каннон-Пушка (Хоуда)", { cls: "heavy", wtype: "explosive", rng: 150, rof: [1, 0, 0], dmg: "3d10+8", type: "blast", pen: 6, props: [{ key: "blast", rating: 5 }], equipped: false }),
       tal("Thunder Charge"), tal("Fearless"), tal("True Grit")],
      "Сметает баррикады бивнями, неся на спине платформу с орками-стрелками и пушкой."),

    makeRec("xenos:ork:warboss", "Орк-Варбосс", f, s, "Босс ВАААГХ (легендарный)", 6, "",
      { ws: 66, bs: 36, s: 68, t: 64, ag: 36, int: 30, per: 38, wp: 54, fel: 48, inf: 55 }, 62,
      { command: "master", intimidate: "master", athletics: "expert", parry: "expert", awareness: "trained" }, { size: 2, fate: 2 },
      [unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), sizeTr(2), fear(2),
       arm("Мега-Панцирь Варбосса", 10, { armorType: "power", bodyBonus: 2, strengthBonus: 10 }),
       ff("Киборг-Поле Варбосса (1-40)", 40),
       ab("Клич ВАААГХ!", "Раз за бой ревёт ВАААГХ: все орки в 30 м получают +10 WS, +10 S и Бесстрашие на 2 раунда.", 4),
       wp("Большая Силовая Клешня Варбосса", { dmg: "2d10+12", type: "rending", pen: 10, props: ["powerField", "wrecker", "tearing"] }),
       wp("Комби-Роккит Шута", { cls: "heavy", wtype: "solid", rng: 70, rof: [1, 4, 8], dmg: "1d10+6", type: "impact", pen: 3, clip: 60, props: ["storm"] }),
       wp("Боевой Сквиг-Кусака", { dmg: "1d10+6", type: "rending", pen: 4, props: ["tearing"], equipped: false }),
       tal("Lightning Attack"), tal("Crushing Blow"), tal("Battle Rage"), tal("Iron Jaw"), tal("Fearless")],
      "Врывается в центр битвы под рёв ВАААГХ, ищет сильнейшего врага и перекусывает его клешнёй.")
  ];
}

// ── 2. ТАУ И СОЮЗНИКИ (+9) ───────────────────────────────────────────────────
function tauEntries() {
  const f = "Тау";
  return [
    makeRec("xenos:tau:drone", "Тактический Дрон Тау", f, "Империя Тау", "Поддержка и щит-перехватчик", 1, "",
      { ws: 12, bs: 34, s: 15, t: 30, ag: 40, int: 24, per: 42, wp: 30, fel: 5, inf: 0 }, 10,
      { awareness: "trained", dodge: "trained" }, { size: -1 },
      [MACHINE(4), sizeTr(-1), tr("Hoverer (8) / Парящий (8)", "Антигравитационное парение 8 м.", {}, 8),
       ff("Щит-Проектор Дрона (1-45)", 45, "tech", "dome", "Может перехватить попадание по союзнику Тау в 3 м."),
       wp("Спаренный Импульсный Карабин", { cls: "basic", wtype: "exotic", rng: 60, rof: [1, 3, 0], dmg: "1d10+6", type: "energy", pen: 4, clip: 36, props: ["twinLinked", { key: "concussive", rating: 1 }] }),
       tal("Hard Target"), tal("Fearless")],
      "Летает рядом с Воинами Огня или Командиром, перехватывает смертельные выстрелы на свой щит и подавляет цели."),

    makeRec("xenos:tau:pathfinder", "Следопыт Тау (Pathfinder)", f, "Империя Тау", "Разведка и целеуказание", 3, "",
      { ws: 26, bs: 46, s: 28, t: 32, ag: 42, int: 38, per: 48, wp: 36, fel: 32, inf: 22 }, 15,
      { stealth: "expert", awareness: "expert", dodge: "trained", techUse: "trained", survival: "trained" }, {},
      [arm("Разведброня Тау", 4, { bodyBonus: 1, properties: ["sealed"] }),
       ab("Целеуказатель (Markerlight)", "За Полудействие (BS) подсвечивает цель: все союзники Тау получают +20 к стрельбе по ней и игнорируют укрытие.", 2),
       wp("Рельсовая Винтовка Тау", { cls: "heavy", wtype: "exotic", rng: 200, rof: [1, 0, 0], dmg: "2d10+8", type: "impact", pen: 9, clip: 12, props: ["accurate", "felling"] }),
       wp("Импульсный Карабин", { cls: "basic", wtype: "exotic", rng: 60, rof: [1, 2, 0], dmg: "1d10+6", type: "energy", pen: 4, clip: 24, equipped: false }),
       tal("Marksman"), tal("Deadeye Shot"), tal("Sharpshooter")],
      "Занимает высоты впереди фронта, подсвечивает тяжёлые цели маркерлайтом и выбивает офицеров рельсовой винтовкой."),

    makeRec("xenos:tau:stealth", "Боескафандр XV25 «Призрак»", f, "Империя Тау", "Скрытный диверсант", 4, "",
      { ws: 34, bs: 50, s: 44, t: 44, ag: 46, int: 40, per: 48, wp: 42, fel: 32, inf: 28 }, 24,
      { stealth: "master", awareness: "expert", dodge: "expert", techUse: "trained" }, { size: 1 },
      [sizeTr(1), arm("Стелс-Костюм XV25", 7, { armorType: "power", bodyBonus: 1, strengthBonus: 15, properties: ["sealed"] }),
       tr("Flyer (10) / Реактивный Ранец (10)", "Прыжковый маневр 10 м.", {}, 10),
       ab("Поле Искажения XV25", "Активная маскировка: +30 к Скрытности и −20 к стрельбе по костюму с дистанции >15 м.", 3),
       wp("Импульсная Скорострельная Пушка", { cls: "heavy", wtype: "exotic", rng: 70, rof: [0, 4, 8], dmg: "1d10+6", type: "energy", pen: 4, clip: 64, props: ["storm"] }),
       wp("Фузионный Бластер (Мельта Тау)", { cls: "basic", wtype: "melta", rng: 35, rof: [1, 0, 0], dmg: "2d10+10", type: "energy", pen: 12, clip: 6, props: ["melta"], equipped: false }),
       tal("Hip Shooting"), tal("Hard Target"), tal("Mighty Shot")],
      "Подбирается в невидимости в тыл врага, вскрывает броню фузионным бластером и уходит на реактивном ранце."),

    makeRec("xenos:tau:fireblade", "Кадр-Огнеклинок (Fireblade)", f, "Империя Тау", "Командир пехоты", 4, "",
      { ws: 38, bs: 54, s: 34, t: 38, ag: 40, int: 44, per: 46, wp: 48, fel: 46, inf: 40 }, 22,
      { command: "expert", awareness: "expert", dodge: "trained", parry: "trained", techUse: "trained" }, { fate: 1 },
      [arm("Усиленная Боевая Броня Тау", 7, { bodyBonus: 1, properties: ["sealed"] }),
       ab("Залп За Высшее Благо!", "За Полудействие (Command) даёт союзным Воинам Огня в 15 м +1 выстрел к полуавтоматическим залпам и переброс промахов 90+.", 3),
       wp("Импульсная Винтовка Мастера + Маркерлайт", { cls: "basic", wtype: "exotic", rng: 120, rof: [1, 3, 0], dmg: "1d10+7", type: "energy", pen: 5, clip: 36, props: ["accurate"] }),
       wp("Ритуальный Нож Бондинга", { dmg: "1d5+4", type: "rending", pen: 2 }),
       tal("Air of Authority"), tal("Iron Discipline"), tal("Deadeye Shot"), tal("Crack Shot")],
      "Стоит в центре линии Воинов Огня, корректирует огонь маркерлайтом и превращает залпы в стену плазмы."),

    makeRec("xenos:tau:broadside", "Боескафандр XV88 «Бродсайд»", f, "Империя Тау", "Противотанковая платформа", 5, "",
      { ws: 32, bs: 54, s: 56, t: 56, ag: 28, int: 40, per: 48, wp: 46, fel: 30, inf: 35 }, 38,
      { awareness: "expert", techUse: "trained", athletics: "trained" }, { size: 2 },
      [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(2),
       arm("Тяжёлый Бронекостюм XV88", 11, { armorType: "power", bodyBonus: 2, maxAgility: 35, strengthBonus: 20, properties: ["sealed"] }),
       ff("Генератор Щита XV88 (1-45)", 45),
       wp("Тяжёлая Рельсовая Пушка XV88", { cls: "heavy", wtype: "exotic", rng: 400, rof: [1, 0, 0], dmg: "3d10+12", type: "impact", pen: 14, clip: 12, props: ["felling", "wrecker", "accurate"], special: "Пробивает броню Ленд Рейдеров и сверхтяжёлой техники." }),
       wp("Умная Ракетная Система", { cls: "heavy", wtype: "explosive", rng: 150, rof: [1, 4, 0], dmg: "1d10+6", type: "blast", pen: 4, clip: 24, props: ["homing", { key: "blast", rating: 2 }], equipped: false }),
       tal("Mighty Shot"), tal("Deadeye Shot"), tal("True Grit"), tal("Bulging Biceps")],
      "Закрепляется на дальней огневой позиции и методично расстреливает танки и монстров гиперзвуковой рельсовой пушкой."),

    makeRec("xenos:tau:ethereal", "Эфирный Тау (Аун)", f, "Империя Тау", "Духовный лидер-командир", 5, "",
      { ws: 50, bs: 36, s: 34, t: 38, ag: 46, int: 54, per: 50, wp: 62, fel: 64, inf: 60 }, 24,
      { command: "master", charm: "master", scrutiny: "expert", parry: "expert", dodge: "expert" }, { fate: 2 },
      [ff("Ховер-Дрон и Поле Эфирного (1-50)", 50),
       tr("Hoverer (6) / Парящий Диск (6)", "Парит над полем боя на ховер-дроне.", {}, 6),
       ab("Призыв Стихий (Высшее Благо)", "В начале хода выбирает ауру (25 м): Зефир (+2 SPD), Камень (игнор 1 крита/усталости) или Буря (+10 BS/WS).", 4),
       wp("Клинок Почёта (Honour Blade)", { dmg: "1d10+7", type: "energy", pen: 5, bl: 2, props: ["balanced", "powerField"] }),
       tal("Air of Authority"), tal("Iron Discipline"), tal("Blademaster"), tal("Step Aside")],
      "Вдохновляет всю кадру Тау абсолютной дисциплиной; при гибели Эфирного союзные Тау проходят тест Воли −20."),

    makeRec("xenos:tau:kroot", "Круут-Карнивор", f, "Союзники Тау", "Разведчик и засадчик", 2, "",
      { ws: 44, bs: 36, s: 42, t: 38, ag: 46, int: 28, per: 46, wp: 36, fel: 22, inf: 12 }, 15,
      { stealth: "expert", survival: "expert", awareness: "trained", athletics: "trained", dodge: "trained" }, {},
      [DARK_SIGHT, tr("Fieldcraft / Лесной Охотник", "Игнорирует трудный ландшафт и получает +20 к Скрытности в лесу/руинах."),
       wp("Винтовка Круута", { cls: "basic", wtype: "solid", rng: 90, rof: [1, 0, 0], dmg: "1d10+5", type: "impact", pen: 2, clip: 12, special: "Оснащена крючьями для ближнего боя (1d10+3 R, Pen 2)." }),
       wp("Клинковые Крючья Круута", { dmg: "1d10+3", type: "rending", pen: 2, props: ["tearing"], equipped: false }),
       tal("Sprint"), tal("Furious Assault"), tal("Assassin Strike")],
      "Выслеживает врага в джунглях, даёт залп из винтовок и мгновенно бросается в рукопашную."),

    makeRec("xenos:tau:krootox", "Круутокс-Всадник", f, "Союзники Тау", "Тяжёлая кавалерия", 4, "",
      { ws: 46, bs: 38, s: 60, t: 56, ag: 30, int: 22, per: 38, wp: 38, fel: 15, inf: 16 }, 42,
      { athletics: "expert", survival: "trained", intimidate: "trained" }, { size: 2 },
      [unnat("s", 5, "Сила"), unnat("t", 4, "Стойкость"), nat(4), sizeTr(2), fear(1),
       wp("Пушка Круута (Тяжёлая)", { cls: "heavy", wtype: "solid", rng: 120, rof: [1, 2, 0], dmg: "2d10+6", type: "impact", pen: 5, clip: 16 }),
       wp("Могучие Лапы Круутокса", { dmg: "2d10+8", type: "impact", pen: 3, props: [{ key: "concussive", rating: 2 }] }),
       tal("Crushing Blow"), tal("True Grit"), tal("Bulging Biceps")],
      "Прикрывает стаи круутов тяжёлой пушкой и проламывает строй вражеской пехоты."),

    makeRec("xenos:tau:vespid", "Веспид-Жалокрыл", f, "Союзники Тау", "Крылатый бронебойный ударник", 3, "",
      { ws: 38, bs: 44, s: 38, t: 40, ag: 52, int: 28, per: 46, wp: 38, fel: 18, inf: 15 }, 16,
      { awareness: "trained", dodge: "expert", acrobatics: "trained" }, {},
      [nat(4), tr("Flyer (14) / Хитиновые Крылья (14)", "Стремительный маневренный полёт 14 м.", {}, 14), DARK_SIGHT,
       wp("Нейтронный Бластер", { cls: "basic", wtype: "exotic", rng: 45, rof: [1, 2, 0], dmg: "1d10+7", type: "energy", pen: 7, clip: 24, props: ["razorSharp"], special: "Кристаллическое излучение режет силовую броню." }),
       wp("Хитиновые Когти", { dmg: "1d10+2", type: "rending", pen: 2, equipped: false }),
       tal("Hard Target"), tal("Hip Shooting"), tal("Step Aside")],
      "Пикирует за спины тяжелобронированной пехоты и прожигает силовые доспехи нейтронным бластером.")
  ];
}

// ── 3. НЕКРОНЫ (+8) ──────────────────────────────────────────────────────────
function necronEntries() {
  const f = "Некроны";
  return [
    makeRec("xenos:necron:scarab", "Рой Каноптековых Скарабеев", f, "Каноптек", "Рой-диверсант", 2, "",
      { ws: 34, bs: 5, s: 24, t: 36, ag: 46, int: 10, per: 38, wp: 40, fel: 5, inf: 0 }, 18,
      { stealth: "trained", dodge: "trained" }, { size: 0 },
      [MACHINE(3), tr("Hoverer (8) / Парение (8)", "Левитирует над преградами.", {}, 8),
       tr("Swarm / Рой", "Уязвим к Blast/Spray, игнорирует одиночные критические эффекты."),
       wp("Энтропийные Жвалы", { dmg: "1d10+3", type: "energy", pen: 4, props: [{ key: "corrosive", rating: 2 }, "tearing"], special: "Разъедает броню (снижает AP зоны на 1 за каждое пробитие)." }),
       tal("Double Team"), tal("Fearless")],
      "Захлёстывает технику и пехоту волной, сжирая броню до голого каркаса и взрываясь по приказу Криптека."),

    makeRec("xenos:necron:flayed", "Свежеватель (Flayed One)", f, "Династии", "Кошмарный убийца", 3, "",
      { ws: 48, bs: 10, s: 44, t: 46, ag: 44, int: 18, per: 42, wp: 46, fel: 5, inf: 0 }, 22,
      { stealth: "expert", intimidate: "expert", awareness: "trained", dodge: "trained" }, {},
      [MACHINE(5), unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"), fear(2), REANIM,
       ab("Проклятие Свежевателя", "Выходит из карманного измерения прямо в тыл врага; при убийстве восстанавливает 1d5 Ран.", 3),
       wp("Когти Свежевателя", { dmg: "1d10+5", type: "rending", pen: 4, props: ["tearing", "razorSharp"] }),
       tal("Swift Attack"), tal("Frenzy"), tal("Assassin Strike")],
      "Материализуется из ниоткуда в лохмотьях содранной кожи и вырезает тыловые расчёты."),

    makeRec("xenos:necron:deathmark", "Смертознак (Deathmark)", f, "Династии", "Межпространственный снайпер", 4, "",
      { ws: 38, bs: 58, s: 44, t: 48, ag: 38, int: 36, per: 58, wp: 48, fel: 10, inf: 15 }, 24,
      { stealth: "master", awareness: "master", dodge: "trained" }, {},
      [MACHINE(6), unnat("t", 4, "Стойкость"), unnat("per", 3, "Восприятие"), REANIM,
       ab("Охотник из Гиперпространства", "Может появиться на поле боя Реакцией на высадку врага и немедленно выстрелить по отмеченной цели (+20 BS).", 4),
       wp("Синаптический Дезинтегратор", { cls: "basic", wtype: "exotic", rng: 220, rof: [1, 0, 0], dmg: "1d10+9", type: "energy", pen: 7, clip: 20, props: ["accurate", "razorSharp", "felling"] }),
       tal("Marksman"), tal("Deadeye Shot"), tal("Mighty Shot"), tal("Sharpshooter")],
      "Выжидает в гиперпространстве, помечает командира или псайкера и выжигает нервную систему одним выстрелом."),

    makeRec("xenos:necron:wraith", "Каноптековый Призрак (Wraith)", f, "Каноптек", "Фазовый охотник", 4, "",
      { ws: 54, bs: 34, s: 52, t: 54, ag: 52, int: 20, per: 48, wp: 46, fel: 5, inf: 0 }, 34,
      { acrobatics: "expert", dodge: "expert", awareness: "trained", stealth: "trained" }, { size: 1 },
      [MACHINE(6), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), unnat("ag", 3, "Ловкость"), sizeTr(1), fear(1), REANIM,
       ff("Фазовый Сдвиг Призрака (1-50)", 50, "tech", "dome", "Проходит сквозь стены и игнорирует физические препятствия."),
       wp("Порочные Когти Призрака", { dmg: "1d10+8", type: "rending", pen: 6, props: ["tearing", "razorSharp"] }),
       wp("Плети-Щупальца (Whip Coils)", { rng: 3, dmg: "1d10+5", type: "rending", pen: 3, props: ["flexible", "snare"], equipped: false }),
       tal("Lightning Attack"), tal("Step Aside"), tal("Hard Target")],
      "Проходит сквозь стены бункера в фазовом сдвиге и перерубает защитников порочными когтями."),

    makeRec("xenos:necron:praetorian", "Преторианец Триархии", f, "Триархия", "Крылатый элитный палач", 5, "",
      { ws: 56, bs: 48, s: 52, t: 54, ag: 46, int: 42, per: 48, wp: 54, fel: 28, inf: 38 }, 34,
      { awareness: "expert", parry: "expert", dodge: "trained", intimidate: "expert" }, { size: 1, fate: 1 },
      [MACHINE(7), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1), fear(1), REANIM,
       tr("Flyer (10) / Гравитационный Ранец (10)", "Полёт 10 м над полем боя.", {}, 10),
       wp("Жезл Завета (Ближний бой)", { dmg: "1d10+9", type: "energy", pen: 7, props: ["powerField", "balanced"] }),
       wp("Жезл Завета (Солнечный Импульс)", { cls: "basic", wtype: "exotic", rng: 45, rof: [1, 0, 0], dmg: "1d10+9", type: "energy", pen: 7, clip: 24, equipped: false }),
       tal("Swift Attack"), tal("Blademaster"), tal("Combat Master"), tal("Fearless")],
      "Несёт древний закон Триархии, обрушивается с воздуха и карает еретических командиров Жезлом Завета."),

    makeRec("xenos:necron:skorpekh", "Скорпех-Разрушитель", f, "Культ Разрушителей", "Трёхногий берсерк-мясорубка", 5, "",
      { ws: 58, bs: 25, s: 58, t: 56, ag: 44, int: 24, per: 44, wp: 50, fel: 5, inf: 10 }, 38,
      { athletics: "expert", parry: "trained", intimidate: "expert" }, { size: 1 },
      [MACHINE(7), unnat("s", 5, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1), fear(2), REANIM,
       wp("Гиперфазовые Молотильные Клинки", { dmg: "1d10+9", type: "energy", pen: 7, props: ["powerField", "tearing", "razorSharp"] }),
       wp("Гиперфазовый Жнец (Двуручный)", { dmg: "2d10+10", type: "energy", pen: 9, props: ["powerField", "felling", "wrecker"], equipped: false }),
       tal("Lightning Attack"), tal("Whirlwind of Death"), tal("Crushing Blow"), tal("Fearless")],
      "Несётся на трёх лезвийных ногах в гущу врага, превращая пехоту в фарш вихрем гиперфазовых клинков."),

    makeRec("xenos:necron:cryptek", "Криптек-Хрономант", f, "Династии", "Техномаг времени и пространства", 5, "",
      { ws: 40, bs: 48, s: 44, t: 48, ag: 38, int: 68, per: 54, wp: 58, fel: 24, inf: 45 }, 28,
      { techUse: "master", logic: "master", awareness: "expert", dodge: "trained" }, { fate: 1 },
      [MACHINE(6), unnat("int", 5, "Интеллект"), unnat("t", 4, "Стойкость"), REANIM,
       ff("Хронометрон (1-55)", 55, "tech", "dome", "Замедляет летящие снаряды вокруг Криптека и его отряда."),
       ab("Хроно-Сдвиг", "За Полудействие (Tech-Use) даёт союзнику Некрону переброс уклонения/Реанимации или накладывает −20 Ag на врага в 25 м.", 4),
       wp("Эонный Посох (Aeonstave)", { cls: "basic", wtype: "exotic", rng: 60, rof: [1, 0, 0], dmg: "2d10+7", type: "energy", pen: 7, props: [{ key: "blast", rating: 3 }, { key: "concussive", rating: 2 }], special: "Замораживает время в точке попадания." }),
       wp("Посох Криптека (Ближний бой)", { dmg: "1d10+6", type: "energy", pen: 5, props: ["powerField"], equipped: false }),
       tal("Weapon-Tech"), tal("Strong Minded"), tal("Fearless")],
      "Управляет потоком времени на поле боя, усиливает Реанимацию и держит врагов в темпоральном стазисе."),

    makeRec("xenos:necron:overlord", "Владыка Некронов (Оверлорд)", f, "Династии", "Повелитель Династии (босс)", 6, "",
      { ws: 62, bs: 54, s: 58, t: 62, ag: 40, int: 56, per: 52, wp: 64, fel: 46, inf: 65 }, 54,
      { command: "master", intimidate: "master", parry: "master", awareness: "expert", techUse: "expert" }, { size: 1, fate: 2 },
      [MACHINE(9), unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), sizeTr(1), fear(2), REANIM,
       ff("Фазовый Сместитель Оверлорда (1-55)", 55),
       ab("Сфера Воскрешения", "Раз за бой активирует Сферу: все павшие Некроны в 20 м немедленно проходят Реанимацию с +3 к броску.", 4),
       ab("Моя Воля Свершится", "За Полудействие даёт одному отряду Некронов +15 к WS/BS до следующего хода.", 4),
       wp("Боевая Коса (Warscythe)", { dmg: "2d10+11", type: "energy", pen: 10, props: ["powerField", "felling", "wrecker"] }),
       wp("Стрела Тахиона (Однозарядная)", { cls: "basic", wtype: "exotic", rng: 500, rof: [1, 0, 0], dmg: "4d10+12", type: "energy", pen: 16, clip: 1, props: ["accurate", "wrecker"], equipped: false }),
       tal("Lightning Attack"), tal("Blademaster"), tal("Combat Master"), tal("Iron Discipline"), tal("Fearless")],
      "Несокрушимый владыка гробницы: воскрешает легион Сферой, пробивает броню тахионовой стрелой и рубит Боевой Косой.")
  ];
}

// ── 4. ЛИГИ ВОТАННА (+6) ─────────────────────────────────────────────────────
function votannEntries() {
  const f = "Лиги Вотанна", s = "Великие Лиги";
  const KIN_TRAITS = [
    tr("Dense Musculature / Плотная Мускулатура", "+2 к S.b при переноске тяжестей и сопротивлении сбиванию с ног (Sturdy)."),
    ab("Око Предков (Жетон Обиды)", "Против врага, убившего Кина в этом бою, получает +10 к попаданию и +2 к урону.", 2)
  ];
  return [
    makeRec("xenos:votann:hearthkyn", "Воин Очага (Hearthkyn)", f, s, "Линейная тяжёлая пехота", 3, "",
      { ws: 38, bs: 42, s: 40, t: 44, ag: 30, int: 38, per: 38, wp: 42, fel: 32, inf: 22 }, 16,
      { awareness: "trained", techUse: "trained", athletics: "trained", dodge: "knows" }, { alignment: "loyalist" },
      [...KIN_TRAITS, arm("Броня Пустоты Кинов", 6, { bodyBonus: 1, properties: ["sealed"], special: "Герметичная броня пустоты с вокс-линком." }),
       wp("Автох-Болтер Кинов", { cls: "basic", wtype: "bolt", rng: 90, rof: [1, 3, 0], dmg: "1d10+6", type: "blast", pen: 4, clip: 24, props: ["tearing", "reliable"] }),
       wp("Ионный Бластер", { cls: "basic", wtype: "exotic", rng: 70, rof: [1, 2, 0], dmg: "1d10+7", type: "energy", pen: 5, clip: 20, equipped: false }),
       wp("Плазменный Нож Кинов", { dmg: "1d5+4", type: "energy", pen: 3, equipped: false }),
       tal("Rapid Reload"), tal("True Grit")],
      "Наступает плотным строем в броне пустоты, методично выбивая отмеченные жетоном обиды цели."),

    makeRec("xenos:votann:pioneer", "Пионер Гернкиров (Hernkyn)", f, s, "Разведчик-следопыт", 3, "",
      { ws: 38, bs: 46, s: 40, t: 44, ag: 38, int: 40, per: 46, wp: 42, fel: 34, inf: 24 }, 17,
      { awareness: "expert", survival: "expert", stealth: "trained" }, { alignment: "loyalist", groupSkills: { operate: [{ specialty: "Наземный", rank: "expert", char: "ag", cost: 0, total: 0 }] } },
      [...KIN_TRAITS, arm("Плащ и Броня Гернкира", 5, { properties: ["sealed"] }),
       wp("Болтерный Дробовик Кинов", { cls: "basic", wtype: "bolt", rng: 40, rof: [1, 2, 0], dmg: "1d10+6", type: "blast", pen: 3, clip: 12, props: ["scatter", "tearing"] }),
       wp("Магна-Рельсовый Карабин", { cls: "basic", wtype: "exotic", rng: 140, rof: [1, 0, 0], dmg: "2d10+7", type: "impact", pen: 8, clip: 8, props: ["accurate"], equipped: false }),
       tal("Marksman"), tal("Hip Shooting"), tal("Hard Target")],
      "Обходит фланги на магна-койл байке, отмечает цели развед-сканерами и бьёт с короткой дистанции."),

    makeRec("xenos:votann:beserk", "Берсерк Хтонцев (Cthonian Beserk)", f, s, "Кибернетический штурмовик", 4, "",
      { ws: 50, bs: 26, s: 52, t: 52, ag: 36, int: 28, per: 34, wp: 50, fel: 22, inf: 20 }, 26,
      { athletics: "expert", intimidate: "expert", parry: "trained" }, { alignment: "loyalist" },
      [...KIN_TRAITS, unnat("s", 3, "Сила"), unnat("t", 4, "Стойкость"), nat(3),
       ab("Кибер-Стимуляторы Хтона", "Игнорирует Усталость; при получении смертельного урона успевает нанести ещё 1 бесплатную атаку в ближнем бою.", 3),
       wp("Тяжёлый Плазменный Топор", { dmg: "2d10+7", type: "energy", pen: 7, props: ["powerField", "unwieldy"] }),
       wp("Сотрясающий Молот Хтона", { dmg: "2d10+9", type: "impact", pen: 6, props: [{ key: "concussive", rating: 3 }, "wrecker"], equipped: false }),
       tal("Frenzy"), tal("Crushing Blow"), tal("Fearless"), tal("Die Hard")],
      "Врывается в укрепления под действием аугментаций и разносит бронепереборки сотрясающим молотом."),

    makeRec("xenos:votann:ironmaster", "Железный Мастер Брокиров", f, s, "Инженер и техно-поддержка", 4, "",
      { ws: 42, bs: 48, s: 48, t: 48, ag: 30, int: 56, per: 46, wp: 48, fel: 36, inf: 36 }, 24,
      { techUse: "master", logic: "expert", awareness: "expert", command: "trained" }, { alignment: "loyalist", fate: 1 },
      [...KIN_TRAITS, unnat("t", 2, "Стойкость"),
       arm("Экзо-Каркас Брокира", 8, { armorType: "power", bodyBonus: 1, strengthBonus: 10, properties: ["sealed"] }),
       ab("Кузнечный Ремонт Брокира", "За Полудействие (Tech-Use) восстанавливает 1d5 Структуры технике/экзоброне и даёт +10 BS отряду.", 3),
       wp("Гравитонная Винтовка Брокира", { cls: "heavy", wtype: "exotic", rng: 70, rof: [1, 2, 0], dmg: "2d10+6", type: "impact", pen: 8, clip: 12, props: [{ key: "concussive", rating: 2 }, "haywire"] }),
       wp("Гравитонный Молот", { dmg: "2d10+8", type: "impact", pen: 7, props: ["powerField", "wrecker"] }),
       tal("Weapon-Tech"), tal("Technical Knock"), tal("Bulging Biceps")],
      "Поддерживает технику и Железнокинов в бою, поражая вражеские машины гравитонным оружием."),

    makeRec("xenos:votann:hearthguard", "Эйнхир-Страж Очага", f, s, "Экзо-терминаторская элита", 5, "",
      { ws: 52, bs: 50, s: 52, t: 54, ag: 32, int: 42, per: 44, wp: 52, fel: 36, inf: 38 }, 32,
      { awareness: "expert", parry: "expert", athletics: "trained", intimidate: "trained" }, { alignment: "loyalist", size: 1, fate: 1 },
      [...KIN_TRAITS, unnat("s", 3, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1),
       arm("Экзо-Броня Эйнхира", 10, { armorType: "power", bodyBonus: 2, maxAgility: 40, strengthBonus: 15, properties: ["sealed"] }),
       wp("Волкитный Дезинтегратор Эйнхира", { cls: "basic", wtype: "exotic", rng: 60, rof: [1, 3, 0], dmg: "1d10+8", type: "energy", pen: 5, clip: 24, props: ["tearing", "flame"] }),
       wp("Сотрясающая Перчатка Эйнхира", { dmg: "2d10+8", type: "impact", pen: 8, props: ["powerField", { key: "concussive", rating: 2 }] }),
       wp("Наплечный Гранатомёт", { cls: "basic", wtype: "explosive", rng: 45, rof: [1, 2, 0], dmg: "1d10+5", type: "blast", pen: 2, props: [{ key: "blast", rating: 3 }], equipped: false }),
       tal("Swift Attack"), tal("Crushing Blow"), tal("True Grit"), tal("Fearless")],
      "Телепортируется в ключевую точку в непробиваемой экзо-броне AP 10/12 и сметает вражескую элиту."),

    makeRec("xenos:votann:kahl", "Каль Лиг Вотанна (Kâhl)", f, s, "Верховный командир Клятвенного Отряда", 5, "",
      { ws: 56, bs: 54, s: 52, t: 54, ag: 36, int: 50, per: 50, wp: 58, fel: 52, inf: 54 }, 36,
      { command: "master", awareness: "expert", parry: "expert", intimidate: "expert", techUse: "trained" }, { alignment: "loyalist", size: 1, fate: 2 },
      [...KIN_TRAITS, unnat("s", 3, "Сила"), unnat("t", 4, "Стойкость"), sizeTr(1),
       arm("Командная Броня Каля", 9, { armorType: "power", bodyBonus: 1, strengthBonus: 10, properties: ["sealed"] }),
       ff("Рампеарт-Гребень (1-50)", 50, "tech", "dome", "Прикрывает Каля и телохранителей силовым куполом."),
       ab("Мрачная Эффективность", "Раз в раунд вешает Жетон Обиды на видимого врага: вся Лига получает +10 к атакам и +2 урона по нему.", 4),
       wp("Массовый Молот / Силовой Топор Каля", { dmg: "2d10+9", type: "energy", pen: 8, props: ["powerField", "felling"] }),
       wp("Автох-Комбиболтер Каля", { cls: "basic", wtype: "bolt", rng: 90, rof: [1, 3, 0], dmg: "1d10+7", type: "blast", pen: 5, clip: 24, props: ["tearing", "accurate"] }),
       tal("Air of Authority"), tal("Iron Discipline"), tal("Blademaster"), tal("Combat Master"), tal("Fearless")],
      "Координирует весь Клятвенный Отряд, раздаёт Жетоны Обиды и возглавляет решающий штурм.")
  ];
}

// ── 5. АЭЛЬДАРИ И АРЛЕКИНЫ (+8) ──────────────────────────────────────────────
function aeldariExpandedEntries() {
  return [
    makeRec("xenos:ael:hawk", "Парящий Ястреб (Swooping Hawk)", "Аэльдари", "Аспектные Воины", "Крылатый перехватчик", 4, "azuriane",
      { ws: 44, bs: 52, s: 34, t: 34, ag: 58, int: 38, per: 50, wp: 42, fel: 34, inf: 26 }, 18,
      { acrobatics: "expert", dodge: "expert", awareness: "expert" }, { alignment: "" },
      [...ELDAR_CORE,
       arm("Броня Пикирующего Ястреба", 5, { armorType: "aspect", bodyBonus: 1, properties: ["aspect", "protective", "sealed", "void", "wraithboneRegen"] }),
       tr("Flyer (14) / Спектральные Крылья (14)", "Стремительный маневренный полёт 14 м.", {}, 14),
       wp("Лазбластер Пикирующих Ястребов", { cls: "basic", wtype: "laser", rng: 150, rof: [1, 4, 8], dmg: "1d10+5", type: "energy", pen: 4, clip: 120, reload: "1", props: ["aspect", "carbine", "eldarPrecise", { key: "proven", rating: 3 }, "veryReliable"] }),
       wp("Набор Гранат Пикирующих Ястребов (Солнечная Вспышка)", { cls: "launcher", wtype: "launcher", rng: 50, rof: [1, 0, 0], dmg: "2d10+7", type: "energy", pen: 5, clip: 3, reload: "1", props: ["aspect", "compact", "independent", { key: "blast", rating: 5 }, { key: "devastating", rating: 1 }, { key: "storm", rating: 2 }], equipped: false }),
       tal("Hard Target"), tal("Hip Shooting"), tal("Step Aside")],
      "Пролетает над строем врага, сбрасывая гранаты Солнечной Вспышки, и осыпает пехоту шквалом лазерного огня."),

    makeRec("xenos:ael:dragon", "Огненный Дракон (Fire Dragon)", "Аэльдари", "Аспектные Воины", "Охотник на бронетехнику", 4, "azuriane",
      { ws: 46, bs: 54, s: 36, t: 38, ag: 48, int: 38, per: 46, wp: 46, fel: 32, inf: 28 }, 20,
      { awareness: "trained", dodge: "trained", athletics: "trained", techUse: "knows" }, { alignment: "" },
      [...ELDAR_CORE,
       arm("Броня Огненного Дракона", 7, { armorType: "aspect", bodyBonus: 1, maxAgility: 60, properties: ["aspect", "hard", "protective", "sealed", "stealthed", "void", "wraithboneRegen"], special: "Жаростойкая аспектная броня Огненных Драконов (7/8/7/7)." }),
       wp("Фузионная Винтовка (Fusion Gun)", { cls: "basic", wtype: "fusion", rng: 30, rof: [1, 0, 0], dmg: "2d10+14", type: "energy", pen: 15, clip: 15, props: ["flame", "imprecise", "melta", "reliable"] }),
       wp("Фузионный Диск (Fusion Disc)", { cls: "thrown", wtype: "grenade", rng: 5, rof: [1, 0, 0], dmg: "6d10", type: "energy", pen: 25, props: ["aspect", { key: "blast", rating: 4 }, "melta"], equipped: false }),
       tal("Mighty Shot"), tal("Deadeye Shot"), tal("Resistance"), tal("True Grit")],
      "Выходит на ближнюю дистанцию к танкам и дредноутам и испаряет их броню фузионным лучом и фузионными дисками."),

    makeRec("xenos:ael:reaper", "Тёмный Жнец (Dark Reaper)", "Аэльдари", "Аспектные Воины", "Дальнобойная ракетная элита", 4, "azuriane",
      { ws: 42, bs: 58, s: 38, t: 38, ag: 42, int: 40, per: 54, wp: 48, fel: 28, inf: 30 }, 20,
      { awareness: "expert", dodge: "trained" }, { alignment: "" },
      [...ELDAR_CORE,
       arm("Броня Тёмного Жнеца", 8, { armorType: "aspect", maxAgility: 45, properties: ["aspect", "hard", "protective", "sealed", "stealthed", "void", "wraithboneRegen"], special: "Стабилизирующие захваты для стрельбы без штрафов (8/8/8/8)." }),
       ab("Дальномер Жнеца", "Игнорирует штрафы укрытия и движения цели при стрельбе из пусковой установки; +40 на тесты Arcing.", 3),
       wp("Ракетница Жнеца (Звёздный Выстрел)", { cls: "launcher", wtype: "launcher", rng: 350, rof: [1, 2, 3], dmg: "3d10+12", type: "energy", pen: 9, clip: 15, reload: "4", props: ["aspect", "antiAir", "arcing", "imprecise", "reliable", { key: "concussive", rating: 3 }, { key: "proven", rating: 4 }] }),
       wp("Ракетница Жнеца (Звёздный Рой)", { cls: "launcher", wtype: "launcher", rng: 350, rof: [1, 2, 3], dmg: "2d10+4", type: "energy", pen: 2, clip: 15, reload: "4", props: ["aspect", "antiAir", "arcing", "imprecise", "reliable", { key: "blast", rating: 3 }, { key: "devastating", rating: 1 }, { key: "storm", rating: 4 }], equipped: false }),
       tal("Marksman"), tal("Deadeye Shot"), tal("Crack Shot"), tal("Bulging Biceps")],
      "Удерживает господствующую высоту и методично стирает тяжёлую пехоту и бронетехнику с 350 метров."),

    makeRec("xenos:ael:spider", "Паук Варпа (Warp Spider)", "Аэльдари", "Аспектные Воины", "Телепортирующийся штурмовик", 4, "azuriane",
      { ws: 48, bs: 54, s: 36, t: 36, ag: 54, int: 42, per: 48, wp: 48, fel: 32, inf: 30 }, 20,
      { acrobatics: "expert", dodge: "expert", awareness: "trained", stealth: "trained" }, { alignment: "" },
      [...ELDAR_CORE,
       arm("Броня Варп-Паука", 7, { armorType: "aspect", bodyBonus: 1, maxAgility: 45, properties: ["aspect", "hard", "protective", "sealed", "void", "wraithboneRegen"] }),
       ab("Генератор Варп-Прыжка", "За Движение совершает короткий прыжок через Варп до 24 м, игнорируя любые стены и зоны контроля.", 4),
       wp("Смертопряд (Death Spinner)", { cls: "basic", wtype: "monofilament", rng: 40, rof: [1, 3, 0], dmg: "1d10+8", type: "rending", pen: 5, clip: 30, props: ["aspect", "eldarRazorSharp", "linger", { key: "monofilament", rating: 3 }, "spray", "tearing", "reliable"], special: "Облако мономолекулярной нити, разрезающее жертву при движении." }),
       tal("Hip Shooting"), tal("Hard Target"), tal("Step Aside"), tal("Fearless")],
      "Прыгает через Варп за спину отряду, накрывает его облаком мономолекулярных нитей и исчезает до ответного огня."),

    makeRec("xenos:ael:wraithguard", "Призрачный Страж (Wraithguard)", "Аэльдари", "Призрачное Воинство", "Тяжёлый психокостяной конструкт", 5, "azuriane",
      { ws: 46, bs: 50, s: 60, t: 62, ag: 30, int: 28, per: 40, wp: 54, fel: 15, inf: 0 }, 40,
      { awareness: "trained", parry: "trained" }, { alignment: "", size: 1 },
      [unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), unnat("wp", 6, "Воля"), nat(9), sizeTr(1), fear(1),
       tr("Warp Sight / Варп-Зрение", "Ориентируется в материальном мире через душу и Варп-зрение."),
       tr("From Beyond / Душа в Камне", "Иммунитет к Страху, ядам, болезням, удушью и усталости."),
       ab("Конструкт Войны", "При гибели проходит тест W+10 — при успехе совершает предсмертную атаку. В начале хода восстанавливает 1d5 Структуры/Ран и 1d5 AP; игнорирует трудный ландшафт.", 4),
       wp("Призрачная Пушка (Wraithcannon)", { cls: "heavy", wtype: "exotic", rng: 60, rof: [1, 0, 0], dmg: "3d10", type: "blast", pen: 25, props: [{ key: "distortion", rating: 3 }, "grav", "graviton", { key: "haywire", rating: 3 }, "inaccurate", "imprecise", { key: "rad", rating: 10 }], special: "Де-оружие (Rad 2d10): открывает микроразрыв в Варп внутри цели; выживший получает эффект Перемещённый. Работает только в руках призрачного конструкта." }),
       wp("Рука Призрачного Стража", { rng: 2, dmg: "1d10", type: "impact", pen: 0, bl: -2, props: ["reinforced"], special: "Естественное оружие конструкта (с S.b 12 даёт 1d10+12 I(Cr)).", equipped: false }),
       tal("Fearless"), tal("True Grit"), tal("Mighty Shot")],
      "Неумолимо шагает под шквальным огнём, пока Призрачная Пушка разрывает танки и терминаторов микроразрывами в Варп."),

    makeRec("xenos:ael:wraithlord", "Призрачный Лорд (Wraithlord)", "Аэльдари", "Призрачное Воинство", "Колоссальный дух-шагоход (босс)", 6, "azuriane",
      { ws: 58, bs: 54, s: 75, t: 74, ag: 36, int: 38, per: 46, wp: 62, fel: 20, inf: 0 }, 76,
      { awareness: "expert", parry: "expert", athletics: "expert", intimidate: "expert" }, { alignment: "", size: 2, fate: 1 },
      [unnat("s", 8, "Сила"), unnat("t", 8, "Стойкость"), unnat("wp", 6, "Воля"), nat(12), sizeTr(2), fear(2),
       tr("Warp Sight / Варп-Зрение", "Всегда находится в рассудке и ориентируется в пространстве без штрафов."),
       tr("From Beyond / Древний Герой в Психокости", "Иммунитет к Страху, ядам, усталости и ментальному контролю."),
       ab("Конструкт Великой Войны", "При гибели проходит тест W+10 — при успехе совершает предсмертную атаку. В начале хода восстанавливает 1d5 Структуры/Ран и 1d5 AP; игнорирует трудный ландшафт; +1 Очко Судьбы.", 4),
       wp("Призрачное Копьё (Ghostspear / Глефа Лорда)", { rng: 11, dmg: "2d10+9", type: "energy", pen: 4, bl: 1, props: [{ key: "felling", rating: 4 }, "powerField", "reinforced"], special: "С S.b 15 даёт 2d10+24 E; считается на +1 Размера больше (3); может входить в Прикрывающую Стойку и Частокол одновременно." }),
       wp("Сияющее Копьё (Bright Lance)", { cls: "heavy", wtype: "laser", rng: 800, rof: [1, 0, 0], dmg: "5d10+10", type: "energy", pen: 15, props: ["eldarPrecise", { key: "proven", rating: 5 }, "throughShot"], equipped: false }),
       wp("Сдвоенная Сюрикен Катапульта", { cls: "basic", wtype: "shuriken", rng: 120, rof: [1, 4, 8], dmg: "1d10+4", type: "rending", pen: 4, clip: 240, reload: "1", props: ["carbine", "eldarRazorSharp", { key: "extreme", rating: 9 }, "inaccurate", "reliable", { key: "storm", rating: 3 }, "twinLinked"], equipped: false }),
       wp("Рука Призрачного Лорда", { rng: 3, dmg: "2d10", type: "impact", pen: 0, bl: -2, props: ["reinforced"], special: "Естественное оружие Призрачного Лорда (с S.b 15 даёт 2d10+15 I(Cr)).", equipped: false }),
       tal("Crushing Blow"), tal("Swift Attack"), tal("Blademaster"), tal("Fearless")],
      "Возвышается над полем боя, выжигая танки Сияющим Копьём и разрубая дредноутов призрачным копьём."),

    makeRec("xenos:harl:shadowseer", "Провидец Теней (Shadowseer)", "Арлекины", "Труппа Цегораха", "Мастер иллюзий и псайкер", 5, "harlequin",
      { ws: 58, bs: 52, s: 36, t: 38, ag: 66, int: 54, per: 58, wp: 66, fel: 54, inf: 48 }, 28,
      { psyniscience: "master", acrobatics: "expert", dodge: "master", deceive: "master", awareness: "expert" },
      { alignment: "", fate: 2, isPsyker: true, pr: 6, psyClass: "bound" },
      [...ELDAR_CORE, unnat("wp", 4, "Воля"),
       arm("Голокостюм (Dathedi) и Маска Секретов", 3, { armorType: "mesh", properties: ["protective", "stealthed", "sealed", "void", "wraithboneRegen"] }),
       ff("Голо-Костюм Арлекина (1-55)", 55, "technological", "dome", "Рассыпает силуэт в вихрь зеркальных осколков."),
       ab("Завеса Слёз", "Противники дальше 18 м не могут выбирать Провидца и его труппу целью стрельбы (тест Per −20).", 4),
       wp("Посох Туманов (Miststave)", { rng: 4, dmg: "1d10+4", type: "impact", pen: 3, bl: 2, props: [{ key: "extreme", rating: 6 }, { key: "felling", rating: 4 }, "force", "powerField", "reinforced"], special: "Best.Q психофокус; за Полудействие центрирует на себе галлюциногенный шаблон; смотрящий на владельца получает Hallucinogenic (0)." }),
       wp("Галлюциногенный Гранатомёт (Creidann)", { cls: "launcher", wtype: "launcher", rng: 50, rof: [1, 2, 4], dmg: "0", type: "impact", pen: 0, clip: 36, reload: "10", props: ["imprecise", "twinLinked", { key: "blast", rating: 8 }, { key: "hallucinogenic", rating: 5 }], special: "Заряжен Гранатами Смеха Арлекина (Blast 8, Hallucinogenic 5); стреляет из двух стволов; игнорирует фильтры ниже Best.Q.", equipped: false }),
       psy("Mind War / Война Умов"), psy("Conceal / Сокрытие"), psy("Terrify / Ужас"),
       tal("Psy Rating"), tal("Strong Minded"), tal("Step Aside"), tal("Hard Target")],
      "Укрывает труппу иллюзиями, сводит врагов с ума галлюциногеном и крушит психику командиров."),

    makeRec("xenos:harl:master", "Мастер Труппы (Troupe Master)", "Арлекины", "Труппа Цегораха", "Хореограф смерти (босс)", 6, "harlequin",
      { ws: 72, bs: 60, s: 40, t: 40, ag: 74, int: 50, per: 58, wp: 60, fel: 58, inf: 52 }, 34,
      { acrobatics: "master", dodge: "master", parry: "master", command: "expert", charm: "expert" }, { alignment: "", fate: 2 },
      [...ELDAR_CORE, unnat("ws", 5, "Мастерство Боя"), unnat("ag", 5, "Ловкость"),
       arm("Голокостюм (Dathedi) и Ложное Лицо", 3, { armorType: "mesh", properties: ["protective", "stealthed", "sealed", "void", "wraithboneRegen"] }),
       ff("Голо-Костюм Хореографа (1-60)", 60, "technological", "dome"),
       ab("Хореограф Войны", "Союзные Арлекины в 15 м перебрасывают провалы на урон и получают +10 WS.", 4),
       wp("Силовой Меч Арлекинов (Клинок Цегораха)", { rng: 4, dmg: "1d10+5", type: "energy", pen: 9, bl: 2, props: ["duelingWeapon", "eldarPrecise", { key: "felling", rating: 6 }, "powerField", "reinforced", "stepByStep"], special: "В руках Арлекина парирует Flexible-оружие как обычное; Proven (9→4) и +1d10 по сочленениям." }),
       wp("Фузионный Пистолет Арлекинов", { cls: "pistol", wtype: "fusion", rng: 30, rof: [1, 2, 3], dmg: "2d10+16", type: "energy", pen: 20, clip: 20, reload: "1", props: ["eldarPrecise", { key: "felling", rating: 10 }, "maximal", "melta", { key: "proven", rating: 4 }, "veryReliable", { key: "wrecker", rating: 4 }] }),
       tal("Lightning Attack"), tal("Blademaster"), tal("Combat Master"), tal("Step Aside"), tal("Air of Authority")],
      "Ведёт танец клинков в самом сердце схватки, испаряя чемпионов фузионным пистолетом в упор.")
  ];
}

export function expandedXenosEntries() {
  return [
    ...orkEntries(),
    ...tauEntries(),
    ...necronEntries(),
    ...votannEntries(),
    ...aeldariExpandedEntries()
  ];
}
