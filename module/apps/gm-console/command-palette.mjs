// module/apps/gm-console/command-palette.mjs
// Командная палитра (Ctrl+K) на нативном <dialog closedby="any"> в эталонном одноколоночном стиле Пульта 2.0:
// Строгое разделение ГМ / Игрок (Zero-Leak), чипы-фильтры категорий, фаззи-поиск RU/EN + раскладка, 23 слэш-команды 40k.

import {
  SYS, esc, safeImg, normName, flipKeyboardLayout, setting, refuse
} from "./util.mjs";
import {
  getPartyActors, getPlayerPaletteEntries, BUILTIN_TABLES_40K, rollBuiltin40kTable,
  transferPartyToScene
} from "./adapter.mjs";
import { matchSlashCommands } from "./command-palette-slash.mjs";

export { matchSlashCommands };

const DIALOG_ID = "wh-gmc-palette";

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
    { id: "gm:quests",     group: "Улей",      icon: "fa-solid fa-scroll",          title: "Журнал Квестов", sub: "Сюжетные арки, поручения, цели и заметки отряда", priority: 86, run: () => api.openQuestLog?.() },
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
    { id: "pl:quests",    group: "Окна", icon: "fa-solid fa-scroll",         title: "Журнал Квестов", sub: "Активные поручения, цели и заметки отряда", priority: 83, run: () => api.openQuestLog?.() },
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
  let tone;
  let icoCls;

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
