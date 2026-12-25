// Кузница → Верфь: генератор кораблей для ГМ.
// Собирает корабль из библиотеки узлов (компендиум ship-components): корпус нужного класса
// и стороны (Империум/Хаос), обязательные узлы в бюджете энергии и пространства, орудия по
// дугам корпуса, дополнительные узлы по назначению, предысторию, экипаж, трюм с грузом и
// модель из каталога SHIP_MODELS (Rogue Trader / Armada II / окраска легиона).
// Ничего не меняет в мире до «Спустить на воду».
import { SHIP_MODELS, HULL_MODEL, CHAOS_HULLS, MODEL_FALLBACK } from "../constants/ship-models.mjs";
import { CARGO_TYPES, CREW_RATING_TABLE } from "../constants/ship.mjs";
import { SHIP_CARGO_PRESETS } from "../constants/ship-cargo-catalog.mjs";
import { esc } from "../helpers/html.mjs";
import { rollShipQuirks } from "../constants/void-quirks.mjs";
import { asBuiltIn, builtInNodes } from "../helpers/void-builtins.mjs";
import { packIndex } from "../helpers/pack-cache.mjs";
import { applyShipIdentity } from "../helpers/ship-identity.mjs";
import { defaultSceneCenter } from "./bestiary-engine.mjs";

const PACK = "warhammer-dbc.ship-components";

// [папка категории, shipType актора, cls модели, подпись]
export const SF_CATS = [
  ["Транспорты", "transport", "transport", "Транспорт"], ["Рейдеры", "raider", "raider", "Рейдер"],
  ["Фрегаты", "frigate", "frigate", "Фрегат"], ["Лёгкие крейсеры", "lightCruiser", "lightCruiser", "Лёгкий крейсер"],
  ["Крейсеры", "cruiser", "cruiser", "Крейсер"], ["Линейные крейсеры", "battlecruiser", "battlecruiser", "Линейный крейсер"],
  ["Гранд-крейсеры", "grandCruiser", "grandCruiser", "Гранд-крейсер"], ["Линкоры", "battleship", "battleship", "Линкор"]
];
const CAT_ORDER = SF_CATS.map(c => c[0]);

// Фракции: сторона корпусов, фракция моделей, происхождение, порча.
const FACTIONS = {
  imperial:   { label: "Имперский флот", side: "imperial", model: "imperial", origin: ["Имперский Флот · Сегментум Обскурус", "Имперский Флот · Battlefleet Calixis", "Имперский Флот · Сегментум Ультима"], names: "imperial" },
  rogue:      { label: "Вольный торговец", side: "imperial", model: "imperial", origin: ["Династия вольных торговцев", "Хартия Вольного Торговца", "Протекторат Экспансии"], names: "rogue" },
  mechanicus: { label: "Адептус Механикус", side: "imperial", model: "mechanicus", origin: ["Эксплораторский флот Марса", "Кузнечный мир Лати", "Флот Мордианского ковчега"], names: "mechanicus" },
  astartes:   { label: "Адептус Астартес", side: "imperial", model: "astartes", origin: ["Флот Ордена", "Флот Крестового похода Ордена"], names: "astartes", crew: 1 },
  chaos:      { label: "Хаос Неделимый", side: "chaos", model: "chaos", origin: ["Флот Магистра Войны", "Пиратский флот Мальстрима", "Отступники Ока Ужаса"], names: "chaos", dp: [15, 45] },
  khorne:     { label: "Хаос — Кхорн", side: "chaos", model: "khorne", origin: ["Кровавая Армада", "Флот Пожирателей Миров"], names: "khorne", dp: [35, 75] },
  nurgle:     { label: "Хаос — Нургл", side: "chaos", model: "nurgle", origin: ["Чумной флот", "Флот Гвардии Смерти"], names: "nurgle", dp: [35, 75] },
  slaanesh:   { label: "Хаос — Слаанеш", side: "chaos", model: "slaanesh", origin: ["Флот Детей Императора", "Сладострастная Армада"], names: "slaanesh", dp: [35, 75] },
  tzeentch:   { label: "Хаос — Тзинч", side: "chaos", model: "tzeentch", origin: ["Флот Тысячи Сынов", "Флот Изменчивого Пути"], names: "tzeentch", dp: [35, 75] },
  nightlords: { label: "Повелители Ночи", side: "both", model: "nightlords", origin: ["VIII легион · Повелители Ночи", "Флот Нострамо в изгнании", "Рейдеры VIII легиона"], names: "nightlords", dp: [20, 50], crew: 1 },
  aeldari:    { label: "Аэльдари", side: "imperial", model: "aeldari", xenos: true, origin: ["Искусственный мир Ультве", "Корсары Аэльдари", "Искусственный мир Бьел-Тан"], names: "aeldari", crew: 1 },
  drukhari:   { label: "Друкхари", side: "imperial", model: "drukhari", xenos: true, origin: ["Кабал Чёрного Сердца", "Комморра — налётчики"], names: "drukhari" },
  necron:     { label: "Некроны", side: "imperial", model: "necron", xenos: true, origin: ["Династия Саутех", "Пробуждённая гробница"], names: "necron" },
  ork:        { label: "Орки", side: "imperial", model: "ork", xenos: true, origin: ["Вааагх! Газгкулла", "Орочьи пираты Окрестностей"], names: "ork" },
  tau:        { label: "Тау", side: "imperial", model: "tau", xenos: true, origin: ["Империя Тау · Сектор Ке'лшан", "Касты Воздуха"], names: "tau" }
};

// Назначение: веса доп. узлов (регэкспы по названию) и заполнение трюма.
const ROLES = {
  warship:  { label: "Боевой", fill: [5, 25], sup: [/турел|брон|щит|орудийн|прицел|целеуказ|арсенал|артиллер/i, /казарм|абордаж/i], cargo: ["ammo", "fuel", "parts", "provisions", "plasma", "voidTrophies", "explosives"] },
  raider:   { label: "Рейдер / пират", fill: [20, 60], sup: [/абордаж|штурм|скрыт|десант|похищ|клетк|быстр|контрабанд/i, /трюм|отсек/i], cargo: ["luxury", "weaponry", "ammo", "provisions", "medicaments", "contraband", "voidTrophies", "livingCargo", "xenoArtefacts"] },
  trader:   { label: "Торговец", fill: [60, 95], sup: [/трюм|склад|отсек|груз|стазис|контейнер/i, /пассаж|казарм|жил/i], cargo: null },
  patrol:   { label: "Патруль", fill: [10, 30], sup: [/ауспик|сенсор|турел|прицел|маяк/i], cargo: ["ammo", "fuel", "provisions", "parts", "voidTrophies", "dataCharts"] },
  explorer: { label: "Исследователь", fill: [15, 45], sup: [/исслед|лаборат|ауспик|сенсор|картограф|архив|библиот/i, /трюм|склад/i], cargo: ["rareMinerals", "techComplex", "provisions", "rareMaterials", "machinery", "archeotech", "dataCharts", "xenoArtefacts", "xenoFauna"] },
  troop:    { label: "Транспорт войск", fill: [30, 70], sup: [/казарм|десант|абордаж|пассаж|жил/i], cargo: ["provisions", "ammo", "armor", "weaponry", "milVehicles", "livingCargo", "holyGifts", "medicaments"] }
};

// Фракционные предпочтения грузов (Rogue Trader + CRPG + Black Crusade).
const FACTION_CARGO_EXTRA = {
  rogue:      ["xenoArtefacts", "luxury", "archeotech", "dataCharts", "contraband", "holyGifts", "xenoFauna"],
  mechanicus: ["archeotech", "machinery", "techComplex", "cybernetics", "rareMinerals", "rareMaterials", "chemicals"],
  astartes:   ["ammo", "armor", "weaponry", "parts", "holyGifts", "voidTrophies"],
  chaos:      ["hereticTrophies", "livingCargo", "contraband", "weaponry", "explosives", "voidTrophies"],
  khorne:     ["hereticTrophies", "weaponry", "ammo", "livingCargo", "voidTrophies"],
  nurgle:     ["hereticTrophies", "chemicals", "livingCargo", "xenoFauna", "medicaments"],
  slaanesh:   ["hereticTrophies", "luxury", "contraband", "livingCargo", "medicaments", "xenoArtefacts"],
  tzeentch:   ["hereticTrophies", "dataCharts", "archeotech", "xenoArtefacts", "rareMinerals"],
  nightlords: ["hereticTrophies", "livingCargo", "voidTrophies", "weaponry", "contraband"],
  aeldari:    ["xenoArtefacts", "dataCharts", "luxury", "rareMaterials"],
  drukhari:   ["xenoArtefacts", "livingCargo", "xenoFauna", "contraband", "luxury"],
  necron:     ["xenoArtefacts", "rareMinerals", "rareMaterials", "archeotech"],
  ork:        ["xenoArtefacts", "weaponry", "explosives", "voidTrophies", "parts"],
  tau:        ["xenoArtefacts", "techComplex", "machinery", "dataCharts"]
};

// Состояние: качество узлов, повреждения, прочность, экипаж.
const CONDITIONS = {
  pristine: { label: "С верфи", q: { poor: 0, common: 70, good: 25, best: 5 }, dmg: [0, 0], hi: [100, 100], pop: [95, 100], mor: [85, 100], rating: [2, 3], hist: [0, 1] },
  veteran:  { label: "Ветеран", q: { poor: 5, common: 55, good: 30, best: 10 }, dmg: [0, 1], hi: [85, 100], pop: [85, 100], mor: [75, 95], rating: [3, 4], hist: [1, 2] },
  worn:     { label: "Потрёпан", q: { poor: 30, common: 60, good: 10, best: 0 }, dmg: [1, 2], hi: [55, 85], pop: [65, 90], mor: [55, 80], rating: [1, 3], hist: [1, 1] },
  wreck:    { label: "Развалина", q: { poor: 65, common: 35, good: 0, best: 0 }, dmg: [3, 5], hi: [25, 55], pop: [35, 70], mor: [25, 55], rating: [0, 1], hist: [1, 2] }
};

const ESSENTIAL = ["drive", "bridge", "lifeSustainer", "quarters", "augur", "voidShield", "gellar", "warp", "occulum", "astropath"];
const ARC = { "Н": "prow", "НП": "dorsal", "ПБ": "star", "ЛБ": "port", "К": "keel" };
const ARC_LABEL = { prow: "Нос", dorsal: "Хребет", port: "Левый борт", star: "Правый борт", keel: "Киль" };
const KIND_LABEL = { drive: "Плазм. двигатель", bridge: "Мостик", lifeSustainer: "Жизнеобесп.", quarters: "Жилые отсеки", augur: "Ауспики",
  voidShield: "Пуст. щиты", gellar: "Поле Геллера", occulum: "Оккулум навигатора", astropath: "Астропатический узел", warp: "Варп-двигатель", weapon: "Орудие", hold: "Трюм", supplemental: "Доп. узел", history: "Предыстория" };
const SUP_COUNT = { "Транспорты": [2, 3], "Рейдеры": [1, 2], "Фрегаты": [1, 2], "Лёгкие крейсеры": [2, 3], "Крейсеры": [3, 4], "Линейные крейсеры": [3, 5], "Гранд-крейсеры": [4, 5], "Линкоры": [5, 6] };

// ── Имена ────────────────────────────────────────────────────────────────────
const NAMES = {
  imperial: { a: ["Праведный", "Непреклонный", "Святой", "Неусыпный", "Карающий", "Сияющий", "Железный", "Верный", "Пламенный", "Бдительный"], b: ["Гнев", "Щит", "Меч Терры", "Свет", "Страж", "Обет", "Молот", "Глас", "Приговор", "Рассвет"], solo: ["Сияние Терры", "Слава Императора", "Длань Правосудия", "Неугасимое Пламя", "Клятва Макария", "Гордость Кадии"] },
  rogue: { a: ["Золотой", "Дерзкий", "Блуждающий", "Счастливый", "Неуловимый", "Алчный"], b: ["Жребий", "Компас", "Ветер", "Барыш", "Горизонт", "Шанс"], solo: ["Удача Вольного Торговца", "Звезда Экспансии", "Купеческая Слава", "Дальний Предел"] },
  mechanicus: { a: ["Священный", "Вечный", "Безупречный", "Пробуждённый", "Логический"], b: ["Двигатель", "Шестерня", "Алгоритм", "Догмат", "Код"], solo: ["Омниссия Вигиланс", "Деус Механикус", "Мотива Сакра", "Кредо Омниссии", "Эксплоратор Прима"] },
  astartes: { a: ["Неукротимый", "Бессмертный", "Клятвенный", "Беспощадный"], b: ["Клинок", "Коготь", "Обет", "Бастион"], solo: ["Честь Ордена", "Неустрашимый Долг", "Кулак Императора", "Последний Обет", "Длань Гиллимана"] },
  chaos: { a: ["Кровавая", "Чёрная", "Проклятая", "Вечная", "Безбожная", "Ржавая"], b: ["Жатва", "Ересь", "Погибель", "Скверна", "Ненависть", "Тьма"], solo: ["Пасть Ока", "Сломанная Клятва", "Предательство Хоруса", "Шепчущая Бездна", "Терзание"] },
  khorne: { a: ["Кровавая", "Багровая", "Яростная", "Кровопийная"], b: ["Жатва", "Бойня", "Расправа", "Резня"], solo: ["Трон Черепов", "Кровь для Бога Крови", "Медный Рёв", "Жнец Черепов"] },
  nurgle: { a: ["Гнилая", "Чумная", "Смердящая", "Зловонная"], b: ["Благодать", "Порча", "Чума", "Язва"], solo: ["Сад Нургла", "Терминус Эст", "Вечная Гниль", "Дедушкин Дар"] },
  slaanesh: { a: ["Сладостная", "Порочная", "Шёлковая", "Пресыщенная"], b: ["Агония", "Нега", "Песнь", "Услада"], solo: ["Пурпурный Экстаз", "Шёпот Наслаждения", "Сияющая Похоть", "Совершенство Плоти"] },
  tzeentch: { a: ["Изменчивая", "Лазурная", "Многоликая", "Обманчивая"], b: ["Судьба", "Тайна", "Мутация", "Вуаль"], solo: ["Девять Путей", "Лазурное Пламя", "Сплетённая Судьба", "Око Изменчивого"] },
  nightlords: { a: ["Полуночный", "Безлунный", "Чёрный", "Кричащий", "Мёртвый", "Шепчущий"], b: ["Шёпот", "Ужас", "Плач", "Коготь", "Мрак", "Приговор"], solo: ["Плач Нострамо", "Охотник в Ночи", "Безлунная Ночь", "Сумеречный Клинок", "Наследие Кёрза", "Крик Умирающих"] },
  aeldari: { a: ["Звёздный", "Призрачный", "Вечный", "Ясный"], b: ["Ветер", "Танец", "Сон", "Свет"], solo: ["Песнь Звёздного Ветра", "Слеза Иши", "Танец Клинков", "Сон Азуриана", "Шёпот Паутины"] },
  drukhari: { a: ["Шёпот", "Лезвие", "Крик", "Жало"], b: ["Агонии", "Безумия", "Плоти", "Отчаяния"], solo: ["Пиршество Боли", "Шёпот Агонии", "Лотос Клинков", "Жало Комморры"] },
  necron: { a: ["Гробница", "Вечный", "Бессмертный", "Бездушный"], b: ["Сна", "Порядка", "Династии", "Пустоты"], solo: ["Гробница Вечного Сна", "Бич Звёзд", "Безмолвный Фараон", "Тень Саутеха"] },
  ork: { a: ["Большой", "Злой", "Красный", "Громкий", "Зубастый"], b: ["Пушкобой", "Крушила", "Рубила", "Бабах", "Ваааагх"], solo: ["Жрака Звёзд", "Большой Пушкобой", "Красный Быстрее", "Зубы и Гвозди"] },
  tau: { a: ["Кор'вре", "Кор'ла", "Кор'эль", "Кор'ваш"], b: ["Пять Ветров", "Острый Взгляд", "Тихая Вода", "Дальний Свет"], solo: ["Кор'вре Пять Ветров", "Ради Высшего Блага", "Кор'ла Тихая Вода"] }
};

// ── Случайность (seed) ───────────────────────────────────────────────────────
function rngFrom(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rint = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));
const pick = (r, list) => list.length ? list[Math.floor(r() * list.length)] : null;
const wpick = (r, list, w) => {
  const ws = list.map(w); const sum = ws.reduce((s, x) => s + Math.max(0, x), 0);
  if (sum <= 0) return pick(r, list);
  let t = r() * sum;
  for (let i = 0; i < list.length; i++) { t -= Math.max(0, ws[i]); if (t <= 0) return list[i]; }
  return list[list.length - 1];
};
function qualityRoll(r, cond) {
  const q = CONDITIONS[cond].q;
  return wpick(r, Object.keys(q), k => q[k]);
}

// ── Библиотека узлов ────────────────────────────────────────────────────────
const LIB_FIELDS = ["system.kind", "system.voidName", "system.voidId", "system.shipProps", "system.hulls", "system.power", "system.space", "system.sp", "system.hull", "system.chars", "system.weapon", "system.lcBonus", "system.pcBonus", "system.rarity", "folder"];
let LIB = null;
let LIB_IDX = null;
export async function loadShipLib() {
  const pack = game.packs.get(PACK);
  if (!pack) throw new Error("нет компендиума узлов");
  const idx = await packIndex(PACK, LIB_FIELDS);
  if (LIB && LIB_IDX === idx) return LIB;
  const folders = new Map(pack.folders.map(f => [f.id, f.name]));
  const all = idx.map(e => ({ id: e._id, name: e.name, kind: e.system?.kind || "", hulls: e.system?.hulls || "", power: Number(e.system?.power) || 0,
    space: Number(e.system?.space) || 0, sp: Number(e.system?.sp) || 0, hull: e.system?.hull || {}, chars: e.system?.chars || {}, weapon: e.system?.weapon || {},
    voidId:e.system?.voidId, voidName:e.system?.voidName, shipProps:e.system?.shipProps,
    lc: Number(e.system?.lcBonus) || 0, folder: folders.get(e.folder) || "" }));
  LIB_IDX = idx;
  LIB = { all, hulls: all.filter(e => e.kind === "hull" && CAT_ORDER.includes(e.folder)), byKind: k => all.filter(e => e.kind === k) };
  return LIB;
}

/** Подходит ли узел корпусу категории cat (поле «Корпуса» библиотеки). */
function fits(hulls, cat) {
  const s = String(hulls || "").toLowerCase().trim();
  if (!s || /все|all/.test(s)) return true;
  const ci = CAT_ORDER.indexOf(cat);
  if (/и крупнее/.test(s)) { const base = CAT_ORDER.findIndex(c => s.startsWith(c.toLowerCase().slice(0, 6))); return base < 0 || ci >= base; }
  return s.split(",").map(p => p.replace(/\(.*?\)/g, "").trim()).some(p => {
    if (!p) return false;
    if (p.startsWith("тяжёлые крейсер")) return cat === "Линейные крейсеры";
    if (p === "крейсера") return cat === "Крейсеры";
    return p.startsWith(cat.toLowerCase().slice(0, 7));
  });
}

/** «Н1, ПБ2, ЛБ2» / «3К, 3ПБ, 3ЛБ» → [{arc}, ...] по одному гнезду. */
function parseWC(wc) {
  const out = [];
  for (const m of String(wc || "").matchAll(/(\d+)?\s*(НП|ПБ|ЛБ|Н|К)\s*(\d+)?/g)) {
    const n = Number(m[1] || m[3] || 1), arc = ARC[m[2]];
    if (!arc) continue;
    for (let i = 0; i < n; i++) out.push(arc);
  }
  return out;
}

// ── Генерация плана ─────────────────────────────────────────────────────────
export function sfDefaults() {
  return { faction: "imperial", cat: "Крейсеры", role: "warship", cond: "veteran", relation: "auto", fill: "role", seed: "", hull: "", plan: null, placeToken: false, busy: false };
}

function hullPool(lib, opts) {
  const f = FACTIONS[opts.faction];
  let list = lib.hulls.filter(h => h.folder === opts.cat);
  if (f.side === "chaos") list = list.filter(h => CHAOS_HULLS.has(h.name));
  else if (f.side === "imperial") list = list.filter(h => !CHAOS_HULLS.has(h.name));
  return list.length ? list : lib.hulls.filter(h => h.folder === opts.cat);
}

function pickModel(r, opts, hull) {
  const f = FACTIONS[opts.faction], cls = SF_CATS.find(c => c[0] === opts.cat)?.[2];
  // Модель корпуса; корпуса без своей модели — запасная модель той же стороны и класса.
  const byHull = HULL_MODEL[hull?.name] || MODEL_FALLBACK[CHAOS_HULLS.has(hull?.name) ? "chaos" : "imperial"]?.[opts.cat];
  const hullModel = byHull && SHIP_MODELS[byHull] ? byHull : null;
  if (["imperial", "rogue", "chaos"].includes(opts.faction) && hullModel) return hullModel;
  // 1) Окраска легиона/бога: та же модель корпуса (bfg_<префикс>_…) — класс совпадает с визуалом.
  const VAR = { nightlords: "nl", khorne: "kh", nurgle: "ng", slaanesh: "sl", tzeentch: "tz" }[opts.faction];
  if (VAR && hullModel?.startsWith("bfg_")) {
    const v = `bfg_${VAR}_` + hullModel.slice(4);
    if (SHIP_MODELS[v]) return v;
  }
  // 2) Своя модель фракции ровно этого класса.
  const all = Object.entries(SHIP_MODELS).filter(([, m]) => m.faction === f.model && !["craft", "station"].includes(m.cls));
  const exact = all.filter(([, m]) => m.cls === cls);
  if (exact.length) return pick(r, exact)[0];
  // 3) Модель самого корпуса (правильный класс, пусть и без окраски фракции) — для не-ксеносов.
  if (!f.xenos && hullModel) return hullModel;
  // 4) Ксеносы без своего класса — ближайший по размеру корабль фракции.
  const order = ["transport", "raider", "frigate", "lightCruiser", "cruiser", "battlecruiser", "grandCruiser", "battleship"];
  if (!all.length) return hullModel;
  const ci = order.indexOf(cls);
  all.sort((a, b) => Math.abs(order.indexOf(a[1].cls) - ci) - Math.abs(order.indexOf(b[1].cls) - ci));
  return all[0][0];
}

function genName(r, opts) {
  const n = NAMES[FACTIONS[opts.faction].names] || NAMES.imperial;
  if (r() < 0.4) return pick(r, n.solo);
  return `${pick(r, n.a)} ${pick(r, n.b)}`;
}

/** Узлы: обязательные в бюджете, орудия по дугам, доп. узлы по назначению, предыстория. */
function genComps(r, lib, opts, hull, { onlyWeapons = false, keep = null } = {}) {
  const cat = opts.cat, cond = CONDITIONS[opts.cond], role = ROLES[opts.role];
  const xeno = { aeldari:"Eldar", drukhari:"Drukhari", necron:"Necrons", ork:"Orks", tau:"Tau" }[opts.faction];
  const eligible = e => {
    if (!fits(e.hulls,cat)) return false;
    const tech = e.shipProps?.find(p => p.key === "xenotech");
    if (tech) return xeno && (tech.value?.includes(xeno) || tech.value?.includes("любое"));
    if (e.shipProps?.some(p => p.key === "heretech")) return FACTIONS[opts.faction]?.side === "chaos" || opts.faction === "nightlords";
    return true;
  };
  const space0 = Number(hull.hull?.spaceMax) || 0;
  const comps = keep ? keep.filter(c => c.kind !== "weapon") : [];
  const used = () => comps.reduce((s, c) => ({ space: s.space + c.space, power: s.power + c.power }), { space: 0, power: 0 });
  const produced = () => -comps.filter(c => c.power < 0).reduce((s, c) => s + c.power, 0);
  const powerUse = () => comps.filter(c => c.power > 0).reduce((s, c) => s + c.power, 0);
  const add = (e, extra = {}) => comps.push({ id: e.id, name: e.name, kind: e.kind, space: e.space, power: e.power, sp: e.sp, lc: e.lc, quality: qualityRoll(r, opts.cond), damaged: false, ...extra });

  for (const {entry, ...node} of builtInNodes(hull,lib.all)) {
    if (!onlyWeapons || entry.kind === "weapon") add(entry, { ...node, sp:0, space:0, quality:"common" });
  }
  if (!onlyWeapons) {
    const quirks = rollShipQuirks(r);
    for (const q of quirks) {
      comps.push({ name:q.name, kind:"history", space:0, power:0, sp:0, lc:0, quality:"common", damaged:false, quirk:q });
    }
    const history = quirks[0];
    const gifted = history.freeNode ? lib.all.find(e => e.voidId === history.freeNode) : null;
    if (gifted) add(gifted, { sp:0, quality:"common", freeNode:true });
    const mins = {};
    const essential = ESSENTIAL.filter(k => !comps.some(c => c.kind === k));
    for (const k of essential) {
      const c = lib.byKind(k).filter(eligible);
      mins[k] = c.length ? { space: Math.min(...c.map(e => e.space)), power: Math.min(...c.map(e => Math.max(0, e.power))) } : { space: 0, power: 0 };
    }
    essential.forEach((k, i) => {
      const rest = essential.slice(i + 1).reduce((s, kk) => ({ space: s.space + mins[kk].space, power: s.power + mins[kk].power }), { space: 0, power: 0 });
      let cands = lib.byKind(k).filter(eligible);
      if (["warp","gellar","occulum"].includes(k) && comps.some(c => c.inertialess)) return;
      if (k === "drive" && xeno) {
        const own = cands.filter(e => e.shipProps?.some(p => p.key === "xenotech"));
        if (own.length) cands = own;
      }
      if (k !== "drive") cands = cands.filter(e => used().space + e.space + rest.space <= space0 && powerUse() + Math.max(0, e.power) + rest.power <= produced());
      if (!cands.length) return;
      // Двигатель — с запасом энергии; остальное — дешевле при плохом состоянии.
      const e = k === "drive" ? wpick(r, cands, d => -d.power) : wpick(r, cands, d => (opts.cond === "wreck" || opts.cond === "worn" ? 1 / (1 + d.sp) : 1 + d.sp * 0.3));
      add(e, { inertialess:!!e.shipProps?.some(p => p.key === "inertialess") });
    });
  }

  // Орудия по дугам.
  const slots = parseWC(hull.hull?.weaponCapacity);
  for (const c of comps.filter(c => c.kind === "weapon" && c.voidBuiltIn)) {
    const index = slots.indexOf(c.arc);
    if (index >= 0 && lib.all.find(e => e.id === c.id)?.weapon?.wType !== "bay") slots.splice(index,1);
  }
  const wpool = lib.byKind("weapon").filter(eligible);
  const wantType = (arc) => arc === "prow" ? { torpedo: 3, lance: 3, macrobattery: 3, nova: 1 } : arc === "dorsal" ? { lance: 5, macrobattery: 5 } : arc === "keel" ? { lance: 3, macrobattery: 3, bay: 2 } : { macrobattery: 6, lance: 3, bay: CAT_ORDER.indexOf(cat) >= 4 ? 2 : 0 };
  for (const arc of slots) {
    const w = wantType(arc);
    if (opts.faction === "nightlords" || opts.faction === "aeldari") w.lance = (w.lance || 0) * 2;
    if (opts.faction === "ork") w.macrobattery = (w.macrobattery || 0) * 2;
    const left = space0 - used().space, pLeft = produced() - powerUse();
    const cands = wpool.filter(e => {
      const req = e.shipProps?.find(p => p.key === "locationReq")?.value;
      if (req && !req.split(",").some(key => ARC[key.trim()] === arc)) return false;
      return e.space <= left && Math.max(0, e.power) <= pLeft && (w[e.weapon?.wType] || 0) > 0;
    });
    if (!cands.length) continue;
    const e = wpick(r, cands, d => w[d.weapon?.wType] || 0);
    add(e, { arc });
  }
  if (onlyWeapons) return comps;

  // Доп. узлы по назначению — пока есть место и энергия.
  const [smin, smax] = SUP_COUNT[cat] || [2, 3];
  const want = rint(r, [smin, smax]);
  const supPool = [...lib.byKind("supplemental"), ...lib.byKind("hold")].filter(e => eligible(e) && !e.shipProps?.some(p => p.key === "replacer"));
  const roleW = (e) => {
    let w = 1;
    role.sup.forEach((rx, i) => { if (rx.test(e.name)) w += i === 0 ? 8 : 3; });
    if (e.kind === "hold") w += opts.role === "trader" ? 10 : opts.role === "explorer" || opts.role === "troop" ? 3 : 0;
    if (/хаос|осквер|демон/i.test(e.name) && FACTIONS[opts.faction].side !== "chaos" && opts.faction !== "nightlords") w = 0;
    if (/архео|ксенотех/i.test(e.name)) w *= 0.3;
    return w;
  };
  if (opts.role === "trader" && !comps.some(c => c.kind === "hold")) {
    const pLeft = produced() - powerUse();
    const holds = supPool.filter(e => e.kind === "hold" && used().space + e.space <= space0 && Math.max(0, e.power) <= pLeft);
    if (holds.length) add(wpick(r, holds, e => 1 + e.lc));
  }
  for (let n = 0; n < want; n++) {
    const left = space0 - used().space, pLeft = produced() - powerUse();
    const cands = supPool.filter(e => e.space <= left && e.power <= pLeft && !comps.some(c => c.id === e.id));
    if (!cands.length) break;
    add(wpick(r, cands, roleW));
  }

  // Предыстории с выбором бесплатного узла. Для сгенерированного
  // корабля сначала выбираем один из уже установленных подходящих узлов.
  const background = comps.find(c => c.quirk)?.quirk;
  const bonus = background?.roll === 1 ? "archeotech" : background?.roll === 64 ? "xenotech" : "";
  if (bonus) {
    const options = lib.all.filter(e => e.shipProps?.some(p => p.key === bonus &&
      (bonus === "archeotech" || p.scope === "D")) && fits(e.hulls,cat));
    const present = comps.find(c => !c.voidBuiltIn && options.some(e => e.id === c.id));
    if (present) Object.assign(present, { sp:0, quality:"common", freeNode:true });
    else {
      const fit = options.filter(e => ["supplemental","hold"].includes(e.kind) &&
        e.space <= space0 - used().space && e.power <= produced() - powerUse());
      if (fit.length) add(pick(r,fit), { sp:0, quality:"common", freeNode:true });
    }
  }
  // Повреждения.
  const breakable = comps.filter(c => c.kind !== "history" && c.kind !== "drive");
  for (let n = rint(r, cond.dmg); n > 0 && breakable.length; n--) { const c = pick(r, breakable.filter(x => !x.damaged)); if (c) c.damaged = true; }
  return comps;
}

function genCargo(r, opts, lcMax) {
  const role = ROLES[opts.role];
  const pct = opts.fill === "empty" ? 0 : opts.fill === "full" ? rint(r, [85, 100]) : rint(r, role.fill);
  let left = Math.floor(lcMax * pct / 100);
  const facExtra = FACTION_CARGO_EXTRA[opts.faction] || [];
  const allowedKeys = role.cargo ? [...new Set([...role.cargo, ...facExtra])] : null;
  const fMeta = FACTIONS[opts.faction] || FACTIONS.imperial;
  const isChaosFac = fMeta.side === "chaos" || opts.faction === "nightlords";
  const pool = allowedKeys
    ? CARGO_TYPES.filter(t => allowedKeys.includes(t.key))
    : CARGO_TYPES.filter(t => {
        if (["milVehicles", "aviation"].includes(t.key) && r() >= 0.3) return false;
        if (t.key === "hereticTrophies" && !isChaosFac && r() >= 0.2) return false;
        return true;
      });
  const out = [];
  const usedPresetNames = new Set();
  // Партии делят заполнение примерно поровну (±40 %), последняя добирает остаток.
  for (let lots = Math.min(rint(r, [2, 5]), Math.max(1, left)); lots > 0 && left > 0; lots--) {
    const t = pick(r, pool); if (!t) break;
    const vol = lots === 1 ? left : Math.max(1, Math.min(left, Math.round(left / lots * (0.6 + r() * 0.8))));
    // С высокой вероятностью берём конкретную лорную партию из каталога Rogue Trader.
    const matchingPresets = SHIP_CARGO_PRESETS.filter(p => p.system.cargoType === t.key && !usedPresetNames.has(p.name));
    const preset = (matchingPresets.length && r() < 0.8) ? pick(r, matchingPresets) : null;
    if (preset) {
      usedPresetNames.add(preset.name);
      const ps = preset.system;
      const lcU = Math.max(1, Math.min(vol, Number(ps.lc) || 1));
      const qty = Math.max(1, Math.floor(vol / lcU));
      out.push({
        key: t.key, label: preset.name, img: preset.img, lc: lcU, qty, rarity: ps.rarity,
        quality: wpick(r, ["poor", "common", "good", "best"], k => ({ poor: 2, common: 6, good: 2, best: 0.5 })[k]),
        base: t.rarity, desc: ps.description, buyers: ps.buyers || t.buyers || "",
        xenos: !!ps.xenos, astartes: !!ps.astartes, archeotech: !!ps.archeotech,
        contraband: !!ps.contraband, heretical: !!ps.heretical, perishable: !!ps.perishable, volatile: !!ps.volatile
      });
      left -= lcU * qty;
      continue;
    }
    const lcU = rint(r, [1, Math.max(1, Math.min(5, Math.floor(vol / 2)))]);
    const qty = Math.max(1, Math.floor(vol / lcU));
    const ex = String(t.examples || "").split(/[;,]/).map(s => s.trim()).filter(Boolean);
    const rar = t.rMin != null ? rint(r, [t.rMin, t.rMax]) : rint(r, [-1, 2]);
    out.push({
      key: t.key, label: ex.length && r() < 0.6 ? `${t.label} (${pick(r, ex)})` : t.label,
      lc: lcU, qty, rarity: rar,
      quality: wpick(r, ["poor", "common", "good", "best"], k => ({ poor: 2, common: 6, good: 2, best: 0.5 })[k]),
      base: t.rarity, desc: t.examples, buyers: t.buyers || "",
      xenos: t.key === "xenoArtefacts", archeotech: t.key === "archeotech",
      contraband: t.key === "contraband", heretical: t.key === "hereticTrophies",
      perishable: t.key === "livingCargo" || t.key === "xenoFauna",
      volatile: t.key === "explosives" || t.key === "fuel" || t.key === "plasma"
    });
    left -= lcU * qty;
  }
  return { pct, items: out };
}

export async function sfRollPlan(opts, part = "all") {
  const lib = await loadShipLib();
  const seed = opts.seed || foundry.utils.randomID(8);
  const prev = opts.plan;
  const r = rngFrom(part === "all" ? seed : `${seed}:${part}:${foundry.utils.randomID(4)}`);
  const effOpts = (prev && part !== "all")
    ? {
        ...opts,
        faction: prev.faction || opts.faction,
        cat: prev.cat || opts.cat,
        role: prev.role || opts.role,
        cond: prev.cond || opts.cond
      }
    : opts;
  const f = FACTIONS[effOpts.faction] || FACTIONS.imperial, cond = CONDITIONS[effOpts.cond] || CONDITIONS.veteran;
  const hull = part === "all" || !prev ? (lib.hulls.find(h => h.id === effOpts.hull) || pick(r, hullPool(lib, effOpts))) : prev.hull;
  if (!hull) return null;
  const plan = prev && part !== "all"
    ? { ...prev, faction: effOpts.faction, cat: effOpts.cat, role: effOpts.role, cond: effOpts.cond }
    : { seed, hull, faction: effOpts.faction, cat: effOpts.cat, role: effOpts.role, cond: effOpts.cond };
  if (part === "all" || part === "name") plan.name = genName(r, effOpts);
  if (part === "all" || part === "model") plan.model = pickModel(r, effOpts, hull);
  if (part === "all" || part === "comps") plan.comps = genComps(r, lib, effOpts, hull);
  if (part === "weapons") plan.comps = [...plan.comps.filter(c => c.kind !== "weapon"), ...genComps(r, lib, effOpts, hull, { onlyWeapons: true, keep: plan.comps }).filter(c => c.kind === "weapon")];
  const lcMax = (Number(hull.hull?.spaceMax) || 0) + plan.comps.reduce((s, c) => s + (c.lc || 0), 0);
  if (part === "all" || part === "cargo" || part === "comps") plan.cargo = genCargo(r, effOpts, lcMax);
  if (part === "all") {
    const hiMax = Number(hull.hull?.hullIntegrity) || 0;
    plan.hi = { max: hiMax, value: Math.max(1, Math.round(hiMax * rint(r, cond.hi) / 100)) };
    const ri = Math.min(4, rint(r, cond.rating) + (f.crew || 0));
    plan.crew = { population: rint(r, cond.pop), morale: rint(r, cond.mor), rating: CREW_RATING_TABLE[ri]?.label || "Умелый" };
    plan.origin = pick(r, f.origin);
    plan.dp = f.dp ? rint(r, f.dp) : 0;
    plan.supplies = rint(r, effOpts.cond === "wreck" ? [0, 2] : [2, 6]);
  }
  plan.lcMax = lcMax;
  plan.sp = plan.comps.reduce((s, c) => s + (c.sp || 0), 0) + (Number(hull.sp) || 0);
  plan.space = { used: plan.comps.reduce((s, c) => s + c.space, 0), max: Number(hull.hull?.spaceMax) || 0 };
  plan.power = { gen: -plan.comps.filter(c => c.power < 0).reduce((s, c) => s + c.power, 0), use: plan.comps.filter(c => c.power > 0).reduce((s, c) => s + c.power, 0) };
  return plan;
}

// ── Вид ─────────────────────────────────────────────────────────────────────
const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("");
const seg = (act, list, cur) => `<div class="bf-seg">${list.map(([v, l]) => `<button type="button" data-action="${act}" data-value="${esc(v)}" class="${v === cur ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
const QL = { poor: "Poor", common: "Comm", good: "Good", best: "Best", artisan: "Artisan" };

function planHtml(sf) {
  const p = sf.plan;
  if (!p) return `<div class="bf-preview-empty"><i class="wh-gi gi-anchor"></i><b>Здесь появится корабль</b><span>Выберите параметры слева и нажмите «Заложить корабль».</span></div>`;
  const m = p.model ? SHIP_MODELS[p.model] : null;
  const pCatKey = p.cat || sf.cat;
  const pFacKey = p.faction || sf.faction;
  const cat = SF_CATS.find(c => c[0] === pCatKey);
  const fac = FACTIONS[pFacKey] || FACTIONS.imperial;
  const ess = p.comps.filter(c => ESSENTIAL.includes(c.kind));
  const weps = p.comps.filter(c => c.kind === "weapon");
  const sup = p.comps.filter(c => c.kind === "supplemental" || c.kind === "hold");
  const hist = p.comps.filter(c => c.kind === "history");
  const row = c => `<li class="${c.damaged ? "dmg" : ""}"><span>${esc(c.arc ? ARC_LABEL[c.arc] : KIND_LABEL[c.kind] || c.kind)}</span><b>${esc(c.name)}</b><em class="q-${c.quality}">${QL[c.quality] || ""}</em>${c.damaged ? `<i class="sf-dmg" data-tooltip="Повреждён">!</i>` : ""}</li>`;
  const over = p.space.used > p.space.max || p.power.use > p.power.gen;
  return `<div class="sf-plan">
    <div class="sf-model">
      ${m ? `<img src="${esc(m.src)}" alt=""/>` : `<div class="sf-nomodel">нет модели</div>`}
      <div class="sf-model-acts"><select data-sf="model">${Object.entries(SHIP_MODELS).filter(([, x]) => x.cls !== "craft").map(([k, x]) => `<option value="${esc(k)}" ${k === p.model ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select>
        <button type="button" data-action="sf-reroll" data-value="model" data-tooltip="Другая модель"><i class="fa-solid fa-dice"></i></button></div>
    </div>
    <div class="sf-info">
      <div class="sf-title"><input type="text" data-sf="name" value="${esc(p.name)}"/><button type="button" data-action="sf-reroll" data-value="name" data-tooltip="Другое имя"><i class="fa-solid fa-dice"></i></button></div>
      <div class="sf-sub">${esc(cat?.[3] || "")} «${esc(p.hull.name)}» · ${esc(fac.label)} · ${esc(p.origin || "")}</div>
      <div class="sf-stats">
        <span><small>Прочность</small><b>${p.hi.value}/${p.hi.max}</b></span>
        <span class="${p.space.used > p.space.max ? "bad" : ""}"><small>Пространство</small><b>${p.space.used}/${p.space.max}</b></span>
        <span class="${p.power.use > p.power.gen ? "bad" : ""}"><small>Энергия</small><b>${p.power.use}/${p.power.gen}</b></span>
        <span><small>Очки корабля</small><b>${p.sp}</b></span>
        <span><small>Экипаж</small><b>${esc(p.crew.rating)}</b><em>CP ${p.crew.population} · CM ${p.crew.morale}</em></span>
        <span><small>Трюм</small><b>${p.cargo.items.reduce((s, c) => s + c.lc * c.qty, 0)}/${p.lcMax}</b><em>LC · ${p.cargo.pct}%</em></span>
        ${p.dp ? `<span class="warp"><small>Осквернение</small><b>${p.dp} DP</b></span>` : ""}
        <span><small>Запасы</small><b>${p.supplies} мес.</b></span>
      </div>
      ${over ? `<div class="sf-warn">Бюджет не сходится — перебросьте узлы или выберите корпус покрупнее.</div>` : ""}
      <div class="sf-cols">
        <section><header>Обязательные узлы <button type="button" data-action="sf-reroll" data-value="comps" data-tooltip="Перебросить все узлы, орудия и трюм"><i class="fa-solid fa-dice"></i></button></header><ul>${ess.map(row).join("")}</ul>
          ${hist.length ? `<header>Предыстория</header><ul>${hist.map(c => `<li><b>${esc(c.name)}</b></li>`).join("")}</ul>` : ""}</section>
        <section><header>Орудия <button type="button" data-action="sf-reroll" data-value="weapons" data-tooltip="Перебросить орудия"><i class="fa-solid fa-dice"></i></button></header><ul>${weps.map(row).join("") || "<li><em>гнёзд нет</em></li>"}</ul>
          <header>Доп. узлы</header><ul>${sup.map(row).join("") || "<li><em>нет</em></li>"}</ul></section>
        <section><header>Трюм <button type="button" data-action="sf-reroll" data-value="cargo" data-tooltip="Новый груз"><i class="fa-solid fa-dice"></i></button></header>
          <ul class="sf-cargo">${p.cargo.items.map(c => `<li><b>${esc(c.label)}</b><em>${c.qty} × ${c.lc} LC · R${c.rarity >= 0 ? "+" : ""}${c.rarity} · ${QL[c.quality]}</em></li>`).join("") || "<li><em>пусто</em></li>"}</ul></section>
      </div>
    </div>
  </div>`;
}

export function shipForgeView(sf) {
  const cats = SF_CATS.map(c => [c[0], c[3]]);
  return `<div class="bf-generator sf-yard">
    <section class="bf-gen-console">
      <div class="bf-console-head"><span>Закладка корабля</span><i class="wh-gi gi-anchor"></i></div>
      <label><span>Фракция</span><select data-sf="faction">${opt(Object.entries(FACTIONS).map(([k, f]) => [k, f.label]), sf.faction)}</select></label>
      <label><span>Класс</span><select data-sf="cat">${opt(cats, sf.cat)}</select></label>
      <label><span>Корпус</span><select data-sf="hull"><option value="">Случайный</option>${(LIB ? hullPool(LIB, sf) : []).map(h => `<option value="${h.id}" ${h.id === sf.hull ? "selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>
      <label><span>Назначение</span><select data-sf="role">${opt(Object.entries(ROLES).map(([k, x]) => [k, x.label]), sf.role)}</select></label>
      <div class="bf-cp-field"><span>Состояние</span>${seg("sf-cond", Object.entries(CONDITIONS).map(([k, x]) => [k, x.label]), sf.cond)}</div>
      <div class="bf-cp-field"><span>Трюм</span>${seg("sf-fill", [["empty", "Пусто"], ["role", "По назначению"], ["full", "Под завязку"]], sf.fill)}</div>
      <div class="bf-cp-field"><span>Отношение</span>${seg("sf-rel", [["auto", "Авто"], ["player", "Игроки"], ["ally", "Союзник"], ["neutral", "Нейтрал"], ["enemy", "Враг"]], sf.relation)}</div>
      <label><span>Seed</span><div class="bf-seed"><input type="text" data-sf="seed" value="${esc(sf.seed)}" placeholder="случайный"><button type="button" data-action="sf-seed" data-tooltip="Новый seed"><i class="fa-solid fa-rotate"></i></button></div></label>
      <div class="bf-gen-checks"><label><input type="checkbox" data-sf="placeToken" ${sf.placeToken ? "checked" : ""}><span>Поставить токен на сцену</span></label></div>
      <div class="bf-gen-actions"><button type="button" data-action="sf-roll" ${sf.busy ? "disabled" : ""}><i class="fa-solid fa-dice-d20"></i> Заложить корабль</button>
        <button type="button" class="bf-primary" data-action="sf-create" ${(sf.plan && !sf.busy) ? "" : "disabled"}><i class="wh-gi gi-anchor"></i> Спустить на воду</button></div>
    </section>
    <section class="bf-gen-info sf-out">${planHtml(sf)}</section>
  </div>`;
}

// ── Создание актёра ─────────────────────────────────────────────────────────
async function yardFolder() {
  const name = "Кузница: Верфь";
  return game.folders.find(f => f.type === "Actor" && f.name === name) || Folder.create({ name, type: "Actor", color: "#3a5a8a" });
}

export async function sfCreate(sf) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Верфь доступна только ГМ.");
    return null;
  }
  if (!sf?.plan) return null;
  const pack = game.packs?.get(PACK);
  if (!pack) {
    ui.notifications?.error("Верфь: компендиум узлов корабля не найден.");
    return null;
  }
  // Делаем снимок плана и настроек перед асинхронными операциями, чтобы правки UI не рассинхронизировали сборку.
  const p = foundry.utils.deepClone(sf.plan);
  const factionKey = p.faction || sf.faction || "imperial";
  const catKey = p.cat || sf.cat || "Крейсеры";
  const roleKey = p.role || sf.role || "warship";
  const condKey = p.cond || sf.cond || "veteran";
  const relationOpt = sf.relation || "auto";
  const placeToken = !!sf.placeToken;
  const f = FACTIONS[factionKey] || FACTIONS.imperial;
  const cat = SF_CATS.find(c => c[0] === catKey);
  const roleObj = ROLES[roleKey] || ROLES.warship;
  const condObj = CONDITIONS[condKey] || CONDITIONS.veteran;
  const rel = relationOpt !== "auto" ? relationOpt : (f.side === "chaos" || f.xenos || factionKey === "nightlords") ? "enemy" : roleKey === "trader" ? "neutral" : "ally";
  const ids = [...new Set([p.hull.id, ...p.comps.map(c => c.id)].filter(Boolean))];
  const fetched = await Promise.all(ids.map(id => pack.getDocument(id)));
  const byId = new Map(ids.map((id, i) => [id, fetched[i]]));
  const items = [];
  const hullDoc = byId.get(p.hull.id);
  if (hullDoc) { const o = hullDoc.toObject(); delete o._id; items.push(o); }
  for (const c of p.comps) {
    if (c.quirk) {
      const { parseShipProps } = await import("../constants/ship-components.mjs");
      const q = c.quirk;
      items.push({ name:c.name, type:"component", system:{ kind:"history", book:"void", voidPage:6,
        voidName:q.category + " · " + q.die, description:q.fx, shipProps:parseShipProps(q.props).shipProps } });
      continue;
    }
    const d = byId.get(c.id); if (!d) continue;
    const o = d.toObject(); delete o._id;
    o.system.quality = c.quality; o.system.damaged = !!c.damaged; if (c.damaged) o.system.status = "damaged";
    if (c.voidBuiltIn) asBuiltIn(o,c);
    if (c.freeNode) { o.system.sp = 0; o.system.voidFreeNode = true; }
    if (c.arc) o.system.weapon = { ...(o.system.weapon || {}), arc: c.arc };
    items.push(o);
  }
  for (const c of p.cargo.items) items.push({
    name: c.label, type: "cargo", ...(c.img ? { img: c.img } : {}),
    system: {
      cargoType: c.key, lc: c.lc, quantity: c.qty, quality: c.quality,
      rarity: c.rarity, rarityManual: true, baseRarity: c.base,
      buyers: c.buyers || "", description: c.desc, origin: p.origin,
      xenos: !!c.xenos, astartes: !!c.astartes, archeotech: !!c.archeotech,
      contraband: !!c.contraband, heretical: !!c.heretical,
      perishable: !!c.perishable, volatile: !!c.volatile
    }
  });
  const model = p.model ? SHIP_MODELS[p.model] : null;
  const histLines = p.comps.filter(c => c.kind === "history").map(c => `• ${c.name}`);
  const notes = [
    `Верфь Кузницы · ${f.label} · ${roleObj.label} · состояние: ${condObj.label} · seed ${p.seed}`,
    ...histLines
  ].join("\n");
  const folder = await yardFolder();
  const actor = await Actor.create({
    name: p.name, type: "ship", img: model?.src || "icons/svg/anchor.svg", folder: folder?.id,
    prototypeToken: { displayName: 30 },
    flags: { "warhammer-dbc": { setupDone: true } },
    system: {
      shipType: cat?.[1] || "cruiser", voidStores: { faction:factionKey }, shipRelation: rel, shipModel: p.model || "auto", origin: p.origin,
      supplies: { value: p.supplies }, defilement: p.dp, crewIsChaos: f.side === "chaos" || factionKey === "nightlords",
      hullIntegrity: { value: p.hi.value, max: p.hi.max }, spMax: Math.ceil((p.sp + 2) / 5) * 5,
      crew: { population: p.crew.population, morale: p.crew.morale, moraleMax: 100, rating: p.crew.rating }, notes
    },
    items
  });
  if (!actor) return null;
  // Качество меняет размер/энергию узлов: при переборе поднимаем Poor → Comm (никогда не понижаем Good/Best!), затем снимаем доп. узел.
  for (let guard = 0; guard < 24; guard++) {
    const d = actor.system.derived || {};
    if ((d.space?.free ?? 0) >= 0 && (d.power?.free ?? 0) >= 0) break;
    const comps = actor.items.filter(i => i.type === "component" && i.system.kind !== "hull");
    const poor = comps.find(i => i.system.quality === "poor");
    if (poor) { await poor.update({ "system.quality": "common" }); continue; }
    const extra = comps.filter(i => !i.system.voidBuiltIn && !i.system.voidFreeNode && ["supplemental", "hold"].includes(i.system.kind)).pop();
    if (!extra) break;
    await extra.delete();
  }
  // Бюджет Очков Корабля — по фактическому расчёту листа (качество узлов меняет их стоимость).
  const spent = Number(actor.system.derived?.sp?.spent) || 0;
  if (spent > (Number(actor.system.spMax) || 0)) await actor.update({ "system.spMax": Math.ceil(spent / 5) * 5 });
  try { await applyShipIdentity(actor); } catch (e) { console.warn(e); }
  if (placeToken && canvas?.ready && canvas.scene) {
    const c = defaultSceneCenter();
    const td = await actor.getTokenDocument({ x: Math.round(c.x), y: Math.round(c.y) });
    await canvas.scene.createEmbeddedDocuments("Token", [td.toObject()]);
  }
  ui.notifications.info(`Верфь: спущен на воду «${actor.name}».`);
  actor.sheet.render(true);
  return actor;
}
