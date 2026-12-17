// module/apps/settings/schema-items-client.mjs
// Реестр личных (client) настроек Warhammer DBC: облик, звук и интерфейс.

export const CLIENT_SETTING_ITEMS = Object.freeze([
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
    keywords: "тема империум хаос скверна нострамо повелители ночи аэльдари эльдары мир-корабль друкхари комморра гемункулы ковен плоти арлекины цегорах маска театр паутина harlequin ксенос стиль оформление"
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
    label: "Палитра Когитатора и подсветка текста",
    desc: "Оттенок люминофора когитатора, контрастность и расширенная цветовая палитра (розовый, фиолетовый, синий, голубой, фуксия, индиго, бирюзовый, оранжевый, красный, тёмно-зелёный).",
    keywords: "экран люминофор когитатор палитра янтарный логис высокий контраст монитор подсветка текста цвет розовый неон фиолетовый синий кобальт голубой фуксия пурпурный индиго бирюзовый оранжевый темно-зеленый красный"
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
    key: "clientWeatherFx",
    section: "interface",
    subgroup: "perf",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Погодные эффекты частиц на карте",
    desc: "Отрисовывает встроенные частицы погоды (дождь, туман, дым, снег, ветер, пепел) на канвасе этого компьютера.",
    keywords: "погода частицы дождь туман дым снег ветер карта канвас эффекты фпс fps"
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
    key: "actionWheelMultiToken",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Колесо действий: массовые команды для выделенных токенов",
    desc: "Кнопки «В бой», «Скрыть/Показать» и «Цель» в секторе «Ещё» срабатывают сразу на все выделенные на карте токены.",
    keywords: "колесо действий выделенные токены массово бой скрыть цель"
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
  {
    key: "clientShowFearHud",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Показывать шкалу Уровня Страха на этом экране",
    desc: "Личный выключатель визуальной панели Уровня Страха / Ужаса сцены поверх карты (если она включена ГМом).",
    keywords: "страх ужас шкала виджет hud ночь повелители ночи скрыть"
  },
  {
    key: "sceneDockStyle",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "segmented",
    valueType: "string",
    default: "full",
    label: "Вид панели сцены (Нексус Сцен)",
    desc: "Выбор между полным скульптурным корпусом и компактной реликвийной плашкой. Панель можно свободно перетаскивать по экрану (двойной клик по ручке возвращает в угол).",
    options: [
      { value: "full", label: "Полный корпус" },
      { value: "compact", label: "Компактный" }
    ],
    keywords: "сцена нексус панель док ауспекс компактный полный двигать перетаскивать вид"
  },
  {
    key: "langAutoDecodeAnim",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Переводчик чата: волновая анимация (Outer Wilds)",
    desc: "Плавное перетекание рун в переведённый текст и световая волна по спирали при получении или раскрытии сообщения.",
    keywords: "языки переводчик анимация волна спираль руны чат outer wilds"
  },
  {
    key: "langAudioFx",
    section: "audio",
    subgroup: "mixer",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: true,
    label: "Переводчик чата: звуковой перезвон расшифровки",
    desc: "Тихий процедурный ксено-сигнал при расшифровке рунических сообщений в чате (зависит от общей громкости).",
    keywords: "языки звук переводчик перезвон руны чат outer wilds"
  },
  {
    key: "sidebarShowAllTabs",
    section: "interface",
    subgroup: "controls",
    scope: "client",
    kind: "toggle",
    valueType: "boolean",
    default: false,
    label: "Показать скрытые вкладки сайдбара",
    desc: "Временно раскрывает Сцены, Предметы, Журнал, Таблицы, Карты, Макросы и Плейлисты на вашем экране (также переключается кнопкой-глазом на панели вкладок).",
    keywords: "сайдбар вкладки показать скрыть сцены предметы журнал таблицы карты макросы плейлисты"
  }
]);
