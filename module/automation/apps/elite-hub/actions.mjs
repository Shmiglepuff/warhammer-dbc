// module/automation/apps/elite-hub/actions.mjs
// Мутации состояния двигателей Элитных Архетипов (стадия, счётчики, тумблеры, списки, траты) с проверками прав.

import { inOwnerTurn } from "../../../helpers/document-turn.mjs";
import { esc, clamp, postChatCard, hasActorTalentMatching } from "../../core/utils.mjs";
import { canEditActor, actorInstanceKey } from "../../core/actor-access.mjs";
import { addAblativeLayer } from "../../combat/ablative-undo.mjs";
import { resolveEngineDef } from "./definitions.mjs";
import {
  computeEngineCaps,
  getEngineState,
  mutateEngineCounter,
  saveEngineState
} from "./state.mjs";

/**
 * Изменить Стадию Пакта (0..5) и сохранить флаг.
 */
export async function setEngineStage(actor, engineKey, stage) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const nextStage = def.hasStages ? clamp(Math.trunc(Number(stage) || 0), 0, def.maxStage ?? 5) : 0;
  const nextCaps = computeEngineCaps(def, actor, nextStage);
  const nextCounters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(nextCaps[cDef.capKey]) || 0);
    nextCounters[cDef.key] = clamp(cur.counters[cDef.key] ?? 0, 0, cap);
  }
  const nextToggles = { ...(cur.toggles || {}) };
  for (const tDef of (def.toggles || [])) {
    if ((Number(tDef.minStage) || 0) > nextStage) {
      nextToggles[tDef.key] = false;
    }
  }
  const nextState = { ...cur, stage: nextStage, caps: nextCaps, counters: nextCounters, toggles: nextToggles };
  return saveEngineState(actor, def, nextState);
}

/**
 * Изменить счётчик двигателя на delta (или задать точное значение при exact = true) и сохранить флаг.
 */
export async function updateEngineCounter(actor, engineKey, counterKey, delta, { exact = false } = {}) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения ресурсов «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cDef = def.counters.find(c => c.key === counterKey);
  if (!cDef) return null;
  const cur = getEngineState(actor, def.key);
  const cap = Math.max(0, Number(cur.caps[cDef.capKey]) || 0);
  const effDelta = exact ? ((Number(delta) || 0) - (cur.counters[counterKey] || 0)) : (Number(delta) || 0);
  const nextState = mutateEngineCounter(cur, counterKey, effDelta, cap);
  return saveEngineState(actor, def, nextState);
}

/**
 * Сбросить счётчики двигателя (combat/scene reset: "max" → кап, "zero" → 0).
 */
export async function resetEngineState(actor, engineKey) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для сброса «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const nextCounters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(cur.caps[cDef.capKey]) || 0);
    nextCounters[cDef.key] = cDef.resetTo === "keep"
      ? clamp(cur.counters[cDef.key] ?? 0, 0, cap)
      : (typeof cDef.resetTo === "number"
        ? clamp(cDef.resetTo, 0, cap)
        : (cDef.resetTo === "max" ? cap : 0));
  }
  const nextToggles = {};
  for (const tDef of (def.toggles || [])) {
    nextToggles[tDef.key] = false;
  }
  const nextState = { ...cur, counters: nextCounters, toggles: nextToggles };
  return saveEngineState(actor, def, nextState);
}

/**
 * Переключить тумблер двигателя (Грозная Форма / Триангуляция Ствола / Заряд на Казнь).
 */
export async function toggleEngineFlag(actor, engineKey, toggleKey, explicitValue) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const tDef = (def.toggles || []).find(t => t.key === toggleKey);
  if (!tDef) return null;
  const cur = getEngineState(actor, def.key);
  if (def.hasStages && (tDef.minStage || 0) > cur.stage) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: «${tDef.label}» доступно со Стадии Пакта ${tDef.minStage}.`);
    return { ok: false, reason: "stage-too-low", requiredStage: tDef.minStage, state: cur };
  }
  const nextVal = explicitValue !== undefined ? Boolean(explicitValue) : !cur.toggles[toggleKey];
  const nextState = { ...cur, toggles: { ...cur.toggles, [toggleKey]: nextVal } };
  await saveEngineState(actor, def, nextState);
  return { ok: true, value: nextVal, state: nextState };
}

/**
 * Добавить запись в список двигателя (Заклятые Враги до 8, Отмеченная Добыча, Приговор Казни).
 */
export async function addEngineListEntry(actor, engineKey, listKey, rawText) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для редактирования списка «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const lDef = (def.lists || []).find(l => l.key === listKey);
  if (!lDef) return { ok: false, reason: "unknown-list" };
  const text = String(rawText ?? "").trim();
  if (!text) return { ok: false, reason: "empty" };
  const cur = getEngineState(actor, def.key);
  const existing = cur.lists[listKey] || [];
  if (existing.length >= (lDef.max || 8)) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: достигнут лимит «${lDef.label}» (${lDef.max}).`);
    return { ok: false, reason: "list-full", max: lDef.max, state: cur };
  }
  if (existing.some(e => e.toLowerCase() === text.toLowerCase())) {
    return { ok: false, reason: "duplicate", state: cur };
  }
  const nextState = {
    ...cur,
    lists: { ...cur.lists, [listKey]: [...existing, text] }
  };
  await saveEngineState(actor, def, nextState);
  return { ok: true, entry: text, state: nextState };
}

/**
 * Удалить запись из списка двигателя по индексу.
 */
export async function removeEngineListEntry(actor, engineKey, listKey, index) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для редактирования списка «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const existing = cur.lists[listKey] || [];
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= existing.length) {
    return { ok: false, reason: "out-of-range", state: cur };
  }
  const nextList = existing.filter((_, i) => i !== idx);
  const nextState = {
    ...cur,
    lists: { ...cur.lists, [listKey]: nextList }
  };
  await saveEngineState(actor, def, nextState);
  return { ok: true, state: nextState };
}

/**
 * Собрать уникальных кандидатов для точечного эффекта (отмеченные цели → выделенные токены → сам актор).
 */
function resolveSpendTargets(actor) {
  const targetTokens = [...(globalThis.game?.user?.targets ?? [])];
  const fallbackTokens = targetTokens.length ? targetTokens : [...(globalThis.canvas?.tokens?.controlled ?? [])];
  const recipients = fallbackTokens
    .map(t => t?.actor ?? t?.document?.actor)
    .filter(Boolean);
  if (!recipients.length) return [actor];
  return [...new Map(recipients.map(a => [actorInstanceKey(a) || a, a])).values()];
}

/**
 * Выполнить трату ресурса двигателя:
 * проверяет права, Стадию Пакта, целевую доступность (до списания заряда) и достаточность ресурса(ов),
 * списывает, сохраняет флаг `warhammer-dbc.eliteEngines.<key>` и публикует экранированную карточку в чат.
 */
export async function spendEngineAction(actor, engineKey, spendIndex, opts = {}) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для траты ресурсов «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  return inOwnerTurn(actor, "eliteSpend", () => spendInTurn(actor, def, spendIndex, opts));
}

async function spendInTurn(actor, def, spendIndex, opts) {
  const spend = def.spends?.[spendIndex];
  if (!spend) return { ok: false, reason: "unknown-spend" };

  const cur = getEngineState(actor, def.key);
  if (spend.requireTalent?.matcher && !hasActorTalentMatching(actor, spend.requireTalent.matcher)) {
    const reqLbl = spend.requireTalent.label || "требуемый талант";
    globalThis.ui?.notifications?.warn?.(`${def.name}: «${spend.name}» требует талант «${reqLbl}».`);
    return { ok: false, reason: "missing-talent", requiredTalent: reqLbl, state: cur };
  }
  const reqStage = Number(spend.minStage) || 0;
  if (def.hasStages && cur.stage < reqStage) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: «${spend.name}» требует Стадию Пакта ${reqStage} (текущая: ${cur.stage}).`);
    return { ok: false, reason: "stage-too-low", requiredStage: reqStage, currentStage: cur.stage, state: cur };
  }

  const minReqs = spend.minCounter && typeof spend.minCounter === "object" ? Object.entries(spend.minCounter) : [];
  for (const [mk, mv] of minReqs) {
    const mNeed = Math.max(0, Number(mv) || 0);
    const mAvail = Number(cur.counters[mk]) || 0;
    if (mAvail < mNeed) {
      const mDef = def.counters.find(c => c.key === mk);
      globalThis.ui?.notifications?.warn?.(`${def.name}: «${spend.name}» требует «${mDef?.label || mk}» не ниже ${mNeed} (сейчас: ${mAvail}).`);
      return {
        ok: false,
        reason: "counter-too-low",
        counter: mk,
        required: mNeed,
        available: mAvail,
        state: cur
      };
    }
  }

  const counterKey = spend.counter || def.primaryCounter;
  const counterDef = def.counters.find(c => c.key === counterKey) || def.counters[0];
  const cost = spend.cost != null ? Math.max(0, Number(spend.cost) || 0) : 1;
  const available = Number(cur.counters[counterKey]) || 0;

  if (cost > 0 && available < cost) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: недостаточно «${counterDef?.label || counterKey}» (нужно ${cost}, есть ${available}).`);
    return {
      ok: false,
      reason: "insufficient-resource",
      counter: counterKey,
      required: cost,
      available,
      state: cur
    };
  }

  const extraCosts = spend.extraCost && typeof spend.extraCost === "object" ? Object.entries(spend.extraCost) : [];
  for (const [ek, ev] of extraCosts) {
    const eNeed = Math.max(0, Number(ev) || 0);
    const eAvail = Number(cur.counters[ek]) || 0;
    if (eAvail < eNeed) {
      const eDef = def.counters.find(c => c.key === ek);
      globalThis.ui?.notifications?.warn?.(`${def.name}: недостаточно «${eDef?.label || ek}» (нужно ${eNeed}, есть ${eAvail}).`);
      return {
        ok: false,
        reason: "insufficient-resource",
        counter: ek,
        required: eNeed,
        available: eAvail,
        state: cur
      };
    }
  }

  // Предварительная проверка целей для эффектов Аблативных Ран (до списания заряда и не более 1 цели за 1 Инъекцию).
  let ablativePlan = null;
  if (spend.fx?.addAblativeFromCap) {
    const amount = Math.max(0, Number(cur.caps?.[spend.fx.addAblativeFromCap]) || 0);
    if (amount > 0) {
      const uniqueTargets = resolveSpendTargets(actor);
      const editableTargets = uniqueTargets.filter(t => canEditActor(t));
      if (!editableTargets.length) {
        globalThis.ui?.notifications?.warn?.(
          `${def.name}: нет доступной для редактирования цели для «${spend.name}» — заряд не потрачен.`
        );
        return {
          ok: false,
          reason: "no-editable-target",
          state: cur
        };
      }
      ablativePlan = {
        amount,
        target: editableTargets[0],
        extraSkippedCount: editableTargets.length - 1,
        label: spend.fx.ablativeLabel || spend.name
      };
    }
  }

  const capMain = Number(cur.caps[counterDef?.capKey]) || 0;
  let nextState = cost > 0 ? mutateEngineCounter(cur, counterKey, -cost, capMain) : cur;
  // Общая Жажда и трата вместо ОБ имеют разные лимиты, но одну запись раунда.
  if (counterKey === "thirst" && cost && globalThis.game?.combat?.started) {
    const round = `${game.combat.id}:${game.combat.round}`;
    const prior = cur.thirstSpent?.round === round ? cur.thirstSpent : {};
    const total = (Number(prior.total) || 0) + cost;
    const infamy = (Number(prior.infamy) || 0) + (spend.id === "thirst-as-infamy" ? cost : 0);
    if (total > cur.caps.thirstPerRound || infamy > cur.caps.thirstAsInfamy) {
      globalThis.ui?.notifications?.warn?.("Лимит расхода Жажды в этом раунде исчерпан.");
      return { ok: false, reason: "round-limit", state: cur };
    }
    nextState.thirstSpent = { round, total, infamy };
  }
  const costParts = cost > 0 ? [`−${cost} ${counterDef?.label || counterKey} (${nextState.counters[counterKey]}/${capMain})`] : ["Тактическое действие"];

  for (const [ek, ev] of extraCosts) {
    const eNeed = Math.max(0, Number(ev) || 0);
    const eDef = def.counters.find(c => c.key === ek);
    const eCap = Number(cur.caps[eDef?.capKey]) || 0;
    nextState = mutateEngineCounter(nextState, ek, -eNeed, eCap);
    costParts.push(`−${eNeed} ${eDef?.label || ek} (${nextState.counters[ek]}/${eCap})`);
  }

  const effects = [];
  if (spend.fx?.setToggle) {
    const tk = spend.fx.setToggle.key;
    const tv = Boolean(spend.fx.setToggle.value);
    nextState = { ...nextState, toggles: { ...nextState.toggles, [tk]: tv } };
    const tDef = (def.toggles || []).find(t => t.key === tk);
    effects.push(`${tDef?.label || tk}: ${tv ? "активно" : "отключено"}`);
  }
  if (spend.fx?.adjustCounter) {
    const ak = spend.fx.adjustCounter.key;
    const ad = Number(spend.fx.adjustCounter.delta) || 0;
    const aDef = def.counters.find(c => c.key === ak);
    if (aDef && ad !== 0) {
      const aCap = Number(cur.caps[aDef.capKey]) || 0;
      const before = Number(nextState.counters[ak]) || 0;
      nextState = mutateEngineCounter(nextState, ak, ad, aCap);
      const after = Number(nextState.counters[ak]) || 0;
      effects.push(`${aDef.label}: ${before} → ${after}/${aCap}`);
    }
  }
  if (spend.fx?.clearAllFatigue) {
    const curFatigue = Number(actor.system?.fatigue?.value) || 0;
    if (curFatigue > 0 && typeof actor.update === "function") {
      await actor.update({ "system.fatigue.value": 0 });
      effects.push(`Усталость снята: ${curFatigue} → 0`);
    } else if (curFatigue > 0) {
      effects.push(`Усталость к снятию: ${curFatigue} → 0`);
    }
  }
  if (ablativePlan) {
    await addAblativeLayer(ablativePlan.target, {
      label: ablativePlan.label,
      value: ablativePlan.amount,
      source: def.slug || "maester"
    });
    const targetName = ablativePlan.target.name || "Цель";
    effects.push(`${ablativePlan.label} (+${ablativePlan.amount} Аблативных Ран): ${targetName}`);
    if (ablativePlan.extraSkippedCount > 0) {
      effects.push(`1 заряд действует на 1 цель (остальные ${ablativePlan.extraSkippedCount} не затронуты)`);
    }
  }

  await saveEngineState(actor, def, nextState);

  const lines = [esc(spend.text)];
  if (Array.isArray(opts?.extraLines)) {
    for (const item of opts.extraLines) {
      if (!item) continue;
      if (typeof item === "string") lines.push(esc(item));
      else if (item.label && item.text) lines.push(`<strong>${esc(item.label)}:</strong> ${esc(item.text)}`);
    }
  }
  for (const eff of effects) {
    lines.push(`<strong>Эффект:</strong> ${esc(eff)}`);
  }

  const titleSuffix = opts?.titleSuffix ? ` — ${opts.titleSuffix}` : "";
  await postChatCard({
    actor,
    title: `${def.name}: ${spend.name}${titleSuffix}`,
    subtitle: def.hasStages ? `${esc(def.god)} · Стадия Пакта ${nextState.stage}` : esc(def.god),
    lines,
    footer: esc(costParts.join(" · ")),
    cls: `wda-theme-${def.theme || "chaos"}`
  });

  return {
    ok: true,
    state: nextState,
    spend,
    cost,
    counter: counterKey,
    effects
  };
}
