// module/combat/psy-effects.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Движок оценки и применения механических эффектов психосил (v0.4.0):
//   • Чистые Node-тестируемые функции: evaluatePsyEffects, resolvePsyDurationRounds,
//     buildPsyActiveEffectData, buildPsySummaryChips, buildPsyActionButtonsHtml.
//   • Применение эффектов на актора в Foundry + GM-ретрансляция через сокет
//     ("whPsyApply"): applyPsyEffectToActor, dispatchPsyApply, registerPsySocketHandler.
//   • Провайдеры автоматизации тестов и атак для поддерживаемых сил и ActiveEffect:
//     psySustainedTestModProvider, psySustainedAttackCtxProvider,
//     psySustainedRollFxProvider, registerPsyProviders.
// ═════════════════════════════════════════════════════════════════════════════

import { psyExpr, psyValue, resolvePsyProps } from "./psy-formula.mjs";
import { esc, NS } from "../helpers/html.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { CONDITIONS_DEF } from "../sheets/helpers/conditions.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { applyChatMode, chatMode, _degWord } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { validatePsyApply, sendGmRequest, registerGmRequestHandler, installGmRelay } from "../helpers/socket-auth.mjs";

const CHAR_KEYS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

const AE_ADD = 2;
const AE_UPGRADE = 4;

const SCOPE_LABELS = Object.freeze({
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

const REROLL_LABELS = Object.freeze({
  fail: "Переброс провалов",
  pass: "Переброс успехов",
  all1: "Все 1 на кубах перебрасываются",
  all10: "Все 10 на кубах перебрасываются"
});

const ALLOWED_PSY_KINDS = new Set([
  "heal", "ablative", "buff", "debuff", "condition", "charDamage", "fear", "veil"
]);

function _sgn(n) {
  const num = Number(n) || 0;
  return `${num >= 0 ? "+" : ""}${num}`;
}

function _charAbbr(stat) {
  const k = String(stat || "").toLowerCase();
  return CHARACTERISTICS[k]?.abbr || k.toUpperCase();
}

function _actorItems(actor) {
  const it = actor?.items;
  if (!it) return [];
  if (Array.isArray(it)) return it;
  if (Array.isArray(it.contents)) return it.contents;
  if (typeof it[Symbol.iterator] === "function") return [...it];
  return [];
}

function _actorEffects(actor) {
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
  // Защита от склейки «min(80,20+5*PR)» правилом десятичной запятой «(\d),(\d)» в psyExpr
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
  // Поддержка передачи напрямую system или effects
  if (itemOrSys.effects && typeof itemOrSys.effects === "object") {
    return { name: String(itemOrSys.name || ""), img: String(itemOrSys.img || ""), sys: itemOrSys };
  }
  return { name: "", img: "", sys: { effects: itemOrSys } };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. ЧИСТЫЕ ФУНКЦИИ ОЦЕНКИ И СБОРКИ (100% Node-тестируемые, без Foundry)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Вычисляет конкретные числовые и формульные значения из `system.effects`
 * психосилы по контексту манифестации (`pr`, `basePR`, `currentPR`, `deg`, `dof`, `size`, `x`, `actor`).
 */
export function evaluatePsyEffects(itemOrSys, ctx = {}) {
  const { sys } = _extractSystem(itemOrSys);
  const ef = sys.effects || {};
  const c = ctx || {};
  const actor = c.actor ?? null;

  const actorBasePR = Number(actor?.system?.psyker?.rating) || 0;
  const actorCurPR = Number(actor?.system?.psyker?.currentRating) || 0;
  const savedEPR = Number(sys.manifestedEPR) || 0;
  const savedBPR = Number(sys.manifestedBPR) || 0;
  const savedDoS = Number(sys.manifestedDoS) || 0;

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

  const fCtx = {
    pr,
    basePR,
    currentPR,
    deg,
    dof,
    size: c.size ?? null,
    x: c.x ?? null,
    bonuses: c.bonuses ?? null,
    actor
  };

  // Unnatural характеристики (массив charBonuses + legacy charBonusStat/charBonusValue)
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

  // Числовые модификаторы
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

  // Аблативные раны: число (если формула без кубов) или разрешённая строка формулы ("1d5+4"), иначе 0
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

  // Силовое поле (рейтинг 1..100)
  const rawFF = String(ef.forceFieldFormula ?? "").trim();
  const forceFieldRating = rawFF
    ? Math.max(0, Math.min(100, _psyVal(rawFF, fCtx) ?? 0))
    : 0;

  // Исцеление и снятие состояний/усталости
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

  // Накладываемые состояния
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

  // Модификаторы тестов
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

  // Прочие эффекты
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

  // Урон характеристике из верхнего уровня system
  const charDamageStat = String(sys.charDamageStat || "").toLowerCase();
  const charDamageFormula = sys.charDamageFormula
    ? (_psyEx(sys.charDamageFormula, fCtx) || String(sys.charDamageFormula))
    : "";

  // Бафф оружия (weaponBuff)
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
    targetScope,
    charBonuses,
    charValueBonuses,
    armourAll,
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
    healFormula,
    clearFatigue,
    clearConditions,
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
    ctx: { pr, basePR, currentPR, deg, dof }
  };
}

/**
 * Разбирает строку длительности психосилы («PR Раундов», «2*PR Раундов»,
 * «Успехи Раундов», «1 Раунд», «PR Ходов», «1d5 Раундов» и т.п.) в раунды боя
 * или формулу броска.
 */
export function resolvePsyDurationRounds(durationStr, ctx = {}) {
  const label = String(durationStr ?? "").trim();
  if (!label) return { rounds: null, rollFormula: null, label: "" };

  // Не-раундовые длительности (минуты, часы, дни, сцена, поддержание и т.д.)
  if (/(?:минут|час|дн[еяй]|суто?к|недел|месяц|год|лет|сцен|поддерж|постоян|мгновен|особ)/i.test(label)) {
    return { rounds: null, rollFormula: null, label };
  }

  const unitMatch = label.match(/^(.*?)\s*(?:Раунд(?:ов|а|ы)?|Ход(?:ов|а|ы)?|Rounds?|Turns?)(?=$|[\s.,;!?()—–-])/i);
  let exprRaw = unitMatch ? unitMatch[1].trim() : label;

  if (!exprRaw) return { rounds: null, rollFormula: null, label };

  // Нормализация записи «½ Cor.b окр.▼» / «½ PR окр.▲»
  exprRaw = exprRaw
    .replace(/½\s*([A-Za-zА-Яа-яЁё0-9._]+)\s*окр\.\s*▲/gi, "½$1(окр.▲)")
    .replace(/½\s*([A-Za-zА-Яа-яЁё0-9._]+)\s*окр\.\s*▼/gi, "½$1(окр.▼)")
    .replace(/\s*окр\.\s*▲/gi, "(окр.▲)")
    .replace(/\s*окр\.\s*▼/gi, "(окр.▼)");

  const numVal = psyValue(exprRaw, ctx);
  if (numVal != null && Number.isFinite(numVal)) {
    return { rounds: Math.max(0, Math.round(numVal)), rollFormula: null, label };
  }

  const exprVal = psyExpr(exprRaw, ctx);
  if (exprVal && /\d*d\d+/i.test(exprVal)) {
    return { rounds: null, rollFormula: exprVal, label };
  }

  return { rounds: null, rollFormula: null, label };
}

/** Проверяет, содержит ли оценённый эффект психосилы параметры баффа/дебаффа для ActiveEffect. */
export function hasPsyBuffEffect(evaluated) {
  if (!evaluated) return false;
  return Boolean(
    evaluated.charBonuses?.length ||
    evaluated.charValueBonuses?.length ||
    evaluated.armourAll ||
    evaluated.initMod ||
    evaluated.speedMod ||
    evaluated.flyerRating > 0 ||
    evaluated.woundsBonus ||
    evaluated.fearRating > 0 ||
    evaluated.sizeMod ||
    evaluated.extraReactions > 0 ||
    evaluated.forceFieldRating > 0 ||
    evaluated.testMods?.length ||
    evaluated.rerollRule ||
    evaluated.grantedTraits ||
    evaluated.phenomenaMod ||
    evaluated.weaponBuff?.enabled
  );
}

/**
 * Строит данные Foundry ActiveEffect (`changes` с ключами `wda.*`, `duration`,
 * `flags["warhammer-dbc"].psyEffect`) для наложения баффа/дебаффа психосилы на любого актора.
 */
export function buildPsyActiveEffectData(item, evaluated, {
  durationRounds = null,
  casterActorUuid = "",
  sourceLabel = ""
} = {}) {
  const ev = evaluated || evaluatePsyEffects(item);
  const powerName = String(sourceLabel || item?.name || "Эффект психосилы");
  const powerId = String(item?.id || item?._id || "");
  const img = String(item?.img || "icons/svg/daze.svg");

  const changes = [];
  for (const cb of (ev.charBonuses || [])) {
    if (!cb?.stat || !cb.value) continue;
    changes.push({ key: `wda.char.${cb.stat}.unnatural`, mode: AE_ADD, value: String(cb.value) });
  }
  for (const cb of (ev.charValueBonuses || [])) {
    if (!cb?.stat || !cb.value) continue;
    changes.push({ key: `wda.char.${cb.stat}.mod`, mode: AE_ADD, value: String(cb.value) });
  }
  if (ev.armourAll) {
    changes.push({ key: "wda.armour.all", mode: AE_ADD, value: String(ev.armourAll) });
  }
  if (ev.initMod) {
    changes.push({ key: "wda.init", mode: AE_ADD, value: String(ev.initMod) });
  }
  if (ev.speedMod) {
    changes.push({ key: "wda.speed", mode: AE_ADD, value: String(ev.speedMod) });
  }
  if (ev.flyerRating > 0) {
    changes.push({ key: "wda.flyer", mode: AE_UPGRADE, value: String(ev.flyerRating) });
  }
  if (ev.woundsBonus) {
    changes.push({ key: "wda.woundsMax", mode: AE_ADD, value: String(ev.woundsBonus) });
  }
  if (ev.fearRating > 0) {
    changes.push({ key: "wda.fear", mode: AE_UPGRADE, value: String(ev.fearRating) });
  }
  if (ev.sizeMod) {
    changes.push({ key: "wda.size", mode: AE_ADD, value: String(ev.sizeMod) });
  }
  if (ev.extraReactions > 0) {
    changes.push({ key: "wda.reactions", mode: AE_ADD, value: String(ev.extraReactions) });
  }
  if (ev.forceFieldRating > 0) {
    changes.push({ key: "wda.forceField", mode: AE_UPGRADE, value: String(ev.forceFieldRating) });
  }

  const rounds = Number.isFinite(Number(durationRounds)) && Number(durationRounds) > 0
    ? Math.floor(Number(durationRounds))
    : null;
  const combat = globalThis.game?.combat;
  const duration = rounds
    ? {
        rounds,
        ...(combat?.started
          ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 }
          : {})
      }
    : {};

  return {
    name: powerName,
    img,
    origin: String(casterActorUuid || item?.uuid || ""),
    disabled: false,
    duration,
    changes,
    flags: {
      [NS]: {
        psyEffect: {
          powerName,
          powerId,
          casterActorUuid: String(casterActorUuid || ""),
          targetScope: ev.targetScope || "self",
          testMods: (ev.testMods || []).map(tm => ({ ...tm })),
          rerollRule: ev.rerollRule || "",
          phenomenaMod: Number(ev.phenomenaMod) || 0,
          forceFieldRating: Number(ev.forceFieldRating) || 0,
          fearRating: Number(ev.fearRating) || 0,
          fearAura: Boolean(ev.fearAura),
          extraReactions: Number(ev.extraReactions) || 0,
          grantedTraits: ev.grantedTraits || "",
          specialTags: [...(ev.specialTags || [])],
          weaponBuff: ev.weaponBuff?.enabled
            ? { ...ev.weaponBuff, addProps: (ev.weaponBuff.addProps || []).map(p => ({ ...p })) }
            : null,
          pr: ev.ctx?.pr ?? 0,
          deg: ev.ctx?.deg ?? 0
        }
      }
    }
  };
}

/**
 * Формирует массив компактных сводных бейджей `{ icon, tone, text }` для карточки чата.
 */
export function buildPsySummaryChips(evaluated, sys = {}) {
  const ev = evaluated || {};
  const chips = [];

  if (ev.charBonuses?.length) {
    const txt = ev.charBonuses.map(b => `${_charAbbr(b.stat)} ${_sgn(b.value)}`).join(", ");
    chips.push({ icon: "bolt", tone: "buff", text: `Unnatural ${txt}` });
  }
  if (ev.charValueBonuses?.length) {
    const pos = ev.charValueBonuses.every(b => b.value >= 0);
    const txt = ev.charValueBonuses.map(b => `${_charAbbr(b.stat)} ${_sgn(b.value)}`).join(", ");
    chips.push({ icon: pos ? "up" : "down", tone: pos ? "buff" : "debuff", text: txt });
  }
  if (ev.armourAll) {
    chips.push({ icon: "shield", tone: ev.armourAll > 0 ? "buff" : "debuff", text: `Броня ${_sgn(ev.armourAll)} AP` });
  }
  if (ev.initMod) {
    chips.push({ icon: "bolt", tone: ev.initMod > 0 ? "buff" : "debuff", text: `Инициатива ${_sgn(ev.initMod)}` });
  }
  if (ev.speedMod) {
    chips.push({ icon: "wind", tone: ev.speedMod > 0 ? "buff" : "debuff", text: `Скорость ${_sgn(ev.speedMod)}` });
  }
  if (ev.flyerRating > 0) {
    chips.push({ icon: "wind", tone: "buff", text: `Flyer (${ev.flyerRating})` });
  }
  if (ev.woundsBonus) {
    chips.push({ icon: "heart", tone: ev.woundsBonus > 0 ? "buff" : "debuff", text: `Макс. Раны ${_sgn(ev.woundsBonus)}` });
  }
  if (ev.sizeMod) {
    chips.push({ icon: "size", tone: "info", text: `Размер ${_sgn(ev.sizeMod)}` });
  }
  if (ev.extraReactions > 0) {
    chips.push({ icon: "shield", tone: "buff", text: `+${ev.extraReactions} Реакция` });
  }
  if (ev.ablativeWounds) {
    chips.push({ icon: "shield", tone: "shield", text: `Аблативные Раны: ${ev.ablativeWounds}` });
  }
  if (ev.forceFieldRating > 0) {
    chips.push({ icon: "shield", tone: "shield", text: `Варп-щит 1–${ev.forceFieldRating}` });
  }
  if (ev.healFormula) {
    chips.push({ icon: "heart", tone: "heal", text: `Лечение: ${ev.healFormula}` });
  }
  if (ev.clearFatigue) {
    const cfTxt = ev.clearFatigue === "all" ? "вся" : String(ev.clearFatigue);
    chips.push({ icon: "heart", tone: "heal", text: `Снятие Усталости: ${cfTxt}` });
  }
  if (ev.clearConditions?.length) {
    const labels = ev.clearConditions.map(k => CONDITIONS_DEF[k]?.label || k).join(", ");
    chips.push({ icon: "heart", tone: "heal", text: `Снимает: ${labels}` });
  }
  if (ev.fearRating > 0 || ev.fearAura) {
    const r = ev.fearRating > 0 ? ` (${ev.fearRating})` : "";
    chips.push({ icon: "skull", tone: "danger", text: `${ev.fearAura ? "Аура Страха" : "Страх"}${r}` });
  }
  for (const cnd of (ev.inflictConditions || [])) {
    const cLabel = CONDITIONS_DEF[cnd.key]?.label || cnd.key;
    const parts = [];
    if (cnd.rounds) parts.push(`${cnd.rounds} р.`);
    if (cnd.level && !cnd.rounds) parts.push(`ур. ${cnd.level}`);
    if (cnd.resistChar) parts.push(`${_charAbbr(cnd.resistChar)}${_sgn(cnd.resistMod)}`);
    chips.push({
      icon: "warn",
      tone: "debuff",
      text: parts.length ? `${cLabel} (${parts.join(", ")})` : cLabel
    });
  }
  for (const tm of (ev.testMods || [])) {
    const scLabel = SCOPE_LABELS[tm.scope] || _charAbbr(tm.scope);
    const bits = [];
    if (tm.mod) bits.push(_sgn(tm.mod));
    if (tm.adv) bits.push("Преимущ.");
    if (tm.dis) bits.push("Помеха");
    if (!bits.length) continue;
    const good = (tm.mod >= 0 && !tm.dis) || tm.adv;
    chips.push({ icon: "dice", tone: good ? "buff" : "debuff", text: `${scLabel}: ${bits.join(" / ")}` });
  }
  if (ev.weaponBuff?.enabled) {
    const wb = ev.weaponBuff;
    const parts = [];
    if (wb.damageMod) parts.push(`${_sgn(wb.damageMod)} Dmg`);
    if (wb.penMod) parts.push(`${_sgn(wb.penMod)} Pen`);
    if (wb.rangeMod) parts.push(`${_sgn(wb.rangeMod)} м`);
    for (const p of (wb.addProps || [])) {
      const pName = WEAPON_PROPERTIES[p.key]?.label || p.key;
      parts.push(p.rating ? `${pName} (${p.rating})` : pName);
    }
    if (parts.length) {
      chips.push({ icon: "sword", tone: "buff", text: `Оружие: ${parts.join(", ")}` });
    }
  }
  if (ev.veilDelta) {
    chips.push({
      icon: "warp",
      tone: ev.veilDelta < 0 ? "buff" : "danger",
      text: `Завеса ${_sgn(ev.veilDelta)}`
    });
  }
  if (ev.phenomenaMod) {
    chips.push({
      icon: "warp",
      tone: ev.phenomenaMod < 0 ? "buff" : "danger",
      text: `Феномены ${_sgn(ev.phenomenaMod)}`
    });
  }
  if (ev.rerollRule) {
    chips.push({ icon: "dice", tone: "info", text: REROLL_LABELS[ev.rerollRule] || ev.rerollRule });
  }
  if (ev.grantedTraits) {
    chips.push({ icon: "star", tone: "info", text: `Черты: ${ev.grantedTraits}` });
  }
  if (ev.corTarget) chips.push({ icon: "warp", tone: "danger", text: `Порча цели: +${ev.corTarget}` });
  if (ev.insanityTarget) chips.push({ icon: "skull", tone: "danger", text: `Безумие цели: +${ev.insanityTarget}` });
  if (ev.fatigueTarget) chips.push({ icon: "warn", tone: "debuff", text: `Усталость цели: +${ev.fatigueTarget}` });
  if (ev.corGain) chips.push({ icon: "warp", tone: "danger", text: `Порча псайкера: +${ev.corGain}` });
  if (ev.fatigueSelf) chips.push({ icon: "warn", tone: "debuff", text: `Усталость псайкера: +${ev.fatigueSelf}` });
  if (sys?.duration) {
    chips.push({ icon: "clock", tone: "info", text: `Длит.: ${sys.duration}` });
  }

  return chips;
}

/**
 * Формирует безопасный HTML блок 1-клик кнопок применения эффектов психосилы в чате.
 */
export function buildPsyActionButtonsHtml(item, evaluated, durationInfo = null, {
  casterActorUuid = "",
  charDamageStat = "",
  charDamageFormula = "",
  charDamageRolled = null
} = {}) {
  const ev = evaluated || evaluatePsyEffects(item);
  const powerName = String(item?.name || "Психосила");
  const powerId = String(item?.id || "");
  const scope = ev.targetScope || "self";
  const durRounds = durationInfo?.rounds ?? null;
  const durFormula = durationInfo?.rollFormula ?? null;
  const btns = [];

  const mkBtn = (kind, btnScope, label, payload, cls = "") => {
    const safePayload = esc(JSON.stringify({
      kind,
      powerName,
      powerId,
      casterActorUuid,
      targetScope: btnScope,
      ...payload
    }));
    return `<button type="button" class="wh-psy-action-btn ${esc(cls)}" data-psy-action="${esc(kind)}" data-psy-scope="${esc(btnScope)}" data-psy-payload="${safePayload}">${esc(label)}</button>`;
  };

  // 1. Бафф / дебафф (ActiveEffect)
  if (hasPsyBuffEffect(ev)) {
    const aeData = buildPsyActiveEffectData(item, ev, {
      durationRounds: durRounds,
      casterActorUuid,
      sourceLabel: powerName
    });
    const isDebuff = scope === "enemies";
    const durTag = durRounds ? ` (${durRounds} р.)` : (durFormula ? ` (${durFormula} р.)` : "");
    btns.push(mkBtn(
      "buff",
      scope,
      `${isDebuff ? "⚡ Применить дебафф" : "✨ Применить бафф"}${durTag}`,
      { effectData: aeData, durationRounds: durRounds, durationFormula: durFormula },
      isDebuff ? "wh-psy-btn-debuff" : "wh-psy-btn-buff"
    ));
  }

  // 2. Исцеление / снятие состояний и усталости
  if (ev.healFormula || ev.clearFatigue || ev.clearConditions.length) {
    const healScope = scope === "enemies" ? "allies" : scope;
    const parts = [];
    if (ev.healFormula) parts.push(ev.healFormula);
    if (ev.clearFatigue) parts.push("Усталость");
    if (ev.clearConditions.length) parts.push("состояния");
    btns.push(mkBtn(
      "heal",
      healScope,
      `💚 Исцелить (${parts.join(" + ")})`,
      {
        healFormula: ev.healFormula,
        clearFatigue: ev.clearFatigue,
        clearConditions: ev.clearConditions
      },
      "wh-psy-btn-heal"
    ));
  }

  // 3. Аблативный щит
  if (ev.ablativeWounds) {
    const ablScope = scope === "enemies" ? "self" : scope;
    btns.push(mkBtn(
      "ablative",
      ablScope,
      `🛡️ Аблативный щит (${ev.ablativeWounds})`,
      {
        ablativeFormula: ev.ablativeFormula || String(ev.ablativeWounds),
        value: typeof ev.ablativeWounds === "number" ? ev.ablativeWounds : 0,
        durationRounds: durRounds,
        durationFormula: durFormula
      },
      "wh-psy-btn-shield"
    ));
  }

  // 4. Наложение состояний / спасбросок (+ усталость/порча/безумие цели)
  if (ev.inflictConditions.length) {
    for (const cnd of ev.inflictConditions) {
      const cLabel = CONDITIONS_DEF[cnd.key]?.label || cnd.key;
      const resTag = cnd.resistChar ? ` (${_charAbbr(cnd.resistChar)}${_sgn(cnd.resistMod)})` : "";
      btns.push(mkBtn(
        "condition",
        "enemies",
        `⚠️ ${cLabel}${resTag}`,
        {
          conditions: [cnd],
          fatigueTarget: cnd.key === "fatigued" ? ev.fatigueTarget : ""
        },
        "wh-psy-btn-cond"
      ));
    }
  }
  const extraTgtNeg = (ev.corTarget || ev.insanityTarget || (ev.fatigueTarget && !ev.inflictConditions.some(c => c.key === "fatigued")));
  if (extraTgtNeg) {
    const parts = [];
    if (ev.fatigueTarget && !ev.inflictConditions.some(c => c.key === "fatigued")) parts.push(`Уст. +${ev.fatigueTarget}`);
    if (ev.corTarget) parts.push(`Порча +${ev.corTarget}`);
    if (ev.insanityTarget) parts.push(`Безумие +${ev.insanityTarget}`);
    btns.push(mkBtn(
      "condition",
      "enemies",
      `⚠️ Наложить (${parts.join(", ")})`,
      {
        conditions: [],
        fatigueTarget: !ev.inflictConditions.some(c => c.key === "fatigued") ? ev.fatigueTarget : "",
        corTarget: ev.corTarget,
        insanityTarget: ev.insanityTarget
      },
      "wh-psy-btn-cond"
    ));
  }

  // 5. Урон характеристике
  const cdStat = charDamageStat || ev.charDamageStat;
  const cdForm = charDamageFormula || ev.charDamageFormula;
  if (cdStat && (cdForm || charDamageRolled > 0)) {
    const cdValTxt = charDamageRolled > 0 ? String(charDamageRolled) : cdForm;
    btns.push(mkBtn(
      "charDamage",
      "enemies",
      `🔻 Урон ${_charAbbr(cdStat)} (${cdValTxt})`,
      {
        charDamageStat: cdStat,
        charDamageFormula: cdForm,
        amount: charDamageRolled > 0 ? charDamageRolled : null
      },
      "wh-psy-btn-debuff"
    ));
  }

  // 6. Тест Страха
  if (ev.fearAura || ev.fearRating > 0) {
    const fr = Math.max(1, ev.fearRating || 1);
    btns.push(mkBtn(
      "fear",
      "enemies",
      `😱 Тест Страха (${fr})`,
      { fearRating: fr },
      "wh-psy-btn-danger"
    ));
  }

  // 7. Сдвиг Завесы
  if (ev.veilDelta) {
    btns.push(mkBtn(
      "veil",
      "scene",
      `🌀 Сдвинуть Завесу (${_sgn(ev.veilDelta)})`,
      { veilDelta: ev.veilDelta },
      "wh-psy-btn-warp"
    ));
  }

  if (!btns.length) return "";
  return `<div class="wh-psy-actions roll-defense-btns">${btns.join("")}</div>`;
}

// ═════════════════════════════════════════════════════════════════════════════
//  2. ПРИМЕНЕНИЕ ЭФФЕКТОВ В FOUNDRY + СОКЕТ-РЕТРАНСЛЯЦИЯ ЧЕРЕЗ АКТИВНОГО ГМА
// ═════════════════════════════════════════════════════════════════════════════

async function _rollOrEvalInt(formulaOrNum, rolls = []) {
  if (typeof formulaOrNum === "number" && Number.isFinite(formulaOrNum)) {
    return Math.round(formulaOrNum);
  }
  const s = String(formulaOrNum ?? "").trim();
  if (!s) return 0;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await new Roll(s).evaluate();
      rolls.push(r);
      return Number(r.total) || 0;
    } catch {
      /* fallback below */
    }
  }
  const v = psyValue(s, {});
  return v != null ? v : 0;
}

async function _postPsyApplyCard(actor, title, lines, rolls = []) {
  if (typeof globalThis.ChatMessage?.create !== "function" || !lines.length) return;
  const speaker = actor ? ChatMessage.getSpeaker({ actor }) : { alias: "Псайкана" };
  const body = `
    <div class="wh-roll-result wh-psy-apply-card">
      <div class="roll-header">${rollIcon("spark", "#c98bff")}${esc(title)}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`;
  const msgData = applyChatMode({
    speaker,
    content: body,
    ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {})
  }, chatMode());
  await ChatMessage.create(msgData);
}

/**
 * Применяет эффект психосилы (`heal`, `ablative`, `buff`, `condition`,
 * `charDamage`, `fear`, `veil`) к целевому актору в Foundry.
 */
export async function applyPsyEffectToActor(targetActor, payload = {}) {
  const kind = String(payload?.kind || "");
  if (!ALLOWED_PSY_KINDS.has(kind)) {
    return { ok: false, reason: `Неизвестный тип пси-эффекта: ${kind}` };
  }
  const powerName = String(payload.powerName || "Психосила");
  const rolls = [];

  // ── 1. Сдвиг Завесы сцены ─────────────────────────────────────────────────
  if (kind === "veil") {
    const delta = Math.max(-5, Math.min(5, Math.round(Number(payload.veilDelta) || 0)));
    if (!delta) return { ok: false, reason: "Нулевой сдвиг Завесы." };
    const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
    if (!scene) return { ok: false, reason: "Нет активной сцены." };
    const { readVeil, writeVeil } = await import("../apps/veil.mjs");
    const v = readVeil(scene);
    v.manual = (Number(v.manual) || 0) + delta;
    v.log = [{ delta, note: `Психосила: ${powerName}`, time: Date.now() }, ...(v.log || [])].slice(0, 30);
    await writeVeil(scene, v);
    if (!payload.silent) {
      await _postPsyApplyCard(null, `Завеса — ${powerName}`, [
        `Истончение Завесы сцены изменено на <b>${esc(_sgn(delta))}</b>.`
      ]);
    }
    return { ok: true, kind, delta };
  }

  // ── 2. Тест Страха (может вызываться и без цели → карточка запроса) ───────
  if (kind === "fear") {
    const fearRating = Math.max(1, Math.min(4, Math.round(Number(payload.fearRating) || 1)));
    const { resolveFearTest, requestFearTestCard } = await import("../automation/combat/chat-actions/fear.mjs");
    if (!targetActor) {
      const caster = payload.casterActorUuid && typeof globalThis.fromUuid === "function"
        ? await fromUuid(payload.casterActorUuid)
        : null;
      await requestFearTestCard(caster, { fearRating, sourceName: powerName });
      return { ok: true, kind, fearRating, requested: true };
    }
    const res = await resolveFearTest(targetActor, {
      fearRating,
      sourceName: powerName,
      extraMod: Number(payload.extraMod) || 0,
      silent: Boolean(payload.silent)
    });
    return { ok: true, kind, fearRating, result: res };
  }

  if (!targetActor) return { ok: false, reason: "Целевой актор не найден." };
  const safeTargetName = esc(targetActor.name || "Цель");

  // ── 3. Исцеление / снятие Усталости и Состояний ──────────────────────────
  if (kind === "heal") {
    const upd = {};
    const lines = [];
    let healed = 0;

    if (payload.healFormula) {
      healed = Math.max(0, Math.min(100, await _rollOrEvalInt(payload.healFormula, rolls)));
      if (healed > 0) {
        let curW = Number(targetActor.system?.wounds?.value) || 0;
        let curC = Number(targetActor.system?.wounds?.critical) || 0;
        const maxW = Number(targetActor.system?.wounds?.max) || 0;
        let rem = healed;
        if (curC > 0) {
          const cut = Math.min(curC, rem);
          curC -= cut;
          rem -= cut;
        }
        if (rem > 0) {
          curW = maxW > 0 ? Math.min(maxW, curW + rem) : (curW + rem);
        }
        upd["system.wounds.value"] = curW;
        upd["system.wounds.critical"] = curC;
        lines.push(`💚 Восстановлено Ран: <b>${esc(healed)}</b> → Раны: <b>${esc(curW)}${maxW ? `/${esc(maxW)}` : ""}</b>${curC ? ` (Крит: ${esc(curC)})` : ""}.`);
      }
    }

    if (payload.clearFatigue) {
      const curFat = Number(targetActor.system?.fatigue?.value) || 0;
      let nextFat = curFat;
      if (String(payload.clearFatigue).toLowerCase() === "all") {
        nextFat = 0;
      } else {
        const drop = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.clearFatigue, rolls)));
        nextFat = Math.max(0, curFat - drop);
      }
      upd["system.fatigue.value"] = nextFat;
      if (nextFat <= 0) {
        upd["system.conditions.fatigued"] = false;
        upd["system.conditions.fatiguedLevel"] = 0;
      }
      lines.push(`😌 Усталость: <b>${esc(curFat)}</b> → <b>${esc(nextFat)}</b>.`);
    }

    const clearedLabels = [];
    for (const key of (Array.isArray(payload.clearConditions) ? payload.clearConditions : [])) {
      if (!key) continue;
      upd[`system.conditions.${key}`] = false;
      const lvlField = CONDITIONS_DEF[key]?.levelField;
      if (lvlField) upd[`system.conditions.${lvlField}`] = 0;
      clearedLabels.push(CONDITIONS_DEF[key]?.label || key);
    }
    if (clearedLabels.length) {
      lines.push(`✨ Сняты состояния: <b>${esc(clearedLabels.join(", "))}</b>.`);
    }

    if (Object.keys(upd).length) await targetActor.update(upd);
    if (!payload.silent && lines.length) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, lines, rolls);
    }
    return { ok: true, kind, healed, updates: upd };
  }

  // ── 4. Временный аблативный щит ──────────────────────────────────────────
  if (kind === "ablative") {
    const amount = Math.max(
      0,
      Math.min(
        100,
        payload.ablativeFormula
          ? await _rollOrEvalInt(payload.ablativeFormula, rolls)
          : (Math.round(Number(payload.value) || 0))
      )
    );
    if (amount <= 0) return { ok: false, reason: "Нулевой размер аблативного щита." };
    let durRounds = Number(payload.durationRounds) || 0;
    if (!durRounds && payload.durationFormula) {
      durRounds = Math.max(1, await _rollOrEvalInt(payload.durationFormula, rolls));
    }
    const combat = globalThis.game?.combat;
    const expiresRound = (durRounds > 0 && combat?.started) ? (combat.round || 0) + durRounds : null;
    const slug = powerName.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, "-").replace(/^-|-$/g, "").slice(0, 32) || "shield";
    const { addAblativeLayer } = await import("../automation/combat/ablative-undo.mjs");
    const res = await addAblativeLayer(targetActor, {
      label: powerName,
      value: amount,
      source: `psy:${payload.powerId || slug}`,
      id: payload.layerId || `psy-${slug}`,
      expiresRound
    });
    if (!payload.silent) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `🛡️ Добавлен аблативный щит: <b>+${esc(amount)}</b> Ран (всего аблативных: <b>${esc(res.total)}</b>)${durRounds ? ` · длит. <b>${esc(durRounds)}</b> р.` : ""}.`
      ], rolls);
    }
    return { ok: true, kind, amount, total: res.total };
  }

  // ── 5. Бафф / Дебафф (Foundry ActiveEffect) ──────────────────────────────
  if (kind === "buff" || kind === "debuff") {
    const aeData = payload.effectData
      ? (globalThis.foundry?.utils?.deepClone?.(payload.effectData) ?? structuredClone(payload.effectData))
      : buildPsyActiveEffectData(
          { name: powerName, id: payload.powerId || "", img: payload.img || "icons/svg/daze.svg" },
          payload.evaluated,
          { durationRounds: payload.durationRounds, casterActorUuid: payload.casterActorUuid, sourceLabel: powerName }
        );

    let durRounds = Number(aeData.duration?.rounds ?? payload.durationRounds) || 0;
    if (!durRounds && payload.durationFormula) {
      durRounds = Math.max(1, await _rollOrEvalInt(payload.durationFormula, rolls));
      if (durRounds > 0) {
        const combat = globalThis.game?.combat;
        aeData.duration = {
          rounds: durRounds,
          ...(combat?.started
            ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 }
            : {})
        };
      }
    }

    // Заменяем предыдущий такой же ActiveEffect от этой психосилы (обновляем длительность и PR)
    const oldIds = _actorEffects(targetActor)
      .filter(e => e?.flags?.[NS]?.psyEffect?.powerName === powerName && e.id)
      .map(e => e.id);
    if (oldIds.length && typeof targetActor.deleteEmbeddedDocuments === "function") {
      await targetActor.deleteEmbeddedDocuments("ActiveEffect", oldIds);
    }
    if (typeof targetActor.createEmbeddedDocuments === "function") {
      await targetActor.createEmbeddedDocuments("ActiveEffect", [aeData]);
    }
    if (!payload.silent) {
      const durTxt = durRounds > 0 ? ` на <b>${esc(durRounds)}</b> р.` : "";
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `✨ Эффект «<b>${esc(powerName)}</b>» наложен на ${safeTargetName}${durTxt}.`
      ], rolls);
    }
    return { ok: true, kind, effectName: powerName, durationRounds: durRounds || null };
  }

  // ── 6. Наложение состояния / спасбросок / усталость / порча / безумие ────
  if (kind === "condition") {
    const condList = Array.isArray(payload.conditions)
      ? payload.conditions
      : (payload.condition ? [payload.condition] : []);
    const lines = [];
    const upd = {};
    let resisted = false;

    const firstResist = condList.find(c => c?.resistChar);
    if (firstResist && !payload.skipResist) {
      const rChar = String(firstResist.resistChar).toLowerCase();
      const rMod = Number(firstResist.resistMod) || 0;
      const base = Number(targetActor.system?.characteristics?.[rChar]?.total) || 0;
      const fatPen = ((Number(targetActor.system?.fatigue?.value) || 0) > 0 && !["t", "inf", "cor"].includes(rChar)) ? -10 : 0;
      const thr = base + rMod + fatPen;
      const rVal = await _rollOrEvalInt("1d100", rolls);
      const t = evalTest(rVal, thr, testOpts(targetActor, rChar));
      resisted = t.success;
      lines.push(
        `Спасбросок ${esc(_charAbbr(rChar))}${esc(_sgn(rMod))}: порог <b>${esc(thr)}</b>, бросок <b>${esc(rVal)}</b> → ` +
        (resisted
          ? `<span class="roll-success">Сопротивление (${esc(t.deg)} ${esc(_degWord(t.deg))})</span>`
          : `<span class="roll-failure">Провал (${esc(t.deg)} ${esc(_degWord(t.deg))})</span>`)
      );
    }

    if (!resisted) {
      for (const cnd of condList) {
        const key = String(cnd?.key || "").trim();
        if (!key) continue;
        const label = CONDITIONS_DEF[key]?.label || key;
        const lvlField = CONDITIONS_DEF[key]?.levelField;
        upd[`system.conditions.${key}`] = true;
        let detail = "";
        if (lvlField) {
          const valSource = cnd.rounds || cnd.level || "";
          const n = valSource ? Math.max(1, Math.min(50, await _rollOrEvalInt(valSource, rolls))) : 1;
          const cur = Number(targetActor.system?.conditions?.[lvlField]) || 0;
          upd[`system.conditions.${lvlField}`] = Math.max(cur, n);
          detail = ` (${cnd.rounds ? `${n} р.` : `ур. ${n}`})`;
        }
        lines.push(`⚠️ Состояние: <b>${esc(label)}${esc(detail)}</b>${cnd.note ? ` — ${esc(cnd.note)}` : ""}.`);
      }

      if (payload.corTarget) {
        const corAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.corTarget, rolls)));
        if (corAdd > 0) {
          const cur = Number(targetActor.system?.corruption?.value) || 0;
          upd["system.corruption.value"] = cur + corAdd;
          lines.push(`🌀 Порча: <b>+${esc(corAdd)}</b> (${esc(cur)} → ${esc(cur + corAdd)}).`);
        }
      }
      if (payload.insanityTarget) {
        const insAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.insanityTarget, rolls)));
        if (insAdd > 0) {
          const cur = Number(targetActor.system?.insanity?.value) || 0;
          upd["system.insanity.value"] = cur + insAdd;
          lines.push(`💀 Безумие: <b>+${esc(insAdd)}</b> (${esc(cur)} → ${esc(cur + insAdd)}).`);
        }
      }

      if (Object.keys(upd).length) await targetActor.update(upd);

      if (payload.fatigueTarget) {
        const fatAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.fatigueTarget, rolls)));
        if (fatAdd > 0) {
          const { addFatigue } = await import("./fatigue.mjs");
          const f = await addFatigue(targetActor, fatAdd);
          lines.push(`😓 Усталость: <b>+${esc(fatAdd)}</b> (всего: <b>${esc(f.val)}/${esc(f.thr)}</b>${f.ko ? " — без сознания!" : ""}).`);
        }
      }
    }

    if (!payload.silent && lines.length) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, lines, rolls);
    }
    return { ok: true, kind, resisted, updates: upd };
  }

  // ── 7. Урон характеристике ────────────────────────────────────────────────
  if (kind === "charDamage") {
    const stat = String(payload.charDamageStat || "").toLowerCase();
    if (!CHAR_KEYS.has(stat)) return { ok: false, reason: `Некорректная характеристика: ${stat}` };
    const amount = Math.max(
      0,
      Math.min(
        50,
        payload.amount != null && Number.isFinite(Number(payload.amount)) && Number(payload.amount) > 0
          ? Math.round(Number(payload.amount))
          : Math.max(0, await _rollOrEvalInt(payload.charDamageFormula, rolls))
      )
    );
    if (amount <= 0) return { ok: false, reason: "Нулевой урон характеристике." };
    const cur = Number(targetActor.system?.charDamage?.[stat]) || 0;
    await targetActor.update({ [`system.charDamage.${stat}`]: cur + amount });
    if (!payload.silent) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `🔻 Урон в характеристику <b>${esc(_charAbbr(stat))}</b>: <b>+${esc(amount)}</b> (накоплено: ${esc(cur)} → <b>${esc(cur + amount)}</b>).`
      ], rolls);
    }
    return { ok: true, kind, stat, amount };
  }

  return { ok: false, reason: "Необработанный тип эффекта." };
}

/**
 * Диспетчер применения пси-эффекта: если текущий клиент — ГМ или владеет целью,
 * применяет сразу; иначе отправляет запрос `"whPsyApply"` активному ГМу через аутентифицированный GM-релей.
 */
export async function dispatchPsyApply({ targetActorUuids = [], payload = {}, messageId = "" } = {}) {
  const kind = String(payload?.kind || "");
  if (!ALLOWED_PSY_KINDS.has(kind)) return { ok: false, reason: "Invalid psy apply kind" };
  const isGM = Boolean(globalThis.game?.user?.isGM);

  if (kind === "veil") {
    if (isGM) return applyPsyEffectToActor(null, payload);
    if (!globalThis.game?.users?.activeGM) {
      globalThis.ui?.notifications?.warn?.("Нужен активный ГМ для изменения Завесы сцены.");
      return { ok: false, reason: "No active GM" };
    }
    const sent = await sendGmRequest("whPsyApply", {
      targetActorUuids: [],
      payload,
      ...(messageId ? { messageId } : {})
    });
    if (!sent) return { ok: false, reason: "No active GM" };
    globalThis.ui?.notifications?.info?.("Запрос на изменение Завесы отправлен ГМу.");
    return { ok: true, relayed: true };
  }

  const uuids = [...new Set((Array.isArray(targetActorUuids) ? targetActorUuids : []).filter(Boolean))];
  if (!uuids.length) {
    if (kind === "fear") return applyPsyEffectToActor(null, payload);
    return { ok: false, reason: "Нет целей для применения эффекта." };
  }

  const localActors = [];
  const remoteUuids = [];
  for (const uuid of uuids) {
    const doc = typeof globalThis.fromUuid === "function" ? await fromUuid(uuid) : null;
    const actor = doc?.actor ?? (doc?.system ? doc : null);
    if (!actor) continue;
    if (isGM || actor.isOwner) localActors.push(actor);
    else remoteUuids.push(actor.uuid || uuid);
  }

  const results = [];
  for (const actor of localActors) {
    results.push(await applyPsyEffectToActor(actor, payload));
  }

  if (remoteUuids.length) {
    if (!globalThis.game?.users?.activeGM) {
      globalThis.ui?.notifications?.warn?.("Нужен активный ГМ, чтобы применить психосилу к чужому персонажу.");
    } else {
      const sent = await sendGmRequest("whPsyApply", {
        targetActorUuids: remoteUuids,
        payload,
        ...(messageId ? { messageId } : {})
      });
      if (sent) {
        globalThis.ui?.notifications?.info?.(`Эффект психосилы отправлен ГМу (${remoteUuids.length}).`);
      }
    }
  }

  return { ok: true, localCount: localActors.length, relayedCount: remoteUuids.length, results };
}

let _psySocketRegistered = false;

/**
 * Регистрирует на активном ГМе обработчик запросов `"whPsyApply"` с полной валидацией (`validatePsyApply`).
 */
export function registerPsySocketHandler() {
  if (_psySocketRegistered) return;
  _psySocketRegistered = true;
  installGmRelay();

  registerGmRequestHandler("whPsyApply", async (msg, requester) => {
    if (!requester) {
      console.warn("Warhammer DBC | whPsyApply отклонён: неизвестный отправитель");
      return;
    }

    const rawUuids = Array.isArray(msg?.targetActorUuids) ? msg.targetActorUuids : [];
    const resolvedTargets = [];
    for (const uuid of rawUuids.slice(0, 31)) {
      if (typeof uuid !== "string" || !uuid) continue;
      const doc = typeof globalThis.fromUuid === "function"
        ? await fromUuid(uuid).catch(() => null)
        : null;
      const actor = doc?.actor ?? (doc?.system ? doc : null);
      const token = doc?.actor ? doc : null;
      if (actor) resolvedTargets.push({ uuid, actor, token });
    }

    const message = msg?.messageId ? globalThis.game?.messages?.get?.(msg.messageId) : null;
    const viewed = requester.viewedScene ? globalThis.game?.scenes?.get?.(requester.viewedScene) : null;
    const viewedAllowed = Boolean(viewed && (viewed.active || viewed.testUserPermission?.(requester, "OBSERVER")));
    const scene = (viewedAllowed ? viewed : null)
      ?? globalThis.canvas?.scene
      ?? globalThis.game?.scenes?.active
      ?? null;

    const check = validatePsyApply({ ...msg, userId: requester.id }, {
      users: globalThis.game?.users,
      targets: resolvedTargets,
      message,
      combat: globalThis.game?.combat ?? null,
      scene,
      validConditions: CONDITIONS_DEF,
      resolveUuid: globalThis.fromUuidSync
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whPsyApply отклонён: ${check.reason}`, msg);
      return;
    }

    if (check.kind === "veil") {
      await applyPsyEffectToActor(null, check.payload);
      return;
    }

    if (!resolvedTargets.length && check.kind === "fear") {
      await applyPsyEffectToActor(null, check.payload);
      return;
    }

    for (const t of resolvedTargets) {
      await applyPsyEffectToActor(t.actor, check.payload);
    }
  });
}

// ═════════════════════════════════════════════════════════════════════════════
//  3. ПРОВАЙДЕРЫ АВТОМАТИЗАЦИИ ТЕСТОВ И АТАК (для module/automation/init.mjs)
// ═════════════════════════════════════════════════════════════════════════════

/** Собирает все активные эффекты психосил на акторе (поддерживаемые не-враждебные силы + ActiveEffect psyEffect). */
function _collectActivePsySources(actor) {
  if (!actor) return [];
  const sources = [];
  const seenNames = new Set();
  const basePR = Number(actor.system?.psyker?.rating) || 0;
  const curPR = Number(actor.system?.psyker?.currentRating) || 0;

  for (const item of _actorItems(actor)) {
    if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
    const scope = item.system?.effects?.targetScope || "self";
    if (scope === "enemies") continue;
    const pr = Number(item.system?.manifestedEPR) || curPR || basePR;
    const deg = Number(item.system?.manifestedDoS) || 1;
    const ev = evaluatePsyEffects(item, { pr, basePR, currentPR: curPR, deg, actor });
    const name = String(item.name || "Психосила");
    seenNames.add(name);
    sources.push({ id: `item:${item.id || name}`, name, ev });
  }

  for (const ef of _actorEffects(actor)) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const pe = ef.flags?.[NS]?.psyEffect;
    if (!pe || typeof pe !== "object") continue;
    const name = String(pe.powerName || ef.name || "Эффект психосилы");
    if (seenNames.has(name)) continue;
    seenNames.add(name);
    sources.push({
      id: `ae:${ef.id || name}`,
      name,
      ev: {
        targetScope: pe.targetScope || "self",
        testMods: Array.isArray(pe.testMods) ? pe.testMods : [],
        rerollRule: String(pe.rerollRule || ""),
        phenomenaMod: Number(pe.phenomenaMod) || 0,
        specialTags: Array.isArray(pe.specialTags) ? pe.specialTags : [],
        weaponBuff: pe.weaponBuff || { enabled: false },
        grantedTraits: String(pe.grantedTraits || "")
      }
    });
  }

  return sources;
}

function _scopeMatchesTest(scope, { skillKey = "", charKey = "" } = {}) {
  const sc = String(scope || "").trim();
  if (!sc) return { match: false, auto: false };
  const normSkill = String(skillKey || "").trim();
  const normChar = String(charKey || "").trim().toLowerCase();
  const skillDefChar = normSkill
    ? String(SKILLS_DEF[normSkill]?.char || GROUP_SKILLS_DEF[normSkill]?.char || "").toLowerCase()
    : "";
  const effChar = normChar || skillDefChar;

  if (sc === "all") return { match: true, auto: true };
  if (sc === "evade") return { match: normSkill === "dodge" || normSkill === "parry", auto: true };
  if (sc === "attack") return { match: !normSkill && (effChar === "ws" || effChar === "bs"), auto: true };
  if (sc === "fear") return { match: !normSkill && effChar === "wp", auto: false };
  if (CHAR_KEYS.has(sc)) return { match: effChar === sc, auto: true };
  if (normSkill && normSkill.toLowerCase() === sc.toLowerCase()) return { match: true, auto: true };
  return { match: false, auto: false };
}

/**
 * Провайдер модификаторов тестов характеристик и навыков (`TEST_MOD_PROVIDERS`):
 * читает поддерживаемые психосилы и активные psy ActiveEffect на акторе.
 */
export function psySustainedTestModProvider(actor, { skillKey = "", charKey = "" } = {}) {
  if (!actor) return [];
  const out = [];
  const sources = _collectActivePsySources(actor);

  for (const src of sources) {
    for (let i = 0; i < (src.ev.testMods || []).length; i++) {
      const tm = src.ev.testMods[i];
      const chk = _scopeMatchesTest(tm.scope, { skillKey, charKey });
      if (!chk.match) continue;
      const mod = Number(tm.mod) || 0;
      if (!mod && !tm.adv && !tm.dis) continue;
      out.push({
        key: `psy#${src.id}#${i}`,
        talent: src.name,
        label: tm.label ? `${src.name}: ${tm.label}` : src.name,
        mod,
        adv: Boolean(tm.adv),
        dis: Boolean(tm.dis),
        deg: 0,
        degX2: false,
        auto: chk.auto,
        note: tm.dis ? "Помеха от психосилы" : ""
      });
    }
    if (src.ev.rerollRule) {
      out.push({
        key: `psy#${src.id}#reroll`,
        talent: src.name,
        label: `${src.name}: ${REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule}`,
        mod: 0,
        adv: false,
        dis: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule
      });
    }
  }

  return out;
}
psySustainedTestModProvider.__psyProviderId = "psy:test-mods";

/**
 * Провайдер контекста атаки (`ATTACK_CTX_PROVIDERS`):
 * добавляет модификаторы атак и особые теги (`ignoreArmor`, `unsoakable`, `autoHit`, `antiDaemon`)
 * от поддерживаемых психосил и активных psy ActiveEffect.
 */
export function psySustainedAttackCtxProvider(actor, _weapon, ctx = {}, res) {
  if (!actor || !res) return;
  const isMelee = Boolean(ctx?.isMelee);
  const atkChar = isMelee ? "ws" : "bs";
  const sources = _collectActivePsySources(actor);
  const tagSet = res.psySpecialTags instanceof Set ? res.psySpecialTags : new Set();

  for (const src of sources) {
    for (let i = 0; i < (src.ev.testMods || []).length; i++) {
      const tm = src.ev.testMods[i];
      const sc = String(tm.scope || "").toLowerCase();
      if (sc !== "attack" && sc !== "all" && sc !== atkChar) continue;
      const mod = Number(tm.mod) || 0;
      if (!mod) continue;
      const key = `psy#${src.id}#atk#${i}`;
      if (res.hit.some(h => h.key === key)) continue;
      res.hit.push({
        key,
        label: tm.label ? `${src.name}: ${tm.label}` : src.name,
        mod,
        auto: true,
        rof: null
      });
    }
    if (src.ev.rerollRule) {
      const note = `${src.name}: ${REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule}`;
      if (!res.rerolls.includes(note)) res.rerolls.push(note);
    }
    for (const tag of (src.ev.specialTags || [])) {
      if (["ignoreArmor", "unsoakable", "autoHit", "antiDaemon"].includes(tag)) {
        tagSet.add(tag);
      }
    }
  }

  if (tagSet.size > 0) {
    res.psySpecialTags = tagSet;
    if (tagSet.has("autoHit") && !res.rerolls.some(r => r.includes("Автопопадание"))) {
      res.rerolls.push("Психосила: Автопопадание");
    }
    if (tagSet.has("ignoreArmor") && !res.rerolls.some(r => r.includes("Игнор брони"))) {
      res.rerolls.push("Психосила: Игнор брони");
    }
    if (tagSet.has("unsoakable") && !res.rerolls.some(r => r.includes("Непоглощаемый"))) {
      res.rerolls.push("Психосила: Непоглощаемый урон");
    }
    if (tagSet.has("antiDaemon") && !res.rerolls.some(r => r.includes("Против демонов"))) {
      res.rerolls.push("Психосила: Эффективно против демонов");
    }
  }
}
psySustainedAttackCtxProvider.__psyProviderId = "psy:attack-ctx";

/**
 * Провайдер эффектов броска атаки (`ROLL_FX_PROVIDERS`):
 * добавляет заметки о перебросах, модификаторе Феноменов и особых тегах психосил на карточку.
 */
export function psySustainedRollFxProvider(ctx) {
  if (!ctx?.actor) return null;
  const sources = _collectActivePsySources(ctx.actor);
  const out = [];

  for (const src of sources) {
    const notes = [];
    if (src.ev.rerollRule) {
      notes.push(REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule);
    }
    if (src.ev.phenomenaMod) {
      notes.push(`Феномены ${_sgn(src.ev.phenomenaMod)}`);
    }
    if (src.ev.weaponBuff?.enabled && (src.ev.weaponBuff.damageType || src.ev.weaponBuff.damageSubtype)) {
      const dt = src.ev.weaponBuff.damageType || "";
      const sub = src.ev.weaponBuff.damageSubtype ? `(${src.ev.weaponBuff.damageSubtype})` : "";
      notes.push(`тип урона ${dt}${sub}`);
    }
    for (const tag of (src.ev.specialTags || [])) {
      if (tag === "ignoreArmor") notes.push("игнор брони");
      else if (tag === "unsoakable") notes.push("непоглощаемый урон");
      else if (tag === "autoHit") notes.push("автопопадание");
      else if (tag === "antiDaemon") notes.push("против демонов");
    }
    if (notes.length) {
      out.push({ label: `${src.name}: ${notes.join(", ")}` });
    }
  }

  return out.length ? out : null;
}
psySustainedRollFxProvider.__psyProviderId = "psy:roll-fx";

function _pushProviderOnce(list, fn) {
  if (!Array.isArray(list)) return false;
  const pid = fn.__psyProviderId;
  if (list.some(existing => existing === fn || (pid && existing?.__psyProviderId === pid))) {
    return false;
  }
  list.push(fn);
  return true;
}

/** Идемпотентная регистрация провайдеров психосил в реестре `talent-mechanics.mjs`. */
export function registerPsyProviders(talentMod) {
  const registered = [];
  if (!talentMod || typeof talentMod !== "object") return registered;
  if (_pushProviderOnce(talentMod.TEST_MOD_PROVIDERS, psySustainedTestModProvider)) {
    registered.push("TEST_MOD_PROVIDERS");
  }
  if (_pushProviderOnce(talentMod.ATTACK_CTX_PROVIDERS, psySustainedAttackCtxProvider)) {
    registered.push("ATTACK_CTX_PROVIDERS");
  }
  if (_pushProviderOnce(talentMod.ROLL_FX_PROVIDERS, psySustainedRollFxProvider)) {
    registered.push("ROLL_FX_PROVIDERS");
  }
  return registered;
}
