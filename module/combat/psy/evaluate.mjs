// module/combat/psy/evaluate.mjs
// Чистая оценка механических эффектов психосилы по контексту манифестации.

import { psyExpr, psyValue, resolvePsyProps } from "../psy-formula.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";

export const CHAR_KEYS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

export const SCOPE_LABELS = Object.freeze({
  all: "Все тесты",
  attack: "Атаки",
  evade: "Избегание",
  stealth: "Скрытность",
  awareness: "Внимательность",
  command: "Командование",
  fear: "Страх / Мораль",
  intimidate: "Запугивание",
  dodge: "Уклонение",
  parry: "Парирование",
  charm: "Обаяние",
  scrutiny: "Проницательность",
  psyniscience: "Псинаука",
  medicae: "Медика",
  techUse: "Технопользование"
});

export const REROLL_LABELS = Object.freeze({
  fail: "Переброс провалов",
  pass: "Переброс успехов",
  all1: "Все 1 на кубах перебрасываются",
  all10: "Все 10 на кубах перебрасываются",
  damage: "Переброс урона",
  phenomena: "Переброс Феномена"
});

export const ALLOWED_PSY_KINDS = new Set([
  "heal", "ablative", "buff", "debuff", "condition", "charDamage", "fear", "veil", "techResource"
]);

export function psySgn(n) {
  const num = Number(n) || 0;
  return `${num >= 0 ? "+" : ""}${num}`;
}

export function psyCharAbbr(stat) {
  const k = String(stat || "").toLowerCase();
  return CHARACTERISTICS[k]?.abbr || k.toUpperCase();
}

export function actorItemsList(actor) {
  const it = actor?.items;
  if (!it) return [];
  if (Array.isArray(it)) return it;
  if (Array.isArray(it.contents)) return it.contents;
  if (typeof it[Symbol.iterator] === "function") return [...it];
  return [];
}

export function actorEffectsList(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function _prepFormula(expr) {
  const s = String(expr ?? "").trim();
  if (!s) return "";
  return s.replace(/\b(min|max)\s*\(/gi, m => m).replace(/(\b(?:min|max)\([^()]*)/gi, seg => seg.replace(/,(\S)/g, ", $1"));
}

function _psyVal(expr, fCtx) {
  const s = _prepFormula(expr);
  return s ? psyValue(s, fCtx) : null;
}

function _psyEx(expr, fCtx) {
  const s = _prepFormula(expr);
  return s ? psyExpr(s, fCtx) : null;
}

function _resolveFormulaPlusFlat(formula, flat, fCtx) {
  const baseFlat = Number(flat) || 0;
  const fStr = String(formula ?? "").trim();
  if (!fStr) return baseFlat;
  const v = _psyVal(fStr, fCtx);
  return v != null ? v + baseFlat : baseFlat;
}

function _resolveEntryValue(entry, fCtx) {
  const fStr = String(entry?.formula ?? "").trim();
  if (fStr) {
    const v = _psyVal(fStr, fCtx);
    if (v != null) return v + (Number(entry?.value) || 0);
  }
  return Number(entry?.value) || 0;
}

function _mergeStatBonuses(entries) {
  const map = new Map();
  for (const e of entries) {
    const stat = String(e?.stat || "").trim().toLowerCase();
    const val = Number(e?.value) || 0;
    if (!stat || !CHAR_KEYS.has(stat) || val === 0) continue;
    map.set(stat, (map.get(stat) || 0) + val);
  }
  return [...map.entries()]
    .filter(([, value]) => value !== 0)
    .map(([stat, value]) => ({ stat, value }));
}

function _extractSystem(itemOrSys) {
  if (!itemOrSys || typeof itemOrSys !== "object") return { name: "", img: "", sys: {} };
  if (itemOrSys.system && typeof itemOrSys.system === "object") {
    return {
      name: String(itemOrSys.name || ""),
      img: String(itemOrSys.img || ""),
      sys: itemOrSys.system
    };
  }
  if (itemOrSys.effects && typeof itemOrSys.effects === "object") {
    return { name: String(itemOrSys.name || ""), img: String(itemOrSys.img || ""), sys: itemOrSys };
  }
  return { name: "", img: "", sys: { effects: itemOrSys } };
}

/**
 * Вычисляет конкретные числовые и формульные значения из `system.effects`
 * психосилы по контексту манифестации (`pr`, `basePR`, `currentPR`, `deg`, `dof`, `size`, `x`, `actor`).
 */
export function evaluatePsyEffects(itemOrSys, ctx = {}) {
  const { sys } = _extractSystem(itemOrSys);
  const ef = sys.effects || {};
  const c = ctx || {};
  const actor = c.actor ?? null;
  const sourceKind = String(c.sourceKind || (itemOrSys?.type === "techPower" ? "tech" : "psy"));
  const allowRawChars = c.allowRawChars !== undefined ? Boolean(c.allowRawChars) : (sourceKind === "tech");
  const ironIbDelta = Number(c.ironIbDelta ?? (sourceKind === "tech" ? sys.activatedIbDelta : 0)) || 0;

  const actorBasePR = Number(actor?.system?.psyker?.rating) || 0;
  const actorCurPR = Number(actor?.system?.psyker?.currentRating) || 0;
  const savedEPR = Number(sys.manifestedEPR) || 0;
  const savedBPR = Number(sys.manifestedBPR) || 0;
  const savedDoS = Number(sourceKind === "tech" ? sys.activatedDoS : sys.manifestedDoS) || 0;

  const pr = c.pr != null
    ? (Number(c.pr) || 0)
    : (c.ePR != null ? (Number(c.ePR) || 0) : (savedEPR || actorCurPR || actorBasePR || 0));
  const basePR = c.basePR != null
    ? (Number(c.basePR) || 0)
    : (c.bPR != null ? (Number(c.bPR) || 0) : (savedBPR || actorBasePR || pr));
  const currentPR = c.currentPR != null
    ? (Number(c.currentPR) || 0)
    : (c.tPR != null ? (Number(c.tPR) || 0) : (actorCurPR || pr));
  const deg = c.deg != null
    ? (Number(c.deg) || 0)
    : (c.dos != null ? (Number(c.dos) || 0) : (savedDoS || 0));
  const dof = c.dof != null ? (Number(c.dof) || 0) : 0;
  const resolvedX = c.x != null
    ? c.x
    : (sourceKind === "tech" ? (Number(sys.activatedX) || Number(sys.rating) || 1) : null);

  const fCtx = {
    pr,
    basePR,
    currentPR,
    deg,
    dof,
    size: c.size ?? null,
    x: resolvedX,
    bonuses: c.bonuses ?? null,
    charTotals: c.charTotals ?? null,
    ironIbDelta,
    allowRawChars,
    actor
  };

  // Unnatural характеристики
  const rawUnnatural = [];
  if (ef.charBonusStat && (Number(ef.charBonusValue) || 0) !== 0) {
    rawUnnatural.push({ stat: ef.charBonusStat, value: Number(ef.charBonusValue) || 0 });
  }
  for (const cb of (Array.isArray(ef.charBonuses) ? ef.charBonuses : [])) {
    if (!cb?.stat) continue;
    const val = _resolveEntryValue(cb, fCtx);
    if (val !== 0) rawUnnatural.push({ stat: cb.stat, value: val });
  }
  const charBonuses = _mergeStatBonuses(rawUnnatural);

  // Плоские бонусы/штрафы к значениям характеристик
  const rawCharVals = [];
  for (const cb of (Array.isArray(ef.charValueBonuses) ? ef.charValueBonuses : [])) {
    if (!cb?.stat) continue;
    const val = _resolveEntryValue(cb, fCtx);
    if (val !== 0) rawCharVals.push({ stat: cb.stat, value: val });
  }
  const charValueBonuses = _mergeStatBonuses(rawCharVals);

  const armourAll = _resolveFormulaPlusFlat(ef.armourFormula, ef.armourAll, fCtx);
  const initMod = _resolveFormulaPlusFlat(ef.initFormula, ef.initMod, fCtx);
  const speedMod = _resolveFormulaPlusFlat(ef.speedFormula, ef.speedMod, fCtx);
  const flyerRating = Math.max(0, ef.flyerFormula ? (_psyVal(ef.flyerFormula, fCtx) ?? 0) : 0);
  const woundsBonus = _resolveFormulaPlusFlat(ef.woundsFormula, ef.woundsBonus, fCtx);

  const fearFromFormula = ef.fearFormula ? (_psyVal(ef.fearFormula, fCtx) ?? 0) : 0;
  const fearRating = Math.max(0, Number(ef.fearRating) || 0, fearFromFormula);
  const fearAura = Boolean(ef.fearAura);
  const sizeMod = Number(ef.sizeMod) || 0;
  const extraReactions = Math.max(0, Math.floor(Number(ef.extraReactions) || 0));

  let ablativeWounds = 0;
  let ablativeFormula = "";
  const rawAbl = String(ef.ablativeFormula ?? "").trim();
  if (rawAbl) {
    const ablNum = _psyVal(rawAbl, fCtx);
    if (ablNum != null && ablNum > 0) {
      ablativeWounds = ablNum;
      ablativeFormula = String(ablNum);
    } else {
      const ablExpr = _psyEx(rawAbl, fCtx);
      if (ablExpr && ablExpr !== "0") {
        ablativeWounds = ablExpr;
        ablativeFormula = ablExpr;
      }
    }
  }

  const rawFF = String(ef.forceFieldFormula ?? "").trim();
  let ffExpr = rawFF;
  if (ffExpr) {
    const parenRange = ffExpr.match(/^1\s*[-–−—]\s*\((.+)\)$/);
    if (parenRange) {
      ffExpr = parenRange[1].trim();
    } else {
      const prefixRange = ffExpr.match(/^1\s*[-–−—]\s*(.+)$/);
      if (prefixRange) ffExpr = prefixRange[1].trim();
    }
  }
  const forceFieldRating = ffExpr
    ? Math.max(0, Math.min(100, _psyVal(ffExpr, fCtx) ?? 0))
    : 0;
  const shieldNature = String(ef.shieldNature || (sourceKind === "tech" ? "technological" : "warp"));
  const shieldType = String(ef.shieldType || "dome");
  const overloadThreshold = Math.max(0, Number(ef.overloadThreshold) || 0);

  const naturalArmour = Number(ef.naturalArmour) || 0;
  const apAll = Number(ef.apAll) || 0;
  const apHead = Number(ef.apHead) || 0;
  const apBody = Number(ef.apBody) || 0;
  const apArms = Number(ef.apArms) || 0;
  const apLegs = Number(ef.apLegs) || 0;

  const rawCogGain = String(ef.cognitionGain ?? "").trim();
  const cognitionGain = rawCogGain
    ? (rawCogGain.toLowerCase() === "all" ? "all" : (_psyEx(rawCogGain, fCtx) || rawCogGain))
    : "";
  const rawEnGain = String(ef.energyGain ?? "").trim();
  const energyGain = rawEnGain
    ? (rawEnGain.toLowerCase() === "all" ? "all" : (_psyEx(rawEnGain, fCtx) || rawEnGain))
    : "";

  const rawHeal = String(ef.healFormula ?? "").trim();
  const healFormula = rawHeal ? (_psyEx(rawHeal, fCtx) || rawHeal) : "";

  let clearFatigue = "";
  const rawCF = String(ef.clearFatigue ?? "").trim();
  if (rawCF) {
    if (rawCF.toLowerCase() === "all") {
      clearFatigue = "all";
    } else {
      const cfNum = _psyVal(rawCF, fCtx);
      clearFatigue = cfNum != null ? Math.max(0, cfNum) : (_psyEx(rawCF, fCtx) || rawCF);
    }
  }
  const clearConditions = Array.isArray(ef.clearConditions)
    ? ef.clearConditions.map(k => String(k || "").trim()).filter(Boolean)
    : [];

  const inflictConditions = (Array.isArray(ef.inflictConditions) ? ef.inflictConditions : [])
    .filter(cnd => cnd?.key)
    .map(cnd => {
      const rawR = String(cnd.rounds ?? "").trim();
      const rawL = String(cnd.level ?? "").trim();
      const rExpr = rawR ? (_psyEx(rawR, fCtx) || rawR) : "";
      const lExpr = rawL ? (_psyEx(rawL, fCtx) || rawL) : "";
      return {
        key: String(cnd.key),
        rounds: rExpr,
        roundsNum: rawR ? _psyVal(rawR, fCtx) : null,
        level: lExpr,
        levelNum: rawL ? _psyVal(rawL, fCtx) : null,
        resistChar: String(cnd.resistChar || "").toLowerCase(),
        resistMod: Number(cnd.resistMod) || 0,
        note: String(cnd.note || "")
      };
    });

  const testMods = (Array.isArray(ef.testMods) ? ef.testMods : [])
    .filter(tm => tm?.scope)
    .map(tm => {
      const fStr = String(tm.formula ?? "").trim();
      const resolvedMod = fStr
        ? ((_psyVal(fStr, fCtx) ?? 0) + (Number(tm.mod) || 0))
        : (Number(tm.mod) || 0);
      return {
        scope: String(tm.scope),
        label: String(tm.label || ""),
        mod: resolvedMod,
        formula: fStr,
        adv: Boolean(tm.adv),
        dis: Boolean(tm.dis)
      };
    });

  const veilDelta = Number(ef.veilDelta) || 0;
  const phenomenaMod = typeof ef.phenomenaMod === "string"
    ? (_psyVal(ef.phenomenaMod, fCtx) ?? 0)
    : (Number(ef.phenomenaMod) || 0);
  const corGain = ef.corGain ? (_psyEx(ef.corGain, fCtx) || String(ef.corGain)) : "";
  const corTarget = ef.corTarget ? (_psyEx(ef.corTarget, fCtx) || String(ef.corTarget)) : "";
  const insanityTarget = ef.insanityTarget ? (_psyEx(ef.insanityTarget, fCtx) || String(ef.insanityTarget)) : "";
  const fatigueSelf = ef.fatigueSelf ? (_psyEx(ef.fatigueSelf, fCtx) || String(ef.fatigueSelf)) : "";
  const fatigueTarget = ef.fatigueTarget ? (_psyEx(ef.fatigueTarget, fCtx) || String(ef.fatigueTarget)) : "";
  const rerollRule = String(ef.rerollRule || "");
  const specialTags = Array.isArray(ef.specialTags) ? [...new Set(ef.specialTags.filter(Boolean))] : [];
  const grantedTraits = String(ef.grantedTraits || "").trim();
  const targetScope = String(ef.targetScope || "self");

  const charDamageStat = String(sys.charDamageStat || "").toLowerCase();
  const charDamageFormula = sys.charDamageFormula
    ? (_psyEx(sys.charDamageFormula, fCtx) || String(sys.charDamageFormula))
    : "";

  const rawWB = ef.weaponBuff || {};
  const weaponBuff = {
    enabled: Boolean(rawWB.enabled),
    scope: String(rawWB.scope || "equipped"),
    damageMod: _resolveFormulaPlusFlat(rawWB.damageFormula, rawWB.damageMod, fCtx),
    penMod: _resolveFormulaPlusFlat(rawWB.penFormula, rawWB.penMod, fCtx),
    rangeMod: Number(rawWB.rangeMod) || 0,
    damageType: String(rawWB.damageType || ""),
    damageSubtype: String(rawWB.damageSubtype || ""),
    addProps: resolvePsyProps(Array.isArray(rawWB.addProps) ? rawWB.addProps : [], fCtx)
  };

  return {
    sourceKind,
    targetScope,
    charBonuses,
    charValueBonuses,
    armourAll,
    naturalArmour,
    apAll,
    apHead,
    apBody,
    apArms,
    apLegs,
    initMod,
    speedMod,
    flyerRating,
    woundsBonus,
    fearRating,
    fearAura,
    sizeMod,
    extraReactions,
    ablativeWounds,
    ablativeFormula,
    forceFieldRating,
    shieldNature,
    shieldType,
    overloadThreshold,
    healFormula,
    clearFatigue,
    clearConditions,
    cognitionGain,
    energyGain,
    inflictConditions,
    testMods,
    veilDelta,
    phenomenaMod,
    corGain,
    corTarget,
    insanityTarget,
    fatigueSelf,
    fatigueTarget,
    rerollRule,
    specialTags,
    grantedTraits,
    charDamageStat,
    charDamageFormula,
    weaponBuff,
    ctx: { pr, basePR, currentPR, deg, dof, x: resolvedX, ironIbDelta, sourceKind }
  };
}
