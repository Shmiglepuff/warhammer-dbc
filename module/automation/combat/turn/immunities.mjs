// module/automation/combat/turn/immunities.mjs
// Иммунитеты состояний: Stuff of Nightmares (bleeding/bleedingLevel/haemorrhaging/stunned/poisoned)
// и иммунитет к Оглушению в Ярости (Frenzy).

import { hasItemBySlugOrPattern } from "../../core/utils.mjs";
import { resolveFrenzyState } from "../../core/actor-access.mjs";
import { applyActorUpdates } from "./regeneration.mjs";

/** Проверить наличие черты Stuff of Nightmares / Существо из Кошмаров. */
export function actorHasStuffOfNightmares(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "stuff-of-nightmares",
    pattern: /\bStuff of Nightmares\b|Существо из Кошмаров/i,
    types: ["trait", "ability"]
  });
}

/**
 * Превентивная санитация объекта `changes` в `preUpdateActor` для существ с Stuff of Nightmares:
 * не даёт `bleeding`, `bleedingLevel`, `haemorrhaging`, `haemorrhagingLevel`, `stunned`, `stunnedRounds`, `poisoned` включиться.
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
      if (!blocked.includes(label)) blocked.push(label);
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
  checkNumField("bleedingLevel", "bleeding");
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
  const willBeFrenzied = becomingFrenzied || (!leavingFrenzy && resolveFrenzyState(actor));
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
  if (!actor || !resolveFrenzyState(actor)) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }
  const c = actor.system?.conditions || {};
  if (!c.stunned && !((Number(c.stunnedRounds) || 0) > 0)) {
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
 * Проверить и автоматически снять bleeding/bleedingLevel, haemorrhaging/haemorrhagingLevel,
 * stunned/stunnedRounds, poisoned у существ с чертой Stuff of Nightmares / Существо из Кошмаров.
 */
export async function resolveStuffOfNightmares(actor, opts = {}) {
  if (!actor || !actorHasStuffOfNightmares(actor)) {
    return { triggered: false, cleared: [], updates: {}, note: "" };
  }

  const c = actor.system?.conditions || {};
  const updates = {};
  const cleared = [];

  if (c.bleeding || (Number(c.bleedingLevel) || 0) > 0) {
    updates["system.conditions.bleeding"] = false;
    updates["system.conditions.bleedingLevel"] = 0;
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
