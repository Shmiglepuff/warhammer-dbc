// module/apps/trade/store-gm-exec.mjs
// Тяжёлые GM-исполнители Биржи (transferWallet, commitDeal, fulfillContract),
// вынесенные из store.mjs для компактности и строгой модульности (< 750 строк/файл).

import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import {
  MAX_TRADE_HISTORY,
  clampInt,
  safeStr,
  safeId,
  applyTradeDealPatch,
  applyTradeContractPatch,
  sanitizeTradeHistoryEntry
} from "./store-sanitize.mjs";

export async function execTransferWalletAsGM({ g, req, requester, isReqGM, notifyTradeRefresh }) {
  const fromId = safeId(req.fromActorId);
  const toId = safeId(req.toActorId);
  const curKey = safeId(req.currencyKey);
  const amount = clampInt(req.amount, 1, 5000000, 0);
  if (!fromId || !toId || fromId === toId || !curKey || amount <= 0) {
    return { ok: false, error: "Некорректные параметры перевода валюты." };
  }
  const fromActor = g.actors?.get?.(fromId);
  const toActor = g.actors?.get?.(toId);
  if (!fromActor || !toActor) return { ok: false, error: "Отправитель или получатель перевода не найден." };
  if (!["character", "ship"].includes(fromActor.type) || !["character", "ship"].includes(toActor.type)) {
    return { ok: false, error: "Переводы доступны только между персонажами и кораблями." };
  }
  if (!isReqGM && !hasOwnerPerm(fromActor, requester)) {
    return { ok: false, error: "Нет прав на списание средств с выбранного актёра." };
  }
  const curFrom = Math.max(0, Math.floor(Number(fromActor.system?.wallet?.[curKey]) || 0));
  if (curFrom < amount) return { ok: false, error: "Недостаточно средств для перевода." };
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
      const note = safeStr(String(req.note || "").trim(), 200, "");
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
  return { ok: true, error: "" };
}

export async function execCommitDealAsGM({
  g, NS, TRADE_DEALS_SETTING, TRADE_HISTORY_SETTING,
  req, requester, isReqGM, loadTradeDeals, loadTradeHistory, canEditTradeDeal, notifyTradeRefresh
}) {
  const did = safeId(req.dealId);
  if (!did) return { ok: false, error: "Не указана сделка для проведения." };
  const list = loadTradeDeals({ includeHidden: true });
  const idx = list.findIndex(d => d.id === did);
  if (idx < 0) return { ok: false, error: "Сделка не найдена." };
  const existing = list[idx];
  if (!canEditTradeDeal(existing, requester)) return { ok: false, error: "Нет прав на проведение этой сделки." };
  if (!(existing.offerLots?.length) && !(existing.wantLots?.length) && !existing.offerBonusOc && !existing.wantBonusOc) {
    return { ok: false, error: "Сделка уже пуста или была проведена ранее." };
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
  if (!isReqGM && computedDeal.balance < 0) {
    return { ok: false, error: "Баланс чаш отрицательный — для закрытия сделки с недостачей требуется ГМ." };
  }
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
    if (!reqAccess.hasAnyPartyPerm || !pcAllowed || !recipAllowed || !shipAllowed) {
      return { ok: false, error: "Нет прав на списание/выдачу активов выбранных участников сделки." };
    }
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
  if (!res.ok) return { ok: false, error: res.error || "Не удалось провести сделку." };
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
    offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0,
    lastOutcome: null, status: "draft", playerReady: false, gmApproved: false
  });
  if (cleared) {
    list[idx] = cleared;
    await g.settings.set(NS, TRADE_DEALS_SETTING, list);
  }
  notifyTradeRefresh();
  return { ok: true, error: "" };
}

export async function execFulfillContractAsGM({
  g, NS, TRADE_CONTRACTS_SETTING, TRADE_HISTORY_SETTING,
  req, requester, isReqGM, loadTradeContracts, loadTradeHistory, notifyTradeRefresh
}) {
  if (!isReqGM) return { ok: false, error: "Исполнять контракты может только Ведущий." };
  const cid = safeId(req.contractId);
  if (!cid) return { ok: false, error: "Не указан контракт." };
  const list = loadTradeContracts({ includeHidden: true });
  const idx = list.findIndex(c => c.id === cid);
  if (idx < 0) return { ok: false, error: "Контракт не найден." };
  const existing = list[idx];
  if (existing.status === "completed") return { ok: false, error: "Контракт уже был исполнен." };
  const ship = existing.shipId ? (g.actors?.get?.(existing.shipId) || null) : null;
  const recip = existing.recipientId ? (g.actors?.get?.(existing.recipientId) || null) : null;
  const [{ executeContractFulfill }, { computeContractTotals, postContractToChat }] = await Promise.all([
    import("./deal-commit.mjs"),
    import("./contracts-ui.mjs")
  ]);
  const res = await executeContractFulfill({ contract: existing, ship, recip, requester });
  if (!res.ok) return { ok: false, error: res.error || "Не удалось исполнить контракт." };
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
  return { ok: true, error: "" };
}
