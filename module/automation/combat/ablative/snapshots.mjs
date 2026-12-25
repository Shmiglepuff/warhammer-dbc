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

/** Снять полный снимок состояния Ран, критического урона, Усталости, ресурсов, состояний и аблативных пулов. */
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

  const resources = {};
  if (sys.fate && typeof sys.fate === "object") {
    if (sys.fate.value !== undefined) resources.fateValue = Number(sys.fate.value) || 0;
    if (sys.fate.max !== undefined) resources.fateMax = Number(sys.fate.max) || 0;
    if (sys.fate.burned !== undefined) resources.fateBurned = Number(sys.fate.burned) || 0;
  }
  if (sys.infamyPoints !== undefined) resources.infamyPoints = Number(sys.infamyPoints) || 0;
  if (sys.painPoints !== undefined) resources.painPoints = Number(sys.painPoints) || 0;
  if (sys.deadMight?.value !== undefined) resources.deadMightValue = Number(sys.deadMight.value) || 0;
  if (sys.faithPoints?.value !== undefined) resources.faithPointsValue = Number(sys.faithPoints.value) || 0;
  if (sys.corruption?.value !== undefined) resources.corruptionValue = Number(sys.corruption.value) || 0;
  if (sys.insanity?.value !== undefined) resources.insanityValue = Number(sys.insanity.value) || 0;
  if (sys.dp?.ip !== undefined) resources.dpIp = Number(sys.dp.ip) || 0;
  const faithSpiritUsed = typeof actor?.getFlag === "function"
    ? actor.getFlag(MODULE_ID, "faithSpiritUsed")
    : actor?.flags?.[MODULE_ID]?.faithSpiritUsed;
  const mutAblRaw = typeof actor?.getFlag === "function"
    ? actor.getFlag(MODULE_ID, "mutationAblativeUsed")
    : actor?.flags?.[MODULE_ID]?.mutationAblativeUsed;

  return {
    wounds: Number(sys.wounds?.value) || 0,
    critical: Number(sys.wounds?.critical) || 0,
    firstAidUsed: Boolean(sys.wounds?.firstAidUsed),
    fatigue: Number(sys.fatigue?.value) || 0,
    conditions,
    resources,
    ...(faithSpiritUsed !== undefined ? { faithSpiritUsed: Boolean(faithSpiritUsed) } : {}),
    ...(mutAblRaw !== undefined ? { mutationAblativeUsed: Math.max(0, Math.floor(Number(mutAblRaw) || 0)) } : {}),
    itemSnapshots: [],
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
    ...(snapshot?.resources && typeof snapshot.resources === "object"
      ? { resources: { ...snapshot.resources } }
      : {}),
    ...(snapshot?.removeFaithSpirit ? { removeFaithSpirit: true } : {}),
    ...(snapshot && Object.prototype.hasOwnProperty.call(snapshot, "faithSpiritUsed")
      ? { faithSpiritUsed: Boolean(snapshot.faithSpiritUsed) }
      : {}),
    ...(snapshot && Object.prototype.hasOwnProperty.call(snapshot, "mutationAblativeUsed")
      ? { mutationAblativeUsed: Math.max(0, Math.floor(Number(snapshot.mutationAblativeUsed) || 0)) }
      : {}),
    ...(Array.isArray(snapshot?.itemSnapshots) && snapshot.itemSnapshots.length > 0
      ? { itemSnapshots: snapshot.itemSnapshots.map(it => ({ id: String(it.id || ""), patch: { ...(it.patch || {}) } })).filter(it => it.id) }
      : {}),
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
 * Снять и записать единый снимок отката для любого боевого действия (трата Судьбы/Бесчестия/Боли/ММ,
 * расход патронов/стимуляторов и т.д.). Возвращает `{ entry, undoRef }` для прикрепления к карточке чата.
 */
export async function recordActionUndoSnapshot(actor, meta = {}, extra = {}) {
  if (!actor) return null;
  const snap = captureActorDamageState(actor);
  if (extra.trackFaithSpirit && !Object.hasOwn(snap, "faithSpiritUsed")) snap.removeFaithSpirit = true;
  if (Array.isArray(extra?.itemSnapshots) && extra.itemSnapshots.length > 0) {
    snap.itemSnapshots = extra.itemSnapshots
      .map(it => ({ id: String(it.id || ""), patch: { ...(it.patch || {}) } }))
      .filter(it => it.id);
  }
  const entry = await recordDamageSnapshot(actor, snap, { kind: "action", ...meta });
  if (!entry) return null;
  const actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
  return {
    entry,
    undoRef: { actorUuid, snapshotId: entry.id }
  };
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
    const prevRes = {
      fateValue: actor.system?.fate?.value,
      fateMax: actor.system?.fate?.max,
      fateBurned: actor.system?.fate?.burned,
      infamyPoints: actor.system?.infamyPoints,
      painPoints: actor.system?.painPoints,
      deadMightValue: actor.system?.deadMight?.value,
      faithPointsValue: actor.system?.faithPoints?.value,
      corruptionValue: actor.system?.corruption?.value,
      insanityValue: actor.system?.insanity?.value,
      dpIp: actor.system?.dp?.ip
    };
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

    const res = snapshot.resources || null;
    const restoredResourceNotes = [];
    if (res && typeof res === "object") {
      const RES_MAP = [
        ["fateValue", "system.fate.value", "Очки Судьбы / пул"],
        ["fateMax", "system.fate.max", "Макс. Судьбы"],
        ["fateBurned", "system.fate.burned", "Сожжено Судьбы"],
        ["infamyPoints", "system.infamyPoints", "Очки Бесчестия"],
        ["painPoints", "system.painPoints", "Очки Боли"],
        ["deadMightValue", "system.deadMight.value", "Мёртвое Могущество"],
        ["faithPointsValue", "system.faithPoints.value", "Очки Веры"],
        ["corruptionValue", "system.corruption.value", "Порча"],
        ["insanityValue", "system.insanity.value", "Безумие"],
        ["dpIp", "system.dp.ip", "Очки Бесчестия (ДП)"]
      ];
      for (const [key, path, label] of RES_MAP) {
        if (!Object.prototype.hasOwnProperty.call(res, key) || res[key] === undefined) continue;
        const targetVal = Number(res[key]) || 0;
        const curVal = Number(prevRes[key]);
        if (!Number.isFinite(curVal) || curVal !== targetVal) {
          updateData[path] = targetVal;
          restoredResourceNotes.push(`${label}: <b>${esc(Number.isFinite(curVal) ? curVal : 0)}</b> → <b>${esc(targetVal)}</b>`);
        }
      }
    }
    if (snapshot.removeFaithSpirit) {
      await actor.unsetFlag?.(MODULE_ID, "faithSpiritUsed");
    } else if (Object.prototype.hasOwnProperty.call(snapshot, "faithSpiritUsed")) {
      updateData[`flags.${MODULE_ID}.faithSpiritUsed`] = Boolean(snapshot.faithSpiritUsed);
    }
    if (Object.prototype.hasOwnProperty.call(snapshot, "mutationAblativeUsed")) {
      updateData[`flags.${MODULE_ID}.mutationAblativeUsed`] = Math.max(0, Math.floor(Number(snapshot.mutationAblativeUsed) || 0));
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
      if ("system.fate.value" in updateData) { actor.system.fate ??= {}; actor.system.fate.value = updateData["system.fate.value"]; }
      if ("system.fate.max" in updateData) { actor.system.fate ??= {}; actor.system.fate.max = updateData["system.fate.max"]; }
      if ("system.fate.burned" in updateData) { actor.system.fate ??= {}; actor.system.fate.burned = updateData["system.fate.burned"]; }
      if ("system.infamyPoints" in updateData) actor.system.infamyPoints = updateData["system.infamyPoints"];
      if ("system.painPoints" in updateData) actor.system.painPoints = updateData["system.painPoints"];
      if ("system.deadMight.value" in updateData) { actor.system.deadMight ??= {}; actor.system.deadMight.value = updateData["system.deadMight.value"]; }
      if ("system.faithPoints.value" in updateData) { actor.system.faithPoints ??= {}; actor.system.faithPoints.value = updateData["system.faithPoints.value"]; }
      if ("system.corruption.value" in updateData) { actor.system.corruption ??= {}; actor.system.corruption.value = updateData["system.corruption.value"]; }
      if ("system.insanity.value" in updateData) { actor.system.insanity ??= {}; actor.system.insanity.value = updateData["system.insanity.value"]; }
      if ("system.dp.ip" in updateData) { actor.system.dp ??= {}; actor.system.dp.ip = updateData["system.dp.ip"]; }
      actor.system.conditions ??= {};
      for (const k of Object.keys(cond)) {
        if (`system.conditions.${k}` in updateData) {
          actor.system.conditions[k] = updateData[`system.conditions.${k}`];
        }
      }
      await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, restoredLayers);
      await setFlag(actor, MODULE_ID, FLAG_AE_USED, restoredAeUsed);
      if (`flags.${MODULE_ID}.faithSpiritUsed` in updateData) {
        await setFlag(actor, MODULE_ID, "faithSpiritUsed", updateData[`flags.${MODULE_ID}.faithSpiritUsed`]);
      }
      if (`flags.${MODULE_ID}.mutationAblativeUsed` in updateData) {
        await setFlag(actor, MODULE_ID, "mutationAblativeUsed", updateData[`flags.${MODULE_ID}.mutationAblativeUsed`]);
      }
      if (nextUndoRing !== null) {
        await setFlag(actor, MODULE_ID, FLAG_UNDO, nextUndoRing);
      }
    }

    // Восстанавливаем system.ablative.value на броне и произвольные патчи предметов (патроны/стимуляторы)
    const itemPatchesById = new Map();
    if (Array.isArray(snapshot.armorAblative) && snapshot.armorAblative.length > 0) {
      for (const entry of snapshot.armorAblative) {
        if (!entry?.id) continue;
        const item = actor.items?.get?.(entry.id) ?? actorItems(actor).find(i => i.id === entry.id);
        if (!item) continue;
        const val = Math.max(0, Number(entry.value) || 0);
        const rec = itemPatchesById.get(item.id) || { item, patch: { _id: item.id } };
        rec.patch["system.ablative.value"] = val;
        itemPatchesById.set(item.id, rec);
      }
    }
    let restoredItemsCount = 0;
    if (Array.isArray(snapshot.itemSnapshots) && snapshot.itemSnapshots.length > 0) {
      for (const entry of snapshot.itemSnapshots) {
        if (!entry?.id || !entry.patch || typeof entry.patch !== "object") continue;
        const item = actor.items?.get?.(entry.id) ?? actorItems(actor).find(i => i.id === entry.id);
        if (!item) continue;
        const rec = itemPatchesById.get(item.id) || { item, patch: { _id: item.id } };
        Object.assign(rec.patch, entry.patch);
        itemPatchesById.set(item.id, rec);
        restoredItemsCount++;
      }
    }
    if (itemPatchesById.size > 0) {
      if (typeof actor.updateEmbeddedDocuments === "function") {
        await actor.updateEmbeddedDocuments("Item", [...itemPatchesById.values()].map(v => v.patch));
      } else {
        for (const { item, patch } of itemPatchesById.values()) {
          const clean = { ...patch };
          delete clean._id;
          if (typeof item.update === "function") {
            await item.update(clean);
          } else {
            item.system ??= {};
            for (const [k, v] of Object.entries(clean)) {
              if (k === "system.ablative.value" && item.system.ablative) item.system.ablative.value = v;
              else if (k.startsWith("system.")) {
                const sub = k.slice(7).split(".");
                let curObj = item.system;
                for (let idx = 0; idx < sub.length - 1; idx++) {
                  curObj[sub[idx]] ??= {};
                  curObj = curObj[sub[idx]];
                }
                curObj[sub[sub.length - 1]] = v;
              }
            }
          }
        }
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
    const isResourceKind = snapshot.meta?.kind && snapshot.meta.kind !== "damage";
    const lines = [];
    if (!isResourceKind || prevWounds !== updateData["system.wounds.value"] || prevCritical !== updateData["system.wounds.critical"]) {
      lines.push(
        `Раны: <b>${esc(prevWounds)}</b> → <b>${esc(updateData["system.wounds.value"])}</b>` +
          (prevCritical !== updateData["system.wounds.critical"]
            ? ` · Крит: <b>${esc(prevCritical)}</b> → <b>${esc(updateData["system.wounds.critical"])}</b>`
            : "")
      );
    }
    if (restoredResourceNotes.length > 0) {
      lines.push(restoredResourceNotes.join(" · "));
    }
    if (restoredItemsCount > 0) {
      lines.push(`Восстановлено состояние предметов: <b>${esc(restoredItemsCount)}</b>`);
    }
    lines.push(
      `Восстановлено состояний и Усталость: <b>${esc(snapshot.fatigue ?? 0)}</b>` +
        (restoredAblativeTotal > 0 ? ` · Аблативных Ран: <b>${esc(restoredAblativeTotal)}</b>` : "") +
        (clearedDead || clearedDefeated ? " · Статус «Мёртв»/«Побеждён» снят" : "")
    );

    const cardTitle = snapshot.meta?.undoCardTitle
      || (isResourceKind
        ? `↩ Откат действия — ${actor.name || "Персонаж"}`
        : `↩ Откат урона — ${actor.name || "Персонаж"}`);

    if (!opts.silent) {
      await postChatCard({
        actor,
        title: cardTitle,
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
      restoredResources: restoredResourceNotes,
      restoredItemsCount,
      clearedDead,
      clearedDefeated
    };
    });
  } finally {
    if (lockKey) _undoInFlight.delete(lockKey);
  }
}

/** Откатить последнее записанное боевое действие / урон / трату ресурса для актора (или выделенного токена). */
export async function undoLastCombatAction(actor = null, opts = {}) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.find(t => t?.actor)?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    if (!opts.silent) globalThis.ui?.notifications?.warn?.("Выделите токен персонажа для отката последнего боевого действия.");
    return { ok: false, reason: "Актор не выбран." };
  }
  const snaps = getDamageSnapshots(target);
  const latest = snaps[snaps.length - 1] || null;
  if (!latest) {
    if (!opts.silent) globalThis.ui?.notifications?.info?.(`${target.name}: нет сохранённых снимков для отката.`);
    return { ok: false, reason: "Нет сохранённых снимков для отката." };
  }
  return undoDamageFromSnapshot(target, latest.id, opts);
}
