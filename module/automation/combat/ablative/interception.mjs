// module/automation/combat/ablative/interception.mjs
// Расчёт перехвата потерь Ран в preUpdateActor (для ручных правок листа) и чистые утилиты чтения/записи.
// Устаревший DOM-перехват кликов по кнопкам урона отключён: поглощение урона от карточек
// выполняется атомарно через registerAblativeDamageConsumer в ablative/hooks.mjs.

import { MODULE_ID } from "../../core/utils.mjs";
import {
  FLAG_ABLATIVE,
  FLAG_AE_USED,
  FLAG_LAST_ABLATIVE_EVENT,
  getAblativeLayers,
  getAeAblativeRemaining,
  consumeAllAblativePools
} from "./layers.mjs";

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

/** Прочитать значение из плоского или вложенного объекта изменений. */
export function readChangeValue(changes, dotPath) {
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
export function writeChangeValue(changes, dotPath, value) {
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

/** Оценить непоглощённый бронёй/T.b урон из dataset кнопки `.wh-apply-dmg-btn` для цели. */
export function estimateNetDamageForTarget(actor, ds = {}) {
  const helpless = ds.helpless === "1";
  const baseRaw = Math.max(0, Number(ds.damage ?? ds.rawDamage ?? 0) || 0);
  const raw = helpless ? baseRaw * 2 : baseRaw;
  if (raw <= 0) return { raw: 0, soak: 0, netDamage: 0, helpless };

  const sys = actor?.system || {};
  let soak = 0;
  if ((Number(ds.distortionRating) || Number(ds.distortion) || 0) > 0) {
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

/**
 * Устаревший no-op хелпер обратной совместимости.
 * DOM-перехват кликов по кнопкам урона отключён в v0.6.2 (см. registerAblativeDamageConsumer).
 */
export function installAblativeChatInterception() {
  return false;
}

/**
 * Устаревший no-op обратной совместимости: вместо мутации DOM dataset кнопок урона
 * аблативное поглощение и единый Undo-снимок выполняются в конвейере applyDamageToActor.
 */
export function interceptApplyDamageClick() {
  return { intercepted: false, fullyAbsorbed: false, absorbed: 0, remainingDamage: 0, promise: null };
}

/**
 * Чистый расчёт перехвата снижения Ран / роста критического урона всеми аблативными пулами (слои + ActiveEffect).
 * Поддерживает как плоские (`"system.wounds.value"`), так и вложенные (`system.wounds.value`) изменения.
 */
export function interceptWoundLossWithAblative(actor, changes) {
  const curWounds = Number(actor?.system?.wounds?.value) || 0;
  const curCritical = Number(actor?.system?.wounds?.critical) || 0;

  const rawNextWounds = readChangeValue(changes, "system.wounds.value");
  const rawNextCritical = readChangeValue(changes, "system.wounds.critical");

  const parseFiniteChange = (raw, fallback) => {
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw === "string" && raw.trim() === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };
  const nextWounds = parseFiniteChange(rawNextWounds, curWounds);
  const nextCritical = parseFiniteChange(rawNextCritical, curCritical);

  const woundDrop = Math.max(0, curWounds - nextWounds);
  const critGain = Math.max(0, nextCritical - curCritical);
  const incomingLoss = woundDrop + critGain;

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
      nextLayers: [],
      nextAeUsed: 0,
      log: [],
      details: []
    };
  }

  const curLayers = getAblativeLayers(actor);
  const aeInfo = getAeAblativeRemaining(actor);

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
  const absorbedCrit = Math.min(critGain, res.absorbed);
  const absorbedWound = Math.min(woundDrop, Math.max(0, res.absorbed - absorbedCrit));
  const adjWounds = Math.max(0, curWounds - (woundDrop - absorbedWound));
  const adjCritical = Math.max(0, curCritical + (critGain - absorbedCrit));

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
