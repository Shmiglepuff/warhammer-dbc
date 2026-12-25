// module/apps/xp-advisor.mjs
// Умный планировщик развития (XP & Build Advisor) — Warhammer DBC · Foundry v14.
// Чистый Node-тестируемый движок анализа прокачки, пререквизитов талантов,
// дорожной карты Элитных Архетипов и корзины плана + окно Reliquary AppV2.

import {
  ALIGN_LABEL, CHAR_STEPS, charAffinityCat, charAptitudeSet, charCostXP,
  crystalMindInsanity, hasCrystalMind, isPsyniscienceRankBlocked, skillCostXP,
  specialTalentCostXP, talentAffinityCat, talentApts, talentCostXP, virtueCatForItem
} from "../constants/advancement.mjs";
import { CHARACTERISTICS, IMPROVEMENT_BONUS, IMPROVEMENTS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { ELITE_ARCHETYPES } from "../constants/elite-archetypes.mjs";
import { cultureCat } from "../constants/legions.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";
import { actorEliteEntries, actorEliteList, calcEliteXpCost, eliteRaceMatch } from "../helpers/elites.mjs";
import { esc, NS } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { cultFxOf } from "../helpers/talent-utils.mjs";
import { applyChatMode, chatMode, clamp } from "../helpers/utils.mjs";
import { checkToken, eliteReqRows, talentReqRows } from "../sheets/character/elite-requirements.mjs";
import { loyalAffilFriendly, skillCatFor } from "../sheets/helpers/skill-affinity.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

export const XP_PLAN_FLAG = "xpPlan";
export const BASE_CHAR_KEYS = Object.freeze(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);
export const CHAR_IMP_ORDER = Object.freeze(["none", "simple", "average", "trained", "significant", "expert"]);
export const SKILL_RANK_ORDER = Object.freeze(["untrained", "knows", "trained", "veteran", "expert"]);

const CAT_RANK = Object.freeze({ ally: 0, neutral: 1, enemy: 2 });
const CAT_SHORT = Object.freeze({ ally: "Д", neutral: "Н", enemy: "В" });
const CHAR_IMP_STEPS = Object.freeze({ none: 0, simple: 1, average: 2, trained: 3, significant: 4, expert: 5 });
const SKILL_RANK_STEPS = Object.freeze({ untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 });
const SKILL_BONUS_BY_RANK = Object.freeze({ untrained: -20, knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 });
const VALID_PLAN_KINDS = new Set(["char", "skill", "talent", "elite"]);
const LONG_CHAR_PREFIX_RE = /^(Ag|Int|Per|WP|Fel|Inf|Cor)\s*(\d+\+?)$/i;
const LONG_CHAR_MAP = Object.freeze({ ag: "A", int: "I", per: "P", wp: "W", fel: "F", inf: "Inf", cor: "Cor" });
const RACE_TOKENS = new Set([
  "астартес", "космодесантник", "кустодий", "огрин", "ратлинг", "скват", "человек", "зверолюд",
  "друкхари", "сслит", "мандрагора", "развалина", "азуриане", "азуриани", "аэльдари", "эльдар",
  "экзодит", "арлекин", "иннари", "пария"
]);

const SKILL_RU_TO_EN = new Map(Object.values(SKILLS_DEF).map(d => [d.label.toLowerCase().replaceAll("ё", "е"), d.en]));
const TALENT_NAME_SET = (() => {
  const s = new Set();
  for (const t of TALENT_LIBRARY) {
    const en = String(t?.name || "").split("/")[0].trim().toLowerCase();
    if (!en) continue;
    s.add(en);
    s.add(en.replace(/\s*\([^)]*\)\s*$/, "").trim());
  }
  return s;
})();

const _api = globalThis.foundry?.applications?.api || {};
const BaseXpAdvisorApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

const _sumRange = (from, to, fn) => { let s = 0; for (let i = from; i < to; i++) s += fn(i); return s; };
const _normText = (s) => String(s ?? "").trim().toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ");
const _displayTalentName = (raw) => {
  const parts = String(raw || "").split("/").map(p => p.trim()).filter(Boolean);
  return parts.length > 1 ? (parts.find(p => /[а-яё]/i.test(p)) || parts[0]) : (parts[0] || "");
};
const _actorItems = (actor) => {
  const items = actor?.items;
  if (!items) return [];
  if (Array.isArray(items)) return items;
  if (Array.isArray(items.contents)) return items.contents;
  return typeof items[Symbol.iterator] === "function" ? [...items] : [];
};
const _safeActor = (actor) => ({ ...(actor || {}), items: _actorItems(actor), system: { ...(actor?.system || {}) } });
const _canMutateActor = (actor) => !actor ? false : (globalThis.game?.user ? Boolean(globalThis.game.user.isGM || actor.isOwner === true) : actor.isOwner !== false);

/** Доступный свободный опыт персонажа (учитывает derived current и fallback total - spent). */
export function resolveAvailableXp(actor) {
  const exp = actor?.system?.experience || {};
  if (exp.current !== undefined && exp.current !== null && Number.isFinite(Number(exp.current))) {
    return Math.trunc(Number(exp.current));
  }
  return Math.trunc((Number(exp.total) || 0) - (Number(exp.spent) || 0));
}

function _charTotalValue(actor, key) {
  const c = actor?.system?.characteristics?.[key] || {};
  if (c.total !== undefined && c.total !== null && Number.isFinite(Number(c.total))) return Math.trunc(Number(c.total));
  return Math.trunc((Number(c.base) || 0) + (IMPROVEMENT_BONUS[c.improvement || "none"] ?? 0) + (Number(c.advance) || 0));
}

function _skillTotalValue(actor, key) {
  const def = SKILLS_DEF[key];
  const sk = actor?.system?.skills?.[key] || {};
  if (sk.total !== undefined && sk.total !== null && Number.isFinite(Number(sk.total))) return Math.trunc(Number(sk.total));
  const charVal = def ? _charTotalValue(actor, sk.testChar || def.char) : 0;
  return Math.trunc(charVal + (SKILL_BONUS_BY_RANK[sk.rank || "untrained"] ?? -20) + (Number(sk.miscBonus) || 0));
}

function _collectOwnedNames(actor, types = ["talent", "trait"]) {
  const set = new Set();
  const add = (raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    for (const part of [clean, ...clean.split("/").map(p => p.trim())]) {
      const low = part.toLowerCase();
      if (!low) continue;
      set.add(low);
      const noParen = low.replace(/\s*\([^)]*\)\s*$/, "").trim();
      if (noParen) set.add(noParen);
    }
  };
  for (const it of _actorItems(actor)) if (types.includes(it?.type)) add(it.name);
  if (types.includes("talent") && Array.isArray(actor?.system?.advanceTalents)) {
    for (const t of actor.system.advanceTalents) add(t?.name);
  }
  return set;
}

function _normalizePrereqToken(tok) {
  const clean = String(tok || "").trim().replace(/[.]+$/, "");
  if (!clean) return "";
  const lm = clean.match(LONG_CHAR_PREFIX_RE);
  if (lm) {
    const shortKey = LONG_CHAR_MAP[lm[1].toLowerCase()];
    if (shortKey) return `${shortKey} ${lm[2]}`;
  }
  const sm = clean.match(/^([А-ЯЁа-яё\-\s]+?)\s*(?:\+(\d+))$/);
  if (sm) {
    const en = SKILL_RU_TO_EN.get(_normText(sm[1]));
    if (en) return `${en}+${sm[2]}`;
  }
  return SKILL_RU_TO_EN.get(_normText(clean)) || clean;
}

function _checkExtraPrereqToken(tok, actor, ownedTraitsAndTalents) {
  const clean = String(tok || "").trim();
  const s = actor?.system || {};

  const anyCharM = clean.match(/^Характеристика\s+(\d+)\+?$/i);
  if (anyCharM) {
    const best = Math.max(...BASE_CHAR_KEYS.map(k => _charTotalValue(actor, k)));
    return { ok: best >= Number(anyCharM[1]), have: `макс. ${best}` };
  }
  const anySkillM = clean.match(/^Навык\s*\+(\d+)$/i);
  if (anySkillM) {
    let best = -20;
    for (const k of Object.keys(SKILLS_DEF)) best = Math.max(best, SKILL_BONUS_BY_RANK[s.skills?.[k]?.rank || "untrained"] ?? -20);
    for (const arr of Object.values(s.groupSkills || {})) {
      if (Array.isArray(arr)) for (const e of arr) best = Math.max(best, SKILL_BONUS_BY_RANK[e?.rank || "untrained"] ?? -20);
    }
    return { ok: best >= Number(anySkillM[1]), have: best >= 0 ? `+${best}` : "нет" };
  }
  const traitM = clean.match(/^(?:Трейт|Черта|Trait)\s*:?\s*(.+)$/i);
  if (traitM) {
    const target = traitM[1].trim().toLowerCase();
    const has = ownedTraitsAndTalents.has(target) || ownedTraitsAndTalents.has(target.replace(/\s*\([^)]*\)\s*$/, "").trim());
    return { ok: has, have: has ? "есть" : "нет" };
  }
  if (RACE_TOKENS.has(_normText(clean))) {
    return { ok: eliteRaceMatch({ race: clean }, actor), have: String(s.race || "не указана") };
  }
  return null;
}

/** Чистый разбор и проверка требований таланта поверх канонического `elite-requirements.mjs`. */
export function evaluateTalentPrerequisites(talent, actor, ctx = {}) {
  const safe = _safeActor(actor);
  const ownedTalents = ctx.ownedTalents instanceof Set ? ctx.ownedTalents : _collectOwnedNames(safe, ["talent", "trait"]);
  const opts = {
    ownedTalents,
    talentNames: ctx.talentNames instanceof Set ? ctx.talentNames : TALENT_NAME_SET,
    actorElites: Array.isArray(ctx.actorElites) ? ctx.actorElites : actorEliteEntries(safe).map(e => e.name.toLowerCase())
  };

  const rows = [];
  for (const row of talentReqRows(talent, safe, opts)) {
    if (row.ok !== null) { rows.push(row); continue; }
    const extra = _checkExtraPrereqToken(row.text, safe, ownedTalents);
    if (extra) { rows.push({ ...row, ok: extra.ok, have: extra.have }); continue; }
    const normTok = _normalizePrereqToken(row.text);
    if (normTok && normTok !== row.text) {
      const recheck = checkToken(normTok, safe, opts);
      if (!recheck.skip && recheck.ok !== null) { rows.push({ ...row, ok: recheck.ok, have: recheck.have }); continue; }
    }
    const low = row.text.toLowerCase();
    if (ownedTalents.has(low) || ownedTalents.has(low.replace(/\s*\([^)]*\)\s*$/, "").trim())) {
      rows.push({ ...row, ok: true, have: "есть" });
      continue;
    }
    rows.push(row);
  }

  const missing = rows.filter(r => r.ok === false).map(r => (r.have && r.have !== "нет" ? `${r.text} (сейчас: ${r.have})` : r.text));
  const unknown = rows.filter(r => r.ok === null).map(r => r.text);
  const met = missing.length === 0;
  return { met, almostMet: !met && missing.length === 1, missing, unknown, rows };
}

function _evalCharNext(actor, key, apts, availableXP) {
  const meta = CHARACTERISTICS[key] || { label: key.toUpperCase(), abbr: key.toUpperCase() };
  const c = actor.system.characteristics?.[key] || {};
  const curImp = CHAR_IMP_ORDER.includes(c.improvement) ? c.improvement : "none";
  const curStep = CHAR_IMP_STEPS[curImp] ?? 0;
  const curVal = _charTotalValue(actor, key);
  const aptCat = charAffinityCat(key, apts, actor);
  const maxed = curStep >= 5;
  const nextImp = maxed ? null : CHAR_IMP_ORDER[curStep + 1];
  const xpCost = maxed ? 0 : charCostXP(curStep, key, apts, actor);
  const affordable = !maxed && availableXP >= xpCost;
  return {
    kind: "char", key, label: meta.label, abbr: meta.abbr, currentVal: curVal, nextVal: maxed ? curVal : curVal + 5,
    currentImp: curImp, currentImpLabel: IMPROVEMENTS[curImp] || curImp, nextImp,
    nextImpLabel: nextImp ? (IMPROVEMENTS[nextImp] || nextImp) : "Макс.",
    stepIndex: curStep, stepLabel: maxed ? "Макс." : (CHAR_STEPS[curStep] || "+5"),
    aptCat, aptCatShort: CAT_SHORT[aptCat] || "Н", aptCatLabel: ALIGN_LABEL[aptCat] || aptCat,
    xpCost, affordable, maxed, canBuyNow: affordable
  };
}

function _evalSkillNext(actor, key, def, availableXP) {
  const sk = actor.system.skills?.[key] || {};
  const curRank = sk.rank || "untrained";
  const curIdx = SKILL_RANK_STEPS[curRank] ?? 0;
  const { cat, itemApts, apts } = skillCatFor(actor, def, null, { skill: key });
  const maxed = curIdx >= 4;
  const nextRank = maxed ? null : SKILL_RANK_ORDER[curIdx + 1];
  const blocked = !maxed && isPsyniscienceRankBlocked(actor, key, nextRank);
  const xpCost = maxed ? 0 : skillCostXP(curIdx, itemApts, apts, cat);
  const affordable = !maxed && !blocked && availableXP >= xpCost;
  const curTotal = _skillTotalValue(actor, key);
  const rankDelta = maxed ? 0 : ((SKILL_BONUS_BY_RANK[nextRank] ?? 0) - (SKILL_BONUS_BY_RANK[curRank] ?? -20));
  return {
    kind: "skill", key, label: def.label, en: def.en, charKey: def.char,
    charAbbr: CHARACTERISTICS[def.char]?.abbr || def.char.toUpperCase(),
    currentRank: curRank, currentRankLabel: SKILL_RANKS[curRank]?.label || curRank, nextRank,
    nextRankLabel: nextRank ? (SKILL_RANKS[nextRank]?.label || nextRank) : "Макс.",
    rankIndex: curIdx, currentTotal: curTotal, nextTotal: curTotal + rankDelta,
    aptCat: cat, aptCatShort: CAT_SHORT[cat] || "Н", aptCatLabel: ALIGN_LABEL[cat] || cat,
    xpCost, affordable, blocked, maxed, canBuyNow: affordable
  };
}

/** Полный анализ доступных продвижений (характеристики, навыки, таланты, Элитные Архетипы). */
export function analyzeCharacterAdvancements(actor, { talentLimit = 180, includeAllEliteRaces = false } = {}) {
  const safe = _safeActor(actor);
  const exp = safe.system.experience || {};
  const availableXP = resolveAvailableXp(safe);
  const totalXP = Math.trunc(Number(exp.total) || 0);
  const spentXP = Math.trunc(Number(exp.spent) || 0);
  const apts = charAptitudeSet(safe.system.aptitudes);
  const cultFx = cultFxOf(safe);

  const characteristics = BASE_CHAR_KEYS.map(k => _evalCharNext(safe, k, apts, availableXP))
    .sort((a, b) => Number(a.maxed) - Number(b.maxed) || (CAT_RANK[a.aptCat] - CAT_RANK[b.aptCat])
      || (a.xpCost - b.xpCost) || BASE_CHAR_KEYS.indexOf(a.key) - BASE_CHAR_KEYS.indexOf(b.key));

  const skills = Object.entries(SKILLS_DEF).map(([k, def]) => _evalSkillNext(safe, k, def, availableXP))
    .sort((a, b) => Number(a.maxed || a.blocked) - Number(b.maxed || b.blocked)
      || (CAT_RANK[a.aptCat] - CAT_RANK[b.aptCat]) || (a.xpCost - b.xpCost)
      || Number(b.affordable) - Number(a.affordable) || a.label.localeCompare(b.label, "ru"));

  const ownedTalentSet = _collectOwnedNames(safe, ["talent"]);
  const ownedAllSet = _collectOwnedNames(safe, ["talent", "trait"]);
  const ownedEliteNames = actorEliteList(safe);
  const ownedEliteLower = new Set(ownedEliteNames.map(n => n.toLowerCase()));
  const prereqCtx = { ownedTalents: ownedAllSet, talentNames: TALENT_NAME_SET, actorElites: [...ownedEliteLower] };

  const talents = [];
  const seenTalentKeys = new Set();
  for (const t of TALENT_LIBRARY) {
    const rawName = String(t?.name || "").trim();
    if (!rawName) continue;
    const enKey = rawName.split("/")[0].trim().toLowerCase();
    const baseEn = enKey.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (!enKey || seenTalentKeys.has(enKey)) continue;
    if (ownedTalentSet.has(enKey) || ownedTalentSet.has(baseEn) || ownedTalentSet.has(rawName.toLowerCase())) continue;
    seenTalentKeys.add(enKey);

    const sys = t.system || {};
    const tier = clamp(Number(sys.tier) || 1, 1, 3);
    const itemApts = talentApts(sys.aptitudes);
    const branch = String(t.folder || "");
    const cultCat = cultureCat("talent", rawName, branch, cultFx)
      || (loyalAffilFriendly(safe, rawName) ? "ally" : null) || virtueCatForItem(safe, sys.god || "");
    const talOpts = { branch, name: rawName, alwaysHostile: Boolean(sys.alwaysHostile), tier };
    const aptCat = talentAffinityCat(itemApts, apts, cultCat, safe, sys.god || "", talOpts);
    const xpCost = specialTalentCostXP(safe, rawName, t) ?? talentCostXP(tier, itemApts, apts, cultCat, safe, sys.god || "", talOpts);
    const prereqs = evaluateTalentPrerequisites(t, safe, prereqCtx);
    const affordable = availableXP >= xpCost;

    talents.push({
      kind: "talent", key: enKey, name: rawName, displayName: _displayTalentName(rawName),
      folder: branch || "Общие", tier, aptitudes: itemApts,
      aptCat, aptCatShort: CAT_SHORT[aptCat] || "Н", aptCatLabel: ALIGN_LABEL[aptCat] || aptCat,
      xpCost, affordable, requirement: String(sys.requirement || "").trim(),
      benefit: String(sys.benefit || "").trim().slice(0, 220),
      prereqs, met: prereqs.met, almostMet: prereqs.almostMet, missing: prereqs.missing,
      canBuyNow: prereqs.met && affordable
    });
  }
  talents.sort((a, b) => Number(b.canBuyNow) - Number(a.canBuyNow) || Number(b.met) - Number(a.met)
    || (CAT_RANK[a.aptCat] - CAT_RANK[b.aptCat]) || (a.xpCost - b.xpCost)
    || (a.missing.length - b.missing.length) || (a.tier - b.tier) || a.displayName.localeCompare(b.displayName, "ru"));

  const hasRace = Boolean(String(safe.system.race || "").trim());
  const elites = [];
  for (const entry of ELITE_ARCHETYPES) {
    const name = String(entry?.name || "").trim();
    if (!name || ownedEliteLower.has(name.toLowerCase())) continue;
    if (!includeAllEliteRaces && hasRace && !eliteRaceMatch(entry, safe)) continue;

    const xpCost = calcEliteXpCost(entry, safe);
    const rows = eliteReqRows(entry, safe, undefined, { effectiveXpCost: xpCost, ...prereqCtx });
    const verifiable = rows.filter(r => r.ok !== null);
    const metCount = verifiable.filter(r => r.ok === true).length;
    const missingList = verifiable.filter(r => r.ok === false)
      .map(r => (r.have && r.have !== "нет" ? `${r.text} (${r.have})` : r.text));
    const gmNotes = rows.filter(r => r.ok === null).map(r => r.text);
    const affordable = availableXP >= xpCost;
    const hasXpRow = rows.some(r => /\d[\d\s]*\s*xp/i.test(r.text));
    if (xpCost > 0 && !hasXpRow && !affordable) missingList.push(`${xpCost} xp (свободно ${availableXP})`);
    const totalChecks = verifiable.length + (xpCost > 0 && !hasXpRow ? 1 : 0);
    const effMet = metCount + (xpCost > 0 && !hasXpRow && affordable ? 1 : 0);
    const missingCount = missingList.length;
    const met = missingCount === 0 && affordable;
    const progressPct = totalChecks > 0 ? clamp(Math.round((effMet / totalChecks) * 100), 0, 100) : (met ? 100 : 0);

    elites.push({
      kind: "elite", key: _normText(name), name, race: String(entry.race || "Любая"), god: String(entry.god || ""),
      charBonus: String(entry.charBonus || ""), xpCost, affordable, met, missingCount, missingList, gmNotes,
      metCount: effMet, totalChecks, progressPct, rows
    });
  }
  elites.sort((a, b) => Number(b.met) - Number(a.met) || (a.missingCount - b.missingCount)
    || (b.progressPct - a.progressPct) || (a.xpCost - b.xpCost) || a.name.localeCompare(b.name, "ru"));

  const allyChars = characteristics.filter(c => !c.maxed && c.aptCat === "ally");
  const allySkills = skills.filter(s => !s.maxed && !s.blocked && s.aptCat === "ally");
  const allyTalents = talents.filter(t => t.met && t.aptCat === "ally");

  return {
    availableXP, totalXP, spentXP, aptitudes: [...apts], characteristics, skills,
    talents: talentLimit > 0 ? talents.slice(0, talentLimit) : talents, allTalentsCount: talents.length,
    elites, ownedElites: ownedEliteNames,
    bestDeals: {
      characteristics: (allyChars.length ? allyChars : characteristics.filter(c => !c.maxed)).slice(0, 6),
      skills: (allySkills.length ? allySkills : skills.filter(s => !s.maxed && !s.blocked)).slice(0, 8),
      talents: (allyTalents.length ? allyTalents : talents.filter(t => t.met)).slice(0, 8)
    }
  };
}

function _normalizePlanItem(raw, idx) {
  if (!raw || typeof raw !== "object") return null;
  const kind = VALID_PLAN_KINDS.has(raw.kind) ? raw.kind : "";
  const key = String(raw.key || "").trim();
  if (!kind || !key) return null;
  return {
    id: String(raw.id || `${kind}:${key}:${idx}`), kind, key,
    label: String(raw.label || key).trim().slice(0, 140),
    xpCost: raw.xpCost !== undefined && raw.xpCost !== null ? Math.max(0, Math.trunc(Number(raw.xpCost) || 0)) : null,
    targetStep: raw.targetStep ? String(raw.targetStep).trim() : ""
  };
}

/** Прочитать корзину плана из `actor.flags["warhammer-dbc"].xpPlan`. */
export function readXpPlan(actor) {
  const raw = actor?.getFlag?.(NS, XP_PLAN_FLAG) ?? actor?.flags?.[NS]?.[XP_PLAN_FLAG];
  return Array.isArray(raw) ? raw.map((item, idx) => _normalizePlanItem(item, idx)).filter(Boolean) : [];
}

/** Сохранить корзину плана в `actor.flags["warhammer-dbc"].xpPlan` (не мутируя `actor.system`). */
export async function saveXpPlan(actor, planItems = []) {
  if (!actor || !_canMutateActor(actor)) return false;
  const clean = (Array.isArray(planItems) ? planItems : [])
    .map((item, idx) => _normalizePlanItem(item, idx)).filter(Boolean)
    .map(({ id, kind, key, label, xpCost, targetStep }) => ({ id, kind, key, label, xpCost: Math.max(0, Number(xpCost) || 0), targetStep }));
  if (typeof actor.setFlag === "function") { await actor.setFlag(NS, XP_PLAN_FLAG, clean); return true; }
  if (typeof actor.update === "function") { await actor.update({ [`flags.${NS}.${XP_PLAN_FLAG}`]: clean }); return true; }
  return false;
}

/** Чистый оценщик корзины плана: сумма XP, остаток/дефицит и предпросмотр статов и навыков. */
export function evaluateBuildPlan(actor, planItems = []) {
  const safe = _safeActor(actor);
  const availableXP = resolveAvailableXp(safe);
  const apts = charAptitudeSet(safe.system.aptitudes);

  const charState = {};
  for (const k of BASE_CHAR_KEYS) {
    const c = safe.system.characteristics?.[k] || {};
    const imp = CHAR_IMP_ORDER.includes(c.improvement) ? c.improvement : "none";
    const before = _charTotalValue(safe, k);
    const superNat = Math.max(0, Math.trunc(Number(c.supernatural) || 0));
    charState[k] = {
      key: k, label: CHARACTERISTICS[k]?.label || k.toUpperCase(), abbr: CHARACTERISTICS[k]?.abbr || k.toUpperCase(),
      before, after: before, delta: 0, beforeImp: imp, afterImp: imp, curStep: CHAR_IMP_STEPS[imp] ?? 0,
      supernatural: superNat, beforeBonus: Math.floor(before / 10) + superNat, afterBonus: Math.floor(before / 10) + superNat
    };
  }

  const skillState = {};
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const sk = safe.system.skills?.[k] || {};
    const rank = sk.rank || "untrained";
    const before = _skillTotalValue(safe, k);
    skillState[k] = {
      key: k, label: def.label, charKey: sk.testChar || def.char, before, after: before, delta: 0,
      beforeRank: rank, afterRank: rank, curIdx: SKILL_RANK_STEPS[rank] ?? 0, touched: false
    };
  }

  const normalized = (Array.isArray(planItems) ? planItems : []).map((it, i) => _normalizePlanItem(it, i)).filter(Boolean);
  const items = [], talents = [], elites = [];
  let totalCost = 0, buyableCount = 0;

  for (const entry of normalized) {
    let xpCost = entry.xpCost, targetStep = entry.targetStep;
    if (entry.kind === "char" && charState[entry.key]) {
      const cs = charState[entry.key];
      const nextIdx = Math.max(cs.curStep, Math.min(5, targetStep && CHAR_IMP_STEPS[targetStep] ? CHAR_IMP_STEPS[targetStep] : Math.min(5, cs.curStep + 1)));
      if (xpCost === null) xpCost = _sumRange(cs.curStep, nextIdx, i => charCostXP(i, entry.key, apts, safe));
      const stepDiff = Math.max(0, nextIdx - cs.curStep);
      if (stepDiff > 0) {
        cs.curStep = nextIdx; cs.afterImp = CHAR_IMP_ORDER[nextIdx];
        cs.after += stepDiff * 5; cs.delta = cs.after - cs.before;
        cs.afterBonus = Math.floor(cs.after / 10) + cs.supernatural;
        for (const sk of Object.values(skillState)) if (sk.charKey === entry.key) { sk.after += stepDiff * 5; sk.delta = sk.after - sk.before; }
      }
      if (!targetStep) targetStep = cs.afterImp;
    } else if (entry.kind === "skill" && skillState[entry.key]) {
      const ss = skillState[entry.key];
      const nextIdx = Math.max(ss.curIdx, Math.min(4, targetStep && SKILL_RANK_STEPS[targetStep] ? SKILL_RANK_STEPS[targetStep] : Math.min(4, ss.curIdx + 1)));
      if (xpCost === null) {
        const { cat, itemApts } = skillCatFor(safe, SKILLS_DEF[entry.key], null, { skill: entry.key });
        xpCost = _sumRange(ss.curIdx, nextIdx, i => skillCostXP(i, itemApts, apts, cat));
      }
      if (nextIdx > ss.curIdx) {
        const newRank = SKILL_RANK_ORDER[nextIdx];
        ss.after += (SKILL_BONUS_BY_RANK[newRank] ?? 0) - (SKILL_BONUS_BY_RANK[ss.afterRank] ?? -20);
        ss.curIdx = nextIdx; ss.afterRank = newRank; ss.delta = ss.after - ss.before; ss.touched = true;
      }
      if (!targetStep) targetStep = ss.afterRank;
    } else if (entry.kind === "talent") {
      xpCost ??= 0;
      talents.push(entry.label);
    } else if (entry.kind === "elite") {
      if (xpCost === null) {
        const eObj = ELITE_ARCHETYPES.find(e => _normText(e.name) === _normText(entry.key) || _normText(e.name) === _normText(entry.label));
        xpCost = eObj ? calcEliteXpCost(eObj, safe) : 0;
      }
      elites.push(entry.label);
    } else {
      xpCost ??= 0;
    }

    totalCost += xpCost;
    const affordableNow = totalCost <= availableXP;
    const buyableDirectly = entry.kind === "char" || entry.kind === "skill";
    if (buyableDirectly && affordableNow) buyableCount++;
    items.push({ ...entry, xpCost, targetStep, cumulativeCost: totalCost, affordableNow, buyableDirectly });
  }

  const balance = availableXP - totalCost;
  return {
    items, count: items.length, totalCost, availableXP,
    remainingXP: Math.max(0, balance), deficit: Math.max(0, -balance), balance,
    affordable: totalCost <= availableXP, buyableCount,
    projectedStats: {
      chars: charState, skills: skillState,
      changedChars: BASE_CHAR_KEYS.map(k => charState[k]).filter(c => c.delta !== 0),
      changedSkills: Object.values(skillState).filter(s => s.delta !== 0 || s.touched),
      talents, elites
    }
  };
}

/** 1-клик покупка доступных характеристик и навыков из корзины плана (строгий owner guard). */
export async function purchaseAffordablePlanItems(actor, explicitPlan = null) {
  if (!actor || !_canMutateActor(actor)) {
    globalThis.ui?.notifications?.warn?.("Покупать продвижения может только ГМ или владелец персонажа.");
    return { purchased: [], remaining: readXpPlan(actor), spentXp: 0, blocked: true };
  }
  const safe = _safeActor(actor);
  const plan = Array.isArray(explicitPlan) ? explicitPlan.map((it, i) => _normalizePlanItem(it, i)).filter(Boolean) : readXpPlan(actor);
  if (!plan.length) return { purchased: [], remaining: [], spentXp: 0, blocked: false };

  let freeXp = resolveAvailableXp(safe);
  const apts = charAptitudeSet(safe.system.aptitudes);
  const charSteps = Object.fromEntries(BASE_CHAR_KEYS.map(k => [k, CHAR_IMP_STEPS[safe.system.characteristics?.[k]?.improvement || "none"] ?? 0]));
  const skillSteps = Object.fromEntries(Object.keys(SKILLS_DEF).map(k => [k, SKILL_RANK_STEPS[safe.system.skills?.[k]?.rank || "untrained"] ?? 0]));

  const patch = {}, purchased = [], remaining = [];
  let spentXp = 0, insanityGain = 0;

  for (const item of plan) {
    if (item.kind === "char" && BASE_CHAR_KEYS.includes(item.key)) {
      const cur = charSteps[item.key];
      const tgt = item.targetStep && CHAR_IMP_STEPS[item.targetStep] ? CHAR_IMP_STEPS[item.targetStep] : Math.min(5, cur + 1);
      if (tgt <= cur || cur >= 5) { remaining.push(item); continue; }
      const delta = _sumRange(cur, tgt, i => charCostXP(i, item.key, apts, safe));
      if (delta > freeXp) { remaining.push(item); continue; }

      const nextImp = CHAR_IMP_ORDER[tgt];
      const floor = CHAR_IMP_STEPS[safe.system.characteristics?.[item.key]?.grantedImp || "none"] ?? 0;
      patch[`system.characteristics.${item.key}.improvement`] = nextImp;
      patch[`system.characteristics.${item.key}.cost`] = _sumRange(Math.max(floor, 0), tgt, i => charCostXP(i, item.key, apts, safe));
      if (hasCrystalMind(safe) && charAffinityCat(item.key, apts, safe) === "enemy") {
        insanityGain += _sumRange(Math.max(cur, floor) + 1, tgt + 1, s => crystalMindInsanity("char", s));
      }
      charSteps[item.key] = tgt; freeXp -= delta; spentXp += delta;
      purchased.push({ ...item, xpCost: delta, targetStep: nextImp });
    } else if (item.kind === "skill" && SKILLS_DEF[item.key]) {
      const cur = skillSteps[item.key];
      const tgt = item.targetStep && SKILL_RANK_STEPS[item.targetStep] ? SKILL_RANK_STEPS[item.targetStep] : Math.min(4, cur + 1);
      const nextRank = SKILL_RANK_ORDER[tgt];
      if (tgt <= cur || cur >= 4 || isPsyniscienceRankBlocked(safe, item.key, nextRank)) { remaining.push(item); continue; }
      const { cat, itemApts } = skillCatFor(safe, SKILLS_DEF[item.key], null, { skill: item.key });
      const delta = _sumRange(cur, tgt, i => skillCostXP(i, itemApts, apts, cat));
      if (delta > freeXp) { remaining.push(item); continue; }

      const floor = SKILL_RANK_STEPS[safe.system.skills?.[item.key]?.grantedRank || "untrained"] ?? 0;
      patch[`system.skills.${item.key}.rank`] = nextRank;
      patch[`system.skills.${item.key}.cost`] = _sumRange(Math.max(floor, 0), tgt, i => skillCostXP(i, itemApts, apts, cat));
      if (hasCrystalMind(safe) && cat === "enemy") {
        insanityGain += _sumRange(Math.max(cur, floor) + 1, tgt + 1, s => crystalMindInsanity("skill", s));
      }
      skillSteps[item.key] = tgt; freeXp -= delta; spentXp += delta;
      purchased.push({ ...item, xpCost: delta, targetStep: nextRank });
    } else {
      remaining.push(item);
    }
  }

  if (purchased.length > 0 && typeof actor.update === "function") {
    if (insanityGain > 0) patch["system.insanity.value"] = (Number(safe.system.insanity?.value) || 0) + insanityGain;
    patch[`flags.${NS}.${XP_PLAN_FLAG}`] = remaining.map(({ id, kind, key, label, xpCost, targetStep }) => ({
      id, kind, key, label, xpCost: Math.max(0, Number(xpCost) || 0), targetStep
    }));
    await actor.update(patch);
    globalThis.ui?.notifications?.info?.(`Куплено продвижений: ${purchased.length} (−${spentXp} XP).`);
    if (insanityGain > 0 && typeof globalThis.ChatMessage?.create === "function") {
      await globalThis.ChatMessage.create(applyChatMode({
        speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name },
        content: `<div class="wh-path-card forbidden"><b>Кристальный Разум</b><div>+${insanityGain} Безумия за враждебные продвижения (${esc(actor.name)}).</div></div>`
      }, chatMode()));
    }
  } else if (remaining.some(i => i.kind === "talent" || i.kind === "elite")) {
    globalThis.ui?.notifications?.info?.("В корзине нет доступных характеристик/навыков. Таланты и Элиты добавляются через их каталоги.");
  } else {
    globalThis.ui?.notifications?.warn?.("Недостаточно свободного XP для покупки запланированных продвижений.");
  }
  return { purchased, remaining, spentXp, insanityGain, blocked: false };
}

/** Reliquary ApplicationV2 — Умный планировщик развития персонажа. */
export class XpAdvisorApp extends BaseXpAdvisorApp {
  static DEFAULT_OPTIONS = {
    id: "wh-xp-advisor",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-xp-advisor"],
    window: { title: "Советник развития (XP & Build Advisor)", icon: "fa-solid fa-compass-drafting", resizable: true },
    position: { width: 880, height: 700 }
  };
  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/xp-advisor.hbs", scrollable: [".xpa-scroll"] } };

  constructor(actor, options = {}) {
    super({ ...options, id: actor?.id ? `wh-xp-advisor-${actor.id}` : "wh-xp-advisor" });
    this.actor = actor || null;
    this._instKey = String(actor?.id || actor?.uuid || "default");
    this._tab = "deals"; this._talentFilter = "all"; this._talentQuery = ""; this._eliteQuery = "";
    this._busy = false; this._abort = null;
  }

  get title() { return this.actor?.name ? `Советник развития — ${this.actor.name}` : "Советник развития (XP)"; }

  async _prepareContext() {
    await ensureStyle("xp-advisor");
    const actor = this.actor;
    const analysis = analyzeCharacterAdvancements(actor, { talentLimit: 0 });
    const planItems = readXpPlan(actor);
    const plan = evaluateBuildPlan(actor, planItems);
    const planKeySet = new Set(planItems.map(p => `${p.kind}:${p.key}`));
    const q = _normText(this._talentQuery);
    const eq = _normText(this._eliteQuery);

    const talents = analysis.talents.filter(t => {
      if (this._talentFilter === "ready" && !t.met) return false;
      if (this._talentFilter === "almost" && !t.almostMet) return false;
      return !q || _normText(`${t.name} ${t.folder} ${t.requirement}`).includes(q);
    }).slice(0, 80).map(t => ({ ...t, inPlan: planKeySet.has(`talent:${t.key}`) }));

    const elites = analysis.elites.filter(e => !eq || _normText(`${e.name} ${e.race} ${e.god}`).includes(eq))
      .slice(0, 50).map(e => ({ ...e, inPlan: planKeySet.has(`elite:${e.key}`) }));

    return {
      actorName: actor?.name || "Персонаж", canEdit: _canMutateActor(actor),
      tab: this._tab, isDeals: this._tab === "deals", isTalents: this._tab === "talents",
      isElites: this._tab === "elites", isPlan: this._tab === "plan",
      availableXP: analysis.availableXP, totalXP: analysis.totalXP, spentXP: analysis.spentXP,
      planCount: plan.count, plan,
      dealChars: analysis.bestDeals.characteristics.map(c => ({ ...c, inPlan: planKeySet.has(`char:${c.key}`) })),
      dealSkills: analysis.bestDeals.skills.map(s => ({ ...s, inPlan: planKeySet.has(`skill:${s.key}`) })),
      dealTalents: analysis.bestDeals.talents.map(t => ({ ...t, inPlan: planKeySet.has(`talent:${t.key}`) })),
      talentFilter: this._talentFilter, isTfAll: this._talentFilter === "all",
      isTfReady: this._talentFilter === "ready", isTfAlmost: this._talentFilter === "almost",
      talentQuery: this._talentQuery, talentReadyCount: analysis.talents.filter(t => t.met).length,
      talentAlmostCount: analysis.talents.filter(t => t.almostMet).length, talentTotalCount: analysis.talents.length,
      talents, eliteQuery: this._eliteQuery, elites, ownedElites: analysis.ownedElites
    };
  }

  async _addToPlan(kind, key, label, xpCost, targetStep = "") {
    if (!this.actor || !_canMutateActor(this.actor)) {
      return globalThis.ui?.notifications?.warn?.("Редактировать план может только ГМ или владелец персонажа.");
    }
    const cur = readXpPlan(this.actor);
    if ((kind === "talent" || kind === "elite") && cur.some(i => i.kind === kind && i.key === key)) {
      return globalThis.ui?.notifications?.info?.(`«${label}» уже в корзине плана.`);
    }
    cur.push({ id: `${kind}:${key}:${Date.now().toString(36)}`, kind, key, label, xpCost: Math.max(0, Math.trunc(Number(xpCost) || 0)), targetStep });
    await saveXpPlan(this.actor, cur);
    this.render();
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const root = this.element?.querySelector?.(".xpa-root");
    if (!root) return;

    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("click", async (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || btn.disabled || this._busy) return;
      if (btn.dataset.xpaTab) { this._tab = btn.dataset.xpaTab; this.render(); return; }
      if (btn.dataset.xpaTf) { this._talentFilter = btn.dataset.xpaTf; this.render(); return; }
      this._busy = true;
      try {
        if (btn.dataset.xpaAddKind) {
          await this._addToPlan(btn.dataset.xpaAddKind, btn.dataset.xpaAddKey, btn.dataset.xpaAddLabel,
            Number(btn.dataset.xpaAddCost) || 0, btn.dataset.xpaAddStep || "");
        } else if (btn.dataset.xpaRemoveIdx !== undefined) {
          await saveXpPlan(this.actor, readXpPlan(this.actor).filter((_, i) => i !== Number(btn.dataset.xpaRemoveIdx)));
          this.render();
        } else if (btn.hasAttribute("data-xpa-clear")) {
          await saveXpPlan(this.actor, []);
          this.render();
        } else if (btn.hasAttribute("data-xpa-buy")) {
          await purchaseAffordablePlanItems(this.actor);
          this.render();
        }
      } catch (err) {
        console.error("warhammer-dbc | XpAdvisorApp:", err);
        globalThis.ui?.notifications?.error?.(`Советник развития: ${err?.message || "ошибка"}`);
      } finally { this._busy = false; }
    }, sig);

    root.querySelector("[data-xpa-tsearch]")?.addEventListener("input", (ev) => { this._talentQuery = String(ev.target.value || ""); this.render(); }, sig);
    root.querySelector("[data-xpa-esearch]")?.addEventListener("input", (ev) => { this._eliteQuery = String(ev.target.value || ""); this.render(); }, sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    if (_instances.get(this._instKey) === this) _instances.delete(this._instKey);
    this.actor = null;
    return super._onClose?.(options);
  }
}

const _instances = new Map();

/** Открыть (или вывести на передний план) Советник развития для указанного персонажа. */
export function openXpAdvisor(actor = null) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.find(t => t?.actor?.type === "character")?.actor
    || globalThis.game?.user?.character || null;
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выберите персонажа (или откройте его лист) для Советника развития.");
    return null;
  }
  void ensureStyle("xp-advisor");
  const key = String(target.id || target.uuid || "default");
  let app = _instances.get(key);
  if (!app) { app = new XpAdvisorApp(target); _instances.set(key, app); }
  else app.actor = target;
  app.render?.({ force: true });
  return app;
}
