// module/seed/libraries/diff-helpers.mjs
// Глубокое сравнение полей, каноническая нормализация system.effects с явными
// ключами удаления `system.effects.-=<key>: null` для Foundry Document#update и вывод slug.

import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import { SYSTEM_DEFAULTS } from "../../data/defaults.mjs";
import { deepEqual } from "../world-sync/utils.mjs";

const EFFECTS_OWNER_TYPES = new Set([
  "weaponMod", "armorMod", "implant", "gear", "tool",
  "vehicleGear", "vehicleTrait", "trait", "talent", "mutation",
  "psychicPower", "techPower"
]);

export function _valEqual(a, b) {
  return deepEqual(a, b);
}

export function _canonicalEffects(typeKey, rawEffects) {
  const defFx = typeKey ? SYSTEM_DEFAULTS.Item?.[typeKey]?.effects : null;
  if (!defFx || typeof defFx !== "object") {
    return rawEffects && typeof rawEffects === "object" ? JSON.parse(JSON.stringify(rawEffects)) : null;
  }
  const base = JSON.parse(JSON.stringify(defFx));
  if (rawEffects && typeof rawEffects === "object") {
    for (const [k, v] of Object.entries(rawEffects)) {
      if (v === undefined) continue;
      if (
        v && typeof v === "object" && !Array.isArray(v) &&
        base[k] && typeof base[k] === "object" && !Array.isArray(base[k])
      ) {
        base[k] = { ...base[k], ...JSON.parse(JSON.stringify(v)) };
      } else {
        base[k] = JSON.parse(JSON.stringify(v));
      }
    }
  }
  return base;
}

export function _diffEffects(curEffects, wantEffects, typeKey = "") {
  if (typeKey && SYSTEM_DEFAULTS.Item?.[typeKey]?.effects) {
    if (wantEffects === undefined && !EFFECTS_OWNER_TYPES.has(typeKey)) return false;
    const wantFull = _canonicalEffects(typeKey, wantEffects);
    const curFull  = _canonicalEffects(typeKey, curEffects);
    if (!_valEqual(curFull, wantFull)) return true;
    if (curEffects && typeof curEffects === "object") {
      for (const k of Object.keys(curEffects)) {
        if (!(k in wantFull)) return true;
      }
    }
    return false;
  }
  if (!wantEffects || typeof wantEffects !== "object") return false;
  const keys = new Set([
    ...Object.keys(wantEffects),
    ...(curEffects && typeof curEffects === "object" ? Object.keys(curEffects) : [])
  ]);
  for (const k of keys) {
    if (!(k in wantEffects)) {
      const cv = curEffects?.[k];
      if (cv !== undefined && cv !== null && cv !== "" && cv !== 0 && cv !== false
        && !(Array.isArray(cv) && cv.length === 0)
        && !(typeof cv === "object" && !Array.isArray(cv) && Object.keys(cv).length === 0)) {
        return true;
      }
      continue;
    }
    if (!_valEqual(curEffects?.[k], wantEffects[k])) return true;
  }
  return false;
}

/**
 * Применить патч `system.effects` и выписать явные ключи удаления `system.effects.-=<key>: null`
 * для любых устаревших ключей, отсутствующих в каноническом `wantFull`.
 */
export function _applyEffectsPatch(curEffects, wantEffects, patch, typeKey = "") {
  if (!_diffEffects(curEffects, wantEffects, typeKey)) return false;
  const wantFull = typeKey ? _canonicalEffects(typeKey, wantEffects) : wantEffects;
  if (!wantFull || typeof wantFull !== "object") return false;
  patch["system.effects"] = wantFull;
  if (curEffects && typeof curEffects === "object") {
    for (const ek of Object.keys(curEffects)) {
      if (!(ek in wantFull)) {
        patch[`system.effects.-=${ek}`] = null;
      }
    }
  }
  return true;
}

export function _diffSystemFields(cur = {}, want = {}, keys, patch = {}, typeKey = "") {
  for (const k of keys) {
    if (k === "effects") {
      if ("system.effects" in patch) continue;
      _applyEffectsPatch(cur.effects, want.effects, patch, typeKey);
      continue;
    }
    if (want[k] === undefined) continue;
    if (!_valEqual(cur[k], want[k])) patch[`system.${k}`] = want[k];
  }
  return patch;
}

export function _withSlug(entry, defaultType) {
  const sys = entry?.system || {};
  if (sys.slug) return sys;
  const slug = inferMechSlug({ ...entry, type: entry?.type || defaultType, system: sys });
  return slug ? { ...sys, slug } : sys;
}
