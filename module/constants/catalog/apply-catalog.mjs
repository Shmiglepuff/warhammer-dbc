// module/constants/catalog/apply-catalog.mjs
// Чистый (без глобалов Foundry) оверлей патчей и новых предметов из каталога.
// Идемпотентен и не затирает существующие ключи автоматизации Foundry VTT.

import { ITEM_PATCHES } from "./item-patches.mjs";
import { NEW_ITEMS } from "./new-items.mjs";
import { VEHICLE_PATCHES } from "./vehicle-patches.mjs";

const PROTECTED_SYSTEM_KEYS = new Set([
  "weaponProps", "offProfile", "rig", "bonuses", "effects",
  "shipProps", "vehicleMount", "linkedWeapon", "profiles",
  "apSecond", "ablative", "shieldAP", "shieldForm", "shieldZones", "slug"
]);

function normText(s) {
  return String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normFolder(folder) {
  if (Array.isArray(folder)) {
    return folder.map(normText).filter(Boolean).join("/");
  }
  return normText(folder);
}

function lookupPatch(packMap, item, isRawShield) {
  if (!packMap || !item) return null;
  if (isRawShield) {
    return packMap[item.name] || packMap[normText(item.name)] || null;
  }
  const type = item.type || "";
  const name = item.name || "";
  const folderKey = normFolder(item.folder);
  if (folderKey) {
    const exact = packMap[`${type}|${name}|${folderKey}`];
    if (exact) return exact;
  }
  return packMap[`${type}|${name}`] || packMap[name] || null;
}

function isEmptyAutomationValue(val) {
  if (val === null || val === undefined || val === "") return true;
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === "object") return Object.keys(val).length === 0;
  return false;
}

function clonePatchValue(v) {
  if (Array.isArray(v)) return v.map(clonePatchValue);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, sub] of Object.entries(v)) out[k] = clonePatchValue(sub);
    return out;
  }
  return v;
}

function normalizeArmorModAddProps(system) {
  const addProps = system?.effects?.addProps;
  if (!Array.isArray(addProps)) return;
  const propRatings = { ...(system.effects?.propRatings || {}) };
  const normalized = [];
  for (const p of addProps) {
    const key = typeof p === "string" ? p : p?.key || "";
    if (!key) continue;
    if (!normalized.includes(key)) normalized.push(key);
    if (p && typeof p === "object" && p.rating !== undefined && p.rating !== null && p.rating !== "") {
      propRatings[key] = p.rating;
    }
  }
  system.effects = { ...system.effects, addProps: normalized, propRatings };
}

function applyRawShieldPatch(item, patch) {
  if (!patch) return item;
  const next = { ...item };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "system") continue;
    next[k] = clonePatchValue(v);
  }
  if (patch.system?.book && !next.book) next.book = patch.system.book;
  return next;
}

function stripHtmlPlain(text) {
  if (typeof text !== "string" || !/<[a-z][\s\S]*>/i.test(text)) return text;
  return text
    .replace(/<\/p>\s*<p>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:p|b|strong|i|em|ul|ol|li|div|span)[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function applyItemPatch(item, patch) {
  const next = { ...item };
  if (item.system && typeof item.system === "object") {
    next.system = { ...item.system };
  } else {
    next.system = {};
  }

  // Не позволяем устаревшему оверлею «Жабьей Книги» (1-й редакции) откатывать позиции,
  // перенесённые и обновлённые в «Книге Трона Revised» (system.book === "throne").
  if (patch && !(next.system.book === "throne" && patch.system?.book === "toad")) {
    if (patch.name && patch.name !== next.name) next.name = patch.name;
    const pSys = patch.system || {};
    for (const [k, v] of Object.entries(pSys)) {
      if (PROTECTED_SYSTEM_KEYS.has(k)) {
        const cur = next.system[k];
        if (!isEmptyAutomationValue(cur)) continue;
      }
      if (k === "damageType" && next.system[k] === "explosive" && v === "blast") {
        next.system[k] = "blast";
        continue;
      }
      next.system[k] = clonePatchValue(v);
    }
  }

  if (next.type === "armorMod") {
    normalizeArmorModAddProps(next.system);
  }
  if (next.type === "weapon" && !Array.isArray(next.system.rangeBands)) {
    next.system.rangeBands = [];
  }
  if (next.type === "implant" && typeof next.system.effect === "string") {
    next.system.effect = stripHtmlPlain(next.system.effect);
  }
  return next;
}

function dedupKey(item, isRawShield) {
  if (isRawShield) return normText(item?.name);
  return `${item?.type || ""}|${normText(item?.name)}|${normFolder(item?.folder)}`;
}

function typeNameKey(item, isRawShield) {
  if (isRawShield) return normText(item?.name);
  return `${item?.type || ""}|${normText(item?.name)}`;
}

/**
 * Применить патчи и новые предметы каталога к массиву библиотеки предметов.
 * @param {Array} items — базовый массив библиотеки
 * @param {object} [opts]
 * @param {string} [opts.pack] — имя компендиума/библиотеки
 * @param {Array}  [opts.extra] — новые предметы (по умолчанию из NEW_ITEMS[pack])
 * @param {boolean} [opts.isRawShield=false] — сырые записи щитов без system{}
 * @returns {Array}
 */
export function applyCatalogOverlay(items, { pack, extra, isRawShield = false } = {}) {
  if (!Array.isArray(items)) return items;
  if (typeof globalThis !== "undefined" && globalThis.__DBC_RAW_CONSTANTS__) return items;

  const packMap = pack ? (ITEM_PATCHES[pack] || {}) : {};
  const extraList = extra === undefined ? (pack ? (NEW_ITEMS[pack] || []) : []) : (extra || []);

  const result = items.map(item => {
    const patch = lookupPatch(packMap, item, isRawShield);
    return isRawShield ? applyRawShieldPatch(item, patch) : applyItemPatch(item, patch);
  });

  if (!extraList.length) return result;

  const seenExact = new Set(result.map(it => dedupKey(it, isRawShield)));
  const seenTypeName = new Set(result.map(it => typeNameKey(it, isRawShield)));

  for (const rawExtra of extraList) {
    if (!rawExtra) continue;
    const dk = dedupKey(rawExtra, isRawShield);
    const tnk = typeNameKey(rawExtra, isRawShield);
    if (seenExact.has(dk) || seenTypeName.has(tnk)) continue;
    seenExact.add(dk);
    seenTypeName.add(tnk);
    result.push(clonePatchValue(rawExtra));
  }

  return result;
}

/**
 * Применить сверенные характеристики техники Аэльдари/Друкхари к VEHICLE_LIBRARY.
 * @param {Array} vehicles
 * @param {object} [opts]
 * @param {object} [opts.patches]
 * @returns {Array}
 */
export function applyVehicleCatalogOverlay(vehicles, { patches = VEHICLE_PATCHES } = {}) {
  if (!Array.isArray(vehicles)) return vehicles;
  if (typeof globalThis !== "undefined" && globalThis.__DBC_RAW_CONSTANTS__) return vehicles;
  if (!patches || typeof patches !== "object") return vehicles;

  return vehicles.map(v => {
    const p = patches[v?.name];
    if (!p) return v;
    const next = {
      ...v,
      system: {
        ...(v.system || {}),
        ...(p.system || {}),
        chassis: { ...(v.system?.chassis || {}), ...(p.system?.chassis || {}) },
        armour: { ...(v.system?.armour || {}), ...(p.system?.armour || {}) },
        structure: { ...(v.system?.structure || {}), ...(p.system?.structure || {}) }
      }
    };
    if (p._rarity !== undefined) next._rarity = p._rarity;
    return next;
  });
}
