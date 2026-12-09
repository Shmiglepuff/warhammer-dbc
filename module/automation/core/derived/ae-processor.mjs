// module/automation/core/derived/ae-processor.mjs
// Применение Foundry ActiveEffect (включая Item-transferred AE через allApplicableEffects)
// к производным полям актора с соблюдением лимитов DoomBC и дебаффов.

import { getFlag, isDuplicateSustainedPsyEffect } from "../utils.mjs";
import { actorApplicableEffects } from "../actor-access.mjs";
import {
  CHAR_KEYS,
  HIT_LOCATIONS,
  getDerivedSnapshotEntry,
  setDerivedSnapshotEntry,
  captureDerivedSnapshot,
  matchesDerivedFingerprint,
  restoreDerivedSnapshot,
  hasExternalFrenzyChange
} from "./snapshot.mjs";
import {
  getCharState,
  resolveBaseSpeed,
  applyMovementFromSpeed,
  applyToughnessBonusDeltaToAbsorption,
  applyArmorDeltaToSubMaps,
  propagateCharDeltasToSkills,
  recomputeFatigueMax,
  applySpeedDeltaToMovement,
  applyAgBonusDeltaToInitiativeAndMovement,
  propagateSecondaryCharPools
} from "./propagation.mjs";

const CHAR_KEY_SET = new Set(CHAR_KEYS);
const HIT_LOC_SET = new Set(HIT_LOCATIONS);

/**
 * Числовые константы режимов ActiveEffect из Foundry VTT (CONST.ACTIVE_EFFECT_MODES).
 * В ядре Foundry v10–v14: CUSTOM=0, MULTIPLY=1, ADD=2, DOWNGRADE=3, UPGRADE=4, OVERRIDE=5.
 */
export const DEFAULT_AE_MODES = Object.freeze({
  CUSTOM: 0,
  MULTIPLY: 1,
  ADD: 2,
  DOWNGRADE: 3,
  UPGRADE: 4,
  OVERRIDE: 5
});

const DEFAULT_CHANGE_PRIORITIES = Object.freeze({
  custom: 0,
  multiply: 10,
  add: 20,
  subtract: 20,
  downgrade: 30,
  upgrade: 40,
  override: 50
});

const VALID_AE_TYPES = new Set(Object.keys(DEFAULT_CHANGE_PRIORITIES));

export function getEffectModes() {
  const types = globalThis.CONST?.ACTIVE_EFFECT_CHANGE_TYPES ?? null;
  const legacy = globalThis.CONST?.ACTIVE_EFFECT_MODES ?? null;
  const legacyByNum = {
    [legacy?.CUSTOM    ?? DEFAULT_AE_MODES.CUSTOM]:    "custom",
    [legacy?.MULTIPLY  ?? DEFAULT_AE_MODES.MULTIPLY]:  "multiply",
    [legacy?.ADD       ?? DEFAULT_AE_MODES.ADD]:       "add",
    [legacy?.DOWNGRADE ?? DEFAULT_AE_MODES.DOWNGRADE]: "downgrade",
    [legacy?.UPGRADE   ?? DEFAULT_AE_MODES.UPGRADE]:   "upgrade",
    [legacy?.OVERRIDE  ?? DEFAULT_AE_MODES.OVERRIDE]:  "override"
  };
  const resolvePriority = (key) => {
    const raw = types?.[key];
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (raw && typeof raw === "object" && typeof raw.priority === "number" && Number.isFinite(raw.priority)) {
      return raw.priority;
    }
    return DEFAULT_CHANGE_PRIORITIES[key];
  };
  const priorities = {
    custom:    resolvePriority("custom"),
    multiply:  resolvePriority("multiply"),
    add:       resolvePriority("add"),
    subtract:  resolvePriority("subtract"),
    downgrade: resolvePriority("downgrade"),
    upgrade:   resolvePriority("upgrade"),
    override:  resolvePriority("override")
  };
  return {
    CUSTOM: "custom",
    MULTIPLY: "multiply",
    ADD: "add",
    SUBTRACT: "subtract",
    DOWNGRADE: "downgrade",
    UPGRADE: "upgrade",
    OVERRIDE: "override",
    priorities,
    legacyByNum
  };
}

function parseChangeNumber(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const s = String(raw ?? "").trim().replace(/\u2212/g, "-");
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function applyNumericMode(current, mode, value, modes) {
  switch (mode) {
    case modes.ADD:       return current + value;
    case modes.SUBTRACT:  return current - value;
    case modes.MULTIPLY:  return current * value;
    case modes.DOWNGRADE: return Math.min(current, value);
    case modes.UPGRADE:   return Math.max(current, value);
    case modes.OVERRIDE:  return value;
    default:              return current;
  }
}

export function collectActiveChanges(actor, modes) {
  const list = [];
  let seq = 0;
  for (const effect of actorApplicableEffects(actor)) {
    if (!effect || effect.disabled === true || effect.isSuppressed === true) continue;
    if (isDuplicateSustainedPsyEffect(actor, effect)) continue;
    const peFlag = effect.flags?.["warhammer-dbc"]?.psyEffect || null;
    const isTechFF = Boolean(peFlag && (
      peFlag.forceFieldNature === "technological"
      || (peFlag.sourceKind === "tech" && peFlag.forceFieldNature !== "warp")
    ));
    const ffLabel = String(peFlag?.powerName || effect.name || "");
    const changes = Array.isArray(effect.system?.changes)
      ? effect.system.changes
      : (Array.isArray(effect.changes) ? effect.changes : []);
    for (const ch of changes) {
      if (!ch || typeof ch.key !== "string") continue;
      const key = ch.key.trim();
      if (!key) continue;
      const val = parseChangeNumber(ch.value);
      if (!Number.isFinite(val)) continue;
      let mode;
      if (typeof ch.type === "string" && ch.type.trim()) {
        mode = ch.type.trim().toLowerCase();
      } else if (ch.mode !== undefined && ch.mode !== null) {
        mode = modes.legacyByNum[Number(ch.mode)] ?? null;
      } else {
        mode = modes.ADD;
      }
      if (!mode || !VALID_AE_TYPES.has(mode) || mode === modes.CUSTOM) continue;
      const priority = ch.priority !== undefined && ch.priority !== null && Number.isFinite(Number(ch.priority))
        ? Number(ch.priority)
        : (modes.priorities[mode] ?? DEFAULT_CHANGE_PRIORITIES[mode] ?? 20);
      list.push({
        key,
        mode,
        value: val,
        priority,
        seq: seq++,
        ...(key === "wda.forceField" ? { isTechFF, ffLabel } : {})
      });
    }
  }
  list.sort((a, b) => (a.priority - b.priority) || (a.seq - b.seq));
  return list;
}

export function computeStandaloneAeAblative(actor) {
  const modes = getEffectModes();
  const changes = collectActiveChanges(actor, modes);
  let val = 0;
  for (const ch of changes) {
    if (ch.key === "system.wounds.ablative" || ch.key === "wda.ablative") {
      val = applyNumericMode(val, ch.mode, ch.value, modes);
    }
  }
  return Math.max(0, Math.round(val));
}

function classifyChangeKey(key) {
  let m = key.match(/^system\.characteristics\.([a-z]+)\.total$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)(?:\.mod)?$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  m = key.match(/^system\.characteristics\.([a-z]+)\.bonus$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charBonus", stat: m[1] };

  m = key.match(/^wda\.unnatural\.([a-z]+)$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)\.unnatural$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  if (key === "system.absorption.all") return { kind: "absorptionAll" };
  if (key === "wda.armor.all" || key === "wda.armour.all") return { kind: "armorAll" };

  m = key.match(/^system\.absorption\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "absorptionLoc", loc: m[1] };

  m = key.match(/^wda\.armou?r\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "armorLoc", loc: m[1] };

  if (key === "system.initiative" || key === "wda.init") return { kind: "initiative" };
  if (key === "system.movement.spd" || key === "wda.spd" || key === "wda.speed") return { kind: "speed" };
  if (key === "wda.flyer") return { kind: "flyer" };
  if (key === "wda.woundsMax") return { kind: "woundsMax" };
  if (key === "wda.fear") return { kind: "fear" };
  if (key === "wda.size") return { kind: "size" };
  if (key === "wda.reactions") return { kind: "reactions" };
  if (key === "wda.pr") return { kind: "pr" };
  if (key === "wda.forceField") return { kind: "forceField" };
  if (key === "system.wounds.ablative" || key === "wda.ablative") return { kind: "ablative" };

  return null;
}

export function applyActiveEffectsCore(actor, system, index = null) {
  if (!actor || !system || typeof system !== "object") return { charDeltas: {}, aeAblative: 0, appliedCount: 0 };

  const modes = getEffectModes();
  const changes = collectActiveChanges(actor, modes);
  system.wda ??= {};

  const charTotalChanges = new Map();
  const charUnnaturalChanges = new Map();
  const charBonusChanges = new Map();
  const armorChanges = [];
  const initChanges = [];
  const speedChanges = [];
  const flyerChanges = [];
  const woundsMaxChanges = [];
  const fearChanges = [];
  const sizeChanges = [];
  const reactionChanges = [];
  const prChanges = [];
  const forceFieldChanges = [];
  const ablativeChanges = [];

  let appliedCount = 0;
  for (const ch of changes) {
    const parsed = classifyChangeKey(ch.key);
    if (!parsed) continue;
    appliedCount++;
    switch (parsed.kind) {
      case "charTotal": {
        let arr = charTotalChanges.get(parsed.stat);
        if (!arr) { arr = []; charTotalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charUnnatural": {
        let arr = charUnnaturalChanges.get(parsed.stat);
        if (!arr) { arr = []; charUnnaturalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charBonus": {
        let arr = charBonusChanges.get(parsed.stat);
        if (!arr) { arr = []; charBonusChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "absorptionAll":
      case "armorAll":
      case "absorptionLoc":
      case "armorLoc":
        armorChanges.push({ ...ch, parsed });
        break;
      case "initiative":
        initChanges.push(ch);
        break;
      case "speed":
        speedChanges.push(ch);
        break;
      case "flyer":
        flyerChanges.push(ch);
        break;
      case "woundsMax":
        woundsMaxChanges.push(ch);
        break;
      case "fear":
        fearChanges.push(ch);
        break;
      case "size":
        sizeChanges.push(ch);
        break;
      case "reactions":
        reactionChanges.push(ch);
        break;
      case "pr":
        prChanges.push(ch);
        break;
      case "forceField":
        forceFieldChanges.push(ch);
        break;
      case "ablative":
        ablativeChanges.push(ch);
        break;
    }
  }

  // ── 2a. Характеристики (total, unnatural, bonus) ──────────────────────────
  const charDeltas = {};
  const charTotalDeltas = {};
  const touchedStats = new Set([
    ...charTotalChanges.keys(),
    ...charUnnaturalChanges.keys(),
    ...charBonusChanges.keys()
  ]);

  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;

  let deltaSb = 0;
  let deltaTb = 0;
  let deltaWb = 0;
  let deltaAgB = 0;
  let deltaIb = 0;

  if (chars) {
    const rawMaxAg = system.armorMaxAg;
    const hasArmorMaxAg =
      rawMaxAg !== null &&
      rawMaxAg !== undefined &&
      rawMaxAg !== "" &&
      Number.isFinite(Number(rawMaxAg));
    const maxAgCap = hasArmorMaxAg ? Math.max(0, Number(rawMaxAg)) : Infinity;

    for (const stat of touchedStats) {
      const char = chars[stat];
      if (!char || typeof char !== "object") continue;

      const state = getCharState(char);
      let newTotal = state.total;

      const totalList = charTotalChanges.get(stat);
      if (totalList) {
        for (const ch of totalList) {
          newTotal = applyNumericMode(newTotal, ch.mode, ch.value, modes);
        }
        newTotal = Math.round(newTotal);
        if (newTotal < 0) newTotal = 0;
        if (stat !== "inf" && newTotal > 100) newTotal = 100;
        if (stat === "ag" && hasArmorMaxAg && newTotal > maxAgCap) {
          newTotal = maxAgCap;
        }
        char.total = newTotal;
      }

      let unnaturalDelta = state.unnaturalDelta;
      const unList = charUnnaturalChanges.get(stat);
      if (unList) {
        for (const ch of unList) {
          unnaturalDelta = applyNumericMode(unnaturalDelta, ch.mode, ch.value, modes);
        }
        unnaturalDelta = Math.round(unnaturalDelta);
      }

      let newBonus = Math.floor(newTotal / 10) + unnaturalDelta;
      const bonusList = charBonusChanges.get(stat);
      if (bonusList) {
        for (const ch of bonusList) {
          newBonus = applyNumericMode(newBonus, ch.mode, ch.value, modes);
        }
      }
      newBonus = Math.max(0, Math.round(newBonus));
      char.bonus = newBonus;

      const totalDelta = newTotal - state.total;
      const bonusDelta = newBonus - state.bonus;
      charDeltas[stat] = { totalDelta, bonusDelta };
      if (totalDelta) charTotalDeltas[stat] = totalDelta;

      if (stat === "s") deltaSb = bonusDelta;
      else if (stat === "t") deltaTb = bonusDelta;
      else if (stat === "wp") deltaWb = bonusDelta;
      else if (stat === "ag") deltaAgB = bonusDelta;
      else if (stat === "int") deltaIb = bonusDelta;
    }

    propagateCharDeltasToSkills(system, charTotalDeltas);
    if (deltaTb) applyToughnessBonusDeltaToAbsorption(system, deltaTb);
    if (deltaTb || deltaWb) recomputeFatigueMax(actor, system, index);
    if (deltaSb || deltaTb || deltaWb || deltaIb) {
      propagateSecondaryCharPools(actor, system, { deltaSb, deltaTb, deltaWb, deltaIb });
    }
    if (deltaAgB) applyAgBonusDeltaToInitiativeAndMovement(actor, system, deltaAgB, index);
  }

  // ── 2b. Броня и поглощение (all / per-location + подкарты AP) ─────────────
  if (armorChanges.length > 0 && system.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    const tb = Number(abs.toughnessBonus ?? chars?.t?.bonus ?? 0) || 0;
    if (!abs.armorOnly || typeof abs.armorOnly !== "object") {
      abs.armorOnly = Object.fromEntries(
        HIT_LOCATIONS.map(loc => {
          const tbLoc = Number(abs.tbByZone?.[loc] ?? tb) || 0;
          return [loc, Math.max(0, (Number(abs[loc]) || 0) - tbLoc)];
        })
      );
    }

    for (const ch of armorChanges) {
      const { kind, loc } = ch.parsed;
      const targets = (kind === "absorptionAll" || kind === "armorAll") ? HIT_LOCATIONS : [loc];
      const targetsArmorOnly = (kind === "armorAll" || kind === "armorLoc");

      for (const targetLoc of targets) {
        const oldArmor = Number(abs.armorOnly[targetLoc]) || 0;
        const oldAbs = Number(abs[targetLoc] ?? (oldArmor + tb)) || 0;
        let armorDelta = 0;

        if (ch.mode === modes.ADD || ch.mode === modes.SUBTRACT) {
          const delta = ch.mode === modes.SUBTRACT ? -ch.value : ch.value;
          if (targetsArmorOnly) {
            const newArmor = Math.max(0, Math.round(oldArmor + delta));
            armorDelta = newArmor - oldArmor;
            abs.armorOnly[targetLoc] = newArmor;
            abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
          } else {
            const newAbs = Math.max(0, Math.round(oldAbs + delta));
            const newArmor = Math.max(0, Math.round(oldArmor + delta));
            armorDelta = newArmor - oldArmor;
            abs[targetLoc] = newAbs;
            abs.armorOnly[targetLoc] = newArmor;
          }
        } else if (targetsArmorOnly) {
          const newArmor = Math.max(0, Math.round(applyNumericMode(oldArmor, ch.mode, ch.value, modes)));
          armorDelta = newArmor - oldArmor;
          abs.armorOnly[targetLoc] = newArmor;
          abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
        } else {
          const newAbs = Math.max(0, Math.round(applyNumericMode(oldAbs, ch.mode, ch.value, modes)));
          const absDelta = newAbs - oldAbs;
          const newArmor = Math.max(0, Math.round(oldArmor + absDelta));
          armorDelta = newArmor - oldArmor;
          abs[targetLoc] = newAbs;
          abs.armorOnly[targetLoc] = newArmor;
        }

        applyArmorDeltaToSubMaps(abs, targetLoc, armorDelta);
      }
    }
  }

  // ── 2c. Инициатива ────────────────────────────────────────────────────────
  if (initChanges.length > 0) {
    let init = Number(system.initiative) || 0;
    for (const ch of initChanges) {
      init = applyNumericMode(init, ch.mode, ch.value, modes);
    }
    system.initiative = Math.round(init);
  }

  // ── 2d. Скорость (movement.spd) — с сохранением Acrobatic Mastery Арлекина ─
  if (speedChanges.length > 0) {
    system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
    const mv = system.movement;
    const oldSpd = resolveBaseSpeed(actor, mv, system);

    const isProne = Boolean(system.conditions?.prone);
    const isRapidStrike = system.meleeStance === "rapidstrike";
    const chargeBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove) || (oldSpd > 0 && (Number(mv.charge) || 0) === 0);
    const runBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove || system.armorNoRun) || (oldSpd > 0 && (Number(mv.run) || 0) === 0);

    let spd = oldSpd;
    let explicitZero = false;
    for (const ch of speedChanges) {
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
  if (ablativeChanges.length > 0) {
    for (const ch of ablativeChanges) {
      aeAblative = applyNumericMode(aeAblative, ch.mode, ch.value, modes);
    }
    aeAblative = Math.max(0, Math.round(aeAblative));
    const aeUsed = Math.max(0, Math.floor(Number(getFlag(actor, "aeAblativeUsed")) || 0));
    const aeRemaining = Math.max(0, aeAblative - aeUsed);
    if (system.wounds && typeof system.wounds === "object") {
      system.wounds.ablative = aeRemaining;
    }
  }

  // ── 2f. Полёт (wda.flyer), Макс. Раны (wda.woundsMax), Страх (wda.fear),
  //        Размер (wda.size), Реакции (wda.reactions), PR (wda.pr), Щит (wda.forceField) ─
  let aeFlyer = 0;
  const hasAeFlyer = flyerChanges.length > 0;
  if (hasAeFlyer) {
    const existingFlyer = Math.max(
      Number(index?.flyer) || 0,
      Number(system.psyFlyerRating) || 0,
      Number(system.itemFlyerRating) || 0,
      Number(system.movement?.flyer?.spd) || 0
    );
    aeFlyer = existingFlyer;
    for (const ch of flyerChanges) {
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

  if (woundsMaxChanges.length > 0 && system.wounds && typeof system.wounds === "object") {
    let wMax = Number(system.wounds.max) || 0;
    for (const ch of woundsMaxChanges) {
      wMax = applyNumericMode(wMax, ch.mode, ch.value, modes);
    }
    system.wounds.max = Math.max(0, Math.round(wMax));
  }

  if (fearChanges.length > 0) {
    let fear = Number(system.fearRating) || 0;
    for (const ch of fearChanges) {
      fear = applyNumericMode(fear, ch.mode, ch.value, modes);
    }
    system.fearRating = Math.max(0, Math.round(fear));
  }

  if (sizeChanges.length > 0) {
    const oldSize = Number(system.sizeTotal ?? system.size) || 0;
    let newSize = oldSize;
    for (const ch of sizeChanges) {
      newSize = applyNumericMode(newSize, ch.mode, ch.value, modes);
    }
    newSize = Math.round(newSize);
    const sizeDelta = newSize - oldSize;
    system.sizeTotal = newSize;
    system.sizeMod = (Number(system.sizeMod) || 0) + sizeDelta;
    // Изменение размера влияет на движение даже при наличии явных speedChanges
    if (sizeDelta) {
      applySpeedDeltaToMovement(actor, system, sizeDelta, index);
    }
  }

  let aeReactions = 0;
  if (reactionChanges.length > 0) {
    for (const ch of reactionChanges) {
      aeReactions = applyNumericMode(aeReactions, ch.mode, ch.value, modes);
    }
    aeReactions = Math.max(0, Math.round(aeReactions));
  }

  if (prChanges.length > 0) {
    system.psyker ??= { class: "bound", rating: 0, sustain: 0, currentRating: 0 };
    const oldRating = Number(system.psyker.rating) || 0;
    let newRating = oldRating;
    for (const ch of prChanges) {
      newRating = applyNumericMode(newRating, ch.mode, ch.value, modes);
    }
    newRating = Math.max(0, Math.round(newRating));
    const prDelta = newRating - oldRating;
    system.psyker.rating = newRating;
    const baseCur = system.psyker.currentRating !== undefined && system.psyker.currentRating !== null
      ? (Number(system.psyker.currentRating) || 0)
      : Math.max(0, oldRating - (Number(system.psyker.sustain) || 0));
    system.psyker.currentRating = Math.max(0, baseCur + prDelta);
  }

  let aePsyForceField = 0;
  let aeTechForceField = 0;
  if (forceFieldChanges.length > 0) {
    const psyFFChanges = forceFieldChanges.filter(ch => !ch.isTechFF);
    const techFFChanges = forceFieldChanges.filter(ch => ch.isTechFF);

    if (psyFFChanges.length > 0) {
      const existingFF = Number(system.psyForceField?.rating) || 0;
      aePsyForceField = existingFF;
      let psyLabel = system.psyForceField?.label || "";
      for (const ch of psyFFChanges) {
        const prev = aePsyForceField;
        aePsyForceField = applyNumericMode(aePsyForceField, ch.mode, ch.value, modes);
        if (aePsyForceField > prev && ch.ffLabel) psyLabel = ch.ffLabel;
      }
      aePsyForceField = Math.max(0, Math.min(100, Math.round(aePsyForceField)));
      if (aePsyForceField > 0) {
        const ffObj = {
          rating: aePsyForceField,
          label: (system.psyForceField?.label && aePsyForceField <= existingFF)
            ? system.psyForceField.label
            : (psyLabel || "Пси-щит (ActiveEffect)")
        };
        system.psyForceField = ffObj;
        system.derived ??= {};
        system.derived.psyForceField = ffObj;
      } else {
        delete system.psyForceField;
        if (system.derived && typeof system.derived === "object") {
          delete system.derived.psyForceField;
        }
      }
    }

    if (techFFChanges.length > 0) {
      const existingTechFF = Number(system.techForceField?.rating) || 0;
      aeTechForceField = existingTechFF;
      let techLabel = system.techForceField?.label || "";
      for (const ch of techFFChanges) {
        const prev = aeTechForceField;
        aeTechForceField = applyNumericMode(aeTechForceField, ch.mode, ch.value, modes);
        if (aeTechForceField > prev && ch.ffLabel) techLabel = ch.ffLabel;
      }
      aeTechForceField = Math.max(0, Math.min(100, Math.round(aeTechForceField)));
      if (aeTechForceField > 0) {
        const tffObj = {
          rating: aeTechForceField,
          label: (system.techForceField?.label && aeTechForceField <= existingTechFF)
            ? system.techForceField.label
            : (techLabel || "Техно-щит (ActiveEffect)"),
          nature: "technological"
        };
        system.techForceField = tffObj;
        system.derived ??= {};
        system.derived.techForceField = tffObj;
      } else {
        delete system.techForceField;
        if (system.derived && typeof system.derived === "object") {
          delete system.derived.techForceField;
        }
      }
    }
  }
  const aeForceField = Math.max(aePsyForceField, aeTechForceField);

  system.wda.aeCharDeltas = charDeltas;
  system.wda.aeAblative = aeAblative;
  system.wda.aeFlyer = aeFlyer;
  system.wda.hasAeFlyer = hasAeFlyer;
  system.wda.aeReactions = aeReactions;
  system.wda.aeForceField = aeForceField;
  system.wda.aeTechForceField = aeTechForceField;
  system.wda.aeAppliedCount = appliedCount;

  return { charDeltas, aeAblative, aeFlyer, aeReactions, aeForceField, aeTechForceField, appliedCount };
}

/**
 * Применить активные Foundry ActiveEffect к производным полям актора.
 * Использует единый WeakMap снимков (`snapshot.mjs`), поэтому повторный вызов
 * после `applyDerivedEnhancements` НИКОГДА не удваивает эффекты.
 */
export function applyActiveEffectsToDerived(actor, system = actor?.system) {
  if (!actor || !system || typeof system !== "object") {
    return { charDeltas: {}, aeAblative: 0, appliedCount: 0 };
  }

  const prev = getDerivedSnapshotEntry(system);
  let base;
  if (prev && matchesDerivedFingerprint(system, prev.post)) {
    restoreDerivedSnapshot(system, prev.base, {
      preserveFrenzied: hasExternalFrenzyChange(system, prev.post)
    });
    base = prev.base;
  } else {
    base = captureDerivedSnapshot(system);
  }

  const result = applyActiveEffectsCore(actor, system, actor._wdaIndex || null);
  const post = captureDerivedSnapshot(system);
  setDerivedSnapshotEntry(system, {
    base,
    preFrenzy: null,
    post,
    stages: { ae: true, frenzy: false, movement: false }
  });
  return result;
}
