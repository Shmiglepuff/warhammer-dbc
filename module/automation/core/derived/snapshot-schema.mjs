// module/automation/core/derived/snapshot-schema.mjs
// Константы полей производных данных и декларативные утилиты захвата/сверки/восстановления
// снимков состояния `system` для идемпотентности пайплайна derived-effects.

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

export const hasOwn = (obj, k) => Boolean(obj && Object.prototype.hasOwnProperty.call(obj, k));

export function copyShallowObj(val) {
  return val && typeof val === "object" ? { ...val } : val;
}

export function sameShallowValue(a, b) {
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

export function captureLocMap(obj) {
  if (!obj || typeof obj !== "object") return null;
  return Object.fromEntries(HIT_LOCATIONS.map(loc => [loc, obj[loc]]));
}

export function matchesLocMap(cur, snap) {
  if (!snap) return true;
  if (!cur || typeof cur !== "object") return false;
  for (const loc of HIT_LOCATIONS) {
    if (cur[loc] !== snap[loc]) return false;
  }
  return true;
}

export function restoreLocMap(target, snap) {
  if (!target || typeof target !== "object" || !snap) return;
  for (const loc of HIT_LOCATIONS) {
    target[loc] = snap[loc];
  }
}

/**
 * Захватить простой подобъект с опциональными ключами (`had*` флаги + ссылка `ref`).
 * spec: Array<{ key: string, shallow?: boolean, optional?: boolean }>
 */
export function captureFieldBag(obj, spec, { keepRef = true } = {}) {
  if (!obj || typeof obj !== "object") return null;
  const out = keepRef ? { ref: obj } : {};
  for (const f of spec) {
    if (f.optional) out[`had_${f.key}`] = hasOwn(obj, f.key);
    out[f.key] = f.shallow ? copyShallowObj(obj[f.key]) : obj[f.key];
  }
  return out;
}

export function matchesFieldBag(cur, snap, spec, { checkRef = true } = {}) {
  if (!snap) return true;
  if (!cur || typeof cur !== "object") return false;
  if (checkRef && cur !== snap.ref) return false;
  for (const f of spec) {
    if (f.onlyIfHad && !snap[`had_${f.key}`]) continue;
    const eq = f.shallow
      ? sameShallowValue(cur[f.key], snap[f.key])
      : cur[f.key] === snap[f.key];
    if (!eq) return false;
  }
  return true;
}

export function restoreFieldBag(cur, snap, spec) {
  if (!cur || typeof cur !== "object" || !snap) return;
  for (const f of spec) {
    if (f.optional && !snap[`had_${f.key}`]) {
      delete cur[f.key];
    } else {
      cur[f.key] = f.shallow ? copyShallowObj(snap[f.key]) : snap[f.key];
    }
  }
}

export const MOVEMENT_SPEC = Object.freeze([
  { key: "spd", optional: true },
  { key: "halfMove" },
  { key: "move" },
  { key: "charge" },
  { key: "run" },
  { key: "flyer", optional: true, shallow: true },
  { key: "sprintRun", optional: true },
  { key: "sprint", optional: true }
]);

export const PSYKER_SPEC = Object.freeze([
  { key: "rating" },
  { key: "currentRating" }
]);

export const WOUNDS_SPEC = Object.freeze([
  { key: "ablative", optional: true },
  { key: "max", optional: true, onlyIfHad: true }
]);

export const FATIGUE_SPEC = Object.freeze([
  { key: "max", optional: true },
  { key: "penaltyThreshold", optional: true, onlyIfHad: true }
]);

export const ENCUMBRANCE_SPEC = Object.freeze([
  { key: "max", optional: true }
]);

export const DEAD_MIGHT_SPEC = Object.freeze([
  { key: "max", optional: true },
  { key: "value", optional: true, onlyIfHad: true }
]);

export const COGNITION_SPEC = Object.freeze([
  { key: "max", optional: true },
  { key: "regen", optional: true }
]);

export const ENERGY_SPEC = Object.freeze([
  { key: "bonusMax", optional: true, onlyIfHad: true },
  { key: "maxTotal", optional: true, onlyIfHad: true },
  { key: "value", optional: true, onlyIfHad: true }
]);

export const DERIVED_FF_SPEC = Object.freeze([
  { key: "psyForceField", optional: true, shallow: true },
  { key: "techForceField", optional: true, shallow: true }
]);

export const SIMPLE_POOL_BAGS = Object.freeze([
  ["psyker", PSYKER_SPEC, true],
  ["wounds", WOUNDS_SPEC, false],
  ["fatigue", FATIGUE_SPEC, true],
  ["encumbrance", ENCUMBRANCE_SPEC, true],
  ["deadMight", DEAD_MIGHT_SPEC, true],
  ["cognition", COGNITION_SPEC, true],
  ["energy", ENERGY_SPEC, true]
]);

export const ROOT_SCALAR_KEYS = Object.freeze([
  "initiative", "fearRating", "sizeTotal", "sizeMod"
]);

export const ROOT_SHALLOW_KEYS = Object.freeze([
  "psyForceField", "techForceField", "aeUnnaturalBonus"
]);
