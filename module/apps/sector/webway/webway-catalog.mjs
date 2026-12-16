// module/apps/sector/webway/webway-catalog.mjs
// Канонический лорный каталог Паутины Древних: узлы, врата, габариты коридоров,
// статусы стабильности, фракции владения, зоны Паутины и генератор Великих Особых Территорий.

export const WEBWAY_DEFAULT_W = 2200;
export const WEBWAY_DEFAULT_H = 2200;

/** Типы узлов Паутины. */
export const WEBWAY_NODE_KINDS = Object.freeze({
  webwayGate: {
    key: "webwayGate", label: "Врата в Паутину", short: "Врата", icon: "fa-torii-gate",
    color: "#c8962e", fill: "#fff8e4", stroke: "#9c6d17", radius: 18,
    canLinkNexus: true, isGate: true,
    desc: "Древние психокостяные врата Аэльдари, связывающие Паутину с Материумом. Подключаются к Нексус-зонам."
  },
  warpRift: {
    key: "warpRift", label: "Варп-разлом в Паутину", short: "Варп-разлом", icon: "fa-burst",
    color: "#a82452", fill: "#fce8ef", stroke: "#7a1438", radius: 19,
    canLinkNexus: false, isGate: true,
    desc: "Рваная брешь Имматериума в стенке туннеля. Ведёт в реальность или в Варп; НЕ связывается с Нексусами."
  },
  dolmenGate: {
    key: "dolmenGate", label: "Дольменные врата", short: "Дольмен", icon: "fa-monument",
    color: "#1b8a5a", fill: "#e6f7ef", stroke: "#0e5938", radius: 18,
    canLinkNexus: false, isGate: true,
    desc: "Некронский живой камень, насильно взломавший стенку Паутины. НЕ связывается с Нексусами."
  },
  nexus: {
    key: "nexus", label: "Нексус-зона", short: "Нексус", icon: "fa-dharmachakra",
    color: "#d49b1a", fill: "#fffdf2", stroke: "#8f6308", radius: 28,
    canLinkNexus: false, isGate: false,
    desc: "Исполинский узловой собор-врата. Скрытыми от игроков линиями напрямую связывается со множеством Врат в Паутину (кроме варп-разломов и дольменов)."
  },
  hub: {
    key: "hub", label: "Хаб Паутины", short: "Хаб", icon: "fa-landmark-dome",
    color: "#9a7632", fill: "#f9f1dc", stroke: "#694d18", radius: 19,
    canLinkNexus: false, isGate: false,
    desc: "Малый эльдарский порт, застава или перевалочный город в переплетении путей."
  },
  terminal: {
    key: "terminal", label: "Терминал Паутины", short: "Терминал", icon: "fa-compass-drafting",
    color: "#1e7e8c", fill: "#e6f8fa", stroke: "#105561", radius: 16,
    canLinkNexus: false, isGate: false,
    desc: "Психокостяной навигационный узел. Через ГМа выдаёт игрокам разведданные о привязанных коридорах и узлах."
  },
  pocket: {
    key: "pocket", label: "Карманное измерение", short: "Карман", icon: "fa-atom",
    color: "#6b4cb8", fill: "#f1ecfc", stroke: "#482c8a", radius: 22,
    canLinkNexus: false, isGate: false,
    desc: "Обособленная суб-реальность внутри Паутины со своими звёздами и планетами. Интегрируется с генератором систем."
  },
  city: {
    key: "city", label: "Город-порт Паутины", short: "Город-порт", icon: "fa-city",
    color: "#b06a20", fill: "#fdf2e0", stroke: "#73410d", radius: 25,
    canLinkNexus: false, isGate: false,
    desc: "Огромный портовый мегаполис или суб-реальность Паутины — заброшенная либо захваченная великой силой."
  },
  special: {
    key: "special", label: "Особая территория", short: "Особая зона", icon: "fa-book-journal-whills",
    color: "#a86814", fill: "#fff4d9", stroke: "#6e4206", radius: 23,
    canLinkNexus: false, isGate: false,
    desc: "Великая Библиотека, Великая Верфь, Великий Порт или древний памятник Паутины с уникальной описью и эффектами."
  },
  junction: {
    key: "junction", label: "Развилка лабиринта", short: "Развилка", icon: "fa-code-branch",
    color: "#b8964c", fill: "#fbf6e8", stroke: "#7a5e22", radius: 11,
    canLinkNexus: false, isGate: false,
    desc: "Безымянный перекрёсток, поворот или узел запутанных коридоров лабиринта."
  },
  deadEnd: {
    key: "deadEnd", label: "Тупик (обрыв)", short: "Тупик", icon: "fa-ban",
    color: "#944c3c", fill: "#faebe6", stroke: "#692e22", radius: 12,
    canLinkNexus: false, isGate: false,
    desc: "Оборванный коридор. Игроки видят его как неизведанный путь, пока не доберутся до обрыва в самом конце."
  }
});

/** Габариты коридоров Паутины (пропускная способность). */
export const CORRIDOR_WIDTHS = Object.freeze({
  narrow: {
    key: "narrow", label: "Узкий (пехота)", short: "Узкий", rank: 1, strokeW: 2.4,
    icon: "fa-person-walking",
    capacity: "Только люди, разведчики, байки, пехотные отделения."
  },
  medium: {
    key: "medium", label: "Средний (техника)", short: "Средний", rank: 2, strokeW: 5.2,
    icon: "fa-truck-monster",
    capacity: "Лёгкая и тяжёлая бронетехника, гравитанки, челноки и эскортные катера."
  },
  giant: {
    key: "giant", label: "Гигантский (титаны / корабли)", short: "Гигантский", rank: 3, strokeW: 9.2,
    icon: "fa-shuttle-space",
    capacity: "Сверхтяжёлая техника, Титаны, пустотные крейсеры и даже Миры-Корабли."
  }
});

/** Стабильность коридоров и узлов Паутины. */
export const WEBWAY_STABILITY = Object.freeze({
  stable: {
    key: "stable", label: "Стабильная", short: "Стабильна", color: "#c99628",
    veilShift: 0, enemyMult: 1.0, navMod: 0,
    desc: "Целостные психокостяные стены, чистый золотисто-белый эфир, Завеса в покое."
  },
  breached: {
    key: "breached", label: "Нарушенная", short: "Нарушена", color: "#a8244a",
    veilShift: 3, enemyMult: 1.75, navMod: -20,
    desc: "Трещины в стенах Паутины, просачивание Варпа: сдвиг Завесы +3, численность противников ×1.75, Навигация −20."
  },
  sealed: {
    key: "sealed", label: "Запечатанная", short: "Запечатана", color: "#756a58",
    veilShift: 1, enemyMult: 0.5, navMod: -30,
    desc: "Древняя рунная печать или обвал свода — требуется Ключ-Камень Паутины, прорыв или обход."
  }
});

/** Контроль / состояние Хабов, Городов-портов и Особых территорий. */
export const WEBWAY_OWNERS = Object.freeze({
  abandoned:  { key: "abandoned",  label: "Заброшенный",        color: "#857a66", icon: "fa-hourglass-empty" },
  ruined:     { key: "ruined",     label: "Полностью разрушен", color: "#78483c", icon: "fa-house-crack" },
  aeldari:    { key: "aeldari",    label: "Аэльдари / Корсары", color: "#1e7e8c", icon: "fa-feather-pointed" },
  drukhari:   { key: "drukhari",   label: "Захвачен Друкхари",  color: "#6b2aa8", icon: "fa-skull-crossbones" },
  daemons:    { key: "daemons",    label: "Захвачен Демонами",  color: "#a81e3f", icon: "fa-fire" },
  necrons:    { key: "necrons",    label: "Захвачен Некронами", color: "#1b8a5a", icon: "fa-ankh" },
  harlequins: { key: "harlequins", label: "Труппа Арлекинов",   color: "#b87914", icon: "fa-masks-theater" },
  imperium:   { key: "imperium",   label: "Тайный аванпост",    color: "#8c6d2c", icon: "fa-shield-halved" }
});

/** Особые зоны-области внутри карты Паутины. */
export const WEBWAY_ZONE_KINDS = Object.freeze({
  stable: {
    key: "stable", label: "Стабильный эфир", short: "Стабильная", icon: "fa-sun",
    fill: "rgba(218, 178, 76, 0.14)", stroke: "rgba(182, 134, 34, 0.52)", color: "#b68622",
    veilShift: 0, enemyMult: 1.0, navMod: 10,
    desc: "Ясное золотисто-белое сияние нетронутых путей Древних. Завеса стабильна, Навигация +10."
  },
  breached: {
    key: "breached", label: "Нарушенная зона", short: "Нарушена", icon: "fa-bolt",
    fill: "rgba(176, 36, 74, 0.17)", stroke: "rgba(154, 24, 60, 0.68)", color: "#a8244a",
    veilShift: 3, enemyMult: 1.75, navMod: -20,
    desc: "Истончённые стены Паутины: Завеса +3, врагов больше (×1.75), риск обрушения проходов."
  },
  warpTear: {
    key: "warpTear", label: "Варп-разлом", short: "Разлом", icon: "fa-hurricane",
    fill: "rgba(116, 38, 168, 0.22)", stroke: "rgba(128, 28, 166, 0.78)", color: "#7c26a8",
    veilShift: 6, enemyMult: 2.5, navMod: -35,
    desc: "Открытая брешь Имматериума внутри Паутины: Завеса +6, орды Нерождённых (×2.5), психо-бури."
  },
  webwayNebula: {
    key: "webwayNebula", label: "Туманность Паутины", short: "Туманность", icon: "fa-cloud",
    fill: "rgba(92, 152, 178, 0.19)", stroke: "rgba(56, 122, 148, 0.62)", color: "#387a94",
    veilShift: 1, enemyMult: 1.25, navMod: -15,
    desc: "Опалово-золотой эфирный туман и скопления психо-пыли: скрывает засады, сбивает ауспекс и сенсоры (−15)."
  },
  labyrinthField: {
    key: "labyrinthField", label: "Поле Лабиринта", short: "Лабиринт", icon: "fa-shuffle",
    fill: "rgba(196, 134, 42, 0.18)", stroke: "rgba(158, 98, 18, 0.68)", color: "#9e6212",
    veilShift: 1, enemyMult: 1.2, navMod: -30,
    desc: "Искажённая топология: коридоры зацикливаются, меняют уклон и плодят ложные развилки (−30 к ориентированию)."
  },
  necronNull: {
    key: "necronNull", label: "Поле Безмолвия (Некроны)", short: "Безмолвие", icon: "fa-ban",
    fill: "rgba(26, 132, 88, 0.17)", stroke: "rgba(20, 108, 70, 0.68)", color: "#146c46",
    veilShift: -4, enemyMult: 1.5, navMod: -10,
    desc: "Чёрнокаменное подавление вокруг Дольменных врат: Завеса −4 (гашение психосил), омертвление психокости, патрули Некронов."
  }
});

/** Опись Великих и Особых Территорий Паутины (для отдельного генератора особых территорий). */
export const SPECIAL_TERRITORY_ARCHETYPES = Object.freeze([
  {
    key: "greatLibrary",
    category: "Великая Библиотека",
    icon: "fa-book-open",
    color: "#a86814",
    names: [
      "Атенеум Хрустальных Нитей", "Осколок Чёрного Свода", "Скрипторий Павших Провидцев",
      "Галерея Бесконечной Памяти", "Чертог Кристальных Хроник", "Архив Первой Песни"
    ],
    halls: [
      "Зал Поющих Призм", "Ротонда Запретных Имён", "Колоннада Стражей-Белых Провидцев",
      "Свод Опечатанных Зеркал", "Хранилище Путевых Карт"
    ],
    mechanics: "Бонус +20 к Запретным и Схоластическим Знаниям; хранит утерянные карты Паутины и древние психо-манускрипты. Охраняется призрачными стражами или Арлекинами.",
    defaultOwners: ["harlequins", "aeldari", "abandoned"],
    hooks: [
      "Один из фолиантов заперт на Ключ-Камень и содержит координаты забытого Мира-Корабля.",
      "В нижнем крыле проснулся эхо-дух провидца, требующий от гостей расплатиться воспоминанием.",
      "Зал осадён охотниками Тысячи Сынов, пробивающимися сквозь защитные печати."
    ]
  },
  {
    key: "greatShipyard",
    category: "Великая Верфь",
    icon: "fa-gears",
    color: "#9a6c28",
    names: [
      "Колыбель Солнечных Парусов", "Стапели Костяного Света", "Верфь Тысячи Килей",
      "Доки Застывшего Прилива", "Кузница Певцов Кости", "Гнездо Пустотных Клинков"
    ],
    halls: [
      "Главная Колыбель Песни", "Янтарные Стапели Крейсеров", "Зал Солнечных Мачт",
      "Гравитационная Камера Спуска", "Оружейная Призматических Копий"
    ],
    mechanics: "Способна чинить и выращивать суда любого класса (даже в гигантских ветвях). Ремонт корпуса ×2 скорости; источник редчайшего ксенотеха.",
    defaultOwners: ["abandoned", "aeldari", "drukhari", "necrons"],
    hooks: [
      "На центральном стапеле застыл наполовину выращенный крейсер Аэльдари с живым Камнем Душ.",
      "Кабал Друкхари переоборудовал древние доки под сборочные цепи рейдерских эскадр.",
      "Реактор солнечного паруса вот-вот сорвётся и обрушит соседний гигантский коридор."
    ]
  },
  {
    key: "greatPort",
    category: "Великий Порт",
    icon: "fa-anchor",
    color: "#227488",
    names: [
      "Гавань Семи Путей", "Порт Золотых Парусов", "Причал Туманного Перекрёстка",
      "Небесный Базар Иши", "Шлюз Погибших Звёзд", "Вольная Гавань Корсаров"
    ],
    halls: [
      "Причальные Шпили Паутины", "Торговый Амфитеатр Теней", "Таможня Трёх Врат",
      "Доки Контрабандистов", "Шпиль Навигационного Маяка"
    ],
    mechanics: "Узел межфракционной торговли и найма проводников (+15 к Приобретению редких товаров, покупка разведданных и лоцманов Паутины).",
    defaultOwners: ["aeldari", "drukhari", "abandoned", "imperium"],
    hooks: [
      "Корсарский принц продаёт подлинный маршрут через Нарушенный разлом — но за высокую цену.",
      "В гавани пришвартован имперский Вольный Торговец, застрявший в Паутине три столетия назад.",
      "Между двумя бандами налётчиков назревает резня прямо у главных шлюзовых врат."
    ]
  },
  {
    key: "wraithboneGarden",
    category: "Сад Призрачной Кости",
    icon: "fa-seedling",
    color: "#528c44",
    names: [
      "Роща Поющих Кристаллов", "Сад Застывшей Росы", "Оранжерея Живого Костяного Цвета",
      "Терраса Бессмертных Кронов", "Долина Тихих Камней"
    ],
    halls: [
      "Центральное Древо Кости", "Родник Эфирной Росы", "Аллея Спящих Духов",
      "Беседка Певцов", "Стеклянный Купол Памяти"
    ],
    mechanics: "Спокойный оазис: сдвиг Завесы −2, ускоренное восстановление Усталости и ран; ценнейшее сырьё психокости.",
    defaultOwners: ["aeldari", "abandoned", "harlequins"],
    hooks: [
      "Психокость здесь поёт сама — псайкеры слышат пророчество о грядущей битве в секторе.",
      "Корни сада проросли в обломки демонической машины и удерживают её в стазисе."
    ]
  },
  {
    key: "shrineLaughingGod",
    category: "Святилище Смеющегося Бога",
    icon: "fa-masks-theater",
    color: "#b87914",
    names: [
      "Театр Тысячи Масок", "Амфитеатр Смеющегося Зеркала", "Сцена Пылающей Завесы",
      "Галерея Цегораха", "Перекрёсток Безмолвных Шутов"
    ],
    halls: [
      "Зеркальная Арена", "Ложа Провидцев Тени", "Костюмерная Иллюзий",
      "Тайная Сцена Врат"
    ],
    mechanics: "Арлекины могут провести партию коротким тайным путём мимо Нарушенных зон или устроить испытание-представление.",
    defaultOwners: ["harlequins", "abandoned"],
    hooks: [
      "Труппа предлагает сделку: безопасный проход в обмен на исполнение одной «роли» в Материуме.",
      "Театр пуст, но иллюзорные актёры разыгрывают точную сцену завтрашней гибели одного из героев."
    ]
  },
  {
    key: "witchArena",
    category: "Арена Ведьм / Тигель Боли",
    icon: "fa-khanda",
    color: "#8f2454",
    names: [
      "Тигель Алого Кристалла", "Арена Клинков Паутины", "Колизей Затмения",
      "Яма Разбитых Зеркал", "Шпиль Кровавой Грации"
    ],
    halls: [
      "Подвесной Купол Поединков", "Клетки Зверей Пустоты", "Ложа Суккубов",
      "Тоннель Гладиаторов"
    ],
    mechanics: "Опаснейшая вотчина Друкхари: высокий риск плена, но шанс выторговать свободу, рабов, информацию или ксено-артефакты в бою.",
    defaultOwners: ["drukhari", "abandoned", "daemons"],
    hooks: [
      "На арене держат пленного навигатора или важного союзника партии.",
      "Суккуба обещает открыть запечатанные врата, если отряд переживёт три раунда на арене."
    ]
  },
  {
    key: "covenCradle",
    category: "Колыбель Гемункулов",
    icon: "fa-vial",
    color: "#96243d",
    names: [
      "Анатомическая Галерея Ковена", "Залы Стеклянных Колыбелей", "Лаборатория Багрового Витэ",
      "Костяная Опера", "Склеп Пересобранной Плоти"
    ],
    halls: [
      "Галерея Стазис-Сосудов", "Операционный Амфитеатр", "Зверинец Гротесков",
      "Хранилище Эликсиров"
    ],
    mechanics: "Уникальная хирургия, ксено-имплантаты и омоложение — за немыслимую цену; высочайшая угроза при штурме.",
    defaultOwners: ["drukhari", "abandoned"],
    hooks: [
      "В одном из сосудов хранится клон важного имперского лорда сектора.",
      "В результате аварии стазиса лаборатория захвачена обезумевшими экспериментами."
    ]
  },
  {
    key: "crystalObservatory",
    category: "Кристальная Обсерватория",
    icon: "fa-eye",
    color: "#2a6ea8",
    names: [
      "Зеркало Судеб Звёзд", "Обсерватория Сквозного Времени", "Линза Азуриана",
      "Башня Эфирного Прилива", "Око Далёких Солнц"
    ],
    halls: [
      "Зал Небесной Сферы", "Кольцо Провидения", "Фокусная Призма Паутины",
      "Архив Грядущих Затмений"
    ],
    mechanics: "Позволяет просканировать сразу несколько систем Материума и раскрыть скрытые маршруты/врата (бонус +20 к Астронавигации и Разведке).",
    defaultOwners: ["aeldari", "abandoned", "ruined"],
    hooks: [
      "Линза показывает варп-шторм, который накроет один из миров сектора через месяц.",
      "В фокусе обсерватории застрял осколок пророчества, раскалывающий сознание любого псайкера."
    ]
  },
  {
    key: "ancientArsenal",
    category: "Забытый Арсенал Древних",
    icon: "fa-shield-halved",
    color: "#8c6222",
    names: [
      "Оружейная Павшей Империи", "Склеп Призрачных Титанов", "Хранилище Солнечных Клинков",
      "Цитадель Спящих Конструктов", "Бастион До Падения"
    ],
    halls: [
      "Зал Спящих Призрачных Лордов", "Оружейные Ниши", "Реакторная Защитных Полей",
      "Врата Испытания"
    ],
    mechanics: "Источник древнего ксенооружия и археотеха; защищён автономными призрачными конструктами и психо-ловушками.",
    defaultOwners: ["abandoned", "necrons", "aeldari", "ruined"],
    hooks: [
      "Страж-конструкт принимает одного из персонажей за давно погибшего командира.",
      "Некроны-криптеки уже взламывают внутреннее хранилище через Дольменный пробой."
    ]
  },
  {
    key: "mirrorLabyrinth",
    category: "Зеркальный Лабиринт",
    icon: "fa-cubes",
    color: "#6b5498",
    names: [
      "Лабиринт Отражённых Шагов", "Коридоры Тысячи Осколков", "Призма Заблудших",
      "Узел Вечного Возвращения", "Чертог Ложных Врат"
    ],
    halls: [
      "Зал Двойников", "Мост Хрупкого Света", "Перекрёсток Эха",
      "Тронная Пустота"
    ],
    mechanics: "Проверка Навигации/Силы Воли −20 для выхода; отражения показывают альтернативные судьбы и могут материализоваться.",
    defaultOwners: ["abandoned", "harlequins", "daemons"],
    hooks: [
      "Отражения отряда начинают двигаться с задержкой, предупреждая о засаде впереди.",
      "В центре лабиринта спрятан нетронутый Терминал Паутины со схемой всего региона."
    ]
  }
]);

const NAME_PREFIXES = [
  "Врата", "Арка", "Шпиль", "Чертог", "Узел", "Свод", "Мост", "Порог", "Венец", "Свет"
];
const AELDARI_ROOTS = [
  "Аэлиан", "Тал'энар", "Иша'риэль", "Ваул-Тир", "Силь'ванис", "Каэла-Нор",
  "Лай'ендир", "Мор'аэлис", "Эль'тарин", "Йан'дорис", "Азур'вель", "Сай'мирион",
  "Кел'шаар", "Орин'даэл", "Тир'анаэль", "Вэл'корис", "Шай'элан", "Нир'эталь"
];
const CITY_TITLES = [
  "Шаай-Норин", "Порт-Кальдарис", "Белокостный Венец", "Золотая Гавань Ваула",
  "Теневой Шпиль Сатраэля", "Мёртвая Цитадель Эль-Тора", "Хрустальная Пристань",
  "Закатный Порт Комморры", "Бастион Тысячи Арок", "Забытый Полис Иши"
];
const HUB_TITLES = [
  "Застава Звёздного Шёпота", "Причал Белых Нитей", "Гавань Лунной Кости",
  "Узловая Станция Каль-Риан", "Перекрёсток Певцов", "Малый Порт Эль-Вир",
  "Опора Золотого Свода", "Сторожевой Шпиль Азура", "Якорная Арка Теней"
];
const POCKET_TITLES = [
  "Осколок Спящего Солнца", "Карман Застывшей Зари", "Суб-Реальность Аэль-Мир",
  "Пленённая Звезда Тир-Вала", "Колыбель Трёх Лун", "Мираж Павшей Короны",
  "Скрытая Сфера Провидцев", "Гнездо Двух Солнц"
];
const NEXUS_TITLES = [
  "Великий Нексус Азуриана", "Золотой Собор Переплетений", "Нексус Семи Врат",
  "Сердце Контура Сектора", "Свод Тысячи Троп"
];
const TERMINAL_TITLES = [
  "Терминал Певцов Пути", "Рунический Узел Навигации", "Кристалл Картографа",
  "Пост Считывания Нитей", "Астролябия Внутренней Тропы"
];
const RIFT_TITLES = [
  "Багровая Брешь", "Рваный Шрам Имматериума", "Кровоточащий Свод",
  "Пасть Искажения", "Трещина Нерождённых"
];
const DOLMEN_TITLES = [
  "Дольмен Безмолвной Династии", "Чёрнокаменный Пробой", "Врата Изумрудной Гробницы",
  "Обелиск-Взломщик", "Дольмен Спящего Фараона"
];
const ZONE_TITLES = {
  stable: ["Чистый Золотой Поток", "Нетронутый Свод Древних", "Сияющая Магистраль", "Тихие Чертоги Кости"],
  breached: ["Трещина Падения", "Зона Истончённых Стен", "Расколотый Переход", "Осыпающаяся Ветвь"],
  warpTear: ["Прорыв Имматериума", "Вихрь Нерождённых", "Багровый Провал", "Рана Паутины"],
  webwayNebula: ["Опаловая Мгла", "Туман Психокости", "Дымка Заблудших Огней", "Облако Звёздной Пыли"],
  labyrinthField: ["Петля Смеющегося Бога", "Запутанный Узел", "Искажённые Коридоры", "Виток Миражей"],
  necronNull: ["Поле Чёрного Камня", "Мёртвая Тишина Дольмена", "Зона Омертвления", "Тень Гробницы"]
};

export function pickFrom(arr, rng) {
  if (!Array.isArray(arr) || !arr.length) return "";
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function generateNodeName(kind, rng, used = new Set()) {
  const norm = s => String(s || "").trim().toLowerCase();
  const usedNorm = new Set();
  for (const existing of used) usedNorm.add(norm(existing));
  const isTaken = candidate => usedNorm.has(norm(candidate));
  const claim = candidate => {
    used.add(candidate);
    usedNorm.add(norm(candidate));
    return candidate;
  };
  const tryPick = (list, fallbackPrefix) => {
    for (let i = 0; i < 12; i++) {
      const candidate = pickFrom(list, rng);
      if (candidate && !isTaken(candidate)) return claim(candidate);
    }
    for (const candidate of list) {
      if (candidate && !isTaken(candidate)) return claim(candidate);
    }
    const base = `${fallbackPrefix} ${pickFrom(AELDARI_ROOTS, rng)}`;
    let out = base, n = 2;
    while (isTaken(out)) out = `${base} ${n++}`;
    return claim(out);
  };
  switch (kind) {
    case "nexus":      return tryPick(NEXUS_TITLES, "Нексус");
    case "city":       return tryPick(CITY_TITLES, "Город-порт");
    case "hub":        return tryPick(HUB_TITLES, "Хаб");
    case "pocket":     return tryPick(POCKET_TITLES, "Карман");
    case "terminal":   return tryPick(TERMINAL_TITLES, "Терминал");
    case "warpRift":   return tryPick(RIFT_TITLES, "Разлом");
    case "dolmenGate": return tryPick(DOLMEN_TITLES, "Дольмен");
    case "junction": {
      const cand = tryPick(AELDARI_ROOTS.map(r => `Развилка ${r}`), "Развилка");
      return cand;
    }
    case "deadEnd": {
      const cand = tryPick(AELDARI_ROOTS.map(r => `Обрыв ${r}`), "Обрыв");
      return cand;
    }
    case "special": {
      const arch = pickFrom(SPECIAL_TERRITORY_ARCHETYPES, rng);
      return tryPick(arch.names, arch.category);
    }
    default: {
      for (let i = 0; i < 12; i++) {
        const cand = `${pickFrom(NAME_PREFIXES, rng)} ${pickFrom(AELDARI_ROOTS, rng)}`;
        if (!isTaken(cand)) return claim(cand);
      }
      return tryPick(AELDARI_ROOTS.map(r => `Врата ${r}`), "Врата");
    }
  }
}

export function generateZoneName(kind, rng) {
  const list = ZONE_TITLES[kind] || ZONE_TITLES.stable;
  return pickFrom(list, rng);
}

/** Сгенерировать полную опись Особой Территории Паутины (библиотека, верфь, порт и др.). */
export function generateSpecialTerritoryProfile(archetypeKey, rng = Math.random) {
  const arch = SPECIAL_TERRITORY_ARCHETYPES.find(a => a.key === archetypeKey)
    || pickFrom(SPECIAL_TERRITORY_ARCHETYPES, rng);
  const name = pickFrom(arch.names, rng);
  const owner = pickFrom(arch.defaultOwners, rng) || "abandoned";
  // Выбрать 2-3 уникальных зала/сектора
  const hallsPool = [...arch.halls];
  const halls = [];
  const count = Math.min(hallsPool.length, 2 + Math.floor(rng() * 2));
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(rng() * hallsPool.length);
    halls.push(hallsPool.splice(idx, 1)[0]);
  }
  const hook = pickFrom(arch.hooks, rng);
  return {
    archetypeKey: arch.key,
    category: arch.category,
    icon: arch.icon,
    color: arch.color,
    name,
    owner,
    halls,
    mechanics: arch.mechanics,
    hook
  };
}
