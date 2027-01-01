// module/helpers/socket-auth/relay.mjs
// Единый серверно-аутентифицированный GM-релей:
//  • основной транспорт — эфемерный `game.socket` ("system.warhammer-dbc") с серверным `senderId`,
//    подтверждением ACK, таймаутом и очередью сериализации по `action` (0 записей в БД `users`!).
//  • резервный транспорт `flags.<NS>.gmReq` оставлен только для сред без `game.socket` и дочистки
//    устаревших флагов от предыдущих версий.

import { NS, SOCK } from "../html.mjs";
import { PROTO_KEYS, SAFE_REQ_ID_RE } from "./sanitize.mjs";

const _gmHandlers = new Map();
const _gmQueues = new Map();
const _pendingAcks = new Map();
const _boundSockets = new WeakSet();
let _flagHookInstalled = false;

const DEFAULT_ACK_TIMEOUT_MS = 8000;

function _enqueueAction(action, fn) {
  const prev = _gmQueues.get(action) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  _gmQueues.set(action, next);
  return next.finally(() => {
    if (_gmQueues.get(action) === next) _gmQueues.delete(action);
  });
}

function _bindSocketListener(sock) {
  if (!sock || typeof sock.on !== "function" || _boundSockets.has(sock)) return false;
  _boundSockets.add(sock);

  sock.on(SOCK, async (msg, senderId) => {
    if (!msg || typeof msg !== "object") return;
    const g = globalThis.game;
    if (!g?.user) return;

    // 1. Входящий ACK от ГМа на запрос этого клиента
    if (msg.whGmRelay === 2 && typeof msg.ack === "string") {
      if (msg.targetUserId && msg.targetUserId !== g.user.id) return;
      if (senderId && !g.users?.get?.(senderId)?.isGM) return;
      const entry = _pendingAcks.get(msg.ack);
      if (!entry) return;
      clearTimeout(entry.timer);
      _pendingAcks.delete(msg.ack);
      entry.resolve(Boolean(msg.ok));
      return;
    }

    // 2. Входящий запрос игрока — выполняет только единственный активный ГМ
    if (msg.whGmRelay !== 1) return;
    if (g.user !== g.users?.activeGM) return;
    const reqId = typeof msg.reqId === "string" && SAFE_REQ_ID_RE.test(msg.reqId) && !PROTO_KEYS.has(msg.reqId)
      ? msg.reqId : "";
    const action = typeof msg.action === "string" ? msg.action : "";
    const requester = senderId ? (g.users?.get?.(senderId) ?? null) : null;
    const sendAck = (ok) => {
      if (!reqId || !senderId || typeof sock.emit !== "function") return;
      try {
        sock.emit(SOCK, { whGmRelay: 2, ack: reqId, targetUserId: senderId, ok: Boolean(ok) });
      } catch { /* ignore */ }
    };

    if (!action || !requester) {
      sendAck(false);
      return;
    }
    const handler = _gmHandlers.get(action);
    if (!handler) {
      sendAck(false);
      return;
    }

    const ok = await _enqueueAction(action, async () => {
      try {
        await handler(msg.payload ?? {}, requester);
        return true;
      } catch (err) {
        console.warn(`Warhammer DBC | gmReq handler '${action}':`, err);
        return false;
      }
    });
    sendAck(ok);
  });

  return true;
}

/**
 * Регистрирует обработчик `handler(payload, requester)` для действия GM-релея.
 */
export function registerGmRequestHandler(action, handler) {
  if (typeof action !== "string" || !action || typeof handler !== "function") return;
  _gmHandlers.set(action, handler);
  installGmRelay();
}

/**
 * Идемпотентная установка сокет-слушателя `system.warhammer-dbc` (основной канал без записей в БД)
 * и резервного хука `updateUser` для дочистки/обработки `flags["warhammer-dbc"].gmReq`.
 */
export function installGmRelay() {
  const sock = globalThis.game?.socket;
  const sockBound = sock ? _bindSocketListener(sock) : false;

  if (!_flagHookInstalled && typeof globalThis.Hooks?.on === "function") {
    _flagHookInstalled = true;

    // Привязываем сокет при ready, если init прошёл до инициализации game.socket
    globalThis.Hooks.once?.("ready", () => {
      if (globalThis.game?.socket) _bindSocketListener(globalThis.game.socket);
    });

    globalThis.Hooks.on("updateUser", async (user, changes) => {
      const g = globalThis.game;
      if (!g?.user || g.user !== g.users?.activeGM) return;
      const gmReq = globalThis.foundry?.utils?.getProperty
        ? globalThis.foundry.utils.getProperty(changes, `flags.${NS}.gmReq`)
        : changes?.flags?.[NS]?.gmReq;
      if (!gmReq || typeof gmReq !== "object" || Array.isArray(gmReq)) return;

      const validEntries = [];
      const clearPatch = {};
      for (const [reqId, req] of Object.entries(gmReq)) {
        if (!SAFE_REQ_ID_RE.test(reqId) || PROTO_KEYS.has(reqId)) continue;
        if (!req || typeof req !== "object" || Array.isArray(req) || typeof req.action !== "string") continue;
        validEntries.push([reqId, req]);
        const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
        if (deletion?.create) clearPatch[`flags.${NS}.gmReq.${reqId}`] = deletion.create();
        else clearPatch[`flags.${NS}.gmReq.-=${reqId}`] = null; // Foundry 13
      }
      if (!validEntries.length) return;
      try {
        await user.update(clearPatch);
      } catch (err) {
        console.warn("Warhammer DBC | gmReq batch clear:", err);
      }
      for (const [, req] of validEntries) {
        const handler = _gmHandlers.get(req.action);
        if (!handler) continue;
        await _enqueueAction(req.action, async () => {
          try {
            await handler(req.payload ?? {}, user);
          } catch (err) {
            console.warn(`Warhammer DBC | gmReq handler '${req.action}':`, err);
          }
        });
      }
    });
  }

  return sockBound || _flagHookInstalled;
}

/**
 * Отправка запроса активному ГМу.
 * • Если текущий клиент сам является активным ГМом и обработчик зарегистрирован — вызывает напрямую в очереди.
 * • В сети Foundry использует эфемерный `game.socket` с ACK и таймаутом (0 записей в БД `users`).
 * • При отсутствии `game.socket` (моки/резерв) откатывается на `user.setFlag`.
 */
export async function sendGmRequest(action, payload = {}, opts = {}) {
  if (typeof action !== "string" || !action) return false;
  const g = globalThis.game;
  const user = g?.user;
  const activeGM = g?.users?.activeGM;
  if (!user || !activeGM) return false;
  if (user === activeGM) {
    const handler = _gmHandlers.get(action);
    if (!handler) return false;
    await _enqueueAction(action, () => handler(payload ?? {}, user));
    return true;
  }

  const reqId = globalThis.foundry?.utils?.randomID?.()
    || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

  const sock = g.socket;
  if (sock && typeof sock.emit === "function" && typeof sock.on === "function") {
    _bindSocketListener(sock);
    const wait = opts?.wait !== false;
    if (!wait) {
      sock.emit(SOCK, { whGmRelay: 1, reqId, action, payload: payload ?? {}, ts: Date.now() });
      return true;
    }
    const timeoutMs = Math.max(1000, Number(opts?.timeout) || DEFAULT_ACK_TIMEOUT_MS);
    const ackOk = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        _pendingAcks.delete(reqId);
        resolve(null);
      }, timeoutMs);
      timer?.unref?.();
      _pendingAcks.set(reqId, { resolve, timer });
      sock.emit(SOCK, { whGmRelay: 1, reqId, action, payload: payload ?? {}, ts: Date.now() });
    });
    if (ackOk !== null) return ackOk;
    console.warn(`Warhammer DBC | gmReq socket ACK timeout (${timeoutMs}ms) for '${action}'`);
    return false;
  }

  // Резервный канал (среды без game.socket)
  if (typeof user.setFlag !== "function") return false;
  await user.setFlag(NS, `gmReq.${reqId}`, {
    action,
    payload: payload ?? {},
    ts: Date.now()
  });
  return true;
}
