// module/apps/trade/exchange-lots.mjs
// Операции с чашами лотов, валютой, автоподбором, быстрыми покупками и мировыми площадками/валютами.

import {
  TRADE_SERVICE_BY_KEY,
  TRADE_RELATIONS,
  resolveMarket,
  computeLotBaseValue,
  itemDocToTradeLot,
  marketDemandForLot,
  computeBarterDeal,
  suggestAutoBalanceOffer
} from "../../constants/trade-barter.mjs";
import {
  getActiveTradeMarkets,
  deleteWorldMarket,
  toggleHideBuiltinMarket,
  openMarketEditorDialog
} from "../trade-market-editor.mjs";
import {
  RETAIL_POCKET_PRESETS,
  readActorWallet,
  resolveCurrency,
  formatCurrencyAmount,
  formatCurrencyChatHtml,
  currencyRateForMarket,
  ocToCurrencyUnits,
  preferredMarketCurrency,
  suggestWalletTopUp
} from "../../constants/trade-currencies.mjs";
import {
  getActiveTradeCurrencies,
  deleteWorldCurrency
} from "../trade-currency-editor.mjs";
import { adjustActorWallet } from "./wallet-ui.mjs";
import { appendTradeHistory } from "./store.mjs";
import { fmtOc } from "./contracts-ui.mjs";
import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import {
  applyQualityChoiceSelection,
  buildQualityChoicePayload,
  resolveQualityChoiceSpec,
  stampQualityOriginFlags
} from "../../constants/quality.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { nextTradeLotId, actorInfTotal, actorAlignmentKey } from "./exchange-helpers.mjs";
import { promptCustomPriceDialog, promptQualityChoiceDialog } from "./exchange-quality.mjs";

export async function editLotCustomPrice(app, side, lotId) {
  const d = app._activeDeal();
  const key = side === "offer" ? "offerLots" : "wantLots";
  const lot = (d[key] || []).find(x => x.id === lotId);
  if (!lot) return;
  const applied = await promptCustomPriceDialog(lot);
  if (applied === null) return;
  if (applied === 0) delete lot.customUnitValue;
  else lot.customUnitValue = applied;
  d.lastOutcome = null;
  await app._persistDeal(d, { [key]: d[key], lastOutcome: null });
  app.render();
}

export async function autoBalanceFromHold(app) {
  const d = app._activeDeal();
  const activeMarkets = getActiveTradeMarkets();
  const ship = app._shipActor(d);
  const pc = app._negotiatorActor(d);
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
  const holdLots = app._buildHoldLots(ship, deal.market, activeMarkets, d);
  const suggestion = suggestAutoBalanceOffer({ holdLots, shortfall: deal.shortfall });
  if (!suggestion.picks.length) {
    return globalThis.ui?.notifications?.warn?.("В трюме нет доступного коммерческого груза для автоподбора.");
  }
  for (const p of suggestion.picks) {
    addHoldItem(app, p.id, p.qty, { silentSync: true });
  }
  d.lastOutcome = null;
  await app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  globalThis.ui?.notifications?.info?.(`Автоподбор добавил ${suggestion.picks.length} поз. из трюма (+${fmtOc(suggestion.totalAdded)} ОЦ).`);
  app.render();
}

export async function removeWorldCurrency(app, key) {
  const cur = resolveCurrency(key, getActiveTradeCurrencies());
  const ok = await WhDialog.confirm({
    title: cur.overridesBuiltin ? `Сбросить «${cur.short}»` : `Удалить валюту «${cur.short}»`,
    content: cur.overridesBuiltin
      ? `<p>Сбросить локальные правки валюты «<b>${esc(cur.name)}</b>» к базовым параметрам?</p>`
      : `<p>Удалить валюту «<b>${esc(cur.name)}</b>» из настроек этого мира?</p>`
  });
  if (!ok) return;
  await deleteWorldCurrency(key);
  app.render();
}

export function addCurrencyOffer(app, spec, el) {
  const parts = String(spec || "").split(":");
  const walletSource = parts[0] === "ship" ? "ship" : "actor";
  const curKey = parts[1] || "";
  const isAll = parts[2] === "all";
  const activeCurrencies = getActiveTradeCurrencies();
  const cur = resolveCurrency(curKey, activeCurrencies);
  if (!cur) return;

  const d = app._activeDeal();
  const holder = walletSource === "ship" ? app._shipActor(d) : app._negotiatorActor(d);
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
      id: nextTradeLotId(),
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
  app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  app.render();
}

export function addCurrencyWant(app, curKey, el) {
  const activeCurrencies = getActiveTradeCurrencies();
  const cur = resolveCurrency(curKey, activeCurrencies);
  if (!cur) return;
  const inp = el?.querySelector?.(`[data-wal-want-amt="${CSS.escape(cur.key)}"]`);
  const qty = Math.max(1, Math.min(5000000, Math.floor(Number(inp?.value) || (cur.tier === "bullion" ? 10 : 100))));
  const d = app._activeDeal();
  d.wantLots = d.wantLots || [];
  const existing = d.wantLots.find(l => l.kind === "currency" && l.currencyKey === cur.key);
  if (existing) {
    existing.qty = Math.min(5000000, (Number(existing.qty) || 0) + qty);
  } else {
    d.wantLots.push({
      id: nextTradeLotId(),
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
  app._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
  app.render();
}

export async function autoBalanceFromWallet(app) {
  const d = app._activeDeal();
  const activeMarkets = getActiveTradeMarkets();
  const activeCurrencies = getActiveTradeCurrencies();
  const ship = app._shipActor(d);
  const pc = app._negotiatorActor(d);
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
        id: nextTradeLotId(),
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
  await app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  const summary = plan.picks.map(p => formatCurrencyAmount(p.currency, p.units)).join(" + ");
  globalThis.ui?.notifications?.info?.(`Добавлено из кошелька/казны: ${summary} (+${fmtOc(plan.totalAddedOc)} ОЦ).`);
  app.render();
}

export async function quickBuyRetail(app, presetKey) {
  const preset = RETAIL_POCKET_PRESETS.find(p => p.key === presetKey);
  if (!preset) return;
  const d = app._activeDeal();
  const activeMarkets = getActiveTradeMarkets();
  const activeCurrencies = getActiveTradeCurrencies();
  const market = resolveMarket(d.marketKey, activeMarkets);
  const pc = app._negotiatorActor(d);
  const ship = app._shipActor(d);
  const isGM = Boolean(globalThis.game?.user?.isGM);

  const wNeg = readActorWallet(pc, activeCurrencies);
  const wShip = readActorWallet(ship, activeCurrencies);
  const canNeg = Boolean(pc && (pc.isOwner || isGM));
  const canShip = Boolean(ship && (ship.isOwner || isGM));
  const pickPayerAndCurrency = (ocPrice) => {
    const heldNeg = canNeg ? activeCurrencies.filter(c => (wNeg[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked) : [];
    const heldShip = canShip ? activeCurrencies.filter(c => (wShip[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked) : [];
    const affNeg = heldNeg.filter(c => (wNeg[c.key] || 0) >= ocToCurrencyUnits(c, ocPrice, market, { roundMode: "ceil", currencies: activeCurrencies }));
    if (affNeg.length) {
      const c = preferredMarketCurrency(market, affNeg, { preferTier: "retail" });
      return { cur: c, cost: ocToCurrencyUnits(c, ocPrice, market, { roundMode: "ceil", currencies: activeCurrencies }), payer: pc };
    }
    const affShip = heldShip.filter(c => (wShip[c.key] || 0) >= ocToCurrencyUnits(c, ocPrice, market, { roundMode: "ceil", currencies: activeCurrencies }));
    if (affShip.length) {
      const c = preferredMarketCurrency(market, affShip, { preferTier: "retail" });
      return { cur: c, cost: ocToCurrencyUnits(c, ocPrice, market, { roundMode: "ceil", currencies: activeCurrencies }), payer: ship };
    }
    const fallback = (heldNeg.length ? preferredMarketCurrency(market, heldNeg, { preferTier: "retail" }) : null)
      || (heldShip.length ? preferredMarketCurrency(market, heldShip, { preferTier: "retail" }) : null);
    if (!fallback) return { cur: null, cost: 0, payer: null };
    return { cur: fallback, cost: ocToCurrencyUnits(fallback, ocPrice, market, { roundMode: "ceil", currencies: activeCurrencies }), payer: null };
  };

  if (app._busyQuickBuy) return;
  app._busyQuickBuy = true;
  try {
    const { cur, cost, payer } = pickPayerAndCurrency(preset.oc);
    if (!cur) return globalThis.ui?.notifications?.warn?.("Нет принимаемой на этой площадке валюты в кошельке или казне.");
    if (!payer) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);

    const debited = await adjustActorWallet(payer, cur.key, -cost, { requireSufficient: true });
    if (!debited) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);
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
    app.render();
  } finally {
    app._busyQuickBuy = false;
  }
}

export async function quickBuyArsenal(app, uuid) {
  if (app._busyQuickBuy) return;
  app._busyQuickBuy = true;
  try {
    const d = app._activeDeal();
    const activeMarkets = getActiveTradeMarkets();
    const activeCurrencies = getActiveTradeCurrencies();
    const market = resolveMarket(d.marketKey, activeMarkets);
    const pc = app._negotiatorActor(d);
    const ship = app._shipActor(d);
    const recip = app._recipientActor(d);
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const entries = await app._loadArsenalCategory(app.tradeState.wantCatKey);
    const found = entries.find(e => e.uuid === uuid);
    const doc = found?.doc || await fromUuid(uuid).catch(() => null);
    if (!doc) return;

    const isShipItem = doc.type === "cargo" || doc.type === "component";
    const targetActor = isShipItem ? ship : recip;
    if (!targetActor || (!targetActor.isOwner && !isGM)) {
      return globalThis.ui?.notifications?.warn?.(
        isShipItem ? "Для покупки груза или узла нужен корабль с правами редактирования." : "Нет прав на выдачу предмета получателю."
      );
    }

    const qual = app.tradeState.wantCatQuality || "common";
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
    const heldNeg = canNeg ? activeCurrencies.filter(c => (wNeg[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked) : [];
    const heldShip = canShip ? activeCurrencies.filter(c => (wShip[c.key] || 0) > 0 && !currencyRateForMarket(c, market, activeCurrencies).blocked) : [];
    const affNeg = heldNeg.filter(c => (wNeg[c.key] || 0) >= ocToCurrencyUnits(c, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies }));
    const affShip = heldShip.filter(c => (wShip[c.key] || 0) >= ocToCurrencyUnits(c, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies }));
    let cur = null, cost = 0, payer = null;
    if (affNeg.length) {
      cur = preferredMarketCurrency(market, affNeg, { preferTier: "retail" });
      cost = ocToCurrencyUnits(cur, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies });
      payer = pc;
    } else if (affShip.length) {
      cur = preferredMarketCurrency(market, affShip, { preferTier: "retail" });
      cost = ocToCurrencyUnits(cur, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies });
      payer = ship;
    } else {
      cur = (heldNeg.length ? preferredMarketCurrency(market, heldNeg, { preferTier: "retail" }) : null)
        || (heldShip.length ? preferredMarketCurrency(market, heldShip, { preferTier: "retail" }) : null);
      if (cur) cost = ocToCurrencyUnits(cur, buyOc, market, { roundMode: "ceil", currencies: activeCurrencies });
    }
    if (!cur) return globalThis.ui?.notifications?.warn?.("Нет принимаемой валюты для быстрой покупки.");
    if (!payer) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);

    let chosenSpec = resolveQualityChoiceSpec(doc, qual);
    if (chosenSpec && !chosenSpec.complete) {
      const picked = await promptQualityChoiceDialog(doc, qual, chosenSpec.selected, {
        titlePrefix: "Выбор варианта перед покупкой"
      });
      if (!picked) return;
      chosenSpec = picked.spec;
    }

    const debited = await adjustActorWallet(payer, cur.key, -cost, { requireSufficient: true });
    if (!debited) return globalThis.ui?.notifications?.warn?.(`Недостаточно средств (нужно ${formatCurrencyAmount(cur, cost)}).`);
    const baseObj = doc.toObject();
    delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
    stampQualityOriginFlags(doc, baseObj);
    if (baseObj.system && "quality" in baseObj.system && qual) baseObj.system.quality = qual;
    if (chosenSpec?.selected?.length) applyQualityChoiceSelection(baseObj, chosenSpec, chosenSpec.selected);
    if (doc.type === "component") {
      baseObj.system = { ...(baseObj.system || {}), stored: true };
      if (baseObj.system.weapon && typeof baseObj.system.weapon === "object") {
        baseObj.system.weapon = { ...baseObj.system.weapon, arc: "" };
      }
    }
    await targetActor.createEmbeddedDocuments("Item", [baseObj]);

    const itemName = gearNameRu(doc.name) || doc.name;
    const choiceTag = chosenSpec?.summaryLabel ? ` (${chosenSpec.summaryLabel})` : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: payer }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${formatCurrencyChatHtml(cur, 0, { iconOnly: true })} Быстрая покупка — ${esc(market.short)}</div>
        <div class="roll-threshold"><b>${esc(payer.name)}</b> оплатил ${formatCurrencyChatHtml(cur, cost)} → <b>${esc(itemName)}${esc(choiceTag)}</b> выдан «${esc(targetActor.name)}»</div>
      </div>`
    }, chatMode()));
    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "deal", market: market.short,
      offer: buyOc, want: buyOc,
      summary: `${formatCurrencyAmount(cur, cost)} → ${itemName} (${targetActor.name})`,
      actorName: payer.name
    });
    globalThis.ui?.notifications?.info?.(`Куплено «${itemName}» за ${formatCurrencyAmount(cur, cost)} → ${targetActor.name}.`);
    app.render();
  } finally {
    app._busyQuickBuy = false;
  }
}

export async function editMarket(app, existing) {
  const saved = await openMarketEditorDialog(existing);
  if (!saved) return;
  const d = app._activeDeal();
  d.marketKey = saved.key;
  d.lastOutcome = null;
  await app._persistDeal(d, { marketKey: d.marketKey, lastOutcome: null });
  globalThis.ui?.notifications?.info?.(`Площадка «${saved.short}» сохранена для текущего мира.`);
  app.render();
}

export async function removeWorldMarket(app, key) {
  const m = resolveMarket(key, getActiveTradeMarkets());
  const ok = await WhDialog.confirm({
    title: m.overridesBuiltin ? `Сбросить «${m.short}»` : `Удалить площадку «${m.short}»`,
    content: m.overridesBuiltin
      ? `<p>Сбросить локальные правки для «<b>${esc(m.name)}</b>» к базовым значениям системы?</p>`
      : `<p>Удалить площадку «<b>${esc(m.name)}</b>» из настроек этого мира?</p>`
  });
  if (!ok) return;
  await deleteWorldMarket(key);
  app.render();
}

export async function hideBuiltinMarket(app, key) {
  const active = getActiveTradeMarkets();
  if (active.length <= 1) {
    return globalThis.ui?.notifications?.warn?.("Нельзя скрыть последнюю доступную торговую площадку.");
  }
  await toggleHideBuiltinMarket(key, true);
  app.render();
}

export function addHoldItem(app, itemId, addQty = 1, { silentSync = false } = {}) {
  const d = app._activeDeal();
  const ship = app._shipActor(d);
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
      id: nextTradeLotId(), shipItemId: it.id, name: it.name,
      description: s.description || "", cargoType: s.cargoType || "equipment",
      isCargo: true, lc: Math.max(1, Number(s.lc) || 1), qty: take, maxQty,
      rarity: Number(s.rarity ?? 0), rarityManual: s.rarityManual !== false, quality: s.quality || "common",
      xenos: Boolean(s.xenos), astartes: Boolean(s.astartes), archeotech: Boolean(s.archeotech),
      contraband: Boolean(s.contraband), heretical: Boolean(s.heretical)
    });
  }
  d.lastOutcome = null;
  if (!silentSync) {
    app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
    app.render();
  }
}

export function addInventoryItem(app, itemId, addQty = 1) {
  const d = app._activeDeal();
  const pc = app._negotiatorActor(d);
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
      id: nextTradeLotId(), maxQty, ...itemDocToTradeLot(it, { actorItemId: it.id, qty: take }),
      ...(effChoice ? { qualityChoice: effChoice } : {})
    });
  }
  d.lastOutcome = null;
  app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  app.render();
}

export async function addArsenalItem(app, uuid) {
  const d = app._activeDeal();
  const entries = await app._loadArsenalCategory(app.tradeState.wantCatKey);
  const found = entries.find(e => e.uuid === uuid);
  const doc = found?.doc || await fromUuid(uuid).catch(() => null);
  if (!doc) return;
  const qual = app.tradeState.wantCatQuality || "common";
  const spec = resolveQualityChoiceSpec(doc, qual);
  const effChoice = buildQualityChoicePayload(spec);
  const lot = {
    id: nextTradeLotId(), img: resolveSheetItemIcon(doc), ...itemDocToTradeLot(doc, { qualityOverride: qual, qty: 1 }),
    ...(effChoice ? { qualityChoice: effChoice } : {})
  };
  d.wantLots = d.wantLots || [];
  const sameChoice = (a, b) => JSON.stringify(a?.keys || []) === JSON.stringify(b?.keys || []);
  const dup = d.wantLots.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale && sameChoice(x.qualityChoice, lot.qualityChoice));
  if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
  else d.wantLots.push(lot);
  d.lastOutcome = null;
  await app._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
  app.render();
}

export function addWantCargoPreset(app, presetIdx) {
  const preset = SHIP_CARGO_PRESETS[presetIdx];
  if (!preset) return;
  const d = app._activeDeal();
  d.wantLots = d.wantLots || [];
  const dup = d.wantLots.find(x => x.isCargo && x.presetIdx === presetIdx);
  if (dup) {
    dup.qty = (Number(dup.qty) || 1) + 1;
  } else {
    const ps = preset.system || {};
    d.wantLots.push({
      id: nextTradeLotId(), presetIdx, name: preset.name, description: ps.description || "",
      cargoType: ps.cargoType, isCargo: true, lc: ps.lc || 1, qty: 1,
      rarity: ps.rarity ?? 0, rarityManual: true, quality: ps.quality || "common",
      xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes), archeotech: Boolean(ps.archeotech),
      contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
    });
  }
  d.lastOutcome = null;
  app._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
  app.render();
}

export function addServiceLot(app, side, serviceKey) {
  const srv = TRADE_SERVICE_BY_KEY[serviceKey];
  if (!srv) return;
  const d = app._activeDeal();
  const key = side === "offer" ? "offerLots" : "wantLots";
  d[key] = d[key] || [];
  const dup = d[key].find(x => x.kind === "service" && x.serviceKey === serviceKey);
  if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
  else d[key].push({ id: nextTradeLotId(), kind: "service", serviceKey: srv.key, name: srv.label, category: srv.category, unitValue: srv.value, qty: 1 });
  d.lastOutcome = null;
  app._persistDeal(d, { [key]: d[key], lastOutcome: null });
  app.render();
}

export function addCustomOffer(app, el) {
  const st = app.tradeState;
  const d = app._activeDeal();
  const nm = String(el.querySelector("[data-tx-input='offerCustomName']")?.value || st.offerCustomName || "Предмет").trim();
  const ocRaw = Number(el.querySelector("[data-tx-field='offerCustomOc']")?.value);
  st.offerCustomName = nm;
  const lot = {
    id: nextTradeLotId(), name: nm, isCargo: false, scale: "single",
    qty: Math.max(1, Number(st.offerCustomQty) || 1),
    rarity: Number(st.offerCustomRarity) || 0, rarityManual: true, quality: st.offerCustomQuality || "common"
  };
  if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
  st.offerCustomOc = "";
  d.offerLots = [...(d.offerLots || []), lot];
  d.lastOutcome = null;
  app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  app.render();
}

export function addCustomWant(app, el) {
  const st = app.tradeState;
  const d = app._activeDeal();
  const nm = String(el.querySelector("[data-tx-input='wantName']")?.value || st.wantName || "Снаряжение").trim();
  const ocRaw = Number(el.querySelector("[data-tx-field='wantCustomOc']")?.value);
  st.wantName = nm;
  const lot = {
    id: nextTradeLotId(), name: nm, isCargo: false,
    scale: st.wantScale || "single", qty: Math.max(1, Number(st.wantQty) || 1),
    rarity: Number(st.wantRarity) || 0, rarityManual: true, quality: st.wantQuality || "common"
  };
  if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
  st.wantCustomOc = "";
  d.wantLots = [...(d.wantLots || []), lot];
  d.lastOutcome = null;
  app._persistDeal(d, { wantLots: d.wantLots, lastOutcome: null });
  app.render();
}
