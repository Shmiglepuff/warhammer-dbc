// module/automation/combat/reactions/pool.mjs
// Типизированные пулы Реакций (Base / Evade-only / Dodge-only / Parry-only / Pain-only),
// чтение Item-transferred AE wda.reactions, защита от гонок двойного клика и обхода прав.

import {
  NS,
  MODULE_ID,
  clamp,
  getFlag,
  setFlag,
  getAutoFlag,
  getSetting,
  actorItems,
  hasItemBySlugOrPattern,
  isDuplicateSustainedPsyEffect
} from "../../core/utils.mjs";
import {
  canEditActor,
  actorApplicableEffects,
  resolveFrenzyState,
  findCombatantForActor,
  actorInstanceKey
} from "../../core/actor-access.mjs";
import { getAstartesHouseruleMods } from "../../../helpers/houserules.mjs";

const FLAG_TYPED_REACTIONS = "typedReactions";
const FLAG_ELITE_REACTIONS = "eliteReactions";
const FLAG_EXTRA_REACTIONS = "extraReactions";

const ELDAR_EXTRA_REACT_RACES = new Set(["azuriane", "drukhari", "ynnari", "exodite"]);
const ELDAR_EXTRA_REACT_TRAIT_RE = /Eldarten|Эльдартен|Эльдарское Тело|Druchiiten|Друкхиитен|Друкхарийское Тело|Oteshii|Отешии|Серые Люди/i;
const ACROBATIC_MASTERY_RE = /Acrobatic Mastery|Акробатическое Мастерство/i;
const CRUEL_DESIRE_RE = /Cruel Desire|Жестокое Желание/i;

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
  if (!g) return { inFoundry: false, active: false, combatId: null, round: null };
  const combat = g.combat;
  if (!combat?.started) {
    return { inFoundry: true, active: false, combatId: null, round: null };
  }
  return {
    inFoundry: true,
    active: true,
    combatId: combat.id || null,
    round: Number.isFinite(Number(combat.round)) ? Number(combat.round) : null
  };
}

/** Проверить, активна ли на акторе Ярость (Frenzy). */
export function isFrenziedActor(actor) {
  return resolveFrenzyState(actor);
}

/** Проверить наличие таланта Battle Rage / Боевой Гнев (позволяет Парировать в Ярости). */
export function actorHasBattleRage(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "battle-rage",
    pattern: /Battle\s*Rage|Боевой\s*Гнев|Боевая\s*Ярость/i,
    types: ["talent", "ability"]
  });
}

/** Проверка состояний, полностью блокирующих Реакции. */
export function isReactionBlockedByCondition(actor) {
  const c = actor?.system?.conditions || {};
  return Boolean(c.unconscious || c.stunned || c.helpless || c.stupor);
}

/** Извлечь дополнительные элитные/психические Реакции из флагов, поддерживаемых психосил и всех применимых ActiveEffect. */
function readExtraReactionBonuses(actor) {
  const out = { base: 0, evadeOnly: 0, dodgeOnly: 0, parryOnly: 0 };
  const sources = [
    getAutoFlag(actor, FLAG_ELITE_REACTIONS),
    getAutoFlag(actor, FLAG_EXTRA_REACTIONS),
    actor?.system?.extraReactions
  ];
  for (const src of sources) {
    if (src == null) continue;
    if (typeof src === "number" && Number.isFinite(src)) {
      out.base += Math.max(0, Math.floor(src));
    } else if (typeof src === "object") {
      out.base += Math.max(0, Math.floor(Number(src.base) || 0));
      out.evadeOnly += Math.max(0, Math.floor(Number(src.evadeOnly) || 0));
      out.dodgeOnly += Math.max(0, Math.floor(Number(src.dodgeOnly) || 0));
      out.parryOnly += Math.max(0, Math.floor(Number(src.parryOnly) || 0));
    }
  }

  if (actor?.system?.psyExtraReactions !== undefined && actor?.system?.psyExtraReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.psyExtraReactions) || 0));
  } else {
    for (const item of actorItems(actor)) {
      if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      const exR = Math.max(0, Math.floor(Number(item.system?.effects?.extraReactions) || 0));
      if (exR > 0) out.base += exR;
    }
  }

  if (actor?.system?.techExtraReactions !== undefined && actor?.system?.techExtraReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.techExtraReactions) || 0));
  } else {
    for (const item of actorItems(actor)) {
      if (item?.type !== "techPower" || !(item.system?.sustained || item.system?.miracleType === "passive")) continue;
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      const exR = Math.max(0, Math.floor(Number(item.system?.effects?.extraReactions) || 0));
      if (exR > 0) out.base += exR;
    }
  }

  if (actor?.system?.wda?.aeReactions !== undefined && actor?.system?.wda?.aeReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.wda.aeReactions) || 0));
  } else {
    for (const ef of actorApplicableEffects(actor)) {
      if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
      if (isDuplicateSustainedPsyEffect(actor, ef)) continue;
      const changes = Array.isArray(ef.system?.changes)
        ? ef.system.changes
        : (Array.isArray(ef.changes) ? ef.changes : []);
      let fromChange = false;
      for (const ch of changes) {
        if (String(ch?.key || "").trim() !== "wda.reactions") continue;
        const val = Number(String(ch.value ?? "").trim().replace(/\u2212/g, "-"));
        if (Number.isFinite(val) && val > 0) {
          out.base += Math.floor(val);
          fromChange = true;
        }
      }
      if (!fromChange) {
        const peReact = Math.max(0, Math.floor(Number(ef.flags?.[NS]?.psyEffect?.extraReactions) || 0));
        if (peReact > 0) out.base += peReact;
      }
    }
  }

  return out;
}

/** Синхронизировать combatant.flags[NS].turnBudget при наличии (для согласованности с auto-combat.mjs). */
async function syncCombatantTurnBudget(combatant, nextPool) {
  if (!combatant || !nextPool || !canWriteDoc(combatant)) return;
  const budget = getFlag(combatant, NS, "turnBudget");
  if (!budget || typeof budget !== "object") return;
  const typed = {
    base: nextPool.base,
    evadeOnly: nextPool.evadeOnly || 0,
    dodgeOnly: nextPool.dodgeOnly,
    parryOnly: nextPool.parryOnly,
    painOnly: nextPool.painOnly || 0
  };
  await setFlag(combatant, NS, "turnBudget", {
    ...budget,
    react: nextPool.total,
    typed
  });
}

/**
 * Рассчитать детальный пул Реакций актора на Раунд по правилам DoomBC.
 */
export function calcDetailedReactions(actor) {
  if (!actor || isReactionBlockedByCondition(actor)) {
    return { base: 0, evadeOnly: 0, dodgeOnly: 0, parryOnly: 0, painOnly: 0, total: 0, notes: [] };
  }

  const sys = actor.system || {};
  const items = actorItems(actor);

  const hasAcrobaticMastery = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => i?.type === "trait" && ACROBATIC_MASTERY_RE.test(String(i.name || "")));
  const hasEldarExtraReact = !hasAcrobaticMastery && (
    ELDAR_EXTRA_REACT_RACES.has(sys.race)
    || sys.subrace === "grayman"
    || items.some(i => i?.type === "trait" && ELDAR_EXTRA_REACT_TRAIT_RE.test(String(i.name || "")))
  );
  const racialReact = hasAcrobaticMastery ? 2 : (hasEldarExtraReact ? 1 : 0);

  const hasCruelDesire = hasItemBySlugOrPattern(actor, {
    slug: "cruel-desire",
    pattern: CRUEL_DESIRE_RE,
    types: ["talent", "ability"]
  });

  const stepAsideItems = items.filter(i => (i?.type === "talent" || i?.type === "ability") && (
    String(i.system?.slug || "").toLowerCase() === "step-aside"
    || /\bStep Aside\b|Шаг в Сторону/i.test(String(i.name || ""))
  ));
  let stepAsideBonus = 0;
  if (stepAsideItems.length > 0) {
    if (hasAcrobaticMastery) {
      const perTotal = Number(sys.characteristics?.per?.total ?? sys.characteristics?.per?.base) || 0;
      const basePerB = Math.max(1, Math.floor(perTotal / 10));
      const ranks = stepAsideItems.reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating ?? i.system?.rank) || 1), 0);
      stepAsideBonus = Math.min(basePerB, ranks);
    } else {
      stepAsideBonus = 1;
    }
  }
  const defStanceReact = sys.meleeStance === "defensive" ? 1 : 0;

  const extra = readExtraReactionBonuses(actor);
  const hrReact = getAstartesHouseruleMods(actor).reactions || 0;
  const vehSwerveReact = (
    actor.type === "vehicle"
    && Boolean(sys.derived?.extraSwerveReaction || sys.derived?.traitFlags?.extraSwerveReaction)
  ) ? 1 : 0;

  const frenzied = isFrenziedActor(actor);
  const battleRage = frenzied ? actorHasBattleRage(actor) : false;

  const notes = [];
  if (hasAcrobaticMastery) notes.push("Acrobatic Mastery: +2 базовые Реакции");
  else if (hasEldarExtraReact) notes.push("Eldarten/Druchiiten/Oteshii: +1 базовая Реакция");
  if (hasCruelDesire) notes.push("Cruel Desire / Жестокое Желание: +1 Реакция Боли (только таланты Боли)");

  const base = 1 + racialReact + extra.base + hrReact;
  let evadeOnly = stepAsideBonus + defStanceReact + extra.evadeOnly;
  let dodgeOnly = extra.dodgeOnly + vehSwerveReact;
  let parryOnly = extra.parryOnly;
  const painOnly = hasCruelDesire ? 1 : 0;

  if (frenzied && !battleRage) {
    evadeOnly = 0;
    dodgeOnly = 0;
    parryOnly = 0;
  } else if (frenzied && battleRage) {
    dodgeOnly = 0;
  }

  return {
    base,
    evadeOnly,
    dodgeOnly,
    parryOnly,
    painOnly,
    total: base + evadeOnly + dodgeOnly + parryOnly + painOnly,
    notes
  };
}

/** Чистое списание Реакции из типизированного пула. */
export function spendTypedReaction(pool, kind = "other") {
  const cur = {
    base: Math.max(0, Math.floor(Number(pool?.base) || 0)),
    evadeOnly: Math.max(0, Math.floor(Number(pool?.evadeOnly) || 0)),
    dodgeOnly: Math.max(0, Math.floor(Number(pool?.dodgeOnly) || 0)),
    parryOnly: Math.max(0, Math.floor(Number(pool?.parryOnly) || 0)),
    painOnly: Math.max(0, Math.floor(Number(pool?.painOnly) || 0))
  };
  cur.total = cur.base + cur.evadeOnly + cur.dodgeOnly + cur.parryOnly + cur.painOnly;

  const normKind = String(kind || "other").trim().toLowerCase();
  const next = { ...cur };
  let spentSlot = null;

  if (normKind === "dodge" || normKind === "swerve") {
    if (next.dodgeOnly > 0) {
      next.dodgeOnly -= 1;
      spentSlot = "dodgeOnly";
    } else if (next.evadeOnly > 0) {
      next.evadeOnly -= 1;
      spentSlot = "evadeOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: cur.parryOnly > 0
          ? "Специализированный слот Парирования нельзя потратить на Уклонение."
          : "Нет доступных Реакций для Уклонения."
      };
    }
  } else if (normKind === "parry") {
    if (next.parryOnly > 0) {
      next.parryOnly -= 1;
      spentSlot = "parryOnly";
    } else if (next.evadeOnly > 0) {
      next.evadeOnly -= 1;
      spentSlot = "evadeOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: cur.dodgeOnly > 0
          ? "Специализированный слот Уклонения/Виража нельзя потратить на Парирование."
          : "Нет доступных Реакций для Парирования."
      };
    }
  } else if (normKind === "pain") {
    if (next.painOnly > 0) {
      next.painOnly -= 1;
      spentSlot = "painOnly";
    } else if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: "Нет доступных Реакций для таланта Боли."
      };
    }
  } else {
    if (next.base > 0) {
      next.base -= 1;
      spentSlot = "base";
    } else {
      return {
        ok: false,
        spentSlot: null,
        nextPool: cur,
        reason: "Нет базовой Реакции (слот «Шаг в Сторону» / специализированные слоты Избегания или Боли не подходят)."
      };
    }
  }

  next.total = next.base + next.evadeOnly + next.dodgeOnly + next.parryOnly + next.painOnly;
  return { ok: true, spentSlot, nextPool: next, reason: "" };
}

function checkFrenzyReactionBlock(actor, kind) {
  if (!isFrenziedActor(actor)) return null;
  const normKind = String(kind || "other").trim().toLowerCase();
  if (normKind === "dodge" || normKind === "swerve") {
    return "В состоянии Ярости (Frenzy) нельзя совершать Уклонение.";
  }
  if (normKind === "parry" && !actorHasBattleRage(actor)) {
    return "В состоянии Ярости (Frenzy) нельзя Парировать (нужен талант Battle Rage / Боевой Гнев).";
  }
  return null;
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

function pickFresherSavedPool(cbSaved, actorSaved, scope, combatant) {
  const cbOk = isSavedPoolValidForScope(cbSaved, scope);
  const actOk = isSavedPoolValidForScope(actorSaved, scope);
  if (cbOk && !actOk) return cbSaved;
  if (actOk && !cbOk) return actorSaved;
  if (!cbOk && !actOk) return null;

  // Оба снимка валидны: учитываем более свежий раунд, затем более свежий timestamp
  // (защита от «бесконечных реакций», когда игрок пишет на actor, но не имеет прав на combatant).
  const cbR = Number(cbSaved.round);
  const actR = Number(actorSaved.round);
  if (Number.isFinite(cbR) && Number.isFinite(actR) && cbR !== actR) {
    return actR > cbR ? actorSaved : cbSaved;
  }
  const cbTs = Number(cbSaved.ts) || 0;
  const actTs = Number(actorSaved.ts) || 0;
  if (actTs !== cbTs) {
    return actTs > cbTs ? actorSaved : cbSaved;
  }
  if (combatant && !canWriteDoc(combatant)) {
    const cbTot = Number(cbSaved.total);
    const actTot = Number(actorSaved.total);
    if (Number.isFinite(cbTot) && Number.isFinite(actTot) && actTot < cbTot) {
      return actorSaved;
    }
  }
  return cbSaved;
}

/** Прочитать текущий пул Реакций (с участника боя и/или актора), привязанный к активному бою. */
export function getTypedReactions(actor, combatant = null) {
  const maxPool = calcDetailedReactions(actor);
  const scope = getActiveCombatScope();
  if (scope.inFoundry && !scope.active && !combatant) {
    return { ...maxPool, max: maxPool };
  }

  const cbSaved = combatant
    ? (getAutoFlag(combatant, FLAG_TYPED_REACTIONS) ?? getFlag(combatant, NS, "turnBudget")?.typed)
    : null;
  const actorSaved = actor ? getAutoFlag(actor, FLAG_TYPED_REACTIONS) : null;
  const saved = combatant
    ? pickFresherSavedPool(cbSaved, actorSaved, scope, combatant)
    : (isSavedPoolValidForScope(actorSaved, scope) ? actorSaved : null);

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

function tagPoolWithCombatScope(pool) {
  const scope = getActiveCombatScope();
  const ts = Date.now();
  if (!scope.active) return { ...pool, ts };
  return {
    ...pool,
    combatId: scope.combatId,
    round: scope.round,
    ts
  };
}

/** Сбросить пул Реакций участника боя / актора на начало хода. */
export async function resetTypedReactions(actor, combatant = null) {
  const maxPool = calcDetailedReactions(actor);
  const tagged = tagPoolWithCombatScope(maxPool);
  if (combatant && canWriteDoc(combatant)) {
    await setFlag(combatant, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
  }
  if (actor && canWriteDoc(actor)) {
    await setFlag(actor, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
  }
  return maxPool;
}

/** Потратить Реакцию выбранного типа и сохранить обновлённый пул. */
export async function consumeActorReaction(actor, kind = "other", combatant = null) {
  const frenzyErr = checkFrenzyReactionBlock(actor, kind);
  if (frenzyErr) {
    return { ok: false, spentSlot: null, nextPool: getTypedReactions(actor, combatant), reason: frenzyErr };
  }
  const current = getTypedReactions(actor, combatant);
  const res = spendTypedReaction(current, kind);
  const scope = getActiveCombatScope();
  if (res.ok && (!scope.inFoundry || scope.active || combatant)) {
    const canWriteCb = Boolean(combatant && canWriteDoc(combatant));
    const canWriteAct = Boolean(actor && canWriteDoc(actor));
    if (!canWriteCb && !canWriteAct) {
      return { ok: false, spentSlot: null, nextPool: current, reason: "no-permission" };
    }
    const tagged = tagPoolWithCombatScope(res.nextPool);
    if (canWriteCb) {
      await setFlag(combatant, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
      await syncCombatantTurnBudget(combatant, res.nextPool);
    }
    if (canWriteAct) {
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

      const tagged = tagPoolWithCombatScope(res.nextPool);
      if (canWriteCb) {
        await setFlag(cb, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
        await syncCombatantTurnBudget(cb, res.nextPool);
      }
      if (canWriteAct) {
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
