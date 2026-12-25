// module/combat/ritual-manifestation.mjs
// L3 combat/ — пост-эффекты ритуалов (DoomBC): таймер проявления демона,
// Отвращение Варпа (Порча + урон), Проклятья + откат «Что Посеешь…», Круги и Экзорцизм.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { resolveTokenActor } from "../helpers/actor-resolve.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { veilShift } from "../helpers/veil-state.mjs";
import { applyDamageToActor } from "./damage/apply-character.mjs";
import { markDead } from "./crit-fx.mjs";

export const RITUAL_NS = NS;
const AE_ADD = 2;
const AE_UPGRADE = 4;
const _norm = (s) => String(s || "").trim().toLowerCase().replaceAll("ё", "е");

// ── Спецификации 17 Проклятий, 15 Кругов и 11+ Экзорцизмов ──────────────────

export const CURSE_EFFECT_SPECS = Object.freeze([
  { key: "beacon",     match: "маяк",            penalty: -10, scope: "stealth", charMods: [],                                         days: 7,  note: "Цель светится в Варпе (−10 Скрытность и тесты от обнаружения демонами)." },
  { key: "effigy",     match: "кукл",            penalty: -10, scope: "all",     charMods: [],                                         days: 7,  note: "Симпатическая связь через фокус (−10 ко всем тестам цели)." },
  { key: "darkness",   match: "удушающей тьм",   penalty: -20, scope: "all",     charMods: [{ stat: "per", val: -20 }],                days: 3,  note: "Тьма смыкается вокруг цели (−20 P и восприятие)." },
  { key: "crooked",    match: "кривой рук",      penalty: -20, scope: "attack",  charMods: [{ stat: "ws", val: -10 }, { stat: "bs", val: -10 }], days: 3, note: "−20 к тестам атак, −10 WS и BS." },
  { key: "vanity",     match: "сует",            penalty: -10, scope: "all",     charMods: [{ stat: "int", val: -10 }, { stat: "fel", val: -10 }], days: 7, note: "Разум рассеивается (−10 I, F и все тесты)." },
  { key: "dread",      match: "вечного ужас",    penalty: -20, scope: "fear",    charMods: [{ stat: "wp", val: -20 }],                 days: 7,  note: "Неотступный ужас (−20 W и тесты Страха/Морали)." },
  { key: "mirror",     match: "черного зеркал",  penalty: -10, scope: "all",     charMods: [{ stat: "wp", val: -10 }],                 days: 7,  note: "Отражение боли и неудачи (−10 W и все тесты)." },
  { key: "leprosy",    match: "проказ",          penalty: -10, scope: "all",     charMods: [{ stat: "t", val: -10 }, { stat: "fel", val: -10 }], days: 14, note: "Порча плоти (−10 T, −10 F)." },
  { key: "scourge",    match: "эфирной плет",    penalty: -20, scope: "wp",      charMods: [{ stat: "wp", val: -15 }],                 days: 7,  note: "Варп-бичевание (−20 к психотестам/W, −15 W)." },
  { key: "outcast",    match: "изго",            penalty: -20, scope: "fel",     charMods: [{ stat: "fel", val: -20 }, { stat: "inf", val: -10 }], days: 14, note: "Отвержение (−20 F, −10 Inf)." },
  { key: "wordPower",  match: "слова сил",       penalty: -10, scope: "all",     charMods: [{ stat: "wp", val: -10 }],                 days: 7,  note: "Проклятое слово (−10 W и все тесты)." },
  { key: "temptation", match: "искушен",         penalty: -20, scope: "wp",      charMods: [{ stat: "wp", val: -20 }],                 days: 14, note: "Тяга к пороку (−20 W против Порчи и искушений)." },
  { key: "illFate",    match: "злого рок",       penalty: -20, scope: "all",     charMods: [],                                         days: 7,  note: "Чёрная полоса (−20 ко всем тестам, повышенный риск провала)." },
  { key: "darkTwin",   match: "темного двойник", penalty: -20, scope: "all",     charMods: [{ stat: "wp", val: -10 }],                 days: 14, note: "Тёмный двойник подрывает судьбу (−20 ко всем тестам)." },
  { key: "weakness",   match: "слабин",          penalty: -10, scope: "all",     charMods: [{ stat: "s", val: -10 }, { stat: "t", val: -10 }], days: 7, note: "Упадок сил (−10 S, −10 T)." },
  { key: "doom",       match: "предрешен",       penalty: -20, scope: "evade",   charMods: [{ stat: "ag", val: -10 }, { stat: "wp", val: -10 }], days: 14, note: "Предрешённая гибель (−20 Избегание, −10 A и W)." },
  { key: "eternity",   match: "вечност",         penalty: -20, scope: "all",     charMods: [{ stat: "t", val: -15 }, { stat: "wp", val: -15 }], days: 30, note: "Неумолимый распад (−20 ко всем тестам, −15 T и W)." }
]);

export const CIRCLE_EFFECT_SPECS = Object.freeze([
  { key: "isolation",   match: "изоляц",          wardWp: 15, armourAll: 0, forceField: 0,  phenomenaMod: -10, testScope: "wp",      testMod: 15, note: "Барьер от демонов и пересечения Варпа (+15 W, −10 Феномены)." },
  { key: "stabilize",   match: "стабилизац",      wardWp: 20, armourAll: 0, forceField: 0,  phenomenaMod: -15, testScope: "wp",      testMod: 20, note: "Стабилизирует Завесу и Нестабильность (+20 W, −15 Феномены)." },
  { key: "dominion",    match: "подчинен",        wardWp: 20, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "wp",      testMod: 20, note: "Усиливает контроль над призванными (+20 W на Владычество)." },
  { key: "spiritShield",match: "духовного щит",   wardWp: 15, armourAll: 0, forceField: 25, phenomenaMod: -10, testScope: "wp",      testMod: 15, note: "Чародейский барьер 1–25 и +15 W против демонов/псайкеров." },
  { key: "brokenShield",match: "сломанного щит",  wardWp: 10, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "attack",  testMod: 10, note: "Ослабляет вражеские щиты/варды внутри круга (+10 к пробитию защиты)." },
  { key: "blood",       match: "кров",            wardWp: 10, armourAll: 1, forceField: 0,  phenomenaMod: 0,   testScope: "attack",  testMod: 10, note: "Кровавый резонанс (+10 атаки/W, +1 AP)." },
  { key: "flame",       match: "пламен",          wardWp: 10, armourAll: 2, forceField: 0,  phenomenaMod: 0,   testScope: "fear",    testMod: 15, note: "Огненная ограда (+2 AP, +15 против Страха и демонов)." },
  { key: "iron",        match: "желез",           wardWp: 20, armourAll: 4, forceField: 0,  phenomenaMod: -10, testScope: "wp",      testMod: 20, note: "Железная цитадель (+4 AP, +20 W против псайкеров и демонов)." },
  { key: "calm",        match: "спокойств",       wardWp: 20, armourAll: 0, forceField: 0,  phenomenaMod: -20, testScope: "fear",    testMod: 20, note: "Умиротворение эфира (+20 W против Страха/Подавления, −20 Феномены)." },
  { key: "unity",       match: "единств",         wardWp: 10, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "all",     testMod: 10, note: "Единство ковена (+10 ко всем тестам внутри круга)." },
  { key: "compulsion",  match: "принужден",       wardWp: 20, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "wp",      testMod: 20, note: "Узы принуждения (+20 W на Связывание и приказы)." },
  { key: "brokenGate",  match: "сломанных врат",  wardWp: 20, armourAll: 0, forceField: 20, phenomenaMod: -15, testScope: "wp",      testMod: 20, note: "Запечатывает варп-разломы (+20 W, барьер 1–20 против демонов)." },
  { key: "plunderer",   match: "грабител",        wardWp: 15, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "wp",      testMod: 15, note: "Вытягивает вражеский PR/энергию (+15 W внутри круга)." },
  { key: "liar",        match: "лжец",            wardWp: 10, armourAll: 0, forceField: 0,  phenomenaMod: 0,   testScope: "stealth", testMod: 20, note: "Пелена обмана (+20 Скрытность/Обман против демонов и псайкеров)." },
  { key: "flesh",       match: "плот",            wardWp: 10, armourAll: 3, forceField: 0,  phenomenaMod: 0,   testScope: "t",       testMod: 15, note: "Укрепление плоти (+3 AP, +15 к тестам Стойкости)." }
]);

export const EXORCISM_EFFECT_SPECS = Object.freeze([
  { key: "sanctuary",    match: "святилищ",           defMod: 0,   claimCutBonus: 0, banishThreshold: 3, note: "Освящает зону и ослабляет хватку демона." },
  { key: "abjuration",   match: "отрицан",            defMod: -10, claimCutBonus: 1, banishThreshold: 3, note: "Разрывает варп-связь (−10 W демону)." },
  { key: "warding",      match: "огражден",           defMod: 0,   claimCutBonus: 0, banishThreshold: 4, note: "Удерживает сущность и снимает влияние." },
  { key: "banishment",   match: "великое изгнан",     defMod: -30, claimCutBonus: 2, banishThreshold: 2, note: "Великое Изгнание (−30 W демону, ускоренное развоплощение)." },
  { key: "exile",        match: "изгнание из пустот", defMod: -20, claimCutBonus: 1, banishThreshold: 2, note: "Корабельное изгнание (−20 W демону)." },
  { key: "banishStd",    match: "изгнан",             defMod: -10, claimCutBonus: 1, banishThreshold: 3, note: "Изгнание (−10 W демону, разрыв проявления)." },
  { key: "shatterWord",  match: "сокрушен",           defMod: -10, claimCutBonus: 1, banishThreshold: 3, note: "Слово Сокрушения (−10 W, урон нестабильности)." },
  { key: "eradicateWord",match: "искоренен",          defMod: -20, claimCutBonus: 1, banishThreshold: 2, note: "Слово Искоренения (−20 W, ускоренное изгнание)." },
  { key: "unchainWord",  match: "расковыван",         defMod: -20, claimCutBonus: 2, banishThreshold: 3, note: "Слово Расковывания (−20 W, срыв Одержимости)." },
  { key: "consecrate",   match: "освящен",            defMod: -10, claimCutBonus: 1, banishThreshold: 3, note: "Освящение (−10 W демонам и нечистым)." },
  { key: "sealScorn",    match: "печать презрен",     defMod: -20, claimCutBonus: 2, banishThreshold: 2, note: "Печать Презрения (−20 W, мощное подавление демонов)." }
]);

export const lookupCurseSpec = (ritualName) => CURSE_EFFECT_SPECS.find(s => _norm(ritualName).includes(s.match))
  || { key: "genericCurse", penalty: -10, scope: "all", charMods: [], days: 7, note: "Проклятье (−10 ко всем тестам цели)." };

export const lookupCircleSpec = (ritualName) => CIRCLE_EFFECT_SPECS.find(s => _norm(ritualName).includes(s.match))
  || { key: "genericCircle", wardWp: 15, armourAll: 0, forceField: 0, phenomenaMod: -10, testScope: "wp", testMod: 15, note: "Защитный ритуальный круг (+15 W против демонов и псайкеров)." };

export const lookupExorcismSpec = (ritualName) => EXORCISM_EFFECT_SPECS.find(s => _norm(ritualName).includes(s.match))
  || { key: "genericExorcism", defMod: -10, claimCutBonus: 0, banishThreshold: 3, note: "Встречный тест W против Экзорциста: провал ослабляет Одержимость и сокращает проявление." };

// ── Вспомогательные чтения/записи флагов, AE и целей ─────────────────────────

const _getFlag = (a, k) => !a ? null : (typeof a.getFlag === "function" ? (a.getFlag(RITUAL_NS, k) ?? null) : (a.flags?.[RITUAL_NS]?.[k] ?? null));
const _isOwned = (a) => Boolean(a && (globalThis.game?.user?.isGM || a.isOwner !== false));

async function _setFlag(actor, key, value) {
  if (!actor) return;
  if (typeof actor.setFlag === "function") return actor.setFlag(RITUAL_NS, key, value);
  if (typeof actor.update === "function") return actor.update({ [`flags.${RITUAL_NS}.${key}`]: value });
  actor.flags ??= {}; actor.flags[RITUAL_NS] ??= {}; actor.flags[RITUAL_NS][key] = value;
}

async function _unsetFlag(actor, key) {
  if (!actor) return;
  if (typeof actor.unsetFlag === "function") return actor.unsetFlag(RITUAL_NS, key);
  if (typeof actor.update === "function") return actor.update({ [`flags.${RITUAL_NS}.-=${key}`]: null });
  if (actor.flags?.[RITUAL_NS]) delete actor.flags[RITUAL_NS][key];
}

function _actorEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  return typeof ef[Symbol.iterator] === "function" ? [...ef] : [];
}

async function _replaceEffect(actor, aeData, matchOld) {
  if (typeof actor?.createEmbeddedDocuments !== "function") return;
  const oldIds = _actorEffects(actor).filter(ef => ef && matchOld(ef) && (ef.id || ef._id)).map(ef => ef.id || ef._id);
  await actor.createEmbeddedDocuments("ActiveEffect", [aeData]);
  if (oldIds.length && typeof actor.deleteEmbeddedDocuments === "function") {
    await actor.deleteEmbeddedDocuments("ActiveEffect", oldIds);
  }
}

function _combatDuration(rounds) {
  const r = Number(rounds) > 0 ? Math.floor(Number(rounds)) : null;
  if (!r) return {};
  const c = globalThis.game?.combat;
  return { rounds: r, ...(c?.started ? { combat: c.id, startRound: c.round ?? 0, startTurn: c.turn ?? 0 } : {}) };
}

const _resolveByUuid = (u) => {
  const s = String(u || "").trim();
  return s ? resolveTokenActor({ tokenUuid: s.includes(".Token.") ? s : "", actorUuid: s }) : null;
};

function _resolveTargetActors(dataset = {}, { fallbackToCaster = false } = {}) {
  const out = [], seen = new Set();
  const push = (a) => {
    if (!a) return;
    const k = a.uuid || a.id || a;
    if (!seen.has(k)) { seen.add(k); out.push(a); }
  };
  for (const t of (globalThis.game?.user?.targets ?? [])) push(t?.actor ?? t?.document?.actor);
  if (!out.length && dataset.targetUuid) push(_resolveByUuid(dataset.targetUuid));
  if (!out.length) for (const t of (globalThis.canvas?.tokens?.controlled ?? [])) push(t?.actor ?? t?.document?.actor);
  if (!out.length && fallbackToCaster) push(_resolveByUuid(dataset.casterUuid || dataset.actorUuid));
  return out;
}

async function _postRitualCard(actor, title, bodyLines, rolls = []) {
  if (typeof globalThis.ChatMessage?.create !== "function" || !bodyLines.length) return;
  await ChatMessage.create(applyChatMode({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : { alias: "Ритуал" },
    content: `<div class="wh-roll-result wh-ritual-card">
      <div class="roll-header">${rollIcon("spark", "#c98bff")}${esc(title)}</div>
      ${bodyLines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`,
    ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {})
  }, chatMode()));
}

// ── 1. Таймер проявления демона в раундах ────────────────────────────────────

export const getDaemonManifestation = (actor) => _getFlag(actor, "daemonManifestation");

/** Запустить таймер проявления демона на акторе (`flags.warhammer-dbc.daemonManifestation`). */
export async function startDaemonManifestation(actor, { rounds = 2, summonerUuid = "", ritualName = "Призыв демона", round = null } = {}) {
  if (!actor) return { ok: false, reason: "Актор демона не найден." };
  const maxRounds = Math.max(1, Math.floor(Number(rounds) || 2));
  const state = {
    active: true, roundsLeft: maxRounds, maxRounds,
    summonerUuid: String(summonerUuid || ""), ritualName: String(ritualName || "Призыв демона"),
    startedRound: round != null ? Number(round) : Number(globalThis.game?.combat?.round ?? 0)
  };
  await _setFlag(actor, "daemonManifestation", state);
  return { ok: true, state };
}

/** Конец хода: уменьшить `roundsLeft` на 1; на 0 очистить флаг и вернуть предупреждение об изгнании. */
export async function tickDaemonManifestationEndOfTurn(actor) {
  const dm = getDaemonManifestation(actor);
  if (!dm || !dm.active) return { ticked: false, expired: false, roundsLeft: 0, lines: [] };
  const prev = Math.max(0, Math.floor(Number(dm.roundsLeft) || 0));
  const maxR = Math.max(1, Math.floor(Number(dm.maxRounds) || prev || 1));
  const next = Math.max(0, prev - 1);
  const label = esc(dm.ritualName || "Призыв демона");
  const base = { ticked: true, maxRounds: maxR, ritualName: dm.ritualName || "", summonerUuid: dm.summonerUuid || "" };
  if (next <= 0) {
    await _unsetFlag(actor, "daemonManifestation");
    return { ...base, expired: true, roundsLeft: 0, lines: [`🌀 <b>Проявление демона (${label})</b> завершилось (0/${maxR} р.) — <span class="roll-failure">нестабильность и изгнание обратно в Варп!</span>`] };
  }
  await _setFlag(actor, "daemonManifestation", { ...dm, active: true, roundsLeft: next, maxRounds: maxR });
  return { ...base, expired: false, roundsLeft: next, lines: [`🌀 <b>Проявление демона (${label})</b>: осталось раундов — <b>${next}/${maxR}</b>.`] };
}

/** Вычислить и бросить длительность Истинной Формы: `1d10 + 2×W.b − Inf.b` (мин. 2). */
export async function rollDaemonManifestationRounds(actor = null, { bonusRounds = 0, rollFn = null } = {}) {
  const s = actor?.system?.characteristics || {};
  const wb = Number(s.wp?.bonus ?? Math.floor((Number(s.wp?.total) || 0) / 10)) || 0;
  const infb = Number(s.inf?.bonus ?? Math.floor((Number(s.inf?.total) || 0) / 10)) || 0;
  let rollObj = null, d10 = 5;
  if (typeof rollFn === "function") d10 = Math.max(1, Number(await rollFn("1d10")) || 1);
  else if (typeof globalThis.Roll === "function") { rollObj = await new Roll("1d10").evaluate(); d10 = Number(rollObj.total) || 1; }
  return { rounds: Math.max(2, d10 + 2 * wb - infb + (Number(bonusRounds) || 0)), d10, wb, infb, rollObj };
}

/** Обработчик кнопки `.wh-ritual-manifest-btn`. */
export async function applyRitualManifestationFromDataset(dataset = {}, { targetActors = null, silent = false } = {}) {
  const actors = targetActors?.length ? targetActors : _resolveTargetActors(dataset);
  if (!actors.length) {
    globalThis.ui?.notifications?.warn?.("⚠️ Выберите токен призванного демона для запуска таймера проявления.");
    return { ok: false, reason: "Цель не выбрана." };
  }
  const ritualName = String(dataset.ritualName || "Призыв демона");
  const summonerUuid = String(dataset.casterUuid || dataset.summonerUuid || "");
  const explicitRounds = Number(dataset.rounds) || 0;
  const results = [];
  for (const target of actors) {
    if (!_isOwned(target)) continue;
    const rolls = [];
    let rounds = explicitRounds;
    if (rounds <= 0) {
      const rolled = await rollDaemonManifestationRounds(target);
      rounds = rolled.rounds;
      if (rolled.rollObj) rolls.push(rolled.rollObj);
    }
    const res = await startDaemonManifestation(target, { rounds, summonerUuid, ritualName });
    results.push({ actorName: target.name || "", rounds: res.state.roundsLeft, state: res.state });
    if (!silent) {
      await _postRitualCard(target, `Проявление демона — ${target.name || "Демон"}`, [
        `Ритуал: <b>${esc(ritualName)}</b> · длительность: <b>${res.state.roundsLeft}</b> раунд(ов) (авто-тик в конце каждого хода).`
      ], rolls);
    }
  }
  return { ok: results.length > 0, results };
}

// ── 2. Применение Отвращения Варпа ───────────────────────────────────────────

export async function applyRitualAversion(actor, {
  corruption = 0, damage = 0, penetration = 2,
  aversionName = "Отвращение Варпа", aversionKey = "", silent = false, applyDamageFn = null
} = {}) {
  if (!actor) return { ok: false, reason: "Актор ритуалиста не найден." };
  if (!_isOwned(actor)) {
    globalThis.ui?.notifications?.warn?.("Применить Отвращение Варпа может владелец персонажа или ГМ.");
    return { ok: false, reason: "Нет прав." };
  }
  const corAdd = Math.max(0, Math.floor(Number(corruption) || 0));
  const dmgVal = Math.max(0, Math.floor(Number(damage) || 0));
  const penVal = Math.max(0, Math.floor(Number(penetration) || 0));
  const lines = [];
  const corBefore = Number(actor.system?.corruption?.value) || 0;
  let corAfter = corBefore;
  if (corAdd > 0 && typeof actor.update === "function") {
    corAfter = Math.min(100, corBefore + corAdd);
    await actor.update({ "system.corruption.value": corAfter });
    lines.push(`🌀 Порча: <b>+${corAdd}</b> (${corBefore} → <b>${corAfter}</b>).`);
  }
  let damageApplied = false;
  if (dmgVal > 0) {
    const runner = typeof applyDamageFn === "function" ? applyDamageFn : applyDamageToActor;
    try {
      await runner(actor, {
        rawDamage: dmgVal, penetration: penVal, damageType: "energy", hitLocation: "Торс",
        attackerName: "Отвращение Варпа", weaponName: aversionName || "Отвращение Варпа",
        ignoreShield: true, warpSoak: true, weaponProps: [{ key: "warpWeapon" }], rearAttack: false
      });
      damageApplied = true;
    } catch {
      if (typeof actor.update === "function" && actor.system?.wounds) {
        const curW = Number(actor.system.wounds.value) || 0;
        const tb = Number(actor.system.absorption?.toughnessBonus ?? actor.system.characteristics?.t?.bonus) || 0;
        await actor.update({ "system.wounds.value": Math.max(0, curW - Math.max(0, dmgVal - tb)) });
        damageApplied = true;
      }
    }
    lines.push(`⚡ Урон Варпа: <b>${dmgVal} E</b> (Pen ${penVal}, Warp Weapon, игнорирует силовые щиты).`);
  }
  if (!silent && lines.length) {
    await _postRitualCard(actor, `Отвращение Варпа (${aversionName}) — ${actor.name || "Ритуалист"}`, lines);
  }
  return { ok: true, aversionKey, corAdd, corBefore, corAfter, dmgVal, damageApplied };
}

export async function applyRitualAversionFromDataset(dataset = {}, opts = {}) {
  const actor = opts.actor || _resolveByUuid(dataset.actorUuid || dataset.casterUuid) || globalThis.canvas?.tokens?.controlled?.[0]?.actor || null;
  if (!actor) { globalThis.ui?.notifications?.warn?.("⚠️ Выберите токен Ритуалиста для применения Отвращения Варпа."); return { ok: false, reason: "Актор не найден." }; }
  const veilDelta = Number(dataset.veil) || 0;
  if (dataset.veilShifted !== "1" && veilDelta > 0) {
    await veilShift(veilDelta, `Отвращение Варпа: ${dataset.aversionName || "Ритуал"}`);
  }
  return applyRitualAversion(actor, {
    corruption: Number(dataset.corruption) || 0, damage: Number(dataset.damage) || 0, penetration: Number(dataset.penetration) || 2,
    aversionName: String(dataset.aversionName || "Отвращение Варпа"), aversionKey: String(dataset.aversionKey || ""),
    silent: Boolean(opts.silent), applyDamageFn: opts.applyDamageFn
  });
}

// ── 3. Проклятья (ActiveEffect + «Что Посеешь…» / What You Sow) ──────────────

export function buildCurseActiveEffectData({
  ritualName = "Проклятье", casterUuid = "", casterName = "", dos = 1,
  penalty = null, durationDays = null, durationRounds = null, isBacklash = false
} = {}) {
  const spec = lookupCurseSpec(ritualName);
  const effDos = Math.max(1, Math.floor(Number(dos) || 1));
  const effPen = penalty != null && Number.isFinite(Number(penalty)) ? Number(penalty) : spec.penalty;
  const effDays = Math.max(1, Math.floor(Number(durationDays) || spec.days || 7));
  const name = isBacklash ? `Что Посеешь… (${ritualName})` : `Проклятье: ${ritualName}`;
  const changes = (spec.charMods || [])
    .filter(cm => cm?.stat && cm.val)
    .map(cm => ({ key: `wda.char.${cm.stat}.mod`, mode: AE_ADD, value: String(cm.val) }));
  const charModStats = new Set((spec.charMods || []).filter(cm => cm?.stat && cm.val).map(cm => cm.stat));
  const curseScope = spec.scope || "all";
  const curseTestMods = charModStats.has(curseScope)
    ? []
    : [{ scope: curseScope, label: String(ritualName), mod: effPen, formula: "", adv: false, dis: false, auto: false }];
  return {
    name, img: "icons/svg/skull.svg", origin: String(casterUuid || ""), disabled: false,
    duration: _combatDuration(durationRounds), changes,
    flags: {
      [RITUAL_NS]: {
        ritualCurse: {
          key: spec.key, ritualName: String(ritualName), casterUuid: String(casterUuid || ""),
          casterName: String(casterName || ""), dos: effDos, penalty: effPen, durationDays: effDays, isBacklash: Boolean(isBacklash)
        },
        psyEffect: {
          sourceKind: "ritual", powerName: name, casterActorUuid: String(casterUuid || ""), targetScope: "enemies",
          testMods: curseTestMods,
          rerollRule: "", phenomenaMod: 0, specialTags: [isBacklash ? "whatYouSowBacklash" : "ritualCurse"]
        }
      }
    }
  };
}

export const getWhatYouSow = (caster) => _getFlag(caster, "whatYouSow");

export async function recordWhatYouSow(caster, {
  ritualName = "Проклятье", targetUuid = "", targetName = "", penalty = -10, dos = 1, active = true, triggered = false, reason = ""
} = {}) {
  if (!caster) return null;
  const state = {
    active: Boolean(active), triggered: Boolean(triggered), ritualName: String(ritualName || "Проклятье"),
    targetUuid: String(targetUuid || ""), targetName: String(targetName || ""),
    penalty: Number(penalty) || -10, dos: Math.max(1, Math.floor(Number(dos) || 1)),
    reason: String(reason || ""), recordedAt: Date.now()
  };
  await _setFlag(caster, "whatYouSow", state);
  return state;
}

export async function triggerWhatYouSowBacklash(caster, { ritualName = "", penalty = null, dos = null, reason = "rebound", silent = false } = {}) {
  if (!caster) return { ok: false, reason: "Кастер не найден." };
  const prev = getWhatYouSow(caster) || {};
  const rName = String(ritualName || prev.ritualName || "Проклятье");
  const effPen = penalty != null ? Number(penalty) : (prev.penalty ?? lookupCurseSpec(rName).penalty);
  const effDos = Math.max(1, Number(dos ?? prev.dos) || 1);
  const aeData = buildCurseActiveEffectData({
    ritualName: rName, casterUuid: caster.uuid || caster.id || "", casterName: caster.name || "",
    dos: effDos, penalty: effPen, isBacklash: true
  });
  await _replaceEffect(caster, aeData, ef => ef?.flags?.[RITUAL_NS]?.ritualCurse?.isBacklash && ef.flags[RITUAL_NS].ritualCurse.ritualName === rName);
  const nextState = { ...prev, active: false, triggered: true, ritualName: rName, penalty: effPen, dos: effDos, reason: String(reason || "rebound"), triggeredAt: Date.now() };
  await _setFlag(caster, "whatYouSow", nextState);
  if (!silent) {
    await _postRitualCard(caster, `«Что Посеешь…» — откат на ${caster.name || "Ритуалиста"}`, [
      `Проклятье «<b>${esc(rName)}</b>» обернулось против Ритуалиста (штраф <b>${effPen}</b>).`,
      `При наличии ассистентов Ритуалист может пройти <b>Scholastic Lore (Occult) −20</b>, чтобы перенаправить проклятье на ассистента.`
    ]);
  }
  return { ok: true, effectData: aeData, whatYouSow: nextState };
}

export async function applyRitualCurse(targetActor, {
  casterActor = null, casterUuid = "", casterName = "", ritualName = "Проклятье",
  dos = 1, penalty = null, durationDays = null, durationRounds = null, silent = false
} = {}) {
  if (!targetActor) return { ok: false, reason: "Цель проклятья не найдена." };
  if (!_isOwned(targetActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав наложить проклятье на «${targetActor.name}».`);
    return { ok: false, reason: "Нет прав." };
  }
  const spec = lookupCurseSpec(ritualName);
  const effPen = penalty != null && Number.isFinite(Number(penalty)) ? Number(penalty) : spec.penalty;
  const effDays = Math.max(1, Math.floor(Number(durationDays) || spec.days || 7));
  const aeData = buildCurseActiveEffectData({
    ritualName, casterUuid: casterActor?.uuid || casterUuid, casterName: casterActor?.name || casterName,
    dos, penalty: effPen, durationDays: effDays, durationRounds
  });
  await _replaceEffect(targetActor, aeData, ef => ef?.flags?.[RITUAL_NS]?.ritualCurse?.ritualName === ritualName && !ef.flags[RITUAL_NS].ritualCurse.isBacklash);
  const whatYouSow = (casterActor && _isOwned(casterActor))
    ? await recordWhatYouSow(casterActor, {
        ritualName, targetUuid: targetActor.uuid || targetActor.id || "", targetName: targetActor.name || "",
        penalty: effPen, dos, active: true, triggered: false, reason: "curseBound"
      })
    : null;
  if (!silent) {
    await _postRitualCard(targetActor, `Проклятье «${ritualName}» → ${targetActor.name || "Цель"}`, [
      `${esc(spec.note)} (длительность: <b>${effDays} дн.</b>).`,
      `«Что Посеешь…» отслеживается на кастере — при сопротивлении, смерти или отражении цели откат ударит по Ритуалисту.`
    ]);
  }
  return { ok: true, effectData: aeData, whatYouSow };
}

export async function applyRitualCurseFromDataset(dataset = {}, opts = {}) {
  const mode = String(dataset.mode || "apply");
  const casterActor = opts.casterActor || _resolveByUuid(dataset.casterUuid);
  const ritualName = String(dataset.ritualName || "Проклятье");
  const dos = Math.max(1, Number(dataset.dos) || 1);
  const penalty = dataset.penalty !== undefined && dataset.penalty !== "" ? Number(dataset.penalty) : null;
  if (mode === "backlash") {
    const targets = opts.targetActors?.length ? opts.targetActors : (casterActor ? [casterActor] : _resolveTargetActors(dataset, { fallbackToCaster: true }));
    if (!targets.length) { globalThis.ui?.notifications?.warn?.("⚠️ Выберите Ритуалиста (или ассистента) для отката «Что Посеешь…»."); return { ok: false, reason: "Цель не выбрана." }; }
    return triggerWhatYouSowBacklash(targets[0], { ritualName, penalty, dos, reason: "chatButton", silent: Boolean(opts.silent) });
  }
  const targets = opts.targetActors?.length ? opts.targetActors : _resolveTargetActors(dataset);
  if (!targets.length) { globalThis.ui?.notifications?.warn?.("⚠️ Отметьте цель (T) или выделите её токен для наложения Проклятья."); return { ok: false, reason: "Цель не выбрана." }; }
  const results = [];
  for (const t of targets) {
    results.push(await applyRitualCurse(t, {
      casterActor, casterUuid: String(dataset.casterUuid || ""), casterName: String(dataset.casterName || casterActor?.name || ""),
      ritualName, dos, penalty, durationDays: Number(dataset.durationDays) || null, silent: Boolean(opts.silent)
    }));
  }
  return { ok: results.some(r => r.ok), results };
}

// ── 4. Ритуальные круги (ActiveEffect защиты) ────────────────────────────────

export function buildCircleActiveEffectData({ ritualName = "Ритуальный круг", casterUuid = "", casterName = "", dos = 1, durationRounds = null } = {}) {
  const spec = lookupCircleSpec(ritualName);
  const effDos = Math.max(1, Math.floor(Number(dos) || 1));
  const name = /^круг(?![а-яёa-z])/iu.test(String(ritualName).trim()) ? String(ritualName).trim() : `Круг: ${ritualName}`;
  const wardBonus = (spec.wardWp || 10) + Math.min(10, Math.max(0, effDos - 1) * 5);
  const changes = [];
  if (wardBonus) changes.push({ key: "wda.char.wp.mod", mode: AE_ADD, value: String(wardBonus) });
  if (spec.armourAll) changes.push({ key: "wda.armour.all", mode: AE_ADD, value: String(spec.armourAll) });
  if (spec.forceField) changes.push({ key: "wda.forceField", mode: AE_UPGRADE, value: String(spec.forceField) });
  const rounds = Number(durationRounds) > 0 ? Math.floor(Number(durationRounds)) : (effDos * 10);
  const circleTestMods = (spec.testScope && spec.testScope !== "wp")
    ? [{ scope: spec.testScope, label: name, mod: spec.testMod || wardBonus, formula: "", adv: false, dis: false, auto: false }]
    : [];
  return {
    name, img: "icons/svg/aura.svg", origin: String(casterUuid || ""), disabled: false,
    duration: _combatDuration(rounds), changes,
    flags: {
      [RITUAL_NS]: {
        ritualCircle: { key: spec.key, ritualName: String(ritualName), casterUuid: String(casterUuid || ""), casterName: String(casterName || ""), dos: effDos, wardBonus, rounds },
        psyEffect: {
          sourceKind: "ritual", powerName: name, casterActorUuid: String(casterUuid || ""), targetScope: "allies",
          testMods: circleTestMods,
          rerollRule: "", phenomenaMod: Number(spec.phenomenaMod) || 0, forceFieldRating: Number(spec.forceField) || 0,
          forceFieldNature: "warp", specialTags: ["ritualCircle", "antiDaemon"]
        }
      }
    }
  };
}

export async function applyRitualCircle(targetActor, {
  casterActor = null, casterUuid = "", casterName = "", ritualName = "Ритуальный круг", dos = 1, durationRounds = null, silent = false
} = {}) {
  if (!targetActor) return { ok: false, reason: "Цель круга не найдена." };
  if (!_isOwned(targetActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав наложить эффект круга на «${targetActor.name}».`);
    return { ok: false, reason: "Нет прав." };
  }
  const spec = lookupCircleSpec(ritualName);
  const aeData = buildCircleActiveEffectData({
    ritualName, casterUuid: casterActor?.uuid || casterUuid, casterName: casterActor?.name || casterName, dos, durationRounds
  });
  await _replaceEffect(targetActor, aeData, ef => ef?.flags?.[RITUAL_NS]?.ritualCircle?.ritualName === ritualName);
  if (!silent) {
    await _postRitualCard(targetActor, `Защита круга «${ritualName}» → ${targetActor.name || "Цель"}`, [
      `${esc(spec.note)} · длительность: <b>${aeData.duration.rounds}</b> р.`
    ]);
  }
  return { ok: true, effectData: aeData };
}

export async function applyRitualCircleFromDataset(dataset = {}, opts = {}) {
  const casterActor = opts.casterActor || _resolveByUuid(dataset.casterUuid);
  const targets = opts.targetActors?.length ? opts.targetActors : _resolveTargetActors(dataset, { fallbackToCaster: true });
  if (!targets.length) { globalThis.ui?.notifications?.warn?.("⚠️ Выберите цели (или Ритуалиста) для наложения эффекта Ритуального круга."); return { ok: false, reason: "Цель не выбрана." }; }
  const results = [];
  for (const t of targets) {
    results.push(await applyRitualCircle(t, {
      casterActor, casterUuid: String(dataset.casterUuid || ""), casterName: String(dataset.casterName || casterActor?.name || ""),
      ritualName: String(dataset.ritualName || "Ритуальный круг"), dos: Math.max(1, Number(dataset.dos) || 1),
      durationRounds: Number(dataset.rounds) > 0 ? Number(dataset.rounds) : null, silent: Boolean(opts.silent)
    }));
  }
  return { ok: results.some(r => r.ok), results };
}

// ── 5. Экзорцизм — встречный тест W vs W (ослабление Одержимости / изгнание) ─

export async function resolveRitualExorcismOpposed(dataset = {}, { targetActors = null, rollFn = null, silent = false } = {}) {
  const targets = targetActors?.length ? targetActors : _resolveTargetActors(dataset);
  if (!targets.length) {
    globalThis.ui?.notifications?.warn?.("⚠️ Отметьте одержимого или демона (T) перед броском сопротивления Экзорцизму.");
    return { ok: false, reason: "Цель не выбрана.", results: [] };
  }
  const casterActor = _resolveByUuid(dataset.casterUuid || dataset.caster);
  const casterDeg = Math.max(1, Number(dataset.casterDeg ?? dataset.deg) || 1);
  const casterThr = Number(dataset.casterThreshold ?? dataset.threshold) || 0;
  const ritualName = String(dataset.ritualName || "Экзорцизм");
  const spec = lookupExorcismSpec(ritualName);
  const mod = dataset.mod !== undefined && dataset.mod !== "" ? Number(dataset.mod) || 0 : spec.defMod;
  const results = [];

  for (const actor of targets) {
    if (!_isOwned(actor)) { globalThis.ui?.notifications?.warn?.(`Нет прав бросать сопротивление за «${actor.name}».`); continue; }
    const baseWp = Number(actor.system?.characteristics?.wp?.total ?? actor.system?.characteristics?.wp?.base) || 0;
    const fatPen = evaluateFatiguePenalty(actor, "wp").penalty;
    const thr = baseWp + mod + fatPen;
    const rollObj = typeof rollFn === "function" ? null : await new Roll("1d100").evaluate();
    const rv = typeof rollFn === "function" ? (Number(await rollFn(actor, thr)) || 50) : rollObj.total;
    const defRes = evalTest(rv, thr, testOpts(actor, "wp"));
    const defSigned = defRes.success ? defRes.deg : -defRes.deg;
    const casterWins = casterDeg !== defSigned ? (casterDeg > defSigned) : (casterThr >= thr);
    const margin = casterDeg !== defSigned ? Math.abs(casterDeg - defSigned) : 1;

    let possessionReduced = 0, possessionCleared = false, manifestationReduced = 0, banished = false;
    const outcomeNotes = [];

    if (casterWins) {
      const claimCut = margin + (spec.claimCutBonus || 0);
      const duel = _getFlag(actor, "possessionDuel");
      if (duel && (Number(duel.daemonWins) > 0 || duel.status === "host" || duel.status === "possessed")) {
        const beforeWins = Number(duel.daemonWins) || 5;
        const nextWins = Math.max(0, beforeWins - claimCut);
        possessionReduced = beforeWins - nextWins;
        if (nextWins <= 0 || margin >= spec.banishThreshold) {
          await _setFlag(actor, "possessionDuel", null);
          if (actor.system?.form === "host" && typeof actor.update === "function") await actor.update({ "system.form": "trueForm" });
          possessionCleared = true;
          outcomeNotes.push(`⛓️ Хватка Одержимости разорвана (снято ${possessionReduced} СУ контроля)!`);
        } else {
          await _setFlag(actor, "possessionDuel", { ...duel, daemonWins: nextWins });
          outcomeNotes.push(`⛓️ Контроль Одержимости ослаблен: ${beforeWins} → <b>${nextWins}/5</b>.`);
        }
      }

      const curClaim = Number(_getFlag(actor, "possessionClaim") ?? (actor.system?.possessed ? 5 : 0)) || 0;
      if (actor.system?.possessed || curClaim > 0) {
        const nextClaim = Math.max(0, curClaim - claimCut);
        possessionReduced = Math.max(possessionReduced, curClaim - nextClaim);
        if (nextClaim <= 0 || margin >= spec.banishThreshold) {
          if (typeof actor.update === "function") await actor.update({ "system.possessed": false });
          await _unsetFlag(actor, "possessionClaim");
          possessionCleared = true;
          outcomeNotes.push(`✨ Одержимость снята с <b>${esc(actor.name || "носителя")}</b>!`);
        } else {
          await _setFlag(actor, "possessionClaim", nextClaim);
          outcomeNotes.push(`✨ Влияние одержимости ослаблено: ${curClaim} → <b>${nextClaim}</b>.`);
        }
      }

      const dm = getDaemonManifestation(actor);
      const isDaemon = actor.type === "daemon" || actor.type === "demonPrince";
      if (dm?.active || isDaemon) {
        const beforeR = Number(dm?.roundsLeft) || 0;
        const nextR = Math.max(0, beforeR - claimCut);
        manifestationReduced = dm?.active ? (beforeR - nextR) : 0;
        if (margin >= spec.banishThreshold || (dm?.active && nextR <= 0)) {
          banished = true;
          if (dm?.active) await _unsetFlag(actor, "daemonManifestation");
          if (_getFlag(actor, "manifestTracker")) await _setFlag(actor, "manifestTracker", null);
          if (isDaemon) { try { await markDead(actor); } catch { /* headless mock */ } }
          outcomeNotes.push(`⚡ <span class="roll-success">ДЕМОН ИЗГНАН В ВАРП!</span> (${margin} ${_degWord(margin)} перевеса).`);
        } else if (dm?.active) {
          await _setFlag(actor, "daemonManifestation", { ...dm, roundsLeft: nextR });
          outcomeNotes.push(`🌀 Проявление сокращено: ${beforeR} → <b>${nextR}</b> р.`);
        } else {
          outcomeNotes.push(`🌀 Демон потрясён экзорцизмом (−${claimCut} к устойчивости; порог изгнания: ${spec.banishThreshold} СУ).`);
        }
      }
    }

    const wpAbbr = CHARACTERISTICS.wp?.abbr || "W";
    if (!silent) {
      await _postRitualCard(actor, `Экзорцизм (${ritualName}) vs ${actor.name || "Цель"}`, [
        `${esc(wpAbbr)}: <b>${baseWp}</b>${mod ? ` ${mod > 0 ? "+" : ""}${mod}` : ""}${fatPen ? ` (${fatPen} уст.)` : ""} → Порог: <b>${thr}</b> · Бросок: <b>${rv}</b> (${defRes.success ? `Успех ${defRes.deg}` : `Провал ${defRes.deg}`})`,
        `Экзорцист (${esc(casterActor?.name || "Ритуалист")}): <b>${casterDeg}</b> ${_degWord(casterDeg)}`,
        casterWins
          ? `<span class="roll-success">Экзорцизм побеждает (+${margin} ${_degWord(margin)})!</span>`
          : `<span class="roll-failure">${esc(actor.name || "Цель")} сопротивляется (+${margin} ${_degWord(margin)}).</span>`,
        ...outcomeNotes
      ], rollObj ? [rollObj] : []);
    }
    results.push({ actorName: actor.name || "", casterWins, margin, defRoll: rv, defThreshold: thr, possessionReduced, possessionCleared, manifestationReduced, banished });
  }
  return { ok: results.length > 0, results };
}
