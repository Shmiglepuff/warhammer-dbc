// module/apps/trade-exchange.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БИРЖА И ОБМЕН 3.0 (Warhammer DBC · Общая многовкладочная Биржа, Контракты и Реквизиция).
//  Тонкий ApplicationV2-фасад над модулями ./trade/exchange-*.mjs и ./trade/store.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { getActiveTradeMarkets } from "./trade-market-editor.mjs";
import {
  createTradeDealTemplate,
  loadTradeDeals,
  loadTradeContracts,
  loadTradeHistory,
  upsertTradeDeal,
  patchTradeDeal,
  deleteTradeDeal,
  upsertTradeContract,
  patchTradeContract,
  broadcastTradeView,
  registerTradeRefresher,
  unregisterTradeRefresher,
  canEditTradeDeal,
  canEditTradeContract,
  canToggleContractMilestones
} from "./trade/store.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import {
  ACTIVE_DEAL_KEY,
  ACTIVE_CONTRACT_KEY,
  readSession,
  writeSession,
  listAvailableShips,
  listNegotiatorGroups,
  defaultWindowPos,
  loadArsenalCategory,
  buildHoldLots,
  buildInventoryLots
} from "./trade/exchange-helpers.mjs";
import { prepareTradeExchangeContext } from "./trade/exchange-context.mjs";
import { applyDomFilter, bindTradeExchangeEvents } from "./trade/exchange-events.mjs";
import {
  promptCustomPriceDialog,
  resolveChoiceSpecsForLots,
  promptQualityChoiceDialog,
  pickLotQualityChoice,
  openTradeLibrary
} from "./trade/exchange-quality.mjs";
import {
  editLotCustomPrice,
  autoBalanceFromHold,
  removeWorldCurrency,
  addCurrencyOffer,
  addCurrencyWant,
  autoBalanceFromWallet,
  quickBuyRetail,
  quickBuyArsenal,
  editMarket,
  removeWorldMarket,
  hideBuiltinMarket,
  addHoldItem,
  addInventoryItem,
  addArsenalItem,
  addWantCargoPreset,
  addServiceLot,
  addCustomOffer,
  addCustomWant
} from "./trade/exchange-lots.mjs";
import {
  handleContractAction,
  addContractMilestone,
  deleteContractMilestone,
  stepContractReward,
  deleteContractReward,
  editContractRewardPrice,
  removeContract,
  convertDealToContract,
  addContractToOffer,
  fulfillContract
} from "./trade/exchange-contracts.mjs";
import {
  rollHaggle,
  rollComplication,
  rollRequisition,
  commitDeal
} from "./trade/exchange-resolution.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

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

    this._busyCommit = false;
    this._busyFulfill = false;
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
    this._busyCommit = false;
    this._busyFulfill = false;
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

  _loadArsenalCategory(catKey) { return loadArsenalCategory(this._catCache, catKey); }
  _buildHoldLots(ship, market, activeMarkets, dealObj) { return buildHoldLots(ship, market, activeMarkets, dealObj, this.tradeState.offerHoldSort); }
  _buildInventoryLots(pc, market, activeMarkets, dealObj) { return buildInventoryLots(pc, market, activeMarkets, dealObj, this.tradeState.offerInvSort); }

  async _prepareContext() {
    return prepareTradeExchangeContext(this);
  }

  _applyDomFilter(el, scope, query) {
    return applyDomFilter(el, scope, query);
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

    bindTradeExchangeEvents(this, el);
  }

  // ── Управление общими вкладками сделок, окном и трансляцией ─────────────────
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

  // ── Делегирование в специализированные подмодули ./trade/exchange-*.mjs ─────
  _handleContractAction(act, el) { return handleContractAction(this, act, el); }
  _addContractMilestone(el) { return addContractMilestone(this, el); }
  _deleteContractMilestone(msId) { return deleteContractMilestone(this, msId); }
  _stepContractReward(rewId, step) { return stepContractReward(this, rewId, step); }
  _deleteContractReward(rewId) { return deleteContractReward(this, rewId); }
  _editContractRewardPrice(rewId) { return editContractRewardPrice(this, rewId); }
  _removeContract(cid) { return removeContract(this, cid); }
  _convertDealToContract() { return convertDealToContract(this); }
  _addContractToOffer(contractId) { return addContractToOffer(this, contractId); }
  _fulfillContract(c) { return fulfillContract(this, c); }

  _promptCustomPrice(lot) { return promptCustomPriceDialog(lot); }
  _resolveChoiceSpecsForLots(lots, pc = null) { return resolveChoiceSpecsForLots(lots, pc); }
  _promptQualityChoiceDialog(doc, quality, initialKeys = null, opts = {}) { return promptQualityChoiceDialog(doc, quality, initialKeys, opts); }
  _pickLotQualityChoice(opts) { return pickLotQualityChoice(this, opts); }
  _openTradeLibrary(side = "want", initialTab = "weapons") { return openTradeLibrary(this, side, initialTab); }

  _editLotCustomPrice(side, lotId) { return editLotCustomPrice(this, side, lotId); }
  _autoBalanceFromHold() { return autoBalanceFromHold(this); }
  _removeWorldCurrency(key) { return removeWorldCurrency(this, key); }
  _addCurrencyOffer(spec, el) { return addCurrencyOffer(this, spec, el); }
  _addCurrencyWant(curKey, el) { return addCurrencyWant(this, curKey, el); }
  _autoBalanceFromWallet() { return autoBalanceFromWallet(this); }
  _quickBuyRetail(presetKey) { return quickBuyRetail(this, presetKey); }
  _quickBuyArsenal(uuid) { return quickBuyArsenal(this, uuid); }
  _editMarket(existing) { return editMarket(this, existing); }
  _removeWorldMarket(key) { return removeWorldMarket(this, key); }
  _hideBuiltinMarket(key) { return hideBuiltinMarket(this, key); }
  _addHoldItem(itemId, addQty = 1, opts = {}) { return addHoldItem(this, itemId, addQty, opts); }
  _addInventoryItem(itemId, addQty = 1) { return addInventoryItem(this, itemId, addQty); }
  _addArsenalItem(uuid) { return addArsenalItem(this, uuid); }
  _addWantCargoPreset(presetIdx) { return addWantCargoPreset(this, presetIdx); }
  _addServiceLot(side, serviceKey) { return addServiceLot(this, side, serviceKey); }
  _addCustomOffer(el) { return addCustomOffer(this, el); }
  _addCustomWant(el) { return addCustomWant(this, el); }

  _rollHaggle() { return rollHaggle(this); }
  _rollComplication() { return rollComplication(this); }
  _rollRequisition() { return rollRequisition(this); }
  _commitDeal() { return commitDeal(this); }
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
