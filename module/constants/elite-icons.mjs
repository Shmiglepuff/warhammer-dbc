// module/constants/elite-icons.mjs
// Единый реестр мрачных гримдарк-иконок Warhammer 40,000 для всех 152 элитных архетипов.
// Используется в Реестре элитных архетипов, Окне Становления, на листе персонажа и в компендиумах.

const BASE = "systems/warhammer-dbc/assets/elite-icons/";

export const ELITE_ICON_FILES = Object.freeze({
  khorne:        "elite-khorne.webp",
  nurgle:        "elite-nurgle.webp",
  tzeentch:      "elite-tzeentch.webp",
  slaanesh:      "elite-slaanesh.webp",
  chaos:         "elite-chaos-undivided.webp",
  obliterator:   "elite-obliterator.webp",
  nightlords:    "elite-nightlords.webp",
  houndmaster:   "elite-houndmaster.webp",
  drukhari:      "elite-drukhari-wych.webp",
  haemonculus:   "elite-drukhari-haemonculus.webp",
  aeldari:       "elite-aeldari-seer.webp",
  harlequin:     "elite-harlequin.webp",
  astartes:      "elite-astartes.webp",
  greyknight:    "elite-greyknight.webp",
  custodes:      "elite-custodes.webp",
  inquisition:   "elite-inquisition.webp",
  ecclesiarchy:  "elite-ecclesiarchy.webp",
  assassin:      "elite-assassin.webp",
  mechanicus:    "elite-mechanicus.webp",
  arbites:       "elite-arbites.webp",
  guard:         "elite-guard.webp",
  roguetrader:   "elite-roguetrader.webp",
  psyker:        "elite-psyker.webp",
  gladiator:     "elite-gladiator.webp",
  necron:        "elite-necron.webp"
});

const NAME_RULES = [
  [/Некрокузнец|Расхититель Гробниц|Хранитель Гробниц|Криптек|Владыка|Фаэрон|Немезор|Техномант|Хрономант|Плазмант|Психомант|Геомант|Астромант|Верховный Страж|Варгард|Судья Триархии|Гексмарк|Архивариус|Король Костей|Хранитель Тессеракта|Ксено-Убийца|Номарх|Архитектор Роя|Сингулярный|Пария/i, "necron"],
  [/Магос Ксенарит/i, "mechanicus"],
  [/Загонщик|Проводник Кибермастифов/i, "houndmaster"],
  [/Паладин Серых|Обет Крестоносца|Чемпион Императора/i, "greyknight"],
  [/Атраментар|Контекар|Повелитель Когтя|Крылатый Ужас|Свежеватель|Колдун Нострамо|Отряд Ужаса/i, "nightlords"],
  [/Кустод|Щит-Капитан|Аллари/i, "custodes"],
  [/Виндикар|Каллидус|Эверсор|Кулексус|Ванус|Вененум|Ассасин Культа Смерти|Культ[а-яё]* Смерти/i, "assassin"],
  [/Инквизитор|Дознаватель|Сигиллит/i, "inquisition"],
  [/Верипекс|Кастигатор|Проктор|Судья|Детектив|Маршал/i, "arbites"],
  [/Комиссар|Офицер Гвардии|Буллгрин/i, "guard"],
  [/Вольный Торговец|Холодн[а-яё]*\s+Торгов[а-яё]*|Хладн[а-яё]*\s+Торг[а-яё]*|Cold\s+Trader|Сенешаль|Пустотный Магистр|Барон Корсаров/i, "roguetrader"],
  [/Исповедник|Миссионер|Диалогус|Имагифер|Репентия|Мистресса|Канонисса|Целестинка|Благословлённый|Святой|Святая|Иерофант/i, "ecclesiarchy"],
  [/Облитератор|Варп-Кузнец|Лорд-Дискордант|Малагра/i, "obliterator"],
  [/Магос|Архимагос|Электрожрец|Секутор|Лексмеханик|Тех-Ассасин|Кузнец Ваула|Мастер-Ремесленник/i, "mechanicus"],
  [/Гемункул|Избиратель Плоти|Скорбные Пасти|Ночной Демон|Житель Бездны|Тенеткач/i, "haemonculus"],
  [/Ведьма|Суккуб|Медуза|Ламия|Архонт|Инкуб|Сибарит|Иерарх|Укротитель|Бичеватель|Длань Архонта|Агент Кабала/i, "drukhari"],
  [/Арлекин|Дистаур|Атхаир|Маргорах|Эсдаинн|Аребенниан|Атхистаур/i, "harlequin"],
  [/Провидец|Варлок|Духовидец|Аутарх|Путь Лидера|Избранный Иши|Принц Кхейна|Охотник Курноуса|Странник Хоека|Следопыт|Экзарх|Феларх|Присягнувшие|Авангард|Клинковое Воинство|Воин Троп|Танцор Войны|Лесной Владыка|Воин Курноуса/i, "aeldari"],
  [/Караул[а]? Смерти|Терминатор Первой|Капитан Ордена/i, "astartes"],
  [/Берсерк|Кузнец Крови|Виткис|Ревенант/i, "khorne"],
  [/Чумной|Король Червей|Мейстер/i, "nurgle"],
  [/Колдун Рубрики|Архимаг|Ворон|Когитор/i, "tzeentch"],
  [/Шумовой|Скульптор Плоти|Воин Ноты|Вампир/i, "slaanesh"],
  [/Гладиатор|Броненосец|Кенетаи|Питати|Лакрималлус|Инзорцист/i, "gladiator"],
  [/Примарис-Псайкер|Дикий Псайкер|Когнитэ|Мастер Хора|Астропат|Сестра Тишины|Чернокнижник|Шаман/i, "psyker"],
  [/Тёмный Апостол|Мастер Казней|Чемпион-Терминатор|Ветеран Долгой Войны|Моритат|Герольд|Коготь Варпа|Монарх/i, "chaos"]
];

const GROUP_RULES = {
  "Ордена Астартес": "astartes",
  "Ветераны Астартес": "astartes",
  "Экклезиархия": "ecclesiarchy",
  "Святые и Покаянные": "ecclesiarchy",
  "Инквизиция": "inquisition",
  "Свита Инквизитора": "inquisition",
  "Вольные Торговцы": "roguetrader",
  "Свита Вольного Торговца": "roguetrader",
  "Холодная Торговля / Теневой Свет": "roguetrader",
  "Санкционированные Мистики": "psyker",
  "Механикус": "mechanicus",
  "Официо Ассасинорум": "assassin",
  "Культы Смерти": "assassin",
  "Адептус Арбитрес": "arbites",
  "Гвардия и Комиссариат": "guard",
  "Кустодии": "custodes",
  "Обеты": "greyknight",
  "Повелители Ночи": "nightlords",
  "Liber Aeternum": "necron",
  "Книга Некронтир": "necron",
  "Некронтир": "necron",
  "Некроны · Правящий Класс": "necron",
  "Некроны · Конклавы Криптеков": "necron",
  "Некроны · Воинская Знать и Триархия": "necron",
  "Некроны · Проклятые и Изгои": "necron",
  "Кросс-Фракционные · Похитители Гробниц": "necron",
  "Аэльдари": "aeldari",
  "Иннари": "aeldari",
  "Арлекины": "harlequin",
  "Экзодиты": "aeldari",
  "Жабья Книга": "psyker",
  "Ренегаты / Падшие Арбитры": "houndmaster"
};

const GOD_RULES = {
  "Кхорн": "khorne",
  "Нургл": "nurgle",
  "Тзинч": "tzeentch",
  "Слаанеш": "slaanesh",
  "Неделимый": "chaos"
};

/** Подобрать ключ мрачной иконки для любого элитного архетипа. */
export function eliteEmblemKey(entry) {
  const name = String(entry?.name || "");
  for (const [re, key] of NAME_RULES) if (re.test(name)) return key;
  if (entry?.group && GROUP_RULES[entry.group]) return GROUP_RULES[entry.group];
  if (entry?.god && GOD_RULES[entry.god]) return GOD_RULES[entry.god];
  const race = String(entry?.race || "");
  if (/Мандрагора|Развалина/i.test(race)) return "haemonculus";
  if (/Друкхари|Сслит/i.test(race)) return "drukhari";
  if (/Арлекин/i.test(race)) return "harlequin";
  if (/Эльдар|Аэльдари|Экзодит|Иннари/i.test(race)) return "aeldari";
  if (/Некрон/i.test(race)) return "necron";
  if (/Астартес|Космодесант/i.test(race)) return "astartes";
  return "chaos";
}

/** Относительный системный путь (подходит и для Item.img, и для <img src>). */
export function eliteEmblemPath(entry) {
  const key = eliteEmblemKey(entry);
  return `${BASE}${ELITE_ICON_FILES[key] || ELITE_ICON_FILES.chaos}`;
}

/** URL с учётом маршрута Foundry (если запущено в браузере). */
export function eliteEmblemUrl(entry) {
  const path = eliteEmblemPath(entry);
  return globalThis.foundry?.utils?.getRoute ? globalThis.foundry.utils.getRoute(path) : path;
}
