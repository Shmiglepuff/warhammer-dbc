// module/apps/trade/store.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОБЩЕЕ ХРАНИЛИЩЕ БИРЖИ И ОБМЕНА (Warhammer DBC · Мультиплеерная синхронизация).
//  Хранит в мировых настройках и синхронизирует между ГМом и всеми игроками
//  через синхронный request/response ACK по сокету (`whTradeAck`) с фоллбэком
//  на серверно-аутентифицированный GM-релей (`whTradeOp`).
// ════════════════════════════════════════════════════════════════════════════

import { SOCK } from "../../helpers/html.mjs";
import {
  isPlainObject,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";
import {
  MAX_TRADE_DEALS,
  MAX_TRADE_CONTRACTS,
  MAX_TRADE_HISTORY,
  MAX_LOTS_PER_SIDE,
  MAX_MILESTONES,
  safeStr,
  safeId,
  genId,
  sanitizeTradeLot,
  createTradeDealTemplate,
  sanitizeTradeDeal,
  dealTermsChanged,
  applyTradeDealPatch,
  createTradeContractTemplate,
  sanitizeTradeContract,
  applyTradeContractPatch,
  sanitizeTradeHistoryEntry
} from "./store-sanitize.mjs";
import {
  execTransferWalletAsGM,
  execCommitDealAsGM,
  execFulfillContractAsGM
} from "./store-gm-exec.mjs";

export {
  MAX_TRADE_DEALS,
  MAX_TRADE_CONTRACTS,
  MAX_TRADE_HISTORY,
  MAX_LOTS_PER_SIDE,
  MAX_MILESTONES,
  sanitizeTradeLot,
  createTradeDealTemplate,
  sanitizeTradeDeal,
  dealTermsChanged,
  applyTradeDealPatch,
  createTradeContractTemplate,
  sanitizeTradeContract,
  applyTradeContractPatch,
  sanitizeTradeHistoryEntry
};

export const NS = "warhammer-dbc";
export const TRADE_DEALS_SETTING = "tradeDeals";
export const TRADE_CONTRACTS_SETTING = "tradeContracts";
export const TRADE_HISTORY_SETTING = "tradeHistory";
export const TRADE_BROADCAST_SETTING = "tradeBroadcast";
export const LOCK_PLAYER_WALLETS_SETTING = "lockPlayerWallets";
export const TRADE_ACK_CHANNEL = "whTradeAck";
export const TRADE_ACK_TIMEOUT_MS = 4500;

/** Включена ли защита ручного редактирования балансов кошельков (только ГМ). */
export function isPlayerWalletLocked() {
  try {
    return Boolean(globalThis.game?.settings?.get?.(NS, LOCK_PLAYER_WALLETS_SETTING));
  } catch {
    return false;
  }
}

const _refreshers = new Set();
const _broadcastListeners = new Set();
const _pendingAcks = new Map();
const _processedReqIds = new Map();
const _boundSockets = new WeakSet();
let _writeQueue = Promise.resolve();
let _systemRegistered = false;

function _rememberReqResult(reqId, result) {
  if (!reqId) return;
  _processedReqIds.set(reqId, result);
  if (_processedReqIds.size > 120) {
    const oldest = _processedReqIds.keys().next().value;
    if (oldest !== undefined) _processedReqIds.delete(oldest);
  }
}

// ── Права доступа (видимость для всех, редактирование с защитой ГМ) ──────────
export function canViewTradeEntity(entity, user = globalThis.game?.user) {
  if (!entity) return false;
  if (user?.isGM) return true;
  return !entity.gmHidden;
}

export function canEditTradeDeal(deal, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!deal) return true;
  if (deal.gmHidden) return false;
  return deal.allowPlayerEdit !== false || deal.createdBy === user.id;
}

export function canDeleteTradeDeal(deal, user = globalThis.game?.user) {
  if (!user || !deal) return false;
  if (user.isGM) return true;
  return !deal.gmHidden && deal.createdBy === user.id;
}

export function canEditTradeContract(_contract, user = globalThis.game?.user) {
  return Boolean(user?.isGM);
}

export function canToggleContractMilestones(contract, user = globalThis.game?.user) {
  if (!user || !contract) return false;
  if (user.isGM) return true;
  return !contract.gmHidden && Boolean(contract.allowPlayerMilestones)
    && contract.status !== "completed" && contract.status !== "failed";
}

export function canDeleteTradeContract(_contract, user = globalThis.game?.user) {
  return Boolean(user?.isGM);
}

// ── Подписки и чтение из мировых настроек ────────────────────────────────────
export function registerTradeRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterTradeRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyTradeRefresh() {
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (e) { console.warn("warhammer-dbc | trade refresh:", e); }
  }
}

export function registerTradeBroadcastListener(fn) {
  if (typeof fn === "function") _broadcastListeners.add(fn);
}

export function unregisterTradeBroadcastListener(fn) {
  _broadcastListeners.delete(fn);
}

function _enqueueTradeWrite(fn) {
  const next = _writeQueue.then(fn, fn);
  _writeQueue = next.catch(() => {});
  return next;
}

export function loadTradeDeals({ includeHidden = Boolean(globalThis.game?.user?.isGM) } = {}) {
  let raw = null;
  try { raw = globalThis.game?.settings?.get?.(NS, TRADE_DEALS_SETTING); } catch { raw = null; }
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = sanitizeTradeDeal(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    if (!includeHidden && clean.gmHidden) continue;
    out.push(clean);
    if (out.length >= MAX_TRADE_DEALS) break;
  }
  return out;
}

export function loadTradeContracts({ includeHidden = Boolean(globalThis.game?.user?.isGM) } = {}) {
  let raw = null;
  try { raw = globalThis.game?.settings?.get?.(NS, TRADE_CONTRACTS_SETTING); } catch { raw = null; }
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = sanitizeTradeContract(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    if (!includeHidden && clean.gmHidden) continue;
    out.push(clean);
    if (out.length >= MAX_TRADE_CONTRACTS) break;
  }
  return out;
}

export function loadTradeHistory() {
  let raw = null;
  try { raw = globalThis.game?.settings?.get?.(NS, TRADE_HISTORY_SETTING); } catch { raw = null; }
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeTradeHistoryEntry).filter(Boolean).slice(0, MAX_TRADE_HISTORY);
}

// ── Применение операций на стороне активного ГМа (детальный результат + bool) ─
export async function applyTradeOpWithDetail(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) {
    return { ok: false, error: "Запрос отклонён: требуется активный ГМ." };
  }
  const op = String(req.op || "");
  const isReqGM = Boolean(requester.isGM);
  const reqId = safeId(req.reqId);

  return _enqueueTradeWrite(async () => {
    if (reqId && _processedReqIds.has(reqId)) {
      return _processedReqIds.get(reqId);
    }

    const done = (ok, error = "") => {
      const res = { ok: Boolean(ok), error: String(error || "") };
      if (reqId) _rememberReqResult(reqId, res);
      return res;
    };

    if (op === "upsertDeal") {
      if (!isPlainObject(req.deal)) return done(false, "Некорректные данные сделки.");
      const list = loadTradeDeals({ includeHidden: true });
      const dealId = safeId(req.deal.id);
      const idx = dealId ? list.findIndex(d => d.id === dealId) : -1;
      const existing = idx >= 0 ? list[idx] : null;
      if (existing && !canEditTradeDeal(existing, requester)) return done(false, "Сделка заблокирована ГМом для редактирования.");
      if (!existing && list.length >= MAX_TRADE_DEALS) return done(false, "Достигнут лимит вкладок сделок.");
      const payload = { ...req.deal };
      if (!isReqGM) {
        payload.gmHidden = existing ? existing.gmHidden : false;
        payload.allowPlayerEdit = existing ? existing.allowPlayerEdit : true;
        payload.offerBonusOc = existing ? existing.offerBonusOc : 0;
        payload.wantBonusOc = existing ? existing.wantBonusOc : 0;
        payload.bonusNote = existing ? existing.bonusNote : "";
        payload.gmApproved = existing ? existing.gmApproved : false;
      }
      const clean = sanitizeTradeDeal(payload, { existing, fallbackOwnerId: requester.id });
      if (!clean) return done(false, "Не удалось сохранить сделку.");
      if (existing && dealTermsChanged(existing, clean)) {
        clean.playerReady = false;
        clean.gmApproved = false;
      }
      if (idx >= 0) list[idx] = clean;
      else list.push(clean);
      await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "patchDeal") {
      const did = safeId(req.dealId);
      if (!did || !isPlainObject(req.patch)) return done(false, "Некорректный патч сделки.");
      const list = loadTradeDeals({ includeHidden: true });
      const idx = list.findIndex(d => d.id === did);
      if (idx < 0) return done(false, "Сделка не найдена.");
      const existing = list[idx];
      if (!canEditTradeDeal(existing, requester)) return done(false, "Сделка заблокирована ГМом для редактирования.");
      const patch = { ...req.patch };
      if (!isReqGM) {
        delete patch.gmHidden;
        delete patch.allowPlayerEdit;
        delete patch.offerBonusOc;
        delete patch.wantBonusOc;
        delete patch.bonusNote;
        delete patch.gmApproved;
      }
      const next = applyTradeDealPatch(existing, patch);
      if (!next) return done(false, "Не удалось обновить сделку.");
      list[idx] = next;
      await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "setDealReadiness") {
      const did = safeId(req.dealId);
      const side = req.side === "gm" ? "gm" : (req.side === "player" ? "player" : "");
      if (!did || !side) return done(false, "Некорректные параметры готовности сделки.");
      const list = loadTradeDeals({ includeHidden: true });
      const idx = list.findIndex(d => d.id === did);
      if (idx < 0) return done(false, "Сделка не найдена.");
      const existing = list[idx];
      if (side === "gm" && !isReqGM) return done(false, "Одобрение сделки доступно только Ведущему.");
      if (side === "player" && !canEditTradeDeal(existing, requester)) {
        return done(false, "Нет прав на изменение готовности по этой сделке.");
      }
      const patch = side === "gm" ? { gmApproved: Boolean(req.ready) } : { playerReady: Boolean(req.ready) };
      const next = applyTradeDealPatch(existing, patch);
      if (!next) return done(false, "Не удалось обновить статус готовности.");
      list[idx] = next;
      await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "deleteDeal") {
      const did = safeId(req.dealId);
      if (!did) return done(false, "Не указан идентификатор сделки.");
      const list = loadTradeDeals({ includeHidden: true });
      const existing = list.find(d => d.id === did);
      if (!existing || !canDeleteTradeDeal(existing, requester)) return done(false, "Нет прав на удаление сделки.");
      const next = list.filter(d => d.id !== did);
      await g.settings.set(NS, TRADE_DEALS_SETTING, next);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "upsertContract") {
      if (!isReqGM || !isPlainObject(req.contract)) return done(false, "Редактировать контракты может только Ведущий.");
      const list = loadTradeContracts({ includeHidden: true });
      const cid = safeId(req.contract.id);
      const idx = cid ? list.findIndex(c => c.id === cid) : -1;
      const existing = idx >= 0 ? list[idx] : null;
      if (!existing && list.length >= MAX_TRADE_CONTRACTS) return done(false, "Достигнут лимит контрактов.");
      const clean = sanitizeTradeContract({ ...req.contract }, { existing, fallbackOwnerId: requester.id });
      if (!clean) return done(false, "Не удалось сохранить контракт.");
      if (idx >= 0) list[idx] = clean;
      else list.unshift(clean);
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "patchContract") {
      const cid = safeId(req.contractId);
      if (!cid || !isPlainObject(req.patch)) return done(false, "Некорректный патч контракта.");
      const list = loadTradeContracts({ includeHidden: true });
      const idx = list.findIndex(c => c.id === cid);
      if (idx < 0) return done(false, "Контракт не найден.");
      const existing = list[idx];
      let patch;
      if (isReqGM) {
        patch = { ...req.patch };
      } else {
        if (!canToggleContractMilestones(existing, requester)) return done(false, "Отмечать этапы контракта запрещено.");
        if (!Array.isArray(req.patch.milestones)) return done(false, "Некорректный список этапов.");
        const doneById = new Map();
        for (const m of req.patch.milestones) {
          if (isPlainObject(m) && safeId(m.id)) doneById.set(safeId(m.id), Boolean(m.done));
        }
        const nextMs = (existing.milestones || []).map(m => ({
          ...m,
          done: doneById.has(m.id) ? doneById.get(m.id) : m.done
        }));
        patch = { milestones: nextMs };
        if (nextMs.length > 0 && nextMs.every(m => m.done) && existing.status === "active") {
          patch.status = "ready";
        }
      }
      const next = applyTradeContractPatch(existing, patch);
      if (!next) return done(false, "Не удалось обновить контракт.");
      list[idx] = next;
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "deleteContract") {
      const cid = safeId(req.contractId);
      if (!cid) return done(false, "Не указан контракт.");
      const list = loadTradeContracts({ includeHidden: true });
      const existing = list.find(c => c.id === cid);
      if (!existing || !canDeleteTradeContract(existing, requester)) return done(false, "Удалять контракты может только Ведущий.");
      const next = list.filter(c => c.id !== cid);
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, next);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "appendHistory") {
      const entry = sanitizeTradeHistoryEntry(req.entry);
      if (!entry) return done(false, "Некорректная запись журнала.");
      const list = loadTradeHistory();
      list.unshift(entry);
      if (list.length > MAX_TRADE_HISTORY) list.length = MAX_TRADE_HISTORY;
      await g.settings.set(NS, TRADE_HISTORY_SETTING, list);
      notifyTradeRefresh();
      return done(true);
    }

    if (op === "broadcast") {
      if (!isReqGM) return done(false, "Транслировать окно Биржи может только Ведущий.");
      const payload = {
        tab: safeStr(String(req.tab || "deal"), 24, "deal"),
        dealId: safeId(req.dealId) || "",
        contractId: safeId(req.contractId) || "",
        from: safeStr(String(requester.name || "ГМ"), 60, "ГМ"),
        ts: Date.now()
      };
      await g.settings.set(NS, TRADE_BROADCAST_SETTING, payload);
      return done(true);
    }

    if (op === "transferWallet") {
      const r = await execTransferWalletAsGM({ g, req, requester, isReqGM, notifyTradeRefresh });
      return done(r.ok, r.error);
    }

    if (op === "commitDeal") {
      const r = await execCommitDealAsGM({
        g, NS, TRADE_DEALS_SETTING, TRADE_HISTORY_SETTING,
        req, requester, isReqGM, loadTradeDeals, loadTradeHistory, canEditTradeDeal, notifyTradeRefresh
      });
      return done(r.ok, r.error);
    }

    if (op === "fulfillContract") {
      const r = await execFulfillContractAsGM({
        g, NS, TRADE_CONTRACTS_SETTING, TRADE_HISTORY_SETTING,
        req, requester, isReqGM, loadTradeContracts, loadTradeHistory, notifyTradeRefresh
      });
      return done(r.ok, r.error);
    }

    return done(false, `Неизвестная операция Биржи: ${op}`);
  });
}

/** Обратно-совместимая булева обёртка над applyTradeOpWithDetail. */
export async function applyTradeOpAsGM(req, requester) {
  const res = await applyTradeOpWithDetail(req, requester);
  return Boolean(res.ok);
}

/** Идемпотентная установка сокет-канала `whTradeAck` на текущем `game.socket`. */
export function installTradeSocketListener(sock = globalThis.game?.socket) {
  if (!sock || typeof sock.on !== "function" || _boundSockets.has(sock)) return false;
  _boundSockets.add(sock);
  sock.on(SOCK, async (msg, senderId) => {
    if (!isPlainObject(msg)) return;
    const g = globalThis.game;

    if (isPlainObject(msg.whTradeRes)) {
      if (msg.targetUserId && msg.targetUserId !== g?.user?.id) return;
      if (senderId && g?.users?.get && !g.users.get(senderId)?.isGM) return;
      const rid = safeId(msg.whTradeRes.reqId);
      const pending = rid ? _pendingAcks.get(rid) : null;
      if (!pending) return;
      clearTimeout(pending.timer);
      _pendingAcks.delete(rid);
      pending.resolve({
        ok: Boolean(msg.whTradeRes.ok),
        error: String(msg.whTradeRes.error || "")
      });
      return;
    }

    if (isPlainObject(msg.whTradeReq)) {
      const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
      if (!isAuthGM) return;
      const rid = safeId(msg.whTradeReq.reqId);
      if (!rid) return;
      const requester = g.users?.get?.(senderId) || null;
      let res;
      if (!requester) {
        res = { ok: false, error: "Не удалось проверить отправителя запроса." };
      } else {
        try {
          const reqPayload = isPlainObject(msg.whTradeReq.payload)
            ? { ...msg.whTradeReq.payload, reqId: rid }
            : null;
          res = await applyTradeOpWithDetail(reqPayload, requester);
        } catch (err) {
          console.error("Warhammer DBC | Биржа whTradeReq:", err);
          res = { ok: false, error: err?.message || "Внутренняя ошибка при обработке сделки ГМом." };
        }
      }
      sock.emit?.(SOCK, {
        channel: TRADE_ACK_CHANNEL,
        targetUserId: senderId,
        whTradeRes: { reqId: rid, ok: Boolean(res.ok), error: String(res.error || "") }
      });
    }
  });
  return true;
}

async function _dispatchTradeOpDetailed(payload) {
  const g = globalThis.game;
  if (!g?.user) return { ok: false, error: "Пользователь не найден." };
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return applyTradeOpWithDetail(payload, g.user);
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn?.("Для синхронизации Биржи с остальными игроками нужен активный ГМ в сети.");
    return { ok: false, error: "Для синхронизации Биржи нужен активный ГМ в сети." };
  }

  const reqId = genId("treq");
  const stampedPayload = { ...payload, reqId, ts: Date.now() };

  if (typeof g.socket?.emit === "function") {
    installTradeSocketListener(g.socket);
    const ackRes = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        _pendingAcks.delete(reqId);
        resolve(null);
      }, TRADE_ACK_TIMEOUT_MS);
      timer?.unref?.();
      _pendingAcks.set(reqId, { resolve, timer });
      g.socket.emit(SOCK, {
        channel: TRADE_ACK_CHANNEL,
        whTradeReq: { reqId, payload: stampedPayload }
      });
    });
    if (ackRes) return ackRes;
    try {
      const sent = await sendGmRequest("whTradeOp", stampedPayload);
      if (sent) return { ok: true, error: "", fallback: true };
    } catch { /* fall through to timeout error */ }
    return { ok: false, error: "Истекло время ожидания ответа от ГМа (4.5 с)." };
  }

  try {
    const sent = await sendGmRequest("whTradeOp", stampedPayload);
    return sent
      ? { ok: true, error: "", fallback: true }
      : { ok: false, error: "Не удалось отправить запрос ГМу." };
  } catch {
    return { ok: false, error: "Не удалось отправить запрос ГМу." };
  }
}

async function _dispatchTradeOp(payload) {
  const res = await _dispatchTradeOpDetailed(payload);
  return Boolean(res.ok);
}

export async function upsertTradeDeal(deal) {
  const clean = sanitizeTradeDeal(deal, { fallbackOwnerId: globalThis.game?.user?.id || "" });
  if (!clean) return false;
  return _dispatchTradeOp({ op: "upsertDeal", deal: clean });
}

export async function patchTradeDeal(dealId, patch) {
  const did = safeId(dealId);
  if (!did || !isPlainObject(patch)) return false;
  return _dispatchTradeOp({ op: "patchDeal", dealId: did, patch });
}

export async function setTradeDealReadiness(dealId, side, ready) {
  const did = safeId(dealId);
  if (!did || (side !== "player" && side !== "gm")) return false;
  return _dispatchTradeOp({ op: "setDealReadiness", dealId: did, side, ready: Boolean(ready) });
}

export async function deleteTradeDeal(dealId) {
  const did = safeId(dealId);
  if (!did) return false;
  return _dispatchTradeOp({ op: "deleteDeal", dealId: did });
}

export async function upsertTradeContract(contract) {
  const clean = sanitizeTradeContract(contract, { fallbackOwnerId: globalThis.game?.user?.id || "" });
  if (!clean) return false;
  return _dispatchTradeOp({ op: "upsertContract", contract: clean });
}

export async function patchTradeContract(contractId, patch) {
  const cid = safeId(contractId);
  if (!cid || !isPlainObject(patch)) return false;
  return _dispatchTradeOp({ op: "patchContract", contractId: cid, patch });
}

export async function deleteTradeContract(contractId) {
  const cid = safeId(contractId);
  if (!cid) return false;
  return _dispatchTradeOp({ op: "deleteContract", contractId: cid });
}

export async function appendTradeHistory(entry) {
  const clean = sanitizeTradeHistoryEntry(entry);
  if (!clean) return false;
  return _dispatchTradeOp({ op: "appendHistory", entry: clean });
}

export async function broadcastTradeView({ tab = "deal", dealId = "", contractId = "" } = {}) {
  return _dispatchTradeOp({ op: "broadcast", tab, dealId, contractId });
}

export async function transferActorWallet({ fromActorId, toActorId, currencyKey, amount, note = "", postChat = false } = {}) {
  return _dispatchTradeOpDetailed({ op: "transferWallet", fromActorId, toActorId, currencyKey, amount, note, postChat: Boolean(postChat) });
}

export async function commitTradeDealViaGM({ dealId, takeChange = false } = {}) {
  const did = safeId(dealId);
  if (!did) return { ok: false, error: "Не указана сделка." };
  return _dispatchTradeOpDetailed({ op: "commitDeal", dealId: did, takeChange: Boolean(takeChange) });
}

export async function fulfillTradeContractViaGM(contractId) {
  const cid = safeId(contractId);
  if (!cid) return false;
  return _dispatchTradeOp({ op: "fulfillContract", contractId: cid });
}

/** Идемпотентная регистрация настроек мира, сокета ACK и GM-релея Биржи (вызывается на init). */
export function registerTradeSync() {
  installTradeSocketListener();
  if (_systemRegistered) return;
  _systemRegistered = true;
  const g = globalThis.game;
  if (g?.settings?.register) {
    if (!g.settings.settings?.has?.(`${NS}.${LOCK_PLAYER_WALLETS_SETTING}`)) {
      g.settings.register(NS, LOCK_PLAYER_WALLETS_SETTING, {
        name: "Кошельки: ручное изменение баланса только для ГМа",
        hint: "Запрещает игрокам вручную менять числа в окне «± Кошелёк / ± Казна». Переводы между союзниками, бытовые траты и меняла остаются доступны.",
        scope: "world",
        config: true,
        type: Boolean,
        default: false,
        onChange: () => notifyTradeRefresh()
      });
    }
    for (const key of [TRADE_DEALS_SETTING, TRADE_CONTRACTS_SETTING, TRADE_HISTORY_SETTING]) {
      if (!g.settings.settings?.has?.(`${NS}.${key}`)) {
        g.settings.register(NS, key, {
          scope: "world",
          config: false,
          type: Array,
          default: [],
          onChange: () => notifyTradeRefresh()
        });
      }
    }
    if (!g.settings.settings?.has?.(`${NS}.${TRADE_BROADCAST_SETTING}`)) {
      g.settings.register(NS, TRADE_BROADCAST_SETTING, {
        scope: "world",
        config: false,
        type: Object,
        default: null,
        onChange: (val) => {
          if (!val || g.user?.isGM) return;
          for (const fn of [..._broadcastListeners]) {
            try { fn(val); } catch (e) { console.warn("warhammer-dbc | trade broadcast:", e); }
          }
          import("../trade-exchange.mjs")
            .then(m => m.openTradeExchange({
              tab: val.tab || "deal",
              dealId: val.dealId || "",
              contractId: val.contractId || ""
            }))
            .catch(e => console.warn("warhammer-dbc | trade broadcast open:", e));
        }
      });
    }
  }
  installGmRelay();
  registerGmRequestHandler("whTradeOp", async (req, user) => {
    try { await applyTradeOpWithDetail(req, user); }
    catch (e) { console.error("Warhammer DBC | Биржа whTradeOp:", e); }
  });
}
