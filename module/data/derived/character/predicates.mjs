// module/data/derived/character/predicates.mjs
import { ANCIENT_MASTERY_RACES } from "../../../constants/races.mjs";
import { hasHomeworld } from "../../../constants/homeworlds.mjs";
import { talentFatigueRules } from "../../../constants/talent-mechanics.mjs";

export const HIT_LOCATIONS = Object.freeze([
  "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"
]);

export const SECOND_KEY = Object.freeze({
  head: "head",
  body: "body",
  leftArm: "arms",
  rightArm: "arms",
  leftLeg: "legs",
  rightLeg: "legs"
});

export const POWER_ARMOR_TYPES = new Set(["power", "aspect", "terminator", "exosuit"]);

const CHAOS_PATRON_RE = Object.freeze({
  nurgle:   /\bnurgle\b|нургл/i,
  khorne:   /\bkhorne\b|кхорн/i,
  tzeentch: /\btzeentch\b|тзинч/i,
  slaanesh: /\bslaanesh\b|слаанеш/i
});
const CHAOS_PATRON_ITEM_RE = /покровительств|метк|mark\s+of|посвящ|dedicated|devoted|patron|чемпион|champion|благослов|blessed\s+by|присяг/i;

/** Феодальный мир («Житие тяжкое»): +1 к S.b для расчёта грузоподъёмности. */
export function feudalCarryBonusForActor(actor) {
  return hasHomeworld(actor, "feudal") ? 1 : 0;
}

/** Добывающий мир («Потом и кровью»): порог Усталости, с которого начинаются штрафы (T.b, мин. 1). */
export function miningFatigueThreshold(actor, tb = null) {
  const tBonus = tb != null
    ? (Number(tb) || 0)
    : (Number(actor?.system?.characteristics?.t?.bonus) || 0);
  return hasHomeworld(actor, "mining") ? Math.max(1, tBonus) : 1;
}

/**
 * Штраф Усталости для броска характеристики/навыка (чистая функция, тестируема в Node).
 * Освобождены: T, Inf, Cor (и не-тесты cog/pf).
 * Добывающий мир («Потом и кровью»): штрафы начинаются лишь при накоплении T.b Усталости (fat < T.b → 0).
 */
export function fatiguePenaltyForActor(actor, charKey, opts = {}) {
  if (!actor?.system) return 0;
  const fatigueExempt = ["t", "inf", "cor", "cog", "pf"];
  const fat = Number(actor.system.fatigue?.value) || 0;
  if (fat < 1) return 0;
  const k = String(charKey ?? "").toLowerCase();
  if (fatigueExempt.includes(k)) return 0;
  // Добывающий мир («Потом и кровью»): штрафы за усталость начинаются лишь при fat >= T.b.
  if (hasHomeworld(actor, "mining")) {
    const tb = Number(actor.system.characteristics?.t?.bonus) || 0;
    if (fat < tb) return 0;
  }
  // Таланты (стр. 67): Tireless — без штрафа на физические тесты;
  // Mental Fortitude — без штрафов, пока Усталость не выше W.b;
  // Liber Noctis (Feast of Fear): при Ужасе сцены 6+ — без штрафов Усталости.
  const rules = talentFatigueRules(actor);
  if (rules.has("tireless") && ["ws", "bs", "s", "ag"].includes(k)) return 0;
  if (rules.has("mentalFortitude") && fat <= (Number(actor.system.characteristics?.wp?.bonus) || 0)) return 0;
  const night = opts.nightFlag ?? globalThis.canvas?.scene?.getFlag?.("warhammer-dbc", "night");
  const actorItems = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  if ((night?.terror || 0) >= 6 + (Number(night?.shift) || 0)
    && actorItems.some(i => i.type === "talent" && /^Feast of Fear\b/i.test(i.name))) return 0;
  return -10;
}

/** Armour Training (стр. 86): специализация таланта (в имени или поле) по основе слова. */
export function armorTrainingFits(t, s, terminator) {
  if (s.drukhari) return /друкх|drukh/.test(t);
  if (terminator && /термин|termin/.test(t)) return true;
  switch (s.armorType) {
    case "power":
    case "terminator":
    case "exosuit":  return /силов|power/.test(t);
    case "carapace": return /панцир|carapace/.test(t);
    case "flak":     return /флак|flak/.test(t);
    case "simple":   return /примит|primitive/.test(t);
    default:         return /экзот|exotic|аспект|aspect|ячеист|mesh/.test(t);
  }
}

export function _getFlag(doc, scope, key) {
  if (typeof doc?.getFlag === "function") return doc.getFlag(scope, key);
  const parts = String(key || "").split(".");
  let cur = doc?.flags?.[scope];
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

export function _findItem(actorItems, items, id, itemsById = null) {
  if (!id) return undefined;
  if (itemsById && itemsById.has(id)) return itemsById.get(id);
  if (typeof actorItems?.get === "function") return actorItems.get(id);
  return items.find(i => i?.id === id || i?._id === id);
}

/** Проверить покровительство бога Хаоса (Nurgle/Khorne/Tzeentch/Slaanesh) по полям актёра и чертам/талантам. */
export function _hasChaosPatron(actor, god) {
  const g = String(god || "").trim().toLowerCase();
  const re = CHAOS_PATRON_RE[g];
  if (!re || !actor) return false;
  const sys = actor.system || {};
  for (const val of [sys.patronGod, sys.patron, sys.chaosGod, sys.allegiance, sys.alignment]) {
    if (val && re.test(String(val))) return true;
  }
  const list = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  for (const it of list) {
    if (!it || (it.type !== "trait" && it.type !== "talent" && it.type !== "mutation")) continue;
    const slug = String(it.system?.slug || "").toLowerCase();
    if (slug === `mark-of-${g}` || slug === `patron-${g}` || slug === `dedicated-${g}`) return true;
    const nm = String(it.name || "");
    if (re.test(nm) && (CHAOS_PATRON_ITEM_RE.test(nm) || it.system?.god === g)) return true;
    if (it.system?.god === g && CHAOS_PATRON_ITEM_RE.test(nm)) return true;
  }
  return false;
}

/** Проверить наличие Природы Дара «Древнее Мастерство» (Азуриане/Иннари/Арлекин/Экзодит или явный трейт/класс). */
export function hasAncientMastery(actor) {
  const sys = actor?.system || {};
  if (ANCIENT_MASTERY_RACES.includes(sys.race)) return true;
  if (sys.psyker?.class === "ancientMastery") return true;
  const list = Array.isArray(actor?.items) ? actor.items : [...(actor?.items?.values?.() ?? actor?.items ?? [])];
  return list.some(i => i?.type === "trait" && /Ancient Mastery|Древнее Мастерство/i.test(String(i.name || "")));
}
