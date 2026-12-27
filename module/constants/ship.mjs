// ════════════════════════════════════════════════════════════════════════
//  Константы пустотных кораблей (Warhammer DBC).
//  Лист корабля: характеристики, узлы (компоненты), бюджеты Энергии/
//  Пространства/Очков Корабля.
// ════════════════════════════════════════════════════════════════════════

// Характеристики корпуса (база; узлы их модифицируют).
export const SHIP_CHARS = {
  speed:           { abbr: "SPD", label: "Скорость" },
  manoeuvrability: { abbr: "MN",  label: "Манёвренность" },
  detection:       { abbr: "DT",  label: "Обнаружение" },
  voidShields:     { abbr: "VS",  label: "Пустотные щиты" },
  armour:          { abbr: "ARM", label: "Броня" },
  turretRating:    { abbr: "TR",  label: "Класс турелей" }
};

// Дуги орудийной оснащённости (Weapon Capacity).
export const SHIP_WEAPON_ARCS = {
  port:    "Левый борт (ЛБ)",
  star:    "Правый борт (ПБ)",
  dorsal:  "Надпалубное (НП)",
  prow:    "Носовое (Н)",
  keel:    "Килевое (К)"
};

// Офицерские должности корабля (по умолчанию; переименовываемы + свои).
export const OFFICER_POSTS = [
  "Капитан", "Старпом", "Хормейстер", "Навигатор", "Магос Механикус",
  "Старший Медикарий", "Старший Апотекарий", "Мастер-канонир", "Мастер пустотных щитов",
  "Мастер вокса", "Мастер авгуров", "Мастер полёта", "Мастер плети",
  "Мастер порядка", "Комиссар", "Исповедник", "Квартирмейстер"
];

// Порядок позиций Орудийной оснащённости для отображения.
export const WC_ORDER = ["prow", "dorsal", "port", "star", "keel"];
// Коды из строки WC корпуса (напр. «Н1, ПБ1, ЛБ1») → ключ позиции.
const WC_CODE = { "Н": "prow", "НП": "dorsal", "ПБ": "star", "ЛБ": "port", "К": "keel" };

/**
 * Разбор строки Орудийной оснащённости (Weapon Capacity) корпуса в число
 * слотов по позициям: { prow, dorsal, port, star, keel }.
 * Понимает «Н1, ПБ1, ЛБ1», «1НП, 1ПБ», «НП2» и т.п.
 */
export function parseWeaponCapacity(str) {
  const out = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  if (!str) return out;
  for (const tok of String(str).split(/[,;/]+/)) {
    const letters = (tok.match(/[А-Яа-яЁё]+/) || [""])[0].toUpperCase().replace(/\s+/g, "");
    const num = parseInt((tok.match(/\d+/) || ["1"])[0]) || 1;
    const key = WC_CODE[letters];
    if (key) out[key] += num;
  }
  return out;
}

const LOC_REQ_ARC_TOKENS = Object.freeze({
  "н": "prow", "нп": "dorsal", "лб": "port", "пб": "star", "к": "keel",
  prow: "prow", dorsal: "dorsal", port: "port", star: "star", keel: "keel"
});

/** Разбирает Location Requirements орудия (из shipProps или aspects) в список ключей дуг. */
export function parseWeaponLocationArcs(sys = {}) {
  const out = [];
  const pushTokens = (raw) => {
    for (const tok of String(raw || "").split(/[,;/\s]+/)) {
      const k = LOC_REQ_ARC_TOKENS[tok.trim().toLowerCase()];
      if (k && !out.includes(k)) out.push(k);
    }
  };
  for (const p of (Array.isArray(sys?.shipProps) ? sys.shipProps : [])) {
    if (p?.key === "locationReq" && p.value) pushTokens(p.value);
  }
  if (!out.length && sys?.aspects) {
    const m = String(sys.aspects).match(/Location\s+Requirements\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
    if (m) pushTokens(m[1]);
  }
  return out;
}

/** Возвращает true, если корабельный узел установлен на корабле (не лежит в трюме). */
export function isShipComponentInstalled(item) {
  return item?.type === "component" && !item.system?.stored;
}

/**
 * Подбирает свободную дугу при установке орудия на корабль (из библиотеки или drag-and-drop),
 * если дуга ещё не задана: сначала по Location Requirements, иначе — только если
 * у корпуса осталась ровно одна дуга со свободным местом.
 */
export function pickDefaultWeaponArc(actor, itemData) {
  const sys = itemData?.system || {};
  if ((itemData?.type || "component") !== "component" || sys.kind !== "weapon") return "";
  if (sys.weapon?.wType === "bay") return "";
  if (sys.weapon?.arc && WC_ORDER.includes(sys.weapon.arc)) return sys.weapon.arc;
  const items = Array.isArray(actor?.items) ? actor.items : [...(actor?.items?.values?.() ?? actor?.items ?? [])];
  const hull = items.find(i => isShipComponentInstalled(i) && i.system?.kind === "hull");
  if (!hull) return "";
  const cap = parseWeaponCapacity(hull.system?.hull?.weaponCapacity || "");
  const used = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  for (const it of items) {
    if (!isShipComponentInstalled(it) || it.system?.kind !== "weapon" || it.system?.weapon?.wType === "bay") continue;
    const a = it.system.weapon?.arc;
    if (a && used[a] !== undefined) used[a]++;
  }
  const freeArcs = WC_ORDER.filter(k => (cap[k] || 0) > used[k]);
  if (!freeArcs.length) return "";
  const allowed = parseWeaponLocationArcs(sys);
  if (allowed.length) {
    return allowed.find(k => (cap[k] || 0) > used[k]) || "";
  }
  return freeArcs.length === 1 ? freeArcs[0] : "";
}

// Категории узлов (Components / Узлы).
export const SHIP_COMPONENT_CATEGORIES = {
  occulum:      "Оккулум навигатора",
  astropath:    "Астропатический узел",
  gellar:       "Поле Геллера",
  drive:        "Плазменный двигатель",
  warp:         "Варп-двигатель",
  voidShield:   "Пустотные щиты",
  bridge:       "Мостик",
  lifeSustainer:"Жизнеобеспечение",
  quarters:     "Жилые отсеки",
  augur:        "Ауспики / Авгуры",
  weapon:       "Орудие",
  hold:         "Грузовой трюм / Отсек",
  history: "Странность корабля",
  supplemental: "Улучшение",
  other:        "Прочее"
};

// Характеристика, которую модифицирует узел (для авто-суммирования).
export const SHIP_MOD_CHARS = {
  "":              "— нет —",
  speed:           "SPD (Скорость)",
  manoeuvrability: "MN (Манёвренность)",
  detection:       "DT (Обнаружение)",
  voidShields:     "VS (Пустотные щиты)",
  armour:          "ARM (Броня)",
  turretRating:    "TR (Класс турелей)",
  hullIntegrity:   "HI (Прочность корпуса)"
};

// Бюджет Очков Корабля (SP) от Бесчестья/Влияния капитана (Inf).
//   Книга Пустоты, с. 5. Среднее Inf округляется вверх.
export function spFromInfluence(inf) {
  const v = Math.ceil(Number(inf) || 0);
  if (v >= 51) return 85;
  if (v >= 41) return 75;
  if (v >= 31) return 65;
  if (v >= 21) return 55;
  if (v >= 11) return 45;
  return 35;
}

/** Оборудование обменивают на SP, базовая выучка 30. Стартовый потолок — CR 50. */
export function startingShipPoints(influences, equipment = 0, crewRating = 30) {
  const values = (Array.isArray(influences) ? influences : [influences]).map(Number).filter(Number.isFinite);
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
  const rating = Math.min(50, Math.max(20, Math.trunc((Number(crewRating) || 30) / 10) * 10));
  return spFromInfluence(mean) + Math.max(0, Math.trunc(Number(equipment) || 0)) * 2 + (30 - rating) / 2;
}

// Класс судна (категория корпуса) — для группировки/отыгрыша.
export const SHIP_TYPES = {
  transport:     "Транспорт",
  raider:        "Рейдер",
  frigate:       "Фрегат",
  lightCruiser:  "Лёгкий крейсер",
  cruiser:       "Крейсер",
  battlecruiser: "Линейный крейсер",
  grandCruiser:  "Гранд-крейсер",
  battleship:    "Линкор",
  other:         "Прочее"
};

// ── Грузы (Cargo / Load Capacity) ──────────────────────────────────────────
// Типы грузов с базовой Редкостью (R), примерами и рекомендуемыми покупателями
// (DoomBC + настольный FFG Rogue Trader + CRPG Warhammer 40,000: Rogue Trader).
// rarity — строка (часто диапазон «От −X до Y» или «Различное»), для справки.
export const CARGO_TYPES = [
  // Сырьё
  { key: "minerals",      group: "Сырьё",   label: "Минералы",          rarity: "От −2 до 0", examples: "Уголь, бедная руда; железная руда, обогащённая руда; адамантиевая руда", buyers: "Механикус, Флот", rMin: -2, rMax: 0 },
  { key: "rareMinerals",  group: "Сырьё",   label: "Редкие минералы",   rarity: "3",          examples: "Ноктилит (Чёрный камень), кристаллы варп-кварца, астролит", buyers: "Механикус, Чёрн. рынок", rMin: 3, rMax: 3 },
  { key: "materials",     group: "Сырьё",   label: "Материалы",         rarity: "−2",         examples: "Камень, кирпич, бетон; армаплас, сталебетон, пласталь; адамантий, керамит", buyers: "Флот, Механикус", rMin: -2, rMax: -2 },
  { key: "rareMaterials", group: "Сырьё",   label: "Редкие материалы",  rarity: "4",          examples: "Аурамит, психокостяной прокат, редкие сплавы ТЭТ", buyers: "Механикус, Касбаллика", rMin: 4, rMax: 4 },
  // Товары
  { key: "provisions",    group: "Товары",  label: "Провизия",          rarity: "От −3 до 1", examples: "Трупный крахмал, зерно, овощи, мясо, вода, выдержанный амасек, лхо-палочки", buyers: "Флот, Друзиане, Братство", rMin: -3, rMax: 1 },
  { key: "chemicals",     group: "Товары",  label: "Химикаты",          rarity: "От −2 до 2", examples: "Флогистон, промышленные газы, кислоты, хладагенты, реагенты", buyers: "Механикус, Флот", rMin: -2, rMax: 2 },
  { key: "medicaments",   group: "Товары",  label: "Медикаменты",       rarity: "От −1 до 4", examples: "Медпакеты, синтеплоть, боевые стимуляторы (Френзон/Слон), ампулы ювената", buyers: "Друзиане, Касбаллика", rMin: -1, rMax: 4 },
  { key: "luxury",        group: "Товары",  label: "Роскошь",           rarity: "От 0 до 4",  examples: "Украшения, шелка, деликатесы шпилей, специи, статуи, предметы искусства", buyers: "Братство, Касбаллика", rMin: 0, rMax: 4 },
  { key: "shells",      group: "Товары",   label: "Снаряды",          rarity: "R орудия −2", examples: "Выстрелы к макробатареям, ракетным батареям, торпедным аппаратам и нова-орудиям", buyers: "Флот", rMin: null, rMax: null },
  { key: "mines",       group: "Товары",   label: "Мины",             rarity: "0", examples: "Корабельные мины для постановщика минных полей", buyers: "Флот", rMin: 0, rMax: 0 },
  { key: "plasma",        group: "Товары",  label: "Плазма",            rarity: "0",          examples: "Плазменное топливо и топливные ячейки для корабельных реакторов", buyers: "Флот, Механикус", rMin: 0, rMax: 0 },
  { key: "fuel",          group: "Товары",  label: "Топливо",           rarity: "От −2 до 0", examples: "Прометий разной степени очистки, горючие смеси", buyers: "Флот, Братство", rMin: -2, rMax: 0 },
  { key: "tools",         group: "Товары",  label: "Инструменты",       rarity: "От −3 до 0", examples: "Промышленные и строительные инструменты — буры, резаки, комбиразводки и пр.", buyers: "Механикус, Флот", rMin: -3, rMax: 0 },
  { key: "weaponry",      group: "Товары",  label: "Вооружение",        rarity: "Любое",      examples: "Лазганы Муниторума, болтеры, плазма/мельта, силовые клинки, модификации", buyers: "Друзиане, Флот, Братство", rMin: null, rMax: null },
  { key: "ammo",          group: "Товары",  label: "Боеприпасы",        rarity: "От −3 до 4", examples: "Лазбатареи, пули, болты, плазма-колбы, снаряды нова-орудий, боеголовки", buyers: "Флот, Братство", rMin: -3, rMax: 4 },
  { key: "explosives",    group: "Товары",  label: "Взрывчатка",        rarity: "От −4 до 5", examples: "Гранаты, макроснаряды, бомбы, мины, мельта-гель, промышленная взрывчатка", buyers: "Флот, Братство", rMin: -4, rMax: 5 },
  { key: "parts",         group: "Товары",  label: "Запчасти",          rarity: "Различное",  examples: "Корабельные реле, плазмапроводы, части техники, авиации и силовой брони", buyers: "Флот, Механикус", rMin: null, rMax: null },
  { key: "armor",         group: "Товары",  label: "Броня",             rarity: "От −4 до 5", examples: "Флак-броня, панцирная броня, силовая броня (в т.ч. Астартес), модификации", buyers: "Друзиане, Флот", rMin: -4, rMax: 5 },
  { key: "machinery",     group: "Товары",  label: "Машинерия",         rarity: "От −2 до 3", examples: "Священные механизмы, сервоприводы, плазмапроводы, подъёмники, генераторы", buyers: "Механикус, Флот", rMin: -2, rMax: 3 },
  { key: "techComplex",   group: "Товары",  label: "Сложная техника",   rarity: "От −1 до 4", examples: "Инфопланшеты, ауспики, когитаторы, голографы, вокс-ретрансляторы", buyers: "Механикус, Флот", rMin: -1, rMax: 4 },
  { key: "equipment",     group: "Товары",  label: "Снаряжение",        rarity: "Различное",  examples: "Магнокуляры, гравишюты, прыжковые ранцы, пустотные скафандры, ребризеры", buyers: "Флот, Братство", rMin: null, rMax: null },
  { key: "cybernetics",   group: "Товары",  label: "Кибернетика",       rarity: "Различное",  examples: "Бионические протезы, аугметика, мехадендриты, импланты Механикус", buyers: "Механикус, Друзиане", rMin: null, rMax: null },
  { key: "civVehicles",   group: "Товары",  label: "Гражданская техника",rarity: "Различное", examples: "Мотоциклы, тягачи, буровые машины, грузовики, погрузочные «Часовые»", buyers: "Флот, Механикус", rMin: null, rMax: null },
  { key: "milVehicles",   group: "Товары",  label: "Военная техника",   rarity: "Различное",  examples: "Танки, БТР «Химера», развед-«Часовые», полевая артиллерия", buyers: "Флот, Друзиане", rMin: null, rMax: null },
  { key: "aviation",      group: "Товары",  label: "Авиация",           rarity: "Различное",  examples: "Узлы шаттлов «Аквила» / «Арвус», челноки и самолёты в разобранном виде", buyers: "Флот, Механикус", rMin: null, rMax: null },
  { key: "voidTrophies",  group: "Товары",  label: "Трофеи пустоты",    rarity: "От 0 до 3",  examples: "Обломки пустолётов, судовые гербы, чёрные ящики, орудийные замки, реликвии экипажей", buyers: "Флот, Механикус", rMin: 0, rMax: 3 },
  // Реликвии и данные (Rogue Trader)
  { key: "archeotech",    group: "Реликвии и данные", label: "Археотех и СШК",        rarity: "От 3 до 5", examples: "Узлы Тёмной Эры, фрагменты СШК, древние когитаторы, батареи-вечники, археотех-оружие", buyers: "Механикус, Касбаллика", rMin: 3, rMax: 5 },
  { key: "holyGifts",     group: "Реликвии и данные", label: "Святые дары и реликвии",rarity: "От 0 до 4", examples: "Мощи Святых, реликварии, иконы, Лектицио Дивинитатус, знамёна крестовых походов", buyers: "Друзиане", rMin: 0, rMax: 4 },
  { key: "dataCharts",    group: "Реликвии и данные", label: "Карты, архивы и данные",rarity: "От 1 до 4", examples: "Звёздные карты Коронуса, навигаторские маршруты, архивы Администратума, пси-кристаллы", buyers: "Флот, Механикус, Братство", rMin: 1, rMax: 4 },
  // Ксено и Запретное (Холодная Торговля / Black Crusade)
  { key: "xenoArtefacts", group: "Ксено и Запретное", label: "Ксеноартефакты",        rarity: "От 2 до 5", examples: "Психокость, Камни Душ, клинки Друкхари, оптика Тау, глифы Некронов, артефакты Гало и Ю'Ват", buyers: "Касбаллика, Механикус", rMin: 2, rMax: 5 },
  { key: "hereticTrophies",group:"Ксено и Запретное", label: "Еретические трофеи",    rarity: "От 1 до 5", examples: "Запретные тома, осквернённые идолы, варп-клинки, трофейные знамёна, еретех-когитаторы", buyers: "Чёрн. рынок, Друзиане", rMin: 1, rMax: 5 },
  { key: "contraband",    group: "Ксено и Запретное", label: "Контрабанда",           rarity: "От 0 до 3", examples: "Обскура, флект-осколки, поддельные хартии, неучтённая мануфактура, подпольные импланты", buyers: "Братство, Касбаллика", rMin: 0, rMax: 3 },
  // Живой груз
  { key: "livingCargo",   group: "Живой груз",        label: "Рабы, люди, сервиторы и пленники", rarity: "От −2 до 4", examples: "Рабы (чернорабочие, пустотные, технорабы, боевые, жертвенные), колонисты, сервиторы, штрафники, пленные псайкеры и заложники", buyers: "Чёрн. рынок, Братство, Касбаллика, Флот", rMin: -2, rMax: 4 },
  { key: "xenoFauna",     group: "Живой груз",        label: "Скот и ксено-фауна",    rarity: "От −1 до 4", examples: "Стада гроксов, стазис-клетки с амбулами/карнодонами, ксено-флора и био-образцы", buyers: "Касбаллика, Механикус, Флот", rMin: -1, rMax: 4 }
];

export function getCargoType(key) {
  return CARGO_TYPES.find(c => c.key === key) || null;
}

export function buildCargoTypeOptions(selectedKey) {
  let html = "", group = null;
  for (const c of CARGO_TYPES) {
    if (c.group !== group) {
      if (group !== null) html += `</optgroup>`;
      html += `<optgroup label="${c.group}">`;
      group = c.group;
    }
    const sel = c.key === selectedKey ? " selected" : "";
    html += `<option value="${c.key}"${sel}>${c.label}</option>`;
  }
  if (group !== null) html += `</optgroup>`;
  return html;
}

// Качество груза (как у снаряжения).
export const CARGO_QUALITY = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

// ── Экипаж: пороговые таблицы (эффект активен, когда показатель ≤ порога) ────
export const CREW_POP_TABLE = [
  { t: 80, mutiny: false, fx: "Время всех путешествий +1d5 дней." },
  { t: 60, mutiny: false, fx: "Тесты при Абордаже, отражении Ударил-отступил, Тушении Пожара и Срочном ремонте −5." },
  { t: 50, mutiny: false, fx: "−10 к MN." },
  { t: 40, mutiny: false, fx: "Действия с Command(F) −5." },
  { t: 20, mutiny: false, fx: "Корабль считается полуразрушенным. Если уже полуразрушен — СХ раз в 2 СР." },
  { t: 10, mutiny: false, fx: "Нельзя Абордаж/Ударил-отступил. Отражение Абордажа/Ударил-отступил/тушение/срочный ремонт −20." },
  { t: 0,  mutiny: false, fx: "Корабль — склеп мертвецов; не может действовать без команды." }
];
export const CREW_MORALE_TABLE = [
  { t: 80, mutiny: false, fx: "Все тесты Command (корабль/экипаж) −5." },
  { t: 70, mutiny: true,  fx: "Попытка бунта." },
  { t: 60, mutiny: false, fx: "Все тесты BS при Стрельбе −5." },
  { t: 50, mutiny: false, fx: "Все тесты Command (корабль/экипаж) становятся −15." },
  { t: 40, mutiny: true,  fx: "−10 к MN; BS при Стрельбе −10; попытка бунта." },
  { t: 20, mutiny: false, fx: "Нельзя Абордаж/Ударил-отступил; в порту CP −1d5 (дезертирство)." },
  { t: 10, mutiny: true,  fx: "Command −30; ещё −10 к MN, −10 к DT, SPD вдвое; попытка бунта." },
  { t: 0,  mutiny: false, fx: "Восстание: экипаж убивает облечённых властью и захватывает корабль." }
];
export const CREW_RATING_TABLE = [
  { label: "Неумелый", skill: 20 }, { label: "Умелый", skill: 30 },
  { label: "Искусный", skill: 40 }, { label: "Ветераны", skill: 50 }, { label: "Отборный", skill: 60 }
];
// Активные строки таблицы при текущем значении (value ≤ порога).
export function crewActiveRows(table, value) {
  const v = Number(value);
  return table.filter(r => Number.isFinite(v) && v <= r.t);
}

// Канонический реестр свойств узлов корабля живёт в ship-properties.mjs.
export { SHIP_PROPERTIES } from "./ship-properties.mjs";

// ── Грузы: механики книги (раздел «Грузы») ──────────────────────────────────

// Каждая LC ≈ 101–1000 предметов; при продаже +40, при приобретении −40.
export const CARGO_TRADE = { sell: 40, buy: -40, itemsPerLcMin: 101, itemsPerLcMax: 1000 };

// Ксенотовары и снаряжение Астартес получают +1 к R; Археотех ТЭТ получает +2 к R.
export const CARGO_RARITY_MODS = [
  { key: "xenos",      label: "Ксенотовары",         mod: 1 },
  { key: "astartes",   label: "Снаряжение Астартес", mod: 1 },
  { key: "archeotech", label: "Археотех",            mod: 2 }
];

// Качество груза сдвигает его ценность: бедные руды дешевле, санктумный товар дороже.
export const CARGO_QUALITY_R = { poor: -1, common: 0, good: 1, best: 2, artisan: 3 };

/**
 * Итоговая редкость партии: база типа + качество + пометки (ксено/астартес) +
 * ручная правка. Типы с «Различным» R базы не имеют — для них используем
 * указанную в `sys.rarity` редкость (например, из библиотеки снаряжения),
 * а базовый разброс остаётся подсказкой для МИ.
 */
export function cargoRarity(sys) {
  const t = getCargoType(sys?.cargoType);
  const hasRaw = sys?.rarity !== "" && sys?.rarity != null;
  const manual = hasRaw ? Number(sys.rarity) : NaN;
  if (sys?.rarityManual && Number.isFinite(manual)) {
    return { value: manual, known: true, min: manual, max: manual, manual: true };
  }
  let base = 0, known = false;
  if (t && t.rMin != null) {
    base = Math.round((t.rMin + t.rMax) / 2);
    known = true;
  } else if (Number.isFinite(manual) && manual !== 0) {
    base = manual;
    known = true;
  }
  let r = base + (CARGO_QUALITY_R[sys?.quality] ?? 0);
  for (const m of CARGO_RARITY_MODS) if (sys?.[m.key]) r += m.mod;
  return { value: r, known, min: t?.rMin ?? null, max: t?.rMax ?? null, manual: false };
}

/**
 * Единая проверка вывода узла корабля из строя.
 * По правилам (NODE_STATES) «Разгерметизирован» не считается повреждённым
 * (узел работает в пустотных костюмах) и не отключает узел.
 */
export function isShipNodeDown(s) {
  return !!s?.voidPowerLost || !!s?.damaged || (!!s?.status && s.status !== "intact" && s.status !== "depressurized");
}

export function shipMoraleMaximum(system) {
  return (Number(system?.crew?.moraleMax) || 100) + (Number(system?.derived?.moraleMaxBonus) || 0);
}

/** Разрешить выучку экипажа (CR) из строки CREW_RATING_TABLE или числа, по умолчанию 30. */
export function crewRatingSkill(rating, fallback = 30) {
  if (rating == null || rating === "") return fallback;
  const n = Number(rating);
  if (Number.isFinite(n) && n > 0) return n;
  const row = CREW_RATING_TABLE.find(x => x.label === String(rating).trim());
  return row ? row.skill : fallback;
}

// Пороги проверок из книги.
//   Повреждение узла (не External) или падение HI → 1d100, 51-100 губит груз.
//   Критический эффект (кроме 3, 4 и 7) → 1d100, 76-100 губит груз.
//   Падение CP → 1d100, 76-100 губит пассажиров (по 1 PC за провал).
export const CARGO_DAMAGE = {
  nodeHit:   { threshold: 51, label: "Повреждение узла / падение HI" },
  critEffect:{ threshold: 76, label: "Критический эффект", exemptCrits: [3, 4, 7] },
  passengers:{ threshold: 76, label: "Гибель пассажиров при падении CP" }
};

// Специализированные грузовые узлы: +20 к тесту на воровство; их груз не портится
// и гибнет только при критическом повреждении самого узла.
export const CARGO_HOLD_BONUS = 20;

// ── Экипаж: восстановление и бунт (раздел «Экипаж») ─────────────────────────

// Число действий НИП за СР равно бонусу Выучки (CR/10): умелый — 3, ветераны — 5.
// Альтернативное правило книги — жёсткий потолок в 3 действия.
export const CREW_ACTION_CAP = 3;
export function crewActionsPerSR(ratingLabel) {
  const r = CREW_RATING_TABLE.find(x => x.label === ratingLabel);
  return r ? Math.floor(r.skill / 10) : 0;
}

// Пожертвование Inf: на лёгких судах команда малочисленнее, эффект заметнее.
const LIGHT_HULLS = new Set(["transport", "raider", "frigate"]);
export function moralePerInfluence(shipType) {
  return LIGHT_HULLS.has(shipType) ? "1d10" : "1d5";
}

// Увольнение на берег: сколько недель до полного восстановления CM.
export const SHORE_LEAVE = [
  { key: "uninhabited", label: "Необитаемая пригодная планета", weeks: 3, note: "Пополнение припасов и свежий воздух." },
  { key: "inhabited",   label: "Населённая планета или поселение", weeks: 2, note: "Есть куда сойти и с кем выпить." },
  { key: "paid",        label: "Населённая + оплата ущерба", weeks: 1,
    note: "Тест реквизиции по Inf +20 — возместить ущерб пивным, притонам и борделям." }
];

// Вербовка: доступность зависит от того, где набирают.
export const CREW_RECRUIT = [
  { key: "hive",    label: "Улей",              avail: 50, note: "Людей в избытке." },
  { key: "planet",  label: "Населённая планета", avail: 20, note: "Базовая доступность вербовки." },
  { key: "outpost", label: "Аванпост",           avail: 0,  note: "Живая сила ценится." },
  { key: "remote",  label: "Одинокий аванпост",  avail: -10, note: "Рабочих рук почти нет." }
];

// Подавление бунта: три подхода, каждый со своей ценой (книга, раздел «Бунт»).
export const MUTINY_APPROACHES = [
  { key: "command",   label: "Command — подавить силой", skill: "Command",
    cost: "CP и CM −1d5", cpLoss: "1d5", cmLoss: "1d5",
    note: "Оруженосцы против бунтовщиков, посты охраны, настоящая война на борту." },
  { key: "charm",     label: "Charm — договориться", skill: "Charm",
    cost: "CM −1d10", cpLoss: "", cmLoss: "1d10",
    note: "Выслушать требования главарей. Экипаж сочтёт командиров слабаками." },
  { key: "intimidate",label: "Intimidation — устрашить", skill: "Intimidation",
    cost: "CM −1d10", cpLoss: "", cmLoss: "1d10",
    note: "Убить главарей, взять заложников, грозить выстудить отсеки. Командиры станут тиранами." }
];

// Пороги CM, на которых требуется тест Command на бунт.
export const MUTINY_THRESHOLDS = [70, 40, 10];
// Бунтовщики побеждают окончательно при 4+ степенях успеха во встречном тесте.
export const MUTINY_WIN_DOS = 4;
