// apt2 — вторая склонность навыка (Скл2 из таблицы стр. 57); первая = char.
export const SKILLS_DEF = {
  acrobatics:    { label: "Акробатика",       en: "Acrobatics",      char: "ag",  apt2: "general"    },
  athletics:     { label: "Атлетика",         en: "Athletics",       char: "s",   apt2: "general"    },
  awareness:     { label: "Бдительность",     en: "Awareness",       char: "per", apt2: "fieldcraft" },
  charm:         { label: "Обаяние",          en: "Charm",           char: "fel", apt2: "social"     },
  command:       { label: "Командование",     en: "Command",         char: "fel", apt2: "social"     },
  commerce:      { label: "Коммерция",        en: "Commerce",        char: "int", apt2: "social"     },
  deceive:       { label: "Обман",            en: "Deceive",         char: "fel", apt2: "social"     },
  dodge:         { label: "Уклонение",        en: "Dodge",           char: "ag",  apt2: "defence"    },
  inquiry:       { label: "Дознание",         en: "Inquiry",         char: "fel", apt2: "social"     },
  interrogate:   { label: "Допрос",           en: "Interrogate",     char: "wp",  apt2: "social"     },
  intimidate:    { label: "Запугивание",      en: "Intimidate",      char: "wp",  apt2: "social"     },
  logic:         { label: "Логика",           en: "Logic",           char: "int", apt2: "knowledge"  },
  medicae:       { label: "Медика",           en: "Medicae",         char: "int", apt2: "fieldcraft" },
  parry:         { label: "Парирование",      en: "Parry",           char: "ws",  apt2: "defence"    },
  psyniscience:  { label: "Психонаука",       en: "Psyniscience",    char: "per", apt2: "psyker"     },
  scrutiny:      { label: "Проницательность", en: "Scrutiny",        char: "per", apt2: "general"    },
  security:      { label: "Безопасность",     en: "Security",        char: "int", apt2: "tech"       },
  sleightOfHand: { label: "Ловкость рук",     en: "Sleight of Hand", char: "ag",  apt2: "finesse"    },
  stealth:       { label: "Скрытность",       en: "Stealth",         char: "ag",  apt2: "fieldcraft" },
  survival:      { label: "Выживание",        en: "Survival",        char: "per", apt2: "fieldcraft" },
  techUse:       { label: "Техпользование",   en: "Tech-Use",        char: "int", apt2: "tech"       }
};

export const GROUP_SKILLS_DEF = {
  // Общие знания и Ремесло «всегда Дружественные, даже у Неделимого» (стр. 57-58, 61).
  commonLore:     { label: "Общие знания",     en: "Common Lore",     char: "int", apt2: "general",   alwaysFriendly: true },
  forbiddenLore:  { label: "Запретные знания", en: "Forbidden Lore",  char: "int", apt2: "knowledge" },
  scholasticLore: { label: "Ученые знания",    en: "Scholastic Lore", char: "int", apt2: "knowledge" },
  linguistics:    { label: "Лингвистика",      en: "Linguistics",     char: "int", apt2: "general"   },
  navigation:     { label: "Навигация",        en: "Navigation",      char: "int", apt2: "fieldcraft"},
  operate:        { label: "Управление",       en: "Operate",         char: "ag",  apt2: "fieldcraft"},
  trade:          { label: "Ремесло",          en: "Trade",           char: "int", apt2: "general",   alwaysFriendly: true }
};

// Единый словарь локализации специализаций групповых Навыков (англ. книги → русский).
// Используется мастером создания, выдачей навыков, крафтом, Путями Аэльдари и Завесой.
export const SKILL_SPECIALTY_RU = {
  // Общие знания (Common Lore)
  "adeptus arbites": "Адептус Арбитес",
  "arbites": "Адептус Арбитес",
  "adeptus astra telepathica": "Адептус Астра Телепатика",
  "astra telepathica": "Адептус Астра Телепатика",
  "adeptus administratum": "Администратум",
  "administratum": "Администратум",
  "adeptus ministorum": "Адептус Министорум",
  "archenemy": "Архивраг",
  "chaos": "Хаос",
  "crime": "Преступность",
  "ecclesiarchy": "Экклезиархия",
  "imperial creed": "Имперский Культ",
  "imperial cult": "Имперский Культ",
  "imperial guard": "Имперская Гвардия",
  "imperial fleet": "Имперский Флот",
  "imperial navy": "Имперский Флот",
  "imperium": "Империум",
  "intrigue": "Интрига",
  "militarum tempestus": "Милитарум Темпестус",
  "nobility": "Знать",
  "sump": "Свалки",
  "tech": "Технология",
  "toil": "Труд",
  "war": "Война",
  "industrial worlds": "Промышленные миры",
  "nihilus": "Империум Нихилус",
  "imperium nihilus": "Империум Нихилус",
  "calixis": "Сектор Каликсида",
  "calixis sector": "Сектор Каликсида",
  "nostramo": "Нострамо",
  "craftworld": "Аэльдари (Миры-Корабли)",
  "craftworld aeldari": "Аэльдари (Миры-Корабли)",
  "exodites": "Экзодиты",
  "kionash": "Кьонаш",
  "orthos": "Ортос",
  "fian": "Фиан",
  "ynnari": "Иннари",
  "necron dynasties": "Династии Некронов",
  "triarch code": "Кодекс Триархии",
  // Запретные знания (Forbidden Lore)
  "astartes": "Астартес",
  "adeptus astartes": "Астартес",
  "astartes implants": "Импланты Астартес",
  "archeotech": "Археотех",
  "bonesinger": "Костопевцы",
  "codex astartes": "Кодекс Астартес",
  "daemon": "Демоны",
  "daemons": "Демоны",
  "followers of chaos": "Последователи Хаоса",
  "genetics": "Генетика",
  "genestealer": "Генокрады",
  "heresy": "Ересь",
  "horus heresy": "Ересь Хоруса",
  "long war": "Долгая Война",
  "horus heresy and long war": "Ересь Хоруса и Долгая Война",
  "inquisition": "Инквизиция",
  "mechanicum": "Механикум",
  "mechanicus": "Механикум",
  "adeptus mechanicus": "Адептус Механикум",
  "adeptus mechanicum": "Адептус Механикум",
  "mon-keigh": "Мон-Кей",
  "mon–keigh": "Мон-Кей",
  "mutants": "Мутанты",
  "navigators": "Навигаторы",
  "pirates": "Пираты",
  "psykers": "Псайкеры",
  "sai'lanthresh": "Саи'лантреш",
  "sercambelach": "СеркамБелах",
  "sercambleach": "СеркамБелах",
  "underworld": "Преступный мир",
  "warp": "Варп",
  "warp, daemons and psykers": "Варп, Демоны и Псайкеры",
  "xenobiology": "Ксенобиология",
  "xenology": "Ксенобиология",
  "xenos": "Ксеносы",
  "xenos occult": "Ксено-Оккультизм",
  "xenos: necrontyr": "Ксеносы: Некронтир",
  "xenos: necron": "Ксеносы (Некроны / Некронтир)",
  "xenos (necron)": "Ксеносы (Некроны / Некронтир)",
  "xenos (necrons)": "Ксеносы (Некроны / Некронтир)",
  "xenos (eldar)": "Ксеносы (Аэльдари)",
  "xenos (aeldari)": "Ксеносы (Аэльдари)",
  "xenos: aeldari": "Ксеносы (Аэльдари)",
  "xenos (drukhari)": "Ксеносы (Друкхари)",
  "xenos (ork)": "Ксеносы (Орки)",
  "xenos (orks)": "Ксеносы (Орки)",
  "xenos (tau)": "Ксеносы (Тау)",
  "xenos (tyranid)": "Ксеносы (Тираниды)",
  "xenos (tyranids)": "Ксеносы (Тираниды)",
  "xenos (genestealer)": "Ксеносы (Генокрады)",
  "xenos (kroot)": "Ксеносы (Круты)",
  "xenos (vespid)": "Ксеносы (Веспиды)",
  "xenos (demiurge)": "Ксеносы (Демиурги)",
  "xenos (k'nib)": "Ксеносы (К'Ниб)",
  "xenos (hrud)": "Ксеносы (Хруды)",
  "xenos (rak'gol)": "Ксеносы (Рак'Голы)",
  "xenos (all)": "Ксеносы (Все)",
  "necron": "Некроны",
  "necrons": "Некроны",
  "c'tan": "К'Тан",
  "c’tan": "К'Тан",
  "ctan": "К'Тан",
  "tyranid": "Тираниды",
  "tyranids": "Тираниды",
  "ork": "Орки",
  "orks": "Орки",
  "tau": "Тау",
  "kroot": "Круты",
  "vespid": "Веспиды",
  "demiurge": "Демиурги",
  "k'nib": "К'Ниб",
  "hrud": "Хруды",
  "rak'gol": "Рак'Голы",
  "aspect": "Аспекты",
  "warp spiders": "Варп-Пауки",
  "howling banshees": "Воющие Баньши",
  "striking scorpions": "Жалящие Скорпионы",
  "dire avengers": "Зловещие Мстители",
  "golden raptors": "Золотые Рапторы",
  "fire dragons": "Огненные Драконы",
  "crimson hunters": "Орлиные Пилоты",
  "swooping hawks": "Пикирующие Ястребы",
  "shining spears": "Сверкающие Копья",
  "coiled serpents": "Свёрнутые Змеи",
  "dark reapers": "Тёмные Жнецы",
  "shadow spectres": "Теневые Фантомы",
  "black talons": "Чёрные Когти",
  // Ученые знания (Scholastic Lore)
  "astromancy": "Астромантия",
  "beasts": "Звери",
  "bureaucracy": "Бюрократия",
  "chymistry": "Химия",
  "cryptology": "Криптология",
  "eldar occult": "Эльдарский Оккультизм",
  "heraldry": "Геральдика",
  "heralady": "Геральдика",
  "judgement": "Правосудие",
  "legend": "Легенды",
  "legends": "Легенды",
  "navis nobilite": "Навис Нобилитэ",
  "numerology": "Нумерология",
  "occult": "Оккультизм",
  "philosophy": "Философия",
  "tactica": "Тактика",
  "tactica imperialis": "Тактика Империалис",
  "cryptek arts": "Искусства Криптеков",
  "tactica necrontyr": "Тактика Некронтир",
  "noctilith engineering": "Инженерия Ноктилита",
  // Лингвистика (Linguistics)
  "low gothic": "Низкий Готик",
  "high gothic": "Высокий Готик",
  "binary": "Бинарный Кант",
  "binary cant": "Бинарный Кант",
  "battle cant": "Боевой Язык",
  "battle kant": "Боевой Язык",
  "sororitas batte cant": "Боевой Язык Сороритас",
  "sororitas battle cant": "Боевой Язык Сороритас",
  "thoughtmark": "Мыслезнак",
  "thoughtmark / мыслезнак": "Мыслезнак",
  "chaos glyphs": "Глифы Хаоса",
  "true tongue": "Истинный Язык",
  "sign language": "Язык жестов",
  "necrontyr glyphs": "Глифы Некронтир",
  "chemosan": "Хемосан",
  "olympian": "Олимпийский",
  "khorchin": "Хорчин",
  "fenrisian": "Фенрисийский",
  "nocturnal": "Ноктюрн",
  "nocturne": "Ноктюрн",
  "nostraman": "Нострамский",
  "colchisian": "Колхидский",
  "cthonian": "Хтонианский",
  "orkish": "Орочий",
  "druchii": "Друкхари",
  "drukhari": "Друкхари",
  "aeldari": "Аэльдари",
  "eldar": "Эльдар",
  "corsair": "Корсар",
  "exodite": "Экзодиты",
  "harlequins": "Арлекины",
  "lameldannar": "ЛамЭлданнар",
  "lameldannar aeldari": "ЛамЭлданнар (Аэльдари)",
  "lameldannar (aeldari)": "ЛамЭлданнар (Аэльдари)",
  "lameldannar old": "ЛамЭлданнар (Древний)",
  "lameldannar (old)": "ЛамЭлданнар (Древний)",
  "eldannar (old)": "ЛамЭлданнар (Древний)",
  "lameldannar druchii": "ЛамЭлданнар (Друкхари)",
  "lameldannar (druchii)": "ЛамЭлданнар (Друкхари)",
  "lameldannar corsair": "ЛамЭлданнар (Корсары)",
  "lameldannar (corsair)": "ЛамЭлданнар (Корсары)",
  "lameldannar exodite": "ЛамЭлданнар (Экзодиты)",
  "lameldannar (exodite)": "ЛамЭлданнар (Экзодиты)",
  "lameldannar harlequins": "ЛамЭлданнар (Арлекины)",
  "lameldannar (harlequins)": "ЛамЭлданнар (Арлекины)",
  "lambruith": "Ламбруитх",
  "rillietann": "Риллиетанн",
  "sslyth language": "Язык Сслитов",
  // Навигация и Управление (Navigation / Operate)
  "surface": "Поверхность",
  "stellar": "Звёздная",
  "webway": "Паутина",
  "aeronautica": "Авиа",
  "void": "Космос",
  "voidship": "Космос",
  "voideship": "Космос",
  "voidships": "Космос",
  "skyboard": "Скайборд",
  // Ремесло (Trade)
  "archaeologist": "Археолог",
  "architect": "Архитектор",
  "armourer": "Бронник",
  "astrographer": "Астрограф",
  "calligraphy": "Каллиграф",
  "carpenter": "Плотник",
  "chymist": "Химик",
  "cook": "Повар",
  "dance": "Танцор",
  "dancer": "Танцор",
  "earthworks": "Земляные работы",
  "engineer": "Инженер",
  "farmer": "Фермер",
  "instructor": "Наставник",
  "jeweler": "Ювелир",
  "linguist": "Лингвист",
  "mason": "Каменщик",
  "musician": "Музыкант",
  "painter": "Художник",
  "remembrance": "Летописец",
  "remembrancer": "Летописец",
  "scrimshawer": "Резчик по кости",
  "shipwright": "Корабел",
  "soothsayer": "Прорицатель",
  "stylist": "Стилист",
  "tailor": "Портной",
  "technomat": "Техномат",
  "voidfarer": "Космоход",
  "weaponsmith": "Оружейник",
  "necrodermis": "Некродермис"
};

const _normSpec = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();

// Обратный индекс: нормализованное русское имя → набор английских ключей (для формул и сверки).
export const SKILL_SPECIALTY_EN = new Map();
for (const [en, ru] of Object.entries(SKILL_SPECIALTY_RU)) {
  const rk = _normSpec(ru);
  let set = SKILL_SPECIALTY_EN.get(rk);
  if (!set) { set = new Set(); SKILL_SPECIALTY_EN.set(rk, set); }
  set.add(en);
}

/** Перевод специализации группового Навыка на русский (сохраняя пользовательские названия). */
export function ruSpecialty(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const k = _normSpec(s);
  if (SKILL_SPECIALTY_RU[k]) return SKILL_SPECIALTY_RU[k];
  // Запись вида «Xenos: 1 раса на выбор» → «Ксеносы: 1 раса на выбор»
  const xenosColon = s.match(/^Xenos\s*:\s*(.+)$/i);
  if (xenosColon) return `Ксеносы: ${ruSpecialty(xenosColon[1])}`;
  // Составные записи через « + »: «High Gothic + 2 чужих языка» → «Высокий Готик + 2 чужих языка»
  if (/\s+\+\s+/.test(s)) {
    return s.split(/\s+\+\s+/).map(p => ruSpecialty(p)).join(" + ");
  }
  // Подзаголовок через длинное/короткое тире: «Underworld — тёмные палубы» → «Преступный мир — тёмные палубы»
  const dashM = s.match(/^(.+?)\s+([—–-])\s+(.+)$/);
  if (dashM) {
    const headRu = SKILL_SPECIALTY_RU[_normSpec(dashM[1])];
    if (headRu) return `${headRu} ${dashM[2]} ${dashM[3].trim()}`;
  }
  // Составные записи вида «Armourer и Weaponsmith» / «Psykers & Warp»
  if (/\s+(?:и|&)\s+/i.test(s) && !/^horus heresy and long war$/i.test(k) && !/^warp, daemons and psykers$/i.test(k)) {
    return s.split(/\s+(?:и|&)\s+/i).map(p => ruSpecialty(p)).join(" и ");
  }
  return s;
}

/** Точный канонический набор (RU + EN алиасы) для одной специализации БЕЗ расщепления скобок. */
function _specExactSet(raw) {
  const set = new Set();
  const s = String(raw || "").trim();
  if (!s) return set;
  const n = _normSpec(s);
  if (n) set.add(n);
  const r = _normSpec(ruSpecialty(s));
  if (r) {
    set.add(r);
    const enSet = SKILL_SPECIALTY_EN.get(r);
    if (enSet) for (const en of enSet) set.add(en);
  }
  const directEn = SKILL_SPECIALTY_EN.get(n);
  if (directEn) for (const en of directEn) set.add(en);
  return set;
}

/** Разбивает строку ТОЛЬКО по верхнеуровневым разделителям составной специализации (вне скобок). */
function _splitCompositeTopLevel(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      if (ch === "," || ch === ";" || ch === "&") {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        continue;
      }
      const conj = s.slice(i).match(/^\s+(?:и|and)\s+/i);
      if (conj) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        i += conj[0].length - 1;
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Тождественны ли две специализации с учётом RU↔EN алиасов (БЕЗ слияния разных «Ксеносы (Орки)» и
 * «Ксеносы (Аэльдари)», разных диалектов «ЛамЭлданнар (...)» или составного «Варп, Демоны и Псайкеры»
 * с одиночным «Варп»). Используется при дедупликации и выдаче навыков.
 */
export function specialtySame(a, b) {
  const setA = _specExactSet(a);
  const setB = _specExactSet(b);
  if (!setA.size || !setB.size) return false;
  for (const tok of setB) if (setA.has(tok)) return true;
  return false;
}

/**
 * Покрывает ли специализация на листе (have) требуемую (want) — работает в обе стороны для RU↔EN
 * («Оружейник» ↔ «Weaponsmith») и в одну сторону для составных знаний («Варп, Демоны и Псайкеры»
 * покрывает «Варп», «Преступный мир — тёмные палубы» покрывает «Преступный мир»), но НЕ склеивает
 * разные расы «Ксеносы (Орки)» vs «Ксеносы (Аэльдари)» и диалекты «ЛамЭлданнар (...)».
 */
export function specialtyMatches(have, want) {
  if (specialtySame(have, want)) return true;
  const sHave = String(have || "").trim();
  const sWant = String(want || "").trim();
  if (!sHave || !sWant) return false;
  // Составное знание на листе покрывает каждую свою часть (вне скобок).
  const compParts = _splitCompositeTopLevel(sHave);
  if (compParts.length > 1 && compParts.some(p => specialtySame(p, sWant))) return true;
  // Подзаголовок через тире («Преступный мир — тёмные палубы») покрывает базовое знание («Преступный мир»).
  const dashM = sHave.match(/^(.+?)\s+[—–-]\s+.+$/);
  if (dashM && specialtySame(dashM[1], sWant)) return true;
  return false;
}

// Полный структурированный каталог специализаций групповых Навыков из DoomBC Core (стр. 58–61)
// и всех подключённых книг (Книга Трона, Liber Noctis, Книга Аэльдари и Ответвления, Легионы).
// Поля: name (RU), en (оригинал), hint (краткое описание из книги), char (рекомендуемая Х-ка, если отлична от базы группы).
export const GROUP_SKILL_CATALOG = {
  commonLore: [
    {
      section: "Корбук DoomBC (стр. 58)",
      items: [
        { name: "Адептус Арбитес",          en: "Adeptus Arbites",          hint: "Структура, жаргон и законы Адептус Арбитес и имперского правосудия." },
        { name: "Адептус Астра Телепатика", en: "Adeptus Astra Telepathica", hint: "Вербовка и обучение псайкеров, работа Астропатов и Чёрных Кораблей." },
        { name: "Администратум",            en: "Administratum",            hint: "Структура, процедуры, традиции и диктаты имперской бюрократии." },
        { name: "Архивраг",                 en: "Archenemy",                hint: "Стереотипные имперские знания о Хаосе, культах и армиях предателей." },
        { name: "Война",                    en: "War",                      hint: "Войска, оружие, техника и типовая тактика воюющих сторон 41-го тысячелетия." },
        { name: "Империум",                 en: "Imperium",                 hint: "Астрография, сегментумы, сектора, идеология и повседневная жизнь Империума." },
        { name: "Имперская Гвардия",        en: "Imperial Guard",           hint: "Ранги, полки, рекрутские миры, известные битвы и матчасть Астра Милитарум." },
        { name: "Имперский Культ",          en: "Imperial Creed",           hint: "Молитвы, литании, праздники и посты официальной веры Империума." },
        { name: "Имперский Флот",           en: "Imperial Fleet",           hint: "Структура, корабли, порты, ранги и адмиралы Имперского Военного Флота." },
        { name: "Интрига",                  en: "Intrigue",                 hint: "Подковёрная борьба, шпионаж и политика верхов знати, офицеров и придворных." },
        { name: "Преступность",             en: "Crime",                    hint: "Обычаи, жаргон и уклад воров, убийц и контрабандистов на уровне улиц." },
        { name: "Свалки",                   en: "Sump",                     hint: "Нижние уровни ульев, пустоши, тёмные палубы кораблей и изгои, живущие там." },
        { name: "Технология",               en: "Tech",                     hint: "Гражданские технологии, повседневные ритуалы и литании обращения с машинами." },
        { name: "Труд",                     en: "Toil",                     hint: "Обычаи, жаргон и иерархия рабочих мануфакторумов, шахт и тяжёлых производств." },
        { name: "Хаос",                     en: "Chaos",                    hint: "Культы, боги, обычаи и банды Хаоса с точки зрения самих культистов." },
        { name: "Экклезиархия",             en: "Ecclesiarchy",             hint: "Внешнее устройство Адептус Министорум и роль церкви в обществе." }
      ]
    },
    {
      section: "Книга Трона, Liber Noctis и Регионы",
      items: [
        { name: "Адептус Министорум",       en: "Adeptus Ministorum",       hint: "Книга Трона: иерархия, епархии, ордены и духовенство Министорума." },
        { name: "Знать",                    en: "Nobility",                 hint: "Книга Трона: аристократические дома, этикет, титулы и династии шпилей." },
        { name: "Милитарум Темпестус",      en: "Militarum Tempestus",      hint: "Книга Трона: Схола Прогениум, отпрыски Темпестус, их доктрины и полки." },
        { name: "Преступный мир",           en: "Underworld",               hint: "Книга Трона / Liber Noctis / Холодный Торговец: теневые сети, картели и тёмные палубы." },
        { name: "Адептус Механикум",        en: "Adeptus Mechanicus",       hint: "Общее представление о мирах-кузницах, техножрецах и их мануфакториях." },
        { name: "Промышленные миры",        en: "Industrial Worlds",        hint: "Liber Noctis: шахтёрские и заводские миры, производственные гильдии и смены." },
        { name: "Империум Нихилус",         en: "Imperium Nihilus",         hint: "Регион: тёмная сторона Великого Разлома и оторванные сектора." },
        { name: "Сектор Каликсида",         en: "Calixis Sector",           hint: "Регион: значимые миры, ордены, дома и расклады сектора Каликсида." },
        { name: "Нострамо",                 en: "Nostramo",                 hint: "Liber Noctis: обычаи, преступные кланы и наследие погибшего Нострамо." },
        { name: "Ноктюрн",                  en: "Nocturne",                 hint: "Легионы: вулканические города, Культ Прометея и ремёсла Ноктюрна." }
      ]
    },
    {
      section: "Аэльдари, Друкхари и Иннари",
      items: [
        { name: "Аэльдари (Миры-Корабли)",  en: "Craftworld Aeldari",       hint: "Книга Аэльдари: уклад Искусственных Миров, Пути и повседневность асуриани." },
        { name: "Друкхари",                 en: "Druchii",                  hint: "Книга Аэльдари: кабалы, культы ведьм, гомункулы и нравы Комморрага." },
        { name: "Экзодиты",                 en: "Exodite",                  hint: "Книга Аэльдари: кланы Девственных Миров, Мировые Духи и всадники." },
        { name: "Иннари",                   en: "Ynnari",                   hint: "Книга Аэльдари: культ Иннеада, Шепчущий Бог и объединённые воинства." },
        { name: "Кьонаш",                   en: "Kionash",                  hint: "Книга Аэльдари: строение и история Миров-Кораблей, войска и Воинские Аспекты." },
        { name: "Ортос",                    en: "Orthos",                   hint: "Книга Аэльдари: боги пантеона, мифы, легенды, Лорды-Фениксы и древние герои." },
        { name: "Фиан",                     en: "Fian",                     hint: "Книга Аэльдари: котерии Корсаров, вольные капитаны и тайные гавани." },
        { name: "Риллиетанн",               en: "Rillietann",               hint: "Книга Аэльдари: труппы Арлекинов, мистерии и служение Смеющемуся Богу." },
        { name: "Саи'лантреш",              en: "Sai'lanthresh",            hint: "Книга Аэльдари: память о Грехопадении и природе Та-Что-Жаждет." }
      ]
    },
    {
      section: "Некроны (Liber Aeternum)",
      items: [
        { name: "Некроны",                  en: "Necrons",                  hint: "Liber Aeternum: повседневность, некродермис и гробницы Бесконечной Империи." },
        { name: "Династии Некронов",        en: "Necron Dynasties",         hint: "Liber Aeternum: история Бесконечной Империи, геральдика, этикет и политика дворов." },
        { name: "Кодекс Триархии",          en: "Triarch Code",             hint: "Liber Aeternum: Кодекс Благородной Войны, законы Триархии и дуэльные ритуалы." }
      ]
    }
  ],

  forbiddenLore: [
    {
      section: "Корбук DoomBC (стр. 58)",
      items: [
        { name: "Археотех",                 en: "Archeotech",               hint: "Утраченные технологии Тёмной Эры, реликвии и древние механизмы." },
        { name: "Астартес",                 en: "Astartes",                 hint: "Ордена Космодесанта, их традиции; заменяет Tech-Use для снаряжения Легиона." },
        { name: "Варп",                     en: "Warp",                     hint: "Природа Имматериума, варп-перелёты и основа колдовских Ритуалов." },
        { name: "Варп, Демоны и Псайкеры",  en: "Warp, Daemons and Psykers", hint: "Комбинированный навык вместо всех трёх (доступен только Псайкерам)." },
        { name: "Демоны",                   en: "Daemons",                  hint: "Существа Имматериума, Истинные Имена и Ритуалы Демонологии." },
        { name: "Ересь",                    en: "Heresy",                   hint: "Еретические культы, философия и ритуалы (покровительство Нургла)." },
        { name: "Ересь Хоруса и Долгая Война", en: "Horus Heresy and Long War", hint: "История Ереси Хоруса и десятитысячелетней Долгой Войны." },
        { name: "Импланты Астартес",        en: "Astartes Implants",        hint: "Физиология Космодесанта и геносемя; операции Medicae над Астартес." },
        { name: "Инквизиция",               en: "Inquisition",              hint: "Устройство Священных Ордосов, методы инквизиторов и их аколитов." },
        { name: "Кодекс Астартес",          en: "Codex Astartes",           hint: "Тактика, стратегия и организация лояльных орденов Космодесанта." },
        { name: "Ксенобиология",            en: "Xenobiology",              hint: "Анатомия и физиология ксеносов; для Medicae и Interrogate над ксеносами." },
        { name: "Ксено-Оккультизм",         en: "Xenos Occult",             hint: "Оккультные практики, особые психосилы и ритуалы рас ксеносов." },
        { name: "Ксеносы",                  en: "Xenos",                    hint: "Общие запретные сведения о нечеловеческих расах Галактики." },
        { name: "Механикум",                en: "Mechanicum",               hint: "Тайная иерархия, философия, Универсальные Законы и ритуалы Бога-Машины." },
        { name: "Мутанты",                  en: "Mutants",                  hint: "Стабильные и нестабильные мутации от токсинов, радиации и Варпа." },
        { name: "Навигаторы",               en: "Navigators",               hint: "Тайны домов Навис Нобилитэ, их мутации и евгенические программы." },
        { name: "Пираты",                   en: "Pirates",                  hint: "Имперские ренегаты, рейдеры Хаоса, Фрибутьеры и корсары на торговых путях." },
        { name: "Последователи Хаоса",      en: "Followers of Chaos",       hint: "Значимые культы, варбанды, лидеры и течения Хаоса в регионе." },
        { name: "Преступный мир",           en: "Underworld",               hint: "Криминальные синдикаты, картели, теневые сделки и внедрение в них." },
        { name: "Псайкеры",                 en: "Psykers",                  hint: "Психосилы, дисциплины, Феномены и Прорывы Варпа." }
      ]
    },
    {
      section: "Ксеносы по расам (Корбук и книги)",
      items: [
        { name: "Ксеносы (Аэльдари)",           en: "Xenos (Eldar)",       hint: "Культура, войска и технологии Искусственных Миров Аэльдари." },
        { name: "Ксеносы (Друкхари)",           en: "Xenos (Drukhari)",    hint: "Тёмный Город Комморраг, рейдеры, яды и обычаи Друкхари." },
        { name: "Ксеносы (Орки)",               en: "Xenos (Ork)",         hint: "Кланы, ВАААГХ!, споровая биология и «техника» зеленокожих." },
        { name: "Ксеносы (Некроны / Некронтир)", en: "Xenos (Necron)",     hint: "Династии, гробницы, живой металл и древняя история Некронтир." },
        { name: "Ксеносы (Тау)",                en: "Xenos (Tau)",         hint: "Касты, Высшее Благо, боевые скафандры и экспансия Империи Тау." },
        { name: "Ксеносы (Тираниды)",           en: "Xenos (Tyranid)",     hint: "Флоты-ульи, биоформы, синапс и Тень в Варпе." },
        { name: "Ксеносы (Генокрады)",          en: "Xenos (Genestealer)", hint: "Культы Генокрадов, циклы поколений, патриархи и заражение миров." },
        { name: "Ксеносы (Круты)",              en: "Xenos (Kroot)",       hint: "Кровные узы, формирователи, наёмники и эволюционная диета Крутов." },
        { name: "Ксеносы (Веспиды)",            en: "Xenos (Vespid)",      hint: "Жалокрылы, кристаллическое оружие и ульи Веспидов." },
        { name: "Ксеносы (Демиурги)",           en: "Xenos (Demiurge)",    hint: "Пустотные братства, торговые союзы и добывающие ковчеги Демиургов." },
        { name: "Ксеносы (К'Ниб)",              en: "Xenos (K'Nib)",       hint: "Агрессивные десятиногие ксеносы и их хищные налёты." },
        { name: "Ксеносы (Хруды)",              en: "Xenos (Hrud)",        hint: "Ночные скитальцы, энтропийные поля старения и миграции Хрудов." },
        { name: "Ксеносы (Рак'Голы)",           en: "Xenos (Rak'Gol)",     hint: "Радиоактивные пустотные мародёры и их примитивно-жестокие корабли." }
      ]
    },
    {
      section: "Книга Аэльдари и Расширения",
      items: [
        { name: "Аспекты",                  en: "Aspect",                   hint: "Книга Аэльдари: учение Храмов Воинских Аспектов и Экзархов." },
        { name: "Костопевцы",               en: "Bonesinger",               hint: "Книга Аэльдари: пение психокости, строительство и ремонт артефактов." },
        { name: "Империум",                 en: "Imperium",                 hint: "Книга Аэльдари: запретное для ксеносов знание об устройстве Империума." },
        { name: "Мон-Кей",                  en: "Mon-Keigh",                hint: "Книга Аэльдари: психология, слабости и культура человечества." },
        { name: "СеркамБелах",              en: "SercamBelach",             hint: "Книга Аэльдари: строение Паутины, врата, тайные тропы и стратегическая навигация." },
        { name: "Риллиетанн",               en: "Rillietann",               hint: "Книга Аэльдари: Чёрная Библиотека и сокровенные тайны Арлекинов." },
        { name: "Эльдарский Оккультизм",    en: "Eldar Occult",             hint: "Книга Трона / Легионы: рунная магия, камни душ и ритуалы аэльдари." },
        { name: "Генетика",                 en: "Genetics",                 hint: "Апотекарион / Гомункулы: глубинная биоинженерия, клоны и химерные спайки." },
        { name: "К'Тан",                    en: "C'tan",                    hint: "Liber Aeternum: природа Звёздных Богов, Тессеракты и силы Осколков К'Тан." }
      ]
    },
    {
      section: "Воинские Аспекты Аэльдари (Ответвления)",
      items: [
        { name: "Варп-Пауки",               en: "Warp Spiders",             hint: "Аспект: варп-прыжки, паутинные плетения и доктрина Варп-Пауков." },
        { name: "Воющие Баньши",            en: "Howling Banshees",         hint: "Аспект: психозвуковые маски, акробатика клинка и традиции Баньши." },
        { name: "Жалящие Скорпионы",        en: "Striking Scorpions",       hint: "Аспект: скрытная охота, мандибластеры и жестокий ближний бой." },
        { name: "Зловещие Мстители",        en: "Dire Avengers",            hint: "Аспект: дисциплина обороны, катапульты и благородная тактика Азурмена." },
        { name: "Золотые Рапторы",          en: "Golden Raptors",           hint: "Аспект (Ответвления): редкий храм воздушных охотников." },
        { name: "Огненные Драконы",         en: "Fire Dragons",             hint: "Аспект: испепеление бронированной техники и мельта-доктрина." },
        { name: "Орлиные Пилоты",           en: "Crimson Hunters",          hint: "Аспект: пилотирование истребителей и воздушное превосходство." },
        { name: "Пикирующие Ястребы",       en: "Swooping Hawks",           hint: "Аспект: крылатые штурмы, гранатомёты и манёвры в небе." },
        { name: "Сверкающие Копья",         en: "Shining Spears",           hint: "Аспект: джетбайки, лазерные копья и стремительные натиски." },
        { name: "Свёрнутые Змеи",           en: "Coiled Serpents",          hint: "Аспект (Ответвления): засады, яды и молниеносные выпады." },
        { name: "Тёмные Жнецы",             en: "Dark Reapers",             hint: "Аспект: тяжёлое ракетное вооружение и методичное уничтожение целей." },
        { name: "Теневые Фантомы",          en: "Shadow Spectres",          hint: "Аспект: голополя, призменные винтовки и удары из невидимости." },
        { name: "Чёрные Когти",             en: "Black Talons",             hint: "Аспект (Ответвления): ночные удары и парные клинки." }
      ]
    }
  ],

  scholasticLore: [
    {
      section: "Корбук DoomBC (стр. 60)",
      items: [
        { name: "Астромантия",              en: "Astromancy",               hint: "Звёзды, созвездия, астрономические приборы и звёздная ориентация." },
        { name: "Бюрократия",               en: "Bureaucracy",              hint: "Формы, регламенты и лабиринты бумажного делопроизводства Администратума." },
        { name: "Геральдика",               en: "Heraldry",                 hint: "Гербы, знамёна, символика орденов, домов и значение геральдических знаков." },
        { name: "Звери",                    en: "Beasts",                   hint: "Физиология, повадки и классификация неразумной фауны Галактики." },
        { name: "Имперский Культ",          en: "Imperial Creed",           hint: "Глубинная теология, догматика и тексты имперских ритуалов." },
        { name: "Криптология",              en: "Cryptology",               hint: "Сложные шифры, коды, их составление и дешифровка." },
        { name: "Легенды",                  en: "Legend",                   hint: "Великие эпохи: Тёмная Эра, Крестовый Поход, Ересь Хоруса, Эпоха Отступничества." },
        { name: "Навис Нобилитэ",           en: "Navis Nobilite",           hint: "Родословные, контракты, политика и история великих домов Навигаторов." },
        { name: "Нумерология",              en: "Numerology",               hint: "Мистическая сила чисел, сакральных формул и синергий в ритуалах." },
        { name: "Оккультизм",               en: "Occult",                   hint: "Принципы ритуалистики, мистицизма и создания Рунических Вязей." },
        { name: "Правосудие",               en: "Judgement",                hint: "Лекс Империалис, локальные своды законов, судопроизводство и кары." },
        { name: "Тактика Империалис",       en: "Tactica Imperialis",       hint: "Военная наука, логистика, стратегия и планирование операций Империума." },
        { name: "Философия",                en: "Philosophy",               hint: "Теория бытия, логика спора, дебаты и интеллектуальное убеждение." },
        { name: "Химия",                    en: "Chymistry",                hint: "Реагенты, яды, стимуляторы, взрывчатка и сплавы (крафт с Medicae/Tech-Use)." }
      ]
    },
    {
      section: "Книга Трона и Аэльдари",
      items: [
        { name: "Эльдарский Оккультизм",    en: "Eldar Occult",             hint: "Книга Аэльдари: руническая традиция, психокость и мистические ритуалы." },
        { name: "Ксенобиология",            en: "Xenobiology",              hint: "Книга Трона: академическое изучение ксено-организмов в ордосах и магосатах." },
        { name: "Тактика",                  en: "Tactica",                  hint: "Книга Аэльдари: военные доктрины, манёвры и командное искусство." }
      ]
    },
    {
      section: "Некроны (Liber Aeternum)",
      items: [
        { name: "Искусства Криптеков",      en: "Cryptek Arts",             hint: "Liber Aeternum: гипернаука Конклавов, Некросфера и 7 дисциплин Криптекологии." },
        { name: "Тактика Некронтир",        en: "Tactica Necrontyr",        hint: "Liber Aeternum: военная доктрина Войны в Небесах, фаланги и Командные Протоколы." },
        { name: "Инженерия Ноктилита",      en: "Noctilith Engineering",    hint: "Liber Aeternum: свойства Чёрного Камня, полярность полей, Пилоны и матрицы Парии." }
      ]
    }
  ],

  linguistics: [
    {
      section: "Корбук DoomBC (стр. 59)",
      items: [
        { name: "Низкий Готик",             en: "Low Gothic",               hint: "Общий разговорный язык Империума и его многочисленные диалекты." },
        { name: "Высокий Готик",            en: "High Gothic",              hint: "Язык учёных, знати, Администратума, Инквизиции и литургии." },
        { name: "Бинарный Кант",            en: "Binary Cant",              hint: "Тайный машинный язык Механикум (речь требует имплантов Механикум)." },
        { name: "Боевой Язык",              en: "Battle Cant",              hint: "Тактический шифрованный жаргон ордена, полка, дома или варбанды." },
        { name: "Глифы Хаоса",              en: "Chaos Glyphs",             hint: "Алфавит на основе Колхидских рун для оккультных текстов Хаоса." },
        { name: "Истинный Язык",            en: "True Tongue",              hint: "Язык демонов Имматериума; необходим для многих тёмных Ритуалов." }
      ]
    },
    {
      section: "Книга Трона, Легионы и Liber Noctis",
      items: [
        { name: "Мыслезнак",                en: "Thoughtmark",              hint: "Книга Трона: беззвучный язык жестов и символов Сестёр Безмолвия." },
        { name: "Боевой Язык Сороритас",    en: "Sororitas Battle Cant",    hint: "Книга Трона: тактические коды и литургические сигналы Адепта Сороритас." },
        { name: "Язык жестов",              en: "Sign Language",            hint: "Беззвучное общение руками в разведке, вакууме или под покровом тьмы." },
        { name: "Нострамский",              en: "Nostraman",                hint: "Liber Noctis: язык и руны Нострамо, родная речь Повелителей Ночи." },
        { name: "Хемосан",                  en: "Chemosan",                 hint: "Легионы: утончённый диалект Хемоса (Дети Императора)." },
        { name: "Олимпийский",              en: "Olympian",                 hint: "Легионы: язык Олимпии (Железные Воины)." },
        { name: "Хорчин",                   en: "Khorchin",                 hint: "Легионы: степное наречие Чогориса (Белые Шрамы)." },
        { name: "Фенрисийский",             en: "Fenrisian",                hint: "Легионы: язык и руны Фенриса (Космические Волки)." },
        { name: "Ноктюрн",                  en: "Nocturnal",                hint: "Легионы: наречие и руны кузнецов Ноктюрна (Саламандры)." },
        { name: "Колхидский",               en: "Colchisian",               hint: "Легионы: древнее письмо Колхиды (Несущие Слово)." },
        { name: "Хтонианский",              en: "Cthonian",                 hint: "Легионы: бандитский жаргон и руны Хтонии (Сыны Хоруса)." }
      ]
    },
    {
      section: "Аэльдари и Ксеносы",
      items: [
        { name: "ЛамЭлданнар",              en: "LamEldannar",              hint: "Книга Аэльдари: общий возвышенный язык всех ветвей Аэльдари." },
        { name: "ЛамЭлданнар (Аэльдари)",   en: "LamEldannar (Aeldari)",    hint: "Диалект и поэтический строй Искусственных Миров." },
        { name: "ЛамЭлданнар (Древний)",    en: "LamEldannar (Old)",        hint: "Архаичный язык времён Империи Аэльдари до Грехопадения." },
        { name: "ЛамЭлданнар (Друкхари)",   en: "LamEldannar (Druchii)",    hint: "Ядовитый и изворотливый диалект Комморрага." },
        { name: "ЛамЭлданнар (Корсары)",    en: "LamEldannar (Corsair)",    hint: "Вольный жаргон котерий и пустотных рейдеров." },
        { name: "ЛамЭлданнар (Экзодиты)",   en: "LamEldannar (Exodite)",    hint: "Традиционное наречие кланов Девственных Миров." },
        { name: "ЛамЭлданнар (Арлекины)",   en: "LamEldannar (Harlequins)", hint: "Театрально-мистериальный шифр и язык жестов Арлекинов." },
        { name: "Ламбруитх",                en: "Lambruith",                hint: "Книга Аэльдари: язык жестов, поз и движений тела мимов Арлекинов (без слов)." },
        { name: "Язык Сслитов",             en: "Sslyth Language",          hint: "Книга Аэльдари (Ответвления): шипящий язык наёмников-сслитов." },
        { name: "Глифы Некронтир",          en: "Necrontyr Glyphs",         hint: "Liber Noctis: древние иероглифы династий и гробниц Некронов." },
        { name: "Орочий",                   en: "Orkish",                   hint: "Грубая речь и глифы зеленокожих." },
        { name: "Тау",                      en: "Tau",                      hint: "Письменность и наречия каст Империи Тау." },
        { name: "Круты",                    en: "Kroot",                    hint: "Щёлкающий язык и диалекты племенных родственных стай Крутов." },
        { name: "Демиурги",                 en: "Demiurge",                 hint: "Торговый и технический язык пустотных братств Демиургов." }
      ]
    }
  ],

  navigation: [
    {
      section: "Корбук DoomBC (стр. 59)",
      items: [
        { name: "Поверхность",              en: "Surface",                  hint: "Ориентирование на планете, в ульях, на борту кораблей и станций." },
        { name: "Звёздная",                 en: "Stellar",                  hint: "Межпланетные курсы космических кораблей и сложные флотские манёвры." },
        { name: "Варп",                     en: "Warp",                     hint: "Межзвёздные переходы через Варп, навигация в варп-штормах и демонических мирах." }
      ]
    },
    {
      section: "Книга Аэльдари",
      items: [
        { name: "Паутина",                  en: "Webway",                   hint: "Книга Аэльдари: ориентирование в запутанных тропах и вратах Паутины." }
      ]
    }
  ],

  operate: [
    {
      section: "Корбук DoomBC (стр. 60)",
      items: [
        { name: "Поверхность",              en: "Surface",     char: "ag",  hint: "Наземная техника: авто, байки, танки, шагоходы (Х-ка: Ag)." },
        { name: "Авиа",                     en: "Aeronautica", char: "ag",  hint: "Воздушная техника, скиммеры, джетбайки, прыжковые ранцы и полёт (Х-ка: Ag)." },
        { name: "Космос",                   en: "Voidship",    char: "int", hint: "Управление пустотными кораблями, батареями и ангарами (Х-ка: Int)." }
      ]
    },
    {
      section: "Книга Аэльдари / Техника",
      items: [
        { name: "Скайборд",                 en: "Skyboard",    char: "ag",  hint: "Друкхари: антигравитационные доски геллионов и акробатические налёты (Х-ка: Ag)." }
      ]
    }
  ],

  trade: [
    {
      section: "Военно-техническое и корабельное (Корбук стр. 61)",
      items: [
        { name: "Бронник",                  en: "Armourer",    char: "int", hint: "Создание, ремонт, подгонка и модификация брони (Int)." },
        { name: "Оружейник",                en: "Weaponsmith", char: "int", hint: "Создание, ремонт, модификация оружия и боеприпасов (Int)." },
        { name: "Инженер",                  en: "Engineer",    char: "int", hint: "Создание, обслуживание и ремонт крупной техники и танков (Int)." },
        { name: "Корабел",                  en: "Shipwright",  char: "int", hint: "Постройка, ремонт и модификация космических кораблей (Int)." },
        { name: "Космоход",                 en: "Voidfarer",   char: "int", hint: "Корабельные работы матросов и младших офицеров в пустоте (S / Ag / Int)." },
        { name: "Техномат",                 en: "Technomat",   char: "int", hint: "Работа с машинами через рутинные ритуалы и процедуры (Int)." },
        { name: "Химик",                    en: "Chymist",     char: "int", hint: "Синтез химикатов, реагентов, стимуляторов и составов (Int)." },
        { name: "Астрограф",                en: "Astrographer", char: "int", hint: "Составление 2D/3D звёздных карт и варп-маршрутов (Int)." },
        { name: "Земляные работы",          en: "Earthworks",  char: "int", hint: "Проектирование и рытьё окопов, валов, рвов и тоннелей (Int / S / Ag)." }
      ]
    },
    {
      section: "Учёное и художественное (Корбук стр. 61)",
      items: [
        { name: "Археолог",                 en: "Archaeologist", char: "int", hint: "Поиск древних руин, раскопки и опознание артефактов (Int)." },
        { name: "Архитектор",               en: "Architect",   char: "int", hint: "Проектирование и возведение зданий и укреплений (Int)." },
        { name: "Каллиграф",                en: "Calligraphy", char: "ag",  hint: "Точное рукописное письмо и вычерчивание колдовских кругов (Ag)." },
        { name: "Каменщик",                 en: "Mason",       char: "int", hint: "Скульптура, барельефы, лепнина и резьба по камню и рокриту (Int / Per)." },
        { name: "Летописец",                en: "Remembrancer", char: "int", hint: "Исторические хроники и увековечивание событий в искусстве (Int)." },
        { name: "Лингвист",                 en: "Linguist",    char: "int", hint: "Изучение языков, диалектов и преодоление языкового барьера (Int)." },
        { name: "Музыкант",                 en: "Musician",    char: "fel", hint: "Вокал (Fel), игра на инструментах (Ag/T/Per) и сочинение музыки (Int/Fel)." },
        { name: "Наставник",                en: "Instructor",  char: "int", hint: "Обучение других и эффективная передача знаний и навыков (Int / Fel)." },
        { name: "Резчик по кости",          en: "Scrimshawer", char: "ag",  hint: "Тонкая резьба, гравировка и сложные узоры по кости и рогу (Ag)." },
        { name: "Танцор",                   en: "Dancer",      char: "ag",  hint: "Исполнение придворных, ритуальных и акробатических танцев (Ag)." },
        { name: "Художник",                 en: "Painter",     char: "ag",  hint: "Живопись, портреты, фрески и настенные знаки (Ag / Per)." },
        { name: "Ювелир",                   en: "Jeweler",     char: "ag",  hint: "Тонкая работа с металлом, эмалью, камнями и отделка оружия/брони (Ag)." }
      ]
    },
    {
      section: "Бытовое и светское (Корбук стр. 61)",
      items: [
        { name: "Плотник",                  en: "Carpenter",   char: "ag",  hint: "Работа с деревом: от резных фигурок и мебели до построек (Ag)." },
        { name: "Повар",                    en: "Cook",        char: "per", hint: "Приготовление пищи, пиров и экзотических блюд (Per)." },
        { name: "Портной",                  en: "Tailor",      char: "ag",  hint: "Пошив и починка одежды, мантий, плащей и кожаных изделий (Ag)." },
        { name: "Прорицатель",              en: "Soothsayer",  char: "fel", hint: "Гадания и выразительная подача пророчеств (истинных или мнимых) (Fel)." },
        { name: "Стилист",                  en: "Stylist",     char: "fel", hint: "Подбор образа, одежды, грима и аксессуаров для высшего света (Fel)." },
        { name: "Фермер",                   en: "Farmer",      char: "int", hint: "Агрокультура, животноводство, сбор урожая и содержание хозяйств (Int / T / Per)." }
      ]
    },
    {
      section: "Некроны (Liber Aeternum)",
      items: [
        { name: "Некродермис",              en: "Necrodermis", char: "int", hint: "Liber Aeternum: ковка, разборка, перековка оболочек и ремонт живого металла (Int)." }
      ]
    }
  ]
};

// Плоский список названий специализаций по группе (автоматически собран из GROUP_SKILL_CATALOG
// для мастера создания, рандомайзера и обратной совместимости).
export const GROUP_SKILL_SPECIALTIES = Object.fromEntries(
  Object.entries(GROUP_SKILL_CATALOG).map(([gk, sections]) => [
    gk,
    sections.flatMap(sec => sec.items.map(it => it.name))
  ])
);

/** Найти запись специализации в каталоге GROUP_SKILL_CATALOG по русскому или английскому имени. */
export function getGroupSkillSpecMeta(groupKey, rawName) {
  const sections = GROUP_SKILL_CATALOG[groupKey];
  if (!sections || !rawName) return null;
  const want = _normSpec(rawName);
  const wantRu = _normSpec(ruSpecialty(rawName));
  for (const sec of sections) {
    for (const item of sec.items) {
      const nRu = _normSpec(item.name);
      const nEn = _normSpec(item.en);
      if (nRu === want || nRu === wantRu || (nEn && (nEn === want || nEn === wantRu))) {
        return { ...item, section: sec.section };
      }
    }
  }
  return null;
}

/**
 * Построить сгруппированную модель выпадающего списка специализаций для диалога «+»
 * с пометкой уже добавленных на лист навыков (`owned`) и поиском первого свободного варианта.
 */
export function buildGroupSkillSelectModel(groupKey, existingEntries = []) {
  const rawSections = GROUP_SKILL_CATALOG[groupKey] || [];
  const ownedList = Array.isArray(existingEntries) ? existingEntries : [];
  const hasOwned = (name) => ownedList.some(e => specialtyMatches(e?.specialty, name));
  let firstAvailable = "";
  const sections = rawSections.map(sec => ({
    section: sec.section,
    items: sec.items.map(it => {
      const owned = hasOwned(it.name);
      if (!owned && !firstAvailable) firstAvailable = it.name;
      return { ...it, owned };
    })
  }));
  return { sections, firstAvailable };
}

const GROUP_BY_NAME = [[/common\s*lore|com\.?\s*lore|общие\s+знания/i, "commonLore"], [/forbidden\s*lore|for\.?\s*lore|запретные/i, "forbiddenLore"],
  [/scholastic\s*lore|schol\.?\s*lore|уч[её]н/i, "scholasticLore"], [/linguistics|лингвист/i, "linguistics"], [/navigat(?:ion|e)|навигац/i, "navigation"],
  [/operate|управлен/i, "operate"], [/trade|ремесл/i, "trade"]];
/** Ключ группы Навыков по её названию («Common Lore», «Ремесло»…). */
export function groupSkillKeyOf(name) { return GROUP_BY_NAME.find(([re]) => re.test(String(name || "")))?.[1] || ""; }
