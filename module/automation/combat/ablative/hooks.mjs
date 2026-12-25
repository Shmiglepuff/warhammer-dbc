// module/automation/combat/ablative/hooks.mjs
// Идемпотентная регистрация Foundry-хуков для аблативных слоёв, снимков Undo Damage,
// потребителя урона `registerAblativeDamageConsumer` и жизненного цикла ActiveEffect.

import {
  MODULE_ID,
  LEGACY_MODULE_ID,
  esc,
  setFlag,
  getSetting,
  isActiveGM,
  postChatCard
} from "../../core/utils.mjs";
import { actorInstanceKey } from "../../core/actor-access.mjs";
import { registerAblativeDamageConsumer } from "../../../combat/damage.mjs";
import {
  FLAG_ABLATIVE,
  FLAG_AE_USED,
  FLAG_UNDO,
  FLAG_LAST_ABLATIVE_EVENT,
  enqueueActorLayerOp,
  effectHasAblativeChange,
  reconcileAeAblativeUsed,
  getAblativeLayers,
  getAeAblativeRemaining,
  totalAblativeWounds,
  consumeAllAblativePools,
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
 * Атомарный потребитель входящего урона для конвейера `combat/damage`:
 * снимает ОДИН pre-damage Undo-снимок (содержащий И текущие Раны/крит/состояния,
 * И текущие аблативные слои / AE-пул / аблативные Раны брони), списывает аблативные пулы
 * и возвращает `{ absorbed, remaining, undoSnapshotId, log, details }`.
 */
export async function consumeDamageWithAblative({ actor, netDamage, priorCoating = null, hitLocation = "Торс", damageData = {} } = {}) {
  if (!actor || actor.type === "vehicle" || actor.type === "ship" || actor.type === "horde") return null;
  const incoming = Math.max(0, Math.floor(Number(netDamage) || 0));
  const hasArmorAbl = Array.isArray(damageData?.armorAblativeSnapshot) && damageData.armorAblativeSnapshot.length > 0;
  const hasMutAbl = (Number(damageData?.mutationAblativeAbsorbed) || 0) > 0;
  if (incoming <= 0 && !hasArmorAbl && !hasMutAbl && !priorCoating) return null;

  return enqueueActorLayerOp(actor, async () => {
    const enableUndo = Boolean(getSetting("enableUndoDamage", true));
    const autoAbsorb = !damageData?.unsoakable && Boolean(getSetting("autoAbsorbAblative", true));
    const snapshot = enableUndo ? captureActorDamageState(actor) : null;

    if (snapshot && priorCoating?.id) {
      snapshot.itemSnapshots.push({
        id: priorCoating.id,
        patch: { "flags.warhammer-dbc.ablativeDegraded": priorCoating.degraded }
      });
    }
    if (snapshot && Array.isArray(damageData?.armorAblativeSnapshot)) {
      const list = Array.isArray(snapshot.armorAblative) ? snapshot.armorAblative : [];
      for (const entry of damageData.armorAblativeSnapshot) {
        if (!entry?.id) continue;
        const id = String(entry.id);
        const val = Math.max(0, Number(entry.value) || 0);
        const existing = list.find(e => e.id === id);
        if (existing) existing.value = val;
        else list.push({ id, value: val });
      }
      snapshot.armorAblative = list;
    }

    const res = (autoAbsorb && incoming > 0)
      ? consumeAllAblativePools(actor, incoming)
      : {
          absorbed: 0,
          remainingDamage: incoming,
          absorbedFromLayers: 0,
          absorbedFromAE: 0,
          nextLayers: getAblativeLayers(actor),
          nextAeUsed: getAeAblativeRemaining(actor).aeUsed,
          log: [],
          details: []
        };

    const upd = {};
    if (res.absorbed > 0) {
      upd[`flags.${MODULE_ID}.${FLAG_ABLATIVE}`] = res.nextLayers;
      if (res.absorbedFromAE > 0) {
        upd[`flags.${MODULE_ID}.${FLAG_AE_USED}`] = res.nextAeUsed;
      }
    }

    let undoSnapshotId;
    if (enableUndo && snapshot) {
      const srcLabel = String(damageData?.weaponName || hitLocation || "Урон").trim();
      const reason = res.absorbed > 0
        ? (res.remainingDamage > 0
            ? `Урон (${srcLabel}): абл. −${res.absorbed}, далее ${res.remainingDamage}`
            : `Аблативное поглощение (${srcLabel}): −${res.absorbed}`)
        : `Урон (${srcLabel}): ${incoming}`;
      const ring = appendSnapshotRing(getDamageSnapshots(actor), snapshot, {
        reason,
        weaponName: String(damageData?.weaponName || ""),
        attackerName: String(damageData?.attackerName || ""),
        hitLocation: String(hitLocation || "")
      });
      undoSnapshotId = ring.entry.id;
      upd[`flags.${MODULE_ID}.${FLAG_UNDO}`] = ring.next;
      registerRecentSnapshot(actor, ring.entry);
    }

    if (Object.keys(upd).length > 0) {
      if (typeof actor.update === "function") {
        await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
      } else {
        if (res.absorbed > 0) {
          await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, res.nextLayers);
          if (res.absorbedFromAE > 0) {
            await setFlag(actor, MODULE_ID, FLAG_AE_USED, res.nextAeUsed);
          }
        }
        if (upd[`flags.${MODULE_ID}.${FLAG_UNDO}`]) {
          await setFlag(actor, MODULE_ID, FLAG_UNDO, upd[`flags.${MODULE_ID}.${FLAG_UNDO}`]);
        }
      }
    }

    return {
      absorbed: res.absorbed,
      remaining: res.remainingDamage,
      undoSnapshotId,
      log: res.log,
      details: res.details
    };
  });
}

/**
 * Зарегистрировать потребитель урона и хуки Foundry для авто-снимков Undo Damage,
 * поглощения аблативными пулами при ручных правках и синхронизации ActiveEffect / истечения слоёв по раундам.
 * Строго идемпотентна для одного экземпляра `Hooks`.
 */
export function registerAblativeHooks() {
  if (typeof registerAblativeDamageConsumer === "function") {
    registerAblativeDamageConsumer(consumeDamageWithAblative);
  }

  const hooks = globalThis.Hooks;
  if (typeof hooks?.on !== "function") return;
  if (_registeredHooks === hooks) return;
  _registeredHooks = hooks;

  hooks.on("preUpdateActor", (actor, changes, options, userId) => {
    if (!actor || !changes || options?.whSkipUndo || options?.wdaSkipUndo || options?.whUndoSnapshotId) return;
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
        await expireAblativeLayers(actor, nextRound, combat.id);
      }
    }
  });

  hooks.on("deleteCombat", async (combat) => {
    if (combat?.id) _lastCombatRound.delete(String(combat.id));
    if (!isActiveGM() || !combat?.id) return;
    const list = combat.combatants?.contents || [...(combat.combatants || [])];
    const actors = new Set(list.map(c => c.actor).filter(Boolean));
    for (const actor of actors) await expireAblativeLayers(actor, 0, combat.id, true);
  });
}
