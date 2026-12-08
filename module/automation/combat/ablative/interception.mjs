// module/automation/combat/ablative/interception.mjs
// Упреждающий capture-перехват кнопок применения урона и расчёт перехвата потерь Ран в preUpdateActor.

import {
  NS,
  MODULE_ID,
  esc,
  getFlag,
  setFlag,
  getSetting,
  postChatCard
} from "../../core/utils.mjs";
import {
  FLAG_ABLATIVE,
  FLAG_AE_USED,
  FLAG_UNDO,
  FLAG_LAST_ABLATIVE_EVENT,
  getAblativeLayers,
  getAeAblativeRemaining,
  totalAblativeWounds,
  consumeAblativeLayers,
  consumeAllAblativePools
} from "./layers.mjs";
import {
  captureActorDamageState,
  getDamageSnapshots,
  appendSnapshotRing,
  registerRecentSnapshot
} from "./snapshots.mjs";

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
 * НЕ мутирует `btn.dataset.damage` постоянно (при повторной отправке события временно подставляет
 * остаток и немедленно восстанавливает исходный dataset в `finally`).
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
      perBtnAdjust.push({
        hb,
        absorbed: 0,
        remaining: 0,
        fullyAbsorbed: false,
        origBaseRaw: Math.max(0, Number(ds.damage ?? ds.rawDamage ?? 0) || 0),
        helpless: est.helpless
      });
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
    const rawDelta = est.helpless ? Math.floor(absHere / 2) : absHere;
    const origBaseRaw = Math.max(0, Number(ds.damage ?? ds.rawDamage ?? 0) || 0);
    perBtnAdjust.push({
      hb,
      absorbed: absHere,
      remaining: rem,
      fullyAbsorbed: absHere > 0 && rem === 0,
      origBaseRaw,
      nextRaw: Math.max(0, origBaseRaw - rawDelta),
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
      if (adj.absorbed > 0 && adj.fullyAbsorbed) {
        adj.hb.classList?.add?.("wh-applied");
        if (isAllBtn) {
          adj.hb.disabled = true;
          adj.hb.classList?.add?.("wh-evaded");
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
      // Подставляем скорректированный остаток урона ТОЛЬКО на время синхронного click(),
      // а затем восстанавливаем исходные data-атрибуты кнопки в finally.
      const saved = [];
      for (const adj of perBtnAdjust) {
        if (adj.absorbed <= 0 || adj.fullyAbsorbed || !adj.hb.dataset) continue;
        const ds = adj.hb.dataset;
        saved.push({
          ds,
          hadDamage: Object.prototype.hasOwnProperty.call(ds, "damage"),
          damage: ds.damage,
          hadRawDamage: Object.prototype.hasOwnProperty.call(ds, "rawDamage"),
          rawDamage: ds.rawDamage
        });
        if (ds.damage !== undefined) ds.damage = String(adj.nextRaw);
        if (ds.rawDamage !== undefined) ds.rawDamage = String(adj.nextRaw);
        if (ds.damage === undefined && ds.rawDamage === undefined) {
          ds.damage = String(adj.nextRaw);
        }
      }
      try {
        btn.dataset.wdaAblativeDone = "1";
        btn.click();
      } finally {
        for (const s of saved) {
          if (s.hadDamage) s.ds.damage = s.damage;
          else delete s.ds.damage;
          if (s.hadRawDamage) s.ds.rawDamage = s.rawDamage;
          else delete s.ds.rawDamage;
        }
      }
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
