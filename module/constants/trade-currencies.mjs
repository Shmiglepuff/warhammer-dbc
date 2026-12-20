// module/constants/trade-currencies.mjs
// ════════════════════════════════════════════════════════════════════════════
//  СИСТЕМА ВАЛЮТ И БЫТОВОЙ РОЗНИЦЫ (Warhammer DBC · Триада Валют + Конструктор).
//
//  Каноничный принцип Warhammer 40k:
//   • Базовая Триада (Трон Гельт · Портовый Скрип · Марки Аурития) покрывает
//     бытовую розницу (палочка Лхо, амасек, патроны, взятки) и корабельную казну;
//   • Хаос, Друкхари, Миры-Корабли и Кузни Механикус сохраняют бартерную природу
//     (без навязанных «фракционных монет»), принимая Ауритий как сырьё/драгметалл;
//   • ГМ может в 1 клик добавить любую локальную валюту кампании или подключить
//     опциональный лорный шаблон через мировые настройки (`customTradeCurrencies`).
//   • Вес валюты намеренно = 0 кг (не душнит перегруз чарника).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";

const CURRENCY_ICON_DIR = "systems/warhammer-dbc/assets/rogue-trader/currency";

/** Набор фирменных живописных иконок валют Warhammer 40k (используется и в конструкторе валют ГМа). */
export const CURRENCY_ICON_PRESETS = Object.freeze([
  { key: "thrones",       label: "Трон Гельт",       icon: `${CURRENCY_ICON_DIR}/thrones.webp` },
  { key: "scrip",         label: "Портовый Скрип",   icon: `${CURRENCY_ICON_DIR}/scrip.webp` },
  { key: "aurite",        label: "Слиток Аурития",   icon: `${CURRENCY_ICON_DIR}/aurite.webp` },
  { key: "station_token", label: "Жетон станции",    icon: `${CURRENCY_ICON_DIR}/station-token.webp` },
  { key: "ammo_measure",  label: "Болт-припас",      icon: `${CURRENCY_ICON_DIR}/ammo-measure.webp` },
  { key: "warp_shards",   label: "Варп-осколок",     icon: `${CURRENCY_ICON_DIR}/warp-shards.webp` },
  { key: "agony_vials",   label: "Ампула Агонии",    icon: `${CURRENCY_ICON_DIR}/agony-vials.webp` },
  { key: "wraith_shards", label: "Психокость",       icon: `${CURRENCY_ICON_DIR}/wraith-shards.webp` },
  { key: "ork_teef",      label: "Зуб Орка",         icon: `${CURRENCY_ICON_DIR}/ork-teef.webp` }
]);

const TONE_DEFAULT_ICON = Object.freeze({
  gold:    `${CURRENCY_ICON_DIR}/thrones.webp`,
  amber:   `${CURRENCY_ICON_DIR}/scrip.webp`,
  bullion: `${CURRENCY_ICON_DIR}/aurite.webp`,
  steel:   `${CURRENCY_ICON_DIR}/ammo-measure.webp`,
  chaos:   `${CURRENCY_ICON_DIR}/warp-shards.webp`,
  xenos:   `${CURRENCY_ICON_DIR}/agony-vials.webp`,
  aeldari: `${CURRENCY_ICON_DIR}/wraith-shards.webp`
});

const ICON_BY_KEY = Object.freeze(
  Object.fromEntries(CURRENCY_ICON_PRESETS.map(p => [p.key, p.icon]))
);

const LEGACY_CURRENCY_SVG_RE = /^(systems\/warhammer-dbc\/assets\/rogue-trader\/currency\/[a-z0-9-]+)\.svg$/i;

function _upgradeLegacyIconPath(raw) {
  const s = String(raw || "").trim();
  const m = s.match(LEGACY_CURRENCY_SVG_RE);
  return m ? `${m[1]}.webp` : s;
}

/** Возвращает путь к иконке валюты (с безопасным фоллбэком и автомиграцией со старых .svg). */
export function resolveCurrencyIcon(currency) {
  if (!currency || typeof currency !== "object") return `${CURRENCY_ICON_DIR}/station-token.webp`;
  const raw = _upgradeLegacyIconPath(currency.icon);
  if (raw && !/^(?:javascript|vbscript|data):/i.test(raw)) return raw;
  if (currency.key && ICON_BY_KEY[currency.key]) return ICON_BY_KEY[currency.key];
  if (currency.presetKey && ICON_BY_KEY[currency.presetKey]) return ICON_BY_KEY[currency.presetKey];
  if (currency.tier === "bullion" && !currency.heretical && !currency.xenos) return TONE_DEFAULT_ICON.bullion;
  return TONE_DEFAULT_ICON[currency.tone] || `${CURRENCY_ICON_DIR}/station-token.webp`;
}

/** Форматирует ОЦ с десятыми при дробном значении (0.1, 1.5), и без «.0» для целых чисел. */
export function formatOcDecimal(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num === 0) return "0";
  const rounded = Math.round(num * 10) / 10;
  if (Number.isInteger(rounded)) {
    return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
  }
  const neg = rounded < 0 ? "−" : "";
  const abs = Math.abs(rounded).toFixed(1);
  const [intPart, decPart] = abs.split(".");
  return `${neg}${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F")}.${decPart}`;
}

/** 3 базовые каноничные валюты системы. */
export const BUILTIN_CURRENCIES = Object.freeze([
  {
    key: "thrones",
    name: "Трон Гельт",
    short: "Троны",
    symbol: "Θ",
    icon: `${CURRENCY_ICON_DIR}/thrones.webp`,
    ocPerUnit: 0.1,      // 10 Θ = 1 ОЦ
    tier: "retail",
    tone: "gold",
    heretical: false,
    xenos: false,
    contraband: false,
    boundMarketKey: "",
    desc: "Официальные монеты и ассигнации Империума. Ходят по номиналу в имперском космосе, с дисконтом на фронтире и не признаются у Хаоса или в Комморраге.",
    rates: Object.freeze({
      imperial_factorum: 1.0,
      cold_trade: 0.75,
      mechanicus_forge: 0.85,
      frontier_port: 0.60,
      xeno_bazaar: 0.25,
      chaos_blackmarket: 0
    }),
    policyRates: Object.freeze({ imperial_only: 1.0, forbidden: 0.60, chaos_only: 0 })
  },
  {
    key: "scrip",
    name: "Портовый Скрип",
    short: "Скрип",
    symbol: "S",
    icon: `${CURRENCY_ICON_DIR}/scrip.webp`,
    ocPerUnit: 0.1,      // 10 S = 1 ОЦ
    tier: "retail",
    tone: "amber",
    heretical: false,
    xenos: false,
    contraband: false,
    boundMarketKey: "",
    desc: "Станционные жетоны, гильдейские расписки и фабричные талоны вольных портов, нижних цехов и пограничья.",
    rates: Object.freeze({
      frontier_port: 1.0,
      cold_trade: 0.70,
      mechanicus_forge: 0.70,
      imperial_factorum: 0.45,
      xeno_bazaar: 0.20,
      chaos_blackmarket: 0
    }),
    policyRates: Object.freeze({ imperial_only: 0.45, forbidden: 1.0, chaos_only: 0 })
  },
  {
    key: "aurite",
    name: "Марки Аурития",
    short: "Ауритий",
    symbol: "Au",
    icon: `${CURRENCY_ICON_DIR}/aurite.webp`,
    ocPerUnit: 10,       // 1 Au = 10 ОЦ (100 Тронов)
    tier: "bullion",
    tone: "bullion",
    heretical: false,
    xenos: false,
    contraband: false,
    boundMarketKey: "",
    desc: "Весовые слитки золота, платины и редких сплавов. Основа корабельной казны; принимаются почти везде как твёрдый драгметалл и сырьё (без штрафа на крупняк).",
    rates: Object.freeze({
      imperial_factorum: 1.0,
      mechanicus_forge: 1.0,
      cold_trade: 1.0,
      frontier_port: 1.0,
      xeno_bazaar: 0.85,
      chaos_blackmarket: 0.80
    }),
    policyRates: Object.freeze({ imperial_only: 1.0, forbidden: 1.0, chaos_only: 0.80 })
  }
]);

export const BUILTIN_CURRENCY_BY_KEY = Object.freeze(
  Object.fromEntries(BUILTIN_CURRENCIES.map(c => [c.key, c]))
);

/** Опциональные лорные шаблоны для конструктора валют мира ГМа (выключены по умолчанию). */
export const OPTIONAL_CURRENCY_PRESETS = Object.freeze([
  {
    presetKey: "station_token",
    name: "Локальный жетон станции",
    short: "Жетоны",
    symbol: "¤",
    icon: `${CURRENCY_ICON_DIR}/station-token.webp`,
    ocPerUnit: 0.1,
    tier: "retail",
    tone: "amber",
    desc: "Местные марки конкретной станции или сектора: ходят по 100% на привязанной площадке и почти не ценятся за её пределами.",
    rates: { frontier_port: 0.90, cold_trade: 0.50, imperial_factorum: 0.20, mechanicus_forge: 0.20, xeno_bazaar: 0.15, chaos_blackmarket: 0 },
    policyRates: { imperial_only: 0.20, forbidden: 0.85, chaos_only: 0 }
  },
  {
    presetKey: "ammo_measure",
    name: "Патронная мера (чистый припас)",
    short: "Припас",
    symbol: "•",
    icon: `${CURRENCY_ICON_DIR}/ammo-measure.webp`,
    ocPerUnit: 1,
    tier: "retail",
    tone: "steel",
    desc: "Каноничный бытовой размен Ока Ужаса и варбанд: чистые болт-патроны, энергоячейки, ампулы чистой воды и стимуляторов.",
    rates: { chaos_blackmarket: 1.10, frontier_port: 1.0, cold_trade: 0.80, imperial_factorum: 0.75, mechanicus_forge: 0.75, xeno_bazaar: 0.60 },
    policyRates: { imperial_only: 0.75, forbidden: 1.0, chaos_only: 1.10 }
  },
  {
    presetKey: "warp_shards",
    name: "Варп-осколки / Искры душ",
    short: "Осколки",
    symbol: "✦",
    icon: `${CURRENCY_ICON_DIR}/warp-shards.webp`,
    ocPerUnit: 10,
    tier: "bullion",
    tone: "chaos",
    heretical: true,
    desc: "Кристаллы с запечатанной варп-эссенцией или искрой смертной души (Адские кузницы, культы, Вопящий Вихрь). Ересь в Империуме.",
    rates: { chaos_blackmarket: 1.25, frontier_port: 0.75, xeno_bazaar: 0.65, cold_trade: 0.90, imperial_factorum: 0, mechanicus_forge: 0 },
    policyRates: { imperial_only: 0, forbidden: 0.75, chaos_only: 1.25 }
  },
  {
    presetKey: "agony_vials",
    name: "Ампулы Агонии / Сплинтеры",
    short: "Ампулы",
    symbol: "◈",
    icon: `${CURRENCY_ICON_DIR}/agony-vials.webp`,
    ocPerUnit: 5,
    tier: "retail",
    tone: "xenos",
    xenos: true,
    desc: "Делимый размен Тёмного Города: флаконы дистиллированной боли, боевых ядов и сплинтер-кристаллы. Ксеноересь в Империуме.",
    rates: { xeno_bazaar: 1.15, frontier_port: 0.70, chaos_blackmarket: 0.60, cold_trade: 0.95, imperial_factorum: 0, mechanicus_forge: 0 },
    policyRates: { imperial_only: 0, forbidden: 0.70, chaos_only: 0.60 }
  },
  {
    presetKey: "wraith_shards",
    name: "Осколки Психокости",
    short: "Психокость",
    symbol: "✧",
    icon: `${CURRENCY_ICON_DIR}/wraith-shards.webp`,
    ocPerUnit: 10,
    tier: "bullion",
    tone: "aeldari",
    xenos: true,
    desc: "Огранённые самоцветы и фрагменты психокости корсаров и мастеров Аэльдари (не Камни Душ). Ксеноересь в Империуме.",
    rates: { xeno_bazaar: 1.15, frontier_port: 0.95, cold_trade: 1.10, chaos_blackmarket: 0.50, imperial_factorum: 0, mechanicus_forge: 0 },
    policyRates: { imperial_only: 0, forbidden: 0.95, chaos_only: 0.50 }
  },
  {
    presetKey: "ork_teef",
    name: "Зубы Орков",
    short: "Зубы",
    symbol: "▼",
    icon: `${CURRENCY_ICON_DIR}/ork-teef.webp`,
    ocPerUnit: 2,
    tier: "retail",
    tone: "xenos",
    xenos: true,
    desc: "Быстро портящаяся ксено-валюта фронтира и орочьих базаров — ценится среди наёмников и зелёнокожих, но бесполезна в Империуме.",
    rates: { xeno_bazaar: 0.85, frontier_port: 0.50, chaos_blackmarket: 0.25, cold_trade: 0.20, imperial_factorum: 0, mechanicus_forge: 0 },
    policyRates: { imperial_only: 0, forbidden: 0.50, chaos_only: 0.25 }
  }
]);

/** Бытовая мелочёвка для покупки в 1 клик за кошелёк (без табуна рабов и без торга). */
export const RETAIL_POCKET_PRESETS = Object.freeze([
  { key: "lho_pack",      name: "Пачка палочек Лхо",                     oc: 1,  note: "Повседневный табак Империума и доков" },
  { key: "ration_bar",    name: "Ксенопротеиновый батончик / сухпаёк",   oc: 1,  note: "Быстрый перекус в доках или перелёте" },
  { key: "dock_meal",     name: "Горячий ужин и кружка в таверне",       oc: 1,  note: "Питание, слухи и повод завязать разговор" },
  { key: "cheap_amasec",  name: "Фляга дешёвого амасека / пойла",        oc: 2,  note: "Крепкий портовый алкоголь" },
  { key: "bunk_night",    name: "Ночлег в доках / съёмная каюта",        oc: 2,  note: "Безопасная койка на сутки" },
  { key: "minor_fix",     name: "Мелкая починка / заточка / смазка",     oc: 5,  note: "Обслуживание личного клинка или брони" },
  { key: "guard_bribe",   name: "Взятка портовому стражнику / клерку",   oc: 5,  note: "Закрыть глаза на пропуск или мелочь" },
  { key: "dock_pass",     name: "Разовый пропуск / доковый талон",       oc: 6,  note: "Доступ на закрытый пирс или склад" },
  { key: "fine_amasec",   name: "Бутылка выдержанного амасека / вина",   oc: 8,  note: "Подарок офицеру, брокеру или знати" },
  { key: "street_rumor",  name: "Наводка / слух у информатора",          oc: 10, note: "Свежая сплетня, маршрут или имя контакта" },
  { key: "plain_garb",    name: "Рабочая одежда / маскировочный плащ",   oc: 12, note: "Слиться с толпой в порту или улье" },
  { key: "street_dose",   name: "Доза уличного стимулятора / обскуры",   oc: 15, note: "Чёрный рынок нижних палуб" }
]);

const VALID_TONES = new Set(["gold", "amber", "bullion", "steel", "chaos", "xenos", "aeldari"]);

function _clampRate(v, fallback = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(2.5, Math.round(n * 100) / 100));
}

function _slugCurrencyKey(name) {
  const clean = String(name || "")
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  return clean ? `cur_${clean}` : `cur_${Date.now().toString(36)}`;
}

/** Нормализует пользовательскую валюту мира из `customTradeCurrencies`. */
export function normalizeCustomCurrency(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").trim();
  if (!name) return null;
  const key = String(raw.key || "").trim().replace(/[^a-zA-Z0-9_-]/g, "") || _slugCurrencyKey(name);
  const builtin = BUILTIN_CURRENCY_BY_KEY[key];

  const ocRaw = Number(raw.ocPerUnit);
  const ocPerUnit = (Number.isFinite(ocRaw) && ocRaw > 0)
    ? Math.max(0.01, Math.min(10000, Math.round(ocRaw * 1000) / 1000))
    : (builtin?.ocPerUnit || 0.1);

  const rates = {};
  if (raw.rates && typeof raw.rates === "object") {
    for (const [k, v] of Object.entries(raw.rates)) {
      rates[k] = _clampRate(v, 1);
    }
  }
  const pr = raw.policyRates && typeof raw.policyRates === "object" ? raw.policyRates : {};
  const policyRates = {
    imperial_only: _clampRate(pr.imperial_only, builtin?.policyRates?.imperial_only ?? (raw.heretical || raw.xenos ? 0 : 0.5)),
    forbidden:     _clampRate(pr.forbidden,     builtin?.policyRates?.forbidden ?? 1.0),
    chaos_only:    _clampRate(pr.chaos_only,    builtin?.policyRates?.chaos_only ?? (raw.heretical ? 1.2 : 0))
  };

  const rawIcon = _upgradeLegacyIconPath(String(raw.icon || "").trim().slice(0, 220));
  const safeIcon = (rawIcon && !/^(?:javascript|vbscript|data):/i.test(rawIcon))
    ? rawIcon
    : resolveCurrencyIcon({ key, tier: raw.tier, tone: raw.tone, heretical: raw.heretical, xenos: raw.xenos, icon: builtin?.icon });

  return {
    key,
    name: name.slice(0, 64),
    short: String(raw.short || name).trim().slice(0, 24) || name.slice(0, 24),
    symbol: String(raw.symbol || "¤").trim().slice(0, 4) || "¤",
    icon: safeIcon,
    ocPerUnit,
    tier: raw.tier === "bullion" ? "bullion" : "retail",
    tone: VALID_TONES.has(raw.tone) ? raw.tone : (builtin?.tone || "amber"),
    heretical: Boolean(raw.heretical),
    xenos: Boolean(raw.xenos),
    contraband: Boolean(raw.contraband),
    boundMarketKey: String(raw.boundMarketKey || "").trim().slice(0, 64),
    desc: String(raw.desc || "").trim().slice(0, 280) || "Локальная валюта кампании.",
    rates,
    policyRates,
    isCustom: true,
    overridesBuiltin: Boolean(builtin)
  };
}

/** Собирает итоговый список активных валют (базовая Триада + локальные валюты мира − скрытые). */
export function mergeTradeCurrencies(customList = [], hiddenKeys = []) {
  const hidden = new Set(Array.isArray(hiddenKeys) ? hiddenKeys.map(String) : []);
  const customMap = new Map();
  const customOnly = [];

  for (const raw of (Array.isArray(customList) ? customList : [])) {
    const norm = normalizeCustomCurrency(raw);
    if (!norm) continue;
    customMap.set(norm.key, norm);
    if (!BUILTIN_CURRENCY_BY_KEY[norm.key]) customOnly.push(norm);
  }

  const builtins = [];
  for (const b of BUILTIN_CURRENCIES) {
    if (customMap.has(b.key)) {
      builtins.push(customMap.get(b.key));
    } else if (!hidden.has(b.key)) {
      builtins.push({ ...b, isCustom: false, overridesBuiltin: false });
    }
  }

  const combined = [...builtins, ...customOnly];
  return combined.length ? combined : BUILTIN_CURRENCIES.map(b => ({ ...b, isCustom: false, overridesBuiltin: false }));
}

export function resolveCurrency(key, currencies = BUILTIN_CURRENCIES) {
  const list = Array.isArray(currencies) && currencies.length ? currencies : BUILTIN_CURRENCIES;
  return list.find(c => c.key === key) || BUILTIN_CURRENCY_BY_KEY[key] || list[0];
}

export function formatCurrencyAmount(currency, amount) {
  const n = Math.round(Number(amount) || 0);
  const numStr = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
  const sym = currency?.symbol || "";
  return sym ? `${numStr} ${sym}` : numStr;
}

export function formatCurrencyRatio(currency) {
  const rate = Number(currency?.ocPerUnit) || 0.1;
  const sym = currency?.symbol || "¤";
  if (rate >= 1) {
    const ocStr = Number.isInteger(rate) ? String(rate) : rate.toFixed(1);
    return `1 ${sym} = ${ocStr} ОЦ`;
  }
  const perOc = Math.round(1 / rate);
  return `${perOc} ${sym} = 1 ОЦ`;
}

/**
 * Оценивает курс и законность приёма валюты на конкретной площадке.
 * Возвращает структуру совместимую с `marketDemandForLot`.
 */
export function currencyRateForMarket(currencyOrKey, market, currencies = BUILTIN_CURRENCIES) {
  const c = typeof currencyOrKey === "string" ? resolveCurrency(currencyOrKey, currencies) : currencyOrKey;
  if (!c) return { mult: 0, blocked: true, status: "forbidden", label: "Неизвестная валюта" };

  if (c.heretical && market && !market.acceptsHeretic) {
    return { mult: 0, blocked: true, status: "forbidden", label: "Ересь — запрещено!" };
  }
  if (c.xenos && market && !market.acceptsXenos) {
    return { mult: 0, blocked: true, status: "forbidden", label: "Ксеноересь — запрещено!" };
  }
  if (c.contraband && market && !market.acceptsContraband) {
    return { mult: 0, blocked: true, status: "forbidden", label: "Контрабанда — не берут" };
  }

  let mult = 1;
  if (c.boundMarketKey) {
    mult = (market?.key === c.boundMarketKey) ? 1.0 : (c.rates?.[market?.key] ?? 0.20);
  } else if (market?.key && c.rates && Object.prototype.hasOwnProperty.call(c.rates, market.key)) {
    mult = Number(c.rates[market.key]);
  } else if (market?.reqPolicy && c.policyRates && Object.prototype.hasOwnProperty.call(c.policyRates, market.reqPolicy)) {
    mult = Number(c.policyRates[market.reqPolicy]);
  }
  mult = _clampRate(mult, 1);

  if (mult <= 0) {
    return { mult: 0, blocked: true, status: "forbidden", label: "Не принимают на этой площадке" };
  }
  if (mult >= 1.10) {
    return { mult, blocked: false, status: "high", label: `Премия (×${mult.toFixed(2)})` };
  }
  if (mult <= 0.85) {
    return { mult, blocked: false, status: "low", label: `Дисконт (×${mult.toFixed(2)})` };
  }
  return { mult, blocked: false, status: "norm", label: `По номиналу (×${mult.toFixed(2)})` };
}

/** Переводит количество единиц валюты в ОЦ (базовые и эффективные на рынке). */
export function currencyUnitsToOc(currencyOrKey, units, market = null, currencies = BUILTIN_CURRENCIES) {
  const c = typeof currencyOrKey === "string" ? resolveCurrency(currencyOrKey, currencies) : currencyOrKey;
  const qty = Math.max(0, Math.round(Number(units) || 0));
  if (!c || qty <= 0) {
    return { baseOc: 0, effectiveOc: 0, rate: currencyRateForMarket(c, market, currencies) };
  }
  const rawBase = qty * (Number(c.ocPerUnit) || 0.1);
  const baseOc = Math.max(1, Math.round(rawBase));
  const rate = market ? currencyRateForMarket(c, market, currencies) : { mult: 1, blocked: false, status: "norm", label: "По номиналу (×1.00)" };
  const effectiveOc = rate.blocked ? 0 : Math.max(1, Math.round(rawBase * rate.mult));
  return { baseOc, effectiveOc, rate };
}

/** Сколько единиц валюты требуется (или выдаётся) на заданную сумму ОЦ на этой площадке. */
export function ocToCurrencyUnits(currencyOrKey, targetOc, market = null, { roundMode = "ceil", currencies = BUILTIN_CURRENCIES } = {}) {
  const c = typeof currencyOrKey === "string" ? resolveCurrency(currencyOrKey, currencies) : currencyOrKey;
  const oc = Math.max(0, Number(targetOc) || 0);
  if (!c || oc <= 0) return 0;
  const rate = market ? currencyRateForMarket(c, market, currencies) : { mult: 1, blocked: false };
  if (rate.blocked || rate.mult <= 0) return 0;
  const ocPerEffectiveUnit = (Number(c.ocPerUnit) || 0.1) * rate.mult;
  if (ocPerEffectiveUnit <= 0) return 0;
  const exact = oc / ocPerEffectiveUnit;
  if (roundMode === "floor") return Math.floor(exact + 1e-9);
  if (roundMode === "round") return Math.max(1, Math.round(exact));
  return Math.max(1, Math.ceil(exact - 1e-9));
}

/** Выбирает самую выгодную/родную валюту для площадки (для быстрой покупки или сдачи). */
export function preferredMarketCurrency(market, currencies = BUILTIN_CURRENCIES, { preferTier = "" } = {}) {
  const list = Array.isArray(currencies) && currencies.length ? currencies : BUILTIN_CURRENCIES;
  const scored = list.map(c => {
    const r = currencyRateForMarket(c, market, list);
    let score = r.blocked ? -100 : r.mult * 100;
    if (!r.blocked && preferTier && c.tier === preferTier) score += 8;
    if (!r.blocked && c.boundMarketKey && market?.key === c.boundMarketKey) score += 20;
    return { c, r, score };
  }).filter(x => !x.r.blocked);
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.c || null;
}

/** Безопасное чтение кошелька/казны актёра (только целые >= 0, вес = 0 кг). */
export function readActorWallet(actor, currencies = BUILTIN_CURRENCIES) {
  const raw = actor?.system?.wallet;
  const out = {};
  for (const c of (Array.isArray(currencies) ? currencies : BUILTIN_CURRENCIES)) {
    const v = Number(raw?.[c.key]);
    out[c.key] = (Number.isFinite(v) && v > 0) ? Math.floor(v) : 0;
  }
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (k in out) continue;
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) out[k] = Math.floor(n);
    }
  }
  return out;
}

/** Расчёт обмена валюты у Менялы площадки (комиссия = половина маржи рынка, 5%..20%). */
export function computeExchangeConversion({ fromCurrency, toCurrency, amount, market, currencies = BUILTIN_CURRENCIES }) {
  const fromC = typeof fromCurrency === "string" ? resolveCurrency(fromCurrency, currencies) : fromCurrency;
  const toC = typeof toCurrency === "string" ? resolveCurrency(toCurrency, currencies) : toCurrency;
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  if (!fromC || !toC || fromC.key === toC.key || qty <= 0) {
    return { allowed: false, outUnits: 0, feePct: 0, effectiveOc: 0, reason: "Выберите две разные валюты и сумму > 0." };
  }
  const fromRate = currencyRateForMarket(fromC, market, currencies);
  const toRate = currencyRateForMarket(toC, market, currencies);
  if (fromRate.blocked) return { allowed: false, outUnits: 0, feePct: 0, effectiveOc: 0, reason: `${fromC.name}: ${fromRate.label}` };
  if (toRate.blocked) return { allowed: false, outUnits: 0, feePct: 0, effectiveOc: 0, reason: `${toC.name}: ${toRate.label}` };

  const spread = Number(market?.spread ?? 0.16);
  const feePct = Math.max(5, Math.min(20, Math.round((spread * 100) / 2)));
  const inOc = qty * (Number(fromC.ocPerUnit) || 0.1) * fromRate.mult;
  const netOc = inOc * (1 - feePct / 100);
  const outUnits = Math.floor((netOc / ((Number(toC.ocPerUnit) || 0.1) * Math.max(0.5, toRate.mult))) + 1e-9);
  return {
    allowed: outUnits > 0,
    outUnits,
    feePct,
    effectiveOc: Math.round(netOc),
    fromRate,
    toRate,
    reason: outUnits > 0 ? "" : "Сумма слишком мала для обмена с учётом комиссии менялы."
  };
}

/**
 * Автоподбор валюты из кошелька переговорщика (и затем казны корабля) для закрытия нехватки ОЦ.
 * Сначала использует валюты с лучшим курсом на площадке; мелочь — для небольших хвостов, Ауритий — для крупных.
 */
export function suggestWalletTopUp({ actorWallet = {}, shipWallet = {}, shortfallOc = 0, market = null, currencies = BUILTIN_CURRENCIES }) {
  let rem = Math.max(0, Math.round(Number(shortfallOc) || 0));
  if (rem <= 0) return { picks: [], totalAddedOc: 0, remainingOc: 0 };

  const list = Array.isArray(currencies) && currencies.length ? currencies : BUILTIN_CURRENCIES;
  const sources = [
    { walletSource: "actor", wallet: actorWallet || {} },
    { walletSource: "ship",  wallet: shipWallet || {} }
  ];

  // Сортируем кандидатов: сначала лучший курс, при равном курсе для малых хвостов (<40 ОЦ) retail, для крупных bullion
  const preferBullion = rem >= 40;
  const candidates = [];
  for (const src of sources) {
    for (const c of list) {
      const avail = Math.max(0, Math.floor(Number(src.wallet[c.key]) || 0));
      if (avail <= 0) continue;
      const rate = currencyRateForMarket(c, market, list);
      if (rate.blocked || rate.mult <= 0) continue;
      const tierBonus = (preferBullion ? (c.tier === "bullion" ? 1 : 0) : (c.tier === "retail" ? 1 : 0));
      const srcBonus = src.walletSource === "actor" ? 0.5 : 0;
      candidates.push({ c, rate, avail, walletSource: src.walletSource, score: rate.mult * 10 + tierBonus + srcBonus });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  const picks = [];
  let totalAddedOc = 0;
  for (const cand of candidates) {
    if (rem <= 0) break;
    const needUnits = ocToCurrencyUnits(cand.c, rem, market, { roundMode: "ceil", currencies: list });
    const takeUnits = Math.min(cand.avail, needUnits);
    if (takeUnits <= 0) continue;
    const addedOc = currencyUnitsToOc(cand.c, takeUnits, market, list).effectiveOc;
    if (addedOc <= 0) continue;
    picks.push({
      currencyKey: cand.c.key,
      currency: cand.c,
      walletSource: cand.walletSource,
      units: takeUnits,
      effectiveOc: addedOc
    });
    totalAddedOc += addedOc;
    rem = Math.max(0, rem - addedOc);
  }

  return { picks, totalAddedOc, remainingOc: rem };
}

/**
 * Мягкий «порог наличности» для крупных/редких покупок (R +3..+5 или корабельные узлы):
 * попытка оплатить >50% такой сделки мелкой розничной монетой (Троны / Скрип) даёт
 * предупреждение и штраф к торгу (−15 / −25), тогда как Марки Аурития (слитки),
 * бартер, услуги и контракты идут без штрафа.
 */
export function evaluateCashCeiling({ offerItems = [], wantItems = [] }) {
  const hasHighTierWant = wantItems.some(w =>
    w.isShipComponent || (Number(w.effRarity ?? w.rarity ?? 0) >= 3)
  );
  if (!hasHighTierWant) {
    return { triggered: false, penaltyMod: 0, retailSharePct: 0, warningText: "" };
  }

  let totalOffer = 0;
  let retailCashOffer = 0;
  for (const o of offerItems) {
    const val = Math.max(0, Number(o.effectiveValue) || 0);
    totalOffer += val;
    if (o.kind === "currency" && o.currencyTier !== "bullion") {
      retailCashOffer += val;
    }
  }
  if (totalOffer <= 0 || retailCashOffer <= 0) {
    return { triggered: false, penaltyMod: 0, retailSharePct: 0, warningText: "" };
  }

  const share = retailCashOffer / totalOffer;
  const retailSharePct = Math.round(share * 100);
  if (share <= 0.50) {
    return { triggered: false, penaltyMod: 0, retailSharePct, warningText: "" };
  }
  const penaltyMod = share >= 0.80 ? -25 : -15;
  return {
    triggered: true,
    penaltyMod,
    retailSharePct,
    warningText: `Крупная/редкая покупка (R +3+ или узел корабля) на ${retailSharePct}% оплачивается мелкой розничной валютой (${penaltyMod} к торгу): используйте слитки Аурития, грузы, трофеи или контракт.`
  };
}

/**
 * Возвращает метаданные для архивной/скрытой валюты (чей ключ ещё хранится
 * на кошельке актёра с ненулевым остатком, даже если ГМ скрыл/удалил её из мира).
 */
export function resolveArchivedCurrencyMeta(key) {
  const k = String(key || "").trim();
  if (!k) return null;
  const builtin = BUILTIN_CURRENCY_BY_KEY[k];
  if (builtin) return { ...builtin, archived: true };
  const preset = OPTIONAL_CURRENCY_PRESETS.find(p => p.presetKey === k);
  if (preset) {
    return {
      key: k,
      name: preset.name,
      short: preset.short,
      symbol: preset.symbol,
      icon: resolveCurrencyIcon(preset),
      ocPerUnit: preset.ocPerUnit || 0.1,
      tier: preset.tier || "retail",
      tone: preset.tone || "steel",
      archived: true
    };
  }
  return {
    key: k,
    name: k.replace(/^cur_/, "").replace(/[_-]+/g, " "),
    short: k.replace(/^cur_/, "").slice(0, 14),
    symbol: "¤",
    icon: `${CURRENCY_ICON_DIR}/station-token.webp`,
    ocPerUnit: 0.1,
    tier: "retail",
    tone: "steel",
    archived: true
  };
}

/**
 * Безопасный HTML-бейдж валюты с фирменной SVG-эмблемой для карточек чата Foundry.
 */
export function formatCurrencyChatHtml(currency, amount, { showName = false, iconOnly = false } = {}) {
  const iconSrc = resolveCurrencyIcon(currency);
  const alt = currency?.short || currency?.symbol || "¤";
  const ico = `<img class="wh-chat-cur-ico" src="${esc(iconSrc)}" alt="${esc(alt)}" width="16" height="16" decoding="async"/>`;
  if (iconOnly) return ico;
  const amtStr = formatCurrencyAmount(currency, amount);
  const namePart = showName && currency?.name ? ` (${esc(currency.name)})` : "";
  return `<span class="wh-chat-cur">${ico}<b>${esc(amtStr)}</b>${namePart}</span>`;
}
