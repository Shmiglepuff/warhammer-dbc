// module/apps/trade/store-sanitize.mjs
// Чистые шаблоны, санитайзеры и патчи для Биржи и Обмена (Warhammer DBC).

import { isPlainObject } from "../../helpers/socket-auth.mjs";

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

export const DEAL_TERMS_KEYS = Object.freeze([
  "offerLots",
  "wantLots",
  "marketKey",
  "relation",
  "offerBonusOc",
  "wantBonusOc"
]);

export function clampInt(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function safeStr(v, maxLen = 160, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

export function safeId(v) {
  const s = safeStr(String(v ?? "").trim(), 36, "");
  return /^[a-zA-Z0-9_-]{1,36}$/.test(s) ? s : "";
}

export function genId(prefix = "tr") {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

function _sanitizeQualityChoice(raw) {
  if (!isPlainObject(raw)) return undefined;
  const kind = VALID_CHOICE_KINDS.has(raw.kind) ? raw.kind : "";
  const keys = Array.isArray(raw.keys)
    ? [...new Set(raw.keys.map(k => safeStr(String(k || "").trim(), 48, "")).filter(Boolean))].slice(0, 6)
    : [];
  if (!kind || !keys.length) return undefined;
  return {
    kind,
    field: safeStr(String(raw.field || ""), 32, ""),
    keys,
    label: safeStr(String(raw.label || ""), 140, "")
  };
}

export function sanitizeTradeLot(raw) {
  if (!isPlainObject(raw)) return null;
  const name = safeStr(String(raw.name || "").trim(), 160, "");
  if (!name) return null;
  const customRaw = raw.customUnitValue;
  const customUnitValue = (customRaw != null && customRaw !== "" && Number.isFinite(Number(customRaw)) && Number(customRaw) > 0)
    ? clampInt(customRaw, 1, 5000000, 1)
    : undefined;

  const isCurrency = raw.kind === "currency";
  const lot = {
    id: safeId(raw.id) || genId("lot"),
    name,
    kind: raw.kind === "service" ? "service" : (raw.kind === "contract" ? "contract" : (isCurrency ? "currency" : undefined)),
    serviceKey: raw.serviceKey ? safeStr(String(raw.serviceKey), 48, "") : undefined,
    contractId: raw.contractId ? safeId(raw.contractId) || undefined : undefined,
    currencyKey: isCurrency ? safeId(raw.currencyKey) || safeStr(String(raw.currencyKey || ""), 48, "") : undefined,
    ocPerUnit: isCurrency && Number.isFinite(Number(raw.ocPerUnit)) && Number(raw.ocPerUnit) > 0
      ? Math.max(0.01, Math.min(10000, Math.round(Number(raw.ocPerUnit) * 1000) / 1000))
      : undefined,
    symbol: isCurrency && raw.symbol ? safeStr(String(raw.symbol), 6, "") : undefined,
    currencyTier: isCurrency ? (raw.currencyTier === "bullion" ? "bullion" : "retail") : undefined,
    walletSource: isCurrency && ["actor", "ship", "payout"].includes(raw.walletSource) ? raw.walletSource : undefined,
    unitValue: raw.unitValue != null && Number.isFinite(Number(raw.unitValue))
      ? clampInt(raw.unitValue, 1, 5000000, 50)
      : undefined,
    itemUuid: raw.itemUuid ? safeStr(String(raw.itemUuid), 160, "") : undefined,
    itemType: raw.itemType ? safeStr(String(raw.itemType), 32, "") : undefined,
    itemClass: raw.itemClass ? safeStr(String(raw.itemClass), 32, "") : undefined,
    classMult: (raw.classMult != null && Number.isFinite(Number(raw.classMult)) && Number(raw.classMult) > 0)
      ? Math.max(0.05, Math.min(200, Math.round(Number(raw.classMult) * 100) / 100))
      : undefined,
    classLabel: raw.classLabel ? safeStr(String(raw.classLabel), 64, "") : undefined,
    img: raw.img ? safeStr(String(raw.img), 240, "") : undefined,
    shipItemId: raw.shipItemId ? safeStr(String(raw.shipItemId), 48, "") : undefined,
    actorItemId: raw.actorItemId ? safeStr(String(raw.actorItemId), 48, "") : undefined,
    presetIdx: (raw.presetIdx != null && Number.isInteger(Number(raw.presetIdx)) && Number(raw.presetIdx) >= 0)
      ? Number(raw.presetIdx)
      : undefined,
    description: raw.description ? safeStr(String(raw.description), 400, "") : undefined,
    category: raw.category ? safeStr(String(raw.category), 40, "") : undefined,
    cargoType: raw.cargoType ? safeStr(String(raw.cargoType), 40, "") : undefined,
    isCargo: Boolean(raw.isCargo),
    isShipComponent: Boolean(raw.isShipComponent),
    shipKind: raw.shipKind ? safeStr(String(raw.shipKind), 32, "") : undefined,
    shipSp: raw.shipSp != null ? clampInt(raw.shipSp, 0, 500, 0) : undefined,
    shipSpace: raw.shipSpace != null ? clampInt(raw.shipSpace, 0, 500, 0) : undefined,
    shipPower: raw.shipPower != null ? clampInt(raw.shipPower, -500, 500, 0) : undefined,
    shipWeaponType: raw.shipWeaponType ? safeStr(String(raw.shipWeaponType), 32, "") : undefined,
    lc: raw.isCargo ? clampInt(raw.lc, 1, 999, 1) : undefined,
    scale: VALID_SCALES.has(raw.scale) ? raw.scale : (raw.isCargo ? "cargo" : "single"),
    qty: clampInt(raw.qty, 1, isCurrency ? 5000000 : 999, 1),
    maxQty: (raw.maxQty != null && Number.isFinite(Number(raw.maxQty)) && Number(raw.maxQty) > 0)
      ? clampInt(raw.maxQty, 1, isCurrency ? 5000000 : 999, 1)
      : undefined,
    rarity: clampInt(raw.rarity, -5, 5, 0),
    rawRarity: raw.rawRarity != null ? clampInt(raw.rawRarity, -5, 10, 0) : undefined,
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
    verdict: safeStr(String(raw.verdict || ""), 32, "counterOffer"),
    verdictLabel: safeStr(String(raw.verdictLabel || ""), 120, ""),
    note: safeStr(String(raw.note || ""), 300, ""),
    playerRoll: clampInt(raw.playerRoll, 1, 100, 50),
    playerTarget: clampInt(raw.playerTarget, -200, 300, 50),
    brokerRoll: clampInt(raw.brokerRoll, 1, 100, 50),
    brokerTarget: clampInt(raw.brokerTarget, -200, 300, 50),
    repDelta: clampInt(raw.repDelta, -5, 5, 0),
    shiftPct: clampInt(raw.shiftPct, -100, 100, 0),
    remainingShortfall: clampInt(raw.remainingShortfall, 0, 50000000, 0)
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
    id: genId("deal"),
    title: safeStr(title, 120, ""),
    marketKey: safeStr(marketKey, 64, "frontier_port"),
    shipId: safeStr(shipId, 64, ""),
    negotiatorId: safeStr(negotiatorId, 64, ""),
    recipientId: safeStr(recipientId, 64, ""),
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
    playerReady: false,
    gmApproved: false,
    gmHidden: false,
    allowPlayerEdit: true,
    createdBy: safeStr(createdBy, 64, ""),
    updatedAt: now
  };
}

export function sanitizeTradeDeal(raw, { existing = null, fallbackOwnerId = "" } = {}) {
  if (!isPlainObject(raw)) return null;
  const tpl = existing ? { ...createTradeDealTemplate(), ...existing } : createTradeDealTemplate();
  const id = safeId(raw.id) || safeId(existing?.id) || genId("deal");
  return {
    id,
    title: "title" in raw ? safeStr(String(raw.title ?? ""), 120, "") : safeStr(tpl.title, 120, ""),
    marketKey: "marketKey" in raw ? safeStr(String(raw.marketKey || ""), 64, "frontier_port") : safeStr(tpl.marketKey, 64, "frontier_port"),
    shipId: "shipId" in raw ? safeStr(String(raw.shipId ?? ""), 64, "") : safeStr(tpl.shipId, 64, ""),
    negotiatorId: "negotiatorId" in raw ? safeStr(String(raw.negotiatorId ?? ""), 64, "") : safeStr(tpl.negotiatorId, 64, ""),
    recipientId: "recipientId" in raw ? safeStr(String(raw.recipientId ?? ""), 64, "") : safeStr(tpl.recipientId, 64, ""),
    relation: "relation" in raw ? clampInt(raw.relation, -2, 2, 0) : clampInt(tpl.relation, -2, 2, 0),
    tactic: VALID_TACTICS.has(raw.tactic) ? raw.tactic : (VALID_TACTICS.has(tpl.tactic) ? tpl.tactic : "commerce"),
    burnInf: "burnInf" in raw ? clampInt(raw.burnInf, 0, 3, 0) : clampInt(tpl.burnInf, 0, 3, 0),
    extraMod: "extraMod" in raw ? clampInt(raw.extraMod, -100, 100, 0) : clampInt(tpl.extraMod, -100, 100, 0),
    brokerMod: "brokerMod" in raw ? clampInt(raw.brokerMod, -100, 100, 0) : clampInt(tpl.brokerMod, -100, 100, 0),
    offerBonusOc: "offerBonusOc" in raw ? clampInt(raw.offerBonusOc, -5000000, 5000000, 0) : clampInt(tpl.offerBonusOc, -5000000, 5000000, 0),
    wantBonusOc: "wantBonusOc" in raw ? clampInt(raw.wantBonusOc, -5000000, 5000000, 0) : clampInt(tpl.wantBonusOc, -5000000, 5000000, 0),
    bonusNote: "bonusNote" in raw ? safeStr(String(raw.bonusNote ?? ""), 140, "") : safeStr(tpl.bonusNote, 140, ""),
    offerLots: "offerLots" in raw ? _sanitizeLotList(raw.offerLots) : _sanitizeLotList(tpl.offerLots),
    wantLots: "wantLots" in raw ? _sanitizeLotList(raw.wantLots) : _sanitizeLotList(tpl.wantLots),
    lastOutcome: "lastOutcome" in raw ? _sanitizeOutcome(raw.lastOutcome) : _sanitizeOutcome(tpl.lastOutcome),
    status: VALID_DEAL_STATUS.has(raw.status) ? raw.status : (VALID_DEAL_STATUS.has(tpl.status) ? tpl.status : "draft"),
    playerReady: "playerReady" in raw ? Boolean(raw.playerReady) : Boolean(tpl.playerReady),
    gmApproved: "gmApproved" in raw ? Boolean(raw.gmApproved) : Boolean(tpl.gmApproved),
    gmHidden: "gmHidden" in raw ? Boolean(raw.gmHidden) : Boolean(tpl.gmHidden),
    allowPlayerEdit: "allowPlayerEdit" in raw ? Boolean(raw.allowPlayerEdit) : (tpl.allowPlayerEdit !== false),
    createdBy: safeStr(existing?.createdBy || raw.createdBy || fallbackOwnerId, 64, ""),
    updatedAt: Date.now()
  };
}

/** Возвращает true, если существенные условия сделки изменились (требует сброса готовности обеих сторон). */
export function dealTermsChanged(prev, next) {
  if (!prev || !next) return false;
  if (prev.marketKey !== next.marketKey) return true;
  if (Number(prev.relation || 0) !== Number(next.relation || 0)) return true;
  if (Number(prev.offerBonusOc || 0) !== Number(next.offerBonusOc || 0)) return true;
  if (Number(prev.wantBonusOc || 0) !== Number(next.wantBonusOc || 0)) return true;
  if (JSON.stringify(prev.offerLots || []) !== JSON.stringify(next.offerLots || [])) return true;
  if (JSON.stringify(prev.wantLots || []) !== JSON.stringify(next.wantLots || [])) return true;
  return false;
}

export function applyTradeDealPatch(existing, patch) {
  if (!isPlainObject(existing) || !isPlainObject(patch)) return null;
  const merged = { ...existing };
  for (const [k, v] of Object.entries(patch)) {
    if (PROTO_KEYS.has(k) || k === "id" || k === "createdBy") continue;
    merged[k] = v;
  }
  const clean = sanitizeTradeDeal(merged, { existing });
  if (!clean) return null;
  if (DEAL_TERMS_KEYS.some(k => k in patch) && dealTermsChanged(existing, clean)) {
    clean.playerReady = false;
    clean.gmApproved = false;
  }
  return clean;
}

function _sanitizeMilestones(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!isPlainObject(m)) continue;
    const text = safeStr(String(m.text || "").trim(), 200, "");
    if (!text) continue;
    out.push({
      id: safeId(m.id) || genId("ms"),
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
    id: genId("ctr"),
    title: safeStr(title, 140, "") || "Новый контракт",
    counterparty: safeStr(counterparty, 120, ""),
    marketKey: safeStr(marketKey, 64, ""),
    status: "active",
    taskSummary: safeStr(taskSummary, 1600, ""),
    deadline: "",
    workValueOc: clampInt(workValueOc, 0, 5000000, 0),
    advanceOc: 0,
    advanceNote: "",
    recipientId: safeStr(recipientId, 64, ""),
    shipId: safeStr(shipId, 64, ""),
    milestones: [],
    rewardItems: _sanitizeLotList(rewardItems),
    allowPlayerMilestones: false,
    gmHidden: false,
    gmNote: "",
    createdBy: safeStr(createdBy, 64, ""),
    createdAt: now,
    updatedAt: now,
    completedAt: 0
  };
}

export function sanitizeTradeContract(raw, { existing = null, fallbackOwnerId = "" } = {}) {
  if (!isPlainObject(raw)) return null;
  const tpl = existing ? { ...createTradeContractTemplate(), ...existing } : createTradeContractTemplate();
  const id = safeId(raw.id) || safeId(existing?.id) || genId("ctr");
  const title = "title" in raw ? safeStr(String(raw.title ?? "").trim(), 140, "") : safeStr(tpl.title, 140, "");
  const status = VALID_CONTRACT_STATUS.has(raw.status) ? raw.status : (VALID_CONTRACT_STATUS.has(tpl.status) ? tpl.status : "active");
  return {
    id,
    title: title || "Контракт обмена",
    counterparty: "counterparty" in raw ? safeStr(String(raw.counterparty ?? ""), 120, "") : safeStr(tpl.counterparty, 120, ""),
    marketKey: "marketKey" in raw ? safeStr(String(raw.marketKey ?? ""), 64, "") : safeStr(tpl.marketKey, 64, ""),
    status,
    taskSummary: "taskSummary" in raw ? safeStr(String(raw.taskSummary ?? ""), 1600, "") : safeStr(tpl.taskSummary, 1600, ""),
    deadline: "deadline" in raw ? safeStr(String(raw.deadline ?? ""), 120, "") : safeStr(tpl.deadline, 120, ""),
    workValueOc: "workValueOc" in raw ? clampInt(raw.workValueOc, 0, 5000000, 0) : clampInt(tpl.workValueOc, 0, 5000000, 0),
    advanceOc: "advanceOc" in raw ? clampInt(raw.advanceOc, 0, 5000000, 0) : clampInt(tpl.advanceOc, 0, 5000000, 0),
    advanceNote: "advanceNote" in raw ? safeStr(String(raw.advanceNote ?? ""), 180, "") : safeStr(tpl.advanceNote, 180, ""),
    recipientId: "recipientId" in raw ? safeStr(String(raw.recipientId ?? ""), 64, "") : safeStr(tpl.recipientId, 64, ""),
    shipId: "shipId" in raw ? safeStr(String(raw.shipId ?? ""), 64, "") : safeStr(tpl.shipId, 64, ""),
    milestones: "milestones" in raw ? _sanitizeMilestones(raw.milestones) : _sanitizeMilestones(tpl.milestones),
    rewardItems: "rewardItems" in raw ? _sanitizeLotList(raw.rewardItems) : _sanitizeLotList(tpl.rewardItems),
    allowPlayerMilestones: "allowPlayerMilestones" in raw ? Boolean(raw.allowPlayerMilestones) : Boolean(tpl.allowPlayerMilestones),
    gmHidden: "gmHidden" in raw ? Boolean(raw.gmHidden) : Boolean(tpl.gmHidden),
    gmNote: "gmNote" in raw ? safeStr(String(raw.gmNote ?? ""), 800, "") : safeStr(tpl.gmNote, 800, ""),
    createdBy: safeStr(existing?.createdBy || raw.createdBy || fallbackOwnerId, 64, ""),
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
    id: safeId(raw.id) || genId("hst"),
    time: safeStr(String(raw.time || ""), 24, ""),
    date: safeStr(String(raw.date || ""), 24, ""),
    kind: raw.kind === "contract" ? "contract" : "deal",
    market: safeStr(String(raw.market || ""), 80, ""),
    summary: safeStr(String(raw.summary || ""), 360, ""),
    offer: clampInt(raw.offer, 0, 50000000, 0),
    want: clampInt(raw.want, 0, 50000000, 0),
    actorName: safeStr(String(raw.actorName || ""), 80, "")
  };
}
