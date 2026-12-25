// module/combat/weapon-fx-wave4.mjs
// Wave 4A: Corrosive (X), Crippling (X), Piercing, Wraithbone Regeneration, Hard overlap (DoomBC).
// Листовой L3-модуль combat/: импортирует только constants/ и helpers/ (без циклов).

import { actorItemsArray, replaceFlag, unsoakableWoundDamagePatch } from "../helpers/utils.mjs";
import { isHelmetOffEffective } from "../constants/power-armour-history.mjs";

const NS = "warhammer-dbc";

export const ARMOR_LOCATIONS = Object.freeze(["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);

export const ARMOR_LOCATION_RU = Object.freeze({
  head: "Голова", body: "Торс", leftArm: "Л. Рука", rightArm: "П. Рука", leftLeg: "Л. Нога", rightLeg: "П. Нога"
});

const LOCATION_ALIAS_TO_KEY = Object.freeze({
  head: "head", body: "body", leftArm: "leftArm", rightArm: "rightArm", leftLeg: "leftLeg", rightLeg: "rightLeg",
  "Голова": "head", "Торс": "body", "П. Рука": "rightArm", "Л. Рука": "leftArm",
  "Правая рука": "rightArm", "Левая рука": "leftArm", "Рука": "rightArm",
  "П. Нога": "rightLeg", "Л. Нога": "leftLeg", "Правая нога": "rightLeg", "Левая нога": "leftLeg", "Нога": "rightLeg",
  "Сочленение / Шея": "head", "Глаз (Голова)": "head", "Лицо (Голова)": "head"
});

const DICE_FORMULA_RE = /^\s*(\d+)\s*d\s*(\d+)(?:\s*([+-])\s*(\d+))?\s*$/i;
const WRAITHBONE_REGEN_TEXT_RE = /Wraithbone\s+Regeneration|Регенерация\s+Психокости/i;

function readFlag(doc, key) {
  if (!doc) return undefined;
  return typeof doc.getFlag === "function" ? doc.getFlag(NS, key) : doc.flags?.[NS]?.[key];
}

async function applyDocPatch(doc, patch) {
  if (!doc || !patch || !Object.keys(patch).length) return;
  if (typeof doc.update === "function") { await doc.update(patch); return; }
  for (const [p, v] of Object.entries(patch)) {
    const parts = p.split(".");
    let cur = doc;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = v;
  }
}

async function writeFlagObject(doc, key, val, { unsetIfEmpty = false } = {}) {
  if (!doc) return;
  const isEmpty = val != null && typeof val === "object" && !Array.isArray(val) && !Object.keys(val).length;
  if (val == null || (unsetIfEmpty && isEmpty)) {
    await replaceFlag(doc, NS, key, {}, { unsetIfEmpty: true });
    if (doc.flags?.[NS] && Object.prototype.hasOwnProperty.call(doc.flags[NS], key)) delete doc.flags[NS][key];
    return;
  }
  await replaceFlag(doc, NS, key, val, { unsetIfEmpty });
}

/** Приводит hitLocation или armorKey к каноническому ключу зоны брони. */
export function resolveArmorLocationKey(hitLocation = "Торс", armorKey = "") {
  const rk = String(armorKey || "").trim();
  if (rk && LOCATION_ALIAS_TO_KEY[rk]) return LOCATION_ALIAS_TO_KEY[rk];
  const rl = String(hitLocation || "").trim();
  if (rl && LOCATION_ALIAS_TO_KEY[rl]) return LOCATION_ALIAS_TO_KEY[rl];
  return "body";
}

async function evalSimpleDice(formula) {
  const trimmed = String(formula || "").trim();
  const m = trimmed.match(DICE_FORMULA_RE);
  if (!m) return 0;
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await new globalThis.Roll(trimmed).evaluate();
      return Math.max(0, Math.trunc(Number(r.total) || 0));
    } catch { /* fallback below */ }
  }
  const n = Math.min(20, Math.max(1, parseInt(m[1], 10)));
  const faces = Math.min(100, Math.max(2, parseInt(m[2], 10)));
  const mod = (m[3] === "-" ? -1 : 1) * (m[4] ? parseInt(m[4], 10) : 0);
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.floor(Math.random() * faces) + 1;
  return Math.max(0, total + mod);
}

function getArmorEffectiveProps(armorItem, actor = null) {
  const out = new Set();
  for (const p of (Array.isArray(armorItem?.system?.properties) ? armorItem.system.properties : [])) {
    if (p) out.add(String(p));
  }
  const armorId = armorItem?.id ?? armorItem?._id;
  if (actor && armorId) {
    for (const it of actorItemsArray(actor)) {
      if (it?.type !== "armorMod" || it.system?.installedOn !== armorId) continue;
      if (it.system?.activatable && !it.system?.active) continue;
      for (const p of (Array.isArray(it.system?.effects?.addProps) ? it.system.effects.addProps : [])) {
        if (p) out.add(String(p));
      }
    }
  }
  return out;
}

// ─── 1. CORROSIVE (X) / РАЗЪЕДАЮЩЕЕ ─────────────────────────────────────────
// DoomBC: цель теряет X AP в поражённой части тела (после расчёта урона);
// избыток при AP 0 наносится как непоглощаемый C Dmg.

/** Карта коррозионной деградации AP брони по всем 6 зонам тела. */
export function getCorrosiveDegradationMap(armorItem) {
  const raw = readFlag(armorItem, "corrosiveDegraded");
  return Object.fromEntries(ARMOR_LOCATIONS.map(loc => [loc, Math.max(0, Math.trunc(Number(raw?.[loc]) || 0))]));
}

/** Величина разъеденного AP (по зоне armorKey или сумма по всем зонам, если ключ не задан). */
export function getCorrosiveDegradation(armorItem, armorKey = null) {
  if (!armorItem) return 0;
  const map = getCorrosiveDegradationMap(armorItem);
  if (armorKey == null || armorKey === "") return ARMOR_LOCATIONS.reduce((s, loc) => s + map[loc], 0);
  return map[resolveArmorLocationKey(armorKey, armorKey)] || 0;
}

/** Эффективный AP предмета брони в указанной зоне с учётом коррозии. */
export function getEffectiveCorrodedAP(armorItem, armorKey) {
  if (!armorItem) return 0;
  const key = resolveArmorLocationKey(armorKey, armorKey);
  return Math.max(0, (Number(armorItem.system?.[key]) || 0) - getCorrosiveDegradation(armorItem, key));
}

/** Ремонт коррозионной деградации брони (полный, по зоне или на величину amount). */
export async function repairCorrosiveDegradation(armorItem, opts = {}) {
  if (!armorItem) return { repaired: false, amount: 0, repairedByLocation: {}, remaining: 0 };
  const norm = typeof opts === "string" ? { armorKey: opts } : (opts || {});
  const targetLoc = norm.armorKey ? resolveArmorLocationKey(norm.armorKey, norm.armorKey) : null;
  const maxStep = (norm.amount !== undefined && norm.amount !== null)
    ? Math.max(0, Math.trunc(Number(norm.amount) || 0))
    : Infinity;

  const cur = getCorrosiveDegradationMap(armorItem);
  const nextClean = {};
  const repairedByLocation = {};
  let totalRepaired = 0, totalRemaining = 0;

  for (const loc of ARMOR_LOCATIONS) {
    const prev = cur[loc] || 0;
    if (prev <= 0) continue;
    const take = (!targetLoc || targetLoc === loc) ? Math.min(prev, maxStep) : 0;
    const left = prev - take;
    if (take > 0) { repairedByLocation[loc] = take; totalRepaired += take; }
    if (left > 0) { nextClean[loc] = left; totalRemaining += left; }
  }
  if (totalRepaired > 0) await writeFlagObject(armorItem, "corrosiveDegraded", nextClean, { unsetIfEmpty: true });
  return { repaired: totalRepaired > 0, amount: totalRepaired, repairedByLocation, remaining: totalRemaining };
}

/** Применяет Corrosive (X) после расчёта урона: деградирует AP брони и возвращает excessDamage (C). */
export async function applyCorrosiveArmorDegradation(actor, opts = {}) {
  const {
    hitLocation = "Торс", armorKey = "", corrosiveRating = 0, corrosiveFormula = "",
    ignoreArmor = false, unsoakable = false, rollValue = null,
    applyExcessWounds = false, helmetlessEnabled
  } = opts || {};

  const locKey = resolveArmorLocationKey(hitLocation, armorKey);
  const locRu = ARMOR_LOCATION_RU[locKey] || String(hitLocation || "Торс");
  const empty = {
    applied: false, armorKey: locKey, hitLocation: locRu, corrosiveAmount: 0,
    degraded: 0, excessDamage: 0, damageType: "chemical", unsoakable: true, affectedArmors: [], note: ""
  };
  if (!actor || ignoreArmor || unsoakable) return empty;

  let amount = 0;
  if (rollValue !== null && rollValue !== undefined && Number.isFinite(Number(rollValue))) {
    amount = Math.max(0, Math.trunc(Number(rollValue)));
  } else if (typeof corrosiveRating === "number" && Number.isFinite(corrosiveRating) && corrosiveRating > 0) {
    amount = Math.trunc(corrosiveRating);
  } else if (typeof corrosiveRating === "string" && /^\s*\d+\s*$/.test(corrosiveRating)) {
    amount = Math.max(0, parseInt(corrosiveRating, 10));
  } else {
    const fStr = String(corrosiveFormula || (typeof corrosiveRating === "string" ? corrosiveRating : "")).trim();
    if (fStr && DICE_FORMULA_RE.test(fStr)) amount = await evalSimpleDice(fStr);
  }
  if (amount <= 0) return empty;

  const equippedCovering = [];
  for (const it of actorItemsArray(actor)) {
    if (!it || it.type !== "armor" || !it.system?.equipped) continue;
    if (locKey === "head" && isHelmetOffEffective(it, { enabled: helmetlessEnabled })) continue;
    const baseAP = Math.max(0, Math.trunc(Number(it.system?.[locKey]) || 0));
    if (baseAP <= 0) continue;
    const prevDegraded = getCorrosiveDegradation(it, locKey);
    equippedCovering.push({ item: it, stacks: Boolean(it.system?.stacks), baseAP, prevDegraded, remainingAP: Math.max(0, baseAP - prevDegraded) });
  }

  const byRemDesc = (a, b) => (b.remainingAP - a.remainingAP) || (b.baseAP - a.baseAP);
  const nonStack = equippedCovering.filter(e => !e.stacks && e.remainingAP > 0).sort(byRemDesc);
  const stackLayers = equippedCovering.filter(e => e.stacks && e.remainingAP > 0).sort(byRemDesc);
  const targets = [...(nonStack.length ? [nonStack[0]] : []), ...stackLayers];

  let left = amount, totalDegraded = 0;
  const affectedArmors = [];

  const applyTargetDegrade = async (doc, name, baseAP, prevDeg, remAP) => {
    const take = Math.min(remAP, left);
    if (take <= 0) return;
    const curMap = getCorrosiveDegradationMap(doc);
    const nextDeg = prevDeg + take;
    const nextClean = {};
    for (const k of ARMOR_LOCATIONS) {
      const v = k === locKey ? nextDeg : (curMap[k] || 0);
      if (v > 0) nextClean[k] = v;
    }
    await writeFlagObject(doc, "corrosiveDegraded", nextClean, { unsetIfEmpty: true });
    affectedArmors.push({
      id: doc.id ?? doc._id ?? "", name, armorKey: locKey,
      baseAP, prevDegraded: prevDeg, nextDegraded: nextDeg, degraded: take, remainingAP: Math.max(0, baseAP - nextDeg)
    });
    totalDegraded += take;
    left -= take;
  };

  for (const e of targets) {
    if (left <= 0) break;
    await applyTargetDegrade(e.item, e.item.name || "Броня", e.baseAP, e.prevDegraded, e.remainingAP);
  }
  if (equippedCovering.length === 0 && left > 0) {
    const manualBase = Math.max(0, Math.trunc(Number(actor.system?.armor?.[locKey]) || 0));
    if (manualBase > 0) {
      const prevM = getCorrosiveDegradation(actor, locKey);
      await applyTargetDegrade(actor, "Броня (ручная)", manualBase, prevM, Math.max(0, manualBase - prevM));
    }
  }

  const excessDamage = Math.max(0, left);
  if (applyExcessWounds && excessDamage > 0 && actor.system?.wounds) {
    await applyDocPatch(actor, unsoakableWoundDamagePatch(actor.system, excessDamage).updates);
  }

  const parts = [];
  if (totalDegraded > 0) {
    const detail = affectedArmors.map(a => `${a.name}: ${a.baseAP - a.prevDegraded} → ${a.remainingAP} AP`).join(", ");
    parts.push(`броня −${totalDegraded} AP (${detail})`);
  }
  if (excessDamage > 0) {
    parts.push(totalDegraded > 0 ? `избыток → ${excessDamage} непоглощаемого C-урона` : `0 AP брони → ${excessDamage} непоглощаемого C-урона`);
  }

  return {
    applied: true, armorKey: locKey, hitLocation: locRu, corrosiveAmount: amount,
    degraded: totalDegraded, excessDamage, damageType: "chemical", unsoakable: true,
    affectedArmors, note: `Разъедающее (${amount}) [${locRu}]: ${parts.join("; ")}`
  };
}

// ─── 2. CRIPPLING (X) / КАЛЕЧАЩЕЕ ───────────────────────────────────────────
// DoomBC: при непоглощённом уроне трата обоих ОД (2+ ОД / Полное действие) на
// физические действия наносит X непоглощаемого урона того же типа.

/** Текущий рейтинг Калечения (X) на акторе (0, если не активно). Синхронизирован с conditions.cripplingRating и flags. */
export function getCripplingRating(actor) {
  if (!actor?.system?.conditions?.crippling) return 0;
  const rawFlag = readFlag(actor, "cripplingRating");
  const rawCond = actor?.system?.conditions?.cripplingRating;
  const hasFlag = rawFlag !== undefined && rawFlag !== null && rawFlag !== "";
  const hasCond = rawCond !== undefined && rawCond !== null && rawCond !== "";
  const flagVal = hasFlag ? Math.max(0, Math.trunc(Number(rawFlag) || 0)) : null;
  const condVal = hasCond ? Math.max(0, Math.trunc(Number(rawCond) || 0)) : null;
  if (condVal !== null && condVal > 0) return Math.max(flagVal ?? 0, condVal);
  if (flagVal !== null) return flagVal;
  return 1;
}

/** Полное состояние Калечения (X) на акторе с синхронизацией conditions и flags. */
export function getCripplingState(actor) {
  const active = Boolean(actor?.system?.conditions?.crippling);
  const rating = getCripplingRating(actor);
  const damageType = active ? String(readFlag(actor, "cripplingDamageType") || "rending") : "";
  const location = active ? String(readFlag(actor, "cripplingLocation") || "Торс") : "";
  return { active, rating, damageType, location };
}

/** Накладывает Crippling (X) при netDamage > 0 (сохраняет max рейтинг до лечения в conditions и flags). */
export async function applyCripplingStatus(actor, { cripplingRating = 0, netDamage = 0, damageType = "", hitLocation = "" } = {}) {
  const rating = Math.max(0, Math.trunc(Number(cripplingRating) || 0));
  if (!actor || rating <= 0 || !(Number(netDamage) > 0)) {
    return { applied: false, rating: 0, prevRating: 0, increased: false, damageType: "", note: "" };
  }
  const prevRating = Math.max(
    0,
    Math.trunc(Number(readFlag(actor, "cripplingRating")) || 0),
    Math.trunc(Number(actor.system?.conditions?.cripplingRating) || 0)
  );
  const nextRating = Math.max(prevRating, rating);
  const nextDmgType = (rating >= prevRating && damageType)
    ? String(damageType)
    : (String(readFlag(actor, "cripplingDamageType") || "") || String(damageType || "rending"));

  const patch = {
    "system.conditions.crippling": true,
    "system.conditions.cripplingRating": nextRating,
    [`flags.${NS}.cripplingRating`]: nextRating,
    [`flags.${NS}.cripplingDamageType`]: nextDmgType
  };
  if (hitLocation && rating >= prevRating) patch[`flags.${NS}.cripplingLocation`] = String(hitLocation);
  await applyDocPatch(actor, patch);

  return {
    applied: true, rating: nextRating, prevRating, increased: nextRating > prevRating, damageType: nextDmgType,
    note: `Калечащее (${nextRating}): цель Искалечена — при трате 2+ ОД на физ. действия в Ход получает ${nextRating} непоглощаемого урона (до лечения / Первой помощи)`
  };
}

/** Тик Crippling (X) при трате >= 2 ОД (или Полном действии) на физические действия. */
export function tickCripplingOnAction(actor, { apSpent = 0, fullAction = false, physical = true } = {}) {
  const off = { triggered: false, damage: 0, damageType: "", location: "", unsoakable: true, note: "" };
  if (!actor?.system?.conditions?.crippling || physical === false) return off;
  const ap = Math.max(0, Number(apSpent) || 0);
  if (!fullAction && ap < 2) return off;
  const rating = getCripplingRating(actor);
  if (rating <= 0) return off;
  const damageType = String(readFlag(actor, "cripplingDamageType") || "rending");
  const location = String(readFlag(actor, "cripplingLocation") || "Торс");
  return {
    triggered: true, damage: rating, damageType, location, unsoakable: true,
    note: `Калечение (${rating}): ${fullAction ? "Полное действие" : `потрачено ${ap} ОД`} — цель получает ${rating} непоглощаемого урона`
  };
}

/** Снимает состояние Crippling (X) и сбрасывает рейтинг в conditions и flags (при лечении / Первой помощи). */
export async function clearCripplingStatus(actor) {
  if (!actor) return { cleared: false, prevRating: 0 };
  const prevRating = Math.max(
    0,
    Math.trunc(Number(readFlag(actor, "cripplingRating")) || 0),
    Math.trunc(Number(actor.system?.conditions?.cripplingRating) || 0)
  );
  if (!actor.system?.conditions?.crippling && prevRating === 0) return { cleared: false, prevRating: 0 };
  await applyDocPatch(actor, {
    "system.conditions.crippling": false,
    "system.conditions.cripplingRating": 0,
    [`flags.${NS}.cripplingRating`]: 0,
    [`flags.${NS}.cripplingDamageType`]: "",
    [`flags.${NS}.cripplingLocation`]: ""
  });
  return { cleared: true, prevRating };
}

// ─── 3. PIERCING / ПРОНИКАЮЩЕЕ ──────────────────────────────────────────────
// DoomBC (constants/weapon-properties.mjs): снаряд застревает в ране. При
// непоглощённом уроне −10 на действия этой частью (все действия при голове),
// −1 SPD при торсе/ноге; извлечение — Полудействие, +1 R Dmg в эту часть.

function weaponPropsHasPiercing(weaponProps) {
  if (!weaponProps) return false;
  if (typeof weaponProps === "boolean") return weaponProps;
  if (typeof weaponProps === "number") return weaponProps > 0;
  if (Array.isArray(weaponProps)) return weaponProps.some(p => (typeof p === "string" ? p : p?.key) === "piercing");
  if (weaponProps instanceof Set) return weaponProps.has("piercing");
  return typeof weaponProps === "object" && Boolean(weaponProps.piercing || (Number(weaponProps.piercingRating) || 0) > 0);
}

/** Чистый расчёт эффекта Piercing (Проникающее) по точным правилам DoomBC (Pen/AP не меняет). */
export function resolvePiercingEffect(weaponProps, opts = {}) {
  const {
    hit = true, deg = 0, penetration = 0, armorAP = 0, cover = 0, tb = 0,
    rawDamage = undefined, netDamage = undefined, hitLocation = "Торс", armorKey = ""
  } = opts || {};

  const locKey = resolveArmorLocationKey(hitLocation, armorKey);
  const locRu = ARMOR_LOCATION_RU[locKey] || String(hitLocation || "Торс");
  const active = weaponPropsHasPiercing(weaponProps);
  const base = {
    active, triggered: false, deg: Math.max(0, Number(deg) || 0), armorKey: locKey, hitLocation: locRu,
    actionPenalty: 0, affectsAllActions: false, spdPenalty: 0, penetrationDelta: 0, armorAPDelta: 0, extraction: null, note: ""
  };
  if (!active || hit === false) return base;

  let triggered = Boolean(hit);
  if (netDamage !== undefined && netDamage !== null) {
    triggered = Number(netDamage) > 0;
  } else if (rawDamage !== undefined && rawDamage !== null) {
    const effAP = Math.max(0, (Number(armorAP) || 0) + (Number(cover) || 0) - Math.max(0, Number(penetration) || 0));
    triggered = Math.max(0, (Number(rawDamage) || 0) - effAP - Math.max(0, Number(tb) || 0)) > 0;
  }
  if (!triggered) return base;

  const affectsAllActions = locKey === "head";
  const spdPenalty = (locKey === "body" || locKey === "leftLeg" || locKey === "rightLeg") ? -1 : 0;
  const extraction = { action: "half", apCost: 1, damage: 1, damageType: "rending", armorKey: locKey, hitLocation: locRu };
  const scopeText = affectsAllActions ? "−10 на все действия" : `−10 на действия с этой частью тела (${locRu})`;
  return {
    ...base, triggered: true, actionPenalty: -10, affectsAllActions, spdPenalty, extraction,
    note: `Проникающее [${locRu}]: снаряд застрял в ране — ${scopeText}${spdPenalty ? `, ${spdPenalty} к SPD` : ""}; извлечение — Полудействие (+1 R урона в эту часть)`
  };
}

/** Фиксирует застрявший снаряд Piercing на акторе при непоглощённом уроне. */
export async function applyPiercingStatus(actor, { hitLocation = "Торс", armorKey = "", netDamage = 0, weaponName = "" } = {}) {
  const res = resolvePiercingEffect(true, { hit: true, netDamage, hitLocation, armorKey });
  if (!actor || !res.triggered) return { applied: false, ...res, impaled: [] };
  const prev = Array.isArray(readFlag(actor, "piercingImpaled")) ? readFlag(actor, "piercingImpaled").filter(e => e?.armorKey) : [];
  const entry = { armorKey: res.armorKey, hitLocation: res.hitLocation, weaponName: weaponName || "" };
  const next = prev.some(e => e.armorKey === res.armorKey)
    ? prev.map(e => (e.armorKey === res.armorKey ? { ...e, ...entry, weaponName: entry.weaponName || e.weaponName || "" } : e))
    : [...prev, entry];
  await applyDocPatch(actor, { "system.conditions.piercing": true, [`flags.${NS}.piercingImpaled`]: next });
  return { applied: true, ...res, impaled: next };
}

/** Сводка активных штрафов от застрявших снарядов Piercing на акторе. */
export function getPiercingPenalties(actor) {
  const raw = readFlag(actor, "piercingImpaled");
  const locations = [...new Set((Array.isArray(raw) ? raw : []).map(e => e?.armorKey).filter(k => ARMOR_LOCATIONS.includes(k)))];
  const locationPenalties = Object.fromEntries(locations.map(l => [l, -10]));
  const allActionsPenalty = locations.includes("head") ? -10 : 0;
  const spdPenalty = locations.some(l => l === "body" || l === "leftLeg" || l === "rightLeg") ? -1 : 0;
  return {
    active: locations.length > 0 || Boolean(actor?.system?.conditions?.piercing),
    locations, allActionsPenalty, locationPenalties, spdPenalty, count: locations.length
  };
}

/** Извлечение застрявшего снаряда Piercing (Полудействие, +1 R урона в поражённую зону). */
export async function extractPiercingProjectile(actor, { armorKey = "" } = {}) {
  const none = { extracted: false, removed: [], remaining: [], extractionDamage: 0, damageType: "rending", apCost: 1, note: "" };
  if (!actor) return none;
  const list = Array.isArray(readFlag(actor, "piercingImpaled")) ? readFlag(actor, "piercingImpaled").filter(e => e?.armorKey) : [];
  if (!list.length) {
    if (!actor.system?.conditions?.piercing) return none;
    await applyDocPatch(actor, { "system.conditions.piercing": false, [`flags.${NS}.piercingImpaled`]: [] });
    return { ...none, extracted: true, extractionDamage: 1, note: "Проникающее: снаряд извлечён (+1 R урона)" };
  }
  let removed, remaining;
  if (armorKey === "all") { removed = [...list]; remaining = []; }
  else if (armorKey) {
    const key = resolveArmorLocationKey(armorKey, armorKey);
    removed = list.filter(e => e.armorKey === key);
    remaining = list.filter(e => e.armorKey !== key);
  } else { removed = [list[0]]; remaining = list.slice(1); }
  if (!removed.length) return { ...none, remaining: list };

  await applyDocPatch(actor, { "system.conditions.piercing": remaining.length > 0, [`flags.${NS}.piercingImpaled`]: remaining });
  const locText = removed.map(r => ARMOR_LOCATION_RU[r.armorKey] || r.hitLocation || r.armorKey).join(", ");
  return {
    extracted: true, removed, remaining, extractionDamage: removed.length, damageType: "rending", apCost: 1,
    note: `Проникающее: извлечён снаряд [${locText}] (Полудействие, +${removed.length} R урона)`
  };
}

// ─── 4. WRAITHBONE REGENERATION / РЕГЕНЕРАЦИЯ ПСИХОКОСТИ ────────────────────
// DoomBC (constants/items.mjs): в руках псайкера броня самовосстанавливается;
// не теряет Sealed/Void при пробитии. Рядом с Певцом Кости (Следующий+)
// восстанавливает AP раз в 3 раунда.

export function armorHasWraithboneRegen(armorItem, actor = null) {
  if (!armorItem || armorItem.type !== "armor") return false;
  return getArmorEffectiveProps(armorItem, actor).has("wraithboneRegen")
    || WRAITHBONE_REGEN_TEXT_RE.test(String(armorItem.system?.special || ""));
}

export function wraithboneRetainsSeal(actorOrArmor) {
  if (!actorOrArmor) return false;
  if (actorOrArmor.type === "armor") return armorHasWraithboneRegen(actorOrArmor);
  if (actorOrArmor.system?.absorption?.wraithboneRegen) return true;
  return actorItemsArray(actorOrArmor).some(it => it?.type === "armor" && it.system?.equipped && armorHasWraithboneRegen(it, actorOrArmor));
}

export function isBonesingerNextPlus(actor) {
  const raw = actor?.system?.paths;
  const rows = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.values(raw) : []);
  return rows.some(r => r?.key === "bonesinger" && ["next", "master", "lost"].includes(String(r.grade || "")));
}

/** Тик Регенерации Психокости (начало/конец хода). */
export async function tickWraithboneRegeneration(actor, opts = {}) {
  const { round = null, bonesingerNearby = false, amount = 1, force = false } = opts || {};
  const empty = { repaired: false, repairedAp: 0, repairedAblative: 0, items: [], lines: [] };
  if (!actor) return empty;

  const wbArmors = actorItemsArray(actor).filter(it => it?.type === "armor" && it.system?.equipped && armorHasWraithboneRegen(it, actor));
  if (!wbArmors.length) return empty;

  const isPsyker = Boolean(
    actor.system?.isPsyker || (Number(actor.system?.psyker?.rating) || 0) > 0 || (Number(actor.system?.psyker?.currentRating) || 0) > 0
  );
  const nearBonesinger = Boolean(bonesingerNearby || isBonesingerNextPlus(actor) || readFlag(actor, "bonesingerNearby"));
  if (!force && !isPsyker && !nearBonesinger) {
    return { ...empty, isPsyker: false, bonesingerNearby: false, reason: "requires-psyker-or-bonesinger" };
  }

  const damaged = wbArmors.filter(arm => {
    const ablMax = Math.max(0, Number(arm.system?.ablative?.max) || 0);
    const ablVal = Math.max(0, Number(arm.system?.ablative?.value) || 0);
    return getCorrosiveDegradation(arm) > 0 || (ablMax > 0 && ablVal < ablMax);
  });
  if (!damaged.length) return { ...empty, isPsyker, bonesingerNearby: nearBonesinger };

  if (!force && !isPsyker && nearBonesinger) {
    const rNum = Number(round);
    if (round !== null && round !== undefined && Number.isFinite(rNum) && rNum > 0) {
      const mod = Math.trunc(rNum) % 3;
      if (mod !== 0) return { ...empty, isPsyker, bonesingerNearby: true, waitingRounds: 3 - mod };
    } else {
      const nextTick = Math.max(0, Math.trunc(Number(readFlag(actor, "wraithboneRegenTick")) || 0)) + 1;
      if (nextTick < 3) {
        await applyDocPatch(actor, { [`flags.${NS}.wraithboneRegenTick`]: nextTick });
        return { ...empty, isPsyker, bonesingerNearby: true, waitingRounds: 3 - nextTick };
      }
      await applyDocPatch(actor, { [`flags.${NS}.wraithboneRegenTick`]: 0 });
    }
  }

  const step = Math.max(1, Math.trunc(Number(amount) || 1));
  let totalAp = 0, totalAbl = 0;
  const items = [], lines = [];
  const sourceNote = isPsyker ? "псайкер" : (nearBonesinger ? "Певец Кости, 1/3 раунда" : "психокость");

  for (const arm of damaged) {
    const rep = await repairCorrosiveDegradation(arm, { amount: step });
    totalAp += rep.amount;
    const ablVal = Math.max(0, Number(arm.system?.ablative?.value) || 0);
    const ablMax = Math.max(0, Number(arm.system?.ablative?.max) || 0);
    let ablAdded = 0, ablAfter = ablVal;
    if (ablMax > 0 && ablVal < ablMax) {
      ablAdded = Math.min(step, ablMax - ablVal);
      ablAfter = ablVal + ablAdded;
      await applyDocPatch(arm, { "system.ablative.value": ablAfter });
      totalAbl += ablAdded;
    }
    if (rep.amount > 0 || ablAdded > 0) {
      const segs = [];
      if (rep.amount > 0) {
        segs.push(`AP (${Object.entries(rep.repairedByLocation).map(([k, v]) => `${ARMOR_LOCATION_RU[k] || k} +${v} AP`).join(", ")})`);
      }
      if (ablAdded > 0) segs.push(`Аблатив ${ablVal} → ${ablAfter}/${ablMax}`);
      items.push({
        id: arm.id ?? arm._id ?? "", name: arm.name || "Броня",
        repairedLocations: rep.repairedByLocation, repairedAp: rep.amount,
        ablativeBefore: ablVal, ablativeAfter: ablAfter, ablativeMax: ablMax
      });
      lines.push(`Регенерация Психокости (${arm.name || "Броня"}, ${sourceNote}): восстановлено ${segs.join("; ")}.`);
    }
  }
  return { repaired: totalAp > 0 || totalAbl > 0, repairedAp: totalAp, repairedAblative: totalAbl, items, lines, isPsyker, bonesingerNearby: nearBonesinger };
}

// ─── 5. HARD / ЖЁСТКАЯ — ПРОВЕРКА НАЛОЖЕНИЯ БРОНИ ───────────────────────────
// DoomBC (constants/items.mjs): нельзя носить 2 жёстких на одной части.

/** Обнаруживает наложение 2+ надетых доспехов со свойством Hard на одной зоне тела. */
export function checkHardArmorOverlap(actor, { helmetlessEnabled } = {}) {
  const empty = { hasOverlap: false, locations: [], locationLabels: [], details: {}, warning: "" };
  if (!actor) return empty;

  const byLoc = Object.fromEntries(ARMOR_LOCATIONS.map(k => [k, []]));
  for (const it of actorItemsArray(actor)) {
    if (!it || it.type !== "armor" || !it.system?.equipped) continue;
    if (!getArmorEffectiveProps(it, actor).has("hard")) continue;
    const helmOff = isHelmetOffEffective(it, { enabled: helmetlessEnabled });
    for (const loc of ARMOR_LOCATIONS) {
      if (loc === "head" && helmOff) continue;
      const ap = Number(it.system?.[loc]) || 0;
      if (ap > 0) byLoc[loc].push({ id: it.id ?? it._id ?? "", name: it.name || "Броня", ap });
    }
  }

  const locations = ARMOR_LOCATIONS.filter(loc => byLoc[loc].length >= 2);
  if (!locations.length) return empty;
  const locationLabels = locations.map(loc => ARMOR_LOCATION_RU[loc] || loc);
  const details = Object.fromEntries(locations.map(loc => [loc, byLoc[loc]]));
  const summary = locations.map(loc => `${ARMOR_LOCATION_RU[loc] || loc} (${byLoc[loc].map(a => a.name).join(", ")})`).join("; ");
  return {
    hasOverlap: true, locations, locationLabels, details,
    warning: `Наложение Жёсткой брони (Hard): нельзя носить 2 жёстких доспеха на одной части тела — ${summary}.`
  };
}
