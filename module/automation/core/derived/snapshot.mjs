// module/automation/core/derived/snapshot.mjs
// Единый WeakMap-снимок производных данных актора для строгой идемпотентности
// между applyDerivedEnhancements, applyActiveEffectsToDerived и applyFrenzyDerived.

/** Ключи характеристик DoomBC. */
export const CHAR_KEYS = Object.freeze([
  "ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"
]);

/** Шесть зон попадания DoomBC. */
export const HIT_LOCATIONS = Object.freeze([
  "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"
]);

/** Вспомогательные карты брони (pure AP) в system.absorption. */
export const ABSORPTION_SUB_MAPS = Object.freeze([
  "noSoft", "noConductive", "noShield", "rear"
]);

/**
 * Единый WeakMap снимков состояния:
 *   system → {
 *     base: snapshot,        // исходное состояние до ЛЮБОГО шага пайплайна
 *     preFrenzy: snapshot?,  // состояние после AE, непосредственно перед Frenzy
 *     post: snapshot,        // состояние после последнего выполненного шага
 *     stages: { ae: boolean, frenzy: boolean, movement: boolean }
 *   }
 */
const _derivedSnapshots = new WeakMap();

export function getDerivedSnapshotEntry(system) {
  return system && typeof system === "object" ? (_derivedSnapshots.get(system) || null) : null;
}

export function setDerivedSnapshotEntry(system, entry) {
  if (system && typeof system === "object") {
    _derivedSnapshots.set(system, entry);
  }
}

function copyShallowObj(val) {
  return val && typeof val === "object" ? { ...val } : val;
}

function sameShallowValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function captureLocMap(obj) {
  if (!obj || typeof obj !== "object") return null;
  return Object.fromEntries(HIT_LOCATIONS.map(loc => [loc, obj[loc]]));
}

function matchesLocMap(cur, snap) {
  if (!snap) return true;
  if (!cur || typeof cur !== "object") return false;
  for (const loc of HIT_LOCATIONS) {
    if (cur[loc] !== snap[loc]) return false;
  }
  return true;
}

function restoreLocMap(target, snap) {
  if (!target || typeof target !== "object" || !snap) return;
  for (const loc of HIT_LOCATIONS) {
    target[loc] = snap[loc];
  }
}

export function captureDerivedSnapshot(system) {
  const chars = {};
  if (system?.characteristics && typeof system.characteristics === "object") {
    for (const [k, c] of Object.entries(system.characteristics)) {
      if (!c || typeof c !== "object") continue;
      chars[k] = {
        total: c.total,
        bonus: c.bonus,
        uncapped: c.uncapped,
        hadBonus: Object.prototype.hasOwnProperty.call(c, "bonus")
      };
    }
  }

  const hasAbsorption = Boolean(system?.absorption && typeof system.absorption === "object");
  let absorption = null;
  if (hasAbsorption) {
    const abs = system.absorption;
    const armorOnly = captureLocMap(abs.armorOnly);
    const tbByZone = captureLocMap(abs.tbByZone);
    const subMaps = {};
    for (const subKey of ABSORPTION_SUB_MAPS) {
      subMaps[subKey] = captureLocMap(abs[subKey]);
    }
    absorption = {
      ref: abs,
      toughnessBonus: abs.toughnessBonus,
      locs: captureLocMap(abs),
      armorOnly,
      hadArmorOnly: Boolean(armorOnly),
      tbByZone,
      hadTbByZone: Boolean(tbByZone),
      subMaps
    };
  }

  const hasMovement = Boolean(system?.movement && typeof system.movement === "object");
  const movement = hasMovement
    ? {
        ref: system.movement,
        hadSpd: Object.prototype.hasOwnProperty.call(system.movement, "spd"),
        spd: system.movement.spd,
        halfMove: system.movement.halfMove,
        move: system.movement.move,
        charge: system.movement.charge,
        run: system.movement.run,
        hadFlyer: Object.prototype.hasOwnProperty.call(system.movement, "flyer"),
        flyer: copyShallowObj(system.movement.flyer),
        hadSprintRun: Object.prototype.hasOwnProperty.call(system.movement, "sprintRun"),
        sprintRun: system.movement.sprintRun,
        hadSprint: Object.prototype.hasOwnProperty.call(system.movement, "sprint"),
        sprint: system.movement.sprint
      }
    : null;

  const hasConditions = Boolean(system?.conditions && typeof system.conditions === "object");
  const conditions = hasConditions
    ? {
        ref: system.conditions,
        hadFrenzied: Object.prototype.hasOwnProperty.call(system.conditions, "frenzied"),
        frenzied: system.conditions.frenzied
      }
    : null;

  const hadInitiative = Object.prototype.hasOwnProperty.call(system, "initiative");
  const initiative = system.initiative;

  const hadFearRating = Object.prototype.hasOwnProperty.call(system, "fearRating");
  const fearRating = system.fearRating;

  const hadSizeTotal = Object.prototype.hasOwnProperty.call(system, "sizeTotal");
  const sizeTotal = system.sizeTotal;
  const hadSizeMod = Object.prototype.hasOwnProperty.call(system, "sizeMod");
  const sizeMod = system.sizeMod;

  const hasPsyker = Boolean(system?.psyker && typeof system.psyker === "object");
  const psyker = hasPsyker
    ? {
        ref: system.psyker,
        rating: system.psyker.rating,
        currentRating: system.psyker.currentRating
      }
    : null;

  const hadPsyForceField = Object.prototype.hasOwnProperty.call(system, "psyForceField");
  const psyForceField = copyShallowObj(system.psyForceField);

  const hadTechForceField = Object.prototype.hasOwnProperty.call(system, "techForceField");
  const techForceField = copyShallowObj(system.techForceField);

  const hasDerived = Boolean(system?.derived && typeof system.derived === "object");
  const derived = hasDerived
    ? {
        ref: system.derived,
        hadPsyForceField: Object.prototype.hasOwnProperty.call(system.derived, "psyForceField"),
        psyForceField: copyShallowObj(system.derived.psyForceField),
        hadTechForceField: Object.prototype.hasOwnProperty.call(system.derived, "techForceField"),
        techForceField: copyShallowObj(system.derived.techForceField)
      }
    : null;

  const hasWounds = Boolean(system?.wounds && typeof system.wounds === "object");
  const wounds = hasWounds
    ? {
        hadAblative: Object.prototype.hasOwnProperty.call(system.wounds, "ablative"),
        ablative: system.wounds.ablative,
        hadMax: Object.prototype.hasOwnProperty.call(system.wounds, "max"),
        max: system.wounds.max
      }
    : null;

  const hasSkills = Boolean(system?.skills && typeof system.skills === "object");
  let skills = null;
  if (hasSkills) {
    const totals = {};
    for (const [k, sk] of Object.entries(system.skills)) {
      if (sk && typeof sk === "object") totals[k] = sk.total;
    }
    skills = { ref: system.skills, totals };
  }

  const hasGroupSkills = Boolean(system?.groupSkills && typeof system.groupSkills === "object");
  let groupSkills = null;
  if (hasGroupSkills) {
    const groups = {};
    for (const [gk, entries] of Object.entries(system.groupSkills)) {
      if (Array.isArray(entries)) {
        groups[gk] = entries.map(e => (e && typeof e === "object" ? e.total : undefined));
      }
    }
    groupSkills = { ref: system.groupSkills, groups };
  }

  const hasFatigue = Boolean(system?.fatigue && typeof system.fatigue === "object");
  const fatigue = hasFatigue
    ? {
        ref: system.fatigue,
        hadMax: Object.prototype.hasOwnProperty.call(system.fatigue, "max"),
        max: system.fatigue.max,
        hadPenaltyThreshold: Object.prototype.hasOwnProperty.call(system.fatigue, "penaltyThreshold"),
        penaltyThreshold: system.fatigue.penaltyThreshold
      }
    : null;

  const hasEncumbrance = Boolean(system?.encumbrance && typeof system.encumbrance === "object");
  const encumbrance = hasEncumbrance
    ? {
        ref: system.encumbrance,
        hadMax: Object.prototype.hasOwnProperty.call(system.encumbrance, "max"),
        max: system.encumbrance.max
      }
    : null;

  const hasDeadMight = Boolean(system?.deadMight && typeof system.deadMight === "object");
  const deadMight = hasDeadMight
    ? {
        ref: system.deadMight,
        hadMax: Object.prototype.hasOwnProperty.call(system.deadMight, "max"),
        max: system.deadMight.max,
        hadValue: Object.prototype.hasOwnProperty.call(system.deadMight, "value"),
        value: system.deadMight.value
      }
    : null;

  const hasCognition = Boolean(system?.cognition && typeof system.cognition === "object");
  const cognition = hasCognition
    ? {
        ref: system.cognition,
        hadMax: Object.prototype.hasOwnProperty.call(system.cognition, "max"),
        max: system.cognition.max,
        hadRegen: Object.prototype.hasOwnProperty.call(system.cognition, "regen"),
        regen: system.cognition.regen
      }
    : null;

  const hasEnergy = Boolean(system?.energy && typeof system.energy === "object");
  const energy = hasEnergy
    ? {
        ref: system.energy,
        hadBonusMax: Object.prototype.hasOwnProperty.call(system.energy, "bonusMax"),
        bonusMax: system.energy.bonusMax,
        hadMaxTotal: Object.prototype.hasOwnProperty.call(system.energy, "maxTotal"),
        maxTotal: system.energy.maxTotal,
        hadValue: Object.prototype.hasOwnProperty.call(system.energy, "value"),
        value: system.energy.value
      }
    : null;

  return {
    chars,
    hasAbsorption, absorption,
    hasMovement, movement,
    hasConditions, conditions,
    hadInitiative, initiative,
    hadFearRating, fearRating,
    hadSizeTotal, sizeTotal,
    hadSizeMod, sizeMod,
    hasPsyker, psyker,
    hadPsyForceField, psyForceField,
    hadTechForceField, techForceField,
    hasDerived, derived,
    hasWounds, wounds,
    hasSkills, skills,
    hasGroupSkills, groupSkills,
    hasFatigue, fatigue,
    hasEncumbrance, encumbrance,
    hasDeadMight, deadMight,
    hasCognition, cognition,
    hasEnergy, energy
  };
}

export function matchesDerivedFingerprint(system, post) {
  if (!post || !system) return false;

  const curChars = system.characteristics;
  const postCharKeys = Object.keys(post.chars);
  if (postCharKeys.length > 0 && (!curChars || typeof curChars !== "object")) return false;
  for (const k of postCharKeys) {
    const c = curChars?.[k];
    if (!c || c.total !== post.chars[k].total || c.bonus !== post.chars[k].bonus || c.uncapped !== post.chars[k].uncapped) {
      return false;
    }
  }

  if (post.hasAbsorption) {
    const abs = system.absorption;
    if (!abs || abs !== post.absorption.ref) return false;
    if (abs.toughnessBonus !== post.absorption.toughnessBonus) return false;
    if (!matchesLocMap(abs, post.absorption.locs)) return false;
    if (post.absorption.hadArmorOnly && !matchesLocMap(abs.armorOnly, post.absorption.armorOnly)) return false;
    if (post.absorption.hadTbByZone && !matchesLocMap(abs.tbByZone, post.absorption.tbByZone)) return false;
    for (const subKey of ABSORPTION_SUB_MAPS) {
      if (post.absorption.subMaps[subKey] && !matchesLocMap(abs[subKey], post.absorption.subMaps[subKey])) {
        return false;
      }
    }
  } else if (system.absorption && typeof system.absorption === "object") {
    return false;
  }

  if (post.hasMovement) {
    const mv = system.movement;
    if (!mv || mv !== post.movement.ref) return false;
    if (mv.spd !== post.movement.spd || mv.halfMove !== post.movement.halfMove ||
        mv.move !== post.movement.move || mv.charge !== post.movement.charge ||
        mv.run !== post.movement.run || mv.sprintRun !== post.movement.sprintRun ||
        mv.sprint !== post.movement.sprint ||
        !sameShallowValue(mv.flyer, post.movement.flyer)) {
      return false;
    }
  } else if (system.movement && typeof system.movement === "object") {
    return false;
  }

  if (post.hasConditions && system.conditions && system.conditions !== post.conditions.ref) {
    return false;
  }

  if (system.initiative !== post.initiative) return false;
  if (system.fearRating !== post.fearRating) return false;
  if (system.sizeTotal !== post.sizeTotal || system.sizeMod !== post.sizeMod) return false;

  if (!sameShallowValue(system.psyForceField, post.psyForceField)) return false;
  if (!sameShallowValue(system.techForceField, post.techForceField)) return false;
  if (post.hasDerived) {
    if (!system.derived || system.derived !== post.derived.ref) return false;
    if (!sameShallowValue(system.derived.psyForceField, post.derived.psyForceField)) return false;
    if (!sameShallowValue(system.derived.techForceField, post.derived.techForceField)) return false;
  } else if (
    system.derived && typeof system.derived === "object"
    && (Object.prototype.hasOwnProperty.call(system.derived, "psyForceField")
      || Object.prototype.hasOwnProperty.call(system.derived, "techForceField"))
  ) {
    return false;
  }

  if (post.hasPsyker) {
    if (!system.psyker || system.psyker !== post.psyker.ref) return false;
    if (system.psyker.rating !== post.psyker.rating || system.psyker.currentRating !== post.psyker.currentRating) return false;
  }

  if (post.hasWounds) {
    if (!system.wounds || system.wounds.ablative !== post.wounds.ablative) return false;
    if (post.wounds.hadMax && system.wounds.max !== post.wounds.max) return false;
  }

  if (post.hasSkills) {
    if (!system.skills || system.skills !== post.skills.ref) return false;
    for (const [k, val] of Object.entries(post.skills.totals)) {
      if (system.skills[k]?.total !== val) return false;
    }
  }

  if (post.hasGroupSkills) {
    if (!system.groupSkills || system.groupSkills !== post.groupSkills.ref) return false;
    for (const [gk, vals] of Object.entries(post.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries) || curEntries.length !== vals.length) return false;
      for (let i = 0; i < vals.length; i++) {
        if ((curEntries[i]?.total) !== vals[i]) return false;
      }
    }
  }

  if (post.hasFatigue) {
    if (!system.fatigue || system.fatigue !== post.fatigue.ref) return false;
    if (system.fatigue.max !== post.fatigue.max) return false;
    if (post.fatigue.hadPenaltyThreshold && system.fatigue.penaltyThreshold !== post.fatigue.penaltyThreshold) return false;
  }

  if (post.hasEncumbrance) {
    if (!system.encumbrance || system.encumbrance !== post.encumbrance.ref) return false;
    if (system.encumbrance.max !== post.encumbrance.max) return false;
  }

  if (post.hasDeadMight) {
    if (!system.deadMight || system.deadMight !== post.deadMight.ref) return false;
    if (system.deadMight.max !== post.deadMight.max) return false;
    if (post.deadMight.hadValue && system.deadMight.value !== post.deadMight.value) return false;
  }

  if (post.hasCognition) {
    if (!system.cognition || system.cognition !== post.cognition.ref) return false;
    if (system.cognition.max !== post.cognition.max || system.cognition.regen !== post.cognition.regen) return false;
  }

  if (post.hasEnergy) {
    if (!system.energy || system.energy !== post.energy.ref) return false;
    if (post.energy.hadBonusMax && system.energy.bonusMax !== post.energy.bonusMax) return false;
    if (post.energy.hadMaxTotal && system.energy.maxTotal !== post.energy.maxTotal) return false;
    if (post.energy.hadValue && system.energy.value !== post.energy.value) return false;
  }

  return true;
}

export function restoreDerivedSnapshot(system, base, { preserveFrenzied = false } = {}) {
  if (!base || !system) return;

  if (system.characteristics && typeof system.characteristics === "object") {
    for (const [k, snap] of Object.entries(base.chars)) {
      const c = system.characteristics[k];
      if (!c || typeof c !== "object") continue;
      c.total = snap.total;
      if (snap.hadBonus) c.bonus = snap.bonus;
      else delete c.bonus;
    }
  }

  if (base.hasAbsorption && system.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    abs.toughnessBonus = base.absorption.toughnessBonus;
    restoreLocMap(abs, base.absorption.locs);
    if (base.absorption.hadArmorOnly && abs.armorOnly) {
      restoreLocMap(abs.armorOnly, base.absorption.armorOnly);
    } else if (!base.absorption.hadArmorOnly) {
      delete abs.armorOnly;
    }
    if (base.absorption.hadTbByZone && abs.tbByZone) {
      restoreLocMap(abs.tbByZone, base.absorption.tbByZone);
    } else if (!base.absorption.hadTbByZone) {
      delete abs.tbByZone;
    }
    for (const subKey of ABSORPTION_SUB_MAPS) {
      if (base.absorption.subMaps[subKey] && abs[subKey]) {
        restoreLocMap(abs[subKey], base.absorption.subMaps[subKey]);
      }
    }
  } else if (!base.hasAbsorption) {
    delete system.absorption;
  }

  if (base.hasMovement && system.movement && typeof system.movement === "object") {
    const mv = system.movement;
    if (base.movement.hadSpd) mv.spd = base.movement.spd;
    else delete mv.spd;
    mv.halfMove = base.movement.halfMove;
    mv.move = base.movement.move;
    mv.charge = base.movement.charge;
    mv.run = base.movement.run;
    if (base.movement.hadFlyer) mv.flyer = copyShallowObj(base.movement.flyer);
    else delete mv.flyer;
    if (base.movement.hadSprintRun) mv.sprintRun = base.movement.sprintRun;
    else delete mv.sprintRun;
    if (base.movement.hadSprint) mv.sprint = base.movement.sprint;
    else delete mv.sprint;
  } else if (!base.hasMovement) {
    delete system.movement;
  }

  if (!preserveFrenzied) {
    if (base.hasConditions && system.conditions && typeof system.conditions === "object") {
      if (base.conditions.hadFrenzied) system.conditions.frenzied = base.conditions.frenzied;
      else delete system.conditions.frenzied;
    } else if (!base.hasConditions) {
      delete system.conditions;
    }
  }

  if (base.hadInitiative) system.initiative = base.initiative;
  else delete system.initiative;

  if (base.hadFearRating) system.fearRating = base.fearRating;
  else delete system.fearRating;

  if (base.hadSizeTotal) system.sizeTotal = base.sizeTotal;
  else delete system.sizeTotal;
  if (base.hadSizeMod) system.sizeMod = base.sizeMod;
  else delete system.sizeMod;

  if (base.hasPsyker && system.psyker && typeof system.psyker === "object") {
    system.psyker.rating = base.psyker.rating;
    system.psyker.currentRating = base.psyker.currentRating;
  }

  if (base.hadPsyForceField) {
    system.psyForceField = copyShallowObj(base.psyForceField);
  } else {
    delete system.psyForceField;
  }

  if (base.hadTechForceField) {
    system.techForceField = copyShallowObj(base.techForceField);
  } else {
    delete system.techForceField;
  }

  if (base.hasDerived && system.derived && typeof system.derived === "object") {
    if (base.derived.hadPsyForceField) {
      system.derived.psyForceField = copyShallowObj(base.derived.psyForceField);
    } else {
      delete system.derived.psyForceField;
    }
    if (base.derived.hadTechForceField) {
      system.derived.techForceField = copyShallowObj(base.derived.techForceField);
    } else {
      delete system.derived.techForceField;
    }
  } else if (!base.hasDerived) {
    delete system.derived;
  }

  if (base.hasWounds && system.wounds && typeof system.wounds === "object") {
    if (base.wounds.hadAblative) system.wounds.ablative = base.wounds.ablative;
    else delete system.wounds.ablative;
    if (base.wounds.hadMax) system.wounds.max = base.wounds.max;
    else delete system.wounds.max;
  }

  if (base.hasSkills && system.skills && typeof system.skills === "object") {
    for (const [k, val] of Object.entries(base.skills.totals)) {
      if (system.skills[k] && typeof system.skills[k] === "object") {
        system.skills[k].total = val;
      }
    }
  }

  if (base.hasGroupSkills && system.groupSkills && typeof system.groupSkills === "object") {
    for (const [gk, vals] of Object.entries(base.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries)) continue;
      for (let i = 0; i < vals.length && i < curEntries.length; i++) {
        if (curEntries[i] && typeof curEntries[i] === "object") {
          curEntries[i].total = vals[i];
        }
      }
    }
  }

  if (base.hasFatigue && system.fatigue && typeof system.fatigue === "object") {
    if (base.fatigue.hadMax) system.fatigue.max = base.fatigue.max;
    else delete system.fatigue.max;
    if (base.fatigue.hadPenaltyThreshold) system.fatigue.penaltyThreshold = base.fatigue.penaltyThreshold;
    else delete system.fatigue.penaltyThreshold;
  }

  if (base.hasEncumbrance && system.encumbrance && typeof system.encumbrance === "object") {
    if (base.encumbrance.hadMax) system.encumbrance.max = base.encumbrance.max;
    else delete system.encumbrance.max;
  }

  if (base.hasDeadMight && system.deadMight && typeof system.deadMight === "object") {
    if (base.deadMight.hadMax) system.deadMight.max = base.deadMight.max;
    else delete system.deadMight.max;
    if (base.deadMight.hadValue) system.deadMight.value = base.deadMight.value;
    else delete system.deadMight.value;
  }

  if (base.hasCognition && system.cognition && typeof system.cognition === "object") {
    if (base.cognition.hadMax) system.cognition.max = base.cognition.max;
    else delete system.cognition.max;
    if (base.cognition.hadRegen) system.cognition.regen = base.cognition.regen;
    else delete system.cognition.regen;
  }

  if (base.hasEnergy && system.energy && typeof system.energy === "object") {
    if (base.energy.hadBonusMax) system.energy.bonusMax = base.energy.bonusMax;
    else delete system.energy.bonusMax;
    if (base.energy.hadMaxTotal) system.energy.maxTotal = base.energy.maxTotal;
    else delete system.energy.maxTotal;
    if (base.energy.hadValue) system.energy.value = base.energy.value;
    else delete system.energy.value;
  }
}

/** Определить, изменил ли внешний код `system.conditions.frenzied` с момента снимка `post`. */
export function hasExternalFrenzyChange(system, post) {
  if (!post) return false;
  const curHas = Boolean(system?.conditions && Object.prototype.hasOwnProperty.call(system.conditions, "frenzied"));
  const curVal = curHas ? system.conditions.frenzied : undefined;
  const postHas = Boolean(post.conditions?.hadFrenzied);
  const postVal = postHas ? post.conditions.frenzied : undefined;
  return curVal !== postVal;
}
