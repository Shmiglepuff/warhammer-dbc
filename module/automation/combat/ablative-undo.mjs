// module/automation/combat/ablative-undo.mjs
// Временные аблативные слои Ран (флаг + ActiveEffect) и кольцевой буфер снимков отката урона (Undo Damage).
// Поддерживает нативную интеграцию в damage.mjs, упреждающий capture-перехват (для тестов/совместимости)
// и фоллбэк preUpdateActor для ручных правок на листе.

import {
  NS,
  MODULE_ID,
  LEGACY_MODULE_ID,
  esc,
  actorItems,
  getFlag,
  setFlag,
  getAutoFlag,
  getSetting,
  isActiveGM,
  postChatCard
} from "../core/utils.mjs";

export const MAX_UNDO_SNAPSHOTS = 10;

const FLAG_ABLATIVE = "ablativeLayers";
const FLAG_AE_USED = "aeAblativeUsed";
const FLAG_UNDO = "damageUndo";
const FLAG_LAST_ABLATIVE_EVENT = "lastAblativeEvent";

const LOCATION_TO_ARMOR = Object.freeze({
  "Голова": "head",
  "Торс": "body",
  "П. Рука": "rightArm",
  "Л. Рука": "leftArm",
  "Рука": "rightArm",
  "П. Нога": "rightLeg",
  "Л. Нога": "leftLeg",
  "Нога": "rightLeg",
  "Сочленение / Шея": "head",
  "Глаз (Голова)": "head"
});

/** Кэш снимков между preUpdateActor и updateActor / createChatMessage для точной корреляции undoRef. */
const _pendingPreUpdate = new Map();
const _recentSnapshots = [];
const MAX_RECENT_CACHE = 40;

/** Сгенерировать компактный уникальный идентификатор без браузерных зависимостей. */
function generateId(prefix = "whu") {
  if (typeof globalThis.foundry?.utils?.randomID === "function") {
    return `${prefix}-${globalThis.foundry.utils.randomID(8)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Прочитать числовое значение из плоского или вложенного объекта изменений. */
function readChangeValue(changes, dotPath) {
  if (!changes || typeof changes !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(changes, dotPath)) {
    return changes[dotPath];
  }
  const parts = dotPath.split(".");
  let cur = changes;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, p)) {
      return undefined;
    }
    cur = cur[p];
  }
  return cur;
}

/** Записать значение в объект изменений, сохраняя плоский или вложенный стиль без смешивания. */
function writeChangeValue(changes, dotPath, value) {
  if (!changes || typeof changes !== "object") return;
  const keys = Object.keys(changes);
  const rootKey = dotPath.split(".")[0];
  const hasFlatKeys = keys.some(k => k.includes("."));
  const hasNestedRoot = Object.prototype.hasOwnProperty.call(changes, rootKey)
    && changes[rootKey] != null
    && typeof changes[rootKey] === "object";
  if (Object.prototype.hasOwnProperty.call(changes, dotPath) || (hasFlatKeys && !hasNestedRoot)) {
    changes[dotPath] = value;
    return;
  }
  if (typeof globalThis.foundry?.utils?.setProperty === "function") {
    globalThis.foundry.utils.setProperty(changes, dotPath, value);
    return;
  }
  const parts = dotPath.split(".");
  let cur = changes;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

/** Нормализовать один аблативный слой. */
function normalizeLayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const value = Math.max(0, Math.floor(Number(raw.value) || 0));
  if (value <= 0) return null;
  const max = Math.max(value, Math.floor(Number(raw.max) || value));
  return {
    id: String(raw.id || generateId("abl")),
    label: String(raw.label || "Аблативный слой"),
    value,
    max,
    source: String(raw.source || ""),
    expiresRound: raw.expiresRound != null && Number.isFinite(Number(raw.expiresRound))
      ? Number(raw.expiresRound)
      : null
  };
}

/** Найти Combatant актора в текущем бою (с приоритетом tokenId для несвязанных токенов). */
function findCombatantForActor(actor) {
  const combat = globalThis.game?.combat;
  if (!combat || !actor) return null;
  const tokId = actor.token?.id || actor.getActiveTokens?.()[0]?.id || "";
  if (tokId) {
    const byTok = combat.combatants?.find?.(c => c.tokenId === tokId);
    if (byTok) return byTok;
  }
  return combat.combatants?.find?.(c => c.actorId === actor.id) || null;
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

// ── Временные аблативные слои Ран (флаг + ActiveEffect) ─────────────────────

/** Получить активные (value > 0) временные аблативные слои актора из флага. */
export function getAblativeLayers(actor) {
  const raw = getAutoFlag(actor, FLAG_ABLATIVE);
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    const norm = normalizeLayer(entry);
    if (norm) out.push(norm);
  }
  return out;
}

/**
 * Рассчитать оставшийся пул аблативных Ран от ActiveEffect (`system.wda.aeAblative` / `system.wounds.ablative`)
 * за вычетом уже потраченного трекера `aeAblativeUsed`.
 */
export function getAeAblativeRemaining(actor) {
  if (!actor || typeof actor !== "object") {
    return { aeRaw: 0, aeUsed: 0, aeRemaining: 0 };
  }
  const layersSum = getAblativeLayers(actor).reduce((sum, l) => sum + l.value, 0);
  let aeRaw = 0;
  if (actor.system?.wda?.aeAblative !== undefined && actor.system?.wda?.aeAblative !== null) {
    aeRaw = Math.max(0, Math.floor(Number(actor.system.wda.aeAblative) || 0));
  } else if (actor.system?.wounds?.ablative !== undefined && actor.system?.wounds?.ablative !== null) {
    aeRaw = Math.max(0, Math.floor(Number(actor.system.wounds.ablative) || 0) - layersSum);
  }
  const aeUsed = Math.max(0, Math.floor(Number(getAutoFlag(actor, FLAG_AE_USED)) || 0));
  return {
    aeRaw,
    aeUsed,
    aeRemaining: Math.max(0, aeRaw - aeUsed)
  };
}

/** Суммарный запас временных аблативных Ран актора (слои + ActiveEffect) или массива слоёв. */
export function totalAblativeWounds(actorOrLayers) {
  if (Array.isArray(actorOrLayers)) {
    return actorOrLayers.map(normalizeLayer).filter(Boolean).reduce((sum, l) => sum + l.value, 0);
  }
  const layersSum = getAblativeLayers(actorOrLayers).reduce((sum, l) => sum + l.value, 0);
  const { aeRemaining } = getAeAblativeRemaining(actorOrLayers);
  return layersSum + aeRemaining;
}

/**
 * Добавить или обновить временный аблативный слой на акторе.
 * Если слой с таким `id` уже существует — заменяет его; иначе добавляет в конец очереди (FIFO).
 */
export async function addAblativeLayer(actor, { label = "Аблативный щит", value = 0, source = "", id = null, expiresRound = null } = {}) {
  const amount = Math.max(0, Math.floor(Number(value) || 0));
  if (!actor || amount <= 0) {
    return { layer: null, layers: getAblativeLayers(actor), total: totalAblativeWounds(actor) };
  }
  const existing = getAblativeLayers(actor);
  const layer = {
    id: id ? String(id) : generateId("abl"),
    label: String(label || "Аблативный щит"),
    value: amount,
    max: amount,
    source: String(source || ""),
    expiresRound: expiresRound != null && Number.isFinite(Number(expiresRound))
      ? Number(expiresRound)
      : null
  };
  const idx = existing.findIndex(l => l.id === layer.id);
  const next = idx >= 0
    ? existing.map((l, i) => (i === idx ? layer : l))
    : [...existing, layer];
  await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, next);
  return { layer, layers: next, total: totalAblativeWounds(actor) };
}

/** Удалить аблативный слой по id. */
export async function removeAblativeLayer(actor, id) {
  if (!actor || !id) return getAblativeLayers(actor);
  const next = getAblativeLayers(actor).filter(l => l.id !== String(id));
  await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, next);
  return next;
}

/** Удалить истёкшие по номеру раунда аблативные слои. */
export async function expireAblativeLayers(actor, currentRound) {
  const roundNum = Number(currentRound);
  if (!actor || !Number.isFinite(roundNum)) return { expired: [], nextLayers: getAblativeLayers(actor) };
  const cur = getAblativeLayers(actor);
  const expired = [];
  const nextLayers = [];
  for (const layer of cur) {
    if (layer.expiresRound !== null && roundNum >= layer.expiresRound) {
      expired.push(layer);
    } else {
      nextLayers.push(layer);
    }
  }
  if (expired.length > 0) {
    await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, nextLayers);
  }
  return { expired, nextLayers };
}

/**
 * Чистая функция поглощения входящего урона временными аблативными слоями (FIFO).
 * Пустые слои (value === 0) автоматически удаляются.
 * @param {Array<object>} layers
 * @param {number} incomingDamage
 * @returns {{ remainingDamage: number, absorbed: number, nextLayers: Array<object>, log: string[], details: Array<object> }}
 */
export function consumeAblativeLayers(layers = [], incomingDamage = 0) {
  const dmg = Math.max(0, Math.floor(Number(incomingDamage) || 0));
  const clean = (Array.isArray(layers) ? layers : []).map(normalizeLayer).filter(Boolean);
  if (dmg <= 0 || clean.length === 0) {
    return {
      remainingDamage: dmg,
      absorbed: 0,
      nextLayers: clean.map(l => ({ ...l })),
      log: [],
      details: []
    };
  }

  let remaining = dmg;
  let absorbed = 0;
  const nextLayers = [];
  const log = [];
  const details = [];

  for (const layer of clean) {
    if (remaining <= 0) {
      nextLayers.push({ ...layer });
      continue;
    }
    const take = Math.min(layer.value, remaining);
    const after = layer.value - take;
    remaining -= take;
    absorbed += take;

    const depleted = after <= 0;
    details.push({
      id: layer.id,
      label: layer.label,
      before: layer.value,
      after,
      absorbed: take,
      depleted
    });
    log.push(
      depleted
        ? `${layer.label}: поглощено ${take} (${layer.value} → 0, истощён)`
        : `${layer.label}: поглощено ${take} (${layer.value} → ${after}/${layer.max})`
    );
    if (!depleted) {
      nextLayers.push({ ...layer, value: after });
    }
  }

  return { remainingDamage: remaining, absorbed, nextLayers, log, details };
}

/**
 * Чистое поглощение входящего урона ВСЕМИ временными аблативными пулами актора:
 * сначала FIFO-слои `ablativeLayers`, затем остаток ActiveEffect-пула (`system.wounds.ablative` − `aeAblativeUsed`).
 */
export function consumeAllAblativePools(actor, incomingDamage = 0) {
  const dmg = Math.max(0, Math.floor(Number(incomingDamage) || 0));
  const curLayers = getAblativeLayers(actor);
  const { aeRaw, aeUsed, aeRemaining } = getAeAblativeRemaining(actor);

  const layerRes = consumeAblativeLayers(curLayers, dmg);
  let remaining = layerRes.remainingDamage;
  let absorbedFromAE = 0;
  let nextAeUsed = aeUsed;
  const log = [...layerRes.log];
  const details = [...layerRes.details];

  if (remaining > 0 && aeRemaining > 0) {
    const takeAE = Math.min(aeRemaining, remaining);
    const afterAE = aeRemaining - takeAE;
    remaining -= takeAE;
    absorbedFromAE = takeAE;
    nextAeUsed = aeUsed + takeAE;
    details.push({
      id: "ae-ablative",
      label: "ActiveEffect (аблативные Раны)",
      before: aeRemaining,
      after: afterAE,
      absorbed: takeAE,
      depleted: afterAE <= 0
    });
    log.push(
      afterAE <= 0
        ? `ActiveEffect (аблативные Раны): поглощено ${takeAE} (${aeRemaining} → 0, истощён)`
        : `ActiveEffect (аблативные Раны): поглощено ${takeAE} (${aeRemaining} → ${afterAE}/${aeRaw})`
    );
  }

  return {
    remainingDamage: remaining,
    absorbed: layerRes.absorbed + absorbedFromAE,
    absorbedFromLayers: layerRes.absorbed,
    absorbedFromAE,
    nextLayers: layerRes.nextLayers,
    prevAeUsed: aeUsed,
    nextAeUsed,
    prevAeRemaining: aeRemaining,
    nextAeRemaining: aeRemaining - absorbedFromAE,
    log,
    details
  };
}

// ── Кольцевой буфер снимков отката урона (Undo Damage) ───────────────────────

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
  return {
    wounds: Number(sys.wounds?.value) || 0,
    critical: Number(sys.wounds?.critical) || 0,
    fatigue: Number(sys.fatigue?.value) || 0,
    conditions: {
      stunned: Boolean(c.stunned),
      stunnedRounds: Number(c.stunnedRounds) || 0,
      blinded: Boolean(c.blinded),
      blindedRounds: Number(c.blindedRounds) || 0,
      bleeding: Boolean(c.bleeding),
      haemorrhaging: Boolean(c.haemorrhaging),
      haemorrhagingLevel: Number(c.haemorrhagingLevel) || 0,
      burning: Boolean(c.burning),
      prone: Boolean(c.prone),
      unconscious: Boolean(c.unconscious)
    },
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
  return getPendingSnapshot(actor?.uuid || actor?.id) || null;
}

/** Прочитать кэшированный pre-update снимок по id/uuid актора. */
export function getPendingSnapshot(actorKey) {
  if (!actorKey) return null;
  return _pendingPreUpdate.get(String(actorKey))?.snapshot || null;
}

/** Сформировать новую запись снимка и обновлённый кольцевой массив (макс. MAX_UNDO_SNAPSHOTS). */
export function appendSnapshotRing(existingList, snapshot, meta = {}) {
  const list = Array.isArray(existingList) ? existingList : [];
  const entry = {
    id: String(meta.id || generateId("undo")),
    wounds: Number(snapshot?.wounds) || 0,
    critical: Number(snapshot?.critical) || 0,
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

/** Извлечь (и удалить из буфера) конкретный снимок по id либо самый свежий снимок. */
export async function popDamageSnapshot(actor, snapshotId = null) {
  if (!actor) return null;
  const cur = getDamageSnapshots(actor);
  if (cur.length === 0) return null;
  let idx = cur.length - 1;
  if (snapshotId) {
    idx = cur.findIndex(s => s.id === String(snapshotId));
    if (idx < 0) return null;
  }
  const [removed] = cur.splice(idx, 1);
  await setFlag(actor, MODULE_ID, FLAG_UNDO, cur);
  return removed || null;
}

/**
 * Восстановить состояние актора из снимка ОДНИМ атомарным `actor.update(...)`
 * (включая `ablativeLayers`, `aeAblativeUsed`, снятие статуса `dead` и флага `combatant.defeated`)
 * и опубликовать экранированное подтверждение в чат.
 */
export async function undoDamageFromSnapshot(actor, snapshot, opts = {}) {
  if (!actor || !snapshot) {
    return { ok: false, reason: "Нет снимка для отката урона." };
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
    "system.conditions.stunned": Boolean(cond.stunned),
    "system.conditions.stunnedRounds": Number(cond.stunnedRounds) || 0,
    "system.conditions.blinded": Boolean(cond.blinded),
    "system.conditions.blindedRounds": Number(cond.blindedRounds) || 0,
    "system.conditions.bleeding": Boolean(cond.bleeding),
    "system.conditions.haemorrhaging": Boolean(cond.haemorrhaging),
    "system.conditions.haemorrhagingLevel": Number(cond.haemorrhagingLevel) || 0,
    "system.conditions.burning": Boolean(cond.burning),
    "system.conditions.prone": Boolean(cond.prone),
    "system.conditions.unconscious": Boolean(cond.unconscious),
    [`flags.${MODULE_ID}.${FLAG_ABLATIVE}`]: restoredLayers,
    [`flags.${MODULE_ID}.${FLAG_AE_USED}`]: restoredAeUsed
  };
  if (actor.system?.fatigue || snapshot.fatigue !== undefined) {
    updateData["system.fatigue.value"] = Number(snapshot.fatigue) || 0;
  }

  if (typeof actor.update === "function") {
    await actor.update(updateData, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
  } else {
    // Прямая мутация для plain-объектов в изолированных unit-тестах
    actor.system ??= {};
    actor.system.wounds ??= {};
    actor.system.wounds.value = updateData["system.wounds.value"];
    actor.system.wounds.critical = updateData["system.wounds.critical"];
    if ("system.fatigue.value" in updateData) {
      actor.system.fatigue ??= {};
      actor.system.fatigue.value = updateData["system.fatigue.value"];
    }
    actor.system.conditions ??= {};
    for (const k of Object.keys(cond)) {
      actor.system.conditions[k] = updateData[`system.conditions.${k}`];
    }
    await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, restoredLayers);
    await setFlag(actor, MODULE_ID, FLAG_AE_USED, restoredAeUsed);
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
}

// ── Упреждающий capture-перехват кнопок применения урона (для тестов/совместимости) ─

/** Оценить непоглощённый бронёй/T.b урон из dataset кнопки `.wh-apply-dmg-btn` для цели. */
export function estimateNetDamageForTarget(actor, ds = {}) {
  const helpless = ds.helpless === "1";
  const baseRaw = Math.max(0, Number(ds.damage ?? ds.rawDamage ?? 0) || 0);
  const raw = helpless ? baseRaw * 2 : baseRaw;
  if (raw <= 0) return { raw: 0, soak: 0, netDamage: 0, helpless };

  const sys = actor?.system || {};
  let soak = 0;
  if (ds.distortion === "1") {
    soak = 0;
  } else if (ds.warpSoak === "1") {
    soak = Number(sys.characteristics?.wp?.bonus) || 0;
  } else {
    const locKey = LOCATION_TO_ARMOR[ds.hitLocation] || "body";
    const abs = sys.absorption || {};
    const tb = Number(abs.toughnessBonus ?? sys.characteristics?.t?.bonus ?? 0) || 0;
    const armorAP = abs.armorOnly
      ? (Number(abs.armorOnly[locKey]) || 0)
      : Math.max(0, (Number(abs[locKey]) || 0) - tb);
    const pen = Math.max(0, Number(ds.penetration) || 0);
    const effAP = Math.max(0, armorAP - pen);
    const fieldProt = Number(sys.fieldProtective) || 0;
    soak = effAP + tb + fieldProt;
  }

  let netDamage = Math.max(0, raw - soak);
  if (ds.extreme === "1" && netDamage === 0) netDamage = 1;
  return { raw, soak, netDamage, helpless };
}

/** Определить единственную цель для упреждающего перехвата кнопки урона. */
function resolveSingleDamageTarget(message, opts = {}) {
  if (opts.targetActor) return opts.targetActor;
  const g = globalThis.game;
  const targets = [...(g?.user?.targets ?? [])];
  if (targets.length === 1) return targets[0]?.actor ?? targets[0]?.document?.actor ?? null;
  if (targets.length > 1) return null;

  const stored = getFlag(message, NS, "targets") || [];
  if (stored.length === 1 && typeof globalThis.fromUuidSync === "function") {
    const doc = globalThis.fromUuidSync(stored[0]);
    const a = doc?.actor ?? doc?.object?.actor;
    if (a) return a;
  }
  const controlled = [...(globalThis.canvas?.tokens?.controlled ?? [])];
  if (controlled.length === 1) return controlled[0]?.actor ?? null;
  return null;
}

/**
 * Упреждающий capture-перехват клика по `.wh-apply-dmg-btn` / `.wh-apply-all-btn` / `.wh-apply-all-dmg-btn`.
 */
export function interceptApplyDamageClick(ev, btn, message, opts = {}) {
  const noop = { intercepted: false, fullyAbsorbed: false, absorbed: 0, remainingDamage: 0, promise: null };
  if (!btn || !ev) return noop;
  if (btn.dataset?.wdaAblativeDone === "1") {
    delete btn.dataset.wdaAblativeDone;
    return noop;
  }
  const autoAbsorb = opts.autoAbsorb !== undefined ? Boolean(opts.autoAbsorb) : Boolean(getSetting("autoAbsorbAblative", true));
  if (!autoAbsorb) return noop;

  const targetActor = resolveSingleDamageTarget(message, opts);
  if (!targetActor || ["vehicle", "ship", "horde"].includes(targetActor.type)) return noop;

  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (!opts.skipPermCheck && !isGM && !targetActor.isOwner) return noop;

  const ablTotal = totalAblativeWounds(targetActor);
  if (ablTotal <= 0) return noop;

  const isAllBtn = btn.classList?.contains?.("wh-apply-all-btn") || btn.classList?.contains?.("wh-apply-all-dmg-btn");
  const hitButtons = isAllBtn
    ? [...(opts.cardElement?.querySelectorAll?.(".wh-apply-dmg-btn:not([disabled]):not(.wh-evaded)") || [])]
    : [btn];
  if (hitButtons.length === 0) return noop;

  let simLayers = getAblativeLayers(targetActor);
  let simAeUsed = getAeAblativeRemaining(targetActor).aeUsed;
  const aeRaw = getAeAblativeRemaining(targetActor).aeRaw;
  let totalIncomingNet = 0;
  let totalAbsorbed = 0;
  let totalRemaining = 0;
  const allLogs = [];
  const perBtnAdjust = [];

  for (const hb of hitButtons) {
    const ds = hb.dataset || {};
    const est = estimateNetDamageForTarget(targetActor, ds);
    totalIncomingNet += est.netDamage;
    if (est.netDamage <= 0) {
      perBtnAdjust.push({ hb, absorbed: 0, remaining: 0, fullyAbsorbed: false, origRaw: est.raw, helpless: est.helpless });
      continue;
    }

    const layerRes = consumeAblativeLayers(simLayers, est.netDamage);
    simLayers = layerRes.nextLayers;
    let rem = layerRes.remainingDamage;
    let takeAE = 0;
    const aeLeft = Math.max(0, aeRaw - simAeUsed);
    if (rem > 0 && aeLeft > 0) {
      takeAE = Math.min(aeLeft, rem);
      rem -= takeAE;
      simAeUsed += takeAE;
      allLogs.push(
        aeLeft - takeAE <= 0
          ? `ActiveEffect (аблативные Раны): поглощено ${takeAE} (${aeLeft} → 0, истощён)`
          : `ActiveEffect (аблативные Раны): поглощено ${takeAE} (${aeLeft} → ${aeLeft - takeAE}/${aeRaw})`
      );
    }
    allLogs.push(...layerRes.log);
    const absHere = layerRes.absorbed + takeAE;
    totalAbsorbed += absHere;
    totalRemaining += rem;
    perBtnAdjust.push({
      hb,
      absorbed: absHere,
      remaining: rem,
      fullyAbsorbed: absHere > 0 && rem === 0,
      origBaseRaw: Math.max(0, Number(ds.damage ?? ds.rawDamage ?? 0) || 0),
      helpless: est.helpless
    });
  }

  if (totalAbsorbed <= 0) return noop;

  ev.preventDefault?.();
  ev.stopImmediatePropagation?.();
  ev.stopPropagation?.();

  const fullyAbsorbed = totalRemaining <= 0;
  const snapshot = captureActorDamageState(targetActor);
  const enableUndo = Boolean(getSetting("enableUndoDamage", true));

  const commitPromise = (async () => {
    const upd = {
      [`flags.${MODULE_ID}.${FLAG_ABLATIVE}`]: simLayers,
      [`flags.${MODULE_ID}.${FLAG_AE_USED}`]: simAeUsed
    };
    if (enableUndo) {
      const { entry, next } = appendSnapshotRing(getDamageSnapshots(targetActor), snapshot, {
        reason: `Аблативное поглощение (−${totalAbsorbed})`
      });
      upd[`flags.${MODULE_ID}.${FLAG_UNDO}`] = next;
      registerRecentSnapshot(targetActor, entry);
    }

    if (typeof targetActor.update === "function") {
      await targetActor.update(upd, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
    } else {
      await setFlag(targetActor, MODULE_ID, FLAG_ABLATIVE, simLayers);
      await setFlag(targetActor, MODULE_ID, FLAG_AE_USED, simAeUsed);
      if (upd[`flags.${MODULE_ID}.${FLAG_UNDO}`]) {
        await setFlag(targetActor, MODULE_ID, FLAG_UNDO, upd[`flags.${MODULE_ID}.${FLAG_UNDO}`]);
      }
    }

    for (const adj of perBtnAdjust) {
      if (adj.absorbed <= 0) continue;
      if (adj.fullyAbsorbed) {
        adj.hb.classList?.add?.("wh-applied");
        if (isAllBtn) {
          adj.hb.disabled = true;
          adj.hb.classList?.add?.("wh-evaded");
        }
      } else {
        const rawDelta = adj.helpless ? Math.ceil(adj.absorbed / 2) : adj.absorbed;
        const nextRaw = Math.max(0, adj.origBaseRaw - rawDelta);
        if (adj.hb.dataset) {
          if (adj.hb.dataset.damage !== undefined) adj.hb.dataset.damage = String(nextRaw);
          if (adj.hb.dataset.rawDamage !== undefined) adj.hb.dataset.rawDamage = String(nextRaw);
          if (adj.hb.dataset.damage === undefined && adj.hb.dataset.rawDamage === undefined) {
            adj.hb.dataset.damage = String(nextRaw);
          }
        }
      }
    }

    if (!opts.silent) {
      const remainingPool = totalAblativeWounds(simLayers) + Math.max(0, aeRaw - simAeUsed);
      const lines = [
        ...allLogs.map(l => esc(l)),
        `Входящий чистый урон: <b>${esc(totalIncomingNet)}</b> · Поглощено слоями: <b>${esc(totalAbsorbed)}</b> · Прошло дальше: <b>${esc(totalRemaining)}</b>`,
        fullyAbsorbed
          ? `<span class="roll-success">Урон полностью поглощён аблативными слоями — Раны и критические эффекты не затронуты!</span> (Остаток пула: <b>${esc(remainingPool)}</b>)`
          : `Остаток аблативных Ран: <b>${esc(remainingPool)}</b>`
      ];
      await postChatCard({
        actor: targetActor,
        title: `🛡 Аблативные Раны — ${targetActor.name || "Персонаж"}`,
        lines,
        cls: "wda-ablative-card"
      });
    }

    if (fullyAbsorbed) {
      btn.classList?.add?.("wh-applied");
      if (isAllBtn) btn.disabled = true;
    } else if (opts.redispatch !== false && typeof btn.click === "function") {
      btn.dataset.wdaAblativeDone = "1";
      btn.click();
    }
  })();

  return {
    intercepted: true,
    fullyAbsorbed,
    absorbed: totalAbsorbed,
    remainingDamage: totalRemaining,
    nextLayers: simLayers,
    nextAeUsed: simAeUsed,
    promise: commitPromise
  };
}

// ── Перехват потери Ран аблативными пулами в preUpdateActor (фоллбэк ручных правок) ─

/**
 * Чистый расчёт перехвата снижения Ран / роста критического урона всеми аблативными пулами (слои + ActiveEffect).
 * Поддерживает как плоские (`"system.wounds.value"`), так и вложенные (`system.wounds.value`) изменения.
 */
export function interceptWoundLossWithAblative(actor, changes) {
  const curWounds = Number(actor?.system?.wounds?.value) || 0;
  const curCritical = Number(actor?.system?.wounds?.critical) || 0;

  const rawNextWounds = readChangeValue(changes, "system.wounds.value");
  const rawNextCritical = readChangeValue(changes, "system.wounds.critical");

  const nextWounds = rawNextWounds !== undefined ? (Number(rawNextWounds) || 0) : curWounds;
  const nextCritical = rawNextCritical !== undefined ? (Number(rawNextCritical) || 0) : curCritical;

  const woundDrop = Math.max(0, curWounds - nextWounds);
  const critGain = Math.max(0, nextCritical - curCritical);
  const incomingLoss = woundDrop + critGain;
  const curLayers = getAblativeLayers(actor);
  const aeInfo = getAeAblativeRemaining(actor);

  if (incomingLoss <= 0) {
    return {
      isDamage: false,
      intercepted: false,
      incomingLoss: 0,
      woundDrop: 0,
      critGain: 0,
      absorbed: 0,
      absorbedFromLayers: 0,
      absorbedFromAE: 0,
      remainingDamage: 0,
      prevWounds: curWounds,
      prevCritical: curCritical,
      origNextWounds: nextWounds,
      origNextCritical: nextCritical,
      nextWounds,
      nextCritical,
      nextLayers: curLayers,
      nextAeUsed: aeInfo.aeUsed,
      log: [],
      details: []
    };
  }

  if (curLayers.length === 0 && aeInfo.aeRemaining <= 0) {
    return {
      isDamage: true,
      intercepted: false,
      incomingLoss,
      woundDrop,
      critGain,
      absorbed: 0,
      absorbedFromLayers: 0,
      absorbedFromAE: 0,
      remainingDamage: incomingLoss,
      prevWounds: curWounds,
      prevCritical: curCritical,
      origNextWounds: nextWounds,
      origNextCritical: nextCritical,
      nextWounds,
      nextCritical,
      nextLayers: [],
      nextAeUsed: aeInfo.aeUsed,
      log: [],
      details: []
    };
  }

  const res = consumeAllAblativePools(actor, incomingLoss);
  let adjWounds = curWounds;
  let adjCritical = curCritical;
  if (curWounds >= res.remainingDamage) {
    adjWounds = curWounds - res.remainingDamage;
  } else {
    const overflow = res.remainingDamage - curWounds;
    adjWounds = 0;
    adjCritical = curCritical + overflow;
  }

  return {
    isDamage: true,
    intercepted: res.absorbed > 0,
    incomingLoss,
    woundDrop,
    critGain,
    absorbed: res.absorbed,
    absorbedFromLayers: res.absorbedFromLayers,
    absorbedFromAE: res.absorbedFromAE,
    remainingDamage: res.remainingDamage,
    prevWounds: curWounds,
    prevCritical: curCritical,
    origNextWounds: nextWounds,
    origNextCritical: nextCritical,
    nextWounds: adjWounds,
    nextCritical: adjCritical,
    nextLayers: res.nextLayers,
    nextAeUsed: res.nextAeUsed,
    log: res.log,
    details: res.details
  };
}

/** Применить результат перехвата аблативными пулами прямо в объект `changes` хука `preUpdateActor`. */
export function applyAblativeInterceptionToChanges(changes, result) {
  if (!changes || !result?.intercepted) return changes;
  writeChangeValue(changes, "system.wounds.value", result.nextWounds);
  if (result.origNextCritical !== result.prevCritical || result.nextCritical !== result.prevCritical) {
    writeChangeValue(changes, "system.wounds.critical", result.nextCritical);
  }
  writeChangeValue(changes, `flags.${MODULE_ID}.${FLAG_ABLATIVE}`, result.nextLayers);
  if (result.absorbedFromAE > 0) {
    writeChangeValue(changes, `flags.${MODULE_ID}.${FLAG_AE_USED}`, result.nextAeUsed);
  }
  writeChangeValue(changes, `flags.${MODULE_ID}.${FLAG_LAST_ABLATIVE_EVENT}`, {
    ts: Date.now(),
    incomingLoss: result.incomingLoss,
    absorbed: result.absorbed,
    remainingDamage: result.remainingDamage,
    prevWounds: result.prevWounds,
    nextWounds: result.nextWounds,
    prevCritical: result.prevCritical,
    nextCritical: result.nextCritical,
    log: result.log
  });
  return changes;
}

/** Зарегистрировать хуки Foundry для авто-снимков Undo Damage и поглощения аблативными пулами при ручных правках. */
export function registerAblativeHooks() {
  if (typeof globalThis.Hooks?.on !== "function") return;

  globalThis.Hooks.on("preUpdateActor", (actor, changes, options, userId) => {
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
      const cachePayload = {
        snapshot: snapshotEntry,
        ablativeResult: autoAbsorb && calc.intercepted ? calc : null,
        ts: Date.now()
      };
      if (actor.uuid) _pendingPreUpdate.set(actor.uuid, cachePayload);
      if (actor.id) _pendingPreUpdate.set(actor.id, cachePayload);
    }
  });

  globalThis.Hooks.on("updateActor", async (actor, changes, options) => {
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
}
