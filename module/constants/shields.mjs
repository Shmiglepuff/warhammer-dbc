/**
 * Константы и библиотека силовых щитов Warhammer FFG.
 */

export { SHIELD_NATURES, SHIELD_TYPES, SHIELD_STATUS } from "./shield-enums.mjs";
import { NECRON_SHIELDS } from "./necrons/arsenal.mjs";

// ── Библиотека щитов ──────────────────────────────────────────────────────────
const _SHIELD_COMPENDIUM = [
  {
    key: "refractor",
    name: "Refractor / Рефрактор",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 35, overloadThreshold: 10,
    isSpecialRating: false, weight: 2, availability: 2,
    description: "Стандартный технологический купольный щит. Широко распространён среди офицеров и наёмников."
  },
  {
    key: "lorica_kyrophatis",
    name: "Lorica Kyrophatis / Лорика Кирофатис",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 10, overloadThreshold: 1,
    isSpecialRating: false, weight: 5, availability: 2,
    description: "Лёгкий купольный щит с низким рейтингом — компактный и лёгкий."
  },
  {
    key: "conversion_field",
    name: "Conversion Field / Конверсионное Поле",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 10,
    isSpecialRating: false, weight: 1, availability: 3,
    description: "Мощный технологический купол с высоким рейтингом."
  },
  {
    key: "frozen_heart",
    name: "Frozen Heart / Ледяное Сердце",
    shieldNature: "warp", shieldType: "deflector",
    ratingMin: 1, ratingMax: 25, overloadThreshold: 1,
    isSpecialRating: false, weight: 0.5, availability: 3,
    description: "Чародейский дефлектор. Крайне редкий артефакт варп-природы."
  },
  {
    key: "iron_halo",
    name: "Iron Halo / Железный Нимб",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 5,
    isSpecialRating: false, weight: 2, availability: 3,
    description: "Характерный щит Космодесантников и высших командиров."
  },
  {
    key: "rosarius",
    name: "Rosarius / Розарий",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 10,
    isSpecialRating: false, weight: 0.5, availability: 3,
    description: "Священный символ Экклезиархии, содержащий купольный силовой щит."
  },
  {
    key: "shimmering_robes",
    name: "Shimmering Robes / Мерцающие Робы",
    shieldNature: "warp", shieldType: "penetrating",
    ratingMin: 0, ratingMax: 0, overloadThreshold: 0,
    isSpecialRating: true, weight: 1, availability: 3,
    description: "Чародейский сквозной щит особой природы. Рейтинг определяется индивидуально."
  },
  {
    key: "displacer_field",
    name: "Displacer Field / Поле Заместитель",
    shieldNature: "technological", shieldType: "penetrating",
    ratingMin: 1, ratingMax: 65, overloadThreshold: 10,
    isSpecialRating: false, weight: 2, availability: 4,
    description: "Мощный сквозной щит. При активации переводит персонажа в фазовое состояние."
  },
  {
    key: "heavy_flare_shield",
    name: "Heavy Flare Shield / Тяжёлый Вспышковый Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 45, overloadThreshold: 10,
    isSpecialRating: false, weight: 90, availability: 4,
    description: "Массивный тяжёлый купольный щит. Очень тяжёлый, но крайне надёжный."
  },
  {
    key: "power_field_generator",
    name: "Power Field Generator / Генератор Силового Поля",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 80, overloadThreshold: 10,
    isSpecialRating: false, weight: 35, availability: 4,
    description: "Мощный генератор силового поля с наивысшим рейтингом среди куполов."
  },
  {
    key: "crown_of_red_bronze",
    name: "Crown of Red Bronze / Корона Красной Бронзы",
    shieldNature: "warp", shieldType: "deflector",
    ratingMin: 1, ratingMax: 80, overloadThreshold: 8,
    isSpecialRating: false, weight: 3, availability: 4,
    description: "Древний чародейский дефлектор в форме короны."
  },
  {
    key: "prismatic_amulet",
    name: "Prismatic Amulet / Призматический Амулет",
    shieldNature: "technological", shieldType: "penetrating",
    ratingMin: 1, ratingMax: 60, overloadThreshold: 10,
    isSpecialRating: false, weight: 0.5, availability: 4,
    description: "Технологический сквозной щит в виде амулета."
  },
  {
    key: "runic_gauntlet",
    name: "Runic Gauntlet / Руническая Перчатка",
    shieldNature: "warp", shieldType: "penetrating",
    ratingMin: 1, ratingMax: 80, overloadThreshold: 0,
    isSpecialRating: false, weight: 0.5, availability: 4,
    description: "Чародейский сквозной щит. Порог перегрузки — «−»."
  },
  {
    key: "stasis_shield",
    name: "Stasis Shield / Стазис Щит",
    shieldNature: "warp", shieldType: "deflector",
    ratingMin: 1, ratingMax: 60, overloadThreshold: 10,
    isSpecialRating: false, weight: 2, availability: 4,
    description: "Чародейский дефлектор стазисной природы."
  },
  {
    key: "archeotech_refractor",
    name: "Archeotech Refractor / Археотехнический Рефрактор",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 75, overloadThreshold: 10,
    isSpecialRating: false, weight: 0.5, availability: 5,
    description: "Высокотехнологичный купольный щит архео-происхождения."
  },
  {
    key: "personal_void_shield",
    name: "Personal Void Shield / Личный Пустотный Щит",
    shieldNature: "technological", shieldType: "penetrating",
    ratingMin: 0, ratingMax: 0, overloadThreshold: 0,
    isSpecialRating: true, weight: 5, availability: 5,
    description: "Личная версия пустотного щита. Рейтинг особый."
  },
  {
    key: "phase_shield",
    name: "Phase Shield / Фазовый Щит",
    shieldNature: "technological", shieldType: "penetrating",
    ratingMin: 1, ratingMax: 65, overloadThreshold: 10,
    isSpecialRating: false, weight: 3, availability: 5,
    description: "Технологический сквозной щит высочайшего класса."
  },
  {
    key: "rosarius_pontifex",
    name: "Rosarius Pontifex / Розарий Понтифекса",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 99, overloadThreshold: 40,
    isSpecialRating: false, weight: 0.5, availability: 5,
    description: "Высший розарий Экклезиархии с максимальным рейтингом."
  },
  {
    key: "unbreakable_band",
    name: "Unbreakable Band / Нерушимая Лента",
    shieldNature: "technological", shieldType: "deflector",
    ratingMin: 1, ratingMax: 55, overloadThreshold: 0,
    isSpecialRating: false, weight: 2, availability: 5,
    description: "Технологический дефлектор в форме ленты. Порог перегрузки — «−»."
  },
  // ── Варп-щиты Демонов и Тиранидов (Книга Хаоса / Флот-Улей) ────────────────
  {
    key: "daemonic_barrier_35",
    name: "Daemonic Barrier (1-35) / Чародейский Барьер (1-35)",
    shieldNature: "warp", shieldType: "dome",
    ratingMin: 1, ratingMax: 35, overloadThreshold: 0,
    isSpecialRating: false, weight: 0, availability: 5,
    description: "Варп-щит демонов Тзинча (Книга Хаоса): рейтинг 1–35, не перегружается от обычного оружия. Пробивается Святым и Антипсайкерским воздействием."
  },
  {
    key: "daemonic_barrier_50",
    name: "Daemonic Barrier (1-50) / Чародейский Барьер (1-50)",
    shieldNature: "warp", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 0,
    isSpecialRating: false, weight: 0, availability: 5,
    description: "Усиленный варп-щит Диска Тзинча и архидемонов (Книга Хаоса): рейтинг 1–50, не перегружается обычными атаками."
  },
  {
    key: "brass_ward_15",
    name: "Brass Ward (1-15) / Медный Оберег Кхорна (1-15)",
    shieldNature: "warp", shieldType: "deflector",
    ratingMin: 1, ratingMax: 15, overloadThreshold: 0,
    isSpecialRating: false, weight: 0, availability: 5,
    description: "Коллосальная медь Кхорна (Джаггернаут, Кровожад): рейтинг 1–15 против атак и усиленная защита против психосил."
  },
  {
    key: "hive_warp_field_45",
    name: "Warp Field (1-45) / Варп-Поле Улья (1-45)",
    shieldNature: "warp", shieldType: "dome",
    ratingMin: 1, ratingMax: 45, overloadThreshold: 5,
    isSpecialRating: false, weight: 0, availability: 5,
    description: "Психический барьер Зоантропа и Нейротропа, питаемый Разумом Улья: защищает от любых атак рейтингом 1–45."
  },
  {
    key: "icon_of_the_just",
    name: "Icon of the Just / Икона Правосудия",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 10,
    isSpecialRating: false, weight: 0.5, availability: 4, book: "throne",
    description: "Книга Трона Revised (стр. 180). Только для Серых Рыцарей и носителей True Faith. Работает как Rosarius (1–50/10, Технологичный, Купол). Отгоняющая аура 10 м: любой демон в 10 м, чей Inf ≤ W носителя, перед движением к носителю, Натиском или рукопашной атакой проходит тест W−10 (1/Раунд) или действие срывается с потерей ОД. Качество меняет перегрузку и эффективный W носителя: Poor −10, Good +5, Best +10."
  }
];

export const SHIELD_COMPENDIUM = [
  ..._SHIELD_COMPENDIUM.map(s => (s.book ? s : { ...s, book: "core" })),
  ...NECRON_SHIELDS.map((s, i) => ({
    key: `necron_shield_${i + 1}`,
    name: s.name,
    shieldNature: "technological",
    shieldType: "deflector",
    ratingMin: 1,
    ratingMax: Number(s.rating ?? 40),
    overloadThreshold: Number(s.overload) || 0,
    isSpecialRating: s.rating === 0,
    weight: 1,
    availability: Number(String(s.rarity || "").match(/R(\d+)/i)?.[1]) || 3,
    description: s.desc || "",
    book: "necrons"
  }))
];

// ── Силовые щиты Эльдар (Азуриане) ──────────────────────────────────────────
const _ELDAR_SHIELDS = [
  {
    key: "celestial_shield", name: "Celestial Shield / Небесный Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 40, overloadThreshold: 10,
    isSpecialRating: false, weight: 3, availability: 1,
    description: "Лёгкий доступный щит обычных и штормовых стражей. Работает куполом 30 м, защищая всех от внешних атак. Рейтинг −1 за каждое дружественное существо в куполе; союзники могут пользоваться им как своим. При активации — купол 2 м на носителе, рейтинг до нового хода −20. Перегрузка: деактивация, восстановление 15 мин (1 мин рядом с Певцом Кости)."
  },
  {
    key: "mistshield", name: "Mistshield / Туманный Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 10,
    isSpecialRating: false, weight: 4, availability: 2,
    description: "Личный щит корсаров. Пока активен — испускает туман, считающийся укрытием 8 AP от E(Ls). Перегрузка: деактивируется, яркая вспышка создаёт область 10 м на 1d10 раундов, укрытие 12 AP против E(Ls). Починка: 1 полная смена Tech-Use(I)−30 либо Forbidden Lore (Bonesinger)(I/W)−20."
  },
  {
    key: "serpent_shield", name: "Serpent Shield / Змеиный Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 35, overloadThreshold: 0,
    isSpecialRating: false, weight: 25, availability: 2,
    description: "Надёжный купольный щит штормовых стражей (без порога перегрузки). Можно установить на грави-платформу или закрепить на спине; из-за габаритов даёт штраф −20 на тесты A и все рукопашные приёмы, кроме обычной атаки. По психическому приказу создаёт купол радиусом 10 м, защищая всех внутри от внешних атак (но не изнутри)."
  },
  {
    key: "shimmershield", name: "Shimmershield / Мерцающий Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 0,
    isSpecialRating: false, weight: 1, availability: 3, apBonus: 3,
    description: "Качественный надёжный щит экзархов и варлоков в форме короткого тупого лезвия. Носится на руке как тарг. Несмотря на это, щит защищает всё тело и даёт +3 AP. Вариация «мерцающий камень» (R4, только экзархи Зловещих Мстителей) встраивается в украшение или броню и распространяется на всех союзников в радиусе 10 м."
  },
  {
    key: "forceshield", name: "Forceshield / Психосиловой Щит",
    shieldNature: "warp", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 0,
    isSpecialRating: false, weight: 1, availability: 3, apBonus: 3,
    description: "Работает на психической мощи владельца (энергия варпа). Работает по тем же правилам, что и Мерцающий Щит (носится на руке как тарг, но защищает всё тело и даёт +3 AP), без уникальной вариации."
  },
  {
    // docx «Книги Аэльдари»: рейтинг «Особое» — щит не поглощает урон, а уводит атаки в сторону.
    key: "ramandas_mirror", name: "Ramanda’s Mirror / Зеркало Раманды",
    shieldNature: "technological", shieldType: "deflector",
    ratingMin: 0, ratingMax: 0, overloadThreshold: 0,
    isSpecialRating: true, weight: 3, availability: 4,
    description: "Генератор экзотических энергий в форме пояса или символа эльдарского бога, вшиваемый в броню: точные атаки уходят по касательной, касательные — в сторону. Все стрелковые атаки по персонажу получают Помеху; по нему нельзя совершать Избирательные и Прицельные атаки; атака с 1 успехом промахивается в любом случае. +20 на тесты против Flame; в первый раз не тратит SPD на Отскок от атаки."
  },
  {
    key: "force_barrier", name: "Force Barrier / Психосиловой Барьер",
    shieldNature: "warp", shieldType: "dome",
    ratingMin: 1, ratingMax: 80, overloadThreshold: 20,
    isSpecialRating: false, weight: 0, availability: 5,
    description: "Редчайший щит экзодитских миров (карманная версия). Можно сменить принцип работы: на Сквозной −10 к рейтингу активации, на Дефлектор −20. Перегрузка: телепортирует владельца на 1d10 км в безопасное место; затем 12 смен работы + медитация."
  },
  {
    key: "blinding_shield", name: "Blinding Shield / Ослепляющий Щит",
    shieldNature: "technological", shieldType: "dome",
    ratingMin: 1, ratingMax: 50, overloadThreshold: 0,
    isSpecialRating: false, weight: 3, availability: 3, apBonus: 5, book: "aeldari",
    description: "Боевой щит Малого Воинского Аспекта Ослепляющих Когтей со встроенным силовым генератором (тарг из психокости, прозрачный с внутренней стороны, AP 5). Даёт неперегружаемый технологический щит-купол 1–50 от атак с прикрываемых щитом углов. Если рукопашная атака противника поглощена щитом, атакующий получает попадание Blinding (3)."
  }
];

export const ELDAR_SHIELDS = _ELDAR_SHIELDS.map(s => (s.book ? s : { ...s, book: "aeldari" }));