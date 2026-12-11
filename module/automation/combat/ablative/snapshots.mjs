// module/automation/combat/ablative/snapshots.mjs
// Кольцевой буфер снимков отката урона (Undo Damage), ограниченный TTL-кэш preUpdate
// и атомарный откат состояния актора.

import {
  MODULE_ID,
  esc,
  actorItems,
  setFlag,
  getAutoFlag,
  isActiveGM,
  postChatCard
} from "../../core/utils.mjs";
import {
  canEditActor,
  findCombatantForActor,
  actorInstanceKey
} from "../../core/actor-access.mjs";
import {
  FLAG_ABLATIVE,
  FLAG_AE_USED,
  FLAG_UNDO,
  enqueueActorLayerOp,
  generateId,
  normalizeLayer,
  getAblativeLayers,
  getAeAblativeRemaining,
  totalAblativeWounds
} from "./layers.mjs";

export const MAX_UNDO_SNAPSHOTS = 10;

const MAX_RECENT_CACHE = 40;
const MAX_PENDING_PREUPDATE = 100;
const PENDING_PREUPDATE_TTL_MS = 30000;

/** Кэш снимков между preUpdateActor и updateActor / createChatMessage (строго по UUID, с TTL и капом). */
const _pendingPreUpdate = new Map();
const _recentSnapshots = [];
const _undoInFlight = new Set();

const UNDO_BOOL_CONDITIONS = Object.freeze([
  "bleeding", "haemorrhaging", "stunned", "fatigued", "poisoned", "prone",
  "unconscious", "blinded", "deafened", "burning", "radiation", "hallucinogenic",
  "pinned", "crippling", "addicted", "nullField", "frenzied", "helpless", "stupor"
]);

const UNDO_NUM_CONDITIONS = Object.freeze([
  "bleedingLevel", "haemorrhagingLevel", "stunnedRounds", "fatiguedLevel",
  "blindedRounds", "burningLevel", "radiationLevel"
]);

function prunePendingPreUpdate(now = Date.now()) {
  for (const [k, v] of _pendingPreUpdate.entries()) {
    if (!v || (now - (Number(v.ts) || 0)) > PENDING_PREUPDATE_TTL_MS) {
      _pendingPreUpdate.delete(k);
    }
  }
  while (_pendingPreUpdate.size > MAX_PENDING_PREUPDATE) {
    const oldestKey = _pendingPreUpdate.keys().next().value;
    if (oldestKey === undefined) break;
    _pendingPreUpdate.delete(oldestKey);
  }
}

/** Записать кэш preUpdate строго по уникальному ключу экземпляра актора (UUID-приоритет). */
export function setPendingSnapshot(actor, payload) {
  const key = actorInstanceKey(actor);
  if (!key || !payload) return;
  const now = Date.now();
  prunePendingPreUpdate(now);
  // Обновляем порядок вставки (LRU)
  _pendingPreUpdate.delete(key);
  _pendingPreUpdate.set(key, { ...payload, ts: Number(payload.ts) || now });
  if (_pendingPreUpdate.size > MAX_PENDING_PREUPDATE) {
    prunePendingPreUpdate(now);
  }
}

/** Прочитать кэшированный pre-update снимок по UUID/ключу актора. */
export function getPendingSnapshot(actorKey) {
  if (!actorKey) return null;
  const key = String(actorKey).trim();
  if (!key) return null;
  const entry = _pendingPreUpdate.get(key);
  if (!entry) return null;
  if ((Date.now() - (Number(entry.ts) || 0)) > PENDING_PREUPDATE_TTL_MS) {
    _pendingPreUpdate.delete(key);
    return null;
  }
  return entry.snapshot || null;
}

/** Записать недавний снимок в оперативный буфер корреляции карточек чата. */
export function registerRecentSnapshot(actor, entry) {
  if (!actor || !entry?.id) return;
  const rec = {
    actorUuid: actor.uuid || (actor.id ? `Actor.${actor.id}` : ""),
    actorId: actor.id || "",
    actorName: actor.name || "",
    snapshotId: entry.id,
    ts: entry.ts || Date.now(),
    claimed: false
  };
  _recentSnapshots.push(rec);
  if (_recentSnapshots.length > MAX_RECENT_CACHE) {
    _recentSnapshots.splice(0, _recentSnapshots.length - MAX_RECENT_CACHE);
  }
}

/** Получить копию списка недавних снимков (для корреляции с карточкой урона). */
export function getRecentSnapshots() {
  return _recentSnapshots;
}

/** Найти и пометить как привязанный недавний снимок по имени актора и окну времени. */
export function claimRecentSnapshotByName(actorName, maxAgeMs = 15000) {
  const needle = String(actorName || "").trim();
  if (!needle) return null;
  const now = Date.now();
  for (let i = _recentSnapshots.length - 1; i >= 0; i--) {
    const rec = _recentSnapshots[i];
    if (rec.claimed) continue;
    if (now - rec.ts > maxAgeMs) continue;
    if (rec.actorName === needle) {
      rec.claimed = true;
      return { actorUuid: rec.actorUuid, actorId: rec.actorId, snapshotId: rec.snapshotId };
    }
  }
  return null;
}

/** Очистить кэш недавних снимков (для тестов). */
export function clearRecentSnapshots() {
  _recentSnapshots.length = 0;
  _pendingPreUpdate.clear();
}

/** Снять полный снимок состояния Ран, критического урона, Усталости, состояний и аблативных пулов. */
export function captureActorDamageState(actor) {
  const sys = actor?.system || {};
  const c = sys.conditions || {};
  const cb = findCombatantForActor(actor);
  const armorAblative = [];
  for (const it of actorItems(actor)) {
    if (it?.type === "armor" && it.system?.ablative && it.system.ablative.value !== undefined) {
      armorAblative.push({ id: String(it.id || ""), value: Math.max(0, Number(it.system.ablative.value) || 0) });
    }
  }
  const conditions = {};
  for (const k of UNDO_BOOL_CONDITIONS) conditions[k] = Boolean(c[k]);
  for (const k of UNDO_NUM_CONDITIONS) conditions[k] = Number(c[k]) || 0;
  return {
    wounds: Number(sys.wounds?.value) || 0,
    critical: Number(sys.wounds?.critical) || 0,
    firstAidUsed: Boolean(sys.wounds?.firstAidUsed),
    fatigue: Number(sys.fatigue?.value) || 0,
    conditions,
    ablativeLayers: getAblativeLayers(actor).map(l => ({ ...l })),
    aeAblativeUsed: Math.max(0, Math.floor(Number(getAutoFlag(actor, FLAG_AE_USED)) || 0)),
    armorAblative,
    wasDead: Boolean(actor?.statuses?.has?.("dead")),
    wasDefeated: Boolean(cb?.defeated),
    ts: Date.now()
  };
}

/** Получить все сохранённые снимки урона на акторе. */
export function getDamageSnapshots(actor) {
  const raw = getAutoFlag(actor, FLAG_UNDO);
  return Array.isArray(raw) ? raw.map(s => ({ ...s })) : [];
}

/** Получить последний снимок урона на акторе (или из кэша preUpdate). */
export function getLatestDamageSnapshot(actor) {
  const list = getDamageSnapshots(actor);
  if (list.length > 0) return list[list.length - 1];
  return getPendingSnapshot(actorInstanceKey(actor)) || null;
}

/** Сформировать новую запись снимка и обновлённый кольцевой массив (макс. MAX_UNDO_SNAPSHOTS). */
export function appendSnapshotRing(existingList, snapshot, meta = {}) {
  const list = Array.isArray(existingList) ? existingList : [];
  const entry = {
    id: String(meta.id || generateId("undo")),
    wounds: Number(snapshot?.wounds) || 0,
    critical: Number(snapshot?.critical) || 0,
    ...(snapshot && Object.prototype.hasOwnProperty.call(snapshot, "firstAidUsed")
      ? { firstAidUsed: Boolean(snapshot.firstAidUsed) }
      : {}),
    fatigue: Number(snapshot?.fatigue) || 0,
    conditions: { ...(snapshot?.conditions || {}) },
    ablativeLayers: Array.isArray(snapshot?.ablativeLayers)
      ? snapshot.ablativeLayers.map(l => ({ ...l }))
      : [],
    aeAblativeUsed: Math.max(0, Math.floor(Number(snapshot?.aeAblativeUsed) || 0)),
    armorAblative: Array.isArray(snapshot?.armorAblative)
      ? snapshot.armorAblative.map(a => ({ id: String(a.id || ""), value: Math.max(0, Number(a.value) || 0) }))
      : [],
    wasDead: Boolean(snapshot?.wasDead),
    wasDefeated: Boolean(snapshot?.wasDefeated),
    ts: Number(snapshot?.ts) || Date.now(),
    meta: { ...meta }
  };
  const next = [...list, entry].slice(-MAX_UNDO_SNAPSHOTS);
  return { entry, next };
}

/** Записать снимок состояния урона в кольцевой буфер флага актора (макс. 10 записей). */
export async function recordDamageSnapshot(actor, snapshot, meta = {}, opts = {}) {
  if (!actor || !snapshot) return null;
  const cur = getDamageSnapshots(actor);
  const { entry, next } = appendSnapshotRing(cur, snapshot, meta);
  if (opts.commit !== false) {
    await setFlag(actor, MODULE_ID, FLAG_UNDO, next);
    registerRecentSnapshot(actor, entry);
  }
  return opts.returnRing ? { entry, next } : entry;
}

/**
 * Извлечь (и удалить из буфера вместе со всеми более поздними снимками) конкретный снимок по id либо самый свежий.
 * Усечение более поздних снимков предотвращает скачок Ран вниз при внеочередном откате.
 */
export async function popDamageSnapshot(actor, snapshotId = null, opts = {}) {
  if (!actor || !canEditActor(actor)) return null;
  const cur = getDamageSnapshots(actor);
  if (cur.length === 0) return null;
  let idx = cur.length - 1;
  if (snapshotId) {
    idx = cur.findIndex(s => s.id === String(snapshotId));
    if (idx < 0) return null;
  }
  const removed = cur[idx];
  const nextRing = cur.slice(0, idx);
  if (opts.commit !== false) {
    await setFlag(actor, MODULE_ID, FLAG_UNDO, nextRing);
  }
  return opts.returnRing ? { snapshot: removed || null, nextRing } : (removed || null);
}

/**
 * Восстановить состояние актора из снимка ОДНИМ атомарным `actor.update(...)`
 * (включая удаление/усечение `damageUndo`, `ablativeLayers`, `aeAblativeUsed`, `firstAidUsed`,
 * все состояния, снятие статуса `dead` и флага `combatant.defeated`)
 * и опубликовать экранированное подтверждение в чат.
 */
export async function undoDamageFromSnapshot(actor, snapshotOrId, opts = {}) {
  if (!actor || !snapshotOrId) {
    return { ok: false, reason: "Нет снимка для отката урона." };
  }
  if (!canEditActor(actor)) {
    return { ok: false, reason: "Нет прав на откат урона для этого актора." };
  }

  const lockKey = actorInstanceKey(actor);
  if (lockKey && _undoInFlight.has(lockKey)) {
    return { ok: false, reason: "Откат урона уже выполняется." };
  }
  if (lockKey) _undoInFlight.add(lockKey);

  try {
    return await enqueueActorLayerOp(actor, async () => {
    let snapshot = null;
    let nextUndoRing = null;

    if (typeof snapshotOrId === "string" || opts.atomicPop === true) {
      const targetId = typeof snapshotOrId === "string" ? snapshotOrId : snapshotOrId.id;
      const cur = getDamageSnapshots(actor);
      const idx = targetId ? cur.findIndex(s => s.id === String(targetId)) : (cur.length - 1);
      if (idx < 0) {
        return { ok: false, alreadyUsed: true, reason: "Снимок уже использован." };
      }
      snapshot = cur[idx];
      nextUndoRing = cur.slice(0, idx);
    } else {
      snapshot = snapshotOrId;
      if (snapshot.id && opts.removeFromRing !== false) {
        const cur = getDamageSnapshots(actor);
        const idx = cur.findIndex(s => s.id === String(snapshot.id));
        if (idx >= 0) {
          nextUndoRing = cur.slice(0, idx);
        }
      }
    }

    const prevWounds = Number(actor.system?.wounds?.value) || 0;
    const prevCritical = Number(actor.system?.wounds?.critical) || 0;
    const cond = snapshot.conditions || {};
    const restoredLayers = Array.isArray(snapshot.ablativeLayers)
      ? snapshot.ablativeLayers.map(normalizeLayer).filter(Boolean)
      : [];
    const restoredAeUsed = Math.max(0, Math.floor(Number(snapshot.aeAblativeUsed) || 0));

    const updateData = {
      "system.wounds.value": Number(snapshot.wounds) || 0,
      "system.wounds.critical": Number(snapshot.critical) || 0,
      [`flags.${MODULE_ID}.${FLAG_ABLATIVE}`]: restoredLayers,
      [`flags.${MODULE_ID}.${FLAG_AE_USED}`]: restoredAeUsed
    };
    if (Object.prototype.hasOwnProperty.call(snapshot, "firstAidUsed")) {
      updateData["system.wounds.firstAidUsed"] = Boolean(snapshot.firstAidUsed);
    }
    for (const k of UNDO_BOOL_CONDITIONS) {
      if (Object.prototype.hasOwnProperty.call(cond, k) || ["stunned", "blinded", "bleeding", "haemorrhaging", "burning", "prone", "unconscious"].includes(k)) {
        updateData[`system.conditions.${k}`] = Boolean(cond[k]);
      }
    }
    for (const k of UNDO_NUM_CONDITIONS) {
      if (Object.prototype.hasOwnProperty.call(cond, k) || ["stunnedRounds", "blindedRounds", "haemorrhagingLevel"].includes(k)) {
        updateData[`system.conditions.${k}`] = Number(cond[k]) || 0;
      }
    }
    if (actor.system?.fatigue || snapshot.fatigue !== undefined) {
      updateData["system.fatigue.value"] = Number(snapshot.fatigue) || 0;
    }
    if (nextUndoRing !== null) {
      updateData[`flags.${MODULE_ID}.${FLAG_UNDO}`] = nextUndoRing;
    }

    if (typeof actor.update === "function") {
      await actor.update(updateData, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
    } else {
      actor.system ??= {};
      actor.system.wounds ??= {};
      actor.system.wounds.value = updateData["system.wounds.value"];
      actor.system.wounds.critical = updateData["system.wounds.critical"];
      if ("system.wounds.firstAidUsed" in updateData) {
        actor.system.wounds.firstAidUsed = updateData["system.wounds.firstAidUsed"];
      }
      if ("system.fatigue.value" in updateData) {
        actor.system.fatigue ??= {};
        actor.system.fatigue.value = updateData["system.fatigue.value"];
      }
      actor.system.conditions ??= {};
      for (const k of Object.keys(cond)) {
        if (`system.conditions.${k}` in updateData) {
          actor.system.conditions[k] = updateData[`system.conditions.${k}`];
        }
      }
      await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, restoredLayers);
      await setFlag(actor, MODULE_ID, FLAG_AE_USED, restoredAeUsed);
      if (nextUndoRing !== null) {
        await setFlag(actor, MODULE_ID, FLAG_UNDO, nextUndoRing);
      }
    }

    // Восстанавливаем system.ablative.value на модифицированных предметах брони
    if (Array.isArray(snapshot.armorAblative) && snapshot.armorAblative.length > 0) {
      const itemPatches = [];
      for (const entry of snapshot.armorAblative) {
        if (!entry?.id) continue;
        const item = actor.items?.get?.(entry.id) ?? actorItems(actor).find(i => i.id === entry.id);
        if (!item) continue;
        const val = Math.max(0, Number(entry.value) || 0);
        if (typeof actor.updateEmbeddedDocuments === "function") {
          itemPatches.push({ _id: item.id, "system.ablative.value": val });
        } else if (typeof item.update === "function") {
          await item.update({ "system.ablative.value": val });
        } else if (item.system?.ablative) {
          item.system.ablative.value = val;
        }
      }
      if (itemPatches.length > 0) {
        await actor.updateEmbeddedDocuments("Item", itemPatches);
      }
    }

    // Снимаем статус "dead" и флаг combatant.defeated, если до урона актор был жив
    let clearedDead = false;
    let clearedDefeated = false;
    if (!snapshot.wasDead && actor.statuses?.has?.("dead") && typeof actor.toggleStatusEffect === "function") {
      await actor.toggleStatusEffect("dead", { active: false });
      clearedDead = true;
    }
    const cb = opts.combatant || findCombatantForActor(actor);
    if (cb && cb.defeated && !snapshot.wasDefeated && typeof cb.update === "function") {
      if (isActiveGM() || cb.isOwner) {
        await cb.update({ defeated: false });
        clearedDefeated = true;
      }
    }

    const restoredAblativeTotal = totalAblativeWounds(restoredLayers)
      + Math.max(0, getAeAblativeRemaining(actor).aeRaw - restoredAeUsed);
    const lines = [
      `Раны: <b>${esc(prevWounds)}</b> → <b>${esc(updateData["system.wounds.value"])}</b>` +
        (prevCritical !== updateData["system.wounds.critical"]
          ? ` · Крит: <b>${esc(prevCritical)}</b> → <b>${esc(updateData["system.wounds.critical"])}</b>`
          : ""),
      `Восстановлено состояний и Усталость: <b>${esc(snapshot.fatigue ?? 0)}</b>` +
        (restoredAblativeTotal > 0 ? ` · Аблативных Ран: <b>${esc(restoredAblativeTotal)}</b>` : "") +
        (clearedDead || clearedDefeated ? " · Статус «Мёртв»/«Побеждён» снят" : "")
    ];

    if (!opts.silent) {
      await postChatCard({
        actor,
        title: `↩ Откат урона — ${actor.name || "Персонаж"}`,
        subtitle: snapshot.meta?.reason ? `Причина: ${esc(snapshot.meta.reason)}` : "",
        lines,
        cls: "wda-undo-card"
      });
    }

    return {
      ok: true,
      restored: snapshot,
      updateData,
      ablativeTotal: restoredAblativeTotal,
      clearedDead,
      clearedDefeated
    };
    });
  } finally {
    if (lockKey) _undoInFlight.delete(lockKey);
  }
}
