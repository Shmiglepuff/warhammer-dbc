// module/sheets/character/tech-rules.mjs
// Чистые Node-безопасные правила активации Техночудес и общий переключатель Процессов/Доктрин.
// Единый источник правды для живого предпросмотра (tech-dialog.mjs), выполнения (tech-execute.mjs) и HUD.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { resolveTechCastPreview } from "../../helpers/tech-preview.mjs";
import { parsePsyProps, psyValue } from "../../combat/psy-formula.mjs";

function getActorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  return [...raw];
}

function parseOptionalInt(val) {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
}

function parsePropsFallback(text) {
  if (!text) return [];
  return parsePsyProps(text).map(e => ({ rating2: 0, ...e }));
}

/** Проверяет, относится ли Техночудо к типу «Доктрина» (макс. 1 активная одновременно, стр. 367). */
export function isTechDoctrine(item) {
  const sys = item?.system || {};
  const meta = techMeta(sys);
  if (sys.miracleType === "doctrine") return true;
  if (Array.isArray(meta.extraTypes) && meta.extraTypes.some(e => e?.type === "doctrine")) return true;
  return /Доктрина|Doctrine/i.test(`${sys.subtype || ""} ${item?.name || ""}`);
}

/**
 * Общий переключатель поддержания Процесса Техночуда (используется листом, активацией и HUD).
 * Гарантирует правило «максимум 1 активная Доктрина» (выключает предыдущую и сбрасывает её снимок)
 * и корректно очищает runtime-снимок `activatedX`/`activatedDoS`/`activatedIronMod`/`activatedIbDelta` при снятии.
 *
 * @param {object} actor
 * @param {object} item
 * @param {boolean} nextVal
 * @param {{ xVal?: number, deg?: number, ironMod?: number, ironIbDelta?: number }|null} [snapshot]
 * @returns {Promise<{ sustained: boolean, deactivated: string[] }>}
 */
export async function toggleTechSustain(actor, item, nextVal, snapshot = null) {
  const on = Boolean(nextVal);
  if (!actor || !item) return { sustained: false, deactivated: [] };

  const resetPatch = {
    "system.sustained": false,
    "system.activatedX": 0,
    "system.activatedDoS": 0,
    "system.activatedIronMod": 0,
    "system.activatedIbDelta": 0
  };

  if (!on) {
    await item.update(resetPatch);
    return { sustained: false, deactivated: [] };
  }

  const sys = item.system || {};
  const meta = techMeta(sys);
  const snap = snapshot && typeof snapshot === "object" ? snapshot : null;

  let ironMod = Number(sys.activatedIronMod) || 0;
  let ironIbDelta = Number(sys.activatedIbDelta) || 0;
  if (snap) {
    ironMod = Number(snap.ironMod) || 0;
    ironIbDelta = Number(snap.ironIbDelta) || 0;
  } else if (meta.iron) {
    const pv = resolveTechCastPreview(actor, sys);
    ironMod = pv.ironEval.ok ? pv.ironEval.ironMod : 0;
    ironIbDelta = pv.ironEval.ok ? pv.ironEval.ironIbDelta : 0;
  }

  const baseX = snap?.xVal ?? (Number(sys.activatedX) || Number(sys.xMin) || Number(sys.rating) || 1);
  const actPatch = {
    "system.sustained": true,
    "system.activatedX": Math.max(0, Math.trunc(Number(baseX) || 0)),
    "system.activatedDoS": Math.max(1, Math.trunc(Number(snap?.deg ?? sys.activatedDoS) || 1)),
    "system.activatedIronMod": ironMod,
    "system.activatedIbDelta": ironIbDelta
  };

  const deactivated = [];
  if (isTechDoctrine(item)) {
    const updates = [{ _id: item.id, ...actPatch }];
    for (const other of getActorItems(actor)) {
      if (!other || other.id === item.id || other.type !== "techPower" || !other.system?.sustained) continue;
      if (isTechDoctrine(other)) {
        updates.push({ _id: other.id, ...resetPatch });
        deactivated.push(String(other.name || ""));
      }
    }
    if (updates.length > 1 && typeof actor.updateEmbeddedDocuments === "function") {
      await actor.updateEmbeddedDocuments("Item", updates);
      return { sustained: true, deactivated };
    }
  }

  await item.update(actPatch);
  return { sustained: true, deactivated };
}

/**
 * Единый чистый расчёт плана активации Техночуда (порог, Железо, переменная X,
 * профиль/вариация, стоимость Когниции и Энергии с формулами, Компенсатор вкл. X=0,
 * нехватка Энергии → Усталость, Славословие и авто-поддержание Процесса/Доктрины).
 *
 * @param {object} actor
 * @param {object} item
 * @param {object} [opts]
 * @param {{ getFatiguePenalty?: (charKey: string) => number }} [hooks]
 */
export function computeTechActivationPlan(actor, item, opts = {}, hooks = {}) {
  const sys = item?.system || {};
  const aSys = actor?.system || {};
  const meta0 = techMeta(sys);

  const hasVariableX = Boolean(sys.variableX) || Boolean(meta0.hasVariableX);
  const xMinRaw = Number(sys.xMin);
  const xMin = Number.isFinite(xMinRaw) && xMinRaw >= 0 ? Math.trunc(xMinRaw) : 1;
  const xMaxRaw = Number(sys.xMax);
  const xMax = Number.isFinite(xMaxRaw) && xMaxRaw >= xMin ? Math.trunc(xMaxRaw) : Math.max(10, xMin);

  const rawExplicitX = opts.xVal !== undefined && opts.xVal !== null && opts.xVal !== ""
    ? Number(opts.xVal)
    : (opts.x !== undefined && opts.x !== null && opts.x !== "" ? Number(opts.x) : NaN);

  let xVal;
  if (Number.isFinite(rawExplicitX)) {
    const t = Math.trunc(rawExplicitX);
    xVal = hasVariableX ? Math.max(xMin, Math.min(xMax, t)) : Math.max(0, t);
  } else {
    const defX = Number(sys.activatedX) || (hasVariableX ? xMin : (Number(sys.rating) || 1));
    const t = Math.trunc(Number.isFinite(defX) ? defX : 1);
    xVal = hasVariableX ? Math.max(xMin, Math.min(xMax, t)) : Math.max(0, t);
  }

  const getFatiguePenalty = typeof hooks?.getFatiguePenalty === "function"
    ? hooks.getFatiguePenalty
    : (typeof opts?.getFatiguePenalty === "function" ? opts.getFatiguePenalty : undefined);

  const preview = resolveTechCastPreview(actor, sys, {
    x: xVal,
    extraMod: 0,
    ...(getFatiguePenalty ? { getFatiguePenalty } : {})
  });

  const skillKey = preview.skillKey;
  const skillChar = SKILLS_DEF[skillKey]?.char
    || GROUP_SKILLS_DEF[skillKey]?.char
    || (CHARACTERISTICS[skillKey] ? skillKey : "int");

  const ironEval = preview.ironEval;
  const ironOptional = Boolean(sys.ironOptional);
  const ironBlocked = !ironEval.ok && !ironOptional;
  const ironMod = ironEval.ok ? ironEval.ironMod : 0;
  const ironIbDelta = ironEval.ok ? ironEval.ironIbDelta : 0;

  // Стоимость ⚙ / ⚡ (уважаем полные формулы через psyValue, затем ручные оверрайды из диалога)
  const costCtx = {
    x: xVal,
    size: Number(aSys.sizeTotal ?? aSys.size) || 0,
    ironIbDelta,
    allowRawChars: true,
    actor
  };

  let baseCogCost = preview.cogCost;
  if (String(sys.cognitionCostFormula || "").trim()) {
    const evaluatedCog = psyValue(sys.cognitionCostFormula, costCtx);
    if (evaluatedCog != null && Number.isFinite(evaluatedCog)) {
      baseCogCost = Math.max(0, Math.round(evaluatedCog) + (Number(preview.engineseerCogPen) || 0));
    }
  }

  let baseEnCost = preview.enCost;
  if (String(sys.energyCostFormula || "").trim()) {
    const evaluatedEn = psyValue(sys.energyCostFormula, costCtx);
    if (evaluatedEn != null && Number.isFinite(evaluatedEn)) {
      baseEnCost = Math.max(0, Math.round(evaluatedEn));
    }
  }

  const overrideCog = parseOptionalInt(opts.overrideCog);
  const overrideEn = parseOptionalInt(opts.overrideEn);
  const cogCost = overrideCog !== null ? overrideCog : baseCogCost;
  const enCost = overrideEn !== null ? overrideEn : baseEnCost;

  // Вариация (доп. модификатор к тесту)
  const variants = Array.isArray(sys.variants) ? sys.variants : [];
  const rawVarIdx = Number(opts.variantIdx);
  const variantIdx = (opts.variantIdx !== undefined && opts.variantIdx !== null && opts.variantIdx !== "" && Number.isFinite(rawVarIdx))
    ? Math.trunc(rawVarIdx)
    : -1;
  const variant = (variantIdx >= 0 && variantIdx < variants.length) ? variants[variantIdx] : null;
  const variantMod = Number(variant?.testMod) || 0;

  // Профиль атаки / урона
  const profiles = Array.isArray(sys.profiles) ? sys.profiles : [];
  const rawProfIdx = Number(opts.profileIdx);
  const profileIdx = (opts.profileIdx !== undefined && opts.profileIdx !== null && opts.profileIdx !== "" && Number.isFinite(rawProfIdx))
    ? Math.trunc(rawProfIdx)
    : -1;
  const profile = (profileIdx >= 0 && profileIdx < profiles.length) ? profiles[profileIdx] : null;

  const atk = profile ? {
    damage:            String(profile.damage || ""),
    damageType:        profile.damageType || sys.damageType || "energy",
    damageSubtype:     profile.damageSubtype ?? sys.damageSubtype ?? "",
    penetration:       Number(profile.penetration) || 0,
    penFormula:        String(profile.penFormula || ""),
    weaponProps:       (Array.isArray(profile.weaponProps) && profile.weaponProps.length)
      ? profile.weaponProps
      : parsePropsFallback(profile.propsText),
    charDamageStat:    String(profile.charDamageStat || ""),
    charDamageFormula: String(profile.charDamageFormula || ""),
    label:             String(profile.label || `Профиль ${profileIdx + 1}`)
  } : {
    damage:            String(sys.damage || ""),
    damageType:        sys.damageType || "energy",
    damageSubtype:     sys.damageSubtype || "",
    penetration:       Number(sys.penetration) || 0,
    penFormula:        String(sys.penFormula || ""),
    weaponProps:       Array.isArray(sys.weaponProps) ? sys.weaponProps : [],
    charDamageStat:    String(sys.charDamageStat || ""),
    charDamageFormula: String(sys.charDamageFormula || ""),
    label:             "Основной"
  };

  const requiresTest = (opts.requiresTest !== undefined && opts.requiresTest !== null)
    ? Boolean(opts.requiresTest)
    : preview.requiresTest;

  const extraMod = Number(opts.extraMod) || 0;
  const threshold = preview.skillTotal + preview.testMod + variantMod + ironMod + preview.fatiguePen + extraMod;

  // Компенсатор (поддерживает Компенсатор (0)!)
  const hasCompensator = Boolean(preview.hasCompensator);
  const compX = hasCompensator ? (preview.compX ?? 0) : null;
  const compThreshold = preview.compThreshold;
  const canUseCompensator = hasCompensator && enCost > 0;
  const useCompensator = canUseCompensator
    ? (opts.useCompensator !== undefined ? Boolean(opts.useCompensator) : true)
    : false;

  // Славословие и Процесс / Доктрина
  const isSlavo = Boolean(preview.isSlavo);
  const slavoX = preview.slavoX || 1;
  const compiled = Boolean(sys.compiled);
  const canProcess = Boolean(preview.meta.canProcess);
  const sustainText = preview.meta.sustainText || "";
  const alreadySustained = Boolean(sys.sustained);
  const autoSustain = canProcess && !alreadySustained
    ? (opts.autoSustain !== undefined ? Boolean(opts.autoSustain) : true)
    : false;

  const isDoctrine = isTechDoctrine(item);
  const activeDoctrine = isDoctrine
    ? getActorItems(actor).find(other => other && other.id !== item?.id && other.type === "techPower" && other.system?.sustained && isTechDoctrine(other)) || null
    : null;

  // Ресурсы и предпросмотр нехватки Энергии → Усталость
  const curCog = Math.max(0, Number(aSys.cognition?.value) || 0);
  const maxCog = Math.max(0, Number(aSys.cognition?.max) || 0);
  const curEn = Math.max(0, Number(aSys.energy?.value) || 0);
  const maxEn = Math.max(0, Number(aSys.energy?.maxTotal ?? aSys.energy?.max) || 0);
  const cogInsufficient = cogCost > curCog;
  const forceFatigue = Boolean(opts.forceFatigue);
  const shortfallEn = forceFatigue ? enCost : Math.max(0, enCost - curEn);
  const enFromPool = Math.max(0, enCost - shortfallEn);

  const isCryptekRite = /Таинства Криптеков/i.test(String(sys.subtype || ""));
  const effIb = (Number(aSys.characteristics?.int?.bonus) || 0) + ironIbDelta;

  return {
    requiresTest,
    skillKey,
    skillChar,
    skillLabel: preview.skillLabel,
    skillAbbr: preview.skillAbbr,
    skillTotal: preview.skillTotal,
    testMod: preview.testMod,
    variantMod,
    ironMod,
    ironIbDelta,
    fatiguePen: preview.fatiguePen,
    extraMod,
    threshold,
    effIb,
    ironEval,
    ironOptional,
    ironBlocked,
    hasVariableX,
    xLabel: String(sys.xLabel || "X"),
    xMin,
    xMax,
    xVal,
    profileIdx,
    profile,
    variantIdx,
    variant,
    atk,
    baseCogCost,
    baseEnCost,
    cogCost,
    enCost,
    curCog,
    maxCog,
    curEn,
    maxEn,
    cogInsufficient,
    forceFatigue,
    shortfallEn,
    enFromPool,
    hasCompensator,
    compX,
    compThreshold,
    canUseCompensator,
    useCompensator,
    isSlavo,
    slavoX,
    compiled,
    canProcess,
    sustainText,
    alreadySustained,
    autoSustain,
    isDoctrine,
    activeDoctrine,
    isCryptekRite,
    meta: preview.meta
  };
}
