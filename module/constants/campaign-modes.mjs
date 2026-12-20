// module/constants/campaign-modes.mjs
// Каноничный реестр 10 режимов кампании Warhammer 40,000 DBC (Империум, Ренегаты/Хаос и Ксеносы)
// и чистые справочники для Свиты, Фронта, Инквизиции/Скрытности и Варбанды.

export const CAMPAIGN_MODE_GROUPS = Object.freeze({
  imperium: { key: "imperium", label: "Империум Человечества", icon: "fa-eagle" },
  renegade: { key: "renegade", label: "Ренегаты, Пираты и Хаос", icon: "fa-skull-crossbones" },
  xenos:    { key: "xenos",    label: "Ксеносы · Ветви Аэльдари", icon: "fa-star" }
});

export const STEALTH_BANDS = Object.freeze([
  { key: "ghost",       min: 80, max: 100, label: "Призраки",         color: "#6cd69a", icon: "fa-user-secret",        desc: "Полное прикрытие: агенты действуют незаметно, следы чисто заметены." },
  { key: "cover",       min: 55, max: 79,  label: "Под прикрытием",   color: "#74c8e8", icon: "fa-mask",               desc: "Легенда держится, но лишние проверки документов и внимание уже нежелательны." },
  { key: "scrutiny",    min: 30, max: 54,  label: "Под наблюдением",  color: "#e5b352", icon: "fa-eye",                desc: "Местные власти или враг почуяли след — возможна слежка и засады." },
  { key: "hunted",      min: 10, max: 29,  label: "Охота и облавы",   color: "#e87e44", icon: "fa-crosshairs",         desc: "Посты предупреждены, действуют поисковые группы; прикрытие трещит по швам." },
  { key: "compromised", min: 0,  max: 9,   label: "Раскрыты",         color: "#df4b4e", icon: "fa-skull",              desc: "Полный провал легенды: открытая охота, блокпосты и ликвидационные отряды." }
]);

export function stealthBandFor(value) {
  const n = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return STEALTH_BANDS.find(b => n >= b.min && n <= b.max) || STEALTH_BANDS[STEALTH_BANDS.length - 1];
}

export const CAMPAIGN_STATUSES = Object.freeze({
  victory:    { key: "victory",    label: "Победа",         color: "#6cd69a", icon: "fa-trophy" },
  advancing:  { key: "advancing",  label: "Наступление",    color: "#8adbb0", icon: "fa-angles-up" },
  stalemate:  { key: "stalemate",  label: "Позиционный бой", color: "#e5b352", icon: "fa-scale-balanced" },
  defending:  { key: "defending",  label: "Оборона",        color: "#74c8e8", icon: "fa-shield-halved" },
  retreating: { key: "retreating", label: "Отступление",    color: "#e87e44", icon: "fa-angles-down" },
  defeat:     { key: "defeat",     label: "Поражение",      color: "#df4b4e", icon: "fa-skull-crossbones" }
});

export const OPERATION_STATUSES = Object.freeze({
  planned: { key: "planned", label: "Подготовка", color: "#74c8e8", icon: "fa-compass-drafting" },
  active:  { key: "active",  label: "Идёт",       color: "#e5b352", icon: "fa-fire" },
  success: { key: "success", label: "Успех",      color: "#6cd69a", icon: "fa-circle-check" },
  failed:  { key: "failed",  label: "Провал",     color: "#df4b4e", icon: "fa-circle-xmark" }
});

export const UNIT_ECHELONS = Object.freeze({
  theater:   { key: "theater",   label: "Штаб фронта / Командование", tier: 0, icon: "fa-star" },
  army:      { key: "army",      label: "Армия / Боевая группа",      tier: 1, icon: "fa-chess-rook" },
  regiment:  { key: "regiment",  label: "Полк / Рота / Храм",         tier: 2, icon: "fa-shield-halved" },
  battalion: { key: "battalion", label: "Батальон / Взвод / Котерия", tier: 3, icon: "fa-users-rectangle" },
  squad:     { key: "squad",     label: "Отделение / Отряд / Группа", tier: 4, icon: "fa-crosshairs" }
});

export const UNIT_STATUSES = Object.freeze({
  ready:    { key: "ready",    label: "Боеготово",  color: "#6cd69a" },
  engaged:  { key: "engaged",  label: "В бою",      color: "#e5b352" },
  depleted: { key: "depleted", label: "Потери",     color: "#e87e44" },
  refit:    { key: "refit",    label: "Пополнение", color: "#74c8e8" },
  lost:     { key: "lost",     label: "Разбито",    color: "#df4b4e" }
});

export const THREAT_LEVELS = Object.freeze({
  1: { key: 1, label: "I · Местная",      color: "#97b3a4" },
  2: { key: 2, label: "II · Тактическая", color: "#74c8e8" },
  3: { key: 3, label: "III · Серьёзная",  color: "#e5b352" },
  4: { key: 4, label: "IV · Высокая",     color: "#e87e44" },
  5: { key: 5, label: "V · Критическая",  color: "#df4b4e" },
  6: { key: 6, label: "VI · Экстерминатус", color: "#c68ef7" }
});

export const CASE_STATUSES = Object.freeze({
  active:  { key: "active",  label: "В работе",   color: "#e5b352", icon: "fa-magnifying-glass" },
  dormant: { key: "dormant", label: "Заморожено", color: "#74c8e8", icon: "fa-snowflake" },
  closed:  { key: "closed",  label: "Раскрыто",   color: "#6cd69a", icon: "fa-stamp" },
  burned:  { key: "burned",  label: "Сорвано",    color: "#df4b4e", icon: "fa-fire" }
});

export const CASE_PRIORITIES = Object.freeze({
  critical: { key: "critical", label: "Критично",  color: "#df4b4e" },
  high:     { key: "high",     label: "Высокий",   color: "#e87e44" },
  normal:   { key: "normal",   label: "Обычный",   color: "#e5b352" },
  low:      { key: "low",      label: "Фоновый",   color: "#97b3a4" }
});

export const NOTE_TAGS = Object.freeze({
  clue:       { key: "clue",       label: "Улика",     color: "#6cd69a", icon: "fa-fingerprint" },
  witness:    { key: "witness",    label: "Допрос",    color: "#74c8e8", icon: "fa-comments" },
  rumor:      { key: "rumor",      label: "Слух",      color: "#e5b352", icon: "fa-ear-listen" },
  hypothesis: { key: "hypothesis", label: "Гипотеза",  color: "#c68ef7", icon: "fa-diagram-project" },
  threat:     { key: "threat",     label: "Угроза",    color: "#df4b4e", icon: "fa-triangle-exclamation" },
  order:      { key: "order",      label: "Директива", color: "#e8ca82", icon: "fa-scroll" }
});

export const MEMBER_STATUSES = Object.freeze({
  active:      { key: "active",      label: "В строю",      color: "#6cd69a", icon: "fa-circle-check" },
  deployed:    { key: "deployed",    label: "На задании",   color: "#74c8e8", icon: "fa-paper-plane" },
  wounded:     { key: "wounded",     label: "Ранен",        color: "#e5b352", icon: "fa-kit-medical" },
  compromised: { key: "compromised", label: "Под ударом",   color: "#e87e44", icon: "fa-triangle-exclamation" },
  missing:     { key: "missing",     label: "Пропал",       color: "#c68ef7", icon: "fa-circle-question" },
  kia:         { key: "kia",         label: "Погиб / Выбыл", color: "#df4b4e", icon: "fa-skull" }
});

export const LOYALTY_BANDS = Object.freeze([
  { key: "devoted",  min: 80, max: 100, label: "Предан",       color: "#6cd69a" },
  { key: "steady",   min: 55, max: 79,  label: "Надёжен",      color: "#74c8e8" },
  { key: "scheming", min: 30, max: 54,  label: "Интригует",    color: "#e5b352" },
  { key: "plotting", min: 10, max: 29,  label: "Готовит удар", color: "#e87e44" },
  { key: "traitor",  min: 0,  max: 9,   label: "Измена",       color: "#df4b4e" }
]);

export function loyaltyBandFor(value) {
  const n = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return LOYALTY_BANDS.find(b => n >= b.min && n <= b.max) || LOYALTY_BANDS[LOYALTY_BANDS.length - 1];
}

export const INQUISITION_ORDOS = Object.freeze([
  "Ордо Еретикус",
  "Ордо Ксенос",
  "Ордо Маллеус",
  "Ордо Хронос",
  "Ордо Махинум",
  "Ордо Сикариус",
  "Ордо Минорис"
]);

export const WARBAND_ALLEGIANCES = Object.freeze([
  "Вольные корсары и пираты",
  "Ренегаты Фронтира",
  "Хаос Неделимый",
  "Кхорн · Кровавый Пакт",
  "Нургл · Чумная Флотилия",
  "Тзинч · Ковен Перемен",
  "Слаанеш · Пир Излишеств"
]);

/**
 * 10 каноничных режимов кампании:
 *   • Империум: rogueTrader, guard, inquisition, astartes
 *   • Ренегаты/Хаос: warband
 *   • Ксеносы (ветви Аэльдари): drukhariKabal, harlequin, corsairs, craftworld, haemonculi
 */
export const CAMPAIGN_MODES = Object.freeze({
  rogueTrader: {
    key: "rogueTrader",
    group: "imperium",
    engine: "protectorate",
    label: "Вольный Торговец · Протекторат",
    tabLabel: "Протекторат",
    icon: "fa-crown",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/ui/rt-gmc-throne-crest.webp",
    accent: "#e8ca82",
    desc: "Династия, Патент, Фактор Прибыли, миры, склады, указы, дипломатия, флот и радиальное меню Свиты.",
    retinueBadge: "none",
    superiorDefault: false,
    terms: {
      orgLabel: "Династия Вольного Торговца",
      leaderTitle: "Лорд-Капитан",
      superiorTitle: "Патрон / Совет Дома",
      retinueTitle: "Старший командный состав и Свита",
      innerLabel: "Старшие офицеры мостика",
      outerLabel: "Специалисты и ближний круг",
      roles: ["Лорд-Капитан", "Сенешаль", "Архимилитант", "Навигатор", "Магос-Эксплоратор", "Войдмастер", "Астропат", "Миссионер", "Телохранитель"]
    }
  },
  guard: {
    key: "guard",
    group: "imperium",
    engine: "warfront",
    label: "Астра Милитарум · Фронт Гвардии",
    tabLabel: "Фронт Гвардии",
    icon: "fa-shield-halved",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-guard.webp",
    accent: "#88c27c",
    desc: "Тактико-стратегическая картина войны: кампании, причины побед/поражений, логистика, иерархия фронта, операции и разведка.",
    retinueBadge: "strength",
    superiorDefault: true,
    terms: {
      orgLabel: "Командование Фронта Астра Милитарум",
      leaderTitle: "Лорд-Генерал / Полковник",
      superiorTitle: "Верховное Командование Сегментума",
      retinueTitle: "Штаб фронта и ключевые командиры",
      innerLabel: "Командный штаб",
      outerLabel: "Командиры полков и специалисты",
      campaignsTitle: "Боевые кампании и ТВД",
      unitsTitle: "Иерархия фронта и подразделения",
      opsTitle: "Текущие операции",
      enemiesTitle: "Разведданные о противнике",
      logisticsTitle: "Логистика и снабжение фронта",
      roles: ["Полковник", "Комиссар", "Начальник штаба", "Мастер артиллерии", "Начальник снабжения", "Капитан роты", "Санкционированный псайкер", "Полевой медик", "Командир разведки"]
    },
    logisticsAxes: [
      { key: "ammo",           label: "Боеприпасы и артиллерия", icon: "fa-bullseye" },
      { key: "fuel",           label: "Прометий и техника",      icon: "fa-gas-pump" },
      { key: "rations",        label: "Провиант и вода",         icon: "fa-wheat-awn" },
      { key: "reinforcements", label: "Резервы и пополнение",    icon: "fa-person-rifle" },
      { key: "medical",        label: "Медкорпус и эвакуация",   icon: "fa-kit-medical" },
      { key: "morale",         label: "Боевой дух и дисциплина", icon: "fa-flag" }
    ]
  },
  inquisition: {
    key: "inquisition",
    group: "imperium",
    engine: "inquisition",
    label: "Инквизиция · Святые Ордосы",
    tabLabel: "Инквизиция",
    icon: "fa-eye",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-inquisition.webp",
    accent: "#df4b4e",
    desc: "Свита Инквизитора (и Лорда-Инквизитора выше), Ордос, расследования и параллельные дела, улики, скрытность на планете и в секторе.",
    retinueBadge: "stealth",
    superiorDefault: true,
    terms: {
      orgLabel: "Ячейка Святой Инквизиции",
      subFieldLabel: "Ордос",
      subFieldOptions: INQUISITION_ORDOS,
      leaderTitle: "Инквизитор",
      superiorTitle: "Лорд-Инквизитор Конклава",
      retinueTitle: "Свита Инквизиции — роли и зоны ответственности",
      innerLabel: "Дознаватели и ближний круг",
      outerLabel: "Аколлиты, агенты и информаторы",
      casesTitle: "Текущее и параллельные дела",
      notesTitle: "Заметки, улики и допросы",
      stealthTitle: "Скрытность и прикрытие",
      enemiesTitle: "Подозреваемые и культы",
      roles: ["Инквизитор", "Дознаватель", "Арбитр", "Ассасин", "Псайкер-санкционированный", "Техножрец", "Священник Экклезиархии", "Информатор", "Пилот / Связной"]
    }
  },
  warband: {
    key: "warband",
    group: "renegade",
    engine: "warband",
    label: "Варбанда · Пираты и Хаос",
    tabLabel: "Варбанда",
    icon: "fa-skull-crossbones",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-warband.webp",
    accent: "#e25442",
    desc: "«Протекторат без Патента»: гибрид РТ и Гвардии — радиальная свита Капитана, флот, базы, склады, налёты и разведка целей.",
    retinueBadge: "loyalty",
    superiorDefault: false,
    terms: {
      orgLabel: "Варбанда / Пиратское Братство",
      subFieldLabel: "Покровитель / Клятва",
      subFieldOptions: WARBAND_ALLEGIANCES,
      leaderTitle: "Капитан / Лорд Варбанды",
      superiorTitle: "Тёмный Покровитель / Совет",
      retinueTitle: "Круг Капитана и главари банды",
      innerLabel: "Правая рука и офицеры",
      outerLabel: "Главари банд и специалисты",
      powerLabel: "Дурная Слава",
      worldsTitle: "Укрытия, базы и подконтрольные миры",
      campaignsTitle: "Налёты и кампании",
      enemiesTitle: "Цели, конвои и соперники",
      roles: ["Капитан", "Правая рука", "Канонир", "Колдун / Псайкер", "Тёмный Механикум", "Вожак абордажников", "Навигатор-ренегат", "Квартирмейстер", "Контрабандист"]
    }
  },
  astartes: {
    key: "astartes",
    group: "imperium",
    engine: "warfront",
    label: "Адептус Астартес · Орден",
    tabLabel: "Орден Астартес",
    icon: "fa-khanda",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-astartes.webp",
    accent: "#6ea8ff",
    desc: "Рота Астартес или Караульная Крепость в секторе: радиальный состав Роты и отделений, операции, клятвы момента и разведка врага.",
    retinueBadge: "strength",
    superiorDefault: true,
    terms: {
      orgLabel: "Ударная Рота Адептус Астартес",
      leaderTitle: "Капитан Роты / Командор Караула",
      superiorTitle: "Магистр Ордена",
      retinueTitle: "Состав Роты — Командный штаб и Отделения",
      innerLabel: "Командный совет Роты",
      outerLabel: "Боевые отделения и истребительные группы",
      campaignsTitle: "Театры операций и Клятвы Момента",
      unitsTitle: "Организация Роты и отделения",
      opsTitle: "Ударные миссии",
      enemiesTitle: "Тактические досье врага",
      logisticsTitle: "Арсенал и боеготовность Роты",
      roles: ["Капитан Роты", "Капеллан", "Апотекарий", "Библиарий", "Технодесантник", "Знаменосец", "Сержант Тактического", "Сержант Штурмового", "Сержант Опустошителей", "Ветеран-сержант"]
    },
    logisticsAxes: [
      { key: "bolter",    label: "Боекомплект и спецснаряды", icon: "fa-bullseye" },
      { key: "geneseed",  label: "Апотекарион и Геносемя",    icon: "fa-dna" },
      { key: "drop",      label: "Транспорты и дропподы",     icon: "fa-jet-fighter" },
      { key: "armoury",   label: "Броня и Арсенал",           icon: "fa-wrench" },
      { key: "relics",    label: "Реликвии и снаряжение",     icon: "fa-gem" },
      { key: "honour",    label: "Честь и Клятвы Момента",    icon: "fa-award" }
    ]
  },
  drukhariKabal: {
    key: "drukhariKabal",
    group: "xenos",
    engine: "warfront",
    label: "Друкхари · Кабал и Шпиль",
    tabLabel: "Кабал Друкхари",
    icon: "fa-spider",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-kabal.webp",
    accent: "#96ee26",
    desc: "Двор Архонта в Комморраге: радиальная иерархия с риском предательства, рейды в Реальном Пространстве, пленники и вражеские Кабалы.",
    retinueBadge: "loyalty",
    superiorDefault: true,
    terms: {
      orgLabel: "Кабал / Культ Ведьм Комморрага",
      leaderTitle: "Архонт / Суккуб",
      superiorTitle: "Верховный Архонт / Совет Шпиля",
      retinueTitle: "Двор Шпиля — союзники и заговорщики",
      innerLabel: "Драконты и фавориты",
      outerLabel: "Сибариты, Инкубы, Мандрейки и наёмники",
      campaignsTitle: "Рейды в Реальном Пространстве",
      unitsTitle: "Рейдовые крылья и банды Шпиля",
      opsTitle: "Вылазки и охоты",
      enemiesTitle: "Миры-жертвы и вражеские Кабалы",
      logisticsTitle: "Пленники, Жажда Душ и Арсенал Шпиля",
      roles: ["Архонт", "Драконт", "Сибарит", "Клавекс Инкубов", "Суккуб-союзник", "Гемункул-подрядчик", "Ламеанка-отравитель", "Кормчий Паутины", "Хозяин зверей"]
    },
    logisticsAxes: [
      { key: "captives",  label: "Пленники и Запас Боли",    icon: "fa-link" },
      { key: "poisons",   label: "Яды, сплайс и наркотики",  icon: "fa-flask" },
      { key: "raiders",   label: "Рейдеры и Баржи",          icon: "fa-fighter-jet" },
      { key: "webway",    label: "Контроль Врат Паутины",    icon: "fa-dharmachakra" },
      { key: "spires",    label: "Влияние в Комморраге",     icon: "fa-chess-queen" },
      { key: "fear",      label: "Ужас и Жажда Душ",         icon: "fa-skull" }
    ]
  },
  xenosRaidband: {
    key: "xenosRaidband",
    group: "xenos",
    engine: "warband",
    label: "Ксеносы · Рейд-Банда (Налётчики)",
    tabLabel: "Рейд-Банда",
    icon: "fa-bolt",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-raidband.webp",
    accent: "#b57aff",
    desc: "Сборная рейд-банда ксеносов (реалспейс-налётчики Комморрага, банды Геллионов/Скурджей или свободная ксено-стая): радиальная свита Вожака, флот, тайники Паутины, добыча, налёты и досье жертв.",
    retinueBadge: "loyalty",
    superiorDefault: false,
    terms: {
      orgLabel: "Рейд-Банда Ксеносов (Налётчики)",
      subFieldLabel: "Тип рейд-банды",
      subFieldOptions: [
        "Сборный Реалспейс-Рейд (Друкхари)",
        "Банда Геллионов и Риверов",
        "Крыло Скурджей и Наёмников Паутины",
        "Смешанная Ксено-Банда Фронтира",
        "Охотничья Стая Наёмников-Ксеносов"
      ],
      leaderTitle: "Вожак Рейда / Мастер Налёта",
      superiorTitle: "Заказчик Рейда / Покровитель",
      retinueTitle: "Ядро Рейд-Банды — Вожак, штурмовики и наёмники",
      innerLabel: "Правая рука и главари звеньев",
      outerLabel: "Разведчики Паутины, наёмники и охотники",
      powerLabel: "Ужас / Репутация",
      worldsTitle: "Тайники Паутины, лагеря и миры-жертвы",
      campaignsTitle: "Рейды, облавы и охоты",
      enemiesTitle: "Конвои, колонии-жертвы и соперники",
      roles: ["Вожак Рейда", "Правая рука", "Сибарит-штурмовик", "Геллиарх / Лидер банды", "Скурдж-разведчик", "Ведьма-гладиатор", "Инкуб-наёмник", "Кормчий Паутины", "Мастер трофеев и пленников"]
    }
  },
  harlequin: {
    key: "harlequin",
    group: "xenos",
    engine: "inquisition",
    label: "Арлекины · Маска Цегораха",
    tabLabel: "Труппа Арлекинов",
    icon: "fa-masks-theater",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-harlequin.webp",
    accent: "#f03878",
    desc: "Труппа и Великая Пьеса: роли в радиальном круге Маски, Акты и параллельные Нити Судьбы, Завеса Смеха (скрытность) и сценарии врагов.",
    retinueBadge: "stealth",
    superiorDefault: true,
    terms: {
      orgLabel: "Труппа Маски Смеющегося Бога",
      subFieldLabel: "Маска",
      subFieldOptions: ["Полуночная Скорбь", "Завуалированный Путь", "Застывшие Звёзды", "Парящая Злоба", "Безмолвный Саван", "Сновидящая Тень", "Собственная Маска"],
      leaderTitle: "Провидец Теней / Мастер Труппы",
      superiorTitle: "Великий Арлекин / Хранители Чёрной Библиотеки",
      retinueTitle: "Состав Труппы — Маски Света, Сумерек и Тьмы",
      innerLabel: "Ведущие роли Пьесы",
      outerLabel: "Мимы, Игроки и тайные вестники",
      casesTitle: "Великая Пьеса и параллельные Нити",
      notesTitle: "Строфы, знамения и сценарии",
      stealthTitle: "Завеса Смеха и Маскировка",
      enemiesTitle: "Невольные актёры и враги Пьесы",
      roles: ["Мастер Труппы", "Провидец Теней", "Шут Смерти", "Солитер", "Мим Света", "Мим Сумерек", "Мим Тьмы", "Вестник Паутины", "Хранитель масок"]
    }
  },
  corsairs: {
    key: "corsairs",
    group: "xenos",
    engine: "warband",
    label: "Корсары Аэльдари · Анхратэ",
    tabLabel: "Флот Корсаров",
    icon: "fa-compass",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-corsairs.webp",
    accent: "#48dce0",
    desc: "Гибрид Варбанды в стиле Анхратэ: радиальный круг Принца Корсаров, тайные гавани, флот, Камни Душ, добыча, налёты и договоры.",
    retinueBadge: "loyalty",
    superiorDefault: false,
    terms: {
      orgLabel: "Флот и Котерия Анхратэ",
      subFieldLabel: "Флотилия / Присяга",
      subFieldOptions: ["Независимая Котерия", "Затмевающие Солнце", "Призрачные Налётчики", "Багровые Изгнанники", "Союз с Миром-Кораблём", "Союз с Комморрагом", "Последователи Иннеада"],
      leaderTitle: "Принц Корсаров",
      superiorTitle: "Совет Баронов Флотилии",
      retinueTitle: "Круг Котерии и капитаны флота",
      innerLabel: "Бароны и Пустотный Сновидец",
      outerLabel: "Капитаны эскортов, следопыты и изгои",
      powerLabel: "Слава Анхратэ",
      worldsTitle: "Тайные гавани, Девичьи миры и базы",
      campaignsTitle: "Налёты и охоты на конвои",
      enemiesTitle: "Добыча, флоты и соперники",
      roles: ["Принц Корсаров", "Пустотный Сновидец", "Барон", "Кормчий Пути", "Командир Крыла", "Духовидец-изгнанник", "Мастер абордажа", "Хранитель Камней Душ", "Дипломат-контрабандист"]
    }
  },
  craftworld: {
    key: "craftworld",
    group: "xenos",
    engine: "warfront",
    label: "Мир-Корабль · Асуряни / Иннари",
    tabLabel: "Мир-Корабль",
    icon: "fa-sun",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/campaign/cm-crest-craftworld.webp",
    accent: "#e6c678",
    desc: "Воинство Асуряни или Поход Иннари: радиальный Совет Провидцев и Храмы Аспектов, Плетение Судьбы, операции, Камни Душ и Угрозы.",
    retinueBadge: "strength",
    superiorDefault: true,
    terms: {
      orgLabel: "Воинство Мира-Корабля",
      leaderTitle: "Аутарх / Видящий",
      superiorTitle: "Совет Провидцев / Эмиссары Иннеада",
      retinueTitle: "Воинство и Совет — Командиры и Храмы Аспектов",
      innerLabel: "Совет Провидцев и Экзархи",
      outerLabel: "Храмы Аспектов, Рейнджеры и Призрачные стражи",
      campaignsTitle: "Нити Плетения и военные кампании",
      unitsTitle: "Храмы Аспектов и соединения воинства",
      opsTitle: "Вмешательства по Плетению",
      enemiesTitle: "Угрозы Пути и Великий Враг",
      logisticsTitle: "Камни Душ, Храмы и Паутина",
      roles: ["Аутарх", "Видящий", "Колдун", "Духовидец", "Экзарх Мстителей", "Экзарх Банши", "Экзарх Скорпионов", "Следопыт-Рейнджер", "Призрачный Лорд"]
    },
    logisticsAxes: [
      { key: "spiritstones", label: "Камни Душ и Круг Бесконечности", icon: "fa-gem" },
      { key: "shrines",      label: "Готовность Храмов Аспектов",      icon: "fa-torii-gate" },
      { key: "wraithbone",   label: "Призрачная Кость и Конструкты",   icon: "fa-wand-sparkles" },
      { key: "webway",       label: "Проходы Паутины",                 icon: "fa-dharmachakra" },
      { key: "fleet",        label: "Флот Мира-Корабля",               icon: "fa-rocket" },
      { key: "skein",        label: "Ясность Плетения Судьбы",         icon: "fa-eye" }
    ]
  },
  haemonculi: {
    key: "haemonculi",
    group: "xenos",
    engine: "inquisition",
    label: "Ковен Гемункулов · Лаборатории",
    tabLabel: "Ковен Гемункулов",
    icon: "fa-dna",
    crestImg: "systems/warhammer-dbc/assets/rogue-trader/ui/rt-haem-coven-crest.webp",
    accent: "#dc2a4d",
    desc: "Конклав Плоти: радиальная свита Мастера-Гемункула, активные эксперименты и параллельные жатвы, скрытность ячеек похищения и досье субъектов.",
    retinueBadge: "stealth",
    superiorDefault: true,
    terms: {
      orgLabel: "Ковен Гемункулов",
      subFieldLabel: "Ковен",
      subFieldOptions: ["Пророков Плоти", "Тёмного Кредо", "Изменённых", "Костяного Сада", "Гекса", "Собственный Ковен"],
      leaderTitle: "Мастер-Гемункул",
      superiorTitle: "Древний Конклава Ковенов",
      retinueTitle: "Свита Лаборатории — акофиты, жнецы и творения",
      innerLabel: "Старшие акофиты и хирурги",
      outerLabel: "Сборщики образцов, Враки и агенты-должники",
      casesTitle: "Главный Эксперимент и параллельные жатвы",
      notesTitle: "Анатомические заметки и образцы",
      stealthTitle: "Скрытность ячеек похищения",
      enemiesTitle: "Досье редких субъектов и должников",
      roles: ["Мастер-Гемункул", "Старший Акофит", "Аквизитор-жнец", "Надзиратель Гротесков", "Алхимик токсинов", "Куратор чанов регенерации", "Тайный агент в улье", "Контрактник-должник"]
    }
  }
});

export const CAMPAIGN_MODE_KEYS = Object.freeze(Object.keys(CAMPAIGN_MODES));

export function getCampaignModeDef(key) {
  return CAMPAIGN_MODES[key] || CAMPAIGN_MODES.rogueTrader;
}

export function defaultCampaignState(mode = "rogueTrader") {
  const def = getCampaignModeDef(mode);
  const logistics = {};
  for (const ax of (def.logisticsAxes || CAMPAIGN_MODES.guard.logisticsAxes)) {
    logistics[ax.key] = { value: 75, trend: 0, note: "" };
  }
  return {
    mode: def.key,
    profile: {
      name: "",
      subtitle: "",
      motto: "",
      crest: "",
      subChoice: def.terms?.subFieldOptions?.[0] || "",
      currentSystemId: "",
      currentPlanet: "",
      currentObjective: "",
      powerRating: 35,
      spoils: 0
    },
    retinue: {
      showSuperior: Boolean(def.superiorDefault),
      viewMode: "radial",
      superior: {
        name: "",
        title: def.terms?.superiorTitle || "",
        role: "Высшее командование",
        zone: "Куратор сектора",
        img: "",
        actorId: "",
        note: ""
      },
      members: []
    },
    warfront: {
      campaigns: [],
      logistics,
      units: [],
      operations: [],
      enemies: []
    },
    inquisition: {
      groupPlanetStealth: 80,
      groupSectorStealth: 90,
      stealthLog: [],
      cases: [],
      notes: []
    }
  };
}

/**
 * Тематический стартовый шаблон для любого из 10 режимов — чтобы ГМ мог в 1 клик
 * развернуть живую структуру свиты, логистики, кампании/дела и досье.
 */
export function buildCampaignPreset(modeKey = "rogueTrader", makeId = () => Math.random().toString(36).slice(2, 10)) {
  const def = getCampaignModeDef(modeKey);
  const base = defaultCampaignState(def.key);
  const mkM = (name, title, role, zone, ring, extra = {}) => ({
    id: makeId(), name, title, role, zone, ring,
    parentId: "", actorId: "", img: "", status: "active",
    strength: extra.strength ?? 10, maxStrength: extra.maxStrength ?? 10,
    loyalty: extra.loyalty ?? 78,
    planetStealth: extra.planetStealth ?? 80,
    sectorStealth: extra.sectorStealth ?? 90,
    coverIdentity: extra.coverIdentity || "",
    note: extra.note || "", gmNote: extra.gmNote || ""
  });

  if (def.key === "rogueTrader") {
    base.retinue.members = [
      mkM("Лорд-Капитан", "Владыка Патента", "Лорд-Капитан", "Стратегия Династии и Патент", "center"),
      mkM("Сенешаль", "Казначей Дома", "Сенешаль", "Торговля, контракты и шпионская сеть", "inner"),
      mkM("Архимилитант", "Мастер Клинка", "Архимилитант", "Абордаж, охрана и личная гвардия", "inner"),
      mkM("Навигатор", "Око Пустоты", "Навигатор", "Варп-маршруты и астрография", "inner"),
      mkM("Магос-Эксплоратор", "Хранитель Духа Машины", "Магос-Эксплоратор", "Двигатели, археотех и ремонт", "inner"),
      mkM("Войдмастер", "Штурман Флагмана", "Войдмастер", "Пилотирование и пустотный бой", "outer"),
      mkM("Астропат-Хормейстер", "Голос Сквозь Варп", "Астропат", "Дальняя связь и предзнаменования", "outer")
    ];
    return base;
  }

  if (def.key === "guard") {
    base.profile.name = "74-я Армейская Группа «Железный Рубеж»";
    base.profile.motto = "Ни шагу назад — Император бдит";
    base.profile.currentObjective = "Удержать линию обороны и прорвать блокаду пром-улья";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Лорд-Командующий Солар";
    base.retinue.superior.title = "Командующий Крестовым Походом";
    base.retinue.members = [
      mkM("Полковник Ванс", "Комполка", "Полковник", "Общее командование участком фронта", "center", { strength: 1, maxStrength: 1 }),
      mkM("Комиссар Дрейк", "Политический офицер", "Комиссар", "Дисциплина, мораль и расследование саботажа", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Майор Кастер", "Начальник штаба", "Начальник штаба", "Планирование операций и связь", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Капитан Орлов", "1-я Штурмовая рота", "Капитан роты", "Передовая линия у моста", "outer", { strength: 82, maxStrength: 100 }),
      mkM("Лейтенант Сора", "Батарея «Василисков»", "Мастер артиллерии", "Контрбатарейный огонь и поддержка", "outer", { strength: 44, maxStrength: 50 }),
      mkM("Интендант Грегг", "Департаменто Муниторум", "Начальник снабжения", "Конвои боеприпасов и прометия", "outer", { strength: 30, maxStrength: 30 })
    ];
    base.warfront.campaigns = [{
      id: makeId(), name: "Оборона Промышленного Дуга-IX", systemId: "", planetName: "Главный мир фронта",
      status: "stalemate", progress: -10,
      summary: "Позиционные бои за ключевой космопорт и топливные хранилища.",
      victoryReasons: ["Артиллерия удерживает переправы под плотным огнём", "Высокая стойкость 1-й роты на бастионе"],
      defeatReasons: ["Перебои с подвозом прометия по северному тракту", "Вражеские диверсанты в тылу"],
      gmNote: ""
    }];
    const hqId = makeId();
    base.warfront.units = [
      { id: hqId, name: "Штаб 74-го Полка", echelon: "regiment", parentId: "", commander: "Полковник Ванс", systemId: "", strength: 120, maxStrength: 120, readiness: 92, status: "ready", note: "Полевой командный бункер" },
      { id: makeId(), name: "1-я Пехотная рота", echelon: "battalion", parentId: hqId, commander: "Капитан Орлов", systemId: "", strength: 82, maxStrength: 100, readiness: 78, status: "engaged", note: "Держит центральный редут" },
      { id: makeId(), name: "Взвод разведки «Стервятники»", echelon: "squad", parentId: hqId, commander: "Сержант Келл", systemId: "", strength: 18, maxStrength: 24, readiness: 70, status: "engaged", note: "Глубокое патрулирование фланга" }
    ];
    base.warfront.operations = [{
      id: makeId(), name: "Операция «Железный Конвой»", campaignId: base.warfront.campaigns[0].id, systemId: "", unitId: "",
      status: "active", objective: "Провести колонну с прометием и снарядами к передовым позициям.",
      outcomeReason: "Маршрут заминирован, требуется разведка флангов.", note: "", gmNote: ""
    }];
    base.warfront.enemies = [{
      id: makeId(), name: "Мятежный Картель «Багровая Шестерня»", faction: "Еретики-ренегаты", threat: 3, systemId: "",
      strength: "~2 полка + лёгкая бронетехника", img: "",
      tactics: "Ночные диверсии, засады на линии снабжения, использование туннелей подулья.",
      weaknesses: "Уязвимы к тяжёлой артиллерии и потере командиров-проповедников.",
      desc: "Бывшие силы планетарной обороны, перешедшие на сторону культа. Хорошо знают местность.", gmNote: ""
    }];
    return base;
  }

  if (def.key === "inquisition") {
    base.profile.name = "Ячейка «Чёрная Печать»";
    base.profile.subChoice = "Ордо Еретикус";
    base.profile.motto = "Невинность ничего не доказывает";
    base.profile.currentPlanet = "Улей-столица";
    base.profile.currentObjective = "Вскрыть сеть покровителей запретного культа в шпилях знати";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Лорд-Инквизитор Кайус";
    base.retinue.superior.title = "Лорд-Инквизитор Конклава";
    base.retinue.superior.zone = "Надзор Конклава и санкция на экстерминатус";
    const mainCaseId = makeId();
    base.retinue.members = [
      mkM("Инквизитор", "Носитель Розетты", "Инквизитор", "Координация расследования и полномочия Ордоса", "center", { planetStealth: 85, sectorStealth: 92, coverIdentity: "Аудитор Администратума" }),
      mkM("Дознаватель", "Правая рука", "Дознаватель", "Полевое руководство, допросы и верификация улик", "inner", { planetStealth: 78, sectorStealth: 88, coverIdentity: "Помощник торгового фактора" }),
      mkM("Арбитр-ветеран", "Силовое прикрытие", "Арбитр", "Тактический захват, охрана и связи с Арбитрес", "inner", { planetStealth: 65, sectorStealth: 82, coverIdentity: "Наёмный охранник гильдии" }),
      mkM("Агент-аналитик", "Криптограф", "Информатор", "Перехват вокс-каналов, архивы и агентура", "outer", { planetStealth: 90, sectorStealth: 94, coverIdentity: "Писарь дата-склепа" }),
      mkM("Санкционированный псайкер", "Ауспекс Варпа", "Псайкер-санкционированный", "Поиск скверны и психическая защита", "outer", { planetStealth: 60, sectorStealth: 80, coverIdentity: "Секретарь-астропат" })
    ];
    base.inquisition.groupPlanetStealth = 76;
    base.inquisition.groupSectorStealth = 88;
    base.inquisition.cases = [
      { id: mainCaseId, title: "Дело №404-Е: Шепчущий Шпиль", isMain: true, status: "active", priority: "critical", systemId: "", planetName: "Улей-столица", leadAgentId: "", summary: "Серия ритуальных исчезновений среди младших домов шпиля и всплеск несанкционированных псайкеров.", clues: "Печать с расколотой звездой; зашифрованный реестр поставок в нижние ярусы.", gmNote: "" },
      { id: makeId(), title: "Параллельная нить: Контрабанда ксенотеха в доках", isMain: false, status: "active", priority: "normal", systemId: "", planetName: "Орбитальная станция", leadAgentId: "", summary: "Частные баржи доставляют неизвестные контейнеры без таможенной декларации.", clues: "Подставная компания «Орбис Транзит».", gmNote: "" }
    ];
    base.inquisition.notes = [
      { id: makeId(), title: "Символ на месте первого исчезновения", tag: "clue", caseId: mainCaseId, systemId: "", author: "Ячейка", body: "Выжжен на стене апартаментов; фоновая сигнатура Варпа держалась ещё 6 часов.", gmOnly: false, at: Date.now() },
      { id: makeId(), title: "Показания сервитора-привратника", tag: "witness", caseId: mainCaseId, systemId: "", author: "Дознаватель", body: "Ночью гости прибыли на грав-барже без герба с кодом допуска третьего яруса.", gmOnly: false, at: Date.now() }
    ];
    return base;
  }

  if (def.key === "warband" || def.key === "corsairs" || def.key === "xenosRaidband") {
    const isC = def.key === "corsairs";
    const isXR = def.key === "xenosRaidband";
    base.profile.name = isXR
      ? "Рейд-Банда «Клыки Затмения»"
      : (isC ? "Котерия «Клинки Затмения»" : "Варбанда «Железные Корсары»");
    base.profile.motto = isXR
      ? "Удар из Паутины — добыча и страх до рассвета"
      : (isC ? "Звёзды принадлежат тем, кто быстрее света" : "Добыча, сталь и свобода Пустоты");
    base.profile.powerRating = 42;
    base.profile.spoils = 12;
    base.retinue.members = isXR ? [
      mkM("Вожак Рейда", "Хозяин налёта", "Вожак Рейда", "Выбор целей, раздел добычи и право первого удара", "center", { loyalty: 100 }),
      mkM("Сибарит-штурмовик", "Правая рука", "Правая рука", "Штурмовые звенья, дисциплина и перехват конвоев", "inner", { loyalty: 68 }),
      mkM("Скурдж-разведчик", "Крылья Паутины", "Скурдж-разведчик", "Поиск лазеек в обороне и скрытых Врат", "inner", { loyalty: 74 }),
      mkM("Ведьма-гладиатор", "Мастер клинка", "Ведьма-гладиатор", "Захват живых пленников и хаос в рядах врага", "outer", { loyalty: 62 }),
      mkM("Мастер трофеев", "Учёт добычи", "Мастер трофеев и пленников", "Баржи, пленники, сделки на чёрном рынке", "outer", { loyalty: 70 })
    ] : isC ? [
      mkM("Принц Корсаров", "Владыка Котерии", "Принц Корсаров", "Курс флотилии, альянсы и раздел добычи", "center", { loyalty: 100 }),
      mkM("Пустотный Сновидец", "Проводник среди звёзд", "Пустотный Сновидец", "Навигация в Варпе и Паутине", "inner", { loyalty: 86 }),
      mkM("Барон Клинка", "Мастер абордажа", "Барон", "Штурмовые крылья и охрана мостика", "inner", { loyalty: 74 }),
      mkM("Капитан эскорта", "Охотник на конвои", "Командир Крыла", "Перехват торговых судов", "outer", { loyalty: 68 })
    ] : [
      mkM("Капитан Варбанды", "Хозяин борта", "Капитан", "Командование бандой, курс и суд", "center", { loyalty: 100 }),
      mkM("Правая рука", "Первый помощник", "Правая рука", "Дисциплина палуб, дележ добычи и контракты", "inner", { loyalty: 82 }),
      mkM("Мастер-канонир", "Бог Бортовых Залпов", "Канонир", "Вооружение корабля и абордажные торпеды", "inner", { loyalty: 75 }),
      mkM("Тёмный Магос", "Еретех-инженер", "Тёмный Механикум", "Плазма-привод, щиты и трофейная техника", "outer", { loyalty: 60 }),
      mkM("Вожак абордажников", "Коготь Палубы", "Вожак абордажников", "Штурмовые команды и грабёж", "outer", { loyalty: 66 })
    ];
    base.warfront.campaigns = [{
      id: makeId(), name: isXR
        ? "Реалспейс-Налёт на Окраинные Колонии"
        : (isC ? "Охота на конвои Внешнего Предела" : "Рейды в Проливе Разбитых Звёзд"),
      systemId: "", planetName: isXR ? "Колония у Врат" : "Торговый маршрут", status: "advancing", progress: 35,
      summary: isXR
        ? "Серия молниеносных вылазок из Паутины за пленниками, ксенотехом и грузами."
        : (isC ? "Быстрые удары из Паутины по имперским баржам снабжения." : "Перехват грузов и сбор дани с пограничных станций."),
      victoryReasons: [isXR ? "Внезапный выход из Врат и мгновенный отход с трофеями" : "Быстрый уход в астероидные поля после залпа"],
      defeatReasons: [isXR ? "Грызня между звеньями за долю добычи и засады соперников" : "Усиление эскортных патрулей Флота"], gmNote: ""
    }];
    base.warfront.enemies = [{
      id: makeId(), name: "Патрульный эскадрон «Стражи Предела»", faction: "Имперский Флот", threat: 3, systemId: "",
      strength: "1 крейсер + 3 фрегата", img: "",
      tactics: "Конвойное прикрытие и скоординированные торпедные залпы.",
      weaknesses: "Растянуты между четырьмя системами, медленно перебрасываются.",
      desc: "Основная угроза налётам банды в секторе.", gmNote: ""
    }];
    return base;
  }

  if (def.key === "astartes") {
    base.profile.name = "3-я Боевая Рота · Ударный Отряд";
    base.profile.motto = "Мужество и Честь — во имя Императора";
    base.profile.currentObjective = "Обезглавить командование врага хирургическим орбитальным ударом";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Магистр Ордена";
    base.retinue.superior.title = "Крепость-Монастырь";
    base.retinue.members = [
      mkM("Капитан Роты", "Мастер Арсенала", "Капитан Роты", "Командование Ротой и стратегический удар", "center", { strength: 1, maxStrength: 1 }),
      mkM("Капеллан", "Хранитель Веры", "Капеллан", "Духовная стойкость и литании битвы", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Апотекарий", "Хранитель Геносемени", "Апотекарий", "Боевая медицина и извлечение прогеноидов", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Библиарий", "Эпистолярий", "Библиарий", "Психическая разведка и защита от Варпа", "inner", { strength: 1, maxStrength: 1 }),
      mkM("I Тактическое отделение", "Сержант Ворен", "Сержант Тактического", "Удержание ключевых плацдармов", "outer", { strength: 10, maxStrength: 10 }),
      mkM("VII Штурмовое отделение", "Сержант Каэл", "Сержант Штурмового", "Прорыв и ликвидация командных узлов", "outer", { strength: 9, maxStrength: 10 }),
      mkM("IX Отделение Опустошителей", "Сержант Торн", "Сержант Опустошителей", "Тяжёлое огневое подавление", "outer", { strength: 10, maxStrength: 10 })
    ];
    base.warfront.campaigns = [{
      id: makeId(), name: "Клятва Момента: Рассечение Завесы", systemId: "", planetName: "Зона высадки",
      status: "advancing", progress: 40,
      summary: "Серия точечных десантных операций дропподами по командным пунктам противника.",
      victoryReasons: ["Внезапность орбитальной высадки", "Превосходство отделений ветеранов в ближнем бою"],
      defeatReasons: ["Растянутые линии эвакуации при потере «Громового Ястреба»"], gmNote: ""
    }];
    base.warfront.enemies = [{
      id: makeId(), name: "Ударная когорта Предателей", faction: "Еретики-Астартес", threat: 5, systemId: "",
      strength: "~40 воинов + демонические машины", img: "",
      tactics: "Агрессивные контратаки и варп-помехи для вокс-связи.",
      weaknesses: "Внутреннее соперничество чемпионов, уязвимы при изоляции от снабжения.",
      desc: "Приоритетная цель для Капитана Роты.", gmNote: ""
    }];
    return base;
  }

  if (def.key === "drukhariKabal") {
    base.profile.name = "Кабал Рассечённого Заката";
    base.profile.motto = "Боль — истинная валюта бессмертных";
    base.profile.currentObjective = "Обеспечить жатву Реального Пространства до закрытия нестабильных Врат";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Верховный Архонт Шпиля";
    base.retinue.superior.title = "Высокий Комморраг";
    base.retinue.members = [
      mkM("Архонт", "Повелитель Шпиля", "Архонт", "Интриги Комморрага и стратегия рейдов", "center", { loyalty: 100 }),
      mkM("Драконт", "Командир налёта", "Драконт", "Тактика рейда и раздел добычи (целится в трон)", "inner", { loyalty: 48 }),
      mkM("Клавекс Инкубов", "Наёмный клинок", "Клавекс Инкубов", "Личная охрана Архонта (верен контракту)", "inner", { loyalty: 92 }),
      mkM("Ламеанка", "Мастер ядов", "Ламеанка-отравитель", "Дипломатия, отравления и разведка дворов", "inner", { loyalty: 64 }),
      mkM("Гемункул-подрядчик", "Страховка регенерации", "Гемункул-подрядчик", "Воскрешение Архонта и модификации", "outer", { loyalty: 55 }),
      mkM("Сибарит-разведчик", "Глаза Паутины", "Сибарит", "Поиск уязвимых колоний и маршрутов Врат", "outer", { loyalty: 70 })
    ];
    base.warfront.campaigns = [{
      id: makeId(), name: "Жатва на Окраинном Агромире", systemId: "", planetName: "Колония-жертва",
      status: "advancing", progress: 55,
      summary: "Стремительный налёт через скрытые Врата Паутины до прибытия орбитального патруля.",
      victoryReasons: ["Ослеплённые сенсоры обороны и ночная паника"],
      defeatReasons: ["Соперничающий Кабал пытается перехватить баржи с пленниками"], gmNote: ""
    }];
    return base;
  }

  if (def.key === "harlequin") {
    base.profile.name = "Труппа Затухающего Смеха";
    base.profile.subChoice = "Завуалированный Путь";
    base.profile.motto = "Последняя шутка всегда за Цегорахом";
    base.profile.currentPlanet = "Сцена Первого Акта";
    base.profile.currentObjective = "Незаметно подменить реликвию до того, как враг прочтёт пророчество";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Великий Арлекин Маски";
    base.retinue.superior.title = "Хранитель Чёрной Библиотеки";
    base.retinue.members = [
      mkM("Провидец Теней", "Режиссёр Иллюзий", "Провидец Теней", "Плетение Пьесы, Завеса Смеха и тайные проходы", "center", { planetStealth: 92, sectorStealth: 96, coverIdentity: "Бродячий рассказчик" }),
      mkM("Мастер Труппы", "Ведущий Клинок", "Мастер Труппы", "Смертоносная хореография и кульминация Акта", "inner", { planetStealth: 84, sectorStealth: 92, coverIdentity: "Аристократ в маске" }),
      mkM("Шут Смерти", "Голос Финала", "Шут Смерти", "Дальнее прикрытие и зрелищное устранение", "inner", { planetStealth: 80, sectorStealth: 90, coverIdentity: "Молчаливый страж" }),
      mkM("Мим Сумерек", "Разведчик Сцены", "Мим Сумерек", "Проникновение, слухи и подмена улик", "outer", { planetStealth: 94, sectorStealth: 95, coverIdentity: "Слуга театра" })
    ];
    base.inquisition.groupPlanetStealth = 88;
    base.inquisition.groupSectorStealth = 95;
    base.inquisition.cases = [{
      id: makeId(), title: "Акт I: Танец Разбитого Зеркала", isMain: true, status: "active", priority: "critical",
      systemId: "", planetName: "Сцена Первого Акта", leadAgentId: "",
      summary: "Свести лбами две враждующие фракции, не выдав присутствия Аэльдари.",
      clues: "Точка входа через забытые Врата под собором.", gmNote: ""
    }];
    return base;
  }

  if (def.key === "craftworld") {
    base.profile.name = "Воинство Алой Звезды";
    base.profile.motto = "Узри Нить — и отсеки гибель прежде, чем она свершится";
    base.profile.currentObjective = "Защитить Девичий Мир и вернуть утраченные Камни Душ";
    base.retinue.showSuperior = true;
    base.retinue.superior.name = "Совет Провидцев";
    base.retinue.superior.title = "Купол Хрустальных Пророков";
    base.retinue.members = [
      mkM("Аутарх", "Мастер Многопутья", "Аутарх", "Стратегия воинства и координация Храмов", "center", { strength: 1, maxStrength: 1 }),
      mkM("Видящий", "Ткач Плетения", "Видящий", "Предвидение развилок будущего и руны судьбы", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Духовидец", "Пастырь Мёртвых", "Духовидец", "Пробуждение Призрачных Стражей и спасение Камней Душ", "inner", { strength: 1, maxStrength: 1 }),
      mkM("Экзарх Мстителей", "Храм Лазурного Клинка", "Экзарх Мстителей", "Боевой костяк десанта", "outer", { strength: 10, maxStrength: 10 }),
      mkM("Следопыты", "Путь Изгнанника", "Следопыт-Рейнджер", "Дальняя разведка систем сектора", "outer", { strength: 6, maxStrength: 6 })
    ];
    base.warfront.campaigns = [{
      id: makeId(), name: "Нить Судьбы: Щит Девичьего Мира", systemId: "", planetName: "Девичий Мир",
      status: "defending", progress: 20,
      summary: "Сдерживание колониальной экспедиции и защита древних Врат Паутины.",
      victoryReasons: ["Точное предвидение точки высадки Видящим"],
      defeatReasons: ["Каждая потерянная душа невосполнима"], gmNote: ""
    }];
    return base;
  }

  // haemonculi
  base.profile.name = "Ковен Багрового Резца";
  base.profile.subChoice = "Пророков Плоти";
  base.profile.motto = "Плоть — лишь черновик шедевра";
  base.profile.currentPlanet = "Подулей-инкубатор";
  base.profile.currentObjective = "Завершить сбор редких генетических образцов без привлечения Инквизиции";
  base.retinue.showSuperior = true;
  base.retinue.superior.name = "Древний Конклава";
  base.retinue.superior.title = "Подземные Своды Комморрага";
  base.retinue.members = [
    mkM("Мастер-Гемункул", "Скульптор Плоти", "Мастер-Гемункул", "Главный эксперимент, чаны и сделки с Архонтами", "center", { planetStealth: 84, sectorStealth: 90, coverIdentity: "Незримый покровитель клиник" }),
    mkM("Старший Акофит", "Главный хирург", "Старший Акофит", "Полевое извлечение образцов и контроль Враков", "inner", { planetStealth: 72, sectorStealth: 86, coverIdentity: "Хирург-аугментатор подулья" }),
    mkM("Аквизитор-жнец", "Охотник за донорами", "Аквизитор-жнец", "Тайные похищения и логистика через Врата", "outer", { planetStealth: 76, sectorStealth: 85, coverIdentity: "Торговец хим-стимами" })
  ];
  base.inquisition.groupPlanetStealth = 78;
  base.inquisition.groupSectorStealth = 88;
  base.inquisition.cases = [{
    id: makeId(), title: "Проект «Химера-VII»: Редкий генотип", isMain: true, status: "active", priority: "high",
    systemId: "", planetName: "Подулей-инкубатор", leadAgentId: "",
    summary: "Сбор стабильных мутагенных образцов из нижних ярусов улья под видом карантинной службы.",
    clues: "Три подпольные клиники готовы к скрытой эвакуации.", gmNote: ""
  }];
  return base;
}
