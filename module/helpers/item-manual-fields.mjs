// module/helpers/item-manual-fields.mjs
// Отслеживание полей встроенных предметов актёра, отредактированных игроком или ГМом вручную,
// чтобы авто-синхронизация библиотек (world-sync) никогда не сбрасывала вес, статы и тексты.

export const NS = "warhammer-dbc";
export const MANUAL_FIELDS_FLAG = "manualFields";

/** Статические поля system.<key>, которые синхронизирует world-sync (все остальные — runtime и не трогаются). */
export const TRACKED_STATIC_KEYS = Object.freeze(new Set([
  // Общие
  "weight", "availability", "description", "special", "effect", "benefit", "requirement",
  "reminder", "worn", "category", "source", "book", "slug", "houserule", "fanmade",
  "drukhari", "eldar", "auramite", "stacks", "activatable", "modGroup", "linkedWeapon",
  "qualityEffects", "isRig", "rig", "itemSize", "bonuses", "gearCategory", "toolCategory",
  // Оружие и модификации
  "weaponClass", "weaponType", "range", "reach", "rof_single", "rof_semi", "rof_full",
  "damage", "damageType", "damageSubtype", "penetration", "magazineMax", "reload",
  "attackBonus", "weaponProps", "rangeBands", "balance", "profiles", "profileLabel",
  "grips", "offProfile", "gripProps2h", "corEffects", "shieldAP", "shieldZones", "shieldForm",
  "sacred", "legacyWeapon", "daemonWeapon",
  // Броня и силовые поля
  "armorType", "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
  "maxAgility", "strengthBonus", "woundsBonus", "woundsFormula", "wpBonus", "properties", "propRatings", "apSecond",
  "agPenalty", "unS", "sizeMin", "shieldNature", "shieldType", "ratingMin", "ratingMax",
  "overloadThreshold", "isSpecialRating",
  // Боеприпасы
  "weaponTypes", "ammoCategory", "rarity", "attackMod", "damageMod", "damageDiceMod",
  "damageTypeOverride", "penetrationMod", "rangeMod", "rangeMultiplier", "reliabilityMod",
  "clipMult", "clipMod", "clipSet", "rofSemiMod", "rofFullMod", "rofSemiSet", "rofFullSet",
  "semiMod", "fullMod", "aimMod", "critBonus", "targetEvadeMod", "shieldRatingPenalty",
  "noDamage", "dieSizeOverride", "tearingExtra", "removeProps", "propDeltas", "condMods",
  // Химия
  "afterEffect", "drugCategory", "deliveryMethod", "statMods", "afterEffectStatMods",
  "specialEffects", "afterEffectSpecial", "duration", "hasAfterEffect", "afterEffectDice",
  "afterEffectCharDamage", "poisonVector", "poisonTestChar", "poisonTestMod", "poisonEffect",
  // Таланты, черты, мутации, болезни
  "tier", "aptitudes", "god", "testChar", "testMod", "hasRating", "hasRating2", "roll",
  "diseaseType", "severity", "contagion", "incubation", "symptoms", "vectors", "cure", "poxFamily",
  // Психосилы, техночудеса, навигаторские силы
  "prRequired", "action", "powerType", "extraTypes", "targetMode", "maxTargets",
  "sustainable", "sustainCost", "sustainAction", "discipline", "subtype", "penFormula",
  "opposed", "shootSubtype", "cycle", "charDamageStat", "charDamageFormula", "variants",
  "miracleType", "iron", "ironOptional", "variableX", "xLabel", "xMin", "xMax",
  "cryptekCR", "cryptekTag", "process", "branch", "test", "prereq",
  "cognitionCost", "cognitionCostFormula", "energyCost", "energyCostFormula",
  "sustainHalf", "sustainEnergyCost", "sustainFormula", "sustainConditional",
  "requiresTest", "testSkill", "powerKind", "rating",
  // Корабль, груз, техника
  "kind", "power", "space", "sp", "hulls", "aspects", "essential", "external",
  "lcBonus", "pcBonus", "modChar", "modValue", "shipProps", "hull", "chars",
  "cargoType", "lc", "rarityManual", "baseRarity", "shipSupply", "xenos", "astartes",
  "archeotech", "contraband", "heretical", "perishable", "volatile", "compatible", "ratingLabel"
]));

export const TRACKED_SHIELD_SUBKEYS = Object.freeze(new Set([
  "enabled", "shieldNature", "shieldType", "ratingMin", "ratingMax", "overloadThreshold", "isSpecialRating"
]));
export const TRACKED_WEAPON_SUBKEYS = Object.freeze(new Set([
  "wType", "strength", "damage", "crit", "range", "minRange", "magazine", "strengthFormula", "strengthRollTwice"
]));
export const TRACKED_ADDICTION_SUBKEYS = Object.freeze(new Set([
  "hasAddiction", "minDose", "testChar", "testMod", "frequency", "penalty"
]));

export const MANUAL_FIELD_LABELS = Object.freeze({
  name: "название",
  weight: "вес",
  availability: "доступность",
  damage: "урон",
  penetration: "пробитие",
  range: "дальность",
  magazineMax: "магазин",
  reload: "перезарядка",
  weaponProps: "свойства",
  worn: "ношение",
  description: "описание",
  special: "особое",
  effect: "эффект",
  benefit: "эффект",
  effects: "автоэффекты",
  head: "броня (голова)",
  body: "броня (торс)",
  leftArm: "броня (л. рука)",
  rightArm: "броня (п. рука)",
  leftLeg: "броня (л. нога)",
  rightLeg: "броня (п. нога)",
  "ablative.max": "аблативная броня",
  ratingMin: "рейтинг поля",
  ratingMax: "рейтинг поля",
  lc: "объём LC",
  rarity: "редкость"
});

function getNested(obj, path) {
  if (!obj || typeof obj !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path];
  let cur = obj;
  for (const part of String(path).split(".")) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function flattenEntries(obj, prefix = "", out = []) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flattenEntries(v, path, out);
    } else {
      out.push([path, v]);
    }
  }
  return out;
}

function sameValue(a, b) {
  if (a === b) return true;
  if ((a == null || a === "") && (b == null || b === "")) return true;
  if (typeof a === "number" || typeof b === "number") {
    const na = a === "" || a == null ? NaN : Number(a);
    const nb = b === "" || b == null ? NaN : Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb;
  }
  if (typeof a === "boolean" || typeof b === "boolean") {
    if (typeof a === "boolean" && typeof b === "boolean") return a === b;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
  }
  return false;
}

/** Читает множество вручную изменённых полей предмета (flags.warhammer-dbc.manualFields). */
export function getManualFieldSet(item) {
  const raw = (typeof item?.getFlag === "function")
    ? item.getFlag(NS, MANUAL_FIELDS_FLAG)
    : item?.flags?.[NS]?.[MANUAL_FIELDS_FLAG];
  if (!Array.isArray(raw) || !raw.length) return new Set();
  return new Set(raw.map(x => String(x || "").trim()).filter(Boolean));
}

/** Краткая человекочитаемая сводка защищённых ручных полей для тултипа. */
export function formatManualFieldLabels(fields, max = 5) {
  const arr = [...(fields instanceof Set ? fields : (Array.isArray(fields) ? fields : []))];
  if (!arr.length) return "";
  const names = [];
  const seen = new Set();
  for (const k of arr) {
    const lbl = MANUAL_FIELD_LABELS[k] || k;
    if (!seen.has(lbl)) { seen.add(lbl); names.push(lbl); }
  }
  if (names.length <= max) return names.join(", ");
  return `${names.slice(0, max).join(", ")} +${names.length - max}`;
}

/** Определяет канонический ключ защиты для dot-пути из update-патча (или null, если поле runtime). */
function resolveTrackedFieldKey(dotPath) {
  if (dotPath === "name") return "name";
  if (!dotPath.startsWith("system.")) return null;
  const rest = dotPath.slice(7);
  if (!rest) return null;
  const parts = rest.split(".");
  const top = parts[0];
  if (top === "effects") {
    if (parts[1] === "autoGenerated") return null;
    return "effects";
  }
  if (top === "shield" && parts[1] && TRACKED_SHIELD_SUBKEYS.has(parts[1])) {
    return `shield.${parts[1]}`;
  }
  if (top === "weapon" && parts[1] && TRACKED_WEAPON_SUBKEYS.has(parts[1])) {
    return `weapon.${parts[1]}`;
  }
  if (top === "addiction" && parts[1] && TRACKED_ADDICTION_SUBKEYS.has(parts[1])) {
    return `addiction.${parts[1]}`;
  }
  if (top === "ablative" && parts[1] === "max") {
    return "ablative.max";
  }
  if (TRACKED_STATIC_KEYS.has(top)) return top;
  return null;
}

/**
 * По `changed` из `_preUpdate` вычисляет обновлённый список `flags.warhammer-dbc.manualFields`.
 * Возвращает отсортированный массив строк, если добавилось хотя бы одно новое ручное поле,
 * либо `null`, если менять флаг не требуется.
 */
export function collectManualFieldsFromUpdate(item, changed) {
  if (!item || !changed || typeof changed !== "object") return null;
  // Если сам вызов явно сбрасывает/правит флаг manualFields — не вмешиваемся.
  if (
    getNested(changed, `flags.${NS}.${MANUAL_FIELDS_FLAG}`) !== undefined
    || getNested(changed, `flags.${NS}.-=${MANUAL_FIELDS_FLAG}`) !== undefined
  ) {
    return null;
  }

  const prevSet = getManualFieldSet(item);
  const nextSet = new Set(prevSet);
  const srcRoot = item._source && typeof item._source === "object" ? item._source : item;
  const entries = flattenEntries(changed);

  for (const [dotPath, nextVal] of entries) {
    const fieldKey = resolveTrackedFieldKey(dotPath);
    if (!fieldKey || nextSet.has(fieldKey)) continue;
    const prevVal = getNested(srcRoot, dotPath) ?? getNested(item, dotPath);
    if (!sameValue(prevVal, nextVal)) {
      nextSet.add(fieldKey);
    }
  }

  if (nextSet.size === prevSet.size) return null;
  return [...nextSet].sort();
}
