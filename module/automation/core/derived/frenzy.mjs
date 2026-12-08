// module/automation/core/derived/frenzy.mjs
// Применение модификаторов Ярости (Frenzy / Battle Rage) к производным данным
// и атомарное переключение состояния Ярости с очисткой legacy-флагов.

import {
  NS,
  LEGACY_MODULE_ID,
  clamp,
  esc,
  getFlag,
  postChatCard,
  unsetFlag
} from "../utils.mjs";
import { canEditActor, resolveFrenzyState } from "../actor-access.mjs";
import {
  getDerivedSnapshotEntry,
  setDerivedSnapshotEntry,
  captureDerivedSnapshot,
  matchesDerivedFingerprint,
  restoreDerivedSnapshot,
  hasExternalFrenzyChange
} from "./snapshot.mjs";
import { detectBattleRage } from "./ability-index.mjs";
import {
  getCharState,
  propagateCharDeltasToSkills,
  recomputeFatigueMax,
  propagateSecondaryCharPools
} from "./propagation.mjs";

function readOwnFlag(doc, scope, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try {
      return doc.getFlag(scope, key);
    } catch {
      return undefined;
    }
  }
  return doc.flags?.[scope]?.[key];
}

export function applyFrenzyCore(actor, system, index = null) {
  if (!actor || !system || typeof system !== "object") return false;

  system.wda ??= {};
  const isFrenzied = resolveFrenzyState(actor, system);
  // Явно гидратируем system.conditions.frenzied (SchemaField в v13/v14 отбрасывает незадекларированные поля)
  system.conditions ??= {};
  system.conditions.frenzied = isFrenzied;

  if (!isFrenzied) {
    system.wda.frenzyActive = false;
    system.wda.frenzyCanParry = false;
    system.wda.frenzyMods = null;
    system.wda.frenzyNote = "";
    return false;
  }

  // По канону DoomBC: Ярость даёт +10 WS, S, W (БЕЗ +10 T!) и −20 BS, I, F;
  // Боевой Гнев (Battle Rage) открывает Парирование и +30 к выходу при верной гибели,
  // но НЕ снимает штраф −20 к I и F.
  const hasBattleRage = detectBattleRage(actor, index);
  const mods = {
    ws: 10,
    s: 10,
    wp: 10,
    bs: -20,
    int: -20,
    fel: -20
  };

  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;

  if (chars) {
    const charTotalDeltas = {};
    let deltaSb = 0;
    let deltaWb = 0;
    let deltaIb = 0;

    for (const [stat, delta] of Object.entries(mods)) {
      if (!delta) continue;
      const char = chars[stat];
      if (!char || typeof char !== "object") continue;

      const state = getCharState(char);
      const newTotal = clamp(state.total + delta, 0, 100);
      const newBonus = Math.max(0, Math.floor(newTotal / 10) + state.unnaturalDelta);

      char.total = newTotal;
      char.bonus = newBonus;

      const totalDelta = newTotal - state.total;
      const bonusDelta = newBonus - state.bonus;
      if (totalDelta) charTotalDeltas[stat] = totalDelta;
      if (stat === "s") deltaSb = bonusDelta;
      else if (stat === "wp") deltaWb = bonusDelta;
      else if (stat === "int") deltaIb = bonusDelta;
    }

    propagateCharDeltasToSkills(system, charTotalDeltas);
    if (deltaWb) recomputeFatigueMax(actor, system, index);
    if (deltaSb || deltaWb || deltaIb) {
      propagateSecondaryCharPools(actor, system, { deltaSb, deltaWb, deltaIb });
    }
  }

  system.wda.frenzyActive = true;
  system.wda.frenzyCanParry = hasBattleRage;
  system.wda.frenzyMods = mods;
  system.wda.frenzyNote = hasBattleRage
    ? "Ярость (Боевой Гнев / Боевая Ярость): +10 WS/S/W, −20 BS/I/F (иммунитет к Оглушению, Страху и −10 Усталости; Парирование доступно, +30 к выходу при верной гибели)"
    : "Ярость: +10 WS/S/W, −20 BS/I/F (иммунитет к Оглушению, Страху и −10 Усталости; нельзя Избегать)";

  return true;
}

/**
 * Применить модификаторы состояния Ярости к производным характеристикам, навыкам и усталости.
 * Использует единый WeakMap снимков (`snapshot.mjs`), поэтому вызов после `applyDerivedEnhancements`
 * или `applyActiveEffectsToDerived` НИКОГДА не удваивает модификаторы.
 */
export function applyFrenzyDerived(actor, system = actor?.system) {
  if (!actor || !system || typeof system !== "object") return false;

  const prev = getDerivedSnapshotEntry(system);
  let base;
  let preFrenzy;
  let stages;

  if (prev && matchesDerivedFingerprint(system, prev.post)) {
    base = prev.base;
    if (prev.stages?.frenzy) {
      // Ярость уже была применена в рамках этого цикла — откатываем к снимку до Frenzy
      const restoreTarget = prev.preFrenzy || prev.base;
      restoreDerivedSnapshot(system, restoreTarget, {
        preserveFrenzied: hasExternalFrenzyChange(system, prev.post)
      });
      preFrenzy = restoreTarget;
      stages = { ...prev.stages, frenzy: true };
    } else {
      // После AE, но до Frenzy — сохраняем preFrenzy и накладываем Ярость поверх AE
      preFrenzy = captureDerivedSnapshot(system);
      stages = { ...prev.stages, frenzy: true };
    }
  } else {
    base = captureDerivedSnapshot(system);
    preFrenzy = base;
    stages = { ae: false, frenzy: true, movement: false };
  }

  const active = applyFrenzyCore(actor, system, null);
  const post = captureDerivedSnapshot(system);
  setDerivedSnapshotEntry(system, { base, preFrenzy, post, stages });
  return active;
}

/**
 * Переключить (или принудительно выставить) нативное состояние Ярости
 * в `system.conditions.frenzied`, атомарно очищая legacy-флаги `flags.-=frenzied`
 * в том же единственном `actor.update()`, и опубликовать карточку-уведомление в чат.
 * @param {object} actor
 * @param {boolean | null} [forceState=null]
 * @returns {Promise<boolean>} Новое состояние frenzied
 */
export async function toggleFrenzy(actor, forceState = null) {
  if (!actor || typeof actor !== "object") return false;

  const wasActive = resolveFrenzyState(actor, actor.system);
  if (!canEditActor(actor, { requireActiveGM: true })) return wasActive;

  const nextState = (forceState === null || forceState === undefined)
    ? !wasActive
    : Boolean(forceState);

  if (nextState === wasActive) return nextState;

  const patch = { "system.conditions.frenzied": nextState };
  if (!nextState) {
    if (readOwnFlag(actor, NS, "frenzied")) {
      patch[`flags.${NS}.-=frenzied`] = null;
    }
    if (readOwnFlag(actor, LEGACY_MODULE_ID, "frenzied")) {
      patch[`flags.${LEGACY_MODULE_ID}.-=frenzied`] = null;
    }
  }

  if (typeof actor.update === "function") {
    await actor.update(patch);
  }
  if (actor.system && typeof actor.system === "object") {
    actor.system.conditions ??= {};
    if (actor.system.conditions.frenzied !== nextState) {
      actor.system.conditions.frenzied = nextState;
    }
  }
  if (!nextState && getFlag(actor, "frenzied") !== undefined) {
    await unsetFlag(actor, "frenzied");
  }

  const hasBattleRage = detectBattleRage(actor);
  const safeName = esc(actor.name || "Персонаж");

  if (nextState) {
    const penaltyLine = hasBattleRage
      ? "<b>Штрафы:</b> −20 BS, −20 I, −20 F (Боевой Гнев / Боевая Ярость: Парирование доступно, Уклонение запрещено)"
      : "<b>Штрафы:</b> −20 BS, −20 I, −20 F (нельзя Избегать)";

    await postChatCard({
      actor,
      title: "Ярость активирована",
      subtitle: `${safeName} впадает в боевую Ярость!`,
      lines: [
        "<b>Бонусы:</b> +10 WS, +10 S, +10 W (игнорирует −10 Усталости, иммунитет к Оглушению и Морали)",
        penaltyLine
      ],
      footer: hasBattleRage
        ? "Выход из Ярости: тест W+0 (1 попытка в Ход; +30 при почти верной гибели)."
        : "Выход из Ярости: тест W+0 (1 попытка в Ход).",
      cls: "wda-frenzy-on"
    });
  } else {
    await postChatCard({
      actor,
      title: "Ярость завершена",
      subtitle: `${safeName} выходит из состояния Ярости.`,
      lines: ["Модификаторы Ярости сняты."],
      cls: "wda-frenzy-off"
    });
  }

  return nextState;
}
