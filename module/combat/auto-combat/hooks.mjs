// module/combat/auto-combat/hooks.mjs
// Регистрация настроек, боевых хуков и атомарного GM-релея whAttackResolution.

import { validateAttackResolution, registerGmRequestHandler, installGmRelay } from "../../helpers/socket-auth.mjs";
import { resetTurnBudget } from "./budget.mjs";
import { mergeAttackResolution } from "./resolution.mjs";

const NS = "warhammer-dbc";
let _autoCombatRegistered = false;
const _resWriteQueues = new Map();

function _enqueueMsgResolution(messageId, fn) {
  const prev = _resWriteQueues.get(messageId) || Promise.resolve();
  const next = prev.then(fn, fn);
  const cleanup = next.finally(() => {
    if (_resWriteQueues.get(messageId) === cleanup) _resWriteQueues.delete(messageId);
  });
  _resWriteQueues.set(messageId, cleanup);
  return next;
}

function _safeUuidSync(u) {
  if (!u || typeof globalThis.fromUuidSync !== "function") return null;
  try { return globalThis.fromUuidSync(u); } catch { return null; }
}

/** Идемпотентная регистрация настроек и хуков Боевого Режиссёра. */
export function registerAutoCombat() {
  if (_autoCombatRegistered) return;
  _autoCombatRegistered = true;

  game.settings.register(NS, "autoCombatResolve", {
    name: "Авто-применение урона после защиты",
    hint: "После броска Уклонения, Парирования или Виража с карточки атаки оставшиеся неотбитые попадания автоматически применяются к защищающемуся.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(NS, "autoSelectTurnToken", {
    name: "Авто-фокус токена в начале хода",
    hint: "При переходе хода в бою камера плавно центрируется на токене активного участника и выделяет его (для ГМа или владельца).",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(NS, "autoMarkDefeated", {
    name: "Авто-отметка павших врагов в бою",
    hint: "Рядовые NPC (0 Ран), сломленные Орды и погибшие от критического урона автоматически отмечаются побеждёнными в трекере боя.",
    scope: "world", config: true, type: Boolean, default: true
  });

  Hooks.on("combatStart", async (combat) => {
    if (game.users.activeGM?.id === game.user.id) {
      for (const cb of combat.combatants) await resetTurnBudget(cb);
    }
  });

  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    const nextC = combat.combatants.get(current?.combatantId);
    if (!nextC) return;
    const pr = Number(prior?.round ?? 0), cr = Number(current?.round ?? 0);
    const pt = Number(prior?.turn ?? -1), ct = Number(current?.turn ?? -1);
    const isForward = cr > pr || (cr === pr && ct > pt);
    if (isForward && game.users.activeGM?.id === game.user.id) {
      await resetTurnBudget(nextC);
    }
    try {
      if (game.settings.get(NS, "autoSelectTurnToken") && canvas?.ready) {
        const tok = nextC.token?.object ?? canvas.tokens?.get(nextC.tokenId);
        if (tok && tok.visible && (game.user.isGM || tok.isOwner)) {
          tok.control({ releaseOthers: true });
          canvas.animatePan({ x: tok.center.x, y: tok.center.y, duration: 280 });
        }
      }
    } catch (e) { console.warn("warhammer-dbc | autoSelectTurnToken:", e); }
  });

  Hooks.once("ready", () => {
    installGmRelay();
    registerGmRequestHandler("whAttackResolution", async (msg, requester) => {
      if (!requester || typeof msg?.messageId !== "string" || !msg.messageId) return;
      await _enqueueMsgResolution(msg.messageId, async () => {
        const m = game.messages?.get(msg.messageId);
        if (!m) return;
        const storedUuids = m.getFlag?.(NS, "targets") || [];
        const tokUuid = msg?.resolution?.defenderTokenUuid || storedUuids[0] || "";
        const doc = tokUuid ? _safeUuidSync(tokUuid) : null;
        const tokenScene = doc?.parent?.tokens ? doc.parent : null;
        const viewed = requester.viewedScene ? game.scenes?.get(requester.viewedScene) : null;
        const viewedAllowed = Boolean(viewed && (viewed.active || viewed.testUserPermission?.(requester, "OBSERVER")));
        const scene = tokenScene ?? (viewedAllowed ? viewed : null) ?? canvas?.scene ?? null;

        const check = validateAttackResolution({ ...msg, userId: requester.id }, {
          users: game.users,
          message: m,
          actors: game.actors,
          resolveUuid: globalThis.fromUuidSync,
          combat: game.combat,
          scene
        });
        if (!check.ok) {
          console.warn(`Warhammer DBC | whAttackResolution отклонён: ${check.reason}`, msg);
          return;
        }
        // Атомарное слияние по byTarget[targetKey] на свежем состоянии сообщения (без затирания AoE-уклонений).
        const prevRes = m.getFlag?.(NS, "resolution");
        const merged = mergeAttackResolution(prevRes, check.resolution, storedUuids);
        await m.setFlag(NS, "resolution", merged);
      });
    });
  });
}
