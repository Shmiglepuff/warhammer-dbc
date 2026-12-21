// ════════════════════════════════════════════════════════════════════════════
//  КОДЕКС МЕНЫ И ТОРГОВЛИ (Warhammer DBC · Система Обмена и Бартера).
//  Чистый, 100% Node-тестируемый движок без зависимости от runtime Foundry.
//
//  Основан на официальной шкале Редкости DoomBC (R −5..+5), Качестве
//  (Poor..Artisan), Масштабе / Объёме трюма (LC), Рейтингах (Inf / Репутация)
//  и Законе Юрисдикции: там, где имперская реквизиция мертва (пиратские доки,
//  Вольные порты, Чёрный рынок Хаоса, Холодная Торговля), сделки ведутся
//  через Очки Ценности (ОЦ), матрицу спроса и 4 тактики переговоров.
//  Конкретные станции и торговцы кампании хранятся в мировых настройках
//  (`customTradeMarkets`) и не засоряют другие игры на системе.
// ════════════════════════════════════════════════════════════════════════════

import { evalTest } from "../helpers/test.mjs";
import {
  BUILTIN_CURRENCIES,
  resolveCurrency,
  currencyRateForMarket,
  formatCurrencyRatio,
  evaluateCashCeiling
} from "./trade-currencies.mjs";

// ── 1. Шкала Редкости → Модификатор Реквизиции и Очки Ценности (ОЦ) ─────────
export const TRADE_RARITY_TABLE = Object.freeze([
  { r: -5, label: "−5 Повсеместно",       short: "Повсеместно",       reqMod:  70, unit: 2,   lc: 25,   searchMod:  30, minInf: 0,  access: "Открытый прилавок" },
  { r: -4, label: "−4 Распространено",    short: "Распространено",    reqMod:  50, unit: 4,   lc: 45,   searchMod:  20, minInf: 0,  access: "Открытый прилавок" },
  { r: -3, label: "−3 Изобильно",         short: "Изобильно",         reqMod:  30, unit: 7,   lc: 75,   searchMod:  15, minInf: 0,  access: "Открытый прилавок" },
  { r: -2, label: "−2 Обычно",            short: "Обычно",            reqMod:  20, unit: 12,  lc: 125,  searchMod:  10, minInf: 0,  access: "Открытый прилавок" },
  { r: -1, label: "−1 Средне",            short: "Средне",            reqMod:  10, unit: 20,  lc: 200,  searchMod:   5, minInf: 0,  access: "Открытый прилавок" },
  { r:  0, label: "0 Дефицит",            short: "Дефицит",           reqMod:   0, unit: 35,  lc: 340,  searchMod:   0, minInf: 0,  access: "Проверенные лавки" },
  { r:  1, label: "+1 Редко",             short: "Редко",             reqMod: -10, unit: 60,  lc: 580,  searchMod: -10, minInf: 15, access: "Знакомый брокер / Inquiry +0" },
  { r:  2, label: "+2 Очень редко",       short: "Очень редко",       reqMod: -20, unit: 105, lc: 1000, searchMod: -20, minInf: 25, access: "Закрытые склады / Inquiry −10 или Inf 25+" },
  { r:  3, label: "+3 Чрезвычайно редко", short: "Чрезвыч. редко",    reqMod: -30, unit: 190, lc: 1800, searchMod: -30, minInf: 35, access: "Тайные аукционы / Inquiry −20 или Inf 35+" },
  { r:  4, label: "+4 Почти уникально",   short: "Почти уникально",   reqMod: -50, unit: 360, lc: 3400, searchMod: -40, minInf: 45, access: "Личная аудиенция / Inf 45+ или Услуга" },
  { r:  5, label: "+5 Уникально",         short: "Уникально",         reqMod: -70, unit: 700, lc: 6500, searchMod: -50, minInf: 55, access: "Особая наводка / Inf 55+ и Поручительство" }
]);

export const TRADE_RARITY_BY_R = Object.freeze(
  Object.fromEntries(TRADE_RARITY_TABLE.map(row => [String(row.r), row]))
);

export function rarityRow(r) {
  const clamped = Math.max(-5, Math.min(5, Math.round(Number(r) || 0)));
  return TRADE_RARITY_BY_R[String(clamped)] || TRADE_RARITY_BY_R["0"];
}

// ── 2. Качество товара ──────────────────────────────────────────────────────
export const TRADE_QUALITY = Object.freeze({
  poor:    { key: "poor",    label: "Низкое (Poor.Q)",      short: "Poor.Q",  mult: 0.5, shipMult: 0.65, reqMod:  10 },
  common:  { key: "common",  label: "Обычное (Comm.Q)",     short: "Comm.Q",  mult: 1.0, shipMult: 1.00, reqMod:   0 },
  good:    { key: "good",    label: "Хорошее (Good.Q)",     short: "Good.Q",  mult: 2.0, shipMult: 1.50, reqMod: -10 },
  best:    { key: "best",    label: "Высшее (Best.Q)",      short: "Best.Q",  mult: 3.5, shipMult: 2.25, reqMod: -20 },
  artisan: { key: "artisan", label: "Ремесленное (Arts.Q)", short: "Arts.Q",  mult: 8.0, shipMult: 4.00, reqMod: -70 }
});

// ── 3. Масштаб / Объём партии ───────────────────────────────────────────────
export const TRADE_SCALES = Object.freeze({
  single:  { key: "single",  label: "Единичный (1 шт.)",     mult: 1,  reqMod:   0, isCargo: false },
  pair:    { key: "pair",    label: "Малая связка (2–3 шт.)",mult: 2.5,reqMod:  -5, isCargo: false },
  squad:   { key: "squad",   label: "Отделение (5–10 шт.)",  mult: 6,  reqMod: -10, isCargo: false },
  platoon: { key: "platoon", label: "Взвод (20–30 шт.)",     mult: 14, reqMod: -20, isCargo: false },
  company: { key: "company", label: "Рота (100 шт.)",        mult: 35, reqMod: -30, isCargo: false },
  cargo:   { key: "cargo",   label: "Корабельный груз (LC)", mult: 1,  reqMod: -40, isCargo: true  }
});

// ── 4. Прейскурант услуг, ремонта, экипажа и обязательств ───────────────────
export const TRADE_SERVICES = Object.freeze([
  { key: "repair_light",   label: "Ремонт корпуса (лёгкий / эскорт, +1 HI)",        category: "parts",           value: 180,  canOffer: false, note: "Доки чинят +1 Прочности корпуса фрегата, рейдера или транспорта." },
  { key: "repair_heavy",   label: "Ремонт корпуса (крейсер / крупный, +1 HI)",      category: "parts",           value: 320,  canOffer: false, note: "Тяжёлый сухой док и крупные орбитальные верфи: +1 Прочности корпуса крейсера." },
  { key: "supplies_month", label: "Пополнение запасов корабля (+1 мес.)",            category: "provisions",      value: 220,  canOffer: true,  note: "Вода, пайки, фильтры воздуха и расходники на 1 месяц похода." },
  { key: "crew_pack",      label: "Вербовка / пополнение команды (+5 CP)",           category: "livingCargo",     value: 260,  canOffer: false, note: "Наём пустотников, каторжников или скупка обученных палубных рабов." },
  { key: "chirurgeon",     label: "Услуга Хирургеона / установка импланта",          category: "cybernetics",     value: 140,  canOffer: false, note: "Операция, сложная пересадка аугметики или лечение тяжёлой критической травмы." },
  { key: "drydock_berth",  label: "Скрытая стоянка и ремонтный причал (1 мес.)",     category: "parts",           value: 350,  canOffer: false, note: "Защищённый от сканеров док для тихого ремонта, увольнительной команды и разгрузки." },
  { key: "intel_dossier",  label: "Разведданные / Чёрное досье / коды ауспекса",     category: "dataCharts",      value: 380,  canOffer: true,  note: "Сведения о конвоях, гарнизонах, слабостях соперника или «слепых окнах» орбиты." },
  { key: "warp_charts",    label: "Навигационные карты / скрытый варп-вектор",       category: "dataCharts",      value: 550,  canOffer: true,  note: "Актуальные промеры варп-течений, координат тайных стоянок или обходных трасс." },
  { key: "forged_writs",   label: "Поддельные имперские хартии и коносаменты",       category: "contraband",      value: 600,  canOffer: true,  note: "Документы прикрытия, дающие +20 к прохождению таможенного досмотра или маскировке." },
  { key: "dark_ritual",    label: "Тёмный обряд / очистка или освящение отсека",     category: "hereticTrophies", value: 650,  canOffer: false, note: "Работа колдуна, техножреца-еретеха или капеллана-отступника." },
  { key: "clemency_cover", label: "Протекция синдиката / снятие розыска",            category: "contraband",      value: 800,  canOffer: false, note: "Местный синдикат гасит кровную обиду, отводит охотников или даёт право убежища." },
  { key: "blood_oath",     label: "Кровная клятва / Обязательство на рейд (долг)",   category: "obligation",      value: 1200, canOffer: true,  note: "Партия берёт на себя боевую услугу или заказ контрагента вместо части прямой оплаты." },
  { key: "fleet_contract", label: "Крупный флотский контракт / Поручительство верфи",category: "obligation",      value: 4000, canOffer: true,  note: "Долгосрочное обязательство корабля (эскорт, рейд, доля добычи) для расчётов за узлы корабля." }
]);

export const TRADE_SERVICE_BY_KEY = Object.freeze(
  Object.fromEntries(TRADE_SERVICES.map(s => [s.key, s]))
);

// ── 5. Шкала Отношений / Репутации у контрагента (−2..+2) ──────────────────
export const TRADE_RELATIONS = Object.freeze([
  { val: -2, key: "hostile",  label: "−2 Вражда",        haggleMod: -20, spreadDelta:  0.25, note: "Наценка +25%, −20 к торгу; при провале высок риск засады или отказа." },
  { val: -1, key: "wary",     label: "−1 Недоверие",     haggleMod: -10, spreadDelta:  0.10, note: "Наценка +10%, −10 к торгу; в долг не дают, требуют товар вперёд." },
  { val:  0, key: "neutral",  label: "0 Нейтралитет",    haggleMod:   0, spreadDelta:  0.00, note: "Стандартные условия площадки без скидок и личной неприязни." },
  { val:  1, key: "partner",  label: "+1 Партнёрство",   haggleMod:  10, spreadDelta: -0.08, note: "Скидка −8% к марже, +10 к торгу; доступ к закрытым спискам R +1." },
  { val:  2, key: "sworn",    label: "+2 Союзник / Клятва", haggleMod: 20, spreadDelta: -0.14, note: "Скидка −14% к марже, +20 к торгу; возможен кредит на 1 рейс и доступ к R +2." }
]);

export function relationMeta(val) {
  const n = Math.max(-2, Math.min(2, Math.round(Number(val) || 0)));
  return TRADE_RELATIONS.find(r => r.val === n) || TRADE_RELATIONS[2];
}

// ── 6. Четыре Тактики Переговоров ───────────────────────────────────────────
export const TRADE_TACTICS = Object.freeze({
  commerce: {
    key: "commerce", label: "Коммерция (Commerce)", short: "Коммерция", skill: "commerce",
    shiftPerDos: 5, maxShift: 25, mod: 0,
    successNote: "Честный торг: +5% к выгоде за каждую СУ (до 25%), без ущерба репутации.",
    failNote: "Торговец твёрдо держит цену; при 3+ СП накидывает +10% за потерю времени."
  },
  charm: {
    key: "charm", label: "Обаяние и дипломатия (Charm)", short: "Обаяние", skill: "charm",
    shiftPerDos: 5, maxShift: 20, mod: 0,
    successNote: "+5% к выгоде за СУ (до 20%); при 3+ СУ отношение контрагента растёт на +1!",
    failNote: "Вежливый отказ от уступок; репутация не страдает."
  },
  deceive: {
    key: "deceive", label: "Обман и блеф (Deceive)", short: "Обман", skill: "deceive",
    shiftPerDos: 7, maxShift: 30, mod: -5,
    successNote: "+7% к выгоде за СУ (до 30%): подлог, набитая цена, «редкое происхождение».",
    failNote: "При 2+ СП ложь вскрыта: срыв сделки и падение Отношения на −1 (при 4+ СП — до Вражды!)."
  },
  intimidate: {
    key: "intimidate", label: "Запугивание и рэкет (Intimidate)", short: "Запугивание", skill: "intimidate",
    shiftPerDos: 10, maxShift: 35, mod: 0,
    successNote: "+10% к выгоде за СУ (до 35%) за счёт страха и мощи Легиона — НО Отношение падает на −1 после сделки!",
    failNote: "Контрагент не сломался: сделка сорвана, Отношение −1, возможна тревога охраны площадки или бой."
  }
});

// ── 7. Закон Юрисдикции и 6 универсальных Галактических рынков ───────────────
// (Локальные станции и торговцы конкретной кампании добавляются в мировые
//  настройки `customTradeMarkets` через редактор ГМа внутри окна Биржи.)
export const DEMAND_CATEGORY_LABELS = Object.freeze({
  xenoArtefacts: "Ксеноартефакты",
  xenoFauna: "Ксено-фауна",
  archeotech: "Археотех",
  contraband: "Контрабанда",
  medicaments: "Медикаменты",
  luxury: "Роскошь",
  provisions: "Провизия",
  minerals: "Минералы",
  rareMinerals: "Редк. минералы",
  materials: "Материалы",
  rareMaterials: "Редк. сплавы",
  holyGifts: "Святые дары",
  hereticTrophies: "Ересь / Трофеи",
  livingCargo: "Живой груз / Рабы",
  dataCharts: "Карты / Данные",
  weaponry: "Вооружение",
  armor: "Броня",
  ammo: "Боеприпасы",
  explosives: "Взрывчатка",
  parts: "Запчасти",
  machinery: "Машинерия",
  plasma: "Плазма",
  fuel: "Топливо",
  voidTrophies: "Трофеи пустоты",
  chemicals: "Химикаты",
  techComplex: "Сложн. техника",
  cybernetics: "Кибернетика",
  slave_psyker: "Пленные псайкеры",
  slave_sacrificial: "Жертвенные рабы",
  slave_combat: "Боевые рабы",
  slave_tech: "Технорабы",
  slave_noble: "Невольники шпилей",
  geneseed: "Геносемя"
});

export const TRADE_MARKETS = Object.freeze([
  {
    key: "frontier_port",
    group: "Галактические рынки",
    name: "Вольный Порт / Фронтир (Братство Пустоты)",
    short: "Вольный порт",
    reqPolicy: "forbidden",
    jurisdiction: "Фронтир · Закон Вольных Капитанов",
    spread: 0.16,
    brokerSkill: 44,
    maxRarity: 3,
    acceptsHeretic: false,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Независимые пустотные станции и вольные гавани на границе Империума. Имперская реквизиция не действует, но золото, амасек, топливо, трофеи пустоты и контрабанда меняются свободно.",
    demand: {
      luxury: 1.25, contraband: 1.25, voidTrophies: 1.25, provisions: 1.20,
      fuel: 1.20, weaponry: 1.15, ammo: 1.15, livingCargo: 1.15,
      hereticTrophies: 0.40
    }
  },
  {
    key: "imperial_factorum",
    group: "Галактические рынки",
    name: "Имперская Фактория / Мир-Улей",
    short: "Имперская фактория",
    reqPolicy: "imperial_only",
    jurisdiction: "Империум Человечества · Лекс Империалис",
    spread: 0.15,
    brokerSkill: 40,
    maxRarity: 3,
    acceptsHeretic: false,
    acceptsXenos: false,
    acceptsContraband: false,
    desc: "Официальные торговые дома и склады Муниторума. Лоялисты могут проводить Реквизицию по Влиянию; для отступников и еретиков открыт лишь подпольный бартер (либо риск с фальшивыми хартиями).",
    demand: {
      holyGifts: 1.35, provisions: 1.20, materials: 1.15, medicaments: 1.20,
      weaponry: 1.15, armor: 1.15, luxury: 1.20, dataCharts: 1.15,
      hereticTrophies: 0, xenoArtefacts: 0.30, contraband: 0.40
    }
  },
  {
    key: "mechanicus_forge",
    group: "Галактические рынки",
    name: "Мир-Кузня / Флот Эксплораторов",
    short: "Адептус Механикус",
    reqPolicy: "imperial_or_pact",
    jurisdiction: "Культ Машины · Договор Марса",
    spread: 0.18,
    brokerSkill: 48,
    maxRarity: 4,
    acceptsHeretic: false,
    acceptsXenos: false,
    acceptsContraband: false,
    desc: "Храмы Омниссии и корабли-ковчеги. Не приемлют пустых обещаний — но за археотех, редкие минералы, сложную технику и «сырьё» для сервиторов отдадут лучшее снаряжение.",
    demand: {
      archeotech: 1.60, rareMinerals: 1.40, rareMaterials: 1.40, techComplex: 1.30,
      cybernetics: 1.30, machinery: 1.25, chemicals: 1.25, plasma: 1.25,
      parts: 1.20, slave_tech: 1.25, minerals: 1.15,
      luxury: 0.50, holyGifts: 0.60, hereticTrophies: 0
    }
  },
  {
    key: "chaos_blackmarket",
    group: "Галактические рынки",
    name: "Чёрный Рынок Хаоса (Вихрь / Око)",
    short: "Чёрный рынок Хаоса",
    reqPolicy: "chaos_only",
    jurisdiction: "Варп-аномалии · Право Сильного",
    spread: 0.28,
    brokerSkill: 55,
    maxRarity: 5,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Рынки варбанд, адских кузниц и пиратских лордов. Нет монет и законов — только рабы, трофейное оружие Астартес, прогеноиды, души и варп-реликвии.",
    demand: {
      hereticTrophies: 1.50, geneseed: 1.60, slave_psyker: 1.55, slave_sacrificial: 1.45,
      livingCargo: 1.35, armor: 1.30, ammo: 1.30, weaponry: 1.25,
      rareMinerals: 1.30, xenoArtefacts: 1.25, holyGifts: 0.50
    }
  },
  {
    key: "cold_trade",
    group: "Галактические рынки",
    name: "Синдикат Холодной Торговли",
    short: "Холодная Торговля",
    reqPolicy: "forbidden",
    jurisdiction: "Теневые аукционы · Холодная Торговля",
    spread: 0.24,
    brokerSkill: 56,
    maxRarity: 5,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Элитный подпольный синдикат. Работает исключительно с редкостями: психокость, камни душ, ксено-химия, археотех, благородные пленники и компромат шпилей.",
    demand: {
      xenoArtefacts: 1.55, xenoFauna: 1.45, archeotech: 1.40, luxury: 1.35,
      medicaments: 1.35, contraband: 1.30, slave_noble: 1.45, dataCharts: 1.25,
      provisions: 0.50, minerals: 0.45, materials: 0.45, holyGifts: 0.55
    }
  },
  {
    key: "xeno_bazaar",
    group: "Галактические рынки",
    name: "Кочевой Ксенобазар / Корсарская Фактория",
    short: "Ксенобазар",
    reqPolicy: "forbidden",
    jurisdiction: "Нейтральная пустота · Корсары и Ксеносы",
    spread: 0.26,
    brokerSkill: 54,
    maxRarity: 4,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Торговые флотилии корсаров, вольных наёмников и чужаков. Презирают имперский ширпотреб, но щедро платят за редкие сплавы, звёздные карты, археотех и живых пленников.",
    demand: {
      xenoArtefacts: 1.50, rareMaterials: 1.40, archeotech: 1.35, dataCharts: 1.35,
      livingCargo: 1.35, xenoFauna: 1.30, luxury: 1.25,
      provisions: 0.50, materials: 0.55, minerals: 0.55, holyGifts: 0.30
    }
  }
]);

export const TRADE_MARKET_BY_KEY = Object.freeze(
  Object.fromEntries(TRADE_MARKETS.map(m => [m.key, m]))
);

const VALID_REQ_POLICIES = new Set(["forbidden", "imperial_only", "imperial_or_pact", "chaos_only"]);

export function normalizeCustomMarket(raw = {}) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").trim();
  if (!name) return null;
  const key = String(raw.key || "").trim() || `world_${Date.now().toString(36)}`;
  const short = String(raw.short || "").trim() || name.replace(/\s*\([^)]*\)\s*$/, "").slice(0, 32);
  const group = String(raw.group || "").trim() || "Площадки мира";
  const reqPolicy = VALID_REQ_POLICIES.has(raw.reqPolicy) ? raw.reqPolicy : "forbidden";
  const spreadNum = Number(raw.spread);
  const spread = Number.isFinite(spreadNum)
    ? Math.max(0.05, Math.min(0.60, spreadNum > 1 ? spreadNum / 100 : spreadNum))
    : 0.20;
  const brokerNum = Number(raw.brokerSkill);
  const brokerSkill = Number.isFinite(brokerNum) ? Math.max(15, Math.min(95, Math.round(brokerNum))) : 45;
  const maxRNum = Number(raw.maxRarity);
  const maxRarity = Number.isFinite(maxRNum) ? Math.max(0, Math.min(5, Math.round(maxRNum))) : 3;
  const demand = {};
  if (raw.demand && typeof raw.demand === "object") {
    for (const [k, v] of Object.entries(raw.demand)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 3) demand[k] = Math.round(n * 100) / 100;
    }
  }
  return {
    key,
    group,
    name,
    short,
    reqPolicy,
    jurisdiction: String(raw.jurisdiction || "").trim() || "Локальная площадка мира",
    spread,
    brokerSkill,
    maxRarity,
    acceptsHeretic: Boolean(raw.acceptsHeretic),
    acceptsXenos: raw.acceptsXenos !== undefined ? Boolean(raw.acceptsXenos) : true,
    acceptsContraband: raw.acceptsContraband !== undefined ? Boolean(raw.acceptsContraband) : true,
    desc: String(raw.desc || "").trim(),
    demand,
    isCustom: true,
    overridesBuiltin: Boolean(TRADE_MARKET_BY_KEY[key])
  };
}

export function mergeTradeMarkets(customMarkets = [], hiddenKeys = []) {
  const hidden = new Set(Array.isArray(hiddenKeys) ? hiddenKeys.map(String) : []);
  const custom = [];
  const seenKeys = new Set();
  for (const raw of (Array.isArray(customMarkets) ? customMarkets : [])) {
    const norm = normalizeCustomMarket(raw);
    if (!norm || seenKeys.has(norm.key)) continue;
    seenKeys.add(norm.key);
    custom.push(norm);
  }
  const builtins = TRADE_MARKETS
    .filter(m => !seenKeys.has(m.key) && !hidden.has(m.key))
    .map(m => ({ ...m, isCustom: false, overridesBuiltin: false }));
  const merged = [...custom, ...builtins];
  return merged.length ? merged : TRADE_MARKETS.map(m => ({ ...m, isCustom: false, overridesBuiltin: false }));
}

export function resolveMarket(marketOrKey, markets = TRADE_MARKETS) {
  if (marketOrKey && typeof marketOrKey === "object" && marketOrKey.key) return marketOrKey;
  const key = String(marketOrKey || "");
  if (Array.isArray(markets)) {
    const hit = markets.find(m => m && m.key === key);
    if (hit) return hit;
  } else if (markets && typeof markets === "object" && markets[key]) {
    return markets[key];
  }
  return TRADE_MARKET_BY_KEY[key] || (Array.isArray(markets) && markets[0]) || TRADE_MARKETS[0];
}

// ── 8. Определение подтипа груза (рабы, геносемя и т.п.) и конвертация Item ─
export function parseItemAvailability(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(-5, Math.min(5, Math.round(raw)));
  }
  const s = String(raw ?? "").trim().replace(/−/g, "-");
  if (!s) return 0;
  const numM = s.match(/([+-]?\d+)/);
  if (numM) return Math.max(-5, Math.min(5, Math.round(Number(numM[1]))));
  if (/повсемест|ubiquitous/i.test(s)) return -5;
  if (/распростран|abundant/i.test(s)) return -4;
  if (/изобильн|plentiful/i.test(s)) return -3;
  if (/обычн|common/i.test(s)) return -2;
  if (/средн|average/i.test(s)) return -1;
  if (/дефицит|scarce/i.test(s)) return 0;
  if (/почти\s+уник|near\s+unique/i.test(s)) return 4;
  if (/уникальн|unique/i.test(s)) return 5;
  if (/чрезвычайн|extremely/i.test(s)) return 3;
  if (/очень\s+редк|very\s+rare/i.test(s)) return 2;
  if (/редк|rare/i.test(s)) return 1;
  return 0;
}

const ITEM_TYPE_TRADE_CATEGORY = Object.freeze({
  weapon: "weaponry",
  weaponMod: "weaponry",
  armor: "armor",
  armorMod: "armor",
  forcefield: "armor",
  ammo: "ammo",
  drug: "medicaments",
  implant: "cybernetics",
  cybernetic: "cybernetics",
  tool: "machinery",
  gear: "equipment",
  component: "parts",
  vehicle: "machinery",
  vehicleGear: "machinery",
  smallCraft: "machinery"
});

// ── 8a. Многоуровневая экономика: классы предметов и пустотный масштаб (SP) ─
export const SHIP_COMPONENT_KIND_BASE = Object.freeze({
  weapon: 2600,
  warp: 3000,
  drive: 2700,
  voidShield: 2400,
  gellar: 2000,
  bridge: 1800,
  augur: 1600,
  lifeSustainer: 1400,
  hold: 1300,
  quarters: 1150,
  supplemental: 1150
});

export const SHIP_WEAPON_TYPE_MULT = Object.freeze({
  macrobattery: 1.00,
  other: 0.95,
  bay: 1.15,
  torpedo: 1.25,
  lance: 1.40,
  nova: 1.85
});

const SHIP_RARITY_MULT = Object.freeze({
  "-5": 0.55, "-4": 0.60, "-3": 0.65, "-2": 0.72, "-1": 0.80,
  "0": 1.00, "1": 1.35, "2": 1.85, "3": 2.60, "4": 3.60, "5": 5.00
});

function collectFolderTrail(folder) {
  if (!folder) return "";
  if (Array.isArray(folder)) return folder.filter(Boolean).join(" ");
  if (typeof folder === "string") return folder;
  const parts = [];
  let cur = folder;
  let guard = 0;
  while (cur && guard++ < 6) {
    if (cur.name) parts.push(cur.name);
    cur = cur.folder;
  }
  return parts.join(" ");
}

function parseRawAvailabilityNumber(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? "").trim().replace(/−/g, "-");
  const m = s.match(/([+-]?\d+)/);
  if (m) return Math.round(Number(m[1]));
  return parseItemAvailability(raw);
}

const LOW_TIER_XENO_CLASSES = new Set(["ammo", "grenade", "rocket", "drug", "primitive", "gear", "mod"]);

export function classifyItemForTrade(doc = {}, hay = "") {
  const type = doc?.type || "gear";
  const s = doc?.system || {};
  const nameL = String(doc?.name || "").toLowerCase();
  const text = hay || `${nameL} ${collectFolderTrail(doc?.folder)} ${s.description || ""} ${s.special || ""}`.toLowerCase();

  if (type === "cargo") return { itemClass: "cargo", classMult: 1.0, classLabel: "Оптовый груз (LC)" };
  if (type === "component") {
    const sk = s.kind || "supplemental";
    return {
      itemClass: sk === "hull" ? "ship_hull" : "ship_component",
      classMult: 1.0,
      classLabel: sk === "hull" ? "Корпус корабля" : "Корабельный узел"
    };
  }
  if (type === "ammo") return { itemClass: "ammo", classMult: 0.30, classLabel: "Боеприпасы" };
  if (type === "drug") return { itemClass: "drug", classMult: 0.45, classLabel: "Химия / стим" };
  if (type === "smallCraft") return { itemClass: "small_craft", classMult: 45, classLabel: "Малый корабль" };
  if (type === "vehicle") return { itemClass: "vehicle", classMult: 30, classLabel: "Техника" };
  if (type === "vehicleGear") return { itemClass: "vehicle_gear", classMult: 1.80, classLabel: "Узел техники" };
  if (type === "implant" || type === "cybernetic") {
    return { itemClass: "implant", classMult: 1.15, classLabel: "Имплант / кибернетика" };
  }
  if (type === "forcefield") {
    const rMax = Number(s.ratingMax) || 0;
    return rMax >= 60
      ? { itemClass: "heavy_field", classMult: 2.70, classLabel: "Высшее силовое поле" }
      : { itemClass: "forcefield", classMult: 2.20, classLabel: "Силовое поле" };
  }
  if (type === "weaponMod") return { itemClass: "mod", classMult: 0.65, classLabel: "Мод оружия" };
  if (type === "armorMod") {
    const isPaSys = /силов.*брон|систем.*брон|авточувств|терминатор|прыжков|реактор|экзо|power.*armou?r/i.test(text);
    return isPaSys
      ? { itemClass: "power_system", classMult: 1.15, classLabel: "Система силовой брони" }
      : { itemClass: "mod", classMult: 0.65, classLabel: "Мод брони" };
  }
  if (type === "gear" || type === "tool") {
    return { itemClass: "gear", classMult: 0.70, classLabel: type === "tool" ? "Инструмент" : "Снаряжение" };
  }
  if (type === "armor") {
    const bodyAp = Number(s.body) || 0;
    const maxAp = Math.max(Number(s.head) || 0, bodyAp, Number(s.leftArm) || 0, Number(s.rightArm) || 0, Number(s.leftLeg) || 0, Number(s.rightLeg) || 0);
    const isPartial = bodyAp <= 0 && maxAp > 0;
    const aType = String(s.armorType || "").toLowerCase();
    if (maxAp >= 12 || /терминатор|аурамит|аллари|terminator|auramite/i.test(text)) {
      return { itemClass: "terminator_armor", classMult: isPartial ? 1.80 : 4.20, classLabel: "Терминаторская / реликв. броня" };
    }
    if (aType === "power" || /силов(ая|ой|ые)\s+брон|доспех\s+веры|экзо-?костюм|power\s+armou?r/i.test(text)) {
      return { itemClass: "power_armor", classMult: isPartial ? 1.30 : 2.80, classLabel: "Силовая броня" };
    }
    if (aType === "aspect" || bodyAp >= 7) {
      return { itemClass: "heavy_armor", classMult: isPartial ? 0.90 : 1.85, classLabel: "Элитная / аспектная броня" };
    }
    if (aType === "carapace" || aType === "mesh" || aType === "drukhari" || bodyAp >= 5) {
      return { itemClass: "carapace_armor", classMult: isPartial ? 0.65 : 1.35, classLabel: aType === "drukhari" ? "Друкхарская броня" : "Панцирная / ячеистая" };
    }
    if (aType === "simple" || aType === "primitive" || maxAp <= 2) {
      return { itemClass: "primitive_armor", classMult: 0.60, classLabel: "Примитивная броня" };
    }
    return { itemClass: "flak_armor", classMult: isPartial ? 0.55 : 1.0, classLabel: isPartial ? "Элемент брони" : "Броня" };
  }
  if (type === "weapon") {
    const wClass = String(s.weaponClass || s.class || "").toLowerCase();
    const wType = String(s.weaponType || "").toLowerCase();
    const pen = Number(s.penetration) || 0;
    if (wClass === "thrown" || wType === "grenade") {
      return { itemClass: "grenade", classMult: 0.35, classLabel: "Граната / метательное" };
    }
    if (wType === "rocket") {
      return { itemClass: "rocket", classMult: 0.40, classLabel: "Ракета / боезаряд" };
    }
    const isHighTech = ["plasma", "melta", "power", "force", "psychic", "darklight", "fusion", "wraithbone", "monofilament", "grav", "prisma"].includes(wType)
      || /силов(ой|ая|ое|ые)|плазм|мельта|психосил|тёмносвет|мононит|гравитон|лазпушк/i.test(nameL);
    if (wClass === "heavy" || wClass === "launcher") {
      return (isHighTech || pen >= 8)
        ? { itemClass: "heavy_tech", classMult: 2.30, classLabel: "Тяж. спецвооружение" }
        : { itemClass: "heavy_weapon", classMult: 1.85, classLabel: "Тяжёлое оружие" };
    }
    if (wType === "lowtech" || wType === "primitive" || /примитивн/i.test(text)) {
      return { itemClass: "primitive", classMult: 0.65, classLabel: "Примитивное оружие" };
    }
    if (isHighTech) return { itemClass: "tech_weapon", classMult: 1.45, classLabel: "Спецоружие" };
    if (["bolt", "shock", "chain", "shuriken", "splinter", "needler", "flame"].includes(wType)) {
      return { itemClass: "military_weapon", classMult: 1.15, classLabel: "Боевое оружие" };
    }
    return { itemClass: "weapon", classMult: 1.0, classLabel: "Личное оружие" };
  }
  return { itemClass: "gear", classMult: 0.85, classLabel: "Предмет" };
}

export function itemDocToTradeLot(doc = {}, { qualityOverride = null, qty = 1, scale = "single", actorItemId = null } = {}) {
  const s = doc?.system || {};
  const name = String(doc?.name || "Предмет").trim();
  const folderTrail = collectFolderTrail(doc?.folder);
  const shipPropNames = Array.isArray(s.shipProps) ? s.shipProps.map(p => p?.key || "").join(" ") : "";
  const wPropNames = Array.isArray(s.weaponProps) ? s.weaponProps.map(p => (typeof p === "string" ? p : p?.key || "")).join(" ") : "";
  // Для происхождения (xenos / astartes / archeotech / heretical) смотрим имя, папки,
  // теги свойств и источник — не прозу description, где часто пишут «против ксеносов/еретиков».
  const originHay = `${name} ${folderTrail} ${s.aspects || ""} ${shipPropNames} ${wPropNames} ${s.source || ""}`.toLowerCase();
  const hay = `${originHay} ${s.special || ""}`.toLowerCase();
  const isCargo = doc?.type === "cargo";
  const isShipComponent = doc?.type === "component";
  const rawAvail = parseRawAvailabilityNumber(s.availability ?? s.rarity ?? 0);
  const rarity = parseItemAvailability(s.availability ?? s.rarity ?? 0);
  const rawQual = String(qualityOverride || s.quality || "common").toLowerCase();
  const quality = TRADE_QUALITY[rawQual] ? rawQual : "common";
  const category = isCargo
    ? (s.cargoType || "equipment")
    : (ITEM_TYPE_TRADE_CATEGORY[doc?.type] || "equipment");

  const xenos = Boolean(s.xenos) || /ксен|xenotech|xeno|азуриан|аэльдар|эльдар|aeldar|eldar|друкхар|drukhari|арлекин|экзодит|оркск|\bork\b|импери[ия]\s+тау|\btau\b|некрон|necron|тиранид|tyranid|сюрикен|осколочн|тёмносвет|психокост|гемункул|комморр|джокаэро|стриксис/i.test(originHay);
  const astartes = Boolean(s.astartes) || /астартес|astartes|космодесант|примарис|\blegion\b|легион|серых\s+рыцар/i.test(originHay);
  const archeotech = Boolean(s.archeotech) || rawAvail >= 6 || /археотех|archeotech|тёмн.*эр.*технолог|аурамит|аллари/i.test(originHay);
  const heretical = Boolean(s.heretical) || /ерет|heretech|хаос|демон|варп-|проклят|оскверн|daemon|chaos|\btainted\b|кхорн|нургл|тзинч|слаанеш/i.test(originHay);
  const contraband = Boolean(s.contraband) || (doc?.type === "drug" && /обскур|наркот|яд|токсин|нелегал|контрабанд/i.test(`${originHay} ${s.description || ""}`.toLowerCase()));
  const cls = classifyItemForTrade(doc, hay);

  return {
    name,
    itemUuid: doc?.uuid || null,
    itemType: doc?.type || "gear",
    itemClass: cls.itemClass,
    classMult: cls.classMult,
    classLabel: cls.classLabel,
    actorItemId: actorItemId || null,
    category,
    cargoType: isCargo ? (s.cargoType || "equipment") : undefined,
    isCargo,
    isShipComponent,
    shipKind: isShipComponent ? (s.kind || "supplemental") : undefined,
    shipSp: isShipComponent ? Math.max(0, Number(s.sp) || 0) : undefined,
    shipSpace: isShipComponent ? Math.max(0, Number(s.space) || 0) : undefined,
    shipPower: isShipComponent ? (Number(s.power) || 0) : undefined,
    shipWeaponType: (isShipComponent && s.kind === "weapon") ? (s.weapon?.wType || "macrobattery") : undefined,
    lc: isCargo ? Math.max(1, Number(s.lc) || 1) : undefined,
    scale: isCargo ? "cargo" : (TRADE_SCALES[scale] ? scale : "single"),
    qty: Math.max(1, Number(qty) || 1),
    rarity,
    rawRarity: rawAvail,
    galacticNormalized: !isCargo && !isShipComponent,
    rarityManual: true,
    quality,
    xenos,
    astartes,
    archeotech,
    heretical,
    contraband
  };
}

export function detectCargoSubtag(lot = {}) {
  const txt = `${lot.name || ""} ${lot.description || ""}`.toLowerCase();
  if (/прогеноид|геносем/i.test(txt)) return "geneseed";
  if (lot.cargoType === "livingCargo" || /раб|невольн|пленн|каторж|штрафник/i.test(txt)) {
    if (/псайкер|пси-кандал|одарён/i.test(txt)) return "slave_psyker";
    if (/жертв|алтар|обряд|литург/i.test(txt)) return "slave_sacrificial";
    if (/боевы|гладиатор|пит-файтер|ямы|арен/i.test(txt)) return "slave_combat";
    if (/технораб|сервитор|мастеров|механик/i.test(txt)) return "slave_tech";
    if (/шпил|писц|наложн|высокопостав|знатн/i.test(txt)) return "slave_noble";
  }
  return "";
}

// ── 9. Расчёт базовой стоимости лота в Очках Ценности (ОЦ) ─────────────────
export function effectiveLotRarity(lot = {}) {
  let r = Number(lot.rarity ?? 0);
  if (!Number.isFinite(r)) r = 0;
  if (lot.isCargo || lot.isShipComponent || lot.kind === "service") {
    if (!lot.rarityManual) {
      if (lot.xenos) r += 1;
      if (lot.astartes) r += 1;
      if (lot.archeotech) r += 2;
    }
    return Math.max(-5, Math.min(5, Math.round(r)));
  }
  // Для личного снаряжения чужаков/Астартес/археотеха учитываем галактический порог редкости:
  // в сводах Азуриан/Друкхари доступность указана внутри их фракции, а не на вольных рынках.
  if (lot.galacticNormalized) {
    const lowTier = LOW_TIER_XENO_CLASSES.has(lot.itemClass);
    if (lot.xenos) {
      r = lowTier ? (r < 0 ? Math.max(-1, r + 2) : r) : Math.max(1, r);
    }
    if (lot.astartes && !lowTier) {
      r = Math.max(1, r);
    }
    if (lot.archeotech || Number(lot.rawRarity) >= 6) {
      r = Math.max(3, r);
    }
  } else if (!lot.rarityManual) {
    if (lot.xenos) r += 1;
    if (lot.astartes) r += 1;
    if (lot.archeotech) r += 2;
  }
  return Math.max(-5, Math.min(5, Math.round(r)));
}

function provenanceMultiplier(lot = {}) {
  let m = 1.0;
  if (lot.xenos) m *= 1.25;
  if (lot.astartes) m *= 1.30;
  if (lot.archeotech) m *= (Number(lot.rawRarity) >= 6 ? 1.75 : 1.45);
  else if (Number(lot.rawRarity) >= 6) m *= 1.60;
  return Math.min(2.20, m);
}

export function computeShipComponentBaseValue(lot = {}) {
  const qty = Math.max(1, Number(lot.qty) || 1);
  const qObj = TRADE_QUALITY[lot.quality || "common"] || TRADE_QUALITY.common;
  const qMult = qObj.shipMult ?? qObj.mult ?? 1.0;
  const sk = lot.shipKind || "supplemental";
  const prov = Math.min(2.0, (lot.archeotech ? 1.45 : 1.0) * (lot.xenos ? 1.30 : 1.0) * (lot.heretical ? 1.15 : 1.0));

  if (sk === "hull") {
    const sp = Math.max(8, Number(lot.shipSp) || 20);
    const hullBase = sp * 2400 * (1 + sp / 75);
    return Math.max(10000, Math.round(hullBase * qMult * prov * qty));
  }

  const sp = Math.max(0, Number(lot.shipSp) || 0);
  const spc = Math.max(0, Number(lot.shipSpace) || 0);
  const pwr = Math.abs(Number(lot.shipPower) || 0);
  const kindBase = SHIP_COMPONENT_KIND_BASE[sk] ?? 1200;
  const wMult = sk === "weapon" ? (SHIP_WEAPON_TYPE_MULT[lot.shipWeaponType] ?? 1.0) : 1.0;
  const spFactor = 1 + 0.45 * sp;
  const footprint = 1 + Math.min(1.5, spc * 0.04 + pwr * (sk === "drive" ? 0.012 : 0.03));
  const rClamped = Math.max(-5, Math.min(5, Math.round(Number(lot.rarity ?? 0) || 0)));
  const rMult = SHIP_RARITY_MULT[String(rClamped)] ?? 1.0;

  return Math.max(800, Math.round(kindBase * wMult * spFactor * footprint * rMult * qMult * prov * qty));
}

export function computeLotBaseValue(lot = {}) {
  const qty = Math.max(1, Number(lot.qty) || 1);
  if (lot.customUnitValue != null && Number.isFinite(Number(lot.customUnitValue)) && Number(lot.customUnitValue) > 0) {
    return Math.max(1, Math.round(Number(lot.customUnitValue) * qty));
  }
  if (lot.kind === "currency") {
    const rate = Number(lot.ocPerUnit) || resolveCurrency(lot.currencyKey)?.ocPerUnit || 0.1;
    return Math.max(1, Math.round(qty * rate));
  }
  if (lot.kind === "service" || lot.kind === "contract") {
    const unitVal = Number(lot.unitValue ?? TRADE_SERVICE_BY_KEY[lot.serviceKey]?.value ?? 150);
    return Math.max(1, Math.round(unitVal * qty));
  }
  if (lot.isShipComponent || lot.itemType === "component") {
    return computeShipComponentBaseValue(lot);
  }
  const r = effectiveLotRarity(lot);
  const row = rarityRow(r);
  const qObj = TRADE_QUALITY[lot.quality || "common"] || TRADE_QUALITY.common;
  const scaleObj = TRADE_SCALES[lot.scale || (lot.isCargo ? "cargo" : "single")] || TRADE_SCALES.single;

  if (lot.isCargo || scaleObj.isCargo) {
    const lc = Math.max(1, Number(lot.lc) || 1);
    return Math.max(1, Math.round(row.lc * lc * qty * qObj.mult));
  }
  const cMult = (Number.isFinite(Number(lot.classMult)) && Number(lot.classMult) > 0) ? Number(lot.classMult) : 1.0;
  const pMult = lot.galacticNormalized ? provenanceMultiplier(lot) : 1.0;
  return Math.max(1, Math.round(row.unit * cMult * pMult * scaleObj.mult * qty * qObj.mult));
}

export function describeLotPricing(lot = {}) {
  if (lot.customUnitValue > 0) return `Договорная цена: ${Math.round(lot.customUnitValue)} ОЦ/ед.`;
  if (lot.kind === "currency") {
    const cur = resolveCurrency(lot.currencyKey);
    const ratio = formatCurrencyRatio({ ...cur, ocPerUnit: lot.ocPerUnit || cur?.ocPerUnit || 0.1, symbol: lot.symbol || cur?.symbol || "¤" });
    const src = lot.walletSource === "ship" ? "Казна корабля" : (lot.walletSource === "payout" ? "Выплата валютой" : "Кошелёк");
    return `${ratio} · ${src}`;
  }
  if (lot.kind === "contract") return "Контракт обмена (обязательство / работа)";
  if (lot.kind === "service") return "Услуга / обязательство";
  if (lot.isShipComponent || lot.itemType === "component") {
    const sk = lot.shipKind || "supplemental";
    if (sk === "hull") return `Корпус корабля · ${lot.shipSp || 20} SP`;
    const parts = [lot.classLabel || "Корабельный узел"];
    if (lot.shipSp) parts.push(`${lot.shipSp} SP`);
    if (lot.shipSpace) parts.push(`Мес. ${lot.shipSpace}`);
    if (lot.shipPower) parts.push(`Эн. ${lot.shipPower}`);
    if (lot.archeotech) parts.push("Археотех");
    else if (lot.xenos) parts.push("Ксенотех");
    return parts.join(" · ");
  }
  if (lot.isCargo) return `Оптовый груз · ${lot.lc || 1} LC`;
  const parts = [];
  if (lot.classLabel) parts.push(lot.classLabel);
  if (lot.classMult && lot.classMult !== 1) parts.push(`×${lot.classMult.toFixed(2)}`);
  const effR = effectiveLotRarity(lot);
  if (lot.galacticNormalized && lot.rawRarity != null && effR !== lot.rawRarity) {
    const rawTxt = lot.rawRarity > 0 ? `+${lot.rawRarity}` : String(lot.rawRarity);
    parts.push(`галакт. R ${effR > 0 ? `+${effR}` : effR} (свод R ${rawTxt})`);
  }
  if (lot.archeotech) parts.push("Археотех");
  if (lot.astartes) parts.push("Астартес");
  if (lot.xenos) parts.push("Ксенотех");
  return parts.join(" · ");
}

/**
 * Подбирает оптимальную комбинацию свободных грузов из трюма, чтобы покрыть дефицит ОЦ.
 * Сначала выбирает грузы с высоким спросом (×1.20+), избегая запрещённых и корабельных припасов
 * (shipSupply), и минимизируя лишнюю переплату на последнем шаге.
 */
export function suggestAutoBalanceOffer({ holdLots = [], shortfall = 0 } = {}) {
  const target = Math.max(0, Math.round(Number(shortfall) || 0));
  if (!target || !Array.isArray(holdLots) || !holdLots.length) {
    return { picks: [], totalAdded: 0, remaining: target };
  }
  const pool = holdLots
    .filter(h => h && h.canAdd && !h.shipSupply && Number(h.avail) > 0 && Number(h.effUnit) > 0)
    .map(h => ({
      id: h.id,
      name: h.name,
      avail: Math.max(0, Math.floor(Number(h.avail) || 0)),
      effUnit: Math.max(1, Math.round(Number(h.effUnit) || 0)),
      mult: Number(h.demand?.mult ?? 1)
    }));
  if (!pool.length) return { picks: [], totalAdded: 0, remaining: target };

  // Сортируем: высокий спрос в приоритете, затем более ценные единицы
  pool.sort((a, b) => (b.mult - a.mult) || (b.effUnit - a.effUnit));

  const chosen = new Map();
  let rem = target;
  let added = 0;

  // Фаза 1: берём лоты, которые не переплачивают сверх остатка (предпочитая высокий спрос)
  for (const h of pool) {
    if (rem <= 0) break;
    if (h.effUnit > rem) continue;
    const take = Math.min(h.avail, Math.floor(rem / h.effUnit));
    if (take > 0) {
      chosen.set(h.id, (chosen.get(h.id) || 0) + take);
      h.avail -= take;
      const gain = take * h.effUnit;
      added += gain;
      rem -= gain;
    }
  }

  // Фаза 2: если остался хвост — добираем одним лотом с минимальной переплатой (при равенстве — лучшим спросом)
  if (rem > 0) {
    const rest = pool.filter(h => h.avail > 0);
    if (rest.length) {
      const covering = rest.filter(h => h.effUnit >= rem);
      if (covering.length) {
        covering.sort((a, b) => (a.effUnit - b.effUnit) || (b.mult - a.mult));
        const best = covering[0];
        chosen.set(best.id, (chosen.get(best.id) || 0) + 1);
        best.avail -= 1;
        added += best.effUnit;
        rem = Math.max(0, rem - best.effUnit);
      } else {
        // Не хватает даже самого крупного за раз — добираем жадно
        rest.sort((a, b) => (b.mult - a.mult) || (b.effUnit - a.effUnit));
        for (const h of rest) {
          if (rem <= 0) break;
          const take = Math.min(h.avail, Math.ceil(rem / h.effUnit));
          if (take > 0) {
            chosen.set(h.id, (chosen.get(h.id) || 0) + take);
            h.avail -= take;
            const gain = take * h.effUnit;
            added += gain;
            rem = Math.max(0, rem - gain);
          }
        }
      }
    }
  }

  const picks = [...chosen.entries()].map(([id, qty]) => ({ id, qty }));
  return { picks, totalAdded: added, remaining: rem };
}

// ── 10. Коэффициент спроса конкретного рынка на лот ─────────────────────────
export function marketDemandForLot(marketKey, lot = {}, side = "offer", markets = TRADE_MARKETS, currencies = BUILTIN_CURRENCIES) {
  const m = resolveMarket(marketKey, markets);
  if (lot.kind === "currency") {
    const cur = resolveCurrency(lot.currencyKey, currencies);
    return currencyRateForMarket(cur, m, currencies);
  }
  if (lot.kind === "service" || lot.kind === "contract") {
    if (lot.kind === "contract" || lot.category === "obligation") {
      return { mult: 1.0, status: "norm", label: lot.kind === "contract" ? "Контракт (×1.0)" : "Обязательство (×1.0)", blocked: false };
    }
    const catMul = m.demand?.[lot.category] ?? 1.0;
    const clamped = side === "want" ? Math.max(0.85, Math.min(1.25, catMul)) : catMul;
    return {
      mult: clamped,
      status: clamped >= 1.2 ? "high" : clamped <= 0.7 ? "low" : "norm",
      label: `×${clamped.toFixed(2)}`,
      blocked: false
    };
  }

  // Правовые запреты на имперских / кузнечных рынках
  if (side === "offer") {
    if (lot.heretical && !m.acceptsHeretic) {
      return { mult: 0, status: "forbidden", label: "ЗАПРЕЩЕНО (Ересь!)", blocked: true };
    }
    if (lot.xenos && !m.acceptsXenos) {
      return { mult: 0.30, status: "risk", label: "Нелегал · ксено (×0.30)", blocked: false };
    }
    if (lot.contraband && !m.acceptsContraband) {
      return { mult: 0.45, status: "risk", label: "Контрабанда (×0.45)", blocked: false };
    }
  } else if (side === "want") {
    if (lot.heretical && !m.acceptsHeretic) {
      return { mult: 0, status: "forbidden", label: "Запрещено (Ересь)", blocked: true };
    }
    if (lot.xenos && !m.acceptsXenos) {
      return { mult: 0, status: "forbidden", label: "Нет в продаже (Ксенотех)", blocked: true };
    }
  }

  const subtag = detectCargoSubtag(lot);
  let mult = 1.0;
  if (subtag && m.demand?.[subtag] != null) mult = m.demand[subtag];
  else if (lot.cargoType && m.demand?.[lot.cargoType] != null) mult = m.demand[lot.cargoType];
  else if (lot.archeotech && m.demand?.archeotech != null) mult = m.demand.archeotech;
  else if (lot.xenos && m.demand?.xenoArtefacts != null) mult = m.demand.xenoArtefacts;
  else if (lot.heretical && m.demand?.hereticTrophies != null) mult = m.demand.hereticTrophies;
  else if (lot.category && m.demand?.[lot.category] != null) mult = m.demand[lot.category];

  // Если партия ПОКУПАЕТСЯ игроками на рынке (side === "want"):
  // высокий местный спрос означает дефицит → чуть дороже; неликвид → дешевле.
  // На профильном ксенобазаре ксенотех доступен по номиналу без дефицитной наценки.
  if (side === "want") {
    if (mult === 0) return { mult: 0, status: "forbidden", label: "Нет в открытой продаже", blocked: true };
    if (lot.xenos && m.key === "xeno_bazaar") {
      return { mult: 0.90, status: "low", label: "Профильный рынок (×0.90)", blocked: false };
    }
    const buyMul = mult >= 1.3 ? 1.15 : mult <= 0.65 ? 0.85 : 1.0;
    return {
      mult: buyMul,
      status: buyMul > 1.05 ? "high" : buyMul < 0.95 ? "low" : "norm",
      label: buyMul > 1.05 ? `Дефицит (×${buyMul.toFixed(2)})` : buyMul < 0.95 ? `Избыток (×${buyMul.toFixed(2)})` : "Обычная цена (×1.00)",
      blocked: false
    };
  }

  const status = mult >= 1.25 ? "high" : mult <= 0.70 ? "low" : "norm";
  const tag = mult >= 1.40 ? "Острый спрос" : mult >= 1.20 ? "Высокий спрос" : mult <= 0.55 ? "Неликвид" : mult <= 0.75 ? "Низкий спрос" : "Обычный спрос";
  return { mult, status, label: `${tag} (×${mult.toFixed(2)})`, blocked: false };
}

// ── 11. Закон Юрисдикции: работает ли Реквизиция? ───────────────────────────
export function evaluateRequisitionAccess(marketKey, alignment = "renegade", { forgedDocs = false, markets = TRADE_MARKETS } = {}) {
  const m = resolveMarket(marketKey, markets);
  const al = String(alignment || "renegade").toLowerCase();
  const isLoyalist = al === "loyalist" || al === "imperial";
  const isChaos = al === "chaos" || al === "heretic" || al === "undivided" || al === "khorne" || al === "nurgle" || al === "tzeentch" || al === "slaanesh";

  if (m.reqPolicy === "forbidden") {
    return {
      allowed: false,
      status: "blocked",
      mod: null,
      label: "РЕКВИЗИЦИЯ НЕ ДЕЙСТВУЕТ — ТОЛЬКО БАРТЕР",
      note: `На площадке «${m.short}» имперские ордера и титулы не имеют силы. Чтобы получить товар, нужно предложить равноценный груз, рабов, трофеи или услугу.`
    };
  }
  if (m.reqPolicy === "imperial_only" || m.reqPolicy === "imperial_or_pact") {
    if (isLoyalist) {
      return {
        allowed: true,
        status: "ok",
        mod: 0,
        label: "Реквизиция разрешена (имперская вертикаль)",
        note: `Вы действуете внутри признанной юрисдикции «${m.short}»: доступен стандартный тест Реквизиции по Inf.`
      };
    }
    if (forgedDocs) {
      return {
        allowed: true,
        status: "forged",
        mod: -30,
        label: "Подложная реквизиция (Deceive −30, риск ареста!)",
        note: "Отступник пытается сработать по фальшивым хартиям: сначала тест Deceive −30; при провале — тревога Арбитрес/Ордосов."
      };
    }
    return {
      allowed: false,
      status: "blocked",
      mod: null,
      label: "РЕКВИЗИЦИЯ ЗАБЛОКИРОВАНА (чужая юрисдикция)",
      note: "Отступники и еретики не могут реквизировать имущество Империума напрямую — используйте подпольный бартер или поддельные хартии."
    };
  }
  if (m.reqPolicy === "chaos_only") {
    if (isChaos) {
      return {
        allowed: true,
        status: "limited",
        mod: -10,
        label: "Дань по Бесчестью (ограниченно, −10) или Бартер",
        note: "На рынках Хаоса великое Бесчестье позволяет выбивать мелкую дань (−10), но крупное снаряжение и реликвии требуют прямого обмена."
      };
    }
    return {
      allowed: false,
      status: "blocked",
      mod: null,
      label: "РЕКВИЗИЦИЯ НЕ ДЕЙСТВУЕТ — ТОЛЬКО БАРТЕР",
      note: `«${m.short}» не признаёт чужих чинов и бумаг: ренегаты и чужаки расплачиваются товаром, пленниками или кровными клятвами.`
    };
  }
  return { allowed: false, status: "blocked", mod: null, label: "Только бартер", note: "" };
}

// ── 12. Главный расчёт Весов Бартерной Сделки ───────────────────────────────
export function computeBarterDeal({
  marketKey = "frontier_port",
  markets = TRADE_MARKETS,
  currencies = BUILTIN_CURRENCIES,
  relation = 0,
  tactic = "commerce",
  negotiatorInf = 25,
  actorAlignment = "renegade",
  offerLots = [],
  wantLots = [],
  offerBonusOc = 0,
  wantBonusOc = 0,
  burnInf = 0,
  extraMod = 0
} = {}) {
  const market = resolveMarket(marketKey, markets);
  const rel = relationMeta(relation);
  const tac = TRADE_TACTICS[tactic] || TRADE_TACTICS.commerce;
  const reqAccess = evaluateRequisitionAccess(market, actorAlignment, { markets });

  const effectiveSpread = Math.max(0.05, Math.min(0.60, market.spread + rel.spreadDelta));

  const offerItems = (offerLots || []).map(lot => {
    const base = computeLotBaseValue(lot);
    const dem = marketDemandForLot(market, lot, "offer", markets, currencies);
    let effective = 0;
    if (!dem.blocked) {
      if (lot.kind === "currency" && !(Number(lot.customUnitValue) > 0)) {
        const matchedCur = Array.isArray(currencies) ? currencies.find(c => c?.key === lot.currencyKey) : null;
        const rate = Number(matchedCur?.ocPerUnit) || Number(lot.ocPerUnit) || resolveCurrency(lot.currencyKey, currencies)?.ocPerUnit || 0.1;
        effective = Math.max(1, Math.round((Number(lot.qty) || 1) * rate * dem.mult));
      } else {
        effective = Math.round(base * dem.mult);
      }
    }
    return { ...lot, baseValue: base, demand: dem, effectiveValue: effective };
  });

  const wantItems = (wantLots || []).map(lot => {
    const base = computeLotBaseValue(lot);
    const dem = marketDemandForLot(market, lot, "want", markets, currencies);
    let effective = 0;
    if (!dem.blocked) {
      if (lot.kind === "currency" && !(Number(lot.customUnitValue) > 0)) {
        const matchedCur = Array.isArray(currencies) ? currencies.find(c => c?.key === lot.currencyKey) : null;
        const rate = Number(matchedCur?.ocPerUnit) || Number(lot.ocPerUnit) || resolveCurrency(lot.currencyKey, currencies)?.ocPerUnit || 0.1;
        effective = Math.max(1, Math.round((Number(lot.qty) || 1) * rate * dem.mult * (1 + effectiveSpread)));
      } else {
        effective = Math.round(base * dem.mult * (1 + effectiveSpread));
      }
    }
    const r = (lot.kind === "service" || lot.kind === "contract" || lot.kind === "currency") ? -5 : effectiveLotRarity(lot);
    return { ...lot, effRarity: r, baseValue: base, demand: dem, effectiveValue: effective };
  });

  const offerBonus = Math.round(Number(offerBonusOc) || 0);
  const wantBonus = Math.round(Number(wantBonusOc) || 0);
  const offerRaw = Math.max(0, offerItems.reduce((s, x) => s + x.baseValue, 0) + offerBonus);
  const offerEffective = Math.max(0, offerItems.reduce((s, x) => s + x.effectiveValue, 0) + offerBonus);
  const wantRaw = Math.max(0, wantItems.reduce((s, x) => s + x.baseValue, 0) + wantBonus);
  const wantEffective = Math.max(0, wantItems.reduce((s, x) => s + x.effectiveValue, 0) + wantBonus);

  // Вес имени (Inf): на чужой земле не заменяет товар, но открывает доступ и даёт авторитет
  const infNum = Math.max(0, Number(negotiatorInf) || 0);
  const infSteps = Math.max(0, Math.floor((infNum - 20) / 10));
  const infWeightMod = reqAccess.allowed
    ? Math.min(20, infSteps * 5)
    : (tac.key === "intimidate" ? Math.min(15, infSteps * 5) : Math.min(10, infSteps * 5));

  // Временное сжигание 1..3 Inf в качестве гарантии / поручительства (+15 ОЦ за очко или +5 к торгу)
  const burn = Math.max(0, Math.min(3, Math.round(Number(burnInf) || 0)));
  const burnBonusMod = burn * 10;

  // Коэффициент покрытия чаш
  const coverageRatio = wantEffective > 0 ? (offerEffective / wantEffective) : (offerEffective > 0 ? 2 : 0);
  const coveragePct = Math.round(coverageRatio * 100);

  let balanceMod = 0;
  let balanceLabel = "Нет предметов в чашах";
  let balanceTone = "neutral";
  if (wantEffective > 0) {
    if (coverageRatio >= 1.40) { balanceMod = 25; balanceLabel = "Щедрое перепокрытие (авто-согласие)"; balanceTone = "auto"; }
    else if (coverageRatio >= 1.20) { balanceMod = 20; balanceLabel = "Выгодное для торговца предложение"; balanceTone = "good"; }
    else if (coverageRatio >= 1.08) { balanceMod = 10; balanceLabel = "Хороший запас сверху"; balanceTone = "good"; }
    else if (coverageRatio >= 0.95) { balanceMod = 0;  balanceLabel = "Равноценный обмен"; balanceTone = "fair"; }
    else if (coverageRatio >= 0.80) { balanceMod = -10; balanceLabel = "Недоплата — жёсткий торг"; balanceTone = "warn"; }
    else if (coverageRatio >= 0.60) { balanceMod = -25; balanceLabel = "Сильный демпинг"; balanceTone = "bad"; }
    else { balanceMod = -40; balanceLabel = "Оскорбительно мало"; balanceTone = "crit"; }
  } else if (offerEffective > 0) {
    balanceLabel = "Только предложение — добавьте запрос";
    balanceTone = "good";
  }

  const cashCeiling = evaluateCashCeiling({ offerItems, wantItems, market });
  const extra = Math.round(Number(extraMod) || 0);
  const totalMod = balanceMod + rel.haggleMod + infWeightMod + tac.mod + burnBonusMod + cashCeiling.penaltyMod + extra;

  const autoAccept = wantEffective > 0 && coverageRatio >= 1.40 && rel.val >= -1 && !cashCeiling.triggered
    && !offerItems.some(i => i.demand.blocked) && !wantItems.some(i => i.demand.blocked);

  const maxWantedR = wantItems.reduce((mx, i) => Math.max(mx, i.effRarity ?? -5), -5);
  const maxAllowedR = Math.min(5, market.maxRarity + (rel.val >= 2 ? 2 : rel.val >= 1 ? 1 : 0));

  const warnings = [];
  if (offerItems.some(i => i.demand.blocked)) {
    warnings.push({ tone: "crit", text: "В предложении есть запрещённый или не принимаемый на этой площадке лот/валюта — риск тревоги или отказа!" });
  }
  if (wantItems.some(i => i.demand.blocked)) {
    warnings.push({ tone: "crit", text: "Часть запрошенного товара/валюты недоступна на этой площадке." });
  }
  if (cashCeiling.triggered) {
    warnings.push({ tone: "warn", text: cashCeiling.warningText });
  }
  if (wantItems.length && maxWantedR > maxAllowedR) {
    warnings.push({ tone: "warn", text: `Запрошен товар редкости R ${maxWantedR >= 0 ? `+${maxWantedR}` : maxWantedR} (предел рынка: R +${maxAllowedR}) — требуется особый поиск (Inquiry) или поручительство.` });
  }
  if (wantItems.length) {
    const rMeta = rarityRow(maxWantedR);
    if (rMeta.minInf > 0 && infNum < rMeta.minInf) {
      warnings.push({ tone: "info", text: `Для лота R +${maxWantedR} желательно Влияние/Бесчестье ${rMeta.minInf}+ (у переговорщика ${infNum}) либо тест поиска (${rMeta.access}).` });
    }
  }
  if (tac.key === "intimidate") {
    warnings.push({ tone: "warn", text: "Запугивание даёт до −35% к цене, но портит Отношение контрагента (−1) и при провале грозит конфликтом." });
  }
  if (tac.key === "deceive") {
    warnings.push({ tone: "info", text: "Обман даёт +7% выгоды за СУ, но провал на 2+ СП раскроет подлог и уронит репутацию." });
  }

  const breakdown = [
    { label: `Баланс чаш (${coveragePct}%)`, val: balanceMod },
    { label: `Отношение (${rel.label})`, val: rel.haggleMod }
  ];
  if (infWeightMod !== 0) breakdown.push({ label: `Вес имени (Inf ${infNum})`, val: infWeightMod });
  if (tac.mod !== 0) breakdown.push({ label: `Тактика (${tac.short})`, val: tac.mod });
  if (burnBonusMod !== 0) breakdown.push({ label: `Гарантия (сжигание −${burn} Inf)`, val: burnBonusMod });
  if (cashCeiling.penaltyMod !== 0) breakdown.push({ label: `Мелкая наличка (${cashCeiling.retailSharePct}%)`, val: cashCeiling.penaltyMod });
  if (extra !== 0) breakdown.push({ label: "Модификатор ГМа", val: extra });

  return {
    market,
    relation: rel,
    tactic: tac,
    reqAccess,
    effectiveSpreadPct: Math.round(effectiveSpread * 100),
    offerItems,
    wantItems,
    offerBonusOc: offerBonus,
    wantBonusOc: wantBonus,
    offerRaw,
    offerEffective,
    wantRaw,
    wantEffective,
    coverageRatio,
    coveragePct,
    shortfall: Math.max(0, wantEffective - offerEffective),
    surplus: Math.max(0, offerEffective - wantEffective),
    balanceMod,
    balanceLabel,
    balanceTone,
    infWeightMod,
    burnInf: burn,
    burnBonusMod,
    totalMod,
    autoAccept,
    warnings,
    breakdown
  };
}

// ── 13. Разрешение встречного броска торга (Игрок vs Торговец) ──────────────
export function resolveHaggleOutcome({
  tactic = "commerce",
  playerRoll,
  playerTarget,
  brokerRoll,
  brokerTarget,
  deal
} = {}) {
  const tac = TRADE_TACTICS[tactic] || TRADE_TACTICS.commerce;
  const pRes = evalTest(playerRoll, playerTarget);
  const bRes = evalTest(brokerRoll, brokerTarget);

  const pScore = pRes.success ? pRes.deg : -pRes.deg;
  const bScore = bRes.success ? bRes.deg : -bRes.deg;
  const netDos = pScore - bScore;

  const baseRatio = deal?.coverageRatio ?? 1;
  let shiftPct = 0;
  let verdict = "counterOffer";
  let verdictLabel = "Контрпредложение";
  let repDelta = 0;
  let note = "";

  if (netDos > 0 && pRes.success) {
    shiftPct = Math.min(tac.maxShift, netDos * tac.shiftPerDos);
    const adjustedRatio = baseRatio * (1 + shiftPct / 100);
    if (adjustedRatio >= 0.90) {
      verdict = "accepted";
      verdictLabel = "Сделка заключена!";
    } else {
      verdict = "counterOffer";
      verdictLabel = "Скидка выбита — нужна небольшая доплата";
    }
    if (tac.key === "charm" && netDos >= 3) {
      repDelta = 1;
      note = "Блестящая дипломатия: контрагент впечатлён (+1 к Отношению).";
    } else if (tac.key === "intimidate") {
      repDelta = -1;
      note = "Сделка продавлена страхом: выгода получена, но контрагент затаил злобу (−1 к Отношению).";
    } else if (tac.key === "deceive") {
      note = "Блеф сработал: сделка закрыта на ваших условиях (до тех пор, пока обман не всплывёт).";
    } else {
      note = `Уверенный торг: курс сдвинут в вашу пользу на +${shiftPct}%.`;
    }
  } else if (netDos === 0 && pRes.success) {
    if (baseRatio >= 0.98) {
      verdict = "accepted";
      verdictLabel = "Сделка заключена по номиналу";
      note = "Силы переговорщиков равны — обмен проходит по текущим весам.";
    } else {
      verdict = "counterOffer";
      verdictLabel = "Торговец просит доложить разницу";
      note = "Покрытие чуть ниже номинала: добавьте товар или услугу.";
    }
  } else {
    const lossDeg = Math.max(1, Math.abs(netDos));
    shiftPct = -Math.min(25, lossDeg * 5);
    if (tac.key === "intimidate") {
      verdict = lossDeg >= 3 ? "hostile" : "rejected";
      verdictLabel = lossDeg >= 3 ? "Конфликт! Охрана берётся за оружие" : "Запугивание сорвалось — отказ";
      repDelta = lossDeg >= 3 ? -2 : -1;
      note = lossDeg >= 3
        ? "Угрозы взбесили хозяина площадки: сделка сорвана, Отношение −2, возможен бой!"
        : "Торговец не дрогнул и закрыл переговоры (−1 к Отношению).";
    } else if (tac.key === "deceive" && lossDeg >= 2) {
      verdict = lossDeg >= 4 ? "hostile" : "rejected";
      verdictLabel = "Подлог вскрыт! Сделка сорвана";
      repDelta = lossDeg >= 4 ? -2 : -1;
      note = "Контрагент раскусил обман — репутация испорчена, в следующий раз проверят каждую бирку.";
    } else if (baseRatio >= 1.15 && lossDeg <= 2) {
      verdict = "accepted";
      verdictLabel = "Сделка принята (с наценкой торговца)";
      note = "Перевес в чашах спас сделку, но торговец выжал максимум из вашего перепокрытия.";
    } else {
      verdict = lossDeg >= 3 ? "rejected" : "counterOffer";
      verdictLabel = lossDeg >= 3 ? "Отказ — торговец закрыл лавку" : "Жёсткое контрпредложение";
      note = `Торговец переиграл вас (${lossDeg} СП): требует на ${Math.abs(shiftPct)}% больше ценности.`;
    }
  }

  const adjustedWant = Math.max(1, Math.round((deal?.wantEffective || 0) * (1 - shiftPct / 100)));
  const remainingShortfall = Math.max(0, adjustedWant - (deal?.offerEffective || 0));

  return {
    tactic: tac,
    playerRes: pRes,
    brokerRes: bRes,
    netDos,
    shiftPct,
    verdict,
    verdictLabel,
    repDelta,
    adjustedWant,
    remainingShortfall,
    note
  };
}

// ── 14. Калькулятор Классической Реквизиции (с проверкой Юрисдикции) ────────
export function computeRequisitionCheck({
  inf = 30,
  rarity = 0,
  quality = "common",
  scale = "single",
  marketKey = "imperial_factorum",
  markets = TRADE_MARKETS,
  alignment = "renegade",
  forgedDocs = false,
  extraMod = 0
} = {}) {
  const access = evaluateRequisitionAccess(marketKey, alignment, { forgedDocs, markets });
  const rRow = rarityRow(rarity);
  const qObj = TRADE_QUALITY[quality] || TRADE_QUALITY.common;
  const sObj = TRADE_SCALES[scale] || TRADE_SCALES.single;
  const infVal = Math.max(0, Math.round(Number(inf) || 0));
  const extra = Math.round(Number(extraMod) || 0);
  const jurMod = access.mod ?? 0;

  const mods = [
    { label: "Влияние / Бесчестье (Inf)", val: infVal },
    { label: `Редкость (${rRow.label})`, val: rRow.reqMod },
    { label: `Качество (${qObj.short})`, val: qObj.reqMod },
    { label: `Масштаб (${sObj.label})`, val: sObj.reqMod }
  ];
  if (jurMod !== 0) mods.push({ label: "Юрисдикция / Подлог", val: jurMod });
  if (extra !== 0) mods.push({ label: "Доп. модификатор", val: extra });

  const target = mods.reduce((s, m) => s + m.val, 0);
  return { access, target, mods, rarityRow: rRow, quality: qObj, scale: sObj };
}

// ── 15. Таблица случайных осложнений сделки (1d10) ──────────────────────────
export const TRADE_COMPLICATIONS = Object.freeze([
  { roll: 1,  title: "Досмотр или доносчик",         text: "Сделкой заинтересовались чужие глаза (шпион синдиката, Ордосы или соперник). Нужна взятка +10% или быстрый отход." },
  { roll: 2,  title: "Порченая часть партии",        text: "Проверка вскрыла брак, утечку стазиса или ослабших рабов: ценность одной позиции снижается на 15%." },
  { roll: 3,  title: "Вмешательство посредника",     text: "Местный сборщик пошлины («налог причала») требует долю в 10% ОЦ или личную услугу." },
  { roll: 4,  title: "Встречный покупатель",         text: "На тот же лот претендует другой капитан: либо перебить цену (+15%), либо решить спор силой/авторитетом." },
  { roll: 5,  title: "Подмена на складе",            text: "Часть товара подменена (тест Scrutiny +0 / Tech-Use +0 позволяет вовремя поймать жулика)." },
  { roll: 6,  title: "Задержка погрузки",            text: "Доковые сервиторы или краны вышли из строя: разгрузка затягивается на 1d5 дней." },
  { roll: 7,  title: "Клеймёный трофей",             text: "Товар опознан как добыча из резонансного рейда — покупатель требует скидку за риск либо наводку на источник." },
  { roll: 8,  title: "Бунт живого груза",            text: "Пленники или рабы пытаются бежать при перегоне через доки: требуется жёсткое вмешательство охраны." },
  { roll: 9,  title: "Неожиданный бонус",            text: "Внутри ящика или вместе с партией обнаружена ценная наводка, шифр или дополнительный предмет R +1." },
  { roll: 10, title: "Личное предложение покровителя", text: "Услышав о сделке, старший брокер или глава местной фракции приглашает партию на закрытый контракт." }
]);
