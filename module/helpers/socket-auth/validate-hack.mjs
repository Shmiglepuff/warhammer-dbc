// module/helpers/socket-auth/validate-hack.mjs
// Валидация GM-релея для отпирания запертых дверей на сцене после успешного взлома (`whHackDoorUnlock`).

import { clampInt } from "./sanitize.mjs";
import {
  flagOf,
  userOwnsAnySceneOrCombatActor
} from "./permissions.mjs";

const VALID_GAMES = new Set([
  "math", "words", "wordle", "matrix", "maze", "signal", "lockpick",
  "netmap", "pockets", "pairs", "dials", "tune", "polarity", "shell", "hardware", "litany",
  "wires", "cipher",
  "dice"
]);

/**
 * Проверить запрос игрока на отпирание запертой двери (Wall с door > 0 и ds === 2)
 * после прохождения мини-игры взлома / отмычек.
 */
export function validateDoorUnlock(msg, { users, scene = null, wall = null, combat = null } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };

  if (!scene) return { ok: false, reason: "Target scene not found" };
  const canUseScene = Boolean(
    requester.isGM || scene.active || scene.testUserPermission?.(requester, "OBSERVER")
  );
  if (!canUseScene) return { ok: false, reason: "Target scene is not authorized" };

  if (!wall) return { ok: false, reason: "Target door wall not found" };
  const doorType = Number(wall.door) || 0;
  if (doorType <= 0) return { ok: false, reason: "Wall is not a door" };

  const lockedState = globalThis.CONST?.WALL_DOOR_STATES?.LOCKED ?? 2;
  const closedState = globalThis.CONST?.WALL_DOOR_STATES?.CLOSED ?? 0;
  if (Number(wall.ds) !== lockedState) {
    return { ok: false, reason: "Door is not locked" };
  }

  if (flagOf(wall, "hackBlocked") === true) {
    return { ok: false, reason: "Door lock cannot be picked or hacked" };
  }

  if (!requester.isGM) {
    if (!userOwnsAnySceneOrCombatActor(requester, { combat, scene })) {
      return { ok: false, reason: "Requester owns no participating actor on scene" };
    }
  }

  const rawGame = String(msg?.gameKey || "lockpick");
  const gameKey = VALID_GAMES.has(rawGame) ? rawGame : "lockpick";
  const level = clampInt(msg?.level, 1, 10, 5);

  return {
    ok: true,
    sceneId: scene.id,
    wallId: wall.id,
    nextDs: closedState,
    gameKey,
    level
  };
}

const VALID_CHALLENGE_STATES = new Set(["opened", "progress", "won", "lost", "cancelled"]);

/**
 * Проверить отчёт игрока о статусе персонального вызова взлома от ГМа (`whHackChallengeStatus`).
 */
export function validateChallengeStatus(msg, { users } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  const challengeId = String(msg?.challengeId || "").trim().slice(0, 64);
  if (!challengeId) return { ok: false, reason: "Missing challengeId" };
  const state = String(msg?.state || "").trim();
  if (!VALID_CHALLENGE_STATES.has(state)) return { ok: false, reason: "Invalid challenge state" };
  const rawGame = String(msg?.gameKey || "matrix");
  return {
    ok: true,
    challengeId,
    userId: requester.id,
    userName: String(requester.name || "").slice(0, 80),
    actorId: String(msg?.actorId || "").trim().slice(0, 40),
    actorName: String(msg?.actorName || "").trim().slice(0, 80),
    state,
    mode: String(msg?.mode || "minigame").slice(0, 20),
    gameKey: VALID_GAMES.has(rawGame) ? rawGame : "matrix",
    stageIdx: clampInt(msg?.stageIdx, 0, 10, 0),
    stageCount: clampInt(msg?.stageCount, 1, 10, 1),
    timeLeft: Math.max(0, Math.min(3600, Number(msg?.timeLeft) || 0)),
    noTimer: Boolean(msg?.noTimer),
    elapsedSec: Math.max(0, Math.min(3600, Number(msg?.elapsedSec) || 0)),
    mistakes: clampInt(msg?.mistakes, 0, 99, 0),
    dos: clampInt(msg?.dos, -20, 30, 0),
    summary: String(msg?.summary || "").trim().slice(0, 220)
  };
}

const VALID_REQ_KINDS = new Set(["door", "cogitator", "custom"]);

/**
 * Проверить запрос игрока ГМу на выдачу мини-игры взлома двери или когитатора (`whHackRequest`).
 */
export function validateHackRequest(msg, { users, scene = null, wall = null, journal = null } = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  const kind = VALID_REQ_KINDS.has(String(msg?.kind)) ? String(msg.kind) : "custom";
  const targetTitle = String(msg?.targetTitle || "").trim().slice(0, 120) || "Защищённый узел";
  const level = clampInt(msg?.level, 1, 10, 5);
  const infoWard = clampInt(msg?.infoWard, 0, 6, 0);
  const rawGame = String(msg?.gameKey || "auto");
  const gameKey = (rawGame === "auto" || VALID_GAMES.has(rawGame)) ? rawGame : "auto";

  let linkedDoor = null;
  if (kind === "door") {
    if (!scene || !wall || Number(wall.door) <= 0) return { ok: false, reason: "Target door not found" };
    const canUseScene = Boolean(requester.isGM || scene.active || scene.testUserPermission?.(requester, "OBSERVER"));
    if (!canUseScene) return { ok: false, reason: "Scene is not authorized" };
    linkedDoor = { sceneId: scene.id, wallId: wall.id, label: `Дверь «${targetTitle}»` };
  }

  let linkedCogitator = null;
  if (kind === "cogitator") {
    if (!journal) return { ok: false, reason: "Target cogitator not found" };
    const canSee = Boolean(requester.isGM || journal.testUserPermission?.(requester, "OBSERVER"));
    if (!canSee) return { ok: false, reason: "Cogitator is not authorized" };
    linkedCogitator = {
      journalId: journal.id,
      pageId: String(msg?.pageId || "").trim().slice(0, 40),
      label: `Когитатор «${targetTitle}»`
    };
  }

  return {
    ok: true,
    requestId: `req-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
    userId: requester.id,
    userName: String(requester.name || "").slice(0, 80),
    actorId: String(msg?.actorId || "").trim().slice(0, 40),
    actorName: String(msg?.actorName || "").trim().slice(0, 80),
    kind,
    targetTitle,
    gameKey,
    level,
    infoWard,
    linkedDoor,
    linkedCogitator
  };
}
