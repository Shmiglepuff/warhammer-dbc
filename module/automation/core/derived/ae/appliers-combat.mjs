// module/automation/core/derived/ae/appliers-combat.mjs
// Применение боевых и служебных ActiveEffect: инициатива (с фиксацией system.wda.aeInit),
// скорость, аблатив, полёт, макс. Раны, Страх, Размер, Реакции, PR и Силовые щиты.

import { actorItems, getFlag } from "../../utils.mjs";
import { itemHasMech } from "../../../../constants/mech-slugs.mjs";
import {
  resolveBaseSpeed,
  applyMovementFromSpeed,
  applySpeedDeltaToMovement
} from "../propagation.mjs";
import { applyNumericMode } from "./modes-collect.mjs";

function _iterEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function applyForceFieldChannel(system, changes, modes, { prop, defaultLabel, nature, defaultShieldType = "dome", actor = null }) {
  if (!changes.length) return 0;
  const cur = system[prop] || {};
  const existing = Number(cur.rating) || 0;
  let rating = existing;
  let label = cur.label || "";
  let shieldType = cur.shieldType || defaultShieldType;
  let overloadThreshold = Math.max(0, Number(cur.overloadThreshold) || 0);
  let sourceId = cur.sourceId || "";
  let effNature = cur.nature || nature || "";
  const effects = _iterEffects(actor);
  const findMeta = (lbl) => {
    if (!lbl) return null;
    for (const ef of effects) {
      if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
      const pe = ef.flags?.["warhammer-dbc"]?.psyEffect;
      if (pe && (pe.powerName || ef.name || "") === lbl) return pe;
    }
    return null;
  };
  for (const ch of changes) {
    const prev = rating;
    rating = applyNumericMode(rating, ch.mode, ch.value, modes);
    if (rating > prev) {
      if (ch.ffLabel) label = ch.ffLabel;
      const meta = findMeta(ch.ffLabel);
      if (ch.ffShieldType || meta?.shieldType) shieldType = String(ch.ffShieldType || meta.shieldType);
      if (ch.ffOverload != null || meta?.overloadThreshold != null) {
        overloadThreshold = Math.max(0, Number(ch.ffOverload ?? meta.overloadThreshold) || 0);
      }
      if (ch.ffSourceId || meta?.powerId) sourceId = String(ch.ffSourceId || meta.powerId);
      if (ch.ffNature || meta?.forceFieldNature) effNature = String(ch.ffNature || meta.forceFieldNature);
    }
  }
  rating = Math.max(0, Math.min(100, Math.round(rating)));
  if (rating > 0) {
    const keepExisting = Boolean(cur.label && rating <= existing);
    const obj = {
      rating,
      label: keepExisting ? cur.label : (label || defaultLabel),
      ...(effNature ? { nature: effNature } : {}),
      shieldType: shieldType || defaultShieldType,
      overloadThreshold,
      sourceId
    };
    system[prop] = obj;
    system.derived ??= {};
    system.derived[prop] = obj;
  } else {
    delete system[prop];
    if (system.derived && typeof system.derived === "object") {
      delete system.derived[prop];
    }
  }
  return rating;
}

export function applyCombatChanges(actor, system, buckets, modes, index) {
  // ── 2c. Инициатива (+ фиксация дельты wda.aeInit для combat/initiative.mjs) ──
  let aeInit = 0;
  if (buckets.initChanges.length > 0) {
    const oldInit = Number(system.initiative) || 0;
    let init = oldInit;
    for (const ch of buckets.initChanges) {
      init = applyNumericMode(init, ch.mode, ch.value, modes);
    }
    const nextInit = Math.round(init);
    system.initiative = nextInit;
    aeInit = nextInit - oldInit;
  }

  // ── 2d. Скорость (movement.spd) — с сохранением Acrobatic Mastery Арлекина ─
  if (buckets.speedChanges.length > 0) {
    system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
    const mv = system.movement;
    const oldSpd = resolveBaseSpeed(actor, mv, system);

    const isProne = Boolean(system.conditions?.prone);
    const isRapidStrike = system.meleeStance === "rapidstrike";
    const chargeBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove) || (oldSpd > 0 && (Number(mv.charge) || 0) === 0);
    const runBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove || system.armorNoRun) || (oldSpd > 0 && (Number(mv.run) || 0) === 0);

    let spd = oldSpd;
    let explicitZero = false;
    for (const ch of buckets.speedChanges) {
      const next = applyNumericMode(spd, ch.mode, ch.value, modes);
      if (next <= 0 && (ch.mode === modes.OVERRIDE || ch.mode === modes.MULTIPLY || ch.mode === modes.DOWNGRADE)) {
        explicitZero = true;
      }
      spd = next;
    }

    if (explicitZero && spd <= 0) {
      spd = 0;
    } else if (spd <= 0) {
      spd = oldSpd > 0 ? 0.5 : 0;
    } else {
      spd = Math.round(spd * 100) / 100;
    }

    applyMovementFromSpeed(actor, system, spd, { chargeBlocked, runBlocked, index });
  }

  // ── 2e. Аблативные раны от ActiveEffect (с учётом уже потраченного aeAblativeUsed) ──
  let aeAblative = 0;
  if (buckets.ablativeChanges.length > 0) {
    for (const ch of buckets.ablativeChanges) {
      aeAblative = applyNumericMode(aeAblative, ch.mode, ch.value, modes);
    }
    aeAblative = Math.max(0, Math.round(aeAblative));
    const aeUsed = Math.max(0, Math.floor(Number(getFlag(actor, "aeAblativeUsed")) || 0));
    const aeRemaining = Math.max(0, aeAblative - aeUsed);
    if (system.wounds && typeof system.wounds === "object") {
      system.wounds.ablative = aeRemaining;
    }
  }

  // ── 2f. Полёт, Макс. Раны, Страх, Размер, Реакции, PR, Силовой щит ────────
  let aeFlyer = 0;
  const hasAeFlyer = buckets.flyerChanges.length > 0;
  if (hasAeFlyer) {
    const existingFlyer = Math.max(
      Number(index?.flyer) || 0,
      Number(system.psyFlyerRating) || 0,
      Number(system.itemFlyerRating) || 0,
      Number(system.movement?.flyer?.spd) || 0
    );
    aeFlyer = existingFlyer;
    for (const ch of buckets.flyerChanges) {
      aeFlyer = applyNumericMode(aeFlyer, ch.mode, ch.value, modes);
    }
    aeFlyer = Math.max(0, Math.round(aeFlyer));
    system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
    if (aeFlyer > 0) {
      system.movement.flyer = {
        spd: aeFlyer,
        halfMove: aeFlyer,
        move: aeFlyer * 2,
        charge: aeFlyer * 3,
        run: aeFlyer * 6
      };
    } else {
      system.movement.flyer = null;
    }
  }

  if (buckets.woundsMaxChanges.length > 0 && system.wounds && typeof system.wounds === "object") {
    let wMax = Number(system.wounds.max) || 0;
    for (const ch of buckets.woundsMaxChanges) {
      wMax = applyNumericMode(wMax, ch.mode, ch.value, modes);
    }
    system.wounds.max = Math.max(0, Math.round(wMax));
  }

  if (buckets.fearChanges.length > 0) {
    let fear = Number(system.fearRating) || 0;
    for (const ch of buckets.fearChanges) {
      fear = applyNumericMode(fear, ch.mode, ch.value, modes);
    }
    system.fearRating = Math.max(0, Math.round(fear));
  }

  if (buckets.sizeChanges.length > 0) {
    const oldSize = Number(system.sizeTotal ?? system.size) || 0;
    let newSize = oldSize;
    for (const ch of buckets.sizeChanges) {
      newSize = applyNumericMode(newSize, ch.mode, ch.value, modes);
    }
    newSize = Math.round(newSize);
    const sizeDelta = newSize - oldSize;
    system.sizeTotal = newSize;
    system.sizeMod = (Number(system.sizeMod) || 0) + sizeDelta;
    if (sizeDelta) {
      applySpeedDeltaToMovement(actor, system, sizeDelta, index);
    }
  }

  let aeReactions = 0;
  if (buckets.reactionChanges.length > 0) {
    for (const ch of buckets.reactionChanges) {
      aeReactions = applyNumericMode(aeReactions, ch.mode, ch.value, modes);
    }
    aeReactions = Math.max(0, Math.round(aeReactions));
  }

  if (buckets.prChanges.length > 0) {
    system.psyker ??= { class: "bound", rating: 0, sustain: 0, currentRating: 0 };
    const oldRating = Number(system.psyker.rating) || 0;
    let newRating = oldRating;
    for (const ch of buckets.prChanges) {
      newRating = applyNumericMode(newRating, ch.mode, ch.value, modes);
    }
    newRating = Math.max(0, Math.round(newRating));
    system.psyker.rating = newRating;
    const sustain = Number(system.psyker.sustain) || 0;
    const rawCur = newRating - sustain;
    const ancient = Boolean(system.psyker.ancientMastery) || actorItems(actor).some(i => itemHasMech(i, "ancient-mastery"));
    system.psyker.currentRating = ancient ? rawCur : Math.max(0, rawCur);
    system.psyker.negativeSustain = ancient && rawCur < 0;
    if (!system.psyker.negativeSustain) system.psyker.negativeSustainNote = "";
  }

  let aePsyForceField = 0;
  let aeTechForceField = 0;
  if (buckets.forceFieldChanges.length > 0) {
    const psyFFChanges = buckets.forceFieldChanges.filter(ch => !ch.isTechFF);
    const techFFChanges = buckets.forceFieldChanges.filter(ch => ch.isTechFF);
    aePsyForceField = applyForceFieldChannel(system, psyFFChanges, modes, {
      prop: "psyForceField",
      defaultLabel: "Пси-щит (ActiveEffect)",
      nature: "warp",
      actor
    });
    aeTechForceField = applyForceFieldChannel(system, techFFChanges, modes, {
      prop: "techForceField",
      defaultLabel: "Техно-щит (ActiveEffect)",
      nature: "technological",
      actor
    });
  }

  return {
    aeInit,
    aeAblative,
    aeFlyer,
    hasAeFlyer,
    aeReactions,
    aeForceField: Math.max(aePsyForceField, aeTechForceField),
    aeTechForceField
  };
}
