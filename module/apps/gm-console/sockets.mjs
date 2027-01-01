// module/apps/gm-console/sockets.mjs
// Слой 1 (ядро инфраструктуры): сокет ведущего с request/response ACK, единой очередью на activeGM,
// декларативным middleware (авторизация, серверные блокировки и очереди по группам), безопасной записью
// мировых настроек для Assistant GM и рассылками клиентам.

import { SYS, SOCK, serialByKey, randomId } from "./util.mjs";

const STATE = (globalThis.__whGmcSocketState ??= {
  handlers: Object.create(null),
  broadcasts: Object.create(null),
  locks: new Set(),
  queues: new Map(),
  pending: new Map(),
  initialized: false
});

const HANDLERS = STATE.handlers;
const BROADCASTS = STATE.broadcasts;
const LOCKS = STATE.locks;
const QUEUES = STATE.queues;
const PENDING = STATE.pending;

/** Белый список игровых настроек мира, которые Assistant GM может сохранять через activeGM. */
export const SAFE_WORLD_SETTINGS = new Set([
  "gmcNotes",
  "gmcScreenPins",
  "gmcPartyOverride",
  "gmcProgressClocks",
  "gmcHandoutsArchive",
  "gmcCombatAutoPlaylist",
  "gmcSoundboardPads",
  "gmcCampaignHub",
  "gmcEncounterPresets"
]);

/** Актор по UUID токена или актора. */
export function resolveActor(uuid) {
  if (!uuid) return null;
  const fn = globalThis.fromUuidSync;
  const doc = typeof fn === "function" ? fn(uuid) : null;
  if (!doc) {
    const id = String(uuid).replace(/^Actor\./, "");
    return globalThis.game?.actors?.get?.(id) ?? null;
  }
  return doc.actor ?? (doc.documentName === "Actor" ? doc : null);
}

/** Стоит ли токен актора открытым (не скрытым) на активной сцене или сцене ведущего. */
export function actorVisibleOnScene(actor) {
  if (!actor) return false;
  if (actor.token) return !actor.token.hidden;
  for (const scene of globalThis.game?.scenes ?? []) {
    if (!scene.active && scene !== globalThis.canvas?.scene) continue;
    if (scene.tokens?.some?.(td => td.actorId === actor.id && !td.hidden)) return true;
  }
  return false;
}

/** Ключ цели во флагах: точки UUID превратили бы его во вложенный путь. */
export function doneKey(uuid) {
  return String(uuid ?? "").replaceAll(".", "_");
}

/** Может ли пользователь действовать за кого-то из акторов: ведущий — за всех, игрок — за своих. */
export function userOwnsAny(userId, ...actors) {
  const user = globalThis.game?.users?.get?.(userId);
  if (!user) return false;
  return Boolean(user.isGM || actors.some(a => a?.testUserPermission?.(user, "OWNER")));
}

/** Имеет ли текущий пользователь право менять мировые настройки. */
export function canModifyWorldSettings() {
  const u = globalThis.game?.user;
  if (!u) return false;
  if (typeof u.can === "function") return Boolean(u.can("SETTINGS_MODIFY"));
  return u.role === (globalThis.CONST?.USER_ROLES?.GAMEMASTER ?? 4);
}

/** Безопасная запись мировой настройки: напрямую или через activeGM для Assistant GM. */
export async function setWorldSetting(key, value) {
  if (canModifyWorldSettings()) {
    return globalThis.game.settings.set(SYS, key, value);
  }
  if (globalThis.game?.user?.isGM && SAFE_WORLD_SETTINGS.has(key)) {
    return asGM("setWorldSetting", { key, value });
  }
  console.warn(`warhammer-dbc | gm-console: нет права SETTINGS_MODIFY для настройки «${key}»`);
  return null;
}

/** Найти недавно созданное сообщение чата: мгновенный просмотр + подписка на `createChatMessage` (без слепого поллинга). */
export async function findRecentMessage(predicate, { tries = 6, delayMs = 120 } = {}) {
  const scan = () => {
    const msgs = globalThis.game?.messages?.contents ?? [];
    for (let j = msgs.length - 1; j >= Math.max(0, msgs.length - 40); j--) {
      const m = msgs[j];
      if (predicate(m)) return m;
    }
    return null;
  };
  const immediate = scan();
  if (immediate) return immediate;

  const totalWait = Math.max(80, (Number(tries) || 6) * (Number(delayMs) || 120));
  if (typeof globalThis.Hooks?.on === "function" && typeof globalThis.Hooks?.off === "function") {
    return new Promise((resolve) => {
      let settled = false;
      let hookId = null;
      const done = (msg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (hookId !== null) try { globalThis.Hooks.off("createChatMessage", hookId); } catch { /* ignore */ }
        resolve(msg || null);
      };
      hookId = globalThis.Hooks.on("createChatMessage", (msg) => {
        try { if (predicate(msg)) done(msg); } catch { /* ignore */ }
      });
      // Повторный быстрый скан после подписки на случай, если сообщение пришло в промежутке
      const afterSub = scan();
      if (afterSub) { done(afterSub); return; }
      const timer = setTimeout(() => done(scan()), totalWait);
      timer?.unref?.();
    });
  }

  for (let i = 1; i < tries; i++) {
    await new Promise(r => setTimeout(r, delayMs));
    const found = scan();
    if (found) return found;
  }
  return null;
}

/** Сериализуемая копия результата для ACK-ответа по сокету. */
export function serializeAck(val) {
  if (val === undefined || val === null || typeof val === "boolean" || typeof val === "number" || typeof val === "string") {
    return val ?? null;
  }
  if (val && typeof val === "object" && typeof val.uuid === "string" && typeof val.documentName === "string") {
    return { uuid: val.uuid, id: val.id ?? null, documentName: val.documentName, name: val.name ?? "", ok: true };
  }
  try {
    return JSON.parse(JSON.stringify(val, (_k, v) => {
      if (v && typeof v === "object" && typeof v.uuid === "string" && typeof v.documentName === "string") {
        return { uuid: v.uuid, id: v.id ?? null, documentName: v.documentName };
      }
      return typeof v === "function" ? undefined : v;
    }));
  } catch (err) {
    console.warn("warhammer-dbc | gm-console: не удалось сериализовать ACK-ответ", err);
    return null;
  }
}

/** Выполнить действие от имени ведущего (на activeGM, с ожиданием ACK-ответа). */
export async function asGM(action, data, { timeout = 12000, wait = true } = {}) {
  const entry = HANDLERS[action];
  if (!entry) throw new Error(`warhammer-dbc | gm-console: неизвестное действие ГМ: ${action}`);
  const g = globalThis.game;
  const activeGM = g?.users?.activeGM ?? null;
  if (activeGM?.isSelf || (!activeGM && g?.user?.isGM)) {
    return runGMHandler(action, entry, data, g.user.id);
  }
  if (!activeGM) {
    globalThis.ui?.notifications?.warn?.("Для этого действия нужен ведущий в игре.");
    return null;
  }
  if (!g?.socket) {
    globalThis.ui?.notifications?.warn?.("Сокет недоступен.");
    return null;
  }
  if (!wait) {
    g.socket.emit(SOCK, { gmc: 1, action, data });
    return null;
  }
  const reqId = randomId(12);
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      PENDING.delete(reqId);
      resolve(null);
    }, Math.max(1000, Number(timeout) || 12000));
    PENDING.set(reqId, { resolve, timer });
    g.socket.emit(SOCK, { gmc: 1, action, data, reqId });
  });
}

/** Зарегистрировать обработчик сокета ведущего с middleware opts. */
export function registerGMHandler(action, fn, opts = null) {
  HANDLERS[action] = { fn, opts: opts ?? null };
}

/** Ленивая регистрация обработчика сокета. */
export function registerLazyGMHandler(action, loader) {
  if (HANDLERS[action]) return;
  const wrapper = async (data, userId) => {
    await loader();
    const next = HANDLERS[action];
    if (!next || next.fn === wrapper) return null;
    return runGMHandler(action, next, data, userId);
  };
  HANDLERS[action] = { fn: wrapper, opts: null };
}

export async function runGMHandler(action, entry, data, userId) {
  const { fn, opts } = entry;
  if (opts) {
    const user = globalThis.game?.users?.get?.(userId);
    if ((opts.gmOnly || opts.auth === "gm") && !user?.isGM) {
      console.warn(`warhammer-dbc | gm-console: сокет «${action}» отклонён (только ГМ): ${user?.name ?? userId}`);
      return null;
    }
    if (opts.auth === "active" && !user?.active && !user?.isGM) {
      console.warn(`warhammer-dbc | gm-console: сокет «${action}» отклонён (неактивный пользователь): ${user?.name ?? userId}`);
      return null;
    }
    if (typeof opts.auth === "function" && !opts.auth(data, user, userId)) {
      console.warn(`warhammer-dbc | gm-console: сокет «${action}» отклонён проверкой прав: ${user?.name ?? userId}`);
      return null;
    }
  }
  const exec = async () => {
    const lKey = typeof opts?.lockKey === "function" ? opts.lockKey(data, userId) : null;
    if (lKey) {
      const fullKey = `${opts.lockGroup ?? action}:${lKey}`;
      if (LOCKS.has(fullKey)) return null;
      LOCKS.add(fullKey);
      try { return await fn(data, userId); } finally { LOCKS.delete(fullKey); }
    }
    return fn(data, userId);
  };
  const sKey = typeof opts?.serialKey === "function" ? opts.serialKey(data, userId) : null;
  if (sKey) return serialByKey(QUEUES, `${opts.queueGroup ?? action}:${sKey}`, exec);
  return exec();
}

registerGMHandler("setWorldSetting", async ({ key, value } = {}) => {
  if (typeof key !== "string" || !SAFE_WORLD_SETTINGS.has(key)) return null;
  if (!canModifyWorldSettings()) return null;
  return globalThis.game.settings.set(SYS, key, value);
}, { gmOnly: true, queueGroup: "worldSetting", serialKey: ({ key }) => key || null });

/** Разослать всем клиентам (отправителю не приходит). */
export function broadcast(action, data) {
  globalThis.game?.socket?.emit?.(SOCK, { gmc: 1, action, data, all: true });
}

export function registerBroadcast(action, fn) {
  BROADCASTS[action] = fn;
}

/** Уведомить конкретного пользователя (локально или по рассылке от ГМа). */
export function notifyUser(userId, message, level = "warn") {
  if (!message) return;
  if (!userId || userId === globalThis.game?.user?.id) {
    globalThis.ui?.notifications?.[level]?.(message);
    return;
  }
  broadcast("userNotify", { targetUserId: userId, level, message: String(message) });
}

registerBroadcast("userNotify", ({ targetUserId, level, message } = {}, senderId) => {
  if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
  if (targetUserId && targetUserId !== globalThis.game?.user?.id) return;
  const fn = level === "info" || level === "error" ? level : "warn";
  globalThis.ui?.notifications?.[fn]?.(message);
});

export function initGmConsoleSocket() {
  if (STATE.initialized || !globalThis.game?.socket?.on) return;
  STATE.initialized = true;
  globalThis.game.socket.on(SOCK, async (msg, userId) => {
    if (!msg || typeof msg !== "object" || msg.gmc !== 1) return;
    if (msg.ack) {
      if (msg.targetUserId && msg.targetUserId !== globalThis.game?.user?.id) return;
      if (!globalThis.game?.users?.get?.(userId)?.isGM) return;
      const pending = PENDING.get(msg.ack);
      if (!pending) return;
      clearTimeout(pending.timer);
      PENDING.delete(msg.ack);
      pending.resolve(msg.result ?? null);
      return;
    }
    const { action, data, all, reqId } = msg;
    if (all) {
      try { await BROADCASTS[action]?.(data, userId); }
      catch (err) { console.error(`warhammer-dbc | gm-console broadcast «${action}»:`, err); }
      return;
    }
    if (!globalThis.game?.users?.activeGM?.isSelf) return;
    const entry = HANDLERS[action];
    if (!entry) {
      if (reqId) globalThis.game.socket.emit(SOCK, { gmc: 1, ack: reqId, targetUserId: userId, result: null });
      return;
    }
    let result = null;
    try {
      result = await runGMHandler(action, entry, data, userId);
    } catch (err) {
      console.error(`warhammer-dbc | gm-console handler «${action}»:`, err);
    }
    if (reqId) {
      globalThis.game.socket.emit(SOCK, { gmc: 1, ack: reqId, targetUserId: userId, result: serializeAck(result) });
    }
  });
}
