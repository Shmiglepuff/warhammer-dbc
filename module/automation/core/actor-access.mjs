// module/automation/core/actor-access.mjs
// Единый слой безопасного доступа к акторам, правам редактирования,
// эффектам (включая Item-transferred ActiveEffect в Foundry v13/v14),
// состоянию Ярости и строгому сопоставлению Combatant для несвязанных токенов.

import { getFlag, isActiveGM } from "./utils.mjs";
import { resolveActor, resolveTokenActor } from "../../helpers/actor-resolve.mjs";

export { resolveTokenActor };

const TOKEN_UUID_PARTS_RE = /^Scene\.([^.]+)\.Token\.([^.]+)(?:\.Actor\.([^.]+))?$/;

/**
 * Проверить право редактирования документа (актора/комбатанта):
 *  - если `requireActiveGM: true` — ГМ-право только у единственного активного ГМа (`isActiveGM()`);
 *  - иначе — любой ГМ или владелец (`doc.isOwner === true`);
 *  - для чистых Node-моков без `game.user` и без явного `isOwner === false` разрешает мутации.
 */
export function canEditActor(actor, { requireActiveGM = false } = {}) {
  if (!actor) return false;
  const gmOk = requireActiveGM
    ? isActiveGM()
    : (Boolean(globalThis.game?.user?.isGM) || isActiveGM());
  if (gmOk) return true;
  if (actor.isOwner === true) return true;
  if (actor.isOwner === false) return false;
  return !globalThis.game?.user;
}

/**
 * Вернуть все применимые ActiveEffect актора:
 * использует `actor.allApplicableEffects()` в Foundry v13/v14 (включая Item-transferred AE),
 * с безопасным фоллбэком на `actor.effects` для plain-моков в Node-тестах.
 */
export function actorApplicableEffects(actor) {
  if (!actor || typeof actor !== "object") return [];
  if (typeof actor.allApplicableEffects === "function") {
    try {
      const iter = actor.allApplicableEffects();
      if (iter) return Array.isArray(iter) ? iter : [...iter];
    } catch {
      // Фоллбэк на actor.effects при неполном моке
    }
  }
  const ef = actor.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

/**
 * Проверить, установлен ли имплант/кибернетика:
 * приоритет — флаг `warhammer-dbc.installed` (с legacy-фоллбэком через `getFlag`),
 * затем СТРОГО булевое `item.system.installed === true` (строки-локализации вроде "Торс" игнорируются).
 */
export function isImplantInstalled(item) {
  if (!item) return false;
  const flag = getFlag(item, "installed");
  if (flag !== undefined) return Boolean(flag);
  return typeof item?.system?.installed === "boolean" && item.system.installed === true;
}

/**
 * Прочитать актуальное состояние Ярости (Frenzy):
 *  1) явное `system.conditions.frenzied === true`;
 *  2) явное булевое `_source.system.conditions.frenzied` (включая `false` — выключение Ярости
 *     в источнике НИКОГДА не перебивается устаревшим legacy-флагом `flags.frenzied`!);
 *  3) legacy-флаг `frenzied` (`warhammer-dbc` / `warhammer-dbc-automation`);
 *  4) `Boolean(system.conditions.frenzied)`.
 */
export function resolveFrenzyState(actor, system = actor?.system) {
  if (!actor || typeof actor !== "object") return false;
  const sysCond = system?.conditions;
  if (sysCond && Object.prototype.hasOwnProperty.call(sysCond, "frenzied") && sysCond.frenzied === true) {
    return true;
  }
  const srcCond = actor._source?.system?.conditions;
  if (srcCond && Object.prototype.hasOwnProperty.call(srcCond, "frenzied") && typeof srcCond.frenzied === "boolean") {
    return srcCond.frenzied;
  }
  const flag = getFlag(actor, "frenzied");
  if (flag !== undefined && flag !== null) return Boolean(flag);
  return Boolean(sysCond?.frenzied);
}

/** Вспомогательный поиск по Array / Foundry Collection / mock с `.find()`. */
function findInCombatants(combatants, predicate) {
  if (!combatants) return null;
  if (Array.isArray(combatants)) return combatants.find(predicate) || null;
  if (Array.isArray(combatants.contents)) return combatants.contents.find(predicate) || null;
  if (typeof combatants.find === "function") return combatants.find(predicate) || null;
  if (typeof combatants[Symbol.iterator] === "function") {
    for (const entry of combatants) {
      if (predicate(entry)) return entry;
    }
  }
  return null;
}

/**
 * Найти Combatant актора в переданном бою (по умолчанию `game.combat`).
 * Для синтетического несвязанного токена (`actor.isToken` / `actor.token` / `.Token.` UUID)
 * сопоставляет СТРОГО по `tokenUuid` / `tokenId` (или ссылке `c.actor === actor`)
 * и НИКОГДА не откатывается к общему прототипу `c.actorId === actor.id`!
 */
export function findCombatantForActor(actor, combat = globalThis.game?.combat) {
  if (!combat || !actor) return null;
  const col = combat.combatants;
  if (!col) return null;

  const actorUuid = String(actor.uuid || "").trim();
  const uuidMatch = actorUuid.match(TOKEN_UUID_PARTS_RE);
  const tokDoc = actor.token?.document ?? actor.token ?? null;
  const isSyntheticToken = Boolean(actor.isToken || tokDoc || actorUuid.includes(".Token."));

  const tokId = String(tokDoc?.id || uuidMatch?.[2] || "").trim();
  const sceneId = String(tokDoc?.parent?.id || uuidMatch?.[1] || "").trim();
  const tokUuid = String(
    tokDoc?.uuid || (sceneId && tokId ? `Scene.${sceneId}.Token.${tokId}` : "")
  ).trim();

  if (isSyntheticToken) {
    if (tokUuid) {
      const byUuid = findInCombatants(col, c =>
        c && (c.token?.uuid === tokUuid || c.tokenUuid === tokUuid)
      );
      if (byUuid) return byUuid;
    }
    const byRef = findInCombatants(col, c => c && c.actor === actor);
    if (byRef) return byRef;

    if (tokId) {
      const byTokId = findInCombatants(col, c => {
        if (!c) return false;
        const cTokId = c.tokenId || c.token?.id || "";
        if (cTokId !== tokId) return false;
        if (sceneId && c.sceneId && c.sceneId !== sceneId) return false;
        return true;
      });
      if (byTokId) return byTokId;
    }
    return null;
  }

  // Привязанный / мировой актор: приоритет точного совпадения ссылки или активного токена
  const byRef = findInCombatants(col, c => c && c.actor === actor);
  if (byRef) return byRef;

  const activeTok = actor.getActiveTokens?.()?.[0];
  const activeTokId = String(activeTok?.id || "").trim();
  if (activeTokId) {
    const byActiveTok = findInCombatants(col, c => c && (c.tokenId === activeTokId || c.token?.id === activeTokId));
    if (byActiveTok) return byActiveTok;
  }

  const actorId = String(actor.id || "").trim();
  if (!actorId) return null;
  return findInCombatants(col, c => c && c.actorId === actorId && c.token?.actorLink !== false);
}

/**
 * Разрешить актора по UUID (делегирует в `module/helpers/actor-resolve.mjs`).
 * Для `.Token.` UUID никогда не откатывается к прототипу.
 */
export function resolveActorByUuid(uuid, fallbackId = "") {
  return resolveActor({ uuid, id: fallbackId });
}

/** Уникальный стабильный ключ экземпляра актора (различает несвязанные токены одного прототипа). */
export function actorInstanceKey(actor) {
  if (!actor || typeof actor !== "object") return "";
  if (actor.uuid) return String(actor.uuid).trim();
  const tokUuid = actor.token?.document?.uuid || actor.token?.uuid || "";
  if (tokUuid) return `${String(tokUuid).trim()}.Actor.${actor.id || actor._id || ""}`;
  return String(actor.id || actor._id || "").trim();
}

/** Привести произвольный идентификатор/UUID к безопасному фрагменту DOM id. */
export function sanitizeDomId(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "-");
}
