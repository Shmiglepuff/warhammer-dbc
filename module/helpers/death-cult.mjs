// module/helpers/death-cult.mjs
// Чистые хелперы книги «Ассасин и Культ Смерти» (Лёгкий Покров, Танец Смерти,
// Ближний контакт, Доктрины Кредо Культа). Без зависимостей от Foundry globals.

import { qualityEffects } from "../constants/quality.mjs";
import { getArmorModEffects } from "../combat/armor-mods.mjs";

const DANCE_RE = /Dance\s+of\s+Death|Танец\s+Смерти/i;
const DARKNESS_RE = /Darkness\s*[—–-]\s*My\s+Old\s+Friend|Тень\s*[—–-]\s*Мой\s+Давний\s+Друг/i;
const CREED_RE = /Creed\s+of\s+the\s+Cult|Кредо\s+Культа/i;
const ANATOMY_RE = /Anatomy\s+of\s+Death|Анатомия\s+Смерти/i;

function itemsOf(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
}

export function actorHasDeathCultItem(actor, rx, types = null) {
  return itemsOf(actor).some(i => (!types || types.includes(i.type)) && rx.test(String(i.name || "")));
}

/**
 * Лёгкий Покров (книга «Ассасин и Культ Смерти», стр. 2):
 * работает, только пока на Ассасине нет носимой брони с AP > 4, свойством Hard
 * или ограничением Max.A (maxAgility > 0 && maxAgility < 100).
 */
export function hasLightShroud(actor) {
  if (!actor) return false;
  for (const item of itemsOf(actor)) {
    if (item?.type !== "armor" || !item.system?.equipped) continue;
    const s = item.system || {};
    const qArmor = qualityEffects(item)?.auto || {};
    const aFx = getArmorModEffects(actor, item);
    const apQ = Number(qArmor.apAll) || 0;
    const apMult = Number.isFinite(aFx.apMult) && aFx.apMult > 0 ? aFx.apMult : 1;
    const locBon = [
      ["head", aFx.apHead],
      ["body", aFx.apBody],
      ["leftArm", aFx.apArms],
      ["rightArm", aFx.apArms],
      ["leftLeg", aFx.apLegs],
      ["rightLeg", aFx.apLegs]
    ];
    for (const [k, zoneMod] of locBon) {
      const base = Number(s[k]) || 0;
      const eff = base > 0 ? Math.max(0, Math.floor((base + apQ + aFx.apAll + zoneMod) * apMult)) : 0;
      if (eff > 4) return false;
    }
    const rawProps = Array.isArray(s.properties) ? s.properties : [];
    const allProps = [...rawProps, ...(Array.isArray(aFx.addProps) ? aFx.addProps : [])];
    if (allProps.some(p => {
      const key = typeof p === "string" ? p : (p?.key || p?.id || "");
      return /^hard$/i.test(String(key).trim());
    })) return false;
    const baseMaxA = Number(s.maxAgility);
    const hasBaseCap = Number.isFinite(baseMaxA) && baseMaxA > 0 && baseMaxA < 100;
    let effMaxA = hasBaseCap ? (baseMaxA + (Number(aFx.maxAgilityMod) || 0)) : 100;
    if (aFx.maxAgilityCap > 0) effMaxA = Math.min(effMaxA, aFx.maxAgilityCap);
    if (effMaxA > 0 && effMaxA < 100) return false;
  }
  return true;
}

export function hasDanceOfDeath(actor) {
  return actorHasDeathCultItem(actor, DANCE_RE, ["trait", "ability"]);
}

export function hasDarknessFriend(actor) {
  return actorHasDeathCultItem(actor, DARKNESS_RE, ["trait", "ability"]);
}

export function hasAnatomyOfDeath(actor) {
  return actorHasDeathCultItem(actor, ANATOMY_RE, ["trait", "ability"]);
}

/**
 * Определить выбранную Доктрину из трейта «Creed of the Cult / Кредо Культа»:
 * "sanguinary" | "quiet" | "executioner" | "weaver" | "".
 */
export function creedDoctrineOf(actor) {
  const tr = itemsOf(actor).find(i => (i.type === "trait" || i.type === "ability") && CREED_RE.test(String(i.name || "")));
  if (!tr) return "";
  // Если в названии или специализации явно указана доктрина (как у NPC или настроенного игрока) — определяем точно.
  const head = `${tr.name || ""} ${tr.system?.specialization || ""} ${tr.system?.notes || ""}`;
  const pick = (text) => {
    const matches = [];
    if (/Сангвинари|Моритат|Sanguinary|Moritat/i.test(text)) matches.push("sanguinary");
    if (/Упокоител|Упоко[её]нной\s+Плоти|Quiet\s+Flesh/i.test(text)) matches.push("quiet");
    if (/Палач(?:[ауеийо]|ам|ами|ах)?(?![а-яё])|Крылатый\s+Череп|Executioner/i.test(text)) matches.push("executioner");
    if (/Прядильщик|Кровавая\s+Паутина|Астральные\s+Клинки|Weaver/i.test(text)) matches.push("weaver");
    return matches.length === 1 ? matches[0] : "";
  };
  return pick(head) || pick(String(tr.system?.benefit || "")) || "any";
}

/**
 * Ближний контакт (стр. 2): рукопашное, метательное, Пистолеты, Луки/Арбалеты,
 * либо стрельба в рукопашной, на Дистанции в упор или Короткой дистанции.
 */
export function isCloseContactAttack(weapon, { isMelee = false, isThrown = false, pointBlank = false, shortRange = false } = {}) {
  if (isMelee || isThrown || pointBlank || shortRange) return true;
  const cls = String(weapon?.system?.weaponClass || "").toLowerCase();
  if (cls === "melee" || cls === "thrown" || cls === "pistol") return true;
  const meta = `${weapon?.name || ""} ${weapon?.system?.profileLabel || ""} ${weapon?.system?.special || ""}`;
  return /лук|арбалет|\bbow\b|crossbow/i.test(meta);
}

/** Проверка: является ли оружие двуручным клинком/косой/секирой (для Доктрины Палачей). */
export function isTwoHandedExecutionerWeapon(weapon) {
  if (!weapon || weapon.system?.weaponClass !== "melee") return false;
  const grips = String(weapon.system?.grips || "");
  const meta = `${weapon.name || ""} ${weapon.system?.profileLabel || ""} ${weapon.system?.special || ""}`;
  const is2H = /2\s*р|двуруч|two-?hand|2h/i.test(`${grips} ${meta}`);
  if (!is2H) return false;
  return /меч|клинок|сабл|кос[аы]|секир|топор|глеф|sword|blade|greatblade|scythe|axe|glaive|halberd/i.test(meta);
}

/** Проверка: является ли оружие пистолетом без свойств Spray и Blast (для Доктрины Палачей). */
export function isExecutionerPistol(weapon) {
  if (!weapon || weapon.system?.weaponClass !== "pistol") return false;
  const wp = Array.isArray(weapon.system?.weaponProps) ? weapon.system.weaponProps : [];
  return !wp.some(p => {
    const k = typeof p === "string" ? p : p?.key;
    return k === "spray" || k === "blast";
  });
}
