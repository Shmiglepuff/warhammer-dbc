// module/automation/core/derived/ability-index.mjs
// Кэшируемый индекс способностей, черт, имплантов, брони, оружия и Dark Sight актора.

import {
  actorItems,
  extractTraitRating,
  toSlug
} from "../utils.mjs";
import { isImplantInstalled } from "../actor-access.mjs";
import { hasDarkSightUniversal } from "../rules-math.mjs";
import { isHelmetModSuppressed } from "../../../constants/power-armour-history.mjs";

const POWER_ARMOR_TYPES = new Set(["power", "aspect", "drukhari", "terminator", "exosuit"]);

// ── Фоллбэк-паттерны для предметов без заполненного system.slug ─────────────

export const TALENT_PATTERNS = Object.freeze([
  ["frenzy",             /\bFrenzy\b|^(?:Ярость|Бешенство)(?:\s*\(|$)/i],
  ["battle-rage",        /Battle\s*Rage|Боевой\s*Гнев|Боевая\s*Ярость/i],
  ["sprint",             /^(?!.*(?:Psychic\s*Sprint|Психический\s*Рывок)).*(?:\bSprint\b|(?<![а-яё])Спринт(?![а-яё]))/i],
  ["rapid-reload",       /Rapid\s*Reload|Быстрая\s*Перезарядка/i],
  ["quick-draw",         /Quick\s*Draw|Быстрое\s*Выхватывание/i],
  ["counter-attack",     /Counter[\s-]*Attack|Контратака/i],
  ["two-weapon-wielder", /Two[\s-]*Weapon\s*Wielder|Два\s*Оружия|Бой\s*Двумя\s*Оружиями/i],
  ["two-weapon-master",  /Two[\s-]*Weapon\s*Master|Мастер\s*Двух\s*Оружий|Мастер\s*Парного\s*Оружия/i],
  ["ambidextrous",       /\bAmbidextrous\b|Амбидекстр|Двурук/i],
  ["mental-fortitude",   /^Mental\s*Fortitude\b|Ментальная\s*Стойкость/i]
]);

export const TRAIT_PATTERNS = Object.freeze([
  ["dark-sight",          /Dark[\s-]*Sight|Ночное\s*Зрение|Т[её]мное\s*Зрение/i],
  ["regeneration",        /\bRegeneration\b|Регенерац/i],
  ["flyer",               /\bFlyer\b|Летун/i],
  ["brutal-charge",       /Brutal\s*Charge|Брутальный\s*Натиск/i],
  ["undying",             /\bUndying\b|Неумирающ/i],
  ["stuff-of-nightmares", /Stuff\s*of\s*Nightmares|Существо\s*из\s*Кошмаров/i]
]);

export function normalizeItemSlugs(item, fallbackPatterns = null) {
  const out = [];
  const rawSlug = String(item?.system?.slug || "").trim().toLowerCase();
  if (rawSlug) {
    out.push(rawSlug);
    const colon = rawSlug.lastIndexOf(":");
    if (colon >= 0 && colon < rawSlug.length - 1) {
      out.push(rawSlug.slice(colon + 1));
    }
    return out;
  }

  const derived = toSlug(item?.name);
  if (derived) out.push(derived);

  if (fallbackPatterns) {
    const name = String(item?.name || "");
    for (const [slug, re] of fallbackPatterns) {
      if (re.test(name) && !out.includes(slug)) {
        out.push(slug);
      }
    }
  }
  return out;
}

function addToIndexMap(map, slug, item) {
  if (!slug) return;
  let list = map.get(slug);
  if (!list) {
    list = [];
    map.set(slug, list);
  }
  if (!list.includes(item)) list.push(item);
}

function isArmorModActive(item, equippedArmorById) {
  const sys = item?.system || {};
  if (sys.activatable && !sys.active) return false;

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

  return sys.installed === true || sys.equipped === true;
}

function isGearActive(item) {
  const sys = item?.system || {};
  if (sys.equipped === false) return false;
  if (sys.worn === false) return false;
  if (sys.activatable && !sys.active) return false;
  return true;
}

export function detectMentalFortitude(actor, index = null) {
  if (index) return index.talents.has("mental-fortitude");
  if (actor?._wdaIndex) return actor._wdaIndex.talents.has("mental-fortitude");
  for (const item of actorItems(actor)) {
    if (!item || item.type !== "talent") continue;
    const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
    if (slugs.includes("mental-fortitude")) return true;
  }
  return false;
}

export function detectBattleRage(actor, index = null) {
  if (index) return Boolean(index.hasBattleRage);
  if (actor?._wdaIndex) return Boolean(actor._wdaIndex.hasBattleRage);
  for (const item of actorItems(actor)) {
    if (!item || item.type !== "talent") continue;
    const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
    if (slugs.includes("battle-rage")) return true;
  }
  return false;
}

/**
 * Построить быстрый кэшируемый индекс способностей, черт, имплантов, брони и оружия актора.
 * Сохраняет результат в `actor._wdaIndex` и возвращает его.
 * Индексирует `flyer`, `dark-sight`, `brutal-charge`, `undying`, `stuff-of-nightmares` и `regeneration`
 * также из `ability` и `mutation`, а `hasDarkSight` делегирует в единый `hasDarkSightUniversal`.
 */
export function buildActorAbilityIndex(actor) {
  const talents = new Map();
  const traits = new Map();
  const implants = new Map();
  const armor = [];
  const weaponSlugs = new Set();

  const index = {
    talents,
    traits,
    implants,
    armor,
    weaponSlugs,
    hasDarkSight: false,
    regeneration: 0,
    flyer: 0,
    armorNoRun: false,
    armorNoMove: false,
    brutalCharge: 0,
    hasUndying: false,
    hasStuffOfNightmares: false,
    hasFrenzy: false,
    hasBattleRage: false,
    hasSprint: false,
    hasRapidReload: false,
    hasQuickDraw: false,
    hasCounterAttack: false,
    hasTwoWeaponWielder: false,
    hasTwoWeaponMaster: false,
    hasAmbidextrous: false
  };

  if (!actor || typeof actor !== "object") return index;

  const items = actorItems(actor);
  const equippedArmorById = new Map();

  // Первый проход: собираем надетую броню (нужно для проверки установленных armorMod).
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "armor" && Boolean(item.system?.equipped)) {
      armor.push(item);
      if (item.id) equippedArmorById.set(String(item.id), item);
      if (item._id) equippedArmorById.set(String(item._id), item);
    }
  }

  let itemFlyerMax = 0;

  // Второй проход: индексируем таланты, черты, способности, мутации, импланты, бронемоды, снаряжение и оружие.
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const type = item.type;

    if (type === "talent") {
      const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
      for (const s of slugs) addToIndexMap(talents, s, item);
    } else if (type === "trait" || type === "ability" || type === "mutation") {
      const slugs = normalizeItemSlugs(item, TRAIT_PATTERNS);
      for (const s of slugs) addToIndexMap(traits, s, item);
      const efFly = Number(item.system?.effects?.flyer) || 0;
      if (efFly > itemFlyerMax) itemFlyerMax = efFly;
    } else if (type === "implant" || type === "cybernetic") {
      if (isImplantInstalled(item)) {
        const slugs = normalizeItemSlugs(item);
        for (const s of slugs) addToIndexMap(implants, s, item);
        const impFly = Number(item.system?.effects?.flyer) || 0;
        if (impFly > itemFlyerMax) itemFlyerMax = impFly;
      }
    } else if (type === "armorMod") {
      if (isArmorModActive(item, equippedArmorById)) {
        const me = item.system?.effects || {};
        const mf = Number(me.flyer) || 0;
        if (mf > itemFlyerMax) itemFlyerMax = mf;
        if (me.noRun)  index.armorNoRun = true;
        if (me.noMove) index.armorNoMove = true;
      }
    } else if (type === "gear" || type === "tool") {
      if (isGearActive(item)) {
        const gf = Number(item.system?.effects?.flyer) || 0;
        if (gf > itemFlyerMax) itemFlyerMax = gf;
      }
    } else if (type === "weapon") {
      const slugs = normalizeItemSlugs(item);
      for (const s of slugs) weaponSlugs.add(s);
    }
  }

  // Единый детектор Dark Sight (переиспользуем уже собранные items и equippedArmorById).
  index.hasDarkSight = hasDarkSightUniversal(actor, { items, equippedArmorById });

  // Regeneration: максимум из черт/способностей/мутаций Regeneration (кроме Wraithbone) и Гемункула (Stage 1+).
  let maxRegen = Math.max(0, Number(actor.system?.haemActive?.regen) || 0);
  for (const item of (traits.get("regeneration") || [])) {
    if (/Wraithbone/i.test(String(item?.name || ""))) continue;
    const rating = Math.max(1, extractTraitRating(item, 1));
    if (rating > maxRegen) maxRegen = rating;
  }
  index.regeneration = maxRegen;

  // Flyer (X)
  let maxFlyer = itemFlyerMax;
  for (const item of (traits.get("flyer") || [])) {
    const rating = Math.max(0, extractTraitRating(item, 0));
    if (rating > maxFlyer) maxFlyer = rating;
  }
  index.flyer = maxFlyer;

  // Brutal Charge (X)
  let maxBrutalCharge = 0;
  for (const item of (traits.get("brutal-charge") || [])) {
    const rating = Math.max(0, extractTraitRating(item, 0));
    if (rating > maxBrutalCharge) maxBrutalCharge = rating;
  }
  index.brutalCharge = maxBrutalCharge;

  // Булевые флаги черт и талантов
  index.hasUndying           = traits.has("undying");
  index.hasStuffOfNightmares = traits.has("stuff-of-nightmares");
  index.hasFrenzy            = talents.has("frenzy") || traits.has("frenzy");
  index.hasBattleRage        = talents.has("battle-rage");
  index.hasSprint            = talents.has("sprint");
  index.hasRapidReload       = talents.has("rapid-reload");
  index.hasQuickDraw         = talents.has("quick-draw");
  index.hasCounterAttack     = talents.has("counter-attack");
  index.hasTwoWeaponWielder  = talents.has("two-weapon-wielder");
  index.hasTwoWeaponMaster   = talents.has("two-weapon-master");
  index.hasAmbidextrous      = talents.has("ambidextrous");

  actor._wdaIndex = index;
  return index;
}
