// module/helpers/vision.mjs
// Чистый L1-детектор универсального Dark Sight (Тёмного / Ночного Зрения) без зависимостей от automation/.

import { isHelmetOffEffective, isHelmetModSuppressed } from "../constants/power-armour-history.mjs";
import { actorItemsArray, isItemWorn } from "./utils.mjs";

const NS = "warhammer-dbc";
const LEGACY_NS = "warhammer-dbc-automation";

const POWER_ARMOR_TYPES = new Set(["power", "aspect", "drukhari", "terminator", "exosuit"]);

const DARK_SIGHT_ITEM_SLUGS = new Set([
  "dark-sight",
  "occulobe",
  "auto-senses",
  "photovisor",
  "photo-visor",
  "preysense",
  "preysense-visor",
  "night-lenses",
  "tsagualsa-helm",
  "phaeton-targeter",
  "diagnostor-helm"
]);

const DARK_SIGHT_ITEM_PATTERN =
  /Dark[\s-]*Sight|Ночное\s*Зрение|Т[её]мное\s*Зрение|Occulobe|Оккулоб|Auto[\s-]*Senses|Авто[\s-]*чувств|Photo[\s-]*Visor|Фото[\s-]*визор|Preysense|Пре[ий]?сенс|Охотнич[ьи][ейя]?\s*Визор|Охотничье\s*Зрение|Ночные\s*Линзы|Night\s*Lenses|Шлем\s*Тсагуальсы|Целеуказател[ья]\s*Фаэтон|Шлем\s*Диагностор|Tsagualsa|Phaeton\s*Targeter|Diagnostor\s*Helm/i;

const DARK_SIGHT_PASSIVE_TYPES = new Set(["trait", "talent", "ability", "mutation"]);
const DARK_SIGHT_EQUIPMENT_TYPES = new Set(["implant", "cybernetic", "armorMod", "armor", "gear", "tool"]);

function _toSlug(name) {
  let en = String(name ?? "").split(" / ")[0].trim();
  en = en.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  return en.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function _readFlag(doc, scope, key) {
  if (!doc) return undefined;
  if (scope !== LEGACY_NS && typeof doc.getFlag === "function") {
    try { return doc.getFlag(scope, key); } catch { /* fallback to raw flags */ }
  }
  return doc.flags?.[scope]?.[key];
}

function _isImplantInstalled(item) {
  if (!item) return false;
  const primary = _readFlag(item, NS, "installed");
  if (primary !== undefined) return Boolean(primary);
  const legacy = _readFlag(item, LEGACY_NS, "installed");
  if (legacy !== undefined) return Boolean(legacy);
  return typeof item?.system?.installed === "boolean" && item.system.installed === true;
}

function _hasAstartesOcculobe(system) {
  if (!system) return false;
  const isAstartes =
    String(system.race || "").toLowerCase() === "astartes" ||
    Boolean(system.physio?.astartes) ||
    Boolean(String(system.geneSeed?.legion || "").trim());
  if (!isAstartes) return false;

  const normList = (arr) => Array.isArray(arr) ? arr.map(s => String(s).toLowerCase()) : [];
  const disabled = new Set([
    ...normList(system.geneSeed?.lost),
    ...normList(system.physio?.lost),
    ...normList(system.physio?.off)
  ]);
  return !disabled.has("occulobe") && !disabled.has("оккулоб");
}

function _itemMatchesDarkSight(item) {
  const rawSlug = String(item?.system?.slug || "").trim().toLowerCase();
  if (rawSlug) {
    const suffix = rawSlug.includes(":") ? rawSlug.slice(rawSlug.lastIndexOf(":") + 1) : rawSlug;
    if (DARK_SIGHT_ITEM_SLUGS.has(rawSlug) || DARK_SIGHT_ITEM_SLUGS.has(suffix)) return true;
  }
  const derivedSlug = _toSlug(item?.name);
  if (derivedSlug && DARK_SIGHT_ITEM_SLUGS.has(derivedSlug)) return true;
  return DARK_SIGHT_ITEM_PATTERN.test(String(item?.name || ""));
}

function _isDarkSightEquipmentActive(item, equippedArmorById) {
  const sys = item?.system || {};
  if (sys.activatable && !sys.active) return false;

  if (item.type === "armor") {
    if (isHelmetOffEffective(item)) return false;
    return sys.equipped === true || sys.worn === true;
  }
  if (item.type === "implant" || item.type === "cybernetic") {
    return _isImplantInstalled(item);
  }
  if (item.type === "armorMod") {
    const installedOn = String(sys.installedOn || "").trim();
    if (installedOn) {
      const hostArmor = equippedArmorById.get(installedOn);
      if (!hostArmor) return false;
      const hostType = hostArmor.system?.armorType;
      if (sys.category === "powerSystem" && hostType && !POWER_ARMOR_TYPES.has(hostType)) {
        return false;
      }
      if (isHelmetModSuppressed(hostArmor, item)) return false;
      return true;
    }
    return sys.installed === true || sys.equipped === true || sys.active === true;
  }
  if (item.type === "gear" || item.type === "tool") {
    if (sys.equipped === false || !isItemWorn(item)) return false;
    return sys.equipped === true
      || sys.worn === true
      || (typeof sys.worn === "string" && sys.worn.trim() !== "")
      || sys.installed === true
      || sys.active === true;
  }
  return false;
}

/**
 * Единый универсальный детектор Dark Sight (Тёмного / Ночного Зрения):
 *  - Оккулоб Астартес (`race === "astartes"` / `physio.astartes` / `geneSeed.legion`, если не утрачен/отключён);
 *  - Все типы пассивных способностей (`trait`, `talent`, `ability`, `mutation`);
 *  - Активные/надетые/установленные `implant`, `cybernetic`, `armorMod`, `armor`, `gear`, `tool`
 *    (вкл. Photo-Visor, Preysense, Auto-Senses, Ночные Линзы, Шлем Тсагуальсы, Целеуказатель Фаэтон, Шлем Диагностор);
 *  - Строковое поле `system.traits`.
 */
export function hasDarkSightUniversal(actor, opts = null) {
  if (!actor || typeof actor !== "object") return false;
  if (_hasAstartesOcculobe(actor.system)) return true;

  const items = opts?.items ?? actorItemsArray(actor);
  let equippedArmorById = opts?.equippedArmorById ?? null;
  if (!equippedArmorById) {
    equippedArmorById = new Map();
    for (const item of items) {
      if (item?.type === "armor" && (item.system?.equipped === true || item.system?.worn === true)) {
        if (item.id) equippedArmorById.set(String(item.id), item);
        if (item._id) equippedArmorById.set(String(item._id), item);
      }
    }
  }

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const t = item.type;
    if (DARK_SIGHT_PASSIVE_TYPES.has(t)) {
      if (_itemMatchesDarkSight(item)) return true;
      continue;
    }
    if (DARK_SIGHT_EQUIPMENT_TYPES.has(t)) {
      if (!_itemMatchesDarkSight(item)) continue;
      if (_isDarkSightEquipmentActive(item, equippedArmorById)) return true;
    }
  }

  if (typeof actor.system?.traits === "string" && /Dark[\s-]*Sight|Ночное\s*Зрение|Т[её]мное\s*Зрение/i.test(actor.system.traits)) {
    return true;
  }
  return false;
}
