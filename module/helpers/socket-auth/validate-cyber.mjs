// module/helpers/socket-auth/validate-cyber.mjs
// Валидация и санитизация GM-релея киберзащиты/взлома предметов (`whCyberItemPatch`).

import { isPlainObject, clampInt } from "./sanitize.mjs";
import {
  hasOwnerPerm,
  actorHasOtherPlayerOwner,
  userOwnsAnySceneOrCombatActor,
  actorIsVisibleOnSceneOrCombat
} from "./permissions.mjs";

const VALID_SEC = new Set(["none", "low", "medium", "high", "extreme", "mechanicus"]);
const VALID_SCRAP = new Set(["none", "injected", "initiated", "confession", "xenos", "ai"]);
const VALID_HACK_MODE = new Set(["", "disabled", "hijacked", "unlocked", "intercepted", "suppressed"]);

function cleanStr(v, max = 80) {
  return String(v ?? "").trim().slice(0, max);
}

/**
 * Санитизировать патч полей `system.cyber.*` на предмете актора (Инфограждение, Скрапкод, Взлом).
 */
export function validateCyberItemPatch(msg, { users, actor, item, token = null, combat = null, scene = null } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!actor || !item) return { ok: false, reason: "Target actor or item not found" };

  const ownsActor = hasOwnerPerm(actor, requester);
  if (!requester.isGM && !ownsActor) {
    if (token?.parent?.tokens && !scene) {
      return { ok: false, reason: "Target token is on an unauthorized scene" };
    }
    if (!userOwnsAnySceneOrCombatActor(requester, { combat, scene })) {
      return { ok: false, reason: "Requester owns no participating actor" };
    }
    if (!actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene })) {
      return { ok: false, reason: "Target actor is not visible on scene or in combat" };
    }
  }

  const raw = msg?.patch;
  if (!isPlainObject(raw)) return { ok: false, reason: "Invalid cyber patch object" };

  const patch = {};
  if ("system.cyber.infoWard" in raw) {
    patch["system.cyber.infoWard"] = clampInt(raw["system.cyber.infoWard"], 0, 30, 0);
  }
  if ("system.cyber.wardedBy" in raw) {
    patch["system.cyber.wardedBy"] = cleanStr(raw["system.cyber.wardedBy"], 80);
  }
  if ("system.cyber.noosphereLinked" in raw) {
    patch["system.cyber.noosphereLinked"] = Boolean(raw["system.cyber.noosphereLinked"]);
  }
  if ("system.cyber.electronicSecurity" in raw && VALID_SEC.has(String(raw["system.cyber.electronicSecurity"]))) {
    patch["system.cyber.electronicSecurity"] = String(raw["system.cyber.electronicSecurity"]);
  }
  if (isPlainObject(raw["system.cyber.scrapcode"])) {
    const sc = raw["system.cyber.scrapcode"];
    patch["system.cyber.scrapcode"] = {
      state: VALID_SCRAP.has(String(sc.state)) ? String(sc.state) : "none",
      dos: clampInt(sc.dos, 0, 30, 0),
      corBonus: clampInt(sc.corBonus, 0, 20, 0),
      ownerName: cleanStr(sc.ownerName, 80),
      residualEcho: Boolean(sc.residualEcho)
    };
  }
  if ("system.cyber.scrapcode.state" in raw && VALID_SCRAP.has(String(raw["system.cyber.scrapcode.state"]))) {
    patch["system.cyber.scrapcode.state"] = String(raw["system.cyber.scrapcode.state"]);
  }
  if ("system.cyber.scrapcode.dos" in raw) {
    patch["system.cyber.scrapcode.dos"] = clampInt(raw["system.cyber.scrapcode.dos"], 0, 30, 0);
  }
  if ("system.cyber.scrapcode.residualEcho" in raw) {
    patch["system.cyber.scrapcode.residualEcho"] = Boolean(raw["system.cyber.scrapcode.residualEcho"]);
  }
  if (isPlainObject(raw["system.cyber.hacked"])) {
    const hk = raw["system.cyber.hacked"];
    patch["system.cyber.hacked"] = {
      active: Boolean(hk.active),
      mode: VALID_HACK_MODE.has(String(hk.mode)) ? String(hk.mode) : "",
      by: cleanStr(hk.by, 80),
      dos: clampInt(hk.dos, 0, 30, 0),
      roundsLeft: clampInt(hk.roundsLeft, 0, 50, 0)
    };
  }

  if (!Object.keys(patch).length) return { ok: false, reason: "Empty cyber patch" };

  // Защита от враждебных кибер-патчей (скрапкод/взлом/защита) на персонажей других игроков.
  if (!requester.isGM && !ownsActor && actorHasOtherPlayerOwner(actor, requester, users)) {
    const BENIGN_WARD_KEYS = new Set(["system.cyber.infoWard", "system.cyber.wardedBy"]);
    const hasHostile = Object.keys(patch).some(k => !BENIGN_WARD_KEYS.has(k));
    if (hasHostile) {
      return { ok: false, reason: "Non-GM cannot apply hostile cyber patch to another player's actor" };
    }
  }
  return { ok: true, patch };
}
