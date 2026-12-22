// module/automation/combat/ablative/layers.mjs
// Временные аблативные слои Ран (флаг + ActiveEffect, включая Item-transferred AE),
// синхронизация aeAblativeUsed и сериализация конкурентных правок слоёв по актору.

import {
  MODULE_ID,
  setFlag,
  getAutoFlag
} from "../../core/utils.mjs";
import {
  canEditActor,
  actorInstanceKey
} from "../../core/actor-access.mjs";
import { computeStandaloneAeAblative } from "../../core/derived/ae-processor.mjs";

export const FLAG_ABLATIVE = "ablativeLayers";
export const FLAG_AE_USED = "aeAblativeUsed";
export const FLAG_UNDO = "damageUndo";
export const FLAG_LAST_ABLATIVE_EVENT = "lastAblativeEvent";

/** Очередь сериализации записей слоёв по ключу актора (защита от гонок add/remove). */
const _layerChains = new Map();

export function enqueueActorLayerOp(actor, fn) {
  const key = actorInstanceKey(actor);
  if (!key) return Promise.resolve().then(fn);
  const prev = _layerChains.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tracked = next.catch(() => {}).finally(() => {
    if (_layerChains.get(key) === tracked) {
      _layerChains.delete(key);
    }
  });
  _layerChains.set(key, tracked);
  return next;
}

/** Сгенерировать компактный уникальный идентификатор без браузерных зависимостей. */
export function generateId(prefix = "whu") {
  if (typeof globalThis.foundry?.utils?.randomID === "function") {
    return `${prefix}-${globalThis.foundry.utils.randomID(8)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Нормализовать один аблативный слой. */
export function normalizeLayer(raw) {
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
    ...(raw.combatId ? { combatId: String(raw.combatId) } : {}),
    expiresRound: raw.expiresRound != null && Number.isFinite(Number(raw.expiresRound))
      ? Number(raw.expiresRound)
      : null
  };
}

export function effectAblativeContribution(effect) {
  if (!effect) return 0;
  const changes = Array.isArray(effect.system?.changes)
    ? effect.system.changes
    : (Array.isArray(effect.changes) ? effect.changes : []);
  let total = 0;
  for (const ch of changes) {
    const k = String(ch?.key || "").trim();
    if (k !== "wda.ablative" && k !== "system.wounds.ablative") continue;
    const val = Number(String(ch.value ?? "").trim().replace(/\u2212/g, "-"));
    if (Number.isFinite(val) && val > 0) total += Math.floor(val);
  }
  return total;
}

export function effectHasAblativeChange(effect) {
  if (!effect) return false;
  const changes = Array.isArray(effect.system?.changes)
    ? effect.system.changes
    : (Array.isArray(effect.changes) ? effect.changes : []);
  return changes.some(ch => {
    const k = String(ch?.key || "").trim();
    return k === "wda.ablative" || k === "system.wounds.ablative";
  });
}

/**
 * Синхронизировать / сбросить `aeAblativeUsed` при удалении, отключении, создании или обновлении
 * ActiveEffect с `wda.ablative` / `system.wounds.ablative`.
 * Использует `computeStandaloneAeAblative` (учитывает AE-режимы и дедупликацию дублирующихся психосил)
 * и сериализуется в `enqueueActorLayerOp`, исключая гонки RMW по `aeAblativeUsed`.
 */
export async function reconcileAeAblativeUsed(actor, { mode = "sync", effect = null } = {}) {
  if (!actor) return 0;
  return enqueueActorLayerOp(actor, async () => {
    const curUsed = Math.max(0, Math.floor(Number(getAutoFlag(actor, FLAG_AE_USED)) || 0));
    if (curUsed <= 0) return 0;

    const activeRaw = Math.max(0, Math.floor(Number(computeStandaloneAeAblative(actor)) || 0));
    const effectVal = effectAblativeContribution(effect);

    let nextUsed = curUsed;
    if (activeRaw <= 0) {
      nextUsed = 0;
    } else if (mode === "deleted" || mode === "disabled") {
      nextUsed = Math.min(curUsed, activeRaw);
    } else if (mode === "created" || mode === "refreshed") {
      // Новый или обновлённый щит даёт полный свежий запас, не сбрасывая износ чужих активных щитов
      const otherRaw = Math.max(0, activeRaw - effectVal);
      nextUsed = Math.min(curUsed, otherRaw);
    } else {
      nextUsed = Math.min(curUsed, activeRaw);
    }

    if (nextUsed !== curUsed) {
      await setFlag(actor, MODULE_ID, FLAG_AE_USED, nextUsed);
    }
    return nextUsed;
  });
}

/** Получить активные (value > 0) временные аблативные слои актора из флага. */
export function getAblativeLayers(actor, includeEndedCombats = false) {
  const raw = getAutoFlag(actor, FLAG_ABLATIVE);
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    const norm = normalizeLayer(entry);
    if (!includeEndedCombats && norm?.combatId && globalThis.game?.combats?.has && !game.combats.has(norm.combatId)) continue;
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
  const aeUsed = aeRaw <= 0
    ? 0
    : Math.max(0, Math.floor(Number(getAutoFlag(actor, FLAG_AE_USED)) || 0));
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
 * Добавить или обновить временный аблативный слой на акторе (с проверкой прав и сериализацией по актору).
 * Если слой с таким `id` уже существует — заменяет его; иначе добавляет в конец очереди (FIFO).
 */
export async function addAblativeLayer(actor, { label = "Аблативный щит", value = 0, source = "", id = null, expiresRound = null } = {}) {
  const amount = Math.max(0, Math.floor(Number(value) || 0));
  if (!actor || amount <= 0 || !canEditActor(actor)) {
    return { layer: null, layers: getAblativeLayers(actor), total: totalAblativeWounds(actor) };
  }
  return enqueueActorLayerOp(actor, async () => {
    const existing = getAblativeLayers(actor);
    const layer = {
      id: id ? String(id) : generateId("abl"),
      label: String(label || "Аблативный щит"),
      value: amount,
      max: amount,
      source: String(source || ""),
      ...(expiresRound != null && globalThis.game?.combat?.id ? { combatId: game.combat.id } : {}),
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
  });
}

/** Удалить аблативный слой по id (с проверкой прав и сериализацией по актору). */
export async function removeAblativeLayer(actor, id) {
  if (!actor || !id || !canEditActor(actor)) return getAblativeLayers(actor);
  return enqueueActorLayerOp(actor, async () => {
    const next = getAblativeLayers(actor).filter(l => l.id !== String(id));
    await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, next);
    return next;
  });
}

/** Удалить истёкшие по номеру раунда аблативные слои. */
export async function expireAblativeLayers(actor, currentRound, combatId = null, ending = false) {
  const roundNum = Number(currentRound);
  if (!actor || !Number.isFinite(roundNum) || !canEditActor(actor)) {
    return { expired: [], nextLayers: getAblativeLayers(actor) };
  }
  return enqueueActorLayerOp(actor, async () => {
    const cur = getAblativeLayers(actor, ending);
    const expired = [];
    const nextLayers = [];
    for (const layer of cur) {
      const own = !combatId || !layer.combatId || layer.combatId === combatId;
      if (own && layer.expiresRound !== null && (ending || roundNum >= layer.expiresRound)) {
        expired.push(layer);
      } else {
        nextLayers.push(layer);
      }
    }
    if (expired.length > 0) {
      await setFlag(actor, MODULE_ID, FLAG_ABLATIVE, nextLayers);
    }
    return { expired, nextLayers };
  });
}

/**
 * Чистая функция поглощения входящего урона временными аблативными слоями (FIFO).
 * Пустые слои (value === 0) автоматически удаляются.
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
