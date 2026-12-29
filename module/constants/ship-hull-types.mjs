// module/constants/ship-hull-types.mjs
// Лёгкие функции определения категории и типа корпуса корабля
// (выделено из ship-tokens.mjs, чтобы derived/ship.mjs и ship-sheet.mjs не тянули 120 КБ ship-models.mjs на старте).

import { SHIP_HULL_CATEGORIES } from "./ship-hull-categories.mjs";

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
