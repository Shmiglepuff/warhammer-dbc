// module/helpers/socket-auth/validate-resolution.mjs
// Валидация обновления флага резолюции авто-боя (`whAttackResolution`).

import { PROTO_KEYS, isPlainObject } from "./sanitize.mjs";
import { safeUuidSync } from "../actor-resolve.mjs";
import { flagOf, hasOwnerPerm, actorIsVisibleOnSceneOrCombat } from "./permissions.mjs";

const MAX_BY_TARGET_ENTRIES = 30;

function sanitizeResolutionEntry(raw, { allowByTarget = false } = {}) {
  if (!isPlainObject(raw)) return { ok: false, reason: "Invalid resolution entry" };
  const clean = {};

  const strField = (key, maxLen) => {
    if (raw[key] === undefined) return true;
    if (typeof raw[key] !== "string") return false;
    clean[key] = raw[key].slice(0, maxLen);
    return true;
  };
  const intField = (key, lo, hi) => {
    if (raw[key] === undefined) return true;
    const v = raw[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) return false;
    clean[key] = Math.round(v);
    return true;
  };
  const boolField = (key) => {
    if (raw[key] === undefined) return true;
    if (typeof raw[key] !== "boolean") return false;
    clean[key] = raw[key];
    return true;
  };

  if (!strField("defenderName", 120))      return { ok: false, reason: "Invalid resolution.defenderName" };
  if (!strField("defenderId", 64))         return { ok: false, reason: "Invalid resolution.defenderId" };
  if (!strField("defenderUuid", 160))      return { ok: false, reason: "Invalid resolution.defenderUuid" };
  if (!strField("defenderTokenUuid", 160)) return { ok: false, reason: "Invalid resolution.defenderTokenUuid" };
  if (!strField("verb", 64))               return { ok: false, reason: "Invalid resolution.verb" };

  if (!intField("evaded", 0, 100))         return { ok: false, reason: "Invalid resolution.evaded" };
  if (!intField("totalHits", 0, 100))      return { ok: false, reason: "Invalid resolution.totalHits" };
  if (!intField("left", 0, 100))           return { ok: false, reason: "Invalid resolution.left" };
  if (!intField("ts", 0, 9007199254740991)) return { ok: false, reason: "Invalid resolution.ts" };

  if (!boolField("applied"))               return { ok: false, reason: "Invalid resolution.applied" };
  if (!boolField("resolved"))              return { ok: false, reason: "Invalid resolution.resolved" };

  if (Array.isArray(raw.appliedHits)) {
    clean.appliedHits = raw.appliedHits.slice(0, 100).filter(i => Number.isInteger(i) && i >= 0 && i < 100);
  }

  if (allowByTarget && raw.byTarget !== undefined) {
    if (!isPlainObject(raw.byTarget)) {
      return { ok: false, reason: "Invalid resolution.byTarget" };
    }
    const keys = Object.keys(raw.byTarget);
    if (keys.length > MAX_BY_TARGET_ENTRIES) {
      return { ok: false, reason: `Too many resolution.byTarget entries (>${MAX_BY_TARGET_ENTRIES})` };
    }
    const cleanByTarget = {};
    for (const k of keys) {
      if (PROTO_KEYS.has(k) || !k || k.length > 160) {
        return { ok: false, reason: "Invalid resolution.byTarget key" };
      }
      const sub = sanitizeResolutionEntry(raw.byTarget[k], { allowByTarget: false });
      if (!sub.ok) return sub;
      cleanByTarget[k] = sub.entry;
    }
    clean.byTarget = cleanByTarget;
  }

  return { ok: true, entry: clean };
}

/**
 * Валидация обновления флага резолюции авто-боя (`whAttackResolution`).
 */
export function validateAttackResolution(msg, {
  users,
  message,
  actors = null,
  resolveUuid = null,
  combat = null,
  scene = null
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!message) return { ok: false, reason: "ChatMessage not found" };

  const attackFlag = flagOf(message, "attack");
  const hasTargetsCard = Array.isArray(flagOf(message, "targets"))
    || String(message?.content || "").includes("wh-apply-dmg-btn");
  if (!attackFlag && !hasTargetsCard) return { ok: false, reason: "Target message is not an attack card" };
  if (!isPlainObject(msg?.resolution)) return { ok: false, reason: "Invalid resolution payload" };

  const cleanCheck = sanitizeResolutionEntry(msg.resolution, { allowByTarget: true });
  if (!cleanCheck.ok) return cleanCheck;

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const isAuthor = authorId === requester.id;
    let ownsParticipant = false;
    if (!isAuthor) {
      const resolver = typeof resolveUuid === "function"
        ? resolveUuid
        : (typeof globalThis.fromUuidSync === "function" ? safeUuidSync : null);
      const actorStore = actors ?? globalThis.game?.actors ?? null;

      const siblingTargets = flagOf(message, "targets");
      const rawTargets = [
        ...(Array.isArray(siblingTargets) ? siblingTargets : []),
        ...(Array.isArray(attackFlag?.targets) ? attackFlag.targets : [])
      ];

      const targetActorIds = new Set();
      for (const entry of rawTargets) {
        let doc = null;
        if (typeof entry === "string" && entry) {
          try { doc = resolver ? resolver(entry) : null; } catch { doc = null; }
        } else if (entry && typeof entry === "object") {
          doc = entry;
        }
        if (!doc) continue;
        const targetActor = doc?.actor ?? doc;
        if (targetActor?.id) targetActorIds.add(targetActor.id);
        if (typeof doc.actorId === "string" && doc.actorId) targetActorIds.add(doc.actorId);
        if (hasOwnerPerm(targetActor, requester)) {
          ownsParticipant = true;
          break;
        }
      }

      if (!ownsParticipant && attackFlag?.actor) {
        ownsParticipant = hasOwnerPerm(attackFlag.actor, requester);
      }
      if (!ownsParticipant && typeof attackFlag?.actorId === "string" && attackFlag.actorId) {
        const atkActor = actorStore?.get?.(attackFlag.actorId) ?? null;
        if (hasOwnerPerm(atkActor, requester)) ownsParticipant = true;
      }
      if (!ownsParticipant && typeof cleanCheck.entry.defenderId === "string" && cleanCheck.entry.defenderId) {
        const defId = cleanCheck.entry.defenderId;
        const defActor = actorStore?.get?.(defId) ?? null;
        if (defActor && hasOwnerPerm(defActor, requester)) {
          if (rawTargets.length > 0) {
            if (targetActorIds.has(defId)) ownsParticipant = true;
          } else if ((!combat && !scene) || actorIsVisibleOnSceneOrCombat(defActor, null, { combat, scene })) {
            ownsParticipant = true;
          }
        }
      }
    }
    if (!isAuthor && !ownsParticipant) {
      return { ok: false, reason: "Requester is neither author nor participant owner" };
    }
  }

  return { ok: true, requester, resolution: cleanCheck.entry };
}
