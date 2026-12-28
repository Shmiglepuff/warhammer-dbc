// module/automation/core/derived/ae/modes-collect.mjs
// Режимы ActiveEffect Foundry v10-v14, парсинг числовых изменений, сбор всех
// применимых изменений (включая Item-transferred AE) и расчёт standalone AE-аблатива.

import { isDuplicateSustainedPsyEffect } from "../../utils.mjs";
import { actorApplicableEffects } from "../../actor-access.mjs";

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
  const legacy = types ? null : globalThis.CONST?.ACTIVE_EFFECT_MODES ?? null;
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

// В сохранённых эффектах 0.9.17 узкий бонус к навыку записан как бонус
// ко всей характеристике. Используем исходные адресные бонусы без миграции мира.
function squadChanges(effect, changes) {
  const f = effect.flags?.["warhammer-dbc"];
  if (!f?.squadModeManaged || !(f.squadModeKind === "solo" || f.squadModeAbilityId === "regroup")) return changes;
  const skills = f.squadModeMods?.skillBonuses;
  if (!skills || !changes.some(ch => ch?.key?.startsWith("wda.char."))) return changes;
  return [
    ...changes.filter(ch => !ch?.key?.startsWith("wda.char.")),
    ...Object.entries(skills).map(([skill, value]) => ({ key: `wda.skill.${skill}`, type: "add", value }))
  ];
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
    for (const ch of squadChanges(effect, changes)) {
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

/** Заполнить чистые нулевые поля system.wda / frenzy при отсутствии AE и Ярости (без 3× captureDerivedSnapshot). */
export function resetCleanDerivedWda(system) {
  system.wda ??= {};
  system.aeUnnaturalBonus = {};
  Object.assign(system.wda, {
    aeCharDeltas: {}, aeInit: 0, aeAblative: 0, aeFlyer: 0, hasAeFlyer: false,
    aeReactions: 0,
    aeForceField: 0, aeTechForceField: 0, aeAppliedCount: 0,
    frenzyActive: false, frenzyCanParry: false, frenzyMods: null, frenzyNote: ""
  });
  system.conditions ??= {};
  system.conditions.frenzied = false;
}
