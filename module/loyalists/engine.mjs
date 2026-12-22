import { loyalSpendHandled } from "../elite/loyal-passives.mjs";
// module/loyalists/engine.mjs
// ════════════════════════════════════════════════════════════════════════
//  Двигатели элитных архетипов Книги Трона (гл. III) + Сигиллит (гл. V):
//   • поддержка нескольких двигателей у одного персонажа (раздельное хранение
//     в flags.warhammer-dbc.lengMap с мягким фолбэком на старый флаг leng);
//   • раздельные слоты зарядов lengCharge (psy / atk / def не затирают друг друга);
//   • гибридная карточка на вкладке «Способности» (вкладки + «Показать все»),
//     доступ в HUD и Колесе действий;
//   • сброс всех двигателей в начале боя и прирост Рун Сигиллита в свой ход.
// ════════════════════════════════════════════════════════════════════════
import { LOYAL_ENGINES } from "./engines.mjs";
import { isAeldariBranch } from "../constants/aeldari-branches.mjs";
import {
  actorItemsArray,
  applyChatMode,
  chatMode,
  healCriticalThenWoundsPatch,
  replaceFlag,
  unsoakableWoundDamagePatch
} from "../helpers/utils.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { actorEliteList } from "../helpers/elites.mjs";
import { addSlowCharDamage, SLOW_CHAR_DAMAGE_FLAG } from "../helpers/char-damage-recovery.mjs";
import { engineActionBadge, resetEngineCombatTrackers } from "./engine-badges.mjs";
import { SYS } from "./shared.mjs";

export const SIGILLITE_ENGINE_ID = "sigillite";

const _unsoakableWoundDamage = (system, amount) => unsoakableWoundDamagePatch(system, amount).updates;

const RESET_LABEL = { combat: "Новый бой", earn: "Новый бой", scene: "Новая сцена", session: "Новая сессия" };
const RESET_HINT = {
  combat: "полный запас в начале каждого боя",
  earn: "копится с нуля в каждом бою",
  scene: "полный запас в начале сцены",
  session: "полный запас в начале сессии"
};

const _actorItems = actorItemsArray;

const _actorIntBonus = (actor) => Math.max(
  0,
  Number(actor?.system?.characteristics?.int?.bonus)
    || Math.floor((Number(actor?.system?.characteristics?.int?.total) || 0) / 10)
);

export function hasActorTalent(actor, rx) {
  if (!rx) return true;
  return _actorItems(actor).some(i => i?.type === "talent" && rx.test(String(i.name || "")));
}

/** Доп. двигатель для Последователя Ордена Сигиллитов («Жабья Книга Псайкеров», автор — Жаба). */
const SIGILLITE_ENGINE = {
  id: SIGILLITE_ENGINE_ID,
  eliteName: "Последователь Ордена Сигиллитов",
  key: "eng", trait: "Магия Сигиллитов", label: "Руны Сигиллитов", icon: "rune-stone",
  max: "sigillite", reset: "combat", start: "sigillite",
  compactSpends: true,
  gain: "В начале Хода: +бPR Рун и +1 за каждую ступень FL (Archeotech) вплоть до +5 (+30 и Mastery). Начало боя: бPR Рун (+I.b за каждый отдельный талант Rune Calculator, макс. 3×). Макс.: 20 (+I.b и +1 за ступень FL (Archeotech) за каждый ранг Rune Library, до 3×).",
  spends: [
    {
      id: "runeStrike",
      name: "Рунный Удар (+1 эPR · 4 Руны)",
      cost: 4,
      reqTalent: /Rune\s+Strike|Рунн[а-яё]*\s+Удар/i,
      text: "Талант «Рунный Удар» (Rune Strike): каждое нажатие тратит 4 Руны и добавляет +1 эPR на следующую манифестацию (можно нажимать повторно, пока хватает Рун). При провале манифестации I.b Рун возвращаются автоматически. ПКМ — отменить последний заряд (+4 Руны).",
      fx: { psyEpr: 1, stackPsyEpr: true, sigilliteRuneStrike: true }
    },
    {
      id: "improvisedRune",
      name: "Импровизированная Руна",
      cost: 0,
      reqTalent: /Improvised\s+Rune|Импровизированн[а-яё]*\s+Рун/i,
      text: "Талант «Импровизированная Руна» (Improvised Rune): создание руны неизученной психосилы. Персонаж получает 1 непоглощаемого R урона в руку (Раны) и 1 урона в S, A и W (восстанавливается по 1 за 8 часов; не лечится психосилами, очками Судьбы/Бесчестия или медитацией).",
      fx: { improvisedRuneCost: true }
    }
  ]
};

/** Ступени навыка Forbidden Lore (Archeotech): +0 → 1, +10 → 2, +20 → 3, +30 → 4, +30 и Mastery → 5 (макс. 5). */
const GROUP_RANK_STEPS = { knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 };
export function flArcheotechSteps(actor) {
  let steps = 0;
  const gFl = actor?.system?.groupSkills?.forbiddenLore;
  const legacyFl = actor?.system?.skills?.forbiddenLore;
  const specs = Array.isArray(gFl) ? gFl
    : (Array.isArray(legacyFl?.specs) ? legacyFl.specs : (Array.isArray(legacyFl?.specializations) ? legacyFl.specializations : []));
  const hasMasteryTalent = _actorItems(actor).some(i => {
    if (i?.type !== "talent") return false;
    const n = String(i.name || "");
    const combined = `${n} ${i.system?.specialization || ""}`;
    return /(?:^|[\s/])(?:Mastery|Мастерство)(?=$|[\s(/.,;:-])/i.test(n)
      && /archeotech|археотех/i.test(combined);
  });
  for (const sp of specs) {
    if (!/archeotech|археотех/i.test(sp?.specialty || sp?.name || sp?.spec || "")) continue;
    const rStr = typeof sp?.rank === "string" ? sp.rank.toLowerCase() : "";
    let s = 0;
    if (sp?.mastery || rStr === "master") s = 5;
    else if (rStr in GROUP_RANK_STEPS) s = GROUP_RANK_STEPS[rStr];
    else {
      const rankNum = Number(sp?.rank ?? sp?.level ?? 0) || 0;
      const adv = Number(sp?.adv ?? sp?.bonus ?? -1);
      if (rankNum >= 5 || adv >= 40) s = 5;
      else if (rankNum >= 4 || adv >= 30) s = 4;
      else if (rankNum >= 3 || adv >= 20) s = 3;
      else if (rankNum >= 2 || adv >= 10) s = 2;
      else if (rankNum >= 1 || adv >= 0) s = 1;
    }
    if (s >= 4 && hasMasteryTalent) s = 5;
    if (s > steps) steps = s;
  }
  return Math.min(5, steps);
}

/** Количество отдельных взятых талантов Rune Calculator / Вычислитель Рун (не более 3 по правилам таланта). */
export function sigilliteRuneCalculatorRanks(actor) {
  const count = _actorItems(actor).filter(i =>
    i?.type === "talent" && /Rune\s+Calculator|Вычислитель\s+Рун/i.test(String(i.name || ""))
  ).length;
  return Math.min(3, count);
}

/** Бонус Рун в начале боя от таланта Rune Calculator / Вычислитель Рун (не более 3×: +I.b за каждый взятый талант). */
export function sigilliteFirstTurnBonus(actor) {
  return sigilliteRuneCalculatorRanks(actor) * _actorIntBonus(actor);
}

/** Начальный запас Рун Последователя Ордена Сигиллитов в начале боя («Жабья Книга»): бPR + бонус Rune Calculator (до 3×). */
export function sigilliteStartRunes(actor) {
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  return Math.min(engineMax(actor, SIGILLITE_ENGINE), bpr + sigilliteFirstTurnBonus(actor));
}

/** Прирост Рун Сигиллита в начале его Хода («Жабья Книга»): бPR + ступени FL (Archeotech) (0..5). */
export function sigilliteTurnGain(actor) {
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  return bpr + flArcheotechSteps(actor);
}

const LEGACY_ELITE_ALIASES = {
  "Караул Смерти": "Ветеран Караула Смерти",
  "Благословленный": "Благословлённый"
};
const _storeKey = (id) => String(id || "").replace(/\./g, "_").trim();
const _domSlug = (id) => {
  const raw = String(id || "eng");
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${safe ? `${safe.slice(0, 16)}-` : ""}${(h >>> 0).toString(36)}`;
};

/** Все двигатели элитных архетипов персонажа (без дубликатов, в порядке элиток). */
export function enginesOf(actor) {
  if (!actor) return [];
  const out = [];
  const seen = new Set();
  for (const ea of actorEliteList(actor)) {
    const key = LEGACY_ELITE_ALIASES[ea] || ea;
    if (LOYAL_ENGINES[key]) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...LOYAL_ENGINES[key], id: key, eliteName: key });
    } else if (/сигиллит/i.test(ea)) {
      if (seen.has(SIGILLITE_ENGINE_ID)) continue;
      seen.add(SIGILLITE_ENGINE_ID);
      out.push({ ...SIGILLITE_ENGINE, id: SIGILLITE_ENGINE_ID, eliteName: ea });
    }
  }
  return out;
}

/** Получить конкретный двигатель по id/имени элитки (или первый двигатель персонажа). */
export function engineOf(actor, engineOrId = null) {
  if (engineOrId && typeof engineOrId === "object" && engineOrId.spends) return engineOrId;
  const list = enginesOf(actor);
  if (!list.length) return null;
  if (!engineOrId) return list[0];
  const raw = String(engineOrId).trim();
  const alias = LEGACY_ELITE_ALIASES[raw] || raw;
  return list.find(e => e.id === raw || e.id === alias || e.eliteName === raw || e.eliteName === alias) || null;
}

function _isPrimaryEngine(actor, e) {
  if (!e) return false;
  const first = enginesOf(actor)[0];
  return Boolean(first && first.id === e.id);
}

export function engineMax(actor, engineOrId = null) {
  const e = engineOf(actor, engineOrId);
  if (!e) return 0;
  if (e.noCounter) return 0;
  if (e.max === "faithPoints" || e.resourceBinding === "faithPoints") {
    const fpMax = Number(actor?.system?.faithPoints?.max) || 0;
    if (fpMax > 0) return fpMax;
    const blessedFallback = e.id === "Благословлённый" && !isAeldariBranch(actor?.system?.race) && actor?.system?.alignment !== "heretic";
    return (actor?.system?.hasTrueFaith || blessedFallback) ? 3 : 0;
  }
  if (typeof e.max === "number") return e.max;
  if (e.max === "pr") return Math.max(1, Number(actor.system?.psyker?.rating) || 1);
  if (e.max === "sigillite") {
    const ib = _actorIntBonus(actor);
    const libRanks = Math.min(3, _actorItems(actor).filter(i => i?.type === "talent" && /Rune\s+Library|Библиотека\s+Рун/i.test(String(i.name || ""))).length);
    const steps = flArcheotechSteps(actor);
    return 20 + libRanks * (ib + steps);
  }
  return Math.max(1, Number(actor.system?.characteristics?.[e.max]?.bonus) || 0);
}

export function engineValue(actor, engineOrId = null) {
  const e = engineOf(actor, engineOrId);
  if (!e || e.noCounter) return 0;
  if (e.resourceBinding === "faithPoints") {
    return Math.max(0, Number(actor?.system?.faithPoints?.value) || 0);
  }
  const map = actor?.getFlag?.(SYS, "lengMap");
  const sk = _storeKey(e.id);
  if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, sk) && map[sk]?.value !== undefined) {
    return Math.max(0, Number(map[sk].value) || 0);
  }
  if (_isPrimaryEngine(actor, e)) {
    return Math.max(0, Number(actor?.getFlag?.(SYS, "leng")) || 0);
  }
  return 0;
}

export async function setEngineValue(actor, v, engineOrId = null) {
  const e = engineOf(actor, engineOrId);
  if (!e || e.noCounter) return 0;
  const clamped = Math.max(0, Math.min(engineMax(actor, e), Math.round(Number(v) || 0)));
  if (e.resourceBinding === "faithPoints") {
    await actor.update({ "system.faithPoints.value": clamped });
    return clamped;
  }
  const rawMap = actor?.getFlag?.(SYS, "lengMap");
  const map = (rawMap && typeof rawMap === "object") ? { ...rawMap } : {};
  const sk = _storeKey(e.id);
  map[sk] = { ...(map[sk] || {}), value: clamped };
  const isPrimary = _isPrimaryEngine(actor, e);
  const DocCls = globalThis.foundry?.abstract?.Document;
  if (isPrimary && DocCls && actor instanceof DocCls && typeof actor.update === "function") {
    await actor.update({ [`flags.${SYS}.lengMap`]: map, [`flags.${SYS}.leng`]: clamped });
  } else {
    await actor.setFlag(SYS, "lengMap", map);
    if (isPrimary) await actor.setFlag(SYS, "leng", clamped);
  }
  return clamped;
}

export function engineMode(actor, engineOrId = null) {
  const e = engineOf(actor, engineOrId);
  if (!e) return 0;
  const map = actor?.getFlag?.(SYS, "lengMap");
  const sk = _storeKey(e.id);
  if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, sk) && map[sk]?.mode !== undefined) {
    return Math.max(0, Number(map[sk].mode) || 0);
  }
  if (_isPrimaryEngine(actor, e)) {
    return Math.max(0, Number(actor?.getFlag?.(SYS, "lengMode")) || 0);
  }
  return 0;
}

export async function setEngineMode(actor, idx, engineOrId = null) {
  const e = engineOf(actor, engineOrId);
  if (!e?.modes?.length) return;
  const clamped = Math.max(0, Math.min(e.modes.length - 1, Math.round(Number(idx) || 0)));
  const rawMap = actor?.getFlag?.(SYS, "lengMap");
  const map = (rawMap && typeof rawMap === "object") ? { ...rawMap } : {};
  const sk = _storeKey(e.id);
  map[sk] = { ...(map[sk] || {}), mode: clamped };
  const isPrimary = _isPrimaryEngine(actor, e);
  const DocCls = globalThis.foundry?.abstract?.Document;
  if (isPrimary && DocCls && actor instanceof DocCls && typeof actor.update === "function") {
    await actor.update({ [`flags.${SYS}.lengMap`]: map, [`flags.${SYS}.lengMode`]: clamped });
  } else {
    await actor.setFlag(SYS, "lengMap", map);
    if (isPrimary) await actor.setFlag(SYS, "lengMode", clamped);
  }
  const label = e.modes[clamped];
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(e.icon)} ${esc(e.trait)}</div>
      <div class="roll-outcome">Активный режим / стойка: <b>${esc(label)}</b>.</div></div>`
  }, chatMode()));
}

/** Определяет авто-эффект траты по явному декларативному fx или формулировке из книги. */
export function inferSpendFx(s) {
  if (loyalSpendHandled(s)) return {};
  if (s?.fx && typeof s.fx === "object") {
    const raw = s.fx;
    const fx = {};
    if (raw.resetZero) fx.resetZero = true;
    if (raw.clearFatigue) fx.clearFatigue = Number(raw.clearFatigue) || 0;
    if (raw.healDice) fx.healDice = String(raw.healDice);
    if (raw.psyEpr) fx.psyEpr = Number(raw.psyEpr) || 0;
    if (raw.stackPsyEpr) fx.stackPsyEpr = true;
    if (raw.sigilliteRuneStrike) fx.sigilliteRuneStrike = true;
    if (raw.improvisedRuneCost) fx.improvisedRuneCost = true;
    if (raw.psyPhen) fx.psyPhen = Number(raw.psyPhen) || 0;
    if (raw.psyTest) fx.psyTest = Number(raw.psyTest) || 0;
    const atkHit = Number(raw.atkHit ?? raw.atk) || 0;
    if (atkHit) fx.atkHit = atkHit;
    const atkDmg = Number(raw.atkDmg ?? raw.dmg) || 0;
    if (atkDmg) fx.atkDmg = atkDmg;
    const atkPen = Number(raw.atkPen ?? raw.pen) || 0;
    if (atkPen) fx.atkPen = atkPen;
    if (raw.atkDice) fx.atkDice = Number(raw.atkDice) || 0;
    if (raw.def) fx.def = Number(raw.def) || 0;
    return fx;
  }
  const t = String(s?.text || "");
  const fx = {};
  if (/снять\s+1\s+уров(?:ень|ня)\s+усталости|убирает\s+1\s+усталость/i.test(t)) fx.clearFatigue = 1;
  const healM = t.match(/(?:восстанов(?:ить|ляет)|исцел(?:ить|яет))[^.;]*?(1d(?:5|10))\s*(?:ран|hp)/i);
  if (healM) fx.healDice = healM[1];
  if (/\+1\s*э?PR/i.test(t)) fx.psyEpr = 1;
  if (/[-−]10\s+к\s+феномен/i.test(t)) fx.psyPhen = -10;
  if (/\+1d10\s+(?:к\s+)?урон/i.test(t)) fx.atkDice = 1;
  const dmgM = t.match(/\+(\d+)\s+(?:к\s+)?(?:урон|Dmg)/i);
  if (dmgM) fx.atkDmg = Number(dmgM[1]) || 0;
  const penM = t.match(/\+(\d+)\s*(?:к\s+)?(?:Pen|пробити)/i);
  if (penM) fx.atkPen = Number(penM[1]) || 0;
  const hitM = t.match(/\+(\d+)\s+к\s+(?:атак|попадан|WS|BS)/i);
  if (hitM) fx.atkHit = Number(hitM[1]) || 0;
  return fx;
}

const _hasPsyFx = (ch) => !!(ch && (ch.psyEpr || ch.psyPhen || ch.psyTest || ch.noWarpShockBelow75));
const _hasAtkFx = (ch) => !!(ch && (ch.atkDice || ch.atkDmg || ch.atkPen || ch.atkHit));
const _hasDefFx = (ch) => !!(ch && ch.def);
const _hasMentalDefFx = (ch) => !!(ch && ch.mentalDef);
const _hasAnyChargeFx = (ch) => _hasPsyFx(ch) || _hasAtkFx(ch) || _hasDefFx(ch) || _hasMentalDefFx(ch);

function _engineChargeSummary(charge, e) {
  if (!charge || !e) return { badge: "", hasCharge: false };
  const isSig = e.start === "sigillite";
  if (isSig) {
    const epr = charge.sigilliteRuneStrike ? (Number(charge.psyEpr) || 0) : 0;
    return epr > 0 ? { badge: `+${epr} эPR`, hasCharge: true } : { badge: "", hasCharge: false };
  }
  const parts = [];
  if (_hasPsyFx(charge) && (!charge.psyEngineId || charge.psyEngineId === e.id) && !charge.sigilliteRuneStrike) {
    if (charge.psyEpr) parts.push(`+${charge.psyEpr} эPR`);
    else if (charge.psyTest) parts.push(`+${charge.psyTest}`);
    else if (charge.psyPhen) parts.push(`${charge.psyPhen} Фен`);
  }
  if (_hasAtkFx(charge) && (!charge.atkEngineId || charge.atkEngineId === e.id)) {
    if (charge.atkHit) parts.push(`+${charge.atkHit}`);
    else if (charge.atkDice) parts.push(`+${charge.atkDice}d10`);
    else if (charge.atkDmg) parts.push(`+${charge.atkDmg}`);
    else if (charge.atkPen) parts.push(`Pen+${charge.atkPen}`);
  }
  if (_hasDefFx(charge) && (!charge.defEngineId || charge.defEngineId === e.id)) {
    parts.push(`+${charge.def} защ`);
  }
  if (_hasMentalDefFx(charge) && (!charge.mentalDefEngineId || charge.mentalDefEngineId === e.id)) {
    parts.push(`+${charge.mentalDef} ментал`);
  }
  return parts.length ? { badge: parts.join(" · "), hasCharge: true } : { badge: "", hasCharge: false };
}

/** Контекст карточки одного двигателя (null — у персонажа нет такого двигателя). */
export function engineContext(actor, engineOrId = null) {
  const e = engineOf(actor, engineOrId); if (!e) return null;
  const max = engineMax(actor, e), v = Math.min(engineValue(actor, e), max);
  const charge = actor.getFlag?.(SYS, "lengCharge") || null;
  const curMode = engineMode(actor, e);
  const modes = Array.isArray(e.modes) && e.modes.length
    ? e.modes.map((label, i) => ({ i, label, on: i === curMode }))
    : [];
  const isSig = e.start === "sigillite";
  const noCounter = Boolean(e.noCounter);
  const isAstraEmblem = e.emblemKind === "astra";
  const isEcclesiarchyEmblem = e.emblemKind === "ecclesiarchy";
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  const flSteps = isSig ? flArcheotechSteps(actor) : 0;
  const gainAmount = isSig ? sigilliteTurnGain(actor) : 0;
  const calcRanks = isSig ? sigilliteRuneCalculatorRanks(actor) : 0;
  const calcBonus = isSig ? sigilliteFirstTurnBonus(actor) : 0;
  const startRunes = isSig ? sigilliteStartRunes(actor) : 0;
  const ratio = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
  const pct = Math.round(ratio * 100);
  const fillH = Number((ratio * 120).toFixed(2));
  const fillY = Number((126 - fillH).toFixed(2));
  const showMeniscus = pct > 0 && pct < 100;
  const sealState = ratio >= 1 ? "is-full" : (ratio >= 0.5 ? "is-mid" : (ratio > 0 ? "is-low" : "is-empty"));
  const activeStrikeEpr = isSig && charge?.sigilliteRuneStrike ? (Number(charge.psyEpr) || 0) : 0;
  const actorUid = String(actor?.id || actor?._id || "sig").replace(/[^a-zA-Z0-9_-]/g, "") || "sig";
  const uid = isSig ? actorUid : `${actorUid}-${_domSlug(e.id)}`;
  const gainTooltip = isSig
    ? `Начало хода: +${gainAmount} Рун (бPR ${bpr} + ${flSteps} за Forbidden Lore (Archeotech), макс. +5 за +30 и Mastery)`
    : e.gain;
  const resetHint = isSig
    ? (calcRanks > 0
      ? `Начало боя: ${startRunes} Рун (бPR ${bpr} + ${calcBonus} от Rune Calculator ×${calcRanks}, не более 3×)`
      : `Начало боя: бPR (${startRunes}) Рун`)
    : (RESET_HINT[e.reset] || "");
  const sealTooltip = isSig
    ? `Печать Сигиллита: ${v} / ${max} Рун (${pct}%). ЛКМ: +1 Руна · ПКМ: −1 Руна. ${gainTooltip}. ${resetHint}.${activeStrikeEpr > 0 ? ` Активен Рунный Удар: +${activeStrikeEpr} эPR.` : ""}`
    : (isEcclesiarchyEmblem
      ? `Символ Экклезиархии: ${v} / ${max} Очков Веры (${pct}%). ЛКМ: +1 · ПКМ: −1. ${resetHint}.${max === 0 ? " Требуется черта Истинная Вера (True Faith)." : ""}`
      : (isAstraEmblem ? `Адептус Астра Телепатика · ${e.eliteName || e.id}` : ""));
  const chargeMeta = _engineChargeSummary(charge, e);

  const spends = [];
  for (let i = 0; i < e.spends.length; i++) {
    const s = e.spends[i];
    if (s.reqTalent && !hasActorTalent(actor, s.reqTalent)) continue;
    const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
    const isStrike = Boolean(s.fx?.sigilliteRuneStrike);
    const strikeBadgeEpr = isStrike && charge?.sigilliteRuneStrike ? (Number(charge.psyEpr) || 0) : 0;
    const actionBadge = s.action ? engineActionBadge(actor, s) : "";
    const tip = strikeBadgeEpr > 0
      ? `${s.text} Сейчас накоплено: +${strikeBadgeEpr} эPR (потрачено ${charge.runeStrikeSpent || strikeBadgeEpr * 4} Рун).`
      : s.text;
    spends.push({
      ...s,
      i,
      cost,
      dis: cost > 0 && v < cost,
      tooltip: tip,
      badge: strikeBadgeEpr > 0 ? `+${strikeBadgeEpr} эPR` : actionBadge
    });
  }

  return {
    ...e,
    id: e.id,
    eliteName: e.eliteName || e.id,
    max, value: v,
    noCounter,
    isAstraEmblem,
    isEcclesiarchyEmblem,
    iconHtml: gi(e.icon, { cls: "gi-lg" }),
    tabIconHtml: gi(e.icon, { cls: "gi-sm" }),
    isSigillite: isSig,
    uid,
    pct,
    fillY,
    fillH,
    showMeniscus,
    sealState,
    activeStrikeEpr,
    sealTooltip,
    chargeBadge: chargeMeta.badge,
    hasActiveCharge: chargeMeta.hasCharge,
    pips: (isSig || noCounter || isEcclesiarchyEmblem) ? [] : Array.from({ length: max }, (_, i) => ({ n: i + 1, on: i < v })),
    modes,
    compactSpends: Boolean(e.compactSpends),
    gainAmount,
    gainTooltip,
    resetLabel: RESET_LABEL[e.reset] || "Сброс",
    resetHint,
    charge,
    spends
  };
}

/** Список контекстов всех двигателей персонажа. */
export function enginesContext(actor) {
  return enginesOf(actor).map(e => engineContext(actor, e)).filter(Boolean);
}

// Клиентское состояние вкладок/разворота панели двигателей (не мутирует БД актёра).
const _panelUiState = new Map();
const _uiStorageKey = (actorId) => `wh-dbc.lengDeck.${actorId}`;

function _readPanelUi(actorId) {
  if (!actorId) return { activeId: "", showAll: false };
  if (_panelUiState.has(actorId)) return _panelUiState.get(actorId);
  let parsed = null;
  try {
    const raw = globalThis.localStorage?.getItem?.(_uiStorageKey(actorId));
    if (raw) parsed = JSON.parse(raw);
  } catch { /* ignore storage restrictions */ }
  const st = {
    activeId: typeof parsed?.activeId === "string" ? parsed.activeId : "",
    showAll: Boolean(parsed?.showAll)
  };
  _panelUiState.set(actorId, st);
  return st;
}

export function setLoyalEnginesUiState(actorId, patch = {}) {
  if (!actorId) return;
  const cur = _readPanelUi(actorId);
  const next = {
    activeId: patch.activeId !== undefined ? String(patch.activeId || "") : cur.activeId,
    showAll: patch.showAll !== undefined ? Boolean(patch.showAll) : cur.showAll
  };
  _panelUiState.set(actorId, next);
  try {
    globalThis.localStorage?.setItem?.(_uiStorageKey(actorId), JSON.stringify(next));
  } catch { /* ignore storage restrictions */ }
  return next;
}

/**
 * Контекст гибридной панели двигателей (Вариант 3):
 *  • 1 двигатель — рендерится напрямую без панели вкладок;
 *  • 2+ двигателя — компактные табы-пилюли со счётчиками + переключатель «⊞ Все» / «⊟ Вкладки».
 */
export function loyalEnginesPanelContext(actor) {
  const list = enginesContext(actor);
  if (!list.length) return null;
  const actorId = String(actor?.id || actor?._id || "");
  const ui = _readPanelUi(actorId);
  const activeId = list.some(e => e.id === ui.activeId) ? ui.activeId : list[0].id;
  const multi = list.length > 1;
  const showAll = multi && Boolean(ui.showAll);
  const engines = list.map(e => ({
    ...e,
    isTabActive: e.id === activeId,
    isVisible: !multi || showAll || e.id === activeId
  }));
  return {
    count: engines.length,
    multi,
    showAll,
    activeId,
    engines
  };
}

/** Прочитать (и снять) накопленный боевой / пси / защитный / ментальный заряд от траты двигателя. */
export async function takeLoyalEngineCharge(actor, kind = "psy") {
  const ch = actor?.getFlag?.(SYS, "lengCharge");
  if (!ch) return null;
  let matched = false;
  const rest = { ...ch };
  if (kind === "psy" && _hasPsyFx(ch)) {
    matched = true;
    delete rest.psyEpr; delete rest.psyPhen; delete rest.psyTest;
    delete rest.sigilliteRuneStrike; delete rest.stackPsyEpr;
    delete rest.runeStrikeStacks; delete rest.runeStrikeSpent;
    delete rest.noWarpShockBelow75;
    delete rest.psyName; delete rest.psyEngineId;
  } else if (kind === "atk" && _hasAtkFx(ch)) {
    matched = true;
    delete rest.atkDice; delete rest.atkDmg; delete rest.atkPen; delete rest.atkChar; delete rest.atkHit;
    delete rest.atkName; delete rest.atkEngineId;
  } else if (kind === "def" && _hasDefFx(ch)) {
    matched = true;
    delete rest.def;
    delete rest.defName; delete rest.defEngineId;
  } else if (kind === "mentalDef" && _hasMentalDefFx(ch)) {
    matched = true;
    delete rest.mentalDef; delete rest.mentalDefReroll;
    delete rest.mentalDefName; delete rest.mentalDefEngineId;
  }
  if (!matched) return null;
  if (_hasAnyChargeFx(rest)) {
    rest.name = rest.psyName || rest.atkName || rest.defName || rest.mentalDefName || rest.name;
    await replaceFlag(actor, SYS, "lengCharge", rest);
  } else {
    await actor.unsetFlag(SYS, "lengCharge");
  }
  return ch;
}

/** Автовозврат I.b Рун Сигиллиту при провале манифестации с активным Рунным Ударом (Rune Strike). */
export async function refundSigilliteRuneStrike(actor, takenCharge) {
  if (!actor || !takenCharge?.sigilliteRuneStrike) return null;
  const sig = engineOf(actor, SIGILLITE_ENGINE_ID);
  if (!sig) return null;
  const ib = _actorIntBonus(actor);
  const before = engineValue(actor, sig);
  const max = engineMax(actor, sig);
  const after = Math.min(max, before + ib);
  const refunded = Math.max(0, after - before);
  if (after !== before) await setEngineValue(actor, after, sig);
  return { refunded, ib, before, after, max };
}

/** Отмена последнего стака Рунного Удара (ПКМ по кнопке до манифестации): возвращает 4 Руны и −1 эPR. */
export async function undoSigilliteRuneStrikeStack(actor) {
  if (!actor) return false;
  const sig = engineOf(actor, SIGILLITE_ENGINE_ID);
  if (!sig) return false;
  const ch = actor.getFlag?.(SYS, "lengCharge");
  if (!ch?.sigilliteRuneStrike || !(Number(ch.psyEpr) > 0)) return false;
  const nextEpr = Math.max(0, (Number(ch.psyEpr) || 0) - 1);
  const nextStacks = Math.max(0, (Number(ch.runeStrikeStacks) || 1) - 1);
  const nextSpent = Math.max(0, (Number(ch.runeStrikeSpent) || 4) - 4);
  await setEngineValue(actor, engineValue(actor, sig) + 4, sig);
  if (nextEpr > 0) {
    const label = `Рунный Удар (+${nextEpr} эPR)`;
    await actor.setFlag(SYS, "lengCharge", {
      ...ch,
      psyEpr: nextEpr,
      runeStrikeStacks: nextStacks,
      runeStrikeSpent: nextSpent,
      psyName: label,
      psyEngineId: SIGILLITE_ENGINE_ID,
      name: label
    });
  } else {
    await takeLoyalEngineCharge(actor, "psy");
  }
  return true;
}

/** Прочитать заряд без снятия (для превью и диалога атаки/психосилы). */
export function peekLoyalEngineCharge(actor) {
  return actor?.getFlag?.(SYS, "lengCharge") || null;
}

const _spendBusy = new WeakSet();

export async function spendEngine(actor, i, engineOrId = null, actionOpts = {}) {
  const e = engineOf(actor, engineOrId); const s = e?.spends?.[i]; if (!s) return;
  if (s.reqTalent && !hasActorTalent(actor, s.reqTalent)) {
    return ui.notifications?.warn?.(`Для «${s.name}» требуется соответствующий талант в листе персонажа.`);
  }
  if (_spendBusy.has(actor)) return;
  _spendBusy.add(actor);
  try {
    const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
    const v = engineValue(actor, e);
    if (cost > 0 && v < cost) return ui.notifications?.warn?.(`${e.label}: нужно ${cost}, есть ${v}.`);
    if (s.action) {
      const { executeCustomEngineSpend } = await import("./engine-actions.mjs");
      return await executeCustomEngineSpend(actor, e, s, actionOpts, {
        getValue: () => engineValue(actor, e),
        getMax: () => engineMax(actor, e),
        setValue: (nv) => setEngineValue(actor, nv, e)
      });
    }
    if (cost > 0) await setEngineValue(actor, v - cost, e);
    const fx = inferSpendFx(s);
    const extra = [], rolls = [];

    if (fx.resetZero) {
      await setEngineValue(actor, 0, e);
      extra.push(`Боевой запас сброшен: <b>${v} → 0</b>.`);
    }
    if (fx.improvisedRuneCost) {
      const upd = _unsoakableWoundDamage(actor.system || {}, 1);
      const cd = actor.system?.charDamage || {};
      upd["system.charDamage.s"] = (Number(cd.s) || 0) + 1;
      upd["system.charDamage.ag"] = (Number(cd.ag) || 0) + 1;
      upd["system.charDamage.wp"] = (Number(cd.wp) || 0) + 1;
      await actor.update(upd);
      let slowPools = actor.getFlag?.(SYS, SLOW_CHAR_DAMAGE_FLAG);
      for (const ck of ["s", "ag", "wp"]) {
        slowPools = addSlowCharDamage(slowPools, ck, 1, {
          intervalHours: 8,
          source: "Импровизированная Руна"
        });
      }
      if (actor.setFlag) await actor.setFlag(SYS, SLOW_CHAR_DAMAGE_FLAG, slowPools);
      extra.push(`Цена Импровизированной Руны: получено <b>1</b> непоглощаемого R урона в руку (Раны) и <b>1</b> урона в <b>S, A и W</b> (восст. 1/8 ч).`);
    }
    if (fx.clearFatigue) {
      const f = Number(actor.system.fatigue?.value) || 0;
      if (f > 0) {
        const nextF = Math.max(0, f - fx.clearFatigue);
        await actor.update({
          "system.fatigue.value": nextF,
          "system.conditions.fatigued": nextF > 0,
          "system.conditions.fatiguedLevel": nextF
        });
        extra.push(`Усталость: <b>${f} → ${nextF}</b>.`);
      }
    }
    if (fx.healDice) {
      const r = await new Roll(fx.healDice).evaluate(); rolls.push(r);
      const amount = Math.max(0, Number(r.total) || 0);
      const h = healCriticalThenWoundsPatch(actor.system || {}, amount);
      if (Object.keys(h.updates).length) await actor.update(h.updates);
      const details = [];
      if (h.critHealed > 0) details.push(`Крит ${h.prevCrit} → ${h.nextCrit}`);
      if (h.nextWounds !== h.prevWounds || h.critHealed === 0) details.push(`Раны ${h.prevWounds} → ${h.nextWounds}`);
      extra.push(`Лечение (${fx.healDice}): <b>+${amount}</b> (${details.join(", ")}).`);
    }
    if (_hasAnyChargeFx(fx)) {
      const prevCharge = actor.getFlag(SYS, "lengCharge") || null;
      const merged = prevCharge ? { ...prevCharge } : {};
      const newPsy = _hasPsyFx(fx);
      const newAtk = _hasAtkFx(fx);
      const newDef = _hasDefFx(fx);

      if (fx.stackPsyEpr && prevCharge?.sigilliteRuneStrike) {
        const nextEpr = (Number(prevCharge.psyEpr) || 0) + (Number(fx.psyEpr) || 0);
        const nextStacks = (Number(prevCharge.runeStrikeStacks) || 1) + 1;
        const nextSpent = (Number(prevCharge.runeStrikeSpent) || cost) + cost;
        const strikeLabel = `Рунный Удар (+${nextEpr} эPR)`;
        Object.assign(merged, {
          psyEpr: nextEpr,
          stackPsyEpr: true,
          sigilliteRuneStrike: true,
          runeStrikeStacks: nextStacks,
          runeStrikeSpent: nextSpent,
          psyName: strikeLabel,
          psyEngineId: e.id,
          name: strikeLabel
        });
        await replaceFlag(actor, SYS, "lengCharge", merged);
        extra.push(`Рунный Удар усилен (×${nextStacks}, потрачено ${nextSpent} Рун): итого <b>+${nextEpr} эPR</b> на следующую манифестацию.`);
      } else {
        const replaced = [];
        if (newPsy) {
          if (_hasPsyFx(prevCharge)) replaced.push(prevCharge.psyName || prevCharge.name);
          delete merged.psyEpr; delete merged.psyPhen; delete merged.psyTest;
          delete merged.sigilliteRuneStrike; delete merged.stackPsyEpr;
          delete merged.runeStrikeStacks; delete merged.runeStrikeSpent;
          delete merged.noWarpShockBelow75;
          const psyLabel = fx.sigilliteRuneStrike ? `Рунный Удар (+${fx.psyEpr} эPR)` : s.name;
          if (fx.psyEpr) merged.psyEpr = fx.psyEpr;
          if (fx.psyPhen) merged.psyPhen = fx.psyPhen;
          if (fx.psyTest) merged.psyTest = fx.psyTest;
          if (fx.stackPsyEpr) merged.stackPsyEpr = true;
          if (fx.sigilliteRuneStrike) {
            merged.sigilliteRuneStrike = true;
            merged.runeStrikeStacks = 1;
            merged.runeStrikeSpent = cost;
          }
          merged.psyName = psyLabel;
          merged.psyEngineId = e.id;
          merged.name = psyLabel;
        }
        if (newAtk) {
          if (_hasAtkFx(prevCharge)) replaced.push(prevCharge.atkName || prevCharge.name);
          delete merged.atkChar; delete merged.atkHit; delete merged.atkDmg; delete merged.atkPen; delete merged.atkDice;
          if (fx.atkHit) merged.atkHit = fx.atkHit;
          if (fx.atkDmg) merged.atkDmg = fx.atkDmg;
          if (fx.atkPen) merged.atkPen = fx.atkPen;
          if (fx.atkDice) merged.atkDice = fx.atkDice;
          merged.atkName = s.name;
          merged.atkEngineId = e.id;
          if (!newPsy) merged.name = s.name;
        }
        if (newDef) {
          if (_hasDefFx(prevCharge)) replaced.push(prevCharge.defName || prevCharge.name);
          merged.def = fx.def;
          merged.defName = s.name;
          merged.defEngineId = e.id;
          if (!newPsy && !newAtk) merged.name = s.name;
        }
        for (const rName of [...new Set(replaced.filter(Boolean))]) {
          extra.push(`Предыдущий неиспользованный заряд («${esc(rName)}») заменён.`);
        }
        await replaceFlag(actor, SYS, "lengCharge", merged);
        const parts = [];
        if (fx.psyEpr) parts.push(`+${fx.psyEpr} эPR`);
        if (fx.psyPhen) parts.push(`${fx.psyPhen} Феномены`);
        if (fx.psyTest) parts.push(`+${fx.psyTest} психотест`);
        if (fx.atkHit) parts.push(`+${fx.atkHit} попадание`);
        if (fx.atkDmg) parts.push(`+${fx.atkDmg} урон`);
        if (fx.atkDice) parts.push(`+${fx.atkDice}d10 урон`);
        if (fx.atkPen) parts.push(`+${fx.atkPen} Pen`);
        if (fx.def) parts.push(`+${fx.def} защита`);
        extra.push(`Заряд готов на следующий бросок: <b>${parts.join(", ")}</b>.`);
      }
    }

    const footer = cost > 0
      ? `${esc(e.trait)}: −${cost} ${esc(e.label)} (осталось ${v - cost} / ${engineMax(actor, e)}).`
      : `${esc(e.trait)} · Особая механика архетипа.`;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }), rolls,
      sound: rolls.length ? CONFIG.sounds.dice : undefined,
      content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(e.icon)} ${esc(s.name)}</div>
        <div class="roll-threshold">${esc(s.text)}</div>
        ${extra.map(l => `<div class="roll-outcome">${l}</div>`).join("")}
        <div class="roll-threshold" style="opacity:.75">${footer}</div></div>`
    }, chatMode()));
  } finally {
    _spendBusy.delete(actor);
  }
}

export function wireEngine(html, actor) {
  if (!actor?.isOwner) return;
  const root = html?.[0] ?? html; if (!root?.querySelector) return;
  const pickLoyalDeck = (sel, excl) => {
    const exact = root.querySelector(`${sel}:not(.${excl})`);
    if (exact) return exact;
    const fb = root.querySelector(sel);
    return fb && !fb.classList?.contains?.(excl) ? fb : null;
  };
  const deck = pickLoyalDeck(".leng-deck", "ceng-deck") || pickLoyalDeck(".leng-card", "ceng-card");
  if (!deck) return;
  if (deck.dataset?.whLengWired === "1") return;
  if (deck.dataset) deck.dataset.whLengWired = "1";

  const actorId = String(actor.id || actor._id || "");
  const engIdOf = (el) => el?.closest?.("[data-leng-id]")?.dataset?.lengId || null;
  const formEl = deck.closest?.("form") || root.closest?.("form") || null;

  // Синхронизируем дублирующие инпуты формы (например, header.hbs input[name="system.faithPoints.value"]),
  // чтобы submitOnChange родительской <form> никогда не перезаписывал Очки Веры устаревшим значением.
  const syncBoundInputs = (engOrId, val) => {
    const e = engineOf(actor, engOrId);
    if (!e || !Number.isFinite(val)) return;
    const strVal = String(val);
    deck.querySelectorAll(".leng-card[data-leng-id]").forEach(card => {
      if (card.dataset.lengId !== e.id) return;
      const cardInp = card.querySelector("[data-leng-input]");
      if (cardInp && cardInp.value !== strVal) cardInp.value = strVal;
    });
    if (e.resourceBinding === "faithPoints" && formEl) {
      formEl.querySelectorAll('input[name="system.faithPoints.value"]').forEach(el => {
        if (el.value !== strVal) el.value = strVal;
      });
    }
  };

  const commitEngineValue = async (engOrId, targetVal) => {
    const e = engineOf(actor, engOrId);
    if (!e || e.noCounter) return 0;
    const clamped = Math.max(0, Math.min(engineMax(actor, e), Math.round(Number(targetVal) || 0)));
    syncBoundInputs(e, clamped);
    const saved = await setEngineValue(actor, clamped, e);
    syncBoundInputs(e, saved);
    return saved;
  };

  // Гибридный переключатель вкладок + кнопка «⊞ Все / ⊟ Вкладки» (без ре-рендера листа)
  const applyDeckView = (activeId, showAll) => {
    deck.classList.toggle("is-all", Boolean(showAll));
    deck.querySelectorAll("[data-leng-tab]").forEach(btn => {
      btn.classList.toggle("is-active", btn.dataset.lengTab === activeId);
    });
    deck.querySelectorAll(".leng-card[data-leng-id]").forEach(card => {
      card.hidden = !showAll && card.dataset.lengId !== activeId;
    });
    const toggleBtn = deck.querySelector("[data-leng-view-all]");
    if (toggleBtn) {
      toggleBtn.classList.toggle("is-on", Boolean(showAll));
      const count = toggleBtn.dataset.lengCount || "";
      const ic = toggleBtn.querySelector("i");
      const lbl = toggleBtn.querySelector("span");
      if (ic) ic.className = showAll ? "fa-solid fa-layer-group" : "fa-solid fa-table-cells-large";
      if (lbl) lbl.textContent = showAll ? "Вкладки" : `Все (${count})`;
      toggleBtn.dataset.tooltip = showAll
        ? "Свернуть двигатели обратно в компактные вкладки"
        : "Развернуть все двигатели одновременно стопкой";
    }
  };

  deck.querySelectorAll("[data-leng-tab]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const nextId = btn.dataset.lengTab || "";
      const st = setLoyalEnginesUiState(actorId, { activeId: nextId, showAll: false });
      applyDeckView(st?.activeId || nextId, false);
    });
  });

  deck.querySelector("[data-leng-view-all]")?.addEventListener("click", ev => {
    ev.preventDefault();
    const cur = _readPanelUi(actorId);
    const nextAll = !cur.showAll;
    const activeId = cur.activeId || deck.querySelector("[data-leng-tab].is-active")?.dataset?.lengTab || "";
    setLoyalEnginesUiState(actorId, { activeId, showAll: nextAll });
    applyDeckView(activeId, nextAll);
  });

  const on = (sel, fn) => deck.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.dataset.busy === "1") return;
    el.dataset.busy = "1";
    try { await fn(el.dataset, engIdOf(el)); } finally { delete el.dataset.busy; }
  }));

  on("[data-leng-pip]", (d, id) => {
    const n = Number(d.lengPip);
    return commitEngineValue(id, engineValue(actor, id) === n ? n - 1 : n);
  });
  on("[data-leng-mode]", (d, id) => setEngineMode(actor, Number(d.lengMode), id));
  on('[data-leng="step-up"]', (_d, id) => commitEngineValue(id, engineValue(actor, id) + 1));
  on('[data-leng="step-down"]', (_d, id) => commitEngineValue(id, engineValue(actor, id) - 1));
  on('[data-leng="gain"]', (_d, id) => {
    const e = engineOf(actor, id);
    const delta = e?.start === "sigillite" ? sigilliteTurnGain(actor) : 1;
    return commitEngineValue(e, engineValue(actor, e) + delta);
  });
  on('[data-leng="reset"]', async (_d, id) => {
    const e = engineOf(actor, id);
    const val = e?.start === "sigillite" ? sigilliteStartRunes(actor) : (e?.reset === "earn" ? 0 : engineMax(actor, e));
    if (e?.start === "sigillite" && peekLoyalEngineCharge(actor)?.sigilliteRuneStrike) {
      await takeLoyalEngineCharge(actor, "psy");
    }
    return commitEngineValue(e, val);
  });

  deck.querySelectorAll(".sig-seal-btn, .eccl-seal-btn").forEach(el => {
    el.addEventListener("contextmenu", async ev => {
      ev.preventDefault();
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      const id = engIdOf(el);
      try { await commitEngineValue(id, engineValue(actor, id) - 1); } finally { delete el.dataset.busy; }
    });
  });

  deck.querySelectorAll("[data-leng-input]").forEach(inp => {
    const applyInp = async (ev) => {
      ev.stopPropagation();
      const n = Number(inp.value);
      const id = engIdOf(inp);
      if (Number.isFinite(n)) await commitEngineValue(id, n);
    };
    inp.addEventListener("change", applyInp);
    inp.addEventListener("keydown", async ev => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      await applyInp(ev);
    });
  });

  on("[data-leng-spend]", async (d, id) => {
    const res = await spendEngine(actor, Number(d.lengSpend), id);
    syncBoundInputs(id, engineValue(actor, id));
    return res;
  });

  deck.querySelectorAll("[data-leng-spend]").forEach(el => {
    el.addEventListener("contextmenu", async ev => {
      const e = engineOf(actor, engIdOf(el));
      const s = e?.spends?.[Number(el.dataset.lengSpend)];
      if (!s?.fx?.sigilliteRuneStrike) return;
      ev.preventDefault();
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try { await undoSigilliteRuneStrikeStack(actor); } finally { delete el.dataset.busy; }
    });
  });
}

let _registered = false;

/** Начало боя: сбрасываются ВСЕ двигатели персонажа (Сигиллит → бPR + Rune Calculator до 3×); ход Сигиллита → +бPR + FL(Archeotech). */
export function registerLoyalEngines() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;
  Hooks.on("updateCombat", async (combat, diff) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const prevRound = combat.previous?.round ?? 0;
    const prevTurn  = combat.previous?.turn ?? -1;
    const curRound  = combat.round ?? 0;
    const curTurn   = combat.turn ?? -1;
    const movedForward = (curRound > prevRound) || (curRound === prevRound && curTurn > prevTurn);
    if (diff.round === 1 && prevRound < 1) {
      for (const c of combat.combatants) {
        const a = c.actor;
        await resetEngineCombatTrackers(a);
        for (const e of enginesOf(a)) {
          if (e.noCounter) continue;
          if (!["combat", "earn"].includes(e.reset)) continue;
          const initVal = e.start === "sigillite" ? sigilliteStartRunes(a) : (e.reset === "earn" ? 0 : engineMax(a, e));
          if (e.start === "sigillite" && peekLoyalEngineCharge(a)?.sigilliteRuneStrike) {
            await takeLoyalEngineCharge(a, "psy");
          }
          await setEngineValue(a, initVal, e);
        }
      }
    }
    if (movedForward && (diff.turn !== undefined || diff.round !== undefined)) {
      const a = combat.combatant?.actor;
      const sig = a ? engineOf(a, SIGILLITE_ENGINE_ID) : null;
      if (sig) {
        await setEngineValue(a, engineValue(a, sig) + sigilliteTurnGain(a), sig);
      }
    }
  });
}
