// module/apps/gm-console/command-palette.mjs
// Командная палитра (Ctrl+K) на нативном <dialog closedby="any"> в эталонном одноколоночном стиле Пульта 2.0:
// Строгое разделение ГМ / Игрок (Zero-Leak), чипы-фильтры категорий, фаззи-поиск RU/EN + раскладка, 23 слэш-команды 40k.

import { veilShift } from "../../helpers/veil-state.mjs";
import { LIGHT, sceneState, applyNightToScenes } from "../../nightlords/core.mjs";
import {
  SYS, esc, safeImg, normName, flipKeyboardLayout, setting, signedMod, refuse
} from "./util.mjs";
import {
  getPartyActors, getSkillsList, resolveSkillKey, resolveStatusId,
  applyDamage, applyHealing, toggleCondition, grantAward,
  getPlayerPaletteEntries, BUILTIN_TABLES_40K, rollBuiltin40kTable,
  transferPartyToScene
} from "./adapter.mjs";

const DIALOG_ID = "wh-gmc-palette";

const SLASH_HINTS = [
  { cmd: "/завеса +2",           desc: "Сдвинуть Завесу Варпа текущей сцены (+N / −N)" },
  { cmd: "/ужас +1",             desc: "Изменить Уровень Ужаса (Liber Noctis)" },
  { cmd: "/свет тьма",           desc: "Сменить освещение (яркий / свет / полутьма / тьма)" },
  { cmd: "/погода дождь",        desc: "Сменить погоду и частицы (дождь / туман / гроза / ясно / укрытие / штрафы)" },
  { cmd: "/взлом",               desc: "Открыть Пульт Взломов ГМа (или /взлом имя_игрока)" },
  { cmd: "/проверка бдит -20",   desc: "Живой запрос проверки 1d100 всему отряду в чат" },
  { cmd: "/страх 2",             desc: "Отправить запрос теста Страха (рейтинг 1–4)" },
  { cmd: "/раны -5",             desc: "Изменить Раны / Магнитуду выделенных токенов" },
  { cmd: "/статус оглушен",      desc: "Повесить/снять статус WH_STATUSES выделенным" },
  { cmd: "/порча +3",            desc: "Начислить Порчу (/безумие, /усталость) выделенным" },
  { cmd: "/опыт +200",           desc: "Выдать Опыт (/фп +1 — Фактор Прибыли) отряду" },
  { cmd: "/таблица крит",        desc: "Бросить 40k-таблицу (крит/шок/феномен/варп/таро/видения/имя)" },
  { cmd: "/таймер 60 Тревога",   desc: "Запустить синхронный таймер обратного отсчёта" },
  { cmd: "/часы +1",             desc: "Продвинуть Часы прогресса" },
  { cmd: "/звук тревога",        desc: "Проиграть 40k SFX всем игрокам" },
  { cmd: "/волна Засада",        desc: "Выпустить сохранённую волну подкреплений на сцену и в бой" },
  { cmd: "/погоня",              desc: "Открыть трекер Погони и Скрытности / Тревоги 40k" },
  { cmd: "/тайник",              desc: "Собрать случайный тайник из 23 паков в Стол Лута" },
  { cmd: "/торговля",            desc: "Открыть Биржу и Обмен (/рынок — редактор площадок ГМа)" },
  { cmd: "/кодекс",              desc: "Открыть Кодекс Ночи (/банда — сгенерировать банду VIII)" },
  { cmd: "/вбой",                desc: "Добавить выделенные токены в бой без броска инициативы" },
  { cmd: "/межсезонье",          desc: "Открыть Межсезонье и Варп-перелёт отряда" },
  { cmd: "/пауза",               desc: "Поставить / снять Паузу игры (/бой — след. ход)" },
  { cmd: "/нпс Культист",        desc: "Создать импровизированного NPC 40k (/лут — Стол Лута)" },
  { cmd: "/хроника",             desc: "Открыть Хронику сессии (Recap) и сборку сводки в Журнал" },
  { cmd: "/мастер",              desc: "Открыть 3-шаговый Мастер настройки мира" },
  { cmd: "/язык eldar Текст",    desc: "Отправить руническое сообщение в чат (/eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau)" },
  { cmd: "/импорт",              desc: "Открыть импортёр текстовых статблоков DoomBC → Актор" },
  { cmd: "/откат",               desc: "Откатить последнее боевое действие / урон / трату Судьбы на выделенном токене" }
];

function scoreMatch(entry, q, qFlip) {
  if (!q) return entry.priority ?? 50;
  const hay = normName(`${entry.title} ${entry.sub || ""} ${entry.keywords || ""} ${entry.group || ""}`);
  const titleN = normName(entry.title);
  if (titleN === q || (qFlip && titleN === qFlip)) return 1000;
  if (titleN.startsWith(q) || (qFlip && titleN.startsWith(qFlip))) return 500 + (entry.priority ?? 0);
  if (titleN.includes(q) || (qFlip && titleN.includes(qFlip))) return 300 + (entry.priority ?? 0);
  if (hay.includes(q) || (qFlip && hay.includes(qFlip))) return 150 + (entry.priority ?? 0);
  // Проверка по словам
  const words = q.split(" ").filter(Boolean);
  if (words.length > 1 && words.every(w => hay.includes(w))) return 120 + (entry.priority ?? 0);
  return 0;
}

function activePlayerActor() {
  const g = globalThis.game;
  const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
  if (ctrl) return ctrl;
  if (g?.user?.character) return g.user.character;
  return (g?.actors?.contents ?? []).find(a => a.type === "character" && a.isOwner) ?? null;
}

function buildGmTools() {
  const api = globalThis.game?.warhammerDBC || {};
  return [
    { id: "gm:screen",     group: "Пульт ГМа", icon: "fa-solid fa-crown",           title: "Пульт Ведущего (Ширма ГМа)", sub: "Shift+G · отряд, 5 режимов, справочник, таблицы", priority: 100, run: () => api.openGmScreen?.() },
    { id: "gm:hub",        group: "Пульт ГМа", icon: "fa-solid fa-chess-rook",      title: "Хаб кампании", sub: "Сцены-биты, запуск эпизода, авто-лог, CRM, фронты", priority: 95, run: () => api.openCampaignHub?.() },
    { id: "gm:improv",     group: "1 клик",    icon: "fa-solid fa-bolt",            title: "Импровизированный NPC 40k", sub: "Боец / миньон / ветеран / астартес за 5 секунд", priority: 92, run: () => api.openImprovNpc?.() },
    { id: "gm:check",      group: "1 клик",    icon: "fa-solid fa-bullhorn",        title: "Запрос проверки (живая карточка)", sub: "1d100 проверка с античитом и счётчиком отряда", priority: 92, run: () => api.openCheckPrompt?.() },
    { id: "gm:loot",       group: "1 клик",    icon: "fa-solid fa-box-open",        title: "Стол Лута (трофеи в чат)", sub: "Сбор снаряжения с побеждённых с защитой от дюпа", priority: 90, run: () => api.openTableLoot?.() },
    { id: "gm:clocks",     group: "Стол",      icon: "fa-solid fa-clock",           title: "Часы прогресса и Таймер", sub: "SVG-часы на канвасе и синхронный обратный отсчёт", priority: 88, run: () => api.openClocksTimers?.() },
    { id: "gm:sound",      group: "Стол",      icon: "fa-solid fa-music",           title: "Звуковой пульт и Авто-музыка боя", sub: "12 процедурных 40k SFX + пользовательские плейлисты", priority: 88, run: () => api.openSoundboard?.() },
    { id: "gm:handouts",   group: "Стол",      icon: "fa-solid fa-envelope-open-text", title: "Раздатки и Прожектор арта", sub: "4 стиля раздаток, серверные секреты и показ арта", priority: 88, run: () => api.openHandouts?.() },
    { id: "gm:volley",     group: "Бой",       icon: "fa-solid fa-users-rays",      title: "Залп / Превосходство числом 40k", sub: "Групповая атака выделенных врагов (+10/+20)", priority: 86, run: () => import("./combat-enhancements.mjs").then(m => m.openOutnumberingVolleyDialog()) },
    { id: "gm:batch",      group: "Бой",       icon: "fa-solid fa-users-gear",      title: "Массовая правка токенов", sub: "Урон (Blast), исцеление, статусы по выделению", priority: 86, run: () => import("./combat-enhancements.mjs").then(m => m.openBatchTokensDialog()) },
    { id: "gm:addNoRoll",  group: "Бой",       icon: "fa-solid fa-user-plus",       title: "В бой без броска инициативы", sub: "Добавить выделенные токены в Трекер боя с ручной инициативой", priority: 84, run: () => import("../../combat/initiative.mjs").then(m => m.addSelectedTokensToCombat({ rollInitiative: false })) },
    { id: "gm:encounter",  group: "Бой",       icon: "fa-solid fa-skull-crossbones", title: "Конструктор Столкновений и Волн", sub: "Баланс угрозы отряда, масштабирование, сохранённые волны", priority: 89, run: () => api.openEncounterDirector?.() },
    { id: "gm:encBuilder", group: "Бой",       icon: "fa-solid fa-swords",          title: "Конструктор Столкновений (Бестиарий / Орды)", sub: "Живой баланс против отряда, Орды, пресеты и высадка в строй", priority: 90, run: () => api.openEncounterBuilder?.() },
    { id: "gm:chase",      group: "Бой",       icon: "fa-solid fa-person-running",  title: "Погоня и Скрытность / Тревога 40k", sub: "4 режима погони, осложнения, шкала Тревоги с автоволной", priority: 88, run: () => api.openChaseStealth?.() },
    { id: "gm:hack",       group: "Бой",       icon: "fa-solid fa-key",             title: "Конструктор Взломов ГМа", sub: "18 мини-игр, цепочки, персональная выдача и живой пульт", priority: 86, run: () => api.openHackHub?.() },
    { id: "gm:bestiary",   group: "Бой",       icon: "fa-solid fa-skull",           title: "Кузница Бестиария", sub: "Каталог 265+ противников", priority: 85, run: () => api.openBestiary?.() },
    { id: "gm:importStat", group: "Бой",       icon: "fa-solid fa-file-import",     title: "Импорт статблока из текста книги DoomBC", sub: "Вставить текст NPC / Демона / Орды → готовый Актор с оружием и навыками", priority: 86, run: () => api.openStatblockImporter?.() },
    { id: "gm:undoLast",   group: "Бой",       icon: "fa-solid fa-rotate-left",     title: "↩ Откатить последнее боевое действие", sub: "Откат последнего урона, состояния или траты Судьбы/Бесчестия/Боли", priority: 87, run: () => api.undoLastCombatAction?.() },
    { id: "gm:squadGen",   group: "Бой",       icon: "fa-solid fa-people-group",    title: "Генератор отряда (Бестиарий)", sub: "Быстрая генерация вражеских отрядов", priority: 82, run: () => api.openBestiary?.({ tab: "generator" }) },
    { id: "gm:shipForge",  group: "Пустота",   icon: "fa-solid fa-shuttle-space",   title: "Корабельная Верфь (Ship Forge)", sub: "Создание пустотных кораблей", priority: 78, run: () => api.openBestiary?.({ tab: "ships" }) },
    { id: "gm:downtime",   group: "Пустота",   icon: "fa-solid fa-hourglass-half",  title: "Межсезонье и Варп-Перелёт (Хаб отряда)", sub: "Смены отряда, крафт, медикея, ремонт корабля, события варпа", priority: 86, run: () => api.openDowntimeHub?.() },
    { id: "gm:homebrew",   group: "Подготовка", icon: "fa-solid fa-wand-magic",      title: "Студия Хоумрулов (Реестр и JSON)", sub: "Архетипы, элиты, таланты, черты, предметы + перенос JSON", priority: 84, run: () => api.openHomebrewStudio?.() },
    { id: "gm:quickRef",   group: "Справка",   icon: "fa-solid fa-book-open",       title: "Шпаргалка правил 40k и Калькулятор", sub: "Действия, модификаторы, укрытия, Судьба/Боль, Варп + 1-клик бросок", priority: 85, run: () => api.openQuickReference?.() },
    { id: "gm:pdf",        group: "Справка",   icon: "fa-solid fa-file-pdf",        title: "Печать / PDF-лист DoomBC (персонаж / корабль / техника / демон)", sub: "A4-лист книги DoomBC для выделенного актёра", priority: 79, run: () => { const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]; return ["character", "ship", "vehicle", "daemon", "demonPrince"].includes(a?.type) ? api.exportCharacterPdf?.(a) : refuse("Выделите персонажа, корабль, технику или демона."); } },
    { id: "gm:night",      group: "Пустота",   icon: "fa-solid fa-moon",            title: "Панель Ужаса и Света (Ночь)", sub: "Liber Noctis — виджет Ужаса сцены", priority: 78, run: () => import("../../nightlords/widget.mjs").then(m => m.toggleNightWidget?.()) },
    { id: "gm:nightGuide", group: "Пустота",   icon: "fa-solid fa-book-skull",      title: "Кодекс Ночи (Liber Noctis DarkCore v3)", sub: "Справочник Повелителей Ночи, видения, трофеи, пути", priority: 77, run: () => import("../../nightlords/guide.mjs").then(m => m.openNightGuide?.()) },
    { id: "gm:warband",    group: "Пустота",   icon: "fa-solid fa-crow",            title: "Генератор банды Повелителей Ночи", sub: "Случайная банда VIII Легиона, корабль и причуда в чат", priority: 74, run: () => import("../../nightlords/guide.mjs").then(m => m.rollWarband?.()) },
    { id: "gm:generators", group: "Подготовка", icon: "fa-solid fa-wand-magic-sparkles", title: "Генераторы ГМ 40k «Под Ключ»", sub: "Кузница Тайников (23 пака), Скейлер врагов, Конструктор Миссии", priority: 88, run: () => api.openGmGenerators?.() },
    { id: "gm:recap",      group: "Подготовка", icon: "fa-solid fa-book-bookmark", title: "Хроника сессии (Recap)", sub: "Авто-лог событий сессии, заметки Мастера и сводка в Журнал", priority: 87, run: () => api.openSessionRecap?.() },
    { id: "gm:worldWiz",   group: "Подготовка", icon: "fa-solid fa-wand-sparkles", title: "Мастер настройки мира", sub: "3 шага: режим кампании, тема, карта сектора и стартовый отряд", priority: 84, run: () => api.openWorldSetupWizard?.() },
    { id: "gm:settings",   group: "Подготовка", icon: "fa-solid fa-sliders",        title: "Настройки Warhammer DBC (7 тем и хоумрулы)", sub: "Облик, звук, бой, правила, архив", priority: 82, run: () => api.openSettings?.() },
    { id: "gm:syncWorld",  group: "Подготовка", icon: "fa-solid fa-arrows-rotate",  title: "Синхронизация актёров мира", sub: "Обновить актёров из актуальных библиотек", priority: 72, run: () => api.syncWorldActors?.({ reason: "manual" }) },
    { id: "gm:cyberHack",  group: "Улей",      icon: "fa-solid fa-microchip",       title: "Кибервзлом Ноосферы", sub: "Консоль ноосферы для выделенного актёра", priority: 74, run: () => { const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]; return a ? import("../cyber-hack-console.mjs").then(m => m.openCyberHackConsole?.(a)) : refuse("Выделите актёра."); } },
    { id: "gm:battleHq",   group: "Бой",       icon: "fa-solid fa-shield-halved",   title: "Штаб Битв (Масштабные сражения)", sub: "Формирования и столкновения армий", priority: 80, run: () => api.openBattleHQ?.() },
    { id: "gm:command",    group: "Бой",       icon: "fa-solid fa-bullhorn",        title: "Командный Пульт отрядов", sub: "Приказы и модификаторы командования", priority: 80, run: () => api.openCommandConsole?.() },
    { id: "gm:sector",     group: "Пустота",   icon: "fa-solid fa-circle-nodes",    title: "Картограф Сектора", sub: "Карта сектора и варп-маршруты", priority: 82, run: () => api.toggleSectorDrawer?.(true) },
    { id: "gm:protector",  group: "Пустота",   icon: "fa-solid fa-globe",           title: "Протекторат (Договоры, Дипломатия, Кризисы)", sub: "Рукописные хартии, кризисы, миры и цикл Протектората", priority: 80, run: () => api.openSystemsOverview?.() },
    { id: "gm:env",        group: "Пустота",   icon: "fa-solid fa-cloud-bolt",      title: "Окружающая Среда и Погода (FX / Укрытия)", sub: "Погодные частицы, регионы-укрытия, авто-штрафы, температура, радиация", priority: 84, run: () => api.openEnvironment?.() },
    { id: "gm:shelter",    group: "Сцены",     icon: "fa-solid fa-house-chimney-crack", title: "Создать регион-укрытие от погоды", sub: "Вырезает дождь/туман и снимает авто-штрафы внутри помещения", priority: 80, run: () => import("../../weather/boot.mjs").then(m => m.createOrAttachShelterRegion?.(globalThis.canvas?.scene)) },
    { id: "gm:wxPen",      group: "Сцены",     icon: "fa-solid fa-scale-unbalanced", title: "Авто-штрафы от погоды (вкл/выкл сцены)", sub: "Переключить авто-модификаторы дождя, тумана, ветра и ночи", priority: 78, run: async () => { const sc = globalThis.canvas?.scene; if (!sc) return refuse("Нет активной сцены."); const [{ readEnvForScene }, { isWeatherPenaltiesEnabled }, wb] = await Promise.all([import("../../constants/scene-nexus.mjs"), import("../../constants/weather-fx.mjs"), import("../../weather/boot.mjs")]); const cur = readEnvForScene(sc); const next = !isWeatherPenaltiesEnabled(cur, wb.isWorldWeatherPenaltiesEnabled()); await wb.patchSceneWeatherEnv(sc, { penaltiesEnabled: next }); globalThis.ui?.notifications?.info?.(`Авто-штрафы погоды на сцене: ${next ? "ВКЛ" : "ВЫКЛ"}.`); } },
    { id: "gm:veil",       group: "Пустота",   icon: "fa-solid fa-hand-sparkles",   title: "Завеса Варпа и Мистика", sub: "Истончение Завесы, феномены и ритуалы", priority: 82, run: () => api.openVeilMystic?.() },
    { id: "gm:tarot",      group: "Пустота",   icon: "fa-solid fa-wand-sparkles",   title: "Таро Императора и «Глас Таро»", sub: "Расклады, толкователь карт и заметки ГМа", priority: 78, run: () => api.openTarotReader?.() },
    { id: "gm:nexus",      group: "Сцены",     icon: "fa-solid fa-diagram-project", title: "Нексус Сцен", sub: "Группы сцен, доступы и телепортация отряда", priority: 84, run: () => api.openSceneNexus?.() },
    { id: "gm:trade",      group: "Улей",      icon: "fa-solid fa-scale-balanced",  title: "Биржа и Обмен (Торговля)", sub: "Бартер, торг, реквизиция, контрабанда и площадки мира", priority: 85, run: () => api.openTradeExchange?.() },
    { id: "gm:marketEd",   group: "Улей",      icon: "fa-solid fa-store",           title: "Редактор торговых площадок (ГМ)", sub: "Создать локальный рынок, настроить спрос, запреты и маржу", priority: 81, run: () => import("../trade-market-editor.mjs").then(m => m.openMarketEditorDialog?.()) },
    { id: "gm:relations",  group: "Улей",      icon: "fa-solid fa-share-nodes",     title: "Паутина Связей (Досье, Личные и Фракции)", sub: "Официальные и личные связи, фракции, выделение рамкой", priority: 82, run: () => api.openRelationsGraph?.() },
    { id: "gm:faction",    group: "Улей",      icon: "fa-solid fa-flag",            title: "Создать Фракцию (Паутина Связей)", sub: "Добавить дом, орден или картель на граф и в Протекторат", priority: 76, run: () => import("../relations/dialogs.mjs").then(m => m.openFactionDialog?.()) },
    { id: "gm:cog",        group: "Улей",      icon: "fa-solid fa-terminal",        title: "Менеджер Когитаторов", sub: "Терминалы и трансляция игрокам", priority: 78, run: () => api.openCogitatorManager?.() },
    { id: "gm:craft",      group: "Улей",      icon: "fa-solid fa-flask",           title: "Мастерская Крафта и Биолаборатория", sub: "Проекты, исследования и создание снаряжения", priority: 76, run: () => api.openCraftWorkshop?.() },
    { id: "gm:surgeon",    group: "Улей",      icon: "fa-solid fa-kit-medical",     title: "Хирургеон / Аугметика", sub: "Операции и имплантация", priority: 74, run: () => api.openSurgeon?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]) },
    { id: "gm:rig",        group: "Подготовка", icon: "fa-solid fa-robot",          title: "Менеджер Ригов", sub: "Настройка ригов и экзоскелетов", priority: 70, run: () => api.openRigManager?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]) },
    { id: "gm:changelog",  group: "Справка",   icon: "fa-solid fa-scroll",          title: "История изменений Warhammer DBC", sub: "Журнал всех релизов и новых механик", priority: 70, run: () => import("../changelog.mjs").then(m => m.openChangelog?.()) },
    { id: "gm:enrichers",  group: "Справка",   icon: "fa-solid fa-code",            title: "Справочник 14 inline-тегов", sub: "[[/check]], [[/damage]], [[/veil]], [[/terror]], [[/hack]], [[/trade]]…", priority: 72, run: () => import("./enrichers.mjs").then(m => m.openEnrichersGuideDialog()) }
  ];
}

function buildPlayerTools(actor) {
  const api = globalThis.game?.warhammerDBC || {};
  const list = [];
  if (actor) {
    list.push({ id: "pl:sheet", group: "Мой персонаж", icon: "fa-solid fa-user-shield", title: `Лист: ${actor.name}`, sub: "Открыть лист персонажа", priority: 105, run: () => actor.sheet?.render?.({ force: true }) });
    if (["character", "ship", "vehicle", "daemon", "demonPrince"].includes(actor.type)) list.push({ id: "pl:pdf", group: "Мой персонаж", icon: "fa-solid fa-file-pdf", title: "Печать / PDF-лист DoomBC", sub: "Экспорт A4-листа в стиле книги DoomBC", priority: 84, run: () => api.exportCharacterPdf?.(actor) });
  }
  list.push(
    { id: "pl:quickRef",  group: "Окна", icon: "fa-solid fa-book-open",      title: "Шпаргалка правил 40k", sub: "Действия, модификаторы, укрытия и калькулятор броска", priority: 82, run: () => api.openQuickReference?.() },
    { id: "pl:downtime",  group: "Окна", icon: "fa-solid fa-hourglass-half", title: "Межсессионка и Варп-перелёт", sub: "Выбор занятия отряда между сессиями и в перелёте", priority: 79, run: () => api.openDowntimeHub?.() },
    { id: "pl:homebrew",  group: "Окна", icon: "fa-solid fa-wand-magic",     title: "Хоумрулы кампании", sub: "Просмотр пользовательских правил и предметов мира", priority: 71, run: () => api.openHomebrewStudio?.() },
    { id: "pl:trade",     group: "Окна", icon: "fa-solid fa-scale-balanced", title: "Биржа и Обмен", sub: "Бартер, реквизиция и торговые площадки", priority: 76, run: () => api.openTradeExchange?.() },
    { id: "pl:relations", group: "Окна", icon: "fa-solid fa-share-nodes",    title: "Паутина Связей", sub: "Знакомые НПС, личные связи и фракции", priority: 75, run: () => api.openRelationsGraph?.() },
    { id: "pl:sector",    group: "Окна", icon: "fa-solid fa-circle-nodes",   title: "Карта Сектора", sub: "Известные системы и маршруты", priority: 72, run: () => api.toggleSectorDrawer?.(true) },
    { id: "pl:veil",      group: "Окна", icon: "fa-solid fa-hand-sparkles",  title: "Завеса и Таро", sub: "Состояние Завесы и Таро Императора", priority: 70, run: () => api.openVeilMystic?.() },
    { id: "pl:cog",       group: "Окна", icon: "fa-solid fa-terminal",       title: "Когитаторы", sub: "Открытые терминалы", priority: 68, run: () => api.openCogitatorManager?.() },
    { id: "pl:changelog", group: "Окна", icon: "fa-solid fa-scroll",         title: "История изменений", sub: "Что нового в текущей версии системы", priority: 60, run: () => import("../changelog.mjs").then(m => m.openChangelog?.()) }
  );
  if (actor?.system?.craftAvailable) {
    list.push({ id: "pl:craft", group: "Окна", icon: "fa-solid fa-flask", title: "Крафт и Исследования", sub: "Личная мастерская", priority: 74, run: () => api.openCraftWorkshop?.() });
  }
  return list;
}

/** Разбор GM-слэш команд (строго только ГМ!). */
export function matchSlashCommands(raw) {
  if (!globalThis.game?.user?.isGM) return [];
  const txt = String(raw || "").trim();
  if (!txt.startsWith("/")) return [];
  const parts = txt.slice(1).trim().split(/\s+/).filter(Boolean);
  const head = normName(parts[0] || "");
  const rest = parts.slice(1).join(" ").trim();
  const out = [];

  if (!head) {
    return SLASH_HINTS.map((h, i) => ({
      id: `slash:hint:${i}`, group: "Слэш-команды", icon: "fa-solid fa-terminal",
      title: h.cmd, sub: h.desc, fillInput: `${h.cmd.split(" ")[0]} `, priority: 200 - i
    }));
  }

  // /завеса +2 / -1
  if ("завеса".startsWith(head) || "veil".startsWith(head)) {
    const n = Number(rest.replace(",", ".")) || 1;
    out.push({
      id: "slash:veil", group: "40k Сцена", icon: "fa-solid fa-hand-sparkles",
      title: `/завеса ${signedMod(n)}`, sub: "Сдвинуть Завесу Варпа текущей сцены", priority: 300,
      run: () => veilShift(n, "Командная палитра")
    });
  }

  // /ужас +1 / 5
  if ("ужас".startsWith(head) || "terror".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const cur = sc ? (Number(sceneState(sc)?.terror) || 0) : 0;
    const isRel = /^[+-]/.test(rest);
    const num = Number(rest) || 1;
    const next = Math.max(0, Math.min(10, isRel ? cur + num : num));
    out.push({
      id: "slash:terror", group: "40k Сцена", icon: "fa-solid fa-skull",
      title: `/ужас ${next}/10`, sub: `Установить Уровень Ужаса (сейчас ${cur}/10)`, priority: 300,
      run: () => sc ? applyNightToScenes([sc.id], { terror: next, reason: "Командная палитра" }) : refuse("Нет активной сцены.")
    });
  }

  // /свет тьма|полутьма|свет|яркий
  if ("свет".startsWith(head) || "light".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const map = [["bright", "Яркий свет"], ["normal", "Свет"], ["dim", "Полутьма"], ["dark", "Тьма"]];
    const q = normName(rest);
    for (const [k, lbl] of map) {
      if (!q || normName(lbl).includes(q) || k.includes(q)) {
        out.push({
          id: `slash:light:${k}`, group: "40k Сцена", icon: "fa-solid fa-moon",
          title: `/свет ${lbl}`, sub: "Сменить освещение сцены и синхронизировать темноту", priority: 290,
          run: () => sc ? applyNightToScenes([sc.id], { light: k, syncDarkness: true, reason: "Командная палитра" }) : refuse("Нет активной сцены.")
        });
      }
    }
  }

  // /погода [дождь|гроза|туман|снег|дым|ветер|пепел|ясно|выкл|укрытие|штрафы]
  if ("погода".startsWith(head) || "weather".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const q = normName(rest);
    const wxEntries = [
      ["clear", "Ясно", "Отключить осадки и частицы"],
      ["rain",  "Дождь", "Включить дождь и частицы дождя"],
      ["storm", "Гроза", "Ливень, порывы и вспышки молний"],
      ["snow",  "Снег / метель", "Метель и снежинки на карте"],
      ["fog",   "Туман", "Стелющийся туман под токенами"],
      ["toxic", "Дым / смог", "Плотный дым / токсичный смог"],
      ["wind",  "Шквальный ветер", "Порывы ветра на карте"],
      ["ash",   "Пепельная буря", "Пепел и тлеющие угли"],
      ["acid",  "Кислотный дождь", "Кислотные осадки"]
    ];
    if (q && ("укрытие".startsWith(q) || "shelter".startsWith(q))) {
      out.push({
        id: "slash:wx:shelter", group: "40k Сцена", icon: "fa-solid fa-house-chimney-crack",
        title: "/погода укрытие — создать регион-укрытие",
        sub: "Вырезает погодные частицы и снимает штрафы внутри области", priority: 295,
        run: () => import("../../weather/boot.mjs").then(m => m.createOrAttachShelterRegion(sc))
      });
    } else if (q && ("штрафы".startsWith(q) || "penalties".startsWith(q))) {
      out.push({
        id: "slash:wx:pen", group: "40k Сцена", icon: "fa-solid fa-scale-unbalanced",
        title: "/погода штрафы — переключить авто-штрафы сцены",
        sub: "Вкл/выкл автоматические штрафы дождя, тумана, ветра и ночи", priority: 295,
        run: async () => {
          if (!sc) return refuse("Нет активной сцены.");
          const [{ readEnvForScene }, { isWeatherPenaltiesEnabled }, wb] = await Promise.all([
            import("../../constants/scene-nexus.mjs"),
            import("../../constants/weather-fx.mjs"),
            import("../../weather/boot.mjs")
          ]);
          const next = !isWeatherPenaltiesEnabled(readEnvForScene(sc), wb.isWorldWeatherPenaltiesEnabled());
          await wb.patchSceneWeatherEnv(sc, { penaltiesEnabled: next });
          globalThis.ui?.notifications?.info?.(`Авто-штрафы погоды на сцене: ${next ? "ВКЛ" : "ВЫКЛ"}.`);
        }
      });
    } else if (q && ("выкл".startsWith(q) || "off".startsWith(q))) {
      out.push({
        id: "slash:wx:off", group: "40k Сцена", icon: "fa-solid fa-ban",
        title: "/погода выкл — скрыть частицы погоды",
        sub: "Отключить визуальные частицы погоды на текущей сцене", priority: 295,
        run: () => sc ? import("../../weather/boot.mjs").then(m => m.patchSceneWeatherEnv(sc, { fx: { enabled: false } })) : refuse("Нет активной сцены.")
      });
    } else if (rest.includes("+") && rest.trim().length > 1) {
      // Комбинация условий: /погода +туман (добавить к текущей) или /погода дождь + ветер
      const addOnly = rest.trim().startsWith("+");
      const rawTokens = rest.split("+").map(s => normName(s)).filter(Boolean);
      const matched = [];
      for (const tok of rawTokens) {
        const hit = wxEntries.find(([k, lbl]) => k === tok || normName(lbl).includes(tok) || k.includes(tok));
        if (hit && !matched.some(m => m[0] === hit[0])) matched.push(hit);
      }
      if (matched.length) {
        const keys = matched.map(m => m[0]);
        const labels = matched.map(m => m[1]).join(" + ");
        out.push({
          id: `slash:wx:combo:${keys.join("_")}`, group: "40k Сцена", icon: "fa-solid fa-cloud-bolt",
          title: addOnly ? `/погода + ${labels}` : `/погода ${labels}`,
          sub: addOnly ? "Добавить погодное условие к текущей обстановке" : "Включить несколько погодных условий одновременно",
          priority: 296,
          run: async () => {
            if (!sc) return refuse("Нет активной сцены.");
            const [{ readEnvForScene }, { normalizeWeathers }, wb] = await Promise.all([
              import("../../constants/scene-nexus.mjs"),
              import("../../constants/environment.mjs"),
              import("../../weather/boot.mjs")
            ]);
            const baseKeys = addOnly ? (readEnvForScene(sc)?.weathers || [readEnvForScene(sc)?.weather || "clear"]) : [];
            const weathers = normalizeWeathers([...baseKeys, ...keys], keys[0]);
            return wb.patchSceneWeatherEnv(sc, { weathers, weather: weathers[0], weatherText: "", fx: { enabled: true } });
          }
        });
      }
    } else {
      for (const [k, lbl, sub] of wxEntries) {
        if (!q || normName(lbl).includes(q) || k.includes(q)) {
          out.push({
            id: `slash:wx:${k}`, group: "40k Сцена", icon: "fa-solid fa-cloud-bolt",
            title: `/погода ${lbl}`, sub, priority: 290,
            run: () => sc ? import("../../weather/boot.mjs").then(m => m.patchSceneWeatherEnv(sc, { weather: k, weathers: [k], weatherText: "", fx: { enabled: true } })) : refuse("Нет активной сцены.")
          });
        }
      }
    }
  }

  if ("импорт".startsWith(head) || "import".startsWith(head) || "статблок".startsWith(head)) {
    out.push({ id: "slash:import", group: "40k Инструмент", icon: "fa-solid fa-file-import", title: "/импорт — Импортёр статблоков DoomBC", sub: "Разобрать текст из книги правил и создать готового Актёра", priority: 296, run: () => globalThis.game?.warhammerDBC?.openStatblockImporter?.() });
  }
  if ("откат".startsWith(head) || "undo".startsWith(head)) {
    out.push({ id: "slash:undo", group: "40k Бой", icon: "fa-solid fa-rotate-left", title: "/откат — Откатить последнее боевое действие", sub: "Вернуть Раны, состояния и трату Судьбы/Бесчестия/Боли выделенному токену", priority: 296, run: () => globalThis.game?.warhammerDBC?.undoLastCombatAction?.() });
  }
  if ("взлом".startsWith(head) || "hack".startsWith(head)) {
    const players = [...(globalThis.game?.users ?? [])].filter(u => !u.isGM);
    const q = normName(rest);
    const hit = q ? players.find(u => normName(u.name).includes(q) || normName(u.character?.name || "").includes(q)) : null;
    out.push({
      id: "slash:hack", group: "40k Инструмент", icon: "fa-solid fa-key",
      title: hit ? `/взлом → ${hit.name}` : "/взлом — открыть Пульт Взломов ГМа",
      sub: "Конструктор мини-игр и персональная отправка игроку", priority: 295,
      run: () => globalThis.game?.warhammerDBC?.openHackHub?.(hit ? { targetUserId: hit.id } : undefined)
    });
  }

  // /проверка <навык> [мод]
  if ("проверка".startsWith(head) || "чек".startsWith(head) || "check".startsWith(head)) {
    const m = rest.match(/([+-]?\d+)\s*$/);
    const mod = m ? Number(m[1]) : 0;
    const skTxt = rest.replace(/([+-]?\d+)\s*$/, "").trim();
    const resolved = resolveSkillKey(skTxt) || "awareness";
    const skObj = getSkillsList().find(s => s.key === resolved) || { key: resolved, label: resolved };
    out.push({
      id: `slash:check:${resolved}`, group: "Проверка", icon: "fa-solid fa-bullhorn",
      title: `/проверка ${skObj.label} (${signedMod(mod)})`,
      sub: "Отправить живую карточку проверки отряду в чат", priority: 295,
      run: () => import("./quick-actions.mjs").then(q => q.postLiveCheckPrompt({ skillKey: resolved, mod }))
    });
  }

  // /страх 1..4
  if ("страх".startsWith(head) || "fear".startsWith(head)) {
    const r = Math.max(1, Math.min(4, Number(rest) || 1));
    out.push({
      id: `slash:fear:${r}`, group: "40k Бой", icon: "fa-solid fa-ghost",
      title: `/страх ${r}`, sub: `Запросить тест Страха ${r} у отряда в чат`, priority: 295,
      run: () => import("./quick-actions.mjs").then(q => q.postLiveCheckPrompt({ skillKey: "fear", mod: 0, fearRating: r }))
    });
  }

  // /раны ±N или /урон N
  if ("раны".startsWith(head) || "урон".startsWith(head) || "hp".startsWith(head)) {
    const num = Number(rest.replace(",", ".")) || -5;
    const delta = head.startsWith("урон") && num > 0 ? -Math.trunc(num) : Math.trunc(num);
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: "slash:hp", group: "40k Бой", icon: "fa-solid fa-heart-pulse",
      title: `/раны ${signedMod(delta)} (токенов: ${cnt})`,
      sub: cnt ? "Изменить Раны/Магнитуду/Структуру выделенных токенов" : "Сначала выделите токены на сцене", priority: 290,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) {
          if (!t.actor) continue;
          if (delta < 0) await applyDamage(t.actor, { direct: true, amount: Math.abs(delta) });
          else await applyHealing(t.actor, delta);
        }
        globalThis.ui?.notifications?.info?.(`Раны (${signedMod(delta)}) применены: ${toks.length}.`);
      }
    });
  }

  // /статус <имя>
  if ("статус".startsWith(head) || "status".startsWith(head)) {
    const stId = resolveStatusId(rest) || "stunned";
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: `slash:st:${stId}`, group: "40k Бой", icon: "fa-solid fa-bolt",
      title: `/статус ${stId} (токенов: ${cnt})`,
      sub: "Переключить состояние WH_STATUSES у выделенных токенов", priority: 285,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) if (t.actor) await toggleCondition(t.actor, stId, null);
        globalThis.ui?.notifications?.info?.(`Статус «${stId}» переключён (${toks.length}).`);
      }
    });
  }

  // /порча, /безумие, /усталость
  if ("порча".startsWith(head) || "безумие".startsWith(head) || "усталость".startsWith(head)) {
    const n = Number(rest) || 1;
    const isCor = "порча".startsWith(head);
    const isIns = "безумие".startsWith(head);
    const lbl = isCor ? "Порча" : (isIns ? "Безумие" : "Усталость");
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: `slash:res:${head}`, group: "40k Ресурсы", icon: "fa-solid fa-biohazard",
      title: `/${lbl.toLowerCase()} ${signedMod(n)} (токенов: ${cnt})`,
      sub: `Начислить ${lbl} выделенным токенам`, priority: 285,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) {
          const a = t.actor;
          if (!a) continue;
          if (isCor) await a.update({ "system.corruption.value": Math.max(0, (Number(a.system?.corruption?.value) || 0) + n) });
          else if (isIns) await a.update({ "system.insanity.value": Math.max(0, (Number(a.system?.insanity?.value) || 0) + n) });
          else await a.update({ "system.fatigue.value": Math.max(0, (Number(a.system?.fatigue?.value) || 0) + n) });
        }
        globalThis.ui?.notifications?.info?.(`${lbl} ${signedMod(n)} применено (${toks.length}).`);
      }
    });
  }

  // /опыт, /фп
  if ("опыт".startsWith(head) || "xp".startsWith(head) || "фп".startsWith(head) || "pf".startsWith(head)) {
    const isPf = "фп".startsWith(head) || "pf".startsWith(head);
    const n = Number(rest) || (isPf ? 1 : 200);
    out.push({
      id: `slash:award:${isPf ? "pf" : "xp"}`, group: "Награда", icon: "fa-solid fa-award",
      title: isPf ? `/фп ${signedMod(n)}` : `/опыт ${signedMod(n)} XP`,
      sub: "Выдать награду всему отряду с карточкой в чат", priority: 285,
      run: () => grantAward(getPartyActors(), isPf ? { pf: n } : { xp: n })
    });
  }

  // /таблица <ключ>
  if ("таблица".startsWith(head) || "table".startsWith(head)) {
    const q = normName(rest);
    const hits = BUILTIN_TABLES_40K.filter(t => !q || normName(t.label).includes(q) || normName(t.key).includes(q)).slice(0, 8);
    for (const t of hits) {
      out.push({
        id: `slash:tbl:${t.key}`, group: "Таблицы 40k", icon: t.icon,
        title: `/таблица ${t.label}`, sub: "Бросить таблицу (шёпот ГМу)", priority: 280,
        run: () => rollBuiltin40kTable(t.key, { whisper: true })
      });
    }
  }

  // /таймер 60 [подпись]
  if ("таймер".startsWith(head) || "timer".startsWith(head)) {
    const m = rest.match(/^(\d+)(?:\s+(.*))?$/);
    const secs = m ? Math.max(5, Number(m[1])) : 60;
    const lbl = m?.[2]?.trim() || "Обратный отсчёт";
    out.push({
      id: "slash:timer", group: "Стол", icon: "fa-solid fa-stopwatch",
      title: `/таймер ${secs}с — ${lbl}`, sub: "Запустить синхронный таймер у всех игроков", priority: 285,
      run: () => import("./clocks-timers.mjs").then(c => c.startSyncedTimer({ seconds: secs, label: lbl }))
    });
  }

  // /часы +1
  if ("часы".startsWith(head) || "clock".startsWith(head)) {
    const store = setting("gmcProgressClocks", { clocks: [] });
    const clocks = store?.clocks ?? [];
    const dm = rest.match(/([+-]\d+)/);
    const delta = dm ? Number(dm[1]) : 1;
    const nq = normName(rest.replace(/([+-]\d+)/, ""));
    for (const c of clocks.filter(x => !nq || normName(x.name).includes(nq)).slice(0, 4)) {
      out.push({
        id: `slash:clk:${c.id}`, group: "Часы", icon: "fa-solid fa-clock",
        title: `/часы ${c.name} (${signedMod(delta)})`, sub: `${c.filled}/${c.segments}`, priority: 280,
        run: () => import("./clocks-timers.mjs").then(m => m.tickClock(c.id, delta))
      });
    }
    if (!clocks.length) {
      out.push({
        id: "slash:clk:open", group: "Часы", icon: "fa-solid fa-clock",
        title: "/часы — открыть Часы прогресса", sub: "Создать первые часы", priority: 270,
        run: () => import("./clocks-timers.mjs").then(m => m.openClocksTimers())
      });
    }
  }

  // /звук <пэд>
  if ("звук".startsWith(head) || "sound".startsWith(head)) {
    out.push({
      id: "slash:sound", group: "Звук", icon: "fa-solid fa-volume-high",
      title: rest ? `/звук ${rest}` : "/звук — открыть Звуковой пульт",
      sub: "Проиграть процедурный 40k SFX всем игрокам", priority: 280,
      run: () => import("./soundboard.mjs").then(m => rest ? m.playSoundByQuery(rest) : m.openSoundboard())
    });
  }

  // /нпс, /лут, /сцена
  if ("нпс".startsWith(head) || "нип".startsWith(head) || "npc".startsWith(head)) {
    out.push({
      id: "slash:npc", group: "1 клик", icon: "fa-solid fa-bolt",
      title: `/нпс ${rest || "быстрый боец"}`, sub: "Создать импровизированного NPC 40k", priority: 280,
      run: () => import("./quick-actions.mjs").then(m => m.openImprovNpcDialog({ faction: rest || "Еретики" }))
    });
  }
  if ("лут".startsWith(head) || "добыча".startsWith(head) || "loot".startsWith(head)) {
    out.push({
      id: "slash:loot", group: "1 клик", icon: "fa-solid fa-box-open",
      title: "/лут — открыть Стол Лута", sub: "Собрать трофеи с побеждённых токенов", priority: 280,
      run: () => import("./quick-actions.mjs").then(m => m.openTableLootDialog())
    });
  }
  if ("сцена".startsWith(head) || "scene".startsWith(head)) {
    const q = normName(rest);
    const scs = [...(globalThis.game?.scenes ?? [])].filter(s => !q || normName(s.name).includes(q)).slice(0, 5);
    for (const sc of scs) {
      out.push({
        id: `slash:sc:${sc.id}`, group: "Сцены", icon: "fa-solid fa-map",
        title: `/сцена ${sc.name}`, sub: "Перенести отряд (Нексус) и активировать сцену", priority: 280,
        run: () => transferPartyToScene(sc.id, { activate: true })
      });
    }
  }

  // /волна <имя>, /погоня, /тайник, /межсезонье, /пауза, /бой, /настройки
  if ("волна".startsWith(head) || "wave".startsWith(head)) {
    out.push({
      id: "slash:wave", group: "40k Бой", icon: "fa-solid fa-skull-crossbones",
      title: rest ? `/волна ${rest}` : "/волна — Конструктор Столкновений",
      sub: rest ? "Выпустить сохранённую волну на сцену и в бой" : "Открыть конструктор волн", priority: 290,
      run: () => import("./encounter-director.mjs").then(m => rest ? m.triggerEncounterWave(rest, { startCombat: true }) : m.openEncounterDirector())
    });
  }
  if ("погоня".startsWith(head) || "тревога".startsWith(head) || "chase".startsWith(head)) {
    out.push({
      id: "slash:chase", group: "40k Бой", icon: "fa-solid fa-person-running",
      title: "/погоня — Погоня и Скрытность / Тревога 40k", sub: "Открыть трекер погони и тревоги", priority: 285,
      run: () => import("./chase-stealth-40k.mjs").then(m => m.openChaseStealth())
    });
  }
  if ("тайник".startsWith(head) || "cache".startsWith(head)) {
    out.push({
      id: "slash:cache", group: "1 клик", icon: "fa-solid fa-box-open",
      title: "/тайник — Кузница Тайников 40k", sub: "Собрать реальный лут из 23 компендиумов в Стол Лута", priority: 285,
      run: () => import("./gm-generators-40k.mjs").then(m => m.openGmGenerators("loot"))
    });
  }
  if ("межсезонье".startsWith(head) || "перелет".startsWith(head) || "downtime".startsWith(head)) {
    out.push({
      id: "slash:downtime", group: "Пустота", icon: "fa-solid fa-hourglass-half",
      title: "/межсезонье — Межсезонье и Варп-перелёт", sub: "Провести дни стоянки/перелёта для всего отряда", priority: 285,
      run: () => import("./downtime-40k.mjs").then(m => m.openDowntime40k())
    });
  }
  if ("пауза".startsWith(head) || "pause".startsWith(head)) {
    out.push({
      id: "slash:pause", group: "Управление", icon: "fa-solid fa-pause",
      title: globalThis.game?.paused ? "/пауза — Снять паузу" : "/пауза — Поставить на паузу",
      sub: "Переключить паузу для всех игроков", priority: 290,
      run: () => globalThis.game?.togglePause?.(!globalThis.game.paused, { broadcast: true })
    });
  }
  if ("бой".startsWith(head) || "combat".startsWith(head)) {
    const active = Boolean(globalThis.game?.combat?.started);
    out.push({
      id: "slash:combat", group: "40k Бой", icon: "fa-solid fa-swords",
      title: active ? "/бой — Следующий ход" : "/бой — Начать бой на сцене",
      sub: active ? `Раунд ${globalThis.game.combat.round}` : "Добавить видимые токены и бросить инициативу", priority: 285,
      run: () => active ? globalThis.game.combat.nextTurn() : globalThis.game.warhammerDBC?.openEncounterDirector?.()
    });
  }
  if ("настройки".startsWith(head) || "settings".startsWith(head)) {
    out.push({
      id: "slash:settings", group: "Управление", icon: "fa-solid fa-sliders",
      title: "/настройки — Пульт настроек Warhammer DBC", sub: "7 тем, звук, хоумрулы и архив", priority: 280,
      run: () => globalThis.game?.warhammerDBC?.openSettings?.()
    });
  }
  if ("хроника".startsWith(head) || "recap".startsWith(head)) {
    out.push({ id: "slash:recap", group: "Подготовка", icon: "fa-solid fa-book-bookmark", title: "/хроника — Хроника сессии (Recap)", sub: "Открыть живой буфер событий и сборку сводки в Журнал", priority: 285, run: () => globalThis.game?.warhammerDBC?.openSessionRecap?.() });
  }
  if ("мастер".startsWith(head) || "wizard".startsWith(head)) {
    out.push({ id: "slash:wizard", group: "Подготовка", icon: "fa-solid fa-wand-sparkles", title: "/мастер — Мастер настройки мира", sub: "3-шаговая настройка кампании, темы, сектора и флагмана", priority: 282, run: () => globalThis.game?.warhammerDBC?.openWorldSetupWizard?.() });
  }
  if ("торговля".startsWith(head) || "биржа".startsWith(head) || "trade".startsWith(head)) {
    out.push({
      id: "slash:trade", group: "Улей", icon: "fa-solid fa-scale-balanced",
      title: rest ? `/торговля ${rest}` : "/торговля — Биржа и Обмен",
      sub: "Бартер, торг, реквизиция и локальные площадки мира", priority: 285,
      run: async () => {
        const api = globalThis.game?.warhammerDBC;
        if (!rest) return api?.openTradeExchange?.();
        const { getActiveTradeMarkets } = await import("../trade-market-editor.mjs");
        const q = normName(rest);
        const hit = getActiveTradeMarkets().find(m => normName(m.key) === q || normName(m.name).includes(q) || normName(m.short).includes(q));
        return api?.openTradeExchange?.(hit ? { marketKey: hit.key } : undefined);
      }
    });
  }
  if ("рынок".startsWith(head) || "market".startsWith(head)) {
    out.push({
      id: "slash:market", group: "Улей", icon: "fa-solid fa-store",
      title: "/рынок — Редактор торговых площадок (ГМ)",
      sub: "Создать новую локальную площадку кампании", priority: 280,
      run: () => import("../trade-market-editor.mjs").then(m => m.openMarketEditorDialog?.())
    });
  }
  if ("кодекс".startsWith(head) || "codex".startsWith(head)) {
    out.push({
      id: "slash:codex", group: "Пустота", icon: "fa-solid fa-book-skull",
      title: "/кодекс — Кодекс Ночи (Liber Noctis DarkCore v3)",
      sub: "Справочник Повелителей Ночи, правила и пути", priority: 278,
      run: () => import("../../nightlords/guide.mjs").then(m => m.openNightGuide?.())
    });
  }
  if ("банда".startsWith(head) || "warband".startsWith(head)) {
    out.push({
      id: "slash:warband", group: "Пустота", icon: "fa-solid fa-crow",
      title: "/банда — Генератор банды Повелителей Ночи",
      sub: "Случайная банда VIII Легиона, корабль и причуда в чат", priority: 278,
      run: () => import("../../nightlords/guide.mjs").then(m => m.rollWarband?.())
    });
  }
  const LANG_SHORTCUTS = new Set(["eldar", "drukhari", "necron", "binary", "chaos", "ork", "tau", "lowgothic", "highgothic", "aeldari", "darktongue", "technalingua"]);
  if ("язык".startsWith(head) || "lang".startsWith(head) || LANG_SHORTCUTS.has(head)) {
    const rawCmd = txt;
    out.push({
      id: "slash:lang", group: "Чат", icon: "fa-solid fa-language",
      title: rest ? `${parts[0]} ${rest}` : "/язык eldar Текст — руническое сообщение в чат",
      sub: "Отправить зашифрованное руническое сообщение (/язык, /eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau)", priority: 286,
      run: async () => {
        const [{ parseLanguageCommand }, { createLanguageChatMessage }] = await Promise.all([
          import("../../chat/languages-engine.mjs"),
          import("../../chat/languages-ui.mjs")
        ]);
        const parsed = parseLanguageCommand(rawCmd);
        if (!parsed || !parsed.text?.trim()) {
          return refuse("Укажите язык и текст, например: /язык eldar Приветствие или /eldar Приветствие.");
        }
        return createLanguageChatMessage({ text: parsed.text, langId: parsed.langId });
      }
    });
  }
  if ("вбой".startsWith(head) || "stage".startsWith(head)) {
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: "slash:stage", group: "40k Бой", icon: "fa-solid fa-user-plus",
      title: `/вбой — добавить в бой без броска инициативы (токенов: ${cnt})`,
      sub: "Поместить выделенные токены в Трекер боя для ручной инициативы", priority: 285,
      run: () => import("../../combat/initiative.mjs").then(m => m.addSelectedTokensToCombat({ rollInitiative: false }))
    });
  }

  return out;
}

const GM_CATEGORIES = Object.freeze([
  { id: "all",    label: "Все" },
  { id: "gm",     label: "Окна ГМ" },
  { id: "combat", label: "Бой" },
  { id: "void",   label: "Пустота" },
  { id: "city",   label: "Улей" },
  { id: "scenes", label: "Сцены" },
  { id: "actors", label: "Актёры" },
  { id: "tables", label: "Таблицы" },
  { id: "slash",  label: "/Команды" }
]);

const PLAYER_CATEGORIES = Object.freeze([
  { id: "all",     label: "Все" },
  { id: "weapons", label: "Оружие" },
  { id: "powers",  label: "Силы" },
  { id: "skills",  label: "Навыки" },
  { id: "windows", label: "Окна" }
]);

function decorateEntry(entry, isGM) {
  if (!entry || entry._decorated) return entry;
  const grp = String(entry.group || "");
  const isSlash = String(entry.id || "").startsWith("slash:");
  let cat = entry.cat || "";
  let badge = entry.badge || "";
  let tone = entry.tone || "gold";
  let icoCls = entry.icoCls || "is-ico-gold";

  if (isSlash) {
    cat ||= "slash";
    badge ||= "/КОМАНДА";
    tone = "red";
    icoCls = "is-ico-red";
  } else if (isGM) {
    if (grp === "Пульт ГМа")         { cat ||= "gm";     badge ||= "ОКНО ГМ";  tone = "gold";  icoCls = "is-ico-gold"; }
    else if (grp === "1 клик")       { cat ||= "gm";     badge ||= "1 КЛИК";   tone = "gold";  icoCls = "is-ico-amber"; }
    else if (grp === "Стол")         { cat ||= "gm";     badge ||= "СТОЛ";     tone = "cyan";  icoCls = "is-ico-cyan"; }
    else if (grp === "Подготовка")   { cat ||= "gm";     badge ||= "ПОДГОТ.";  tone = "gold";  icoCls = "is-ico-gold"; }
    else if (grp === "Справка")      { cat ||= "gm";     badge ||= "СПРАВКА";  tone = "vio";   icoCls = "is-ico-vio"; }
    else if (grp === "Бой" || grp === "40k Бой") { cat ||= "combat"; badge ||= "БОЙ"; tone = "red"; icoCls = "is-ico-red"; }
    else if (grp === "Пустота")      { cat ||= "void";   badge ||= "ПУСТОТА";  tone = "vio";   icoCls = "is-ico-vio"; }
    else if (grp === "Улей")         { cat ||= "city";   badge ||= "УЛЕЙ";     tone = "green"; icoCls = "is-ico-green"; }
    else if (grp === "Сцены")        { cat ||= "scenes"; badge ||= "СЦЕНА";    tone = "cyan";  icoCls = "is-ico-cyan"; }
    else if (grp === "Актёры")       { cat ||= "actors"; badge ||= "АКТЁР";    tone = "gold";  icoCls = "is-ico-gold"; }
    else if (grp === "Журналы")      { cat ||= "gm";     badge ||= "ЖУРНАЛ";   tone = "gold";  icoCls = "is-ico-amber"; }
    else if (grp === "Таблицы 40k")  { cat ||= "tables"; badge ||= "ТАБЛИЦА";  tone = "vio";   icoCls = "is-ico-vio"; }
    else                             { cat ||= "gm";     badge ||= (grp || "ГМ").toUpperCase(); tone = "gold"; icoCls = "is-ico-gold"; }
  } else {
    if (grp === "Оружие") {
      cat ||= "weapons"; badge ||= "ОРУЖИЕ"; tone = "red"; icoCls = "is-ico-red";
    } else if (["Навыки", "Характеристики", "Особые", "Специализации"].includes(grp)) {
      cat ||= "skills"; badge ||= grp === "Характеристики" ? "ХАРАКТ." : "НАВЫК"; tone = "cyan"; icoCls = "is-ico-cyan";
    } else if (["Окна", "Мой персонаж", "Журналы"].includes(grp)) {
      cat ||= "windows"; badge ||= grp === "Журналы" ? "ЖУРНАЛ" : "ОКНО"; tone = "gold"; icoCls = "is-ico-gold";
    } else {
      cat ||= "powers"; badge ||= (grp || "СИЛА").toUpperCase().slice(0, 12); tone = "vio"; icoCls = "is-ico-vio";
    }
  }
  return { ...entry, cat, badge, tone, icoCls, _decorated: true };
}

function buildStaticPaletteEntries(isGM) {
  const entries = [];
  if (isGM) {
    entries.push(...buildGmTools());
    for (const a of globalThis.game?.actors ?? []) {
      entries.push({
        id: `act:${a.id}`,
        group: "Актёры",
        icon: a.type === "ship" ? "fa-solid fa-shuttle-space" : (a.type === "vehicle" ? "fa-solid fa-truck-monster" : "fa-solid fa-user"),
        title: a.name,
        sub: a.system?.archetype || a.type,
        img: safeImg(a.img),
        hint: "Enter: открыть лист · Shift+Enter: фокус на токен",
        keywords: `${a.name} ${a.type} ${a.system?.archetype || ""}`,
        priority: a.hasPlayerOwner ? 65 : 40,
        run: ({ shiftKey = false } = {}) => {
          if (shiftKey) {
            const tok = a.getActiveTokens?.()?.[0];
            if (tok) {
              tok.control?.({ releaseOthers: true });
              globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 280 });
              return;
            }
          }
          return a.sheet?.render?.(true);
        }
      });
    }
    for (const sc of globalThis.game?.scenes ?? []) {
      entries.push({
        id: `sc:${sc.id}`,
        group: "Сцены",
        icon: "fa-solid fa-map",
        title: sc.name,
        sub: sc.active ? "Активная сцена" : "Enter: открыть · Shift+Enter: перенести отряд",
        img: safeImg(sc.thumb, "icons/svg/mountain.svg"),
        keywords: `${sc.name} сцена карта`,
        priority: sc.active ? 60 : 45,
        run: ({ shiftKey = false } = {}) => shiftKey ? transferPartyToScene(sc.id, { activate: true }) : sc.view?.()
      });
    }
    for (const j of globalThis.game?.journal ?? []) {
      entries.push({
        id: `jrn:${j.id}`,
        group: "Журналы",
        icon: "fa-solid fa-book-open",
        title: j.name,
        sub: "Журнал кампании",
        keywords: `${j.name} журнал заметки`,
        priority: 35,
        run: () => j.sheet?.render?.({ force: true })
      });
    }
    for (const t of BUILTIN_TABLES_40K) {
      entries.push({
        id: `tbl:${t.key}`,
        group: "Таблицы 40k",
        icon: t.icon,
        title: t.label,
        sub: t.hint,
        keywords: `${t.label} ${t.hint} таблица бросок`,
        priority: 55,
        run: ({ shiftKey = false } = {}) => rollBuiltin40kTable(t.key, { whisper: !shiftKey })
      });
    }
  } else {
    const actor = activePlayerActor();
    entries.push(...buildPlayerTools(actor));
    entries.push(...getPlayerPaletteEntries(actor));
    for (const j of globalThis.game?.journal ?? []) {
      if (!j.testUserPermission?.(globalThis.game.user, "OBSERVER")) continue;
      entries.push({
        id: `jrn:${j.id}`,
        group: "Журналы",
        icon: "fa-solid fa-book-open",
        title: j.name,
        sub: "Открыть запись",
        keywords: `${j.name} журнал`,
        priority: 40,
        run: () => j.sheet?.render?.({ force: true })
      });
    }
  }
  return entries.map(e => decorateEntry(e, isGM));
}

function collectEntries(query, activeCat = "all", cachedDecorated = null) {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const trimmed = String(query || "").trim();
  if (isGM && (trimmed.startsWith("/") || activeCat === "slash")) {
    const slashQuery = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    return matchSlashCommands(slashQuery).map(e => decorateEntry(e, true));
  }

  const decorated = cachedDecorated || buildStaticPaletteEntries(isGM);
  const filtered = activeCat && activeCat !== "all"
    ? decorated.filter(e => e.cat === activeCat)
    : decorated;

  const recent = setting("gmcPaletteRecent", []) || [];
  const recentBonus = new Map(recent.map((id, idx) => [id, Math.max(10, 40 - idx * 4)]));
  const q = normName(query);
  const qFlip = flipKeyboardLayout(q);

  return filtered
    .map(e => ({ e, sc: scoreMatch(e, q, qFlip) + (q ? 0 : (recentBonus.get(e.id) || 0)) }))
    .filter(x => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 60)
    .map(x => x.e);
}

function recordRecent(id) {
  if (!id || id.startsWith("slash:")) return;
  try {
    const cur = (setting("gmcPaletteRecent", []) || []).filter(x => x !== id);
    cur.unshift(id);
    globalThis.game?.settings?.set?.(SYS, "gmcPaletteRecent", cur.slice(0, 12));
  } catch { /* ignore */ }
}

export function toggleCommandPalette(initialQuery = "") {
  const existing = document.getElementById(DIALOG_ID);
  if (existing) {
    existing.close();
    existing.remove();
    return null;
  }

  const isGM = Boolean(globalThis.game?.user?.isGM);
  const cats = isGM ? GM_CATEGORIES : PLAYER_CATEGORIES;
  const catsHtml = cats.map(c =>
    `<button type="button" class="gmc-pal-cat${c.id === "all" ? " is-on" : ""}" data-cat="${esc(c.id)}">${esc(c.label)}</button>`
  ).join("");

  const dlg = document.createElement("dialog");
  dlg.id = DIALOG_ID;
  dlg.setAttribute("closedby", "any");
  dlg.setAttribute("aria-labelledby", "wh-gmc-pal-title");
  dlg.innerHTML = `<div class="gmc-pal-wrap">
    <header class="gmc-pal-hdr">
      <span class="gmc-pal-title" id="wh-gmc-pal-title"><i class="fa-solid fa-terminal" aria-hidden="true"></i> ${isGM ? "Командная палитра ведущего" : "Командная палитра игрока"}</span>
      <span class="gmc-pal-hdr-r">
        <span class="gmc-pal-role">${isGM ? "ГМ" : "Игрок"}</span>
        <button type="button" class="gmc-pal-x" data-pal-close="1" aria-label="Закрыть"><i class="fa-solid fa-xmark"></i></button>
      </span>
    </header>
    <div class="gmc-pal-top">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <input type="text" class="gmc-pal-input" autofocus placeholder="${esc(isGM ? "Окно, сцена, актёр, таблица или /команда (/завеса, /ужас, /взлом, /торговля…)" : "Оружие (Shift+Enter — атака), силы, навыки, окна…")}" autocomplete="off" spellcheck="false">
      <kbd class="gmc-pal-esc">Esc</kbd>
    </div>
    <nav class="gmc-pal-cats" aria-label="Фильтр категорий">${catsHtml}</nav>
    <div class="gmc-pal-list" role="listbox"></div>
    <footer class="gmc-pal-foot">
      <span>↑↓ выбор · Enter открыть / выполнить · Shift+Enter доп. действие</span>
      <span class="gmc-pal-cnt">Найдено: <b>0</b></span>
    </footer>
  </div>`;

  document.body.append(dlg);
  const input = dlg.querySelector(".gmc-pal-input");
  const listEl = dlg.querySelector(".gmc-pal-list");
  const catsEl = dlg.querySelector(".gmc-pal-cats");
  const cntEl = dlg.querySelector(".gmc-pal-cnt");

  let activeCat = "all";
  let items = [];
  let sel = 0;

  const syncCatPills = () => {
    const visualCat = (isGM && input.value.trim().startsWith("/")) ? "slash" : activeCat;
    catsEl?.querySelectorAll(".gmc-pal-cat").forEach(btn => {
      btn.classList.toggle("is-on", btn.dataset.cat === visualCat);
    });
  };

  const staticEntries = buildStaticPaletteEntries(isGM);
  let inputRaf = 0;

  const renderList = () => {
    syncCatPills();
    items = collectEntries(input.value, activeCat, staticEntries);
    if (sel >= items.length) sel = 0;
    if (cntEl) cntEl.innerHTML = `Найдено: <b>${items.length}</b>`;
    if (!items.length) {
      listEl.innerHTML = `<div class="gmc-empty"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><p>Совпадений нет. Попробуйте другой запрос${isGM ? " или нажмите «/Команды»" : ""}.</p></div>`;
      return;
    }
    listEl.innerHTML = items.map((it, idx) => {
      const icoHtml = it.img
        ? `<img src="${esc(it.img)}" alt="" loading="lazy" decoding="async">`
        : `<i class="${esc(it.icon || "fa-solid fa-circle-dot")} ${esc(it.icoCls || "is-ico-gold")}" aria-hidden="true"></i>`;
      return `<button type="button" class="gmc-pal-row${idx === sel ? " is-sel" : ""}" data-idx="${idx}" role="option" aria-selected="${idx === sel ? "true" : "false"}">
        <span class="gmc-pal-ico">${icoHtml}</span>
        <span class="gmc-pal-rt"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>
        <span class="gmc-pal-badge tone-${esc(it.tone || "gold")}">${esc(it.badge || it.group || "")}</span>
      </button>`;
    }).join("");
  };

  const updateSelectionDom = () => {
    listEl.querySelectorAll(".gmc-pal-row").forEach((row, idx) => {
      const on = idx === sel;
      row.classList.toggle("is-sel", on);
      row.setAttribute("aria-selected", on ? "true" : "false");
    });
    listEl.querySelector(".gmc-pal-row.is-sel")?.scrollIntoView({ block: "nearest" });
  };

  const execute = async (idx, shiftKey = false) => {
    const cur = items[idx];
    if (!cur) return;
    if (cur.fillInput) {
      input.value = cur.fillInput;
      activeCat = "slash";
      input.focus();
      sel = 0;
      renderList();
      return;
    }
    recordRecent(cur.id);
    dlg.close();
    dlg.remove();
    try {
      await cur.run?.({ shiftKey });
    } catch (err) {
      console.error("warhammer-dbc | command-palette run error:", err);
      globalThis.ui?.notifications?.error?.(err?.message || "Ошибка команды");
    }
  };

  dlg.querySelector("[data-pal-close]")?.addEventListener("click", () => {
    dlg.close();
    dlg.remove();
  });

  dlg.addEventListener("click", (ev) => {
    if (ev.target === dlg) {
      dlg.close();
      dlg.remove();
    }
  });

  catsEl?.addEventListener("click", (ev) => {
    const btn = ev.target instanceof Element ? ev.target.closest("[data-cat]") : null;
    if (!btn) return;
    activeCat = btn.dataset.cat || "all";
    if (activeCat !== "slash" && input.value.trim().startsWith("/")) {
      input.value = "";
    }
    sel = 0;
    renderList();
    input.focus();
  });

  input.addEventListener("input", () => {
    sel = 0;
    if (inputRaf) return;
    inputRaf = requestAnimationFrame(() => {
      inputRaf = 0;
      renderList();
    });
  });

  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (items.length) sel = (sel + 1) % items.length;
      updateSelectionDom();
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (items.length) sel = (sel - 1 + items.length) % items.length;
      updateSelectionDom();
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      execute(sel, ev.shiftKey);
    }
  });

  listEl.addEventListener("click", (ev) => {
    const btn = ev.target instanceof Element ? ev.target.closest("[data-idx]") : null;
    if (!btn) return;
    execute(Number(btn.dataset.idx), ev.shiftKey);
  });

  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal();
  if (initialQuery) input.value = initialQuery;
  renderList();
  input.focus();
  return dlg;
}
