// module/helpers/hud-icons.mjs
// Тонкий фасад L1-резолвера живописных 40k-иконок для боевого HUD, листов и карточек чата.
// Поддерживает 23 скина (11 базовых фракций/Богов + 12 Легионов Астартес = все 18 Легионов).
// Пользовательский арт (.webp/.png/.jpg вне стоковых SVG и системных моделек) сохраняется без изменений.

import { resolveItemSkin } from "../constants/item-skins.mjs";
import { HUD_ICON_DIR, STOCK_WEAPON_ICON_RE, isSystemArmorIcon, isSystemWeaponIcon } from "./hud-icons/registries.mjs";
import { resolveHudArmorIcon, resolveHudWeaponIcon, resolveUniqueWeaponSlot } from "./hud-icons/weapons-armor.mjs";
import { resolveGearIcon, resolveMutationIcon, resolvePsyIcon, resolveTalentIcon, resolveTechIcon, resolveTraitIcon } from "./hud-icons/powers-traits.mjs";
import { isVehicleWeaponItem, resolveCelestialBodyIcon, resolveShipComponentIcon, resolveVehicleGearIcon, resolveVehicleTraitIcon, resolveVehicleWeaponIcon } from "./hud-icons/vehicles-space.mjs";

export {
  HUD_ICON_DIR, WEAPON_ICON_SLOTS, NATURAL_WEAPON_ICON_SLOTS, ARMOR_ICON_SLOTS,
  UNIQUE_WEAPON_SLOTS, UNIQUE_ARMOR_SLOTS, PSY_ICON_SLOTS, TECH_ICON_SLOTS,
  GEAR_ICON_SLOTS, SHIP_ICON_SLOTS, TALENT_ICON_SLOTS, TRAIT_ICON_SLOTS,
  MUTATION_ICON_SLOTS, WEAPON_MOD_ICON_SLOTS, ARMOR_MOD_ICON_SLOTS, AMMO_ICON_SLOTS,
  DRUG_ICON_SLOTS, DISEASE_ICON_SLOTS, IMPLANT_ICON_SLOTS, VEHICLE_WEAPON_ICON_SLOTS,
  VEHICLE_GEAR_ICON_SLOTS, VEHICLE_TRAIT_ICON_SLOTS, STAR_ICON_SLOTS,
  SKINNED_CORE_SKINS, LEGION_WEAPON_SKINS, EXTRA_FACTION_WEAPON_SKINS, SKINNED_WEAPON_SKINS, LEGION_CORE_ASSET_FALLBACK,
  isStockSystemIcon, isSystemWeaponIcon, isSystemArmorIcon
} from "./hud-icons/registries.mjs";

export {
  resolveUniqueWeaponSlot, resolveWeaponIconSlot, resolveHudWeaponIcon,
  resolveArmorIconSlot, resolveHudArmorIcon
} from "./hud-icons/weapons-armor.mjs";

export {
  resolvePsyIcon, resolveTechIcon, resolveWeaponModIcon, resolveArmorModIcon,
  resolveAmmoIcon, resolveDrugIcon, resolveDiseaseIcon, resolveImplantIcon,
  resolveGearIcon, resolveTalentIcon, resolveTraitIcon, resolveMutationIcon
} from "./hud-icons/powers-traits.mjs";

export {
  isVehicleWeaponItem, resolveVehicleWeaponIcon, resolveVehicleGearIcon,
  resolveVehicleTraitIcon, resolveCelestialBodyIcon, resolveShipWeaponIcon,
  resolveShipComponentIcon
} from "./hud-icons/vehicles-space.mjs";

const _SHEET_ICON_CACHE = new Map();
const _SHEET_ICON_CACHE_MAX = 1600;

function _serializeEffectsKey(fx) {
  if (!fx || typeof fx !== "object") return "";
  if (Array.isArray(fx)) return fx.map(e => String(e?.name || e?.key || e || "")).join(",");
  let out = "";
  for (const [k, v] of Object.entries(fx)) {
    if (v) out += `${k}:${v === true ? 1 : v},`;
  }
  return out;
}

function _buildSheetIconCacheKey(item, skin, folderHint) {
  const s = item?.system || {};
  const type = String(item?.type || "").toLowerCase();
  const raw = String(item?.img || "").trim();
  const name = String(item?.name || "");
  const skinArg = skin === undefined ? "~" : String(skin);
  const customSkin = item?.flags?.["warhammer-dbc"]?.skin ?? "";
  let extra = "";
  if (type === "weapon" || type === "armor" || type === "forcefield") {
    const p = item?.parent || item?.actor;
    const ps = p?.system;
    const pKey = p
      ? `${p.type || ""}|${ps?.alignment || ""}|${ps?.chaosGod || ""}|${ps?.allegiance || ""}|${ps?.legion || ""}|${ps?.race || ""}|${ps?.subrace || ""}|${p.flags?.["warhammer-dbc"]?.skin || ""}`
      : "";
    const dwBound = (s.daemonWeapon?.bound || s.demonWeapon?.enabled) ? 1 : 0;
    const dwGod = s.daemonWeapon?.god || s.demonWeapon?.god || s.demonWeapon?.patron || "";
    extra = `${customSkin}|${pKey}|${s.class || ""}|${s.group || ""}|${s.weaponClass || ""}|${s.weaponType || ""}|${s.range || ""}|${s.shieldAP || 0}|${s.armorType || ""}|${s.vehicleMount?.isMounted ? 1 : 0}|${s.mount || ""}|${s.special || ""}|${dwBound}|${dwGod}|${s.body ?? ""}`;
  } else {
    const apts = Array.isArray(s.aptitudes) ? s.aptitudes.join(",") : "";
    const fxKey = _serializeEffectsKey(s.effects);
    const idKey = type === "celestialbody" ? String(item?.id || "") : "";
    extra = `${s.discipline || ""}|${s.subtype || ""}|${s.miracleType || ""}|${s.modGroup || ""}|${s.ammoCategory || ""}|${s.drugCategory || ""}|${s.diseaseType || ""}|${s.poxFamily ? 1 : 0}|${s.god || ""}|${s.kind || ""}|${s.craftKind || ""}|${s.bodyType || ""}|${s.worldClass || ""}|${s.starClass || ""}|${s.worldEnv || ""}|${s.climate || ""}|${s.atmosphereType || ""}|${s.habitability || ""}|${s.exotic ? 1 : 0}|${idKey}|${s.category || ""}|${s.source || ""}|${s.book || ""}|${s.tier || ""}|${s.gearCategory || ""}|${apts}|${fxKey}|${s.weapon?.wType || ""}|${Array.isArray(s.weaponTypes) ? s.weaponTypes.join(",") : ""}`;
  }
  return `${type}\x01${name}\x01${raw}\x01${skinArg}\x01${folderHint}\x01${extra}`;
}

/**
 * Подбирает живописную 40k-иконку для любого предмета (в листе, компендиуме, библиотеке и сайдбаре),
 * заменяя все стоковые зелёные SVG-схемы на .webp и сохраняя пользовательский арт.
 */
export function resolveSheetItemIcon(item, { skin, folderHint = "" } = {}) {
  if (!item) return `${HUD_ICON_DIR}/mod-skills.webp`;
  const cacheKey = _buildSheetIconCacheKey(item, skin, folderHint);
  const cached = _SHEET_ICON_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const res = _resolveSheetItemIconUncached(item, { skin, folderHint });
  if (_SHEET_ICON_CACHE.size >= _SHEET_ICON_CACHE_MAX) {
    _SHEET_ICON_CACHE.delete(_SHEET_ICON_CACHE.keys().next().value);
  }
  _SHEET_ICON_CACHE.set(cacheKey, res);
  return res;
}

function _resolveSheetItemIconUncached(item, { skin, folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  const type = String(item?.type || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  const s = item?.system || {};

  if (type === "weapon") {
    if (raw && !isSystemWeaponIcon(raw) && !isSystemArmorIcon(raw)) return raw;
    const skinInfo = skin !== undefined ? null : resolveItemSkin(item);
    const manualOverride = skin !== undefined || Boolean(skinInfo?.isCustom);
    if (!manualOverride) {
      if (isVehicleWeaponItem(item, folderHint)) return resolveVehicleWeaponIcon(item, { folderHint });
      const uniqueSlot = resolveUniqueWeaponSlot(item);
      if (uniqueSlot) return `${HUD_ICON_DIR}/unique/${uniqueSlot}.webp`;
    }
    if ((Number(s.shieldAP) || 0) > 0 || /(?:^|[\s(«"'-])щит(?=$|[\s),»"'.:-])|президиум|shield|buckler|praesidium/i.test(name)) {
      return resolveHudArmorIcon(item, { skin, folderHint });
    }
    return resolveHudWeaponIcon(item, { skin, folderHint });
  }
  if (type === "armor" || type === "forcefield") return resolveHudArmorIcon(item, { skin, folderHint });

  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  if (type === "psychicpower" || type === "navigatorpower") return resolvePsyIcon(item, { folderHint });
  if (type === "techpower") return resolveTechIcon(item, { folderHint });
  if (type === "component" || type === "smallcraft" || type === "torpedo") return resolveShipComponentIcon(item, { folderHint });
  if (type === "talent") return resolveTalentIcon(item, { folderHint });
  if (type === "trait" || type === "ability") return resolveTraitIcon(item, { folderHint });
  if (type === "mutation" || type === "mentaldisorder") return resolveMutationIcon(item, { folderHint });
  if (type === "vehiclegear") return resolveVehicleGearIcon(item, { folderHint });
  if (type === "vehicletrait") return resolveVehicleTraitIcon(item, { folderHint });
  if (type === "celestialbody") return resolveCelestialBodyIcon(item, { folderHint });
  if (["gear", "tool", "drug", "disease", "implant", "cybernetic", "mechadendrite", "ammo", "weaponmod", "armormod"].includes(type)) {
    return resolveGearIcon(item, { folderHint });
  }
  return `${HUD_ICON_DIR}/mod-skills.webp`;
}

/**
 * Подбирает живописную 40k-иконку для любой чат-карточки по категории, заголовку и предмету.
 * Сохраняет пользовательский арт, заменяя стоковые неоновые SVG на живописные .webp.
 */
export function resolveChatIcon({ cat = "roll", title = "", rawImg = "", weapon = null, actor = null, skin } = {}) {
  const cleanRaw = String(rawImg || "").trim();
  if (cleanRaw && !isSystemWeaponIcon(cleanRaw)) return cleanRaw;

  const t = String(title || "").toLowerCase();
  if (weapon) return resolveHudWeaponIcon(weapon, { skin });

  const actorSkin = skin !== undefined
    ? skin
    : (actor ? resolveItemSkin({ type: "weapon", parent: actor }).key : "");

  if (/уклонени|dodge|вираж|swerve/i.test(t)) return `${HUD_ICON_DIR}/act-dodge.webp`;
  if (/парировани|parry|блок|отраж/i.test(t)) return `${HUD_ICON_DIR}/act-parry.webp`;
  if (/кулак|безоруж|прикладом|удар\s+в\s+упор|пинок|головой/i.test(t)) {
    return resolveHudWeaponIcon({ name: "кулак", img: "" }, { skin: actorSkin });
  }

  if (cat === "psy") return `${HUD_ICON_DIR}/mod-psy.webp`;
  if (cat === "night") return `${HUD_ICON_DIR}/mod-night.webp`;
  if (cat === "faith") return `${HUD_ICON_DIR}/mod-faith.webp`;
  if (cat === "shield") {
    return actorSkin
      ? resolveHudArmorIcon({ type: "forcefield", name: title, img: "" }, { skin: actorSkin })
      : `${HUD_ICON_DIR}/mod-armor.webp`;
  }
  if (cat === "tech" || cat === "noosphere" || cat === "craft") {
    return /био|рост|химер|медика/i.test(t) ? `${HUD_ICON_DIR}/mod-cond.webp` : `${HUD_ICON_DIR}/mod-tech.webp`;
  }
  if (cat === "apothecarion") return `${HUD_ICON_DIR}/mod-cond.webp`;

  if (cat === "attack" || /атака|выстрел|удар|огонь|залп|очередь/i.test(t)) {
    return resolveHudWeaponIcon({ name: title, img: cleanRaw }, { skin: actorSkin });
  }

  if (/брон|поглощ|окапыван|щит/i.test(t)) return `${HUD_ICON_DIR}/mod-armor.webp`;
  if (/ран|лечен|медика|крит|усталост|мембран|кровотеч|насмешк|здоров/i.test(t)) return `${HUD_ICON_DIR}/mod-cond.webp`;
  if (/вера|молитв|чуд|судьб|бесчест|очищен|отпущен|трон/i.test(t)) return `${HUD_ICON_DIR}/mod-faith.webp`;
  if (/ужас|приговор|ноч|тьм/i.test(t)) return `${HUD_ICON_DIR}/mod-night.webp`;
  if (/когитат|взлом|техн|ремонт|инфо|вокс/i.test(t)) return `${HUD_ICON_DIR}/mod-tech.webp`;

  return `${HUD_ICON_DIR}/mod-skills.webp`;
}
