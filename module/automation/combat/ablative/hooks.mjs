// module/automation/combat/ablative/hooks.mjs
// Идемпотентная регистрация Foundry-хуков для аблативных слоёв, снимков Undo Damage
// и жизненного цикла ActiveEffect (включая Item-transferred AE).

import {
  MODULE_ID,
  LEGACY_MODULE_ID,
  esc,
  getSetting,
  isActiveGM,
  postChatCard
} from "../../core/utils.mjs";
import { actorInstanceKey } from "../../core/actor-access.mjs";
import {
  FLAG_UNDO,
  FLAG_LAST_ABLATIVE_EVENT,
  effectHasAblativeChange,
  reconcileAeAblativeUsed,
  getAblativeLayers,
  totalAblativeWounds,
  expireAblativeLayers
} from "./layers.mjs";
import {
  captureActorDamageState,
  getDamageSnapshots,
  appendSnapshotRing,
  registerRecentSnapshot,
  setPendingSnapshot
} from "./snapshots.mjs";
import {
  readChangeValue,
  writeChangeValue,
  interceptWoundLossWithAblative,
  applyAblativeInterceptionToChanges
} from "./interception.mjs";

const _lastCombatRound = new Map();
let _registeredHooks = null;

/**
 * Разрешить владельца-актора для ActiveEffect (поддерживает как Actor-AE, так и Item-transferred AE).
 * Никогда не возвращает Item — защищает от записи `aeAblativeUsed` на документ предмета.
 */
function resolveReconcileActor(effect) {
  const rawParent = effect?.parent;
  const actor = rawParent?.documentName === "Item" ? rawParent.parent : rawParent;
  if (!actor || !actor.system) return null;
  if (actor.documentName && actor.documentName !== "Actor") return null;
  if (!isActiveGM() && !(actor.isOwner && !globalThis.game?.users?.activeGM)) return null;
  return actor;
}

/**
 * Зарегистрировать хуки Foundry для авто-снимков Undo Damage, поглощения аблативными пулами
 * при ручных правках и синхронизации ActiveEffect / истечения слоёв по раундам.
 * Строго идемпотентна для одного экземпляра `Hooks`.
 */
export function registerAblativeHooks() {
  const hooks = globalThis.Hooks;
  if (typeof hooks?.on !== "function") return;
  if (_registeredHooks === hooks) return;
  _registeredHooks = hooks;

  hooks.on("preUpdateActor", (actor, changes, options, userId) => {
    if (!actor || !changes || options?.whSkipUndo || options?.wdaSkipUndo) return;
    if (actor.type === "vehicle" || actor.type === "ship" || actor.type === "horde") return;

    const currentUserId = globalThis.game?.user?.id;
    const isOwnerInitiator = Boolean(actor.isOwner) && (!userId || userId === currentUserId);
    if (!isActiveGM() && !isOwnerInitiator) return;

    const calc = interceptWoundLossWithAblative(actor, changes);
    if (!calc.isDamage) return;

    const enableUndo = Boolean(getSetting("enableUndoDamage", true));
    let snapshotEntry = null;
    if (enableUndo) {
      const snapshot = captureActorDamageState(actor);
      const meta = {
        reason: calc.critGain > 0
          ? `Потеря Ран (${calc.woundDrop}) и крит (+${calc.critGain})`
          : `Потеря Ран (−${calc.woundDrop})`,
        deltaWounds: -calc.woundDrop,
        deltaCritical: calc.critGain
      };
      const ring = appendSnapshotRing(getDamageSnapshots(actor), snapshot, meta);
      snapshotEntry = ring.entry;
      writeChangeValue(changes, `flags.${MODULE_ID}.${FLAG_UNDO}`, ring.next);
      registerRecentSnapshot(actor, snapshotEntry);
    }

    const autoAbsorb = !options?.whAblativeHandled && Boolean(getSetting("autoAbsorbAblative", true));
    if (autoAbsorb && calc.intercepted) {
      applyAblativeInterceptionToChanges(changes, calc);
    }

    if (snapshotEntry || (autoAbsorb && calc.intercepted)) {
      setPendingSnapshot(actor, {
        snapshot: snapshotEntry,
        ablativeResult: autoAbsorb && calc.intercepted ? calc : null,
        ts: Date.now()
      });
    }
  });

  hooks.on("updateActor", async (actor, changes, options) => {
    if (!actor || options?.whSkipUndo || options?.wdaSkipUndo || options?.whAblativeHandled) return;
    if (!isActiveGM()) return;

    const ev = readChangeValue(changes, `flags.${MODULE_ID}.${FLAG_LAST_ABLATIVE_EVENT}`)
      ?? readChangeValue(changes, `flags.${LEGACY_MODULE_ID}.${FLAG_LAST_ABLATIVE_EVENT}`);
    if (!ev || !(Number(ev.absorbed) > 0)) return;

    const remainingTotal = totalAblativeWounds(actor);
    const lines = [
      ...(Array.isArray(ev.log) ? ev.log.map(line => esc(line)) : []),
      `Входящий урон: <b>${esc(ev.incomingLoss)}</b> · Поглощено слоями: <b>${esc(ev.absorbed)}</b> · Прошло в Раны: <b>${esc(ev.remainingDamage)}</b>`,
      `Раны: <b>${esc(ev.prevWounds)}</b> → <b>${esc(ev.nextWounds)}</b>` +
        (ev.nextCritical !== ev.prevCritical ? ` · Крит: <b>${esc(ev.prevCritical)}</b> → <b>${esc(ev.nextCritical)}</b>` : "") +
        ` · Остаток аблативных Ран: <b>${esc(remainingTotal)}</b>`
    ];

    await postChatCard({
      actor,
      title: `🛡 Аблативные Раны — ${actor.name || "Персонаж"}`,
      lines,
      cls: "wda-ablative-card"
    });
  });

  // Сброс / синхронизация aeAblativeUsed при изменении жизненного цикла ActiveEffect
  hooks.on("deleteActiveEffect", async (effect) => {
    const actor = resolveReconcileActor(effect);
    if (!actor || !effectHasAblativeChange(effect)) return;
    await reconcileAeAblativeUsed(actor, { mode: "deleted", effect });
  });

  hooks.on("createActiveEffect", async (effect) => {
    const actor = resolveReconcileActor(effect);
    if (!actor || effect.disabled === true || !effectHasAblativeChange(effect)) return;
    await reconcileAeAblativeUsed(actor, { mode: "created", effect });
  });

  hooks.on("updateActiveEffect", async (effect, changes) => {
    const actor = resolveReconcileActor(effect);
    if (!actor) return;
    // Уже отключённый AE без изменения `disabled` пропускаем полностью — не сбрасываем чужой aeAblativeUsed!
    if (effect.disabled === true && changes?.disabled === undefined) return;
    const touchesAbl = effectHasAblativeChange(effect)
      || Boolean(changes && ("changes" in changes || "system" in changes || "disabled" in changes));
    if (!touchesAbl) return;
    const mode = changes?.disabled === true
      ? "disabled"
      : (changes?.disabled === false || "changes" in (changes || {}) || changes?.system?.changes ? "refreshed" : "sync");
    await reconcileAeAblativeUsed(actor, { mode, effect });
  });

  // Истечение временных аблативных слоёв (expiresRound) при переходе боя на следующий раунд
  hooks.on("updateCombat", async (combat, changed) => {
    if (!isActiveGM() || !combat?.started) return;
    if (!Object.prototype.hasOwnProperty.call(changed || {}, "round")) return;
    const nextRound = Number(combat.round);
    if (!Number.isFinite(nextRound)) return;
    const cid = String(combat.id || "default");
    const prevRound = _lastCombatRound.get(cid) ?? 0;
    _lastCombatRound.set(cid, nextRound);
    if (nextRound <= prevRound) return;

    const seen = new Set();
    const list = Array.isArray(combat.combatants)
      ? combat.combatants
      : (combat.combatants?.contents || [...(combat.combatants || [])]);
    for (const cb of list) {
      const actor = cb?.actor;
      if (!actor) continue;
      const key = actorInstanceKey(actor);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      if (getAblativeLayers(actor).some(l => l.expiresRound !== null)) {
        await expireAblativeLayers(actor, nextRound);
      }
    }
  });

  hooks.on("deleteCombat", (combat) => {
    if (combat?.id) _lastCombatRound.delete(String(combat.id));
  });
}
