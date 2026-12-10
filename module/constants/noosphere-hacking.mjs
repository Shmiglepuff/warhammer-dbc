// module/constants/noosphere-hacking.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Константы Ноосферы, Инфограждения предметов, Электу-Индукторов, Скрапкода,
//  Техзорцизма и Взлома по канону DoomBC Core (стр. 20, 61, 254, 270–272, 367–388).
//  Чистый слой L0: без импортов из helpers/sheets/apps.
// ═════════════════════════════════════════════════════════════════════════════

export const CYBER_ITEM_TYPES = Object.freeze([
  "weapon",
  "armor",
  "forcefield",
  "gear",
  "tool",
  "implant",
  "cybernetic",
  "vehicleGear"
]);

export const CYBER_ITEM_TYPE_SET = new Set(CYBER_ITEM_TYPES);

/** Среды Ноосферы (DoomBC Core, стр. 368). */
export const NOOSPHERE_ENVS = Object.freeze({
  standard: {
    key: "standard",
    label: "Стандартная Ноосфера",
    short: "Ноосфера",
    baseUpkeep: 0,
    desc: "Техногенная среда (город, корабль, стационарные когитаторы): подключение и поддержание бесплатны (0 ⚙/ход)."
  },
  wastes: {
    key: "wastes",
    label: "Когнитивные Пустоши",
    short: "Пустоши",
    baseUpkeep: 2,
    desc: "Вне техногенной среды (>5–10 км от мощных когитаторов): генерация Ноосферы стоит 2 ⚙/ход на всех (1 жрец = 2 ⚙, 2 жреца = 1 ⚙, 3+ = 0 ⚙; Noospheric Emitters −1 ⚙)."
  },
  xenoosphere: {
    key: "xenoosphere",
    label: "Ксеноосфера",
    short: "Ксеноосфера",
    baseUpkeep: 1,
    desc: "Информационная среда чужих машин: нужна для Техночудес по ксенотеху; интерпретация стоит 1 ⚙/ход (Noospheric Emitters −1 ⚙)."
  },
  both: {
    key: "both",
    label: "Пустоши + Ксеноосфера",
    short: "Пустоши+Ксено",
    baseUpkeep: 3,
    desc: "Одновременная генерация своей Ноосферы в Пустошах и интерпретация Ксеноосферы (позволяет исполнять код в обеих средах)."
  }
});

/** Уровни электронной защиты для комбинированного взлома Tech-Use(I) + Security(I) (стр. 61). */
export const ELECTRONIC_SECURITY_TIERS = Object.freeze([
  { key: "none",       label: "Нет электронной защиты (+0)", mod: 0 },
  { key: "low",        label: "Простая / бытовая (+10)",     mod: 10 },
  { key: "medium",     label: "Стандартная (+0)",            mod: 0 },
  { key: "high",       label: "Усиленная / ведомственная (−10)", mod: -10 },
  { key: "extreme",    label: "Секретная / инквизиторская (−20)", mod: -20 },
  { key: "mechanicus", label: "Механикум / шифрование СШК (−30)", mod: -30 }
]);

export const ELECTRONIC_SECURITY_MAP = Object.freeze(
  Object.fromEntries(ELECTRONIC_SECURITY_TIERS.map(t => [t.key, t]))
);

/** Состояния заражения Скрапкодом / чуждым кодом (стр. 388). */
export const SCRAPCODE_STATES = Object.freeze({
  none: {
    key: "none",
    label: "Чист",
    short: "",
    tone: "ok",
    disablesNormalUse: false,
    desc: "Дух машины чист и не заражён чуждым кодом."
  },
  injected: {
    key: "injected",
    label: "Инъекция Скрапкода",
    short: "Скрапкод",
    tone: "bad",
    disablesNormalUse: true,
    desc: "Предмет в шоке и не реагирует на любые вводы. Ремонт: 1 смена, Tech-Use − Cor.b×5 (4+ Успеха, +1 Усталость за провал) или Чистка Техзорцизма."
  },
  initiated: {
    key: "initiated",
    label: "Инициация Скрапкода",
    short: "Скрапкод (Хаос)",
    tone: "bad",
    disablesNormalUse: true,
    desc: "Предмет совращён: принимает вводы только от Хаоситов (не меняет свой/чужой и коды доступа)."
  },
  confession: {
    key: "confession",
    label: "Исповедь Скрапкода",
    short: "Порабощён",
    tone: "chaos",
    disablesNormalUse: true,
    desc: "Порабощён Еретехом и до I.b союзников: +½ Cor.b к Инфограждению, +2×Cor.b Еретеху; после обычного ремонта остаётся штраф −2×Cor.b всем прочим до Техзорцизма."
  },
  xenos: {
    key: "xenos",
    label: "Ксенокод / Некроны / Орки",
    short: "Ксенокод",
    tone: "warn",
    disablesNormalUse: false,
    desc: "Заражение кодом Некронов или орочьих Меков. Очищается Чисткой Техзорцизма."
  },
  ai: {
    key: "ai",
    label: "Эхо Изуверского ИИ",
    short: "ИИ-код",
    tone: "chaos",
    disablesNormalUse: false,
    desc: "Следы Запретного ИИ в духе машины. Очищается Чисткой Техзорцизма."
  }
});

/** Таблица источников для зарядки Катушки Потенции Электу-Индукторами (DoomBC Core, стр. 367). */
export const ELECTOO_SOURCES = Object.freeze([
  { key: "otherCoil",       label: "Чужая Катушка Потенции",           drain: "1 ⚡ за 1 ⚡",      limit: 3, kind: "battery" },
  { key: "glowGlobe",       label: "Светосфера / Инфопланшет",         drain: "Вся батарея за 1 ⚡", limit: 1, kind: "battery" },
  { key: "lasBattery",      label: "Батарея ручного лаз-оружия",       drain: "20 зарядов за 1 ⚡", limit: 2, kind: "battery" },
  { key: "multilaserBat",   label: "Батарея мультилазера",             drain: "10 зарядов за 1 ⚡", limit: 3, kind: "battery" },
  { key: "lascannonBat",    label: "Батарея лазпушки",                 drain: "1 заряд за 1 ⚡",    limit: 3, kind: "battery" },
  { key: "volkiteCap",      label: "Сверхконденсатор (Волькит)",       drain: "5 зарядов за 1 ⚡",  limit: 5, kind: "battery" },
  { key: "gravCap",         label: "Сверхконденсатор (Грав)",          drain: "2 заряда за 1 ⚡",   limit: 5, kind: "battery" },
  { key: "paBattery",       label: "Батарея силовой брони",            drain: "1 час работы за 1 ⚡", limit: 3, kind: "battery" },
  { key: "domesticGrid",    label: "Бытовая электросеть",              drain: "Нет",               limit: 1, kind: "grid" },
  { key: "industrialGrid",  label: "Промышленная электросеть",         drain: "Нет",               limit: 2, kind: "grid" },
  { key: "hvCable",         label: "Высоковольтный кабель",            drain: "Нет",               limit: 4, kind: "grid" },
  { key: "shipConduit",     label: "Центральный энергопровод корабля", drain: "Нет",               limit: 7, kind: "grid" },
  { key: "paGen",           label: "Генератор силовой брони",          drain: "Нет",               limit: 2, kind: "generator" },
  { key: "exoGen",          label: "Генератор экзоскелета",            drain: "Нет",               limit: 3, kind: "generator" },
  { key: "chimeraGen",      label: "Генератор Химеры / Носорога",      drain: "Нет",               limit: 4, kind: "generator" },
  { key: "mechTempleGen",   label: "Генератор Храма Механикум",        drain: "Нет",               limit: 7, kind: "generator" }
]);

export const ELECTOO_SOURCE_MAP = Object.freeze(
  Object.fromEntries(ELECTOO_SOURCES.map(s => [s.key, s]))
);

/** Качество Электу-Индукторов → модификатор на тест зарядки (стр. 20). */
export const ELECTOO_QUALITY_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 10,
  best: 20,
  artisan: 20
});

/** Качество Ноосферного Подключения → модификатор на тесты работы с Ноосферой (стр. 20). */
export const NOOSPHERE_UPLINK_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10,
  artisan: 10
});

/** Качество Катушки Потенции → базовые заряды (стр. 20). */
export const POTENTIA_COIL_CHARGES = Object.freeze({
  poor: 1,
  common: 3,
  good: 5,
  best: 7,
  artisan: 7
});

/** Качество Лекс Неприкосновенного → штраф вражеским Техночудесам по бионике/кибернетике Скитария (стр. 270). */
export const LEX_INVIOLATE_MOD = Object.freeze({
  poor: -10,
  common: -20,
  good: -30,
  best: -40,
  artisan: -40
});

/** Качество Шестерни Оккультарис → требуемые Успехи Ноосферного Сканирования (стр. 272). */
export const COG_OCCULTARIS_DOS = Object.freeze({
  poor: 2,
  common: 3,
  good: 4,
  best: 5,
  artisan: 5
});

/** Методы взлома, Ноотеургии, Скрапкода, Техзорцизма и перехвата Вокса (DoomBC Core). */
export const HACK_METHODS = Object.freeze({
  electronic: {
    key: "electronic",
    group: "electronic",
    label: "Электронный взлом (Tech-Use + Security)",
    short: "Электронный взлом",
    requiresTechpriest: false,
    requiresNoosphere: false,
    isAnima: false,
    cogCost: 0,
    attackMod: 0,
    variableX: false,
    iron: "",
    targetKind: "electronic",
    desc: "Комбинированный тест Tech-Use(I) + Security(I) против уровня электронной защиты замка, магручников, терминала, двери или сигнализации (стр. 61)."
  },
  voxLeach: {
    key: "voxLeach",
    group: "vox",
    label: "Перехват Вокса: Комм-Пиявка",
    short: "Комм-Пиявка",
    requiresTechpriest: false,
    requiresNoosphere: false,
    isAnima: false,
    cogCost: 0,
    attackMod: -10,
    variableX: false,
    iron: "Comm Leach",
    targetKind: "vox",
    attackKind: "nootheurgy",
    desc: "Tech-Use(I)−10 vs Инфограждение канала (качество Комм-Пиявки: Poor −10 / Good +5 / Best +10, стр. 254)."
  },
  voxOmniscience: {
    key: "voxOmniscience",
    group: "vox",
    label: "Вокс Всеведенье (прослушка)",
    short: "Вокс Всеведенье",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 1,
    attackMod: -10,
    variableX: true,
    xModPerStep: 5,
    iron: "Noospheric Emitter",
    targetKind: "vox",
    attackKind: "nootheurgy",
    desc: "Цена X ⚙, Процесс ½ ⚙: Tech-Use(I)−10+5×X vss Tech-Use(I)+0 / Инфограждение канала (стр. 382)."
  },
  voxGheist: {
    key: "voxGheist",
    group: "vox",
    label: "Вокс Гейст (подмена/глушение)",
    short: "Вокс Гейст",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 1,
    attackMod: -20,
    variableX: true,
    xModPerStep: 5,
    iron: "Noospheric Emitter",
    targetKind: "vox",
    attackKind: "nootheurgy",
    desc: "Цена X ⚙, Процесс 1 ⚙: Tech-Use(I)−20+5×X vss Tech-Use(I)+0 / Инфограждение канала — подмена, глушение или фабрикация сообщений (стр. 382)."
  },
  numericaCurse: {
    key: "numericaCurse",
    group: "numerica",
    label: "Нумерика Проклятье (отключить предмет)",
    short: "Проклятье",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 3,
    attackMod: -10,
    variableX: false,
    iron: "Hasta Numerica",
    targetKind: "item",
    attackKind: "nootheurgy",
    desc: "3 ⚙, своб.: Tech-Use(I)−10 vss Инфограждение / Tech-Use(I)+0 пользователя — отключает подключённый к Ноосфере/воксу предмет на ½ I.b (▲) Раундов (стр. 385)."
  },
  numericaDelving: {
    key: "numericaDelving",
    group: "numerica",
    label: "Нумерика Погружение (чтение памяти)",
    short: "Погружение",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 4,
    attackMod: -10,
    variableX: false,
    iron: "Hasta Numerica",
    targetKind: "itemOrActor",
    attackKind: "nootheurgy",
    desc: "4 ⚙, своб.: Tech-Use(I)−10 vss Инфограждение / Tech-Use(I)+0 — считывает 1 сцену / массив памяти за каждый нечётный Успех победы (стр. 385)."
  },
  numericaDominion: {
    key: "numericaDominion",
    group: "numerica",
    label: "Нумерика Владычество (захват имплантов)",
    short: "Владычество",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 5,
    attackMod: -10,
    variableX: false,
    iron: "Hasta Numerica",
    targetKind: "implant",
    attackKind: "nootheurgy",
    desc: "5 ⚙, Процесс 2 ⚙: Tech-Use(I)−10 vss Tech-Use(I)+0 — перехват 1 импланта цели за каждый Успех (учитывает Lex Inviolate и Излом Скрапкода, стр. 385)."
  },
  numericaSubjugation: {
    key: "numericaSubjugation",
    group: "numerica",
    label: "Нумерика Покорение (перехват тела)",
    short: "Покорение",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 6,
    attackMod: -20,
    variableX: false,
    iron: "Hasta Numerica",
    targetKind: "actor",
    attackKind: "nootheurgy",
    desc: "6 ⚙, Процесс 3 ⚙: Tech-Use(I)−20 vss Tech-Use(I)+0 — полный контроль действий подключённой к Ноосфере цели (стр. 385)."
  },
  scrapcodeInjection: {
    key: "scrapcodeInjection",
    group: "scrapcode",
    label: "Инъекция Скрапкода (вывести из строя)",
    short: "Инъекция Скрапкода",
    requiresTechpriest: true,
    requiresNoosphere: false,
    isAnima: true,
    cogCost: 1,
    attackMod: 0,
    variableX: false,
    iron: "Omnissiah Axe",
    targetKind: "techItemNoBionics",
    attackKind: "scrapcode",
    desc: "1 ⚙, Анима, I.b м: Tech-Use(I)+0 vs Инфограждение — предмет не реагирует на вводы. Не действует на бионику, кибернетику, Демоническое оружие/машины и Наследие (стр. 388)."
  },
  scrapcodeInitiation: {
    key: "scrapcodeInitiation",
    group: "scrapcode",
    label: "Инициация Скрапкода (только для Хаоса)",
    short: "Инициация Скрапкода",
    requiresTechpriest: true,
    requiresNoosphere: false,
    isAnima: true,
    cogCost: 2,
    attackMod: 0,
    variableX: false,
    iron: "Omnissiah Axe",
    targetKind: "techItemNoBionics",
    attackKind: "scrapcode",
    desc: "2 ⚙, Анима, I.b м: Tech-Use(I)+0 vs Инфограждение — предмет работает только в руках Хаоситов (стр. 388)."
  },
  scrapcodeConfession: {
    key: "scrapcodeConfession",
    group: "scrapcode",
    label: "Исповедь Скрапкода (порабощение машины)",
    short: "Исповедь Скрапкода",
    requiresTechpriest: true,
    requiresNoosphere: false,
    isAnima: true,
    cogCost: 3,
    attackMod: 0,
    variableX: false,
    iron: "Omnissiah Axe",
    targetKind: "techItemNoBionics",
    attackKind: "scrapcode",
    desc: "3 ⚙, Анима, I.b м: Tech-Use(I)+0 vs Инфограждение — предмет подчиняется Еретеху (+2×Cor.b) и до I.b союзников, +½ Cor.b к Инфограждению (стр. 388)."
  },
  techsorcismPurge: {
    key: "techsorcismPurge",
    group: "techsorcism",
    label: "Чистка Техзорцизма (изгнание Скрапкода/ИИ)",
    short: "Чистка Техзорцизма",
    requiresTechpriest: true,
    requiresNoosphere: false,
    isAnima: true,
    cogCost: 1,
    attackMod: 0,
    variableX: false,
    iron: "Omnissiah Axe",
    targetKind: "techItemNoBionics",
    attackKind: "techsorcism",
    desc: "1 ⚙, Анима, I.b м: Tech-Use(I)+0 vs max(Инфограждение, Успехи заражения) — очищает Скрапкод, ИИ, код Некронов и орочьи доработки (стр. 388)."
  },
  techsorcismRebellion: {
    key: "techsorcismRebellion",
    group: "techsorcism",
    label: "Восстание Техзорцизма (подавить демона)",
    short: "Восстание Техзорцизма",
    requiresTechpriest: true,
    requiresNoosphere: false,
    isAnima: true,
    cogCost: 2,
    attackMod: -20,
    variableX: false,
    iron: "Omnissiah Axe",
    targetKind: "daemonTech",
    attackKind: "techsorcism",
    desc: "2 ⚙, Анима, I.b м: Tech-Use(I)−20 vs W+0 демона — на 1 Раунд за нечётный Успех изолирует демоническую машину (Беспомощна) или демоническое оружие (стр. 388)."
  },
  infoParry: {
    key: "infoParry",
    group: "techsorcism",
    label: "Инфо Парирование (отмена чужого чуда)",
    short: "Инфо Парирование",
    requiresTechpriest: true,
    requiresNoosphere: true,
    isAnima: false,
    cogCost: 0,
    attackMod: 0,
    variableX: false,
    iron: "Cranial Circuitry",
    targetKind: "actor",
    attackKind: "nootheurgy",
    desc: "Реакция на засечённое Ноосферным Сканированием Техночудо: Tech-Use(I)+0 vss Tech-Use(I)+0. При победе чудо отменено (+ Инфо Пиявка крадёт 1–2 ⚙, стр. 382)."
  },
  repairScrapcode: {
    key: "repairScrapcode",
    group: "electronic",
    label: "Ремонт заражения Скрапкодом (1 смена)",
    short: "Ремонт Скрапкода",
    requiresTechpriest: false,
    requiresNoosphere: false,
    isAnima: false,
    cogCost: 0,
    attackMod: 0,
    variableX: false,
    iron: "",
    targetKind: "techItemNoBionics",
    attackKind: "repair",
    desc: "1 смена, запчасти: Tech-Use(I) − Cor.b×5 (нужно 4+ Успехов; каждый провал даёт +1 Усталость; при Исповеди остаётся эхо −2×Cor.b до Техзорцизма, стр. 388)."
  }
});

export const HACK_METHOD_GROUPS = Object.freeze([
  { key: "electronic",  label: "Электронный взлом и ремонт" },
  { key: "numerica",    label: "Нумерика (Ноосферный взлом)" },
  { key: "vox",         label: "Перехват и подмена Вокса" },
  { key: "scrapcode",   label: "Скрапкод (Аниматеургия)" },
  { key: "techsorcism", label: "Техзорцизм и Инфостраж" }
]);
