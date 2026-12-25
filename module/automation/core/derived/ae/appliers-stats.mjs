// module/automation/core/derived/ae/appliers-stats.mjs
// Применение ActiveEffect к характеристикам (total/unnatural/bonus + пропагация
// в навыки/пулы/поглощение) и к броне/поглощению по зонам.

import { HIT_LOCATIONS } from "../snapshot-schema.mjs";
import {
  getCharState,
  applyToughnessBonusDeltaToAbsorption,
  applyArmorDeltaToSubMaps,
  propagateCharDeltasToSkills,
  recomputeFatigueMax,
  applyAgBonusDeltaToInitiativeAndMovement,
  propagateSecondaryCharPools
} from "../propagation.mjs";
import { applyNumericMode } from "./modes-collect.mjs";

export function applyCharChanges(actor, system, buckets, modes, index) {
  const { charTotalChanges, charUnnaturalChanges, charBonusChanges } = buckets;
  const charDeltas = {};
  const charTotalDeltas = {};
  const touchedStats = new Set([
    ...charTotalChanges.keys(),
    ...charUnnaturalChanges.keys(),
    ...charBonusChanges.keys()
  ]);

  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;
  if (!chars || touchedStats.size === 0) return charDeltas;

  const rawMaxAg = system.armorMaxAg;
  const hasArmorMaxAg =
    rawMaxAg !== null &&
    rawMaxAg !== undefined &&
    rawMaxAg !== "" &&
    Number.isFinite(Number(rawMaxAg));
  const maxAgCap = hasArmorMaxAg ? Math.max(0, Number(rawMaxAg)) : Infinity;

  let deltaSb = 0;
  let deltaTb = 0;
  let deltaWb = 0;
  let deltaAgB = 0;
  let deltaIb = 0;

  for (const stat of touchedStats) {
    const char = chars[stat];
    if (!char || typeof char !== "object") continue;

    const state = getCharState(char);
    let newTotal = state.total;

    const totalList = charTotalChanges.get(stat);
    if (totalList) {
      for (const ch of totalList) {
        newTotal = applyNumericMode(newTotal, ch.mode, ch.value, modes);
      }
      newTotal = Math.round(newTotal);
      if (newTotal < 0) newTotal = 0;
      if (stat !== "inf" && newTotal > 100) newTotal = 100;
      if (stat === "ag" && hasArmorMaxAg && newTotal > maxAgCap) {
        newTotal = maxAgCap;
      }
      char.total = newTotal;
    }

    let unnaturalDelta = state.unnaturalDelta;
    const unList = charUnnaturalChanges.get(stat);
    if (unList) {
      for (const ch of unList) {
        unnaturalDelta = applyNumericMode(unnaturalDelta, ch.mode, ch.value, modes);
      }
      unnaturalDelta = Math.round(unnaturalDelta);
      const aeUnDelta = unnaturalDelta - state.unnaturalDelta;
      if (aeUnDelta !== 0) {
        system.aeUnnaturalBonus ??= {};
        system.aeUnnaturalBonus[stat] = (Number(system.aeUnnaturalBonus[stat]) || 0) + aeUnDelta;
      }
    }

    let newBonus = Math.floor(newTotal / 10) + unnaturalDelta;
    const bonusList = charBonusChanges.get(stat);
    if (bonusList) {
      for (const ch of bonusList) {
        newBonus = applyNumericMode(newBonus, ch.mode, ch.value, modes);
      }
    }
    newBonus = Math.max(0, Math.round(newBonus));
    char.bonus = newBonus;

    const totalDelta = newTotal - state.total;
    const bonusDelta = newBonus - state.bonus;
    charDeltas[stat] = { totalDelta, bonusDelta };
    if (totalDelta) charTotalDeltas[stat] = totalDelta;

    if (stat === "s") deltaSb = bonusDelta;
    else if (stat === "t") deltaTb = bonusDelta;
    else if (stat === "wp") deltaWb = bonusDelta;
    else if (stat === "ag") deltaAgB = bonusDelta;
    else if (stat === "int") deltaIb = bonusDelta;
  }

  propagateCharDeltasToSkills(system, charTotalDeltas);
  if (deltaTb) applyToughnessBonusDeltaToAbsorption(system, deltaTb);
  if (deltaTb || deltaWb) recomputeFatigueMax(actor, system, index);
  if (deltaSb || deltaTb || deltaWb || deltaIb) {
    propagateSecondaryCharPools(actor, system, { deltaSb, deltaTb, deltaWb, deltaIb });
  }
  if (deltaAgB) applyAgBonusDeltaToInitiativeAndMovement(actor, system, deltaAgB, index);

  return charDeltas;
}

export function applyArmorChanges(system, armorChanges, modes) {
  if (!armorChanges.length || !system.absorption || typeof system.absorption !== "object") return;
  const abs = system.absorption;
  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;
  const tb = Number(abs.toughnessBonus ?? chars?.t?.bonus ?? 0) || 0;

  if (!abs.armorOnly || typeof abs.armorOnly !== "object") {
    abs.armorOnly = Object.fromEntries(
      HIT_LOCATIONS.map(loc => {
        const tbLoc = Number(abs.tbByZone?.[loc] ?? tb) || 0;
        return [loc, Math.max(0, (Number(abs[loc]) || 0) - tbLoc)];
      })
    );
  }

  for (const ch of armorChanges) {
    const { kind, loc } = ch.parsed;
    const targets = (kind === "absorptionAll" || kind === "armorAll") ? HIT_LOCATIONS : [loc];
    const targetsArmorOnly = (kind === "armorAll" || kind === "armorLoc");

    for (const targetLoc of targets) {
      const oldArmor = Number(abs.armorOnly[targetLoc]) || 0;
      const oldAbs = Number(abs[targetLoc] ?? (oldArmor + tb)) || 0;
      let armorDelta = 0;

      if (ch.mode === modes.ADD || ch.mode === modes.SUBTRACT) {
        const delta = ch.mode === modes.SUBTRACT ? -ch.value : ch.value;
        if (targetsArmorOnly) {
          const newArmor = Math.max(0, Math.round(oldArmor + delta));
          armorDelta = newArmor - oldArmor;
          abs.armorOnly[targetLoc] = newArmor;
          abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
        } else {
          const newAbs = Math.max(0, Math.round(oldAbs + delta));
          const newArmor = Math.max(0, Math.round(oldArmor + delta));
          armorDelta = newArmor - oldArmor;
          abs[targetLoc] = newAbs;
          abs.armorOnly[targetLoc] = newArmor;
        }
      } else if (targetsArmorOnly) {
        const newArmor = Math.max(0, Math.round(applyNumericMode(oldArmor, ch.mode, ch.value, modes)));
        armorDelta = newArmor - oldArmor;
        abs.armorOnly[targetLoc] = newArmor;
        abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
      } else {
        const newAbs = Math.max(0, Math.round(applyNumericMode(oldAbs, ch.mode, ch.value, modes)));
        const absDelta = newAbs - oldAbs;
        const newArmor = Math.max(0, Math.round(oldArmor + absDelta));
        armorDelta = newArmor - oldArmor;
        abs[targetLoc] = newAbs;
        abs.armorOnly[targetLoc] = newArmor;
      }

      applyArmorDeltaToSubMaps(abs, targetLoc, armorDelta);
    }
  }
}

export function applySkillChanges(system, changes, modes) {
  // Защита и макросы берут miscBonus, лист и групповые тесты берут total.
  // Прибавляем только разницу, уже после переноса изменений характеристик.
  for (const ch of changes) {
    const sk = system.skills?.[ch.skill];
    if (!sk || !Number.isFinite(sk.total)) continue;
    const total = Math.round(applyNumericMode(sk.total, ch.mode, ch.value, modes));
    sk.miscBonus = (Number(sk.miscBonus) || 0) + (total - sk.total);
    sk.total = total;
  }
}
