// module/automation/apps/elite-hub/state.mjs
// Чистый расчёт бонусов характеристик, капов стадий, чтение/сериализация и иммутабельная мутация состояния двигателей.

import {
  MODULE_ID,
  clamp,
  setFlag,
  getAutoFlag,
  actorItems,
  extractTraitRating
} from "../../core/utils.mjs";
import { isImplantInstalled } from "../../core/actor-access.mjs";
import { resolveImplantEffects } from "../../../constants/implant-mechanics.mjs";
import { CORE_ELITE_ENGINES, resolveEngineDef } from "./definitions.mjs";

const CHAR_UNNATURAL_PATTERNS = {
  ws:  /unnatural\s+(?:ws|weapon\s+skill)|сверхъест\.?\s+(?:ws|оружейн)/i,
  bs:  /unnatural\s+(?:bs|ballistic\s+skill)|сверхъест\.?\s+(?:bs|стрелков)/i,
  s:   /unnatural\s+(?:s\b|strength)|сверхъест\.?\s+(?:s\b|сил)/i,
  t:   /unnatural\s+(?:t\b|toughness)|сверхъест\.?\s+(?:t\b|стойк)/i,
  ag:  /unnatural\s+(?:ag|a\b|agility)|сверхъест\.?\s+(?:a\b|ловк)/i,
  int: /unnatural\s+(?:int|i\b|intelligence)|сверхъест\.?\s+(?:i\b|интеллект)/i,
  per: /unnatural\s+(?:per|p\b|perception)|сверхъест\.?\s+(?:p\b|воспр)/i,
  wp:  /unnatural\s+(?:wp|w\b|willpower)|сверхъест\.?\s+(?:w\b|вол)/i,
  fel: /unnatural\s+(?:fel|f\b|fellowship)|сверхъест\.?\s+(?:f\b|общит|товар)/i,
  inf: /unnatural\s+(?:inf|influence)|сверхъест\.?\s+(?:inf|влиян)/i
};

const PACT_STAGE_RE = /(?:pact\s*stage|стадия\s*пакта)\s*(\d)/i;

/**
 * Извлечь суммарный рейтинг Unnatural (charKey) из предметов актора (черты/таланты/импланты).
 */
function extractUnnaturalFromItems(actor, charKey) {
  const k = String(charKey || "").toLowerCase();
  const re = CHAR_UNNATURAL_PATTERNS[k];
  let total = 0;
  let floorMax = 0;
  for (const item of actorItems(actor)) {
    if (!["trait", "talent", "implant", "cybernetic", "ability"].includes(item?.type)) continue;
    if (item.type === "implant" || item.type === "cybernetic") {
      if (!isImplantInstalled(item)) continue;
      const impFx = resolveImplantEffects(item);
      let matchedViaFx = false;
      if (impFx.charBonuses[k]) {
        total += Number(impFx.charBonuses[k]) || 0;
        matchedViaFx = true;
      }
      if (impFx.unnaturalFloor[k] > 0) {
        floorMax = Math.max(floorMax, Number(impFx.unnaturalFloor[k]) || 0);
        matchedViaFx = true;
      }
      if (!matchedViaFx && re && re.test(String(item.name || ""))) {
        const rating = extractTraitRating(item, 0);
        if (rating > 0) total += rating;
      }
      continue;
    }
    const fx = item.system?.effects || {};
    let matchedViaFx = false;
    if (String(fx.charBonusStat || "").toLowerCase() === k && Number(fx.charBonusValue)) {
      total += Number(fx.charBonusValue);
      matchedViaFx = true;
    }
    if (Array.isArray(fx.charBonuses)) {
      for (const cb of fx.charBonuses) {
        if (String(cb?.stat || "").toLowerCase() === k && Number(cb?.value)) {
          total += Number(cb.value);
          matchedViaFx = true;
        }
      }
    }
    if (!matchedViaFx && re && re.test(String(item.name || ""))) {
      const rating = extractTraitRating(item, 0);
      if (rating > 0) total += rating;
    }
  }
  return Math.max(total, floorMax);
}

/**
 * Вычислить актуальный бонус характеристики (например P.b или F.b) с учётом Unnatural.
 * Не дублирует Unnatural, если prepareCharacterData уже внёс traitCharBonus в char.bonus.
 */
export function getCharacteristicBonus(actor, charKey, minVal = 1) {
  const k = String(charKey || "").toLowerCase();
  const sys = actor?.system || {};
  const ch = sys.characteristics?.[k] || {};
  const hasPreparedTraits = sys.traitCharBonus != null && typeof sys.traitCharBonus === "object";

  if (hasPreparedTraits && Number.isFinite(Number(ch.bonus))) {
    return Math.max(minVal, Math.trunc(Number(ch.bonus)));
  }

  const unSys = (Number(ch.supernatural) || 0)
    + (Number(sys.traitCharBonus?.[k]) || 0)
    + (Number(sys.pathCharBonus?.[k]) || 0);
  const unItems = extractUnnaturalFromItems(actor, k);
  const unTotal = Math.max(unSys, unItems);

  const rawTotal = ch.total ?? ch.base;
  if (rawTotal != null && Number.isFinite(Number(rawTotal))) {
    const derived = Math.floor(Number(rawTotal) / 10) + unTotal;
    const explicit = Number.isFinite(Number(ch.bonus)) ? Number(ch.bonus) : 0;
    return Math.max(minVal, Math.trunc(Math.max(explicit, derived)));
  }

  if (Number.isFinite(Number(ch.bonus))) {
    return Math.max(minVal, Math.trunc(Number(ch.bonus) + unTotal));
  }

  return Math.max(minVal, unTotal);
}

/**
 * Попытаться определить Стадию Пакта (0..5) по талантам актора, если во флаге стадия ещё не сохранена.
 */
function detectStageFromActorItems(actor, def) {
  if (!def?.hasStages) return 0;
  let highest = 0;
  for (const item of actorItems(actor)) {
    if (!["talent", "trait", "ability"].includes(item?.type)) continue;
    const name = String(item.name || "");
    const m = name.match(PACT_STAGE_RE);
    if (!m) continue;
    const stageNum = clamp(Number(m[1]), 0, def.maxStage ?? 5);
    const mentionsOther = Object.values(CORE_ELITE_ENGINES).some(
      other => other.key !== def.key && other.hasStages && other.matcher.test(name)
    );
    if (!mentionsOther && stageNum > highest) highest = stageNum;
  }
  return highest;
}

/**
 * Вычислить динамические лимиты двигателя для актора и выбранной Стадии Пакта.
 */
export function computeEngineCaps(defOrKey, actor = null, stage = 0) {
  const def = resolveEngineDef(defOrKey);
  if (!def) return {};
  const effStage = def.hasStages ? clamp(Math.trunc(Number(stage) || 0), 0, def.maxStage ?? 5) : 0;
  const caps = { stage: effStage };

  if (def.stageCaps) {
    for (const [k, arr] of Object.entries(def.stageCaps)) {
      if (Array.isArray(arr) && arr.length > 0) {
        caps[k] = arr[clamp(effStage, 0, arr.length - 1)];
      }
    }
  }

  if (def.dynamicCaps) {
    for (const [k, spec] of Object.entries(def.dynamicCaps)) {
      if (typeof spec === "number") {
        caps[k] = spec;
      } else if (Array.isArray(spec?.maxOf) && spec.maxOf.length) {
        const vals = spec.maxOf.map(ch => getCharacteristicBonus(actor, ch, 0));
        caps[k] = Math.max(spec.min ?? 1, ...vals);
      } else if (spec?.char) {
        let val = getCharacteristicBonus(actor, spec.char, spec.min ?? 1);
        if (spec.halfCeil) {
          val = Math.max(spec.min ?? 1, Math.ceil(val / 2));
        }
        if (Number.isFinite(Number(spec.max))) {
          val = Math.min(Number(spec.max), val);
        }
        if (spec.bonusIfTalent?.matcher && actor) {
          const hasTal = actorItems(actor).some(
            it => (it?.type === "talent" || it?.type === "trait") && spec.bonusIfTalent.matcher.test(String(it.name || ""))
          );
          if (hasTal) val += Number(spec.bonusIfTalent.value) || 0;
        }
        caps[k] = val;
      }
    }
  }

  const primaryDef = def.counters.find(c => c.key === def.primaryCounter) || def.counters[0];
  if (primaryDef) {
    caps.primaryCounter = primaryDef.key;
    caps.primaryMax = Number(caps[primaryDef.capKey]) || 0;
  }
  return caps;
}

/**
 * Собрать актуальное состояние двигателя из флага `warhammer-dbc.eliteEngines.<key>`
 * (с фоллбэком на legacy `warhammer-dbc-automation`).
 */
export function getEngineState(actor, engineKey) {
  const def = resolveEngineDef(engineKey);
  if (!def) return null;

  const saved = getAutoFlag(actor, `eliteEngines.${def.key}`)
    ?? getAutoFlag(actor, `eliteEngines.${def.slug}`)
    ?? null;

  const rawStage = saved?.stage != null ? Number(saved.stage) : detectStageFromActorItems(actor, def);
  const stage = def.hasStages ? clamp(Math.trunc(rawStage || 0), 0, def.maxStage ?? 5) : 0;
  const caps = computeEngineCaps(def, actor, stage);

  const counters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(caps[cDef.capKey]) || 0);
    const savedVal = saved?.counters?.[cDef.key];
    const fallback = cDef.defaultValue === "max" ? cap : (Number(cDef.defaultValue) || 0);
    counters[cDef.key] = clamp(savedVal != null ? Number(savedVal) : fallback, 0, cap);
  }

  const toggles = {};
  for (const tDef of (def.toggles || [])) {
    toggles[tDef.key] = Boolean(saved?.toggles?.[tDef.key]);
  }

  const lists = {};
  for (const lDef of (def.lists || [])) {
    const rawList = Array.isArray(saved?.lists?.[lDef.key]) ? saved.lists[lDef.key] : [];
    lists[lDef.key] = rawList
      .map(v => String(v ?? "").trim())
      .filter(Boolean)
      .slice(0, lDef.max || 16);
  }

  return {
    key: def.key,
    slug: def.slug,
    stage,
    caps,
    counters,
    thirstSpent: saved?.thirstSpent ?? null,
    toggles,
    lists
  };
}

/**
 * Чистая иммутабельная мутация счётчика состояния двигателя с клампингом в [0, max].
 * Поддерживает как канонический объект состояния (`{ counters, caps, ... }`), так и плоский словарь счётчиков.
 */
export function mutateEngineCounter(state, key, delta, max) {
  if (!state || typeof state !== "object" || !key) return state;

  if (state.counters && typeof state.counters === "object") {
    const cur = Number(state.counters[key]) || 0;
    let upper = Number(max);
    if (!Number.isFinite(upper)) {
      const def = resolveEngineDef(state.key || state.slug);
      const cDef = def?.counters?.find(c => c.key === key);
      const capVal = cDef ? state.caps?.[cDef.capKey] : undefined;
      upper = Number.isFinite(Number(capVal)) ? Number(capVal) : Number.MAX_SAFE_INTEGER;
    }
    const nextVal = clamp(cur + (Number(delta) || 0), 0, Math.max(0, upper));
    return {
      ...state,
      counters: {
        ...state.counters,
        [key]: nextVal
      }
    };
  }

  const cur = Number(state[key]) || 0;
  const upper = Number.isFinite(Number(max)) ? Math.max(0, Number(max)) : Number.MAX_SAFE_INTEGER;
  const nextVal = clamp(cur + (Number(delta) || 0), 0, upper);
  return {
    ...state,
    [key]: nextVal
  };
}

export function serializeEngineState(state) {
  return {
    stage: state.stage,
    ...(state.thirstSpent ? { thirstSpent: state.thirstSpent } : {}),
    counters: { ...state.counters },
    toggles: { ...state.toggles },
    lists: Object.fromEntries(Object.entries(state.lists || {}).map(([k, arr]) => [k, [...arr]]))
  };
}

export async function saveEngineState(actor, def, state) {
  await setFlag(actor, MODULE_ID, `eliteEngines.${def.key}`, serializeEngineState(state));
  return state;
}
