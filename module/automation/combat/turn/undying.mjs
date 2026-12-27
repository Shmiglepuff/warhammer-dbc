// module/automation/combat/turn/undying.mjs
// Автоматизация черты Undying / Неумирающий:
// обратный отсчёт 1d10 раундов ТОЛЬКО при смертельном состоянии + предупреждение ГМу на 0.

import {
  MODULE_ID,
  setFlag,
  unsetFlag,
  getAutoFlag,
  hasItemBySlugOrPattern,
  evaluateDice,
  pluralRu
} from "../../core/utils.mjs";

const FLAG_UNDYING_ROUNDS = "undyingRounds";

/** Разобрать сохранённое состояние Undying (поддерживает и `{ remaining, expired }`, и legacy-число). */
function parseUndyingState(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "object") {
    const rem = Number(raw.remaining);
    if (!Number.isFinite(rem)) return null;
    const cleanRem = Math.max(0, Math.floor(rem));
    return { remaining: cleanRem, expired: Boolean(raw.expired) || cleanRem <= 0 };
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  const cleanRem = Math.max(0, Math.floor(num));
  return { remaining: cleanRem, expired: cleanRem <= 0 };
}

/** Проверить, истёк ли обратный отсчёт Undying (0 раундов / expired: true). */
export function isUndyingExpired(actor) {
  if (!actor) return false;
  const state = parseUndyingState(getAutoFlag(actor, FLAG_UNDYING_ROUNDS));
  return Boolean(state && (state.expired || state.remaining <= 0));
}

/** Снять устаревшие флаги обратного отсчёта Undying, если актор вылечился (`wounds > 0 && critical <= 0`). */
export async function clearStaleUndyingFlags(actor, { force = false } = {}) {
  if (!actor) return false;
  const hasRounds = getAutoFlag(actor, FLAG_UNDYING_ROUNDS) !== undefined;
  const hasLethal = getAutoFlag(actor, "undyingLethal") !== undefined;
  if (!hasRounds && !hasLethal) return false;
  const wounds = Number(actor.system?.wounds?.value) || 0;
  const critical = Number(actor.system?.wounds?.critical) || 0;
  if (!force && !(wounds > 0 && critical <= 0)) return false;
  if (hasRounds) await unsetFlag(actor, MODULE_ID, FLAG_UNDYING_ROUNDS);
  if (hasLethal) await unsetFlag(actor, MODULE_ID, "undyingLethal");
  return true;
}

/** Проверить наличие черты Undying / Неумирающий. */
export function actorHasUndying(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "undying",
    pattern: /\bUndying\b|Неумирающ|Reanimation\s*Protocol|Реанимационн[а-яё]*\s+Протокол/i,
    types: ["trait", "ability"]
  });
}

/**
 * Отслеживание обратного отсчёта Undying (1d10 раундов) ТОЛЬКО при смертельном состоянии
 * (`dead` статус, `combatant.defeated`, флаг `undyingLethal`, `opts.lethal` или `critical >= 10`).
 * НЕ запускается на лёгком критическом уроне (`critical < 10` без смертельного маркера).
 */
export async function resolveUndyingStatus(actor, opts = {}) {
  if (!actor || !actorHasUndying(actor)) {
    return {
      triggered: false,
      active: false,
      started: false,
      expired: false,
      warnGM: false,
      prevRounds: null,
      remainingRounds: null,
      roll: null,
      note: ""
    };
  }

  const wounds = Number(actor.system?.wounds?.value) || 0;
  const critical = Number(actor.system?.wounds?.critical) || 0;
  const isLethal = Boolean(opts.lethal)
    // После стабилизации отметка смерти на токене может ещё не быть снята.
    || ((critical > 0 || wounds <= 0) && (
      Boolean(actor.statuses?.has?.("dead"))
      || Boolean(opts.combatant?.defeated)
      || Boolean(getAutoFlag(actor, "undyingLethal"))
    ))
    || critical >= 10;

  const storedRaw = opts.undyingRounds !== undefined
    ? opts.undyingRounds
    : getAutoFlag(actor, FLAG_UNDYING_ROUNDS);
  const parsedState = parseUndyingState(storedRaw);
  const hasStored = parsedState !== null;
  const stored = hasStored ? parsedState.remaining : null;

  if (!hasStored && !isLethal) {
    return {
      triggered: false,
      active: false,
      started: false,
      expired: false,
      warnGM: false,
      prevRounds: null,
      remaining: null,
      remainingRounds: null,
      roll: null,
      note: ""
    };
  }

  // Стабилизация: критические раны полностью вылечены (даже если статус dead ещё не сняли вручную)
  if (hasStored && critical <= 0) {
    if (!opts.dryRun) {
      await unsetFlag(actor, MODULE_ID, FLAG_UNDYING_ROUNDS);
      if (getAutoFlag(actor, "undyingLethal") !== undefined) {
        await unsetFlag(actor, MODULE_ID, "undyingLethal");
      }
    }
    return {
      triggered: true,
      active: false,
      started: false,
      expired: false,
      warnGM: false,
      prevRounds: stored,
      remaining: null,
      remainingRounds: null,
      roll: null,
      note: `Undying: критические ранения устранены (Раны ${wounds}) — отсчёт гибели снят.`
    };
  }

  // Отсчёт уже достиг 0 на предыдущем ходу: больше не тикаем и не спамим ГМа
  if (hasStored && (parsedState.expired || stored <= 0)) {
    return {
      triggered: false,
      active: false,
      started: false,
      expired: true,
      warnGM: false,
      prevRounds: 0,
      remaining: 0,
      remainingRounds: 0,
      roll: null,
      note: ""
    };
  }

  if (!hasStored) {
    const dice = opts.initialRounds != null
      ? { total: Math.max(1, Math.floor(Number(opts.initialRounds))), roll: null }
      : await evaluateDice("1d10", { rollFn: opts.rollFn });
    const initial = Math.max(1, Number(dice.total) || 1);
    const remaining = opts.decrementOnInit ? Math.max(0, initial - 1) : initial;
    const expired = remaining <= 0;

    if (!opts.dryRun) {
      await setFlag(actor, MODULE_ID, FLAG_UNDYING_ROUNDS, { remaining, expired });
    }

    const rWord = pluralRu(remaining, "раунд", "раунда", "раундов");
    const note = expired
      ? `Undying: бросок 1d10 = ${initial} — отсчёт мгновенно дошёл до 0! ГМ: существо окончательно гибнет.`
      : `Undying: вместо мгновенной смерти запущен отсчёт 1d10 = ${initial} (осталось ${remaining} ${rWord}).`;

    return {
      triggered: true,
      active: !expired,
      started: true,
      expired,
      warnGM: expired,
      prevRounds: null,
      remaining,
      remainingRounds: remaining,
      roll: initial,
      rollObj: dice.roll,
      note
    };
  }

  const next = Math.max(0, stored - 1);
  const expired = next <= 0;

  if (!opts.dryRun) {
    await setFlag(actor, MODULE_ID, FLAG_UNDYING_ROUNDS, { remaining: next, expired });
    if (expired && getAutoFlag(actor, "undyingLethal") !== undefined) {
      await unsetFlag(actor, MODULE_ID, "undyingLethal");
    }
  }

  const rWord = pluralRu(next, "раунд", "раунда", "раундов");
  const note = expired
    ? `Undying: обратный отсчёт достиг 0 (было ${stored})! ⚠️ ГМ: существо окончательно гибнет, если не стабилизировано.`
    : `Undying: обратный отсчёт ${stored} → ${next} ${rWord} до гибели.`;

  return {
    triggered: true,
    active: !expired,
    started: false,
    expired,
    warnGM: expired,
    prevRounds: stored,
    remaining: next,
    remainingRounds: next,
    roll: null,
    rollObj: null,
    note
  };
}
