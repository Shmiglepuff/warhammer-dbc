// module/helpers/socket-auth/validate-soul-burn.mjs
// Валидация GM-релея Выжигания Души (`whSoulBurn`).

import { actorItemsArray } from "../utils.mjs";
import { clampInt } from "./sanitize.mjs";
import {
  flagOf,
  hasOwnerPerm,
  actorHasOtherPlayerOwner,
  actorIsVisibleOnSceneOrCombat,
  hasCombatCardMarker
} from "./permissions.mjs";

const MAX_PLAYER_SOUL_BURN_DMG = 30;
const MAX_GM_SOUL_BURN_DMG = 200;

function hasForceCombatCard(message) {
  if (!hasCombatCardMarker(message)) return false;
  const content = typeof message?.content === "string" ? message.content : "";
  if (/wh-soulburn-btn/i.test(content)) return true;
  const atk = flagOf(message, "attack");
  if (atk && (atk.force || atk.opts?.force)) return true;
  if (flagOf(message, "psy") || flagOf(message, "psyCast")) return true;
  return message.flags === undefined && message.content === undefined;
}

function attackerHasForceOrPsyker(attacker) {
  if (!attacker || typeof attacker !== "object") return false;
  const sys = attacker.system || {};
  if (sys.isPsyker || (Number(sys.psyker?.rating) || 0) > 0 || (Number(sys.psyker?.currentRating) || 0) > 0) {
    return true;
  }
  for (const it of actorItemsArray(attacker)) {
    if (!it) continue;
    if (it.type === "weapon") {
      const props = Array.isArray(it.system?.weaponProps) ? it.system.weaponProps : [];
      if (props.some(p => (typeof p === "string" ? p : p?.key) === "force")) return true;
    }
    if ((it.type === "trait" || it.type === "talent" || it.type === "ability")
      && /\bPsyker\b|Псайкер|Психосилов/i.test(String(it.name || ""))) {
      return true;
    }
  }
  return false;
}

/**
 * Валидация GM-релея Выжигания Души (`whSoulBurn`):
 *  • требует авторизованной сцены (через resolveAuthorizedScene) для не-владельцев;
 *  • отклоняет удары по чужим ПК без валидной карточки Force-оружия;
 *  • проверяет, что атакующий принадлежит отправителю и владеет Force-оружием или является псайкером;
 *  • ограничивает урон игрока диапазоном 1..30 (для ГМа до 200).
 */
export function validateSoulBurn(msg, {
  users,
  target,
  token = null,
  attacker = null,
  message = null,
  combat = null,
  scene = null
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!target) return { ok: false, reason: "Target actor not found" };

  const rawDmg = Number(msg?.dmg);
  if (!Number.isFinite(rawDmg) || rawDmg <= 0) {
    return { ok: false, reason: "Invalid Soul Burn damage value" };
  }
  const dmg = clampInt(rawDmg, 1, requester.isGM ? MAX_GM_SOUL_BURN_DMG : MAX_PLAYER_SOUL_BURN_DMG, 1);

  if (!requester.isGM) {
    const ownsTarget = hasOwnerPerm(target, requester);
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const validMsg = Boolean(message && authorId === requester.id && hasForceCombatCard(message));
    const otherPlayerOwned = actorHasOtherPlayerOwner(target, requester, users);

    if (!ownsTarget) {
      if (token?.parent?.tokens && !scene) {
        return { ok: false, reason: "Target token is on an unauthorized scene" };
      }
      if (otherPlayerOwned && !validMsg) {
        return { ok: false, reason: "Force weapon combat card authored by requester is required for another player's actor" };
      }
      const ownsAttacker = Boolean(attacker && hasOwnerPerm(attacker, requester));
      if (!ownsAttacker || !attackerHasForceOrPsyker(attacker)) {
        return { ok: false, reason: "Owned psyker or Force-weapon attacker is required for Soul Burn" };
      }
      if (!actorIsVisibleOnSceneOrCombat(target, token, { combat, scene })) {
        return { ok: false, reason: "Cannot apply Soul Burn to hidden or off-scene actor" };
      }
    }
  }

  return { ok: true, requester, dmg };
}
