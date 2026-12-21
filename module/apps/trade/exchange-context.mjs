// module/apps/trade/exchange-context.mjs
// Сборка полного контекста рендера (_prepareContext) для окна «Биржа и Обмен 3.0».

import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { TRADE_SUBTEMPLATES, ensureTemplates } from "../../helpers/template-loader.mjs";
import {
  TRADE_RARITY_TABLE,
  TRADE_QUALITY,
  TRADE_SCALES,
  TRADE_SERVICES,
  TRADE_RELATIONS,
  TRADE_TACTICS,
  TRADE_COMPLICATIONS,
  DEMAND_CATEGORY_LABELS,
  resolveMarket,
  computeLotBaseValue,
  describeLotPricing,
  itemDocToTradeLot,
  marketDemandForLot,
  computeBarterDeal,
  computeRequisitionCheck
} from "../../constants/trade-barter.mjs";
import { getActiveTradeMarkets, hiddenBuiltinCount } from "../trade-market-editor.mjs";
import {
  RETAIL_POCKET_PRESETS,
  readActorWallet,
  resolveCurrencyIcon,
  formatCurrencyAmount,
  formatCurrencyRatio,
  formatOcDecimal,
  currencyRateForMarket,
  ocToCurrencyUnits,
  preferredMarketCurrency,
  suggestWalletTopUp
} from "../../constants/trade-currencies.mjs";
import { getActiveTradeCurrencies, hiddenBuiltinCurrencyCount } from "../trade-currency-editor.mjs";
import { canAdjustActorWallet } from "./wallet-ui.mjs";
import {
  registerTradeRefresher,
  canEditTradeDeal,
  canDeleteTradeDeal
} from "./store.mjs";
import {
  fmtOc,
  computeContractTotals,
  buildContractListVM,
  buildActiveContractVM
} from "./contracts-ui.mjs";
import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import {
  TX_CAT_META,
  ALIGN_LABELS,
  OFFER_SORT_OPTIONS,
  WANT_SORT_OPTIONS,
  SHIP_SUB_OPTIONS,
  CODEX_LEGEND,
  CODEX_FORMULA_STEPS,
  CODEX_BALANCES,
  CODEX_NOTES,
  sortTradeList,
  actorSkillTotal,
  actorInfTotal,
  actorAlignmentKey,
  listAvailableShips,
  listNegotiatorGroups,
  groupMarketsForSelect,
  fmtRarity
} from "./exchange-helpers.mjs";
import { resolveChoiceSpecsForLots } from "./exchange-quality.mjs";

function buildWalletAndRetailContext({
  pc, ship, recip, deal, activeCurrencies, activeDeal, isGM
}) {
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
    negWalletOc = Math.round((negWalletOc + aTotal * (Number(c.ocPerUnit) || 0.1)) * 10) / 10;
    if (aTotal > 0) {
      const defTake = deal.shortfall > 0 && !rate.blocked
        ? Math.min(aAvail, ocToCurrencyUnits(c, deal.shortfall, deal.market, { roundMode: "ceil", currencies: activeCurrencies }))
        : Math.min(aAvail, c.tier === "bullion" ? 5 : 100);
      negWalletRows.push({
        ...c, icon: resolveCurrencyIcon(c), ratio, rate, avail: aAvail, availFmt: formatCurrencyAmount(c, aAvail),
        defaultTake: Math.max(1, defTake || 1), canAdd: aAvail > 0 && !rate.blocked
      });
    }
    const sTotal = rawShipWallet[c.key] || 0;
    const sAvail = Math.max(0, sTotal - (inPanShipCur.get(c.key) || 0));
    availShipWallet[c.key] = sAvail;
    shipWalletOc = Math.round((shipWalletOc + sTotal * (Number(c.ocPerUnit) || 0.1)) * 10) / 10;
    if (sTotal > 0) {
      const defTake = deal.shortfall > 0 && !rate.blocked
        ? Math.min(sAvail, ocToCurrencyUnits(c, deal.shortfall, deal.market, { roundMode: "ceil", currencies: activeCurrencies }))
        : Math.min(sAvail, c.tier === "bullion" ? 10 : 200);
      shipWalletRows.push({
        ...c, icon: resolveCurrencyIcon(c), ratio, rate, avail: sAvail, availFmt: formatCurrencyAmount(c, sAvail),
        defaultTake: Math.max(1, defTake || 1), canAdd: sAvail > 0 && !rate.blocked
      });
    }
  }
  const canEditNegWallet = Boolean(pc && (pc.isOwner || isGM));
  const canEditShipWallet = Boolean(ship && (ship.isOwner || isGM));
  const canAdjustNegWallet = canAdjustActorWallet(pc);
  const canAdjustShipWallet = canAdjustActorWallet(ship);
  const canEditRecip = Boolean(recip && (recip.isOwner || isGM));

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
      ...c, icon: resolveCurrencyIcon(c), ratio: formatCurrencyRatio(c), rate,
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
      icon: resolveCurrencyIcon(c),
      ratio: formatCurrencyRatio(c),
      tierLabel: c.tier === "bullion" ? "Слиток / казна" : "Розница",
      rateHere: rate.blocked ? "не берут" : `×${rate.mult.toFixed(2)}`,
      canEdit: isGM,
      delTitle: c.overridesBuiltin ? "Сбросить правки к базовым параметрам" : "Удалить локальную валюту из мира"
    };
  });

  return {
    negWalletRows,
    shipWalletRows,
    negWalletOcFmt: formatOcDecimal(negWalletOc),
    shipWalletOcFmt: formatOcDecimal(shipWalletOc),
    canEditNegWallet,
    canEditShipWallet,
    canAdjustNegWallet,
    canAdjustShipWallet,
    canEditRecip,
    wantCurrencyRows,
    quickRetailCur,
    retailQuickRows,
    canCashTopUp: cashTopUpCheck.picks.length > 0,
    currenciesView,
    quickPayerFor
  };
}

export async function prepareTradeExchangeContext(app) {
  registerTradeRefresher(app._onWorldSync);
  await Promise.all([ensureStyle("trade"), ensureTemplates(TRADE_SUBTEMPLATES)]);

  const st = app.tradeState;
  const user = globalThis.game?.user;
  const isGM = Boolean(user?.isGM);
  const activeMarkets = getActiveTradeMarkets();
  const activeCurrencies = getActiveTradeCurrencies();
  const activeDeal = app._activeDeal();
  if (!activeMarkets.some(m => m.key === activeDeal.marketKey)) {
    activeDeal.marketKey = activeMarkets[0]?.key || "frontier_port";
  }

  const ships = listAvailableShips();
  const { groups: rawNegGroups, flat: pcs } = listNegotiatorGroups();
  const ship = app._shipActor(activeDeal);
  const pc = app._negotiatorActor(activeDeal);
  const recip = app._recipientActor(activeDeal);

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
  const isContractView = st.activeKind === "contract" && app.contracts.length > 0;

  const allChoiceLots = [
    ...(deal.offerItems || []),
    ...(deal.wantItems || []),
    ...(isContractView ? (app._activeContract()?.rewardItems || []) : [])
  ];
  const choiceSpecByLotId = await resolveChoiceSpecsForLots(allChoiceLots, pc);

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
  const dealsList = app.deals.map((d, idx) => {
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
      canDelete: app.deals.length > 1 && canDeleteTradeDeal(d, user)
    };
  });

  // Контракты обмена (в единой рейке + быстрый зачёт в «Отдаём»)
  const ctMeta = buildContractListVM(app.contracts, isContractView ? app.activeContractId : "", "all", user);
  const activeContractVM = isContractView
    ? buildActiveContractVM(app._activeContract(), {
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
  const contractOffers = app.contracts
    .filter(c => (c.status === "active" || c.status === "ready"))
    .map(c => {
      const t = computeContractTotals(c);
      return { id: c.id, title: c.title, counterparty: c.counterparty || "Контракт", workTotal: t.workTotal, workTotalFmt: fmtOc(t.workTotal) };
    })
    .filter(c => c.workTotal > 0);

  const allHoldLots = app._buildHoldLots(ship, deal.market, activeMarkets, activeDeal);
  const holdLots = st.offerHighOnly ? allHoldLots.filter(h => h.demand.mult >= 1.15 && h.canAdd) : allHoldLots;
  const invLots = app._buildInventoryLots(pc, deal.market, activeMarkets, activeDeal);

  const walletCtx = buildWalletAndRetailContext({
    pc, ship, recip, deal, activeCurrencies, activeDeal, isGM
  });

  const isShipCat = st.wantCatKey === "ship-components";
  const shipSub = st.wantShipSub || "modules";
  const recipFallbackName = recip?.name || pc?.name || "Переговорщик";
  let arsenalItems = [];
  let arsenalHiddenCap = 0;
  if (st.tab === "deal" && st.wantSrc === "arsenal") {
    const rawEntries = await app._loadArsenalCategory(st.wantCatKey);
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
      const qPay = (!dem.blocked && e.rarity <= 0 && buyUnit > 0 && buyUnit <= 40 && walletCtx.canEditRecip) ? walletCtx.quickPayerFor(buyUnit) : null;
      const canQuickBuy = Boolean(qPay?.holder);
      arsenalItems.push({
        uuid: e.uuid, name: e.name, img: e.img, chips: e.chips,
        rarityNum: e.rarity, rarityText: e.rarityText, pricingNote: describeLotPricing(unitLot),
        overCap, demand: dem, showDemand: Boolean(dem?.status && dem.status !== "norm"),
        buyUnit, buyUnitFmt: fmtOc(buyUnit), canAdd: !dem.blocked,
        canQuickBuy,
        quickBuyShort: canQuickBuy ? formatCurrencyAmount(walletCtx.quickRetailCur, qPay.cost) : "",
        quickBuyTip: canQuickBuy ? `Купить сразу за ${formatCurrencyAmount(walletCtx.quickRetailCur, qPay.cost)} (${qPay.label}) → ${recipFallbackName}` : "",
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

  const worldHistoryView = app.worldHistory.map(h => ({
    ...h, offerFmt: fmtOc(h.offer), wantFmt: fmtOc(h.want)
  }));

  return {
    st,
    isGM,
    canEditDeal,
    isContractView,
    railTotalCount: app.deals.length + app.contracts.length,
    showRailDeals: st.railFilter !== "contracts",
    showRailContracts: st.railFilter !== "deals",
    dealsCount: app.deals.length,
    dealsList,
    activeDealTitle: activeDeal.title || "",
    activeDealAutoTitle: `Сделка · ${deal.market.short}`,
    activeDealHidden: Boolean(activeDeal.gmHidden),
    activeDealPlayerEdit: activeDeal.allowPlayerEdit !== false,
    playerReady: Boolean(activeDeal.playerReady),
    gmApproved: Boolean(activeDeal.gmApproved),
    bothReady: Boolean(activeDeal.playerReady && activeDeal.gmApproved),
    canTogglePlayerReady: canEditDeal,
    canToggleGmApprove: isGM,
    activeOutcome: activeDeal.lastOutcome || null,
    activeOfferBonusOc: offB,
    activeWantBonusOc: wantB,
    hasBonusOc,
    dealBonusLabel: bonusParts.join(" · "),
    contractsTotal: app.contracts.length,
    activeContractsCount: ctMeta.activeCount,
    contractFilterOpts: ctMeta.filterOpts,
    contractsView: ctMeta.list,
    activeContract: activeContractVM,
    contractOffers,
    worldHistory: worldHistoryView,
    hiddenCount: hiddenBuiltinCount(),
    hiddenCurCount: hiddenBuiltinCurrencyCount(),
    currenciesView: walletCtx.currenciesView,
    negWalletRows: walletCtx.negWalletRows,
    shipWalletRows: walletCtx.shipWalletRows,
    negWalletOcFmt: walletCtx.negWalletOcFmt,
    shipWalletOcFmt: walletCtx.shipWalletOcFmt,
    canEditNegWallet: walletCtx.canEditNegWallet,
    canEditShipWallet: walletCtx.canEditShipWallet,
    canAdjustNegWallet: walletCtx.canAdjustNegWallet,
    canAdjustShipWallet: walletCtx.canAdjustShipWallet,
    wantCurrencyRows: walletCtx.wantCurrencyRows,
    quickRetailCur: walletCtx.quickRetailCur,
    retailQuickRows: walletCtx.retailQuickRows,
    canCashTopUp: walletCtx.canCashTopUp,
    ships: ships.map(s => ({ id: s.id, name: s.name, selected: s.id === effShipId, lcUsed: s.system?.derived?.lc?.used ?? 0, lcMax: s.system?.derived?.lc?.max ?? 0 })),
    negotiatorGroups,
    recipientGroups,
    hasNegotiators: pcs.length > 0,
    shipName: ship?.name || "— нет корабля —",
    negName: pc?.name || "Переговорщик",
    recipName: recipFallbackName,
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
    codexLegend: CODEX_LEGEND,
    codexFormula: {
      steps: CODEX_FORMULA_STEPS,
      qualities: Object.values(TRADE_QUALITY).map(q => ({
        short: q.short, label: q.label, multText: `×${q.mult}`,
        reqModSigned: q.reqMod > 0 ? `+${q.reqMod}` : (q.reqMod < 0 ? `−${Math.abs(q.reqMod)}` : "0")
      })),
      scales: Object.values(TRADE_SCALES).map(s => ({
        short: s.key === "single" ? "1 шт." : s.key === "pair" ? "2–3 шт." : s.key === "squad" ? "5–10 шт." : s.key === "platoon" ? "20–30 шт." : s.key === "company" ? "100 шт." : "Груз LC",
        label: s.label, multText: s.isCargo ? "по LC" : `×${s.mult}`,
        reqModSigned: s.reqMod > 0 ? `+${s.reqMod}` : (s.reqMod < 0 ? `−${Math.abs(s.reqMod)}` : "0")
      })),
      balances: CODEX_BALANCES,
      notes: CODEX_NOTES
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
