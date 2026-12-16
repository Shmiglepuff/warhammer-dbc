// module/chat/languages-catalog.mjs
// Каталог рунических, ксено-, имперских и запретных языков Warhammer 40k
// для системы чата в стиле Переводчика Номаи (Outer Wilds).
// Каждый глиф визуально проверен в Chromium (0 tofu-квадратиков на Windows/Linux/macOS).

/**
 * 9 визуально-аудиальных профилей письменности (шрифт, палитра, тип SVG-спирали и синтезатор).
 */
export const LANGUAGE_SCRIPTS = Object.freeze({
  "eldar-spiral": {
    id: "eldar-spiral",
    label: "Спираль Аэльдари",
    spiralKind: "nomai-eldar",
    audioProfile: "eldar",
    accent: "#62f2c8",
    accentSoft: "rgba(98, 242, 200, 0.16)",
    glow: "rgba(98, 242, 200, 0.45)",
    ink: "#d8fff4",
    // Геометрико-каллиграфические эльдарские руны (0 tofu)
    glyphs: [..."ΛΔΩΨΦΘΞΣΠΥΓΙϞ⟡◇◈✧⟐⟁⧖λδωψφθξσγ"],
    sep: "·"
  },
  "drukhari-blade": {
    id: "drukhari-blade",
    label: "Лезвия Комморры",
    spiralKind: "blade-drukhari",
    audioProfile: "drukhari",
    accent: "#a8ff3e",
    accentSoft: "rgba(168, 255, 62, 0.14)",
    glow: "rgba(168, 255, 62, 0.42)",
    ink: "#ebffc8",
    // Клиновидные руны Друкхари (0 tofu)
    glyphs: [..."ᚦᚹᚻᚼᛉᛊᛟᛝᛣᛤ⧓⧗⋀⋁⋉⋊⋔⟐ᛇᛈᚲᚷ"],
    sep: "╱"
  },
  "necron-cartouche": {
    id: "necron-cartouche",
    label: "Картуш Некронтир",
    spiralKind: "cartouche-necron",
    audioProfile: "necron",
    accent: "#4dff91",
    accentSoft: "rgba(77, 255, 145, 0.14)",
    glow: "rgba(77, 255, 145, 0.46)",
    ink: "#d6ffe6",
    // Геометрические глифы гробниц (без сдвинутых ⌌⌍⌎⌏)
    glyphs: [..."⊏⊐⊓⊔⊞⊟⊠⊡⊢⊣⊤⊥⌈⌉⌊⌋◰◱◲◳═╬╠╣"],
    sep: "│"
  },
  "binary-cant": {
    id: "binary-cant",
    label: "Бинарный Кант",
    spiralKind: "wave-binary",
    audioProfile: "binary",
    accent: "#ffb84d",
    accentSoft: "rgba(255, 184, 77, 0.15)",
    glow: "rgba(255, 184, 77, 0.44)",
    ink: "#ffebc2",
    glyphs: [..."01"],
    binaryMode: true,
    sep: "·"
  },
  "chaos-warp": {
    id: "chaos-warp",
    label: "Печать Варпа",
    spiralKind: "star-chaos",
    audioProfile: "chaos",
    accent: "#ff5c7c",
    accentSoft: "rgba(255, 92, 124, 0.16)",
    glow: "rgba(255, 92, 124, 0.48)",
    ink: "#ffd6df",
    // Старший Футарк + оккультные знаки (проверено в themes.mjs и Chrome)
    glyphs: [..."ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ✶✠❖"],
    sep: "✶"
  },
  "ork-glyph": {
    id: "ork-glyph",
    label: "Зубцы Орков",
    spiralKind: "jagged-ork",
    audioProfile: "ork",
    accent: "#e89a42",
    accentSoft: "rgba(232, 154, 66, 0.15)",
    glow: "rgba(232, 154, 66, 0.40)",
    ink: "#ffe2bc",
    glyphs: [..."ᚲᚴᚵᛕᛠᛡᛢᛥᛦᛨ⧋▲▼◆☩⚒ᚬᚭᚯᛀᛂᛄ"],
    sep: "▪"
  },
  "tau-caste": {
    id: "tau-caste",
    label: "Орбиты Каст",
    spiralKind: "orbit-tau",
    audioProfile: "tau",
    accent: "#6cd8ff",
    accentSoft: "rgba(108, 216, 255, 0.15)",
    glow: "rgba(108, 216, 255, 0.44)",
    ink: "#dcf5ff",
    glyphs: [..."◒◓◔◕◯◉◎⊕⊖⊗⊘⊙⊚⊢⊣⊩⊪⟊⟓⟔◬◭◮"],
    sep: "○"
  },
  "gothic-litany": {
    id: "gothic-litany",
    label: "Готическая Литания",
    spiralKind: "gothic-arch",
    audioProfile: "gothic",
    accent: "#e8c474",
    accentSoft: "rgba(232, 196, 116, 0.15)",
    glow: "rgba(232, 196, 116, 0.42)",
    ink: "#fff1cf",
    glyphs: [..."ÆŒÞÐƩƱƛ☩✠⟐ΛΘΩΞΨΦΔΣΓΠΥ"],
    sep: "·"
  },
  "fenris-rune": {
    id: "fenris-rune",
    label: "Руны Легионов",
    spiralKind: "rune-fenris",
    audioProfile: "fenris",
    accent: "#98c8ff",
    accentSoft: "rgba(152, 200, 255, 0.15)",
    glow: "rgba(152, 200, 255, 0.42)",
    ink: "#e0efff",
    glyphs: [..."ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛝᛞᛟ"],
    sep: "·"
  }
});

/**
 * Категории для группировки выпадающего списка языков в чате.
 */
export const LANGUAGE_GROUPS = Object.freeze([
  { id: "eldar",    label: "Аэльдари и Друкхари" },
  { id: "xenos",    label: "Ксеносы и Древние" },
  { id: "chaos",    label: "Хаос и Варп" },
  { id: "imperium", label: "Империум и Механикум" },
  { id: "legions",  label: "Диалекты Легионов" }
]);

/**
 * Полный реестр языков (согласован с GROUP_SKILL_CATALOG.linguistics в module/constants/skills.mjs).
 * matchSpecs: точные специализации навыка «Лингвистика», дающие 100% понимание.
 * family: семья родственных диалектов (если совпадает family, но нет точного matchSpec — частичный перевод ~65%).
 * parentSpecs: «надъязыки», чьё знание также даёт полное понимание (напр. базовый ЛамЭлданнар → Аэльдари).
 */
export const LANGUAGES_CATALOG = Object.freeze([
  // ── Аэльдари и Друкхари ────────────────────────────────────────────────────
  {
    id: "eldar",
    name: "ЛамЭлданнар (Аэльдари)",
    short: "Аэльдари",
    en: "LamEldannar (Aeldari)",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-eye",
    aliases: ["eldar", "aeldari", "эльдар", "аэльдари", "ламэлданнар", "lameldannar"],
    matchSpecs: ["ЛамЭлданнар (Аэльдари)", "LamEldannar (Aeldari)", "ЛамЭлданнар", "LamEldannar", "Аэльдари", "Aeldari", "Эльдар", "Eldar"],
    hint: "Мелодичный язык миров-кораблей Азуриан; сплетается в световые спирали смыслов."
  },
  {
    id: "drukhari",
    name: "ЛамЭлданнар (Друкхари)",
    short: "Друкхари",
    en: "LamEldannar (Druchii)",
    group: "eldar",
    family: "eldar",
    script: "drukhari-blade",
    icon: "fa-solid fa-khanda",
    aliases: ["drukhari", "druchii", "darkeldar", "друкхари", "дручии", "тёмные", "темные"],
    matchSpecs: ["ЛамЭлданнар (Друкхари)", "LamEldannar (Druchii)", "Друкхари", "Druchii", "Drukhari", "Dark Eldar", "Тёмные Эльдар"],
    hint: "Острое, ядовитое наречие Комморры — клиновидные руны Кабалов и Ковенов."
  },
  {
    id: "eldar-old",
    name: "ЛамЭлданнар (Древний)",
    short: "Др. Аэльдари",
    en: "LamEldannar (Old)",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-scroll",
    aliases: ["oldeldar", "ancient", "древний", "древнеэльдарский"],
    matchSpecs: ["ЛамЭлданнар (Древний)", "LamEldannar (Old)", "Eldannar (Old)"],
    hint: "Архаичный язык До Падения; его руны хранят память древних империй."
  },
  {
    id: "harlequin",
    name: "ЛамЭлданнар (Арлекины)",
    short: "Арлекины",
    en: "LamEldannar (Harlequins)",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-masks-theater",
    aliases: ["harlequin", "harlequins", "rillietann", "арлекин", "арлекины", "риллиетанн"],
    matchSpecs: ["ЛамЭлданнар (Арлекины)", "LamEldannar (Harlequins)", "Арлекины", "Harlequins", "Риллиетанн", "Rillietann"],
    hint: "Загадочный сценический шифр Смеющегося Бога и Чёрной Библиотеки."
  },
  {
    id: "corsair",
    name: "ЛамЭлданнар (Корсары)",
    short: "Корсары",
    en: "LamEldannar (Corsair)",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-compass",
    aliases: ["corsair", "корсар", "корсары"],
    matchSpecs: ["ЛамЭлданнар (Корсары)", "LamEldannar (Corsair)", "Корсар", "Corsair"],
    hint: "Вольный жаргон Анратэ — звёздных корсаров Паутины."
  },
  {
    id: "exodite",
    name: "ЛамЭлданнар (Экзодиты)",
    short: "Экзодиты",
    en: "LamEldannar (Exodite)",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-leaf",
    aliases: ["exodite", "экзодит", "экзодиты"],
    matchSpecs: ["ЛамЭлданнар (Экзодиты)", "LamEldannar (Exodite)", "Экзодиты", "Exodite"],
    hint: "Древний говор Девственных Миров и хранителей Духов Мира."
  },
  {
    id: "lambruith",
    name: "Ламбруитх",
    short: "Ламбруитх",
    en: "Lambruith",
    group: "eldar",
    family: "eldar",
    script: "eldar-spiral",
    icon: "fa-solid fa-feather-pointed",
    aliases: ["lambruith", "ламбруитх"],
    matchSpecs: ["Ламбруитх", "Lambruith"],
    hint: "Тайное мифическое наречие эльдарских хроник и пророчеств."
  },

  // ── Ксеносы и Древние ──────────────────────────────────────────────────────
  {
    id: "necron",
    name: "Глифы Некронтир",
    short: "Некронтир",
    en: "Necrontyr Glyphs",
    group: "xenos",
    family: "necron",
    script: "necron-cartouche",
    icon: "fa-solid fa-monument",
    aliases: ["necron", "necrontyr", "некрон", "некроны", "некронтир"],
    matchSpecs: ["Глифы Некронтир", "Necrontyr Glyphs", "Некроны", "Necron", "Necrontyr"],
    hint: "Строгие геометрические картуши миров-гробниц и династий Некронов."
  },
  {
    id: "ork",
    name: "Орочий",
    short: "Орочий",
    en: "Orkish",
    group: "xenos",
    family: "ork",
    script: "ork-glyph",
    icon: "fa-solid fa-teeth-open",
    aliases: ["ork", "orkish", "orc", "орк", "орки", "орочий"],
    matchSpecs: ["Орочий", "Orkish", "Орки", "Ork"],
    hint: "Грубые рубленые глифы-зубцы и рёв ВАААГХ!"
  },
  {
    id: "tau",
    name: "Тау",
    short: "Тау",
    en: "Tau",
    group: "xenos",
    family: "tau",
    script: "tau-caste",
    icon: "fa-solid fa-circle-dot",
    aliases: ["tau", "тау"],
    matchSpecs: ["Тау", "Tau"],
    hint: "Гармоничный язык Пяти Каст Империи Т'ау и Высшего Блага."
  },
  {
    id: "kroot",
    name: "Круты",
    short: "Круты",
    en: "Kroot",
    group: "xenos",
    family: "kroot",
    script: "ork-glyph",
    icon: "fa-solid fa-crow",
    aliases: ["kroot", "крут", "круты"],
    matchSpecs: ["Круты", "Kroot"],
    hint: "Щёлкающий язык и ритуальные насечки племенных сородичей Крутов."
  },
  {
    id: "demiurge",
    name: "Демиурги",
    short: "Демиурги",
    en: "Demiurge",
    group: "xenos",
    family: "demiurge",
    script: "fenris-rune",
    icon: "fa-solid fa-gem",
    aliases: ["demiurge", "демиург", "демиурги", "вотанн"],
    matchSpecs: ["Демиурги", "Demiurge"],
    hint: "Техно-рунические штампы братств-флотилий Демиургов."
  },

  // ── Хаос и Варп ────────────────────────────────────────────────────────────
  {
    id: "chaos-glyphs",
    name: "Глифы Хаоса",
    short: "Глифы Хаоса",
    en: "Chaos Glyphs",
    group: "chaos",
    family: "chaos",
    script: "chaos-warp",
    icon: "fa-solid fa-asterisk",
    aliases: ["chaos", "glyphs", "хаос", "глифы", "варп", "warp"],
    matchSpecs: ["Глифы Хаоса", "Chaos Glyphs"],
    hint: "Запретные письмена культов и еретических гримуаров."
  },
  {
    id: "true-tongue",
    name: "Истинный Язык",
    short: "Истинный Язык",
    en: "True Tongue",
    group: "chaos",
    family: "chaos",
    script: "chaos-warp",
    icon: "fa-solid fa-fire-flame-curved",
    aliases: ["true", "darktongue", "daemon", "истинный", "тёмныйязык", "демон"],
    matchSpecs: ["Истинный Язык", "True Tongue", "Dark Tongue", "Тёмный Язык"],
    hint: "Первородная речь Варпа и демонов, обжигающая разум непосвящённых."
  },

  // ── Империум и Механикум ───────────────────────────────────────────────────
  {
    id: "binary",
    name: "Бинарный Кант",
    short: "Бинарный",
    en: "Binary Cant",
    group: "imperium",
    family: "tech",
    script: "binary-cant",
    icon: "fa-solid fa-microchip",
    aliases: ["binary", "tech", "techna", "mechanicus", "бинарный", "тех", "техналингва", "механикум"],
    matchSpecs: ["Бинарный Кант", "Binary Cant", "Binary", "Techna-Lingua", "Техна-Лингва"],
    hint: "Двоичный ноосферный поток и вокс-щебетание Адептус Механикум."
  },
  {
    id: "high-gothic",
    name: "Высокий Готик",
    short: "Выс. Готик",
    en: "High Gothic",
    group: "imperium",
    family: "gothic",
    script: "gothic-litany",
    icon: "fa-solid fa-landmark",
    aliases: ["high", "highgothic", "gothic", "готик", "высокий", "высокийготик"],
    matchSpecs: ["Высокий Готик", "High Gothic"],
    hint: "Торжественный язык Высших Лордов Терры, Экклезиархии и Инквизиции."
  },
  {
    id: "battle-cant",
    name: "Боевой Язык",
    short: "Боевой Кант",
    en: "Battle Cant",
    group: "imperium",
    family: "tactical",
    script: "gothic-litany",
    icon: "fa-solid fa-crosshairs",
    aliases: ["battle", "cant", "боевой", "кант"],
    matchSpecs: ["Боевой Язык", "Battle Cant", "Battle Kant"],
    hint: "Тактические коды и сжатые вокс-шифры Астра Милитарум и Астартес."
  },
  {
    id: "sororitas-cant",
    name: "Боевой Язык Сороритас",
    short: "Сороритас",
    en: "Sororitas Battle Cant",
    group: "imperium",
    family: "tactical",
    script: "gothic-litany",
    icon: "fa-solid fa-sun",
    aliases: ["sororitas", "сороритас", "сёстры", "сестры"],
    matchSpecs: ["Боевой Язык Сороритас", "Sororitas Battle Cant", "Sororitas Batte Cant"],
    hint: "Литургически-боевой шифр орденов Адепта Сороритас."
  },
  {
    id: "thoughtmark",
    name: "Мыслезнак",
    short: "Мыслезнак",
    en: "Thoughtmark",
    group: "imperium",
    family: "sign",
    script: "tau-caste",
    icon: "fa-solid fa-hand",
    aliases: ["thoughtmark", "мыслезнак", "сестрытишины"],
    matchSpecs: ["Мыслезнак", "Thoughtmark", "Thoughtmark / Мыслезнак"],
    hint: "Беззвучный язык жестов и микродвижений Сестёр Тишины."
  },
  {
    id: "sign-lang",
    name: "Язык жестов",
    short: "Жесты",
    en: "Sign Language",
    group: "imperium",
    family: "sign",
    script: "tau-caste",
    icon: "fa-solid fa-hands",
    aliases: ["sign", "жесты"],
    matchSpecs: ["Язык жестов", "Sign Language"],
    hint: "Беззвучная жестовая система для скрытых операций."
  },

  // ── Диалекты Легионов ──────────────────────────────────────────────────────
  {
    id: "nostraman",
    name: "Нострамский",
    short: "Нострамский",
    en: "Nostraman",
    group: "legions",
    family: "legion-nostramo",
    script: "drukhari-blade",
    icon: "fa-solid fa-moon",
    aliases: ["nostraman", "nostramo", "нострамский", "нострамо"],
    matchSpecs: ["Нострамский", "Nostraman"],
    hint: "Свистящий ночной говор ульев Нострамо и VIII Легиона."
  },
  {
    id: "fenrisian",
    name: "Фенрисийский",
    short: "Фенрисийский",
    en: "Fenrisian",
    group: "legions",
    family: "legion-fenris",
    script: "fenris-rune",
    icon: "fa-solid fa-snowflake",
    aliases: ["fenris", "fenrisian", "фенрис", "фенрисийский"],
    matchSpecs: ["Фенрисийский", "Fenrisian"],
    hint: "Руническая речь ледяного Фенриса и Космических Волков."
  },
  {
    id: "colchisian",
    name: "Колхидский",
    short: "Колхидский",
    en: "Colchisian",
    group: "legions",
    family: "chaos",
    script: "chaos-warp",
    icon: "fa-solid fa-book-open",
    aliases: ["colchis", "colchisian", "колхидский"],
    matchSpecs: ["Колхидский", "Colchisian"],
    hint: "Священная клинопись Колхиды и Несущих Слово."
  },
  {
    id: "cthonian",
    name: "Хтонианский",
    short: "Хтонианский",
    en: "Cthonian",
    group: "legions",
    family: "legion-cthonia",
    script: "ork-glyph",
    icon: "fa-solid fa-skull",
    aliases: ["cthonian", "хтонианский", "хтония"],
    matchSpecs: ["Хтонианский", "Cthonian"],
    hint: "Бандитский рунический жаргон подземелий Хтонии."
  },
  {
    id: "chemosan",
    name: "Хемосан",
    short: "Хемосан",
    en: "Chemosan",
    group: "legions",
    family: "gothic",
    script: "gothic-litany",
    icon: "fa-solid fa-feather",
    aliases: ["chemosan", "хемосан"],
    matchSpecs: ["Хемосан", "Chemosan"],
    hint: "Утончённый говор Кемоса и III Легиона."
  },
  {
    id: "olympian",
    name: "Олимпийский",
    short: "Олимпийский",
    en: "Olympian",
    group: "legions",
    family: "gothic",
    script: "gothic-litany",
    icon: "fa-solid fa-chess-rook",
    aliases: ["olympian", "олимпийский"],
    matchSpecs: ["Олимпийский", "Olympian"],
    hint: "Чеканный инженерный диалект Олимпии и Железных Воинов."
  },
  {
    id: "khorchin",
    name: "Хорчин",
    short: "Хорчин",
    en: "Khorchin",
    group: "legions",
    family: "legion-chogoris",
    script: "fenris-rune",
    icon: "fa-solid fa-wind",
    aliases: ["khorchin", "хорчин", "чогорис"],
    matchSpecs: ["Хорчин", "Khorchin"],
    hint: "Стремительный степной язык Чогориса и Белых Шрамов."
  },
  {
    id: "nocturnal",
    name: "Ноктюрн",
    short: "Ноктюрн",
    en: "Nocturnal",
    group: "legions",
    family: "legion-nocturne",
    script: "fenris-rune",
    icon: "fa-solid fa-fire",
    aliases: ["nocturnal", "nocturne", "ноктюрн"],
    matchSpecs: ["Ноктюрн", "Nocturnal", "Nocturne"],
    hint: "Язык кузнецов Ноктюрна и Саламандр."
  }
]);

export const LANGUAGE_BY_ID = Object.freeze(
  Object.fromEntries(LANGUAGES_CATALOG.map(l => [l.id, l]))
);

/** Сложность шифра (опция ГМа при отправке сообщения). */
export const CIPHER_TIERS = Object.freeze([
  { minBonus: 0,  id: "standard", label: "Обычный (Знает +0)",  short: "+0" },
  { minBonus: 10, id: "archaic",  label: "Архаичный (+10)",      short: "+10" },
  { minBonus: 20, id: "ancient",  label: "Древний шифр (+20)",   short: "+20" }
]);

/** Быстрый поиск языка по id, RU/EN имени или слэш-алиасу. */
export function resolveLanguage(query) {
  const raw = String(query || "").trim().toLowerCase();
  if (!raw || raw === "common" || raw === "low" || raw === "обычный" || raw === "низкий готик" || raw === "low gothic") {
    return null;
  }
  if (LANGUAGE_BY_ID[raw]) return LANGUAGE_BY_ID[raw];
  const compact = raw.replace(/[\s\-_()]+/g, "");
  for (const lang of LANGUAGES_CATALOG) {
    if (lang.aliases.includes(raw) || lang.aliases.includes(compact)) return lang;
    if (lang.name.toLowerCase() === raw || lang.en.toLowerCase() === raw || lang.short.toLowerCase() === raw) return lang;
    if (lang.matchSpecs.some(s => s.toLowerCase() === raw)) return lang;
  }
  // Нечёткий префикс (от 3 символов) для слэш-команд вроде `/язык друк Привет`
  if (raw.length >= 3) {
    for (const lang of LANGUAGES_CATALOG) {
      if (lang.id.startsWith(raw) || lang.short.toLowerCase().startsWith(raw) || lang.name.toLowerCase().includes(raw)) {
        return lang;
      }
      if (lang.aliases.some(a => a.startsWith(raw))) return lang;
    }
  }
  return null;
}

/** Получить профиль письменности для языка. */
export function getLanguageScript(langOrId) {
  const lang = typeof langOrId === "string" ? LANGUAGE_BY_ID[langOrId] : langOrId;
  return LANGUAGE_SCRIPTS[lang?.script] || LANGUAGE_SCRIPTS["eldar-spiral"];
}
