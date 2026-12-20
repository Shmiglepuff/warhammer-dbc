// module/apps/trade/store.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОБЩЕЕ ХРАНИЛИЩЕ БИРЖИ И ОБМЕНА (Warhammer DBC · Мультиплеерная синхронизация).
//  Хранит в мировых настройках и синхронизирует между ГМом и всеми игроками
//  через серверно-аутентифицированный GM-релей (`whTradeOp`):
//   • `tradeDeals`     — вкладки активных сделок (по аналогии с проектами Мастерской);
//   • `tradeContracts` — действующие контракты обмена («ты мне работу → я тебе предмет»);
//   • `tradeHistory`   — общий журнал проведённых сделок кампании;
//   • `tradeBroadcast` — мгновенный показ нужной сделки/контракта всем игрокам.
// ════════════════════════════════════════════════════════════════════════════

import {
  isPlainObject,
  hasOwnerPerm,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";

export const NS = "warhammer-dbc";
export const TRADE_DEALS_SETTING = "tradeDeals";
export const TRADE_CONTRACTS_SETTING = "tradeContracts";
export const TRADE_HISTORY_SETTING = "tradeHistory";
export const TRADE_BROADCAST_SETTING = "tradeBroadcast";
export const LOCK_PLAYER_WALLETS_SETTING = "lockPlayerWallets";

/** Включена ли защита ручного редактирования балансов кошельков (только ГМ). */
export function isPlayerWalletLocked() {
  try {
    return Boolean(globalThis.game?.settings?.get?.(NS, LOCK_PLAYER_WALLETS_SETTING));
  } catch {
    return false;
  }
}

export const MAX_TRADE_DEALS = 30;
export const MAX_TRADE_CONTRACTS = 60;
export const MAX_TRADE_HISTORY = 60;
export const MAX_LOTS_PER_SIDE = 40;
export const MAX_MILESTONES = 20;

const VALID_QUALITIES = new Set(["poor", "common", "good", "best", "artisan"]);
const VALID_SCALES = new Set(["single", "pair", "squad", "platoon", "company", "cargo"]);
const VALID_TACTICS = new Set(["commerce", "charm", "deceive", "intimidate"]);
const VALID_DEAL_STATUS = new Set(["draft", "haggling", "agreed", "closed"]);
const VALID_CONTRACT_STATUS = new Set(["active", "ready", "completed", "failed"]);
const VALID_CHOICE_KINDS = new Set(["weaponProp", "shipPicks", "rigVariant", "itemVariant"]);
const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const _refreshers = new Set();
const _broadcastListeners = new Set();
let _writeQueue = Promise.resolve();
let _systemRegistered = false;

function _clampInt(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function _safeStr(v, maxLen = 160, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

function _safeId(v) {
  const s = _safeStr(String(v ?? "").trim(), 36, "");
  return /^[a-zA-Z0-9_-]{1,36}$/.test(s) ? s : "";
}

function _genId(prefix = "tr") {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

function _sanitizeQualityChoice(raw) {
  if (!isPlainObject(raw)) return undefined;
  const kind = VALID_CHOICE_KINDS.has(raw.kind) ? raw.kind : "";
  const keys = Array.isArray(raw.keys)
    ? [...new Set(raw.keys.map(k => _safeStr(String(k || "").trim(), 48, "")).filter(Boolean))].slice(0, 6)
    : [];
  if (!kind || !keys.length) return undefined;
  return {
    kind,
    field: _safeStr(String(raw.field || ""), 32, ""),
    keys,
    label: _safeStr(String(raw.label || ""), 140, "")
  };
}

export function sanitizeTradeLot(raw) {
  if (!isPlainObject(raw)) return null;
  const name = _safeStr(String(raw.name || "").trim(), 160, "");
  if (!name) return null;
  const customRaw = raw.customUnitValue;
  const customUnitValue = (customRaw != null && customRaw !== "" && Number.isFinite(Number(customRaw)) && Number(customRaw) > 0)
    ? _clampInt(customRaw, 1, 5000000, 1)
    : undefined;

  const isCurrency = raw.kind === "currency";
  const lot = {
    id: _safeId(raw.id) || _genId("lot"),
    name,
    kind: raw.kind === "service" ? "service" : (raw.kind === "contract" ? "contract" : (isCurrency ? "currency" : undefined)),
    serviceKey: raw.serviceKey ? _safeStr(String(raw.serviceKey), 48, "") : undefined,
    contractId: raw.contractId ? _safeId(raw.contractId) || undefined : undefined,
    currencyKey: isCurrency ? _safeId(raw.currencyKey) || _safeStr(String(raw.currencyKey || ""), 48, "") : undefined,
    ocPerUnit: isCurrency && Number.isFinite(Number(raw.ocPerUnit)) && Number(raw.ocPerUnit) > 0
      ? Math.max(0.01, Math.min(10000, Math.round(Number(raw.ocPerUnit) * 1000) / 1000))
      : undefined,
    symbol: isCurrency && raw.symbol ? _safeStr(String(raw.symbol), 6, "") : undefined,
    currencyTier: isCurrency ? (raw.currencyTier === "bullion" ? "bullion" : "retail") : undefined,
    walletSource: isCurrency && ["actor", "ship", "payout"].includes(raw.walletSource) ? raw.walletSource : undefined,
    unitValue: raw.unitValue != null && Number.isFinite(Number(raw.unitValue))
      ? _clampInt(raw.unitValue, 1, 5000000, 50)
      : undefined,
    itemUuid: raw.itemUuid ? _safeStr(String(raw.itemUuid), 160, "") : undefined,
    itemType: raw.itemType ? _safeStr(String(raw.itemType), 32, "") : undefined,
    itemClass: raw.itemClass ? _safeStr(String(raw.itemClass), 32, "") : undefined,
    classMult: (raw.classMult != null && Number.isFinite(Number(raw.classMult)) && Number(raw.classMult) > 0)
      ? Math.max(0.05, Math.min(200, Math.round(Number(raw.classMult) * 100) / 100))
      : undefined,
    classLabel: raw.classLabel ? _safeStr(String(raw.classLabel), 64, "") : undefined,
    img: raw.img ? _safeStr(String(raw.img), 240, "") : undefined,
    shipItemId: raw.shipItemId ? _safeStr(String(raw.shipItemId), 48, "") : undefined,
    actorItemId: raw.actorItemId ? _safeStr(String(raw.actorItemId), 48, "") : undefined,
    presetIdx: (raw.presetIdx != null && Number.isInteger(Number(raw.presetIdx)) && Number(raw.presetIdx) >= 0)
      ? Number(raw.presetIdx)
      : undefined,
    description: raw.description ? _safeStr(String(raw.description), 400, "") : undefined,
    category: raw.category ? _safeStr(String(raw.category), 40, "") : undefined,
    cargoType: raw.cargoType ? _safeStr(String(raw.cargoType), 40, "") : undefined,
    isCargo: Boolean(raw.isCargo),
    isShipComponent: Boolean(raw.isShipComponent),
    shipKind: raw.shipKind ? _safeStr(String(raw.shipKind), 32, "") : undefined,
    shipSp: raw.shipSp != null ? _clampInt(raw.shipSp, 0, 500, 0) : undefined,
    shipSpace: raw.shipSpace != null ? _clampInt(raw.shipSpace, 0, 500, 0) : undefined,
    shipPower: raw.shipPower != null ? _clampInt(raw.shipPower, -500, 500, 0) : undefined,
    shipWeaponType: raw.shipWeaponType ? _safeStr(String(raw.shipWeaponType), 32, "") : undefined,
    lc: raw.isCargo ? _clampInt(raw.lc, 1, 999, 1) : undefined,
    scale: VALID_SCALES.has(raw.scale) ? raw.scale : (raw.isCargo ? "cargo" : "single"),
    qty: _clampInt(raw.qty, 1, isCurrency ? 5000000 : 999, 1),
    maxQty: (raw.maxQty != null && Number.isFinite(Number(raw.maxQty)) && Number(raw.maxQty) > 0)
      ? _clampInt(raw.maxQty, 1, isCurrency ? 5000000 : 999, 1)
      : undefined,
    rarity: _clampInt(raw.rarity, -5, 5, 0),
    rawRarity: raw.rawRarity != null ? _clampInt(raw.rawRarity, -5, 10, 0) : undefined,
    galacticNormalized: Boolean(raw.galacticNormalized),
    rarityManual: raw.rarityManual !== false,
    quality: VALID_QUALITIES.has(raw.quality) ? raw.quality : "common",
    qualityChoice: _sanitizeQualityChoice(raw.qualityChoice),
    xenos: Boolean(raw.xenos),
    astartes: Boolean(raw.astartes),
    archeotech: Boolean(raw.archeotech),
    heretical: Boolean(raw.heretical),
    contraband: Boolean(raw.contraband)
  };
  if (customUnitValue !== undefined) lot.customUnitValue = customUnitValue;
  for (const k of Object.keys(lot)) {
    if (lot[k] === undefined) delete lot[k];
  }
  return lot;
}

function _sanitizeLotList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const clean = sanitizeTradeLot(item);
    if (clean) out.push(clean);
    if (out.length >= MAX_LOTS_PER_SIDE) break;
  }
  return out;
}

function _sanitizeOutcome(raw) {
  if (!isPlainObject(raw)) return null;
  return {
    verdict: _safeStr(String(raw.verdict || ""), 32, "counterOffer"),
    verdictLabel: _safeStr(String(raw.verdictLabel || ""), 120, ""),
    note: _safeStr(String(raw.note || ""), 300, ""),
    playerRoll: _clampInt(raw.playerRoll, 1, 100, 50),
    playerTarget: _clampInt(raw.playerTarget, -200, 300, 50),
    brokerRoll: _clampInt(raw.brokerRoll, 1, 100, 50),
    brokerTarget: _clampInt(raw.brokerTarget, -200, 300, 50),
    repDelta: _clampInt(raw.repDelta, -5, 5, 0),
    shiftPct: _clampInt(raw.shiftPct, -100, 100, 0),
    remainingShortfall: _clampInt(raw.remainingShortfall, 0, 50000000, 0)
  };
}

/** Создаёт чистый шаблон новой вкладки сделки. */
export function createTradeDealTemplate({
  title = "",
  marketKey = "frontier_port",
  shipId = "",
  negotiatorId = "",
  recipientId = "",
  createdBy = ""
} = {}) {
  const now = Date.now();
  return {
    id: _genId("deal"),
    title: _safeStr(title, 120, ""),
    marketKey: _safeStr(marketKey, 64, "frontier_port"),
    shipId: _safeStr(shipId, 64, ""),
    negotiatorId: _safeStr(negotiatorId, 64, ""),
    recipientId: _safeStr(recipientId, 64, ""),
    relation: 0,
    tactic: "commerce",
    burnInf: 0,
    extraMod: 0,
    brokerMod: 0,
    offerBonusOc: 0,
    wantBonusOc: 0,
    bonusNote: "",
    offerLots: [],
    wantLots: [],
    lastOutcome: null,
    status: "draft",
    gmHidden: false,
    allowPlayerEdit: true,
    createdBy: _safeStr(createdBy, 64, ""),
    updatedAt: now
  };
}

export function sanitizeTradeDeal(raw, { existing = null, fallbackOwnerId = "" } = {}) {
  if (!isPlainObject(raw)) return null;
  const tpl = existing ? { ...createTradeDealTemplate(), ...existing } : createTradeDealTemplate();
  const id = _safeId(raw.id) || _safeId(existing?.id) || _genId("deal");
  return {
    id,
    title: "title" in raw ? _safeStr(String(raw.title ?? ""), 120, "") : _safeStr(tpl.title, 120, ""),
    marketKey: "marketKey" in raw ? _safeStr(String(raw.marketKey || ""), 64, "frontier_port") : _safeStr(tpl.marketKey, 64, "frontier_port"),
    shipId: "shipId" in raw ? _safeStr(String(raw.shipId ?? ""), 64, "") : _safeStr(tpl.shipId, 64, ""),
    negotiatorId: "negotiatorId" in raw ? _safeStr(String(raw.negotiatorId ?? ""), 64, "") : _safeStr(tpl.negotiatorId, 64, ""),
    recipientId: "recipientId" in raw ? _safeStr(String(raw.recipientId ?? ""), 64, "") : _safeStr(tpl.recipientId, 64, ""),
    relation: "relation" in raw ? _clampInt(raw.relation, -2, 2, 0) : _clampInt(tpl.relation, -2, 2, 0),
    tactic: VALID_TACTICS.has(raw.tactic) ? raw.tactic : (VALID_TACTICS.has(tpl.tactic) ? tpl.tactic : "commerce"),
    burnInf: "burnInf" in raw ? _clampInt(raw.burnInf, 0, 3, 0) : _clampInt(tpl.burnInf, 0, 3, 0),
    extraMod: "extraMod" in raw ? _clampInt(raw.extraMod, -100, 100, 0) : _clampInt(tpl.extraMod, -100, 100, 0),
    brokerMod: "brokerMod" in raw ? _clampInt(raw.brokerMod, -100, 100, 0) : _clampInt(tpl.brokerMod, -100, 100, 0),
    offerBonusOc: "offerBonusOc" in raw ? _clampInt(raw.offerBonusOc, -5000000, 5000000, 0) : _clampInt(tpl.offerBonusOc, -5000000, 5000000, 0),
    wantBonusOc: "wantBonusOc" in raw ? _clampInt(raw.wantBonusOc, -5000000, 5000000, 0) : _clampInt(tpl.wantBonusOc, -5000000, 5000000, 0),
    bonusNote: "bonusNote" in raw ? _safeStr(String(raw.bonusNote ?? ""), 140, "") : _safeStr(tpl.bonusNote, 140, ""),
    offerLots: "offerLots" in raw ? _sanitizeLotList(raw.offerLots) : _sanitizeLotList(tpl.offerLots),
    wantLots: "wantLots" in raw ? _sanitizeLotList(raw.wantLots) : _sanitizeLotList(tpl.wantLots),
    lastOutcome: "lastOutcome" in raw ? _sanitizeOutcome(raw.lastOutcome) : _sanitizeOutcome(tpl.lastOutcome),
    status: VALID_DEAL_STATUS.has(raw.status) ? raw.status : (VALID_DEAL_STATUS.has(tpl.status) ? tpl.status : "draft"),
    gmHidden: "gmHidden" in raw ? Boolean(raw.gmHidden) : Boolean(tpl.gmHidden),
    allowPlayerEdit: "allowPlayerEdit" in raw ? Boolean(raw.allowPlayerEdit) : (tpl.allowPlayerEdit !== false),
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || fallbackOwnerId, 64, ""),
    updatedAt: Date.now()
  };
}

export function applyTradeDealPatch(existing, patch) {
  if (!isPlainObject(existing) || !isPlainObject(patch)) return null;
  const merged = { ...existing };
  for (const [k, v] of Object.entries(patch)) {
    if (PROTO_KEYS.has(k) || k === "id" || k === "createdBy") continue;
    merged[k] = v;
  }
  return sanitizeTradeDeal(merged, { existing });
}

function _sanitizeMilestones(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!isPlainObject(m)) continue;
    const text = _safeStr(String(m.text || "").trim(), 200, "");
    if (!text) continue;
    out.push({
      id: _safeId(m.id) || _genId("ms"),
      text,
      done: Boolean(m.done)
    });
    if (out.length >= MAX_MILESTONES) break;
  }
  return out;
}

/** Создаёт чистый шаблон Контракта обмена («Ты мне работу → я тебе предмет»). */
export function createTradeContractTemplate({
  title = "",
  counterparty = "",
  marketKey = "",
  taskSummary = "",
  workValueOc = 0,
  recipientId = "",
  shipId = "",
  rewardItems = [],
  createdBy = ""
} = {}) {
  const now = Date.now();
  return {
    id: _genId("ctr"),
    title: _safeStr(title, 140, "") || "Новый контракт",
    counterparty: _safeStr(counterparty, 120, ""),
    marketKey: _safeStr(marketKey, 64, ""),
    status: "active",
    taskSummary: _safeStr(taskSummary, 1600, ""),
    deadline: "",
    workValueOc: _clampInt(workValueOc, 0, 5000000, 0),
    advanceOc: 0,
    advanceNote: "",
    recipientId: _safeStr(recipientId, 64, ""),
    shipId: _safeStr(shipId, 64, ""),
    milestones: [],
    rewardItems: _sanitizeLotList(rewardItems),
    allowPlayerMilestones: false,
    gmHidden: false,
    gmNote: "",
    createdBy: _safeStr(createdBy, 64, ""),
    createdAt: now,
    updatedAt: now,
    completedAt: 0
  };
}

export function sanitizeTradeContract(raw, { existing = null, fallbackOwnerId = "" } = {}) {
  if (!isPlainObject(raw)) return null;
  const tpl = existing ? { ...createTradeContractTemplate(), ...existing } : createTradeContractTemplate();
  const id = _safeId(raw.id) || _safeId(existing?.id) || _genId("ctr");
  const title = "title" in raw ? _safeStr(String(raw.title ?? "").trim(), 140, "") : _safeStr(tpl.title, 140, "");
  const status = VALID_CONTRACT_STATUS.has(raw.status) ? raw.status : (VALID_CONTRACT_STATUS.has(tpl.status) ? tpl.status : "active");
  return {
    id,
    title: title || "Контракт обмена",
    counterparty: "counterparty" in raw ? _safeStr(String(raw.counterparty ?? ""), 120, "") : _safeStr(tpl.counterparty, 120, ""),
    marketKey: "marketKey" in raw ? _safeStr(String(raw.marketKey ?? ""), 64, "") : _safeStr(tpl.marketKey, 64, ""),
    status,
    taskSummary: "taskSummary" in raw ? _safeStr(String(raw.taskSummary ?? ""), 1600, "") : _safeStr(tpl.taskSummary, 1600, ""),
    deadline: "deadline" in raw ? _safeStr(String(raw.deadline ?? ""), 120, "") : _safeStr(tpl.deadline, 120, ""),
    workValueOc: "workValueOc" in raw ? _clampInt(raw.workValueOc, 0, 5000000, 0) : _clampInt(tpl.workValueOc, 0, 5000000, 0),
    advanceOc: "advanceOc" in raw ? _clampInt(raw.advanceOc, 0, 5000000, 0) : _clampInt(tpl.advanceOc, 0, 5000000, 0),
    advanceNote: "advanceNote" in raw ? _safeStr(String(raw.advanceNote ?? ""), 180, "") : _safeStr(tpl.advanceNote, 180, ""),
    recipientId: "recipientId" in raw ? _safeStr(String(raw.recipientId ?? ""), 64, "") : _safeStr(tpl.recipientId, 64, ""),
    shipId: "shipId" in raw ? _safeStr(String(raw.shipId ?? ""), 64, "") : _safeStr(tpl.shipId, 64, ""),
    milestones: "milestones" in raw ? _sanitizeMilestones(raw.milestones) : _sanitizeMilestones(tpl.milestones),
    rewardItems: "rewardItems" in raw ? _sanitizeLotList(raw.rewardItems) : _sanitizeLotList(tpl.rewardItems),
    allowPlayerMilestones: "allowPlayerMilestones" in raw ? Boolean(raw.allowPlayerMilestones) : Boolean(tpl.allowPlayerMilestones),
    gmHidden: "gmHidden" in raw ? Boolean(raw.gmHidden) : Boolean(tpl.gmHidden),
    gmNote: "gmNote" in raw ? _safeStr(String(raw.gmNote ?? ""), 800, "") : _safeStr(tpl.gmNote, 800, ""),
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || fallbackOwnerId, 64, ""),
    createdAt: Number(existing?.createdAt || raw.createdAt) || Date.now(),
    updatedAt: Date.now(),
    completedAt: status === "completed"
      ? (Number(existing?.completedAt || raw.completedAt) || Date.now())
      : 0
  };
}

export function applyTradeContractPatch(existing, patch) {
  if (!isPlainObject(existing) || !isPlainObject(patch)) return null;
  const merged = { ...existing };
  for (const [k, v] of Object.entries(patch)) {
    if (PROTO_KEYS.has(k) || k === "id" || k === "createdBy" || k === "createdAt") continue;
    merged[k] = v;
  }
  return sanitizeTradeContract(merged, { existing });
}

export function sanitizeTradeHistoryEntry(raw) {
  if (!isPlainObject(raw)) return null;
  return {
    id: _safeId(raw.id) || _genId("hst"),
    time: _safeStr(String(raw.time || ""), 24, ""),
    date: _safeStr(String(raw.date || ""), 24, ""),
    kind: raw.kind === "contract" ? "contract" : "deal",
    market: _safeStr(String(raw.market || ""), 80, ""),
    summary: _safeStr(String(raw.summary || ""), 360, ""),
    offer: _clampInt(raw.offer, 0, 50000000, 0),
    want: _clampInt(raw.want, 0, 50000000, 0),
    actorName: _safeStr(String(raw.actorName || ""), 80, "")
  };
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

// ── Применение операций на стороне активного ГМа (GM Relay) ──────────────────
export async function applyTradeOpAsGM(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) return false;
  const op = String(req.op || "");
  const isReqGM = Boolean(requester.isGM);

  return _enqueueTradeWrite(async () => {
    if (op === "upsertDeal") {
      if (!isPlainObject(req.deal)) return false;
      const list = loadTradeDeals({ includeHidden: true });
      const reqId = _safeId(req.deal.id);
      const idx = reqId ? list.findIndex(d => d.id === reqId) : -1;
      const existing = idx >= 0 ? list[idx] : null;
      if (existing && !canEditTradeDeal(existing, requester)) return false;
      if (!existing && list.length >= MAX_TRADE_DEALS) return false;
      const payload = { ...req.deal };
      if (!isReqGM) {
        payload.gmHidden = existing ? existing.gmHidden : false;
        payload.allowPlayerEdit = existing ? existing.allowPlayerEdit : true;
        payload.offerBonusOc = existing ? existing.offerBonusOc : 0;
        payload.wantBonusOc = existing ? existing.wantBonusOc : 0;
        payload.bonusNote = existing ? existing.bonusNote : "";
      }
      const clean = sanitizeTradeDeal(payload, { existing, fallbackOwnerId: requester.id });
      if (!clean) return false;
      if (idx >= 0) list[idx] = clean;
      else list.push(clean);
      await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      notifyTradeRefresh();
      return true;
    }

    if (op === "patchDeal") {
      const did = _safeId(req.dealId);
      if (!did || !isPlainObject(req.patch)) return false;
      const list = loadTradeDeals({ includeHidden: true });
      const idx = list.findIndex(d => d.id === did);
      if (idx < 0) return false;
      const existing = list[idx];
      if (!canEditTradeDeal(existing, requester)) return false;
      const patch = { ...req.patch };
      if (!isReqGM) {
        delete patch.gmHidden;
        delete patch.allowPlayerEdit;
        delete patch.offerBonusOc;
        delete patch.wantBonusOc;
        delete patch.bonusNote;
      }
      const next = applyTradeDealPatch(existing, patch);
      if (!next) return false;
      list[idx] = next;
      await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      notifyTradeRefresh();
      return true;
    }

    if (op === "deleteDeal") {
      const did = _safeId(req.dealId);
      if (!did) return false;
      const list = loadTradeDeals({ includeHidden: true });
      const existing = list.find(d => d.id === did);
      if (!existing || !canDeleteTradeDeal(existing, requester)) return false;
      const next = list.filter(d => d.id !== did);
      await g.settings.set(NS, TRADE_DEALS_SETTING, next);
      notifyTradeRefresh();
      return true;
    }

    if (op === "upsertContract") {
      if (!isReqGM || !isPlainObject(req.contract)) return false;
      const list = loadTradeContracts({ includeHidden: true });
      const reqId = _safeId(req.contract.id);
      const idx = reqId ? list.findIndex(c => c.id === reqId) : -1;
      const existing = idx >= 0 ? list[idx] : null;
      if (!existing && list.length >= MAX_TRADE_CONTRACTS) return false;
      const clean = sanitizeTradeContract({ ...req.contract }, { existing, fallbackOwnerId: requester.id });
      if (!clean) return false;
      if (idx >= 0) list[idx] = clean;
      else list.unshift(clean);
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, list);
      notifyTradeRefresh();
      return true;
    }

    if (op === "patchContract") {
      const cid = _safeId(req.contractId);
      if (!cid || !isPlainObject(req.patch)) return false;
      const list = loadTradeContracts({ includeHidden: true });
      const idx = list.findIndex(c => c.id === cid);
      if (idx < 0) return false;
      const existing = list[idx];
      let patch;
      if (isReqGM) {
        patch = { ...req.patch };
      } else {
        // Игрок может отмечать ТОЛЬКО галочки существующих этапов, если ГМ открыл замок
        if (!canToggleContractMilestones(existing, requester)) return false;
        if (!Array.isArray(req.patch.milestones)) return false;
        const doneById = new Map();
        for (const m of req.patch.milestones) {
          if (isPlainObject(m) && _safeId(m.id)) doneById.set(_safeId(m.id), Boolean(m.done));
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
      if (!next) return false;
      list[idx] = next;
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, list);
      notifyTradeRefresh();
      return true;
    }

    if (op === "deleteContract") {
      const cid = _safeId(req.contractId);
      if (!cid) return false;
      const list = loadTradeContracts({ includeHidden: true });
      const existing = list.find(c => c.id === cid);
      if (!existing || !canDeleteTradeContract(existing, requester)) return false;
      const next = list.filter(c => c.id !== cid);
      await g.settings.set(NS, TRADE_CONTRACTS_SETTING, next);
      notifyTradeRefresh();
      return true;
    }

    if (op === "appendHistory") {
      const entry = sanitizeTradeHistoryEntry(req.entry);
      if (!entry) return false;
      const list = loadTradeHistory();
      list.unshift(entry);
      if (list.length > MAX_TRADE_HISTORY) list.length = MAX_TRADE_HISTORY;
      await g.settings.set(NS, TRADE_HISTORY_SETTING, list);
      notifyTradeRefresh();
      return true;
    }

    if (op === "broadcast" && isReqGM) {
      const payload = {
        tab: _safeStr(String(req.tab || "deal"), 24, "deal"),
        dealId: _safeId(req.dealId) || "",
        contractId: _safeId(req.contractId) || "",
        from: _safeStr(String(requester.name || "ГМ"), 60, "ГМ"),
        ts: Date.now()
      };
      await g.settings.set(NS, TRADE_BROADCAST_SETTING, payload);
      return true;
    }

    if (op === "transferWallet") {
      const fromId = _safeId(req.fromActorId);
      const toId = _safeId(req.toActorId);
      const curKey = _safeId(req.currencyKey);
      const amount = _clampInt(req.amount, 1, 5000000, 0);
      if (!fromId || !toId || fromId === toId || !curKey || amount <= 0) return false;
      const fromActor = g.actors?.get?.(fromId);
      const toActor = g.actors?.get?.(toId);
      if (!fromActor || !toActor) return false;
      if (!["character", "ship"].includes(fromActor.type) || !["character", "ship"].includes(toActor.type)) return false;
      if (!isReqGM && !hasOwnerPerm(fromActor, requester)) return false;
      const curFrom = Math.max(0, Math.floor(Number(fromActor.system?.wallet?.[curKey]) || 0));
      if (curFrom < amount) return false;
      const curTo = Math.max(0, Math.floor(Number(toActor.system?.wallet?.[curKey]) || 0));
      await fromActor.update({ [`system.wallet.${curKey}`]: curFrom - amount });
      await toActor.update({ [`system.wallet.${curKey}`]: curTo + amount });
      if (req.postChat) {
        try {
          const [
            { resolveCurrency, formatCurrencyChatHtml },
            { getActiveTradeCurrencies },
            { esc },
            { chatMode, applyChatMode }
          ] = await Promise.all([
            import("../../constants/trade-currencies.mjs"),
            import("../trade-currency-editor.mjs"),
            import("../../helpers/html.mjs"),
            import("../../helpers/utils.mjs")
          ]);
          const cur = resolveCurrency(curKey, getActiveTradeCurrencies());
          const note = _safeStr(String(req.note || "").trim(), 200, "");
          await globalThis.ChatMessage?.create?.(applyChatMode({
            speaker: globalThis.ChatMessage.getSpeaker({ actor: fromActor }),
            content: `<div class="wh-roll-result">
              <div class="roll-header">⇄ Передача валюты</div>
              <div class="roll-threshold"><b>${esc(fromActor.name)}</b> → <b>${esc(toActor.name)}</b>: ${formatCurrencyChatHtml(cur, amount)}</div>
              ${note ? `<div class="roll-threshold" style="font-size:.86em;">${esc(note)}</div>` : ""}
            </div>`
          }, chatMode()));
        } catch (err) {
          console.warn("warhammer-dbc | transferWallet chat:", err);
        }
      }
      notifyTradeRefresh();
      return true;
    }

    if (op === "commitDeal") {
      const did = _safeId(req.dealId);
      if (!did) return false;
      const list = loadTradeDeals({ includeHidden: true });
      const idx = list.findIndex(d => d.id === did);
      if (idx < 0) return false;
      const existing = list[idx];
      if (!canEditTradeDeal(existing, requester)) return false;
      if (!(existing.offerLots?.length) && !(existing.wantLots?.length) && !existing.offerBonusOc && !existing.wantBonusOc) {
        return false;
      }
      const ship = existing.shipId ? (g.actors?.get?.(existing.shipId) || null) : null;
      const pc = existing.negotiatorId ? (g.actors?.get?.(existing.negotiatorId) || null) : null;
      const recip = (existing.recipientId ? g.actors?.get?.(existing.recipientId) : null) || pc;
      const [
        { computeBarterDeal },
        { getActiveTradeMarkets },
        { getActiveTradeCurrencies },
        { preferredMarketCurrency, ocToCurrencyUnits },
        { assessDealCommitAccess, executeDealCommit }
      ] = await Promise.all([
        import("../../constants/trade-barter.mjs"),
        import("../trade-market-editor.mjs"),
        import("../trade-currency-editor.mjs"),
        import("../../constants/trade-currencies.mjs"),
        import("./deal-commit.mjs")
      ]);
      const activeMarkets = getActiveTradeMarkets();
      const activeCurrencies = getActiveTradeCurrencies();
      const computedDeal = computeBarterDeal({
        marketKey: existing.marketKey,
        markets: activeMarkets,
        currencies: activeCurrencies,
        offerLots: existing.offerLots || [],
        wantLots: existing.wantLots || [],
        relation: existing.relation ?? 0,
        offerBonusOc: existing.offerBonusOc || 0,
        wantBonusOc: existing.wantBonusOc || 0
      });
      if (!isReqGM && computedDeal.balance < 0) return false;
      const takeChange = Boolean(req.takeChange && computedDeal.surplus > 0);
      const changeCur = takeChange
        ? preferredMarketCurrency(computedDeal.market, activeCurrencies, { preferTier: computedDeal.surplus >= 60 ? "bullion" : "retail" })
        : null;
      const changeUnits = (takeChange && changeCur)
        ? ocToCurrencyUnits(changeCur, computedDeal.surplus, computedDeal.market, { roundMode: "floor", currencies: activeCurrencies })
        : 0;
      const changeTargetIsShip = Boolean(changeCur?.tier === "bullion" && ship && (!recip || computedDeal.surplus >= 100));
      if (!isReqGM) {
        const reqAccess = assessDealCommitAccess({
          dealRecord: existing, ship, pc, recip, user: requester, takeChange, changeTargetIsShip
        });
        const pcAllowed = !reqAccess.needsPc || Boolean(pc && hasOwnerPerm(pc, requester));
        const recipAllowed = !reqAccess.needsRecip || Boolean(recip && hasOwnerPerm(recip, requester));
        const shipAllowed = !reqAccess.needsShip || Boolean(ship && (hasOwnerPerm(ship, requester) || ship.system?.shipRelation === "player"));
        if (!reqAccess.hasAnyPartyPerm || !pcAllowed || !recipAllowed || !shipAllowed) return false;
      }
      const res = await executeDealCommit({
        dealRecord: existing,
        computedDeal,
        ship,
        pc,
        recip,
        activeCurrencies,
        takeChange,
        changeCur,
        changeUnits,
        changeTargetIsShip,
        requester: g.user
      });
      if (!res.ok) return false;
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const hist = loadTradeHistory();
      const entry = sanitizeTradeHistoryEntry({
        time: stamp, kind: "deal", market: computedDeal.market.short,
        offer: computedDeal.offerEffective, want: computedDeal.wantEffective,
        summary: res.summary, actorName: pc?.name || ""
      });
      if (entry) {
        hist.unshift(entry);
        if (hist.length > MAX_TRADE_HISTORY) hist.length = MAX_TRADE_HISTORY;
        await g.settings.set(NS, TRADE_HISTORY_SETTING, hist);
      }
      const cleared = applyTradeDealPatch(existing, {
        offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0, lastOutcome: null, status: "draft"
      });
      if (cleared) {
        list[idx] = cleared;
        await g.settings.set(NS, TRADE_DEALS_SETTING, list);
      }
      notifyTradeRefresh();
      return true;
    }

    if (op === "fulfillContract") {
      if (!isReqGM) return false;
      const cid = _safeId(req.contractId);
      if (!cid) return false;
      const list = loadTradeContracts({ includeHidden: true });
      const idx = list.findIndex(c => c.id === cid);
      if (idx < 0) return false;
      const existing = list[idx];
      if (existing.status === "completed") return false;
      const ship = existing.shipId ? (g.actors?.get?.(existing.shipId) || null) : null;
      const recip = existing.recipientId ? (g.actors?.get?.(existing.recipientId) || null) : null;
      const [{ executeContractFulfill }, { computeContractTotals, postContractToChat }] = await Promise.all([
        import("./deal-commit.mjs"),
        import("./contracts-ui.mjs")
      ]);
      const res = await executeContractFulfill({ contract: existing, ship, recip, requester });
      if (!res.ok) return false;
      const next = applyTradeContractPatch(existing, { status: "completed", milestones: res.doneMilestones, completedAt: Date.now() });
      if (next) {
        list[idx] = next;
        await g.settings.set(NS, TRADE_CONTRACTS_SETTING, list);
      }
      const t = computeContractTotals(existing);
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const hist = loadTradeHistory();
      const entry = sanitizeTradeHistoryEntry({
        time: stamp, kind: "contract", market: existing.counterparty || "Контракт",
        offer: t.workTotal, want: t.rewardTotal,
        summary: `Контракт «${existing.title}» ⇄ ${(existing.rewardItems || []).map(r => `${r.name}×${r.qty}`).join(", ") || "награда"}`,
        actorName: recip?.name || ""
      });
      if (entry) {
        hist.unshift(entry);
        if (hist.length > MAX_TRADE_HISTORY) hist.length = MAX_TRADE_HISTORY;
        await g.settings.set(NS, TRADE_HISTORY_SETTING, hist);
      }
      if (globalThis.ChatMessage?.create) {
        await postContractToChat(next || existing, { speakerActor: recip || ship, heading: "🏆 Контракт обмена исполнен" });
      }
      notifyTradeRefresh();
      return true;
    }

    return false;
  });
}

async function _dispatchTradeOp(payload) {
  const g = globalThis.game;
  if (!g?.user) return false;
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return applyTradeOpAsGM(payload, g.user);
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn("Для синхронизации Биржи с остальными игроками нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whTradeOp", { ...payload, ts: Date.now() }));
}

export async function upsertTradeDeal(deal) {
  const clean = sanitizeTradeDeal(deal, { fallbackOwnerId: globalThis.game?.user?.id || "" });
  if (!clean) return false;
  return _dispatchTradeOp({ op: "upsertDeal", deal: clean });
}

export async function patchTradeDeal(dealId, patch) {
  const did = _safeId(dealId);
  if (!did || !isPlainObject(patch)) return false;
  return _dispatchTradeOp({ op: "patchDeal", dealId: did, patch });
}

export async function deleteTradeDeal(dealId) {
  const did = _safeId(dealId);
  if (!did) return false;
  return _dispatchTradeOp({ op: "deleteDeal", dealId: did });
}

export async function upsertTradeContract(contract) {
  const clean = sanitizeTradeContract(contract, { fallbackOwnerId: globalThis.game?.user?.id || "" });
  if (!clean) return false;
  return _dispatchTradeOp({ op: "upsertContract", contract: clean });
}

export async function patchTradeContract(contractId, patch) {
  const cid = _safeId(contractId);
  if (!cid || !isPlainObject(patch)) return false;
  return _dispatchTradeOp({ op: "patchContract", contractId: cid, patch });
}

export async function deleteTradeContract(contractId) {
  const cid = _safeId(contractId);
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
  return _dispatchTradeOp({ op: "transferWallet", fromActorId, toActorId, currencyKey, amount, note, postChat: Boolean(postChat) });
}

export async function commitTradeDealViaGM({ dealId, takeChange = false } = {}) {
  const did = _safeId(dealId);
  if (!did) return false;
  return _dispatchTradeOp({ op: "commitDeal", dealId: did, takeChange: Boolean(takeChange) });
}

export async function fulfillTradeContractViaGM(contractId) {
  const cid = _safeId(contractId);
  if (!cid) return false;
  return _dispatchTradeOp({ op: "fulfillContract", contractId: cid });
}

/** Идемпотентная регистрация настроек мира и GM-релея Биржи (вызывается на init). */
export function registerTradeSync() {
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
          // Автоматически открываем окно Биржи на нужной сделке/контракте у всех игроков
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
    try { await applyTradeOpAsGM(req, user); }
    catch (e) { console.error("Warhammer DBC | Биржа whTradeOp:", e); }
  });
}
