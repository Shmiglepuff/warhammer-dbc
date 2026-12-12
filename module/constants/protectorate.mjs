// ════════════════════════════════════════════════════════════════════════
//  КОНСТАНТЫ И ПРАВИЛА ПРОТЕКТОРАТА ВОЛЬНОГО ТОРГОВЦА («Книга Власти»)
//  Чистый модуль без зависимости от runtime Foundry — лениво подгружается
//  движком и консолью Протектората и полностью покрывается unit-тестами.
// ════════════════════════════════════════════════════════════════════════

export const CYCLE_DAYS_DEFAULT = 90;

// ── 1. Патент Вольного Торговца (Warrant of Trade) ───────────────────────

export const WARRANT_AGES = {
  crusade:    { key: "crusade",    label: "Великий Крестовый Поход (M30)", pf: 38, edictSlots: 3, admMod: 15, desc: "Древнейший патент, возможно скреплённый кровью самого Императора." },
  apostasy:   { key: "apostasy",   label: "Эпоха Отступничества (M36)",    pf: 34, edictSlots: 3, admMod: 10, desc: "Выдан в бурные века Вандира или его падения; богат тайными оговорками." },
  millennial: { key: "millennial", label: "Тысячелетний (M38–M40)",        pf: 30, edictSlots: 2, admMod: 5,  desc: "Проверенная веками династическая хартия с признанным весом в сегментуме." },
  century:    { key: "century",    label: "Столетний (M41)",               pf: 26, edictSlots: 2, admMod: 0,  desc: "Молодой, но уже окрепший дом, пробивший своё место на фронтире." },
  recent:     { key: "recent",     label: "Недавно дарованный",            pf: 22, edictSlots: 1, admMod: -5, desc: "Свежая печать Лорда-Сектора: большие амбиции, но пристальный надзор." }
};

export const WARRANT_ORIGINS = {
  emperor:      { key: "emperor",      label: "Подпись Императора",         pf: 6,  orderMod: 5,  titheMod: -0.10, desc: "Бесспорный авторитет за границей света; Десятина снижена на 10%, +5 к Порядку." },
  highLords:    { key: "highLords",    label: "Дар Высших Лордов Терры",    pf: 4,  orderMod: 3,  titheMod: -0.05, desc: "Связи в Администратуме и Флоте; Десятина −5%, +3 к Порядку." },
  sectorLord:   { key: "sectorLord",   label: "Хартия Лорда-Сектора",       pf: 2,  orderMod: 0,  titheMod: 0,     desc: "Прагматичная грамота с опорой на местные гильдии и порты сектора." },
  crusadeSpoil: { key: "crusadeSpoil", label: "Завоевание Крестового Похода", pf: 3, defBonus: 10, titheMod: 0,    desc: "Патент, оплаченный кровью флотов; +10 к обороне каждого мира Протектората." },
  secretPact:   { key: "secretPact",   label: "Тайный Пакт (Инквизиция / Механикус)", pf: 4, techBonus: 0.15, scrutiny: 1, desc: "Скрытые покровители обеспечивают технологиями (+15% Техники), но требуют услуг." }
};

export const WARRANT_PRIVILEGES = {
  frontierMonopoly: { key: "frontierMonopoly", label: "Монополия Фронтира",       pf: 3, desc: "+3 к Фактору Прибыли; +10% к доходу от Торговых контрактов." },
  titheCharter:     { key: "titheCharter",     label: "Десятинная привилегия",    titheMod: -0.15, desc: "Имперская Десятина по всему Протекторату снижена на 15%." },
  xenoLicense:      { key: "xenoLicense",      label: "Допуск Ксеноторговли",     pf: 2, xenoSafe: true, desc: "Ксенотех легализован в границах Протектората без штрафа Порядка; +2 ФП." },
  letterOfMarque:   { key: "letterOfMarque",   label: "Каперская грамота",        fleetUpkeepMod: -0.20, desc: "Содержание флота Династии снижено на 20% за счёт трофейного права." },
  mechanicusAccord: { key: "mechanicusAccord", label: "Пакт с Адептус Механикус", techBonus: 0.20, repairDiscount: 0.25, desc: "+20% к выпуску Техники, ремонт кораблей на верфях дешевле на 25%." },
  privateGarrisons: { key: "privateGarrisons", label: "Право Частных Гарнизонов", defBonus: 12, orderMod: 4, desc: "+12 к Обороне миров и +4 к базовому Порядку колоний." }
};

export const WARRANT_OBLIGATIONS = {
  navisDebt:     { key: "navisDebt",     label: "Долги Навис Нобилите",      pf: 2,  provisionsTax: 5,  desc: "+2 ФП стартового капитала, но Дом Навигаторов требует 5 Провизии каждый цикл." },
  inquisition:   { key: "inquisition",   label: "Надзор Ордосов Инквизиции", pf: 2,  scrutiny: 2,       desc: "+2 ФП поддержки, но повышенный риск аудитов при еретехе и ксенотехе." },
  bloodFeud:     { key: "bloodFeud",     label: "Кровная вражда Династий",   pf: 3,  raidRisk: 1,       desc: "+3 ФП от агрессивных сделок, но враждебные каперы чаще атакуют маршруты." },
  expeditionVow: { key: "expeditionVow", label: "Обет Первооткрывателя",     pf: 2,  surveyBonus: 10,   desc: "+2 ФП и +10 к разведке систем; требуется регулярное освоение новых миров." },
  navyQuota:     { key: "navyQuota",     label: "Квота Имперского Флота",    pf: 2,  plasteelTax: 5,    desc: "+2 ФП за флотские подряды, но Флот изымает 5 Пластали каждый цикл." }
};

// ── 2. Уровни развития колоний (Colony Tiers) ────────────────────────────

export const COLONY_TIERS = {
  outpost:  { key: "outpost",  order: 0, label: "Аванпост",      maxImps: 2,  outputMul: 0.75, defBase: 10, orderBase: 55, pfValue: 0,
              upgradeCost: null },
  colony:   { key: "colony",   order: 1, label: "Колония",       maxImps: 4,  outputMul: 1.00, defBase: 20, orderBase: 65, pfValue: 0.5,
              upgradeCost: { plasteel: 25, provisions: 20, manpower: 15 } },
  province: { key: "province", order: 2, label: "Провинция",     maxImps: 6,  outputMul: 1.15, defBase: 35, orderBase: 72, pfValue: 1,
              upgradeCost: { plasteel: 45, provisions: 35, tech: 15, manpower: 25 } },
  bastion:  { key: "bastion",  order: 3, label: "Оплот",         maxImps: 8,  outputMul: 1.25, defBase: 55, orderBase: 78, pfValue: 1.5,
              upgradeCost: { plasteel: 70, weapons: 30, tech: 30, manpower: 35 } },
  capital:  { key: "capital",  order: 4, label: "Столичный мир", maxImps: 10, outputMul: 1.35, defBase: 70, orderBase: 82, pfValue: 3,
              upgradeCost: null }
};

export const COLONY_TIER_ORDER = ["outpost", "colony", "province", "bastion", "capital"];

export function nextColonyTier(tierKey) {
  const idx = COLONY_TIER_ORDER.indexOf(tierKey);
  if (idx < 0 || idx >= 3) return null; // capital назначается отдельно
  return COLONY_TIER_ORDER[idx + 1];
}

// ── 3. Порядок и Стабильность миров (0–100) ──────────────────────────────

export const ORDER_BANDS = [
  { key: "prosperity", min: 85, max: 100, label: "Процветание", color: "#9ab38a", outputMul: 1.15, titheActive: true,  unrestRisk: 0 },
  { key: "stable",     min: 60, max: 84,  label: "Стабильность", color: "#d9bd7a", outputMul: 1.00, titheActive: true,  unrestRisk: 0 },
  { key: "ferment",    min: 35, max: 59,  label: "Брожение",    color: "#e09a52", outputMul: 0.85, titheActive: true,  unrestRisk: 1 },
  { key: "unrest",     min: 15, max: 34,  label: "Волнения",    color: "#d86a6a", outputMul: 0.65, titheActive: true,  unrestRisk: 2 },
  { key: "rebellion",  min: 0,  max: 14,  label: "Мятеж",       color: "#c0303a", outputMul: 0.35, titheActive: false, unrestRisk: 3 }
];

export function orderBandFor(val) {
  const n = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
  return ORDER_BANDS.find(b => n >= b.min) || ORDER_BANDS[ORDER_BANDS.length - 1];
}

// ── 4. Логистика и Линии снабжения от Столицы ────────────────────────────

export const SUPPLY_STATES = {
  capital:  { key: "capital",  label: "Столица",              short: "Столица", eff: 1.00, color: "#e2c26e", icon: "fa-crown" },
  secure:   { key: "secure",   label: "Надёжная линия",       short: "Связан",  eff: 1.00, color: "#9ab38a", icon: "fa-link" },
  strained: { key: "strained", label: "Опасный маршрут",      short: "Риск",    eff: 0.85, color: "#e09a52", icon: "fa-link" },
  isolated: { key: "isolated", label: "Отрезан от столицы",   short: "Отрезан", eff: 0.60, color: "#d86a6a", icon: "fa-link-slash" },
  blockade: { key: "blockade", label: "Орбитальная блокада",  short: "Блокада", eff: 0.25, color: "#c0303a", icon: "fa-ban" }
};

// ── 5. Указы Правления (5 осей политики Династии) ────────────────────────

export const DYNASTY_EDICTS = {
  tithePolicy: {
    label: "Десятинная политика",
    icon: "fa-scale-balanced",
    options: {
      standard: { key: "standard", label: "Лекс Империалис",     desc: "Обычный сбор Десятины без искажений.", fx: {} },
      overpay:  { key: "overpay",  label: "Имперский сверхплан", desc: "Десятина +25% → +2 ФП репутации, но −4 Порядка/цикл.", fx: { titheMul: 1.25, pfMod: 2, orderDrift: -4 } },
      evade:    { key: "evade",    label: "Теневая оптимизация", desc: "Десятина −30%, но риск аудита Администратума.", fx: { titheMul: 0.70, scrutiny: 1 } }
    }
  },
  laborPolicy: {
    label: "Трудовой режим",
    icon: "fa-hammer",
    options: {
      moderate: { key: "moderate", label: "Умеренные смены",     desc: "Сбалансированный режим фабрик и колоний.", fx: {} },
      forced:   { key: "forced",   label: "Сверхурочный труд",   desc: "+20% к выпуску продукции, но −6 Порядка/цикл.", fx: { prodMul: 1.20, orderDrift: -6 } },
      charters: { key: "charters", label: "Вольные хартии",      desc: "−10% к выпуску продукции, но +5 Порядка/цикл.", fx: { prodMul: 0.90, orderDrift: 5 } }
    }
  },
  tradePolicy: {
    label: "Торговая хартия",
    icon: "fa-coins",
    options: {
      imperial: { key: "imperial", label: "Имперский тракт",     desc: "Стандартный торговый режим по чартеру.", fx: {} },
      openPort: { key: "openPort", label: "Вольный рынок Фронтира", desc: "+3 ФП и +10% Провизии, но −8 к Обороне миров.", fx: { pfMod: 3, provMul: 1.10, defBonus: -8 } },
      monopoly: { key: "monopoly", label: "Закрытая монополия",  desc: "+15% Пласталь и Оружие, но −2 ФП.", fx: { milProdMul: 1.15, pfMod: -2 } }
    }
  },
  techPolicy: {
    label: "Доктрина Механикус",
    icon: "fa-gears",
    options: {
      orthodox: { key: "orthodox", label: "Соблюдение догм",     desc: "Стандартные отношения с Культом Машины.", fx: {} },
      magos:    { key: "magos",    label: "Пакт с Магосами",     desc: "+25% к Технике, но +10% расход Руды на подношения.", fx: { techMul: 1.25, oreUpkeepMul: 1.10 } },
      greyDigs: { key: "greyDigs", label: "Серые раскопки",      desc: "+50% к Археотеху и Ксенотеху, но +2 к вниманию Ордосов.", fx: { rareMul: 1.50, scrutiny: 2, orderDrift: -2 } }
    }
  },
  fleetPolicy: {
    label: "Доктрина Флота",
    icon: "fa-rocket",
    options: {
      patrol:     { key: "patrol",     label: "Патрульный устав",   desc: "Обычное содержание и дежурство кораблей.", fx: {} },
      expedition: { key: "expedition", label: "Экспедиционная",     desc: "−20% расход Провизии и Прометия флота, +10 к разведке.", fx: { fleetUpkeepMul: 0.80, surveyBonus: 10 } },
      martial:    { key: "martial",    label: "Военное положение",  desc: "+20 к Обороне миров и +3 Порядка, но +20% расход Оружия.", fx: { defBonus: 20, orderDrift: 3, weaponsUpkeepMul: 1.20 } }
    }
  }
};

export function defaultEdicts() {
  return {
    tithePolicy: "standard",
    laborPolicy: "moderate",
    tradePolicy: "imperial",
    techPolicy: "orthodox",
    fleetPolicy: "patrol"
  };
}

// ── 6. Стоимость и сроки строительства / колонизации ─────────────────────

export const BUILD_COSTS = {
  raw:         { cycles: 1, cost: { plasteel: 12, manpower: 8 } },
  manufactory: { cycles: 2, cost: { plasteel: 22, tech: 10, manpower: 12 } },
  infra:       { cycles: 1, cost: { plasteel: 16, provisions: 10, manpower: 8 } },
  military:    { cycles: 2, cost: { plasteel: 20, weapons: 15, manpower: 12 } },
  faith:       { cycles: 1, cost: { plasteel: 12, provisions: 10, manpower: 6 } },
  research:    { cycles: 2, cost: { plasteel: 15, tech: 18, manpower: 8 } },
  decree:      { cycles: 1, cost: { provisions: 10, manpower: 6 } },
  arcane:      { cycles: 2, cost: { tech: 15, manpower: 10 } },
  _default:    { cycles: 1, cost: { plasteel: 15, manpower: 8 } }
};

export const EXTRACTIUM_BUILD = { cycles: 1, cost: { plasteel: 12, ore: 8, manpower: 5 } };
export const COLONIZE_COST    = { plasteel: 30, provisions: 25, tech: 10, manpower: 20 };
export const PACIFY_COST      = { weapons: 10, provisions: 10, manpower: 5 };

export function buildSpecForCategory(cat) {
  return BUILD_COSTS[cat] || BUILD_COSTS._default;
}

// ── 7. Фактор Прибыли (ФП) и Приобретения (Acquisitions) ─────────────────

// Соответствует AVAILABILITY в module/constants/items.mjs (-5 .. +5).
export const ACQ_RARITY_MOD = {
  "-5": { label: "−5 Повсеместно",        mod:  50 },
  "-4": { label: "−4 Распространено",     mod:  30 },
  "-3": { label: "−3 Изобильно",          mod:  20 },
  "-2": { label: "−2 Обычно",             mod:  10 },
  "-1": { label: "−1 Средне",             mod:   0 },
   "0": { label: "0 Дефицит",             mod: -10 },
   "1": { label: "+1 Редко",              mod: -20 },
   "2": { label: "+2 Очень редко",        mod: -30 },
   "3": { label: "+3 Чрезвычайно редко",  mod: -40 },
   "4": { label: "+4 Почти уникально",    mod: -50 },
   "5": { label: "+5 Уникально",          mod: -60 }
};

export const ACQ_SCALE_MOD = {
  single:    { key: "single",    label: "Единичный (1–3 шт.)",       mod:  10 },
  squad:     { key: "squad",     label: "Отделение (5–10 шт.)",      mod:   0 },
  platoon:   { key: "platoon",   label: "Взвод / Отряд (30 шт.)",    mod: -10 },
  company:   { key: "company",   label: "Рота / Судно (100 шт.)",    mod: -20 },
  regiment:  { key: "regiment",  label: "Полк / Флотилия (1000+)",   mod: -30 },
  planetary: { key: "planetary", label: "Планетарный масштаб",       mod: -50 }
};

export const ACQ_QUALITY_MOD = {
  poor:   { key: "poor",   label: "Плохое (Poor.Q)",     mod:  10 },
  common: { key: "common", label: "Обычное (Common.Q)",  mod:   0 },
  good:   { key: "good",   label: "Хорошее (Good.Q)",    mod: -10 },
  best:   { key: "best",   label: "Лучшее (Best.Q)",     mod: -30 }
};

// Конверсия Склада в бонус к тесту Приобретения: трата 20 ед. выбранного ресурса → +10 (макс. +20).
export const ACQ_STOCKPILE_UNIT = 20;

// ── 8. Содержание Флота и Орбитальное обслуживание ───────────────────────

export const SHIP_UPKEEP = {
  transport:     { label: "Транспорт",         provisions: 4,  promethium: 3,  plasteel: 2,  manpower: 2  },
  raider:        { label: "Рейдер",            provisions: 5,  promethium: 4,  plasteel: 3,  manpower: 3  },
  frigate:       { label: "Фрегат",            provisions: 6,  promethium: 5,  plasteel: 4,  manpower: 4  },
  lightCruiser:  { label: "Лёгкий крейсер",    provisions: 10, promethium: 8,  plasteel: 7,  manpower: 6  },
  cruiser:       { label: "Крейсер",           provisions: 14, promethium: 10, plasteel: 10, manpower: 8  },
  battlecruiser: { label: "Линейный крейсер",  provisions: 18, promethium: 14, plasteel: 14, manpower: 10 },
  grandCruiser:  { label: "Гранд-крейсер",     provisions: 20, promethium: 16, plasteel: 16, manpower: 12 },
  battleship:    { label: "Линкор",            provisions: 28, promethium: 22, plasteel: 22, manpower: 16 },
  orbital:       { label: "Орбитальный форт",  provisions: 12, promethium: 4,  plasteel: 10, manpower: 8  }
};

export const SHIP_MAX_SUPPLIES = 12;          // месяцев припасов на борту
export const SHIP_RESUPPLY_PROV_PER_MONTH = 3; // Провизии со склада за 1 мес. припасов
export const SHIP_REPAIR_PLASTEEL_PER_HI  = 3; // Пластали за 1 ед. прочности корпуса
export const SHIP_REPAIR_TECH_PER_5HI     = 2; // Техники за каждые 5 ед. прочности корпуса

// Имена улучшений, считающихся верфями/доками (дают скидку 30% на ремонт и ускоряют его).
export const SHIPYARD_RE = /верф|док|стапел|причал|ремонт/i;

// ── 9. Таблица Стратегических Событий и Кризисов Протектората (1d100) ────

export const PROTECTORATE_EVENTS = [
  {
    id: "tradeBoom", min: 1, max: 7, kind: "boon", title: "Торговый бум на трактах",
    desc: "Караваны гильдий хлынули через порты Династии. Склады пополняются, а слухи о богатстве дома разносятся по сектору.",
    immediate: { stockpile: { provisions: 15, plasteel: 10 }, orderDelta: 4, pfTempBonus: 2 }
  },
  {
    id: "warpCalm", min: 8, max: 13, kind: "boon", title: "Штиль в Имматериуме",
    desc: "Астрономикон сияет ровно и чисто; навигаторы рапортуют о небывало спокойных течениях вдоль маршрутов Протектората.",
    immediate: { orderDelta: 3, stockpile: { promethium: 15 } }
  },
  {
    id: "stcFragment", min: 14, max: 17, kind: "boon", title: "Находка фрагмента СШК",
    desc: "В глубинах одного из миров найдена повреждённая матрица Древних. Магосы готовы щедро заплатить за копию чертежей.",
    immediate: { stockpile: { tech: 15, archeotech: 8 }, pfEarned: 1 }
  },
  {
    id: "richVein", min: 18, max: 23, kind: "boon", title: "Открытие богатой жилы",
    desc: "Геологоразведка обнаружила нетронутые пласты редкой руды и адамантия.",
    immediate: { stockpile: { ore: 25, adamantium: 8 } }
  },
  {
    id: "pilgrimWave", min: 24, max: 28, kind: "boon", title: "Волна паломников и колонистов",
    desc: "Тысячи переселенцев прибывают под защиту Патента, принося рабочие руки и укрепляя веру.",
    immediate: { stockpile: { manpower: 20 }, orderDelta: 5 }
  },
  {
    id: "quietCycle", min: 29, max: 40, kind: "neutral", title: "Размеренный ход цикла",
    desc: "Мануфакторумы мерно стучат, транспорты приходят в срок, а Администратум доволен отчётами.",
    immediate: { orderDelta: 1 }
  },
  {
    id: "rivalOffer", min: 41, max: 46, kind: "choice", title: "Дипломатический визит соперников",
    desc: "Посланники конкурирующей династии предлагают временный раздел торговых квот в обмен на долю сырья.",
    crisis: {
      severity: "low", effect: { orderDrift: -2 },
      options: [
        { key: "deal",   label: "Заключить сделку (−15 Пластали → +1 ФП)", cost: { plasteel: 15 }, reward: { pfEarned: 1 }, note: "Династия укрепила торговые связи и получила +1 постоянный ФП." },
        { key: "refuse", label: "Отказать твёрдо (без затрат)",           cost: {}, reward: { orderDelta: 2 }, note: "Авторитет Патента сохранён, но соперники затаили обиду." }
      ]
    }
  },
  {
    id: "mechanicusInspection", min: 47, max: 52, kind: "choice", title: "Визит Эксплораторов Механикус",
    desc: "Ковчег-разведчик Адептус Механикус запрашивает доступ к кузням и архивам мира.",
    crisis: {
      severity: "low", effect: { techMul: 0.90 },
      options: [
        { key: "host",   label: "Оказать почёт (−15 Руды, −10 Провизии → +15 Техники)", cost: { ore: 15, provisions: 10 }, reward: { stockpile: { tech: 15 } }, note: "Магосы освятили генераторы и передали ценные компоненты." },
        { key: "limit",  label: "Ограничить допуск (без затрат, −3 Порядка)",           cost: {}, reward: { orderDelta: -3 }, note: "Эксплораторы удалились с холодным протоколом недовольства." }
      ]
    }
  },
  {
    id: "pirateRaid", min: 53, max: 60, kind: "crisis", title: "Пиратский налёт на караваны",
    desc: "Корсары и ренегаты грабят рудовозы на подступах к системе, срывая поставки и наводя ужас на экипажи.",
    crisis: {
      severity: "high", effect: { outputMul: 0.80, orderDrift: -5 },
      options: [
        { key: "fleet",   label: "Выбить флотом (корабль в системе, −8 Оружия)", cost: { weapons: 8 }, requiresShip: true, reward: { orderDelta: 6, stockpile: { plasteel: 10 } }, note: "Флот Династии рассеял налётчиков и захватил трофейный корпус." },
        { key: "bounty",  label: "Нанять каперов (−20 Провизии, −12 Оружия)",    cost: { provisions: 20, weapons: 12 }, reward: { orderDelta: 3 }, note: "Охотники за головами очистили тракт от корсаров." },
        { key: "tribute", label: "Откупиться (−25 Провизии, −10 Прометия)",       cost: { provisions: 25, promethium: 10 }, reward: { orderDelta: -3 }, note: "Рейдеры ушли с добычей, оставив тень на репутации дома." }
      ]
    }
  },
  {
    id: "guildStrike", min: 61, max: 66, kind: "crisis", title: "Забастовка кузнечных гильдий",
    desc: "Мастера-ремесленники и рабочие мануфакторумов остановили линии, требуя ослабления квот и подвоза пайков.",
    crisis: {
      severity: "medium", effect: { outputMul: 0.75, orderDrift: -4 },
      options: [
        { key: "concede", label: "Выдать премии (−20 Провизии → +8 Порядка)", cost: { provisions: 20 }, reward: { orderDelta: 8 }, note: "Гильдии вернулись к станкам с обновлённым рвением." },
        { key: "crush",   label: "Подавить гарнизоном (−12 Оружия, −6 Раб. силы)", cost: { weapons: 12, manpower: 6 }, reward: { orderDelta: -4 }, note: "Зачинщики сервиторизованы; производство запущено силой." }
      ]
    }
  },
  {
    id: "administratumAudit", min: 67, max: 72, kind: "crisis", title: "Ревизия Адептус Администратум",
    desc: "Прибыли писцы-ревизоры с проверкой десятинных ведомостей и реестров добычи.",
    crisis: {
      severity: "medium", effect: { pfMod: -2 },
      options: [
        { key: "pay",   label: "Уплатить недоимку (−20 Пластали, −15 Провизии)", cost: { plasteel: 20, provisions: 15 }, reward: { orderDelta: 3 }, note: "Ревизоры скрепили книги печатями и убыли без претензий." },
        { key: "bribe", label: "Дар старшему логотету (−10 Техники или −1 ФП на цикл)", cost: { tech: 10 }, reward: { orderDelta: 0 }, note: "Отчёт признан образцовым, неудобные строки исчезли." }
      ]
    }
  },
  {
    id: "warpDisturbance", min: 73, max: 78, kind: "crisis", title: "Локальное варп-возмущение",
    desc: "Астропаты бьются в судорогах: варп вокруг системы вздыбился, затрудняя снабжение и связь.",
    crisis: {
      severity: "high", effect: { supplyPenalty: 0.25, orderDrift: -4 },
      options: [
        { key: "choir",  label: "Усилить астропатический хор (−15 Техники, −10 Провизии)", cost: { tech: 15, provisions: 10 }, reward: { orderDelta: 4 }, note: "Маяки-ретрансляторы пробили пелену помех." },
        { key: "convoy", label: "Провести конвой кораблём (корабль в системе, −10 Прометия)", cost: { promethium: 10 }, requiresShip: true, reward: { orderDelta: 5 }, note: "Навигатор флагмана проложил безопасный коридор." }
      ]
    }
  },
  {
    id: "plagueOutbreak", min: 79, max: 83, kind: "crisis", title: "Вспышка пустотной лихорадки",
    desc: "В нижних ярусах поселений и доков распространяется зараза, выкашивая рабочие смены.",
    crisis: {
      severity: "high", effect: { outputMul: 0.70, orderDrift: -6 },
      options: [
        { key: "medicae", label: "Развернуть госпитальеры (−20 Провизии, −10 Техники)", cost: { provisions: 20, tech: 10 }, reward: { orderDelta: 6 }, note: "Карантин и сыворотки остановили эпидемию." },
        { key: "purge",   label: "Жёсткая изоляция кварталов (−15 Раб. силы, −8 Оружия)", cost: { manpower: 15, weapons: 8 }, reward: { orderDelta: -5 }, note: "Очаг выжжен, но население помнит цену спасения." }
      ]
    }
  },
  {
    id: "sabotage", min: 84, max: 88, kind: "crisis", title: "Диверсия на мануфакторумах",
    desc: "Серия взрывов повредила плавильные печи и склады; агенты конкурентов или культисты заметают следы.",
    crisis: {
      severity: "medium", effect: { outputMul: 0.75, orderDrift: -3 },
      options: [
        { key: "rebuild", label: "Аварийный ремонт (−20 Пластали, −10 Техники)", cost: { plasteel: 20, tech: 10 }, reward: { orderDelta: 4 }, note: "Линии восстановлены и усилены охраной." },
        { key: "hunt",    label: "Контрразведка Сенешаля (−10 Оружия, −10 Раб. силы)", cost: { weapons: 10, manpower: 10 }, reward: { orderDelta: 6 }, note: "Ячейка диверсантов раскрыта и уничтожена." }
      ]
    }
  },
  {
    id: "hereticCult", min: 89, max: 93, kind: "crisis", title: "Тайный культ в нижних уровнях",
    desc: "Миссионеры докладывают о запретных проповедях и знаках Скверны в жилых секторах.",
    crisis: {
      severity: "high", effect: { orderDrift: -8, outputMul: 0.85 },
      options: [
        { key: "inquisit", label: "Очищение Экклезиархией (−15 Оружия, −10 Провизии)", cost: { weapons: 15, provisions: 10 }, reward: { orderDelta: 10 }, note: "Костры очищения восстановили страх Божий и порядок." },
        { key: "surgical", label: "Точечный рейд свиты (корабль в системе, −10 Оружия)", cost: { weapons: 10 }, requiresShip: true, reward: { orderDelta: 8, pfTempBonus: 1 }, note: "Верхушка культа ликвидирована без паники среди граждан." }
      ]
    }
  },
  {
    id: "orbitalBlockade", min: 94, max: 97, kind: "crisis", title: "Орбитальная блокада системы",
    desc: "Враждебная флотилия пиратов, ксеносов или соперников перекрыла точки Мандевилля!",
    crisis: {
      severity: "critical", effect: { blockaded: true, orderDrift: -8 },
      options: [
        { key: "break",  label: "Прорыв блокады флотом (корабль в системе, −15 Оружия, −10 Прометия)", cost: { weapons: 15, promethium: 10 }, requiresShip: true, reward: { orderDelta: 10, pfEarned: 1 }, note: "Победа на орбите прославила Династию по всему сектору (+1 ФП)." },
        { key: "mercs",  label: "Нанять эскадру прорыва (−25 Пластали, −20 Оружия)", cost: { plasteel: 25, weapons: 20 }, reward: { orderDelta: 4 }, note: "Наёмные эскортники отогнали блокаду от орбиты." }
      ]
    }
  },
  {
    id: "governorRevolt", min: 98, max: 100, kind: "crisis", title: "Мятеж планетарного наместника",
    desc: "Наместник отказался признавать власть Патента, запер склады и поднял местные СПО!",
    crisis: {
      severity: "critical", effect: { outputMul: 0.40, orderDrift: -12 },
      options: [
        { key: "assault", label: "Орбитальный десант (корабль в системе, −20 Оружия, −15 Раб. силы)", cost: { weapons: 20, manpower: 15 }, requiresShip: true, reward: { orderDelta: 15 }, note: "Мятежный губернатор казнён, наместничество очищено." },
        { key: "buyout",  label: "Перекупить офицеров СПО (−30 Провизии, −20 Пластали)", cost: { provisions: 30, plasteel: 20 }, reward: { orderDelta: 8 }, note: "Гарнизон сдал мятежника без разрушения инфраструктуры." }
      ]
    }
  }
];

export function pickProtectorateEvent(roll100) {
  const r = Math.max(1, Math.min(100, Math.round(Number(roll100) || 1)));
  return PROTECTORATE_EVENTS.find(e => r >= e.min && r <= e.max) || PROTECTORATE_EVENTS[5];
}

// ── 10. Состояние Протектората по умолчанию ──────────────────────────────

export function defaultProtectorateState() {
  return {
    version: 1,
    cycle: 1,
    daysInCycle: 0,
    cycleDays: CYCLE_DAYS_DEFAULT,
    sandboxMode: false,
    warrant: {
      age: "millennial",
      origin: "sectorLord",
      privileges: ["frontierMonopoly"],
      obligations: [],
      notes: ""
    },
    pf: {
      earned: 0,
      tempBurn: 0,
      tempBonus: 0
    },
    edicts: defaultEdicts(),
    stockpile: {
      ore: 0, promethium: 0, adamantium: 0, phlogiston: 0, organics: 0,
      plasteel: 0, weapons: 0, tech: 0, provisions: 0, manpower: 0,
      archeotech: 0, xenotech: 0, heretek: 0
    },
    // Метаданные по телам: { [bodyId]: { tier, order, governor, garrison } }
    worlds: {},
    // Очереди строительства: [{ id, sysId, bodyId, kind, label, cat, payload, cyclesLeft, cyclesTotal }]
    queues: [],
    // Активные кризисы: [{ id, eventId, title, desc, sysId, bodyId, severity, effect, options, startedCycle }]
    crises: [],
    // Летопись циклов (последние 24 записи)
    history: [],
    // Снимки состояния перед завершёнными циклами для отката (до 8 последних)
    cycleSnapshots: []
  };
}
