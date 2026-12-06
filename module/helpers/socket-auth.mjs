// module/helpers/socket-auth.mjs
// Чистые, тестируемые валидаторы сокет-сообщений от клиентов к активному ГМу.
import { NS } from "./html.mjs";

const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_LIGHTS = ["bright", "normal", "dim", "dark"];
const NIGHT_OP_KEYS = new Set([
  "terror", "light", "shift", "used", "usedPush", "resetUsed",
  "reason", "logAlways", "acted", "round"
]);
const HIT_NUM_BOUNDS = {
  rawDamage:   [-1000, 10000],
  damage:      [-1000, 10000],
  total:       [-1000, 10000],
  pen:         [-100, 500],
  penetration: [-100, 500],
  critBonus:   [-50, 500]
};

/** Проверка, что значение — обычный JSON-объект без ключей prototype pollution. */
export function isPlainObject(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  if (proto !== null && proto !== Object.prototype) return false;
  for (const k of Object.keys(v)) {
    if (PROTO_KEYS.has(k)) return false;
  }
  return true;
}

function sanitizePlainObject(obj, allowedKeys = null) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (PROTO_KEYS.has(k)) continue;
    if (allowedKeys && !allowedKeys.has(k)) continue;
    if (Array.isArray(v)) {
      out[k] = v.map(item => (isPlainObject(item) ? sanitizePlainObject(item) : item));
    } else if (isPlainObject(v)) {
      out[k] = sanitizePlainObject(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function hasOwnerPerm(doc, user) {
  if (!doc || !user) return false;
  if (typeof doc.testUserPermission === "function") return !!doc.testUserPermission(user, "OWNER");
  const lvl = doc.ownership?.[user.id] ?? doc.ownership?.default ?? 0;
  return lvl >= 3;
}

function actorHasOtherPlayerOwner(actor, requester, users) {
  if (!actor) return false;
  if (actor.hasPlayerOwner === false) return false;
  const list = users?.contents ?? (Array.isArray(users) ? users : []);
  if (list.length) {
    return list.some(u => u && !u.isGM && u.id !== requester.id && hasOwnerPerm(actor, u));
  }
  // Fallback если users не передан как список (только проверка флага hasPlayerOwner и отсутствия прав у отправителя)
  return !!actor.hasPlayerOwner && !hasOwnerPerm(actor, requester);
}

function userOwnsAnySceneOrCombatActor(requester, { combat, scene }) {
  if (requester.character && hasOwnerPerm(requester.character, requester)) return true;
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

function flagOf(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

/**
 * Валидация ретрансляции урона (`whApplyDamage`).
 * Не позволяет игрокам наносить произвольный урон с NaN/бесконечностью или чужим ПК без карточки атаки.
 */
export function validateDamageRelay(msg, { users, actor, message = null, combat = null, scene = null } = {}) {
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
    hits.push(sanitizePlainObject(hit));
  }

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const validMsg = !!message && authorId === requester.id;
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
  }

  return { ok: true, requester, hits };
}

/**
 * Валидация обновления флага резолюции авто-боя (`whAttackResolution`).
 */
export function validateAttackResolution(msg, { users, message } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!message) return { ok: false, reason: "ChatMessage not found" };

  const attackFlag = flagOf(message, "attack");
  if (!attackFlag) return { ok: false, reason: "Target message is not an attack card" };
  if (!isPlainObject(msg?.resolution)) return { ok: false, reason: "Invalid resolution payload" };

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const isAuthor = authorId === requester.id;
    let ownsParticipant = false;
    if (!isAuthor) {
      const targets = Array.isArray(attackFlag.targets) ? attackFlag.targets : [];
      for (const t of targets) {
        if (hasOwnerPerm(t?.actor ?? t, requester)) { ownsParticipant = true; break; }
      }
      if (!ownsParticipant && attackFlag.actor) {
        ownsParticipant = hasOwnerPerm(attackFlag.actor, requester);
      }
    }
    if (!isAuthor && !ownsParticipant) {
      return { ok: false, reason: "Requester is neither author nor participant owner" };
    }
  }

  return { ok: true, requester, resolution: sanitizePlainObject(msg.resolution) };
}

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

  if (!requester.isGM) {
    const sceneMatch = !!scene.active || (requester.viewedScene && requester.viewedScene === scene.id);
    if (!sceneMatch) return { ok: false, reason: "Scene is not active or viewed by requester" };

    const actorList = Array.isArray(actors) ? actors : (actors?.contents ?? []);
    const ownsNightActor = actorList.some(a =>
      hasOwnerPerm(a, requester) && (typeof isNightUserFn === "function" ? isNightUserFn(a) : true)
    );
    if (!ownsNightActor) return { ok: false, reason: "Requester does not own a Night Lords / marked actor" };

    if (op.resetUsed !== undefined) return { ok: false, reason: "Only GM may reset scene uses" };
    if (op.shift !== undefined) return { ok: false, reason: "Only GM may change night terror shift" };

    if (op.light !== undefined && !validLights.includes(op.light)) {
      return { ok: false, reason: "Invalid light preset" };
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
    if (op.light !== undefined && !validLights.includes(op.light)) {
      return { ok: false, reason: "Invalid light preset" };
    }
  }

  return { ok: true, requester, op };
}
