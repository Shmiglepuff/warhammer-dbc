// module/constants/homebrew-registry.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Реестр хоумрулов мира Warhammer DBC (чистые данные, нормализация, JSON I/O).
//  Слой 1 (constants): строго без импортов из apps/, sheets/, combat/, boot/, seed/.
// ═══════════════════════════════════════════════════════════════════════════

export const HOMEBREW_NS = "warhammer-dbc";
export const HOMEBREW_SETTING = "homebrewRegistry";
export const HOMEBREW_SCHEMA_VERSION = 1;

export const MAX_ENTRIES_PER_CATEGORY = 500;
export const MAX_IMPORT_BYTES = 64 * 1024 * 1024;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const HOMEBREW_RACE_OPTIONS = Object.freeze([
  { value: "any",       label: "Любая раса" },
  { value: "human",     label: "Человек" },
  { value: "astartes",  label: "Астартес" },
  { value: "custodes",  label: "Кустодий" },
  { value: "azuriane",  label: "Азуриане" },
  { value: "drukhari",  label: "Друкхари" },
  { value: "ynnari",    label: "Иннари" },
  { value: "harlequin", label: "Арлекин" },
  { value: "exodite",   label: "Экзодит" },
  { value: "halfEldar", label: "Полуэльдар" },
  { value: "sslyth",    label: "Сслит" },
  { value: "ogryn",     label: "Огрин" }
]);

export const HOMEBREW_ALIGN_OPTIONS = Object.freeze([
  { value: "any",      label: "Любая сторона" },
  { value: "loyalist", label: "Лоялист (Империум)" },
  { value: "heretic",  label: "Хаос / Еретик" },
  { value: "renegade", label: "Ренегат" },
  { value: "xenos",    label: "Ксенос" }
]);

export const HOMEBREW_APTITUDE_OPTIONS = Object.freeze([
  { value: "",           label: "— нет —" },
  { value: "ws",         label: "Рукопашный навык (WS)" },
  { value: "bs",         label: "Стрелковый навык (BS)" },
  { value: "s",          label: "Сила (S)" },
  { value: "t",          label: "Стойкость (T)" },
  { value: "ag",         label: "Ловкость (A)" },
  { value: "int",        label: "Интеллект (I)" },
  { value: "per",        label: "Восприятие (P)" },
  { value: "wp",         label: "Воля (W)" },
  { value: "fel",        label: "Товарищество (F)" },
  { value: "offence",    label: "Нападение" },
  { value: "defence",    label: "Защита" },
  { value: "finesse",    label: "Искусность" },
  { value: "fieldcraft", label: "Полевые навыки" },
  { value: "knowledge",  label: "Знание" },
  { value: "social",     label: "Социальное" },
  { value: "tech",       label: "Техника" },
  { value: "psyker",     label: "Псайкер" },
  { value: "general",    label: "Общее" }
]);

export const HOMEBREW_ORIGIN_BRANCHES = Object.freeze([
  { value: "homeworld",  label: "Родной мир" },
  { value: "background", label: "Происхождение / Служба" },
  { value: "loyalist",   label: "Империум (Книга Трона)" },
  { value: "chaos",      label: "Хаос / Варбанда" },
  { value: "aeldari",    label: "Аэльдари / Комморраг" },
  { value: "custom",     label: "Особое происхождение" }
]);

export const HOMEBREW_ITEM_TYPES = Object.freeze([
  { value: "weapon",     label: "Оружие" },
  { value: "armor",      label: "Броня" },
  { value: "gear",       label: "Снаряжение" },
  { value: "tool",       label: "Инструмент" },
  { value: "drug",       label: "Препарат / Химия" },
  { value: "implant",    label: "Имплант" },
  { value: "cybernetic", label: "Кибернетика" },
  { value: "forcefield", label: "Силовое поле" },
  { value: "ammo",       label: "Боеприпасы" },
  { value: "weaponMod",  label: "Модификация оружия" },
  { value: "armorMod",   label: "Модификация брони" }
]);

const VALID_RACES = new Set(HOMEBREW_RACE_OPTIONS.map(o => o.value));
const VALID_ALIGNS = new Set(HOMEBREW_ALIGN_OPTIONS.map(o => o.value));
const VALID_APTS = new Set(HOMEBREW_APTITUDE_OPTIONS.map(o => o.value));
const VALID_BRANCHES = new Set(HOMEBREW_ORIGIN_BRANCHES.map(o => o.value));
const VALID_ITEM_TYPES = new Set(HOMEBREW_ITEM_TYPES.map(o => o.value));

export const HOMEBREW_CATEGORY_ORDER = Object.freeze([
  "archetype",
  "elite",
  "talent",
  "trait",
  "origin",
  "item"
]);

/** Метаданные и спецификация полей 6 категорий хоумрулов мира. */
export const HOMEBREW_CATEGORIES = Object.freeze({
  archetype: Object.freeze({
    key: "archetype",
    label: "Архетипы",
    singular: "Архетип",
    icon: "fa-solid fa-user-shield",
    canInstantiate: false,
    subtitle: "Собственные стартовые архетипы персонажей, навыки, таланты, снаряжение и особая черта.",
    fields: Object.freeze([
      { key: "name",        label: "Название",            type: "text",     required: true,  placeholder: "Например: Инквизитор-Пурист" },
      { key: "race",        label: "Раса",                type: "select",   options: HOMEBREW_RACE_OPTIONS, default: "human" },
      { key: "align",       label: "Сторона",             type: "select",   options: HOMEBREW_ALIGN_OPTIONS, default: "any" },
      { key: "wounds",      label: "Стартовые Раны",      type: "text",     placeholder: "10+1d5", default: "10+1d5" },
      { key: "skills",      label: "Навыки",              type: "textarea", rows: 2, placeholder: "Awareness, Scrutiny, Common Lore (Imperium)" },
      { key: "talents",     label: "Таланты",             type: "textarea", rows: 2, placeholder: "Jaded, Peer (Inquisition), Weapon Training (SP)" },
      { key: "gear",        label: "Стартовое снаряжение",type: "textarea", rows: 2, placeholder: "Болт-пистолет (Good.Q), Карапасная броня" },
      { key: "trait",       label: "Особенность архетипа",type: "textarea", rows: 2, placeholder: "Название: механический эффект особенности" },
      { key: "description", label: "Описание и лор",      type: "textarea", rows: 3, placeholder: "Краткая концепция и роль в отряде" }
    ])
  }),
  elite: Object.freeze({
    key: "elite",
    label: "Элитные архетипы",
    singular: "Элитный архетип",
    icon: "fa-solid fa-crown",
    canInstantiate: false,
    subtitle: "Особые пути возвышения, требования, цена в XP, черты и уникальные таланты.",
    fields: Object.freeze([
      { key: "name",        label: "Название",          type: "text",     required: true, placeholder: "Например: Охотник на Демонов" },
      { key: "xpCost",      label: "Стоимость (XP)",    type: "number",   min: 0, max: 50000, step: 50, default: 1000 },
      { key: "reqs",        label: "Требования",        type: "textarea", rows: 2, placeholder: "WP 45+, Forbidden Lore (Daemons)+10, одобрение ГМ" },
      { key: "traits",      label: "Черты (по строкам)",type: "lines",    rows: 3, placeholder: "Несломленный дух: +10 против Страха\nЗнаток Варпа: ..." },
      { key: "talents",     label: "Таланты (по строкам)", type: "lines", rows: 3, placeholder: "Изгнание (500 XP)\nПечать Чистоты (750 XP)" },
      { key: "description", label: "Описание",          type: "textarea", rows: 3, placeholder: "История ордена или доктрины" }
    ])
  }),
  talent: Object.freeze({
    key: "talent",
    label: "Таланты",
    singular: "Талант",
    icon: "fa-solid fa-star",
    canInstantiate: true,
    subtitle: "Пользовательские таланты с уровнем, склонностями и возможностью создать Item в мире.",
    fields: Object.freeze([
      { key: "name",        label: "Название",     type: "text",     required: true, placeholder: "Например: Тактический Инстинкт" },
      { key: "tier",        label: "Уровень (1–3)",type: "number",   min: 1, max: 3, step: 1, default: 1 },
      { key: "apt1",        label: "Склонность 1", type: "select",   options: HOMEBREW_APTITUDE_OPTIONS, default: "general" },
      { key: "apt2",        label: "Склонность 2", type: "select",   options: HOMEBREW_APTITUDE_OPTIONS, default: "" },
      { key: "requirement", label: "Требования",   type: "text",     placeholder: "Int 40+, Awareness+10" },
      { key: "benefit",     label: "Польза / Эффект", type: "textarea", rows: 3, placeholder: "+10 к инициативе в первом раунде засады..." },
      { key: "description", label: "Заметки",      type: "textarea", rows: 2, placeholder: "Дополнительные пояснения" }
    ])
  }),
  trait: Object.freeze({
    key: "trait",
    label: "Черты",
    singular: "Черта",
    icon: "fa-solid fa-dna",
    canInstantiate: true,
    subtitle: "Собственные черты (трейты) существ и персонажей с опциональным рейтингом X.",
    fields: Object.freeze([
      { key: "name",        label: "Название",       type: "text",     required: true, placeholder: "Например: Хитиновый Панцирь" },
      { key: "value",       label: "Рейтинг (X)",    type: "text",     placeholder: "Оставьте пустым или число, напр. 4" },
      { key: "description", label: "Описание эффекта", type: "textarea", rows: 4, placeholder: "Даёт +X к природной броне и сопротивление ядам." }
    ])
  }),
  origin: Object.freeze({
    key: "origin",
    label: "Происхождения",
    singular: "Происхождение",
    icon: "fa-solid fa-globe",
    canInstantiate: false,
    subtitle: "Родные миры, службы, фракционные ветки, модификаторы и особый бонус.",
    fields: Object.freeze([
      { key: "name",        label: "Название",      type: "text",     required: true, placeholder: "Например: Мир-Гробница Фронтира" },
      { key: "branch",      label: "Ветка / Тип",   type: "select",   options: HOMEBREW_ORIGIN_BRANCHES, default: "homeworld" },
      { key: "mods",        label: "Модификаторы",  type: "text",     placeholder: "+5 WP, +5 Per, −5 Fel" },
      { key: "bonus",       label: "Особый бонус",  type: "textarea", rows: 3, placeholder: "Переброс проваленных тестов Страха против ксеносов..." },
      { key: "description", label: "Описание",      type: "textarea", rows: 3, placeholder: "Особенности культуры, климата и воспитания" }
    ])
  }),
  item: Object.freeze({
    key: "item",
    label: "Предметы",
    singular: "Предмет",
    icon: "fa-solid fa-toolbox",
    canInstantiate: true,
    subtitle: "Оружие, броня, снаряжение, химия, импланты и артефакты с выдачей в мир или на токен.",
    fields: Object.freeze([
      { key: "name",        label: "Название",           type: "text",     required: true, placeholder: "Например: Реликтовый Болт-Карабин" },
      { key: "itemType",    label: "Тип предмета",       type: "select",   options: HOMEBREW_ITEM_TYPES, default: "weapon" },
      { key: "rarity",      label: "Доступность (−5..+9)", type: "number", min: -5, max: 9, step: 1, default: 0 },
      { key: "weight",      label: "Вес (кг)",           type: "number",   min: 0, max: 10000, step: 0.1, default: 0 },
      { key: "damage",      label: "Урон / Эффект",      type: "text",     placeholder: "1d10+5 X (для брони можно пусто)" },
      { key: "ap",          label: "Пробитие Pen / Броня AP", type: "number", min: 0, max: 100, step: 1, default: 0 },
      { key: "description", label: "Описание и свойства",type: "textarea", rows: 4, placeholder: "Tearing, Reliable. Описание и особые правила..." }
    ])
  })
});

function _cleanStr(val, maxLen = 400) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function _clampNum(val, min, max, fallback = 0, decimals = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  if (decimals <= 0) return Math.round(clamped);
  const f = 10 ** decimals;
  return Math.round(clamped * f) / f;
}

function _cleanLines(val, maxItems = 40, maxLen = 300) {
  const rawList = Array.isArray(val)
    ? val
    : (typeof val === "string" ? val.split(/\r?\n/) : []);
  const out = [];
  for (const item of rawList) {
    if (out.length >= maxItems) break;
    let line = "";
    if (Array.isArray(item)) {
      line = item.map(p => _cleanStr(p, maxLen)).filter(Boolean).join(": ");
    } else if (item && typeof item === "object") {
      const nm = _cleanStr(item.name || item.title, 120);
      const txt = _cleanStr(item.benefit || item.text || item.description, maxLen);
      line = nm && txt ? `${nm}: ${txt}` : (nm || txt);
    } else {
      line = _cleanStr(item, maxLen);
    }
    if (line) out.push(line.slice(0, maxLen));
  }
  return out;
}

function _sanitizeId(rawId, category, name) {
  const direct = _cleanStr(rawId, 64).replace(/[^a-zA-Z0-9_-]/g, "");
  if (direct && !UNSAFE_KEYS.has(direct)) return direct;
  const slug = _cleanStr(name, 32)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const rand = Math.random().toString(36).slice(2, 7);
  return `hb_${category}_${slug || "entry"}_${rand}`.slice(0, 64);
}

function _dedupeId(baseId, existingIds) {
  if (!(existingIds instanceof Set)) return baseId;
  let id = baseId;
  let seq = 2;
  while (existingIds.has(id) || UNSAFE_KEYS.has(id)) {
    id = `${baseId.slice(0, 56)}_${seq++}`;
  }
  existingIds.add(id);
  return id;
}

/** Создаёт пустой валидный объект реестра хоумрулов. */
export function emptyHomebrewRegistry() {
  return {
    version: HOMEBREW_SCHEMA_VERSION,
    archetype: [],
    elite: [],
    talent: [],
    trait: [],
    origin: [],
    item: []
  };
}

/**
 * Нормализует и строго санитизирует одну запись хоумрула заданной категории.
 * Возвращает `null`, если категория неизвестна или имя пустое.
 */
export function normalizeHomebrewEntry(category, raw, { existingIds = null } = {}) {
  if (!Object.prototype.hasOwnProperty.call(HOMEBREW_CATEGORIES, category)) return null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const name = _cleanStr(raw.name, 120);
  if (!name) return null;

  const id = _dedupeId(_sanitizeId(raw.id, category, name), existingIds);
  const enabled = raw.enabled !== false;
  const source = _cleanStr(raw.source, 80) || "Хоумрул мира";
  const updatedAt = _cleanStr(raw.updatedAt, 40) || "";

  if (category === "archetype") {
    const race = VALID_RACES.has(raw.race) ? raw.race : "human";
    const align = VALID_ALIGNS.has(raw.align) ? raw.align : "any";
    const traitVal = (raw.trait && typeof raw.trait === "object" && !Array.isArray(raw.trait))
      ? [_cleanStr(raw.trait.name, 120), _cleanStr(raw.trait.benefit || raw.trait.description, 600)].filter(Boolean).join(": ")
      : _cleanStr(raw.trait, 800);
    return {
      id,
      name,
      enabled,
      source,
      updatedAt,
      race,
      align,
      wounds: _cleanStr(raw.wounds, 32) || "10+1d5",
      skills: _cleanStr(raw.skills, 1000),
      talents: _cleanStr(raw.talents, 1000),
      gear: _cleanStr(raw.gear, 1000),
      trait: traitVal,
      description: _cleanStr(raw.description ?? raw.desc, 4000)
    };
  }

  if (category === "elite") {
    return {
      id,
      name,
      enabled,
      source,
      updatedAt,
      xpCost: _clampNum(raw.xpCost ?? raw.cost, 0, 50000, 1000, 0),
      reqs: _cleanStr(raw.reqs ?? raw.req, 1000),
      traits: _cleanLines(raw.traits, 40, 400),
      talents: _cleanLines(raw.talents, 40, 400),
      description: _cleanStr(raw.description ?? raw.desc, 4000)
    };
  }

  if (category === "talent") {
    const apt1Raw = _cleanStr(raw.apt1 ?? raw.aptitudes?.[0], 32);
    const apt2Raw = _cleanStr(raw.apt2 ?? raw.aptitudes?.[1], 32);
    return {
      id,
      name,
      enabled,
      source,
      updatedAt,
      tier: _clampNum(raw.tier, 1, 3, 1, 0),
      apt1: VALID_APTS.has(apt1Raw) ? apt1Raw : "general",
      apt2: VALID_APTS.has(apt2Raw) ? apt2Raw : "",
      requirement: _cleanStr(raw.requirement ?? raw.reqs, 400),
      benefit: _cleanStr(raw.benefit, 2500),
      description: _cleanStr(raw.description ?? raw.desc, 2500)
    };
  }

  if (category === "trait") {
    return {
      id,
      name,
      enabled,
      source,
      updatedAt,
      value: _cleanStr(raw.value ?? raw.rating, 32),
      description: _cleanStr(raw.description ?? raw.benefit ?? raw.desc, 4000)
    };
  }

  if (category === "origin") {
    const branch = VALID_BRANCHES.has(raw.branch) ? raw.branch : "homeworld";
    return {
      id,
      name,
      enabled,
      source,
      updatedAt,
      branch,
      mods: _cleanStr(raw.mods, 240),
      bonus: _cleanStr(raw.bonus, 2000),
      description: _cleanStr(raw.description ?? raw.desc, 4000)
    };
  }

  // category === "item"
  const itemType = VALID_ITEM_TYPES.has(raw.itemType) ? raw.itemType : "gear";
  return {
    id,
    name,
    enabled,
    source,
    updatedAt,
    itemType,
    rarity: _clampNum(raw.rarity ?? raw.availability, -5, 9, 0, 0),
    weight: _clampNum(raw.weight, 0, 10000, 0, 2),
    damage: _cleanStr(raw.damage, 80),
    ap: _clampNum(raw.ap ?? raw.penetration, 0, 100, 0, 0),
    description: _cleanStr(raw.description ?? raw.desc, 4000)
  };
}

/** Нормализует полный реестр хоумрулов (с защитой от __proto__/мусора и дублей ID). */
export function normalizeHomebrewRegistry(raw) {
  const out = emptyHomebrewRegistry();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;

  const container = (raw.categories && typeof raw.categories === "object" && !Array.isArray(raw.categories))
    ? raw.categories
    : raw;

  for (const cat of HOMEBREW_CATEGORY_ORDER) {
    if (!Object.prototype.hasOwnProperty.call(container, cat)) continue;
    const list = Array.isArray(container[cat]) ? container[cat] : [];
    const seenIds = new Set();
    for (const item of list) {
      if (out[cat].length >= MAX_ENTRIES_PER_CATEGORY) break;
      const norm = normalizeHomebrewEntry(cat, item, { existingIds: seenIds });
      if (norm) out[cat].push(norm);
    }
  }
  return out;
}

/** Считает общее количество записей и по категориям. */
export function countHomebrewEntries(registry) {
  const norm = normalizeHomebrewRegistry(registry);
  const byCategory = {};
  let total = 0;
  for (const cat of HOMEBREW_CATEGORY_ORDER) {
    byCategory[cat] = norm[cat].length;
    total += norm[cat].length;
  }
  return { total, byCategory };
}

/** Экспортирует реестр хоумрулов в аккуратный JSON для переноса между мирами. */
export function exportHomebrewJson(registry) {
  const norm = normalizeHomebrewRegistry(registry);
  const payload = {
    system: HOMEBREW_NS,
    schemaVersion: HOMEBREW_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...norm
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Разбирает и валидирует JSON-импорт хоумрулов, отсекая опасные ключи (`__proto__`, `constructor`, `prototype`).
 * Возвращает `{ ok, registry, count, countsByCategory, error }`.
 */
export function parseHomebrewImportJson(jsonText) {
  if (typeof jsonText !== "string" || !jsonText.trim()) {
    return { ok: false, registry: null, count: 0, countsByCategory: {}, error: "Пустой JSON-ввод." };
  }
  if (new TextEncoder().encode(jsonText).length > MAX_IMPORT_BYTES) {
    return { ok: false, registry: null, count: 0, countsByCategory: {}, error: "Файл импорта превышает лимит 64 МБ." };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText, (key, value) => (UNSAFE_KEYS.has(key) ? undefined : value));
  } catch (err) {
    return { ok: false, registry: null, count: 0, countsByCategory: {}, error: `Ошибка синтаксиса JSON: ${err.message}` };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, registry: null, count: 0, countsByCategory: {}, error: "Корень JSON должен быть объектом." };
  }

  const sourceObj = (parsed.categories && typeof parsed.categories === "object" && !Array.isArray(parsed.categories))
    ? parsed.categories
    : parsed;

  if (HOMEBREW_CATEGORY_ORDER.some(cat => Array.isArray(sourceObj[cat]) && sourceObj[cat].length > MAX_ENTRIES_PER_CATEGORY)) {
    return { ok: false, registry: null, count: 0, countsByCategory: {}, error: "В категории больше 500 записей." };
  }
  const hasKnownCategory = HOMEBREW_CATEGORY_ORDER.some(cat =>
    Object.prototype.hasOwnProperty.call(sourceObj, cat) && Array.isArray(sourceObj[cat])
  );
  if (!hasKnownCategory) {
    return {
      ok: false,
      registry: null,
      count: 0,
      countsByCategory: {},
      error: "JSON не содержит ни одной известной категории хоумрулов (archetype, elite, talent, trait, origin, item)."
    };
  }

  const registry = normalizeHomebrewRegistry(parsed);
  const { total, byCategory } = countHomebrewEntries(registry);
  if (total === 0) {
    return {
      ok: false,
      registry: null,
      count: 0,
      countsByCategory: byCategory,
      error: "В файле импорта не найдено ни одной валидной записи (у каждой записи должно быть имя)."
    };
  }

  return { ok: true, registry, count: total, countsByCategory: byCategory, error: "" };
}

/** Читает полный реестр хоумрулов из мировой настройки Foundry безопасно (с фоллбэком на пустой). */
export function readHomebrewRegistry() {
  try {
    const g = globalThis.game;
    if (g?.settings?.settings?.has?.(`${HOMEBREW_NS}.${HOMEBREW_SETTING}`)) {
      return normalizeHomebrewRegistry(g.settings.get(HOMEBREW_NS, HOMEBREW_SETTING));
    }
    if (typeof g?.settings?.get === "function") {
      return normalizeHomebrewRegistry(g.settings.get(HOMEBREW_NS, HOMEBREW_SETTING));
    }
  } catch {
    // Вне Foundry или настройка ещё не зарегистрирована
  }
  return emptyHomebrewRegistry();
}

/**
 * Возвращает только включённые (`enabled !== false`) записи указанной категории из мира.
 * Безопасно возвращает `[]` вне Foundry или при ошибке чтения.
 */
export function getHomebrewEntries(category) {
  if (!Object.prototype.hasOwnProperty.call(HOMEBREW_CATEGORIES, category)) return [];
  const reg = readHomebrewRegistry();
  return reg[category]
    .filter(entry => entry && entry.enabled !== false)
    .map(entry => ({ ...entry }));
}

/**
 * Чистое немутирующее слияние базового справочника (Array или Record) с активными хоумрулами категории.
 * Для тестов можно передать `options.entries` явно, не обращаясь к `game.settings`.
 */
export function mergeWithHomebrew(baseList, category, { entries = null } = {}) {
  const hbRaw = Array.isArray(entries)
    ? entries
        .map(e => normalizeHomebrewEntry(category, e))
        .filter(e => e && e.enabled !== false)
    : getHomebrewEntries(category);

  const tagged = hbRaw.map(e => ({ ...e, isHomebrew: true }));

  if (Array.isArray(baseList)) {
    const seen = new Set(baseList.map(x => x?.id).filter(Boolean));
    const extras = tagged.filter(e => !seen.has(e.id));
    return [...baseList, ...extras];
  }

  if (baseList && typeof baseList === "object") {
    const merged = { ...baseList };
    for (const entry of tagged) {
      if (!UNSAFE_KEYS.has(entry.id)) {
        merged[entry.id] = entry;
      }
    }
    return merged;
  }

  return tagged;
}

/**
 * Объединяет два реестра хоумрулов (mode: "merge" | "replace") без мутации аргументов.
 */
export function combineHomebrewRegistries(currentRegistry, incomingRegistry, mode = "merge") {
  const inc = normalizeHomebrewRegistry(incomingRegistry);
  if (mode === "replace") return inc;

  const cur = normalizeHomebrewRegistry(currentRegistry);
  const out = emptyHomebrewRegistry();
  for (const cat of HOMEBREW_CATEGORY_ORDER) {
    const byId = new Map();
    for (const e of cur[cat]) byId.set(e.id, { ...e });
    for (const e of inc[cat]) byId.set(e.id, { ...e });
    out[cat] = [...byId.values()];
  }
  return out;
}

/**
 * Формирует валидный payload для `Item.create` / `actor.createEmbeddedDocuments("Item", [payload])`
 * с мета-флагом `flags["warhammer-dbc"].homebrewId`.
 */
export function buildFoundryItemDataFromHomebrew(category, rawEntry) {
  const entry = normalizeHomebrewEntry(category, rawEntry);
  if (!entry) return null;

  const flags = {
    [HOMEBREW_NS]: {
      homebrewId: entry.id,
      homebrewCategory: category
    }
  };

  if (category === "talent") {
    const aptitudes = [entry.apt1, entry.apt2].filter(Boolean);
    return {
      name: entry.name,
      type: "talent",
      system: {
        book: "houserules",
        source: entry.source || "Хоумрул мира",
        tier: entry.tier,
        aptitudes,
        requirement: entry.requirement,
        benefit: entry.benefit,
        description: entry.description || entry.benefit
      },
      flags
    };
  }

  if (category === "trait") {
    const numVal = Number(entry.value);
    const hasRating = entry.value !== "" && Number.isFinite(numVal);
    return {
      name: hasRating && !entry.name.includes("(") ? `${entry.name} (${numVal})` : entry.name,
      type: "trait",
      system: {
        book: "houserules",
        source: entry.source || "Хоумрул мира",
        hasRating,
        rating: hasRating ? numVal : 0,
        benefit: entry.description,
        description: entry.description
      },
      flags
    };
  }

  if (category === "item") {
    const type = VALID_ITEM_TYPES.has(entry.itemType) ? entry.itemType : "gear";
    const baseSys = {
      book: "houserules",
      source: entry.source || "Хоумрул мира",
      availability: entry.rarity,
      weight: entry.weight,
      description: entry.description
    };
    if (type === "weapon") {
      const suffix = entry.damage?.match(/\s+([IXER])$/i);
      baseSys.damage = (suffix ? entry.damage.slice(0, suffix.index) : entry.damage) || "1d10";
      if (suffix) baseSys.damageType = { I: "impact", X: "blast", E: "energy", R: "rending" }[suffix[1].toUpperCase()];
      baseSys.penetration = entry.ap;
      baseSys.special = entry.description.slice(0, 200);
    } else if (type === "armor") {
      const ap = entry.ap;
      baseSys.head = ap;
      baseSys.body = ap;
      baseSys.leftArm = ap;
      baseSys.rightArm = ap;
      baseSys.leftLeg = ap;
      baseSys.rightLeg = ap;
    } else if (type === "forcefield") {
      baseSys.ratingMax = Math.max(1, Math.min(99, entry.ap || 35));
      baseSys.currentRating = baseSys.ratingMax;
    } else {
      baseSys.effect = entry.damage || entry.description.slice(0, 300);
    }
    return {
      name: entry.name,
      type,
      system: baseSys,
      flags
    };
  }

  return null;
}
