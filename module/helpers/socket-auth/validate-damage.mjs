// module/helpers/socket-auth/validate-damage.mjs
// Валидация ретрансляции урона (`whApplyDamage`).

import { isPlainObject, sanitizePlainObject } from "./sanitize.mjs";
import {
  hasOwnerPerm,
  actorHasOtherPlayerOwner,
  userOwnsAnySceneOrCombatActor,
  actorIsVisibleOnSceneOrCombat,
  hasCombatCardMarker
} from "./permissions.mjs";

export const HIT_ALLOWED_KEYS = new Set([
  "rawDamage", "damage", "total",
  "penetration", "pen", "basePenetration",
  "damageType", "subtype",
  "hitLocation", "side", "autoSide", "vehicleLocation",
  "weaponName", "attackerName", "attackerTokenUuid", "targetTokenUuid",
  "felling", "primitive",
  "ignoreShield", "ignoreDome", "ignoreHandShield", "ignoreDeflector", "ignoreArmor",
  "warpSoak", "lance", "powerField", "melta", "meltaDoubled", "sanctified", "force",
  "extreme", "extremeLevel",
  "pointBlank", "devastating", "hordeHits", "hordeMagBonus", "meleeSize",
  "cover", "blastHit", "helpless", "critBonus", "stunOnly",
  "changeRating", "baneRating", "distortion", "distortionRating", "unsoakable",
  "shieldRatingPenalty", "deflagrate", "calledShot",
  "rearAttack", "template", "tainted", "isDaemon"
]);

const HIT_NUM_BOUNDS = {
  rawDamage:           [-1000, 10000],
  damage:              [-1000, 10000],
  total:               [-1000, 10000],
  pen:                 [-100, 500],
  penetration:         [-100, 500],
  basePenetration:     [-100, 500],
  critBonus:           [-50, 500],
  felling:             [0, 100],
  extremeLevel:        [0, 20],
  devastating:         [0, 100],
  hordeHits:           [0, 100],
  hordeMagBonus:       [0, 50],
  meleeSize:           [-100, 100],
  cover:               [0, 200],
  changeRating:        [0, 50],
  baneRating:          [0, 50],
  distortionRating:    [0, 50],
  shieldRatingPenalty: [-100, 100]
};

/**
 * Валидация ретрансляции урона (`whApplyDamage`).
 * Не позволяет игрокам наносить произвольный урон с NaN/бесконечностью,
 * бить скрытых/вне-сценовых NPC или чужих ПК без настоящей карточки атаки.
 */
export function validateDamageRelay(msg, { users, actor, token = null, message = null, combat = null, scene = null } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!actor) return { ok: false, reason: "Target actor not found" };

  const rawList = Array.isArray(msg?.damageData)
    ? msg.damageData
    : (msg?.damageData ? [msg.damageData] : []);
  if (!rawList.length) return { ok: false, reason: "Empty damageData" };
  if (rawList.length > 50) return { ok: false, reason: "Too many hits in damageData (>50)" };

  const hits = [];
  for (const hit of rawList) {
    if (!isPlainObject(hit)) return { ok: false, reason: "Non-object hit entry" };
    for (const [field, [lo, hi]] of Object.entries(HIT_NUM_BOUNDS)) {
      if (hit[field] === undefined || hit[field] === null) continue;
      const val = hit[field];
      if (typeof val !== "number" || !Number.isFinite(val) || val < lo || val > hi) {
        return { ok: false, reason: `Invalid numeric bound for ${field}` };
      }
    }
    hits.push(sanitizePlainObject(hit, HIT_ALLOWED_KEYS));
  }

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const validMsg = Boolean(message && authorId === requester.id && hasCombatCardMarker(message));
    const otherPlayerOwned = actorHasOtherPlayerOwner(actor, requester, users);
    if (otherPlayerOwned) {
      if (!validMsg) {
        return { ok: false, reason: "Attack message authored by requester is required for player-owned targets" };
      }
    } else {
      const hasActorInPlay = validMsg || hasOwnerPerm(actor, requester) || userOwnsAnySceneOrCombatActor(requester, { combat, scene });
      if (!hasActorInPlay) {
        return { ok: false, reason: "Requester owns no participating actor" };
      }
    }
    if (!hasOwnerPerm(actor, requester) && !actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene })) {
      return { ok: false, reason: "Cannot apply damage to hidden or off-scene actor" };
    }
  }

  return { ok: true, requester, hits };
}
