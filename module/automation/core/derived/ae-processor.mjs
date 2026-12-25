// module/automation/core/derived/ae-processor.mjs
// Тонкий оркестратор применения Foundry ActiveEffect (включая Item-transferred AE)
// к производным полям актора с соблюдением лимитов DoomBC и строгой идемпотентностью.

import {
  getDerivedSnapshotEntry,
  setDerivedSnapshotEntry,
  captureDerivedSnapshot,
  matchesDerivedFingerprint,
  restoreDerivedSnapshot,
  hasExternalFrenzyChange
} from "./snapshot.mjs";
import {
  DEFAULT_AE_MODES,
  getEffectModes,
  applyNumericMode,
  collectActiveChanges,
  computeStandaloneAeAblative,
  resetCleanDerivedWda
} from "./ae/modes-collect.mjs";
import { partitionChanges } from "./ae/key-classifier.mjs";
import { applyCharChanges, applySkillChanges, applyArmorChanges } from "./ae/appliers-stats.mjs";
import { applyCombatChanges } from "./ae/appliers-combat.mjs";

export {
  DEFAULT_AE_MODES,
  getEffectModes,
  applyNumericMode,
  collectActiveChanges,
  computeStandaloneAeAblative,
  resetCleanDerivedWda
};

export function applyActiveEffectsCore(actor, system, index = null) {
  if (!actor || !system || typeof system !== "object") {
    return { charDeltas: {}, aeAblative: 0, aeInit: 0, appliedCount: 0 };
  }

  const modes = getEffectModes();
  const changes = collectActiveChanges(actor, modes);
  const buckets = partitionChanges(changes);
  system.wda ??= {};
  system.aeUnnaturalBonus = {};

  const charDeltas = applyCharChanges(actor, system, buckets, modes, index);
  applySkillChanges(system, buckets.skillChanges, modes);
  applyArmorChanges(system, buckets.armorChanges, modes);
  const combatRes = applyCombatChanges(actor, system, buckets, modes, index);

  system.wda.aeCharDeltas = charDeltas;
  system.wda.aeInit = combatRes.aeInit;
  system.wda.aeAblative = combatRes.aeAblative;
  system.wda.aeFlyer = combatRes.aeFlyer;
  system.wda.hasAeFlyer = combatRes.hasAeFlyer;
  system.wda.aeReactions = combatRes.aeReactions;
  system.wda.aeForceField = combatRes.aeForceField;
  system.wda.aeTechForceField = combatRes.aeTechForceField;
  system.wda.aeAppliedCount = buckets.appliedCount;

  return {
    charDeltas,
    aeInit: combatRes.aeInit,
    aeAblative: combatRes.aeAblative,
    aeFlyer: combatRes.aeFlyer,
    aeReactions: combatRes.aeReactions,
    aeForceField: combatRes.aeForceField,
    aeTechForceField: combatRes.aeTechForceField,
    appliedCount: buckets.appliedCount
  };
}

/**
 * Применить активные Foundry ActiveEffect к производным полям актора.
 * Использует единый WeakMap снимков (`snapshot.mjs`), поэтому повторный вызов
 * после `applyDerivedEnhancements` НИКОГДА не удваивает эффекты.
 */
export function applyActiveEffectsToDerived(actor, system = actor?.system) {
  if (!actor || !system || typeof system !== "object") {
    return { charDeltas: {}, aeAblative: 0, aeInit: 0, appliedCount: 0 };
  }

  const prev = getDerivedSnapshotEntry(system);
  let base;
  if (prev && matchesDerivedFingerprint(system, prev.post)) {
    restoreDerivedSnapshot(system, prev.base, {
      preserveFrenzied: hasExternalFrenzyChange(system, prev.post)
    });
    base = prev.base;
  } else {
    base = captureDerivedSnapshot(system);
  }

  const result = applyActiveEffectsCore(actor, system, actor._wdaIndex || null);
  const post = captureDerivedSnapshot(system);
  setDerivedSnapshotEntry(system, {
    base,
    preFrenzy: null,
    post,
    stages: { ae: true, frenzy: false, movement: false }
  });
  return result;
}
