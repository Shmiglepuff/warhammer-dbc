// Сериализация действий по документу:
//  • локальная FIFO-очередь по экземпляру документа (`inDocumentTurn`);
//  • кросс-клиентская координация владельцев (`inOwnerTurn`) через эфемерную блокировку
//    в памяти `activeGM` по сокету `system.warhammer-dbc` — 0 записей в БД актора и 0 лишних `updateActor`.
import { SOCK } from "./html.mjs";

const turns = new WeakMap();
const _gmLocks = new Map();       // lockKey -> { token, holderId, expiresAt, waiters: [] }
const _pendingLocks = new Map();  // reqId -> { resolve, timer }
const _boundSockets = new WeakSet();

const LOCK_TTL_MS = 15000;
const ACQUIRE_TIMEOUT_MS = 10000;

const _now = () => Date.now();
const _makeId = () => globalThis.foundry?.utils?.randomID?.()
  || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

function _grantNextWaiter(lockKey) {
  const cur = _gmLocks.get(lockKey);
  if (!cur) return;
  if (cur.holderId && cur.expiresAt > _now()) return;
  while (cur.waiters.length) {
    const next = cur.waiters.shift();
    if (next.cancelled) continue;
    cur.holderId = next.holderId;
    cur.token = next.token;
    cur.expiresAt = _now() + LOCK_TTL_MS;
    next.grant(next.token);
    return;
  }
  _gmLocks.delete(lockKey);
}

function _gmAcquireLocal(lockKey, holderId, timeoutMs = ACQUIRE_TIMEOUT_MS) {
  const token = _makeId();
  let state = _gmLocks.get(lockKey);
  if (state && state.expiresAt <= _now()) {
    state.holderId = "";
    state.token = "";
    _grantNextWaiter(lockKey);
    state = _gmLocks.get(lockKey);
  }
  if (!state) {
    _gmLocks.set(lockKey, { token, holderId, expiresAt: _now() + LOCK_TTL_MS, waiters: [] });
    return Promise.resolve(token);
  }
  return new Promise((resolve) => {
    const entry = {
      holderId,
      token,
      cancelled: false,
      grant: (tok) => { clearTimeout(timer); resolve(tok); }
    };
    const timer = setTimeout(() => {
      entry.cancelled = true;
      resolve(null);
    }, timeoutMs);
    timer?.unref?.();
    state.waiters.push(entry);
  });
}

function _gmReleaseLocal(lockKey, token, holderId) {
  const state = _gmLocks.get(lockKey);
  if (!state) return;
  if (state.token === token && (!holderId || state.holderId === holderId)) {
    state.holderId = "";
    state.token = "";
    state.expiresAt = 0;
    _grantNextWaiter(lockKey);
  }
}

function _bindTurnSocket(sock) {
  if (!sock || typeof sock.on !== "function" || _boundSockets.has(sock)) return;
  _boundSockets.add(sock);
  sock.on(SOCK, async (msg, senderId) => {
    if (!msg || typeof msg !== "object") return;
    const g = globalThis.game;
    if (!g?.user) return;

    if (msg.whTurnLock === 2 && typeof msg.ack === "string") {
      if (msg.targetUserId && msg.targetUserId !== g.user.id) return;
      if (senderId && !g.users?.get?.(senderId)?.isGM) return;
      const p = _pendingLocks.get(msg.ack);
      if (!p) return;
      clearTimeout(p.timer);
      _pendingLocks.delete(msg.ack);
      p.resolve(msg.ok ? (msg.token || "ok") : null);
      return;
    }

    if (msg.whTurnLock !== 1 || g.user !== g.users?.activeGM) return;
    if (!senderId || typeof msg.key !== "string" || !msg.key || msg.key.length > 160) return;

    if (msg.op === "release") {
      _gmReleaseLocal(msg.key, String(msg.token || ""), senderId);
      return;
    }
    if (msg.op === "acquire" && typeof msg.reqId === "string") {
      const token = await _gmAcquireLocal(msg.key, senderId, ACQUIRE_TIMEOUT_MS);
      try {
        sock.emit?.(SOCK, {
          whTurnLock: 2,
          ack: msg.reqId,
          targetUserId: senderId,
          ok: Boolean(token),
          token: token || ""
        });
      } catch { /* ignore */ }
    }
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => {
    if (globalThis.game?.socket) _bindTurnSocket(globalThis.game.socket);
  });
}

export function inDocumentTurn(doc, action) {
  const prior = turns.get(doc) || Promise.resolve();
  const task = prior.catch(() => {}).then(action);
  turns.set(doc, task);
  return task.finally(() => {
    if (turns.get(doc) === task) turns.delete(doc);
  });
}

export function inOwnerTurn(actor, channel, action) {
  return inDocumentTurn(actor, async () => {
    const g = globalThis.game;
    const user = g?.user;
    const activeGM = g?.users?.activeGM;
    if (!user || !activeGM) return action();
    const hasOtherOwner = g.users?.some?.(u => u.active && u.id !== user.id
      && (u.isGM || actor?.testUserPermission?.(u, "OWNER")));
    if (!hasOtherOwner) return action();

    const lockKey = `${actor?.uuid || actor?.id || "doc"}:${String(channel || "default")}`;
    const sock = g.socket;

    // Активный ГМ координирует очередь прямо в своей памяти (0 RTT, 0 записей в БД)
    if (user === activeGM) {
      if (sock) _bindTurnSocket(sock);
      const token = await _gmAcquireLocal(lockKey, user.id, ACQUIRE_TIMEOUT_MS);
      if (!token) throw Error("Операция с персонажем занята. Повторите после завершения действия другого владельца.");
      try {
        return await action();
      } finally {
        _gmReleaseLocal(lockKey, token, user.id);
      }
    }

    // Игрок запрашивает эфемерную блокировку по сокету у activeGM (0 записей в БД актора)
    if (!sock || typeof sock.emit !== "function" || typeof sock.on !== "function") {
      return action();
    }
    _bindTurnSocket(sock);
    const reqId = _makeId();
    const token = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        _pendingLocks.delete(reqId);
        resolve(null);
      }, ACQUIRE_TIMEOUT_MS);
      timer?.unref?.();
      _pendingLocks.set(reqId, { resolve, timer });
      sock.emit(SOCK, { whTurnLock: 1, op: "acquire", reqId, key: lockKey });
    });
    if (!token) {
      throw Error("Операция с персонажем занята. Повторите после завершения действия другого владельца.");
    }
    try {
      return await action();
    } finally {
      try { sock.emit(SOCK, { whTurnLock: 1, op: "release", key: lockKey, token }); } catch { /* ignore */ }
    }
  });
}
