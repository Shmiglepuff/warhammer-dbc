// module/helpers/socket-auth.mjs
// Чистые, тестируемые валидаторы и серверно-аутентифицированный GM-релей (через флаги User).
import { NS } from "./html.mjs";

const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_LIGHTS = ["bright", "normal", "dim", "dark"];
const CHAR_KEYS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);
const NIGHT_OP_KEYS = new Set([
  "terror", "light", "shift", "used", "usedPush", "resetUsed",
  "reason", "logAlways", "acted", "round", "keepSorcererId"
]);

export const HIT_ALLOWED_KEYS = new Set([
  "rawDamage", "damage", "total",
  "penetration", "pen",
  "damageType", "subtype",
  "hitLocation", "side", "autoSide", "vehicleLocation",
  "weaponName", "attackerName", "attackerTokenUuid", "targetTokenUuid",
  "felling", "primitive",
  "ignoreShield", "ignoreDome", "ignoreHandShield", "ignoreDeflector", "ignoreArmor",
  "warpSoak", "lance", "powerField", "melta", "sanctified", "force",
  "extreme", "extremeLevel",
  "pointBlank", "devastating", "hordeHits", "hordeMagBonus", "meleeSize",
  "cover", "blastHit", "helpless", "critBonus", "stunOnly",
  "changeRating", "baneRating", "distortion", "unsoakable",
  "rearAttack", "template", "tainted", "isDaemon"
]);

const HIT_NUM_BOUNDS = {
  rawDamage:     [-1000, 10000],
  damage:        [-1000, 10000],
  total:         [-1000, 10000],
  pen:           [-100, 500],
  penetration:   [-100, 500],
  critBonus:     [-50, 500],
  felling:       [0, 100],
  extremeLevel:  [0, 20],
  devastating:   [0, 100],
  hordeHits:     [0, 100],
  hordeMagBonus: [0, 50],
  meleeSize:     [-100, 100],
  cover:         [0, 200],
  changeRating:  [0, 50],
  baneRating:    [0, 50]
};

export const PSY_ALLOWED_KINDS = new Set([
  "heal", "ablative", "buff", "debuff", "condition", "charDamage", "fear", "veil"
]);

const DEFAULT_VALID_CONDITIONS = new Set([
  "bleeding", "haemorrhaging", "stunned", "fatigued", "poisoned", "prone",
  "unconscious", "blinded", "deafened", "burning", "radiation", "hallucinogenic",
  "pinned", "crippling", "addicted", "frenzied", "helpless", "stupor", "nullField"
]);

const SAFE_AE_EXACT_KEYS = new Set([
  "wda.init", "wda.spd", "wda.speed", "wda.flyer", "wda.woundsMax",
  "wda.fear", "wda.size", "wda.reactions", "wda.pr", "wda.forceField", "wda.ablative"
]);
const SAFE_AE_CHAR_RE = /^wda\.char\.(ws|bs|s|t|ag|int|per|wp|fel|inf)(?:\.(?:mod|unnatural))?$/;
const SAFE_AE_UNNAT_RE = /^wda\.unnatural\.(ws|bs|s|t|ag|int|per|wp|fel|inf)$/;
const SAFE_AE_ARMOR_RE = /^wda\.armou?r\.(all|head|body|leftArm|rightArm|leftLeg|rightLeg)$/;
const SAFE_AE_MODES = new Set([2, 3, 4, "add", "subtract", "downgrade", "upgrade"]);
const SAFE_REROLL_RULES = new Set(["", "fail", "pass", "all1", "all10"]);
const SAFE_SPECIAL_TAGS = new Set(["ignoreArmor", "unsoakable", "autoHit", "antiDaemon"]);
const SAFE_FORMULA_RE = /^(?:\d{1,2}d(?:2|3|4|5|6|8|10|12|20|100)|\d{1,3})(?:\s*[+-]\s*(?:\d{1,2}d(?:2|3|4|5|6|8|10|12|20|100)|\d{1,3}))*$/i;
const SAFE_REQ_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// ── Единый серверно-аутентифицированный GM-релей через флаги User ────────────
// Сервер Foundry гарантирует, что писать в flags.<NS>.gmReq пользователя `user`
// может только сам `user` (или ГМ). Подделка userId невозможна.

const _gmHandlers = new Map();
let _relayInstalled = false;

/**
 * Регистрирует обработчик `handler(payload, requester)` для действия GM-релея.
 */
export function registerGmRequestHandler(action, handler) {
  if (typeof action !== "string" || !action || typeof handler !== "function") return;
  _gmHandlers.set(action, handler);
  installGmRelay();
}

/**
 * Идемпотентная установка хука `updateUser`, обрабатывающего входящие запросы
 * `flags["warhammer-dbc"].gmReq` на клиенте единственного активного ГМа.
 */
export function installGmRelay() {
  if (_relayInstalled) return true;
  if (typeof globalThis.Hooks?.on !== "function") return false;
  _relayInstalled = true;

  globalThis.Hooks.on("updateUser", async (user, changes) => {
    const g = globalThis.game;
    if (!g?.user || g.user !== g.users?.activeGM) return;
    const gmReq = globalThis.foundry?.utils?.getProperty
      ? globalThis.foundry.utils.getProperty(changes, `flags.${NS}.gmReq`)
      : changes?.flags?.[NS]?.gmReq;
    if (!gmReq || typeof gmReq !== "object" || Array.isArray(gmReq)) return;

    for (const [reqId, req] of Object.entries(gmReq)) {
      if (!SAFE_REQ_ID_RE.test(reqId) || PROTO_KEYS.has(reqId)) continue;
      if (!req || typeof req !== "object" || Array.isArray(req) || typeof req.action !== "string") continue;
      try {
        await user.update({ [`flags.${NS}.gmReq.-=${reqId}`]: null });
      } catch (err) {
        console.warn(`Warhammer DBC | gmReq clear (${reqId}):`, err);
      }
      const handler = _gmHandlers.get(req.action);
      if (!handler) continue;
      try {
        await handler(req.payload ?? {}, user);
      } catch (err) {
        console.warn(`Warhammer DBC | gmReq handler '${req.action}':`, err);
      }
    }
  });
  return true;
}

/**
 * Отправка запроса активному ГМу через аутентифицированный канал User-флагов.
 * Если текущий клиент сам является активным ГМом и обработчик зарегистрирован,
 * вызывает его напрямую.
 */
export async function sendGmRequest(action, payload = {}) {
  if (typeof action !== "string" || !action) return false;
  const g = globalThis.game;
  const user = g?.user;
  const activeGM = g?.users?.activeGM;
  if (!user || !activeGM) return false;
  if (user === activeGM) {
    const handler = _gmHandlers.get(action);
    if (!handler) return false;
    await handler(payload ?? {}, user);
    return true;
  }
  const reqId = globalThis.foundry?.utils?.randomID?.()
    || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  await user.setFlag(NS, `gmReq.${reqId}`, {
    action,
    payload: payload ?? {},
    ts: Date.now()
  });
  return true;
}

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

function userOwnsAnySceneOrCombatActor(requester, { combat, scene } = {}) {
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

function actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene } = {}) {
  if (!actor) return false;
  if (token?.hidden === true || actor.hidden === true || actor.token?.hidden === true) return false;
  if (actor.parent && typeof actor.parent.hidden === "boolean" && actor.parent.hidden) return false;
  if (!combat && !scene) return true;

  const actorId = actor.id ?? null;
  const tokens = scene?.tokens ?? [];
  for (const t of tokens) {
    if (!t || t.hidden) continue;
    if (token && (t === token || (t.uuid && t.uuid === token.uuid) || (t.id && t.id === token.id))) return true;
    if (actorId && (t.actor?.id === actorId || t.actorId === actorId)) return true;
  }
  const combatants = combat?.combatants ?? [];
  for (const c of combatants) {
    if (!c || c.hidden || c.token?.hidden) continue;
    if (actorId && (c.actor?.id === actorId || c.actorId === actorId)) return true;
  }
  return false;
}

function flagOf(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

function clampInt(val, lo, hi, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function isSafeImgPath(val) {
  if (typeof val !== "string") return false;
  const s = val.trim();
  if (!s || s.length > 260) return false;
  if (/^(?:javascript|vbscript|data):/i.test(s)) return false;
  if (/[<>"']/.test(s)) return false;
  return true;
}

function isSafePsyAeKey(key) {
  if (typeof key !== "string" || !key) return false;
  return SAFE_AE_EXACT_KEYS.has(key)
    || SAFE_AE_CHAR_RE.test(key)
    || SAFE_AE_UNNAT_RE.test(key)
    || SAFE_AE_ARMOR_RE.test(key);
}

function aeKeyBounds(key) {
  if (key === "wda.forceField") return [0, 100];
  if (key === "wda.fear") return [0, 4];
  if (key === "wda.reactions") return [0, 5];
  if (key === "wda.size") return [-5, 5];
  if (key === "wda.flyer") return [0, 50];
  if (key === "wda.ablative") return [0, 100];
  if (key === "wda.pr") return [-10, 20];
  return [-100, 100];
}

function sanitizePsyFormulaOrNum(raw, lo, hi) {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: "" };
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return { ok: false, reason: "Non-finite numeric value" };
    return { ok: true, value: Math.max(lo, Math.min(hi, Math.round(raw))) };
  }
  if (typeof raw !== "string") return { ok: false, reason: "Malformed formula value" };
  const s = raw.trim();
  if (!s) return { ok: true, value: "" };
  if (s.length > 32) return { ok: false, reason: "Formula too long" };
  if (/^-?\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return { ok: true, value: String(Math.max(lo, Math.min(hi, n))) };
  }
  if (!SAFE_FORMULA_RE.test(s)) return { ok: false, reason: `Unsafe formula: ${s}` };
  // Ограничение числа кубов и констант в формуле
  let totalDice = 0;
  for (const m of s.matchAll(/(\d+)d(\d+)/gi)) {
    totalDice += parseInt(m[1], 10);
  }
  if (totalDice > 10) return { ok: false, reason: "Too many dice in formula (>10)" };
  for (const m of s.matchAll(/(?:^|[+-])\s*(\d+)(?![dD\d])/g)) {
    const c = parseInt(m[1], 10);
    if (c > hi) return { ok: false, reason: `Formula constant exceeds bound (${c} > ${hi})` };
  }
  return { ok: true, value: s };
}

function resolveValidConditionsSet(validConditions) {
  if (!validConditions) return DEFAULT_VALID_CONDITIONS;
  if (validConditions instanceof Set) return validConditions;
  if (Array.isArray(validConditions)) return new Set(validConditions.map(c => (typeof c === "string" ? c : c?.key)).filter(Boolean));
  if (typeof validConditions === "object") return new Set(Object.keys(validConditions));
  return DEFAULT_VALID_CONDITIONS;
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
    hits.push(sanitizePlainObject(hit, HIT_ALLOWED_KEYS));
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
  if (!attackFlag) return { ok: false, reason: "Target message is not an attack card" };
  if (!isPlainObject(msg?.resolution)) return { ok: false, reason: "Invalid resolution payload" };

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const isAuthor = authorId === requester.id;
    let ownsParticipant = false;
    if (!isAuthor) {
      const resolver = typeof resolveUuid === "function"
        ? resolveUuid
        : (typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync : null);
      const actorStore = actors ?? globalThis.game?.actors ?? null;

      const siblingTargets = flagOf(message, "targets");
      const rawTargets = [
        ...(Array.isArray(siblingTargets) ? siblingTargets : []),
        ...(Array.isArray(attackFlag.targets) ? attackFlag.targets : [])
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

      if (!ownsParticipant && attackFlag.actor) {
        ownsParticipant = hasOwnerPerm(attackFlag.actor, requester);
      }
      if (!ownsParticipant && typeof attackFlag.actorId === "string" && attackFlag.actorId) {
        const atkActor = actorStore?.get?.(attackFlag.actorId) ?? null;
        if (hasOwnerPerm(atkActor, requester)) ownsParticipant = true;
      }
      if (!ownsParticipant && typeof msg.resolution.defenderId === "string" && msg.resolution.defenderId) {
        const defId = msg.resolution.defenderId;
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
  const actorList = Array.isArray(actors) ? actors : (actors?.contents ?? []);

  if (op.light !== undefined && !validLights.includes(op.light)) {
    return { ok: false, reason: "Invalid light preset" };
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

    if (op.keepSorcererId !== undefined) {
      if (typeof op.keepSorcererId !== "string" || !op.keepSorcererId) {
        return { ok: false, reason: "Invalid keepSorcererId" };
      }
      const ownsSorcerer = actorList.some(a => a?.id === op.keepSorcererId && hasOwnerPerm(a, requester));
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
    if (op.keepSorcererId !== undefined && (typeof op.keepSorcererId !== "string" || !op.keepSorcererId)) {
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

function sanitizePsyEffectData(rawEd, powerName) {
  if (!isPlainObject(rawEd)) return { ok: false, reason: "Invalid effectData object" };

  const clean = {
    name: String(rawEd.name || powerName || "Эффект психосилы").slice(0, 120),
    img: isSafeImgPath(rawEd.img)
      ? rawEd.img.trim()
      : (isSafeImgPath(rawEd.icon) ? rawEd.icon.trim() : "icons/svg/daze.svg"),
    origin: typeof rawEd.origin === "string" ? rawEd.origin.slice(0, 128) : "",
    disabled: false,
    duration: {},
    changes: [],
    flags: {}
  };

  if (isPlainObject(rawEd.duration)) {
    const dur = {};
    if (rawEd.duration.rounds != null) {
      const r = Number(rawEd.duration.rounds);
      if (!Number.isFinite(r)) return { ok: false, reason: "Non-finite effectData.duration.rounds" };
      if (r > 0) dur.rounds = Math.max(1, Math.min(100, Math.round(r)));
    }
    if (rawEd.duration.turns != null) {
      const t = Number(rawEd.duration.turns);
      if (!Number.isFinite(t)) return { ok: false, reason: "Non-finite effectData.duration.turns" };
      if (t >= 0) dur.turns = Math.max(0, Math.min(100, Math.round(t)));
    }
    if (rawEd.duration.seconds != null) {
      const sec = Number(rawEd.duration.seconds);
      if (!Number.isFinite(sec)) return { ok: false, reason: "Non-finite effectData.duration.seconds" };
      if (sec >= 0) dur.seconds = Math.max(0, Math.min(86400, Math.round(sec)));
    }
    if (rawEd.duration.startRound != null && Number.isFinite(Number(rawEd.duration.startRound))) {
      dur.startRound = Math.max(0, Math.min(100000, Math.round(Number(rawEd.duration.startRound))));
    }
    if (rawEd.duration.startTurn != null && Number.isFinite(Number(rawEd.duration.startTurn))) {
      dur.startTurn = Math.max(0, Math.min(1000, Math.round(Number(rawEd.duration.startTurn))));
    }
    if (typeof rawEd.duration.combat === "string" && rawEd.duration.combat.length <= 64) {
      dur.combat = rawEd.duration.combat;
    }
    clean.duration = dur;
  }

  const rawChanges = Array.isArray(rawEd.changes) ? rawEd.changes : [];
  if (rawChanges.length > 32) return { ok: false, reason: "Too many ActiveEffect changes (>32)" };
  for (const ch of rawChanges) {
    if (!isPlainObject(ch)) return { ok: false, reason: "Non-object ActiveEffect change" };
    const key = typeof ch.key === "string" ? ch.key.trim() : "";
    if (!isSafePsyAeKey(key)) {
      return { ok: false, reason: `Disallowed ActiveEffect change key: ${key}` };
    }
    const mode = ch.mode ?? 2;
    if (!SAFE_AE_MODES.has(mode)) {
      return { ok: false, reason: `Disallowed ActiveEffect change mode: ${mode}` };
    }
    const numVal = Number(ch.value);
    if (!Number.isFinite(numVal)) {
      return { ok: false, reason: `Non-finite ActiveEffect change value for ${key}` };
    }
    const [lo, hi] = aeKeyBounds(key);
    const bounded = Math.max(lo, Math.min(hi, Math.round(numVal)));
    clean.changes.push({ key, mode, value: String(bounded) });
  }

  const rawPsyFlag = rawEd.flags?.[NS]?.psyEffect;
  if (isPlainObject(rawPsyFlag)) {
    const cleanTestMods = [];
    for (const tm of (Array.isArray(rawPsyFlag.testMods) ? rawPsyFlag.testMods.slice(0, 16) : [])) {
      if (!isPlainObject(tm) || typeof tm.scope !== "string" || !tm.scope.trim()) continue;
      cleanTestMods.push({
        scope: tm.scope.trim().slice(0, 32),
        label: String(tm.label || "").slice(0, 120),
        mod: clampInt(tm.mod, -100, 100, 0),
        formula: typeof tm.formula === "string" ? tm.formula.slice(0, 64) : "",
        adv: Boolean(tm.adv),
        dis: Boolean(tm.dis)
      });
    }

    let cleanWeaponBuff = null;
    if (isPlainObject(rawPsyFlag.weaponBuff) && rawPsyFlag.weaponBuff.enabled) {
      const wb = rawPsyFlag.weaponBuff;
      const addProps = [];
      for (const p of (Array.isArray(wb.addProps) ? wb.addProps.slice(0, 12) : [])) {
        if (!isPlainObject(p) || typeof p.key !== "string" || !p.key.trim()) continue;
        addProps.push({
          key: p.key.trim().slice(0, 32),
          ...(p.rating != null ? { rating: clampInt(p.rating, 0, 50, 0) } : {}),
          ...(p.rating2 != null ? { rating2: clampInt(p.rating2, 0, 50, 0) } : {})
        });
      }
      cleanWeaponBuff = {
        enabled: true,
        scope: typeof wb.scope === "string" ? wb.scope.slice(0, 32) : "equipped",
        damageMod: clampInt(wb.damageMod, -50, 50, 0),
        penMod: clampInt(wb.penMod, -50, 50, 0),
        rangeMod: clampInt(wb.rangeMod, -500, 500, 0),
        damageType: typeof wb.damageType === "string" ? wb.damageType.slice(0, 32) : "",
        damageSubtype: typeof wb.damageSubtype === "string" ? wb.damageSubtype.slice(0, 16) : "",
        addProps
      };
    }

    const rawReroll = typeof rawPsyFlag.rerollRule === "string" ? rawPsyFlag.rerollRule : "";
    const rawTags = Array.isArray(rawPsyFlag.specialTags) ? rawPsyFlag.specialTags : [];

    clean.flags = {
      [NS]: {
        psyEffect: {
          powerName: String(rawPsyFlag.powerName || clean.name).slice(0, 120),
          powerId: String(rawPsyFlag.powerId || "").slice(0, 64),
          casterActorUuid: String(rawPsyFlag.casterActorUuid || "").slice(0, 128),
          targetScope: String(rawPsyFlag.targetScope || "self").slice(0, 32),
          testMods: cleanTestMods,
          rerollRule: SAFE_REROLL_RULES.has(rawReroll) ? rawReroll : "",
          phenomenaMod: clampInt(rawPsyFlag.phenomenaMod, -100, 100, 0),
          forceFieldRating: clampInt(rawPsyFlag.forceFieldRating, 0, 100, 0),
          fearRating: clampInt(rawPsyFlag.fearRating, 0, 4, 0),
          fearAura: Boolean(rawPsyFlag.fearAura),
          extraReactions: clampInt(rawPsyFlag.extraReactions, 0, 5, 0),
          grantedTraits: String(rawPsyFlag.grantedTraits || "").slice(0, 200),
          specialTags: [...new Set(rawTags.filter(t => typeof t === "string" && SAFE_SPECIAL_TAGS.has(t)))],
          weaponBuff: cleanWeaponBuff,
          pr: clampInt(rawPsyFlag.pr, 0, 30, 0),
          deg: clampInt(rawPsyFlag.deg, 0, 30, 0)
        }
      }
    };
  }

  return { ok: true, effectData: clean };
}

/**
 * Валидация и пересборка полезной нагрузки ретрансляции пси-эффектов (`whPsyApply`).
 */
export function validatePsyApply(msg, {
  users,
  targets = null,
  message = null,
  combat = null,
  scene = null,
  validConditions = null,
  resolveUuid = null
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!isPlainObject(msg?.payload)) return { ok: false, reason: "Invalid psy payload" };

  const rawPayload = msg.payload;
  const kind = typeof rawPayload.kind === "string" ? rawPayload.kind : "";
  if (!PSY_ALLOWED_KINDS.has(kind)) {
    return { ok: false, reason: `Disallowed psy kind: ${kind}` };
  }

  const rawUuids = Array.isArray(msg?.targetActorUuids) ? msg.targetActorUuids : [];
  if (rawUuids.length > 30) {
    return { ok: false, reason: "Too many targetActorUuids (>30)" };
  }
  const targetActorUuids = [];
  for (const u of rawUuids) {
    if (typeof u !== "string" || !u || u.length > 160) {
      return { ok: false, reason: "Invalid targetActorUuid entry" };
    }
    targetActorUuids.push(u);
  }

  const validCondSet = resolveValidConditionsSet(validConditions);
  const resolver = typeof resolveUuid === "function"
    ? resolveUuid
    : (typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync : null);

  // Проверка прав не-ГМ и защита скрытых / вне-сценовых акторов ГМа
  const authorId = message?.author?.id ?? message?.user?.id ?? null;
  const validMsg = !!message && authorId === requester.id;

  if (!requester.isGM) {
    let ownsCaster = false;
    if (typeof rawPayload.casterActorUuid === "string" && rawPayload.casterActorUuid && resolver) {
      try {
        const cDoc = resolver(rawPayload.casterActorUuid);
        const cActor = cDoc?.actor ?? cDoc;
        if (hasOwnerPerm(cActor, requester)) ownsCaster = true;
      } catch { /* ignore */ }
    }

    const resolvedList = [];
    if (Array.isArray(targets)) {
      for (const entry of targets) {
        if (!entry || typeof entry !== "object") continue;
        const token = entry.token ?? (entry.actor ? entry : null);
        const actor = entry.actor ?? entry;
        if (actor) resolvedList.push({ actor, token });
      }
    } else if (resolver && targetActorUuids.length) {
      for (const u of targetActorUuids) {
        try {
          const doc = resolver(u);
          if (!doc) continue;
          const token = doc.actor ? doc : null;
          const actor = doc.actor ?? doc;
          if (actor) resolvedList.push({ actor, token });
        } catch { /* ignore */ }
      }
    }

    const ownsAllTargets = resolvedList.length > 0 && resolvedList.every(t => hasOwnerPerm(t.actor, requester));
    const inSceneOrCombat = userOwnsAnySceneOrCombatActor(requester, { combat, scene });

    if (!validMsg && !ownsCaster && !inSceneOrCombat && !ownsAllTargets) {
      return { ok: false, reason: "Requester is not authorized to apply psy effects" };
    }

    for (const { actor, token } of resolvedList) {
      if (hasOwnerPerm(actor, requester)) continue;
      if (!actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene })) {
        return { ok: false, reason: "Cannot apply psy effect to hidden or off-scene actor" };
      }
    }
  }

  const powerName = String(rawPayload.powerName || "Психосила").slice(0, 120);
  const cleanPayload = {
    kind,
    powerName,
    powerId: String(rawPayload.powerId || "").slice(0, 64),
    casterActorUuid: typeof rawPayload.casterActorUuid === "string" ? rawPayload.casterActorUuid.slice(0, 128) : "",
    targetScope: typeof rawPayload.targetScope === "string" ? rawPayload.targetScope.slice(0, 32) : "self",
    silent: Boolean(rawPayload.silent)
  };

  if (kind === "buff" || kind === "debuff") {
    const edCheck = sanitizePsyEffectData(rawPayload.effectData, powerName);
    if (!edCheck.ok) return edCheck;
    cleanPayload.effectData = edCheck.effectData;
    if (rawPayload.durationRounds != null) {
      const dr = Number(rawPayload.durationRounds);
      if (!Number.isFinite(dr)) return { ok: false, reason: "Non-finite durationRounds" };
      cleanPayload.durationRounds = dr > 0 ? Math.max(1, Math.min(100, Math.round(dr))) : null;
    }
    if (rawPayload.durationFormula) {
      const df = sanitizePsyFormulaOrNum(rawPayload.durationFormula, 1, 100);
      if (!df.ok) return df;
      cleanPayload.durationFormula = df.value;
    }
  } else if (kind === "veil") {
    const rawDelta = Number(rawPayload.veilDelta);
    if (!Number.isFinite(rawDelta)) return { ok: false, reason: "Non-finite veilDelta" };
    const clamped = Math.max(-5, Math.min(5, Math.round(rawDelta)));
    if (clamped === 0) return { ok: false, reason: "Zero veilDelta" };
    cleanPayload.veilDelta = clamped;
  } else if (kind === "fear") {
    const rawFr = rawPayload.fearRating === undefined ? 1 : Number(rawPayload.fearRating);
    if (!Number.isFinite(rawFr)) return { ok: false, reason: "Non-finite fearRating" };
    cleanPayload.fearRating = Math.max(1, Math.min(4, Math.round(rawFr)));
    if (rawPayload.extraMod !== undefined) {
      const em = Number(rawPayload.extraMod);
      if (!Number.isFinite(em)) return { ok: false, reason: "Non-finite extraMod" };
      cleanPayload.extraMod = Math.max(-60, Math.min(60, Math.round(em)));
    }
  } else if (kind === "heal") {
    if (rawPayload.healFormula !== undefined && rawPayload.healFormula !== null && rawPayload.healFormula !== "") {
      const hf = sanitizePsyFormulaOrNum(rawPayload.healFormula, 0, 100);
      if (!hf.ok) return hf;
      cleanPayload.healFormula = hf.value;
    }
    if (rawPayload.clearFatigue !== undefined && rawPayload.clearFatigue !== null && rawPayload.clearFatigue !== "") {
      if (typeof rawPayload.clearFatigue === "string" && rawPayload.clearFatigue.trim().toLowerCase() === "all") {
        cleanPayload.clearFatigue = "all";
      } else {
        const cf = sanitizePsyFormulaOrNum(rawPayload.clearFatigue, 0, 20);
        if (!cf.ok) return cf;
        cleanPayload.clearFatigue = cf.value;
      }
    }
    if (Array.isArray(rawPayload.clearConditions)) {
      const cleanClear = [];
      for (const rawKey of rawPayload.clearConditions.slice(0, 20)) {
        const key = typeof rawKey === "string" ? rawKey.trim() : "";
        if (!key || !validCondSet.has(key)) {
          return { ok: false, reason: `Invalid condition key: ${rawKey}` };
        }
        cleanClear.push(key);
      }
      cleanPayload.clearConditions = cleanClear;
    }
  } else if (kind === "ablative") {
    const rawVal = rawPayload.value !== undefined ? rawPayload.value : rawPayload.ablative;
    if (rawVal !== undefined && rawVal !== null && rawVal !== "") {
      const n = Number(rawVal);
      if (!Number.isFinite(n)) return { ok: false, reason: "Non-finite ablative value" };
      cleanPayload.value = Math.max(0, Math.min(100, Math.round(n)));
    }
    if (rawPayload.ablativeFormula !== undefined && rawPayload.ablativeFormula !== null && rawPayload.ablativeFormula !== "") {
      const af = sanitizePsyFormulaOrNum(rawPayload.ablativeFormula, 0, 100);
      if (!af.ok) return af;
      cleanPayload.ablativeFormula = af.value;
    }
    if (rawPayload.durationRounds != null) {
      const dr = Number(rawPayload.durationRounds);
      if (!Number.isFinite(dr)) return { ok: false, reason: "Non-finite durationRounds" };
      cleanPayload.durationRounds = dr > 0 ? Math.max(1, Math.min(100, Math.round(dr))) : null;
    }
    if (rawPayload.durationFormula) {
      const df = sanitizePsyFormulaOrNum(rawPayload.durationFormula, 1, 100);
      if (!df.ok) return df;
      cleanPayload.durationFormula = df.value;
    }
    if (typeof rawPayload.layerId === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(rawPayload.layerId)) {
      cleanPayload.layerId = rawPayload.layerId;
    }
  } else if (kind === "charDamage") {
    const stat = typeof rawPayload.charDamageStat === "string" ? rawPayload.charDamageStat.trim().toLowerCase() : "";
    if (!CHAR_KEYS.has(stat)) {
      return { ok: false, reason: `Invalid charDamageStat: ${stat}` };
    }
    cleanPayload.charDamageStat = stat;
    const rawAmt = rawPayload.amount !== undefined ? rawPayload.amount : rawPayload.charDamage;
    if (rawAmt !== undefined && rawAmt !== null && rawAmt !== "") {
      const n = Number(rawAmt);
      if (!Number.isFinite(n)) return { ok: false, reason: "Non-finite charDamage amount" };
      cleanPayload.amount = Math.max(0, Math.min(50, Math.round(n)));
    }
    if (rawPayload.charDamageFormula !== undefined && rawPayload.charDamageFormula !== null && rawPayload.charDamageFormula !== "") {
      const cdf = sanitizePsyFormulaOrNum(rawPayload.charDamageFormula, 0, 50);
      if (!cdf.ok) return cdf;
      cleanPayload.charDamageFormula = cdf.value;
    }
  } else if (kind === "condition") {
    if (rawPayload.skipResist) {
      const cardAllowsSkipResist = validMsg && Boolean(
        flagOf(message, "psy")?.skipResist || flagOf(message, "psySkipResist")
      );
      if (!requester.isGM && !cardAllowsSkipResist) {
        return { ok: false, reason: "Non-GM cannot set skipResist without authorized psy card" };
      }
      cleanPayload.skipResist = true;
    }

    const rawConds = Array.isArray(rawPayload.conditions)
      ? rawPayload.conditions
      : (rawPayload.condition ? [rawPayload.condition] : []);
    if (rawConds.length > 10) return { ok: false, reason: "Too many conditions (>10)" };
    const cleanConds = [];
    for (const cnd of rawConds) {
      if (!isPlainObject(cnd)) return { ok: false, reason: "Non-object condition entry" };
      const key = typeof cnd.key === "string" ? cnd.key.trim() : "";
      if (!key || !validCondSet.has(key)) {
        return { ok: false, reason: `Invalid condition key: ${cnd.key}` };
      }
      const roundsChk = sanitizePsyFormulaOrNum(cnd.rounds, 1, 50);
      if (!roundsChk.ok) return roundsChk;
      const levelChk = sanitizePsyFormulaOrNum(cnd.level, 1, 20);
      if (!levelChk.ok) return levelChk;
      const resistChar = typeof cnd.resistChar === "string" ? cnd.resistChar.trim().toLowerCase() : "";
      if (resistChar && !CHAR_KEYS.has(resistChar)) {
        return { ok: false, reason: `Invalid resistChar: ${resistChar}` };
      }
      const resistMod = cnd.resistMod != null ? Number(cnd.resistMod) : 0;
      if (!Number.isFinite(resistMod)) return { ok: false, reason: "Non-finite resistMod" };
      cleanConds.push({
        key,
        rounds: roundsChk.value,
        level: levelChk.value,
        resistChar,
        resistMod: Math.max(-60, Math.min(60, Math.round(resistMod))),
        note: String(cnd.note || "").slice(0, 200)
      });
    }
    cleanPayload.conditions = cleanConds;

    if (rawPayload.fatigueTarget !== undefined && rawPayload.fatigueTarget !== null && rawPayload.fatigueTarget !== "") {
      const f = sanitizePsyFormulaOrNum(rawPayload.fatigueTarget, 0, 20);
      if (!f.ok) return f;
      cleanPayload.fatigueTarget = f.value;
    }
    if (rawPayload.corTarget !== undefined && rawPayload.corTarget !== null && rawPayload.corTarget !== "") {
      const c = sanitizePsyFormulaOrNum(rawPayload.corTarget, 0, 20);
      if (!c.ok) return c;
      cleanPayload.corTarget = c.value;
    }
    const rawIns = rawPayload.insanityTarget !== undefined ? rawPayload.insanityTarget : rawPayload.insTarget;
    if (rawIns !== undefined && rawIns !== null && rawIns !== "") {
      const ins = sanitizePsyFormulaOrNum(rawIns, 0, 20);
      if (!ins.ok) return ins;
      cleanPayload.insanityTarget = ins.value;
    }
  }

  return { ok: true, requester, kind, targetActorUuids, payload: cleanPayload };
}
