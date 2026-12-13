// module/apps/cogitator-gen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Быстрый генератор когитаторов. Пресет (имперский терминал, Механикус,
//  военный вокс-журнал, медицинский, корабельный, архив Администратума,
//  еретический) → готовый когитатор: заставка, главное меню со ссылками
//  【L:…】, процедурные журналы/манифесты/досье, закрытые блоки 【B】, пароль,
//  бинарный кант 【TP】 у Механикус и скрапкод 【S】 у повреждённых/еретических.
//  Результат — объект данных для флага warhammer-dbc.cogitator.
// ════════════════════════════════════════════════════════════════════════════

const rid = () => foundry.utils.randomID(8);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const pickN = (a, n) => { const c = [...a], out = []; while (c.length && out.length < n) out.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]); return out; };
const num = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
const hex = (n = 4) => Array.from({ length: n }, () => "0123456789ABCDEF"[num(0, 15)]).join("");
const M41 = () => `${num(0, 9)}.${String(num(1, 999)).padStart(3, "0")}.${num(990, 999)}.M41`;

const W = 44;
const rule = (ch = "=") => ch.repeat(W);
const center = (s) => { s = String(s); const l = Math.max(0, Math.floor((W - s.length) / 2)); return " ".repeat(l) + s; };
const banner = (title, sub) => [rule(), center(title.toUpperCase()), sub ? center(sub) : null, rule()].filter(Boolean).join("\n");

/** Имена и обрывки фраз. */
const NAMES = ["Варрос", "Хект", "Ильдара", "Корвин", "Мерра", "Таддеус", "Осрик", "Велена", "Кастор", "Линне", "Брант", "Серафина", "Гаэль", "Дракон-7", "Тессалия", "Ромул", "Ксандер", "Ирма", "Баллас", "Октавия"];
const SURN = ["Вейн", "Кордат", "Мальв", "Токс", "Ардрек", "Гален", "Сколл", "Ремиан", "Харш", "Вирель", "Ост", "Каллид", "Мирр", "Тальбот", "Креус"];
const RANKS_MIL = ["рядовой", "капрал", "сержант", "лейтенант", "капитан", "комиссар", "майор"];
const RANKS_MECH = ["скитарий", "сервитор", "техножрец", "магос", "лексмеханик", "транс-механик"];
const PLACES = ["Сектор Гамма-9", "Нижний улей", "Шпиль Администратума", "Мануфакторум 12", "Грузовой ангар", "Шлюз 4", "Реакторный отсек", "Часовня Омниссии", "Блок заключения", "Архив Б", "Палуба 7", "Медицинский блок", "Арсенал", "Капитанский мостик"];
const ITEMS = ["лазганы М36", "энергоячейки", "рационы (серия К)", "прометий, бочки", "сервочерепа", "запчасти когитаторов", "болт-снаряды", "медикаменты", "пластали листы", "фильтры респираторов", "священные масла", "антиграв-платформы"];
const ALERTS = ["Сбой вокс-реле", "Нарушение периметра", "Утечка охладителя", "Ксенос-сигнатура", "Аномалия варпа", "Пропажа персонала", "Неопознанный корабль", "Отказ пустотного щита", "Бунт в нижних палубах", "Заражение биомассой"];
const STATUS = ["НОМИНАЛЬНО", "ВНИМАНИЕ", "КРИТИЧЕСКИ", "ОТКАЗ", "ОЖИДАНИЕ", "ЗАСЕКРЕЧЕНО"];
const DISEASES = ["лихорадка Мортиса", "гниль шпиля", "варп-чума (подозрение)", "мутация 2-й ст.", "радиационное поражение", "лёгочная плесень", "синдром Грейвса"];
const LITANIES = ["Хвала Омниссии, ведающему всё.", "Дух Машины доволен.", "Император защищает.", "Знание — сила. Храни его.", "Невинность ничего не доказывает.", "Плоть слаба. Сталь вечна."];

/** Пресеты: тема, заставка, разделы и их генераторы. */
export const COG_PRESETS = {
  imperial: {
    label: "Имперский терминал", icon: "fa-landmark", desc: "Учреждение Империума: журналы, персонал, тревоги.",
    theme: { fg: "#33ff66", bg: "#020a04", accent: "#8dffb0", crt: true },
    sections: ["log", "personnel", "alerts", "manifest", "orders"]
  },
  mechanicus: {
    label: "Терминал Механикус", icon: "fa-gear", desc: "Кузница, диагностика духов машин, бинарный кант.",
    theme: { fg: "#ff5a3a", bg: "#0a0302", accent: "#ffb38a", crt: true },
    sections: ["diag", "rites", "manifest", "log", "personnelMech"], binary: true
  },
  military: {
    label: "Военный вокс-журнал", icon: "fa-tower-broadcast", desc: "Гвардия: перехваты, приказы, потери, снабжение.",
    theme: { fg: "#ffbf52", bg: "#0a0702", accent: "#ffe0a0", crt: true },
    sections: ["vox", "orders", "casualties", "manifest", "alerts"]
  },
  medical: {
    label: "Медицинский когитатор", icon: "fa-staff-snake", desc: "Медблок: пациенты, вскрытия, карантин.",
    theme: { fg: "#7fe8ff", bg: "#02080a", accent: "#c8f6ff", crt: true },
    sections: ["patients", "autopsy", "quarantine", "manifest", "log"]
  },
  ship: {
    label: "Корабельный когитатор", icon: "fa-shuttle-space", desc: "Судно: навигация, системы, экипаж, бортжурнал.",
    theme: { fg: "#9db8ff", bg: "#03050c", accent: "#d8e2ff", crt: true },
    sections: ["shipsys", "nav", "log", "personnel", "alerts"]
  },
  admin: {
    label: "Архив Администратума", icon: "fa-scroll", desc: "Реестры, десятина, прошения, приговоры.",
    theme: { fg: "#e6d39a", bg: "#0a0803", accent: "#fff2c8", crt: true },
    sections: ["tithe", "petitions", "personnel", "orders", "log"]
  },
  heretic: {
    label: "Осквернённый когитатор", icon: "fa-skull", desc: "Еретический узел: скрапкод, культ, тёмные ритуалы.",
    theme: { fg: "#ff3b4a", bg: "#0a0204", accent: "#ff9aa6", crt: true },
    sections: ["cult", "rites", "log", "personnel", "alerts"], scrap: true
  },
  diary: {
    label: "Личный журнал / Хроника", icon: "fa-book-journal-whills", desc: "Личный когитатор игрока: лента записей сверху вниз (как в Barotrauma) и блокнот.",
    theme: { fg: "#b48cff", bg: "#06040d", accent: "#e2ccff", crt: true },
    sections: [], diary: true
  }
};

export const COG_SECURITY = [
  { key: "open", label: "Открытый", mod: 20 },
  { key: "low", label: "Низкий", mod: 10 },
  { key: "mid", label: "Средний", mod: 0 },
  { key: "high", label: "Высокий", mod: -20 },
  { key: "max", label: "Максимальный", mod: -40 }
];

// ── Генераторы разделов: { name, body(ctx) } ────────────────────────────────
const person = (ranks) => `${pick(ranks)} ${pick(NAMES)} ${pick(SURN)}`;
const SECTIONS = {
  log: { name: "Журнал событий", body: (c) => {
    const lines = Array.from({ length: num(5, 8) }, () => `  [${M41()}] ${pick(["Смена сдана", "Обход завершён", "Зафиксирован шум в", "Доступ запрошен в", "Отключение энергии:", "Принят груз в", "Опечатан"])} ${pick(PLACES).toLowerCase()}.`);
    if (c.secret) lines.splice(num(1, lines.length - 1), 0, `  [${M41()}] 【B】${pick(["Инквизиционный агент прибыл тайно.", "Обнаружен вход в нижние туннели.", "Губернатор приказал стереть записи."])}【/B】`);
    return lines.join("\n"); } },
  personnel: { name: "Личный состав", body: () => Array.from({ length: num(5, 7) }, (_, i) => `  ${String(i + 1).padStart(2, "0")}. ${pad(person(RANKS_MIL), 30)} ${pick(STATUS)}`).join("\n") },
  personnelMech: { name: "Реестр служителей", body: (c) => Array.from({ length: num(4, 6) }, (_, i) => {
    const l = `  ${String(i + 1).padStart(2, "0")}. ${pad(person(RANKS_MECH), 30)} ${pick(["АКТИВЕН", "НА ТЕХОБСЛУЖИВАНИИ", "ПЕРЕПРОШИТ", "УТРАЧЕН"])}`;
    return c.binary && i === 1 ? `【TP】${l}【/TP】` : l; }).join("\n") },
  alerts: { name: "Тревоги", body: () => pickN(ALERTS, num(3, 5)).map(a => `  ! ${pad(a, 28)} [${pick(STATUS)}]`).join("\n") + `\n\n  Последняя проверка: ${M41()}` },
  manifest: { name: "Манифест грузов", body: () => `  КОД      НАИМЕНОВАНИЕ                 КОЛ-ВО\n  ${rule("-").slice(2)}\n` + pickN(ITEMS, num(5, 7)).map(it => `  ${hex()}-${hex(2)}  ${pad(it, 28)} ${num(2, 900)}`).join("\n") },
  orders: { name: "Приказы", body: (c) => [
    `  ПРИКАЗ №${num(100, 999)}: усилить охрану — ${pick(PLACES)}.`,
    `  ПРИКАЗ №${num(100, 999)}: ${pick(["провести перепись", "изъять оружие", "закрыть шлюзы", "доставить пленного"])} до ${M41()}.`,
    c.secret ? `  ПРИКАЗ №${num(100, 999)}: 【B】ликвидировать свидетелей инцидента в ${pick(PLACES).toLowerCase()}.【/B】` : `  ПРИКАЗ №${num(100, 999)}: соблюдать светомаскировку.`,
    "", `  Подпись: ${person(RANKS_MIL)}`].join("\n") },
  diag: { name: "Диагностика духов машин", body: (c) => Array.from({ length: num(5, 7) }, () => {
    const l = `  ${pad(pick(["Плазменный реактор", "Кузнечный пресс", "Сервитор-грузчик", "Вокс-массив", "Ауспекс", "Генератор поля", "Мануфакторный ткацкий станок"]) + " " + hex(2), 30)} ${num(12, 100)}%  ${pick(["ДОВОЛЕН", "РАЗДРАЖЁН", "СПИТ", "ГНЕВАЕТСЯ", "ТРЕБУЕТ ЕЛЕЯ"])}`;
    return c.binary && Math.random() < .3 ? `【TP】${l}【/TP】` : l; }).join("\n") },
  rites: { name: "Обряды и литании", body: (c) => {
    const base = [`  Литания пробуждения — читать трижды перед запуском.`, `  Помазание священным маслом — каждые ${num(3, 12)} смен.`, `  ${pick(LITANIES)}`];
    if (c.scrap) base.push(`  【S】${"ГЛАЗ ОТКРЫТ КРОВЬ ПОМНИТ".repeat(2)}【/S】`);
    if (c.binary) base.push(`  【TP】Протокол ${hex()}: ключ доступа к ядру — ${hex(6)}【/TP】`);
    return base.join("\n"); } },
  vox: { name: "Вокс-перехваты", body: (c) => Array.from({ length: num(4, 6) }, () => `  [${pick(["ЧАСТОТА", "КАНАЛ"])} ${num(100, 999)}.${num(0, 9)}] «…${pick(["противник у южной стены", "нужна эвакуация", "боеприпасы на исходе", "видим огни в небе", "они уже внутри", "не открывайте дверь"])}…» ${c.scrap && Math.random() < .3 ? "【S】шум шум шум【/S】" : ""}`).join("\n") },
  casualties: { name: "Потери", body: () => `  Убито:   ${num(3, 120)}\n  Ранено:  ${num(10, 300)}\n  Пропало: ${num(0, 40)}\n\n` + Array.from({ length: num(3, 5) }, () => `  † ${person(RANKS_MIL)} — ${pick(["пал в бою", "пропал без вести", "казнён комиссаром", "умер от ран"])}`).join("\n") },
  patients: { name: "Пациенты", body: () => Array.from({ length: num(5, 7) }, (_, i) => `  Койка ${String(i + 1).padStart(2, "0")}: ${pad(pick(NAMES) + " " + pick(SURN), 20)} ${pad(pick(DISEASES), 26)} ${pick(["стабилен", "тяжёлый", "изолирован", "скончался"])}`).join("\n") },
  autopsy: { name: "Протоколы вскрытий", body: (c) => [`  Тело №${num(10, 99)}: ${pick(["следы когтей", "ожоги лазером", "кровь отсутствует", "органы заменены аугметикой"])}.`, `  Тело №${num(10, 99)}: ${pick(["причина смерти не установлена", "вторичная мутация", "отравление"])}.`, c.secret ? `  Тело №${num(10, 99)}: 【B】признаки генокрадского заражения. Сообщить Инквизиции.【/B】` : `  Тело №${num(10, 99)}: выдано родственникам.`].join("\n") },
  quarantine: { name: "Карантин", body: () => `  Уровень: ${pick(["ЖЁЛТЫЙ", "ОРАНЖЕВЫЙ", "КРАСНЫЙ", "ЧЁРНЫЙ"])}\n  Изолированы секции: ${pickN(PLACES, 3).join(", ")}\n  Рекомендация: ${pick(["огнемётная санация", "ожидать указаний", "эвакуация запрещена"])}` },
  shipsys: { name: "Системы судна", body: () => ["Плазменный двигатель", "Варп-двигатель", "Поле Геллера", "Пустотные щиты", "Ауспекс", "Жизнеобеспечение"].map(s => `  ${pad(s, 24)} ${String(num(40, 100)).padStart(3)}%  [${pick(STATUS)}]`).join("\n") },
  nav: { name: "Навигация", body: () => `  Текущий курс: ${pick(["Солькарис", "Морос", "Эребан", "Калвара", "Точка Мандевилля"])}\n  Время в варпе: ${num(2, 40)} сут.\n  Навигатор: ${pick(NAMES)} из дома ${pick(SURN)}\n  Аномалии на маршруте: ${num(0, 4)}` },
  tithe: { name: "Десятина", body: () => `  Квота мира: ${pick(["Exactis Prima", "Solutio Tertius", "Decuma Particular", "Aptus Non"])}\n  Отгружено: ${num(40, 110)}% от плана\n  Недоимка: ${num(0, 5000)} т ${pick(["зерна", "руды", "прометия", "рекрутов"])}\n  Следующая отгрузка: ${M41()}` },
  petitions: { name: "Прошения", body: () => Array.from({ length: num(4, 6) }, () => `  №${num(1000, 9999)}  ${pad(pick(NAMES) + " " + pick(SURN), 20)} ${pick(["о пересмотре квоты", "о помиловании", "о жилье", "о пропавшем сыне", "о ереси соседа"])} — ${pick(["ОТКАЗАНО", "НА РАССМОТРЕНИИ", "УДОВЛЕТВОРЕНО", "УТЕРЯНО"])}`).join("\n") },
  cult: { name: "Ковен", body: () => `  【S】КРОВЬ КРОВАВОМУ БОГУ 【/S】\n  Собрание: ${pick(PLACES)}, третий час ночи.\n  Знак: ${pick(["восьмиконечная звезда", "три круга", "глаз в ладони"])}.\n  Посвящённых: ${num(6, 66)}\n  【B】Имя магуса: ${pick(NAMES)} ${pick(SURN)}【/B】` }
};

/**
 * Собрать когитатор по пресету.
 * opts: { preset, title, owner, pages (2..6), secret (bool), password (bool), damaged (bool), security }
 */
export function generateCogitator(opts = {}) {
  const P = COG_PRESETS[opts.preset] || COG_PRESETS.imperial;
  const ctx = { binary: !!P.binary, scrap: !!P.scrap || !!opts.damaged, secret: opts.secret !== false };
  const title = (opts.title || (P.diary ? `ЛИЧНЫЙ КОГИТАТОР ${hex(3)}` : `${P.label} ${hex(3)}`)).toUpperCase();
  const owner = opts.owner || (P.diary ? "ПЕРСОНАЛЬНЫЙ УЗЕЛ" : pick(PLACES));
  const mkPage = (id, name, body, extra = {}) => ({
    id, name, title: name.toUpperCase(), body, color: "", prompt: "ВВЕДИТЕ КОМАНДУ:", links: [], actions: [],
    image: "", input: false, inputMode: "log", inputShared: false, inputText: "", entries: {}, logEntries: [], userLogs: {}, ...extra
  });

  const normOwners = [...new Set([
    ...(Array.isArray(opts.ownerUserIds) ? opts.ownerUserIds : []),
    ...(opts.ownerUserId ? [opts.ownerUserId] : [])
  ].map(s => String(s || "").trim()).filter(Boolean))];
  if (P.diary) {
    const logId = rid();
    const notesId = rid();
    const logBody = [
      banner(title, `// ${owner.toUpperCase()} //`),
      "",
      `  ДУХ МАШИНЫ: ПРОБУЖДЁН   ДАТА: ${M41()}`,
      `  РАЗДЕЛЫ: 【L:${notesId}:1】[1] СВОБОДНЫЙ БЛОКНОТ【/L】`,
      rule("-")
    ].join("\n");
    const notesBody = [
      banner("СВОБОДНЫЙ БЛОКНОТ", `// ${owner.toUpperCase()} //`),
      `  【L:${logId}:0】[0] НАЗАД В ЛЕНТУ ЖУРНАЛА【/L】`,
      rule("-")
    ].join("\n");
    return {
      title,
      theme: { ...P.theme },
      clickableTokens: true,
      ownerUserId: normOwners[0] || "",
      ownerUserIds: normOwners,
      hackedPages: [],
      binaryAccess: { techpriest: true, users: [] },
      security: "open",
      hackable: false,
      preset: "diary",
      password: "",
      corrupted: false,
      damaged: false,
      startPage: logId,
      pages: [
        mkPage(logId, "Лента журнала", logBody, { input: true, inputMode: "log", inputShared: !!opts.inputShared, prompt: "КОМАНДА:" }),
        mkPage(notesId, "Свободный блокнот", notesBody, { input: true, inputMode: "note", inputShared: !!opts.inputShared, prompt: "КОМАНДА:" })
      ]
    };
  }

  const maxSections = Array.isArray(P.sections) && P.sections.length ? P.sections.length : 5;
  const count = Math.max(2, Math.min(maxSections, Number(opts.pages) || 4));
  const sectionKeys = P.sections.slice(0, count);

  const home = { id: rid(), name: "Главное меню" };
  const pages = sectionKeys.map((k, i) => {
    const S = SECTIONS[k];
    return { key: k, id: rid(), name: S.name, cmd: String(i + 1) };
  });
  // Пароль закрывает последний раздел (переход по скрытой команде).
  const pwd = opts.password ? pick(["OMNISSIAH", "AQUILA", "THRONE", "KHAOS", "VIGIL", "ADMIN"]) + num(10, 99) : "";
  const vault = opts.password ? { id: rid(), name: "Закрытый раздел" } : null;

  const menu = pages.map(p => `  【L:${p.id}:${p.cmd}】[${p.cmd}] ${p.name.toUpperCase()}【/L】`).join("\n");
  const homeBody = [
    banner(title, `// ${owner.toUpperCase()} //`),
    "",
    `  ДУХ МАШИНЫ: ${ctx.scrap ? "【S】ОСКВЕРНЁН【/S】" : "ПРОБУЖДЁН"}`,
    `  ДАТА: ${M41()}   УЗЕЛ: ${hex()}-${hex()}`,
    `  ${pick(LITANIES)}`,
    "",
    "  ГЛАВНОЕ МЕНЮ:",
    menu,
    vault ? "  [?] ЗАЩИЩЁННЫЙ РАЗДЕЛ — ВВЕДИТЕ ПАРОЛЬ" : null,
    "",
    rule("-")
  ].filter(l => l != null).join("\n");
  const presetActions = {
    imperial: [
      { id: rid(), type: "sceneDoors", label: "Гермошлюзы сектора", onLabel: "ОТКРЫТЫ", offLabel: "ЗАПЕРТЫ", state: false, locked: true, text: "Команда переведена на приводы переборок сектора." },
      { id: rid(), type: "clue", label: "Выгрузить сводку в чат", locked: false, claimed: false, text: `Узел ${title} (${owner}): обнаружен журнал доступа и маршруты обхода охраны.` }
    ],
    mechanicus: [
      { id: rid(), type: "toggle", label: "Автотурели и протоколы защиты", onLabel: "ОТКЛЮЧЕНЫ", offLabel: "АКТИВНЫ", state: false, locked: true, text: "Машинный дух обороны переведён в режим ожидания." },
      { id: rid(), type: "clue", label: "Считать литанию диагностики", locked: false, claimed: false, text: `Диагностический дамп ${title}: зафиксирован перегрев магистрали и резервный обходной канал.` }
    ],
    military: [
      { id: rid(), type: "alarm", label: "Вокс-сирена боевой тревоги", onLabel: "ТРЕВОГА", offLabel: "ТИШИНА", state: false, locked: false, text: "Внутренние вокс-ретрансляторы передают сигнал общего сбора гарнизона!" },
      { id: rid(), type: "clue", label: "Переслать вокс-перехват", locked: true, claimed: false, text: `Перехват ${title}: зашифрованные координаты эвакуации и позывные штаба.` }
    ],
    medical: [
      { id: rid(), type: "sceneDoors", label: "Карантинный затвор медблока", onLabel: "СНЯТ", offLabel: "ГЕРМЕТИЧЕН", state: false, locked: true, text: "Магнитные замки карантинной зоны переключены через медицинский терминал." },
      { id: rid(), type: "clue", label: "Распечатать медпротокол", locked: false, claimed: false, text: `Выписка медблока ${title}: зафиксирован аномальный токсин и список изолированных лиц.` }
    ],
    ship: [
      { id: rid(), type: "sceneDoors", label: "Переборки палубы", onLabel: "ОТКРЫТЫ", offLabel: "ЗАДРАЕНЫ", state: false, locked: true, text: "Приводы палубных переборок выполнили команду мостика." },
      { id: rid(), type: "clue", label: "Выгрузить навигационный лог", locked: false, claimed: false, text: `Бортжурнал ${title}: последние варп-координаты и отметки об отклонении курса.` }
    ],
    admin: [
      { id: rid(), type: "toggle", label: "Печать допуска архива", onLabel: "СНЯТА", offLabel: "АКТИВНА", state: false, locked: true, text: "Электронная печать Администратума изменена." },
      { id: rid(), type: "clue", label: "Снять выписку реестра", locked: false, claimed: false, text: `Реестр ${title}: учётные номера грузов, должники десятины и адреса складов.` }
    ],
    heretic: [
      { id: rid(), type: "alarm", label: "Варп-маяк и рунический импульс", onLabel: "АКТИВЕН", offLabel: "ПОГАШЕН", state: false, locked: true, text: "Из динамиков когитатора вырывается искажённый скрапкод — поблизости отзывается Эмпирей." },
      { id: rid(), type: "clue", label: "Извлечь осквернённые шифры", locked: true, claimed: false, text: `Тёмный архив ${title}: имена связных культа и время следующего собрания.` }
    ]
  };
  const homeActions = presetActions[opts.preset] || presetActions.imperial;
  const out = [mkPage(home.id, home.name, homeBody, {
    links: vault ? [{ token: "", command: pwd, target: vault.id }] : [],
    actions: homeActions
  })];
  for (const p of pages) {
    const body = `${banner(p.name)}\n\n${SECTIONS[p.key].body(ctx)}\n\n${rule("-")}\n  【L:${home.id}:0】[0] НАЗАД В МЕНЮ【/L】`;
    out.push(mkPage(p.id, p.name, body));
  }
  if (vault) {
    const body = `${banner("ДОСТУП РАЗРЕШЁН", "// УРОВЕНЬ ВЕРМИЛЛИОН //")}\n\n  ${pick(["Координаты тайного склада:", "Истинный хозяин станции:", "Последний приказ перед молчанием:"])}\n  【B】${pick(["Шахта 7, ниже уровня грунтовых вод.", "Магос-Биологис Вейн — предатель.", "Открыть врата и ждать Их прихода."])}【/B】\n\n${rule("-")}\n  【L:${home.id}:0】[0] НАЗАД В МЕНЮ【/L】`;
    out.push(mkPage(vault.id, vault.name, body, { color: P.theme.accent }));
  }

  return {
    title, theme: { ...P.theme }, clickableTokens: true,
    ownerUserId: normOwners[0] || "",
    ownerUserIds: normOwners,
    hackedPages: [],
    binaryAccess: { techpriest: true, users: [] },
    security: opts.security || "mid", hackable: true,
    preset: opts.preset || "imperial", password: pwd,
    corrupted: !!P.scrap, damaged: !!opts.damaged && !P.scrap,
    startPage: home.id, pages: out
  };
}
