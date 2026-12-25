// module/helpers/drug-runtime.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Единый рантайм химии, ядов, пост-эффектов и Интоксикации Друкхари (слой L2).
//  Импортирует ТОЛЬКО из constants/* и helpers/* — безопасно вызывается и из
//  combat/turn-effects.mjs, и из sheets/character/drugs.mjs / listeners/items.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { DETOX, PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE, drukhariBurnPain, intoxEffects } from "../constants/intoxication.mjs";
import {
  checkPoisonVectorBlocked, downgradeDiceForCountertox, extractDurationFormula,
  resolveDrugToxicity, resolvePoisonProfile
} from "../constants/poison-alchemy-rules.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { bloodPenalty } from "./elite-blood.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";
import { esc } from "./html.mjs";
import { evalTest, testOpts } from "./test.mjs";
import {
  _degWord, actorItemsArray, applyChatMode, chatMode,
  healCriticalThenWoundsPatch, resolveCharFormula, unsoakableWoundDamagePatch
} from "./utils.mjs";

const CATEGORY_ICON = { medicine: "💊", narcotic: "💉", poison: "☠️", elixir: "⚗️" };
const VECTOR_RU = {
  injection: "Инъекция", gas: "Газ/Аэрозоль", liquid: "Жидкость",
  smoke: "Дым", patch: "Припарка", pill: "Таблетка",
  food: "Еда", wound: "Рана", contact: "Контакт",
  gas_contact: "Газ-Контакт", gas_eye: "Газ-Глаза"
};
const NECTAR_NAMES = new Set(["нектар богов", "nectar of the gods"]);

// ── Чистые утилиты состояния Интоксикации и бросков ─────────────────────────

export function getActorToxicity(actor) {
  const sys = actor?.system || {};
  if (typeof sys.toxicity === "number" && Number.isFinite(sys.toxicity)) return Math.max(0, Math.floor(sys.toxicity));
  if (typeof sys.intoxication === "number" && Number.isFinite(sys.intoxication)) return Math.max(0, Math.floor(sys.intoxication));
  if (sys.intoxication && typeof sys.intoxication === "object" && Number.isFinite(Number(sys.intoxication.intox))) {
    return Math.max(0, Math.floor(Number(sys.intoxication.intox)));
  }
  return 0;
}

export function getActorToughnessBonus(actor) {
  const t = actor?.system?.characteristics?.t;
  if (t?.bonus !== undefined && t?.bonus !== null && Number.isFinite(Number(t.bonus))) return Number(t.bonus);
  const total = Number(t?.total ?? t?.value ?? t?.base) || 0;
  return Math.floor(total / 10) + (Number(t?.supernatural) || 0);
}

export function getActorIntoxicationState(actor) {
  return intoxEffects(getActorToxicity(actor), getActorToughnessBonus(actor));
}

function _writeToxicityPatch(actor, patch, nextTox) {
  const val = Math.max(0, Math.floor(Number(nextTox) || 0));
  patch["system.toxicity"] = val;
  // На реальных актёрах Foundry system.intoxication — производный объект от characteristics.mjs!
  if (typeof actor?.system?.intoxication === "number") patch["system.intoxication"] = val;
}

function _hasNectarOfGods(actor, item) {
  if (item?.type !== "drug" || item.system?.drugCategory !== "narcotic") return false;
  return actorItemsArray(actor).some(it =>
    it?.type === "talent" && !it.system?.disabled
    && String(it.name || "").split(/\s*\/\s*/).some(p => NECTAR_NAMES.has(p.trim().toLowerCase()))
  );
}

export function formatDiceTerms(roll, fallback = "") {
  if (!roll?.terms) return fallback;
  const parts = [];
  for (const term of roll.terms) {
    if (term.results) parts.push(`[${term.results.filter(r => r.active).reduce((a, r) => a + r.result, 0)}]`);
    else if (term.operator !== undefined) parts.push(term.operator);
    else if (term.number !== undefined) parts.push(String(term.number));
  }
  return parts.join("");
}

async function _evalRoll(formula, rollFn = null) {
  const expr = String(formula ?? "0").trim();
  if (typeof rollFn === "function") {
    const res = await rollFn(expr);
    if (typeof res === "number") return { total: res, formula: expr, terms: null, _mock: true };
    if (res && typeof res.total === "number") return res;
  }
  if (typeof globalThis.Roll === "function") return await new globalThis.Roll(expr).evaluate();
  if (/^[+-]?\d+$/.test(expr)) return { total: Number(expr), formula: expr, terms: null, _mock: true };
  let total = 0;
  for (const tok of (expr.replace(/\s+/g, "").match(/[+-]?[^+-]+/g) || [])) {
    const sign = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    const dm = body.match(/^(\d*)d(\d+)$/i);
    if (dm) {
      const cnt = dm[1] ? Number(dm[1]) : 1, sides = Number(dm[2]) || 1;
      for (let i = 0; i < cnt; i++) total += sign * (Math.floor(Math.random() * sides) + 1);
    } else {
      const n = Number(body);
      if (Number.isFinite(n)) total += sign * n;
    }
  }
  return { total, formula: expr, terms: null, _mock: true };
}

async function _postChat({ actor, content, rolls = [], silent = false }) {
  if (silent) return null;
  const CM = globalThis.ChatMessage;
  if (!CM || typeof CM.create !== "function") return null;
  const speaker = typeof CM.getSpeaker === "function" ? CM.getSpeaker({ actor }) : { alias: actor?.name || "" };
  const realRolls = (rolls || []).filter(r => r && !r._mock);
  return await CM.create(applyChatMode({
    speaker,
    content,
    ...(realRolls.length ? { rolls: realRolls } : {}),
    ...(realRolls.length && globalThis.CONFIG?.sounds?.dice ? { sound: globalThis.CONFIG.sounds.dice } : {})
  }, chatMode()));
}

/** Собрать патч деактивации препарата с восстановлением исходных `afterEffectStatMods`. */
export function buildDeactivateDrugPatch(item) {
  const ae = item?.system?.activeEffect || {};
  const patch = {
    "system.activeEffect.isActive": false,
    "system.activeEffect.isAfterEffect": false,
    "system.activeEffect.roundsRemaining": 0,
    "system.activeEffect.charDamageStat": "",
    "system.activeEffect.charDamageAmount": 0,
    "system.activeEffect.afterEffectMult": 1
  };
  if (ae.baseAfterEffectStatMods && typeof ae.baseAfterEffectStatMods === "object" && Object.keys(ae.baseAfterEffectStatMods).length > 0) {
    for (const [k, v] of Object.entries(ae.baseAfterEffectStatMods)) patch[`system.afterEffectStatMods.${k}`] = v;
    patch["system.activeEffect.baseAfterEffectStatMods"] = {};
  }
  return patch;
}

/** Композиционно применяет блок спецэффектов `fx` в `actorUpdates` с множителем `mult`. */
export async function mergeDrugEffectsIntoActorUpdates(actor, fx, actorUpdates, { allowRemovals = true, mult = 1, rollFn = null } = {}) {
  const lines = [], rolls = [];
  if (!fx) return { lines, rolls };
  const scale = Math.max(1, Number(mult) || 1);
  const chars = actor?.system?.characteristics || {};
  const corB = Number(actor?.system?.corruptionBonus) || 0;
  const curFatVal = () => actorUpdates["system.fatigue.value"] ?? (Number(actor?.system?.fatigue?.value) || 0);
  const curCondLvl = (f) => actorUpdates[`system.conditions.${f}`] ?? (Number(actor?.system?.conditions?.[f]) || 0);

  if (allowRemovals && fx.removesBleedingLevels > 0) {
    const nv = Math.max(0, curCondLvl("bleedingLevel") - fx.removesBleedingLevels);
    actorUpdates["system.conditions.bleedingLevel"] = nv;
    actorUpdates["system.conditions.bleeding"] = nv > 0;
  }
  if (allowRemovals && fx.removesHaemorrhagingLevels > 0) {
    const nv = Math.max(0, curCondLvl("haemorrhagingLevel") - fx.removesHaemorrhagingLevels);
    actorUpdates["system.conditions.haemorrhagingLevel"] = nv;
    actorUpdates["system.conditions.haemorrhaging"] = nv > 0;
    lines.push(`${rollIcon("blood", "#ff6b6b")}Снято ур. Обескровливания: <b>${fx.removesHaemorrhagingLevels}</b>`);
  }
  if (allowRemovals && fx.removesFatigueLevels > 0) {
    const nv = Math.max(0, curCondLvl("fatiguedLevel") - fx.removesFatigueLevels);
    actorUpdates["system.conditions.fatiguedLevel"] = nv;
    actorUpdates["system.conditions.fatigued"] = nv > 0;
    actorUpdates["system.fatigue.value"] = Math.max(0, curFatVal() - fx.removesFatigueLevels);
  }
  if (allowRemovals && fx.removesWounds > 0) {
    Object.assign(actorUpdates, healCriticalThenWoundsPatch(actor.system, fx.removesWounds).updates);
  }
  if (allowRemovals && fx.healFormula) {
    try {
      const r = await _evalRoll(resolveCharFormula(fx.healFormula, chars, corB), rollFn);
      rolls.push(r);
      Object.assign(actorUpdates, healCriticalThenWoundsPatch(actor.system, r.total).updates);
      lines.push(`${rollIcon("heart", "#ff8a8a")}Лечение: <b>${esc(fx.healFormula)}</b> = <b>${r.total}</b>`);
    } catch (e) { console.error("healFormula:", e); }
  }
  if (allowRemovals && fx.removesCondition) {
    const condDef = CONDITIONS_DEF[fx.removesCondition];
    const lvlToRemove = Number(fx.removesConditionLevel) || 0;
    if (condDef?.hasLevel && condDef.levelField && lvlToRemove > 0) {
      const nv = Math.max(0, curCondLvl(condDef.levelField) - lvlToRemove);
      actorUpdates[`system.conditions.${condDef.levelField}`] = nv;
      actorUpdates[`system.conditions.${fx.removesCondition}`] = nv > 0;
      if (fx.removesCondition === "fatigued") actorUpdates["system.fatigue.value"] = Math.max(0, curFatVal() - lvlToRemove);
    } else {
      actorUpdates[`system.conditions.${fx.removesCondition}`] = false;
      if (condDef?.hasLevel && condDef.levelField) actorUpdates[`system.conditions.${condDef.levelField}`] = 0;
      if (fx.removesCondition === "fatigued") actorUpdates["system.fatigue.value"] = 0;
    }
  }
  if (allowRemovals && fx.removesRadiation) {
    actorUpdates["system.conditions.radiation"] = false;
    actorUpdates["system.conditions.radiationLevel"] = 0;
  }
  if (fx.grantsCondition) {
    const condDef = CONDITIONS_DEF[fx.grantsCondition];
    const baseLvl = Number(fx.grantsConditionLevel ?? 1) || 1;
    const lvlToGrant = condDef?.hasLevel ? baseLvl * scale : baseLvl;
    actorUpdates[`system.conditions.${fx.grantsCondition}`] = true;
    if (condDef?.hasLevel && condDef.levelField) actorUpdates[`system.conditions.${condDef.levelField}`] = curCondLvl(condDef.levelField) + lvlToGrant;
    if (fx.grantsCondition === "fatigued") actorUpdates["system.fatigue.value"] = curFatVal() + lvlToGrant;
  }
  if (fx.grantsFatigue > 0) {
    const addFat = Number(fx.grantsFatigue) * scale;
    actorUpdates["system.fatigue.value"] = curFatVal() + addFat;
    lines.push(`${rollIcon("warn", "#ffb84d")}Усталость +<b>${addFat}</b>${scale > 1 ? ` <span style="font-size:0.85em;">(×${scale} Интоксикация)</span>` : ""}`);
  }
  if (fx.woundDamage) {
    try {
      const r = await _evalRoll(resolveCharFormula(fx.woundDamage, chars, corB), rollFn);
      rolls.push(r);
      const totalDmg = Math.max(0, Number(r.total) || 0) * scale;
      Object.assign(actorUpdates, unsoakableWoundDamagePatch(actor.system, totalDmg).updates);
      lines.push(`${rollIcon("burst", "#ff6b6b")}Непоглощаемый урон в Раны: <b>${esc(fx.woundDamage)}</b>${scale > 1 ? ` ×${scale}` : ""} = <b style="color:#ff7a7a;">${totalDmg}</b>`);
    } catch (e) { console.error("woundDamage:", e); }
  }
  return { lines, rolls };
}

// ── 1. Пост-эффект препарата (с поддержкой Интоксикации ×2 и Нектара Богов) ─

export async function triggerDrugAfterEffect(actor, item, { silent = false, rollFn = null, notify = true } = {}) {
  const sys = item?.system || {};
  if (!sys.hasAfterEffect) return { triggered: false, rolls: [], actorUpdates: {}, itemUpdates: {} };
  if (_hasNectarOfGods(actor, item)) {
    const patch = buildDeactivateDrugPatch(item);
    if (typeof item.update === "function") await item.update(patch);
    if (notify) globalThis.ui?.notifications?.info?.("Нектар Богов · пост-эффект не применяется.");
    return { triggered: false, skippedByNectar: true, rolls: [], actorUpdates: {}, itemUpdates: patch };
  }

  const intox = getActorIntoxicationState(actor);
  const afterEffectMult = Math.max(1, Number(intox?.fx?.afterEffectMult) || 1);
  const fx = sys.afterEffectSpecial || {};
  const actorUpdates = {};
  const extras = await mergeDrugEffectsIntoActorUpdates(actor, fx, actorUpdates, { allowRemovals: false, mult: afterEffectMult, rollFn });
  if (Object.keys(actorUpdates).length > 0 && typeof actor.update === "function") await actor.update(actorUpdates);

  const cd = sys.afterEffectCharDamage || {};
  let charDamageStat = "", charDamageAmount = 0, charDamageRoll = null, charDamageDiceStr = "";
  if (cd.stat && cd.formula) {
    const resolved = resolveCharFormula(cd.formula, actor?.system?.characteristics || {}, actor?.system?.corruptionBonus ?? 0);
    try {
      charDamageRoll = await _evalRoll(resolved, rollFn);
      charDamageAmount = Math.max(0, Number(charDamageRoll.total) || 0) * afterEffectMult;
      charDamageStat = cd.stat;
      charDamageDiceStr = formatDiceTerms(charDamageRoll);
    } catch (e) {
      if (notify) globalThis.ui?.notifications?.warn?.(`Не удалось бросить формулу урона в характеристику: ${cd.formula}`);
      console.error(e);
    }
  }

  const prevBase = item.system?.activeEffect?.baseAfterEffectStatMods;
  const hasLegacyBase = prevBase && typeof prevBase === "object" && Object.keys(prevBase).length > 0;
  const baseStatMods = hasLegacyBase ? { ...prevBase } : { ...(sys.afterEffectStatMods || {}) };
  const effectiveAfterStatMods = {};
  for (const [k, v] of Object.entries(baseStatMods)) {
    const n = Number(v) || 0;
    effectiveAfterStatMods[k] = n !== 0 ? n * afterEffectMult : 0;
  }

  const itemUpdates = {
    "system.activeEffect.isActive": true,
    "system.activeEffect.isAfterEffect": true,
    "system.activeEffect.roundsRemaining": 0,
    "system.activeEffect.charDamageStat": charDamageStat,
    "system.activeEffect.charDamageAmount": charDamageAmount,
    "system.activeEffect.afterEffectMult": afterEffectMult
  };
  // Если у старого мирового предмета оставался baseAfterEffectStatMods от прежней мутации на месте, восстанавливаем базу.
  if (hasLegacyBase) {
    for (const [k, v] of Object.entries(baseStatMods)) itemUpdates[`system.afterEffectStatMods.${k}`] = v;
    itemUpdates["system.activeEffect.baseAfterEffectStatMods"] = {};
  }
  if (typeof item.update === "function") await item.update(itemUpdates);

  const categoryIcon = CATEGORY_ICON[sys.drugCategory] || "💊";
  let chatContent = `<div class="wh-roll-result"><div class="roll-header">${rollIcon("warn", "#ffb84d")}Пост-эффект: ${categoryIcon} ${esc(item.name)}</div>`;
  if (afterEffectMult > 1) chatContent += `<div class="roll-threshold"><span class="roll-failure">☣ Сбой организма (Интоксикация ×${afterEffectMult}): эффекты пост-эффекта удвоены!</span></div>`;

  const afterModParts = Object.entries(effectiveAfterStatMods)
    .filter(([, v]) => v && v !== 0)
    .map(([k, v]) => `${esc(k.toUpperCase())} ${v > 0 ? "+" : ""}${v}`);
  if (afterModParts.length) chatContent += `<div class="roll-threshold">${rollIcon("chart", "#8fd0ff")}Модификаторы: <b>${afterModParts.join(", ")}</b></div>`;

  if (charDamageStat && charDamageAmount > 0) {
    const lbl = CHARACTERISTICS[charDamageStat]?.abbr ?? charDamageStat.toUpperCase();
    chatContent += `<div class="roll-threshold">${rollIcon("burst", "#ffb84d")}Урон в характеристику <b>${esc(lbl)}</b>: ${charDamageDiceStr ? `${esc(charDamageDiceStr)}${afterEffectMult > 1 ? ` ×${afterEffectMult}` : ""} = ` : ""}<b style="color:#ff7a6b;">−${charDamageAmount}</b> <span style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">(действует, пока активен пост-эффект)</span></div>`;
  }
  for (const l of extras.lines) chatContent += `<div class="roll-threshold">${l}</div>`;
  if (sys.afterEffect) chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn", "#ffb84d")}${esc(sys.afterEffect)}</span></div>`;

  const specialLines = [];
  if (fx.grantsCondition) {
    const condDef = CONDITIONS_DEF[fx.grantsCondition];
    const lvl = condDef?.hasLevel ? (Number(fx.grantsConditionLevel ?? 1) || 1) * afterEffectMult : (Number(fx.grantsConditionLevel ?? 1) || 1);
    specialLines.push(`<div class="roll-threshold">${rollIcon("warn", "#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${esc(condDef?.label || fx.grantsCondition)}</b></div>`);
  }
  if (fx.customEffect) specialLines.push(`<div class="roll-threshold">${rollIcon("target", "#8fd0ff")}${esc(fx.customEffect)}</div>`);

  const postRolls = [...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls];
  if (sys.afterEffectDice) {
    try {
      const resolvedFormula = resolveCharFormula(sys.afterEffectDice, actor?.system?.characteristics || {}, actor?.system?.corruptionBonus ?? 0);
      const extraDiceRoll = await _evalRoll(resolvedFormula, rollFn);
      const diceTot = (Number(extraDiceRoll.total) || 0) * afterEffectMult;
      chatContent += `<div class="roll-threshold">${rollIcon("dice", "#6fe6ff")}Формула: <b>${esc(sys.afterEffectDice)}</b> → ${esc(formatDiceTerms(extraDiceRoll, resolvedFormula))}${afterEffectMult > 1 ? ` ×${afterEffectMult}` : ""} = <b style="color:#ff7a6b;">${diceTot}</b></div>`;
      postRolls.unshift(extraDiceRoll);
    } catch (e) {
      if (notify) globalThis.ui?.notifications?.warn?.(`Не удалось бросить формулу пост-эффекта: ${sys.afterEffectDice}`);
      console.error(e);
    }
  }

  chatContent += specialLines.join("") + `</div>`;
  await _postChat({ actor, content: chatContent, rolls: postRolls, silent });
  if (notify) globalThis.ui?.notifications?.info?.(`${item.name}: пост-эффект активирован.`);
  return { triggered: true, afterEffectMult, actorUpdates, itemUpdates, effectiveAfterStatMods, charDamageStat, charDamageAmount, rolls: postRolls, chatContent };
}

// ── 2. Авто-тик препаратов в конце Хода ─────────────────────────────────────

export async function tickActorDrugsEndOfTurn(actor, { rollFn = null, silentAfterEffectChat = false } = {}) {
  const lines = [], rolls = [];
  if (!actor) return { lines, rolls };
  const activeDrugs = actorItemsArray(actor).filter(i => i?.type === "drug" && i.system?.activeEffect?.isActive === true);
  if (!activeDrugs.length) return { lines, rolls };

  const chars = actor.system?.characteristics || {};
  const corB = Number(actor.system?.corruptionBonus) || 0;

  for (const item of activeDrugs) {
    const sys = item.system || {};
    const ae = sys.activeEffect || {};
    if (ae.isAfterEffect) continue;

    const fx = sys.specialEffects || {};
    const curRounds = Number(ae.roundsRemaining) || 0;
    const isHaemogenesis = /haemogenesis|гемогенезис/i.test(String(item.name || ""));
    const turnActorUpd = {};

    if (fx.healsWoundsPerRound) {
      try {
        const r = await _evalRoll(resolveCharFormula(fx.healsWoundsPerRound, chars, corB), rollFn);
        if (!r._mock) rolls.push(r);
        const healAmt = Math.max(0, Number(r.total) || 0);
        if (healAmt > 0) {
          Object.assign(turnActorUpd, healCriticalThenWoundsPatch(actor.system, healAmt).updates);
          lines.push(`❤️ <b>${esc(item.name)}</b>: регенерация +<b>${healAmt}</b> Ран.`);
        }
        if (fx.removesCondition === "bleeding" && actor.system?.conditions?.bleeding) {
          turnActorUpd["system.conditions.bleeding"] = false;
          turnActorUpd["system.conditions.bleedingLevel"] = 0;
          lines.push(`🩸 <b>${esc(item.name)}</b>: Кровотечение остановлено.`);
        }
      } catch (e) { console.warn("healsWoundsPerRound tick:", e); }
    }

    if (Number(fx.removesHaemorrhagingLevels) > 0 && (curRounds > 0 || isHaemogenesis)) {
      const curHaem = Number(actor.system?.conditions?.haemorrhagingLevel) || 0;
      if (curHaem > 0) {
        const nextHaem = Math.max(0, curHaem - Math.max(1, Number(fx.removesHaemorrhagingLevels) || 1));
        turnActorUpd["system.conditions.haemorrhagingLevel"] = nextHaem;
        turnActorUpd["system.conditions.haemorrhaging"] = nextHaem > 0;
        lines.push(`🩸 <b>${esc(item.name)}</b>: −${curHaem - nextHaem} ур. Обескровливания (осталось <b>${nextHaem}</b>).`);
      }
    }

    if (Number(fx.painPerTurn) > 0 && (actor.system?.race === "drukhari" || actor.system?.painActive)) {
      const curPain = Number(actor.system?.fate?.value) || 0;
      const maxPain = Number(actor.system?.fate?.max) || 0;
      const nextPain = maxPain > 0 ? Math.min(maxPain, curPain + Number(fx.painPerTurn)) : (curPain + Number(fx.painPerTurn));
      if (nextPain > curPain) {
        turnActorUpd["system.fate.value"] = nextPain;
        lines.push(`🩸 <b>${esc(item.name)}</b>: +${nextPain - curPain} Очко Боли (${nextPain}${maxPain ? `/${maxPain}` : ""}).`);
      }
    }

    if (Object.keys(turnActorUpd).length > 0 && typeof actor.update === "function") await actor.update(turnActorUpd);

    if (curRounds > 0) {
      const nextRounds = Math.max(0, curRounds - 1);
      if (nextRounds <= 0) {
        if (sys.hasAfterEffect) {
          const afterRes = await triggerDrugAfterEffect(actor, item, { silent: silentAfterEffectChat, rollFn, notify: false });
          for (const r of (afterRes.rolls || [])) { if (!r._mock) rolls.push(r); }
          lines.push(afterRes.skippedByNectar
            ? `⏱ <b>${esc(item.name)}</b>: действие завершилось (Нектар Богов — без пост-эффекта).`
            : `⏱ <b>${esc(item.name)}</b>: действие истекло → <span class="roll-failure">активирован пост-эффект${afterRes.afterEffectMult > 1 ? ` (Интоксикация ×${afterRes.afterEffectMult})` : ""}!</span>`);
        } else {
          if (typeof item.update === "function") await item.update(buildDeactivateDrugPatch(item));
          lines.push(`⏱ <b>${esc(item.name)}</b>: действие завершилось.`);
        }
      } else {
        if (typeof item.update === "function") await item.update({ "system.activeEffect.roundsRemaining": nextRounds });
        lines.push(`💊 <b>${esc(item.name)}</b>: осталось <b>${nextRounds}</b> раунд.`);
      }
    }
  }
  return { lines, rolls };
}

// ── 3. Универсальный движок Ядов (все 40+ ядов, векторы, броня, Контртокс) ──

export async function applyPoisonToActor(actor, item, { owner = null, silent = false, rollFn = null } = {}) {
  const profile = resolvePoisonProfile(item);
  const vecLabels = profile.vectors.map(v => VECTOR_RU[v] || v).join(", ");
  const isOther = owner && owner !== actor;

  if (actor?.type === "vehicle" || actor?.type === "ship") {
    const isAntiVehicle = /(?:metallotoxin|металлотоксин)/i.test(String(item?.name || ""))
      || Boolean(item?.system?.antiVehicle || profile.antiVehicle);
    if (!isAntiVehicle) {
      const targetKind = actor.type === "ship" ? "пустотный корабль" : "технику";
      if (!silent) {
        globalThis.ui?.notifications?.warn?.(`Яд «${item?.name || "Яд"}» не действует на ${targetKind} (неживая цель).`);
      }
      return {
        ok: false,
        blocked: true,
        resisted: true,
        reason: "non-living-vehicle",
        profile,
        rolls: [],
        chatContent: ""
      };
    }
  }

  if (profile.astartesSafe && (actor?.system?.physio?.astartes || actor?.system?.race === "astartes")) {
    const content = `<div class="wh-roll-result"><div class="roll-header">☠️ ${esc(item.name)}</div><div class="roll-outcome"><span class="roll-success">${rollIcon("shield", "#4dffa6")}Физиология Астартес: Мёд действует как алкоголь и даёт Resistance (Poisons) на 1d5 часов.</span></div></div>`;
    await _postChat({ actor: owner || actor, content, silent });
    return { blocked: true, resisted: true, astartesSafe: true, reason: "Физиология Астартес", profile, rolls: [], chatContent: content };
  }

  const vectorCheck = checkPoisonVectorBlocked(actor, profile.vectors, {
    ignoresArmorSealed: profile.ignoresArmorSealed,
    ignoresResistanceTalents: profile.ignoresResistanceTalents
  });
  if (vectorCheck.blocked) {
    const content = `<div class="wh-roll-result">
      <div class="roll-header">☠️ ${esc(item.name)}</div>
      ${isOther ? `<div class="roll-threshold">${rollIcon("target", "#4dffa6")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>` : ""}
      ${vecLabels ? `<div class="roll-threshold">Вектор: <b>${esc(vecLabels)}</b></div>` : ""}
      <div class="roll-outcome"><span class="roll-success">${rollIcon("shield", "#4dffa6")}Яд заблокирован: ${esc(vectorCheck.reason)}</span></div>
    </div>`;
    await _postChat({ actor: owner || actor, content, silent });
    return { blocked: true, resisted: true, reason: vectorCheck.reason, profile, vectorCheck, rolls: [], chatContent: content };
  }

  const charKey = profile.testChar || "t";
  const cObj = actor?.system?.characteristics?.[charKey] || {};
  const charTotal = Number(cObj.total ?? cObj.value ?? cObj.base) || 0;
  const fatiguePen = evaluateFatiguePenalty(actor, charKey).penalty;
  const haemPen = (charKey === "t" && actor?.system?.conditions?.haemorrhaging) ? bloodPenalty(actor.system) : 0;
  const bonusVsPoisons = Number(vectorCheck.bonusMod) || 0;
  const threshold = charTotal + profile.testMod + bonusVsPoisons + fatiguePen + haemPen;

  const testRoll = await _evalRoll("1d100", rollFn);
  const rv = Number(testRoll.total) || 0;
  const ev = evalTest(rv, threshold, testOpts(actor, charKey));
  const abbr = CHARACTERISTICS[charKey]?.abbr ?? charKey.toUpperCase();
  const rolls = [testRoll];

  const modBreakdown = [
    `${esc(abbr)}: <b>${charTotal}</b>`,
    profile.baseTestMod !== 0 ? `${profile.baseTestMod > 0 ? "+" : ""}${profile.baseTestMod} (яд)` : "",
    profile.qualityMod !== 0 ? `${profile.qualityMod > 0 ? "+" : ""}${profile.qualityMod} (кач.)` : "",
    bonusVsPoisons !== 0 ? `+${bonusVsPoisons} (${vectorCheck.countertoxActive ? "Контртокс" : "антидот"})` : "",
    fatiguePen !== 0 ? `😓 ${fatiguePen}` : "",
    haemPen !== 0 ? `🩸 ${haemPen}` : ""
  ].filter(Boolean).join(" ");

  if (ev.success) {
    const content = `<div class="wh-roll-result">
      <div class="roll-header">☠️ Тест против яда — ${esc(item.name)}</div>
      ${isOther ? `<div class="roll-threshold">${rollIcon("target", "#4dffa6")}Цель: <b>${esc(actor.name)}</b> (применил: ${esc(owner.name)})</div>` : ""}
      ${vecLabels ? `<div class="roll-threshold">Вектор: <b>${esc(vecLabels)}</b></div>` : ""}
      ${vectorCheck.reason ? `<div class="roll-threshold"><span class="roll-failure">${esc(vectorCheck.reason)}</span></div>` : ""}
      <div class="roll-threshold">${modBreakdown} → Порог: <b>${threshold}</b></div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      <div class="roll-outcome"><span class="roll-success">${rollIcon("shield", "#4dffa6")}Сопротивление успешно — ${ev.deg} ${_degWord(ev.deg)}! Яд не подействовал.</span></div>
    </div>`;
    await _postChat({ actor: owner || actor, content, rolls, silent });
    return { blocked: false, resisted: true, success: true, deg: ev.deg, threshold, roll: testRoll, profile, vectorCheck, rolls, chatContent: content };
  }

  const actorUpdates = {}, effectLines = [], charDamageApplied = {};
  const chars = actor?.system?.characteristics || {}, corB = Number(actor?.system?.corruptionBonus) || 0;
  let damageTotal = 0, damageFormulaUsed = "", resolvedRounds = 0;

  if (profile.damageFormula) {
    damageFormulaUsed = vectorCheck.countertoxActive ? downgradeDiceForCountertox(profile.damageFormula) : profile.damageFormula;
    const dmgRoll = await _evalRoll(resolveCharFormula(damageFormulaUsed, chars, corB), rollFn);
    rolls.push(dmgRoll);
    damageTotal = Math.max(0, Number(dmgRoll.total) || 0);
    if (damageTotal > 0) {
      Object.assign(actorUpdates, unsoakableWoundDamagePatch(actor.system, damageTotal).updates);
      const locNote = profile.hitLocation ? ` (${esc(profile.hitLocation)})` : "";
      const ctoxNote = vectorCheck.countertoxActive && damageFormulaUsed !== profile.damageFormula
        ? ` <span style="font-size:0.85em;">(Контртокс: ${esc(profile.damageFormula)} → ${esc(damageFormulaUsed)})</span>` : "";
      effectLines.push(`${rollIcon("burst", "#ff6b6b")}Химический урон${locNote}: <b>${esc(damageFormulaUsed)}</b> = <b style="color:#ff7a7a;">${damageTotal}</b> непогл. Ран${ctoxNote}`);
    }
  }

  const cdStats = profile.extraCharDamageStats?.length ? profile.extraCharDamageStats : (profile.charDamageStat ? [profile.charDamageStat] : []);
  if (cdStats.length > 0 && profile.charDamageFormula) {
    const cdFormulaUsed = vectorCheck.countertoxActive ? downgradeDiceForCountertox(profile.charDamageFormula) : profile.charDamageFormula;
    const resolvedCd = resolveCharFormula(cdFormulaUsed, chars, corB);
    for (const stat of cdStats) {
      const cdRoll = await _evalRoll(resolvedCd, rollFn);
      rolls.push(cdRoll);
      const amt = Math.max(0, Number(cdRoll.total) || 0);
      if (amt > 0) {
        const curCd = actorUpdates[`system.charDamage.${stat}`] ?? (Number(actor?.system?.charDamage?.[stat]) || 0);
        actorUpdates[`system.charDamage.${stat}`] = curCd + amt;
        charDamageApplied[stat] = amt;
        effectLines.push(`${rollIcon("burst", "#ffb84d")}Урон в <b>${esc(CHARACTERISTICS[stat]?.abbr ?? stat.toUpperCase())}</b>: <b>${esc(cdFormulaUsed)}</b> = <b style="color:#ff7a6b;">−${amt}</b>`);
      }
    }
  }

  if (profile.grantsCondition) {
    if (profile.bleedingUpgradeHaemorrhaging > 0 && profile.grantsCondition === "bleeding" && actor?.system?.conditions?.bleeding) {
      const nextHaem = (Number(actor.system.conditions?.haemorrhagingLevel) || 0) + profile.bleedingUpgradeHaemorrhaging;
      actorUpdates["system.conditions.haemorrhaging"] = true;
      actorUpdates["system.conditions.haemorrhagingLevel"] = nextHaem;
      effectLines.push(`${rollIcon("blood", "#ff6b6b")}Кровотечение уже активно → +<b>${profile.bleedingUpgradeHaemorrhaging}</b> ур. Обескровливания (итого ${nextHaem})`);
    } else {
      const condDef = CONDITIONS_DEF[profile.grantsCondition];
      let lvl = Number(profile.grantsConditionLevel) || 1;
      if (condDef?.hasLevel && vectorCheck.countertoxActive && lvl > 1) lvl = Math.max(1, Math.floor(lvl / 2));
      actorUpdates[`system.conditions.${profile.grantsCondition}`] = true;
      if (condDef?.hasLevel && condDef.levelField) {
        actorUpdates[`system.conditions.${condDef.levelField}`] = (Number(actor?.system?.conditions?.[condDef.levelField]) || 0) + lvl;
      }
      effectLines.push(`${rollIcon("warn", "#ff6b6b")}Состояние: <b>${esc(condDef?.label || profile.grantsCondition)}</b>${lvl > 1 ? ` (${lvl})` : ""}`);
    }
  }

  const fatGain = profile.fatigueOddDof ? Math.ceil(ev.deg / 2) : (Number(profile.grantsFatigue) || 0);
  if (fatGain > 0) {
    actorUpdates["system.fatigue.value"] = (actorUpdates["system.fatigue.value"] ?? (Number(actor?.system?.fatigue?.value) || 0)) + fatGain;
    actorUpdates["system.conditions.fatigued"] = true;
    actorUpdates["system.conditions.fatiguedLevel"] = (actorUpdates["system.conditions.fatiguedLevel"] ?? (Number(actor?.system?.conditions?.fatiguedLevel) || 0)) + fatGain;
    effectLines.push(`${rollIcon("warn", "#ffb84d")}Усталость: +<b>${fatGain}</b>`);
  }

  const durFormula = extractDurationFormula(profile.duration, profile.note);
  if (durFormula) {
    try {
      const durRoll = await _evalRoll(resolveCharFormula(durFormula, chars, corB), rollFn);
      rolls.push(durRoll);
      const rawRounds = Math.max(1, Number(durRoll.total) || 1);
      resolvedRounds = vectorCheck.countertoxActive ? Math.max(1, Math.floor(rawRounds / 2)) : rawRounds;
      effectLines.push(`⏱ Длительность яда: <b>${resolvedRounds}</b> раунд.${vectorCheck.countertoxActive ? ` (Контртокс ÷2 от ${rawRounds})` : ""}`);
    } catch (e) { console.warn("poison duration roll:", e); }
  }

  if (Object.keys(actorUpdates).length > 0 && typeof actor.update === "function") await actor.update(actorUpdates);

  const content = `<div class="wh-roll-result">
    <div class="roll-header">☠️ Отравление — ${esc(item.name)}</div>
    ${isOther ? `<div class="roll-threshold">${rollIcon("target", "#ff6b6b")}Цель: <b>${esc(actor.name)}</b> (применил: ${esc(owner.name)})</div>` : ""}
    ${vecLabels ? `<div class="roll-threshold">Вектор: <b>${esc(vecLabels)}</b></div>` : ""}
    ${vectorCheck.reason ? `<div class="roll-threshold"><span class="roll-failure">${esc(vectorCheck.reason)}</span></div>` : ""}
    ${vectorCheck.countertoxActive ? `<div class="roll-threshold"><span class="roll-success">🛡️ Контртокс: +20 к тесту, d10→d5, длительность ÷2</span></div>` : ""}
    <div class="roll-threshold">${modBreakdown} → Порог: <b>${threshold}</b></div>
    <div class="roll-dice">Бросок: <b>${rv}</b></div>
    <div class="roll-outcome"><span class="roll-failure">Провал — ${ev.deg} ${_degWord(ev.deg)}!</span></div>
    ${effectLines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    ${profile.note ? `<div class="roll-threshold" style="font-size:0.86em;">${esc(profile.note)}</div>` : ""}
  </div>`;
  await _postChat({ actor: owner || actor, content, rolls, silent });
  return {
    blocked: false, resisted: false, success: false, deg: ev.deg, threshold, roll: testRoll,
    damageTotal, damageFormulaUsed, charDamageApplied, resolvedRounds,
    actorUpdates, profile, vectorCheck, rolls, chatContent: content
  };
}

// ── 4. Жизненный цикл Интоксикации Друкхари (набор, Детокс, сжигание Боли) ──

export function applyDrukhariIntoxicationOnUse(actor, item, { clearDrugIds = null } = {}) {
  const sys = item?.system || {}, fx = sys.specialEffects || {};
  const tb = getActorToughnessBonus(actor), curTox = getActorToxicity(actor);
  const curIntox = intoxEffects(curTox, tb);
  const itemId = item?.id ?? item?._id ?? null;

  if (fx.counteractsDrugs) {
    if (curIntox.fx.detoxBlocked) {
      return {
        handled: true, isDetox: true, detoxBlocked: true, skipStunAfterEffect: false,
        clearedCount: 0, removedTox: 0, prevToxicity: curTox, nextToxicity: curTox,
        intox: curIntox, actorUpdates: {},
        lines: [`<span class="roll-failure">☣ <b>Сбой организма</b> (лишняя Интоксикация ${curIntox.excess} ≥ 5): Детокс НЕ работает!</span>`]
      };
    }
    const activeOther = Array.isArray(clearDrugIds)
      ? clearDrugIds
      : actorItemsArray(actor).filter(i => i?.type === "drug" && (i.id ?? i._id) !== itemId && i !== item && i.system?.activeEffect?.isActive);
    const clearedCount = activeOther.length;
    const removedTox = Math.min(curTox, clearedCount);
    const nextTox = Math.max(0, curTox - removedTox);
    const nextIntox = intoxEffects(nextTox, tb);
    const skipStunAfterEffect = Boolean(sys.drukhari && actor?.system?.race === "drukhari");
    const actorUpdates = {};
    if (nextTox !== curTox) _writeToxicityPatch(actor, actorUpdates, nextTox);

    const lines = [];
    if (removedTox > 0) lines.push(`☣ Интоксикация: <b>${curTox} → ${nextTox}</b> (−${removedTox} за выведенные препараты: ${clearedCount}) · ${esc(nextIntox.tier)}`);
    else if (curTox > 0) lines.push(`☣ Интоксикация: <b>${curTox}</b> (активных препаратов для вывода не было) · ${esc(nextIntox.tier)}`);
    if (skipStunAfterEffect) lines.push(`🛡️ Друкхарийский Детокс: <b>не вызывает Оглушения</b>.`);
    if (curTox > 0 && nextTox === 0 && actor?.system?.race === "drukhari") lines.push(`<span style="font-size:0.86em;">${esc(ZERO_TOXICITY_NOTE)}</span>`);
    return { handled: true, isDetox: true, detoxBlocked: false, skipStunAfterEffect, clearedCount, removedTox, prevToxicity: curTox, nextToxicity: nextTox, intox: nextIntox, actorUpdates, lines };
  }

  const usesIntox = actor?.system?.race === "drukhari" || Boolean(actor?.system?.painActive) || Boolean(sys.drukhari) || Number(sys.toxicity) > 0;
  if (!usesIntox) {
    return { handled: false, isDetox: false, detoxBlocked: false, added: 0, prevToxicity: curTox, nextToxicity: curTox, intox: curIntox, actorUpdates: {}, lines: [] };
  }

  const toxCalc = resolveDrugToxicity(item, actor);
  if (toxCalc.isInstant || toxCalc.totalAdded <= 0) {
    return { handled: true, isDetox: false, detoxBlocked: false, added: 0, toxCalc, prevToxicity: curTox, nextToxicity: curTox, intox: curIntox, actorUpdates: {}, lines: [`☣ Интоксикация: <b>+0</b> (моментальное действие · всего ${curTox})`] };
  }

  const nextTox = curTox + toxCalc.totalAdded;
  const nextIntox = intoxEffects(nextTox, tb);
  const actorUpdates = {};
  _writeToxicityPatch(actor, actorUpdates, nextTox);

  const tierAlerts = [];
  const fatDelta = Math.max(0, (nextIntox.fx.fatigue || 0) - (curIntox.fx.fatigue || 0));
  if (fatDelta > 0) {
    actorUpdates["system.fatigue.value"] = (Number(actor?.system?.fatigue?.value) || 0) + fatDelta;
    actorUpdates["system.conditions.fatigued"] = true;
    actorUpdates["system.conditions.fatiguedLevel"] = (Number(actor?.system?.conditions?.fatiguedLevel) || 0) + fatDelta;
    tierAlerts.push(`+${fatDelta} неснимаемая Усталость`);
  }
  if (nextIntox.fx.poisoned) { actorUpdates["system.conditions.poisoned"] = true; tierAlerts.push("Отравление"); }
  if (nextIntox.fx.detoxBlocked) tierAlerts.push("Детокс заблокирован");
  if (nextIntox.fx.afterEffectMult > 1) tierAlerts.push(`Пост-эффекты ×${nextIntox.fx.afterEffectMult}`);
  if (nextIntox.fx.charMod) tierAlerts.push(`${nextIntox.fx.charMod} ко всем Характеристикам`);
  if (nextIntox.fx.coma) {
    actorUpdates["system.conditions.unconscious"] = true;
    actorUpdates["system.conditions.helpless"] = true;
    tierAlerts.push("КОМА (смерть через 2×T.b ч)");
  }

  const lines = [
    `☣ Интоксикация: <b>${curTox} → ${nextTox}</b> (+${toxCalc.baseToxicity}${toxCalc.escalation > 0 ? ` + ${toxCalc.escalation} наложение` : ""}) · Метаболизм: ${nextIntox.metabolism} · Лишняя: <b>${nextIntox.excess}</b> (${esc(nextIntox.tier)})`
  ];
  if (tierAlerts.length) lines.push(`<span class="roll-failure">⚠️ Эффекты Интоксикации: ${esc(tierAlerts.join(" · "))}</span>`);
  return { handled: true, isDetox: false, detoxBlocked: false, added: toxCalc.totalAdded, toxCalc, prevToxicity: curTox, nextToxicity: nextTox, intox: nextIntox, actorUpdates, lines };
}

export async function burnPainForToxicity(actor, amount = 1, { force = false, silent = false } = {}) {
  const isDrukhari = actor?.system?.race === "drukhari" || Boolean(actor?.system?.painActive);
  if (!isDrukhari) {
    const reason = "Сжигание Очков Боли для вывода Токсичности доступно только Друкхари.";
    if (!silent) globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, reason };
  }
  const curTox = getActorToxicity(actor);
  if (curTox <= 0) {
    const reason = "Токсичность уже равна 0.";
    if (!silent) globalThis.ui?.notifications?.info?.(reason);
    return { ok: false, reason };
  }
  const hasAfterEffectDrug = actorItemsArray(actor).some(
    i => i?.type === "drug" && i.system?.activeEffect?.isActive && i.system?.activeEffect?.isAfterEffect
  );
  if (!hasAfterEffectDrug && !force) {
    const reason = "Сжигать Очки Боли можно, когда препарат прекратил действие и наступил пост-эффект (Shift+клик — принудительно).";
    if (!silent) globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, reason, requiresAfterEffect: true };
  }
  const removeAmt = Math.min(curTox, Math.max(1, Math.floor(Number(amount) || 1)));
  const burn = drukhariBurnPain(removeAmt);
  const curPain = Number(actor?.system?.fate?.value) || 0;
  if (curPain < burn.pain) {
    const reason = `Недостаточно Очков Боли: требуется ${burn.pain}, доступно ${curPain}.`;
    if (!silent) globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, reason, neededPain: burn.pain, currentPain: curPain };
  }
  const nextPain = curPain - burn.pain;
  const nextTox = Math.max(0, curTox - removeAmt);
  const patch = { "system.fate.value": nextPain };
  _writeToxicityPatch(actor, patch, nextTox);
  if (typeof actor.update === "function") await actor.update(patch);

  const nextIntox = intoxEffects(nextTox, getActorToughnessBonus(actor));
  const zeroNote = nextTox === 0 ? ZERO_TOXICITY_NOTE : "";
  const content = `<div class="wh-roll-result">
    <div class="roll-header">🔥 Очищение Болью — ${esc(actor.name)}</div>
    <div class="roll-threshold">Очки Боли: <b>${curPain} → ${nextPain}</b> (−${burn.pain})</div>
    <div class="roll-threshold">☣ Токсичность: <b>${curTox} → ${nextTox}</b> (−${removeAmt}) · Лишняя: <b>${nextIntox.excess}</b> (${esc(nextIntox.tier)})</div>
    ${zeroNote ? `<div class="roll-outcome"><span class="roll-success">${esc(zeroNote)}</span></div>` : ""}
  </div>`;
  await _postChat({ actor, content, silent });
  return { ok: true, painSpent: burn.pain, prevPain: curPain, nextPain, removed: removeAmt, prevToxicity: curTox, nextToxicity: nextTox, intox: nextIntox, zeroNote, patch, chatContent: content };
}

export async function decayActorToxicityDay(actor, days = 1, { silent = false } = {}) {
  const curTox = getActorToxicity(actor);
  if (curTox <= 0) {
    const reason = "Токсичность уже равна 0.";
    if (!silent) globalThis.ui?.notifications?.info?.(reason);
    return { ok: false, reason, prevToxicity: 0, nextToxicity: 0 };
  }
  const removeAmt = Math.min(curTox, Math.max(1, Math.floor(Number(days) || 1)));
  const nextTox = Math.max(0, curTox - removeAmt);
  const patch = {};
  _writeToxicityPatch(actor, patch, nextTox);
  if (typeof actor.update === "function") await actor.update(patch);

  const nextIntox = intoxEffects(nextTox, getActorToughnessBonus(actor));
  const isDrukhari = actor?.system?.race === "drukhari" || Boolean(actor?.system?.painActive);
  const zeroNote = (nextTox === 0 && isDrukhari) ? ZERO_TOXICITY_NOTE : "";
  const content = `<div class="wh-roll-result">
    <div class="roll-header">⏳ Вывод токсинов (сутки) — ${esc(actor.name)}</div>
    <div class="roll-threshold">☣ Токсичность: <b>${curTox} → ${nextTox}</b> (−${removeAmt}) · Лишняя: <b>${nextIntox.excess}</b> (${esc(nextIntox.tier)})</div>
    <div class="roll-threshold" style="font-size:0.85em;">${esc(DETOX.decay)}</div>
    ${zeroNote ? `<div class="roll-outcome"><span class="roll-success">${esc(zeroNote)}</span></div>` : ""}
  </div>`;
  await _postChat({ actor, content, silent });
  return { ok: true, removed: removeAmt, prevToxicity: curTox, nextToxicity: nextTox, intox: nextIntox, zeroNote, patch, chatContent: content };
}

export { PAIN_PER_TOXICITY };
