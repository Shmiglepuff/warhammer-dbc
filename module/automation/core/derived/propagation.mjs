// module/automation/core/derived/propagation.mjs
// Пропагация дельт характеристик в навыки, поглощение, усталость, вторичные пулы,
// инициативу и движение (включая Acrobatic Mastery Арлекина, Феодальный и Добывающий миры).

import { actorItems, getFlag, toSlug } from "../utils.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { _calcMaxCarry } from "../../../helpers/utils.mjs";
import { feudalCarryBonusForActor, miningFatigueThreshold } from "../../../data/derived/character/predicates.mjs";
import { HIT_LOCATIONS, ABSORPTION_SUB_MAPS } from "./snapshot.mjs";
import { detectMentalFortitude } from "./ability-index.mjs";

/** Соответствие навыков DoomBC их базовой характеристике (module/constants/skills.mjs). */
export const SKILL_CHAR_MAP = Object.freeze({
  acrobatics:    "ag",
  athletics:     "s",
  awareness:     "per",
  charm:         "fel",
  command:       "fel",
  commerce:      "int",
  deceive:       "fel",
  dodge:         "ag",
  inquiry:       "fel",
  interrogate:   "wp",
  intimidate:    "wp",
  logic:         "int",
  medicae:       "int",
  parry:         "ws",
  psyniscience:  "per",
  scrutiny:      "per",
  security:      "int",
  sleightOfHand: "ag",
  stealth:       "ag",
  survival:      "per",
  techUse:       "int"
});

/** Соответствие групповых навыков DoomBC их базовой характеристике по умолчанию. */
export const GROUP_SKILL_CHAR_MAP = Object.freeze({
  commonLore:     "int",
  forbiddenLore:  "int",
  scholasticLore: "int",
  linguistics:    "int",
  navigation:     "int",
  operate:        "ag",
  trade:          "int"
});

const round2 = (n) => Math.round(n * 100) / 100;

export function getCharState(char) {
  const oldTotal = Number(char?.total);
  const safeTotal = Number.isFinite(oldTotal) ? oldTotal : 0;
  const rawBonus = char?.bonus;
  const hasExplicitBonus = rawBonus !== undefined && rawBonus !== null && Number.isFinite(Number(rawBonus));
  const safeBonus = hasExplicitBonus ? Number(rawBonus) : Math.floor(safeTotal / 10);
  const unnaturalDelta = safeBonus - Math.floor(safeTotal / 10);
  return { total: safeTotal, bonus: safeBonus, unnaturalDelta };
}

/** Проверить наличие Acrobatic Mastery Арлекина (×2/×4/×8/×14 или ×28 со Спринтом). */
export function hasAcrobaticMastery(actor, system = actor?.system) {
  if (system?.movement?.acrobaticMastery) return true;
  const race = String(system?.race || "").toLowerCase();
  if (race === "harlequin" || (race === "ynnari" && String(system?.ynnariPast || "").toLowerCase() === "harlequin")) {
    return true;
  }
  return actorItems(actor).some(i =>
    (i?.type === "trait" || i?.type === "ability")
    && /Acrobatic\s*Mastery|Акробатическое\s*Мастерство/i.test(String(i.name || ""))
  );
}

/** Проверить наличие таланта Sprint (исключая Psychic Sprint). */
export function hasSprintTalent(actor, index = null) {
  if (index && typeof index.hasSprint === "boolean") return index.hasSprint;
  return actorItems(actor).some(i =>
    i?.type === "talent"
    && (/^Sprint\b|(?<![а-яё])Спринт(?![а-яё])/i.test(String(i.name || "")) || toSlug(i.name) === "sprint")
    && !/Psychic\s*Sprint|Психический\s*Рывок/i.test(String(i.name || ""))
  );
}

/**
 * Прочитать базовый SPD из system.movement, защищаясь от двойного применения
 * встроенного Actor.applyActiveEffects() по ключу `system.movement.spd` до prepareDerivedData(),
 * и корректно учитывая множитель halfMove = spd × 2 у Арлекина (Acrobatic Mastery).
 */
export function resolveBaseSpeed(actor, mv, system = actor?.system) {
  if (!mv || typeof mv !== "object") return 0;
  const acrobatic = hasAcrobaticMastery(actor, system);
  const halfMult = acrobatic ? 2 : 1;

  const halfMove = Number(mv.halfMove);
  if (mv.halfMove !== undefined && mv.halfMove !== null && Number.isFinite(halfMove) && halfMove > 0) {
    return round2(halfMove / halfMult);
  }
  const hasBuiltInSpdOverride = Boolean(
    actor?.overrides && Object.prototype.hasOwnProperty.call(actor.overrides, "system.movement.spd")
  );
  if (!hasBuiltInSpdOverride) {
    const rawSpd = Number(mv.spd);
    if (mv.spd !== undefined && mv.spd !== null && Number.isFinite(rawSpd) && rawSpd > 0) {
      return rawSpd;
    }
  }
  return Number.isFinite(halfMove) && halfMove >= 0 ? round2(halfMove / halfMult) : 0;
}

/**
 * Записать итоговые дистанции движения по заданному `spd`,
 * сохраняя множители Арлекина (×2/×4/×8/×14 или ×28 со Спринтом) или базовые (×1/×2/×3/×6).
 */
export function applyMovementFromSpeed(actor, system, spd, { chargeBlocked = false, runBlocked = false, index = null } = {}) {
  if (!system?.movement || typeof system.movement !== "object") return;
  const mv = system.movement;
  if (system.armorNoMove) {
    mv.spd = 0;
    mv.halfMove = 0;
    mv.move = 0;
    mv.charge = 0;
    mv.run = 0;
    if ("sprint" in mv) delete mv.sprint;
    return;
  }

  const acrobatic = hasAcrobaticMastery(actor, system);
  const hasSprint = acrobatic ? hasSprintTalent(actor, index) : false;

  mv.spd = spd;
  if (acrobatic) {
    mv.halfMove = round2(spd * 2);
    mv.move     = round2(spd * 4);
    mv.charge   = chargeBlocked ? 0 : round2(spd * 8);
    mv.run      = runBlocked ? 0 : round2(spd * (hasSprint ? 28 : 14));
    if (hasSprint && mv.run > 0) {
      mv.sprint = round2(spd * 28);
    } else if ("sprint" in mv) {
      delete mv.sprint;
    }
  } else {
    mv.halfMove = spd;
    mv.move     = round2(spd * 2);
    mv.charge   = chargeBlocked ? 0 : round2(spd * 3);
    mv.run      = runBlocked ? 0 : round2(spd * 6);
  }
}

export function applyToughnessBonusDeltaToAbsorption(system, deltaTb) {
  if (!deltaTb || !system?.absorption || typeof system.absorption !== "object") return;
  const abs = system.absorption;
  abs.toughnessBonus = Math.max(0, (Number(abs.toughnessBonus) || 0) + deltaTb);
  for (const loc of HIT_LOCATIONS) {
    if (abs[loc] !== undefined && abs[loc] !== null) {
      abs[loc] = Math.max(0, (Number(abs[loc]) || 0) + deltaTb);
    }
    if (abs.tbByZone && typeof abs.tbByZone === "object" && abs.tbByZone[loc] !== undefined && abs.tbByZone[loc] !== null) {
      abs.tbByZone[loc] = Math.max(0, (Number(abs.tbByZone[loc]) || 0) + deltaTb);
    }
  }
}

export function applyArmorDeltaToSubMaps(abs, targetLoc, armorDelta) {
  if (!armorDelta || !abs || typeof abs !== "object") return;
  for (const subKey of ABSORPTION_SUB_MAPS) {
    const subMap = abs[subKey];
    if (subMap && typeof subMap === "object" && subMap[targetLoc] !== undefined && subMap[targetLoc] !== null) {
      subMap[targetLoc] = Math.max(0, Math.round((Number(subMap[targetLoc]) || 0) + armorDelta));
    }
  }
}

export function propagateCharDeltasToSkills(system, charTotalDeltas) {
  if (!system || !charTotalDeltas) return;

  let any = false;
  for (const d of Object.values(charTotalDeltas)) {
    if (d) { any = true; break; }
  }
  if (!any) return;

  if (system.skills && typeof system.skills === "object") {
    for (const [key, sk] of Object.entries(system.skills)) {
      if (!sk || typeof sk !== "object") continue;
      const charKey = sk.testChar || sk.char || SKILL_CHAR_MAP[key];
      const delta = charKey ? (charTotalDeltas[charKey] || 0) : 0;
      if (!delta) continue;
      const cur = Number(sk.total);
      if (Number.isFinite(cur)) {
        sk.total = cur + delta;
      }
    }
  }

  if (system.groupSkills && typeof system.groupSkills === "object") {
    for (const [groupKey, entries] of Object.entries(system.groupSkills)) {
      if (!Array.isArray(entries)) continue;
      const defaultChar = GROUP_SKILL_CHAR_MAP[groupKey];
      for (const entry of entries) {
        if (!entry || typeof entry !== "object") continue;
        const charKey = entry.char || defaultChar;
        const delta = charKey ? (charTotalDeltas[charKey] || 0) : 0;
        if (!delta) continue;
        const cur = Number(entry.total);
        if (Number.isFinite(cur)) {
          entry.total = cur + delta;
        }
      }
    }
  }
}

function detectFortitudeOmen(actor, system = actor?.system) {
  const corVal = Number(system?.corruption?.value) || 0;
  if (corVal > 20 || Boolean(getFlag(actor, "omenFrozen"))) return false;
  for (const item of actorItems(actor)) {
    if (!item) continue;
    if (getFlag(item, "loyalOmen") === "fortitude") return true;
  }
  return false;
}

export function recomputeFatigueMax(actor, system, index = null) {
  if (!system?.fatigue || typeof system.fatigue !== "object") return;
  const chars = system.characteristics;
  if (!chars || typeof chars !== "object") return;
  const tb = chars.t ? getCharState(chars.t).bonus : 0;
  const wb = chars.wp ? getCharState(chars.wp).bonus : 0;
  const hasMentalFort = detectMentalFortitude(actor, index);
  const hasFortitudeOmen = detectFortitudeOmen(actor, system);
  system.fatigue.max = Math.max(0, tb + wb * (hasMentalFort ? 2 : 1) + (hasFortitudeOmen ? tb : 0));
  system.fatigue.penaltyThreshold = miningFatigueThreshold(actor, tb);
}

export function computeMovementScale(actor, system) {
  let scale = 1;
  const items = actorItems(actor);
  if (items.some(i => i?.type === "trait" && (toSlug(i.name) === "quadruped" || /Quadruped|Четвероног/i.test(String(i.name || ""))))) {
    scale *= 2;
  }
  if (items.some(i => i?.type === "trait" && (toSlug(i.name) === "amorphous" || /Amorphous|Аморфн/i.test(String(i.name || ""))))) {
    scale *= 0.5;
  }
  if (items.some(i => i?.type === "mutation" && getFlag(i, "navigatorMutation.key") === "witheredBody")) {
    scale *= 0.5;
  }
  if (system?.conditions?.prone) {
    scale *= 0.5;
  }
  return scale;
}

export function applySpeedDeltaToMovement(actor, system, rawDelta, index = null) {
  if (!rawDelta || !system?.movement || typeof system.movement !== "object") return;
  if (system.armorNoMove) return;
  const mv = system.movement;
  const baseSpd = resolveBaseSpeed(actor, mv, system);
  // Не сдвигаем обездвиженного актора (базовая скорость 0)
  if (baseSpd > 0) {
    const isProne = Boolean(system.conditions?.prone);
    const isRapidStrike = system.meleeStance === "rapidstrike";
    const chargeBlocked = isProne || isRapidStrike || (Number(mv.charge) || 0) === 0;
    const runBlocked = isProne || isRapidStrike || Boolean(system.armorNoRun) || (Number(mv.run) || 0) === 0;

    const scaledDelta = rawDelta * computeMovementScale(actor, system);
    const nextSpd = Math.max(0.5, round2(baseSpd + scaledDelta));
    applyMovementFromSpeed(actor, system, nextSpd, { chargeBlocked, runBlocked, index });
  }
}

export function applyAgBonusDeltaToInitiativeAndMovement(actor, system, deltaAgBonus, index = null) {
  if (!deltaAgBonus || !system || typeof system !== "object") return;

  if (system.initiative !== undefined && system.initiative !== null && Number.isFinite(Number(system.initiative))) {
    system.initiative = Math.round(Number(system.initiative) + deltaAgBonus);
  }

  applySpeedDeltaToMovement(actor, system, deltaAgBonus, index);
}

export function propagateSecondaryCharPools(actor, system, { deltaSb = 0, deltaTb = 0, deltaWb = 0, deltaIb = 0 } = {}) {
  const chars = system?.characteristics;
  if (!chars || typeof chars !== "object") return;
  if ((deltaSb || deltaTb) && system.encumbrance && typeof system.encumbrance === "object"
    && system.encumbrance.max !== undefined) {
    const sb = chars.s ? getCharState(chars.s).bonus : 0;
    const tb = chars.t ? getCharState(chars.t).bonus : 0;
    const armorCarry = Number(system.armorCarrySBonus) || 0;
    const feudalCarry = feudalCarryBonusForActor(actor);
    system.encumbrance.max = _calcMaxCarry(sb + feudalCarry + armorCarry + tb);
  }
  if (deltaWb && system.deadMight && typeof system.deadMight === "object"
    && system.deadMight.max !== undefined) {
    const wb = chars.wp ? getCharState(chars.wp).bonus : 0;
    const nextMax = Math.max(0, wb * 3);
    system.deadMight.max = nextMax;
    if (system.deadMight.value !== undefined && system.deadMight.value !== null && Number.isFinite(Number(system.deadMight.value))) {
      system.deadMight.value = Math.min(Number(system.deadMight.value), nextMax);
    }
  }
  if (deltaIb && system.cognition && typeof system.cognition === "object") {
    const ib = chars.int ? getCharState(chars.int).bonus : 0;
    if (system.cognition.max !== undefined) {
      system.cognition.max = Math.max(0, (Number(system.cognition.max) || 0) + deltaIb);
    }
    if (system.cognition.regen !== undefined) {
      const prevIb = Math.max(0, ib - deltaIb);
      const regenDelta = Math.ceil(ib / 2) - Math.ceil(prevIb / 2);
      system.cognition.regen = Math.max(0, (Number(system.cognition.regen) || 0) + regenDelta);
    }
  }
  if (deltaIb && system.energy && typeof system.energy === "object") {
    const hasPowerCache = actorItems(actor).some(i => itemHasMech(i, "power-cache"));
    if (hasPowerCache) {
      const nextIb = chars.int ? getCharState(chars.int).bonus : 0;
      const prevIb = Math.max(0, nextIb - deltaIb);
      const cacheDelta = Math.ceil(nextIb / 2) - Math.ceil(prevIb / 2);
      if (cacheDelta !== 0) {
        const prevBonus = Number(system.energy.bonusMax) || 0;
        const nextBonus = Math.max(0, prevBonus + cacheDelta);
        system.energy.bonusMax = nextBonus;
        const baseMax = Number(system.energy.max) || 0;
        const nextMaxTotal = Math.max(0, baseMax + nextBonus);
        system.energy.maxTotal = nextMaxTotal;
        if (system.energy.value !== undefined && system.energy.value !== null && Number.isFinite(Number(system.energy.value))) {
          system.energy.value = Math.min(Number(system.energy.value), nextMaxTotal);
        }
      }
    }
  }
}
