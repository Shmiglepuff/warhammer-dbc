// apt2 — вторая склонность навыка (Скл2 из таблицы стр. 57); первая = char.
export const SKILLS_DEF = {
  acrobatics:    { label: "Акробатика",       char: "ag",  apt2: "general"    },
  athletics:     { label: "Атлетика",         char: "s",   apt2: "general"    },
  awareness:     { label: "Бдительность",     char: "per", apt2: "fieldcraft" },
  charm:         { label: "Обаяние",          char: "fel", apt2: "social"     },
  command:       { label: "Командование",     char: "fel", apt2: "social"     },
  commerce:      { label: "Коммерция",        char: "int", apt2: "social"     },
  deceive:       { label: "Обман",            char: "fel", apt2: "social"     },
  dodge:         { label: "Уклонение",        char: "ag",  apt2: "defence"    },
  inquiry:       { label: "Дознание",         char: "fel", apt2: "social"     },
  interrogate:   { label: "Допрос",           char: "wp",  apt2: "social"     },
  intimidate:    { label: "Запугивание",      char: "wp",  apt2: "social"     },
  logic:         { label: "Логика",           char: "int", apt2: "knowledge"  },
  medicae:       { label: "Медика",           char: "int", apt2: "fieldcraft" },
  parry:         { label: "Парирование",      char: "ws",  apt2: "defence"    },
  psyniscience:  { label: "Психонаука",       char: "per", apt2: "psyker"     },
  scrutiny:      { label: "Проницательность", char: "per", apt2: "general"    },
  security:      { label: "Безопасность",     char: "int", apt2: "tech"       },
  sleightOfHand: { label: "Ловкость рук",     char: "ag",  apt2: "finesse"    },
  stealth:       { label: "Скрытность",       char: "ag",  apt2: "fieldcraft" },
  survival:      { label: "Выживание",        char: "per", apt2: "fieldcraft" },
  techUse:       { label: "Техпользование",   char: "int", apt2: "tech"       }
};

export const GROUP_SKILLS_DEF = {
  // Общие знания и Ремесло «всегда Дружественные, даже у Неделимого» (стр. 57-58, 61).
  commonLore:     { label: "Общие знания",     char: "int", apt2: "general",   alwaysFriendly: true },
  forbiddenLore:  { label: "Запретные знания", char: "int", apt2: "knowledge" },
  scholasticLore: { label: "Ученые знания",    char: "int", apt2: "knowledge" },
  linguistics:    { label: "Лингвистика",      char: "int", apt2: "general"   },
  navigation:     { label: "Навигация",        char: "int", apt2: "fieldcraft"},
  operate:        { label: "Управление",       char: "ag",  apt2: "fieldcraft"},
  trade:          { label: "Ремесло",          char: "int", apt2: "general",   alwaysFriendly: true }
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
  "kionash": "Кьонаш",
  "orthos": "Ортос",
  "fian": "Фиан",
  "ynnari": "Иннари",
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
  "adeptus mechanicus": "Механикум",
  "mon-keigh": "Мон-Кей",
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
  "xenos": "Ксеносы",
  "xenos occult": "Ксено-Оккультизм",
  "xenos: necrontyr": "Ксеносы: Некронтир",
  "tyranid": "Тираниды",
  "ork": "Орки",
  "tau": "Тау",
  "kroot": "Круты",
  "vespid": "Веспиды",
  "demiurge": "Демиурги",
  "aspect": "Аспекты",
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
  "tactica imperialis": "Тактика Империалис",
  // Лингвистика (Linguistics)
  "low gothic": "Низкий Готик",
  "high gothic": "Высокий Готик",
  "binary": "Бинарный Кант",
  "binary cant": "Бинарный Кант",
  "battle cant": "Боевой Язык",
  "battle kant": "Боевой Язык",
  "sororitas batte cant": "Боевой Язык Сороритас",
  "sororitas battle cant": "Боевой Язык Сороритас",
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
  "druchii": "Друкхари",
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
  // Навигация и Управление (Navigation / Operate)
  "surface": "Поверхность",
  "stellar": "Звёздная",
  "aeronautica": "Авиа",
  "voidship": "Космос",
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
  "weaponsmith": "Оружейник"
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
  // Составные записи вида «Armourer и Weaponsmith» / «Psykers & Warp»
  if (/\s+(?:и|&)\s+/i.test(s) && !/^horus heresy and long war$/i.test(k) && !/^warp, daemons and psykers$/i.test(k)) {
    return s.split(/\s+(?:и|&)\s+/i).map(p => ruSpecialty(p)).join(" и ");
  }
  return s;
}

/** Разбивает специализацию на нормализованные канонические ключи (RU + EN алиасы) без ложных подстрочных совпадений. */
function _specCanonicalSet(raw) {
  const set = new Set();
  const addAtom = (atom) => {
    const n = _normSpec(atom);
    if (!n) return;
    set.add(n);
    const r = _normSpec(ruSpecialty(atom));
    if (r) {
      set.add(r);
      const enSet = SKILL_SPECIALTY_EN.get(r);
      if (enSet) for (const en of enSet) set.add(en);
    }
    const directEn = SKILL_SPECIALTY_EN.get(n);
    if (directEn) for (const en of directEn) set.add(en);
  };
  const s = String(raw || "").trim();
  if (!s) return set;
  addAtom(s);
  // Поддержка составных специализаций вида «Warp, Daemons and Psykers», «Xenos: Necrontyr», «Ремесло (Оружейник)», «Armourer и Weaponsmith».
  const parts = s.split(/[,;:/()&]+|\s+(?:и|and)\s+/i).map(p => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    for (const p of parts) addAtom(p);
  }
  return set;
}

/**
 * Совпадает ли специализация на листе (have) с требуемой (want) — работает в обе стороны
 * для русского и английского («Оружейник» ↔ «Weaponsmith», «Механикум» ↔ «Mechanicum»/«Mechanicus»).
 * Требует точного совпадения (или совпадения атомарной части составной записи) после EN↔RU нормализации,
 * чтобы короткие имена вроде «War»/«Warp», «Tech»/«Archeotech», «Ork»/«Earthworks» не давали ложных срабатываний.
 */
export function specialtyMatches(have, want) {
  const setH = _specCanonicalSet(have);
  const setW = _specCanonicalSet(want);
  if (!setH.size || !setW.size) return false;
  for (const tok of setW) if (setH.has(tok)) return true;
  return false;
}

// Специализации групп Навыков из корбука (стр. 58-61) — подсказки в полях ввода
// (мастер создания). Список открытый: можно вписать и свою специализацию.
export const GROUP_SKILL_SPECIALTIES = {
  commonLore: ["Адептус Арбитес", "Адептус Астра Телепатика", "Администратум", "Архивраг", "Хаос", "Преступность", "Экклезиархия",
    "Имперский Культ", "Имперская Гвардия", "Имперский Флот", "Империум", "Интрига", "Свалки", "Технология", "Труд", "Война",
    "Друкхари", "Экзодиты", "Кьонаш", "Ортос", "Саи'лантреш", "Риллиетанн", "Иннари", "Фиан"],
  forbiddenLore: ["Астартес", "Импланты Астартес", "Археотех", "Кодекс Астартес", "Демоны", "Ересь", "Инквизиция", "Механикум",
    "Мутанты", "Навигаторы", "Пираты", "Псайкеры", "Преступный мир", "Варп", "Ксенобиология",
    "Ксеносы", "Ксеносы (Аэльдари)", "Ксеносы (Друкхари)", "Аспекты", "Костопевцы", "Империум", "Мон-Кей", "СеркамБелах",
    "Риллиетанн", "Варп, Демоны и Псайкеры"],
  scholasticLore: ["Астромантия", "Звери", "Бюрократия", "Химия", "Криптология", "Геральдика", "Имперский Культ", "Правосудие",
    "Легенды", "Навис Нобилитэ", "Нумерология", "Оккультизм", "Философия", "Тактика Империалис", "Эльдарский Оккультизм"],
  linguistics: ["Низкий Готик", "Высокий Готик", "Бинарный Кант", "Боевой Язык", "Глифы Хаоса", "Истинный Язык",
    "ЛамЭлданнар", "ЛамЭлданнар (Аэльдари)", "ЛамЭлданнар (Древний)", "ЛамЭлданнар (Друкхари)", "ЛамЭлданнар (Корсары)",
    "ЛамЭлданнар (Экзодиты)", "ЛамЭлданнар (Арлекины)", "Ламбруитх"],
  navigation: ["Поверхность", "Звёздная", "Варп"],
  operate: ["Поверхность", "Авиа", "Космос"],
  trade: ["Археолог", "Архитектор", "Бронник", "Астрограф", "Плотник", "Химик", "Танцор", "Инженер", "Ювелир",
    "Лингвист", "Музыкант", "Летописец", "Резчик по кости", "Корабел", "Прорицатель", "Стилист", "Портной", "Техномат", "Оружейник",
    "Каллиграф", "Повар", "Наставник", "Каменщик", "Художник", "Космоход"]
};
const GROUP_BY_NAME = [[/common\s*lore|com\.?\s*lore|общие\s+знания/i, "commonLore"], [/forbidden\s*lore|for\.?\s*lore|запретные/i, "forbiddenLore"],
  [/scholastic\s*lore|schol\.?\s*lore|уч[её]н/i, "scholasticLore"], [/linguistics|лингвист/i, "linguistics"], [/navigat(?:ion|e)|навигац/i, "navigation"],
  [/operate|управлен/i, "operate"], [/trade|ремесл/i, "trade"]];
/** Ключ группы Навыков по её названию («Common Lore», «Ремесло»…). */
export function groupSkillKeyOf(name) { return GROUP_BY_NAME.find(([re]) => re.test(String(name || "")))?.[1] || ""; }
