// module/constants/star-system.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Звёздная система (Actor "starSystem") и небесные тела (Item "celestialBody").
//  Списки опций + генератор системы в духе Rogue Trader (Stars of Inferno).
// ─────────────────────────────────────────────────────────────────────────────
import { genUnique, toRoman } from "./name-gen.mjs";
import { generateSystemZones } from "./system-zones.mjs";
import { normalizeGraveyardConfig, WARP_RIFT_TIERS } from "./star-system-extended.mjs";

function sanitizeStarHex(raw) {
  const s = String(raw || "").trim();
  const m6 = s.match(/^#?([0-9a-f]{6})$/i);
  if (m6) return `#${m6[1].toLowerCase()}`;
  const m3 = s.match(/^#?([0-9a-f]{3})$/i);
  if (m3) {
    const [a, b, c] = m3[1].toLowerCase();
    return `#${a}${a}${b}${b}${c}${c}`;
  }
  return "";
}

function sanitizeStarSize(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.min(10, n));
}

// Типы небесных тел (с иконкой для строки на листе).
export const BODY_TYPES = {
  star:           { label: "Звезда",            icon: "☀" },
  planet:         { label: "Планета",           icon: "🪐" },
  planetoid:      { label: "Планетоид",         icon: "∘" },
  moon:           { label: "Луна / Спутник",    icon: "🌑" },
  gasGiant:       { label: "Газовый гигант",    icon: "🜨" },
  asteroidBelt:   { label: "Астероидный пояс",  icon: "▪" },
  asteroidField:  { label: "Астероидное поле",  icon: "✦" },
  asteroidCluster:{ label: "Астероидный кластер", icon: "✶" },
  dustCloud:      { label: "Пылевое облако",    icon: "≈" },
  gravityRiptide: { label: "Гравитационный риф", icon: "꩜" },
  radiationField: { label: "Поле радиации",     icon: "☢" },
  derelict:       { label: "Дрейфующий объект", icon: "⚙" },
  shipGraveyard:  { label: "Поле битвы (остовы)", icon: "☠" },
  station:        { label: "Станция",           icon: "⌖" },
  warpGate:       { label: "Варп-врата / т. Мандевиля", icon: "◎" },
  warpRift:       { label: "Варп-разлом",       icon: "⟁" },
  anomaly:        { label: "Аномалия",          icon: "✺" },
  other:          { label: "Прочее",            icon: "•" }
};

// Орбитальные зоны системы.
export const ZONES = {
  innerCauldron:   "Внутренний Котёл",
  primaryBiosphere:"Первичная Биосфера",
  outerReaches:    "Внешние Пределы"
};

// Класс (тип) звезды.
export const STAR_CLASSES = {
  blueGiant:     "Голубой гигант",
  whiteStar:     "Белая звезда",
  yellowDwarf:   "Жёлтый карлик",
  orangeDwarf:   "Оранжевый карлик",
  redDwarf:      "Красный карлик",
  redGiant:      "Красный гигант",
  supergiant:    "Сверхгигант",
  whiteDwarf:    "Белый карлик",
  neutronStar:   "Нейтронная звезда",
  pulsar:        "Пульсар",
  blackHole:     "Чёрная дыра",
  whiteHole:     "Белая дыра",
  redHole:       "Красная дыра (Аномалия Гадекса)",
  greenStar:     "Зелёная звезда",
  violetStar:    "Аметистовая (Варп-) звезда",
  darkStar:      "Тёмная звезда (Затменная)",
  magnetar:      "Магнетар",
  prismaticStar: "Призматическая звезда",
  wolfRayet:     "Звезда Вольфа-Райе",
  flareStar:     "Вспыхивающая звезда",
  protostar:     "Протозвезда",
  variable:      "Переменная звезда"
};

/** Сингулярности и разломы пространства-времени. */
export const SINGULARITY_STARS = new Set(["blackHole", "whiteHole", "redHole"]);

/** Нестандартные / экзотические светила и космические аномалии. */
export const EXOTIC_STARS = new Set([
  "greenStar", "whiteHole", "redHole", "violetStar",
  "darkStar", "magnetar", "prismaticStar", "wolfRayet"
]);

/** Лорные и игромеханические профили редких/экзотических звёзд и сингулярностей. */
export const STAR_PROFILES = Object.freeze({
  greenStar: {
    tag: "Аномальный спектр · Ксено- или Варп-эмиссия",
    summary: "Изумрудное светило, нарушающее привычную астрофизику: фотосфера сияет неестественным нефритово-зелёным светом из-за экзотической ионизации, древних звёздных машин или тонкой Завесы.",
    rules: "Освещает миры болезненным зелёным сиянием; повышает шанс экзотической или биолюминесцентной биосферы; проверки авгуров в системе получают −10 из-за спектрального шума."
  },
  whiteHole: {
    tag: "Антисингулярность · Исходящий горизонт",
    summary: "Ослепительный источник материи, света и излучения, в который невозможно войти: поток релятивистских частиц непрерывно вырывается наружу, выжигая внутренние орбиты.",
    rules: "Внутри Внутреннего Котла действуют экстремальные радиация и гравитационный отпор (передвижение к центру стоит удвоенных ПЕ); −20 к авгурам в направлении центра, +10 к скорости бегства от звезды."
  },
  redHole: {
    tag: "Варп-разлом класса Гадекса · Временной исток",
    summary: "Кровоточащая алая прореха в ткани реальности, подобная Аномалии Гадекса в Иерихонском Пределе. Из багровой пасти разлома вышвыривает обломки, остовы кораблей, Скитальцев и сигналы из всех эпох и секторов.",
    rules: "Постоянная Варп-турбулентность и истончённая Завеса (+15 к Психическим Феноменам, сбой хронометров); каждый переход через систему имеет шанс встречи с выброшенным из иных времён кораблём-скитальцем."
  },
  violetStar: {
    tag: "Варп-искажённое светило · Аметистовая корона",
    summary: "Звезда, чьё ядро пропитано эманациями Имматериума. Пурпурные протуберанцы поют в умах псайкеров и астропатов, искажая сны и навигационные приборы.",
    rules: "Псайкеры в системе получают +1 к Пси-Рейтингу, но +10 к броскам Психических Феноменов; Навигаторы проходят проверку (−10) при выходе в варп."
  },
  darkStar: {
    tag: "Затменное светило · Обсидиановая кора",
    summary: "Древнее остывающее или окутанное тёмной материей светило: его чёрный диск прорезан тлеющими трещинами и окантован призрачной серебристо-пепельной короной вечного затмения.",
    rules: "В системе царит ледяной полумрак (+10 к скрытному движению кораблей на тихом ходу); оптические и тепловые сенсоры работают на урезанной дистанции."
  },
  magnetar: {
    tag: "Сверхмагнитная нейтронная звезда",
    summary: "Сверхплотный остаток звезды с чудовищным магнитным полем, скручивающим плазму в сияющие кобальтовые дуги и бьющим релятивистскими джетами с полюсов.",
    rules: "Электроника и вокс-связь подвержены жёстким помехам (−20 к проверкам Техумения и авгуров); вблизи полюсов пустотные щиты теряют 1 единицу рейтинга."
  },
  prismaticStar: {
    tag: "Переливчатое светило · Археотех / Ксено-призма",
    summary: "Редчайшее сияющее светило, чья корона непрерывно переливается всеми цветами спектра — словно пропущенная через исполинскую древнюю призму ксеносов или богов-звёзд.",
    rules: "Хроматические вспышки сбивают оптическое наведение (−10 к дальней стрельбе лэнсами), но кристаллическая пыль системы нередко богата редким археотехом и ксенотехом."
  },
  wolfRayet: {
    tag: "Сверхмассивный источник звёздного ветра",
    summary: "Обнажённое раскалённое ядро гигантской звезды, сбрасывающее внешние слои со скоростью тысяч километров в секунду и окутывающее систему бирюзовой туманностью.",
    rules: "Мощнейший звёздный ветер и жёсткий ультрафиолет: планеты Внутреннего Котла лишены атмосферы, а внутри газовых оболочек действует −15 к обнаружению."
  },
  blackHole: {
    tag: "Гравитационная сингулярность",
    summary: "Коллапсировавший остаток сверхмассивной звезды, окружённый релятивистским аккреционным диском и искажающий само течение времени у горизонта событий.",
    rules: "Экстремальные гравитационные приливы (−20 к Пилотированию вблизи горизонта), замедление времени и мощное рентгеновское излучение аккреционного диска."
  },
  pulsar: {
    tag: "Вращающийся радиопульсар",
    summary: "Сверхбыстро вращающаяся нейтронная звезда, прорезающая пустоту двумя ослепительными лучами жёсткого излучения, словно космический маяк.",
    rules: "Периодические импульсы сбивают авгуры (−10) и перегружают незащищённую электронику, но служат отличным ориентиром для астронавигации."
  },
  neutronStar: {
    tag: "Компактный вырожденный остаток",
    summary: "Сверхплотная голубовато-белая звезда диаметром в считанные километры, обладающая сокрушительной гравитацией и яростным излучением.",
    rules: "Гравитационные приливы во внутренних орбитах и повышенный радиационный фон."
  },
  flareStar: {
    tag: "Нестабильный вспыхивающий карлик",
    summary: "Светило с частыми катастрофическими корональными выбросами, способными в считанные минуты увеличить яркость системы в десятки раз.",
    rules: "Во время вспышки все корабли в системе получают −20 к вокс-связи и проверкам обнаружения на 1к5 часов."
  },
  protostar: {
    tag: "Формирующееся светило",
    summary: "Молодая звезда, ещё окружённая плотным раскалённым протопланетным диском пыли, газа и роящихся астероидов.",
    rules: "Обилие обломков и пыли: −10 к обнаружению и повышенная опасность микрометеоритов при форсаже."
  }
});

// Генерация звезды: [ключ, вес, фактор пригодности для жизни 0..1].
// Обычные звёзды масштабированы ×2, чтобы экзотические и дыры оставались запоминающейся редкостью.
const STAR_GEN = [
  ["yellowDwarf", 12, 1.00], ["orangeDwarf", 10, 0.90], ["redDwarf", 14, 0.50],
  ["whiteStar", 6, 0.65],    ["blueGiant", 4, 0.25],    ["redGiant", 6, 0.15],
  ["supergiant", 2, 0.08],   ["whiteDwarf", 4, 0.10],   ["neutronStar", 2, 0.03],
  ["pulsar", 2, 0.02],       ["blackHole", 2, 0.00],    ["whiteHole", 1, 0.00],
  ["redHole", 1, 0.00],      ["greenStar", 2, 0.45],    ["violetStar", 2, 0.22],
  ["darkStar", 1, 0.05],     ["magnetar", 1, 0.02],     ["prismaticStar", 1, 0.40],
  ["wolfRayet", 2, 0.06],    ["flareStar", 4, 0.20],    ["protostar", 2, 0.05],
  ["variable", 4, 0.30]
];
const STAR_LIFE = Object.fromEntries(STAR_GEN.map(s => [s[0], s[2]]));
const pickStar = () => pickW(STAR_GEN.map(s => [s[0], s[1]]));

// Конфигурации кратных звёзд.
export const STAR_CONFIGS = {
  starless:      "Бесзвёздная (глубокая пустота)",
  single:        "Одиночная",
  closeBinary:   "Тесная двойная",
  mergingBinary: "Тесная сливающаяся (звёздный шторм)",
  wideBinary:    "Широкая двойная",
  hierarchical:  "Иерархическая",
  trinary:       "Тройная (пара + далёкая)",
  wideTrinary:   "Тройная (разнесённая)"
};
// Компоновка звёзд: группы для отображения + «хозяева» планет (кто и сколько получает).
function starLayout(n) {
  if (n <= 1) return { config: "single", groups: [[0]], hosts: [[0, 1]],
    note: "" };
  if (n === 2) {
    const c = pick(["closeBinary", "wideBinary", "hierarchical"]);
    if (c === "closeBinary") return { config: c, groups: [[0, 1]], hosts: [[0, 1]],
      note: "Тесная двойная: звёзды обращаются вокруг общего центра вплотную, и почти все планеты вращаются сразу вокруг обеих." };
    if (c === "wideBinary") return { config: c, groups: [[0], [1]], hosts: [[0, 1], [1, 0.8]],
      note: "Широкая двойная: звёзды разнесены и обращаются вокруг общего центра тяжести; у каждой — собственные планеты." };
    return { config: "hierarchical", groups: [[0, 1]], hosts: [[0, 1], [1, 0.2]],
      note: "Иерархическая: меньшая звезда обращается по орбите вокруг главной, более массивной." };
  }
  const c = pick(["trinary", "wideTrinary"]);
  if (c === "wideTrinary") return { config: c, groups: [[0], [1], [2]], hosts: [[0, 1], [1, 0.7], [2, 0.5]],
    note: "Три разнесённые звезды вокруг общего центра тяжести, у каждой свои планеты." };
  return { config: "trinary", groups: [[0, 1], [2]], hosts: [[0, 1], [2, 0.5]],
    note: "Тесная пара в центре и третья звезда на огромной орбите в отдалении." };
}

// Особенности системы (множественный выбор).
export const SYSTEM_FEATURES = {
  bountiful:      "Изобильная",
  gravityTides:   "Гравитационные Приливы",
  haven:          "Гавань",
  illOmened:      "Зловещая",
  pirateDen:      "Логово Пиратов",
  ruinedEmpire:   "Руины Империи",
  starfarers:     "Звездоплаватели",
  stellarAnomaly: "Звёздная Аномалия",
  warpStasis:     "Варп-Застой",
  warpTurbulence: "Варп-Турбулентность"
};

// Размер тела (планеты/гиганта).
export const BODY_SIZES = {
  planetoid:  "Планетоид (карликовый)",
  lowDensity: "Низкой плотности",
  small:      "Малое",
  large:      "Большое",
  vast:       "Огромное",
  gargantuan: "Гигантское (гигант)"
};

export const GRAVITY = { low: "Низкая", normal: "Нормальная", high: "Высокая" };

export const ATMOSPHERE_PRESENCE = {
  none:     "Отсутствует",
  thin:     "Разреженная",
  moderate: "Умеренная",
  heavy:    "Плотная"
};
export const ATMOSPHERE_TYPE = {
  deadly:    "Смертоносная",
  corrosive: "Едкая",
  toxic:     "Токсичная",
  tainted:   "Загрязнённая",
  pure:      "Чистая"
};

export const CLIMATE = {
  burning:   "Раскалённый",
  hot:       "Жаркий",
  temperate: "Умеренный",
  cold:      "Холодный",
  ice:       "Ледяной"
};

export const HABITABILITY = {
  inhospitable:    "Непригодная",
  trappedWater:    "Связанная вода",
  liquidWater:     "Жидкая вода",
  limitedEcosystem:"Ограниченная экосистема",
  verdant:         "Цветущая"
};

export const ALLEGIANCE = {
  imperial:   "Империум",
  mechanicus: "Адептус Механикус",
  astartes:   "Адептус Астартес",
  chaos:      "Хаос",
  xenos:      "Ксеносы",
  rogueTrader:"Вольный Торговец",
  humans:     "Человечество (вне Империума)",
  abandoned:  "Заброшено",
  unknown:    "Неизвестно"
};

// Виды ксеносов (можно выбрать; "other" — вписать своих в xenosCustom).
export const XENOS_SPECIES = {
  aeldari:  "Азуриан",
  drukhari: "Друкхари",
  ork:      "Орки",
  tau:      "Тау",
  necron:   "Некроны",
  yuvath:   "Ю'Ват",
  stryxis:  "Стиксис",
  kroot:    "Крут",
  rakgol:   "Раколы",
  hrud:     "Хруд",
  slaugth:  "Слаугт",
  enslaver: "Поработители",
  other:    "Другие ксеносы"
};

// Типы ресурсов (cat: raw — добывается; manufactured — нужна заселённость; special).
export const RESOURCE_TYPES = {
  // Продукция
  weapons:    { label: "Оружие",    cat: "product" },
  tech:       { label: "Техника",   cat: "product" },
  provisions: { label: "Провизия",  cat: "product" },
  plasteel:   { label: "Пласталь",  cat: "product" },
  // Сырьё
  ore:        { label: "Руда",      cat: "raw" },
  promethium: { label: "Прометий",  cat: "raw" },
  adamantium: { label: "Адамантий", cat: "raw" },
  phlogiston: { label: "Флогистон", cat: "raw" },
  organics:   { label: "Органика",  cat: "raw" },
  // Другое
  manpower:   { label: "Людской ресурс", cat: "other" },
  xenotech:   { label: "Ксенотех",  cat: "other" },
  heretek:    { label: "Еретех",    cat: "other" },
  archeotech: { label: "Археотех",  cat: "other" }
};
// Иконки ресурсов (зелёный голо-стиль).
const _RI = "systems/warhammer-dbc/assets/res-icons/";
export const RESOURCE_ICONS = {
  ore: _RI + "ore.svg", promethium: _RI + "promethium.svg", adamantium: _RI + "adamantium.svg",
  phlogiston: _RI + "phlogiston.svg", organics: _RI + "organics.svg", plasteel: _RI + "plasteel.svg",
  weapons: _RI + "weapons.svg", tech: _RI + "tech.svg", provisions: _RI + "provisions.svg",
  manpower: _RI + "manpower.svg", archeotech: _RI + "archeotech.svg", xenotech: _RI + "xenotech.svg",
  heretek: _RI + "heretek.svg"
};

// Заселённость / контроль системы (комбинируется при генерации).
export const INHABITANTS = {
  uncharted:   "Новооткрытая",
  uninhabited: "Необитаемая",
  imperium:    "Империум",
  mechanicus:  "Адептус Механикус",
  astartes:    "Адептус Астартес",
  rogueTrader: "Вольные Торговцы",
  humans:      "Человечество (вне Империума)",
  xenos:       "Ксеносы",
  pirates:     "Пираты",
  heretics:    "Еретики (Хаос)"
};

// Шкала «Изобилия» ресурсов (усл. рейтинг богатства месторождения, как в RT).
export const RESOURCE_TIERS = [
  { min: 90, label: "колоссально" }, { min: 75, label: "очень богато" },
  { min: 60, label: "богато" }, { min: 40, label: "умеренно" },
  { min: 25, label: "скудно" }, { min: 1, label: "следы" }, { min: 0, label: "—" }
];
export function resourceTier(v) {
  v = Number(v) || 0;
  for (const t of RESOURCE_TIERS) if (v >= t.min) return t.label;
  return "—";
}

// ── Классификация имперских миров ──────────────────────────────────────────────
export const WORLD_CLASSES = {
  hive:        "Мир-улей",
  forge:       "Мир-кузница",
  agri:        "Агромир",
  civilised:   "Цивилизованный мир",
  industrial:  "Промышленный мир",
  mining:      "Добывающий мир",
  quarry:      "Мир-каменоломня",
  shattered:   "Расколотый мир",
  fortress:    "Мир-крепость",
  knight:      "Рыцарский мир",
  shrine:      "Мир-храм",
  cardinal:    "Кардинальский мир",
  cemetery:    "Мир-кладбище",
  pleasure:    "Мир удовольствий",
  feudal:      "Феодальный мир",
  feral:       "Дикий мир",
  frontier:    "Пограничный мир",
  research:    "Исследовательская станция",
  penal:       "Штрафная колония",
  warZone:     "Военная зона",
  quarantine:  "Изолированный мир"
};
// Среда (климатическая градация) — дополняет климат.
export const WORLD_ENVIRONMENTS = {
  temperate: "Умеренный мир",
  ice:       "Ледяной мир",
  dead:      "Мёртвый мир",
  jungle:    "Мир джунглей",
  death:     "Мир смерти",
  ocean:     "Океанический мир",
  desert:    "Пустынный мир"
};
// Имперская десятина (от наивысшей к наименьшей).
export const TITHE_GRADES = {
  exactisExtremis:   "Exactis Extremis",
  exactisParticular: "Exactis Particular",
  exactisMedian:     "Exactis Median",
  exactisPrima:      "Exactis Prima",
  exactisSecundus:   "Exactis Secundus",
  exactisTertius:    "Exactis Tertius",
  decumaExtremis:    "Decuma Extremis",
  decumaParticular:  "Decuma Particular",
  decumaPrima:       "Decuma Prima",
  decumaSecundus:    "Decuma Secundus",
  decumaTertius:     "Decuma Tertius",
  solutioExtremis:   "Solutio Extremis",
  solutioParticular: "Solutio Particular",
  solutioPrima:      "Solutio Prima",
  solutioSecundus:   "Solutio Secundus",
  solutioTertius:    "Solutio Tertius",
  aptusNon:          "Aptus Non"
};
const TITHE_ORDER = Object.keys(TITHE_GRADES);

// Доля добываемых и производимых ресурсов мира, изымаемая в имперскую десятину.
// Логика: Decuma (от лат. «десятина») ≈ 10%; Exactis — требовательные уровни (выше),
// Solutio — символические (ниже); Aptus Non — не взимается.
export const TITHE_RATES = {
  exactisExtremis:   0.40,
  exactisParticular: 0.35,
  exactisMedian:     0.30,
  exactisPrima:      0.27,
  exactisSecundus:   0.24,
  exactisTertius:    0.21,
  decumaExtremis:    0.18,
  decumaParticular:  0.15,
  decumaPrima:       0.12,
  decumaSecundus:    0.10,
  decumaTertius:     0.08,
  solutioExtremis:   0.06,
  solutioParticular: 0.05,
  solutioPrima:      0.04,
  solutioSecundus:   0.03,
  solutioTertius:    0.02,
  aptusNon:          0
};
// Ставка десятины по уровню (доля 0..1). Неизвестный/пустой уровень → 0.
export function titheRate(grade) { return TITHE_RATES[grade] || 0; }

// Профиль класса мира: десятина по умолчанию, перекос ресурсов (изобилие), описание.
const WORLD_PROFILE = {
  hive:       { tithe: "exactisExtremis", res: { weapons: 50, tech: 45, plasteel: 45, manpower: 90, provisions: 0 },
    blurb: "Мир-улей: исполинские города-ульи в десятки уровней, неисчислимое население, еда почти целиком импортируется." },
  forge:      { tithe: "aptusNon", res: { tech: 90, plasteel: 80, weapons: 60, ore: 50, archeotech: 25 },
    blurb: "Мир-кузница Адептус Механикус: бесконечные мануфактории и кузни, отравленная экология, полный цикл производства." },
  agri:       { tithe: "decumaPrima", res: { provisions: 80, organics: 65, manpower: 30 },
    blurb: "Агромир: планетарная ферма, кормящая соседние миры-ульи; малонаселён, под надзором Администратума." },
  civilised:  { tithe: "exactisTertius", res: { provisions: 50, plasteel: 50, tech: 45, weapons: 40, manpower: 55 },
    blurb: "Цивилизованный мир: самодостаточная планета городов с развитой промышленностью; самый распространённый тип." },
  industrial: { tithe: "exactisParticular", res: { plasteel: 80, weapons: 60, ore: 60, tech: 40 },
    blurb: "Промышленный мир: поверхность занята заводами и переработкой; небольшое население, мощная СПО." },
  mining:     { tithe: "exactisPrima", res: { ore: 85, adamantium: 50, promethium: 40 },
    blurb: "Добывающий мир: богат рудой и минералами; труд рабов и каторжан, часто без пригодной атмосферы." },
  quarry:     { tithe: "exactisMedian", res: { adamantium: 85, archeotech: 45, ore: 60 },
    blurb: "Мир-каменоломня: чрезвычайно ценные ископаемые; со времён Разлома особо ценится «чёрный камень»." },
  fortress:   { tithe: "aptusNon", res: { weapons: 75, plasteel: 50, manpower: 70 },
    blurb: "Мир-крепость: бастион обороны Империума; полки Астра Милитарум и флот, население живёт войной." },
  knight:     { tithe: "aptusNon", res: { tech: 60, weapons: 60 },
    blurb: "Рыцарский мир: феодальные дома, владеющие боевыми шагоходами-Рыцарями; тесные узы с Механикус." },
  shrine:     { tithe: "solutioPrima", res: { archeotech: 25, provisions: 20 },
    blurb: "Мир-храм: твердыня Экклезиархии, посвящённая Богу-Императору; даёт Империуму прежде всего веру." },
  cardinal:   { tithe: "solutioPrima", res: { archeotech: 30, provisions: 25 },
    blurb: "Кардинальский мир: управляется кардиналом Министорума, центр Имперского Культа и паломничества." },
  cemetery:   { tithe: "solutioTertius", res: { archeotech: 30 },
    blurb: "Мир-кладбище: огромные мавзолеи и поля могил, хранящие мёртвых имперских родов и павших воинов." },
  pleasure:   { tithe: "decumaSecundus", res: { provisions: 45, organics: 45 },
    blurb: "Мир удовольствий: курорт имперской знати, природная красота, искусство — и порой тёмная изнанка." },
  feudal:     { tithe: "solutioPrima", res: { organics: 40, provisions: 40, manpower: 40 },
    blurb: "Феодальный мир: средневековый уклад, королевства и сословия; губернатор правит с орбиты." },
  feral:      { tithe: "solutioSecundus", res: { organics: 40, manpower: 45 },
    blurb: "Дикий мир: племена с примитивными орудиями; отличный материал для рекрутов Адептус Астартес." },
  frontier:   { tithe: "solutioSecundus", res: { ore: 30, organics: 30 },
    blurb: "Пограничный мир: недавно открыт, немного колонистов; прибежище беглецов и сорвиголов." },
  research:   { tithe: "solutioSecundus", res: { organics: 25 },
    blurb: "Исследовательская станция: недавно ставший доступным мир в процессе изучения и обустройства." },
  penal:      { tithe: "decumaTertius", res: { ore: 60, manpower: 55 },
    blurb: "Штрафная колония: планета-тюрьма; население — ссыльные преступники, поставщик штрафных легионов." },
  warZone:    { tithe: "solutioTertius", res: { weapons: 40 },
    blurb: "Военная зона: опустошённый войной мир — выжженные города, расколотая твердь, поля костей." },
  quarantine: { tithe: "aptusNon", res: {},
    blurb: "Изолированный (карантинный) мир: контакт запрещён Инквизицией; за карантином — древние ужасы или зараза." }
};

// Среда мира по физическим чертам.
function genEnv(s) {
  if (!s) return "";
  if (s.atmospherePresence === "none") return "dead";
  if (s.climate === "ice") return "ice";
  if (s.habitability && s.habitability !== "inhospitable") {
    if (chance(0.08)) return "death";
    if ((s.climate === "hot" || s.climate === "temperate") && chance(0.4)) return "jungle";
    if (chance(0.25)) return "ocean";
    return "temperate";
  }
  if (s.climate === "burning" || s.climate === "hot") return "desert";
  if (s.climate === "cold") return chance(0.5) ? "ice" : "dead";
  return chance(0.5) ? "desert" : "dead";
}

const isLifeHab2 = (h) => h === "limitedEcosystem" || h === "verdant" || h === "liquidWater";
// Подбор класса имперского мира по фракции и чертам планеты.
function pickWorldClass(key, s) {
  if (key === "mechanicus") return pickW([["forge", 5], ["mining", 2], ["industrial", 2], ["quarry", 1]]);
  if (key === "astartes")   return pickW([["fortress", 5], ["feral", 2], ["knight", 1]]);
  const habitable = isLifeHab2(s.habitability);
  if (key === "rogueTrader") return habitable
    ? pickW([["civilised", 3], ["agri", 2], ["frontier", 3], ["pleasure", 1]])
    : pickW([["mining", 3], ["industrial", 2], ["frontier", 2], ["research", 1]]);
  // Империум
  if (habitable) return pickW([["civilised", 5], ["hive", 3], ["agri", 4], ["shrine", 2], ["cardinal", 1],
    ["pleasure", 1], ["knight", 1], ["feudal", 2], ["feral", 2], ["frontier", 2], ["cemetery", 1], ["fortress", 1]]);
  return pickW([["mining", 5], ["industrial", 3], ["quarry", 2], ["penal", 2], ["fortress", 2],
    ["research", 1], ["warZone", 1], ["forge", 1]]);
}
// Случайно сдвигает десятину на ±1 ступень.
function varyTithe(grade) {
  let i = TITHE_ORDER.indexOf(grade);
  if (i < 0) return grade;
  if (grade !== "aptusNon") i = Math.max(0, Math.min(TITHE_ORDER.length - 2, i + (d(3) - 2)));
  return TITHE_ORDER[i];
}
// Применяет класс мира к телу (заселённая имперская планета).
// forcedWc — принудительный класс (для «гарантированных миров» из генератора).
function applyWorldClass(p, key, forcedWc) {
  const wc = (forcedWc && WORLD_PROFILE[forcedWc]) ? forcedWc : pickWorldClass(key, p.system);
  const prof = WORLD_PROFILE[wc];
  p.system.worldClass = wc;
  if (!p.system.worldEnv) p.system.worldEnv = genEnv(p.system);
  p.system.tithe = varyTithe(prof.tithe);
  p.system.presence = WORLD_CLASSES[wc];
  const r = p.system.resources || (p.system.resources = emptyRes());
  for (const [k, v] of Object.entries(prof.res)) r[k] = Math.max(Number(r[k]) || 0, v);
  if (wc === "hive") r.provisions = 0;   // ульи импортируют еду
  // Заселённый мир: экосистему описываем без «не открыт / девственный».
  const s = p.system;
  const eco = (isLifeHab(s.habitability) || s.exotic)
    ? " " + generateEcosystem({ habitability: s.habitability, climate: s.climate, exotic: s.exotic, settled: true })
    : "";
  p.system.description = prof.blurb + eco;
}

// ── Улучшения колонии («Развитие колонии») ────────────────────────────────────
// Каждое улучшение даёт бонус к ресурсам СВЕРХ базовых. {n: имя, d: описание, r: бонусы, c: категория}.
// Категории улучшений (порядок = порядок групп в диалоге постройки).
const _IC = "systems/warhammer-dbc/assets/imp-cat/";
export const IMP_CATEGORIES = {
  raw:         { label: "Добывающие и аграрные", svg: _IC + "raw.svg",         tag: "Добыча" },   // шахты, скважины, фермы → сырьё/провизия
  manufactory: { label: "Мануфакторумы",         svg: _IC + "manufactory.svg", tag: "Завод" },    // заводы → продукция (оружие/техника/пласталь)
  infra:       { label: "Инфраструктура",        svg: _IC + "infra.svg",       tag: "Инфра" },    // космопорты, тракты, жильё → логистика, население
  military:    { label: "Военные",               svg: _IC + "military.svg",    tag: "Армия" },    // казармы, бастионы, арсеналы → рекруты/оружие
  faith:       { label: "Культовые",             svg: _IC + "faith.svg",       tag: "Культ" },     // соборы, святыни → вера/дисциплина
  research:    { label: "Исследовательские",     svg: _IC + "research.svg",    tag: "Наука" },    // лаборатории, архивы → техника/археотех
  decree:      { label: "Указы и распоряжения",  svg: _IC + "decree.svg",      tag: "Указ" },     // административные ордонансы Администратума
  arcane:      { label: "Тайные проекты",        svg: _IC + "arcane.svg",      tag: "Тайна" }       // ксенотех/еретех/археотех, скрытое
};
const IMP_CAT_ORDER = Object.keys(IMP_CATEGORIES);

// Общеимперские улучшения — доступны на любом мире Империума.
// fx (необязательно): { def, order, orderDrift, pf, shipyard, scrutiny } — стратегический эффект в Протекторате.
const IMP_COMMON = [
  // Инфраструктура (логистика, торговля, жильё — без заводского сжигания сырья)
  { n: "Орбитальный космопорт", d: "Расширенные доки и грузовые лифты ускоряют торговлю и переброску грузов.", r: { provisions: 10, manpower: 6 }, c: "infra", fx: { order: 4, pf: 0.5, shipyard: true } },
  { n: "Магистральные тракты", d: "Сеть дорог и монорельсов связывает провинции планеты.", r: { provisions: 12, manpower: 6 }, c: "infra", fx: { order: 4 } },
  { n: "Массовые жилые ярусы", d: "Новые хаб-блоки вмещают миллионы рабочих рук.", r: { manpower: 22 }, c: "infra", fx: { order: -2 } },
  { n: "Акведуки и опреснители", d: "Водоводы и станции очистки питают население и поля.", r: { provisions: 14, organics: 8 }, c: "infra", fx: { order: 4 } },
  // Добыча и агро (сырьё и провизия из недр/биосферы — не сжигает собственную органику)
  { n: "Горные концессии", d: "Новые шахты и обогатительные фабрики.", r: { ore: 28, adamantium: 10 }, c: "raw" },
  { n: "Прометиевые скважины", d: "Буровые вышки качают горючее из недр.", r: { promethium: 20 }, c: "raw" },
  { n: "Агро-кооперативы", d: "Реформа сельского хозяйства и ирригации повышает урожаи.", r: { provisions: 28, organics: 16 }, c: "raw", fx: { order: 3 } },
  // Мануфакторумы (чистые производственные цепочки: руда → пласталь → оружие/техника)
  { n: "Гильдия мануфакторумов", d: "Кооперация заводов наращивает выпуск пластали и узлов.", r: { plasteel: 26, tech: 8 }, c: "manufactory" },
  { n: "Литейные комбинаты", d: "Домны и прокатные станы гонят пласталь из добытой руды.", r: { plasteel: 30 }, c: "manufactory" },
  { n: "Оружейные литейные", d: "Штампуют лаз-винтовки и снаряды для десятины и флота.", r: { weapons: 18 }, c: "manufactory" },
  // Военные (дифференцированная Оборона и Порядок, адекватный расход оружия)
  { n: "Призывные пункты", d: "Сеть казарм и вербовочных контор готовит рекрутов для Гвардии.", r: { manpower: 22, weapons: 6 }, c: "military", fx: { def: 10 } },
  { n: "Претория Арбитрес", d: "Усиление правопорядка и суровый надзор стабилизируют колонию.", r: { manpower: 10, weapons: 6 }, c: "military", fx: { def: 12, order: 12, orderDrift: 2 } },
  { n: "Гарнизон СПО", d: "Планетарная оборона: доты, батареи, регулярное ополчение.", r: { weapons: 10, manpower: 10 }, c: "military", fx: { def: 16, order: 4 } },
  // Культовые (вера реально крепит Порядок и привлекает паломников)
  { n: "Имперский собор", d: "Великий храм Культа крепит веру и дисциплину населения.", r: { manpower: 10 }, c: "faith", fx: { order: 10, orderDrift: 2 } },
  { n: "Миссия Министорума", d: "Проповедники и схолы Экклезиархии наставляют паству.", r: { manpower: 8, provisions: 4 }, c: "faith", fx: { order: 8, orderDrift: 1 } },
  // Указы (выраженные стратегические компромиссы)
  { n: "Указ о тыловом производстве", d: "Перевод мощностей на военный заказ Администратума.", r: { weapons: 16, plasteel: 12 }, c: "decree", fx: { order: -4, orderDrift: -1 } },
  { n: "Указ о всеобщей мобилизации", d: "Тотальный призыв населения в тыл и на фронт.", r: { manpower: 28 }, c: "decree", fx: { def: 8, order: -6, orderDrift: -1 } },
  { n: "Десятинный ордонанс", d: "Упорядочивание сборов провизии и сырья для казны.", r: { provisions: 14, ore: 14 }, c: "decree", fx: { order: -3 } }
];
// Улучшения по классу мира (разнообразные и логичные для каждой специализации).
const IMP_CLASS = {
  hive:       [
    { n: "Новый шпиль улья", d: "Ещё один город-шпиль тянется к орбите, вмещая миллиарды.", r: { manpower: 34 }, c: "infra", fx: { order: -4, pf: 0.5 } },
    { n: "Подулейные мануфактории", d: "Заводские ярусы в недрах улья куют оружие и технику.", r: { weapons: 16, tech: 10 }, c: "manufactory", fx: { order: -3 } },
    { n: "Литейные ярусы", d: "Целые уровни улья отданы под домны и прокат пластали.", r: { plasteel: 36 }, c: "manufactory", fx: { order: -2 } },
    { n: "Рециркуляторные ярусы", d: "Переработка биоотходов даёт пищевые брикеты трупного крахмала.", r: { provisions: 24, organics: 10 }, c: "raw", fx: { order: -2 } },
    { n: "Улейные банды-вербовщики", d: "Из подулья гребут бесконечных рекрутов и штрафников.", r: { manpower: 24, weapons: 6 }, c: "military", fx: { def: 12, order: -4 } }
  ],
  forge:      [
    { n: "Кузня-храм Омниссии", d: "Священный комплекс Механикус — флагманский выпуск техники.", r: { tech: 24, archeotech: 4 }, c: "manufactory", fx: { def: 10, pf: 0.5 } },
    { n: "Генаторий", d: "Плазменные реакторы питают заводы энергией и куют пласталь.", r: { plasteel: 28, tech: 10 }, c: "manufactory" },
    { n: "Плавильные конвейеры", d: "Механикус льёт пласталь непрерывным потоком.", r: { plasteel: 40 }, c: "manufactory" },
    { n: "Сборочная линия титанов", d: "Стапели Легио Титаникус для боевых машин и тяжёлого оружия.", r: { weapons: 24, tech: 12 }, c: "manufactory", fx: { def: 18, pf: 1 } },
    { n: "Реликварий СШК", d: "Хранилище шаблонов Стандартного Шаблонного Конструкта.", r: { archeotech: 16, tech: 12 }, c: "research", fx: { pf: 1 } }
  ],
  agri:       [
    { n: "Ирригационные каналы", d: "Сеть каналов орошает бесконечные поля.", r: { provisions: 36, organics: 20 }, c: "raw", fx: { order: 4 } },
    { n: "Животноводческие континенты", d: "Стада гроксов на целых материках.", r: { provisions: 32, organics: 24 }, c: "raw" },
    { n: "Океанические фермы", d: "Планктонные и рыбные плантации мирового океана.", r: { provisions: 40, organics: 18 }, c: "raw" },
    { n: "Зернохранилища-ульи", d: "Гигантские силосы и биопроцессоры готовят провизию к вывозу.", r: { provisions: 26, organics: 12 }, c: "infra", fx: { order: 4 } }
  ],
  mining:     [
    { n: "Глубинные стволы", d: "Шахты уходят в мантию за богатой рудой и адамантием.", r: { ore: 30, adamantium: 12 }, c: "raw" },
    { n: "Орбитальный рудный лифт", d: "Космический лифт поднимает руду прямо на орбитальные баржи.", r: { ore: 24, plasteel: 8 }, c: "infra", fx: { pf: 0.5 } },
    { n: "Криогазовая добыча", d: "Извлечение флогистона и прометия из ледяных пластов.", r: { phlogiston: 18, promethium: 14 }, c: "raw" },
    { n: "Обогатительные комбинаты", d: "Обогащение руды и выплавка пластали прямо у шахт.", r: { plasteel: 32 }, c: "manufactory" }
  ],
  quarry:     [
    { n: "Карьеры чёрного камня", d: "Добыча редчайшего чёрного камня и археотеха.", r: { adamantium: 22, archeotech: 14 }, c: "raw", fx: { pf: 0.5 } },
    { n: "Глубинные буровые", d: "Скважины вскрывают адамантиевые жилы.", r: { adamantium: 18, ore: 16 }, c: "raw" },
    { n: "Плавильни адамантия", d: "Обработка сверхтвёрдого металла в броневые слитки.", r: { adamantium: 14, plasteel: 18 }, c: "manufactory", fx: { def: 8 } }
  ],
  industrial: [
    { n: "Тяжёлые мануфактории", d: "Конвейеры штампуют пласталь и узлы в промышленных объёмах.", r: { plasteel: 38 }, c: "manufactory" },
    { n: "Перерабатывающие комбинаты", d: "Переплавка руды в пласталь и вооружение целыми материками.", r: { plasteel: 32, weapons: 12 }, c: "manufactory" },
    { n: "Химзаводы прометия", d: "Крекинг и синтез топлива и реагентов.", r: { promethium: 22, plasteel: 10 }, c: "manufactory" }
  ],
  fortress:   [
    { n: "Бастионные линии", d: "Кольца укреплений и орудийных капониров.", r: { manpower: 16, weapons: 14 }, c: "military", fx: { def: 24, order: 6 } },
    { n: "Учебные лагеря", d: "Полигоны готовят закалённые полки Астра Милитарум.", r: { manpower: 28 }, c: "military", fx: { def: 14, order: 4 } },
    { n: "Подземные арсеналы", d: "Скрытые бункеры с боезапасом и бронетехникой.", r: { weapons: 20 }, c: "manufactory", fx: { def: 16 } },
    { n: "Орбитальные оборонные лазеры", d: "Батареи «земля-космос» простреливают систему.", r: { weapons: 14 }, c: "military", fx: { def: 30, order: 4 } }
  ],
  knight:     [
    { n: "Залы Рыцарей", d: "Родовые чертоги благородных пилотов-Рыцарей.", r: { manpower: 10, weapons: 14 }, c: "military", fx: { def: 24, order: 8, pf: 0.5 } },
    { n: "Кузни благородных домов", d: "Ремонт и постройка боевых шагоходов и узлов.", r: { tech: 16, weapons: 12 }, c: "manufactory", fx: { def: 10 } },
    { n: "Сокольничьи угодья", d: "Феодальные владения кормят и растят верных вассалов.", r: { provisions: 18, manpower: 12, organics: 10 }, c: "raw", fx: { order: 4 } }
  ],
  shrine:     [
    { n: "Колоссальный собор", d: "Храм-исполин, куда стекаются паломники сектора.", r: { manpower: 16 }, c: "faith", fx: { order: 14, orderDrift: 3, pf: 1 } },
    { n: "Дороги паломников", d: "Тракты и приюты для нескончаемых процессий.", r: { provisions: 14, manpower: 12 }, c: "infra", fx: { order: 6 } },
    { n: "Реликварий святого", d: "Хранилище мощей, источающих чудеса и привлекающих дары.", r: { archeotech: 10 }, c: "faith", fx: { order: 10, orderDrift: 2, pf: 1 } }
  ],
  cardinal:   [
    { n: "Кафедральный комплекс", d: "Резиденция кардинала и центр Имперского Культа.", r: { manpower: 18 }, c: "faith", fx: { order: 16, orderDrift: 3, pf: 1 } },
    { n: "Святилище паломничества", d: "Крупный центр паломничества и щедрых подаяний.", r: { provisions: 14, manpower: 12 }, c: "faith", fx: { order: 10, orderDrift: 2, pf: 0.5 } },
    { n: "Схолы прогениум", d: "Приюты-школы воспитывают безупречно верных слуг Империума.", r: { manpower: 14 }, c: "faith", fx: { order: 8, def: 10, orderDrift: 2 } }
  ],
  civilised:  [
    { n: "Промышленный пояс", d: "Индустриальная зона городов-фабрик.", r: { plasteel: 26, tech: 8 }, c: "manufactory" },
    { n: "Торговые биржи", d: "Финансовые дома и склады оживляют межсистемную коммерцию.", r: { provisions: 14 }, c: "infra", fx: { pf: 1, order: 4 } },
    { n: "Университарии", d: "Схолы и лектории готовят техножрецов, писцов и офицеров.", r: { tech: 16 }, c: "research", fx: { order: 4 } },
    { n: "Медиакартели", d: "Пропаганда и вокс-сети сплачивают население.", r: { manpower: 12 }, c: "infra", fx: { order: 8, orderDrift: 2 } }
  ],
  penal:      [
    { n: "Каторжные рудники", d: "Труд осуждённых даёт руду без счёта.", r: { ore: 30, manpower: 10 }, c: "raw", fx: { order: -4 } },
    { n: "Штрафные легионы", d: "Формирование частей смертников из заключённых.", r: { manpower: 24, weapons: 8 }, c: "military", fx: { def: 14, order: -4 } },
    { n: "Трудовые блоки", d: "Мануфактории на принудительном труде: пласталь любой ценой.", r: { plasteel: 30 }, c: "manufactory", fx: { order: -6 } }
  ],
  feudal:     [
    { n: "Рыцарские ордена", d: "Верховая знать и её дружины идут на службу.", r: { manpower: 16, weapons: 6 }, c: "military", fx: { def: 14, order: 6 } },
    { n: "Гильдии ремесленников", d: "Цеха кузнецов и мастеров ручной работы.", r: { plasteel: 16, organics: 8 }, c: "manufactory", fx: { order: 4 } },
    { n: "Пахотные вотчины", d: "Крестьянские наделы кормят королевства и экспорт.", r: { provisions: 26, organics: 16 }, c: "raw", fx: { order: 4 } }
  ],
  feral:      [
    { n: "Охотничьи племена", d: "Дикие воины — отличный материал для элитных рекрутов.", r: { manpower: 24, organics: 8 }, c: "military", fx: { def: 16 } },
    { n: "Священные рощи отбора", d: "Обряды инициации выявляют сильнейших.", r: { manpower: 16 }, c: "faith", fx: { order: 8, def: 6 } },
    { n: "Звериные загоны", d: "Приручённые твари и охота дают пропитание и ценную органику.", r: { organics: 20, provisions: 12 }, c: "raw" }
  ],
  pleasure:   [
    { n: "Курортные шпили", d: "Роскошные комплексы для знати сектора.", r: { provisions: 16, organics: 10 }, c: "infra", fx: { pf: 1, order: 8 } },
    { n: "Сады наслаждений", d: "Заповедные парки и оранжереи редкой флоры.", r: { organics: 22, provisions: 10 }, c: "raw", fx: { order: 6 } },
    { n: "Дома искусств", d: "Меценатство, аукционы и торговля предметами роскоши.", r: { provisions: 10 }, c: "infra", fx: { pf: 1, order: 6 } }
  ],
  frontier:   [
    { n: "Форт колонистов", d: "Частокол и блокгаузы защищают первопоселенцев.", r: { manpower: 12, weapons: 6 }, c: "military", fx: { def: 14, order: 6 } },
    { n: "Старательские заимки", d: "Дикая, необложенная добыча руды и топлива.", r: { ore: 22, promethium: 10 }, c: "raw" },
    { n: "Фактория", d: "Торговый пост скупает добычу и снабжает поселенцев.", r: { provisions: 14, manpower: 6 }, c: "infra", fx: { pf: 0.5, order: 4 } }
  ],
  research:   [
    { n: "Экспедиционные лагеря", d: "Полевые базы исследователей и картографов.", r: { tech: 14, organics: 8 }, c: "research", fx: { pf: 0.5 } },
    { n: "Ксеноархив", d: "Каталогизация находок, реликвий и ксенообразцов.", r: { tech: 12, archeotech: 8, xenotech: 4 }, c: "research", fx: { scrutiny: 1 } }
  ],
  warZone:    [
    { n: "Полевые арсеналы", d: "Укреплённые склады боепитания среди руин фронта.", r: { weapons: 16 }, c: "manufactory", fx: { def: 14 } },
    { n: "Сборные пункты", d: "Мобилизация уцелевших и ветеранов в новые части.", r: { manpower: 20 }, c: "military", fx: { def: 12, order: 4 } },
    { n: "Трофейные команды", d: "Сбор брошенной техники и лома с полей боёв.", r: { ore: 18, plasteel: 12 }, c: "raw" }
  ]
};
// Фракционные улучшения (сверх общеимперских) — по владельцу мира.
const IMP_FACTION = {
  mechanicus: [
    { n: "Святилище Омниссии", d: "Храм Культа Механикус освящает машины и куёт технику.", r: { tech: 20 }, c: "manufactory", fx: { order: 6, def: 8 } },
    { n: "Ряды сервиторов", d: "Лоботомированные слуги-машины пополняют рабочую силу без лишних бунтов.", r: { manpower: 24 }, c: "infra", fx: { order: 4 } },
    { n: "Раскопки археотеха", d: "Поиск утерянных СШК и реликтовых технологий.", r: { archeotech: 16, tech: 8 }, c: "research", fx: { pf: 0.5 } },
    { n: "Когитаторный кластер", d: "Расчётные машины и датасмиты оптимизируют логистику.", r: { tech: 18 }, c: "research", fx: { order: 4 } },
    { n: "Легио кибернетика", d: "Сборка боевых автоматонов и тяжёлого вооружения.", r: { weapons: 18, tech: 10 }, c: "manufactory", fx: { def: 18 } }
  ],
  astartes: [
    { n: "Крепость-монастырь", d: "Твердыня Ордена Космодесанта: арсеналы, реликвии, флот.", r: { manpower: 10, weapons: 16 }, c: "military", fx: { def: 32, order: 12 } },
    { n: "Неофитские полигоны", d: "Отбор и обучение будущих Астартес из аспирантов.", r: { manpower: 18 }, c: "military", fx: { def: 14, order: 4 } },
    { n: "Апотекарион", d: "Ген-семя и полевая хирургия сохраняют воинов и кадры.", r: { manpower: 12, organics: 8 }, c: "research", fx: { order: 4 } },
    { n: "Реклюзиам", d: "Капелланы крепят веру и несокрушимый дух Ордена.", r: { manpower: 8 }, c: "faith", fx: { order: 14, orderDrift: 3, def: 8 } },
    { n: "Оружейные Ордена", d: "Реликтовое вооружение и доспехи под опекой техномаринов.", r: { weapons: 18, archeotech: 6 }, c: "manufactory", fx: { def: 12 } }
  ],
  rogueTrader: [
    { n: "Торговая фактория", d: "Караванный узел Вольного Торговца в глубоком космосе.", r: { provisions: 18 }, c: "infra", fx: { pf: 1, order: 4 } },
    { n: "Династические доки", d: "Частные верфи и ремонтные стапели с приоритетом для флагмана.", r: { plasteel: 20 }, c: "manufactory", fx: { shipyard: true, def: 10 } },
    { n: "Наёмные хускарлы", d: "Личная армия и абордажники под флагом династии.", r: { manpower: 16, weapons: 10 }, c: "military", fx: { def: 18, order: 6 } },
    { n: "Ксенос-контакты", d: "Рискованная, но баснословно выгодная торговля чуждыми диковинами.", r: { xenotech: 14, provisions: 8 }, c: "arcane", fx: { pf: 1, scrutiny: 1, order: -4 } },
    { n: "Каперский патент", d: "Грамота Вольного Торговца узаконивает захват добычи и трофеев.", r: { plasteel: 14, weapons: 8 }, c: "decree", fx: { pf: 1, def: 6 } }
  ],
  chaos: [
    { n: "Осквернённые кузни", d: "Тёмные механикумы куют оружие под шёпот варпа.", r: { weapons: 22, heretek: 12 }, c: "manufactory", fx: { def: 10, scrutiny: 2 } },
    { n: "Капища Тёмных Богов", d: "Кровавые алтари собирают отступников и культистов.", r: { manpower: 22 }, c: "faith", fx: { order: 8, scrutiny: 2 } },
    { n: "Ямы рабов", d: "Пленники и жертвы для трудов и ритуалов.", r: { manpower: 20, organics: 10 }, c: "arcane", fx: { order: -6, scrutiny: 1 } },
    { n: "Варп-горнила", d: "Еретех-лаборатории оскверняют технологию.", r: { heretek: 18, tech: 8 }, c: "research", fx: { scrutiny: 2 } },
    { n: "Легионы отступников", d: "Формирование банд предателей и еретиков.", r: { manpower: 18, weapons: 12 }, c: "military", fx: { def: 20, scrutiny: 1 } }
  ]
};
const IMP_HUMANS = [
  { n: "Племенные дружины", d: "Воинственные кланы поставляют бойцов.", r: { manpower: 20 }, c: "military", fx: { def: 12 } },
  { n: "Самопальные мастерские", d: "Кустарные, но многочисленные плавильни и прокат.", r: { plasteel: 24 }, c: "manufactory" },
  { n: "Свободные рудники", d: "Никем не обложенная добыча руды.", r: { ore: 24 }, c: "raw" },
  { n: "Прометиевые ямы", d: "Открытая добыча горючего кустарным способом.", r: { promethium: 16 }, c: "raw" },
  { n: "Космопорт анклава", d: "Связь с соседними мирами и торговля.", r: { provisions: 14, manpower: 6 }, c: "infra", fx: { order: 4, shipyard: true } },
  { n: "Локальные верфи", d: "Постройка и починка собственного флота анклава.", r: { plasteel: 18 }, c: "manufactory", fx: { shipyard: true, def: 8 } },
  { n: "Аграрные общины", d: "Самодостаточное земледелие.", r: { provisions: 26, organics: 14 }, c: "raw", fx: { order: 4 } },
  { n: "Совет старейшин", d: "Зачатки государственности и гражданского порядка.", r: { manpower: 10, provisions: 6 }, c: "decree", fx: { order: 10, orderDrift: 2 } },
  { n: "Народное ополчение", d: "Всеобщее вооружение общины для защиты.", r: { manpower: 16, weapons: 6 }, c: "military", fx: { def: 14, order: 4 } }
];
const IMP_XENO = {
  ork:      [{ n: "Грибные плантации", d: "Споровые поля плодят орочью орду без счёта.", r: { manpower: 30, provisions: 14 }, c: "raw" }, { n: "Мастерские мекбоев", d: "Мекбои клепают пушки и багги из любого хлама.", r: { xenotech: 20, weapons: 16 }, c: "manufactory", fx: { def: 10 } }, { n: "Зога-арена", d: "Бои крепят боевой дух Вааагх!.", r: { manpower: 16 }, c: "military", fx: { def: 14, order: 6 } }, { n: "Шахты громил", d: "Грубая, но обильная добыча металла.", r: { ore: 26 }, c: "raw" }, { n: "Идол Горка и Морка", d: "Исполинский тотем сплачивает орду в Вааагх!.", r: { manpower: 16 }, c: "faith", fx: { order: 10, def: 8 } }],
  necron:   [{ n: "Пробуждённый монолит", d: "Древняя машина возобновляет протоколы реанимации.", r: { xenotech: 30 }, c: "arcane", fx: { def: 24 } }, { n: "Канопический склеп", d: "Скарабеи восстанавливают воинов из праха.", r: { xenotech: 22 }, c: "arcane", fx: { def: 14 } }, { n: "Призмат-реактор", d: "Сбор живой энергии в системы гробницы.", r: { xenotech: 18, adamantium: 12 }, c: "research" }, { n: "Звёздная стела", d: "Геомантический контроль над миром.", r: { xenotech: 16 }, c: "arcane", fx: { order: 12 } }, { n: "Гробничные заводы", d: "Конструкторы куют некродермис и оружие.", r: { xenotech: 18, weapons: 12 }, c: "manufactory" }],
  aeldari:  [{ n: "Псайматрица духов-камней", d: "Кристальная сеть направляет жизнь мира.", r: { xenotech: 26 }, c: "arcane", fx: { order: 14 } }, { n: "Сады бесконечности", d: "Тонкая био-инженерия Азуриан.", r: { organics: 20, xenotech: 12 }, c: "raw", fx: { order: 6 } }, { n: "Паутинный портал", d: "Скрытый проход в Сеть.", r: { xenotech: 18 }, c: "arcane", fx: { pf: 1 } }, { n: "Кузни костей", d: "Выращивание призрачной кости и оружия.", r: { xenotech: 18, weapons: 12 }, c: "manufactory" }, { n: "Купола аспектов", d: "Храмы боевых аспектов готовят воинов.", r: { manpower: 12, weapons: 8 }, c: "military", fx: { def: 20 } }],
  drukhari: [{ n: "Гематрические шпили", d: "Сбор боли питает их технологии.", r: { xenotech: 22, weapons: 10 }, c: "arcane", fx: { scrutiny: 1 } }, { n: "Невольничьи загоны", d: "Добыча рабов для Комморры.", r: { manpower: 20 }, c: "arcane", fx: { order: -4 } }, { n: "Теневые верфи", d: "Постройка стремительных налётных судов.", r: { xenotech: 18, weapons: 10 }, c: "manufactory", fx: { shipyard: true } }, { n: "Гемункул-лаборатории", d: "Плоть-механики создают чудовищ и снадобья.", r: { xenotech: 18, organics: 8 }, c: "research" }, { n: "Арены Комморры", d: "Кровавые бои поставляют бойцов и муку.", r: { manpower: 16, weapons: 6 }, c: "military", fx: { def: 16, order: 6 } }],
  tau:      [{ n: "Производственный анклав", d: "Эффективные фабрики касты Земли.", r: { xenotech: 16, plasteel: 16 }, c: "manufactory" }, { n: "Гидропонные купола", d: "Снабжение касты Земли провизией.", r: { provisions: 28, organics: 14 }, c: "raw", fx: { order: 4 } }, { n: "Учебный лагерь касты Огня", d: "Подготовка воинов Тау и их боевых костюмов.", r: { manpower: 16, weapons: 10 }, c: "military", fx: { def: 18, order: 6 } }, { n: "Порт касты Воздуха", d: "Космодром и торговые маршруты Империи Тау.", r: { provisions: 14, manpower: 6 }, c: "infra", fx: { shipyard: true, order: 4 } }, { n: "Лаборатории Эфирных", d: "Исследования пульсарной технологии.", r: { xenotech: 18, tech: 10 }, c: "research", fx: { order: 6 } }],
  kroot:    [{ n: "Гнездовья стай", d: "Рост и адаптация боевых стай.", r: { manpower: 25, organics: 12 }, c: "raw" }, { n: "Шейперские святилища", d: "Управляемая эволюция Крут.", r: { xenotech: 12, manpower: 12 }, c: "research", fx: { order: 6 } }, { n: "Охотничьи угодья", d: "Дикие леса кормят и закаляют крутов.", r: { organics: 18, provisions: 10 }, c: "raw" }, { n: "Наёмные когорты", d: "Стаи Крут продаются как наёмники.", r: { manpower: 16, weapons: 6 }, c: "military", fx: { def: 14, pf: 0.5 } }],
  stryxis:  [{ n: "Меновые свалки", d: "Сортировка трофеев на продажу.", r: { xenotech: 16, plasteel: 12 }, c: "arcane", fx: { pf: 0.5 } }, { n: "Караван-рой", d: "Мобильные мастерские Стиксис.", r: { xenotech: 14 }, c: "manufactory" }, { n: "Загоны диковин", d: "Торговля рабами, тварями и артефактами.", r: { manpower: 12, organics: 8 }, c: "arcane" }],
  yuvath:   [{ n: "Тёмные верфи", d: "Постройка проклятых конструктов.", r: { xenotech: 20, heretek: 12 }, c: "manufactory", fx: { shipyard: true, scrutiny: 2 } }, { n: "Узловой алтарь", d: "Связь конструкций с варпом.", r: { xenotech: 14, heretek: 12 }, c: "arcane", fx: { scrutiny: 2 } }, { n: "Пастыри пустоты", d: "Подчинение варп-тварей воле Ю'Ват.", r: { xenotech: 12, manpower: 8 }, c: "arcane", fx: { def: 14 } }],
  rakgol:   [{ n: "Кровавые гнездовья", d: "Ярусы, где плодятся озверевшие раколы.", r: { manpower: 22, organics: 8 }, c: "raw" }, { n: "Кибер-мясницкие", d: "Грубая имплантация оружия в плоть.", r: { weapons: 16, heretek: 8 }, c: "manufactory" }, { n: "Логова стай", d: "Дикие орды раколов рвутся в бой.", r: { manpower: 16, weapons: 6 }, c: "military", fx: { def: 16 } }],
  hrud:     [{ n: "Норные лабиринты", d: "Туннели мигрирующего роя Хруд.", r: { xenotech: 14, manpower: 12 }, c: "arcane", fx: { def: 12 } }, { n: "Энтропийные ямы", d: "Поле распада разрушает и добывает металл.", r: { ore: 20, xenotech: 8 }, c: "raw" }, { n: "Стойбища роя", d: "Многочисленный рой поставляет бойцов.", r: { manpower: 18 }, c: "military", fx: { def: 12 } }],
  slaugth:  [{ n: "Гнилостные ульи", d: "Мозго-черви разлагают жертв в биомассу.", r: { organics: 20, xenotech: 8 }, c: "raw" }, { n: "Плоть-лаборатории", d: "Отвратительные опыты над телами и разумом.", r: { xenotech: 18, heretek: 8 }, c: "research", fx: { scrutiny: 1 } }, { n: "Инфильтрат-кельи", d: "Сеть агентов в чужих телах и обществах.", r: { xenotech: 14 }, c: "arcane", fx: { pf: 0.5 } }],
  enslaver: [{ n: "Варп-разрыв", d: "Пробой в имматериум множит поработителей.", r: { xenotech: 22, heretek: 12 }, c: "arcane", fx: { scrutiny: 2 } }, { n: "Псионические ульи", d: "Порабощённые псайкеры-марионетки.", r: { manpower: 18, xenotech: 8 }, c: "arcane", fx: { def: 14 } }],
  _generic: [{ n: "Ксено-цитадель", d: "Укреплённое ядро чуждого присутствия.", r: { xenotech: 20 }, c: "military", fx: { def: 18 } }, { n: "Чужие фермы", d: "Странное, но обильное хозяйство.", r: { organics: 18, manpower: 12 }, c: "raw" }, { n: "Неведомые мастерские", d: "Производство чуждых изделий.", r: { xenotech: 18 }, c: "manufactory" }, { n: "Ксено-святилище", d: "Капище неведомых культов сплачивает чужаков.", r: { manpower: 12 }, c: "faith", fx: { order: 10 } }]
};
// Улучшения станций/верфей/орбитальных объектов (по группе фракции).
const IMP_STATION = {
  imperial:   [
    { n: "Причальные доки", d: "Расширенные стыковочные узлы и краны для конвоев.", r: { provisions: 14 }, c: "infra", fx: { shipyard: true, order: 4 } },
    { n: "Орбитальная верфь", d: "Стапели для постройки и ремонта пустотных судов.", r: { plasteel: 24 }, c: "manufactory", fx: { shipyard: true, def: 10, pf: 0.5 } },
    { n: "Оборонные платформы", d: "Кольцо орудийных и ракетных платформ на орбите.", r: { weapons: 12 }, c: "military", fx: { def: 24 } },
    { n: "Грузовые трюмы", d: "Огромные склады под перевалку грузов и провизии.", r: { provisions: 16 }, c: "infra", fx: { pf: 0.5 } },
    { n: "Пустотные щиты", d: "Усиленная защита станции от обстрела и абордажа.", r: { manpower: 6, weapons: 6 }, c: "military", fx: { def: 20, order: 4 } },
    { n: "Астропатический ретранслятор", d: "Дальняя псионическая связь и координация сектора.", r: { tech: 12 }, c: "research", fx: { order: 6, pf: 0.5 } },
    { n: "Скрытый арсенал", d: "Замаскированный склад тяжёлого вооружения.", r: { weapons: 16 }, c: "manufactory", fx: { def: 12 } },
    { n: "Таможенный пост", d: "Контроль и пошлины с проходящих торговых судов.", r: { provisions: 10, manpower: 6 }, c: "decree", fx: { pf: 1, order: 4 } }
  ],
  mechanicus: [
    { n: "Ремонтные доки", d: "Сервиторские бригады чинят корпуса и системы.", r: { plasteel: 20, tech: 8 }, c: "manufactory", fx: { shipyard: true } },
    { n: "Кузнечные ангары", d: "Орбитальное производство узлов и орудий.", r: { tech: 16, weapons: 10 }, c: "manufactory", fx: { def: 10 } },
    { n: "Архивные когитаторы", d: "Хранилища данных и расчётные машины.", r: { tech: 14 }, c: "research", fx: { order: 4 } },
    { n: "Тайные лаборатории", d: "Сокрытые исследования за семью печатями.", r: { tech: 14, archeotech: 10 }, c: "research", fx: { scrutiny: 1 } }
  ],
  humans:     [
    { n: "Торговые причалы", d: "Оживлённый перевалочный узел анклава.", r: { provisions: 14 }, c: "infra", fx: { shipyard: true, pf: 0.5 } },
    { n: "Кустарная верфь", d: "Собирают и латают суда из чего придётся.", r: { plasteel: 16 }, c: "manufactory", fx: { shipyard: true } },
    { n: "Контрабандные трюмы", d: "Скрытые отсеки для нелегального груза.", r: { provisions: 10, weapons: 6 }, c: "arcane", fx: { pf: 0.5, scrutiny: 1 } }
  ],
  xeno:       [
    { n: "Ксено-доки", d: "Причалы чуждой архитектуры.", r: { xenotech: 14 }, c: "infra", fx: { shipyard: true } },
    { n: "Чужие фабрикаторы", d: "Производство непостижимых изделий.", r: { xenotech: 18 }, c: "manufactory" },
    { n: "Сокрытые причалы", d: "Замаскированные стоянки для рейдов.", r: { xenotech: 14 }, c: "arcane", fx: { def: 12 } }
  ],
  pirate:     [
    { n: "Орудийные палубы", d: "Сплошные ряды трофейных пушек.", r: { weapons: 14 }, c: "military", fx: { def: 20 } },
    { n: "Трюмы добычи", d: "Тайники с награбленным.", r: { plasteel: 14, weapons: 6 }, c: "arcane", fx: { pf: 0.5 } },
    { n: "Сокрытые причалы", d: "Замаскированные стоянки рейдеров.", r: { manpower: 8, weapons: 6 }, c: "arcane", fx: { shipyard: true, def: 10 } },
    { n: "Невольничий рынок", d: "Торг захваченными пленниками.", r: { manpower: 16 }, c: "arcane", fx: { pf: 0.5, order: -6, scrutiny: 1 } }
  ]
};
// Индекс стратегических эффектов по названию улучшения (обратная совместимость со старыми сохранёнными планетами).
const IMP_FX_BY_NAME = (() => {
  const map = {};
  const addList = (arr) => { for (const p of (arr || [])) if (p?.n && p.fx) map[p.n] = p.fx; };
  addList(IMP_COMMON);
  addList(IMP_HUMANS);
  for (const arr of Object.values(IMP_CLASS)) addList(arr);
  for (const arr of Object.values(IMP_FACTION)) addList(arr);
  for (const arr of Object.values(IMP_XENO)) addList(arr);
  for (const arr of Object.values(IMP_STATION)) addList(arr);
  return Object.freeze(map);
})();

const IMP_CAT_DEFAULT_FX = Object.freeze({
  military: { def: 12 },
  faith:    { order: 8, orderDrift: 1 }
});

/** Стратегические эффекты улучшения (Оборона, Порядок, ФП, Верфь, Внимание Ордосов). */
export function improvementEffects(imp) {
  if (imp?.fx && typeof imp.fx === "object" && Object.keys(imp.fx).length) return imp.fx;
  if (imp?.name && IMP_FX_BY_NAME[imp.name]) return IMP_FX_BY_NAME[imp.name];
  if (imp?.n && IMP_FX_BY_NAME[imp.n]) return IMP_FX_BY_NAME[imp.n];
  return IMP_CAT_DEFAULT_FX[imp?.cat || imp?.c] || {};
}

// Видимость улучшений: «scout» — скрыто до разведки; «secret» — тайное (видно после раскрытия).
const IMP_SCOUT  = new Set(["Указ о тыловом производстве", "Пробуждённый монолит", "Псайматрица духов-камней",
  "Реликварий святого", "Совет старейшин", "Архивные когитаторы", "Астропатический ретранслятор", "Шейперские святилища",
  "Раскопки археотеха", "Реликварий СШК", "Апотекарион", "Ксенос-контакты", "Плоть-лаборатории", "Инфильтрат-кельи"]);
const IMP_SECRET = new Set(["Подземные арсеналы", "Реликварий СШК", "Канопический склеп", "Призмат-реактор",
  "Невольничьи загоны", "Теневые верфи", "Тёмные верфи", "Узловой алтарь", "Гематрические шпили",
  "Скрытый арсенал", "Тайные лаборатории", "Контрабандные трюмы", "Сокрытые причалы", "Трюмы добычи", "Паутинный портал",
  "Осквернённые кузни", "Капища Тёмных Богов", "Ямы рабов", "Варп-горнила", "Легионы отступников",
  "Варп-разрыв", "Псионические ульи", "Гемункул-лаборатории", "Невольничий рынок", "Гнилостные ульи", "Узловой алтарь"]);

function stationGroup(key) {
  return key === "xenos" ? "xeno" : key === "humans" ? "humans"
    : key === "mechanicus" ? "mechanicus" : ["pirates", "heretics", "chaos"].includes(key) ? "pirate" : "imperial";
}
// Кол-во улучшений по масштабу объекта.
function colonyImpCount(o) {
  if (o.bodyType === "station" || o.bodyType === "derelict") return 1 + (chance(0.55) ? 1 : 0);
  const big = ["hive", "forge", "civilised", "industrial"].includes(o.worldClass);
  const mid = ["agri", "mining", "quarry", "fortress", "cardinal", "shrine", "knight", "penal"].includes(o.worldClass);
  let n = big ? 2 + (chance(0.7) ? 1 : 0) + (chance(0.4) ? 1 : 0)
        : mid ? 1 + (chance(0.7) ? 1 : 0) + (chance(0.3) ? 1 : 0)
              : 1 + (chance(0.5) ? 1 : 0);
  if (["vast", "gargantuan"].includes(o.size)) n += 1;
  return Math.max(1, n);
}
// Генерирует улучшения по типу мира / фракции / виду ксеносов / типу объекта.
// Пул доступных улучшений для тела (для ручного выбора при «постройке»).
export function improvementPool(o = {}) {
  const station = o.bodyType === "station" || o.bodyType === "derelict";
  if (station) return IMP_STATION[stationGroup(o.key)] || IMP_STATION.imperial;
  if (o.key === "xenos") return IMP_XENO[o.sp] || IMP_XENO._generic;
  if (o.key === "humans") return IMP_HUMANS;
  // Империум и родственные фракции: общее + класс мира + фракционные улучшения.
  const factionKey = ({ heretics: "chaos", chaos: "chaos", mechanicus: "mechanicus",
    astartes: "astartes", rogueTrader: "rogueTrader" })[o.key];
  return [...IMP_COMMON, ...(IMP_CLASS[o.worldClass] || []), ...(IMP_FACTION[factionKey] || [])];
}
// Готовый объект улучшения по записи пула {n,d,r,c,fx}.
export function makeImprovement(p) {
  return {
    id: rid(),
    name: p.n,
    desc: p.d || "",
    res: { ...(p.r || {}) },
    cat: p.c || "",
    ...(p.fx ? { fx: { ...p.fx } } : {}),
    hidden: IMP_SCOUT.has(p.n),
    secret: IMP_SECRET.has(p.n)
  };
}
// Метаданные категории улучшения (для UI). Возвращает {label} или null.
export function improvementCategory(cat) {
  return IMP_CATEGORIES[cat] || null;
}
export function genImprovements(o = {}) {
  const pool = improvementPool(o);
  const count = o.count || colonyImpCount(o);
  return sample(pool, Math.min(count, pool.length)).map(makeImprovement);
}

// Сбалансированные производственные цепочки для мануфакторумов (без саморазрушения):
//   1 пласталь = 1.5 руды · 1 провизия (заводская) = 1.5 органики · 1 оружие = 1.5 пластали · 1 техника = 2 пластали.
export const PRODUCTION_INPUTS = {
  plasteel:   { ore: 1.5 },
  provisions: { organics: 1.5 },
  weapons:    { plasteel: 1.5 },
  tech:       { plasteel: 2 }
};
const PRODUCT_KEYS = ["weapons", "tech", "plasteel", "provisions"];
// Эффективное ПРОИЗВОДСТВО улучшения (res с поправкой на категорию):
// военные улучшения (казармы/гарнизоны/бастионы) НЕ куют оружие — они дают Оборону, Порядок и рекрутов,
// а оружие расходуют на снабжение войск.
export function improvementOutput(imp) {
  const res = { ...(imp?.res || {}) };
  if (imp?.cat === "military" && res.weapons) delete res.weapons;
  return res;
}
// Сбалансированный расход (upkeep) улучшения. Явно заданная ГМом стоимость (custom) — приоритетна.
// Заводские цепочки сырья применяются ТОЛЬКО к мануфакторумам (и мягкий расход пластали для науки),
// чтобы фермы, космопорты, соборы и указы никогда не уходили в нелепый дефицит органики/пластали!
export function improvementUpkeep(imp) {
  const out = {};
  const add = (k, v) => { const n = Math.ceil(v); if (n > 0) out[k] = (out[k] || 0) + n; };
  if (imp?.cost && Object.keys(imp.cost).length) {
    for (const [k, v] of Object.entries(imp.cost)) { const n = Number(v) || 0; if (n > 0) out[k] = n; }
    return out;
  }
  const res = imp?.res || {};
  const cat = imp?.cat || "";
  const isMilitary = cat === "military";
  const isManufactory = cat === "manufactory";
  const isResearch = cat === "research";
  let productOut = 0;
  for (const [k, v0] of Object.entries(res)) {
    const v = Number(v0) || 0; if (v <= 0) continue;
    if (isMilitary && k === "weapons") continue;
    if (PRODUCT_KEYS.includes(k)) productOut += v;
    if (isManufactory) {
      const inputs = PRODUCTION_INPUTS[k];
      if (inputs) for (const [ik, ratio] of Object.entries(inputs)) add(ik, v * ratio);
    } else if (isResearch && k === "tech") {
      add("plasteel", v * 0.75);
    }
  }
  if (isMilitary) {
    const scale = (Number(res.manpower) || 0) + (Number(res.weapons) || 0);
    add("weapons", Math.max(4, scale * 0.35));
  }
  // Рабочая сила: постройки, дающие население, её не едят; заводы берут 0.35 от выпуска, прочие — компактный штат 4.
  if ((Number(res.manpower) || 0) <= 0) {
    add("manpower", Math.max(4, Math.round(productOut * (isManufactory ? 0.35 : 0.2))));
  }
  return out;
}
// НЕТТО-поток улучшения по ресурсам: производство минус собственное потребление.
export function improvementFlow(imp) {
  const output = improvementOutput(imp);
  const up = improvementUpkeep(imp);
  const gives = {}, spends = {};
  for (const k of new Set([...Object.keys(output), ...Object.keys(up)])) {
    const flow = (Number(output[k]) || 0) - (Number(up[k]) || 0);
    if (flow > 0) gives[k] = flow;
    else if (flow < 0) spends[k] = -flow;
  }
  return { gives, spends };
}

// ── Генератор системы ────────────────────────────────────────────────────────
const d  = (n) => Math.floor(Math.random() * n) + 1;
const rd = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += d(s); return t; };
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sample = (arr, n) => {
  const a = [...arr]; const out = [];
  while (n-- > 0 && a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]);
  return out;
};
// Взвешенный выбор: weights = [[key, weight], ...]
const pickW = (weights) => {
  const tot = weights.reduce((s, w) => s + w[1], 0);
  let r = Math.random() * tot;
  for (const [k, w] of weights) { if ((r -= w) <= 0) return k; }
  return weights[0][0];
};
const ROMAN = ["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII","XIII","XIV","XV","XVI"];

// Элементы по зонам (тип → вес).
const ZONE_GEN = {
  innerCauldron: { die: 4, min: 0, elements: [
    ["asteroidCluster", 3], ["asteroidField", 2], ["radiationField", 2],
    ["gasGiant", 2], ["planet", 3], ["dustCloud", 1], ["gravityRiptide", 1] ] },
  primaryBiosphere: { die: 3, min: 1, elements: [
    ["planet", 6], ["gasGiant", 2], ["asteroidBelt", 2], ["derelict", 1], ["station", 1] ] },
  // Аномалии здесь НЕ генерируются: они создаются только выделенным генератором
  // (respect настройки «Аномалии» и с полным описанием), см. generateSystem.
  outerReaches: { die: 5, min: 1, elements: [
    ["gasGiant", 4], ["planet", 3], ["asteroidField", 3], ["dustCloud", 3],
    ["derelict", 2], ["warpGate", 1] ] }
};

const CLIMATE_BY_ZONE = {
  innerCauldron:    [["burning", 4], ["hot", 3], ["temperate", 1]],
  primaryBiosphere: [["hot", 2], ["temperate", 5], ["cold", 2]],
  outerReaches:     [["cold", 4], ["ice", 4], ["temperate", 1]]
};

const chance = (p) => Math.random() < p;
const rid = () => globalThis.foundry?.utils?.randomID?.() || Math.random().toString(36).slice(2, 10);
const emptyRes = () => ({ ore: 0, promethium: 0, adamantium: 0, phlogiston: 0, organics: 0,
  plasteel: 0, weapons: 0, tech: 0, provisions: 0, manpower: 0, archeotech: 0, xenotech: 0, heretek: 0, notes: "" });

// Физические характеристики планеты/гиганта (без ресурсов).
// lifeFactor 0..1 — пригодность звезды для жизни (чёрная дыра ≈ 0).
function genPlanetTraits(zone, isGiant, lifeFactor = 1) {
  const t = {};
  t.bodySize = isGiant ? pickW([["vast", 3], ["gargantuan", 2]])
                       : pickW([["lowDensity", 1], ["small", 4], ["large", 3], ["vast", 1]]);
  t.gravity  = t.bodySize === "lowDensity" ? "low"
             : (t.bodySize === "vast" || t.bodySize === "gargantuan") ? pickW([["high", 3], ["normal", 1]])
             : pickW([["low", 1], ["normal", 4], ["high", 1]]);
  t.atmospherePresence = isGiant ? "heavy"
    : pickW([["none", 2], ["thin", 2], ["moderate", 3], ["heavy", 2]]);
  if (t.atmospherePresence !== "none") {
    t.atmosphereType = isGiant ? pickW([["deadly", 3], ["corrosive", 2], ["toxic", 2]])
      : pickW([["deadly", 1], ["corrosive", 2], ["toxic", 2], ["tainted", 3], ["pure", 3]]);
    t.climate = pickW(CLIMATE_BY_ZONE[zone] || CLIMATE_BY_ZONE.primaryBiosphere);
  }
  if (!isGiant && (t.atmosphereType === "pure" || t.atmosphereType === "tainted") && t.climate === "temperate")
    t.habitability = pickW([["liquidWater", 3], ["limitedEcosystem", 3], ["verdant", 2], ["trappedWater", 1]]);
  else if (!isGiant && t.atmospherePresence !== "none")
    t.habitability = pickW([["inhospitable", 5], ["trappedWater", 2], ["liquidWater", 1]]);
  else t.habitability = "inhospitable";
  // Враждебная жизни звезда (красный гигант, белый карлик, чёрная дыра…) глушит обитаемость.
  const lifeH = ["liquidWater", "limitedEcosystem", "verdant"];
  if (lifeH.includes(t.habitability) && Math.random() > lifeFactor)
    t.habitability = pickW([["inhospitable", 3], ["trappedWater", 2]]);
  // Жизнь — почти исключительно в Первичной Биосфере. Вне её — лишь редкая экзотика.
  const ecoH = ["limitedEcosystem", "verdant"];
  if (ecoH.includes(t.habitability) && zone !== "primaryBiosphere") {
    if (Math.random() < 0.10 * lifeFactor) t.exotic = true;   // экзотическая экосистема
    else t.habitability = pickW([["inhospitable", 4], ["trappedWater", 2], ["liquidWater", 1]]);
  }
  // Газовый гигант: редкая экзотика — живые газовые облака.
  if (isGiant && chance(0.05 * (lifeFactor + 0.3))) { t.habitability = "limitedEcosystem"; t.exotic = true; }
  return t;
}

// Ресурсы по типу тела + (опц.) заселённости pop {populated, key} + особенностям.
function genResources(type, traits, pop, features) {
  const r = emptyRes();
  const ab = (w) => pickW(w);
  const rocky = ["planet", "moon", "asteroidBelt", "asteroidField", "asteroidCluster"].includes(type);
  const habit = traits && traits.habitability && traits.habitability !== "inhospitable";
  if (rocky) {
    r.ore        = ab([[0, 2], [25, 3], [40, 3], [60, 2], [75, 1], [90, 1]]);   // руда — обычна
    r.adamantium = ab([[0, 30], [25, 2], [40, 1], [60, 1]]);                    // адамантий — СВЕРХРЕДКИЙ
    r.phlogiston = ab([[0, 34], [25, 1], [40, 1], [60, 1]]);                    // флогистон — СВЕРХРЕДКИЙ
    r.promethium = ab([[0, 8], [25, 2], [40, 1]]);                              // прометий на камне — нечаст
  }
  if (type === "gasGiant" || type === "dustCloud") {
    r.promethium = ab([[25, 2], [40, 3], [60, 3], [75, 2], [90, 1]]);           // прометий — обилен на гигантах
    r.phlogiston = ab([[0, 20], [25, 2], [40, 1]]);                             // флогистон — редок даже здесь
  }
  // Органика (биомасса) — ТОЛЬКО на мирах с реальной жизнью (экосистема/экзотика), и много.
  const lifeWorld = traits && (isLifeHab(traits.habitability) || traits.exotic);
  r.organics = lifeWorld ? ab([[40, 2], [60, 3], [75, 3], [90, 2]]) : 0;
  if (type === "derelict") r.archeotech = ab([[0, 3], [25, 3], [40, 2], [60, 1]]);
  if (features && features.has && features.has("ruinedEmpire"))
    r.archeotech = Math.max(r.archeotech, ab([[25, 2], [40, 2], [60, 1]]));
  // Заселённость: мануфактура и спец-ресурсы.
  if (pop && pop.populated) {
    const xeno = pop.key === "xenos";
    // Людской ресурс (рекруты/население) — есть у всех заселённых миров.
    r.manpower = habit ? ab([[25, 2], [40, 3], [60, 3], [75, 2]]) : ab([[0, 3], [25, 3], [40, 1]]);
    if (xeno) {
      // Ксено-миры производят СВОЁ — ксенотех, а не имперскую технику/оружие/пласталь.
      r.xenotech = Math.max(r.xenotech, ab([[40, 2], [60, 3], [75, 2], [90, 1]]));
    } else {
      r.plasteel   = ab([[0, 2], [25, 3], [40, 3], [60, 2]]);
      r.tech       = ab([[0, 2], [25, 3], [40, 2], [60, 1]]);
      r.weapons    = ab([[0, 3], [25, 3], [40, 2]]);
      r.provisions = habit ? ab([[25, 2], [40, 3], [60, 2]]) : ab([[0, 4], [25, 2]]);
      if (pop.key === "mechanicus") { r.tech = Math.max(r.tech, 60); r.plasteel = Math.max(r.plasteel, 40); r.archeotech = Math.max(r.archeotech, ab([[25, 2], [40, 1]])); }
      if (pop.key === "heretics")   r.heretek  = Math.max(r.heretek, ab([[25, 2], [40, 2], [60, 1]]));
      if (pop.key === "pirates")    r.weapons  = Math.max(r.weapons, ab([[25, 2], [40, 2]]));
    }
  }
  return r;
}

const ALLEG_ENUM = { imperium: "imperial", mechanicus: "mechanicus", astartes: "astartes", rogueTrader: "rogueTrader", humans: "humans", xenos: "xenos", pirates: "unknown", heretics: "chaos" };
const GOV_LABEL  = { imperium: "Имперское правление", mechanicus: "Адептус Механикус", astartes: "Орден Адептус Астартес", rogueTrader: "Владение Вольного Торговца", humans: "Независимое человечество", xenos: "Ксеносы", pirates: "Пиратская вольница", heretics: "Культ Хаоса" };
const STATION_KIND = { imperium: "орбитальная станция", mechanicus: "кузня-станция", astartes: "звёздная крепость", rogueTrader: "торговый порт", humans: "орбитальная станция", xenos: "ксено-конструкт", pirates: "пиратское логово", heretics: "осквернённая станция" };

// ── Тип присутствия по фракции (с учётом логики: у части ксеносов колоний нет) ──
// Фракции, способные основывать постоянные колонии/базы.
const COLONIZERS = new Set(["imperium", "mechanicus", "astartes", "rogueTrader", "humans", "heretics", "tau", "ork", "necron", "kroot", "yuvath"]);
// Присутствие на поверхности планеты.
const SURFACE_PRESENCE = {
  imperium:   ["колония", "улей-город", "аграрный мир", "крепость-монастырь", "имперский гарнизон", "шахтёрское поселение", "космопорт", "миссия Экклезиархии"],
  mechanicus: ["кузнечный мир", "разведывательный форпост", "экспедиция магосов", "раскопки археотеха", "генаторная станция"],
  astartes:   ["крепость-монастырь", "цитадель Ордена", "оплот Астартес", "тренировочный мир", "вербовочный мир", "убежище Ордена"],
  humans:     ["племена дикарей", "вождество", "феодальное королевство", "город-государство", "техно-варвары", "независимая колония", "промышленный анклав", "локальная космо-империя"],
  rogueTrader:["торговая фактория", "частная колония", "перевалочная база", "космопорт", "охотничье угодье"],
  pirates:    ["пиратское логово", "схрон добычи", "разбойничий лагерь", "укреплённое убежище"],
  heretics:   ["культовый оплот", "осквернённое святилище", "рабские ямы", "еретический гарнизон", "капище"],
  ork:        ["лагерь орков", "логово", "Зога", "грабь-дыра", "орочья крепость"],
  tau:        ["колония Тау", "сеп-анклав", "форпост касты Огня", "дипломатическая миссия"],
  necron:     ["гробница-комплекс", "спящая усыпальница", "монолитный двор", "некроновый бастион"],
  kroot:      ["кочевье Крут", "гнездовье", "охотничья стоянка"],
  yuvath:     ["проклятый лабиринт", "узел Ю'Ват", "логово в тенях"],
  // Не-колонисты: только временные опорные точки.
  aeldari:    ["скрытое святилище", "мир-врата", "руины-маяк", "сторожевая башня"],
  drukhari:   ["налётный плацдарм", "портал-проход", "скрытый порт", "ловчая застава"],
  stryxis:    ["стоянка каравана", "торговая свалка", "временный лагерь"],
  _xeno:      ["ксено-поселение", "гнездо", "логово", "становище"]
};
// Присутствие на орбите (станции).
const ORBIT_PRESENCE = {
  imperium:   ["орбитальная станция", "звёздный форт", "док-станция", "сторожевая платформа", "орбитальная верфь", "транзитный шпиль"],
  mechanicus: ["кузня-станция", "орбитальная мануфактория", "ковчег исследований", "орбитальная верфь"],
  astartes:   ["звёздная крепость", "орбитальная цитадель", "сторожевая крепость Ордена", "док-крепость"],
  humans:     ["орбитальная станция", "корабль-ковчег", "торговый пост", "верфь анклава"],
  rogueTrader:["торговый порт", "причальный шпиль", "перевалочная станция", "частная верфь"],
  pirates:    ["пиратское логово", "укреплённый астероид", "схрон в пустоте"],
  heretics:   ["осквернённая станция", "капище в пустоте", "якорь варпа"],
  ork:        ["орочья космо-крепость", "роккета-док", "Зога на орбите"],
  tau:        ["орбитальная станция Тау", "причальное кольцо"],
  necron:     ["орбитальный монолит", "сторожевой спутник-гробница"],
  kroot:      ["варп-корабль Крут (стоянка)"],
  yuvath:     ["конструкт Ю'Ват", "узел в пустоте"],
  aeldari:    ["паутинный портал", "страж-буй", "фрагмент мир-корабля"],
  drukhari:   ["налётный порт", "портал в Коморру", "засадный док"],
  stryxis:    ["корабельный рой Стиксис", "торговая свалка"],
  _xeno:      ["ксено-конструкт", "ксено-станция"]
};
// Возвращает {key, sp}: ключ таблицы присутствия по фракции/виду.
function presKey(key, sp) {
  if (key !== "xenos") return key;
  return SURFACE_PRESENCE[sp] ? sp : "_xeno";
}
function genPresence(key, sp, isStation) {
  const tbl = isStation ? ORBIT_PRESENCE : SURFACE_PRESENCE;
  return pick(tbl[presKey(key, sp)] || tbl._xeno);
}
function canColonize(key, sp) {
  if (key !== "xenos") return COLONIZERS.has(key);
  return COLONIZERS.has(sp);
}

// ── Система обороны (только для ГМа) ───────────────────────────────────────────
const DEF_STRENGTH = [["Незначительная", 4], ["Умеренная", 5], ["Сильная", 3], ["Грозная", 2], ["Несокрушимая", 1]];
const DEF_WEAPONS = {
  imperial:   ["батареи СПО", "макро-пушки ×{n}", "лэнс-турели ×{n}", "ракетные капониры", "пустотные щиты", "орбитальные мины"],
  mechanicus: ["плазма-батареи ×{n}", "лэнс-турели ×{n}", "пустотные щиты", "роботы-стражи", "автоматические капониры ×{n}"],
  astartes:   ["орудия звёздной крепости ×{n}", "лэнс-батареи ×{n}", "пустотные щиты Ордена", "орбитальные бомбардировочные платформы", "макро-батареи цитадели ×{n}"],
  rogueTrader:["наёмные турели ×{n}", "макро-батареи ×{n}", "пустотный щит", "минные поля"],
  humans:     ["турели поселения ×{n}", "зенитные орудия ×{n}", "самодельные батареи", "СПО колонии", "примитивные укрепления"],
  chaos:      ["осквернённые батареи ×{n}", "демон-пушки", "варп-турели ×{n}", "пушки скверны", "поля порчи"],
  xenos:      ["ксено-турели ×{n}", "энергобатареи ×{n}", "гравитационные орудия", "неизвестные эмиттеры"],
  unknown:    ["разнородные орудия ×{n}", "трофейные турели ×{n}", "самодельные пушки"]
};
const DEF_GARRISON = {
  imperial:   ["рота СПО (~{n})", "взвод Гвардии (~{n})", "отделение Скитариев", "сервиторы-стражи", "арбитры (~{n})"],
  mechanicus: ["когорта Скитариев (~{n})", "боевые сервиторы", "кастелаксы-роботы", "техножрецы-стражи (~{n})"],
  astartes:   ["{n} боевых отделений Космодесанта", "боевая рота Ордена (~100)", "ветераны и терминаторы", "дредноуты Ордена", "неофиты и сервиторы (~{n}0)"],
  rogueTrader:["наёмники (~{n})", "корабельная гвардия (~{n})", "хаускарлы дома"],
  humans:     ["ополчение (~{n})", "местная дружина (~{n})", "воины племени (~{n})", "колониальная гвардия (~{n})"],
  chaos:      ["культисты (~{n})", "отступники (~{n})", "Астартес Хаоса (отделение)", "одержимые"],
  xenos:      ["ксено-воины (~{n})", "рой (~{n})", "конструкты-стражи", "охотники (~{n})"],
  unknown:    ["разношёрстная банда (~{n})", "наёмный сброд (~{n})"]
};
const DEF_PATROLS = {
  imperial:   ["{n} патрульных эскортника", "{n} системных монитора", "сторожевые катера"],
  mechanicus: ["{n} исследовательских судна", "вооружённый ковчег", "патрульные сервиторы-дроны"],
  astartes:   ["{n} ударных крейсера Ордена", "звено «Громовых ястребов»", "барджа Ордена"],
  rogueTrader:["{n} вооружённых транспорта", "эскортный фрегат"],
  humans:     ["{n} лёгких корабля", "сторожевые катера", "переоборудованные транспорты"],
  chaos:      ["{n} налётных рейдера", "осквернённый эскорт"],
  xenos:      ["{n} ксено-судна", "звено перехватчиков", "рой малых кораблей"],
  unknown:    ["{n} пиратских судна разного класса", "стая катеров"]
};
function defFaction(key) {
  if (key === "imperium") return "imperial";
  if (key === "mechanicus") return "mechanicus";
  if (key === "astartes") return "astartes";
  if (key === "rogueTrader") return "rogueTrader";
  if (key === "humans") return "humans";
  if (key === "heretics") return "chaos";
  if (key === "xenos") return "xenos";
  return "unknown";
}
// Генерирует блок обороны (масштаб зависит от размера присутствия).
function genDefense(key, scale) {
  const fac = defFaction(key);
  const strength = fac === "astartes" ? pickW([["Сильная", 2], ["Грозная", 3], ["Несокрушимая", 2]]) : pickW(DEF_STRENGTH);
  const tier = ["Незначительная", "Умеренная", "Сильная", "Грозная", "Несокрушимая"].indexOf(strength);
  const base = (scale || 1) * (tier + 1);
  const num = (lo, hi) => Math.max(1, Math.round((lo + Math.random() * (hi - lo)) * (0.6 + base * 0.25)));
  const fill = (s) => s.replace("{n}", num(2, 6));
  const fillT = (s) => s.replace("{n}", num(40, 400) * 5);
  const wp = sample(DEF_WEAPONS[fac], 1 + (tier >= 2 ? 1 : 0)).map(fill).join(", ");
  const gar = fac === "astartes" ? fill(pick(DEF_GARRISON[fac])) : fillT(pick(DEF_GARRISON[fac]));
  const pat = tier >= 1 && chance(0.7) ? fill(pick(DEF_PATROLS[fac])) : "—";
  return { weapons: wp, garrison: gar, patrols: pat, strength, notes: "" };
}

// Добавляет колонии и станции по выбранной заселённости (комбинируется).
function addPopulation(bodies, primaries, starId, inhKeys, xenosSpecies, features, useNames, avoid, dynasty, forcedClasses) {
  const colonizable = primaries.filter(p => p.system.bodyType === "planet");
  const habitable   = colonizable.filter(p => p.system.habitability && p.system.habitability !== "inhospitable");
  const pool = habitable.length ? habitable : colonizable;
  const claimed = new Set();   // чтобы разные фракции не перезаписывали одну и ту же планету
  const forcedQ = Array.isArray(forcedClasses) ? forcedClasses.filter(c => WORLD_PROFILE[c]) : []; // очередь гарантированных классов
  const IMP_BRANCH = ["imperium", "mechanicus", "astartes", "rogueTrader"];

  for (const key of inhKeys) {
    const allegiance = ALLEG_ENUM[key] || "unknown";
    const sp = key === "xenos" ? xenosSpecies : "";
    const speciesLabel = key === "xenos" ? (XENOS_SPECIES[sp] || "ксеносы")
      : key === "astartes" ? "Адептус Астартес"
      : key === "mechanicus" ? "Адептус Механикус"
      : key === "humans" ? "люди (независимые)"
      : "люди";
    const colonizes = canColonize(key, sp);
    const nameFor = (kind) => !useNames ? null
      : sp ? genUnique(avoid, { species: sp })
      : key === "heretics" ? genUnique(avoid, { kind: "chaos" })
      : genUnique(avoid, { kind });
    // Колонии: надёжно заселяем 1–3 подходящие планеты (по фракции).
    const available = pool.filter(p => !claimed.has(p));
    let nCol = key === "astartes" ? 1
      : ["humans", "pirates", "heretics"].includes(key) ? 1 + (chance(0.4) ? 1 : 0)
      : 1 + (chance(0.6) ? 1 : 0) + (chance(0.35) ? 1 : 0);
    nCol = Math.min(nCol, available.length);
    for (const p of sample(available, nCol)) {
      claimed.add(p);
      p.system.allegiance = allegiance;
      p.system.government = GOV_LABEL[key];
      p.system.presence = genPresence(key, sp, false);
      if (sp) p.system.xenosSpecies = sp;
      const nm = nameFor("planet"); if (nm) p.name = nm;
      // Колонисты — крупное население; Астартес — малочисленный Орден; не-колонисты — опорная точка.
      const size = key === "astartes" ? pick(["боевая рота", "гарнизон крепости", "капитул Ордена", "Орден (рассредоточен)"])
                 : key === "humans" ? pick(["племя", "вождество", "сотни тысяч", "миллионы", "города-государства", "локальная империя"])
                 : colonizes ? pick(["колония", "сотни тысяч", "миллионы", "миллиарды", "улей-город"])
                             : pick(["небольшой отряд", "форпост", "налётчики", "горстка"]);
      p.system.population = { species: speciesLabel, size, notes: "" };
      if (key === "rogueTrader" && dynasty) p.system.dynasty = dynasty;
      p.system.resources = genResources(p.system.bodyType, p.system, { populated: colonizes, key }, features);
      p.system.defense = genDefense(key, colonizes ? 2 : 1);
      // Имперская классификация мира + десятина (только для имперских ветвей).
      // Гарантированные классы миров расходуются в первую очередь.
      if (IMP_BRANCH.includes(key))
        applyWorldClass(p, key, forcedQ.length ? forcedQ.shift() : null);
      // Улучшения колонии (по типу мира / расе / масштабу).
      if (["imperium", "mechanicus", "astartes", "rogueTrader", "humans", "xenos", "heretics"].includes(key))
        p.system.improvements = genImprovements({ worldClass: p.system.worldClass, key: key === "heretics" ? "chaos" : key, sp, size: p.system.bodySize, bodyType: "planet" });
    }
    // Станции / орбитальные опорные точки (1-2).
    const n = 1 + (chance(0.4) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const parent = pool.length && chance(0.6) ? pick(pool) : null;
      const stType = key === "pirates" && chance(0.5) ? "derelict" : "station";
      const system = {
        bodyType: stType, zone: parent ? parent.system.zone : "primaryBiosphere",
        parentId: parent ? parent._id : starId, allegiance, government: GOV_LABEL[key],
        stationType: STATION_KIND[key] || "станция",
        presence: genPresence(key, sp, true),
        population: { species: speciesLabel, size: "", notes: "" },
        resources: genResources(stType, null, { populated: true, key }, features),
        defense: genDefense(key, 1)
      };
      if (sp) system.xenosSpecies = sp;
      if (key === "rogueTrader" && dynasty) system.dynasty = dynasty;
      system.improvements = genImprovements({ key, sp, bodyType: stType });
      const stName = nameFor("station") || `${INHABITANTS[key]} станция`;
      bodies.push({ _id: rid(), type: "celestialBody", name: stName, system });
    }
  }

  // Гарантированные классы миров, не покрытые обычным заселением → досоздаём
  // имперские колонии на свободных планетах.
  while (forcedQ.length) {
    const wc = forcedQ.shift();
    const p = pool.find(x => !claimed.has(x)) || colonizable.find(x => !claimed.has(x));
    if (!p) break;   // свободных планет не осталось
    claimed.add(p);
    const key = "imperium";
    p.system.allegiance = ALLEG_ENUM[key];
    p.system.government = GOV_LABEL[key];
    p.system.presence = genPresence(key, "", false);
    const nm = useNames ? genUnique(avoid, { kind: "planet" }) : null; if (nm) p.name = nm;
    p.system.population = { species: "люди", size: pick(["колония", "сотни тысяч", "миллионы", "миллиарды", "улей-город"]), notes: "" };
    p.system.resources = genResources(p.system.bodyType, p.system, { populated: true, key }, features);
    p.system.defense = genDefense(key, 2);
    applyWorldClass(p, key, wc);
    p.system.improvements = genImprovements({ worldClass: p.system.worldClass, key, bodyType: "planet" });
  }
}

// ── Заселить тело фракцией (ГМ-действие) → объект обновления для item.update ──
// forcedWc — принудительный класс мира (для имперских ветвей; иначе подбирается).
export function colonizeUpdate(key, sp, sys, forcedWc) {
  sys = sys || {};
  const bodyType = sys.bodyType || "planet";
  const isStation = bodyType === "station" || bodyType === "derelict";
  const allegiance = ALLEG_ENUM[key] || "unknown";
  const colonizes = canColonize(key, sp);
  const speciesLabel = key === "xenos" ? (XENOS_SPECIES[sp] || "ксеносы")
    : key === "astartes" ? "Адептус Астартес"
    : key === "mechanicus" ? "Адептус Механикус"
    : "люди";
  const size = key === "astartes" ? pick(["боевая рота", "гарнизон крепости", "капитул Ордена"])
    : isStation ? pick(["гарнизон", "персонал", "экипаж"])
    : colonizes ? pick(["колония", "сотни тысяч", "миллионы", "миллиарды", "улей-город"])
    : pick(["небольшой отряд", "форпост", "налётчики", "горстка"]);
  const up = {
    "system.allegiance": allegiance,
    "system.government": GOV_LABEL[key] || "",
    "system.presence": genPresence(key, sp, isStation),
    "system.xenosSpecies": key === "xenos" ? sp : "",
    "system.population.species": speciesLabel,
    "system.population.size": size,
    "system.defense": genDefense(key, isStation ? 1 : (colonizes ? 2 : 1))
  };
  // Имперская классификация мира + десятина для планет имперских ветвей.
  if (["imperium", "mechanicus", "astartes", "rogueTrader"].includes(key) && bodyType === "planet") {
    const wc = (forcedWc && WORLD_PROFILE[forcedWc]) ? forcedWc : pickWorldClass(key, sys);
    const prof = WORLD_PROFILE[wc];
    up["system.worldClass"] = wc;
    up["system.tithe"] = varyTithe(prof.tithe);
    up["system.presence"] = WORLD_CLASSES[wc];
    if (!sys.worldEnv) up["system.worldEnv"] = genEnv(sys);
    const r = { ...emptyRes(), ...(sys.resources || {}) };
    for (const [k, v] of Object.entries(prof.res)) r[k] = Math.max(Number(r[k]) || 0, v);
    if (wc === "hive") r.provisions = 0;
    up["system.resources"] = r;
    up["system.description"] = prof.blurb;
  }
  // Улучшения при ручном заселении НЕ добавляем автоматически — только при
  // генерации системы (addPopulation) или вручную через «Построить улучшение».
  return up;
}

// ── Уничтожить цивилизацию (ГМ-действие) → руины, либо null если нечего рушить ──
export function ruinUpdate(s) {
  s = s || {};
  const hadPresence = !!(s.presence || (s.population && s.population.species && s.population.species !== "нет" && s.population.species !== "")
    || (s.allegiance && !["", "unknown", "abandoned"].includes(s.allegiance)));
  if (!hadPresence) return null;
  const scaleStr = `${s.population?.size || ""} ${s.presence || ""}`;
  const big = /город|миллион|миллиард|улей|колони|анклав|крепост|гарнизон|кузн|мир/i.test(scaleStr);
  const isStation = s.bodyType === "station" || s.bodyType === "derelict";
  const prev = s.presence || "цивилизации";
  const ruinPresence = isStation ? "обломки станции"
    : big ? `руины: ${prev}`
    : pick(["развалины", "заброшенный лагерь", "остовы построек"]);
  const species = s.population?.species ? `${s.population.species} (погибшие)` : "вымершие";
  const up = {
    "system.allegiance": "abandoned",
    "system.government": "Руины",
    "system.presence": ruinPresence,
    "system.worldClass": "",
    "system.tithe": "",
    "system.titheExempt": [],
    "system.dynasty": "",
    "system.xenosSpecies": "",
    "system.improvements": [],
    "system.resources.manpower": 0,
    "system.population.species": species,
    "system.population.size": big ? "руины" : "развалины",
    "system.defense": { weapons: "", garrison: "", patrols: "", strength: "разрушена", notes: "оборона уничтожена" },
    "system.gmNotes": `${s.gmNotes ? s.gmNotes + "\n\n" : ""}[Уничтожено] Цивилизация стёрта; на её месте остались ${isStation ? "дрейфующие обломки" : "руины"}.`
  };
  if (isStation) up["system.bodyType"] = "derelict";
  if (big) up["system.resources.archeotech"] = Math.max(Number(s.resources?.archeotech) || 0, pickW([[25, 2], [40, 2], [60, 1]]));
  return up;
}

// ── Генератор аномалий (литературный ГМ-текст; для игроков — «Неопознанный сигнал») ──
const ANOM_CAT = {
  warp:       { label: "Варп",          icon: "✺" },
  xeno:       { label: "Ксено",         icon: "👽" },
  archeotech: { label: "Археотех",      icon: "⚙" },
  physical:   { label: "Физическая",    icon: "☄" },
  temporal:   { label: "Темпоральная",  icon: "⏳" },
  daemonic:   { label: "Демоническая",  icon: "🜏" }
};
// Что видят сенсоры/экипаж издалека — атмосферно и неоднозначно (не раскрывает сути).
const ANOM_PUBLIC = [
  "Авгуры захлёбываются помехами. Что-то здесь искажает свет далёких звёзд, сворачивая его в тусклую линзу, и приборы наотрез отказываются давать чёткую картинку.",
  "Пустота вокруг неестественно тиха. Ни астропатических шёпотов, ни фоновых сигнатур — лишь ровная, давящая чернота, от которой у вахтенных сводит зубы.",
  "Слабый ритмичный импульс пробивается сквозь шум — слишком правильный, чтобы быть природным, и слишком чуждый, чтобы быть имперским.",
  "Сенсоры рисуют контур, которого мгновением позже уже нет. Объект то проступает на голо-картах, то растворяется, будто решает, существовать ему или нет.",
  "Гравитационные приливы дёргают корабль за корпус, словно невидимая рука. Навигатор бледнеет и просит увести судно подальше.",
  "Тёмное пятно жадно глотает свет прожекторов и лучи авгуров. Дальномеры показывают то ноль, то бесконечность.",
  "В эфире — обрывки чужой не-музыки и привкус озона на языке. Сервиторы замирают и поворачивают головы в одну сторону.",
  "Звёзды за этим участком будто смазаны и сдвинуты, словно смотришь сквозь толщу воды. Геометрия пространства здесь явно неправильная.",
  "Раз за разом авгуры ловят один и тот же отражённый сигнал — собственный, но пришедший на несколько часов раньше, чем был отправлен.",
  "Холод стоит даже в прогретых отсеках, лампы тускнеют, а молитвенные свитки сами собой шелестят, будто от сквозняка, которого нет."
];
const ANOM_THREAT = ["корабли пропадают здесь без следа", "экипаж видит общие сны", "фоновый шёпот варпа",
  "приборы откровенно лгут", "манящий чуждый сигнал", "необъяснимый страх среди команды",
  "немотивированные сбои реакторов", "странные эхо-сигналы из пустоты", "счёт времени сбивается у всех"];
// Истинная природа — для ГМа, развёрнутой прозой. Всё логически и лорно обосновано.
const ANOM_TRUTH = {
  warp: [
    "Завеса здесь истёрта почти до прозрачности. Имматериум сочится в реальность медленным, маслянистым приливом; всякий, кто задержится дольше нескольких часов, начинает слышать голоса тех, кого давно похоронил. Ещё немного — и разрыв станет постоянным.",
    "Это застывший варп-шторм, пойманный в материальной вселенной, как муха в янтаре. Внутри него корабли стареют за минуты — или не стареют вовсе, — а экипажи возвращаются, если возвращаются, уже не вполне собой.",
    "Здесь умер псайкер невообразимой силы, и его последняя мысль так и не угасла. Эхо предсмертной агонии давит на разум каждого одарённого в системе и медленно сводит с ума остальных.",
    "Невидимый маяк в варпе зовёт. Он терпелив и ласков, он обещает покой — и что-то огромное, голодное уже плывёт на его свет из глубин Имматериума.",
    "Корабль-призрак Флота, пропавший тысячелетие назад, снова и снова выныривает из варпа в одной и той же точке — и всякий раз на мостике тот же экипаж, и всё так же беззвучно кричит.",
    "Точка Мандевиля здесь «больная»: каждый выход из варпа выбрасывает суда с разницей в годы, и в системе уже толкутся эскадры из разных десятилетий, не понимающие, как разминулись во времени."
  ],
  xeno: [
    "Под коркой астероидной породы дремлет некроновый монолит. Его системы отсчитывают последние тысячелетия до пробуждения, и каждый громкий двигатель, каждая орудийная вспышка приближают этот час.",
    "Это улей-зонд генокрадов, дрейфующий по воле течений. Внутри в холодном сне ждут своего часа выводки, которым довольно одного заражённого, чтобы превратить целый мир в кошмар.",
    "Конструкт чужой расы, чьё назначение не разгадать. Он гудит на частотах, от которых плавятся импланты, и тянется к проходящим кораблям тонкими полями, словно пробуя их на вкус.",
    "Законсервированный мир-семя Азуриан: спящий сад, ждущий хозяев, что не вернутся. Его незримые стражи всё ещё бдят, и чужаков они не прощают.",
    "Это ловчая сеть Друкхари — паутина сенсоров и порталов, терпеливо ждущая, когда добыча заберётся достаточно глубоко, чтобы капкан захлопнулся.",
    "Вокруг крошечной чёрной дыры выстроена исполинская ксено-конструкция из колец и шпилей: древние удержали сингулярность в узде и, похоже, черпали из неё энергию. Механизм всё ещё работает — но створки колец еле заметно расходятся год за годом.",
    "Орбитальное кольцо чужой работы опоясывает мёртвую луну; внутри — бесконечные залы, чьи стены покрыты картами звёзд, которых больше нет на небе."
  ],
  archeotech: [
    "В сердце объекта спит искусственный интеллект Тёмной Эры Технологий — разум, объявленный анафемой ещё до рождения Империума. Он наблюдает. И он скучал.",
    "Это фабрикатор-верфь додинастической эпохи, способная строить корабли из голого камня и света. За такой приз Механикус сожжёт половину сектора — и любого, кто доберётся первым.",
    "Хранилище СШК-шаблонов, потерянных тысячи лет назад. Целое состояние и смертный приговор одновременно: за обладание ими развяжут войну.",
    "Древний терраформирующий двигатель, всё ещё тёплый. Он способен превратить мёртвый камень в рай — или в пепел, если запустить его неверной рукой.",
    "Это рукотворная «клетка» вокруг чёрной дыры — додинастическая мегаструктура, гасящая её гравитацию полями немыслимой мощи. Кто-то очень не хотел, чтобы здешняя сингулярность поглотила систему. Или, напротив, копил её голод про запас.",
    "Спящий строй колоний-ковчегов Тёмной Эры дрейфует в идеальном порядке; в криокапсулах — миллионы предков, не ведающих, что Империум давно поделил их небо."
  ],
  physical: [
    "Обломок нейтронной звезды чертит по системе невидимую борозду убийственной гравитации. Всё, что подходит слишком близко, растягивается в нить и исчезает.",
    "Тесная пара «нейтронная звезда — белый карлик» сошлась в смертельном танце, и их пляска рвёт пространство приливами; любой варп-прыжок поблизости превращается в рулетку.",
    "Облако антиматерии мерцает призрачным светом. Одно неосторожное касание пылинки о корпус — и от эскадры останется лишь вспышка.",
    "Магнетар хлещет систему волнами жёсткого излучения. Электроника слепнет, реакторы сбоят, а незащищённая плоть выгорает изнутри.",
    "Молодой протопланетный диск ещё кипит столкновениями: камни летят роем, и каждый час пути здесь — игра со смертью.",
    "Выгоревшая сверхновая оставила расширяющуюся оболочку раскалённого газа и пульсар в центре, что метёт систему лучами, как маяк-убийца."
  ],
  temporal: [
    "Здесь время свернулось в петлю. Сенсоры снова и снова ловят эхо давнего сражения — корабли, что сгорели века назад, опять идут в свою последнюю атаку.",
    "Карман замедленного времени: снаружи проходят годы, внутри — мгновения. Те, кто вошёл сюда в поисках убежища, всё ещё живы и всё ещё ждут спасения, что опоздало на столетия.",
    "Зона, где годы спрессованы в часы. Корпуса ржавеют на глазах, провизия гниёт, а люди седеют за одну вахту.",
    "Сжатый пузырь времени окружает древний обломок: подойдёшь близко — и вернёшься, когда твои близкие уже состарились и забыли тебя."
  ],
  daemonic: [
    "Это врата, и они дышат. За тонкой плёнкой реальности что-то ворочается во сне, и каждое богохульство, каждая пролитая капля крови будит его чуть сильнее.",
    "Дрейфующий мир, одержимый целиком. Его континенты сложились в исполинский лик, что улыбается проходящим кораблям и шепчет каждому его сокровенное имя.",
    "Алтарь Тёмных Богов, парящий в пустоте. Он питается страхом, и чем сильнее ужас входящих, тем ярче разгорается его багровое сияние.",
    "Здесь, за семью печатями, томится принц-демон. Печати стары и слабеют, а имя его так и просится, чтобы его произнесли вслух.",
    "Обломок чернокаменной крепости, заряженный положительной эмпирейной полярностью: он притягивает варп, как магнит — железо, и медленно сводит округу с ума. В нужных руках это оружие, способное провести через себя саму мощь Хаоса."
  ]
};

export function generateAnomaly(o = {}) {
  const avoid = o.avoid || new Set();
  const cat = o.category && ANOM_CAT[o.category] ? o.category : pickW([["warp", 3], ["xeno", 3], ["archeotech", 3], ["physical", 3], ["temporal", 2], ["daemonic", 2]]);
  const useNames = o.useNames !== false;
  const truth = pick(ANOM_TRUTH[cat]);
  let desc = pick(ANOM_PUBLIC);
  if (chance(0.4)) { let d2 = pick(ANOM_PUBLIC); if (d2 !== desc) desc += " " + d2; }
  const name = useNames ? genUnique(avoid, { kind: "anomaly" }) : "Неопознанный сигнал";
  return {
    _id: rid(), type: "celestialBody",
    name,
    system: {
      bodyType: "anomaly", zone: o.zone || "outerReaches", parentId: o.parentId || "",
      allegiance: "unknown", signal: true,
      threat: pick(ANOM_THREAT),
      description: desc,
      gmNotes: `[Аномалия · ${ANOM_CAT[cat].label}]\n${truth}`,
      resources: cat === "archeotech" ? { ...emptyRes(), archeotech: pickW([[40, 2], [60, 3], [75, 2], [90, 1]]) } : emptyRes()
    }
  };
}

// ── Генератор случайных встреч (нейтральная внешность + развёрнутый ГМ-подвох) ──
const ENC = [
  { face: "Дрейфующий корпус корабля", icon: "⚙", type: "derelict",
    desc: [
      "В пустоте дрейфует мёртвый корабль — тёмный силуэт без единого огня, медленно вращающийся вокруг своей оси.",
      "Корпус судна качается в пустоте, исполосованный пробоинами и коркой инея. Ни сигналов, ни движения — лишь тишина."],
    truths: [
      "Внутри пусто и тихо — но в трюмах нетронутым лежит ценный груз, словно команда вышла на минуту и не вернулась.",
      "В холодных отсеках затаились генокрады в спячке. Им довольно одного тёплого гостя, чтобы пробудиться.",
      "Это приманка Друкхари. Стоны «выживших» в эфире — запись; настоящие хозяева ждут в тенях соседних обломков.",
      "Команда мертва до последнего, но бортовой журнал цел — и в нём координаты тайника, ради которого стоит рискнуть.",
      "Реактор давно сорвало с предохранителей. Он держится на честном слове и рванёт от первого же резкого манёвра рядом.",
      "В недрах корабля прячется беглый псайкер, обезумевший от голода и одиночества, и его сила всё ещё смертельно опасна.",
      "Корпус цел, экипажа нет, а корабельный разум сошёл с ума и считает гостей частью команды, которую нельзя выпускать наружу."] },
  { face: "Поле обломков после боя", icon: "✦", type: "asteroidField",
    desc: [
      "Пространство усеяно искорёженным металлом — кладбище кораблей, ещё хранящее тепло недавнего боя.",
      "Поле обломков тянется на тысячи километров: рваные корпуса, застывшие облака замёрзшего воздуха и тел."],
    truths: [
      "Среди обломков мигает аварийный маяк — целая спас-капсула с живым человеком внутри, и время на исходе.",
      "Отступавшие заминировали поле. Каждый крупный обломок может оказаться последним, к которому пришвартуется корабль.",
      "Обломки имперские и чужие вперемешку — здесь недавно сошлись в смертельной схватке, и победитель может вернуться.",
      "В одном из развороченных корпусов уцелел археотех-модуль, стоящий больше иного крейсера.",
      "По полю уже ползают мусорщики-Стиксис, и они не любят делиться добычей с конкурентами.",
      "Среди искорёженного металла дрейфуют мёртвые Астартес в разбитой керамите — и кто-то очень захочет узнать, кто их убил."] },
  { face: "Сигнал бедствия", icon: "◎", type: "other",
    desc: [
      "Из пустоты пробивается слабый сигнал бедствия — повторяющийся код Имперского флота, искажённый помехами.",
      "В эфире звучит голос, молящий о помощи. Он срывается, повторяется и снова срывается."],
    truths: [
      "На том конце — настоящие выжившие. Их воздух на исходе, и каждый час промедления стоит жизней.",
      "Сигнал — наживка. Пираты выставили его, чтобы выманить добрых самаритян под перекрёстный огонь.",
      "Это зацикленная запись. Тот, кто звал на помощь, мёртв уже не одно десятилетие.",
      "Голос принадлежит культистам, что охотятся на сострадание, заманивая спасателей в свои сети.",
      "Сигнал — проверка. Невидимые наблюдатели-ксеносы смотрят, как чужаки откликнутся на чужую беду."] },
  { face: "Неизвестное судно на сближении", icon: "▲", type: "station",
    desc: [
      "На перехват ложится незнакомый корабль. Транспондер молчит, орудийные порты задраены — пока.",
      "Из тени планеты выходит судно неизвестной принадлежности и ложится на сходящийся курс."],
    truths: [
      "Это вольный торговец, и капитан скорее заинтересован в выгодной сделке, чем в драке.",
      "Под чужим транспондером скрывается пиратский рейдер, уже наводящий орудия.",
      "Это разведчик Тау, изучающий регион. Он осторожен, но его «дипломатия» имеет цену.",
      "Корабль принадлежит Инквизиции, идущей под прикрытием, и излишнее любопытство к нему может стоить дорого.",
      "Это судно-госпиталь, забитое беженцами, бегущими от чего-то куда худшего, чем встреча в пустоте.",
      "В трюмах контрабандисты везут ксенотех и очень не хотят, чтобы их досматривали."] },
  { face: "Покинутая станция", icon: "⌖", type: "station",
    desc: [
      "В пустоте висит станция без единого огня — мёртвая громада металла, медленно теряющая орбиту.",
      "Орбитальная станция молчит. Доки распахнуты, шлюзы темны, и ничто не отвечает на запросы."],
    truths: [
      "Станция в полной консервации и исправна — будто хозяева вышли вчера и вот-вот вернутся.",
      "Её захватил культ, угнездившийся в нижних палубах, и он рад новым «прихожанам».",
      "В арсеналах станции дремлет склад оружия, способный вооружить небольшую армию.",
      "Автоматика исправно мигает огнями, но людей здесь не было уже много лет.",
      "Это станция-обманка, под завязку начинённая взрывчаткой и ждущая любопытных."] },
  { face: "Одинокий астероид с сигнатурой", icon: "▪", type: "asteroidCluster",
    desc: [
      "Одинокий астероид фонит странной сигнатурой — слишком насыщенной для простого камня.",
      "Среди безжизненных глыб один камень отзывается на авгуры металлическим блеском и тёплым следом."],
    truths: [
      "В породе залегает богатейшая жила адамантия — целое состояние для того, кто застолбит её первым.",
      "Астероид полый: внутри — замаскированный наблюдательный пост, и его хозяева уже заметили гостей.",
      "В каменном чреве покоится древний саркофаг, и металл его не похож ни на что из имперских хранилищ.",
      "В пустотах астероида свила гнездо стая пустотных тварей, и тепло двигателей для них — как звон обеденного колокола.",
      "Здесь пираты устроили схрон. Добыча на месте — вместе с ловушками для незваных гостей."] },
  { face: "Паломнический караван", icon: "◎", type: "other",
    desc: [
      "Вереница потрёпанных кораблей бредёт сквозь пустоту, ощетинившись иконами и молитвенными вымпелами.",
      "Нестройный караван судов тянется к далёкому миру-храму, распевая литании на всех каналах."],
    truths: [
      "Это и впрямь паломники — измотанные, голодные и готовые щедро отблагодарить за помощь и припасы.",
      "Под рясами скрываются работорговцы, везущие «паству» на продажу.",
      "В трюмах зреет чумной культ, и каждый корабль каравана — рассадник заразы.",
      "Караван бежит от чего-то: за ними по пятам идёт то, о чём они боятся говорить вслух."] },
  { face: "Брошенный рудничный комплекс", icon: "⚒", type: "station",
    desc: [
      "На безжизненной луне темнеют вышки и купола заброшенного рудника, давно оставленного людьми.",
      "Сенсоры находят остывшие плавильни и горы пустой породы — добыча здесь замерла десятилетия назад."],
    truths: [
      "Жила не выработана: рудник бросили в спешке, и богатства всё ещё ждут под землёй.",
      "Шахтёры не ушли — они спустились слишком глубоко и разбудили то, что там спало.",
      "Комплекс цел и пригоден: достаточно завезти рабочих, чтобы он снова заработал.",
      "Под куполами обосновались беглецы и дезертиры, не желающие, чтобы их нашли."] },
  { face: "Тихоходный корабль-ковчег", icon: "▲", type: "station",
    desc: [
      "Исполинский корабль ползёт через систему на досветовой тяге — реликт эпохи до варп-двигателей.",
      "Циклопическое судно идёт сквозь пустоту так медленно, что кажется неподвижным; его обводы древнее Империума."],
    truths: [
      "В криотрюмах спят колонисты Тёмной Эры, не ведающие, что человечество давно обрело варп и Императора.",
      "Ковчег ведёт одичавшее за столетия общество, забывшее, что они вообще куда-то летят.",
      "Корабль пуст, но его архивы хранят утраченные знания, бесценные для Механикус.",
      "На борту тихо угнездились ксеносы, превратив спящих людей в скот."] }
];
const ENC_TWIST = ["Поблизости зреет варп-шторм, и окно для манёвра стремительно закрывается.",
  "На сенсорах — ещё одна сигнатура: кто-то идёт следом.", "Времени почти не осталось.",
  "Всё это слишком похоже на западню.", "За кораблём явно наблюдают чужие глаза."];

// ── Выбросы Красной Дыры (класс Аномалии Гадекса: корабли и обломки из всех времён) ──
export const HADEX_DERELICTS = [
  {
    name: "Остов крейсера эпохи Великого Крестового Похода",
    modelVariant: "0",
    threat: "Временной выброс · Древний остов",
    desc: "Выброшенный из Красной Дыры ударный крейсер с гербами, не встречавшимися со времён Ереси Хоруса. Обшивка местами оплавлена варп-пламенем, местами блестит, словно сошла со стапелей вчера.",
    truth: "Внутри в криостазисе и искажённом времени сохранились уцелевшие отсеки археотеха — но часть палуб застряла в бесконечной петле последнего абордажа."
  },
  {
    name: "Скиталец «Сросшийся Венец»",
    modelVariant: "1",
    threat: "Космический Скиталец · Выброс разлома",
    desc: "Исполинская громада из десятка сплетённых корпусов: имперских барж, ксено-судов и неизвестных конструкций. Вокруг остова ещё тлеет багровый шлейф разлома.",
    truth: "Внутри Скитальца сталкиваются сразу две угрозы — пробудившиеся мутанты-обитатели и уцелевший навигационный реликварий, ради которого сюда уже спешит рейдер."
  },
  {
    name: "Осколок призрачной кости Аэльдари",
    modelVariant: "2",
    threat: "Ксено-обломок · Выброс из иного сектора",
    desc: "Расколотый клин древнего корабля из поющей призрачной кости, выплюнутый разломом вместе с роем кристаллических осколков.",
    truth: "Камни душ на борту ещё теплятся — если их потревожить или попытаться вырезать, проснётся автоматическая защита и призрачные стражи."
  },
  {
    name: "Исследовательский ковчег Тёмной Эры",
    modelVariant: "0",
    threat: "Археотех-скиталец · Реликт ДЭТ",
    desc: "Гладкий бесшовный корпус без аквил и готических шпилей. Вышел из Красной Дыры без единого сигнала, но бортовой маяк шлёт древнюю двоичную телеметрию.",
    truth: "Машинный разум корабля (или Изуверский Интеллект) всё ещё активен и считает, что на дворе М23; за право вскрыть его архивы Механикус отдадут состояние."
  },
  {
    name: "Фрегат с бортовым номером из будущего",
    modelVariant: "3",
    threat: "Темпоральный парадокс · Разлом",
    desc: "Израненный имперский фрегат, чьи регистры и даты вахтенного журнала опережают текущий век на три столетия. Некоторые пробоины ещё дымятся.",
    truth: "В каюте капитана лежит запись о гибели самого корабля игроков — или о катастрофе в этом секторе, которую ещё можно предотвратить."
  },
  {
    name: "Кладбище разновременных обломков",
    modelVariant: "1",
    threat: "Поле выброса · Обломки всех эпох",
    desc: "Растянувшийся на тысячи километров след металла: рядом дрейфуют орочий крузер, челнок Вольного Торговца, обломок чёрного камня и ржавый транспорт.",
    truth: "Среди обломков спрятан нетронутый контейнер с археотехом или ксенотехом, но аномалия периодически выбрасывает сюда новые осколки на огромной скорости."
  }
];

/** Генерирует корабль-скиталец или обломок, выплюнутый Красной Дырой (Гадекс). */
export function generateHadexEjecta(o = {}) {
  const avoid = o.avoid || new Set();
  const useNames = o.useNames !== false;
  const e = o.index != null && HADEX_DERELICTS[o.index] ? HADEX_DERELICTS[o.index] : pick(HADEX_DERELICTS);
  const name = useNames
    ? `${e.name} (${genUnique(avoid, { kind: "station" })})`
    : e.name;
  const res = emptyRes();
  res.archeotech = pickW([[25, 2], [45, 3], [65, 2], [85, 1]]);
  if (chance(0.45)) res.xenotech = pickW([[20, 2], [40, 2], [60, 1]]);
  if (chance(0.35)) res.plasteel = pickW([[25, 2], [45, 2]]);
  return {
    _id: rid(), type: "celestialBody",
    name,
    system: {
      bodyType: "derelict",
      zone: o.zone || pick(["innerCauldron", "primaryBiosphere", "outerReaches"]),
      parentId: o.parentId || "",
      allegiance: "abandoned",
      signal: true,
      modelVariant: e.modelVariant,
      threat: e.threat,
      description: e.desc,
      gmNotes: `[Выброс Красной Дыры]\n${e.truth}`,
      resources: res
    }
  };
}

export function generateEncounter(o = {}) {
  const avoid = o.avoid || new Set();
  const useNames = o.useNames !== false;
  const e = o.kind != null && ENC[o.kind] ? ENC[o.kind] : pick(ENC);
  const truth = pick(e.truths);
  const twist = chance(0.4) ? ` ${pick(ENC_TWIST)}` : "";
  const name = useNames ? genUnique(avoid, { kind: e.type === "asteroidField" || e.type === "asteroidCluster" ? "asteroid" : "station" }) : "Неопознанный сигнал";
  return {
    _id: rid(), type: "celestialBody",
    name,
    system: {
      bodyType: e.type, zone: o.zone || "primaryBiosphere", parentId: o.parentId || "",
      allegiance: "unknown", signal: true,
      threat: e.face,
      description: pick(e.desc),
      gmNotes: `[Встреча · ${e.face}]\n${truth}${twist}`,
      resources: emptyRes()
    }
  };
}

// ── Генератор описаний экосистем (для планет с жизнью) ────────────────────────
const ECO_BIOME = {
  burning: [
    "Раскалённый мир, где жизнь ютится в глубоких тенистых каньонах и подземных водоносных слоях.",
    "Поверхность плавится под яростным светилом, но в сумеречном поясе у терминатора тянется полоса упрямой зелени.",
    "Кипящие солевые моря и обсидиановые равнины; всё живое прячется от полуденного жара под коркой и в трещинах."],
  hot: [
    "Душные экваториальные джунгли тянутся от моря до моря, исходя паром под ярким светилом.",
    "Тёплые мелкие моря и бесконечные мангровые топи кишат жизнью на каждом уровне.",
    "Саванны и красноземные плато, иссечённые сезонными ливнями, что за ночь покрывают мир цветами."],
  temperate: [
    "Мягкий мир чередующихся лесов, лугов и спокойных морей — почти как сады Святой Терры из легенд.",
    "Умеренные континенты с полноводными реками, дубравами и плодородными долинами.",
    "Архипелаги тёплых островов среди ласковых морей, где суша и вода сплелись в единую живую мозаику."],
  cold: [
    "Бескрайняя тайга и продуваемые ветрами тундры, где жизнь экономна, но упорна.",
    "Хвойные леса спускаются к холодным фьордам; короткое лето взрывается яростным цветением.",
    "Каменистые степи под низким солнцем, поросшие жёстким лишайником и стадами мохнатых исполинов."],
  ice: [
    "Ледяной панцирь сковал поверхность, но в тёплых океанах подо льдом кипит скрытая жизнь.",
    "Мир вечной зимы: гейзеры пробивают лёд, и вокруг них теснятся оазисы причудливых организмов.",
    "Сплошные снега и торосы, где экосистема ушла под лёд, к чёрным курильщикам на дне."]
};
const ECO_LIFE = [
  "Сушу попирают стада гигантских травоядных, а небо рассекают перепончатые хищники.",
  "Доминируют рои насекомоподобных созданий, строящих курганы выше имперских ульев.",
  "На вершине пищевой цепи — стайные хищники, чья координация пугающе осмысленна.",
  "Здесь обитают разумные земноводные племена, ещё не вышедшие из каменного века.",
  "Колонии грибов размером с города оплели целые континенты единой сетью.",
  "Псевдорастительные хищники подстерегают добычу, прикинувшись безобидной флорой.",
  "Океаны полнятся колоссальными левиафанами, чьи песни слышны за полмира.",
  "Мелкая, но невероятно плодовитая фауна заполнила каждую нишу до отказа.",
  "Бронированные звери-исполины бродят по равнинам, не зная естественных врагов.",
  "Колонии разумных полипов в мелководьях строят рифы-города причудливой формы.",
  "Перелётные тучи крылатых тварей затмевают солнце в брачный сезон.",
  "Кочующие травяные «ковры» сами медленно ползут вслед за дождями.",
  "Гнёзда роющих хищников превратили целые материки в лабиринты нор.",
  "Симбиоз растений и насекомых тут достиг почти разумной слаженности."];
const ECO_PECULIAR = [
  "По ночам вся растительность мерцает мягкой биолюминесценцией.",
  "Биосфера связана единой грибницей-разумом, реагирующей на чужаков.",
  "Сезоны тянутся десятилетиями, и жизнь приспособилась засыпать на годы.",
  "Местная биохимия токсична для человека без долгой адаптации.",
  "Экосистема агрессивна: сама планета будто отторгает пришельцев.",
  "Удивительно мирный и щедрый мир, словно созданный для жизни.",
  "Атмосфера густа от спор, и всякая рана здесь зарастает за часы — или гниёт за минуты.",
  "Магнитные бури окрашивают небо, а животные мигрируют по силовым линиям планеты.",
  "Сутки длятся считанные часы, и жизнь здесь бешено тороплива.",
  "Высокая гравитация выковала приземистых, несокрушимо крепких тварей.",
  "Местная флора выделяет лёгкий галлюциноген — старожилы давно привыкли.",
  "Раз в поколение планета вспыхивает буйным цветением, видимым с орбиты.",
  "Вода здесь несёт целебные минералы, ценимые далеко за пределами мира."];
const ECO_VALUE = [
  "Идеальный кандидат для колонии-житницы, если удержать его от ксеносов.",
  "Потребует серьёзной адаптации, но награда стоит трудов.",
  "Смертельно опасен для неподготовленных, и всё же манит исследователей.",
  "Под пышной зеленью скрыты руины давно вымершей цивилизации.",
  "Девственный мир, ещё не нанесённый ни на одну имперскую карту.",
  "Богатые угодья — но кто-то уже присматривает за ними из тени.",
  "В реках поблёскивают самородки — слух о них однажды приведёт сюда орду старателей.",
  "Слишком ценный, чтобы оставаться ничьим: вопрос лишь, кто доберётся первым."];
// Описания для УЖЕ заселённых миров (без «не открыт / девственный»).
const ECO_VALUE_SETTLED = [
  "Колонисты давно приспособились к местной природе и живут с ней в хрупком ладу.",
  "Поселения жмутся к самым безопасным уголкам биосферы.",
  "Дикая жизнь и люди делят этот мир в напряжённом равновесии.",
  "Местная флора и фауна идут и в пищу, и в дело.",
  "Биосфера кормит население — и порой пожирает неосторожных.",
  "Города выросли там, где природа оказалась милостивее всего."];
const ECO_EXOTIC = [
  "В верхних слоях атмосферы газового гиганта дрейфуют живые облака — исполинские студенистые организмы, питающиеся молниями.",
  "У самой звезды, на раскалённом камне, процветают литоиды: кремниевые формы жизни, для которых жар — это пища.",
  "В радиационных поясах роятся плазмоиды — узоры чистой энергии, что ведут себя пугающе осмысленно.",
  "Подо льдом, в полной тьме, хемосинтетические колонии вьются вокруг вулканических трещин на дне океана.",
  "Кристаллические рощи растут в вечной мерзлоте, медленно «поют» в радиодиапазоне и тянутся к теплу кораблей.",
  "В безвоздушной пустоте на поверхности дрейфующего тела расселились вакуумные лишайники, питающиеся звёздным светом.",
  "Газовые «медузы» парят в вечных бурях гиганта, неторопливо пожирая друг друга.",
  "Металлоядные микробы покрыли скалы живой ржавчиной, что медленно ползёт к теплу.",
  "В жерлах действующих вулканов гнездятся твари, для которых лава — родная стихия.",
  "Аммиачные моря луны кишат прозрачными созданиями, светящимися в темноте."];
// Генерирует литературное описание экосистемы по чертам планеты.
// o.settled — мир уже заселён (тогда без «девственный/не на карте»).
export function generateEcosystem(t = {}) {
  const value = t.settled ? pick(ECO_VALUE_SETTLED) : pick(ECO_VALUE);
  if (t.exotic) return `${pick(ECO_EXOTIC)} ${pick(ECO_PECULIAR)} ${value}`;
  const biome = pick(ECO_BIOME[t.climate] || ECO_BIOME.temperate);
  const rich = t.habitability === "verdant" ? "Биосфера буйная и многоярусная. " : "";
  return `${rich}${biome} ${pick(ECO_LIFE)} ${pick(ECO_PECULIAR)} ${value}`;
}

const isLifeHab = (h) => h === "limitedEcosystem" || h === "verdant";
// Принудительно делает тело обитаемым (тонкая настройка генератора).
function makeLife(sys, type) {
  if (!sys.atmospherePresence || sys.atmospherePresence === "none") sys.atmospherePresence = "moderate";
  sys.atmosphereType = "pure";
  sys.climate = sys.climate && sys.climate !== "burning" && sys.climate !== "ice" ? sys.climate : "temperate";
  if (type === "exotic") { sys.exotic = true; sys.habitability = "limitedEcosystem"; }
  else if (type === "verdant") { sys.exotic = false; sys.habitability = "verdant"; }
  else { sys.exotic = chance(0.2); sys.habitability = sys.exotic ? "limitedEcosystem" : pickW([["limitedEcosystem", 2], ["verdant", 2], ["liquidWater", 1]]); }
  sys.description = generateEcosystem({ habitability: sys.habitability, climate: sys.climate, exotic: sys.exotic });
}

// Делает первую букву заглавной (для ГМ-текста).
function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

const DEFAULT_ZONE_FOR_TYPE = {
  planet: "primaryBiosphere",
  gasGiant: "outerReaches",
  moon: "primaryBiosphere",
  asteroidBelt: "primaryBiosphere",
  asteroidField: "outerReaches",
  asteroidCluster: "innerCauldron",
  dustCloud: "outerReaches",
  gravityRiptide: "innerCauldron",
  radiationField: "innerCauldron",
  derelict: "outerReaches",
  station: "primaryBiosphere",
  warpGate: "outerReaches",
  anomaly: "outerReaches",
  other: "primaryBiosphere"
};

const ALLEG_TO_KEY = {
  imperial: "imperium",
  imperium: "imperium",
  mechanicus: "mechanicus",
  astartes: "astartes",
  rogueTrader: "rogueTrader",
  humans: "humans",
  xenos: "xenos",
  chaos: "heretics",
  heretics: "heretics",
  pirates: "pirates"
};

/**
 * Сборка одного небесного тела с авто-настройкой физики, ресурсов, класса мира и орбиты
 * (используется и конструктором, и интерактивным редактором внутри системы).
 */
export function buildManualCelestialBody(o = {}) {
  const bodyType = BODY_TYPES[o.bodyType] ? o.bodyType : "planet";
  const avoid = o.avoid || new Set();
  const useNames = o.useNames !== false;
  const features = o.features instanceof Set ? o.features : new Set(o.features || []);
  const zone = o.zone && ZONES[o.zone] ? o.zone : (DEFAULT_ZONE_FOR_TYPE[bodyType] || "primaryBiosphere");
  const parentId = String(o.parentId || "");
  const autoGen = o.autoGenerate !== false;

  if (bodyType === "star") {
    const sc = o.starClass && STAR_CLASSES[o.starClass] ? o.starClass : pickStar();
    const sName = String(o.name || "").trim()
      || (useNames ? genUnique(avoid, { kind: "base" }) : `Звезда (${STAR_CLASSES[sc]})`);
    const starColorPreset = String(o.starColorPreset || "").trim();
    const starCustomColor = sanitizeStarHex(o.starCustomColor || "");
    const starSize = sanitizeStarSize(o.starSize);
    const system = {
      bodyType: "star",
      starClass: sc,
      starColorPreset,
      starCustomColor,
      starSize,
      parentId: "",
      starGroup: Math.max(0, Number(o.starGroup) || 0),
      scouted: true,
      orbitalFeatures: String(o.orbitalFeatures || ""),
      description: String(o.description || "")
    };
    return { _id: rid(), type: "celestialBody", name: sName, system };
  }

  if (bodyType === "anomaly" && autoGen) {
    const an = generateAnomaly({ avoid, useNames, zone, parentId });
    if (String(o.name || "").trim()) an.name = String(o.name).trim();
    if (String(o.description || "").trim()) an.system.description = String(o.description).trim();
    if (typeof o.scouted === "boolean") an.system.scouted = o.scouted;
    if (typeof o.signal === "boolean") an.system.signal = o.signal;
    if (o.orbitOrder !== null && o.orbitOrder !== undefined && o.orbitOrder !== "" && Number.isFinite(Number(o.orbitOrder))) an.system.orbitOrder = Number(o.orbitOrder);
    if (o.orbitAngle !== null && o.orbitAngle !== undefined && o.orbitAngle !== "" && Number.isFinite(Number(o.orbitAngle))) an.system.orbitAngle = Number(o.orbitAngle);
    if (Array.isArray(o.orbitPos) && o.orbitPos.length === 2) an.system.orbitPos = [Math.round(Number(o.orbitPos[0]) || 0), Math.round(Number(o.orbitPos[1]) || 0)];
    if (o.modelVariant !== undefined && o.modelVariant !== null && o.modelVariant !== "") an.system.modelVariant = String(o.modelVariant);
    return an;
  }

  const kindFor = (t) => (t === "anomaly" || t === "warpRift") ? "anomaly"
    : (t === "planet" || t === "planetoid" || t === "gasGiant" || t === "moon") ? "planet"
    : (t === "station" || t === "derelict" || t === "shipGraveyard") ? "station"
    : ["asteroidBelt", "asteroidField", "asteroidCluster", "dustCloud", "radiationField", "gravityRiptide", "warpGate"].includes(t) ? "asteroid" : "system";

  const name = String(o.name || "").trim()
    || (useNames ? genUnique(avoid, { kind: kindFor(bodyType), number: bodyType === "moon" }) : (BODY_TYPES[bodyType]?.label || "Тело"));

  const system = {
    bodyType,
    zone,
    parentId,
    scouted: typeof o.scouted === "boolean" ? o.scouted : true,
    signal: Boolean(o.signal)
  };
  if (o.orbitOrder !== null && o.orbitOrder !== undefined && o.orbitOrder !== "" && Number.isFinite(Number(o.orbitOrder))) system.orbitOrder = Number(o.orbitOrder);
  if (o.orbitAngle !== null && o.orbitAngle !== undefined && o.orbitAngle !== "" && Number.isFinite(Number(o.orbitAngle))) system.orbitAngle = Number(o.orbitAngle);
  if (Array.isArray(o.orbitPos) && o.orbitPos.length === 2) system.orbitPos = [Math.round(Number(o.orbitPos[0]) || 0), Math.round(Number(o.orbitPos[1]) || 0)];
  if (o.modelVariant !== undefined && o.modelVariant !== null && o.modelVariant !== "") system.modelVariant = String(o.modelVariant);

  let traits = null;
  if (bodyType === "planet" || bodyType === "planetoid" || bodyType === "gasGiant" || bodyType === "moon") {
    traits = autoGen ? genPlanetTraits(zone, bodyType === "gasGiant", 1) : {};
    if (bodyType === "planetoid") {
      traits.bodySize = "planetoid";
      if (!traits.gravity) traits.gravity = "low";
      if (!traits.atmospherePresence || traits.atmospherePresence === "heavy") traits.atmospherePresence = "none";
    } else if (bodyType === "moon" && autoGen && !o.bodySize) {
      traits.bodySize = pickW([["lowDensity", 2], ["small", 4], ["large", 1]]);
    }
    if (o.bodySize && BODY_SIZES[o.bodySize]) traits.bodySize = o.bodySize;
    if (o.climate && CLIMATE[o.climate]) traits.climate = o.climate;
    if (o.exotic) traits.exotic = true;
    Object.assign(system, traits);
    if (o.shattered || o.worldClass === "shattered") {
      system.shattered = true;
      if (!system.orbitalFeatures) system.orbitalFeatures = "Облако расколотой коры и фрагментов мантии.";
    }
    if (bodyType !== "gasGiant") {
      system.worldEnv = (o.worldEnv && WORLD_ENVIRONMENTS[o.worldEnv]) ? o.worldEnv : (autoGen ? genEnv(system) : "");
    }
    if (o.rings) system.orbitalFeatures = system.orbitalFeatures ? `${system.orbitalFeatures} Планетарные кольца.` : "Планетарные кольца.";
    if (autoGen && !system.shattered && (isLifeHab(system.habitability) || system.exotic)) {
      system.description = generateEcosystem(system);
    }
  } else if (bodyType === "derelict") {
    system.allegiance = "abandoned";
  } else if (bodyType === "warpRift") {
    const tier = Math.max(1, Math.min(3, Math.round(Number(o.riftTier) || 2)));
    system.riftTier = tier;
    system.riftWidth = Math.max(22, Math.min(160, Math.round(Number(o.riftWidth) || 56)));
    system.riftPalette = String(o.riftPalette || "cicatrix");
    if (Array.isArray(o.riftPath) && o.riftPath.length >= 2) {
      system.riftPath = o.riftPath.map(pt => [Math.round(Number(pt[0]) * 10) / 10, Math.round(Number(pt[1]) * 10) / 10]);
    } else {
      system.riftPath = [];
    }
    if (!String(o.description || "").trim()) {
      const def = WARP_RIFT_TIERS[tier] || WARP_RIFT_TIERS[2];
      system.description = `${def.summary} ${def.rules}`;
    }
  } else if (bodyType === "shipGraveyard") {
    system.allegiance = "abandoned";
    system.graveyard = normalizeGraveyardConfig(o.graveyard, Math.floor(Math.random() * 89999) + 1000);
    if (!String(o.description || "").trim()) {
      system.description = "Обширное поле космического сражения: дрейфующие разорванные корпуса, обломки палуб и остывающие реакторы. −10 к проверкам Пилотирования внутри поля, +10 к скрытности на тихом ходу.";
    }
  }

  system.resources = autoGen ? genResources(bodyType, traits, null, features) : emptyRes();

  // Принадлежность / класс мира (если выбрано в меню или в конструкторе)
  const rawAlleg = String(o.allegiance || "").trim();
  const forcedWc = (o.worldClass && WORLD_CLASSES[o.worldClass]) ? o.worldClass : "";
  const facKey = ALLEG_TO_KEY[rawAlleg] || (forcedWc ? "imperium" : "");
  if (facKey) {
    const colUp = colonizeUpdate(facKey, o.xenosSpecies || "", system, forcedWc || null);
    for (const [k, v] of Object.entries(colUp)) {
      const sub = k.replace(/^system\./, "");
      if (sub.includes(".")) {
        const [p1, p2] = sub.split(".");
        system[p1] = { ...(system[p1] || {}), [p2]: v };
      } else {
        system[sub] = v;
      }
    }
    if (o.dynasty && facKey === "rogueTrader") system.dynasty = o.dynasty;
  } else if (rawAlleg && ALLEGIANCE[rawAlleg]) {
    system.allegiance = rawAlleg;
  }
  if (o.xenosSpecies && XENOS_SPECIES[o.xenosSpecies]) system.xenosSpecies = o.xenosSpecies;
  if (String(o.description || "").trim()) system.description = String(o.description).trim();

  return { _id: rid(), type: "celestialBody", name, system };
}

/**
 * Генерирует звёздную систему.
 * @param {object} o { inhabitants:[], xenosSpecies, features:[], density, bodyCount, guaranteedBodies, useNames, avoid:Set,
 *                      stars, starClass, life, lifeType, anomalies, encounters, worldClasses }
 * @returns {{baseName, config, starNote, features, bodies}} bodies — celestialBody с _id/parentId.
 */
export function generateSystem(o = {}) {
  const inhabitants = o.inhabitants || [];
  const xenosSpecies = o.xenosSpecies || "ork";
  const density = o.density || "normal";
  const exactBodyCount = Number.isFinite(Number(o.bodyCount)) && Number(o.bodyCount) > 0
    ? Math.max(1, Math.min(20, Math.round(Number(o.bodyCount))))
    : 0;
  const useNames = o.useNames !== false;
  const avoid = o.avoid || new Set();
  const uncharted = inhabitants.includes("uncharted");
  const inh = inhabitants.filter(k => k && k !== "uninhabited" && k !== "uncharted");
  const uninhabited = inhabitants.includes("uninhabited") || inh.length === 0;
  const densMul = density === "sparse" ? 0.6 : density === "rich" ? 1.6 : 1;
  const forcedClass = o.starClass && STAR_LIFE[o.starClass] != null ? o.starClass : null;

  const features = new Set(o.features || []);
  for (const f of sample(Object.keys(SYSTEM_FEATURES), Math.max(0, d(5) - 3))) features.add(f);
  if (inh.includes("pirates"))    features.add("pirateDen");
  if (inh.includes("heretics"))   { features.add("illOmened"); if (chance(0.5)) features.add("warpTurbulence"); }
  if ((inh.includes("imperium") || inh.includes("mechanicus")) && chance(0.5)) features.add("haven");

  const baseName = useNames ? genUnique(avoid, { kind: "base" }) : "Система";

  // Звёзды и компоновка (1-3, конфигурация кратности).
  const bodies = [];
  const starCount = Number(o.stars) > 0 ? Math.min(3, Number(o.stars)) : pickW([[1, 70], [2, 22], [3, 8]]);
  const layout = starLayout(starCount);
  const stars = [];
  const primaryStarColorPreset = String(o.starColorPreset || "").trim();
  const primaryStarCustomColor = sanitizeStarHex(o.starCustomColor || "");
  const primaryStarSize = sanitizeStarSize(o.starSize);
  for (let s = 0; s < starCount; s++) {
    const sc = (s === 0 && forcedClass) ? forcedClass : pickStar();
    const grp = Math.max(0, layout.groups.findIndex(g => g.includes(s)));
    const sName = !useNames ? `Звезда ${s + 1} (${STAR_CLASSES[sc]})`
      : starCount === 1 ? baseName : `${baseName}-${s + 1}`;
    const _id = rid();
    bodies.push({ _id, type: "celestialBody", name: sName,
      system: {
        bodyType: "star",
        starClass: sc,
        starColorPreset: s === 0 ? primaryStarColorPreset : "",
        starCustomColor: s === 0 ? primaryStarCustomColor : "",
        starSize: s === 0 ? primaryStarSize : 0,
        parentId: "",
        starGroup: grp,
        scouted: true,
        orbitalFeatures: s === 0 ? layout.note : ""
      } });
    stars.push({ id: _id, life: STAR_LIFE[sc] ?? 1 });
  }
  const primaryId = stars[0].id;
  const primaryStarClass = bodies.find(b => b._id === primaryId)?.system?.starClass || "yellowDwarf";
  const hosts = layout.hosts.map(([si, w]) => ({ id: stars[si].id, life: stars[si].life, w }));

  // Особенности экзотических звёзд и сингулярностей
  if (primaryStarClass === "redHole") {
    features.add("warpTurbulence");
    features.add("stellarAnomaly");
    features.add("illOmened");
  } else if (primaryStarClass === "whiteHole") {
    features.add("stellarAnomaly");
    features.add("gravityTides");
  } else if (primaryStarClass === "violetStar") {
    features.add("warpTurbulence");
    features.add("stellarAnomaly");
  } else if (primaryStarClass === "greenStar" || primaryStarClass === "prismaticStar") {
    features.add("stellarAnomaly");
  } else if (primaryStarClass === "darkStar") {
    features.add("illOmened");
  } else if (primaryStarClass === "magnetar" || primaryStarClass === "wolfRayet") {
    features.add("stellarAnomaly");
  }

  const counter = {};
  const fallbackName = (type) => { counter[type] = (counter[type] || 0) + 1; return `${BODY_TYPES[type].label} ${toRoman(counter[type])}`; };
  const kindFor = (t) => t === "anomaly" ? "anomaly"
    : (t === "planet" || t === "gasGiant") ? "planet"
    : (t === "station" || t === "derelict") ? "station"
    : ["asteroidBelt", "asteroidField", "asteroidCluster", "dustCloud", "radiationField", "gravityRiptide", "warpGate"].includes(t) ? "asteroid" : "system";
  let seq = 0;
  const nameBody = (type) => {
    seq++;
    if (uncharted) return `${baseName} ${toRoman(seq)}`;
    return useNames ? genUnique(avoid, { kind: kindFor(type) }) : fallbackName(type);
  };
  const setEco = (sysObj, traits) => {
    if (traits && (isLifeHab(traits.habitability) || traits.exotic)) {
      sysObj.exotic = !!traits.exotic;
      sysObj.description = generateEcosystem(traits);
    }
  };
  const pushOrbitalBody = (type, zoneKey, host) => {
    let traits = null;
    const system = { bodyType: type, zone: zoneKey, parentId: host.id };
    if (type === "planet" || type === "gasGiant") {
      traits = genPlanetTraits(zoneKey, type === "gasGiant", host.life);
      Object.assign(system, traits);
      setEco(system, traits);
    }
    if (type === "planet") system.worldEnv = genEnv(system);
    if (type === "derelict") system.allegiance = "abandoned";
    system.resources = genResources(type, traits, null, features);
    const body = { _id: rid(), type: "celestialBody", name: nameBody(type), system };
    body._life = host.life;
    bodies.push(body);
    if (type === "planet" || type === "gasGiant") primaries.push(body);
    return body;
  };

  // Нормализация гарантированных объектов из конструктора ({ gasGiant: 2, asteroidBelt: 1, ... } или [{ type, count }])
  const guarMap = {};
  if (Array.isArray(o.guaranteedBodies)) {
    for (const entry of o.guaranteedBodies) {
      const t = typeof entry === "string" ? entry : entry?.type;
      const cnt = typeof entry === "string" ? 1 : (Number(entry?.count) || 0);
      if (t && BODY_TYPES[t] && t !== "star" && t !== "moon" && cnt > 0) {
        guarMap[t] = Math.min(8, (guarMap[t] || 0) + Math.round(cnt));
      }
    }
  } else if (o.guaranteedBodies && typeof o.guaranteedBodies === "object") {
    for (const [t, rawCnt] of Object.entries(o.guaranteedBodies)) {
      const cnt = Math.round(Number(rawCnt) || 0);
      if (BODY_TYPES[t] && t !== "star" && t !== "moon" && cnt > 0) {
        guarMap[t] = Math.min(8, cnt);
      }
    }
  }
  const guaranteedAnomalies = guarMap.anomaly || 0;
  delete guarMap.anomaly;

  const forcedClasses = (o.worldClasses || []).filter(c => WORLD_CLASSES[c]);
  const primaries = [];
  const zonePlaced = { innerCauldron: 0, primaryBiosphere: 0, outerReaches: 0 };
  let totalOrbital = 0;

  // 1. Гарантированные типы объектов (газовые гиганты, пояса, станции, скитальцы, варп-врата и т.д.)
  const pickZoneForGuaranteed = (t, idx) => {
    if (t === "gasGiant") return idx % 3 === 1 ? "primaryBiosphere" : "outerReaches";
    if (t === "planet") return ["primaryBiosphere", "innerCauldron", "outerReaches"][idx % 3];
    if (t === "asteroidBelt") return idx % 2 === 0 ? "primaryBiosphere" : "outerReaches";
    return DEFAULT_ZONE_FOR_TYPE[t] || "primaryBiosphere";
  };
  for (const [gType, gCnt] of Object.entries(guarMap)) {
    for (let i = 0; i < gCnt; i++) {
      const zKey = pickZoneForGuaranteed(gType, i);
      pushOrbitalBody(gType, zKey, hosts[0]);
      zonePlaced[zKey] = (zonePlaced[zKey] || 0) + 1;
      totalOrbital++;
    }
  }

  // Гарантируем достаточно планет для всех обязательных имперских классов миров
  const curPlanets = primaries.filter(p => p.system.bodyType === "planet").length;
  if (forcedClasses.length > curPlanets) {
    const need = forcedClasses.length - curPlanets;
    for (let i = 0; i < need; i++) {
      const zKey = i === 0 ? "primaryBiosphere" : pick(["primaryBiosphere", "innerCauldron", "outerReaches"]);
      pushOrbitalBody("planet", zKey, hosts[0]);
      zonePlaced[zKey] = (zonePlaced[zKey] || 0) + 1;
      totalOrbital++;
    }
  }

  // 2. Остальные тела по зонам: либо ТОЧНОЕ ЧИСЛО тел (exactBodyCount), либо по плотности (sparse / normal / rich)
  if (exactBodyCount > 0) {
    const rem = Math.max(0, exactBodyCount - totalOrbital);
    const zWeight = [["innerCauldron", 2], ["primaryBiosphere", 4], ["outerReaches", 3]];
    for (let i = 0; i < rem; i++) {
      const host = hosts.length > 1 && chance(0.28) ? pick(hosts) : hosts[0];
      const zKey = pickW(zWeight);
      // При точном числе планет/тел приоритетно генерируем планеты и газовые гиганты (75%), дополняя поясами/объектами зоны
      const type = chance(0.75)
        ? (zKey === "outerReaches" && chance(0.45) ? "gasGiant" : "planet")
        : pickW(ZONE_GEN[zKey].elements);
      pushOrbitalBody(type, zKey, host);
      totalOrbital++;
    }
  } else {
    for (const host of hosts) {
      for (const [zoneKey, cfg] of Object.entries(ZONE_GEN)) {
        let count = Math.round((cfg.min + d(cfg.die) - 1) * densMul * host.w);
        count = host.w >= 1 ? Math.max(cfg.min, count) : Math.max(0, count);
        if (host === hosts[0] && zonePlaced[zoneKey] > 0) {
          count = Math.max(0, count - zonePlaced[zoneKey]);
        }
        for (let i = 0; i < count; i++) {
          pushOrbitalBody(pickW(cfg.elements), zoneKey, host);
          totalOrbital++;
        }
      }
    }
  }

  // Луны вокруг части планет/гигантов.
  for (const p of primaries) {
    const moons = p.system.bodyType === "gasGiant" ? Math.max(0, d(4) - 1) : Math.max(0, d(4) - 3);
    for (let i = 0; i < moons; i++) {
      const traits = genPlanetTraits(p.system.zone, false, p._life ?? 1);
      traits.bodySize = pickW([["lowDensity", 2], ["small", 4], ["large", 1]]);
      const msys = { bodyType: "moon", zone: p.system.zone, parentId: p._id, ...traits, resources: genResources("moon", traits, null, features) };
      msys.worldEnv = genEnv(msys);
      setEco(msys, traits);
      const mName = uncharted ? `${p.name}-${i + 1}`
        : useNames ? genUnique(avoid, { kind: "planet", number: true })
        : `${p.name} ${String.fromCharCode(945 + i)}`;
      bodies.push({ _id: rid(), type: "celestialBody", name: mName, system: msys });
    }
  }

  // Гарантированные классы миров (тонкая настройка): требуют имперского присутствия.
  const IMP_BRANCH = ["imperium", "mechanicus", "astartes", "rogueTrader"];
  let inhEff = inh;
  if (forcedClasses.length && !inhEff.some(k => IMP_BRANCH.includes(k)))
    inhEff = ["imperium", ...inhEff];   // подселяем Империум, чтобы было кому владеть мирами
  const doPopulate = !uninhabited || forcedClasses.length > 0;
  if (doPopulate) addPopulation(bodies, primaries, primaryId, inhEff, xenosSpecies, features, useNames, avoid, o.dynasty || "", forcedClasses);

  // Тонкая настройка наличия жизни.
  const lifeMode = o.life ?? "auto";
  const lifeType = o.lifeType || "any";
  const isLifeBody = (b) => ["planet", "moon", "gasGiant"].includes(b.system.bodyType) && (isLifeHab(b.system.habitability) || b.system.exotic);
  if (lifeMode === "none") {
    for (const b of bodies) if (isLifeBody(b)) { b.system.habitability = "inhospitable"; b.system.exotic = false; if (b.system.description) b.system.description = ""; }
  } else if (lifeMode !== "auto") {
    const want = lifeMode === "few" ? 1 + (chance(0.5) ? 1 : 0) : lifeMode === "many" ? 4 + d(3) : (Number(lifeMode) || 0);
    let guard = 50;
    while (bodies.filter(isLifeBody).length < want && guard-- > 0) {
      let cand = bodies.find(b => b.system.bodyType === "planet" && b.system.zone === "primaryBiosphere" && !isLifeBody(b));
      if (!cand) cand = bodies.find(b => b.system.bodyType === "planet" && !isLifeBody(b));
      if (!cand) break;
      makeLife(cand.system, lifeType);
    }
  }

  // Аномалии и встречи (тонкая настройка; крепятся к главной звезде с зоной).
  const zoneKeys = ["innerCauldron", "primaryBiosphere", "outerReaches"];
  const resolveN = (mode, auto) => (mode == null || mode === "auto") ? auto
    : mode === "none" ? 0 : mode === "few" ? 1 + (chance(0.5) ? 1 : 0) : mode === "many" ? 3 + d(3) : (Number(mode) || 0);
  const autoAnom = (() => { let n = pickW([[0, 2], [1, 4], [2, 3], [3, 1]]); if (features.has("stellarAnomaly") || features.has("warpTurbulence")) n++; return Math.round(n * densMul); })();
  const autoEnc = Math.round(pickW([[0, 2], [1, 4], [2, 3], [3, 1]]) * densMul);
  const nAnom = Math.max(guaranteedAnomalies, resolveN(o.anomalies, autoAnom));
  const nEnc = Math.max(0, resolveN(o.encounters, autoEnc));
  for (let i = 0; i < nAnom; i++) bodies.push(generateAnomaly({ avoid, useNames, zone: pick(zoneKeys), parentId: primaryId }));
  for (let i = 0; i < nEnc; i++) bodies.push(generateEncounter({ avoid, useNames, zone: pick(zoneKeys), parentId: primaryId }));

  // Красная Дыра (класс Гадекса) выплёвывает корабли-скитальцы и обломки из всех времён (если встречи не отключены)
  if (primaryStarClass === "redHole" && o.encounters !== "none") {
    const ejectaCount = density === "sparse" ? 1 : density === "rich" ? 3 : 2;
    const poolIdx = sample(HADEX_DERELICTS.map((_, idx) => idx), Math.min(ejectaCount, HADEX_DERELICTS.length));
    for (const idx of poolIdx) {
      bodies.push(generateHadexEjecta({ avoid, useNames, zone: pick(zoneKeys), parentId: primaryId, index: idx }));
    }
  }
  if (primaryStarClass === "redHole" && o.anomalies !== "none") {
    bodies.push(generateAnomaly({ avoid, useNames, zone: pick(["innerCauldron", "primaryBiosphere"]), parentId: primaryId, category: pick(["temporal", "warp"]) }));
  }

  // Крупные внутренние пространственные зоны (радиационные пояса, туманности, пылевые облака, варп-марево)
  const systemZones = generateSystemZones({
    starClass: primaryStarClass,
    density,
    features,
    mode: o.systemZones ?? "auto"
  });

  for (const b of bodies) delete b._life;   // служебное поле — не сохраняем
  return { baseName, config: layout.config, starNote: layout.note, features: [...features], bodies, systemZones };
}

// ════════════════════════════════════════════════════════════════════════
//  «Достроить систему»: у системы есть звезда и главный мир (импорт из
//  журнала), но нет остальных тел и механики мира. Тем же генератором, что
//  и «Генератор» листа, строим окружение вокруг СУЩЕСТВУЮЩЕЙ звезды, а
//  главный мир получает физику (от «донорской» планеты своей зоны) и
//  механику своей принадлежности: десятину, ресурсы, оборону, улучшения.
//  Ничего не пишет — возвращает план; применяет вызывающий (только ГМ).
// ════════════════════════════════════════════════════════════════════════
const ALLEG_KEY = { imperial: "imperium", mechanicus: "mechanicus", astartes: "astartes", rogueTrader: "rogueTrader",
                    humans: "humans", xenos: "xenos", chaos: "heretics" };
const TRAIT_KEYS = ["bodySize", "gravity", "atmospherePresence", "atmosphereType", "climate", "habitability", "exotic"];
// Классы миров, где люди живут под открытым небом: им нужна пригодная физика.
const HAB_CLASSES = new Set(["civilised", "agri", "feudal", "feral", "pleasure", "cardinal", "shrine", "knight", "frontier", "cemetery"]);
const LIVABLE = ["liquidWater", "limitedEcosystem", "verdant"];
/** Сильнейшая из n раскладок обороны (столицы и миры-миллиардники не стоят беззащитными). */
function strongDefense(key, scale, n) {
  const ORDER = ["Незначительная", "Умеренная", "Сильная", "Грозная", "Несокрушимая"];
  let best = null;
  for (let i = 0; i < n; i++) { const d = genDefense(key, scale); if (!best || ORDER.indexOf(d.strength) > ORDER.indexOf(best.strength)) best = d; }
  return best;
}

/**
 * @param {object} o { inhabitants, starClass, starId, main:{id, name, system}|null, avoid:Set, features:[], known:boolean }
 * @returns {{ create: object[], mainPatch: object|null, starPatch: object, config: string, features: string[] }}
 */
export function completeSystemPlan(o = {}) {
  const avoid = o.avoid || new Set();
  const inhabitants = (o.inhabitants || []).length ? o.inhabitants : ["uninhabited"];
  // Столицы и миры-миллиардники окружены гуще: верфи, станции, добыча.
  const busy = o.key || /миллиард/i.test(`${o.main?.system?.population?.size || ""} ${o.main?.system?.description || ""}`);
  const gen = generateSystem({ inhabitants, starClass: o.starClass || null, stars: 0, density: busy ? "rich" : "normal",
                               useNames: true, avoid, life: "auto", anomalies: "auto", encounters: "auto" });
  const genStars = gen.bodies.filter(b => b.system.bodyType === "star");
  const g0 = genStars[0];
  // Первичная звезда генератора — это уже существующая звезда системы.
  for (const b of gen.bodies) if (b.system.parentId === g0._id) b.system.parentId = o.starId;
  let create = gen.bodies.filter(b => b !== g0);
  const starPatch = { "system.starGroup": 0, "system.orbitalFeatures": g0.system.orbitalFeatures || "" };

  let mainPatch = null;
  const m = o.main?.system;
  if (m) {
    const type = m.bodyType || "planet";
    const zone = m.zone || "primaryBiosphere";
    const features = new Set([...(o.features || []), ...gen.features]);
    const p = {};
    // ── Физика: у донорской планеты той же зоны (её спутники переходят к миру) ──
    const big = /миллиард/i.test(`${m.population?.size || ""} ${m.description || ""}`);
    const needHab = type === "planet" && (HAB_CLASSES.has(m.worldClass) || (big && !["forge", "hive", "mining", "industrial", "penal", "quarry"].includes(m.worldClass)));
    if (["planet", "moon", "gasGiant"].includes(type) && !m.habitability) {
      const free = b => b.system.bodyType === type && !b.system.allegiance;
      const okHab = b => !needHab || LIVABLE.includes(b.system.habitability);
      const donor = create.find(b => free(b) && okHab(b) && b.system.zone === zone) || create.find(b => free(b) && okHab(b))
                 || (needHab ? null : create.find(b => free(b) && b.system.zone === zone) || create.find(free));
      let traits;
      if (donor) {
        traits = Object.fromEntries(TRAIT_KEYS.filter(k => donor.system[k] != null).map(k => [k, donor.system[k]]));
        create = create.filter(b => b !== donor);
        for (const b of create) if (b.system.parentId === donor._id) b.system.parentId = o.main.id;
      } else {
        for (let i = 0; i < 40; i++) { traits = genPlanetTraits("primaryBiosphere", type === "gasGiant", 1); if (!needHab || LIVABLE.includes(traits.habitability)) break; }
        if (needHab && !LIVABLE.includes(traits.habitability))
          Object.assign(traits, { atmospherePresence: "moderate", atmosphereType: pick(["pure", "tainted"]), climate: "temperate", habitability: pick(["limitedEcosystem", "verdant"]) });
      }
      Object.assign(p, traits);
      if (!m.worldEnv) p.worldEnv = genEnv({ ...m, ...traits });
      if (needHab && p.worldEnv === "death") p.worldEnv = "temperate";   // миллиарды не живут на мире смерти
    }
    const phys = { ...m, ...p };
    // ── Механика принадлежности ──
    const key = ALLEG_KEY[m.allegiance] || null;
    const IMP = ["imperium", "mechanicus", "astartes", "rogueTrader"];
    if (m.allegiance === "abandoned") {
      const r = genResources(type, phys, null, features);
      r.archeotech = Math.max(r.archeotech, pickW([[25, 2], [40, 2], [60, 1]]));
      Object.assign(p, { resources: r, government: "Руины",
        defense: { weapons: "", garrison: "", patrols: "", strength: "разрушена", notes: "Мир потерян; оборона не действует." } });
    } else if (m.allegiance === "unknown" || !key) {
      // Карантин / неизвестно: живое население, имперский кордон на орбите.
      Object.assign(p, { resources: genResources(type, phys, { populated: true, key: "humans" }, features),
        government: m.government || "Под запретом Инквизиции", defense: genDefense("imperium", 1) });
      p.defense.notes = "Карантинный кордон: высадка и связь запрещены.";
    } else {
      const res = genResources(type, phys, { populated: true, key }, features);
      Object.assign(p, { government: GOV_LABEL[key] || "", defense: strongDefense(key, type === "station" ? 1 : 2, big || o.key ? 3 : 1) });
      if (IMP.includes(key) && type === "planet") {
        const wc = (m.worldClass && WORLD_PROFILE[m.worldClass]) ? m.worldClass : pickWorldClass(key, phys);
        const prof = WORLD_PROFILE[wc];
        for (const [k, v] of Object.entries(prof.res)) res[k] = Math.max(Number(res[k]) || 0, v);
        if (wc === "hive") res.provisions = 0;
        p.worldClass = wc;
        if (!m.tithe) p.tithe = varyTithe(prof.tithe);
        if (!m.description || /Население:/.test(m.description)) p.description = `${m.description ? m.description + " " : ""}${prof.blurb}`;
      }
      if (["imperium", "mechanicus", "astartes", "rogueTrader", "humans", "xenos", "heretics"].includes(key))
        p.improvements = genImprovements({ worldClass: p.worldClass || m.worldClass, key: key === "heretics" ? "chaos" : key, sp: m.xenosSpecies || "", size: phys.bodySize, bodyType: type });
      if (type === "station") p.stationType = m.stationType || STATION_KIND[key] || "станция";
      p.resources = res;
    }
    mainPatch = Object.fromEntries(Object.entries(p).map(([k, v]) => [`system.${k}`, v]));
  }

  // Что видно игрокам в ИЗВЕСТНОЙ системе: крупные тела и станции разведаны
  // давно; сигналы, обломки и аномалии — ещё нет.
  if (o.known) for (const b of create) {
    if (["planet", "gasGiant", "moon", "asteroidBelt", "station"].includes(b.system.bodyType) && !b.system.signal) b.system.scouted = true;
  }
  return { create, mainPatch, starPatch, config: gen.config, features: gen.features, systemZones: gen.systemZones || [] };
}
