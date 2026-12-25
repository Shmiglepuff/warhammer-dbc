// module/helpers/socket-auth/relay.mjs
// Единый серверно-аутентифицированный GM-релей через флаги User.
// Сервер Foundry гарантирует, что писать в flags.<NS>.gmReq пользователя `user`
// может только сам `user` (или ГМ). Подделка userId невозможна.

import { NS } from "../html.mjs";
import { PROTO_KEYS, SAFE_REQ_ID_RE } from "./sanitize.mjs";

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
