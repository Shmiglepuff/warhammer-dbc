// module/constants/legion-geneseed-index.mjs
// Лёгкий индекс легионов и орденов для physiology.mjs / resolveGeneMuts (без 110 КБ лора legions.mjs).

export const LEGION_MIN = Object.freeze({
  I:    { id: "I",    num: "I",    name: "Тёмные Ангелы" },
  III:  { id: "III",  num: "III",  name: "Дети Императора" },
  IV:   { id: "IV",   num: "IV",   name: "Железные Воины" },
  V:    { id: "V",    num: "V",    name: "Белые Шрамы" },
  VI:   { id: "VI",   num: "VI",   name: "Космические Волки" },
  VII:  { id: "VII",  num: "VII",  name: "Имперские Кулаки" },
  VIII: { id: "VIII", num: "VIII", name: "Повелители Ночи" },
  IX:   { id: "IX",   num: "IX",   name: "Кровавые Ангелы" },
  X:    { id: "X",    num: "X",    name: "Железные Руки" },
  XII:  { id: "XII",  num: "XII",  name: "Пожиратели Миров" },
  XIII: { id: "XIII", num: "XIII", name: "Ультрамарины" },
  XIV:  { id: "XIV",  num: "XIV",  name: "Гвардия Смерти" },
  XV:   { id: "XV",   num: "XV",   name: "Тысяча Сынов" },
  XVI:  { id: "XVI",  num: "XVI",  name: "Чёрный Легион" },
  XVII: { id: "XVII", num: "XVII", name: "Несущие Слово" },
  XVIII:{ id: "XVIII",num: "XVIII",name: "Саламандры" },
  XIX:  { id: "XIX",  num: "XIX",  name: "Гвардия Ворона" },
  XX:   { id: "XX",   num: "XX",   name: "Альфа Легион" },
  GK:   { id: "GK",   num: "GK",   name: "Серые Рыцари" },
  BR:   { id: "BR",   num: "BR",   name: "Кровавые Вороны" },
  RS:   { id: "RS",   num: "RS",   name: "Красные Скорпионы" }
});

/** Ордена, чьё геносемя отличается от «Как у <легион>» или имеет собственную запись в gene-seed.mjs. */
const SPECIAL_CHAPTER_GENESEED = Object.freeze({
  "I::absolution":      { id: "absolution",      name: "Ангелы Искупления",        geneseed: "Нет мутаций." },
  "I::vengeance":       { id: "vengeance",       name: "Ангелы Мщения",            geneseed: "Нет мутаций." },
  "I::starphantoms":    { id: "starphantoms",    name: "Звёздные Фантомы",         geneseed: "Нет мутаций." },
  "I::consecrators":    { id: "consecrators",    name: "Освятители",               geneseed: "Нет мутаций." },
  "I::covenant":        { id: "covenant",        name: "Стражи Завета",            geneseed: "Нет мутаций." },
  "III::consortium":    { id: "consortium",      name: "Консорциум",               geneseed: "Как у изначального легиона/ордена + Каталептический Узел модифицирован: Трейт Unnatural I (+2)." },
  "V::mantis":          { id: "mantis",          name: "Воины Богомолы",           geneseed: "Преомнор (см. проклятье)." },
  "V::destroyers":      { id: "destroyers",      name: "Уничтожители",             geneseed: "Как у Белых Шрамов. Каталептический Узел — −20 против ментальных расстройств/травм." },
  "VII::firelords":     { id: "firelords",       name: "Повелители Пламени",       geneseed: "Как у Имперских Кулаков." },
  "X::stardragons":     { id: "stardragons",     name: "Звёздные Драконы",         geneseed: "Оккулоб — частичная цветовая слепота. Железа Бетчера — не работает." },
  "X::redtalons":       { id: "redtalons",       name: "Красные Когти",            geneseed: "Нет мутаций." },
  "X::ironlords":       { id: "ironlords",       name: "Повелители Железа",        geneseed: "Нет мутаций." },
  "X::steelconfessors": { id: "steelconfessors", name: "Стальные Исповедники",     geneseed: "Нет мутаций." },
  "X::sonsofmedusa":    { id: "sonsofmedusa",    name: "Сыны Медузы",              geneseed: "Нет мутаций." },
  "XIII::aurora":       { id: "aurora",          name: "Аврора",                   geneseed: "Нет мутаций." },
  "XIII::whiteconsuls": { id: "whiteconsuls",    name: "Белые Консулы",            geneseed: "Нет мутаций." },
  "XIII::howlinggriffons": { id: "howlinggriffons", name: "Воющие Грифоны",        geneseed: "Нет мутаций." },
  "XIII::ironsnakes":   { id: "ironsnakes",      name: "Железные Змеи",            geneseed: "Оссмодула — Размер 1." },
  "XIII::emperorsspears": { id: "emperorsspears", name: "Копья Императора",        geneseed: "Нет мутаций." },
  "XIII::doomeagles":   { id: "doomeagles",      name: "Роковые Орлы",             geneseed: "Нет мутаций." },
  "XIII::silverskulls": { id: "silverskulls",    name: "Серебряные Черепа",        geneseed: "Бископея/Оолитическая Почка." },
  "XIII::marineserrant":{ id: "marineserrant",   name: "Странствующие Десантники", geneseed: "Нет мутаций." },
  "XIII::scythes":      { id: "scythes",         name: "Косы Императора",          geneseed: "Нет мутаций." },
  "XIII::mortifactors": { id: "mortifactors",    name: "Мортифакторы",             geneseed: "Сус-ан Мембрана — не работает." },
  "XIII::nemesis":      { id: "nemesis",         name: "Немезис",                  geneseed: "Небольшие мутации." },
  "XIII::novamarines":  { id: "novamarines",     name: "Новадесантники",           geneseed: "Нет мутаций." },
  "XIII::fireangels":   { id: "fireangels",      name: "Огненные Ангелы",          geneseed: "Нет мутаций." },
  "XIII::relictors":    { id: "relictors",       name: "Реликторы",                geneseed: "Нет мутаций." },
  "XVII::sanctified":   { id: "sanctified",      name: "Освящённые",               geneseed: "Нет мутаций." },
  "XVII::prophetsofpath": { id: "prophetsofpath", name: "Пророки Пути",            geneseed: "Нет мутаций." },
  "XVIII::blackdragons":{ id: "blackdragons",    name: "Чёрные Драконы",           geneseed: "Оссмодула — костяные наросты. Мукраноид — ещё +20 против жара, +1 защиты от радиации и +4 поглощения E(Fl)." },
  "XVIII::stormgiants": { id: "stormgiants",     name: "Штормовые Великаны",       geneseed: "Как у Саламандр." },
  "XIX::deathspectres": { id: "deathspectres",   name: "Призраки Смерти",          geneseed: "Как у Гвардии Ворона. Сус-ан Мембрана — раз/сутки исцеляет 2×СУ Ран." },
  "XIX::carcharodons":  { id: "carcharodons",    name: "Кархародоны",              geneseed: "Оссмодула — зубы." }
});

export function getLegionMin(id) {
  return LEGION_MIN[id] || null;
}

export function getChapterGeneSeedMin(legionId, chapterId) {
  if (!legionId || !chapterId) return null;
  const spec = SPECIAL_CHAPTER_GENESEED[`${legionId}::${chapterId}`];
  if (spec) return spec;
  const leg = LEGION_MIN[legionId];
  return leg ? { id: chapterId, name: chapterId, geneseed: `Как у ${leg.name}` } : null;
}
