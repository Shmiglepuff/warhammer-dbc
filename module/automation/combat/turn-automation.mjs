// module/automation/combat/turn-automation.mjs
// Автоматизация черт и состояний на границах хода боя:
//   • Regeneration (X) / Haemonculus regen (единая формула Math.max, подавление огнём/кислотой/варпом)
//   • Stuff of Nightmares (превентивный preUpdateActor-блок + авто-снятие bleeding, stunned, stunnedRounds, poisoned)
//   • Undying (обратный отсчёт 1d10 раундов ТОЛЬКО при смертельном состоянии + предупреждение ГМу на 0)
// Строго зависит только от ../core/utils.mjs (без импортов из module/combat/*) для отсутствия циклов.

import {
  NS,
  MODULE_ID,
  esc,
  unescapeHtmlEntities,
  getFlag,
  setFlag,
  unsetFlag,
  getAutoFlag,
  getSetting,
  isActiveGM,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  extractTraitRating,
  evaluateDice,
  pluralRu,
  postChatCard
} from "../core/utils.mjs";

const FLAG_REGEN_SUPPRESSED = "regenSuppressed";
const FLAG_UNDYING_ROUNDS = "undyingRounds";

/** Проверить, находится ли актор в состоянии Ярости (нативное conditions.frenzied или legacy-флаг). */
function isFrenziedActor(actor) {
  if (!actor) return false;
  if (actor.system?.conditions?.frenzied === true) return true;
  if (actor._source?.system?.conditions?.frenzied === true) return true;
  return getAutoFlag(actor, "frenzied") === true;
}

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

/** Удалить `<div class="...">...</div>` с произвольной вложенностью внутренних `<div>`. */
function stripDivBlocksByClass(html, classNames) {
  let out = String(html || "");
  if (!out || !classNames?.length) return out;
  const openRe = new RegExp(`<div\\b[^>]*class="[^"]*\\b(?:${classNames.join("|")})\\b[^"]*"[^>]*>`, "gi");
  let safety = 0;
  while (safety++ < 32) {
    openRe.lastIndex = 0;
    const m = openRe.exec(out);
    if (!m) break;
    const startIdx = m.index;
    let pos = startIdx + m[0].length;
    let depth = 1;
    const tagRe = /<(\/?)div\b[^>]*>/gi;
    tagRe.lastIndex = pos;
    let endIdx = out.length;
    while (depth > 0) {
      const tm = tagRe.exec(out);
      if (!tm) {
        endIdx = out.length;
        break;
      }
      if (tm[1] === "/") depth -= 1;
      else depth += 1;
      if (depth === 0) endIdx = tm.index + tm[0].length;
    }
    out = out.slice(0, startIdx) + " " + out.slice(endIdx);
  }
  return out;
}

/**
 * Чистая оценка броска d100 по правилам DoomBC (стр. 25):
 *   • Предел ≤ 0 → автоматический провал
 *   • 1–5 → Критический Успех (если Предел > 0)
 *   • critFailAt+ (96+, при отравлении 86+) → Критический Провал
 *   • Unnatural X → +floor(X/2) Успехов при Успехе
 */
export function evalD100Test(rv, threshold, { unnatural = 0, critFailAt = 96 } = {}) {
  const roll = Number(rv) || 100;
  const thr = Number(threshold) || 0;
  const autoFail = thr <= 0;
  const critSuccess = !autoFail && roll <= 5;
  const critFail = roll >= critFailAt;
  const success = !autoFail && !critFail && (roll <= thr || critSuccess);
  let deg = success
    ? Math.max(1, Math.floor((thr - roll) / 10) + 1)
    : Math.max(1, Math.floor((roll - thr) / 10) + 1);
  const unnaturalDeg = success ? Math.max(0, Math.floor((Number(unnatural) || 0) / 2)) : 0;
  deg += unnaturalDeg;
  return { success, deg, critSuccess, critFail, autoFail, unnaturalDeg };
}

/** Применить плоский словарь обновлений `updates` к актору (через actor.update или прямую мутацию в тестах). */
async function applyActorUpdates(actor, updates, { dryRun = false } = {}) {
  if (dryRun || !actor || !updates || Object.keys(updates).length === 0) return;
  if (typeof actor.update === "function") {
    await actor.update(updates, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
    return;
  }
  for (const [dotPath, val] of Object.entries(updates)) {
    const parts = dotPath.split(".");
    let cur = actor;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = val;
  }
}

/** Проверить наличие черты Undying / Неумирающий. */
export function actorHasUndying(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "undying",
    pattern: /\bUndying\b|Неумирающ/i,
    types: ["trait", "ability"]
  });
}

/** Проверить наличие черты Stuff of Nightmares / Существо из Кошмаров. */
export function actorHasStuffOfNightmares(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "stuff-of-nightmares",
    pattern: /\bStuff of Nightmares\b|Существо из Кошмаров/i,
    types: ["trait", "ability"]
  });
}

/** Найти актора по имени с приоритетом несвязанных токенов: боевой трекер → сцена → мировые акторы. */
export function resolveActorByName(targetName) {
  const name = String(targetName || "").trim();
  if (!name) return null;

  const combatants = globalThis.game?.combat?.combatants;
  if (combatants) {
    const list = Array.isArray(combatants) ? combatants : (combatants.contents || [...combatants]);
    const cb = list.find(c => c?.actor?.name === name || c?.name === name);
    if (cb?.actor) return cb.actor;
  }

  const placeables = globalThis.canvas?.tokens?.placeables;
  if (Array.isArray(placeables)) {
    const tok = placeables.find(t => t?.actor?.name === name || t?.name === name);
    if (tok?.actor) return tok.actor;
  }

  const actors = globalThis.game?.actors;
  if (actors) {
    if (typeof actors.find === "function") return actors.find(a => a?.name === name) || null;
    if (Array.isArray(actors)) return actors.find(a => a?.name === name) || null;
  }
  return null;
}

/** Получить рейтинг Регенерации: Math.max(черта Regeneration (X), haemActive.regen) — синхронизировано с derived-effects.mjs. */
export function getRegenerationRating(actor) {
  if (!actor) return 0;
  const traitItems = findItemsBySlugOrPattern(actor, {
    slug: "regeneration",
    pattern: /^(?:Regeneration|Регенерация)\b/i,
    types: ["trait", "ability", "mutation"]
  });
  let traitRating = 0;
  for (const it of traitItems) {
    if (/Wraithbone/i.test(String(it.name || ""))) continue;
    const r = Math.max(1, extractTraitRating(it, 1));
    traitRating = Math.max(traitRating, r);
  }
  const haemRegen = Math.max(0, Number(actor.system?.haemActive?.regen) || 0);
  return Math.max(traitRating, haemRegen);
}

/** Выставить флаг подавления Регенерации (после урона огнём/кислотой/варпом). */
export async function suppressRegeneration(actor, reason = "fire", round = null) {
  if (!actor) return null;
  const payload = { active: true, reason: String(reason || "fire"), round, ts: Date.now() };
  await setFlag(actor, MODULE_ID, FLAG_REGEN_SUPPRESSED, payload);
  return payload;
}

/** Снять флаг подавления Регенерации. */
export async function clearRegenerationSuppression(actor) {
  if (!actor) return;
  await unsetFlag(actor, MODULE_ID, FLAG_REGEN_SUPPRESSED);
}

/**
 * Определить по HTML карточки урона (и опциональному объекту ChatMessage),
 * подавляет ли этот урон Регенерацию (огонь, кислота, варп).
 * Вырезает имя атакующего и блок поглощения/брони (Мукраноид и т.п.), чтобы исключить ложные срабатывания.
 * @returns {"fire"|"acid"|"warp"|null}
 */
export function detectRegenSuppressingDamage(htmlText, message = null) {
  const txt = String(htmlText || message?.content || "");
  if (!txt) return null;
  if (!/Непоглощённый урон/i.test(txt)) return null;

  if (message) {
    const atkFlag = getFlag(message, NS, "attack");
    const sub = String(atkFlag?.opts?.subtype || atkFlag?.subtype || "").trim().toLowerCase();
    if (sub === "fl") return "fire";
    if (sub === "ac") return "acid";
    if (atkFlag?.opts?.warpSoak || atkFlag?.warpSoak) return "warp";
  }

  if (/Варп-Оружие|\bWarp\s*Weapon\b/i.test(txt)) return "warp";

  const sanitized = stripDivBlocksByClass(txt, ["dmg-absorption-detail", "dmg-critical-block"])
    .replace(/Источник\s*:\s*<b>[\s\S]*?<\/b>/gi, "Источник:")
    .replace(/Мукраноид[^\n<·]*/gi, " ")
    .replace(/AP\s*брони[^\n<]*/gi, " ")
    .replace(/Поглощение\s*:[^\n<]*/gi, " ");

  if (/Кислот|Коррози|\bAcid\b|\bCorros|\(Ac\)/i.test(sanitized)) return "acid";
  if (/Горение|Огнем[ёе]т|Мельта|Инферно|Пиромант|Плазм[^\n<]*огн|Огонь|Пламя|\bFlame\b|\bFlamer\b|\bMelta\b|\bInferno\b|\bFire\b|E\(Fl\)/i.test(sanitized)) {
    return "fire";
  }
  return null;
}

// ── 1. Регенерация (Regeneration) ────────────────────────────────────────────

/**
 * Обработать тик Регенерации в начале хода актора.
 * Пропускает, если Раны полные (если не разрешено лечение крита при 0 Ран) или Регенерация подавлена.
 */
export async function resolveRegenerationTick(actor, opts = {}) {
  const prevWounds = Number(actor?.system?.wounds?.value) || 0;
  const maxWounds = Number(actor?.system?.wounds?.max) || 0;
  const prevCritical = Number(actor?.system?.wounds?.critical) || 0;
  const rating = getRegenerationRating(actor);

  if (rating <= 0) {
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: ""
    };
  }

  const suppFlag = getAutoFlag(actor, FLAG_REGEN_SUPPRESSED);
  const suppressed = Boolean(opts.suppressed)
    || Boolean(suppFlag && (suppFlag === true || typeof suppFlag === "string" || suppFlag.active !== false));

  const allowCritHeal = opts.allowCriticalHeal !== undefined
    ? Boolean(opts.allowCriticalHeal)
    : (actorHasUndying(actor) && !isUndyingExpired(actor));
  const canHealCrit = allowCritHeal && prevWounds === 0 && prevCritical > 0;
  const missing = Math.max(0, maxWounds - prevWounds);

  // Окончательно погибший Undying (отсчёт достиг 0) больше не регенерирует
  if (isUndyingExpired(actor) && prevWounds <= 0 && prevCritical > 0) {
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: ""
    };
  }

  if (missing <= 0 && !canHealCrit) {
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: "Раны уже на максимуме — Регенерация не требуется."
    };
  }

  if (suppressed) {
    const reasonKey = typeof opts.suppressed === "string"
      ? opts.suppressed
      : (typeof suppFlag === "string" ? suppFlag : (suppFlag?.reason || "огонь/кислота/варп"));
    const reasonRu = ({ fire: "огонь", acid: "кислота", warp: "варп" })[reasonKey] || reasonKey;
    if (!opts.dryRun && opts.clearSuppression !== false && suppFlag) {
      await clearRegenerationSuppression(actor);
    }
    return {
      triggered: true,
      suppressed: true,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: `Регенерация (${rating}) подавлена в этот Ход (источник: ${reasonRu}).`
    };
  }

  const tChar = actor.system?.characteristics?.t || {};
  const tTotal = Number(tChar.total ?? tChar.value ?? 0) || 0;
  const haemPen = -5 * (Number(actor.system?.conditions?.haemorrhagingLevel) || 0);
  const threshold = tTotal + haemPen + (Number(opts.mod) || 0);
  const daemonicTb = Number(actor.system?.daemonicTb) || 0;
  const legacyUnT = Math.max(
    0,
    (Number(actor.system?.traitCharBonus?.t) || 0)
      - daemonicTb
      + (Number(actor.system?.pathCharBonus?.t) || 0)
      + (Number(tChar.supernatural) || 0)
  );
  const derivedUnT = (tChar.bonus !== undefined && tChar.bonus !== null && Number.isFinite(Number(tChar.bonus)))
    ? Math.max(0, (Number(tChar.bonus) - Math.floor(tTotal / 10)) - daemonicTb)
    : 0;
  const unT = Math.max(legacyUnT, derivedUnT);

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  const roll = dice.total;
  const test = evalD100Test(roll, threshold, { unnatural: unT, critFailAt: 96 });

  let nextWounds = prevWounds;
  let nextCritical = prevCritical;
  let healed = 0;
  let critHealed = 0;
  const updates = {};

  if (test.success) {
    if (canHealCrit) {
      critHealed = Math.min(prevCritical, rating);
      nextCritical = prevCritical - critHealed;
      const leftover = rating - critHealed;
      const woundPart = leftover > 0 ? Math.min(missing, leftover) : 0;
      nextWounds = prevWounds + woundPart;
      healed = critHealed + woundPart;
      updates["system.wounds.critical"] = nextCritical;
      if (nextWounds !== prevWounds) updates["system.wounds.value"] = nextWounds;
    } else {
      healed = Math.min(missing, rating);
      nextWounds = prevWounds + healed;
      updates["system.wounds.value"] = nextWounds;
    }
    await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });
  }

  const note = test.success
    ? (critHealed > 0
      ? `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — успех! Крит ${prevCritical} → ${nextCritical}${nextWounds !== prevWounds ? `, Раны ${prevWounds} → ${nextWounds}` : ""}.`
      : `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — успех! Восстановлено +${healed} Ран (${prevWounds} → ${nextWounds}).`)
    : `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — провал.`;

  return {
    triggered: true,
    suppressed: false,
    success: test.success,
    healed,
    critHealed,
    prevWounds,
    nextWounds,
    prevCritical,
    nextCritical,
    roll,
    rollObj: dice.roll,
    threshold,
    test,
    updates,
    note
  };
}

// ── 2. Существо из Кошмаров (Stuff of Nightmares) ────────────────────────────

/**
 * Превентивная санитация объекта `changes` в `preUpdateActor` для существ с Stuff of Nightmares:
 * не даёт `bleeding`, `stunned`, `stunnedRounds`, `poisoned` включиться до того, как `turn-effects.mjs` успеет сработать.
 * @returns {{ blocked: string[], modified: boolean }}
 */
export function sanitizeStuffOfNightmaresChanges(actor, changes) {
  if (!actor || !changes || typeof changes !== "object" || !actorHasStuffOfNightmares(actor)) {
    return { blocked: [], modified: false };
  }

  const blocked = [];
  const checkBoolField = (field, label) => {
    const flatKey = `system.conditions.${field}`;
    if (Object.prototype.hasOwnProperty.call(changes, flatKey) && changes[flatKey]) {
      changes[flatKey] = false;
      blocked.push(label);
    }
    if (changes.system?.conditions && Object.prototype.hasOwnProperty.call(changes.system.conditions, field) && changes.system.conditions[field]) {
      changes.system.conditions[field] = false;
      if (!blocked.includes(label)) blocked.push(label);
    }
  };

  checkBoolField("bleeding", "bleeding");
  checkBoolField("haemorrhaging", "haemorrhaging");
  checkBoolField("stunned", "stunned");
  checkBoolField("poisoned", "poisoned");

  const checkNumField = (field, label) => {
    const flatKey = `system.conditions.${field}`;
    if (Object.prototype.hasOwnProperty.call(changes, flatKey) && (Number(changes[flatKey]) || 0) > 0) {
      changes[flatKey] = 0;
      if (!blocked.includes(label)) blocked.push(label);
    }
    if (changes.system?.conditions && Object.prototype.hasOwnProperty.call(changes.system.conditions, field) && (Number(changes.system.conditions[field]) || 0) > 0) {
      changes.system.conditions[field] = 0;
      if (!blocked.includes(label)) blocked.push(label);
    }
  };
  checkNumField("stunnedRounds", "stunned");
  checkNumField("haemorrhagingLevel", "haemorrhaging");

  return { blocked, modified: blocked.length > 0 };
}

/**
 * Превентивная санитация `changes` в `preUpdateActor` для Ярости (Frenzy):
 * по правилам DoomBC персонаж в Ярости не может быть Оглушён (stunned / stunnedRounds).
 */
export function sanitizeFrenzyStunChanges(actor, changes) {
  if (!actor || !changes || typeof changes !== "object") {
    return { blocked: [], modified: false };
  }
  const becomingFrenzied = changes["system.conditions.frenzied"] === true
    || changes.system?.conditions?.frenzied === true;
  const leavingFrenzy = changes["system.conditions.frenzied"] === false
    || changes.system?.conditions?.frenzied === false;
  const willBeFrenzied = becomingFrenzied || (!leavingFrenzy && isFrenziedActor(actor));
  if (!willBeFrenzied) return { blocked: [], modified: false };

  const blocked = [];
  if (Object.prototype.hasOwnProperty.call(changes, "system.conditions.stunned") && changes["system.conditions.stunned"]) {
    changes["system.conditions.stunned"] = false;
    blocked.push("stunned");
  }
  if (changes.system?.conditions && Object.prototype.hasOwnProperty.call(changes.system.conditions, "stunned") && changes.system.conditions.stunned) {
    changes.system.conditions.stunned = false;
    if (!blocked.includes("stunned")) blocked.push("stunned");
  }
  if (Object.prototype.hasOwnProperty.call(changes, "system.conditions.stunnedRounds") && (Number(changes["system.conditions.stunnedRounds"]) || 0) > 0) {
    changes["system.conditions.stunnedRounds"] = 0;
    if (!blocked.includes("stunned")) blocked.push("stunned");
  }
  if (changes.system?.conditions && Object.prototype.hasOwnProperty.call(changes.system.conditions, "stunnedRounds") && (Number(changes.system.conditions.stunnedRounds) || 0) > 0) {
    changes.system.conditions.stunnedRounds = 0;
    if (!blocked.includes("stunned")) blocked.push("stunned");
  }

  // Если Ярость только что включилась, а на акторе уже висело Оглушение — сразу снимаем его
  if (becomingFrenzied && (actor.system?.conditions?.stunned || (Number(actor.system?.conditions?.stunnedRounds) || 0) > 0)) {
    const usesFlat = Object.keys(changes).some(k => k.includes("."));
    if (usesFlat) {
      changes["system.conditions.stunned"] = false;
      changes["system.conditions.stunnedRounds"] = 0;
    } else {
      changes.system ??= {};
      changes.system.conditions ??= {};
      changes.system.conditions.stunned = false;
      changes.system.conditions.stunnedRounds = 0;
    }
    if (!blocked.includes("stunned")) blocked.push("stunned");
  }

  return { blocked, modified: blocked.length > 0 };
}

/** Авто-снятие Оглушения с персонажа в Ярости (Frenzy). */
export async function resolveFrenzyStunClear(actor, opts = {}) {
  if (!actor || !isFrenziedActor(actor)) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }
  const c = actor.system?.conditions || {};
  if (!c.stunned && !(Number(c.stunnedRounds) || 0) > 0) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }
  const updates = {
    "system.conditions.stunned": false,
    "system.conditions.stunnedRounds": 0
  };
  await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });
  return {
    triggered: true,
    cleared: ["stunned"],
    updates,
    note: "Ярость (Frenzy): автоматически снято Оглушение."
  };
}

/**
 * Проверить и автоматически снять bleeding, stunned, stunnedRounds, poisoned
 * у существ с чертой Stuff of Nightmares / Существо из Кошмаров.
 */
export async function resolveStuffOfNightmares(actor, opts = {}) {
  if (!actor || !actorHasStuffOfNightmares(actor)) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }

  const c = actor.system?.conditions || {};
  const updates = {};
  const cleared = [];

  if (c.bleeding) {
    updates["system.conditions.bleeding"] = false;
    cleared.push("bleeding");
  }
  if (c.haemorrhaging || (Number(c.haemorrhagingLevel) || 0) > 0) {
    updates["system.conditions.haemorrhaging"] = false;
    updates["system.conditions.haemorrhagingLevel"] = 0;
    cleared.push("haemorrhaging");
  }
  if (c.stunned || (Number(c.stunnedRounds) || 0) > 0) {
    updates["system.conditions.stunned"] = false;
    updates["system.conditions.stunnedRounds"] = 0;
    cleared.push("stunned");
  }
  if (c.poisoned) {
    updates["system.conditions.poisoned"] = false;
    cleared.push("poisoned");
  }

  if (cleared.length === 0) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }

  await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });

  const labels = {
    bleeding: "Кровотечение",
    haemorrhaging: "Обескровливание",
    stunned: "Оглушение",
    poisoned: "Отравление"
  };
  const clearedRu = cleared.map(k => labels[k] || k).join(", ");
  const note = `Stuff of Nightmares: автоматически сняты состояния — ${clearedRu}.`;

  return { triggered: true, cleared, updates, note };
}

// ── 3. Неумирающий (Undying) ─────────────────────────────────────────────────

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
    || Boolean(actor.statuses?.has?.("dead"))
    || Boolean(opts.combatant?.defeated)
    || Boolean(getAutoFlag(actor, "undyingLethal"))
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

  // Стабилизация: критические раны полностью вылечены (даже если статус dead ещё висит)
  if (hasStored && critical <= 0 && (!isLethal || wounds > 0)) {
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

// ── Оркестрация начала и конца хода ──────────────────────────────────────────

/** Автоматизация начала хода актора (Stuff of Nightmares → Regeneration). */
export async function handleTurnStartAutomation(actor, opts = {}) {
  if (!actor || ["vehicle", "ship", "horde"].includes(actor.type)) {
    return { stuffOfNightmares: null, regeneration: null, lines: [] };
  }

  const stuff = await resolveStuffOfNightmares(actor, opts);
  const frenzyStun = await resolveFrenzyStunClear(actor, opts);
  const regen = await resolveRegenerationTick(actor, opts);

  const lines = [];
  const rolls = [];
  if (stuff.triggered && stuff.note) lines.push(esc(stuff.note));
  if (frenzyStun.triggered && frenzyStun.note) lines.push(esc(frenzyStun.note));
  if (regen.triggered && regen.note) {
    lines.push(esc(regen.note));
    if (regen.rollObj) rolls.push(regen.rollObj);
  }

  if (lines.length > 0 && !opts.silent) {
    await postChatCard({
      actor,
      title: `⚙ Начало хода (Авто) — ${actor.name || "Персонаж"}`,
      lines,
      rolls,
      cls: "wda-turn-start-card"
    });
  }

  return { stuffOfNightmares: stuff, regeneration: regen, lines };
}

/** Автоматизация конца хода актора (Stuff of Nightmares → Undying countdown). */
export async function handleTurnEndAutomation(actor, opts = {}) {
  if (!actor || ["vehicle", "ship", "horde"].includes(actor.type)) {
    return { stuffOfNightmares: null, undying: null, lines: [] };
  }

  const stuff = await resolveStuffOfNightmares(actor, opts);
  const frenzyStun = await resolveFrenzyStunClear(actor, opts);
  const undying = await resolveUndyingStatus(actor, opts);

  const lines = [];
  const rolls = [];
  if (stuff.triggered && stuff.note) lines.push(esc(stuff.note));
  if (frenzyStun.triggered && frenzyStun.note) lines.push(esc(frenzyStun.note));
  if (undying.triggered && undying.note) {
    lines.push(
      undying.warnGM
        ? `<span class="roll-failure">${esc(undying.note)}</span>`
        : esc(undying.note)
    );
    if (undying.rollObj) rolls.push(undying.rollObj);
  }

  if (lines.length > 0 && !opts.silent) {
    await postChatCard({
      actor,
      title: `⚙ Конец хода (Авто) — ${actor.name || "Персонаж"}`,
      lines,
      rolls,
      cls: undying.warnGM ? "wda-turn-end-card wda-warn-gm" : "wda-turn-end-card"
    });
    if (undying.warnGM && typeof globalThis.ui?.notifications?.warn === "function") {
      globalThis.ui.notifications.warn(`Undying (${actor.name}): обратный отсчёт достиг 0!`);
    }
  }

  return { stuffOfNightmares: stuff, undying, lines };
}

/**
 * Зарегистрировать Foundry-хуки превентивной защиты Stuff of Nightmares (preUpdateActor)
 * и фоллбэк-перехват подавления Регенерации (createChatMessage).
 * Не регистрирует конкурирующий combatTurnChange — порядок хода ведётся нативно в `turn-effects.mjs`.
 */
export function registerTurnAutomation() {
  if (typeof globalThis.Hooks?.on !== "function") return;

  globalThis.Hooks.on("preUpdateActor", (actor, changes, _options, userId) => {
    if (!actor || !changes) return;
    const currentUserId = globalThis.game?.user?.id;
    const isOwnerInitiator = Boolean(actor.isOwner) && (!userId || userId === currentUserId);
    if (!isActiveGM() && !isOwnerInitiator) return;
    if (!getSetting("enableTurnAutomation", true)) return;
    sanitizeStuffOfNightmaresChanges(actor, changes);
    sanitizeFrenzyStunChanges(actor, changes);
  });

  // Фоллбэк авто-подавления Регенерации для карточек урона, не обработанных напрямую в damage.mjs
  globalThis.Hooks.on("createChatMessage", async (message) => {
    if (!isActiveGM()) return;
    if (!getSetting("enableTurnAutomation", true)) return;
    if (message?.flags?.[NS]?.damageHandled === true || message?.flags?.["warhammer-dbc"]?.damageHandled === true) return;
    const content = String(message?.content || "");
    const reason = detectRegenSuppressingDamage(content, message);
    if (!reason) return;

    const headerMatch = content.match(/Урон\s*(?:→|->|&rarr;)\s*([^<]+)/i);
    const targetName = unescapeHtmlEntities(headerMatch?.[1]?.trim() || "");
    if (!targetName) return;

    const actor = resolveActorByName(targetName);
    if (actor && getRegenerationRating(actor) > 0) {
      await suppressRegeneration(actor, reason, globalThis.game?.combat?.round ?? null);
    }
  });
}
