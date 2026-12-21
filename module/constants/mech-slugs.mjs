// module/constants/mech-slugs.mjs
// Канонические идентификаторы механически значимых предметов (system.slug).
// Механики проверяют slug в первую очередь; пока slug пустой (старые миры),
// используется совместимый фоллбэк по локализованному имени/типу.

/**
 * Реестр механических slug-идентификаторов для предметов актора (исключая транспорт/корабли).
 * Ключ — канонический slug, значение:
 *   types   — допустимые Document type (или null, если тип не ограничивается)
 *   pattern — регексп фоллбэка по item.name, когда system.slug ещё не задан
 */
export const MECH_SLUGS = Object.freeze({
  "beyond-human":     { types: ["talent"], pattern: /Beyond Human|За Гранью Человека/i },
  "natural-armour":   { types: ["trait"],  pattern: /Natural Armou?r|Естественная Броня/i },
  "machine":          { types: ["trait"],  pattern: /^Machine|Машина/i },
  "daemonic":         { types: ["trait"],  pattern: /Daemonic(?![A-Za-z])|Демонический/i },
  "clone-field":      { types: null,       pattern: /Clone Field|Клонирующее Поле/i },
  "holo-field":       { types: null,       pattern: /Holo-?Field|Голо-?Поле|Голополе/i },
  "armour-training":  { types: ["talent"], pattern: /Armou?r Training|Тренировка в Броне/i },
  "graceful-giant":   { types: null,       pattern: /Graceful Giant|Изящный Гигант/i },
  "mental-fortitude": { types: ["talent"], pattern: /^Mental Fortitude\b|Ментальная Стойкость/i },
  "true-faith":       { types: ["trait", "talent", "ability"], pattern: /True Faith|Истинная Вера/i },
  "blessed":          { types: ["trait"],  pattern: /^Blessed|Благословл?[её]нный/i },
  "touched-by-fate":  { types: ["trait"],  pattern: /Touched by the Fate|Избранный Судьбой/i },
  "golden-blood":     { types: ["trait"],  pattern: /Golden Blood|Золотая Кровь/i },
  "saint-blood":      { types: ["trait"],  pattern: /Saint Blood|Кровь Святого/i },
  "blunted":          { types: ["trait"],  pattern: /^Blunted\b|Притуплённый/i },
  "bottomless-soul":  { types: ["talent"], pattern: /Bottomless Soul|Бездонная Душа/i },
  "armour-monger":    { types: ["talent"], pattern: /^Armour-Monger\b|(?<![а-яёa-z0-9_])Бронник(?![а-яёa-z0-9_])/i },
  "hardened-skin":    { types: null,       pattern: /Затвердевш[а-яё]*\s+Кож|Hardened\s*Skin|Gnarlskin/i },
  "artificer-armour": { types: ["armor"],  pattern: /Artificer|Мастерск|Реликтов/i },
  "transteel":        { types: ["armor"],  pattern: /Transteel|Транстал/i },
  "quadruped":        { types: ["trait"],  pattern: /^Quadruped\b|Четвероног/i },
  "amorphous":        { types: ["trait"],  pattern: /^Amorphous\b|Аморфн/i },
  "virtual-memory":   { types: ["talent"], pattern: /^Virtual Memory\b|Виртуальная Память/i },
  "power-cache":      { types: ["talent"], pattern: /^Power Cache\b|Запас Энергии|Силовой Заряд/i }
});

/** Привести произвольный slug к нормализованному виду. */
export function normalizeSlug(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Сформировать канонический slug таланта по его EN/RU имени:
 * «Mighty Shot / Меткий Выстрел (Heavy)» → «mighty-shot».
 */
export function toTalentSlug(name) {
  let en = String(name ?? "").split(" / ")[0].trim();
  const pm = en.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (pm) en = pm[1].trim();
  return en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/**
 * Подобрать канонический slug по данным предмета, если system.slug ещё пуст.
 * Не изменяет переданный объект.
 */
export function inferMechSlug(item) {
  const existing = normalizeSlug(item?.system?.slug);
  if (existing) return existing;
  const type = item?.type || "";
  const name = String(item?.name || "");
  for (const [slug, def] of Object.entries(MECH_SLUGS)) {
    if (def.types && !def.types.includes(type)) continue;
    if (def.pattern.test(name)) return slug;
  }
  if (type === "talent") return toTalentSlug(name);
  return "";
}

/**
 * Проверить, относится ли предмет к механике `mechSlug`.
 * Если у предмета заполнен system.slug — решение принимается строго по slug
 * (переименование предмета пользователем больше не ломает механику).
 */
export function itemHasMech(item, mechSlug) {
  if (!item || !mechSlug) return false;
  const target = normalizeSlug(mechSlug);
  const rawSlug = normalizeSlug(item.system?.slug);
  if (rawSlug) {
    return rawSlug === target || rawSlug.endsWith(`:${target}`);
  }
  const def = MECH_SLUGS[target];
  if (!def) return false;
  if (def.types && !def.types.includes(item.type)) return false;
  return def.pattern.test(String(item.name || ""));
}
