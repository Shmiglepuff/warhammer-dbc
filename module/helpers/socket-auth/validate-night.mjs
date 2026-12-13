// module/helpers/socket-auth/validate-night.mjs
// Валидация операций сцены «НОЧЬ» (`nightOp`).

import { isPlainObject, sanitizePlainObject } from "./sanitize.mjs";
import { hasOwnerPerm } from "./permissions.mjs";

const VALID_LIGHTS = ["bright", "normal", "dim", "dark"];
const NIGHT_OP_KEYS = new Set([
  "terror", "light", "shift", "used", "usedPush", "resetUsed",
  "reason", "logAlways", "acted", "round", "keepSorcererId"
]);

/**
 * Валидация операций сцены «НОЧЬ» (`nightOp`).
 */
export function validateNightOp(msg, {
  users,
  scene,
  actors = [],
  isNightUserFn = null,
  validLights = VALID_LIGHTS
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!scene) return { ok: false, reason: "Scene not found" };
  if (!isPlainObject(msg?.op)) return { ok: false, reason: "Invalid op payload" };

  const rawOp = msg.op;
  const op = sanitizePlainObject(rawOp, NIGHT_OP_KEYS);
  if (rawOp.terror !== undefined && op.terror === undefined) {
    return { ok: false, reason: "Non-finite or invalid terror value" };
  }
  if (isPlainObject(rawOp.terror) && rawOp.terror.set !== undefined && op.terror?.set === undefined) {
    return { ok: false, reason: "Non-finite or invalid terror.set value" };
  }
  if (rawOp.shift !== undefined && op.shift === undefined) {
    return { ok: false, reason: "Non-finite or invalid terror shift" };
  }
  if (rawOp.round !== undefined && op.round === undefined) {
    return { ok: false, reason: "Non-finite or invalid night op.round" };
  }
  const actorList = Array.isArray(actors) ? actors : (actors?.contents ?? []);

  if (op.light !== undefined && !validLights.includes(op.light)) {
    return { ok: false, reason: "Invalid light preset" };
  }

  // Строгие проверки типов и размеров вспомогательных полей
  if (op.used !== undefined) {
    if (typeof op.used !== "string" || !op.used.trim() || op.used.length > 120) {
      return { ok: false, reason: "Invalid night op.used" };
    }
    op.used = op.used.trim();
  }
  if (op.usedPush !== undefined) {
    if (typeof op.usedPush !== "string" || !op.usedPush.trim() || op.usedPush.length > 120) {
      return { ok: false, reason: "Invalid night op.usedPush" };
    }
    op.usedPush = op.usedPush.trim();
  }
  if (op.acted !== undefined && typeof op.acted !== "boolean") {
    return { ok: false, reason: "Invalid night op.acted" };
  }
  if (op.logAlways !== undefined && typeof op.logAlways !== "boolean") {
    return { ok: false, reason: "Invalid night op.logAlways" };
  }
  if (op.reason !== undefined) {
    if (typeof op.reason !== "string" || op.reason.length > 160) {
      return { ok: false, reason: "Invalid night op.reason" };
    }
    op.reason = op.reason.slice(0, 120);
  }

  if (!requester.isGM) {
    const sceneMatch = !!scene.active || (requester.viewedScene && requester.viewedScene === scene.id);
    if (!sceneMatch) return { ok: false, reason: "Scene is not active or viewed by requester" };

    const ownsNightActor = actorList.some(a =>
      hasOwnerPerm(a, requester) && (typeof isNightUserFn === "function" ? isNightUserFn(a) : true)
    );
    if (!ownsNightActor) return { ok: false, reason: "Requester does not own a Night Lords / marked actor" };

    if (op.resetUsed !== undefined) return { ok: false, reason: "Only GM may reset scene uses" };
    if (op.shift !== undefined) return { ok: false, reason: "Only GM may change night terror shift" };
    if (op.round !== undefined) return { ok: false, reason: "Only GM may set night round" };

    if (op.keepSorcererId !== undefined) {
      if (typeof op.keepSorcererId !== "string" || !op.keepSorcererId || op.keepSorcererId.length > 128) {
        return { ok: false, reason: "Invalid keepSorcererId" };
      }
      let ownsSorcerer = actorList.some(a => (a?.id === op.keepSorcererId || a?.uuid === op.keepSorcererId) && hasOwnerPerm(a, requester));
      if (!ownsSorcerer && op.keepSorcererId.includes(".") && typeof globalThis.fromUuidSync === "function") {
        const resolved = globalThis.fromUuidSync(op.keepSorcererId);
        const resolvedActor = resolved?.actor || resolved;
        if (resolvedActor && hasOwnerPerm(resolvedActor, requester)) ownsSorcerer = true;
      }
      if (!ownsSorcerer) {
        return { ok: false, reason: "Requester does not own keepSorcererId actor" };
      }
    }

    if (typeof op.terror === "number") {
      if (!Number.isFinite(op.terror)) return { ok: false, reason: "Non-finite terror delta" };
      op.terror = Math.max(-5, Math.min(5, Math.round(op.terror)));
    } else if (isPlainObject(op.terror) && op.terror.set !== undefined) {
      const sv = Number(op.terror.set);
      if (!Number.isFinite(sv) || sv < 0 || sv > 12) return { ok: false, reason: "Invalid terror.set value" };
      op.terror = { set: Math.round(sv) };
    } else if (op.terror !== undefined) {
      return { ok: false, reason: "Malformed terror op" };
    }
  } else {
    if (op.resetUsed !== undefined && typeof op.resetUsed !== "boolean") {
      return { ok: false, reason: "Invalid night op.resetUsed" };
    }
    if (op.round !== undefined) {
      const rn = Number(op.round);
      if (!Number.isFinite(rn) || rn < 0 || rn > 100000) {
        return { ok: false, reason: "Invalid night op.round" };
      }
      op.round = Math.round(rn);
    }
    if (op.keepSorcererId !== undefined && (typeof op.keepSorcererId !== "string" || !op.keepSorcererId || op.keepSorcererId.length > 128)) {
      return { ok: false, reason: "Invalid keepSorcererId" };
    }
    if (op.shift !== undefined) {
      const sh = Number(op.shift);
      if (!Number.isFinite(sh) || sh < -10 || sh > 10) {
        return { ok: false, reason: "Invalid terror shift" };
      }
      op.shift = Math.round(sh);
    }
    if (typeof op.terror === "number") {
      if (!Number.isFinite(op.terror) || op.terror < -12 || op.terror > 12) {
        return { ok: false, reason: "Invalid terror delta" };
      }
      op.terror = Math.round(op.terror);
    } else if (isPlainObject(op.terror) && op.terror.set !== undefined) {
      const sv = Number(op.terror.set);
      if (!Number.isFinite(sv) || sv < 0 || sv > 12) return { ok: false, reason: "Invalid terror.set value" };
      op.terror = { set: Math.round(sv) };
    } else if (op.terror !== undefined) {
      return { ok: false, reason: "Malformed terror op" };
    }
  }

  return { ok: true, requester, op };
}
