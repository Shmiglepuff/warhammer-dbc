// module/automation/combat/reaction-tracker.mjs
// Типизированные пулы Реакций (Base / Dodge-only / Parry-only) и точный калькулятор лучшей защиты.
// Строго зависит только от ../core/utils.mjs (без импортов из module/combat/*) для отсутствия циклов.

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
} from "../core/utils.mjs";
import { getAstartesHouseruleMods } from "../../helpers/houserules.mjs";
import { talentTestMods } from "../../constants/talent-mechanics.mjs";

const FLAG_TYPED_REACTIONS = "typedReactions";
const FLAG_ELITE_REACTIONS = "eliteReactions";
const FLAG_EXTRA_REACTIONS = "extraReactions";

export const SKILL_RANK_BONUS = Object.freeze({
  untrained: -20,
  knows: 0,
  trained: 10,
  veteran: 20,
  expert: 30
});

export const STANCE_DEFENSE_MODS = Object.freeze({
  standard:    { dodgeBonus: 0,  parryBonus: 0 },
  aggressive:  { dodgeBonus: 0,  parryBonus: 0 },
  defensive:   { dodgeBonus: 0,  parryBonus: 0 },
  covering:    { dodgeBonus: 0,  parryBonus: 0 },
  springing:   { dodgeBonus: 10, parryBonus: -10 },
  rapidstrike: { dodgeBonus: 0,  parryBonus: 0 }
});

export const BALANCE_PARRY_MOD = Object.freeze({
  "-2": null,
  "-1": -10,
  "0": 0,
  "1": 10,
  "2": 15
});

const QUALITY_PARRY_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10
});

const PHYSICAL_FATIGUE_CHARS = new Set(["ws", "bs", "s", "ag"]);
const EXEMPT_FATIGUE_CHARS = new Set(["t", "inf", "cor", "cog", "pf"]);

/** Найти Combatant актора в текущем бою (с приоритетом tokenId для несвязанных токенов). */
function findCombatantForActor(actor) {
  const combat = globalThis.game?.combat;
  if (!combat?.started || !actor) return null;
  const tokId = actor.token?.id || actor.getActiveTokens?.()[0]?.id || "";
  if (tokId) {
    const byTok = combat.combatants?.find?.(c => c.tokenId === tokId);
    if (byTok) return byTok;
  }
  return combat.combatants?.find?.(c => c.actorId === actor.id) || null;
}

/** Проверка права записи флагов документа (владелец или ГМ; чистые Node-моки без game разрешены). */
function canWriteDoc(doc) {
  if (!doc) return false;
  if (Boolean(globalThis.game?.user?.isGM)) return true;
  if (doc.isOwner === true) return true;
  if (doc.isOwner === false) return false;
  return !globalThis.game?.user;
}

/** Определить контекст активного боя (чтобы не блокировать игроков вне боя устаревшими флагами). */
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
  if (!actor) return false;
  if (actor.system?.conditions?.frenzied === true) return true;
  if (actor._source?.system?.conditions?.frenzied === true) return true;
  const flag = getAutoFlag(actor, "frenzied");
  return flag === true;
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

/** Извлечь дополнительные элитные/психические Реакции из флагов, поддерживаемых психосил и ActiveEffect актора. */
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

  // Поддерживаемые психосилы: используем предрассчитанное system.psyExtraReactions либо прямой фоллбэк по предметам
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

  // ActiveEffect wda.reactions: используем предрассчитанное system.wda.aeReactions либо прямой фоллбэк по эффектам
  // с дедупликацией против уже учтённых поддерживаемых психосил на самом кастере.
  if (actor?.system?.wda?.aeReactions !== undefined && actor?.system?.wda?.aeReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.wda.aeReactions) || 0));
  } else {
    const efColl = actor?.effects;
    const effects = Array.isArray(efColl)
      ? efColl
      : (Array.isArray(efColl?.contents) ? efColl.contents : (efColl && typeof efColl[Symbol.iterator] === "function" ? [...efColl] : []));
    for (const ef of effects) {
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

const ELDAR_EXTRA_REACT_RACES = new Set(["azuriane", "drukhari", "ynnari", "exodite"]);
const ELDAR_EXTRA_REACT_TRAIT_RE = /Eldarten|Эльдартен|Эльдарское Тело|Druchiiten|Друкхиитен|Друкхарийское Тело|Oteshii|Отешии|Серые Люди/i;
const ACROBATIC_MASTERY_RE = /Acrobatic Mastery|Акробатическое Мастерство/i;
const CRUEL_DESIRE_RE = /Cruel Desire|Жестокое Желание/i;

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

// ── Типизированные пулы Реакций ──────────────────────────────────────────────

/**
 * Рассчитать детальный пул Реакций актора на Раунд по правилам DoomBC:
 *  • Аэльдари (Eldarten/Druchiiten/Oteshii): +1 базовая Реакция.
 *  • Арлекин (Acrobatic Mastery): +2 базовые Реакции вместо +1 (итого 3 базовые до талантов).
 *  • Cruel Desire / Жестокое Желание: +1 Реакция для талантов Боли (`painOnly`).
 *  • Step Aside даёт 1 дополнительную Реакцию на Избегание (`evadeOnly` — и Уклонение, и Парирование).
 *  • Защитная стойка (`defensive`) даёт +1 Реакцию на Избегание рукопашных атак (`evadeOnly`).
 *  • В состоянии Ярости (Frenzy) без Battle Rage Избегание запрещено (спец. слоты Избегания обнуляются);
 *    с Battle Rage разрешено Парирование (Уклонение всё ещё запрещено).
 * @returns {{ base: number, evadeOnly: number, dodgeOnly: number, parryOnly: number, painOnly: number, total: number, notes: string[] }}
 */
export function calcDetailedReactions(actor) {
  if (!actor || isReactionBlockedByCondition(actor)) {
    return { base: 0, evadeOnly: 0, dodgeOnly: 0, parryOnly: 0, painOnly: 0, total: 0, notes: [] };
  }

  const sys = actor.system || {};
  const items = actorItems(actor);

  // Арлекин (Acrobatic Mastery): +2 базовые Реакции вместо +1 (итого 3 базовые до талантов).
  const hasAcrobaticMastery = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => i?.type === "trait" && ACROBATIC_MASTERY_RE.test(String(i.name || "")));
  // Аэльдари / Друкхари / Иннари / Экзодит / Серый Человек: +1 базовая Реакция.
  const hasEldarExtraReact = !hasAcrobaticMastery && (
    ELDAR_EXTRA_REACT_RACES.has(sys.race)
    || sys.subrace === "grayman"
    || items.some(i => i?.type === "trait" && ELDAR_EXTRA_REACT_TRAIT_RE.test(String(i.name || "")))
  );
  const racialReact = hasAcrobaticMastery ? 2 : (hasEldarExtraReact ? 1 : 0);

  // Cruel Desire / Жестокое Желание: +1 Реакция только для талантов, связанных с Болью.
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
      // Арлекин (Ответвления #2787): может брать Step Aside до базового P.b раз (без Unnatural P).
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

/**
 * Чистое списание Реакции из типизированного пула:
 *  - `"dodge"` / `"swerve"`: сначала `dodgeOnly`, затем `evadeOnly` (Step Aside), затем `base` (НИКОГДА `parryOnly`/`painOnly`).
 *  - `"parry"`: сначала `parryOnly`, затем `evadeOnly` (Step Aside / Защитная стойка), затем `base` (НИКОГДА `dodgeOnly`/`painOnly`).
 *  - `"pain"`: сначала `painOnly` (Cruel Desire), затем `base`.
 *  - `"other"`: тратит только `base`.
 * @param {{ base?: number, evadeOnly?: number, dodgeOnly?: number, parryOnly?: number, painOnly?: number }} pool
 * @param {"dodge"|"parry"|"swerve"|"pain"|"other"} kind
 * @returns {{ ok: boolean, spentSlot: "dodgeOnly"|"parryOnly"|"evadeOnly"|"painOnly"|"base"|null, nextPool: object, reason: string }}
 */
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

/** Проверка запрета на Избегание из-за состояния Ярости (Frenzy / Battle Rage). */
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

/** Прочитать текущий пул Реакций (с участника боя или с актора), привязанный к активному бою. */
export function getTypedReactions(actor, combatant = null) {
  const maxPool = calcDetailedReactions(actor);
  const scope = getActiveCombatScope();
  // Вне активного боя в Foundry не применяем устаревшие флаги прошлых боёв
  if (scope.inFoundry && !scope.active && !combatant) {
    return { ...maxPool, max: maxPool };
  }

  const holder = combatant || actor;
  const saved = getAutoFlag(holder, FLAG_TYPED_REACTIONS)
    ?? (combatant ? getFlag(combatant, NS, "turnBudget")?.typed : undefined);
  if (!saved || typeof saved !== "object") {
    return { ...maxPool, max: maxPool };
  }
  if (scope.active) {
    if (saved.combatId && scope.combatId && saved.combatId !== scope.combatId) {
      return { ...maxPool, max: maxPool };
    }
    if (saved.round != null && scope.round != null) {
      const savedR = Number(saved.round);
      if (Number.isFinite(savedR) && (scope.round < savedR || scope.round > savedR + 1)) {
        return { ...maxPool, max: maxPool };
      }
    }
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
  if (!scope.active) return { ...pool };
  return {
    ...pool,
    combatId: scope.combatId,
    round: scope.round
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
    const tagged = tagPoolWithCombatScope(res.nextPool);
    if (combatant && canWriteDoc(combatant)) {
      await setFlag(combatant, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
      await syncCombatantTurnBudget(combatant, res.nextPool);
    }
    if (actor && canWriteDoc(actor)) {
      await setFlag(actor, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
    }
  }
  return res;
}

/** Синхронная проверка доступности типизированного слота Реакции. */
export function checkTypedReactionAvailable(actor, kind = "other", combatant = null) {
  if (!actor) return { ok: false, spentSlot: null, nextPool: null, reason: "Актор не найден." };
  const cb = combatant || findCombatantForActor(actor);
  const pool = getTypedReactions(actor, cb);
  const frenzyErr = checkFrenzyReactionBlock(actor, kind);
  if (frenzyErr) {
    return { ok: false, spentSlot: null, nextPool: pool, reason: frenzyErr, combatant: cb };
  }
  return { ...spendTypedReaction(pool, kind), combatant: cb };
}

/**
 * Проверить и списать типизированную Реакцию при клике на Уклонение / Парирование / Контратаку / Отринуть Ведьму.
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

  const cb = opts.combatant || findCombatantForActor(actor);
  const scope = getActiveCombatScope();
  // Вне активного боя в Foundry не списываем и не блокируем постоянный флаг на акторе
  if (scope.inFoundry && !scope.active && !cb) {
    return {
      allowed: true,
      blocked: false,
      spentSlot: null,
      nextPool: calcDetailedReactions(actor),
      reason: ""
    };
  }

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
    const tagged = tagPoolWithCombatScope(res.nextPool);
    if (cb && canWriteDoc(cb)) {
      await setFlag(cb, MODULE_ID, FLAG_TYPED_REACTIONS, tagged);
      await syncCombatantTurnBudget(cb, res.nextPool);
    }
    if (canWriteDoc(actor)) {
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
}

// ── Точный калькулятор лучшей защиты ─────────────────────────────────────────

/**
 * Проверить штраф Усталости на указанную характеристику по канону DoomBC:
 *   • T, Inf, Cor, Cog, PF: не штрафуются Усталостью.
 *   • Stuff of Nightmares: полный иммунитет к Усталости.
 *   • Tireless: снимает штраф ТОЛЬКО с физических тестов (WS, BS, S, Ag), но НЕ с ментальных (Int, Per, WP, Fel)!
 *   • Mental Fortitude: снимает штраф со ВСЕХ тестов, пока `fatigue.value <= wp.bonus`!
 *   • Feast of Fear: снимает штраф при Ужасе сцены ≥ 6 + shift.
 */
export function evaluateFatiguePenalty(actor, charKey, opts = {}) {
  const fatVal = Number(actor?.system?.fatigue?.value) || 0;
  if (fatVal < 1) return { penalty: 0, immune: false, reason: "" };

  const k = String(charKey || "").toLowerCase();
  if (EXEMPT_FATIGUE_CHARS.has(k)) {
    return { penalty: 0, immune: true, reason: "Характеристика не штрафуется Усталостью" };
  }

  if (isFrenziedActor(actor)) {
    return { penalty: 0, immune: true, reason: "Ярость (Frenzy): игнорирует штраф −10 от Усталости" };
  }

  const hasStuff = hasItemBySlugOrPattern(actor, {
    slug: "stuff-of-nightmares",
    pattern: /\bStuff of Nightmares\b|Существо из Кошмаров/i,
    types: ["trait", "ability"]
  });
  if (hasStuff) {
    return { penalty: 0, immune: true, reason: "Stuff of Nightmares (иммунитет к Усталости)" };
  }

  const hasTireless = hasItemBySlugOrPattern(actor, {
    slug: "tireless",
    pattern: /\bTireless\b|Неутомим/i,
    types: ["talent"]
  });
  if (hasTireless && PHYSICAL_FATIGUE_CHARS.has(k)) {
    return { penalty: 0, immune: true, reason: "Tireless (физические тесты без штрафа Усталости)" };
  }

  const hasMentalFort = hasItemBySlugOrPattern(actor, {
    slug: "mental-fortitude",
    pattern: /\bMental Fortitude\b|Ментальная Стойкость/i,
    types: ["talent"]
  });
  if (hasMentalFort) {
    const wpChar = actor?.system?.characteristics?.wp;
    const wpBonus = wpChar?.bonus !== undefined && wpChar?.bonus !== null
      ? (Number(wpChar.bonus) || 0)
      : Math.floor((Number(wpChar?.total ?? wpChar?.value) || 0) / 10);
    if (fatVal <= wpBonus) {
      return { penalty: 0, immune: true, reason: `Mental Fortitude (Усталость ${fatVal} ≤ W.b ${wpBonus})` };
    }
  }

  const hasFeastOfFear = hasItemBySlugOrPattern(actor, {
    slug: "feast-of-fear",
    pattern: /\bFeast of Fear\b|Пир Страха/i,
    types: ["talent"]
  });
  if (hasFeastOfFear) {
    const sceneNight = globalThis.canvas?.scene?.getFlag?.(NS, "night");
    const terror = opts.nightTerror ?? (sceneNight ? Number(sceneNight.terror) : null);
    const shift = opts.nightShift ?? (sceneNight ? Number(sceneNight.shift) || 0 : 0);
    if (terror != null && Number.isFinite(Number(terror)) && Number(terror) >= 6 + Number(shift)) {
      return { penalty: 0, immune: true, reason: "Feast of Fear (Ужас ночи снимает штраф Усталости)" };
    }
  }

  return { penalty: -10, immune: false, reason: "Усталость −10" };
}

/** Агрегация модификаций оружия (баланс и добавленные/снятые свойства) без импорта combat/*. */
function weaponModParryEffects(actor, weapon) {
  const out = { balanceMod: 0, addProps: [], removeProps: new Set() };
  if (!actor || !weapon) return out;
  for (const mod of actorItems(actor)) {
    if (mod?.type !== "weaponMod" || mod.system?.installedOn !== weapon.id) continue;
    const fx = mod.system?.effects;
    if (!fx) continue;
    out.balanceMod += Number(fx.balanceMod) || 0;
    for (const p of (fx.addProps || [])) out.addProps.push(p);
    for (const k of (fx.removeProps || [])) out.removeProps.add(String(k || "").toLowerCase());
  }
  return out;
}

/** Проверить наличие свойства у оружия (учитывая массив weaponProps, моды и строку special). */
function weaponHasProp(weapon, key, ruPattern = null, modFx = null) {
  const lowerKey = key.toLowerCase();
  if (modFx?.removeProps?.has?.(lowerKey)) return false;
  const props = weapon?.system?.weaponProps;
  if (Array.isArray(props)) {
    for (const p of props) {
      const pk = typeof p === "string" ? p : p?.key;
      if (String(pk || "").toLowerCase() === lowerKey) return true;
    }
  }
  if (Array.isArray(modFx?.addProps)) {
    for (const p of modFx.addProps) {
      const pk = typeof p === "string" ? p : p?.key;
      if (String(pk || "").toLowerCase() === lowerKey) return true;
    }
  }
  if (ruPattern && ruPattern.test(String(weapon?.system?.special || ""))) return true;
  return false;
}

/** Эффективный баланс оружия (совместим с combat.mjs без импорта Foundry). */
function effectiveWeaponBalance(weapon, modBalance = 0) {
  if (!weapon) return -1;
  const sys = weapon.system || {};
  const cls = sys.weaponClass || "melee";
  if (cls !== "melee" && cls !== "thrown") {
    return cls === "pistol" ? -1 : -2;
  }
  const base = (parseInt(sys.balance ?? 0, 10) || 0) + (Number(modBalance) || 0);
  const gripsStr = String(sys.grips || "");
  const grips = gripsStr.match(/П\+Л|1р|2р|Об|Бл|Кл|Мх|Ног|Гол|Хв|П|Л/g) || [];
  const prim = grips[0] || "";
  const chosen = getFlag(weapon, NS, "hudGrip") || prim;
  let raw = base;
  if (chosen === "Бл" || chosen === "Хв") raw = -2;
  else if (chosen === "1р" && prim && prim !== "1р") raw = base - 1;
  return clamp(raw, -2, 2);
}

/**
 * Подобрать парирующее оружие в строгом соответствии с `defense.mjs`:
 * приоритет `mainId || offId || meleeList[0]`, фоллбэк на стрелковое, затем безоружно;
 * бонус +15 даётся ТОЛЬКО при наличии свойства `defensive` у выбранного оружия.
 */
function evaluateParryWeapon(actor, { unarmedAttack = false } = {}) {
  const items = actorItems(actor);
  const equipped = items.filter(i => i.type === "weapon" && i.system?.equipped);
  const meleeList = equipped.filter(i => i.system?.weaponClass === "melee" || i.system?.weaponClass === "thrown");
  const mainId = getFlag(actor, NS, "hudMainHand");
  const offId = getFlag(actor, NS, "hudOffHand");

  const meleeWeapon = meleeList.find(w => w.id === mainId)
    || meleeList.find(w => w.id === offId)
    || meleeList[0]
    || null;
  const rangedFallback = !meleeWeapon
    ? (equipped.find(w => w.id === mainId) || equipped.find(w => w.id === offId) || equipped[0] || null)
    : null;
  const parryWeapon = meleeWeapon || rangedFallback;

  if (parryWeapon) {
    const isMelee = Boolean(meleeWeapon);
    const modFx = weaponModParryEffects(actor, parryWeapon);
    const balance = effectiveWeaponBalance(parryWeapon, modFx.balanceMod);
    const balanceMod = BALANCE_PARRY_MOD[String(balance)];
    if (balanceMod === null || balanceMod === undefined) {
      return { valid: false, weapon: parryWeapon, balance, balanceMod: null, total: -9999, parts: [] };
    }
    const qMod = isMelee ? (QUALITY_PARRY_MOD[String(parryWeapon.system?.quality || "common").toLowerCase()] ?? 0) : 0;
    const defensive = weaponHasProp(parryWeapon, "defensive", /Защитн|Defensive/i, modFx) ? 15 : 0;
    const dueling = (weaponHasProp(parryWeapon, "duelingWeapon", /Дуэлянт|Dueling/i, modFx) || weaponHasProp(parryWeapon, "dueling", null, modFx)) ? 10 : 0;
    const armsMod = unarmedAttack ? 20 : 0;
    const parts = [];
    if (balanceMod !== 0) parts.push(`баланс ${balanceMod > 0 ? "+" : ""}${balanceMod}`);
    if (qMod !== 0) parts.push(`качество ${qMod > 0 ? "+" : ""}${qMod}`);
    if (defensive) parts.push(`Защитное +${defensive}`);
    if (dueling) parts.push(`Дуэлянтское +${dueling}`);
    if (armsMod) parts.push(`против безоружного +${armsMod}`);
    return {
      valid: true,
      weapon: parryWeapon,
      balance,
      balanceMod,
      qMod,
      defensive,
      dueling,
      armsMod,
      total: balanceMod + qMod + defensive + dueling + armsMod,
      parts
    };
  }

  const balanceMod = -10;
  const armsMod = unarmedAttack ? 0 : -20;
  return {
    valid: true,
    weapon: null,
    balance: -1,
    balanceMod,
    qMod: 0,
    defensive: 0,
    dueling: 0,
    armsMod,
    total: balanceMod + armsMod,
    parts: ["безоружный баланс −10", ...(armsMod ? [`безоружный против оружия ${armsMod}`] : [])]
  };
}

/**
 * Точный расчёт эффективных порогов Уклонения и Парирования (с полным breakdown).
 */
export function computeAccurateDefenseScores(actor, opts = {}) {
  const {
    canDodge: rawCanDodge = true,
    canParry: rawCanParry = false,
    dodgeMod = 0,
    parryMod = 0,
    attackerSize = null,
    unarmedAttack = false,
    commandBonus = 0,
    commandDodgeBonus = 0,
    commandParryBonus = 0,
    nightTerror = null,
    nightShift = 0,
    reactionPool = null
  } = opts;

  const breakdown = {
    dodge: [],
    parry: [],
    dodgeBlockedReason: "",
    parryBlockedReason: "",
    vehicleMode: null
  };

  if (!actor || actor.type === "horde" || actor.type === "ship") {
    breakdown.dodgeBlockedReason = "Тип актора не использует физическое Избегание.";
    breakdown.parryBlockedReason = "Тип актора не использует Парирование.";
    return { dodgeScore: null, parryScore: null, canDodge: false, canParry: false, vehiclePick: null, breakdown };
  }

  if (actor.type === "vehicle") {
    const der = actor.system?.derived || {};
    if (der.walker) {
      breakdown.vehicleMode = "walker";
      return { dodgeScore: null, parryScore: null, swerveScore: null, canDodge: true, canParry: false, vehiclePick: "dodge", breakdown };
    }
    let swerveOk = !der.swerveDisabled;
    if (swerveOk && reactionPool) {
      const hasSwerveSlot = (Number(reactionPool.dodgeOnly) || 0) > 0
        || (Number(reactionPool.evadeOnly) || 0) > 0
        || (Number(reactionPool.base) || 0) > 0;
      if (!hasSwerveSlot) {
        swerveOk = false;
        breakdown.dodgeBlockedReason = "Нет доступного слота Реакции для Виража.";
      }
    }
    const op = Number(der.effectiveOperate ?? actor.system?.operate) || 0;
    const sMod = Number(der.swerveMod) || 0;
    const swerveScore = swerveOk ? (op + sMod + (Number(dodgeMod) || 0)) : null;
    breakdown.vehicleMode = swerveOk ? "swerve" : "disabled";
    if (swerveOk) {
      breakdown.dodge.push(`Operate ${op}`);
      if (sMod) breakdown.dodge.push(`Вираж ${sMod > 0 ? "+" : ""}${sMod}`);
      if (dodgeMod) breakdown.dodge.push(`атака ${dodgeMod > 0 ? "+" : ""}${dodgeMod}`);
    } else if (!breakdown.dodgeBlockedReason) {
      breakdown.dodgeBlockedReason = "Техника не может совершать Вираж.";
    }
    return {
      dodgeScore: swerveScore,
      parryScore: null,
      swerveScore,
      canDodge: false,
      canParry: false,
      vehiclePick: swerveOk ? "swerve" : null,
      breakdown
    };
  }

  if (isReactionBlockedByCondition(actor)) {
    breakdown.dodgeBlockedReason = "Состояние блокирует Реакции (Оглушён/Беспомощен/Ступор/Без сознания).";
    breakdown.parryBlockedReason = breakdown.dodgeBlockedReason;
    return { dodgeScore: null, parryScore: null, canDodge: false, canParry: false, vehiclePick: null, breakdown };
  }

  const sys = actor.system || {};
  const chars = sys.characteristics || {};
  const skills = sys.skills || {};
  const c = sys.conditions || {};
  const stanceKey = sys.meleeStance || "standard";
  const stance = STANCE_DEFENSE_MODS[stanceKey] || STANCE_DEFENSE_MODS.standard;

  let canDodge = Boolean(rawCanDodge) && dodgeMod > -900;
  let canParry = Boolean(rawCanParry) && parryMod > -900;

  if (isFrenziedActor(actor)) {
    if (canDodge) {
      canDodge = false;
      breakdown.dodgeBlockedReason = "В состоянии Ярости (Frenzy) нельзя Уклоняться.";
    }
    if (canParry && !actorHasBattleRage(actor)) {
      canParry = false;
      breakdown.parryBlockedReason = "В состоянии Ярости (Frenzy) нельзя Парировать (нужен Battle Rage / Боевой Гнев).";
    }
  }

  if (reactionPool) {
    const hasDodgeSlot = (Number(reactionPool.dodgeOnly) || 0) > 0
      || (Number(reactionPool.evadeOnly) || 0) > 0
      || (Number(reactionPool.base) || 0) > 0;
    const hasParrySlot = (Number(reactionPool.parryOnly) || 0) > 0
      || (Number(reactionPool.evadeOnly) || 0) > 0
      || (Number(reactionPool.base) || 0) > 0;
    if (canDodge && !hasDodgeSlot) {
      canDodge = false;
      breakdown.dodgeBlockedReason = "Нет доступного слота Реакции для Уклонения.";
    }
    if (canParry && !hasParrySlot) {
      canParry = false;
      breakdown.parryBlockedReason = "Нет доступного слота Реакции для Парирования.";
    }
  }

  const pronePen = c.prone ? -20 : 0;
  const blindedPen = c.blinded ? -30 : 0;

  // ── Уклонение (Dodge / Ag) ────────────────────────────────────────────────
  let dodgeScore = null;
  if (canDodge) {
    const ag = Number(chars.ag?.total ?? chars.ag?.value ?? 0) || 0;
    const dRank = SKILL_RANK_BONUS[skills.dodge?.rank ?? "untrained"] ?? -20;
    const stBonus = stance.dodgeBonus || 0;
    const cloneBonus = Number(sys.cloneField?.bonus) || 0;
    const holoBonus = Number(sys.holoField?.dodgeBonus) || 0;
    const fieldNimble = Number(sys.fieldNimble) || 0;
    const armorAgiMod = Number(sys.armorQualityMods?.agiMod) || 0;
    const fat = evaluateFatiguePenalty(actor, "ag", { nightTerror, nightShift });

    let talentBonus = 0;
    if (["character", "daemon", "demonPrince"].includes(actor.type)) {
      for (const t of talentTestMods(actor, { skillKey: "dodge" })) {
        if (!t.auto || !t.mod) continue;
        talentBonus += Number(t.mod) || 0;
        breakdown.dodge.push(`${t.talent || t.label} ${t.mod >= 0 ? "+" : ""}${t.mod}`);
      }
    }

    const cmd = (Number(commandBonus) || 0) + (Number(commandDodgeBonus) || 0);

    dodgeScore = ag + dRank + stBonus + cloneBonus + holoBonus + fieldNimble
      + armorAgiMod + fat.penalty + pronePen + blindedPen + talentBonus + cmd + (Number(dodgeMod) || 0);

    breakdown.dodge.unshift(`Ag ${ag}`, `навык ${dRank >= 0 ? "+" : ""}${dRank}`);
    if (stBonus) breakdown.dodge.push(`стойка ${stBonus > 0 ? "+" : ""}${stBonus}`);
    if (cloneBonus) breakdown.dodge.push(`Клон-поле +${cloneBonus}`);
    if (holoBonus) breakdown.dodge.push(`Голо-поле +${holoBonus}`);
    if (fieldNimble) breakdown.dodge.push(`Рассеивающее поле +${fieldNimble}`);
    if (armorAgiMod) breakdown.dodge.push(`броня (качество) ${armorAgiMod}`);
    if (fat.penalty) breakdown.dodge.push(fat.reason);
    else if (fat.immune && (Number(sys.fatigue?.value) || 0) >= 1) breakdown.dodge.push(`${fat.reason} (±0)`);
    if (pronePen) breakdown.dodge.push(`лежит ${pronePen}`);
    if (blindedPen) breakdown.dodge.push(`ослеплён ${blindedPen}`);
    if (cmd) breakdown.dodge.push(`Командование ${cmd > 0 ? "+" : ""}${cmd}`);
    if (dodgeMod) breakdown.dodge.push(`атака ${dodgeMod > 0 ? "+" : ""}${dodgeMod}`);
  } else if (!breakdown.dodgeBlockedReason) {
    breakdown.dodgeBlockedReason = "Уклонение недоступно для этой атаки.";
  }

  // ── Парирование (Parry / WS) ──────────────────────────────────────────────
  let parryScore = null;
  if (canParry) {
    const ws = Number(chars.ws?.total ?? chars.ws?.value ?? 0) || 0;
    const pRank = SKILL_RANK_BONUS[skills.parry?.rank ?? "untrained"] ?? -20;
    const defSize = Number(sys.sizeTotal ?? sys.size) || 0;
    const sizeDiff = (attackerSize !== null && attackerSize !== undefined && Number.isFinite(Number(attackerSize)) && Number(attackerSize) > -90)
      ? (Number(attackerSize) - defSize)
      : 0;

    if (sizeDiff >= 4) {
      canParry = false;
      breakdown.parryBlockedReason = `Разница Размеров +${sizeDiff} (4+ — парирование невозможно).`;
    } else if (sizeDiff > 0 && pRank < sizeDiff * 10) {
      canParry = false;
      breakdown.parryBlockedReason = `Разница Размеров +${sizeDiff} требует Parry +${sizeDiff * 10} (сейчас ${pRank >= 0 ? "+" : ""}${pRank}).`;
    } else {
      const weap = evaluateParryWeapon(actor, { unarmedAttack });
      if (!weap.valid) {
        canParry = false;
        breakdown.parryBlockedReason = `Оружием «${weap.weapon?.name || "?"}» нельзя парировать (Баланс ${weap.balance}).`;
      } else {
        const stBonus = stance.parryBonus || 0;
        const fat = evaluateFatiguePenalty(actor, "ws", { nightTerror, nightShift });

        let talentBonus = 0;
        let hasWallOfIronFaithAuto = false;
        if (["character", "daemon", "demonPrince"].includes(actor.type)) {
          for (const t of talentTestMods(actor, { skillKey: "parry" })) {
            if (!t.auto || !t.mod) continue;
            talentBonus += Number(t.mod) || 0;
            if (/Wall of Iron Faith/i.test(String(t.talent || t.key || ""))) hasWallOfIronFaithAuto = true;
            breakdown.parry.push(`${t.talent || t.label} ${t.mod >= 0 ? "+" : ""}${t.mod}`);
          }
        }
        const inDefOrCover = stanceKey === "defensive" || stanceKey === "covering";
        if (!hasWallOfIronFaithAuto && inDefOrCover && hasItemBySlugOrPattern(actor, {
          slug: "wall-of-iron-faith",
          pattern: /\bWall of Iron Faith\b|Стена Стойкости|\bShield Stance\b|Стойка Щита/i,
          types: ["talent"]
        })) {
          talentBonus += 10;
          breakdown.parry.push("Wall of Iron Faith +10");
        }

        const cmd = (Number(commandBonus) || 0) + (Number(commandParryBonus) || 0);

        parryScore = ws + pRank + weap.total + stBonus + fat.penalty
          + pronePen + blindedPen + talentBonus + cmd + (Number(parryMod) || 0);

        breakdown.parry.unshift(`WS ${ws}`, `навык ${pRank >= 0 ? "+" : ""}${pRank}`, ...weap.parts);
        if (stBonus) breakdown.parry.push(`стойка ${stBonus > 0 ? "+" : ""}${stBonus}`);
        if (fat.penalty) breakdown.parry.push(fat.reason);
        else if (fat.immune && (Number(sys.fatigue?.value) || 0) >= 1) breakdown.parry.push(`${fat.reason} (±0)`);
        if (pronePen) breakdown.parry.push(`лежит ${pronePen}`);
        if (blindedPen) breakdown.parry.push(`ослеплён ${blindedPen}`);
        if (cmd) breakdown.parry.push(`Командование ${cmd > 0 ? "+" : ""}${cmd}`);
        if (parryMod) breakdown.parry.push(`атака ${parryMod > 0 ? "+" : ""}${parryMod}`);
      }
    }
  } else if (!breakdown.parryBlockedReason) {
    breakdown.parryBlockedReason = "Парирование недоступно для этой атаки.";
  }

  return {
    dodgeScore,
    parryScore,
    canDodge: dodgeScore !== null,
    canParry: parryScore !== null,
    vehiclePick: null,
    breakdown
  };
}

/**
 * Выбрать оптимальный способ защиты с учётом всех реальных порогов и ограничений.
 * @returns {{ pick: "parry"|"dodge"|"swerve"|null, dodgeScore: number|null, parryScore: number|null, breakdown: object }}
 */
export function chooseAccurateBestDefense(actor, opts = {}) {
  const res = computeAccurateDefenseScores(actor, opts);
  if (res.vehiclePick !== null) {
    return {
      pick: res.vehiclePick,
      dodgeScore: res.dodgeScore,
      parryScore: res.parryScore,
      swerveScore: res.swerveScore ?? null,
      breakdown: res.breakdown
    };
  }
  if (!res.canDodge && !res.canParry) {
    return { pick: null, dodgeScore: null, parryScore: null, breakdown: res.breakdown };
  }
  if (res.canParry && !res.canDodge) {
    return { pick: "parry", dodgeScore: null, parryScore: res.parryScore, breakdown: res.breakdown };
  }
  if (res.canDodge && !res.canParry) {
    return { pick: "dodge", dodgeScore: res.dodgeScore, parryScore: null, breakdown: res.breakdown };
  }
  const pick = res.parryScore >= res.dodgeScore ? "parry" : "dodge";
  return {
    pick,
    dodgeScore: res.dodgeScore,
    parryScore: res.parryScore,
    breakdown: res.breakdown
  };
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
