// module/apps/trade/exchange-events.mjs
// DOM-фильтрация и делегированная привязка событий (toggle, input, keydown, change, click) для Биржи.

import { resolveMarket } from "../../constants/trade-barter.mjs";
import { getActiveTradeMarkets, restoreAllHiddenMarkets } from "../trade-market-editor.mjs";
import { resolveCurrency } from "../../constants/trade-currencies.mjs";
import {
  getActiveTradeCurrencies,
  toggleHideBuiltinCurrency,
  restoreAllHiddenCurrencies,
  openCurrencyEditorDialog
} from "../trade-currency-editor.mjs";
import {
  openWalletAdjustDialog,
  openPocketSpendDialog,
  openMoneyChangerDialog
} from "./wallet-ui.mjs";
import { ACTIVE_DEAL_KEY, ACTIVE_CONTRACT_KEY, writeSession } from "./exchange-helpers.mjs";
import { setTradeDealReadiness } from "./store.mjs";

export function applyDomFilter(el, scope, query) {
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
  if (emptyEl) emptyEl.hidden = !q || shown > 0;
}

export function bindTradeExchangeEvents(app, el) {
  if (el.dataset.txDelegated === "1") return;
  el.dataset.txDelegated = "1";

  el.addEventListener("toggle", (ev) => {
    const det = ev.target;
    if (!det?.dataset?.txFold) return;
    if (det.dataset.txFold === "opts") app.tradeState.optsFoldOpen = Boolean(det.open);
    if (det.dataset.txFold === "mods") app.tradeState.modsFoldOpen = Boolean(det.open);
    if (det.dataset.txFold === "hist") app.tradeState.histFoldOpen = Boolean(det.open);
  }, true);

  el.addEventListener("input", (ev) => {
    const inp = ev.target?.closest?.("[data-tx-filter]");
    if (!inp || !el.contains(inp)) return;
    const scope = inp.dataset.txFilter;
    const val = inp.value || "";
    if (scope === "hold") app.tradeState.offerHoldQuery = val;
    if (scope === "inv") app.tradeState.offerInvQuery = val;
    if (scope === "arsenal") app.tradeState.wantCatQuery = val;
    if (scope === "cargo") app.tradeState.wantCargoQuery = val;
    if (scope === "contracts") app.tradeState.contractQuery = val;
    applyDomFilter(el, scope, val);
  });

  el.addEventListener("keydown", (ev) => {
    if (ev.isComposing) return;
    if (ev.key === "Enter") {
      if (ev.target?.matches?.("[data-ct-ms-input]")) {
        ev.preventDefault();
        app._addContractMilestone(el);
        return;
      }
      if (ev.target?.matches?.("[data-tx-deal-title]")) {
        ev.preventDefault();
        ev.target.blur();
        return;
      }
      if (ev.target?.matches?.("[data-ct-rew-name], [data-ct-rew-oc]")) {
        ev.preventDefault();
        app._handleContractAction("add-custom-rew", el);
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
      const d = app._activeDeal();
      d.title = String(dealTitleInp.value || "").trim().slice(0, 120);
      app._persistDeal(d, { title: d.title });
      app.render();
      return;
    }

    const ctField = ev.target?.closest?.("[data-ct-field]");
    if (ctField && el.contains(ctField)) {
      const c = app._activeContract();
      if (!c) return;
      const f = ctField.dataset.ctField;
      const val = ["workValueOc", "advanceOc"].includes(f) ? Math.max(0, Math.round(Number(ctField.value) || 0)) : ctField.value;
      c[f] = val;
      app._persistContract(c, { [f]: val });
      app.render();
      return;
    }

    const msToggle = ev.target?.closest?.("[data-ct-ms-toggle]");
    if (msToggle && el.contains(msToggle)) {
      const c = app._activeContract();
      if (!c) return;
      const msId = msToggle.dataset.ctMsToggle;
      const nextMs = (c.milestones || []).map(m => m.id === msId ? { ...m, done: Boolean(msToggle.checked) } : m);
      c.milestones = nextMs;
      const allDone = nextMs.length > 0 && nextMs.every(m => m.done);
      const patch = { milestones: nextMs };
      if (allDone && c.status === "active") { c.status = "ready"; patch.status = "ready"; }
      app._persistContract(c, patch);
      app.render();
      return;
    }

    const ctRewQual = ev.target?.closest?.("[data-ct-rew-qual]");
    if (ctRewQual && el.contains(ctRewQual)) {
      const c = app._activeContract();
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
      app._persistContract(c, { rewardItems: nextRew });
      app.render();
      return;
    }

    const qSel = ev.target?.closest?.("[data-lot-qual]");
    if (qSel && el.contains(qSel)) {
      const d = app._activeDeal();
      const key = qSel.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
      const item = (d[key] || []).find(x => x.id === qSel.dataset.lotId);
      if (item) {
        item.quality = qSel.value || "common";
        delete item.qualityChoice;
        d.lastOutcome = null;
        app._persistDeal(d, { [key]: d[key], lastOutcome: null });
        app.render();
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
      const d = app._activeDeal();
      const numFields = new Set(["relation", "burnInf", "extraMod", "brokerMod", "offerBonusOc", "wantBonusOc"]);
      const nextVal = numFields.has(f) ? (Number(val) || 0) : val;
      d[f] = nextVal;
      const patch = { [f]: nextVal };
      if (f === "shipId") { d.offerLots = (d.offerLots || []).filter(l => !l.shipItemId); patch.offerLots = d.offerLots; }
      if (f === "negotiatorId") { d.offerLots = (d.offerLots || []).filter(l => !l.actorItemId); patch.offerLots = d.offerLots; }
      if (["marketKey", "shipId", "negotiatorId", "relation", "tactic", "offerBonusOc", "wantBonusOc"].includes(f)) {
        d.lastOutcome = null; patch.lastOutcome = null;
      }
      if (["marketKey", "relation", "offerBonusOc", "wantBonusOc"].includes(f)) {
        d.playerReady = false; d.gmApproved = false;
      }
      app._persistDeal(d, patch);
      app.render();
      return;
    }

    // Локальные настройки интерфейса
    if (["wantRarity", "wantQty", "offerCustomRarity", "offerCustomQty", "reqRarity", "reqExtraMod"].includes(f)) {
      app.tradeState[f] = Number(val) || 0;
    } else {
      app.tradeState[f] = val;
    }
    app.render();
  });

  el.addEventListener("click", (ev) => {
    // Переключение карточки сделки / контракта в рейках
    const delDealBtn = ev.target?.closest?.("[data-deal-del]");
    if (delDealBtn && el.contains(delDealBtn)) {
      ev.stopPropagation();
      app._removeDeal(delDealBtn.dataset.dealDel);
      return;
    }
    const dealCard = ev.target?.closest?.("[data-deal-pick]");
    if (dealCard && el.contains(dealCard)) {
      app.activeDealId = dealCard.dataset.dealPick;
      app.tradeState.activeKind = "deal";
      app.tradeState.contractEditMode = false;
      writeSession(ACTIVE_DEAL_KEY, app.activeDealId);
      app.render();
      return;
    }

    const delCtBtn = ev.target?.closest?.("[data-ct-del]");
    if (delCtBtn && el.contains(delCtBtn)) {
      ev.stopPropagation();
      app._removeContract(delCtBtn.dataset.ctDel);
      return;
    }
    const ctCard = ev.target?.closest?.("[data-ct-pick]");
    if (ctCard && el.contains(ctCard)) {
      app.activeContractId = ctCard.dataset.ctPick;
      app.tradeState.activeKind = "contract";
      app.tradeState.contractEditMode = false;
      writeSession(ACTIVE_CONTRACT_KEY, app.activeContractId);
      app.render();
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

    if (btn.dataset.txTab) { app.tradeState.tab = btn.dataset.txTab; app.render(); return; }
    if (btn.dataset.railFilter) { app.tradeState.railFilter = btn.dataset.railFilter; app.render(); return; }
    if (btn.dataset.offerSrc) { app.tradeState.offerSrc = btn.dataset.offerSrc; app.render(); return; }
    if (btn.dataset.wantSrc) { app.tradeState.wantSrc = btn.dataset.wantSrc; app.render(); return; }
    if (btn.dataset.wantCat) { app.tradeState.wantCatKey = btn.dataset.wantCat; app.render(); return; }
    if (btn.dataset.ctFilter) { app.tradeState.contractFilter = btn.dataset.ctFilter; app.render(); return; }

    // Действия вкладки Контрактов
    if (btn.dataset.ctAct) { app._handleContractAction(btn.dataset.ctAct, el); return; }
    if (btn.dataset.ctMsDel) { app._deleteContractMilestone(btn.dataset.ctMsDel); return; }
    if (btn.dataset.ctRewStep) { app._stepContractReward(btn.dataset.ctRewId, Number(btn.dataset.ctRewStep)); return; }
    if (btn.dataset.ctRewPrice) { app._editContractRewardPrice(btn.dataset.ctRewPrice); return; }
    if (btn.dataset.ctRewQchoice) { app._pickLotQualityChoice({ scope: "contract", lotId: btn.dataset.ctRewQchoice }); return; }
    if (btn.dataset.ctRewDel) { app._deleteContractReward(btn.dataset.ctRewDel); return; }

    if (btn.dataset.pickMarket) {
      const d = app._activeDeal();
      d.marketKey = btn.dataset.pickMarket;
      d.lastOutcome = null;
      app.tradeState.tab = "deal";
      app._persistDeal(d, { marketKey: d.marketKey, lastOutcome: null });
      app.render();
      return;
    }
    if (btn.dataset.txAddMarket) { app._editMarket(null); return; }
    if (btn.dataset.editMarket) { app._editMarket(resolveMarket(btn.dataset.editMarket, getActiveTradeMarkets())); return; }
    if (btn.dataset.delMarket) { app._removeWorldMarket(btn.dataset.delMarket); return; }
    if (btn.dataset.hideMarket) { app._hideBuiltinMarket(btn.dataset.hideMarket); return; }
    if (btn.dataset.txRestoreMarkets) { restoreAllHiddenMarkets().then(() => app.render()); return; }

    if (btn.dataset.txAddCurrency) { openCurrencyEditorDialog(null).then(() => app.render()); return; }
    if (btn.dataset.editCurrency) { openCurrencyEditorDialog(resolveCurrency(btn.dataset.editCurrency, getActiveTradeCurrencies())).then(() => app.render()); return; }
    if (btn.dataset.delCurrency) { app._removeWorldCurrency(btn.dataset.delCurrency); return; }
    if (btn.dataset.hideCurrency) { toggleHideBuiltinCurrency(btn.dataset.hideCurrency, true).then(() => app.render()); return; }
    if (btn.dataset.txRestoreCurrencies) { restoreAllHiddenCurrencies().then(() => app.render()); return; }

    if (btn.dataset.addCurOffer) { app._addCurrencyOffer(btn.dataset.addCurOffer, el); return; }
    if (btn.dataset.addCurWant) { app._addCurrencyWant(btn.dataset.addCurWant, el); return; }
    if (btn.dataset.quickRetail) { app._quickBuyRetail(btn.dataset.quickRetail); return; }
    if (btn.dataset.quickArsenal) { app._quickBuyArsenal(btn.dataset.quickArsenal); return; }

    if (btn.dataset.addHold) { app._addHoldItem(btn.dataset.addHold, 1); return; }
    if (btn.dataset.addHoldAll) { app._addHoldItem(btn.dataset.addHoldAll, Infinity); return; }
    if (btn.dataset.addInv) { app._addInventoryItem(btn.dataset.addInv, 1); return; }
    if (btn.dataset.addInvAll) { app._addInventoryItem(btn.dataset.addInvAll, Infinity); return; }
    if (btn.dataset.addOfferService) { app._addServiceLot("offer", btn.dataset.addOfferService); return; }
    if (btn.dataset.addOfferContract) { app._addContractToOffer(btn.dataset.addOfferContract); return; }
    if (btn.dataset.txAddOfferCustom) { app._addCustomOffer(el); return; }

    if (btn.dataset.addArsenal) { app._addArsenalItem(btn.dataset.addArsenal); return; }
    if (btn.dataset.addWantCargo != null) { app._addWantCargoPreset(Number(btn.dataset.addWantCargo)); return; }
    if (btn.dataset.addWantService) { app._addServiceLot("want", btn.dataset.addWantService); return; }
    if (btn.dataset.txAddWantCustom) { app._addCustomWant(el); return; }

    if (btn.dataset.txLib) { app._openTradeLibrary("want", btn.dataset.txLib); return; }
    if (btn.dataset.txOfferLib) { app._openTradeLibrary("offer", btn.dataset.txOfferLib); return; }

    if (btn.dataset.lotPrice) { app._editLotCustomPrice(btn.dataset.lotSide, btn.dataset.lotId); return; }
    if (btn.dataset.lotQchoice) { app._pickLotQualityChoice({ scope: "deal", side: btn.dataset.lotSide, lotId: btn.dataset.lotId }); return; }
    if (btn.dataset.lotStep) {
      const d = app._activeDeal();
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
      app._persistDeal(d, { [key]: d[key], lastOutcome: null });
      app.render();
      return;
    }
    if (btn.dataset.lotDel) {
      const d = app._activeDeal();
      const key = btn.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
      d[key] = (d[key] || []).filter(x => x.id !== btn.dataset.lotId);
      d.lastOutcome = null;
      app._persistDeal(d, { [key]: d[key], lastOutcome: null });
      app.render();
      return;
    }
    if (btn.dataset.txClearSide) {
      const d = app._activeDeal();
      const key = btn.dataset.txClearSide === "offer" ? "offerLots" : "wantLots";
      d[key] = [];
      d.lastOutcome = null;
      app._persistDeal(d, { [key]: [], lastOutcome: null });
      app.render();
      return;
    }

    const act = btn.dataset.txAct;
    if (act === "toggle-high") { app.tradeState.offerHighOnly = !app.tradeState.offerHighOnly; app.render(); return; }
    if (act === "toggle-rail") { app.tradeState.railCollapsed = !app.tradeState.railCollapsed; app.render(); return; }
    if (act === "expand") { app._toggleExpand(); return; }
    if (act === "open-loot-stash") { game.warhammerDBC?.openLootAcquisition?.(); return; }
    if (act === "new-deal") { app._createNewDeal(); return; }
    if (act === "broadcast") { app._broadcastCurrentView(); return; }
    if (act === "toggle-deal-hidden") {
      const d = app._activeDeal();
      d.gmHidden = !d.gmHidden;
      app._persistDeal(d, { gmHidden: d.gmHidden });
      app.render();
      return;
    }
    if (act === "toggle-deal-lock") {
      const d = app._activeDeal();
      d.allowPlayerEdit = d.allowPlayerEdit === false;
      app._persistDeal(d, { allowPlayerEdit: d.allowPlayerEdit });
      app.render();
      return;
    }
    if (act === "toggle-player-ready") {
      const d = app._activeDeal();
      const nextVal = !d.playerReady;
      d.playerReady = nextVal;
      if (d._draft) {
        app._persistDeal(d).then(() => app.render());
      } else {
        app.render();
        setTradeDealReadiness(d.id, "player", nextVal).then(ok => {
          if (!ok) { app._loadFromWorld(); app.render(); }
        });
      }
      return;
    }
    if (act === "toggle-gm-approve") {
      if (!globalThis.game?.user?.isGM) return;
      const d = app._activeDeal();
      const nextVal = !d.gmApproved;
      d.gmApproved = nextVal;
      if (d._draft) {
        app._persistDeal(d).then(() => app.render());
      } else {
        app.render();
        setTradeDealReadiness(d.id, "gm", nextVal).then(ok => {
          if (!ok) { app._loadFromWorld(); app.render(); }
        });
      }
      return;
    }
    if (act === "deal-to-contract") { app._convertDealToContract(); return; }
    if (act === "autobalance") { app._autoBalanceFromHold(); return; }
    if (act === "autobalance-cash") { app._autoBalanceFromWallet(); return; }
    if (act === "wallet-edit-neg") { openWalletAdjustDialog(app._negotiatorActor()).then(() => app.render()); return; }
    if (act === "wallet-edit-ship") { openWalletAdjustDialog(app._shipActor()).then(() => app.render()); return; }
    if (act === "pocket-spend") { openPocketSpendDialog(app._negotiatorActor(), { market: resolveMarket(app._activeDeal().marketKey, getActiveTradeMarkets()) }).then(() => app.render()); return; }
    if (act === "money-changer") {
      openMoneyChangerDialog({
        actor: app._negotiatorActor(),
        ship: app._shipActor(),
        market: resolveMarket(app._activeDeal().marketKey, getActiveTradeMarkets()),
        currencies: getActiveTradeCurrencies()
      }).then(() => app.render());
      return;
    }
    if (act === "clear") {
      const d = app._activeDeal();
      d.offerLots = []; d.wantLots = []; d.offerBonusOc = 0; d.wantBonusOc = 0; d.lastOutcome = null;
      app._persistDeal(d, { offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0, lastOutcome: null });
      app.render();
      return;
    }
    if (act === "haggle") { app._rollHaggle(); return; }
    if (act === "complication") { app._rollComplication(); return; }
    if (act === "commit") { app._commitDeal(); return; }
    if (act === "req-roll") { app._rollRequisition(); }
  });
}
