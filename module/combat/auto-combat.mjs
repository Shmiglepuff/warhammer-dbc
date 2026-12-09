// module/combat/auto-combat.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Боевой Режиссёр / Автоматизация боя Warhammer DBC:
//   • Авто-учёт ОД (2 Полудействия) и Реакций (1+, Step Aside / Wall of Steel)
//   • Живая связка Карточка Атаки ↔ Защита (Уклонение/Парирование) ↔ Урон
//   • Кнопка «⚡ Авто-резолв» (1 клик: выбор лучшей защиты цели → бросок → урон)
//   • Авто-применение оставшихся попаданий после защиты (настраиваемо)
//   • «⚡ Быстрая атака» (Shift+Клик / иконка молнии без лишних диалогов)
//   • Авто-фокус токена на его ходе + авто-отметка павших врагов
// ═════════════════════════════════════════════════════════════════════════════

import { MELEE_STANCES } from "../constants/combat.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "./weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries, effectiveRange, effectiveClip } from "./weapon-mods.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { talentAttackContext } from "../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "./command.mjs";
import { computeAimBonus, computeTargetAttackModifiers } from "./target-modifiers.mjs";
import { vehicleTargetAttackMods } from "./vehicle-defense.mjs";
import { _performDodge, _performParry } from "./defense.mjs";
import { _executeAttackRoll } from "./attack.mjs";
import { applyDamageToToken, damageCandidates } from "./damage.mjs";
import { _performSwerve } from "./vehicle.mjs";
import { validateAttackResolution, sendGmRequest, registerGmRequestHandler, installGmRelay } from "../helpers/socket-auth.mjs";
import {
  calcDetailedReactions,
  spendTypedReaction,
  resetTypedReactions,
  chooseAccurateBestDefense,
  evaluateFatiguePenalty
} from "../automation/combat/reaction-tracker.mjs";
import { getSetting, setFlag } from "../automation/core/utils.mjs";

const NS = "warhammer-dbc";

// ── Чистая логика (покрыта автотестами) ───────────────────────────────────────

const ELDAR_AGILITY_RE = /Eldar Agility|Эльдарская Ловкость/i;
const ACROBATIC_MASTERY_RE = /Acrobatic Mastery|Акробатическое Мастерство/i;

/** Подсчитать ранги повторяемого таланта «Eldar Agility / Эльдарская Ловкость» (макс. 3). */
export function eldarAgilityRanks(actor) {
  const raw = actor?.items;
  const items = !raw ? [] : (Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]));
  let total = 0;
  for (const i of items) {
    if (!i || (i.type !== "talent" && i.type !== "ability")) continue;
    const nm = String(i.name || "");
    if (!ELDAR_AGILITY_RE.test(nm)) continue;
    const fromField = Number(i.system?.rating ?? i.system?.rank ?? i.system?.count);
    const fromName = Number(nm.match(/(?:\(|[×x]\s*)(\d+)\)?/i)?.[1]);
    total += Math.max(
      1,
      (Number.isFinite(fromField) && fromField > 0)
        ? Math.floor(fromField)
        : ((Number.isFinite(fromName) && fromName > 0) ? Math.floor(fromName) : 1)
    );
  }
  return Math.min(3, total);
}

/**
 * Максимум полудействий (ОД) на начало хода (стр. 31, 36, 43; Ответвления #2783; Эльдарская Ловкость):
 *  • База: 2 ОД (Pinned → 1, Stunned/Unconscious → 0).
 *  • Арлекин (Acrobatic Mastery): +1 ОД.
 *  • Талант Eldar Agility / Эльдарская Ловкость: +1 ОД за ранг (до 3×).
 */
export function calcMaxAP(actor) {
  const c = actor?.system?.conditions || {};
  if (c.unconscious || c.stunned) return 0;
  if (c.pinned) return 1;
  const sys = actor?.system || {};
  const raw = actor?.items;
  const items = !raw ? [] : (Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]));
  const hasAcrobatic = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => i?.type === "trait" && ACROBATIC_MASTERY_RE.test(String(i.name || "")));
  return 2 + (hasAcrobatic ? 1 : 0) + eldarAgilityRanks(actor);
}

/** Максимум Реакций на Раунд: база 1, +1 Step Aside, +1 Wall of Steel, +элитные (стр. 33, 66). */
export function calcMaxReactions(actor) {
  return calcDetailedReactions(actor).total;
}

/** Стоимость атаки в полудействиях (ОД): 0 свободная, 1 полудействие, 2 полное действие. */
export function actionCostForRof(rofMode, { isSwift = false, isLightning = false } = {}) {
  if (rofMode === "free") return 0;
  if (isSwift || isLightning) return 2;
  if (["charge", "allout", "fullatk", "full", "wideFull", "suppression", "suppressive"].includes(rofMode)) return 2;
  return 1;
}

/** Оставшиеся попадания после отмены первых `evaded` попаданий защитой. */
export function computeRemainingHits(allHits = [], evaded = 0) {
  const total = Array.isArray(allHits) ? allHits.length : 0;
  const ev = Math.max(0, Math.min(total, Number(evaded) || 0));
  return {
    total,
    evaded: ev,
    remaining: Array.isArray(allHits) ? allHits.slice(ev) : []
  };
}

/**
 * Автоматически выбирает лучший способ защиты для цели ("parry" | "dodge" | "swerve" | null)
 * по эффективному порогу (с учётом запретов, Размеров, полей, усталости, талантов и Баланса оружия).
 */
export function chooseBestDefense(actor, opts = {}) {
  return chooseAccurateBestDefense(actor, opts).pick;
}

// ── Боевой бюджет ОД / Реакций в Combatant ───────────────────────────────────

export function getCombatantForActor(actor) {
  const combat = game.combat;
  if (!combat?.started || !actor) return null;
  const tokId = actor.token?.id || actor.getActiveTokens?.()[0]?.id || "";
  if (tokId) {
    const byTok = combat.combatants.find(c => c.tokenId === tokId);
    if (byTok) return byTok;
  }
  return combat.combatants.find(c => c.actorId === actor.id) || null;
}

export function getTurnBudget(combatant) {
  const actor = combatant?.actor;
  const apMax = calcMaxAP(actor);
  const maxTyped = calcDetailedReactions(actor);
  const reactMax = maxTyped.total;
  const saved = combatant?.getFlag?.(NS, "turnBudget");
  if (!saved) {
    return {
      ap: apMax,
      apMax,
      react: reactMax,
      reactMax,
      typed: { base: maxTyped.base, evadeOnly: maxTyped.evadeOnly || 0, dodgeOnly: maxTyped.dodgeOnly, parryOnly: maxTyped.parryOnly, painOnly: maxTyped.painOnly || 0 }
    };
  }
  const typed = saved.typed
    ? {
        base: Math.max(0, Math.min(maxTyped.base, Number(saved.typed.base ?? maxTyped.base))),
        evadeOnly: Math.max(0, Math.min(maxTyped.evadeOnly || 0, Number(saved.typed.evadeOnly ?? (maxTyped.evadeOnly || 0)))),
        dodgeOnly: Math.max(0, Math.min(maxTyped.dodgeOnly, Number(saved.typed.dodgeOnly ?? maxTyped.dodgeOnly))),
        parryOnly: Math.max(0, Math.min(maxTyped.parryOnly, Number(saved.typed.parryOnly ?? maxTyped.parryOnly))),
        painOnly: Math.max(0, Math.min(maxTyped.painOnly || 0, Number(saved.typed.painOnly ?? (maxTyped.painOnly || 0))))
      }
    : { base: maxTyped.base, evadeOnly: maxTyped.evadeOnly || 0, dodgeOnly: maxTyped.dodgeOnly, parryOnly: maxTyped.parryOnly, painOnly: maxTyped.painOnly || 0 };
  const react = saved.typed
    ? (typed.base + (typed.evadeOnly || 0) + typed.dodgeOnly + typed.parryOnly + (typed.painOnly || 0))
    : Math.max(0, Math.min(reactMax, Number(saved.react ?? reactMax)));
  return {
    ap: Math.max(0, Math.min(apMax, Number(saved.ap ?? apMax))),
    apMax,
    react,
    reactMax,
    typed
  };
}

export async function setTurnBudget(combatant, patch) {
  if (!combatant) return null;
  const cur = getTurnBudget(combatant);
  const next = { ...cur, ...patch };
  if (patch && patch.react !== undefined && patch.typed === undefined && next.typed) {
    const maxTyped = calcDetailedReactions(combatant.actor);
    const maxTotal = maxTyped.total;
    const rawTarget = Math.max(0, Math.floor(Number(patch.react) || 0));
    const desired = maxTotal > 0 ? Math.min(maxTotal, rawTarget) : rawTarget;
    const t = {
      base: Math.max(0, Math.floor(Number(cur.typed?.base) || 0)),
      evadeOnly: Math.max(0, Math.floor(Number(cur.typed?.evadeOnly) || 0)),
      dodgeOnly: Math.max(0, Math.floor(Number(cur.typed?.dodgeOnly) || 0)),
      parryOnly: Math.max(0, Math.floor(Number(cur.typed?.parryOnly) || 0)),
      painOnly: Math.max(0, Math.floor(Number(cur.typed?.painOnly) || 0))
    };
    let curTotal = t.base + t.evadeOnly + t.dodgeOnly + t.parryOnly + t.painOnly;
    if (desired < curTotal) {
      let drop = curTotal - desired;
      for (const k of ["painOnly", "parryOnly", "dodgeOnly", "evadeOnly", "base"]) {
        const take = Math.min(t[k], drop);
        t[k] -= take;
        drop -= take;
        if (drop <= 0) break;
      }
    } else if (desired > curTotal) {
      let add = desired - curTotal;
      for (const k of ["base", "evadeOnly", "dodgeOnly", "parryOnly", "painOnly"]) {
        const room = Math.max(0, (maxTyped[k] || 0) - t[k]);
        const give = Math.min(room, add);
        t[k] += give;
        add -= give;
        if (add <= 0) break;
      }
      if (add > 0 && maxTotal === 0) t.base += add;
    }
    next.typed = t;
  }
  if (next.typed) {
    next.typed = {
      base: Math.max(0, Math.floor(Number(next.typed.base) || 0)),
      evadeOnly: Math.max(0, Math.floor(Number(next.typed.evadeOnly) || 0)),
      dodgeOnly: Math.max(0, Math.floor(Number(next.typed.dodgeOnly) || 0)),
      parryOnly: Math.max(0, Math.floor(Number(next.typed.parryOnly) || 0)),
      painOnly: Math.max(0, Math.floor(Number(next.typed.painOnly) || 0))
    };
    next.react = next.typed.base + next.typed.evadeOnly + next.typed.dodgeOnly + next.typed.parryOnly + next.typed.painOnly;
  }
  if (combatant.isOwner || game.user.isGM) {
    await combatant.setFlag(NS, "turnBudget", next);
    if (patch && (patch.react !== undefined || patch.typed !== undefined) && next.typed) {
      const syncedPool = { ...next.typed, total: next.react };
      await setFlag(combatant, NS, "typedReactions", syncedPool);
      if (combatant.actor && (combatant.actor.isOwner || game.user.isGM)) {
        await setFlag(combatant.actor, NS, "typedReactions", syncedPool);
      }
    }
  }
  return next;
}

export async function resetTurnBudget(combatant) {
  if (!combatant?.actor) return null;
  const apMax = calcMaxAP(combatant.actor);
  const maxTyped = calcDetailedReactions(combatant.actor);
  const typed = { base: maxTyped.base, evadeOnly: maxTyped.evadeOnly || 0, dodgeOnly: maxTyped.dodgeOnly, parryOnly: maxTyped.parryOnly, painOnly: maxTyped.painOnly || 0 };
  const next = { ap: apMax, apMax, react: maxTyped.total, reactMax: maxTyped.total, typed };
  if (combatant.isOwner || game.user.isGM) {
    await combatant.setFlag(NS, "turnBudget", next);
    await resetTypedReactions(combatant.actor, combatant);
  }
  return next;
}

const _suppressAPActors = new Map();

/** Выполнить колбэк без списания ОД для указанного актора (переброс за Судьбу и т.п.). */
export async function runWithoutAPSpend(actor, fn) {
  const key = actor?.uuid || actor?.id || "__any__";
  _suppressAPActors.set(key, (_suppressAPActors.get(key) || 0) + 1);
  try {
    return await fn();
  } finally {
    const left = (_suppressAPActors.get(key) || 1) - 1;
    if (left <= 0) _suppressAPActors.delete(key);
    else _suppressAPActors.set(key, left);
  }
}

export async function spendAP(actor, cost = 1) {
  const key = actor?.uuid || actor?.id || "__any__";
  if ((_suppressAPActors.get(key) || 0) > 0) return null;
  const c = getCombatantForActor(actor);
  if (!c || cost <= 0) return null;
  const b = getTurnBudget(c);
  const nextAp = Math.max(0, b.ap - cost);
  if (b.ap < cost) {
    ui.notifications?.warn(`${actor.name}: недостаточно ОД (было ${b.ap}, нужно ${cost}) — учтено до 0.`);
  }
  return setTurnBudget(c, { ap: nextAp });
}

export async function spendReaction(actor, cost = 1, kind = "other") {
  const c = getCombatantForActor(actor);
  if (!c || cost <= 0) return null;
  const b = getTurnBudget(c);
  let typed = { ...(b.typed || calcDetailedReactions(actor)) };
  let nextReact = b.react;
  const steps = Math.max(1, Math.floor(Number(cost) || 1));
  const typedEnabled = Boolean(getSetting("enableTypedReactions", true));

  if (typedEnabled) {
    for (let i = 0; i < steps; i++) {
      const res = spendTypedReaction(typed, kind);
      if (!res.ok) {
        ui.notifications?.warn(`${actor.name}: ${res.reason}`);
        break;
      }
      typed = { base: res.nextPool.base, evadeOnly: res.nextPool.evadeOnly || 0, dodgeOnly: res.nextPool.dodgeOnly, parryOnly: res.nextPool.parryOnly, painOnly: res.nextPool.painOnly || 0 };
      nextReact = res.nextPool.total;
    }
  } else {
    if (b.react < steps) {
      ui.notifications?.warn(`${actor.name}: Реакции на этот Раунд уже потрачены (0/${b.reactMax}).`);
    }
    let rem = steps;
    const order = kind === "dodge" ? ["dodgeOnly", "evadeOnly", "base", "parryOnly"]
      : kind === "parry" ? ["parryOnly", "evadeOnly", "base", "dodgeOnly"]
      : kind === "pain" ? ["painOnly", "base"]
      : ["base", "evadeOnly", "dodgeOnly", "parryOnly"];
    for (const slot of order) {
      const take = Math.min(typed[slot] || 0, rem);
      typed[slot] = (typed[slot] || 0) - take;
      rem -= take;
      if (rem <= 0) break;
    }
    nextReact = typed.base + (typed.evadeOnly || 0) + typed.dodgeOnly + typed.parryOnly + (typed.painOnly || 0);
  }

  const updated = await setTurnBudget(c, { react: nextReact, typed });
  const syncedPool = { ...typed, total: nextReact };
  if (c.isOwner || game.user.isGM) {
    await setFlag(c, NS, "typedReactions", syncedPool);
  }
  if (actor && (actor.isOwner || game.user.isGM)) {
    await setFlag(actor, NS, "typedReactions", syncedPool);
  }
  return updated;
}

// ── Авто-отметка павших врагов ────────────────────────────────────────────────

export async function maybeMarkDefeated(actor, { diedFromCrit = false } = {}) {
  try {
    if (!game.settings.get(NS, "autoMarkDefeated")) return false;
  } catch (e) { return false; }
  if (!actor || (!game.user.isGM && !actor.isOwner)) return false;

  const isMinorDead = !!actor.system?.minorNpc && (Number(actor.system?.wounds?.value) || 0) <= 0;
  const isHordeBroken = actor.type === "horde" && (() => {
    const start = Number(actor.system?.magnitude?.start) || 0;
    const cur = Number(actor.system?.magnitude?.value) || 0;
    return !actor.system?.immuneFear && start > 0 && cur <= Math.floor(start * 0.25);
  })();
  if (!diedFromCrit && !isMinorDead && !isHordeBroken) return false;

  const cb = getCombatantForActor(actor);
  if (cb && !cb.defeated && game.user.isGM) {
    await cb.update({ defeated: true });
  }
  if (!actor.statuses?.has?.("dead")) {
    try { await actor.toggleStatusEffect?.("dead", { active: true, overlay: true }); } catch (e) { console.warn("warhammer-dbc | markDefeated status:", e); }
  }
  return true;
}

// ── Связка Карточки Атаки ↔ Защита ↔ Авто-применение урона ────────────────────

export function isAutoCombatResolveOn() {
  try { return !!game.settings.get(NS, "autoCombatResolve"); } catch (e) { return true; }
}

/** Обновить флаг резолюции на сообщении атаки (с поддержкой ретрансляции от игрока ГМу). */
export async function saveAttackResolution(message, resolution) {
  if (!message) return;
  if (message.isAuthor || game.user.isGM) {
    await message.setFlag(NS, "resolution", resolution);
    return;
  }
  if (game.users.activeGM) {
    await sendGmRequest("whAttackResolution", { messageId: message.id, resolution });
  }
}

/** Парсинг массива попаданий из HTML карточки атаки. */
export function extractAttackHits(message, dmgFromDataset) {
  if (!message?.content) return [];
  const doc = new DOMParser().parseFromString(message.content, "text/html");
  return [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn")].map(b => dmgFromDataset(b.dataset));
}

/**
 * Вызывается после броска Уклонения / Парирования / Виража с карточки атаки:
 * списывает Реакцию, обновляет статус карточки атаки и (если включён авто-резолв)
 * сразу применяет оставшиеся неотбитые попадания к защищающемуся.
 */
export async function handleDefenseFromCard(message, defender, defResult, dmgFromDataset, kind = "other") {
  if (!defender || !defResult) return;
  const inferredKind = (kind && kind !== "other")
    ? kind
    : (/Уклонен/i.test(defResult.verb || "") ? "dodge" : (/Парирован/i.test(defResult.verb || "") ? "parry" : "other"));
  await spendReaction(defender, 1, inferredKind);

  const hits = extractAttackHits(message, dmgFromDataset);
  const { total, evaded, remaining } = computeRemainingHits(hits, defResult.evaded || 0);
  const autoApply = isAutoCombatResolveOn() && remaining.length > 0;

  const storedUuids = message?.getFlag?.(NS, "targets") || [];
  const storedDocs = storedUuids.map(u => fromUuidSync(u)).filter(Boolean);
  const matchedDoc = storedDocs.find(d => d?.actor === defender)
    || (defender.token?.uuid ? storedDocs.find(d => d?.uuid === defender.token.uuid) : null)
    || (!defender.token ? storedDocs.find(d => d?.actor?.id === defender.id) : null)
    || null;
  const targetTok = matchedDoc?.object
    || defender.token?.object
    || defender.getActiveTokens?.()[0]
    || damageCandidates(storedUuids)[0];
  const targetKey = matchedDoc?.uuid || targetTok?.document?.uuid || defender.token?.uuid || defender.uuid || defender.id;

  const prevRes = message?.getFlag?.(NS, "resolution");
  const byTarget = (prevRes?.byTarget && typeof prevRes.byTarget === "object")
    ? { ...prevRes.byTarget }
    : {};
  const targetEntry = {
    defenderName: defender.name,
    defenderId: defender.id,
    defenderUuid: defender.uuid || "",
    defenderTokenUuid: matchedDoc?.uuid || defender.token?.uuid || "",
    verb: defResult.verb || "Защита",
    evaded,
    totalHits: total,
    left: remaining.length,
    applied: autoApply || remaining.length === 0,
    ts: Date.now()
  };
  if (targetKey) byTarget[targetKey] = targetEntry;
  const allTargetsApplied = storedUuids.length > 1
    ? storedUuids.every(u => byTarget[u]?.applied)
    : targetEntry.applied;

  const resolution = {
    ...targetEntry,
    applied: allTargetsApplied,
    ...(Object.keys(byTarget).length > 1 || storedUuids.length > 1 ? { byTarget } : {})
  };
  await saveAttackResolution(message, resolution);

  if (autoApply && targetTok) {
    await applyDamageToToken(targetTok, remaining, { attackMessageId: message.id });
  }
}

/**
 * 1-клик «⚡ Авто-резолв» на карточке атаки:
 * находит цель → при наличии Реакций выбирает и бросает лучшую защиту →
 * автоматически применяет все прошедшие попадания к цели.
 */
export async function autoResolveAttackMessage(message, dmgFromDataset) {
  if (!message) return;
  const prevRes = message.getFlag?.(NS, "resolution");
  const storedUuids = message.getFlag?.(NS, "targets") || [];
  const tokens = damageCandidates(storedUuids);
  if (!tokens.length) {
    return ui.notifications?.warn("⚠️ Отметьте или выберите токен цели для авто-резолва!");
  }
  const prevByTarget = (prevRes?.byTarget && typeof prevRes.byTarget === "object")
    ? { ...prevRes.byTarget }
    : {};
  if (tokens.length <= 1 && prevRes?.applied) {
    ui.notifications?.info("Эта атака уже полностью разрешена.");
    return;
  }
  if (tokens.length > 1 && tokens.every(tok => {
    const k = tok?.document?.uuid || tok?.uuid || tok?.actor?.uuid || tok?.actor?.id;
    return k && prevByTarget[k]?.applied;
  })) {
    ui.notifications?.info("Эта атака уже полностью разрешена.");
    return;
  }

  const doc = new DOMParser().parseFromString(message.content, "text/html");
  const hits = [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn")].map(b => dmgFromDataset(b.dataset));
  if (!hits.length) return;

  const dodgeBtn = doc.querySelector(".wh-dodge-btn:not([disabled])");
  const parryBtn = doc.querySelector(".wh-parry-btn:not([disabled])");
  const swerveBtn = doc.querySelector(".wh-swerve-btn:not([disabled])");
  const dodgeMod = dodgeBtn ? (parseInt(dodgeBtn.dataset.extraMod || "0") || 0) : -999;
  const parryMod = parryBtn ? (parseInt(parryBtn.dataset.extraMod || "0") || 0) : -999;
  const evCost = parseInt(dodgeBtn?.dataset.cost || parryBtn?.dataset.cost || "1") || 1;
  const atkSizeRaw = parryBtn?.dataset.attackerSize;
  const attackerSize = (atkSizeRaw !== undefined && atkSizeRaw !== "") ? parseInt(atkSizeRaw, 10) : null;
  const attackerPowerField = parryBtn?.dataset.powerField === "1";

  let lastRes = null;
  for (const tok of tokens) {
    const actor = tok?.actor ?? tok?.document?.actor;
    if (!actor) continue;
    const tokUuid = tok?.document?.uuid || tok?.uuid || "";
    const tokKey = tokUuid || actor.uuid || actor.id;
    if (tokens.length > 1 && prevByTarget[tokKey]?.applied) continue;

    let evaded = 0;
    let verb = "Без защиты";

    // Если защита уже была брошена вручную — используем её результат, не тратим вторую Реакцию.
    const matchedPrev = prevByTarget[tokKey]
      || (prevRes && (
        (prevRes.defenderTokenUuid && tokUuid && prevRes.defenderTokenUuid === tokUuid)
        || (prevRes.defenderUuid && prevRes.defenderUuid === actor.uuid)
        || (!prevRes.defenderTokenUuid && !prevRes.defenderUuid && prevRes.defenderId === actor.id)
      ) ? prevRes : null);
    if (matchedPrev && !matchedPrev.applied) {
      evaded = matchedPrev.evaded || 0;
      verb = matchedPrev.verb || "Защита";
    } else {
      const cb = getCombatantForActor(actor);
      const budget = cb ? getTurnBudget(cb) : { react: calcMaxReactions(actor), typed: calcDetailedReactions(actor) };
      const canReact = budget.react > 0;
      const unarmedAttack = parryBtn?.dataset.unarmedAttack === "1";
      let cmdDodge = 0, cmdParry = 0;
      try {
        cmdDodge = getCommandModifiers(actor, { kind: "evade", skillKey: "dodge" })?.evadeBonus || 0;
        cmdParry = getCommandModifiers(actor, { kind: "evade", skillKey: "parry" })?.evadeBonus || 0;
      } catch (e) { console.warn("warhammer-dbc | autoResolve command modifiers:", e); }
      const defChoice = canReact ? chooseAccurateBestDefense(actor, {
        canDodge: !!dodgeBtn,
        canParry: !!parryBtn,
        dodgeMod, parryMod, attackerSize, unarmedAttack,
        commandDodgeBonus: cmdDodge,
        commandParryBonus: cmdParry,
        reactionPool: Boolean(getSetting("enableTypedReactions", true)) ? budget.typed : null
      }) : { pick: null };
      const pick = defChoice.pick;

      if (pick === "parry") {
        const r = await _performParry(actor, parryMod, hits.length, evCost, { unarmedAttack, attackerSize, attackerPowerField });
        if (r?.ok) {
          await spendReaction(actor, 1, "parry");
          evaded = r.evaded || 0;
          verb = "Парирование";
        }
      } else if (pick === "dodge") {
        const r = await _performDodge(actor, dodgeMod, hits.length, evCost);
        if (r?.ok) {
          await spendReaction(actor, 1, "dodge");
          evaded = r.evaded || 0;
          verb = "Уклонение";
        }
      } else if (pick === "swerve" && swerveBtn) {
        const r = await _performSwerve(actor, parseInt(swerveBtn.dataset.extraMod || "0") || 0, hits.length, evCost);
        if (r?.ok) {
          await spendReaction(actor, 1, "other");
          evaded = r.evaded || 0;
          verb = "Вираж";
        }
      } else if (!canReact && actor.type !== "horde") {
        verb = "Нет Реакций";
      }
    }

    const { remaining } = computeRemainingHits(hits, evaded);
    if (remaining.length > 0) {
      await applyDamageToToken(tok, remaining, { attackMessageId: message.id });
    }
    lastRes = {
      defenderName: actor.name,
      defenderId: actor.id,
      defenderUuid: actor.uuid || "",
      defenderTokenUuid: tokUuid,
      verb,
      evaded,
      totalHits: hits.length,
      left: remaining.length,
      applied: true,
      ts: Date.now()
    };
    if (tokKey) prevByTarget[tokKey] = lastRes;
  }
  if (lastRes) {
    const payload = (tokens.length > 1 || Object.keys(prevByTarget).length > 1)
      ? { ...lastRes, byTarget: prevByTarget }
      : lastRes;
    await saveAttackResolution(message, payload);
  }
}

// ── «⚡ Быстрая атака» без диалога (Shift+Клик по оружию) ────────────────────

export async function executeQuickAttack(actor, item, targetToken = null) {
  if (!actor || !item) return null;
  const sys = item.system || {};
  const isMelee = sys.weaponClass === "melee";
  const isThrown = sys.weaponClass === "thrown";
  const charKey = isMelee ? "ws" : "bs";

  const modFx = getModEffects(actor, item);
  const loadedAmmo = (!isMelee && sys.loadedAmmoId)
    ? (typeof actor.items?.get === "function"
      ? actor.items.get(sys.loadedAmmoId)
      : [...(actor.items || [])].find(i => i?.id === sys.loadedAmmoId)) || null
    : null;
  const effMagMax = effectiveClip(item, modFx, loadedAmmo);
  if (!isMelee && !isThrown && effMagMax > 0 && (Number(sys.magazineCur) || 0) <= 0) {
    return ui.notifications?.warn(`${item.name}: магазин пуст — сначала перезарядите!`);
  }
  if (!isMelee && sys.needsRecharge) {
    return ui.notifications?.warn(`${item.name}: оружие на подзарядке в этот Ход.`);
  }

  // Цель: переданная → текущая game.user.targets
  const tgt = targetToken || [...(game.user?.targets ?? [])][0] || null;
  if (tgt && !tgt.isTargeted) tgt.setTarget?.(true, { releaseOthers: true });

  const entries = mergeWeaponPropEntries(item, modFx, loadedAmmo);
  const wp = aggregateAuto(resolveWeaponPropsList(entries));
  const qMod = isMelee ? (qualityEffects(item).auto.testMod || 0) : 0;
  const stance = MELEE_STANCES[actor.system?.meleeStance || "standard"] || {};
  const stanceBonus = isMelee ? (stance.wsBonus ?? 0) : 0;
  const curAim = actor.system?.aiming || "none";
  const aimExtra = (curAim !== "none" && !wp.noAim)
    ? ((modFx.aimMod || 0) + (loadedAmmo?.system?.aimMod || 0))
    : 0;
  const ammoMod = loadedAmmo?.system?.attackMod ?? 0;

  // Авто-дистанция для стрельбы
  const tCtx = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? talentAttackContext(actor, item, { isMelee })
    : { hit: [], range: new Set() };
  let rangeMod = 0, pointBlank = false, shortRange = false;
  const atkTok = actor.token?.object ?? actor.getActiveTokens?.()[0] ?? null;
  if (!isMelee && tgt && atkTok && canvas?.grid?.measurePath) {
    const rng = effectiveRange(actor, item, modFx).eff;
    if (rng > 0) {
      const dist = canvas.grid.measurePath([atkTok.center, tgt.center])?.distance ?? 0;
      if (dist > rng * 3) {
        return ui.notifications?.warn(`${item.name}: цель слишком далеко (${Math.round(dist)} м > ${rng * 3} м).`);
      }
      const pbRange = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
      if (dist <= pbRange) { rangeMod = 30; pointBlank = true; }
      else if (dist <= rng / 2) { rangeMod = 10; shortRange = true; }
      else if (dist > rng * 2) { rangeMod = wp.gyroStabilized ? -10 : -30; }
      else if (dist > rng) { rangeMod = -10; }
      if (rangeMod < 0 && tCtx.range?.has("noLongPenalty")) rangeMod = 0;
    }
  }

  // Модификаторы цели (Размер, Nimble, Голо-Поле, Клон-поле, Стойка, Оглушён, Лежит, Беспомощен, поля техники)
  const tgtActor = tgt?.actor ?? null;
  const isLaserAttack = !isMelee && (
    String(loadedAmmo?.system?.damageSubtype || modFx.damageSubtype || sys.damageSubtype || "").toLowerCase() === "ls"
    || sys.weaponType === "las"
  );
  const vehDef = tgtActor?.type === "vehicle"
    ? vehicleTargetAttackMods(tgtActor, { isMelee, isPointBlank: pointBlank, isLaser: isLaserAttack })
    : null;
  const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, pointBlank, wp, vehDef });
  const tgtMod = tgtMods.totalMod;
  const helpless = tgtMods.helpless;

  const ac = actor.system?.conditions || {};
  let atkCondMod = 0;
  if (ac.blinded) atkCondMod += isMelee ? -30 : -999;
  if (isMelee && ac.prone) atkCondMod -= 20;
  if (!isMelee && ac.pinned) atkCondMod -= 20;
  const isEncumbered = (Number(actor.system?.encumbrance?.current) || 0) > (Number(actor.system?.encumbrance?.max) || Infinity);
  if (isEncumbered) atkCondMod -= 10;

  const cmdAtk = getCommandModifiers(actor, { kind: "attack", isMelee });
  const fatPen = evaluateFatiguePenalty(actor, charKey).penalty;
  const rofMode = isMelee ? "melee" : (isThrown ? "throw" : "single");
  // Стандартная рукопашная +10, одиночный выстрел +10 (+singleShotMod), метательное ±0 (корбук, стр. 35, 37)
  const rofBonus = isMelee ? 10 : (rofMode === "single" ? (10 + (modFx.singleShotMod || 0)) : 0);
  const aimBlocked = Boolean(wp.noAim || (vehDef?.blockAim && !pointBlank));
  const aimBonus = computeAimBonus(curAim, wp, rofMode, { blocked: aimBlocked, extraAimMod: aimExtra });
  const talentHitMod = (tCtx.hit || [])
    .filter(h => h.auto && (!h.rof || h.rof.includes(rofMode)))
    .reduce((sum, h) => sum + (Number(h.mod) || 0), 0);

  const base = (actor.system?.characteristics?.[charKey]?.total ?? 0)
    + (sys.attackBonus || 0) + (wp.attackMod || 0) + (modFx.attackMod || 0) + qMod
    + stanceBonus + aimBonus + ammoMod + rangeMod + tgtMod + atkCondMod + talentHitMod
    + (cmdAtk.bonus || 0) + fatPen + rofBonus;

  if (curAim !== "none") await actor.update({ "system.aiming": "none" });

  const quickNote = tgtMods.parts.length ? `Цель: ${tgtMods.parts.join(", ")}` : "";
  await _executeAttackRoll(actor, item, charKey, base, rofMode, null, {
    shortRange, pointBlank, helpless,
    aimed: curAim !== "none" && !aimBlocked,
    aimingLabel: (curAim !== "none" && !aimBlocked)
      ? (curAim === "half" ? "Полу-прицеливание (+10)" : "Полное прицеливание (+20)")
      : "",
    attackNote: quickNote,
    commandPresence: !!cmdAtk.presence.extreme
  });
  return true;
}

// ── Регистрация настроек и хуков Боевого Режиссёра ──────────────────────────

export function registerAutoCombat() {
  game.settings.register(NS, "autoCombatResolve", {
    name: "Авто-применение урона после защиты",
    hint: "После броска Уклонения, Парирования или Виража с карточки атаки оставшиеся неотбитые попадания автоматически применяются к защищающемуся.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(NS, "autoSelectTurnToken", {
    name: "Авто-фокус токена в начале хода",
    hint: "При переходе хода в бою камера плавно центрируется на токене активного участника и выделяет его (для ГМа или владельца).",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(NS, "autoMarkDefeated", {
    name: "Авто-отметка павших врагов в бою",
    hint: "Рядовые NPC (0 Ран), сломленные Орды и погибшие от критического урона автоматически отмечаются побеждёнными в трекере боя.",
    scope: "world", config: true, type: Boolean, default: true
  });

  // Сброс ОД/Реакций + авто-фокус токена при смене хода и старте боя
  Hooks.on("combatStart", async (combat) => {
    if (game.users.activeGM?.id === game.user.id) {
      for (const cb of combat.combatants) await resetTurnBudget(cb);
    }
  });

  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    const nextC = combat.combatants.get(current?.combatantId);
    if (!nextC) return;
    const pr = Number(prior?.round ?? 0), cr = Number(current?.round ?? 0);
    const pt = Number(prior?.turn ?? -1), ct = Number(current?.turn ?? -1);
    const isForward = cr > pr || (cr === pr && ct > pt);
    if (isForward && game.users.activeGM?.id === game.user.id) {
      await resetTurnBudget(nextC);
    }
    try {
      if (game.settings.get(NS, "autoSelectTurnToken") && canvas?.ready) {
        const tok = nextC.token?.object ?? canvas.tokens?.get(nextC.tokenId);
        if (tok && tok.visible && (game.user.isGM || tok.isOwner)) {
          tok.control({ releaseOthers: true });
          canvas.animatePan({ x: tok.center.x, y: tok.center.y, duration: 280 });
        }
      }
    } catch (e) { console.warn("warhammer-dbc | autoSelectTurnToken:", e); }
  });

  // Аутентифицированная GM-ретрансляция обновления флага резолюции карточки атаки от игрока ГМу
  Hooks.once("ready", () => {
    installGmRelay();
    registerGmRequestHandler("whAttackResolution", async (msg, requester) => {
      if (!requester) return;
      const m = game.messages?.get(msg?.messageId);
      const check = validateAttackResolution({ ...msg, userId: requester.id }, {
        users: game.users,
        message: m,
        actors: game.actors,
        resolveUuid: globalThis.fromUuidSync,
        combat: game.combat,
        scene: canvas?.scene
      });
      if (!check.ok) {
        console.warn(`Warhammer DBC | whAttackResolution отклонён: ${check.reason}`, msg);
        return;
      }
      await m.setFlag(NS, "resolution", check.resolution);
    });
  });
}
