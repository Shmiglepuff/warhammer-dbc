import { modifier as aet } from "../../constants/necrons/runtime.mjs";
// module/combat/auto-combat/budget.mjs
// Боевой бюджет ОД (Полудействий) и типизированных Реакций в Combatant.

import {
  calcDetailedReactions,
  spendTypedReaction,
  resetTypedReactions
} from "../../automation/combat/reaction-tracker.mjs";
import { getFlag, getSetting, setFlag } from "../../automation/core/utils.mjs";
import { actorItemsArray } from "../../helpers/utils.mjs";
import { tickCripplingOnAction } from "../weapon-fx-wave4.mjs";
import { applyDamageToActor } from "../damage.mjs";

const NS = "warhammer-dbc";
const ELDAR_AGILITY_RE = /Eldar Agility|Эльдарская Ловкость/i;
const ACROBATIC_MASTERY_RE = /Acrobatic Mastery|Акробатическое Мастерство/i;

/** Подсчитать ранги повторяемого таланта «Eldar Agility / Эльдарская Ловкость» (макс. 3). */
export function eldarAgilityRanks(actor) {
  const items = actorItemsArray(actor);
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

/** Максимум полудействий (ОД) на начало хода (стр. 31, 36, 43; Арлекин; Эльдарская Ловкость). */
export function calcMaxAP(actor) {
  if (aet(actor,"stasis")) return 0;
  const c = actor?.system?.conditions || {};
  if (c.unconscious || c.stunned || c.stupor || c.helpless) return 0;
  if (aet(actor,"half")) return 1;
  const turn = globalThis.game?.combat;
  if (turn?.started && actor?.flags?.["warhammer-dbc"]?.necron?.halfTurn === turn.id + ":" + turn.round) return 1;
  if (c.pinned) return 1;
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const hasAcrobatic = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => i?.type === "trait" && ACROBATIC_MASTERY_RE.test(String(i.name || "")));
  return 2 + (hasAcrobatic ? 1 : 0) + eldarAgilityRanks(actor) + Math.min(1,aet(actor,"ap"));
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

export function getCombatantForActor(actor) {
  const combat = globalThis.game?.combat;
  if (!combat?.started || !actor) return null;
  const isSynthetic = Boolean(actor.isToken || actor.token?.id || String(actor.uuid || "").includes(".Token."));
  const tokUuid = actor.token?.uuid || "";
  const tokId = actor.token?.id || (!isSynthetic ? (actor.getActiveTokens?.()[0]?.id || "") : "");
  if (tokUuid) {
    const byUuid = combat.combatants.find(c => c.token?.uuid === tokUuid || c.actor?.uuid === actor.uuid);
    if (byUuid) return byUuid;
  }
  if (tokId) {
    const byTok = combat.combatants.find(c => c.tokenId === tokId || c.token?.id === tokId);
    if (byTok) return byTok;
  }
  if (isSynthetic) {
    return combat.combatants.find(c => c.actor === actor) || null;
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
      typed: {
        base: maxTyped.base,
        evadeOnly: maxTyped.evadeOnly || 0,
        dodgeOnly: maxTyped.dodgeOnly,
        parryOnly: maxTyped.parryOnly,
        painOnly: maxTyped.painOnly || 0
      }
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
    : {
        base: maxTyped.base,
        evadeOnly: maxTyped.evadeOnly || 0,
        dodgeOnly: maxTyped.dodgeOnly,
        parryOnly: maxTyped.parryOnly,
        painOnly: maxTyped.painOnly || 0
      };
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
    const curTotal = t.base + t.evadeOnly + t.dodgeOnly + t.parryOnly + t.painOnly;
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
    const syncTyped = Boolean(patch && (patch.react !== undefined || patch.typed !== undefined) && next.typed);
    if (syncTyped) {
      const combat = globalThis.game?.combat;
      const prevCb = getFlag(combatant, NS, "typedReactions");
      const prevAct = combatant.actor ? getFlag(combatant.actor, NS, "typedReactions") : null;
      const prevSeq = Math.max(
        Math.max(0, Math.floor(Number(prevCb?.seq) || 0)),
        Math.max(0, Math.floor(Number(prevAct?.seq) || 0))
      );
      const syncedPool = {
        ...next.typed,
        total: next.react,
        combatId: combat?.started ? (combat.id ?? null) : null,
        round: combat?.started && Number.isFinite(Number(combat.round)) ? Number(combat.round) : null,
        turn: combat?.started && Number.isFinite(Number(combat.turn)) ? Number(combat.turn) : null,
        seq: prevSeq + 1
      };
      if (typeof combatant.update === "function") {
        await combatant.update({
          [`flags.${NS}.turnBudget`]: next,
          [`flags.${NS}.typedReactions`]: syncedPool
        });
      } else {
        await combatant.setFlag(NS, "turnBudget", next);
        await setFlag(combatant, NS, "typedReactions", syncedPool);
      }
    } else {
      await combatant.setFlag(NS, "turnBudget", next);
    }
  }
  return next;
}

/** Собрать чистый патч сброса turnBudget + typedReactions для пакетного combat.updateEmbeddedDocuments. */
export function buildResetTurnBudgetUpdate(combatant) {
  if (!combatant?.actor) return null;
  const apMax = calcMaxAP(combatant.actor);
  const maxTyped = calcDetailedReactions(combatant.actor);
  const typed = {
    base: maxTyped.base,
    evadeOnly: maxTyped.evadeOnly || 0,
    dodgeOnly: maxTyped.dodgeOnly,
    parryOnly: maxTyped.parryOnly,
    painOnly: maxTyped.painOnly || 0
  };
  const next = { ap: apMax, apMax, react: maxTyped.total, reactMax: maxTyped.total, typed };
  const combat = globalThis.game?.combat;
  const tagged = {
    ...maxTyped,
    ...(combat?.started ? {
      combatId: combat.id || null,
      round: Number.isFinite(Number(combat.round)) ? Number(combat.round) : null,
      turn: Number.isFinite(Number(combat.turn)) ? Number(combat.turn) : null
    } : {}),
    seq: 0
  };
  return {
    next,
    tagged,
    patch: {
      _id: combatant.id,
      [`flags.${NS}.turnBudget`]: next,
      [`flags.${NS}.typedReactions`]: tagged
    }
  };
}

export async function resetTurnBudget(combatant) {
  const built = buildResetTurnBudgetUpdate(combatant);
  if (!built) return null;
  if (combatant.isOwner || game.user.isGM) {
    if (typeof combatant.update === "function") {
      await combatant.update({
        [`flags.${NS}.turnBudget`]: built.next,
        [`flags.${NS}.typedReactions`]: built.tagged
      });
    } else {
      await combatant.setFlag(NS, "turnBudget", built.next);
      await resetTypedReactions(combatant.actor, combatant);
    }
  }
  return built.next;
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
  const updated = await setTurnBudget(c, { ap: nextAp });
  const prevSpent = Math.max(0, b.apMax - b.ap);
  const nowSpent = Math.max(0, b.apMax - nextAp);
  if (prevSpent < 2 && nowSpent >= 2) {
    const crip = tickCripplingOnAction(actor, { apSpent: nowSpent, fullAction: cost >= 2, physical: true });
    if (crip?.triggered && crip.damage > 0) {
      ui.notifications?.warn(`${actor.name}: ${crip.note}`);
      await applyDamageToActor(actor, {
        rawDamage: crip.damage,
        damageType: crip.damageType || "rending",
        hitLocation: crip.location || "Торс",
        unsoakable: true,
        weaponName: "Увечье (Crippling)",
        attackerName: "Увечье"
      });
    }
  }
  return updated;
}

/** Списание Реакции одной записью (без дублирующего setFlag typedReactions). */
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
      typed = {
        base: res.nextPool.base,
        evadeOnly: res.nextPool.evadeOnly || 0,
        dodgeOnly: res.nextPool.dodgeOnly,
        parryOnly: res.nextPool.parryOnly,
        painOnly: res.nextPool.painOnly || 0
      };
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

  // setTurnBudget уже синхронизирует флаги turnBudget и typedReactions на combatant и actor.
  return setTurnBudget(c, { react: nextReact, typed });
}
