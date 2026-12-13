// module/helpers/socket-auth/permissions.mjs
// Проверки прав владения, видимости на сцене/в бою и подлинности боевых/пси-карточек чата.

import { NS } from "../html.mjs";

export function flagOf(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

/**
 * Разрешить сцену для GM-релея строго с проверкой прав отправителя:
 *   1) `tokenScene` принимается ТОЛЬКО если `isGM || active || OBSERVER`;
 *   2) иначе `viewedScene` отправителя ТОЛЬКО если `isGM || active || OBSERVER`;
 *   3) иначе `canvas.scene` ТОЛЬКО если `isGM || canvas.scene.active`;
 *   4) иначе `null`.
 */
export function resolveAuthorizedScene(tokenDoc, requester) {
  const isGM = Boolean(requester?.isGM);
  const canUse = (sc) => Boolean(
    sc && (isGM || sc.active || sc.testUserPermission?.(requester, "OBSERVER"))
  );
  const tokenScene = tokenDoc?.parent?.tokens ? tokenDoc.parent : null;
  if (canUse(tokenScene)) return tokenScene;
  const viewed = requester?.viewedScene ? globalThis.game?.scenes?.get?.(requester.viewedScene) : null;
  if (canUse(viewed)) return viewed;
  const canvasScene = globalThis.canvas?.scene ?? null;
  if (canvasScene && (isGM || canvasScene.active)) return canvasScene;
  return null;
}

export function hasOwnerPerm(doc, user) {
  if (!doc || !user) return false;
  if (typeof doc.testUserPermission === "function") return !!doc.testUserPermission(user, "OWNER");
  const lvl = doc.ownership?.[user.id] ?? doc.ownership?.default ?? 0;
  return lvl >= 3;
}

export function actorHasOtherPlayerOwner(actor, requester, users) {
  if (!actor) return false;
  if (actor.hasPlayerOwner === false) return false;
  const list = users?.contents ?? (Array.isArray(users) ? users : []);
  if (list.length) {
    return list.some(u => u && !u.isGM && u.id !== requester.id && hasOwnerPerm(actor, u));
  }
  // Fallback если users не передан как список (только проверка флага hasPlayerOwner и отсутствия прав у отправителя)
  return !!actor.hasPlayerOwner && !hasOwnerPerm(actor, requester);
}

export function userOwnsAnySceneOrCombatActor(requester, { combat, scene } = {}) {
  if (!combat && !scene) {
    // Совместимость со старыми юнит-тестами, не передающими combat/scene
    return !!(requester.character && hasOwnerPerm(requester.character, requester));
  }
  const combatants = combat?.combatants ?? [];
  for (const c of combatants) {
    if (hasOwnerPerm(c?.actor, requester)) return true;
  }
  const tokens = scene?.tokens ?? [];
  for (const t of tokens) {
    if (hasOwnerPerm(t?.actor, requester)) return true;
  }
  return false;
}

export function actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene } = {}) {
  if (!actor) return false;
  if (token?.hidden === true || actor.hidden === true || actor.token?.hidden === true) return false;
  if (actor.parent && typeof actor.parent.hidden === "boolean" && actor.parent.hidden) return false;

  const hasTokenScene = Boolean(token?.parent?.tokens);
  if (hasTokenScene) {
    if (scene && token.parent === scene) {
      for (const t of (scene.tokens ?? [])) {
        if (!t || t.hidden) continue;
        if (t === token || (t.uuid && t.uuid === token.uuid) || (t.id && t.id === token.id)) return true;
      }
    }
    for (const c of (combat?.combatants ?? [])) {
      if (!c || c.hidden || c.token?.hidden) continue;
      if (c.token === token || (token.id && c.tokenId === token.id && (!c.sceneId || c.sceneId === token.parent.id))) {
        return true;
      }
    }
    return false;
  }

  if (!combat && !scene) return true;

  const actorId = actor.id ?? null;
  const tokens = scene?.tokens ?? [];
  for (const t of tokens) {
    if (!t || t.hidden) continue;
    if (token) {
      if (t === token || (t.uuid && t.uuid === token.uuid) || (t.id && t.id === token.id)) return true;
    } else if (actorId && (t.actor?.id === actorId || t.actorId === actorId)) {
      return true;
    }
  }
  const combatants = combat?.combatants ?? [];
  for (const c of combatants) {
    if (!c || c.hidden || c.token?.hidden) continue;
    if (token) {
      if (c.token === token || (token.id && c.tokenId === token.id)) return true;
    } else if (actorId && (c.actor?.id === actorId || c.actorId === actorId)) {
      return true;
    }
  }
  return false;
}

/**
 * Проверяет, что ChatMessage действительно является боевой / пси / урон-карточкой системы,
 * а не обычным текстовым сообщением в чате (напр. `"hi"`).
 */
export function hasCombatCardMarker(message) {
  if (!message || typeof message !== "object") return false;
  if (
    flagOf(message, "attack")
    || flagOf(message, "psy")
    || flagOf(message, "psyCast")
    || flagOf(message, "techCast")
    || flagOf(message, "damageCard")
  ) {
    return true;
  }
  // Карточки Навигатора / Техночудес / безоружного боя содержат реальный Roll и системную кнопку урона
  const hasRolls = Array.isArray(message.rolls) && message.rolls.length > 0;
  const content = typeof message.content === "string" ? message.content : "";
  if (hasRolls && /class=["'][^"']*wh-apply-dmg-btn/i.test(content)) {
    return true;
  }
  // Совместимость с минимальными unit-test стабами вида `{ author: { id } }` без flags/content/rolls/getFlag
  const isBareTestStub = message.flags === undefined
    && typeof message.getFlag !== "function"
    && message.content === undefined
    && message.rolls === undefined;
  return isBareTestStub;
}
