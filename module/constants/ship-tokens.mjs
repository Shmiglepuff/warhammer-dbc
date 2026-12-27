// module/constants/ship-tokens.mjs
// Иконки/размеры/цвета токенов кораблей: условные обозначения по классу корпуса
// (натовский стиль эшелонов) + цвет по «отношению» (тинт токена).

import { SHIP_HULL_CATEGORIES } from "./ship-hull-categories.mjs";
import { SHIP_MODELS, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK } from "./ship-models.mjs";

const ICON_BASE = "systems/warhammer-dbc/assets/ship-icons/";

// Отношение → цвет (когитаторная палитра) и метка.
export const SHIP_RELATIONS = {
  player:  { label: "Корабль игроков",   color: "#ffd23f" }, // жёлтый
  ally:    { label: "Союзный корабль",   color: "#3fb6ff" }, // ярко-голубой
  enemy:   { label: "Вражеский корабль", color: "#ff4d4d" }, // красный
  neutral: { label: "Нейтральный корабль", color: "#4dffa6" } // зелёный
};

// Отношение → расположение токена Foundry.
export const RELATION_DISPOSITION = {
  player:  1,   // FRIENDLY
  ally:    1,   // FRIENDLY
  enemy:  -1,   // HOSTILE
  neutral: 0    // NEUTRAL
};

// Категория корпуса → иконка и базовый размер токена [ширина, высота].
const CATEGORY_ICON = {
  "Транспорты":        "transport.svg",
  "Рейдеры":           "raider.svg",
  "Фрегаты":           "frigate.svg",
  "Лёгкие крейсеры":   "light-cruiser.svg",
  "Крейсеры":          "cruiser.svg",
  "Линейные крейсеры": "battlecruiser.svg",
  "Гранд-крейсеры":    "grand-cruiser.svg",
  "Линкоры":           "battleship.svg"
};
const CATEGORY_BASE_SIZE = {
  "Транспорты":        [1, 1],
  "Рейдеры":           [1, 1],
  "Фрегаты":           [1, 1],
  "Лёгкие крейсеры":   [2, 1],
  "Крейсеры":          [2, 1],
  "Линейные крейсеры": [2, 1],
  "Гранд-крейсеры":    [3, 2],
  "Линкоры":           [4, 2]
};
// Исключения размера по классу корпуса (в рамках категории).
const CATEGORY_SIZE_EXCEPTIONS = {
  "Транспорты": {
    "Джон Бахмейер": [2, 1], "Мул": [2, 1], "Купец": [2, 1], "Титан": [3, 2],
    "Колосс": [4, 2], "Открытие": [2, 1], "Цверг": [2, 1], "Голиаф": [2, 1],
    "Вселенная": [4, 2]
  },
  "Линейные крейсеры": { "Одиссея": [3, 2], "Одиссей": [3, 2] },
  "Линкоры": { "Глориана": [5, 3], "Легат": [3, 2], "Бездна": [6, 3] }
};

// Режим моделей: квадратная «подставка» (сторона в клетках) — корабль вращается внутри неё,
// картинка масштабируется «покрытием» и выходит за подставку по длине корпуса.
const MODEL_BASE_SQUARE = {
  "Транспорты": 1, "Рейдеры": 1, "Фрегаты": 1, "Лёгкие крейсеры": 1,
  "Крейсеры": 2, "Линейные крейсеры": 2, "Гранд-крейсеры": 3, "Линкоры": 3
};
const MODEL_SQUARE_EXCEPTIONS = {
  "Транспорты": { "Титан": 2, "Колосс": 3, "Вселенная": 3, "Джон Бахмейер": 2, "Мул": 2, "Купец": 2 },
  "Линейные крейсеры": { "Одиссея": 3, "Одиссей": 3 },
  "Линкоры": { "Глориана": 4, "Бездна": 4, "Легат": 3 }
};
export function shipModelSquare(hullName, category) {
  return MODEL_SQUARE_EXCEPTIONS[category]?.[hullName] || MODEL_BASE_SQUARE[category] || 1;
}

// shipType актора → категория корпуса (для снятия неоднозначности по имени).
export const SHIPTYPE_CATEGORY = {
  transport:     "Транспорты",
  raider:        "Рейдеры",
  frigate:       "Фрегаты",
  lightCruiser:  "Лёгкие крейсеры",
  cruiser:       "Крейсеры",
  battlecruiser: "Линейные крейсеры",
  grandCruiser:  "Гранд-крейсеры",
  battleship:    "Линкоры"
};

export const CATEGORY_SHIPTYPE = Object.fromEntries(
  Object.entries(SHIPTYPE_CATEGORY).map(([st, cat]) => [cat, st])
);

// Имя корпуса → множество категорий (предвычислено в ship-hull-categories.mjs).
const HULL_CATEGORY = new Map(
  Object.entries(SHIP_HULL_CATEGORIES).map(([name, cats]) => [name, new Set(cats)])
);

/** Определить категорию корпуса по имени (+ hullItem.system.hull.shipType / shipType для снятия неоднозначности). */
export function shipHullCategory(hullName, shipType, hullItem = null) {
  const hullSt = String(hullItem?.system?.hull?.shipType || "").trim();
  if (hullSt && SHIPTYPE_CATEGORY[hullSt]) return SHIPTYPE_CATEGORY[hullSt];
  const cats = HULL_CATEGORY.get(hullName);
  const byType = SHIPTYPE_CATEGORY[shipType] || null;
  if (cats && cats.size) {
    if (cats.size === 1) return [...cats][0];
    if (byType && cats.has(byType)) return byType;
    return [...cats][0];
  }
  return byType;   // корпуса нет в библиотеке — берём по типу актора
}

/** Определить канонический shipType корпуса по узлу (Item или plain data) с фоллбэком на тип актора. */
export function resolveHullShipType(hullItemOrData, fallbackShipType = "") {
  const direct = String(hullItemOrData?.system?.hull?.shipType || "").trim();
  if (direct && SHIPTYPE_CATEGORY[direct]) return direct;
  const folder = hullItemOrData?.folder;
  if (Array.isArray(folder)) {
    for (const seg of folder) {
      if (CATEGORY_SHIPTYPE[seg]) return CATEGORY_SHIPTYPE[seg];
    }
  } else if (typeof folder === "string" && CATEGORY_SHIPTYPE[folder]) {
    return CATEGORY_SHIPTYPE[folder];
  } else if (folder?.name && CATEGORY_SHIPTYPE[folder.name]) {
    return CATEGORY_SHIPTYPE[folder.name];
  }
  const name = String(hullItemOrData?.name || "").trim();
  if (name) {
    const cat = shipHullCategory(name, fallbackShipType, hullItemOrData);
    if (cat && CATEGORY_SHIPTYPE[cat]) return CATEGORY_SHIPTYPE[cat];
  }
  return String(fallbackShipType || "").trim();
}

/** Размер токена [ширина, высота] по имени корпуса и его категории. */
export function shipTokenSize(hullName, category) {
  const ex = CATEGORY_SIZE_EXCEPTIONS[category]?.[hullName];
  if (ex) return ex;
  return CATEGORY_BASE_SIZE[category] || [1, 1];
}

// Узлы VIII легиона (module/nightlords/void-hunt.mjs) — признак корабля Повелителей Ночи.
const NL_NODES = ["Корпус «Безлунная Ночь»", "Вокс-Хор Мучеников", "Клешни «Хватка Гарпии»", "Клетки Распятых",
  "Отсеки Похитителей", "Ловчие Ауспексы", "Келья Провидца", "Мёртвые Огни"];

/**
 * Окраска корабля для модели: "nightlords" — корабль Повелителей Ночи (капитан из VIII легиона
 * по крови или культуре, узел VIII, Ужас пустоты, либо так названо происхождение/класс), иначе "".
 */
export function shipLivery(actor) {
  const s = actor?.system || {};
  if (/повелител\S*\s+ноч|night\s*lord|нострам|viii\s*легион/i.test(`${actor?.name || ""} ${s.origin || ""} ${s.shipClass || ""}`)) return "nightlords";
  if (actor?.items?.some(i => i.type === "component" && NL_NODES.includes(i.name))) return "nightlords";
  if (actor?.getFlag?.("warhammer-dbc", "nlVoid")) return "nightlords";
  const cap = (s.officers || []).find(o => o?.uuid && /капитан|captain/i.test(o.title || ""));
  if (cap) {
    try {
      const d = fromUuidSync(cap.uuid); const a = d?.actor ?? d; const gs = a?.system?.geneSeed || {};
      if ((gs.cultureLegion || gs.legion) === "VIII") return "nightlords";
    } catch (e) { /* офицер удалён */ }
  }
  return "";
}

/** Модель корабля (вид сверху): ручной выбор system.shipModel → корпус → фракция×категория. */
export function shipModelFor(actor, category = null) {
  const own = actor?.system?.shipModel;
  if (own && own !== "auto" && SHIP_MODELS[own]) return { key: own, ...SHIP_MODELS[own] };
  if (own === "none") return null;
  const hull = actor?.items?.find(i => i.type === "component" && !i.system?.stored && i.system?.kind === "hull");
  const name = hull?.name || "";
  let key = HULL_MODEL[name];
  if (!key) {
    const cat = category || shipHullCategory(name, actor?.system?.shipType || "", hull);
    const fac = CHAOS_HULLS.has(name) || /хаос|chaos|ересь|предат/i.test(String(actor?.system?.origin || "")) ? "chaos" : "imperial";
    key = MODEL_FALLBACK[fac]?.[cat];
  }
  // Окраска легиона: та же модель Armada II в палитре Повелителей Ночи (bfg_nl_*), если есть.
  if (key?.startsWith("bfg_") && shipLivery(actor) === "nightlords") {
    const nl = "bfg_nl_" + key.slice(4);
    if (SHIP_MODELS[nl]) key = nl;
  }
  return key && SHIP_MODELS[key] ? { key, ...SHIP_MODELS[key] } : null;
}
/** Вид токенов кораблей: «model» — рендер модели, «symbol» — тактический значок. */
export const shipArtMode = () => { try { return game.settings.get("warhammer-dbc", "shipTokenArt") || "model"; } catch { return "model"; } };

/**
 * Полная «идентичность» токена корабля из актора:
 *   { icon, tint, disposition, width, height } либо null (нет корпуса и типа).
 */
export function computeShipIdentity(actor) {
  const hull = actor.items.find(i => i.type === "component" && !i.system?.stored && i.system?.kind === "hull");
  const shipType = actor.system?.shipType || "";
  const hullName = hull?.name || "";
  const category = shipHullCategory(hullName, shipType, hull);
  if (!category) return null;

  const rel = actor.system?.shipRelation || "neutral";
  const [w, h] = shipTokenSize(hullName, category);
  const model = shipArtMode() === "model" ? shipModelFor(actor, category) : null;
  if (model) {
    // Корабль носом вверх (поворот 0° — «смотрит вверх»), подставка квадратная, картинка — «покрытием».
    const n = shipModelSquare(hullName, category);
    return { icon: model.src, tint: "#ffffff", fit: "cover", disposition: RELATION_DISPOSITION[rel] ?? 0,
      width: n, height: n, category, model: model.key };
  }
  return {
    icon: ICON_BASE + (CATEGORY_ICON[category] || "cruiser.svg"),
    tint: SHIP_RELATIONS[rel]?.color || SHIP_RELATIONS.neutral.color,
    fit: "cover",
    disposition: RELATION_DISPOSITION[rel] ?? 0,
    width: w, height: h,
    category
  };
}
