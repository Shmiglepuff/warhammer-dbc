// module/automation/core/derived-effects.mjs
// Тонкий фасад подсистемы производных данных актора, ActiveEffect, Ярости (Frenzy),
// полёта (Flyer), Спринта (Sprint) и слоёв аблативных ран.
// Реализация разнесена по блокам в `./derived/*.mjs`.

import { MODULE_ID } from "./utils.mjs";
import { registerDerivedActorProvider } from "../../data/derived/character.mjs";
import {
  CHAR_KEYS,
  HIT_LOCATIONS,
  getDerivedSnapshotEntry,
  setDerivedSnapshotEntry,
  captureDerivedSnapshot,
  matchesDerivedFingerprint,
  restoreDerivedSnapshot,
  hasExternalFrenzyChange
} from "./derived/snapshot.mjs";
import { SKILL_CHAR_MAP, GROUP_SKILL_CHAR_MAP } from "./derived/propagation.mjs";
import { buildActorAbilityIndex } from "./derived/ability-index.mjs";
import {
  DEFAULT_AE_MODES, getEffectModes, collectActiveChanges,
  resetCleanDerivedWda, applyActiveEffectsCore, applyActiveEffectsToDerived
} from "./derived/ae-processor.mjs";
import { resolveFrenzyState } from "./actor-access.mjs";
import {
  applyFrenzyCore,
  applyFrenzyDerived,
  toggleFrenzy
} from "./derived/frenzy.mjs";
import { applyMovementAndAblativeDerived } from "./derived/movement-ablative.mjs";

export {
  CHAR_KEYS,
  HIT_LOCATIONS,
  SKILL_CHAR_MAP,
  GROUP_SKILL_CHAR_MAP,
  DEFAULT_AE_MODES,
  buildActorAbilityIndex,
  applyActiveEffectsToDerived,
  applyFrenzyDerived,
  applyMovementAndAblativeDerived,
  toggleFrenzy
};

/**
 * Главный провайдер производных данных автоматизации Warhammer DBC.
 * Вызывает шаги 1–4 безопасно и идемпотентно через единый WeakMap снимков,
 * никогда не бросает исключения на неполных данных.
 */
export function applyDerivedEnhancements(actor, system = actor?.system) {
  if (!actor || typeof actor !== "object") return null;
  if (!system || typeof system !== "object") {
    try {
      return { index: buildActorAbilityIndex(actor), wda: null };
    } catch (err) {
      console.error(`${MODULE_ID} | Ошибка индексации актора:`, err);
      return null;
    }
  }

  try {
    const prev = getDerivedSnapshotEntry(system);
    // Быстрый путь: без ActiveEffects и Ярости пропускаем 3× captureDerivedSnapshot (~150 аллокаций + WeakMap).
    if (!prev && !resolveFrenzyState(actor, system) && collectActiveChanges(actor, getEffectModes()).length === 0) {
      const index = buildActorAbilityIndex(actor);
      resetCleanDerivedWda(system);
      applyMovementAndAblativeDerived(actor, system, index);
      return { index, wda: system.wda };
    }

    let base;
    if (prev && matchesDerivedFingerprint(system, prev.post)) {
      restoreDerivedSnapshot(system, prev.base, {
        preserveFrenzied: hasExternalFrenzyChange(system, prev.post)
      });
      base = prev.base;
    } else {
      base = captureDerivedSnapshot(system);
    }

    const index = buildActorAbilityIndex(actor);
    applyActiveEffectsCore(actor, system, index);
    const isFrenziedNow = resolveFrenzyState(actor, system);
    const preFrenzy = isFrenziedNow ? captureDerivedSnapshot(system) : base;
    applyFrenzyCore(actor, system, index);
    applyMovementAndAblativeDerived(actor, system, index);

    setDerivedSnapshotEntry(system, {
      base,
      preFrenzy,
      post: captureDerivedSnapshot(system),
      stages: { ae: true, frenzy: true, movement: true }
    });
    return { index, wda: system.wda };
  } catch (err) {
    console.error(`${MODULE_ID} | Ошибка applyDerivedEnhancements:`, err);
    return null;
  }
}

/**
 * Зарегистрировать `applyDerivedEnhancements` в системе `warhammer-dbc`.
 * Возвращает функцию отмены регистрации.
 */
export function registerDerivedEnhancements(derivedCharacterMod = null) {
  const registerFn =
    derivedCharacterMod?.registerDerivedActorProvider ??
    globalThis.game?.warhammerDBC?.registerDerivedActorProvider ??
    registerDerivedActorProvider ??
    null;

  if (typeof registerFn !== "function") {
    console.warn(`${MODULE_ID} | registerDerivedActorProvider недоступен — провайдер производных данных не зарегистрирован.`);
    return () => {};
  }

  return registerFn(MODULE_ID, applyDerivedEnhancements);
}
