// module/apps/settings/schema.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Декларативная схема всех пользовательских и мировых настроек Warhammer DBC.
//  Чистый Node-безопасный модуль: используется окном настроек и юнит-тестами.
// ═══════════════════════════════════════════════════════════════════════════

export const SETTINGS_NS = "warhammer-dbc";

/** Разделы левой навигационной рейки. */
export const SETTINGS_SECTIONS = Object.freeze([
  {
    id: "appearance",
    group: "personal",
    label: "Облик и тема",
    icon: "fa-solid fa-palette",
    title: "Облик и тема",
    subtitle: "Личное оформление интерфейса на этом компьютере — меняется мгновенно без перезагрузки."
  },
  {
    id: "audio",
    group: "personal",
    label: "Звук и пульт",
    icon: "fa-solid fa-sliders",
    title: "Звуковой пульт",
    subtitle: "Отдельные шины громкости когитатора, тактильные щелчки и проверка сигналов в один клик."
  },
  {
    id: "interface",
    group: "personal",
    label: "Интерфейс и FPS",
    icon: "fa-solid fa-gauge-high",
    title: "Интерфейс и плавность",
    subtitle: "Колесо действий токена, авто-фокус камеры и баланс между визуальными эффектами и 60 FPS."
  },
  {
    id: "combat",
    group: "world",
    label: "Бой и тактика",
    icon: "fa-solid fa-crosshairs",
    title: "Бой и тактическая автоматика",
    subtitle: "Мировые правила расчёта инициативы, урона, критов, реакций и действий на карточках чата."
  },
  {
    id: "rules",
    group: "world",
    label: "Правила и Жаба",
    icon: "fa-solid fa-book-skull",
    title: "Механики и опциональные правила",
    subtitle: "Встроенные модули системы, элитные архетипы и опциональные правила «Жабьей Книги Псайкеров»."
  },
  {
    id: "world",
    group: "world",
    label: "Сцена и архив",
    icon: "fa-solid fa-books",
    title: "Сцена, токены и библиотеки",
    subtitle: "Вид космических токенов, маркеры карты, диагностика и управление встроенными компендиумами."
  }
]);

/** Быстрые пресеты для связанных групп настроек. */
export const SETTINGS_PRESETS = Object.freeze({
  interface: [
    {
      id: "perf-full",
      label: "Максимум эффектов",
      hint: "Все анимации и плавные переходы",
      values: { animMode: "full", cogMotionMode: "full" }
    },
    {
      id: "perf-balanced",
      label: "Сбалансированно",
      hint: "Анимации только в активном окне (рекомендуется)",
      values: { animMode: "focus", cogMotionMode: "full" }
    },
    {
      id: "perf-fps",
      label: "Максимум FPS",
      hint: "Без анимаций и свечений для слабых ПК",
      values: { animMode: "off", cogMotionMode: "off" }
    }
  ],
  combat: [
    {
      id: "combat-full",
      label: "Полная автоматика",
      hint: "Инициатива, урон, криты, ходы, реакции и кнопки чата",
      values: {
        autoInitiative: true,
        autoCombatResolve: true,
        autoMarkDefeated: true,
        critAutoApply: true,
        turnEffects: true,
        autoAbsorbAblative: true,
        enableUndoDamage: true,
        enableTypedReactions: true,
        enableTurnAutomation: true,
        enableChatActions: true
      }
    },
    {
      id: "combat-manual",
      label: "Ручной стол",
      hint: "Отключить авто-урон, авто-криты и тики ходов; оставить откат и реакции",
      values: {
        autoInitiative: false,
        autoCombatResolve: false,
        autoMarkDefeated: false,
        critAutoApply: false,
        turnEffects: false,
        autoAbsorbAblative: true,
        enableUndoDamage: true,
        enableTypedReactions: true,
        enableTurnAutomation: false,
        enableChatActions: true
      }
    }
  ],
  toad: [
    {
      id: "toad-core",
      label: "Чистый корбук",
      hint: "Выключить все правила Жабьей Книги",
      values: {
        toadPhenTables: false,
        toadPrCost: "core",
        toadFailPhen: 0,
        toadBprPhen: false,
        toadSplitEpr: false
      }
    },
    {
      id: "toad-standard",
      label: "Базовая «Жабья Книга»",
      hint: "Таблицы эPR и цена Psy Rating с порогами 750/1000/1500",
      values: {
        toadPhenTables: true,
        toadPrCost: "threshold",
        toadFailPhen: 0,
        toadBprPhen: false,
        toadSplitEpr: false
      }
    },
    {
      id: "toad-hardcore",
      label: "Полная + Арченвальд",
      hint: "Все таблицы, провал (k=3), +2×бPR и деление эPR",
      values: {
        toadPhenTables: true,
        toadPrCost: "threshold",
        toadFailPhen: 3,
        toadBprPhen: true,
        toadSplitEpr: true
      }
    }
  ],
  houserules: [
    {
      id: "hr-core",
      label: "Без хоумрулов (RAW)",
      hint: "Отключить все опциональные хоумрулы кампании",
      values: {
        hrAstartesExtraReaction: false,
        hrAstartesUnnaturalAg: false,
        hrAstartesInitBonus: false,
        hrAstartesWoundsBonus: false,
        hrDivinations: false,
        hrHomeworlds: false,
        hrHelmetlessPowerArmour: false,
        hrPowerArmourHistories: false,
        hrDaemonShells: false,
        hrExpandedDiseases: false
      }
    },
    {
      id: "hr-astartes",
      label: "Усиленные Астартес",
      hint: "Включить все 4 бонуса Астартес (+1 Реакция, +2 Un Ag, +4 Иниц., +5 Ран)",
      values: {
        hrAstartesExtraReaction: true,
        hrAstartesUnnaturalAg: true,
        hrAstartesInitBonus: true,
        hrAstartesWoundsBonus: true
      }
    },
    {
      id: "hr-all",
      label: "Все хоумрулы",
      hint: "Астартес + Родные миры + Предсказания d100 + Снятый шлем + Особенности силовой брони + Демонические Оболочки + Расширенные Болезни",
      values: {
        hrAstartesExtraReaction: true,
        hrAstartesUnnaturalAg: true,
        hrAstartesInitBonus: true,
        hrAstartesWoundsBonus: true,
        hrDivinations: true,
        hrHomeworlds: true,
        hrHelmetlessPowerArmour: true,
        hrPowerArmourHistories: true,
        hrDaemonShells: true,
        hrExpandedDiseases: true
      }
    }
  ]
});

/**
 * Полный реестр всех 35 управляемых ключей настроек системы.
 * Поле `uiSfx` синхронизируется автоматически с `cogAudioMaster` через hooks/themes.mjs.
 */
export const SETTING_ITEMS = Object.freeze([
  // ── Облик и тема (client) ────────────────────────────────────────────────
  {
    key: "uiTheme",
    section: "appearance",
    subgroup: "theme",
    scope: "client",
    kind: "theme-cards",
    valueType: "string",
    default: "imperium",
    label: "Тема интерфейса",
    desc: "Общий стиль окон, шапок и экрана паузы на этом компьютере.",
    keywords: "тема империум хаос скверна нострамо повелители ночи стиль оформление"
  },
  {
    key: "uiAccent",
    section: "appearance",
    subgroup: "theme",
    scope: "client",
    kind: "accent-pills",
    valueType: "string",
    default: "khorne",
    label: "Акцент Скверны",
    desc: "Цвет углей и рун в теме «Хаос · Скверна». Выбор автоматически включает Скверну.",
    keywords: "бог хаоса кхорн нургл тзинч слаанеш неделимый акцент цвет"
  },
  {
    key: "uiScreenMode",
    section: "appearance",
    subgroup: "screen",
    scope: "client",
    kind: "screen-cards",
    valueType: "string",
    default: "phosphor",
    label: "Режим экрана когитатора",
    desc: "Оттенок люминофора и контрастность панелей терминала.",
    keywords: "экран люминофор янтарный логис высокий контраст монитор"
  },
  {
    key: "uiTextSize",
    section: "appearance",
    subgroup: "screen",
    scope: "client",
    kind: "segmented",
    valueType: "string",
    default: "1",
    label: "Размер текста в окнах",
    desc: "Прибавка к кеглю листов персонажей и системных окон (чат и HUD не меняются).",
    options: [
      { value: "0", label: "Обычный" },
      { value: "1", label: "Крупнее" },
      { value: "2", label: "Крупно" }
    ],
    keywords: "шрифт размер текст кегль читаемость крупнее"
  },

  // ── Звук и пульт (client) ────────────────────────────────────────────────
  {
    key: "cogAudioEnabled",
    section: "audio",
    subgroup: "switches",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Звуковой движок когитатора",
    desc: "Включает релейные щелчки каналов, сигналы карты сектора, кузницы, чата и тревог.",
    keywords: "звук аудио когитатор реле выключить mute"
  },
  {
    key: "uiClicks",
    section: "audio",
    subgroup: "switches",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Тактильные щелчки интерфейса",
    desc: "Короткие клики кнопок, вкладок и открытия окон в характере выбранной темы.",
    keywords: "клики щелчки кнопки вкладки звук нажатий"
  },
  {
    key: "cogAudioMaster",
    section: "audio",
    subgroup: "mixer",
    scope: "client",
    kind: "slider",
    valueType: "number",
    min: 0,
    max: 100,
    step: 5,
    unit: "%",
    default: 50,
    testCue: "step-confirm",
    label: "Общая громкость",
    desc: "Единый мастер-уровень всех звуков системы, тем, паузы и когитатора.",
    keywords: "громкость мастер звук тише громче uiSfx"
  },
  {
    key: "cogAudioVolUi",
    section: "audio",
    subgroup: "mixer",
    scope: "client",
    kind: "slider",
    valueType: "number",
    min: 0,
    max: 100,
    step: 5,
    unit: "%",
    default: 100,
    testCue: "channel-switch",
    label: "Интерфейс и каналы",
    desc: "Переключение вкладок, шаги Мастера создания и тумблеры окон.",
    keywords: "громкость вкладки каналы интерфейс шина"
  },
  {
    key: "cogAudioVolMapCraft",
    section: "audio",
    subgroup: "mixer",
    scope: "client",
    kind: "slider",
    valueType: "number",
    min: 0,
    max: 100,
    step: 5,
    unit: "%",
    default: 100,
    testCue: "craft-complete",
    label: "Карта сектора и крафт",
    desc: "Пинги звёздной карты, переключение сцен в Нексусе и операции мастерской.",
    keywords: "громкость карта сектор нексус крафт кузница"
  },
  {
    key: "cogAudioVolAlertChat",
    section: "audio",
    subgroup: "mixer",
    scope: "client",
    kind: "slider",
    valueType: "number",
    min: 0,
    max: 100,
    step: 5,
    unit: "%",
    default: 100,
    testCue: "roll-dispatch",
    label: "Чат, броски и тревоги",
    desc: "Новые карточки бросков, феномены Варпа и предупреждения о критическом состоянии.",
    keywords: "громкость чат бросок тревога опасность варп"
  },

  // ── Интерфейс и FPS (client) ─────────────────────────────────────────────
  {
    key: "animMode",
    section: "interface",
    subgroup: "perf",
    scope: "client",
    kind: "segmented",
    valueType: "string",
    default: "focus",
    label: "Фоновые анимации и свечения",
    desc: "В экономном режиме зацикленные эффекты работают только в активном окне.",
    options: [
      { value: "full", label: "Полностью" },
      { value: "focus", label: "Экономно" },
      { value: "off", label: "Выключить" }
    ],
    keywords: "анимация фпс fps производительность лаги свечение экономно"
  },
  {
    key: "cogMotionMode",
    section: "interface",
    subgroup: "perf",
    scope: "client",
    kind: "segmented",
    valueType: "string",
    default: "full",
    label: "Переходы вкладок и чата",
    desc: "Плавность смены вкладок, карточек и панелей (учитывает prefers-reduced-motion).",
    options: [
      { value: "full", label: "Полные" },
      { value: "subtle", label: "Мягкие" },
      { value: "off", label: "Мгновенно" }
    ],
    keywords: "переходы анимация плавность reduced motion вкладки"
  },
  {
    key: "actionWheel",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Колесо действий на ПКМ по токену",
    desc: "Открывает радиальное меню действий для персонажа, корабля или техники. Меню Foundry — через Shift+ПКМ.",
    keywords: "колесо действий токен пкм меню hud радиальное"
  },
  {
    key: "autoSelectTurnToken",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Авто-фокус камеры в начале хода",
    desc: "Плавно наводит камеру на токен активного участника боя и выделяет его (для ГМа или владельца).",
    keywords: "камера фокус ход токен трекер боя выделение"
  },

  // ── Бой и тактика (world) ────────────────────────────────────────────────
  {
    key: "autoInitiative",
    section: "combat",
    subgroup: "combat-core",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Автоброс Инициативы",
    desc: "Добавленные в бой участники сразу бросают Инициативу со всеми талантами; NPC без игроков — скрытно для ГМа.",
    keywords: "инициатива автоброс бой трекер npc"
  },
  {
    key: "autoCombatResolve",
    section: "combat",
    subgroup: "combat-core",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Авто-применение урона после защиты",
    desc: "После Уклонения, Парирования или Виража с карточки атаки неотбитые попадания применяются автоматически.",
    keywords: "урон защита уклонение парирование атака авто"
  },
  {
    key: "autoMarkDefeated",
    section: "combat",
    subgroup: "combat-core",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Авто-отметка павших врагов",
    desc: "Рядовые NPC на 0 Ран, сломленные Орды и убитые критом сразу помечаются побеждёнными в трекере боя.",
    keywords: "павшие мёртв трекер npc орда побеждён"
  },
  {
    key: "critAutoApply",
    section: "combat",
    subgroup: "combat-core",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Автоматические последствия критов",
    desc: "Усталость, Оглушение, Ослепление, падение, Кровотечение и горение из таблицы критов применяются сразу (стр. 44–48).",
    keywords: "крит критический урон кровотечение оглушение горение"
  },
  {
    key: "turnEffects",
    section: "combat",
    subgroup: "combat-core",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Состояния в начале и конце хода",
    desc: "Кровотечение, Горение, таймеры Оглушения/Ослепления и выход из Подавления рассчитываются при смене хода.",
    keywords: "ход состояния кровотечение горение подавление раунд"
  },
  {
    key: "autoAbsorbAblative",
    section: "combat",
    subgroup: "combat-auto",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Поглощение слоями Аблативных Ран",
    desc: "Входящий урон сперва снимает временные слои Аблативных Ран (Вирус Жизни, щиты, психосилы).",
    keywords: "аблативные раны поглощение щит вирус жизни"
  },
  {
    key: "enableUndoDamage",
    section: "combat",
    subgroup: "combat-auto",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Кнопка «Откатить урон» в чате",
    desc: "Хранит до 10 снапшотов Ран, критов и статусов для мгновенного отката ошибочного урона.",
    keywords: "откат undo урон чат снапшот отмена"
  },
  {
    key: "enableTypedReactions",
    section: "combat",
    subgroup: "combat-auto",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Раздельные Реакции (Step Aside / Wall of Steel)",
    desc: "Раздельный учёт пула Реакций (Уклонение, Парирование и общие) прямо на карточках защиты.",
    keywords: "реакции step aside wall of steel уклонение парирование"
  },
  {
    key: "enableTurnAutomation",
    section: "combat",
    subgroup: "combat-auto",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Регенерация, Stuff of Nightmares и Undying",
    desc: "Автоматические тики Регенерации, снятие ядов и отсчёт Undying на смене хода у активного ГМа.",
    keywords: "регенерация undying stuff of nightmares ход автоматика"
  },
  {
    key: "enableChatActions",
    section: "combat",
    subgroup: "combat-auto",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Интерактивные кнопки карточек чата",
    desc: "Контратака, талант-перебросы и Deny the Witch на карточках атак, парирований и психосил.",
    keywords: "чат кнопки контратака переброс deny the witch"
  },

  // ── Правила и Жаба (world) ───────────────────────────────────────────────
  {
    key: "enableActiveEffects",
    section: "rules",
    subgroup: "core-modules",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "ActiveEffect и состояние Ярости (Frenzy)",
    desc: "Учитывает ActiveEffect (характеристики, броня, инициатива, скорость) и Frenzy/Battle Rage в расчётах листа.",
    keywords: "activeeffect эффекты ярость frenzy battle rage расчёт"
  },
  {
    key: "enableTalentPack",
    section: "rules",
    subgroup: "core-modules",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Расширенный пакет талантов (+43 механики)",
    desc: "Подключает расширенные боевые, защитные и элитные расчёты TALENT_MECH и честный 1d5.",
    keywords: "таланты механики пакет 1d5 расчёты"
  },
  {
    key: "enableCustomElites",
    section: "rules",
    subgroup: "core-modules",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Элитный архетип «Загонщик» (3000 XP)",
    desc: "Включает кастомного Арбитра-кинолога «Загонщик» и авто-выдачу снаряжения элитных архетипов.",
    keywords: "элитка загонщик архетип арбитр кибер-мастиф"
  },
  {
    key: "enableHotbarMacros",
    section: "rules",
    subgroup: "core-modules",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    requiresReload: true,
    label: "Хотбар-макросы и кнопки панели сцены",
    desc: "Перетаскивание оружия, навыков и психосил в хотбар, а также кнопки Хаба Элиток и Менеджера Миньонов.",
    keywords: "хотбар макросы панель сцены миньоны хаб элиток"
  },
  {
    key: "loyalVirtueXpMode",
    section: "rules",
    subgroup: "core-modules",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Книга Трона: цена продвижений по Добродетелям",
    desc: "Опциональное правило Книги Трона (гл. I, стр. 6, Приложение стр. 213): считать цену продвижений лоялистов по Добродетели (Доблесть↔Чистота и Стойкость↔Прозрение враждебны) вместо Склонностей.",
    keywords: "книга трона лоялист добродетель доблесть чистота стойкость прозрение опыт xp продвижения"
  },
  {
    key: "toadPhenTables",
    section: "rules",
    subgroup: "toad",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Феномены и Прорывы по эPR",
    desc: "Три ступени силы (эPR 1–7, 8–14, 15+) и Аномалия места; 0 и ниже — «Мастерство».",
    keywords: "жаба феномен прорыв эpr аномалия псайкер варп"
  },
  {
    key: "toadPrCost",
    section: "rules",
    subgroup: "toad",
    scope: "world",
    kind: "segmented",
    valueType: "string",
    default: "core",
    label: "Цена таланта Psy Rating",
    desc: "Корбук — по склонностям 3-го уровня; в Жабьей Книге — 200 × PR или с потолками 750 / 1000 / 1500 XP.",
    options: [
      { value: "core", label: "Корбук" },
      { value: "linear", label: "200 × PR" },
      { value: "threshold", label: "Пороги 750/1000/1500" }
    ],
    keywords: "жаба psy rating цена опыт xp псайкер pr"
  },
  {
    key: "toadFailPhen",
    section: "rules",
    subgroup: "toad",
    scope: "world",
    kind: "segmented",
    valueType: "number",
    default: 0,
    label: "Феномен при провале психотеста",
    desc: "Опц. правило 1: доп. бросок d100 при провале — Феномен на 100 − k×эPR и выше (Безопасный режим и Аэльдари без изменений).",
    options: [
      { value: 0, label: "Выкл" },
      { value: 2, label: "k = 2" },
      { value: 3, label: "k = 3" },
      { value: 5, label: "k = 5" }
    ],
    keywords: "жаба провал психотест феномен k эpr"
  },
  {
    key: "toadBprPhen",
    section: "rules",
    subgroup: "toad",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "+2×бPR к броскам Феноменов",
    desc: "Опц. правило 2 (Арченвальд): базовый PR псайкера утяжеляет каждый бросок по таблице Феноменов.",
    keywords: "жаба арченвальд бpr феномен псайкер"
  },
  {
    key: "toadSplitEpr",
    section: "rules",
    subgroup: "toad",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Деление эPR между тестом и эффектом",
    desc: "Опц. правило 3 (Арченвальд): псайкер распределяет эPR между бонусом теста (+10 за ед.) и силой эффекта.",
    keywords: "жаба арченвальд деление эpr тест эффект"
  },

  // ── Хоумрулы кампании (world, section: rules) ───────────────────────────
  {
    key: "hrAstartesExtraReaction",
    section: "rules",
    subgroup: "houserules-astartes",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Астартес: +1 Реакция в раунд",
    desc: "Космодесантники (вкл. Примарис, Серых Рыцарей, VIII Легион) получают +1 дополнительную базовую Реакцию в раунд.",
    keywords: "хоумрул астартес космодесант реакция защита"
  },
  {
    key: "hrAstartesUnnaturalAg",
    section: "rules",
    subgroup: "houserules-astartes",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Астартес: +2 Unnatural Ловкости",
    desc: "Даёт Астартес +2 к Сверхъестественной Ловкости (+2 к A.b, +1 степень успеха на тестах Ag, +2 к движению и инициативе).",
    keywords: "хоумрул астартес ловкость сверхъестественная unnatural agility скорость"
  },
  {
    key: "hrAstartesInitBonus",
    section: "rules",
    subgroup: "houserules-astartes",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Астартес: +4 к Инициативе",
    desc: "Даёт Астартес постоянный бонус +4 к броскам Инициативы (отображается в разборе броска).",
    keywords: "хоумрул астартес инициатива бой порядок хода"
  },
  {
    key: "hrAstartesWoundsBonus",
    section: "rules",
    subgroup: "houserules-astartes",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Астартес: +5 к максимуму Ран",
    desc: "Увеличивает максимум Ран всех Астартес на +5 динамически (без порчи базового значения при переключении).",
    keywords: "хоумрул астартес раны здоровье живучесть"
  },
  {
    key: "hrDivinations",
    section: "rules",
    subgroup: "houserules-extra",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Предсказания при создании (d100)",
    desc: "Добавляет таблицу из 25 Предсказаний d100 («Адептус Тяпляпус») на шаг Стремлений в мастере создания и в биографию листа.",
    keywords: "хоумрул предсказания пророчества divination создание персонажа стремления таро"
  },
  {
    key: "hrHomeworlds",
    section: "rules",
    subgroup: "houserules-extra",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Родные миры при создании (26 миров)",
    desc: "Включает опциональный этап «Родные миры» («Адептус Тяпляпус» / Derbius): 26 типов миров (Дикий, Пустота, Мир-улей, Мир-кузня, Демонический, Схола Прогениум, Адская кузня и др.) с модификаторами характеристик, выбором даров и автоматизацией механик.",
    keywords: "хоумрул родные миры происхождение homeworld дикий пустота улей кузня демонический схола адептус тяпляпус дербиус"
  },
  {
    key: "hrHelmetlessPowerArmour",
    section: "rules",
    subgroup: "houserules-extra",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Силовая броня без шлема («Снятый шлем»)",
    desc: "Добавляет тумблер «Шлем снят» на силовую броню: 0 AP головы, отключение авточувств/модов шлема/герметичности, +5 на тесты на основе Fel и +1 Риск (при базовом 2+).",
    keywords: "хоумрул броня силовая шлем снят авточувства риск товарищество"
  },
  {
    key: "hrPowerArmourHistories",
    section: "rules",
    subgroup: "houserules-extra",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Особенности силовой брони Астартес",
    desc: "Включает 3 таблицы особенностей доспеха («История и особенности», «Шрамы войны», «Легенда», 1d5 + сдвиг на ½ Inf.b ▲) с авто-бонусами и переключателями статусов.",
    keywords: "хоумрул броня силовая астартес история шрамы войны легенда особенности"
  },
  {
    key: "hrDaemonShells",
    section: "rules",
    subgroup: "houserules-content",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Демонические Оболочки (27 машин и 74 орудия)",
    desc: "Открывает дополнительную библиотеку «Демонические Оболочки»: 27 демонических оболочек Хаоса (вкл. 4 посвящённых варианта Дробителя Душ), 74 профиля орудий и оснащение (Медные Руны Кхорна, Спонсонные Болтеры).",
    keywords: "хоумрул демонические оболочки техника хаос квестор поработитель дробитель душ кхорн нургл тзинч слаанеш"
  },
  {
    key: "hrExpandedDiseases",
    section: "rules",
    subgroup: "houserules-content",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Расширенные Болезни (35 болезней + 6 штаммов «Цветения»)",
    desc: "Открывает дополнительную библиотеку «Расширенные Болезни»: 35 новых болезней (2 обычные, 6 искусственных, 24 варп-болезни и 3 из семейства Поксов) плюс 6 штаммов «Цветения».",
    keywords: "хоумрул болезни чума нургл друкхари поксы геллерпокс цветение штаммы инфекции"
  },

  // ── Сцена и архив (world) ────────────────────────────────────────────────
  {
    key: "shipTokenArt",
    section: "world",
    subgroup: "scene",
    scope: "world",
    kind: "segmented",
    valueType: "string",
    default: "model",
    label: "Вид токенов кораблей",
    desc: "Применяется ко всем кораблям сразу: художественная модель сверху или тактический значок фракции.",
    options: [
      { value: "model", label: "Модель сверху" },
      { value: "symbol", label: "Тактический значок" }
    ],
    keywords: "корабль токен модель значок космос флот"
  },
  {
    key: "hideNoteFrame",
    section: "world",
    subgroup: "scene",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Заметки сцены без серой рамки",
    desc: "Убирает стандартную серую подложку вокруг журнальных пинов на звёздных и тактических картах.",
    keywords: "заметки пины карта рамка журнал сцена"
  },
  {
    key: "debugLogging",
    section: "world",
    subgroup: "scene",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Отладочные логи в консоль",
    desc: "Подробный вывод сидера компендиумов и диагностики системы в DevTools (F12).",
    keywords: "отладка debug логи консоль диагностика сидер"
  },
  {
    key: "autoSyncOnUpgrade",
    section: "world",
    subgroup: "scene",
    scope: "world",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Автообновление персонажей при апдейте системы",
    desc: "При смене версии Warhammer DBC автоматически обновлять компендиумы и подтягивать изменения элиток, предметов, талантов и психосил на готовых персонажей (сохраняя надетое, патроны, качество, опыт и свои предметы).",
    keywords: "автообновление миграция синхронизация персонажи актёры элитки предметы апдейт версия"
  }
]);

export const SETTING_MAP = Object.freeze(
  Object.fromEntries(SETTING_ITEMS.map(item => [item.key, item]))
);

/** Подписи 15 встроенных сидеров компендиумов. */
export const SEEDER_LABELS = Object.freeze({
  chemistry: "Химия",
  gear: "Снаряжение",
  tools: "Инструменты",
  traits: "Черты",
  "traits+mutations": "Черты рас, мутации и Дары",
  diseases: "Болезни",
  "armour-systems": "Системы силовой брони",
  "armor-mods+weapon-mods": "Модификации брони и оружия",
  talents: "Таланты",
  implants: "Импланты",
  arsenal: "Арсенал, психосилы, техночудеса, корабли",
  vehicles: "Техника",
  bestiary: "Бестиарий",
  nightlords: "Повелители Ночи (Liber Noctis)",
  "navigator-powers": "Силы Навигатора"
});

/** Нормализовать значение настройки с учётом её типа. */
export function coerceSettingValue(item, raw) {
  if (!item) return raw;
  if (item.valueType === "boolean") {
    if (typeof raw === "boolean") return raw;
    return raw === "true" || raw === 1 || raw === "1";
  }
  if (item.valueType === "number") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : item.default;
  }
  return raw == null ? String(item.default ?? "") : String(raw);
}

/** Сравнить текущее значение настройки со значением по умолчанию. */
export function isSettingModified(item, value) {
  return coerceSettingValue(item, value) !== coerceSettingValue(item, item.default);
}

/** Фильтровать настройки по поисковой строке и/или признаку «только изменённые». */
export function filterSettings(values, { query = "", onlyModified = false, isGM = true } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  return SETTING_ITEMS.filter(item => {
    if (onlyModified && !isSettingModified(item, values[item.key])) return false;
    if (!tokens.length) return true;
    const haystack = `${item.label} ${item.desc} ${item.keywords || ""} ${item.key}`.toLowerCase();
    return tokens.every(tok => haystack.includes(tok));
  }).map(item => ({
    ...item,
    locked: item.scope === "world" && !isGM
  }));
}

/** Посчитать число изменённых настроек по разделам и в целом. */
export function computeSettingsStats(values) {
  const bySection = Object.fromEntries(SETTINGS_SECTIONS.map(s => [s.id, { total: 0, modified: 0 }]));
  let totalModified = 0;
  let clientModified = 0;
  let worldModified = 0;
  for (const item of SETTING_ITEMS) {
    const mod = isSettingModified(item, values[item.key]);
    bySection[item.section].total++;
    if (mod) {
      bySection[item.section].modified++;
      totalModified++;
      if (item.scope === "client") clientModified++;
      else worldModified++;
    }
  }
  return { bySection, totalModified, clientModified, worldModified };
}

/** Проверить, совпадают ли текущие значения с конкретным пресетом. */
export function isPresetActive(preset, values) {
  if (!preset?.values) return false;
  return Object.entries(preset.values).every(([key, target]) => {
    const item = SETTING_MAP[key];
    return item ? coerceSettingValue(item, values[key]) === coerceSettingValue(item, target) : false;
  });
}
