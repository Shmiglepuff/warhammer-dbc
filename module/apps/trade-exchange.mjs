// module/apps/trade-exchange.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БИРЖА И ОБМЕН 3.0 (Warhammer DBC · Общая многовкладочная Биржа, Контракты и Реквизиция).
//  ApplicationV2 в 7-темной оправе Реликвария, синхронизированная между ГМом
//  и всеми игроками через module/apps/trade/store.mjs (по образцу Мастерской).
//   • Несколько вкладок живых сделок (видят и редактируют все);
//   • Доска действующих Контрактов обмена («ты мне работу → я тебе предмет»);
//   • Кастомные ОЦ везде (в чашах, ручных формах, поправках ±ОЦ и контрактах);
//   • Универсальные рынки вшиты в систему; локальные площадки кампании живут
//     исключительно в мировых настройках (`customTradeMarkets`).
// ════════════════════════════════════════════════════════════════════════════

import { ensureStyle } from "../helpers/lazy-css.mjs";
import { TRADE_SUBTEMPLATES, ensureTemplates } from "../helpers/template-loader.mjs";
import { isAeldariBranch } from "../constants/aeldari-branches.mjs";
import {
  TRADE_RARITY_TABLE,
  TRADE_QUALITY,
  TRADE_SCALES,
  TRADE_SERVICES,
  TRADE_SERVICE_BY_KEY,
  TRADE_RELATIONS,
  TRADE_TACTICS,
  TRADE_COMPLICATIONS,
  DEMAND_CATEGORY_LABELS,
  resolveMarket,
  effectiveLotRarity,
  computeLotBaseValue,
  describeLotPricing,
  itemDocToTradeLot,
  marketDemandForLot,
  computeBarterDeal,
  resolveHaggleOutcome,
  computeRequisitionCheck,
  suggestAutoBalanceOffer
} from "../constants/trade-barter.mjs";
import {
  getActiveTradeMarkets,
  deleteWorldMarket,
  toggleHideBuiltinMarket,
  restoreAllHiddenMarkets,
  openMarketEditorDialog,
  hiddenBuiltinCount
} from "./trade-market-editor.mjs";
import {
  RETAIL_POCKET_PRESETS,
  readActorWallet,
  resolveCurrency,
  formatCurrencyAmount,
  formatCurrencyRatio,
  currencyRateForMarket,
  ocToCurrencyUnits,
  preferredMarketCurrency,
  suggestWalletTopUp
} from "../constants/trade-currencies.mjs";
import {
  getActiveTradeCurrencies,
  deleteWorldCurrency,
  toggleHideBuiltinCurrency,
  restoreAllHiddenCurrencies,
  openCurrencyEditorDialog,
  hiddenBuiltinCurrencyCount
} from "./trade-currency-editor.mjs";
import {
  adjustActorWallet,
  openWalletAdjustDialog,
  openPocketSpendDialog,
  openMoneyChangerDialog
} from "./trade/wallet-ui.mjs";
import {
  createTradeDealTemplate,
  createTradeContractTemplate,
  loadTradeDeals,
  loadTradeContracts,
  loadTradeHistory,
  upsertTradeDeal,
  patchTradeDeal,
  deleteTradeDeal,
  upsertTradeContract,
  patchTradeContract,
  deleteTradeContract,
  appendTradeHistory,
  broadcastTradeView,
  registerTradeRefresher,
  unregisterTradeRefresher,
  canEditTradeDeal,
  canDeleteTradeDeal,
  canEditTradeContract,
  canToggleContractMilestones
} from "./trade/store.mjs";
import {
  fmtOc,
  computeContractTotals,
  buildContractListVM,
  buildActiveContractVM,
  pickCargoPresetForContract,
  pickCurrencyRewardForContract,
  postContractToChat
} from "./trade/contracts-ui.mjs";
import { SHIP_CARGO_PRESETS } from "../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../constants/ship-cargo-icons.mjs";
import { CARGO_QUALITY } from "../constants/ship.mjs";
import {
  applyQualityChoiceSelection,
  buildQualityChoicePayload,
  renderQualityChoiceHtml,
  resolveQualityChoiceSpec,
  stampQualityOriginFlags,
  toggleQualityChoiceKey
} from "../constants/quality.mjs";
import { gearNameRu } from "../constants/gear-localization.mjs";
import { isHouseruleDocAllowed } from "../helpers/houserules.mjs";
import { resolveSheetItemIcon } from "../helpers/hud-icons.mjs";
import { packDocs } from "../helpers/pack-cache.mjs";
import { GEAR_PACKS, gearChips } from "../sheets/character/picker-gear.mjs";
import { evalTest } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

const ACTIVE_DEAL_KEY = "wh-trade-active-deal";
const ACTIVE_CONTRACT_KEY = "wh-trade-active-contract";

let _seq = 1;
const nextId = () => `lot-${Date.now().toString(36)}-${_seq++}`;

const TRADABLE_ACTOR_TYPES = new Set([
  "weapon", "weaponMod", "armor", "armorMod", "forcefield",
  "ammo", "gear", "drug", "tool", "implant", "cybernetic"
]);

const TX_CAT_META = Object.freeze([
  { key: "weapons",         short: "Оружие",   img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-rifle.webp" },
  { key: "armor",           short: "Броня",    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/arm-power.webp" },
  { key: "shields",         short: "Щиты",     img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/arm-shield.webp" },
  { key: "weapon-mods",     short: "Моды ор.", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-tech.webp" },
  { key: "armor-mods",      short: "Моды бр.", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod/mod-arm-plating.webp" },
  { key: "armour-systems",  short: "Системы",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod/mod-arm-autosenses.webp" },
  { key: "ammunition",      short: "Патроны",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/ammo/ammo-bolt.webp" },
  { key: "gear",            short: "Снаряж.",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-tool.webp" },
  { key: "tools",           short: "Инстр.",   img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-auspex.webp" },
  { key: "chemistry",       short: "Химия",    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/drug/drug-stimm.webp" },
  { key: "implants",        short: "Импланты", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/implant/imp-cortex.webp" },
  { key: "ship-components", short: "Корабль",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-navigator.webp" }
]);

const ALIGN_LABELS = {
  loyalist: "Лоялист (Империум)",
  renegade: "Ренегат / Отступник",
  chaos: "Слуга Хаоса",
  xenos: "Ксенос / Вольный"
};

const SHIP_CARGO_PRESET_NAMES = new Set(SHIP_CARGO_PRESETS.map(p => String(p.name || "").trim().toLowerCase()));

const OFFER_SORT_OPTIONS = Object.freeze([
  { key: "demand_desc", label: "★ Спрос" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "name_asc",    label: "А–Я" }
]);

const WANT_SORT_OPTIONS = Object.freeze([
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "name_asc",    label: "А–Я" }
]);

const SHIP_SUB_OPTIONS = Object.freeze([
  { key: "modules",  label: "Все узлы" },
  { key: "weapon",   label: "Орудия и ангары" },
  { key: "core",     label: "Двиг., Варп, Щиты" },
  { key: "systems",  label: "Мостики и отсеки" },
  { key: "ordnance", label: "Боеголовки / торпеды" },
  { key: "hull",     label: "Корпуса кораблей" }
]);

function readSession(key) {
  try { return globalThis.sessionStorage?.getItem?.(key) || ""; } catch { return ""; }
}
function writeSession(key, val) {
  try {
    if (val) globalThis.sessionStorage?.setItem?.(key, String(val));
    else globalThis.sessionStorage?.removeItem?.(key);
  } catch { /* ignore */ }
}

function classifyShipEntrySub(doc) {
  if (doc.type === "cargo") return "ordnance";
  const k = doc.system?.kind || "supplemental";
  if (k === "hull") return "hull";
  if (k === "weapon") return "weapon";
  if (["drive", "warp", "voidShield", "gellar"].includes(k)) return "core";
  return "systems";
}

function isTradeCargoDoc(doc) {
  if (doc?.type !== "cargo") return false;
  const nm = String(doc.name || "").trim().toLowerCase();
  if (SHIP_CARGO_PRESET_NAMES.has(nm)) return true;
  let cur = doc.folder;
  let guard = 0;
  while (cur && guard++ < 6) {
    if (/торгов.*груз/i.test(String(cur.name || ""))) return true;
    cur = cur.folder;
  }
  return false;
}

function sortTradeList(list, mode, priceKey) {
  const arr = [...list];
  arr.sort((a, b) => {
    switch (mode) {
      case "demand_desc":
        return ((b.demand?.mult ?? 1) - (a.demand?.mult ?? 1)) || ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "price_desc":
        return ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || ((b.rarityNum ?? 0) - (a.rarityNum ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "price_asc":
        return ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || ((a.rarityNum ?? 0) - (b.rarityNum ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "rarity_desc":
        return ((b.rarityNum ?? 0) - (a.rarityNum ?? 0)) || ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "rarity_asc":
        return ((a.rarityNum ?? 0) - (b.rarityNum ?? 0)) || ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "name_asc":
        return a.name.localeCompare(b.name, "ru");
      default:
        return ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
    }
  });
  return arr;
}

function actorSkillTotal(actor, skillKey) {
  if (!actor) return 30;
  const sk = actor.system?.skills?.[skillKey];
  if (sk && Number.isFinite(Number(sk.total))) return Number(sk.total);
  return Number(actor.system?.characteristics?.fel?.total) || 30;
}

function actorInfTotal(actor) {
  return Number(actor?.system?.characteristics?.inf?.total) || 20;
}

function actorAlignmentKey(actor) {
  const race = String(actor?.system?.race || "").trim();
  if (isAeldariBranch(race) || race === "sslyth") return "xenos";
  const raw = String(actor?.system?.alignment || "").toLowerCase();
  if (/лоял|loyal|imp/i.test(raw)) return "loyalist";
  if (/хаос|chaos|heret|khorne|nurgle|tzeentch|slaanesh|undiv/i.test(raw)) return "chaos";
  if (/ксен|xeno|eldar|aeldar|drukh/i.test(raw)) return "xenos";
  return "renegade";
}

function canViewPartyActor(actor) {
  const u = globalThis.game?.user;
  if (!actor || !u) return false;
  if (u.isGM || actor.isOwner || actor.hasPlayerOwner) return true;
  if (actor.type === "ship" && actor.system?.shipRelation === "player") return true;
  try {
    if (actor.testUserPermission?.(u, "OBSERVER") || actor.testUserPermission?.(u, "LIMITED")) return true;
  } catch { /* ignore */ }
  return false;
}

function listAvailableShips() {
  const list = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "ship" && canViewPartyActor(a));
  list.sort((a, b) => {
    const aRel = a.system?.shipRelation === "player" ? 0 : 1;
    const bRel = b.system?.shipRelation === "player" ? 0 : 1;
    if (aRel !== bRel) return aRel - bRel;
    const aCargo = a.items?.some?.(i => i.type === "cargo") ? 0 : 1;
    const bCargo = b.items?.some?.(i => i.type === "cargo") ? 0 : 1;
    if (aCargo !== bCargo) return aCargo - bCargo;
    return a.name.localeCompare(b.name, "ru");
  });
  return list;
}

function listNegotiatorGroups() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const userCharId = globalThis.game?.user?.character?.id || "";
  const allChars = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "character" && canViewPartyActor(a));

  const byPriority = (a, b) => {
    if (a.id === userCharId) return -1;
    if (b.id === userCharId) return 1;
    const aOwn = a.isOwner ? 0 : 1;
    const bOwn = b.isOwner ? 0 : 1;
    if (aOwn !== bOwn) return aOwn - bOwn;
    const infDiff = actorInfTotal(b) - actorInfTotal(a);
    if (infDiff !== 0) return infDiff;
    return a.name.localeCompare(b.name, "ru");
  };

  if (!isGM) {
    const party = [...allChars].sort(byPriority);
    return { groups: party.length ? [{ label: "Персонажи партии", items: party }] : [], flat: party };
  }

  const players = allChars.filter(a => a.hasPlayerOwner || a.id === userCharId).sort(byPriority);
  const playerIds = new Set(players.map(a => a.id));
  const others = allChars.filter(a => !playerIds.has(a.id)).sort(byPriority);

  const groups = [];
  if (players.length) groups.push({ label: "Персонажи игроков", items: players });
  if (others.length) groups.push({ label: "Прочие персонажи мира", items: others });
  return { groups, flat: [...players, ...others] };
}

function groupMarketsForSelect(markets, selectedKey) {
  const map = new Map();
  for (const m of markets) {
    const g = m.group || (m.isCustom ? "Площадки мира" : "Галактические рынки");
    if (!map.has(g)) map.set(g, []);
    map.get(g).push({ ...m, selected: m.key === selectedKey });
  }
  return [...map.entries()].map(([label, items]) => ({ label, items }));
}

function fmtRarity(r) {
  const n = Number(r) || 0;
  return n > 0 ? `+${n}` : (n < 0 ? `−${Math.abs(n)}` : "0");
}

function defaultWindowPos() {
  return {
    width: Math.min(1340, (globalThis.innerWidth || 1440) - 40),
    height: Math.min(840, (globalThis.innerHeight || 960) - 44)
  };
}

export class TradeExchangeApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-trade-exchange",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade"],
    position: defaultWindowPos(),
    window: {
      title: "Биржа и Обмен — Торговля, Контракты и Реквизиция",
      resizable: true,
      icon: "fa-solid fa-scale-balanced"
    }
  };

  static PARTS = {
    main: {
      template: "systems/warhammer-dbc/templates/apps/trade-exchange.hbs",
      scrollable: [".tx-body", ".tx-rail-list", ".tx-lot-list", ".tx-src-list", ".tx-cmain", ".tx-ct-rew-list"]
    }
  };

  constructor(options = {}) {
    const pos = defaultWindowPos();
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));

    this._catCache = new Map();
    this.deals = [];
    this.contracts = [];
    this.worldHistory = [];
    this.activeDealId = options.dealId || readSession(ACTIVE_DEAL_KEY);
    this.activeContractId = options.contractId || readSession(ACTIVE_CONTRACT_KEY);

    // Локальные настройки интерфейса (личные для каждого клиента, не мешают другим игрокам)
    const initWantContract = options.tab === "contracts" || Boolean(options.contractId);
    this.tradeState = {
      tab: options.tab === "contracts" ? "deal" : (options.tab || "deal"),
      activeKind: initWantContract ? "contract" : "deal",
      railFilter: "all",
      contractEditMode: false,
      isWide: false,
      railCollapsed: false,
      offerSrc: "hold",
      offerHighOnly: false,
      offerHoldSort: "demand_desc",
      offerInvSort: "price_desc",
      offerHoldQuery: "",
      offerInvQuery: "",
      wantSrc: "arsenal",
      wantCatKey: "weapons",
      wantShipSub: "modules",
      wantCatQuality: "common",
      wantCatSort: "price_asc",
      wantCargoSort: "price_asc",
      wantRespectCap: true,
      wantCatQuery: "",
      wantCargoQuery: "",
      wantName: "Плазмаган / спецснаряжение",
      wantRarity: 2,
      wantQuality: "good",
      wantScale: "single",
      wantCustomOc: "",
      wantQty: 1,
      offerCustomName: "Трофейный предмет / услуга",
      offerCustomRarity: 1,
      offerCustomQuality: "common",
      offerCustomOc: "",
      offerCustomQty: 1,
      optsFoldOpen: false,
      modsFoldOpen: false,
      histFoldOpen: false,
      reqRarity: 0,
      reqQuality: "common",
      reqScale: "single",
      reqForged: false,
      reqExtraMod: 0,
      contractFilter: "all",
      contractQuery: "",
      // Зеркало полей активной сделки для шаблонов
      marketKey: options.marketKey || "frontier_port",
      shipId: options.shipId || "",
      burnInf: 0,
      extraMod: 0,
      brokerMod: 0
    };

    this._syncRenderRaf = 0;
    this._scheduleSyncRender = () => {
      if (!this.rendered) return;
      if (typeof requestAnimationFrame !== "function") {
        this.render();
        return;
      }
      if (this._syncRenderRaf) return;
      this._syncRenderRaf = requestAnimationFrame(() => {
        this._syncRenderRaf = 0;
        if (this.rendered) this.render();
      });
    };
    this._onWorldSync = () => {
      this._loadFromWorld();
      this._scheduleSyncRender();
    };
    this._onMarketsChanged = () => { this._scheduleSyncRender(); };
    this._onCurrenciesChanged = () => { this._scheduleSyncRender(); };
    this._loadFromWorld({ initMarketKey: options.marketKey, initShipId: options.shipId, initNegId: options.negotiatorId });
    registerTradeRefresher(this._onWorldSync);
    this._marketsHookId = globalThis.Hooks?.on?.("warhammerDbc.tradeMarketsChanged", this._onMarketsChanged) ?? null;
    this._currenciesHookId = globalThis.Hooks?.on?.("warhammerDbc.tradeCurrenciesChanged", this._onCurrenciesChanged) ?? null;
  }

  _newDraftDeal({ marketKey = "", shipId = "", negotiatorId = "" } = {}) {
    const markets = getActiveTradeMarkets();
    const ships = listAvailableShips();
    const { flat: pcs } = listNegotiatorGroups();
    const d = createTradeDealTemplate({
      marketKey: marketKey || markets[0]?.key || "frontier_port",
      shipId: shipId || ships[0]?.id || "",
      negotiatorId: negotiatorId || pcs[0]?.id || "",
      createdBy: globalThis.game?.user?.id || ""
    });
    d._draft = true;
    return d;
  }

  _loadFromWorld({ initMarketKey = "", initShipId = "", initNegId = "" } = {}) {
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const worldDeals = loadTradeDeals({ includeHidden: isGM });
    if (worldDeals.length) {
      this.deals = worldDeals;
    } else if (!(this.deals.length === 1 && this.deals[0]._draft)) {
      this.deals = [this._newDraftDeal({ marketKey: initMarketKey, shipId: initShipId, negotiatorId: initNegId })];
    }
    if (!this.activeDealId || !this.deals.some(d => d.id === this.activeDealId)) {
      this.activeDealId = this.deals[0]?.id || "";
    }

    this.contracts = loadTradeContracts({ includeHidden: isGM });
    if (this.activeContractId && !this.contracts.some(c => c.id === this.activeContractId)) {
      this.activeContractId = this.contracts[0]?.id || "";
    } else if (!this.activeContractId && this.contracts.length) {
      this.activeContractId = this.contracts[0].id;
    }

    this.worldHistory = loadTradeHistory();
  }

  _activeDeal() {
    if (!this.deals.length) this._loadFromWorld();
    return this.deals.find(d => d.id === this.activeDealId) || this.deals[0];
  }

  _activeContract() {
    return this.contracts.find(c => c.id === this.activeContractId) || this.contracts[0] || null;
  }

  async _persistDeal(deal, patch = null) {
    if (!deal) return false;
    if (!canEditTradeDeal(deal, globalThis.game?.user)) {
      globalThis.ui?.notifications?.warn?.("Эта сделка заблокирована ГМом для редактирования игроками.");
      return false;
    }
    let ok;
    if (deal._draft || !patch) {
      const clean = { ...deal };
      delete clean._draft;
      ok = await upsertTradeDeal(clean);
      if (ok) delete deal._draft;
    } else {
      ok = await patchTradeDeal(deal.id, patch);
    }
    if (!ok) {
      this._loadFromWorld();
      if (this.rendered) this.render();
    }
    return ok;
  }

  async _persistContract(contract, patch = null) {
    if (!contract) return false;
    const u = globalThis.game?.user;
    const isMilestoneOnly = Boolean(patch && Object.keys(patch).every(k => k === "milestones" || k === "status"));
    const allowed = canEditTradeContract(contract, u) || (isMilestoneOnly && canToggleContractMilestones(contract, u));
    if (!allowed) {
      globalThis.ui?.notifications?.warn?.("Редактировать контракты может только Ведущий.");
      return false;
    }
    const ok = patch
      ? await patchTradeContract(contract.id, patch)
      : await upsertTradeContract(contract);
    if (!ok) {
      this._loadFromWorld();
      if (this.rendered) this.render();
    }
    return ok;
  }

  _onClose(options) {
    if (this._syncRenderRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._syncRenderRaf);
      this._syncRenderRaf = 0;
    }
    unregisterTradeRefresher(this._onWorldSync);
    if (this._marketsHookId != null) {
      try { globalThis.Hooks?.off?.("warhammerDbc.tradeMarketsChanged", this._marketsHookId); } catch { /* ignore */ }
      this._marketsHookId = null;
    }
    if (this._currenciesHookId != null) {
      try { globalThis.Hooks?.off?.("warhammerDbc.tradeCurrenciesChanged", this._currenciesHookId); } catch { /* ignore */ }
      this._currenciesHookId = null;
    }
    return super._onClose?.(options);
  }

  _shipActor(deal = this._activeDeal()) {
    return globalThis.game?.actors?.get?.(deal?.shipId) || listAvailableShips()[0] || null;
  }

  _negotiatorActor(deal = this._activeDeal()) {
    return globalThis.game?.actors?.get?.(deal?.negotiatorId) || listNegotiatorGroups().flat[0] || null;
  }

  _recipientActor(deal = this._activeDeal()) {
    if (deal?.recipientId) {
      const explicit = globalThis.game?.actors?.get?.(deal.recipientId);
      if (explicit) return explicit;
    }
    return this._negotiatorActor(deal);
  }

  async _loadArsenalCategory(catKey) {
    if (this._catCache.has(catKey)) return this._catCache.get(catKey);
    const meta = GEAR_PACKS.find(p => p.key === catKey) || GEAR_PACKS[0];
    const rawDocs = await packDocs(meta.id).catch(() => []);
    const entries = [];
    for (const doc of rawDocs) {
      if (!doc || !isHouseruleDocAllowed(doc)) continue;
      if (catKey === "ship-components" && isTradeCargoDoc(doc)) continue;
      const nameRu = gearNameRu(doc.name) || doc.name;
      const baseLot = itemDocToTradeLot(doc, { qty: 1 });
      const effR = effectiveLotRarity(baseLot);
      const chips = gearChips(doc).slice(0, 3).join(" · ");
      entries.push({
        uuid: doc.uuid,
        doc,
        name: nameRu,
        chips,
        rarity: effR,
        rarityText: fmtRarity(effR),
        shipSub: catKey === "ship-components" ? classifyShipEntrySub(doc) : "",
        img: resolveSheetItemIcon(doc),
        searchText: `${nameRu} ${doc.name || ""} ${chips} ${doc.folder?.name || ""}`.toLowerCase()
      });
    }
    entries.sort((a, b) => (a.rarity - b.rarity) || a.name.localeCompare(b.name, "ru"));
    this._catCache.set(catKey, entries);
    return entries;
  }

  _buildHoldLots(ship, market, activeMarkets, dealObj) {
    const offeredByItem = new Map();
    for (const o of (dealObj?.offerLots || [])) {
      if (o.shipItemId) offeredByItem.set(o.shipItemId, (offeredByItem.get(o.shipItemId) || 0) + (Number(o.qty) || 1));
    }
    const rows = (ship?.items?.filter?.(i => i.type === "cargo") || []).map(it => {
      const s = it.system || {};
      const totalQty = Math.max(1, Number(s.quantity) || 1);
      const inPan = offeredByItem.get(it.id) || 0;
      const avail = Math.max(0, totalQty - inPan);
      const unitLot = {
        name: it.name, description: s.description || "", cargoType: s.cargoType || "equipment",
        isCargo: true, lc: Math.max(1, Number(s.lc) || 1), qty: 1,
        rarity: Number(s.rarity ?? 0), rarityManual: s.rarityManual !== false, quality: s.quality || "common",
        xenos: Boolean(s.xenos), astartes: Boolean(s.astartes), archeotech: Boolean(s.archeotech),
        contraband: Boolean(s.contraband), heretical: Boolean(s.heretical)
      };
      const baseUnit = computeLotBaseValue(unitLot);
      const dem = marketDemandForLot(market, unitLot, "offer", activeMarkets);
      const effUnit = dem.blocked ? 0 : Math.round(baseUnit * dem.mult);
      return {
        id: it.id, name: it.name, img: resolveCargoIcon(it),
        lc: unitLot.lc, totalQty, avail, inPan,
        rarityNum: unitLot.rarity, rarityText: fmtRarity(unitLot.rarity),
        qualityShort: CARGO_QUALITY[unitLot.quality] || unitLot.quality,
        shipSupply: Boolean(s.shipSupply), demand: dem,
        showDemand: Boolean(dem?.status && dem.status !== "norm"),
        effUnit, effUnitFmt: fmtOc(effUnit),
        canAdd: avail > 0 && !dem.blocked, canAddAll: avail > 1 && !dem.blocked,
        searchText: `${it.name} ${unitLot.cargoType} ${dem.label || ""}`.toLowerCase()
      };
    });
    return sortTradeList(rows, this.tradeState.offerHoldSort || "demand_desc", "effUnit");
  }

  _buildInventoryLots(pc, market, activeMarkets, dealObj) {
    if (!pc) return [];
    const offeredByActorItem = new Map();
    for (const o of (dealObj?.offerLots || [])) {
      if (o.actorItemId) offeredByActorItem.set(o.actorItemId, (offeredByActorItem.get(o.actorItemId) || 0) + (Number(o.qty) || 1));
    }
    const rows = (pc.items?.filter?.(i => TRADABLE_ACTOR_TYPES.has(i.type)) || []).map(it => {
      const qtyRaw = Number(it.system?.quantity);
      const totalQty = (Number.isFinite(qtyRaw) && qtyRaw > 0) ? Math.floor(qtyRaw) : 1;
      const inPan = offeredByActorItem.get(it.id) || 0;
      const avail = Math.max(0, totalQty - inPan);
      const lot = itemDocToTradeLot(it, { actorItemId: it.id, qty: 1 });
      const effR = effectiveLotRarity(lot);
      const baseUnit = computeLotBaseValue(lot);
      const dem = marketDemandForLot(market, lot, "offer", activeMarkets);
      const effUnit = dem.blocked ? 0 : Math.round(baseUnit * dem.mult);
      const chips = gearChips(it).slice(0, 2).join(" · ");
      return {
        id: it.id, name: gearNameRu(it.name) || it.name, img: resolveSheetItemIcon(it),
        chips, totalQty, avail, rarityNum: effR, rarityText: fmtRarity(effR),
        qualityShort: TRADE_QUALITY[lot.quality]?.short || "Comm.Q",
        pricingNote: describeLotPricing(lot), demand: dem,
        showDemand: Boolean(dem?.status && dem.status !== "norm"),
        effUnit, effUnitFmt: fmtOc(effUnit),
        canAdd: avail > 0 && !dem.blocked, canAddAll: avail > 1 && !dem.blocked,
        searchText: `${it.name} ${chips} ${dem.label || ""}`.toLowerCase()
      };
    });
    return sortTradeList(rows, this.tradeState.offerInvSort || "price_desc", "effUnit");
  }

  async _prepareContext() {
    registerTradeRefresher(this._onWorldSync);
    await Promise.all([ensureStyle("trade"), ensureTemplates(TRADE_SUBTEMPLATES)]);

    const st = this.tradeState;
    const user = globalThis.game?.user;
    const isGM = Boolean(user?.isGM);
    const activeMarkets = getActiveTradeMarkets();
    const activeCurrencies = getActiveTradeCurrencies();
    const activeDeal = this._activeDeal();
    if (!activeMarkets.some(m => m.key === activeDeal.marketKey)) {
      activeDeal.marketKey = activeMarkets[0]?.key || "frontier_port";
    }

    const ships = listAvailableShips();
    const { groups: rawNegGroups, flat: pcs } = listNegotiatorGroups();
    const ship = this._shipActor(activeDeal);
    const pc = this._negotiatorActor(activeDeal);
    const recip = this._recipientActor(activeDeal);

    const effShipId = ship && ships.some(s => s.id === activeDeal.shipId) ? activeDeal.shipId : (ship?.id || "");
    const effNegId = pc && pcs.some(a => a.id === activeDeal.negotiatorId) ? activeDeal.negotiatorId : (pc?.id || "");
    const effRecipId = (activeDeal.recipientId && pcs.some(a => a.id === activeDeal.recipientId)) ? activeDeal.recipientId : "";

    // Синхронизируем зеркальные поля для шаблонов
    st.marketKey = activeDeal.marketKey;
    st.shipId = effShipId;
    st.burnInf = activeDeal.burnInf || 0;
    st.extraMod = activeDeal.extraMod || 0;
    st.brokerMod = activeDeal.brokerMod || 0;

    const negInf = pc ? actorInfTotal(pc) : 25;
    const negAlign = pc ? actorAlignmentKey(pc) : "renegade";
    const tacMeta = TRADE_TACTICS[activeDeal.tactic] || TRADE_TACTICS.commerce;
    const negSkill = pc ? actorSkillTotal(pc, tacMeta.skill) : 40;
    const canEditDeal = canEditTradeDeal(activeDeal, user);

    const deal = computeBarterDeal({
      marketKey: activeDeal.marketKey,
      markets: activeMarkets,
      currencies: activeCurrencies,
      relation: activeDeal.relation || 0,
      tactic: activeDeal.tactic || "commerce",
      negotiatorInf: negInf,
      actorAlignment: negAlign,
      offerLots: activeDeal.offerLots || [],
      wantLots: activeDeal.wantLots || [],
      offerBonusOc: activeDeal.offerBonusOc || 0,
      wantBonusOc: activeDeal.wantBonusOc || 0,
      burnInf: activeDeal.burnInf || 0,
      extraMod: activeDeal.extraMod || 0
    });

    const playerTarget = negSkill + deal.totalMod;
    const brokerTarget = deal.market.brokerSkill + (Number(activeDeal.brokerMod) || 0);
    const effectiveMaxRarity = Math.min(5, deal.market.maxRarity + Math.max(0, Number(activeDeal.relation) || 0));
    const spreadMult = 1 + (deal.effectiveSpreadPct / 100);
    const isContractView = st.activeKind === "contract" && this.contracts.length > 0;

    const allChoiceLots = [
      ...(deal.offerItems || []),
      ...(deal.wantItems || []),
      ...(isContractView ? (this._activeContract()?.rewardItems || []) : [])
    ];
    const choiceSpecByLotId = await this._resolveChoiceSpecsForLots(allChoiceLots, pc);

    const decorateChoiceFields = (item) => {
      const spec = choiceSpecByLotId.get(item.id) || null;
      const choiceLabel = spec?.summaryLabel || item.qualityChoice?.label || "";
      const choicePending = Boolean(spec && !spec.complete);
      const showChoiceBtn = Boolean(spec || choiceLabel);
      const choiceBtnLabel = choiceLabel || (spec ? `Выбрать (${spec.pickCount})` : "");
      const choiceTip = spec
        ? `${spec.title} — клик для выбора`
        : (choiceLabel ? `Выбранный вариант: ${choiceLabel}` : "");
      return { choiceLabel, choicePending, showChoiceBtn, choiceBtnLabel, choiceTip };
    };

    const decorateLot = (item) => {
      const canQual = item.kind !== "service" && item.kind !== "contract" && item.kind !== "currency";
      const curQ = item.quality || "common";
      return {
        ...item,
        canQual,
        ...decorateChoiceFields(item),
        effectiveValueFmt: fmtOc(item.effectiveValue),
        pricingNote: describeLotPricing(item),
        isCustomPrice: Number.isFinite(Number(item.customUnitValue)) && Number(item.customUnitValue) > 0,
        qualOpts: canQual
          ? Object.values(TRADE_QUALITY).map(q => ({ key: q.key, short: q.short, selected: q.key === curQ }))
          : []
      };
    };
    const dealView = {
      ...deal,
      offerEffectiveFmt: fmtOc(deal.offerEffective),
      wantEffectiveFmt: fmtOc(deal.wantEffective),
      shortfallFmt: fmtOc(deal.shortfall),
      surplusFmt: fmtOc(deal.surplus),
      offerItems: deal.offerItems.map(decorateLot),
      wantItems: deal.wantItems.map(decorateLot)
    };

    // Единая рейка сделок и действующих контрактов
    const dealsList = this.deals.map((d, idx) => {
      const m = resolveMarket(d.marketKey, activeMarkets);
      const calc = computeBarterDeal({
        marketKey: d.marketKey,
        markets: activeMarkets,
        currencies: activeCurrencies,
        relation: d.relation || 0,
        offerLots: d.offerLots || [],
        wantLots: d.wantLots || [],
        offerBonusOc: d.offerBonusOc || 0,
        wantBonusOc: d.wantBonusOc || 0
      });
      return {
        id: d.id,
        displayTitle: d.title?.trim() || `Сделка #${idx + 1} · ${m.short}`,
        marketShort: m.short,
        lotsCount: (d.offerLots?.length || 0) + (d.wantLots?.length || 0),
        offerFmt: fmtOc(calc.offerEffective),
        wantFmt: fmtOc(calc.wantEffective),
        covPct: calc.coveragePct,
        barPct: Math.max(0, Math.min(100, Math.round((calc.coveragePct / 140) * 100))),
        tone: calc.balanceTone,
        gmHidden: Boolean(d.gmHidden),
        active: !isContractView && d.id === activeDeal.id,
        canDelete: this.deals.length > 1 && canDeleteTradeDeal(d, user)
      };
    });

    // Контракты обмена (в единой рейке + быстрый зачёт в «Отдаём»)
    const ctMeta = buildContractListVM(this.contracts, isContractView ? this.activeContractId : "", "all", user);
    const activeContractVM = isContractView
      ? buildActiveContractVM(this._activeContract(), {
          markets: activeMarkets, ships, pcs, user, isGM,
          editMode: Boolean(st.contractEditMode && isGM)
        })
      : null;
    if (activeContractVM?.rewardItems?.length) {
      activeContractVM.rewardItems = activeContractVM.rewardItems.map(r => ({
        ...r,
        ...decorateChoiceFields(r)
      }));
    }
    const contractOffers = this.contracts
      .filter(c => (c.status === "active" || c.status === "ready"))
      .map(c => {
        const t = computeContractTotals(c);
        return { id: c.id, title: c.title, counterparty: c.counterparty || "Контракт", workTotal: t.workTotal, workTotalFmt: fmtOc(t.workTotal) };
      })
      .filter(c => c.workTotal > 0);

    const allHoldLots = this._buildHoldLots(ship, deal.market, activeMarkets, activeDeal);
    const holdLots = st.offerHighOnly ? allHoldLots.filter(h => h.demand.mult >= 1.15 && h.canAdd) : allHoldLots;
    const invLots = this._buildInventoryLots(pc, deal.market, activeMarkets, activeDeal);

    // Кошелёк переговорщика и Корабельная Казна (с учётом уже положенного в чашу «Отдаём»)
    const rawNegWallet = readActorWallet(pc, activeCurrencies);
    const rawShipWallet = readActorWallet(ship, activeCurrencies);
    const inPanActorCur = new Map();
    const inPanShipCur = new Map();
    for (const o of (activeDeal.offerLots || [])) {
      if (o.kind !== "currency" || !o.currencyKey) continue;
      const map = o.walletSource === "ship" ? inPanShipCur : inPanActorCur;
      map.set(o.currencyKey, (map.get(o.currencyKey) || 0) + (Number(o.qty) || 0));
    }
    const availActorWallet = {};
    const availShipWallet = {};
    let negWalletOc = 0;
    let shipWalletOc = 0;
    const negWalletRows = [];
    const shipWalletRows = [];
    for (const c of activeCurrencies) {
      const rate = currencyRateForMarket(c, deal.market, activeCurrencies);
      const ratio = formatCurrencyRatio(c);
      const aTotal = rawNegWallet[c.key] || 0;
      const aAvail = Math.max(0, aTotal - (inPanActorCur.get(c.key) || 0));
      availActorWallet[c.key] = aAvail;
      negWalletOc += Math.round(aTotal * (Number(c.ocPerUnit) || 0.1));
      if (aTotal > 0) {
        const defTake = deal.shortfall > 0 && !rate.blocked
          ? Math.min(aAvail, ocToCurrencyUnits(c, deal.shortfall, deal.market, { roundMode: "ceil", currencies: activeCurrencies }))
          : Math.min(aAvail, c.tier === "bullion" ? 5 : 100);
        negWalletRows.push({
          ...c, ratio, rate, avail: aAvail, availFmt: formatCurrencyAmount(c, aAvail),
          defaultTake: Math.max(1, defTake || 1), canAdd: aAvail > 0 && !rate.blocked
        });
      }
      const sTotal = rawShipWallet[c.key] || 0;
      const sAvail = Math.max(0, sTotal - (inPanShipCur.get(c.key) || 0));
      availShipWallet[c.key] = sAvail;
      shipWalletOc += Math.round(sTotal * (Number(c.ocPerUnit) || 0.1));
      if (sTotal > 0) {
        const defTake = deal.shortfall > 0 && !rate.blocked
          ? Math.min(sAvail, ocToCurrencyUnits(c, deal.shortfall, deal.market, { roundMode: "ceil", currencies: activeCurrencies }))
          : Math.min(sAvail, c.tier === "bullion" ? 10 : 200);
        shipWalletRows.push({
          ...c, ratio, rate, avail: sAvail, availFmt: formatCurrencyAmount(c, sAvail),
          defaultTake: Math.max(1, defTake || 1), canAdd: sAvail > 0 && !rate.blocked
        });
      }
    }
    const canEditNegWallet = Boolean(pc && (pc.isOwner || isGM));
    const canEditShipWallet = Boolean(ship && (ship.isOwner || isGM));
    const canEditRecip = Boolean(recip && (recip.isOwner || isGM));

    // Выбор лучшей принимаемой валюты для быстрых покупок мелочёвки
    const heldAcceptedNeg = activeCurrencies.filter(c => (rawNegWallet[c.key] || 0) > 0 && !currencyRateForMarket(c, deal.market, activeCurrencies).blocked);
    const heldAcceptedShip = activeCurrencies.filter(c => (rawShipWallet[c.key] || 0) > 0 && !currencyRateForMarket(c, deal.market, activeCurrencies).blocked);
    const quickRetailCur = (canEditNegWallet && heldAcceptedNeg.length ? preferredMarketCurrency(deal.market, heldAcceptedNeg, { preferTier: "retail" }) : null)
      || (canEditShipWallet && heldAcceptedShip.length ? preferredMarketCurrency(deal.market, heldAcceptedShip, { preferTier: "retail" }) : null)
      || preferredMarketCurrency(deal.market, activeCurrencies, { preferTier: "retail" });

    const quickPayerFor = (ocCost) => {
      if (!quickRetailCur) return null;
      const cost = ocToCurrencyUnits(quickRetailCur, ocCost, deal.market, { roundMode: "ceil", currencies: activeCurrencies });
      if (cost <= 0) return null;
      if (canEditNegWallet && (rawNegWallet[quickRetailCur.key] || 0) >= cost) {
        return { holder: pc, source: "actor", cost, label: pc.name };
      }
      if (canEditShipWallet && (rawShipWallet[quickRetailCur.key] || 0) >= cost) {
        return { holder: ship, source: "ship", cost, label: `Казна: ${ship.name}` };
      }
      return { holder: null, source: "", cost, label: "" };
    };

    const wantCurrencyRows = activeCurrencies.map(c => {
      const rate = currencyRateForMarket(c, deal.market, activeCurrencies);
      return {
        ...c, ratio: formatCurrencyRatio(c), rate,
        defaultQty: c.tier === "bullion" ? 10 : 100,
        canAdd: !rate.blocked
      };
    });

    const retailQuickRows = RETAIL_POCKET_PRESETS.map(p => {
      const pay = quickPayerFor(p.oc);
      const cost = pay?.cost || 0;
      const canPay = Boolean(pay?.holder);
      return {
        ...p,
        cost,
        costFmt: quickRetailCur && cost ? formatCurrencyAmount(quickRetailCur, cost) : "—",
        canPay,
        sourceNote: pay?.holder ? `списание: ${pay.label}` : "недостаточно принимаемой валюты",
        buyTip: canPay
          ? `Купить сразу без торга за ${formatCurrencyAmount(quickRetailCur, cost)} (${pay.label})`
          : (quickRetailCur ? `Нужно ${formatCurrencyAmount(quickRetailCur, cost)} в кошельке или казне` : "Площадка не принимает валюту")
      };
    });

    const cashTopUpCheck = deal.shortfall > 0
      ? suggestWalletTopUp({ actorWallet: availActorWallet, shipWallet: availShipWallet, shortfallOc: deal.shortfall, market: deal.market, currencies: activeCurrencies })
      : { picks: [] };

    const currenciesView = activeCurrencies.map(c => {
      const rate = currencyRateForMarket(c, deal.market, activeCurrencies);
      return {
        ...c,
        ratio: formatCurrencyRatio(c),
        tierLabel: c.tier === "bullion" ? "Слиток / казна" : "Розница",
        rateHere: rate.blocked ? "не берут" : `×${rate.mult.toFixed(2)}`,
        canEdit: isGM,
        delTitle: c.overridesBuiltin ? "Сбросить правки к базовым параметрам" : "Удалить локальную валюту из мира"
      };
    });

    const isShipCat = st.wantCatKey === "ship-components";
    const shipSub = st.wantShipSub || "modules";
    let arsenalItems = [];
    let arsenalHiddenCap = 0;
    if (st.tab === "deal" && st.wantSrc === "arsenal") {
      const rawEntries = await this._loadArsenalCategory(st.wantCatKey);
      for (const e of rawEntries) {
        if (isShipCat) {
          if (shipSub === "modules" && e.shipSub === "hull") continue;
          if (shipSub !== "modules" && e.shipSub !== shipSub) continue;
        }
        const overCap = e.rarity > effectiveMaxRarity;
        if (st.wantRespectCap && overCap) {
          arsenalHiddenCap++;
          continue;
        }
        const unitLot = itemDocToTradeLot(e.doc, { qualityOverride: st.wantCatQuality || "common", qty: 1 });
        const base = computeLotBaseValue(unitLot);
        const dem = marketDemandForLot(deal.market, unitLot, "want", activeMarkets);
        const buyUnit = dem.blocked ? 0 : Math.max(1, Math.round(base * dem.mult * spreadMult));
        const qPay = (!dem.blocked && e.rarity <= 0 && buyUnit > 0 && buyUnit <= 40 && canEditRecip) ? quickPayerFor(buyUnit) : null;
        const canQuickBuy = Boolean(qPay?.holder);
        arsenalItems.push({
          uuid: e.uuid, name: e.name, img: e.img, chips: e.chips,
          rarityNum: e.rarity, rarityText: e.rarityText, pricingNote: describeLotPricing(unitLot),
          overCap, demand: dem, showDemand: Boolean(dem?.status && dem.status !== "norm"),
          buyUnit, buyUnitFmt: fmtOc(buyUnit), canAdd: !dem.blocked,
          canQuickBuy,
          quickBuyShort: canQuickBuy ? formatCurrencyAmount(quickRetailCur, qPay.cost) : "",
          quickBuyTip: canQuickBuy ? `Купить сразу за ${formatCurrencyAmount(quickRetailCur, qPay.cost)} (${qPay.label}) → ${recip?.name || negName}` : "",
          searchText: e.searchText
        });
      }
      arsenalItems = sortTradeList(arsenalItems, st.wantCatSort || "price_asc", "buyUnit");
    }

    const cargoBuyLots = (st.tab === "deal" && st.wantSrc === "cargo")
      ? sortTradeList(SHIP_CARGO_PRESETS.map((p, idx) => {
          const ps = p.system || {};
          const lot = {
            name: p.name, description: ps.description || "", cargoType: ps.cargoType || "equipment",
            isCargo: true, lc: ps.lc || 1, qty: 1, rarity: ps.rarity ?? 0, rarityManual: true,
            quality: ps.quality || "common", xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes),
            archeotech: Boolean(ps.archeotech), contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
          };
          const base = computeLotBaseValue(lot);
          const dem = marketDemandForLot(deal.market, lot, "want", activeMarkets);
          const buyUnit = dem.blocked ? 0 : Math.max(1, Math.round(base * dem.mult * spreadMult));
          return {
            idx, name: p.name, img: resolveCargoIcon({ name: p.name, img: p.img, system: ps }),
            lc: lot.lc, rarityNum: lot.rarity, rarityText: fmtRarity(lot.rarity),
            demand: dem, showDemand: Boolean(dem?.status && dem.status !== "norm"),
            buyUnit, buyUnitFmt: fmtOc(buyUnit), canAdd: !dem.blocked,
            searchText: `${p.name} ${ps.description || ""} ${ps.cargoType || ""}`.toLowerCase()
          };
        }), st.wantCargoSort || "price_asc", "buyUnit")
      : [];

    const marketGroups = groupMarketsForSelect(activeMarkets, activeDeal.marketKey);
    const negotiatorGroups = rawNegGroups.map(g => ({
      label: g.label,
      items: g.items.map(a => ({ id: a.id, name: a.name, selected: a.id === effNegId, inf: actorInfTotal(a) }))
    }));
    const recipientGroups = rawNegGroups.map(g => ({
      label: g.label,
      items: g.items.map(a => ({ id: a.id, name: a.name, selected: a.id === effRecipId }))
    }));

    const reqCalc = computeRequisitionCheck({
      inf: negInf, rarity: st.reqRarity, quality: st.reqQuality, scale: st.reqScale,
      marketKey: activeDeal.marketKey, markets: activeMarkets, alignment: negAlign,
      forgedDocs: st.reqForged, extraMod: st.reqExtraMod
    });

    const marketsView = activeMarkets.map(m => {
      const highs = Object.entries(m.demand || {})
        .filter(([, v]) => v >= 1.25).sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([k, v]) => `${DEMAND_CATEGORY_LABELS[k] || k} ×${v.toFixed(2)}`);
      const lows = Object.entries(m.demand || {})
        .filter(([, v]) => v <= 0.65).sort((a, b) => a[1] - b[1]).slice(0, 3)
        .map(([k, v]) => (v === 0 ? `${DEMAND_CATEGORY_LABELS[k] || k} (запрет)` : `${DEMAND_CATEGORY_LABELS[k] || k} ×${v.toFixed(2)}`));
      return {
        ...m,
        spreadPct: Math.round(m.spread * 100),
        policyLabel: m.reqPolicy === "forbidden" ? "Только Бартер" : m.reqPolicy === "chaos_only" ? "Бартер / Дань Хаоса" : "Реквизиция (своим) / Бартер",
        policyTone: m.reqPolicy === "forbidden" ? "barter" : m.reqPolicy === "chaos_only" ? "chaos" : "imperial",
        highsText: highs.join(" · "), lowsText: lows.join(" · "),
        selected: m.key === activeDeal.marketKey, canEdit: isGM,
        delTitle: m.overridesBuiltin ? "Сбросить к базовым параметрам системы" : "Удалить площадку из этого мира"
      };
    });

    const meterPct = Math.max(0, Math.min(100, Math.round((deal.coveragePct / 140) * 100)));
    const offB = Number(activeDeal.offerBonusOc) || 0;
    const wantB = Number(activeDeal.wantBonusOc) || 0;
    const hasBonusOc = offB !== 0 || wantB !== 0;
    const bonusParts = [];
    if (offB !== 0) bonusParts.push(`Отд ${offB > 0 ? `+${fmtOc(offB)}` : fmtOc(offB)}`);
    if (wantB !== 0) bonusParts.push(`Пол ${wantB > 0 ? `+${fmtOc(wantB)}` : fmtOc(wantB)}`);

    const worldHistoryView = this.worldHistory.map(h => ({
      ...h, offerFmt: fmtOc(h.offer), wantFmt: fmtOc(h.want)
    }));

    return {
      st,
      isGM,
      canEditDeal,
      isContractView,
      railTotalCount: this.deals.length + this.contracts.length,
      showRailDeals: st.railFilter !== "contracts",
      showRailContracts: st.railFilter !== "deals",
      dealsCount: this.deals.length,
      dealsList,
      activeDealTitle: activeDeal.title || "",
      activeDealAutoTitle: `Сделка · ${deal.market.short}`,
      activeDealHidden: Boolean(activeDeal.gmHidden),
      activeDealPlayerEdit: activeDeal.allowPlayerEdit !== false,
      activeOutcome: activeDeal.lastOutcome || null,
      activeOfferBonusOc: offB,
      activeWantBonusOc: wantB,
      hasBonusOc,
      dealBonusLabel: bonusParts.join(" · "),
      contractsTotal: this.contracts.length,
      activeContractsCount: ctMeta.activeCount,
      contractFilterOpts: ctMeta.filterOpts,
      contractsView: ctMeta.list,
      activeContract: activeContractVM,
      contractOffers,
      worldHistory: worldHistoryView,
      hiddenCount: hiddenBuiltinCount(),
      hiddenCurCount: hiddenBuiltinCurrencyCount(),
      currenciesView,
      negWalletRows,
      shipWalletRows,
      negWalletOcFmt: fmtOc(negWalletOc),
      shipWalletOcFmt: fmtOc(shipWalletOc),
      canEditNegWallet,
      canEditShipWallet,
      wantCurrencyRows,
      quickRetailCur,
      retailQuickRows,
      canCashTopUp: cashTopUpCheck.picks.length > 0,
      ships: ships.map(s => ({ id: s.id, name: s.name, selected: s.id === effShipId, lcUsed: s.system?.derived?.lc?.used ?? 0, lcMax: s.system?.derived?.lc?.max ?? 0 })),
      negotiatorGroups,
      recipientGroups,
      hasNegotiators: pcs.length > 0,
      shipName: ship?.name || "— нет корабля —",
      negName: pc?.name || "Переговорщик",
      recipName: recip?.name || pc?.name || "Переговорщик",
      negInf,
      negAlignLabel: ALIGN_LABELS[negAlign] || "Ренегат",
      negSkill,
      playerTarget,
      brokerTarget,
      effectiveMaxRarity,
      deal: dealView,
      meterPct,
      holdCount: allHoldLots.length,
      invCount: invLots.length,
      holdLots,
      invLots,
      isShipCat,
      offerHoldSortOpts: OFFER_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.offerHoldSort || "demand_desc") })),
      offerInvSortOpts: OFFER_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.offerInvSort || "price_desc") })),
      wantCatSortOpts: WANT_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.wantCatSort || "price_asc") })),
      wantCargoSortOpts: WANT_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.wantCargoSort || "price_asc") })),
      shipSubOpts: SHIP_SUB_OPTIONS.map(o => ({ ...o, selected: o.key === shipSub })),
      arsenalCats: TX_CAT_META.map(c => ({ ...c, active: c.key === st.wantCatKey })),
      arsenalItems,
      arsenalHiddenCap,
      cargoBuyLots,
      marketGroups,
      relations: TRADE_RELATIONS.map(r => ({ ...r, selected: r.val === Number(activeDeal.relation || 0) })),
      activeRelationLabel: (TRADE_RELATIONS.find(r => r.val === Number(activeDeal.relation || 0)) || TRADE_RELATIONS[2]).label,
      tactics: Object.values(TRADE_TACTICS).map(t => ({ ...t, selected: t.key === (activeDeal.tactic || "commerce"), skillVal: pc ? actorSkillTotal(pc, t.skill) : 40 })),
      rarities: TRADE_RARITY_TABLE.map(r => {
        const searchSigned = r.searchMod > 0 ? `+${r.searchMod}` : (r.searchMod < 0 ? `−${Math.abs(r.searchMod)}` : "0");
        return {
          ...r,
          reqModSigned: r.reqMod > 0 ? `+${r.reqMod}` : (r.reqMod < 0 ? `−${Math.abs(r.reqMod)}` : "0"),
          accessTip: `Поиск (Inquiry): ${searchSigned}${r.minInf ? ` · Реком. Inf ${r.minInf}+` : ""} · 1 шт. = ${r.unit} ОЦ · 1 LC = ${r.lc} ОЦ`,
          tone: r.r <= -2 ? "abundant" : r.r <= 0 ? "common" : r.r <= 2 ? "rare" : "relic",
          selectedWant: r.r === Number(st.wantRarity),
          selectedOffer: r.r === Number(st.offerCustomRarity),
          selectedReq: r.r === Number(st.reqRarity)
        };
      }),
      codexLegend: [
        { term: "ОЦ (Очки Ценности)", text: "мера бартерного обмена там, где имперская реквизиция не действует (вольные порты, фронтир, чёрный рынок)." },
        { term: "Рекв.", text: "модификатор к тесту Реквизиции от Inf (действует лишь в своей юрисдикции: лоялисты на имперских рынках; Хаос — дань −10)." },
        { term: "1 шт. / 1 LC", text: "база для 1 предмета обычного качества (Comm.Q) или 1 ед. корабельного трюма (LC — Load Capacity) оптового груза." },
        { term: "Где найти", text: "условие доступа: для R +1..+5 нужен указанный Inf, тест Inquiry или брокер; при Отношении +1/+2 лимит редкости рынка растёт на +1/+2." }
      ],
      codexFormula: {
        steps: [
          { k: "Личное:", v: "База (1 шт.) × Класс (патроны ×0.30, гранаты ×0.35, спец ×1.45, тяж. ×1.85–2.30, щиты ×2.20, силов. броня ×2.80–4.20) × Происхождение × Качество" },
          { k: "Ксено / Астартес:", v: "Галактический порог редкости (боевой ксенотех / Астартес не ниже R +1, археотех R +3) + множитель редкости (×1.25..×1.75)" },
          { k: "Груз (LC):", v: "База (1 LC) × LC × Качество × Кол-во (1 LC ≈ 10× обычного предмета)" },
          { k: "Узлы корабля:", v: "Пустотный масштаб от класса узла (1 150..3 000 ОЦ), очков SP, места/энергии и R (макробатарея ≈ 4 500+ ОЦ, корпус корабля ≈ 60 000+ ОЦ)" },
          { k: "Кастомные ОЦ:", v: "Любой лот в чашах, ручную позицию, поправку ±ОЦ и контракт обмена можно оценить в договорных ОЦ — синхронизируется для всех игроков." },
          { k: "Валюты и розница:", v: "1 ОЦ = 10 Тронов (Θ) / 10 Скрипа (S); 1 Марка Аурития (Au) = 10 ОЦ. Мелкие покупки (≤ 40 ОЦ, R ≤ 0) покупаются в 1 клик; оплата крупняка R +3+ мелкой розницей даёт штраф (−15..−25), Ауритий и бартер — без штрафа." }
        ],
        qualities: Object.values(TRADE_QUALITY).map(q => ({
          short: q.short, label: q.label, multText: `×${q.mult}`,
          reqModSigned: q.reqMod > 0 ? `+${q.reqMod}` : (q.reqMod < 0 ? `−${Math.abs(q.reqMod)}` : "0")
        })),
        scales: Object.values(TRADE_SCALES).map(s => ({
          short: s.key === "single" ? "1 шт." : s.key === "pair" ? "2–3 шт." : s.key === "squad" ? "5–10 шт." : s.key === "platoon" ? "20–30 шт." : s.key === "company" ? "100 шт." : "Груз LC",
          label: s.label, multText: s.isCargo ? "по LC" : `×${s.mult}`,
          reqModSigned: s.reqMod > 0 ? `+${s.reqMod}` : (s.reqMod < 0 ? `−${Math.abs(s.reqMod)}` : "0")
        })),
        balances: [
          { range: "≥140%", mod: "+25", text: "Щедрое перепокрытие — авто-согласие (если не Вражда)", tone: "hi" },
          { range: "120–139%", mod: "+20", text: "Выгодное для торговца предложение", tone: "hi" },
          { range: "108–119%", mod: "+10", text: "Хороший запас сверху", tone: "hi" },
          { range: "95–107%", mod: "0", text: "Равноценный обмен", tone: "norm" },
          { range: "80–94%", mod: "−10", text: "Недоплата — жёсткий торг", tone: "warn" },
          { range: "60–79%", mod: "−25", text: "Сильный демпинг", tone: "lo" },
          { range: "<60%", mod: "−40", text: "Оскорбительно мало", tone: "lo" }
        ],
        notes: [
          "Вес имени (Inf): каждые +10 сверх 20 дают +5 к торгу (до +10 на чужом рынке, +15 при Запугивании, +20 в своей юрисдикции). Гарантия (−1..3 Inf) даёт +10 за очко.",
          "Ориентир масштабов: Силовой меч Good.Q ≈ 300–380 ОЦ (≈ 1 LC медпакетов R 0), а базовая корабельная Макробатарея ≈ 4 500+ ОЦ (≈ 15 силовых мечей или флотский контракт)."
        ]
      },
      qualities: Object.values(TRADE_QUALITY).map(q => ({
        ...q,
        selectedWant: q.key === st.wantQuality,
        selectedOffer: q.key === st.offerCustomQuality,
        selectedCat: q.key === st.wantCatQuality,
        selectedReq: q.key === st.reqQuality
      })),
      scales: Object.values(TRADE_SCALES).filter(s => !s.isCargo).map(s => ({ ...s, selectedWant: s.key === st.wantScale, selectedReq: s.key === st.reqScale })),
      servicesAll: TRADE_SERVICES.map(s => {
        const buyValue = Math.max(1, Math.round(s.value * spreadMult));
        return { ...s, buyValue, buyValueFmt: fmtOc(buyValue) };
      }),
      servicesOffer: TRADE_SERVICES.filter(s => s.canOffer).map(s => ({ ...s, valueFmt: fmtOc(s.value) })),
      reqCalc,
      marketsView,
      complications: TRADE_COMPLICATIONS,
      canAutoBalance: deal.shortfall > 0 && allHoldLots.some(h => h.canAdd && !h.shipSupply),
      canCommit: Boolean(deal.offerItems.length || deal.wantItems.length || hasBonusOc) && Boolean(ship?.isOwner || pc?.isOwner || recip?.isOwner || isGM)
    };
  }

  _applyDomFilter(el, scope, query) {
    const q = String(query || "").trim().toLowerCase();
    const list = el.querySelector(`[data-tx-list="${scope}"]`);
    if (!list) return;
    let shown = 0;
    for (const row of list.querySelectorAll(".tx-src-row")) {
      const hay = row.dataset.search || "";
      const ok = !q || hay.includes(q);
      row.hidden = !ok;
      if (ok) shown++;
    }
    const emptyEl = list.querySelector(".tx-filter-empty");
    if (emptyEl) emptyEl.hidden = shown > 0;
  }

  async _onRender(ctx, opts) {
    await super._onRender(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);

    this._applyDomFilter(el, "hold", this.tradeState.offerHoldQuery);
    this._applyDomFilter(el, "inv", this.tradeState.offerInvQuery);
    this._applyDomFilter(el, "arsenal", this.tradeState.wantCatQuery);
    this._applyDomFilter(el, "cargo", this.tradeState.wantCargoQuery);
    this._applyDomFilter(el, "contracts", this.tradeState.contractQuery);

    if (el.dataset.txDelegated === "1") return;
    el.dataset.txDelegated = "1";

    el.addEventListener("toggle", (ev) => {
      const det = ev.target;
      if (!det?.dataset?.txFold) return;
      if (det.dataset.txFold === "opts") this.tradeState.optsFoldOpen = Boolean(det.open);
      if (det.dataset.txFold === "mods") this.tradeState.modsFoldOpen = Boolean(det.open);
      if (det.dataset.txFold === "hist") this.tradeState.histFoldOpen = Boolean(det.open);
    }, true);

    el.addEventListener("input", (ev) => {
      const inp = ev.target?.closest?.("[data-tx-filter]");
      if (!inp || !el.contains(inp)) return;
      const scope = inp.dataset.txFilter;
      const val = inp.value || "";
      if (scope === "hold") this.tradeState.offerHoldQuery = val;
      if (scope === "inv") this.tradeState.offerInvQuery = val;
      if (scope === "arsenal") this.tradeState.wantCatQuery = val;
      if (scope === "cargo") this.tradeState.wantCargoQuery = val;
      if (scope === "contracts") this.tradeState.contractQuery = val;
      this._applyDomFilter(el, scope, val);
    });

    el.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      if (ev.key === "Enter") {
        if (ev.target?.matches?.("[data-ct-ms-input]")) {
          ev.preventDefault();
          this._addContractMilestone(el);
          return;
        }
        if (ev.target?.matches?.("[data-tx-deal-title]")) {
          ev.preventDefault();
          ev.target.blur();
          return;
        }
        if (ev.target?.matches?.("[data-ct-rew-name], [data-ct-rew-oc]")) {
          ev.preventDefault();
          this._handleContractAction("add-custom-rew", el);
          return;
        }
      }
      if (ev.key === "Enter" || ev.key === " ") {
        const card = ev.target?.closest?.("[data-deal-pick], [data-ct-pick]");
        if (card && card === ev.target) {
          ev.preventDefault();
          card.click();
          return;
        }
      }
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        const tabBtn = ev.target?.closest?.(".tx-tabs [role='tab']");
        if (tabBtn && el.contains(tabBtn)) {
          const tabs = [...el.querySelectorAll(".tx-tabs [role='tab']")];
          const idx = tabs.indexOf(tabBtn);
          if (idx >= 0 && tabs.length > 1) {
            ev.preventDefault();
            const next = tabs[(idx + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
            next.focus();
            next.click();
          }
        }
      }
    });

    el.addEventListener("change", (ev) => {
      const dealTitleInp = ev.target?.closest?.("[data-tx-deal-title]");
      if (dealTitleInp && el.contains(dealTitleInp)) {
        const d = this._activeDeal();
        d.title = String(dealTitleInp.value || "").trim().slice(0, 120);
        this._persistDeal(d, { title: d.title });
        this.render();
        return;
      }

      const ctField = ev.target?.closest?.("[data-ct-field]");
      if (ctField && el.contains(ctField)) {
        const c = this._activeContract();
        if (!c) return;
        const f = ctField.dataset.ctField;
        const val = ["workValueOc", "advanceOc"].includes(f) ? Math.max(0, Math.round(Number(ctField.value) || 0)) : ctField.value;
        c[f] = val;
        this._persistContract(c, { [f]: val });
        this.render();
        return;
      }

      const msToggle = ev.target?.closest?.("[data-ct-ms-toggle]");
      if (msToggle && el.contains(msToggle)) {
        const c = this._activeContract();
        if (!c) return;
        const msId = msToggle.dataset.ctMsToggle;
        const nextMs = (c.milestones || []).map(m => m.id === msId ? { ...m, done: Boolean(msToggle.checked) } : m);
        c.milestones = nextMs;
        const allDone = nextMs.length > 0 && nextMs.every(m => m.done);
        const patch = { milestones: nextMs };
        if (allDone && c.status === "active") { c.status = "ready"; patch.status = "ready"; }
        this._persistContract(c, patch);
        this.render();
        return;
      }

      const ctRewQual = ev.target?.closest?.("[data-ct-rew-qual]");
      if (ctRewQual && el.contains(ctRewQual)) {
        const c = this._activeContract();
        if (!c) return;
        const rid = ctRewQual.dataset.ctRewQual;
        const nextQual = ctRewQual.value || "common";
        const nextRew = (c.rewardItems || []).map(r => {
          if (r.id !== rid) return r;
          const copy = { ...r, quality: nextQual };
          delete copy.qualityChoice;
          return copy;
        });
        c.rewardItems = nextRew;
        this._persistContract(c, { rewardItems: nextRew });
        this.render();
        return;
      }

      const qSel = ev.target?.closest?.("[data-lot-qual]");
      if (qSel && el.contains(qSel)) {
        const d = this._activeDeal();
        const key = qSel.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
        const item = (d[key] || []).find(x => x.id === qSel.dataset.lotId);
        if (item) {
          item.quality = qSel.value || "common";
          delete item.qualityChoice;
          d.lastOutcome = null;
          this._persistDeal(d, { [key]: d[key], lastOutcome: null });
          this.render();
        }
        return;
      }

      const target = ev.target?.closest?.("[data-tx-field]");
      if (!target || !el.contains(target)) return;
      const f = target.dataset.txField;
      const val = target.type === "checkbox" ? target.checked : target.value;

      // Поля самой активной сделки (синхронизируются для всех)
      const sharedDealFields = new Set(["marketKey", "shipId", "negotiatorId", "recipientId", "relation", "tactic", "burnInf", "extraMod", "brokerMod", "offerBonusOc", "wantBonusOc"]);
      if (sharedDealFields.has(f)) {
        const d = this._activeDeal();
        const numFields = new Set(["relation", "burnInf", "extraMod", "brokerMod", "offerBonusOc", "wantBonusOc"]);
        const nextVal = numFields.has(f) ? (Number(val) || 0) : val;
        d[f] = nextVal;
        const patch = { [f]: nextVal };
        if (f === "shipId") { d.offerLots = (d.offerLots || []).filter(l => !l.shipItemId); patch.offerLots = d.offerLots; }
        if (f === "negotiatorId") { d.offerLots = (d.offerLots || []).filter(l => !l.actorItemId); patch.offerLots = d.offerLots; }
        if (["marketKey", "shipId", "negotiatorId", "relation", "tactic", "offerBonusOc", "wantBonusOc"].includes(f)) {
          d.lastOutcome = null; patch.lastOutcome = null;
        }
        this._persistDeal(d, patch);
        this.render();
        return;
      }

      // Локальные настройки интерфейса
      if (["wantRarity", "wantQty", "offerCustomRarity", "offerCustomQty", "reqRarity", "reqExtraMod"].includes(f)) {
        this.tradeState[f] = Number(val) || 0;
      } else {
        this.tradeState[f] = val;
      }
      this.render();
    });

    el.addEventListener("click", (ev) => {
      // Переключение карточки сделки / контракта в рейках
      const delDealBtn = ev.target?.closest?.("[data-deal-del]");
      if (delDealBtn && el.contains(delDealBtn)) {
        ev.stopPropagation();
        this._removeDeal(delDealBtn.dataset.dealDel);
        return;
      }
      const dealCard = ev.target?.closest?.("[data-deal-pick]");
      if (dealCard && el.contains(dealCard)) {
        this.activeDealId = dealCard.dataset.dealPick;
        this.tradeState.activeKind = "deal";
        this.tradeState.contractEditMode = false;
        writeSession(ACTIVE_DEAL_KEY, this.activeDealId);
        this.render();
        return;
      }

      const delCtBtn = ev.target?.closest?.("[data-ct-del]");
      if (delCtBtn && el.contains(delCtBtn)) {
        ev.stopPropagation();
        this._removeContract(delCtBtn.dataset.ctDel);
        return;
      }
      const ctCard = ev.target?.closest?.("[data-ct-pick]");
      if (ctCard && el.contains(ctCard)) {
        this.activeContractId = ctCard.dataset.ctPick;
        this.tradeState.activeKind = "contract";
        this.tradeState.contractEditMode = false;
        writeSession(ACTIVE_CONTRACT_KEY, this.activeContractId);
        this.render();
        return;
      }

      const inspectEl = ev.target?.closest?.("[data-inspect-uuid]");
      if (inspectEl && el.contains(inspectEl)) {
        const uuid = inspectEl.dataset.inspectUuid;
        if (uuid) fromUuid(uuid).then(doc => doc?.sheet?.render(true)).catch(() => {});
        return;
      }

      const btn = ev.target?.closest?.("button");
      if (!btn || !el.contains(btn) || btn.disabled) return;

      if (btn.dataset.txTab) { this.tradeState.tab = btn.dataset.txTab; this.render(); return; }
      if (btn.dataset.railFilter) { this.tradeState.railFilter = btn.dataset.railFilter; this.render(); return; }
      if (btn.dataset.offerSrc) { this.tradeState.offerSrc = btn.dataset.offerSrc; this.render(); return; }
      if (btn.dataset.wantSrc) { this.tradeState.wantSrc = btn.dataset.wantSrc; this.render(); return; }
      if (btn.dataset.wantCat) { this.tradeState.wantCatKey = btn.dataset.wantCat; this.render(); return; }
      if (btn.dataset.ctFilter) { this.tradeState.contractFilter = btn.dataset.ctFilter; this.render(); return; }

      // Действия вкладки Контрактов
      if (btn.dataset.ctAct) { this._handleContractAction(btn.dataset.ctAct, el); return; }
      if (btn.dataset.ctMsDel) { this._deleteContractMilestone(btn.dataset.ctMsDel); return; }
      if (btn.dataset.ctRewStep) { this._stepContractReward(btn.dataset.ctRewId, Number(btn.dataset.ctRewStep)); return; }
      if (btn.dataset.ctRewPrice) { this._editContractRewardPrice(btn.dataset.ctRewPrice); return; }
      if (btn.dataset.ctRewQchoice) { this._pickLotQualityChoice({ scope: "contract", lotId: btn.dataset.ctRewQchoice }); return; }
      if (btn.dataset.ctRewDel) { this._deleteContractReward(btn.dataset.ctRewDel); return; }

      if (btn.dataset.pickMarket) {
        const d = this._activeDeal();
        d.marketKey = btn.dataset.pickMarket;
        d.lastOutcome = null;
        this.tradeState.tab = "deal";
        this._persistDeal(d, { marketKey: d.marketKey, lastOutcome: null });
        this.render();
        return;
      }
      if (btn.dataset.txAddMarket) { this._editMarket(null); return; }
      if (btn.dataset.editMarket) { this._editMarket(resolveMarket(btn.dataset.editMarket, getActiveTradeMarkets())); return; }
      if (btn.dataset.delMarket) { this._removeWorldMarket(btn.dataset.delMarket); return; }
      if (btn.dataset.hideMarket) { this._hideBuiltinMarket(btn.dataset.hideMarket); return; }
      if (btn.dataset.txRestoreMarkets) { restoreAllHiddenMarkets().then(() => this.render()); return; }

      if (btn.dataset.txAddCurrency) { openCurrencyEditorDialog(null).then(() => this.render()); return; }
      if (btn.dataset.editCurrency) { openCurrencyEditorDialog(resolveCurrency(btn.dataset.editCurrency, getActiveTradeCurrencies())).then(() => this.render()); return; }
      if (btn.dataset.delCurrency) { this._removeWorldCurrency(btn.dataset.delCurrency); return; }
      if (btn.dataset.hideCurrency) { toggleHideBuiltinCurrency(btn.dataset.hideCurrency, true).then(() => this.render()); return; }
      if (btn.dataset.txRestoreCurrencies) { restoreAllHiddenCurrencies().then(() => this.render()); return; }

      if (btn.dataset.addCurOffer) { this._addCurrencyOffer(btn.dataset.addCurOffer, el); return; }
      if (btn.dataset.addCurWant) { this._addCurrencyWant(btn.dataset.addCurWant, el); return; }
      if (btn.dataset.quickRetail) { this._quickBuyRetail(btn.dataset.quickRetail); return; }
      if (btn.dataset.quickArsenal) { this._quickBuyArsenal(btn.dataset.quickArsenal); return; }

      if (btn.dataset.addHold) { this._addHoldItem(btn.dataset.addHold, 1); return; }
      if (btn.dataset.addHoldAll) { this._addHoldItem(btn.dataset.addHoldAll, Infinity); return; }
      if (btn.dataset.addInv) { this._addInventoryItem(btn.dataset.addInv, 1); return; }
      if (btn.dataset.addInvAll) { this._addInventoryItem(btn.dataset.addInvAll, Infinity); return; }
      if (btn.dataset.addOfferService) { this._addServiceLot("offer", btn.dataset.addOfferService); return; }
      if (btn.dataset.addOfferContract) { this._addContractToOffer(btn.dataset.addOfferContract); return; }
      if (btn.dataset.txAddOfferCustom) { this._addCustomOffer(el); return; }

      if (btn.dataset.addArsenal) { this._addArsenalItem(btn.dataset.addArsenal); return; }
      if (btn.dataset.addWantCargo != null) { this._addWantCargoPreset(Number(btn.dataset.addWantCargo)); return; }
      if (btn.dataset.addWantService) { this._addServiceLot("want", btn.dataset.addWantService); return; }
      if (btn.dataset.txAddWantCustom) { this._addCustomWant(el); return; }

      if (btn.dataset.txLib) { this._openTradeLibrary("want", btn.dataset.txLib); return; }
      if (btn.dataset.txOfferLib) { this._openTradeLibrary("offer", btn.dataset.txOfferLib); return; }

      if (btn.dataset.lotPrice) { this._editLotCustomPrice(btn.dataset.lotSide, btn.dataset.lotId); return; }
      if (btn.dataset.lotQchoice) { this._pickLotQualityChoice({ scope: "deal", side: btn.dataset.lotSide, lotId: btn.dataset.lotId }); return; }
      if (btn.dataset.lotStep) {
        const d = this._activeDeal();
        const key = btn.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
        const arr = d[key] || [];
        const item = arr.find(x => x.id === btn.dataset.lotId);
        if (!item) return;
        const rawStep = Number(btn.dataset.lotStep) || 0;
        const mult = (item.kind === "currency" && (Number(item.ocPerUnit) || 0.1) < 1) ? 10 : 1;
        const next = (Number(item.qty) || 1) + rawStep * mult;
        if (next <= 0) d[key] = arr.filter(x => x.id !== btn.dataset.lotId);
        else item.qty = item.maxQty ? Math.min(item.maxQty, next) : next;
        d.lastOutcome = null;
        this._persistDeal(d, { [key]: d[key], lastOutcome: null });
        this.render();
        return;
      }
      if (btn.dataset.lotDel) {
        const d = this._activeDeal();
        const key = btn.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
        d[key] = (d[key] || []).filter(x => x.id !== btn.dataset.lotId);
        d.lastOutcome = null;
        this._persistDeal(d, { [key]: d[key], lastOutcome: null });
        this.render();
        return;
      }
      if (btn.dataset.txClearSide) {
        const d = this._activeDeal();
        const key = btn.dataset.txClearSide === "offer" ? "offerLots" : "wantLots";
        d[key] = [];
        d.lastOutcome = null;
        this._persistDeal(d, { [key]: [], lastOutcome: null });
        this.render();
        return;
      }

      const act = btn.dataset.txAct;
      if (act === "toggle-high") { this.tradeState.offerHighOnly = !this.tradeState.offerHighOnly; this.render(); return; }
      if (act === "toggle-rail") { this.tradeState.railCollapsed = !this.tradeState.railCollapsed; this.render(); return; }
      if (act === "expand") { this._toggleExpand(); return; }
      if (act === "new-deal") { this._createNewDeal(); return; }
      if (act === "broadcast") { this._broadcastCurrentView(); return; }
      if (act === "toggle-deal-hidden") {
        const d = this._activeDeal();
        d.gmHidden = !d.gmHidden;
        this._persistDeal(d, { gmHidden: d.gmHidden });
        this.render();
        return;
      }
      if (act === "toggle-deal-lock") {
        const d = this._activeDeal();
        d.allowPlayerEdit = d.allowPlayerEdit === false;
        this._persistDeal(d, { allowPlayerEdit: d.allowPlayerEdit });
        this.render();
        return;
      }
      if (act === "deal-to-contract") { this._convertDealToContract(); return; }
      if (act === "autobalance") { this._autoBalanceFromHold(); return; }
      if (act === "autobalance-cash") { this._autoBalanceFromWallet(); return; }
      if (act === "wallet-edit-neg") { openWalletAdjustDialog(this._negotiatorActor()).then(() => this.render()); return; }
      if (act === "wallet-edit-ship") { openWalletAdjustDialog(this._shipActor()).then(() => this.render()); return; }
      if (act === "pocket-spend") { openPocketSpendDialog(this._negotiatorActor(), { market: resolveMarket(this._activeDeal().marketKey, getActiveTradeMarkets()) }).then(() => this.render()); return; }
      if (act === "money-changer") {
        openMoneyChangerDialog({
          actor: this._negotiatorActor(),
          ship: this._shipActor(),
          market: resolveMarket(this._activeDeal().marketKey, getActiveTradeMarkets()),
          currencies: getActiveTradeCurrencies()
        }).then(() => this.render());
        return;
      }
      if (act === "clear") {
        const d = this._activeDeal();
        d.offerLots = []; d.wantLots = []; d.offerBonusOc = 0; d.wantBonusOc = 0; d.lastOutcome = null;
        this._persistDeal(d, { offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0, lastOutcome: null });
        this.render();
        return;
      }
      if (act === "haggle") { this._rollHaggle(); return; }
      if (act === "complication") { this._rollComplication(); return; }
      if (act === "commit") { this._commitDeal(); return; }
      if (act === "req-roll") { this._rollRequisition(); }
    });
  }

  // ── Управление общими вкладками сделок и трансляцией ────────────────────────
  async _createNewDeal() {
    const cur = this._activeDeal();
    if (cur?._draft) {
      const cleanCur = { ...cur };
      delete cleanCur._draft;
      const savedFirst = await upsertTradeDeal(cleanCur);
      if (savedFirst) delete cur._draft;
    }
    const fresh = createTradeDealTemplate({
      title: `Сделка #${this.deals.length + 1}`,
      marketKey: cur?.marketKey || getActiveTradeMarkets()[0]?.key || "frontier_port",
      shipId: cur?.shipId || listAvailableShips()[0]?.id || "",
      negotiatorId: cur?.negotiatorId || listNegotiatorGroups().flat[0]?.id || "",
      createdBy: globalThis.game?.user?.id || ""
    });
    this.deals.push(fresh);
    this.activeDealId = fresh.id;
    this.tradeState.activeKind = "deal";
    this.tradeState.contractEditMode = false;
    writeSession(ACTIVE_DEAL_KEY, fresh.id);
    await upsertTradeDeal(fresh);
    this.render();
  }

  async _removeDeal(dealId) {
    const target = this.deals.find(d => d.id === dealId);
    if (!target || this.deals.length <= 1) return;
    const ok = await WhDialog.confirm({
      title: "Удалить вкладку сделки",
      content: `<p>Удалить вкладку «<b>${esc(target.title || "Сделка")}</b>» для всех игроков?</p>`
    });
    if (!ok) return;
    if (target._draft) {
      this.deals = this.deals.filter(d => d.id !== dealId);
    } else {
      await deleteTradeDeal(dealId);
    }
    this._loadFromWorld();
    writeSession(ACTIVE_DEAL_KEY, this.activeDealId);
    this.render();
  }

  async _broadcastCurrentView() {
    const castTab = (this.tradeState.tab === "deal" && this.tradeState.activeKind === "contract")
      ? "contracts"
      : this.tradeState.tab;
    const ok = await broadcastTradeView({
      tab: castTab,
      dealId: this.activeDealId,
      contractId: this.activeContractId
    });
    if (ok) globalThis.ui?.notifications?.info?.("Биржа и Обмен открыта на текущей вкладке у всех подключённых игроков.");
  }

  // ── Контракты обмена («Ты мне работу → я тебе предмет») ─────────────────────
  async _handleContractAction(act, el) {
    if (act === "new") {
      if (!globalThis.game?.user?.isGM) {
        return globalThis.ui?.notifications?.warn?.("Создавать контракты может только Ведущий.");
      }
      const curDeal = this._activeDeal();
      const fresh = createTradeContractTemplate({
        title: "Новый контракт",
        marketKey: curDeal?.marketKey || "",
        shipId: curDeal?.shipId || listAvailableShips()[0]?.id || "",
        recipientId: curDeal?.recipientId || curDeal?.negotiatorId || listNegotiatorGroups().flat[0]?.id || "",
        workValueOc: 0,
        createdBy: globalThis.game?.user?.id || ""
      });
      this.contracts.unshift(fresh);
      this.activeContractId = fresh.id;
      this.tradeState.activeKind = "contract";
      this.tradeState.contractEditMode = true;
      if (this.tradeState.railFilter === "deals") this.tradeState.railFilter = "all";
      writeSession(ACTIVE_CONTRACT_KEY, fresh.id);
      await upsertTradeContract(fresh);
      this.render();
      return;
    }

    const c = this._activeContract();
    if (!c) return;

    if (act === "edit-on") {
      if (!globalThis.game?.user?.isGM) return;
      this.tradeState.contractEditMode = true;
      this.render();
      return;
    }
    if (act === "edit-off") {
      this.tradeState.contractEditMode = false;
      this.render();
      return;
    }
    if (act === "toggle-player-ms") {
      c.allowPlayerMilestones = !c.allowPlayerMilestones;
      await this._persistContract(c, { allowPlayerMilestones: c.allowPlayerMilestones });
      this.render();
      return;
    }
    if (act === "toggle-hidden") {
      c.gmHidden = !c.gmHidden;
      await this._persistContract(c, { gmHidden: c.gmHidden });
      this.render();
      return;
    }
    if (act === "add-ms") { this._addContractMilestone(el); return; }
    if (act === "pick-arsenal") { this._openTradeLibrary("contract", "weapons"); return; }
    if (act === "pick-currency") {
      const picked = await pickCurrencyRewardForContract();
      if (!picked) return;
      const { currency, amount, walletSource } = picked;
      const nextRew = [...(c.rewardItems || []), {
        id: nextId(),
        kind: "currency",
        currencyKey: currency.key,
        ocPerUnit: currency.ocPerUnit,
        symbol: currency.symbol,
        currencyTier: currency.tier,
        walletSource,
        name: `${currency.name} (${formatCurrencyAmount(currency, amount)})`,
        qty: amount
      }];
      c.rewardItems = nextRew;
      await this._persistContract(c, { rewardItems: nextRew });
      this.render();
      return;
    }
    if (act === "pick-cargo") {
      const idx = await pickCargoPresetForContract();
      if (idx == null || !SHIP_CARGO_PRESETS[idx]) return;
      const p = SHIP_CARGO_PRESETS[idx];
      const ps = p.system || {};
      const nextRew = [...(c.rewardItems || []), {
        id: nextId(), presetIdx: idx, name: p.name,
        img: resolveCargoIcon({ name: p.name, img: p.img, system: ps }),
        description: ps.description || "", cargoType: ps.cargoType || "equipment",
        isCargo: true, lc: ps.lc || 1, qty: 1, rarity: ps.rarity ?? 0, rarityManual: true,
        quality: ps.quality || "common", xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes),
        archeotech: Boolean(ps.archeotech), contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
      }];
      c.rewardItems = nextRew;
      await this._persistContract(c, { rewardItems: nextRew });
      this.render();
      return;
    }
    if (act === "add-custom-rew") {
      const nm = String(el.querySelector("[data-ct-rew-name]")?.value || "").trim();
      if (!nm) return globalThis.ui?.notifications?.warn?.("Укажите название награды.");
      const ocRaw = Number(el.querySelector("[data-ct-rew-oc]")?.value);
      const qty = Math.max(1, Math.round(Number(el.querySelector("[data-ct-rew-qty]")?.value) || 1));
      const lot = {
        id: nextId(), name: nm, isCargo: false, scale: "single", qty,
        rarity: 0, rarityManual: true, quality: "common"
      };
      if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
      c.rewardItems = [...(c.rewardItems || []), lot];
      await this._persistContract(c, { rewardItems: c.rewardItems });
      this.render();
      return;
    }
    if (act === "to-deal") {
      await this._addContractToOffer(c.id);
      this.tradeState.tab = "deal";
      this.tradeState.activeKind = "deal";
      this.tradeState.contractEditMode = false;
      this.render();
      return;
    }
    if (act === "chat") {
      await postContractToChat(c, { speakerActor: this._negotiatorActor() || this._shipActor() });
      return;
    }
    if (act === "fulfill") { await this._fulfillContract(c); }
  }

  async _addContractMilestone(el) {
    const c = this._activeContract();
    if (!c) return;
    const inp = el.querySelector("[data-ct-ms-input]");
    const text = String(inp?.value || "").trim();
    if (!text) return;
    const nextMs = [...(c.milestones || []), { id: `ms-${Date.now().toString(36)}`, text: text.slice(0, 200), done: false }];
    c.milestones = nextMs;
    if (inp) inp.value = "";
    await this._persistContract(c, { milestones: nextMs });
    this.render();
  }

  async _deleteContractMilestone(msId) {
    const c = this._activeContract();
    if (!c) return;
    const nextMs = (c.milestones || []).filter(m => m.id !== msId);
    c.milestones = nextMs;
    await this._persistContract(c, { milestones: nextMs });
    this.render();
  }

  async _stepContractReward(rewId, step) {
    const c = this._activeContract();
    if (!c) return;
    const nextRew = [];
    for (const r of (c.rewardItems || [])) {
      if (r.id !== rewId) { nextRew.push(r); continue; }
      const q = (Number(r.qty) || 1) + step;
      if (q > 0) nextRew.push({ ...r, qty: q });
    }
    c.rewardItems = nextRew;
    await this._persistContract(c, { rewardItems: nextRew });
    this.render();
  }

  async _deleteContractReward(rewId) {
    const c = this._activeContract();
    if (!c) return;
    const nextRew = (c.rewardItems || []).filter(r => r.id !== rewId);
    c.rewardItems = nextRew;
    await this._persistContract(c, { rewardItems: nextRew });
    this.render();
  }

  async _editContractRewardPrice(rewId) {
    const c = this._activeContract();
    if (!c) return;
    const lot = (c.rewardItems || []).find(r => r.id === rewId);
    if (!lot) return;
    const applied = await this._promptCustomPrice(lot);
    if (applied === null) return;
    const nextRew = (c.rewardItems || []).map(r => {
      if (r.id !== rewId) return r;
      const copy = { ...r };
      if (applied === 0) delete copy.customUnitValue;
      else copy.customUnitValue = applied;
      return copy;
    });
    c.rewardItems = nextRew;
    await this._persistContract(c, { rewardItems: nextRew });
    this.render();
  }

  async _removeContract(cid) {
    const target = this.contracts.find(c => c.id === cid);
    if (!target) return;
    const ok = await WhDialog.confirm({
      title: "Удалить контракт обмена",
      content: `<p>Удалить контракт «<b>${esc(target.title)}</b>» для всех игроков?</p>`
    });
    if (!ok) return;
    await deleteTradeContract(cid);
    this._loadFromWorld();
    if (!this.contracts.length && this.tradeState.activeKind === "contract") {
      this.tradeState.activeKind = "deal";
      this.tradeState.contractEditMode = false;
    }
    writeSession(ACTIVE_CONTRACT_KEY, this.activeContractId);
    this.render();
  }

  async _convertDealToContract() {
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const market = resolveMarket(d.marketKey, activeMarkets);
    const calc = computeBarterDeal({
      marketKey: d.marketKey, markets: activeMarkets, relation: d.relation || 0,
      offerLots: d.offerLots || [], wantLots: d.wantLots || [],
      offerBonusOc: d.offerBonusOc || 0, wantBonusOc: d.wantBonusOc || 0
    });
    const workVal = calc.shortfall > 0 ? calc.shortfall : (calc.wantEffective || 500);
    const advNote = (d.offerLots || []).map(l => `${l.name} ×${l.qty}`).join(", ");
    const fresh = createTradeContractTemplate({
      title: d.title?.trim() || `Контракт: ${market.short}`,
      counterparty: market.short,
      marketKey: d.marketKey,
      taskSummary: "Выполнить оговорённую работу / заказ контрагента для получения обещанной награды.",
      workValueOc: workVal,
      recipientId: d.recipientId || d.negotiatorId || "",
      shipId: d.shipId || "",
      rewardItems: (d.wantLots || []).map(w => ({ ...w, id: nextId() })),
      createdBy: globalThis.game?.user?.id || ""
    });
    fresh.advanceOc = calc.offerEffective || 0;
    fresh.advanceNote = advNote;
    this.contracts.unshift(fresh);
    this.activeContractId = fresh.id;
    this.tradeState.tab = "deal";
    this.tradeState.activeKind = "contract";
    this.tradeState.contractEditMode = true;
    if (this.tradeState.railFilter === "deals") this.tradeState.railFilter = "all";
    writeSession(ACTIVE_CONTRACT_KEY, fresh.id);
    await upsertTradeContract(fresh);
    globalThis.ui?.notifications?.info?.(`Сделка оформлена в общий контракт «${fresh.title}».`);
    this.render();
  }

  async _addContractToOffer(contractId) {
    const c = this.contracts.find(x => x.id === contractId);
    if (!c) return;
    const d = this._activeDeal();
    const t = computeContractTotals(c);
    if (t.workTotal <= 0) return;
    const dup = (d.offerLots || []).find(l => l.kind === "contract" && l.contractId === c.id);
    if (dup) {
      dup.unitValue = t.workTotal;
      dup.name = `Контракт: ${c.title}`;
    } else {
      d.offerLots = [...(d.offerLots || []), {
        id: nextId(), kind: "contract", contractId: c.id,
        name: `Контракт: ${c.title}`, category: "obligation",
        unitValue: t.workTotal, qty: 1
      }];
    }
    d.lastOutcome = null;
    await this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    this.render();
  }

  async _fulfillContract(c) {
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const ship = globalThis.game?.actors?.get?.(c.shipId) || listAvailableShips()[0] || null;
    const recip = globalThis.game?.actors?.get?.(c.recipientId) || this._recipientActor() || null;
    const canEditShip = Boolean(ship && (ship.isOwner || isGM));
    const canEditRecip = Boolean(recip && (recip.isOwner || isGM));
    const t = computeContractTotals(c);

    const ok = await WhDialog.confirm({
      title: `Исполнить контракт — ${c.title}`,
      content: `<p>Отметить контракт <b>«${esc(c.title)}»</b> как исполненный и выдать обещанную награду (${esc(fmtOc(t.rewardTotal))} ОЦ)?</p>
        <p style="font-size:.88em;opacity:.85;">${recip ? `Личные предметы → <b>${esc(recip.name)}</b>.` : ""} ${ship ? `Грузы / узлы → <b>${esc(ship.name)}</b>.` : ""}</p>`
    });
    if (!ok) return;

    const shipCreate = [];
    const recipCreate = [];
    const shipWalletAdd = {};
    const recipWalletAdd = {};
    for (const lot of (c.rewardItems || [])) {
      if (lot.kind === "currency" && lot.currencyKey) {
        const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
        if (lot.walletSource === "ship" && canEditShip) {
          shipWalletAdd[lot.currencyKey] = (shipWalletAdd[lot.currencyKey] || 0) + q;
        } else if (canEditRecip) {
          recipWalletAdd[lot.currencyKey] = (recipWalletAdd[lot.currencyKey] || 0) + q;
        } else if (canEditShip) {
          shipWalletAdd[lot.currencyKey] = (shipWalletAdd[lot.currencyKey] || 0) + q;
        }
      } else if (lot.isCargo && lot.presetIdx != null && SHIP_CARGO_PRESETS[lot.presetIdx]) {
        const preset = SHIP_CARGO_PRESETS[lot.presetIdx];
        shipCreate.push({
          name: preset.name, type: "cargo", img: preset.img,
          system: { ...foundry.utils.deepClone(preset.system), quantity: Math.max(1, Number(lot.qty) || 1), origin: `Контракт · ${c.counterparty || c.title}` }
        });
      } else if (lot.itemUuid) {
        const srcDoc = await fromUuid(lot.itemUuid).catch(() => null);
        if (srcDoc) {
          const baseObj = srcDoc.toObject();
          delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
          stampQualityOriginFlags(srcDoc, baseObj);
          if (baseObj.system && "quality" in baseObj.system && lot.quality) baseObj.system.quality = lot.quality;
          if (lot.qualityChoice) applyQualityChoiceSelection(baseObj, lot.qualityChoice);
          const q = Math.max(1, Number(lot.qty) || 1);
          if (srcDoc.type === "component") {
            for (let i = 0; i < Math.min(10, q); i++) shipCreate.push(foundry.utils.deepClone(baseObj));
          } else if (srcDoc.type === "cargo") {
            baseObj.system = { ...(baseObj.system || {}), quantity: q, origin: `Контракт · ${c.counterparty || c.title}` };
            shipCreate.push(baseObj);
          } else if (baseObj.system && "quantity" in baseObj.system) {
            baseObj.system.quantity = q;
            recipCreate.push(baseObj);
          } else {
            for (let i = 0; i < Math.min(10, q); i++) recipCreate.push(foundry.utils.deepClone(baseObj));
          }
        }
      }
    }
    if (canEditShip && shipCreate.length) await ship.createEmbeddedDocuments("Item", shipCreate);
    if (canEditRecip && recipCreate.length) await recip.createEmbeddedDocuments("Item", recipCreate);
    if (canEditShip && Object.keys(shipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(shipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(ship.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await ship.update(wUpd);
    }
    if (canEditRecip && Object.keys(recipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(recipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(recip.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await recip.update(wUpd);
    }

    const doneMs = (c.milestones || []).map(m => ({ ...m, done: true }));
    c.status = "completed";
    c.milestones = doneMs;
    await this._persistContract(c, { status: "completed", milestones: doneMs, completedAt: Date.now() });

    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "contract",
      market: c.counterparty || "Контракт",
      offer: t.workTotal, want: t.rewardTotal,
      summary: `Контракт «${c.title}» ⇄ ${(c.rewardItems || []).map(r => `${r.name}×${r.qty}`).join(", ") || "награда"}`,
      actorName: recip?.name || ""
    });

    await postContractToChat(c, { speakerActor: recip || ship, heading: "🏆 Контракт обмена исполнен" });
    globalThis.ui?.notifications?.info?.(`Контракт «${c.title}» исполнен.${recipCreate.length && recip ? ` Выдано предметов (${recipCreate.length}) → «${recip.name}».` : ""}`);
    this.render();
  }

  _toggleExpand() {
    this.tradeState.isWide = !this.tradeState.isWide;
    const vw = globalThis.innerWidth || 1440;
    const vh = globalThis.innerHeight || 960;
    if (this.tradeState.isWide) {
      this.setPosition({
        width: Math.round(vw * 0.96), height: Math.round(vh * 0.94),
        left: Math.round(vw * 0.02), top: Math.round(vh * 0.03)
      });
    } else {
      const def = defaultWindowPos();
      this.setPosition({
        width: def.width, height: def.height,
        left: Math.max(16, Math.round((vw - def.width) / 2)),
        top: Math.max(16, Math.round((vh - def.height) / 2))
      });
    }
    this.render();
  }

  async _promptCustomPrice(lot) {
    const curAuto = Math.round(computeLotBaseValue({ ...lot, customUnitValue: null, qty: 1 }));
    const curVal = Number.isFinite(Number(lot.customUnitValue)) && Number(lot.customUnitValue) > 0
      ? Math.round(Number(lot.customUnitValue))
      : curAuto;

    let applied = null;
    await new Promise((resolve) => {
      new WhDialog({
        title: `Кастомные ОЦ / ед.: ${lot.name}`,
        content: `<div class="tx-ed-form">
          <p style="margin:0;font-size:12px;">Авторасчёт базы за 1 ед.: <b>${esc(fmtOc(curAuto))} ОЦ</b>.</p>
          <label><span>Договорная базовая цена за 1 ед. (ОЦ)</span>
            <input type="number" inputmode="numeric" name="customUnit" value="${curVal}" min="1" max="5000000" step="1"/>
          </label>
        </div>`,
        buttons: {
          ok: {
            label: "Применить", default: true,
            callback: (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              const v = Number(root?.querySelector("[name='customUnit']")?.value);
              if (Number.isFinite(v) && v > 0) applied = Math.round(v);
              resolve();
            }
          },
          reset: { label: "Сбросить на авто", callback: () => { applied = 0; resolve(); } },
          cancel: { label: "Отмена", callback: () => resolve() }
        },
        close: () => resolve()
      }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 390 }).render(true);
    });
    return applied;
  }

  async _editLotCustomPrice(side, lotId) {
    const d = this._activeDeal();
    const key = side === "offer" ? "offerLots" : "wantLots";
    const lot = (d[key] || []).find(x => x.id === lotId);
    if (!lot) return;
    const applied = await this._promptCustomPrice(lot);
    if (applied === null) return;
    if (applied === 0) delete lot.customUnitValue;
    else lot.customUnitValue = applied;
    d.lastOutcome = null;
    await this._persistDeal(d, { [key]: d[key], lastOutcome: null });
    this.render();
  }

  async _autoBalanceFromHold() {
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const ship = this._shipActor(d);
    const pc = this._negotiatorActor(d);
    const deal = computeBarterDeal({
      marketKey: d.marketKey, markets: activeMarkets, relation: d.relation || 0,
      tactic: d.tactic || "commerce", negotiatorInf: pc ? actorInfTotal(pc) : 25,
      actorAlignment: pc ? actorAlignmentKey(pc) : "renegade",
      offerLots: d.offerLots || [], wantLots: d.wantLots || [],
      offerBonusOc: d.offerBonusOc || 0, wantBonusOc: d.wantBonusOc || 0,
      burnInf: d.burnInf || 0, extraMod: d.extraMod || 0
    });
    if (deal.shortfall <= 0) {
      return globalThis.ui?.notifications?.info?.("Предложение уже покрывает запрос.");
    }
    const holdLots = this._buildHoldLots(ship, deal.market, activeMarkets, d);
    const suggestion = suggestAutoBalanceOffer({ holdLots, shortfall: deal.shortfall });
    if (!suggestion.picks.length) {
      return globalThis.ui?.notifications?.warn?.("В трюме нет доступного коммерческого груза для автоподбора.");
    }
    for (const p of suggestion.picks) {
      this._addHoldItem(p.id, p.qty, { silentSync: true });
    }
    d.lastOutcome = null;
    await this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    globalThis.ui?.notifications?.info?.(`Автоподбор добавил ${suggestion.picks.length} поз. из трюма (+${fmtOc(suggestion.totalAdded)} ОЦ).`);
    this.render();
  }

  async _removeWorldCurrency(key) {
    const cur = resolveCurrency(key, getActiveTradeCurrencies());
    const ok = await WhDialog.confirm({
      title: cur.overridesBuiltin ? `Сбросить «${cur.short}»` : `Удалить валюту «${cur.short}»`,
      content: cur.overridesBuiltin
        ? `<p>Сбросить локальные правки валюты «<b>${esc(cur.name)}</b>» к базовым параметрам?</p>`
        : `<p>Удалить валюту «<b>${esc(cur.name)}</b>» из настроек этого мира?</p>`
    });
    if (!ok) return;
    await deleteWorldCurrency(key);
    this.render();
  }

  _addCurrencyOffer(spec, el) {
    const parts = String(spec || "").split(":");
    const walletSource = parts[0] === "ship" ? "ship" : "actor";
    const curKey = parts[1] || "";
    const isAll = parts[2] === "all";
    const activeCurrencies = getActiveTradeCurrencies();
    const cur = resolveCurrency(curKey, activeCurrencies);
    if (!cur) return;

    const d = this._activeDeal();
    const holder = walletSource === "ship" ? this._shipActor(d) : this._negotiatorActor(d);
    const totalHeld = readActorWallet(holder, activeCurrencies)[cur.key] || 0;
    const already = (d.offerLots || [])
      .filter(l => l.kind === "currency" && l.currencyKey === cur.key && (l.walletSource || "actor") === walletSource)
      .reduce((s, l) => s + (Number(l.qty) || 0), 0);
    const avail = Math.max(0, totalHeld - already);
    if (avail <= 0) return;

    const inp = el?.querySelector?.(`[data-wal-offer-amt="${CSS.escape(`${walletSource}:${cur.key}`)}"]`);
    const wanted = isAll ? avail : Math.max(1, Math.floor(Number(inp?.value) || 1));
    const take = Math.min(avail, wanted);
    if (take <= 0) return;

    d.offerLots = d.offerLots || [];
    const existing = d.offerLots.find(l => l.kind === "currency" && l.currencyKey === cur.key && (l.walletSource || "actor") === walletSource);
    if (existing) {
      existing.qty = Math.min(totalHeld, (Number(existing.qty) || 0) + take);
      existing.maxQty = totalHeld;
      existing.name = `${cur.name} (${walletSource === "ship" ? "Казна" : "Кошелёк"})`;
    } else {
      d.offerLots.push({
        id: nextId(),
        kind: "currency",
        currencyKey: cur.key,
        ocPerUnit: cur.ocPerUnit,
        symbol: cur.symbol,
        currencyTier: cur.tier,
        walletSource,
        name: `${cur.name} (${walletSource === "ship" ? "Казна" : "Кошелёк"})`,
        qty: take,
        maxQty: totalHeld
      });
    }
    d.lastOutcome = null;
    this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    this.render();
  }

  _addCurrencyWant(curKey, el) {
    const activeCurrencies = getActiveTradeCurrencies();
    const cur = resolveCurrency(curKey, activeCurrencies);
    if (!cur) return;
    const inp = el?.querySelector?.(`[data-wal-want-amt="${CSS.escape(cur.key)}"]`);
    const qty = Math.max(1, Math.min(5000000, Math.floor(Number(inp?.value) || (cur.tier === "bullion" ? 10 : 100))));
    const d = this._activeDeal();
    d.wantLots = d.wantLots || [];
    const existing = d.wantLots.find(l => l.kind === "currency" && l.currencyKey === cur.key);
    if (existing) {
      existing.qty = Math.min(5000000, (Number(existing.qty) || 0) + qty);
    } else {
      d.wantLots.push({
        id: nextId(),
        kind: "currency",
        currencyKey: cur.key,
        ocPerUnit: cur.ocPerUnit,
        symbol: cur.symbol,
        currencyTier: cur.tier,
        walletSource: "payout",
        name: `${cur.name} (выплата)`,
        qty
      });
    }
    d.lastOutcome = null;
    this._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
    this.render();
  }

  async _autoBalanceFromWallet() {
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const activeCurrencies = getActiveTradeCurrencies();
    const ship = this._shipActor(d);
    const pc = this._negotiatorActor(d);
    const deal = computeBarterDeal({
      marketKey: d.marketKey, markets: activeMarkets, currencies: activeCurrencies,
      relation: d.relation || 0, tactic: d.tactic || "commerce",
      negotiatorInf: pc ? actorInfTotal(pc) : 25,
      actorAlignment: pc ? actorAlignmentKey(pc) : "renegade",
      offerLots: d.offerLots || [], wantLots: d.wantLots || [],
      offerBonusOc: d.offerBonusOc || 0, wantBonusOc: d.wantBonusOc || 0,
      burnInf: d.burnInf || 0, extraMod: d.extraMod || 0
    });
    if (deal.shortfall <= 0) return globalThis.ui?.notifications?.info?.("Предложение уже покрывает запрос.");

    const rawA = readActorWallet(pc, activeCurrencies);
    const rawS = readActorWallet(ship, activeCurrencies);
    for (const o of (d.offerLots || [])) {
      if (o.kind !== "currency" || !o.currencyKey) continue;
      if (o.walletSource === "ship") rawS[o.currencyKey] = Math.max(0, (rawS[o.currencyKey] || 0) - (Number(o.qty) || 0));
      else rawA[o.currencyKey] = Math.max(0, (rawA[o.currencyKey] || 0) - (Number(o.qty) || 0));
    }
    const plan = suggestWalletTopUp({ actorWallet: rawA, shipWallet: rawS, shortfallOc: deal.shortfall, market: deal.market, currencies: activeCurrencies });
    if (!plan.picks.length) {
      return globalThis.ui?.notifications?.warn?.("В кошельке и казне нет принимаемой на этой площадке валюты.");
    }
    d.offerLots = d.offerLots || [];
    for (const p of plan.picks) {
      const holder = p.walletSource === "ship" ? ship : pc;
      const totalHeld = readActorWallet(holder, activeCurrencies)[p.currencyKey] || p.units;
      const existing = d.offerLots.find(l => l.kind === "currency" && l.currencyKey === p.currencyKey && (l.walletSource || "actor") === p.walletSource);
      if (existing) {
        existing.qty = Math.min(totalHeld, (Number(existing.qty) || 0) + p.units);
        existing.maxQty = totalHeld;
      } else {
        d.offerLots.push({
          id: nextId(),
          kind: "currency",
          currencyKey: p.currencyKey,
          ocPerUnit: p.currency.ocPerUnit,
          symbol: p.currency.symbol,
          currencyTier: p.currency.tier,
          walletSource: p.walletSource,
          name: `${p.currency.name} (${p.walletSource === "ship" ? "Казна" : "Кошелёк"})`,
          qty: p.units,
          maxQty: totalHeld
        });
      }
    }
    d.lastOutcome = null;
    await this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    const summary = plan.picks.map(p => formatCurrencyAmount(p.currency, p.units)).join(" + ");
    globalThis.ui?.notifications?.info?.(`Добавлено из кошелька/казны: ${summary} (+${fmtOc(plan.totalAddedOc)} ОЦ).`);
    this.render();
  }

  async _quickBuyRetail(presetKey) {
    const preset = RETAIL_POCKET_PRESETS.find(p => p.key === presetKey);
    if (!preset) return;
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const activeCurrencies = getActiveTradeCurrencies();
    const market = resolveMarket(d.marketKey, activeMarkets);
    const pc = this._negotiatorActor(d);
    const ship = this._shipActor(d);
    const isGM = Boolean(globalThis.game?.user?.isGM);

    const wNeg = readActorWallet(pc, activeCurrencies);
    const wShip = readActorWallet(ship, activeCurrencies);
    const heldNeg = activeCurrencies.filter(c => (wNeg[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked);
    const heldShip = activeCurrencies.filter(c => (wShip[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked);

    const canNeg = Boolean(pc && (pc.isOwner || isGM));
    const canShip = Boolean(ship && (ship.isOwner || isGM));
    const cur = (canNeg && heldNeg.length ? preferredMarketCurrency(market, heldNeg, { preferTier: "retail" }) : null)
      || (canShip && heldShip.length ? preferredMarketCurrency(market, heldShip, { preferTier: "retail" }) : null);
    if (!cur) return globalThis.ui?.notifications?.warn?.("Нет принимаемой на этой площадке валюты в кошельке или казне.");

    const cost = ocToCurrencyUnits(cur, preset.oc, market, { roundMode: "ceil", currencies: activeCurrencies });
    let payer = null;
    if (canNeg && (wNeg[cur.key] || 0) >= cost) payer = pc;
    else if (canShip && (wShip[cur.key] || 0) >= cost) payer = ship;
    if (!payer) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);

    await adjustActorWallet(payer, cur.key, -cost);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: payer }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">🪙 Бытовая покупка — ${esc(market.short)}</div>
        <div class="roll-threshold"><b>${esc(payer.name)}</b>: ${esc(preset.name)} · оплачено <b>${esc(formatCurrencyAmount(cur, cost))}</b></div>
      </div>`
    }, chatMode()));
    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "deal", market: market.short,
      offer: preset.oc, want: preset.oc,
      summary: `${formatCurrencyAmount(cur, cost)} → ${preset.name}`,
      actorName: payer.name
    });
    globalThis.ui?.notifications?.info?.(`Куплено: ${preset.name} (${formatCurrencyAmount(cur, cost)}).`);
    this.render();
  }

  async _quickBuyArsenal(uuid) {
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const activeCurrencies = getActiveTradeCurrencies();
    const market = resolveMarket(d.marketKey, activeMarkets);
    const pc = this._negotiatorActor(d);
    const ship = this._shipActor(d);
    const recip = this._recipientActor(d);
    const isGM = Boolean(globalThis.game?.user?.isGM);
    if (!recip || (!recip.isOwner && !isGM)) {
      return globalThis.ui?.notifications?.warn?.("Нет прав на выдачу предмета получателю.");
    }
    const entries = await this._loadArsenalCategory(this.tradeState.wantCatKey);
    const found = entries.find(e => e.uuid === uuid);
    const doc = found?.doc || await fromUuid(uuid).catch(() => null);
    if (!doc) return;

    const qual = this.tradeState.wantCatQuality || "common";
    const unitLot = itemDocToTradeLot(doc, { qualityOverride: qual, qty: 1 });
    const base = computeLotBaseValue(unitLot);
    const dem = marketDemandForLot(market, unitLot, "want", activeMarkets, activeCurrencies);
    if (dem.blocked) return globalThis.ui?.notifications?.warn?.("Товар недоступен на этой площадке.");
    const rel = TRADE_RELATIONS.find(r => r.val === Number(d.relation || 0)) || TRADE_RELATIONS[2];
    const spreadMult = 1 + Math.max(0.05, Math.min(0.60, market.spread + (rel.spreadDelta || 0)));
    const buyOc = Math.max(1, Math.round(base * dem.mult * spreadMult));

    const wNeg = readActorWallet(pc, activeCurrencies);
    const wShip = readActorWallet(ship, activeCurrencies);
    const canNeg = Boolean(pc && (pc.isOwner || isGM));
    const canShip = Boolean(ship && (ship.isOwner || isGM));
    const heldNeg = activeCurrencies.filter(c => (wNeg[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked);
    const heldShip = activeCurrencies.filter(c => (wShip[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked);
    const cur = (canNeg && heldNeg.length ? preferredMarketCurrency(market, heldNeg, { preferTier: "retail" }) : null)
      || (canShip && heldShip.length ? preferredMarketCurrency(market, heldShip, { preferTier: "retail" }) : null);
    if (!cur) return globalThis.ui?.notifications?.warn?.("Нет принимаемой валюты для быстрой покупки.");

    const cost = ocToCurrencyUnits(cur, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies });
    const payer = (canNeg && (wNeg[cur.key] || 0) >= cost) ? pc : ((canShip && (wShip[cur.key] || 0) >= cost) ? ship : null);
    if (!payer) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);

    let chosenSpec = resolveQualityChoiceSpec(doc, qual);
    if (chosenSpec && !chosenSpec.complete) {
      const picked = await this._promptQualityChoiceDialog(doc, qual, chosenSpec.selected, {
        titlePrefix: "Выбор варианта перед покупкой"
      });
      if (!picked) return;
      chosenSpec = picked.spec;
    }

    await adjustActorWallet(payer, cur.key, -cost);
    const baseObj = doc.toObject();
    delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
    stampQualityOriginFlags(doc, baseObj);
    if (baseObj.system && "quality" in baseObj.system && qual) baseObj.system.quality = qual;
    if (chosenSpec?.selected?.length) applyQualityChoiceSelection(baseObj, chosenSpec, chosenSpec.selected);
    await recip.createEmbeddedDocuments("Item", [baseObj]);

    const itemName = gearNameRu(doc.name) || doc.name;
    const choiceTag = chosenSpec?.summaryLabel ? ` (${chosenSpec.summaryLabel})` : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: payer }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">🪙 Быстрая покупка — ${esc(market.short)}</div>
        <div class="roll-threshold"><b>${esc(payer.name)}</b> оплатил <b>${esc(formatCurrencyAmount(cur, cost))}</b> → <b>${esc(itemName)}${esc(choiceTag)}</b> выдан «${esc(recip.name)}»</div>
      </div>`
    }, chatMode()));
    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "deal", market: market.short,
      offer: buyOc, want: buyOc,
      summary: `${formatCurrencyAmount(cur, cost)} → ${itemName} (${recip.name})`,
      actorName: payer.name
    });
    globalThis.ui?.notifications?.info?.(`Куплено «${itemName}» за ${formatCurrencyAmount(cur, cost)} → ${recip.name}.`);
    this.render();
  }

  async _editMarket(existing) {
    const saved = await openMarketEditorDialog(existing);
    if (!saved) return;
    const d = this._activeDeal();
    d.marketKey = saved.key;
    d.lastOutcome = null;
    await this._persistDeal(d, { marketKey: d.marketKey, lastOutcome: null });
    globalThis.ui?.notifications?.info?.(`Площадка «${saved.short}» сохранена для текущего мира.`);
    this.render();
  }

  async _removeWorldMarket(key) {
    const m = resolveMarket(key, getActiveTradeMarkets());
    const ok = await WhDialog.confirm({
      title: m.overridesBuiltin ? `Сбросить «${m.short}»` : `Удалить площадку «${m.short}»`,
      content: m.overridesBuiltin
        ? `<p>Сбросить локальные правки для «<b>${esc(m.name)}</b>» к базовым значениям системы?</p>`
        : `<p>Удалить площадку «<b>${esc(m.name)}</b>» из настроек этого мира?</p>`
    });
    if (!ok) return;
    await deleteWorldMarket(key);
    this.render();
  }

  async _hideBuiltinMarket(key) {
    const active = getActiveTradeMarkets();
    if (active.length <= 1) {
      return globalThis.ui?.notifications?.warn?.("Нельзя скрыть последнюю доступную торговую площадку.");
    }
    await toggleHideBuiltinMarket(key, true);
    this.render();
  }

  async _openTradeLibrary(side = "want", initialTab = "weapons") {
    const d = this._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const market = resolveMarket(d.marketKey, activeMarkets);
    const { openArsenalBrowser } = await import("../sheets/character/picker-gear.mjs");
    return openArsenalBrowser({
      actor: this._negotiatorActor(d),
      title: side === "contract"
        ? "Библиотека Арсенала → Награда контракта"
        : side === "want"
          ? `Библиотека Арсенала → Запрос (${market.short})`
          : `Библиотека Арсенала → Предложение (${market.short})`,
      initialTab,
      includeShip: true,
      tradeSide: side === "offer" ? "offer" : "want",
      market,
      markets: activeMarkets,
      pickLabel: side === "contract" ? "+ В награду" : (side === "want" ? "+ В запрос" : "+ В чашу"),
      onPick: async (doc, { quality, scale, qty, qualityChoice } = {}) => {
        const spec = resolveQualityChoiceSpec(doc, quality, qualityChoice?.keys);
        const effChoice = qualityChoice || buildQualityChoicePayload(spec);
        const lot = {
          id: nextId(),
          img: resolveSheetItemIcon(doc),
          ...itemDocToTradeLot(doc, { qualityOverride: quality, scale, qty }),
          ...(effChoice ? { qualityChoice: effChoice } : {})
        };
        const sameChoice = (a, b) => JSON.stringify(a?.keys || []) === JSON.stringify(b?.keys || []);
        if (side === "contract") {
          const c = this._activeContract();
          if (!c) return;
          const dup = (c.rewardItems || []).find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && sameChoice(x.qualityChoice, lot.qualityChoice));
          if (dup) dup.qty = (Number(dup.qty) || 1) + (Number(lot.qty) || 1);
          else c.rewardItems = [...(c.rewardItems || []), lot];
          await this._persistContract(c, { rewardItems: c.rewardItems });
          globalThis.ui?.notifications?.info?.(`${lot.name}${effChoice?.label ? ` (${effChoice.label})` : ""} — добавлено в награду контракта.`);
          this.render();
          return;
        }
        const cur = this._activeDeal();
        const key = side === "want" ? "wantLots" : "offerLots";
        const targetArr = cur[key] || [];
        const dup = targetArr.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale && sameChoice(x.qualityChoice, lot.qualityChoice));
        if (dup) dup.qty = (Number(dup.qty) || 1) + (Number(lot.qty) || 1);
        else targetArr.push(lot);
        cur[key] = targetArr;
        cur.lastOutcome = null;
        await this._persistDeal(cur, { [key]: targetArr, lastOutcome: null });
        globalThis.ui?.notifications?.info?.(`${lot.name}${effChoice?.label ? ` (${effChoice.label})` : ""} — добавлено ${side === "want" ? "в запрос" : "в предложение"}.`);
        this.render();
      }
    });
  }

  async _resolveChoiceSpecsForLots(lots, pc = null) {
    const out = new Map();
    const list = (lots || []).filter(l => l && l.kind !== "service" && l.kind !== "contract" && l.kind !== "currency" && !l.isCargo && (l.itemUuid || l.actorItemId));
    if (!list.length) return out;
    const docCache = new Map();
    await Promise.all(list.map(async (lot) => {
      let doc = null;
      if (lot.actorItemId && pc?.items?.get) {
        doc = pc.items.get(lot.actorItemId) || null;
      } else if (lot.itemUuid) {
        if (!docCache.has(lot.itemUuid)) {
          docCache.set(lot.itemUuid, fromUuid(lot.itemUuid).catch(() => null));
        }
        doc = await docCache.get(lot.itemUuid);
      }
      if (!doc) return;
      const spec = resolveQualityChoiceSpec(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
      if (spec) out.set(lot.id, spec);
    }));
    return out;
  }

  async _promptQualityChoiceDialog(doc, quality, initialKeys = null, { titlePrefix = "Выбор варианта качества" } = {}) {
    const initSpec = resolveQualityChoiceSpec(doc, quality, initialKeys);
    if (!initSpec) return null;
    let curKeys = [...initSpec.selected];
    let confirmed = false;
    const itemName = gearNameRu(doc.name) || doc.name;

    await new Promise((resolve) => {
      const dlg = new WhDialog({
        title: `${titlePrefix} — ${itemName}`,
        content: `<div class="tx-qchoice-modal" data-qchoice-modal="1">
          ${renderQualityChoiceHtml(initSpec, { compact: false, editable: true })}
        </div>`,
        buttons: {
          save: {
            label: "Применить",
            icon: "<i class='fa-solid fa-check'></i>",
            default: true,
            callback: () => { confirmed = true; resolve(); }
          },
          cancel: { label: "Отмена", callback: () => resolve() }
        },
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          const box = root?.querySelector("[data-qchoice-modal]");
          if (!box) return;
          box.addEventListener("click", (ev) => {
            const opt = ev.target?.closest?.("[data-qpick-key]");
            if (!opt) return;
            const liveSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
            if (!liveSpec) return;
            curKeys = toggleQualityChoiceKey(liveSpec, curKeys, opt.dataset.qpickKey);
            const nextSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
            box.innerHTML = renderQualityChoiceHtml(nextSpec, { compact: false, editable: true });
          });
        },
        close: () => resolve()
      }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 520 });
      dlg.render(true);
    });

    if (!confirmed) return null;
    const finalSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
    return finalSpec ? { spec: finalSpec, payload: buildQualityChoicePayload(finalSpec) } : null;
  }

  async _pickLotQualityChoice({ scope = "deal", side = "want", lotId = "" } = {}) {
    if (!lotId) return;
    if (scope === "contract") {
      const c = this._activeContract();
      if (!c) return;
      const lot = (c.rewardItems || []).find(r => r.id === lotId);
      if (!lot?.itemUuid) return;
      const doc = await fromUuid(lot.itemUuid).catch(() => null);
      if (!doc) return;
      const res = await this._promptQualityChoiceDialog(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
      if (!res) return;
      const nextRew = (c.rewardItems || []).map(r => {
        if (r.id !== lotId) return r;
        const copy = { ...r };
        if (res.payload) copy.qualityChoice = res.payload;
        else delete copy.qualityChoice;
        return copy;
      });
      c.rewardItems = nextRew;
      await this._persistContract(c, { rewardItems: nextRew });
      this.render();
      return;
    }

    const d = this._activeDeal();
    const key = side === "offer" ? "offerLots" : "wantLots";
    const lot = (d[key] || []).find(x => x.id === lotId);
    if (!lot) return;
    const pc = this._negotiatorActor(d);
    const doc = lot.actorItemId
      ? pc?.items?.get?.(lot.actorItemId)
      : (lot.itemUuid ? await fromUuid(lot.itemUuid).catch(() => null) : null);
    if (!doc) return;
    const res = await this._promptQualityChoiceDialog(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
    if (!res) return;
    if (res.payload) lot.qualityChoice = res.payload;
    else delete lot.qualityChoice;
    await this._persistDeal(d, { [key]: d[key] });
    this.render();
  }

  _addHoldItem(itemId, addQty = 1, { silentSync = false } = {}) {
    const d = this._activeDeal();
    const ship = this._shipActor(d);
    const it = ship?.items?.get?.(itemId);
    if (!it) return;
    const s = it.system || {};
    const maxQty = Math.max(1, Number(s.quantity) || 1);
    d.offerLots = d.offerLots || [];
    const existing = d.offerLots.find(l => l.shipItemId === itemId);
    if (existing) {
      existing.qty = addQty === Infinity ? maxQty : Math.min(maxQty, (Number(existing.qty) || 1) + addQty);
    } else {
      const take = addQty === Infinity ? maxQty : Math.min(maxQty, Math.max(1, addQty));
      d.offerLots.push({
        id: nextId(), shipItemId: it.id, name: it.name,
        description: s.description || "", cargoType: s.cargoType || "equipment",
        isCargo: true, lc: Math.max(1, Number(s.lc) || 1), qty: take, maxQty,
        rarity: Number(s.rarity ?? 0), rarityManual: s.rarityManual !== false, quality: s.quality || "common",
        xenos: Boolean(s.xenos), astartes: Boolean(s.astartes), archeotech: Boolean(s.archeotech),
        contraband: Boolean(s.contraband), heretical: Boolean(s.heretical)
      });
    }
    d.lastOutcome = null;
    if (!silentSync) {
      this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
      this.render();
    }
  }

  _addInventoryItem(itemId, addQty = 1) {
    const d = this._activeDeal();
    const pc = this._negotiatorActor(d);
    const it = pc?.items?.get?.(itemId);
    if (!it) return;
    const qtyRaw = Number(it.system?.quantity);
    const maxQty = (Number.isFinite(qtyRaw) && qtyRaw > 0) ? Math.floor(qtyRaw) : 1;
    d.offerLots = d.offerLots || [];
    const existing = d.offerLots.find(l => l.actorItemId === itemId);
    if (existing) {
      existing.qty = addQty === Infinity ? maxQty : Math.min(maxQty, (Number(existing.qty) || 1) + addQty);
    } else {
      const take = addQty === Infinity ? maxQty : Math.min(maxQty, Math.max(1, addQty));
      const spec = resolveQualityChoiceSpec(it);
      const effChoice = buildQualityChoicePayload(spec);
      d.offerLots.push({
        id: nextId(), maxQty, ...itemDocToTradeLot(it, { actorItemId: it.id, qty: take }),
        ...(effChoice ? { qualityChoice: effChoice } : {})
      });
    }
    d.lastOutcome = null;
    this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    this.render();
  }

  async _addArsenalItem(uuid) {
    const d = this._activeDeal();
    const entries = await this._loadArsenalCategory(this.tradeState.wantCatKey);
    const found = entries.find(e => e.uuid === uuid);
    const doc = found?.doc || await fromUuid(uuid).catch(() => null);
    if (!doc) return;
    const qual = this.tradeState.wantCatQuality || "common";
    const spec = resolveQualityChoiceSpec(doc, qual);
    const effChoice = buildQualityChoicePayload(spec);
    const lot = {
      id: nextId(), img: resolveSheetItemIcon(doc), ...itemDocToTradeLot(doc, { qualityOverride: qual, qty: 1 }),
      ...(effChoice ? { qualityChoice: effChoice } : {})
    };
    d.wantLots = d.wantLots || [];
    const sameChoice = (a, b) => JSON.stringify(a?.keys || []) === JSON.stringify(b?.keys || []);
    const dup = d.wantLots.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale && sameChoice(x.qualityChoice, lot.qualityChoice));
    if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
    else d.wantLots.push(lot);
    d.lastOutcome = null;
    await this._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
    this.render();
  }

  _addWantCargoPreset(presetIdx) {
    const preset = SHIP_CARGO_PRESETS[presetIdx];
    if (!preset) return;
    const d = this._activeDeal();
    d.wantLots = d.wantLots || [];
    const dup = d.wantLots.find(x => x.isCargo && x.presetIdx === presetIdx);
    if (dup) {
      dup.qty = (Number(dup.qty) || 1) + 1;
    } else {
      const ps = preset.system || {};
      d.wantLots.push({
        id: nextId(), presetIdx, name: preset.name, description: ps.description || "",
        cargoType: ps.cargoType, isCargo: true, lc: ps.lc || 1, qty: 1,
        rarity: ps.rarity ?? 0, rarityManual: true, quality: ps.quality || "common",
        xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes), archeotech: Boolean(ps.archeotech),
        contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
      });
    }
    d.lastOutcome = null;
    this._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
    this.render();
  }

  _addServiceLot(side, serviceKey) {
    const srv = TRADE_SERVICE_BY_KEY[serviceKey];
    if (!srv) return;
    const d = this._activeDeal();
    const key = side === "offer" ? "offerLots" : "wantLots";
    d[key] = d[key] || [];
    const dup = d[key].find(x => x.kind === "service" && x.serviceKey === serviceKey);
    if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
    else d[key].push({ id: nextId(), kind: "service", serviceKey: srv.key, name: srv.label, category: srv.category, unitValue: srv.value, qty: 1 });
    d.lastOutcome = null;
    this._persistDeal(d, { [key]: d[key], lastOutcome: null });
    this.render();
  }

  _addCustomOffer(el) {
    const st = this.tradeState;
    const d = this._activeDeal();
    const nm = String(el.querySelector("[data-tx-input='offerCustomName']")?.value || st.offerCustomName || "Предмет").trim();
    const ocRaw = Number(el.querySelector("[data-tx-field='offerCustomOc']")?.value);
    st.offerCustomName = nm;
    const lot = {
      id: nextId(), name: nm, isCargo: false, scale: "single",
      qty: Math.max(1, Number(st.offerCustomQty) || 1),
      rarity: Number(st.offerCustomRarity) || 0, rarityManual: true, quality: st.offerCustomQuality || "common"
    };
    if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
    st.offerCustomOc = "";
    d.offerLots = [...(d.offerLots || []), lot];
    d.lastOutcome = null;
    this._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    this.render();
  }

  _addCustomWant(el) {
    const st = this.tradeState;
    const d = this._activeDeal();
    const nm = String(el.querySelector("[data-tx-input='wantName']")?.value || st.wantName || "Снаряжение").trim();
    const ocRaw = Number(el.querySelector("[data-tx-field='wantCustomOc']")?.value);
    st.wantName = nm;
    const lot = {
      id: nextId(), name: nm, isCargo: false,
      scale: st.wantScale || "single", qty: Math.max(1, Number(st.wantQty) || 1),
      rarity: Number(st.wantRarity) || 0, rarityManual: true, quality: st.wantQuality || "common"
    };
    if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
    st.wantCustomOc = "";
    d.wantLots = [...(d.wantLots || []), lot];
    d.lastOutcome = null;
    this._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
    this.render();
  }

  async _rollHaggle() {
    const ctx = await this._prepareContext();
    const { deal, playerTarget, brokerTarget, negName } = ctx;
    const d = this._activeDeal();
    if (!deal.wantItems.length && !deal.offerItems.length && !deal.offerBonusOc && !deal.wantBonusOc) {
      return ui.notifications.warn("Добавьте позиции в чаши «Отдаём» и «Получаем» перед торгом.");
    }
    const rP = await new Roll("1d100").evaluate();
    const rB = await new Roll("1d100").evaluate();
    const out = resolveHaggleOutcome({
      tactic: d.tactic || "commerce",
      playerRoll: rP.total, playerTarget,
      brokerRoll: rB.total, brokerTarget,
      deal
    });
    d.lastOutcome = { ...out, playerRoll: rP.total, playerTarget, brokerRoll: rB.total, brokerTarget };
    d.status = out.verdict === "accepted" ? "agreed" : "haggling";
    await this._persistDeal(d, { lastOutcome: d.lastOutcome, status: d.status });
    this.render();

    const toneCls = out.verdict === "accepted" ? "roll-success" : "roll-failure";
    const repTxt = out.repDelta ? ` · Отношение: <b>${out.repDelta > 0 ? `+${out.repDelta}` : out.repDelta}</b>` : "";
    const offerList = deal.offerItems.map(i => `${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)`).join(", ") || "—";
    const wantList = deal.wantItems.map(i => `${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)`).join(", ") || "—";

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._negotiatorActor(d) || this._shipActor(d) }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">⚖ Обмен и Торг — ${esc(deal.market.short)}</div>
        <div class="roll-threshold">Переговорщик: <b>${esc(negName)}</b> (${esc(out.tactic.short)}) · Покрытие чаш: <b>${deal.coveragePct}%</b> (${esc(fmtOc(deal.offerEffective))} / ${esc(fmtOc(deal.wantEffective))} ОЦ)</div>
        <div class="roll-threshold" style="font-size:.86em;"><b>Отдаём:</b> ${offerList}<br/><b>Получаем:</b> ${wantList}</div>
        <div class="roll-dice">Переговорщик: <b>${rP.total}</b> против <b>${playerTarget}</b> (${out.playerRes.success ? `${out.playerRes.deg} СУ` : `${out.playerRes.deg} СП`}) · Брокер: <b>${rB.total}</b> против <b>${brokerTarget}</b> (${out.brokerRes.success ? `${out.brokerRes.deg} СУ` : `${out.brokerRes.deg} СП`})</div>
        <div class="roll-outcome"><span class="${toneCls}">${esc(out.verdictLabel)}</span>${repTxt}</div>
        <div class="roll-threshold" style="font-size:.86em;">${esc(out.note)}${out.remainingShortfall ? ` Остаток к доплате: <b>${esc(fmtOc(out.remainingShortfall))} ОЦ</b>.` : ""}</div>
      </div>`,
      rolls: [rP, rB],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _rollComplication() {
    const r = await new Roll("1d10").evaluate();
    const row = TRADE_COMPLICATIONS[Math.max(0, Math.min(9, r.total - 1))] || TRADE_COMPLICATIONS[0];
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._shipActor() }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">🎲 Осложнение сделки (1d10 = ${r.total})</div>
        <div class="roll-outcome"><span class="roll-failure">${esc(row.title)}</span></div>
        <div class="roll-threshold">${esc(row.text)}</div>
      </div>`,
      rolls: [r],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _rollRequisition() {
    const ctx = await this._prepareContext();
    const { reqCalc, negName, deal } = ctx;
    if (!reqCalc.access.allowed) return ui.notifications.warn(reqCalc.access.label);
    const r = await new Roll("1d100").evaluate();
    const ev = evalTest(r.total, reqCalc.target);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._negotiatorActor() }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">📜 Тест Реквизиции — ${esc(deal.market.short)}</div>
        <div class="roll-threshold">${esc(negName)} · ${esc(reqCalc.rarityRow.label)} · ${esc(reqCalc.quality.short)} · ${esc(reqCalc.scale.label)} → Порог <b>${reqCalc.target}</b></div>
        <div class="roll-dice">1d100: <b>${r.total}</b></div>
        <div class="roll-outcome">${ev.success
          ? `<span class="roll-success">Реквизиция одобрена (${ev.deg} СУ)</span>`
          : `<span class="roll-failure">Отказ в реквизиции (${ev.deg} СП)${this.tradeState.reqForged ? " — риск вскрытия фальшивых хартий!" : ""}</span>`}</div>
      </div>`,
      rolls: [r],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _commitDeal() {
    const d = this._activeDeal();
    const ship = this._shipActor(d);
    const pc = this._negotiatorActor(d);
    const recip = this._recipientActor(d);
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const canEditShip = Boolean(ship && (ship.isOwner || isGM));
    const canEditPc = Boolean(pc && (pc.isOwner || isGM));
    const canEditRecip = Boolean(recip && (recip.isOwner || isGM));
    if (!canEditShip && !canEditPc && !canEditRecip) {
      return ui.notifications.warn("Нет прав на изменение трюма корабля или инвентаря персонажей.");
    }
    const ctx = await this._prepareContext();
    const { deal } = ctx;
    if (!deal.offerItems.length && !deal.wantItems.length && !deal.offerBonusOc && !deal.wantBonusOc) return;

    const hasLibraryBuys = (d.wantLots || []).some(l => l.itemUuid);
    const hasInvOffers = (d.offerLots || []).some(l => l.actorItemId);
    const activeCurrencies = getActiveTradeCurrencies();
    const changeCur = deal.surplus > 0
      ? preferredMarketCurrency(deal.market, activeCurrencies, { preferTier: deal.surplus >= 60 ? "bullion" : "retail" })
      : null;
    const changeUnits = (changeCur && deal.surplus > 0)
      ? ocToCurrencyUnits(changeCur, deal.surplus, deal.market, { roundMode: "floor", currencies: activeCurrencies })
      : 0;
    const changeTargetIsShip = Boolean(changeCur?.tier === "bullion" && canEditShip && !canEditRecip) || Boolean(changeCur?.tier === "bullion" && canEditShip && deal.surplus >= 100);
    const canTakeChange = Boolean(changeCur && changeUnits > 0 && (canEditRecip || canEditShip));

    let takeChange = false;
    let confirmed = false;
    await new Promise((resolve) => {
      new WhDialog({
        title: `Закрыть сделку — ${deal.market.short}`,
        content: `<div class="tx-ed-form">
          <p style="margin:0;">Провести обмен?${canEditShip ? ` Трюм <b>${esc(ship.name)}</b> будет обновлён.` : ""}${hasLibraryBuys && canEditRecip ? ` Купленные предметы будут выданы персонажу <b>${esc(recip.name)}</b>.` : ""}${hasInvOffers && canEditPc ? ` Отданные личные предметы будут списаны у <b>${esc(pc.name)}</b>.` : ""}</p>
          <p style="margin:0;font-size:.88em;opacity:.85;">Отдаём: <b>${esc(fmtOc(deal.offerEffective))} ОЦ</b> · Получаем: <b>${esc(fmtOc(deal.wantEffective))} ОЦ</b>.</p>
          ${canTakeChange ? `<label class="tx-chk" style="padding:4px 0;"><input type="checkbox" name="takeChange" checked/> Забрать сдачу (<b>+${esc(fmtOc(deal.surplus))} ОЦ → ${esc(formatCurrencyAmount(changeCur, changeUnits))}</b>) в ${changeTargetIsShip ? `Казну (${esc(ship.name)})` : `Кошелёк (${esc(recip?.name || pc?.name || "получателя")})`}</label>` : ""}
        </div>`,
        buttons: {
          ok: {
            label: "Провести обмен",
            default: true,
            callback: (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              takeChange = Boolean(canTakeChange && root?.querySelector("[name='takeChange']")?.checked);
              confirmed = true;
              resolve();
            }
          },
          cancel: { label: "Отмена", callback: () => resolve() }
        },
        close: () => resolve()
      }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 470 }).render(true);
    });
    if (!confirmed) return;

    // Списываем отданную валюту из кошелька переговорщика и/или казны корабля
    const pcWalletDelta = {};
    const shipWalletDelta = {};
    const recipWalletDelta = {};
    for (const lot of (d.offerLots || [])) {
      if (lot.kind !== "currency" || !lot.currencyKey) continue;
      const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
      if (lot.walletSource === "ship") shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) - q;
      else pcWalletDelta[lot.currencyKey] = (pcWalletDelta[lot.currencyKey] || 0) - q;
    }

    if (canEditShip) {
      const toDelete = [];
      const toUpdate = [];
      for (const lot of (d.offerLots || [])) {
        if (!lot.shipItemId) continue;
        const it = ship.items.get(lot.shipItemId);
        if (!it) continue;
        const cur = Math.max(1, Number(it.system?.quantity) || 1);
        const take = Math.max(1, Number(lot.qty) || 1);
        if (take >= cur) toDelete.push(it.id);
        else toUpdate.push({ _id: it.id, "system.quantity": cur - take });
      }
      if (toUpdate.length) await ship.updateEmbeddedDocuments("Item", toUpdate);
      if (toDelete.length) await ship.deleteEmbeddedDocuments("Item", toDelete);
    }

    if (canEditPc) {
      const pcDel = [];
      const pcUpd = [];
      for (const lot of (d.offerLots || [])) {
        if (!lot.actorItemId) continue;
        const it = pc.items.get(lot.actorItemId);
        if (!it) continue;
        const cur = Number(it.system?.quantity);
        const take = Math.max(1, Number(lot.qty) || 1);
        if (Number.isFinite(cur) && cur > take) pcUpd.push({ _id: it.id, "system.quantity": cur - take });
        else pcDel.push(it.id);
      }
      if (pcUpd.length) await pc.updateEmbeddedDocuments("Item", pcUpd);
      if (pcDel.length) await pc.deleteEmbeddedDocuments("Item", pcDel);
    }

    const shipCreate = [];
    const recipCreate = [];
    const shipUpd = {};
    let addSupplies = 0, addHi = 0, addCp = 0;
    for (const lot of (d.wantLots || [])) {
      if (lot.kind === "currency" && lot.currencyKey) {
        const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
        if (lot.currencyTier === "bullion" && canEditShip && !canEditRecip) {
          shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) + q;
        } else if (lot.currencyTier === "bullion" && canEditShip && q >= 10) {
          shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) + q;
        } else if (canEditRecip) {
          recipWalletDelta[lot.currencyKey] = (recipWalletDelta[lot.currencyKey] || 0) + q;
        } else if (canEditShip) {
          shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) + q;
        }
      } else if (lot.isCargo && lot.presetIdx != null && SHIP_CARGO_PRESETS[lot.presetIdx]) {
        const preset = SHIP_CARGO_PRESETS[lot.presetIdx];
        shipCreate.push({
          name: preset.name, type: "cargo", img: preset.img,
          system: { ...foundry.utils.deepClone(preset.system), quantity: Math.max(1, Number(lot.qty) || 1), origin: `Обмен · ${deal.market.short}` }
        });
      } else if (lot.itemUuid) {
        const srcDoc = await fromUuid(lot.itemUuid).catch(() => null);
        if (srcDoc) {
          const baseObj = srcDoc.toObject();
          delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
          stampQualityOriginFlags(srcDoc, baseObj);
          if (baseObj.system && "quality" in baseObj.system && lot.quality) baseObj.system.quality = lot.quality;
          if (lot.qualityChoice) applyQualityChoiceSelection(baseObj, lot.qualityChoice);
          const q = Math.max(1, Number(lot.qty) || 1);
          if (srcDoc.type === "component") {
            for (let i = 0; i < Math.min(10, q); i++) shipCreate.push(foundry.utils.deepClone(baseObj));
          } else if (srcDoc.type === "cargo") {
            baseObj.system = { ...(baseObj.system || {}), quantity: q, origin: `Обмен · ${deal.market.short}` };
            shipCreate.push(baseObj);
          } else if (baseObj.system && "quantity" in baseObj.system) {
            baseObj.system.quantity = q;
            recipCreate.push(baseObj);
          } else {
            for (let i = 0; i < Math.min(10, q); i++) recipCreate.push(foundry.utils.deepClone(baseObj));
          }
        }
      } else if (lot.kind === "service") {
        const q = Math.max(1, Number(lot.qty) || 1);
        if (lot.serviceKey === "supplies_month") addSupplies += q;
        if (lot.serviceKey === "repair_light" || lot.serviceKey === "repair_heavy") addHi += q;
        if (lot.serviceKey === "crew_pack") addCp += q * 5;
      }
    }
    if (canEditShip && shipCreate.length) await ship.createEmbeddedDocuments("Item", shipCreate);
    if (canEditRecip && recipCreate.length) await recip.createEmbeddedDocuments("Item", recipCreate);
    if (canEditShip && Object.keys(shipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(shipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(ship.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await ship.update(wUpd);
    }
    if (canEditRecip && Object.keys(recipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(recipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(recip.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await recip.update(wUpd);
    }
    if (canEditShip) {
      if (addSupplies > 0) {
        const maxSup = Number(ship.system?.derived?.supplies?.max) || 6;
        shipUpd["system.supplies.value"] = Math.min(maxSup, (Number(ship.system?.supplies?.value) || 0) + addSupplies);
      }
      if (addHi > 0) {
        const maxHi = Number(ship.system?.derived?.hullIntegrityMax) || Number(ship.system?.hullIntegrity?.max) || 60;
        shipUpd["system.hullIntegrity.value"] = Math.min(maxHi, (Number(ship.system?.hullIntegrity?.value) || 0) + addHi);
      }
      if (addCp > 0) {
        const maxCp = Number(ship.system?.derived?.cpMax) || 100;
        shipUpd["system.crew.population"] = Math.min(maxCp, (Number(ship.system?.crew?.population) || 0) + addCp);
      }
      if (Object.keys(shipUpd).length) await ship.update(shipUpd);
    }

    // Начисляем сдачу валютой площадки (если отмечена галочка)
    if (takeChange && changeCur && changeUnits > 0) {
      if (changeTargetIsShip && canEditShip) {
        shipWalletDelta[changeCur.key] = (shipWalletDelta[changeCur.key] || 0) + changeUnits;
      } else if (canEditRecip) {
        recipWalletDelta[changeCur.key] = (recipWalletDelta[changeCur.key] || 0) + changeUnits;
      } else if (canEditShip) {
        shipWalletDelta[changeCur.key] = (shipWalletDelta[changeCur.key] || 0) + changeUnits;
      }
    }

    // Применяем изменения кошельков атомарно (учитывая случай pc === recip)
    if (pc && recip && pc.id === recip.id) {
      for (const [k, v] of Object.entries(recipWalletDelta)) {
        pcWalletDelta[k] = (pcWalletDelta[k] || 0) + v;
      }
      for (const k of Object.keys(recipWalletDelta)) delete recipWalletDelta[k];
    }
    const applyWalletMap = async (targetActor, deltaMap, canEdit) => {
      if (!targetActor || !canEdit || !Object.keys(deltaMap).length) return;
      const upd = {};
      for (const [k, delta] of Object.entries(deltaMap)) {
        if (!delta) continue;
        const cur = Math.max(0, Math.floor(Number(targetActor.system?.wallet?.[k]) || 0));
        upd[`system.wallet.${k}`] = Math.max(0, cur + delta);
      }
      if (Object.keys(upd).length) await targetActor.update(upd);
    };
    await applyWalletMap(pc, pcWalletDelta, canEditPc);
    await applyWalletMap(recip, recipWalletDelta, canEditRecip);
    await applyWalletMap(ship, shipWalletDelta, canEditShip);

    const changeNoteHtml = (takeChange && changeCur && changeUnits > 0)
      ? `<br/><b>Сдача:</b> ${esc(formatCurrencyAmount(changeCur, changeUnits))}`
      : "";

    const offSummary = deal.offerItems.map(i => `<li>${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)</li>`).join("") || "<li>—</li>";
    const wantSummary = deal.wantItems.map(i => `<li>${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)</li>`).join("") || "<li>—</li>";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: ship || pc }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">📦 Сделка закрыта — ${esc(deal.market.short)} (${esc(ship?.name || pc?.name || "Группа")})</div>
        <div class="roll-threshold"><b>Списано (${esc(fmtOc(deal.offerEffective))} ОЦ):</b><ul style="margin:3px 0;padding-left:16px;">${offSummary}</ul>
        <b>Получено (${esc(fmtOc(deal.wantEffective))} ОЦ${recipCreate.length && recip ? ` → ${esc(recip.name)}` : ""}):</b><ul style="margin:3px 0;padding-left:16px;">${wantSummary}</ul>${changeNoteHtml}</div>
      </div>`
    }, chatMode()));

    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "deal", market: deal.market.short,
      offer: deal.offerEffective, want: deal.wantEffective,
      summary: `${deal.offerItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"} ⇄ ${deal.wantItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"}`,
      actorName: pc?.name || ""
    });

    d.offerLots = []; d.wantLots = []; d.offerBonusOc = 0; d.wantBonusOc = 0; d.lastOutcome = null; d.status = "draft";
    await this._persistDeal(d, { offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0, lastOutcome: null, status: "draft" });
    ui.notifications.info(`Сделка на площадке «${deal.market.short}» проведена.${recipCreate.length && recip ? ` Выдано предметов (${recipCreate.length}) → «${recip.name}».` : ""}`);
    this.render();
  }
}

let _inst = null;
export function openTradeExchange(options = {}) {
  if (_inst && _inst.rendered) {
    _inst._loadFromWorld();
    if (options.tab === "contracts") {
      _inst.tradeState.tab = "deal";
      _inst.tradeState.activeKind = "contract";
      _inst.tradeState.contractEditMode = false;
    } else if (options.tab) {
      _inst.tradeState.tab = options.tab;
    }
    if (options.dealId && _inst.deals.some(d => d.id === options.dealId)) {
      _inst.activeDealId = options.dealId;
      if (!options.contractId && options.tab !== "contracts") _inst.tradeState.activeKind = "deal";
      writeSession(ACTIVE_DEAL_KEY, options.dealId);
    }
    if (options.contractId && _inst.contracts.some(c => c.id === options.contractId)) {
      _inst.activeContractId = options.contractId;
      _inst.tradeState.tab = "deal";
      _inst.tradeState.activeKind = "contract";
      _inst.tradeState.contractEditMode = false;
      writeSession(ACTIVE_CONTRACT_KEY, options.contractId);
    }
    if (options.shipId || options.marketKey) {
      const d = _inst._activeDeal();
      if (d) {
        if (options.shipId) d.shipId = options.shipId;
        if (options.marketKey) d.marketKey = options.marketKey;
      }
    }
    _inst.render({ force: true });
    _inst.bringToFront?.();
    return _inst;
  }
  _inst = new TradeExchangeApp(options);
  _inst.render({ force: true });
  return _inst;
}
