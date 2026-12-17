// module/automation/combat/reactions/state-sync.mjs
// Чтение, сброс и синхронизация типизированного пула Реакций между combatant и actor
// с монотонным счётчиком `seq` (без опоры на Date.now() при разнице часов клиентов)
// и per-actor защитой от double-click race.

import {
  NS,
  MODULE_ID,
  clamp,
  getFlag,
  setFlag,
  getAutoFlag,
  getSetting
} from "../../core/utils.mjs";
import {
  canEditActor,
  findCombatantForActor,
  actorInstanceKey
} from "../../core/actor-access.mjs";
import { calcDetailedReactions } from "./capacity.mjs";
import { spendTypedReaction, checkFrenzyReactionBlock } from "./spend-math.mjs";

const FLAG_TYPED_REACTIONS = "typedReactions";

/** Блокировка параллельных кликов Реакции на одном акторе (защита от double-click race). */
const _reactionInFlight = new Set();

function findActiveCombatant(actor) {
  const combat = globalThis.game?.combat;
  if (!combat?.started || !actor) return null;
  return findCombatantForActor(actor, combat);
}

function canWriteDoc(doc) {
  return canEditActor(doc);
}

function getActiveCombatScope() {
  const g = globalThis.game;
  if (!g) return { inFoundry: false, active: false, combatId: null, round: null, turn: null };
  const combat = g.combat;
  if (!combat?.started) {
    return { inFoundry: true, active: false, combatId: null, round: null, turn: null };
  }
  return {
    inFoundry: true,
    active: true,
    combatId: combat.id || null,
    round: Number.isFinite(Number(combat.round)) ? Number(combat.round) : null,
    turn: Number.isFinite(Number(combat.turn)) ? Number(combat.turn) : null
  };
}

/** Вычислить максимум ОД на начало хода с учётом Арлекина (Acrobatic Mastery) и Эльдарской Ловкости (до +3). */
function _calcSyncMaxAP(actor) {
  const cond = actor?.system?.conditions || {};
  if (cond.unconscious || cond.stunned || cond.stupor || cond.helpless) return 0;
  if (cond.pinned) return 1;
  const sys = actor?.system || {};
  const rawItems = actor?.items;
  const items = Array.isArray(rawItems) ? rawItems : (Array.isArray(rawItems?.contents) ? rawItems.contents : (rawItems ? [...rawItems] : []));
  const hasAcrobatic = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => i?.type === "trait" && /Acrobatic\s+Mastery|Акробатическое\s+Мастерство/i.test(String(i.name || "")));
  let eldarRanks = 0;
  for (const it of items) {
    if (it?.type !== "talent" || !/Eldar\s+Agility|Эльдарская\s+Ловкость/i.test(String(it.name || ""))) continue;
    const explicit = Number(it.system?.rating ?? it.system?.ranks ?? it.system?.level);
    const m = String(it.name || "").match(/(?:\+|×|x|ур\.?\s*|ранг\s*)(\d+)/i);
    const fromName = m ? Number(m[1]) : 0;
    eldarRanks += (Number.isFinite(explicit) && explicit > 0)
      ? Math.floor(explicit)
      : ((Number.isFinite(fromName) && fromName > 0) ? Math.floor(fromName) : 1);
  }
  return 2 + (hasAcrobatic ? 1 : 0) + Math.min(3, eldarRanks);
}

/** Построить объект turnBudget с синхронизированным пулом реакций. */
function buildSyncedTurnBudget(combatant, nextPool) {
  let budget = getFlag(combatant, NS, "turnBudget");
  if (!budget || typeof budget !== "object") {
    const actor = combatant.actor;
    const apMax = _calcSyncMaxAP(actor);
    const maxTyped = actor ? calcDetailedReactions(actor) : { total: 1 };
    const combat = globalThis.game?.combat;
    budget = {
      ap: apMax,
      apMax,
      react: maxTyped.total,
      reactMax: maxTyped.total,
      round: combat?.round ?? 0,
      used: []
    };
  }
  const typed = {
    base: nextPool.base,
    evadeOnly: nextPool.evadeOnly || 0,
    dodgeOnly: nextPool.dodgeOnly,
    parryOnly: nextPool.parryOnly,
    painOnly: nextPool.painOnly || 0
  };
  return {
    ...budget,
    react: nextPool.total,
    typed
  };
}

/** Атомарно записать typedReactions и turnBudget на combatant за 1 DB-запрос (без двойного setFlag). */
async function writeCombatantReactionFlags(combatant, tagged, nextPool) {
  if (!combatant || !nextPool || !canWriteDoc(combatant)) return;
  const nextBudget = buildSyncedTurnBudget(combatant, nextPool);
  if (typeof combatant.update === "function") {
    await combatant.update({
      [`flags.${MODULE_ID}.${FLAG_TYPED_REACTIONS}`]: tagged,
      [`flags.${NS}.turnBudget`]: nextBudget
    });
  } else {
    await setFlag(combatant, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
    await setFlag(combatant, NS, "turnBudget", nextBudget);
  }
}

function isSavedPoolValidForScope(saved, scope) {
  if (!saved || typeof saved !== "object") return false;
  if (!scope.active) return true;
  if (saved.combatId && scope.combatId && saved.combatId !== scope.combatId) return false;
  if (saved.round != null && scope.round != null) {
    const savedR = Number(saved.round);
    if (Number.isFinite(savedR) && (scope.round < savedR || scope.round > savedR + 1)) {
      return false;
    }
  }
  return true;
}

/**
 * Выбрать более свежий снимок между combatant и actor БЕЗ использования `Date.now()`:
 *   1. Более высокий `round` в рамках боя выигрывает.
 *   2. Сброс на более позднем ходе того же раунда (`turn` выше и `seq === 0`) выигрывает.
 *   3. Внутри одного `(combatId, round, turn)` (или без боя) выигрывает более высокий
 *      монотонный счётчик `seq`, при равенстве — меньший остаток `total`.
 */
function pickFresherSavedPool(cbSaved, actorSaved, scope) {
  const cbOk = isSavedPoolValidForScope(cbSaved, scope);
  const actOk = isSavedPoolValidForScope(actorSaved, scope);
  if (cbOk && !actOk) return cbSaved;
  if (actOk && !cbOk) return actorSaved;
  if (!cbOk && !actOk) return null;

  const cbR = Number(cbSaved.round);
  const actR = Number(actorSaved.round);
  if (Number.isFinite(cbR) && Number.isFinite(actR) && cbR !== actR) {
    return actR > cbR ? actorSaved : cbSaved;
  }

  const cbSeq = Math.max(0, Math.floor(Number(cbSaved.seq) || 0));
  const actSeq = Math.max(0, Math.floor(Number(actorSaved.seq) || 0));

  const cbT = cbSaved.turn != null && Number.isFinite(Number(cbSaved.turn)) ? Number(cbSaved.turn) : null;
  const actT = actorSaved.turn != null && Number.isFinite(Number(actorSaved.turn)) ? Number(actorSaved.turn) : null;
  if (cbT !== null && actT !== null && cbT !== actT) {
    // Явный сброс хода на более позднем turn (seq === 0) свежее старых трат на раннем turn
    if (cbT > actT && cbSeq === 0) return cbSaved;
    if (actT > cbT && actSeq === 0) return actorSaved;
  }

  if (actSeq !== cbSeq) {
    return actSeq > cbSeq ? actorSaved : cbSaved;
  }

  const cbTot = Number(cbSaved.total);
  const actTot = Number(actorSaved.total);
  if (Number.isFinite(cbTot) && Number.isFinite(actTot) && actTot !== cbTot) {
    return actTot < cbTot ? actorSaved : cbSaved;
  }
  return cbSaved;
}

function readEffectiveSavedPool(actor, combatant, scope) {
  const cbSaved = combatant
    ? (getAutoFlag(combatant, FLAG_TYPED_REACTIONS) ?? getFlag(combatant, NS, "turnBudget")?.typed)
    : null;
  const actorSaved = actor ? getAutoFlag(actor, FLAG_TYPED_REACTIONS) : null;
  return combatant
    ? pickFresherSavedPool(cbSaved, actorSaved, scope)
    : (isSavedPoolValidForScope(actorSaved, scope) ? actorSaved : null);
}

function tagPoolWithCombatScope(pool, { seq = 0, scope = getActiveCombatScope() } = {}) {
  const safeSeq = Math.max(0, Math.floor(Number(seq) || 0));
  if (!scope.active) return { ...pool, seq: safeSeq };
  return {
    ...pool,
    combatId: scope.combatId,
    round: scope.round,
    turn: scope.turn,
    seq: safeSeq
  };
}

/** Прочитать текущий пул Реакций (с участника боя и/или актора), привязанный к активному бою. */
export function getTypedReactions(actor, combatant = null) {
  const maxPool = calcDetailedReactions(actor);
  const scope = getActiveCombatScope();
  const cb = combatant || (scope.active ? findActiveCombatant(actor) : null);
  if (scope.inFoundry && !scope.active && !cb) {
    return { ...maxPool, max: maxPool };
  }

  const saved = readEffectiveSavedPool(actor, cb, scope);
  if (!saved || typeof saved !== "object") {
    return { ...maxPool, max: maxPool };
  }

  const base = clamp(saved.base ?? maxPool.base, 0, maxPool.base);
  const evadeOnly = clamp(saved.evadeOnly ?? maxPool.evadeOnly, 0, maxPool.evadeOnly);
  const dodgeOnly = clamp(saved.dodgeOnly ?? maxPool.dodgeOnly, 0, maxPool.dodgeOnly);
  const parryOnly = clamp(saved.parryOnly ?? maxPool.parryOnly, 0, maxPool.parryOnly);
  const painOnly = clamp(saved.painOnly ?? maxPool.painOnly, 0, maxPool.painOnly);
  return {
    base,
    evadeOnly,
    dodgeOnly,
    parryOnly,
    painOnly,
    total: base + evadeOnly + dodgeOnly + parryOnly + painOnly,
    max: maxPool
  };
}

/** Сбросить пул Реакций участника боя / актора на начало хода (seq → 0). */
export async function resetTypedReactions(actor, combatant = null) {
  const maxPool = calcDetailedReactions(actor);
  const tagged = tagPoolWithCombatScope(maxPool, { seq: 0 });
  if (combatant && canWriteDoc(combatant)) {
    await writeCombatantReactionFlags(combatant, tagged, maxPool);
  } else if (actor && canWriteDoc(actor)) {
    await setFlag(actor, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
  }
  return maxPool;
}

/** Потратить Реакцию выбранного типа и сохранить обновлённый пул с инкрементом `seq`. */
export async function consumeActorReaction(actor, kind = "other", combatant = null) {
  const frenzyErr = checkFrenzyReactionBlock(actor, kind);
  if (frenzyErr) {
    return { ok: false, spentSlot: null, nextPool: getTypedReactions(actor, combatant), reason: frenzyErr };
  }
  const scope = getActiveCombatScope();
  const prevSaved = readEffectiveSavedPool(actor, combatant, scope);
  const current = getTypedReactions(actor, combatant);
  const res = spendTypedReaction(current, kind);

  if (res.ok && (!scope.inFoundry || scope.active || combatant)) {
    const canWriteCb = Boolean(combatant && canWriteDoc(combatant));
    const canWriteAct = Boolean(actor && canWriteDoc(actor));
    if (!canWriteCb && !canWriteAct) {
      return { ok: false, spentSlot: null, nextPool: current, reason: "no-permission" };
    }
    const nextSeq = Math.max(0, Math.floor(Number(prevSaved?.seq) || 0)) + 1;
    const tagged = tagPoolWithCombatScope(res.nextPool, { seq: nextSeq, scope });
    if (canWriteCb) {
      await writeCombatantReactionFlags(combatant, tagged, res.nextPool);
    } else if (canWriteAct) {
      await setFlag(actor, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
    }
  }
  return res;
}

/** Синхронная проверка доступности типизированного слота Реакции. */
export function checkTypedReactionAvailable(actor, kind = "other", combatant = null) {
  if (!actor) return { ok: false, spentSlot: null, nextPool: null, reason: "Актор не найден." };
  const cb = combatant || findActiveCombatant(actor);
  const pool = getTypedReactions(actor, cb);
  const frenzyErr = checkFrenzyReactionBlock(actor, kind);
  if (frenzyErr) {
    return { ok: false, spentSlot: null, nextPool: pool, reason: frenzyErr, combatant: cb };
  }
  return { ...spendTypedReaction(pool, kind), combatant: cb };
}

/**
 * Проверить и списать типизированную Реакцию при клике на Уклонение / Парирование / Контратаку / Отринуть Ведьму.
 * Защищено per-actor блокировкой от двойного клика и строгой проверкой прав записи.
 */
export async function guardAndConsumeReactionOnClick(actor, kind = "other", opts = {}) {
  if (!actor) {
    return { allowed: false, blocked: true, spentSlot: null, nextPool: null, reason: "Актор не найден." };
  }
  const frenzyErr = checkFrenzyReactionBlock(actor, kind);
  if (frenzyErr) {
    if (!opts.silent) globalThis.ui?.notifications?.warn?.(`${actor.name}: ${frenzyErr}`);
    return {
      allowed: false,
      blocked: true,
      spentSlot: null,
      nextPool: getTypedReactions(actor, opts.combatant),
      reason: frenzyErr
    };
  }

  const enabled = opts.enforce !== undefined
    ? Boolean(opts.enforce)
    : Boolean(getSetting("enableTypedReactions", true));
  if (!enabled) {
    return { allowed: true, blocked: false, spentSlot: null, nextPool: getTypedReactions(actor, opts.combatant), reason: "" };
  }

  const cb = opts.combatant || findActiveCombatant(actor);
  const scope = getActiveCombatScope();
  if (scope.inFoundry && !scope.active && !cb) {
    return {
      allowed: true,
      blocked: false,
      spentSlot: null,
      nextPool: calcDetailedReactions(actor),
      reason: ""
    };
  }

  const lockKey = actorInstanceKey(actor);
  if (lockKey && _reactionInFlight.has(lockKey)) {
    return {
      allowed: false,
      blocked: true,
      spentSlot: null,
      nextPool: getTypedReactions(actor, cb),
      reason: "Реакция уже обрабатывается."
    };
  }
  if (lockKey) _reactionInFlight.add(lockKey);

  try {
    const prevSaved = readEffectiveSavedPool(actor, cb, scope);
    const current = getTypedReactions(actor, cb);
    const res = spendTypedReaction(current, kind);

    if (!res.ok) {
      if (!opts.silent) {
        globalThis.ui?.notifications?.warn?.(`${actor.name}: ${res.reason}`);
      }
      return {
        allowed: false,
        blocked: true,
        spentSlot: null,
        nextPool: res.nextPool,
        reason: res.reason
      };
    }

    if (!opts.dryRun) {
      const canWriteCb = Boolean(cb && canWriteDoc(cb));
      const canWriteAct = Boolean(canWriteDoc(actor));
      if (!canWriteCb && !canWriteAct) {
        if (!opts.silent) {
          globalThis.ui?.notifications?.warn?.(`${actor.name}: нет прав на списание Реакции.`);
        }
        return {
          allowed: false,
          blocked: true,
          spentSlot: null,
          nextPool: current,
          reason: "no-permission"
        };
      }

      const nextSeq = Math.max(0, Math.floor(Number(prevSaved?.seq) || 0)) + 1;
      const tagged = tagPoolWithCombatScope(res.nextPool, { seq: nextSeq, scope });
      if (canWriteCb) {
        await writeCombatantReactionFlags(cb, tagged, res.nextPool);
      } else if (canWriteAct) {
        await setFlag(actor, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
      }
    }

    return {
      allowed: true,
      blocked: false,
      spentSlot: res.spentSlot,
      nextPool: res.nextPool,
      reason: ""
    };
  } finally {
    if (lockKey) _reactionInFlight.delete(lockKey);
  }
}

let _reactionHooksRegistered = false;

/**
 * Безопасная/идемпотентная заглушка регистрации хуков Реакций.
 * Сброс единого turnBudget + typedReactions при `combatStart`/`combatTurnChange`
 * выполняется нативно в `module/combat/auto-combat.mjs` без дублирования хуков.
 */
export function registerReactionHooks() {
  if (_reactionHooksRegistered) return;
  _reactionHooksRegistered = true;
}
