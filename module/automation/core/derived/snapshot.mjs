// module/automation/core/derived/snapshot.mjs
// Единый WeakMap-снимок производных данных актора для строгой идемпотентности
// между applyDerivedEnhancements, applyActiveEffectsToDerived и applyFrenzyDerived.

import {
  CHAR_KEYS,
  HIT_LOCATIONS,
  ABSORPTION_SUB_MAPS,
  hasOwn,
  copyShallowObj,
  sameShallowValue,
  captureLocMap,
  matchesLocMap,
  restoreLocMap,
  captureFieldBag,
  matchesFieldBag,
  restoreFieldBag,
  MOVEMENT_SPEC,
  DERIVED_FF_SPEC,
  SIMPLE_POOL_BAGS,
  ROOT_SCALAR_KEYS,
  ROOT_SHALLOW_KEYS
} from "./snapshot-schema.mjs";

export { CHAR_KEYS, HIT_LOCATIONS, ABSORPTION_SUB_MAPS };

/**
 * Единый WeakMap снимков состояния:
 *   system → { base, preFrenzy, post, stages: { ae, frenzy, movement } }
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

export function captureDerivedSnapshot(system) {
  const chars = {};
  if (system?.characteristics && typeof system.characteristics === "object") {
    for (const [k, c] of Object.entries(system.characteristics)) {
      if (!c || typeof c !== "object") continue;
      chars[k] = {
        total: c.total,
        bonus: c.bonus,
        uncapped: c.uncapped,
        hadBonus: hasOwn(c, "bonus")
      };
    }
  }

  let absorption = null;
  if (system?.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    const armorOnly = captureLocMap(abs.armorOnly);
    const tbByZone = captureLocMap(abs.tbByZone);
    const subMaps = Object.fromEntries(ABSORPTION_SUB_MAPS.map(k => [k, captureLocMap(abs[k])]));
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

  const movement = captureFieldBag(system?.movement, MOVEMENT_SPEC);
  const conditions = system?.conditions && typeof system.conditions === "object"
    ? { ref: system.conditions, hadFrenzied: hasOwn(system.conditions, "frenzied"), frenzied: system.conditions.frenzied }
    : null;
  const derived = captureFieldBag(system?.derived, DERIVED_FF_SPEC);

  const rootScalars = {};
  for (const k of ROOT_SCALAR_KEYS) {
    rootScalars[k] = { had: hasOwn(system, k), val: system[k] };
  }
  const rootShallows = {};
  for (const k of ROOT_SHALLOW_KEYS) {
    rootShallows[k] = { had: hasOwn(system, k), val: copyShallowObj(system[k]) };
  }

  let skills = null;
  if (system?.skills && typeof system.skills === "object") {
    const totals = {}, misc = {};
    for (const [k, sk] of Object.entries(system.skills)) {
      if (!sk || typeof sk !== "object") continue;
      totals[k] = sk.total;
      if (Object.hasOwn(sk, "miscBonus")) misc[k] = sk.miscBonus;
    }
    skills = { ref: system.skills, totals, misc };
  }

  let groupSkills = null;
  if (system?.groupSkills && typeof system.groupSkills === "object") {
    const groups = {};
    for (const [gk, entries] of Object.entries(system.groupSkills)) {
      if (Array.isArray(entries)) {
        groups[gk] = entries.map(e => (e && typeof e === "object" ? e.total : undefined));
      }
    }
    groupSkills = { ref: system.groupSkills, groups };
  }

  const pools = {};
  for (const [name, spec, keepRef] of SIMPLE_POOL_BAGS) {
    pools[name] = captureFieldBag(system?.[name], spec, { keepRef });
  }

  return {
    chars,
    absorption,
    movement,
    conditions,
    derived,
    rootScalars,
    rootShallows,
    skills,
    groupSkills,
    pools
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

  if (post.absorption) {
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

  if (post.movement) {
    if (!matchesFieldBag(system.movement, post.movement, MOVEMENT_SPEC)) return false;
  } else if (system.movement && typeof system.movement === "object") {
    return false;
  }

  if (post.conditions && system.conditions && system.conditions !== post.conditions.ref) return false;

  for (const k of ROOT_SCALAR_KEYS) {
    if (system[k] !== post.rootScalars[k].val) return false;
  }
  for (const k of ROOT_SHALLOW_KEYS) {
    if (!sameShallowValue(system[k], post.rootShallows[k].val)) return false;
  }

  if (post.derived) {
    if (!matchesFieldBag(system.derived, post.derived, DERIVED_FF_SPEC)) return false;
  } else if (
    system.derived && typeof system.derived === "object"
    && (hasOwn(system.derived, "psyForceField") || hasOwn(system.derived, "techForceField"))
  ) {
    return false;
  }

  if (post.skills) {
    if (!system.skills || system.skills !== post.skills.ref) return false;
    for (const [k, val] of Object.entries(post.skills.totals)) {
      if (system.skills[k]?.total !== val || system.skills[k]?.miscBonus !== post.skills.misc[k]) return false;
    }
  }

  if (post.groupSkills) {
    if (!system.groupSkills || system.groupSkills !== post.groupSkills.ref) return false;
    for (const [gk, vals] of Object.entries(post.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries) || curEntries.length !== vals.length) return false;
      for (let i = 0; i < vals.length; i++) {
        if ((curEntries[i]?.total) !== vals[i]) return false;
      }
    }
  }

  for (const [name, spec, checkRef] of SIMPLE_POOL_BAGS) {
    if (post.pools[name] && !matchesFieldBag(system[name], post.pools[name], spec, { checkRef })) {
      return false;
    }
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

  if (base.absorption && system.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    abs.toughnessBonus = base.absorption.toughnessBonus;
    restoreLocMap(abs, base.absorption.locs);
    if (base.absorption.hadArmorOnly && abs.armorOnly) restoreLocMap(abs.armorOnly, base.absorption.armorOnly);
    else if (!base.absorption.hadArmorOnly) delete abs.armorOnly;
    if (base.absorption.hadTbByZone && abs.tbByZone) restoreLocMap(abs.tbByZone, base.absorption.tbByZone);
    else if (!base.absorption.hadTbByZone) delete abs.tbByZone;
    for (const subKey of ABSORPTION_SUB_MAPS) {
      if (base.absorption.subMaps[subKey] && abs[subKey]) {
        restoreLocMap(abs[subKey], base.absorption.subMaps[subKey]);
      }
    }
  } else if (!base.absorption) {
    delete system.absorption;
  }

  if (base.movement && system.movement && typeof system.movement === "object") {
    restoreFieldBag(system.movement, base.movement, MOVEMENT_SPEC);
  } else if (!base.movement) {
    delete system.movement;
  }

  if (!preserveFrenzied) {
    if (base.conditions && system.conditions && typeof system.conditions === "object") {
      if (base.conditions.hadFrenzied) system.conditions.frenzied = base.conditions.frenzied;
      else delete system.conditions.frenzied;
    } else if (!base.conditions) {
      delete system.conditions;
    }
  }

  for (const k of ROOT_SCALAR_KEYS) {
    if (base.rootScalars[k].had) system[k] = base.rootScalars[k].val;
    else delete system[k];
  }
  for (const k of ROOT_SHALLOW_KEYS) {
    if (base.rootShallows[k].had) system[k] = copyShallowObj(base.rootShallows[k].val);
    else delete system[k];
  }

  if (base.derived && system.derived && typeof system.derived === "object") {
    restoreFieldBag(system.derived, base.derived, DERIVED_FF_SPEC);
  } else if (!base.derived) {
    delete system.derived;
  }

  if (base.skills && system.skills && typeof system.skills === "object") {
    for (const [k, val] of Object.entries(base.skills.totals)) {
      const sk = system.skills[k];
      if (!sk || typeof sk !== "object") continue;
      sk.total = val;
      if (Object.hasOwn(base.skills.misc, k)) sk.miscBonus = base.skills.misc[k];
      else if (Object.hasOwn(sk, "miscBonus")) delete sk.miscBonus;
    }
  }

  if (base.groupSkills && system.groupSkills && typeof system.groupSkills === "object") {
    for (const [gk, vals] of Object.entries(base.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries)) continue;
      for (let i = 0; i < vals.length && i < curEntries.length; i++) {
        if (curEntries[i] && typeof curEntries[i] === "object") curEntries[i].total = vals[i];
      }
    }
  }

  for (const [name, spec] of SIMPLE_POOL_BAGS) {
    if (base.pools[name] && system[name] && typeof system[name] === "object") {
      restoreFieldBag(system[name], base.pools[name], spec);
    }
  }
}

/** Определить, изменил ли внешний код `system.conditions.frenzied` с момента снимка `post`. */
export function hasExternalFrenzyChange(system, post) {
  if (!post) return false;
  const curHas = Boolean(system?.conditions && hasOwn(system.conditions, "frenzied"));
  const curVal = curHas ? system.conditions.frenzied : undefined;
  const postHas = Boolean(post.conditions?.hadFrenzied);
  const postVal = postHas ? post.conditions.frenzied : undefined;
  return curVal !== postVal;
}
