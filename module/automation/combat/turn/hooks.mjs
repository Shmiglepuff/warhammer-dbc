// module/automation/combat/turn/hooks.mjs
// Оркестрация автоматизации начала/конца хода и идемпотентная регистрация хуков Foundry.

import {
  NS,
  esc,
  unescapeHtmlEntities,
  getFlag,
  getSetting,
  isActiveGM,
  postChatCard
} from "../../core/utils.mjs";
import { resolveActorByUuid } from "../../core/actor-access.mjs";
import {
  getRegenerationRating,
  suppressRegeneration,
  detectRegenSuppressingDamage,
  resolveRegenerationTick,
  resolveVehicleNecrodermisTick
} from "./regeneration.mjs";
import {
  sanitizeStuffOfNightmaresChanges,
  sanitizeFrenzyStunChanges,
  resolveFrenzyStunClear,
  resolveStuffOfNightmares
} from "./immunities.mjs";
import { resolveUndyingStatus, clearStaleUndyingFlags } from "./undying.mjs";

let _registeredHooks = null;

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

/** Разрешить целевого актора из флагов/dataset сообщения (приоритет UUID), с фоллбэком на имя в заголовке. */
function resolveDamageTargetActor(message, content) {
  const undoRef = getFlag(message, NS, "undoRef");
  if (undoRef?.actorUuid) {
    const byUndo = resolveActorByUuid(undoRef.actorUuid);
    if (byUndo) return byUndo;
  }

  const explicitUuid = getFlag(message, NS, "damageTargetUuid")
    || getFlag(message, NS, "targetUuid")
    || getFlag(message, NS, "damage")?.targetUuid
    || getFlag(message, NS, "damage")?.actorUuid;
  if (explicitUuid) {
    const byExplicit = resolveActorByUuid(explicitUuid);
    if (byExplicit) return byExplicit;
  }

  const targets = getFlag(message, NS, "targets");
  if (Array.isArray(targets) && targets.length === 1 && targets[0]) {
    const byTarget = resolveActorByUuid(targets[0]);
    if (byTarget) return byTarget;
  }

  const dsMatch = content.match(/data-(?:target-uuid|actor-uuid)="([^"]+)"/i);
  if (dsMatch?.[1]) {
    const byDs = resolveActorByUuid(unescapeHtmlEntities(dsMatch[1]).trim());
    if (byDs) return byDs;
  }

  const headerMatch = content.match(/Урон\s*(?:→|->|&rarr;)\s*([^<]+)/i);
  const targetName = unescapeHtmlEntities(headerMatch?.[1]?.trim() || "");
  if (!targetName) return null;
  return resolveActorByName(targetName);
}

/** Автоматизация начала хода актора (Stuff of Nightmares → Frenzy stun clear → Regeneration; для техники — Живой Металл). */
export async function handleTurnStartAutomation(actor, opts = {}) {
  if (!actor || ["ship", "horde"].includes(actor.type)) {
    return { stuffOfNightmares: null, regeneration: null, lines: [] };
  }
  if (actor.type === "vehicle") {
    const vRegen = await resolveVehicleNecrodermisTick(actor, opts);
    const vLines = vRegen.triggered && vRegen.note ? [esc(vRegen.note)] : [];
    if (vLines.length > 0 && !opts.silent) {
      await postChatCard({
        actor,
        title: `☥ Начало хода (Живой Металл) — ${actor.name || "Техника"}`,
        lines: vLines,
        rolls: vRegen.rollObj ? [vRegen.rollObj] : [],
        cls: "wda-turn-start-card"
      });
    }
    return { stuffOfNightmares: null, regeneration: vRegen, lines: vLines };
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

/** Автоматизация конца хода актора (Stuff of Nightmares → Frenzy stun clear → Undying countdown). */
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
 * Зарегистрировать Foundry-хуки превентивной защиты Stuff of Nightmares / Frenzy (preUpdateActor)
 * и фоллбэк-перехват подавления Регенерации (createChatMessage).
 * Идемпотентна для одного экземпляра `Hooks`. Не регистрирует конкурирующий combatTurnChange.
 */
export function registerTurnAutomation() {
  const hooks = globalThis.Hooks;
  if (typeof hooks?.on !== "function") return;
  if (_registeredHooks === hooks) return;
  _registeredHooks = hooks;

  hooks.on("preUpdateActor", (actor, changes, _options, userId) => {
    if (!actor || !changes) return;
    const currentUserId = globalThis.game?.user?.id;
    const isOwnerInitiator = Boolean(actor.isOwner) && (!userId || userId === currentUserId);
    if (!isActiveGM() && !isOwnerInitiator) return;
    if (!getSetting("enableTurnAutomation", true)) return;
    sanitizeStuffOfNightmaresChanges(actor, changes);
    sanitizeFrenzyStunChanges(actor, changes);
  });

  hooks.on("updateActor", async (actor, changes) => {
    if (!actor || !changes || !isActiveGM()) return;
    const touchedWounds = Boolean(
      changes.system?.wounds !== undefined
      || Object.keys(changes).some(k => k.startsWith("system.wounds"))
    );
    if (!touchedWounds) return;
    if (!getSetting("enableTurnAutomation", true)) return;
    const w = Number(actor.system?.wounds?.value) || 0;
    const c = Number(actor.system?.wounds?.critical) || 0;
    if (w > 0 && c <= 0) {
      await clearStaleUndyingFlags(actor);
    }
  });

  hooks.on("deleteCombat", async (combat) => {
    if (!combat || !isActiveGM()) return;
    const list = Array.isArray(combat.combatants)
      ? combat.combatants
      : (combat.combatants?.contents || [...(combat.combatants || [])]);
    for (const cb of list) {
      const a = cb?.actor;
      if (!a) continue;
      const w = Number(a.system?.wounds?.value) || 0;
      const c = Number(a.system?.wounds?.critical) || 0;
      if (w > 0 && c <= 0) {
        await clearStaleUndyingFlags(a);
      }
    }
  });

  // Фоллбэк авто-подавления Регенерации для карточек урона, не обработанных напрямую в damage.mjs
  hooks.on("createChatMessage", async (message) => {
    if (!isActiveGM()) return;
    if (!getSetting("enableTurnAutomation", true)) return;
    if (message?.flags?.[NS]?.damageHandled === true || message?.flags?.["warhammer-dbc"]?.damageHandled === true) return;
    const content = String(message?.content || "");
    const reason = detectRegenSuppressingDamage(content, message);
    if (!reason) return;

    const actor = resolveDamageTargetActor(message, content);
    if (actor && getRegenerationRating(actor) > 0) {
      await suppressRegeneration(actor, reason, globalThis.game?.combat?.round ?? null);
    }
  });
}
