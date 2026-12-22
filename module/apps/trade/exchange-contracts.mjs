// module/apps/trade/exchange-contracts.mjs
// Жизненный цикл Контрактов обмена («ты мне работу → я тебе предмет») и конвертация сделок.

import {
  resolveMarket,
  computeBarterDeal
} from "../../constants/trade-barter.mjs";
import { getActiveTradeMarkets } from "../trade-market-editor.mjs";
import { formatCurrencyAmount } from "../../constants/trade-currencies.mjs";
import {
  createTradeContractTemplate,
  upsertTradeContract,
  deleteTradeContract,
  appendTradeHistory,
  loadTradeContracts
} from "./store.mjs";
import {
  fmtOc,
  computeContractTotals,
  pickCargoPresetForContract,
  pickCurrencyRewardForContract,
  postContractToChat
} from "./contracts-ui.mjs";
import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { executeContractFulfill } from "./deal-commit.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  ACTIVE_CONTRACT_KEY,
  nextTradeLotId,
  writeSession,
  listAvailableShips,
  listNegotiatorGroups
} from "./exchange-helpers.mjs";
import { promptCustomPriceDialog } from "./exchange-quality.mjs";

export async function handleContractAction(app, act, el) {
  if (act === "new") {
    if (!globalThis.game?.user?.isGM) {
      return globalThis.ui?.notifications?.warn?.("Создавать контракты может только Ведущий.");
    }
    const curDeal = app._activeDeal();
    const fresh = createTradeContractTemplate({
      title: "Новый контракт",
      marketKey: curDeal?.marketKey || "",
      shipId: curDeal?.shipId || listAvailableShips()[0]?.id || "",
      recipientId: curDeal?.recipientId || curDeal?.negotiatorId || listNegotiatorGroups().flat[0]?.id || "",
      workValueOc: 0,
      createdBy: globalThis.game?.user?.id || ""
    });
    app.contracts.unshift(fresh);
    app.activeContractId = fresh.id;
    app.tradeState.activeKind = "contract";
    app.tradeState.contractEditMode = true;
    if (app.tradeState.railFilter === "deals") app.tradeState.railFilter = "all";
    writeSession(ACTIVE_CONTRACT_KEY, fresh.id);
    await upsertTradeContract(fresh);
    app.render();
    return;
  }

  const c = app._activeContract();
  if (!c) return;

  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (act === "edit-on") {
    if (!isGM) return;
    app.tradeState.contractEditMode = true;
    app.render();
    return;
  }
  if (act === "edit-off") {
    app.tradeState.contractEditMode = false;
    app.render();
    return;
  }
  if (act === "to-deal") {
    await addContractToOffer(app, c.id);
    app.tradeState.tab = "deal";
    app.tradeState.activeKind = "deal";
    app.tradeState.contractEditMode = false;
    app.render();
    return;
  }
  if (act === "chat") {
    await postContractToChat(c, { speakerActor: app._negotiatorActor() || app._shipActor() });
    return;
  }

  // Все нижеследующие действия по контракту разрешены только Ведущему
  if (!isGM) {
    return globalThis.ui?.notifications?.warn?.("Изменять и исполнять контракты может только Ведущий.");
  }
  if (act === "toggle-player-ms") {
    c.allowPlayerMilestones = !c.allowPlayerMilestones;
    await app._persistContract(c, { allowPlayerMilestones: c.allowPlayerMilestones });
    app.render();
    return;
  }
  if (act === "toggle-hidden") {
    c.gmHidden = !c.gmHidden;
    await app._persistContract(c, { gmHidden: c.gmHidden });
    app.render();
    return;
  }
  if (act === "add-ms") { addContractMilestone(app, el); return; }
  if (act === "pick-arsenal") { app._openTradeLibrary("contract", "weapons"); return; }
  if (act === "pick-currency") {
    const picked = await pickCurrencyRewardForContract();
    if (!picked) return;
    const { currency, amount, walletSource } = picked;
    const nextRew = [...(c.rewardItems || []), {
      id: nextTradeLotId(),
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
    await app._persistContract(c, { rewardItems: nextRew });
    app.render();
    return;
  }
  if (act === "pick-cargo") {
    const idx = await pickCargoPresetForContract();
    if (idx == null || !SHIP_CARGO_PRESETS[idx]) return;
    const p = SHIP_CARGO_PRESETS[idx];
    const ps = p.system || {};
    const nextRew = [...(c.rewardItems || []), {
      id: nextTradeLotId(), presetIdx: idx, name: p.name,
      img: resolveCargoIcon({ name: p.name, img: p.img, system: ps }),
      description: ps.description || "", cargoType: ps.cargoType || "equipment",
      isCargo: true, lc: ps.lc || 1, qty: 1, rarity: ps.rarity ?? 0, rarityManual: true,
      quality: ps.quality || "common", xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes),
      archeotech: Boolean(ps.archeotech), contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
    }];
    c.rewardItems = nextRew;
    await app._persistContract(c, { rewardItems: nextRew });
    app.render();
    return;
  }
  if (act === "add-custom-rew") {
    const nm = String(el.querySelector("[data-ct-rew-name]")?.value || "").trim();
    if (!nm) return globalThis.ui?.notifications?.warn?.("Укажите название награды.");
    const ocRaw = Number(el.querySelector("[data-ct-rew-oc]")?.value);
    const qty = Math.max(1, Math.round(Number(el.querySelector("[data-ct-rew-qty]")?.value) || 1));
    const lot = {
      id: nextTradeLotId(), name: nm, isCargo: false, scale: "single", qty,
      rarity: 0, rarityManual: true, quality: "common"
    };
    if (Number.isFinite(ocRaw) && ocRaw > 0) lot.customUnitValue = Math.round(ocRaw);
    c.rewardItems = [...(c.rewardItems || []), lot];
    await app._persistContract(c, { rewardItems: c.rewardItems });
    app.render();
    return;
  }
  if (act === "fulfill") { await fulfillContract(app, c); }
}

export async function addContractMilestone(app, el) {
  const c = app._activeContract();
  if (!c) return;
  const inp = el.querySelector("[data-ct-ms-input]");
  const text = String(inp?.value || "").trim();
  if (!text) return;
  const nextMs = [...(c.milestones || []), { id: `ms-${Date.now().toString(36)}`, text: text.slice(0, 200), done: false }];
  c.milestones = nextMs;
  if (inp) inp.value = "";
  await app._persistContract(c, { milestones: nextMs });
  app.render();
}

export async function deleteContractMilestone(app, msId) {
  const c = app._activeContract();
  if (!c) return;
  const nextMs = (c.milestones || []).filter(m => m.id !== msId);
  c.milestones = nextMs;
  await app._persistContract(c, { milestones: nextMs });
  app.render();
}

export async function stepContractReward(app, rewId, step) {
  const c = app._activeContract();
  if (!c) return;
  const nextRew = [];
  for (const r of (c.rewardItems || [])) {
    if (r.id !== rewId) { nextRew.push(r); continue; }
    const q = (Number(r.qty) || 1) + step;
    if (q > 0) nextRew.push({ ...r, qty: q });
  }
  c.rewardItems = nextRew;
  await app._persistContract(c, { rewardItems: nextRew });
  app.render();
}

export async function deleteContractReward(app, rewId) {
  const c = app._activeContract();
  if (!c) return;
  const nextRew = (c.rewardItems || []).filter(r => r.id !== rewId);
  c.rewardItems = nextRew;
  await app._persistContract(c, { rewardItems: nextRew });
  app.render();
}

export async function editContractRewardPrice(app, rewId) {
  const c = app._activeContract();
  if (!c) return;
  const lot = (c.rewardItems || []).find(r => r.id === rewId);
  if (!lot) return;
  const applied = await promptCustomPriceDialog(lot);
  if (applied === null) return;
  const nextRew = (c.rewardItems || []).map(r => {
    if (r.id !== rewId) return r;
    const copy = { ...r };
    if (applied === 0) delete copy.customUnitValue;
    else copy.customUnitValue = applied;
    return copy;
  });
  c.rewardItems = nextRew;
  await app._persistContract(c, { rewardItems: nextRew });
  app.render();
}

export async function removeContract(app, cid) {
  const target = app.contracts.find(c => c.id === cid);
  if (!target) return;
  const ok = await WhDialog.confirm({
    title: "Удалить контракт обмена",
    content: `<p>Удалить контракт «<b>${esc(target.title)}</b>» для всех игроков?</p>`
  });
  if (!ok) return;
  await deleteTradeContract(cid);
  app._loadFromWorld();
  if (!app.contracts.length && app.tradeState.activeKind === "contract") {
    app.tradeState.activeKind = "deal";
    app.tradeState.contractEditMode = false;
  }
  writeSession(ACTIVE_CONTRACT_KEY, app.activeContractId);
  app.render();
}

export async function convertDealToContract(app) {
  const d = app._activeDeal();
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
    rewardItems: (d.wantLots || []).map(w => ({ ...w, id: nextTradeLotId() })),
    createdBy: globalThis.game?.user?.id || ""
  });
  fresh.advanceOc = calc.offerEffective || 0;
  fresh.advanceNote = advNote;
  app.contracts.unshift(fresh);
  app.activeContractId = fresh.id;
  app.tradeState.tab = "deal";
  app.tradeState.activeKind = "contract";
  app.tradeState.contractEditMode = true;
  if (app.tradeState.railFilter === "deals") app.tradeState.railFilter = "all";
  writeSession(ACTIVE_CONTRACT_KEY, fresh.id);
  await upsertTradeContract(fresh);
  globalThis.ui?.notifications?.info?.(`Сделка оформлена в общий контракт «${fresh.title}».`);
  app.render();
}

export async function addContractToOffer(app, contractId) {
  const c = app.contracts.find(x => x.id === contractId);
  if (!c) return;
  const d = app._activeDeal();
  const t = computeContractTotals(c);
  if (t.workTotal <= 0) return;
  const dup = (d.offerLots || []).find(l => l.kind === "contract" && l.contractId === c.id);
  if (dup) {
    dup.unitValue = t.workTotal;
    dup.name = `Контракт: ${c.title}`;
  } else {
    d.offerLots = [...(d.offerLots || []), {
      id: nextTradeLotId(), kind: "contract", contractId: c.id,
      name: `Контракт: ${c.title}`, category: "obligation",
      unitValue: t.workTotal, qty: 1
    }];
  }
  d.lastOutcome = null;
  await app._persistDeal(d, { offerLots: d.offerLots, lastOutcome: null });
  app.render();
}

export async function fulfillContract(app, c) {
  if (app._busyFulfill) return;
  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (!isGM) {
    return globalThis.ui?.notifications?.warn?.("Исполнять контракты и выдавать награду может только Ведущий.");
  }
  if (c.status === "completed") {
    return globalThis.ui?.notifications?.warn?.("Этот контракт уже исполнен.");
  }
  const revision = value => JSON.stringify(value, (key, v) => key === "updatedAt" ? undefined : v);
  const snapshot = revision(c);
  app._busyFulfill = true;
  try {
    const ship = globalThis.game?.actors?.get?.(c.shipId) || listAvailableShips()[0] || null;
    const recip = globalThis.game?.actors?.get?.(c.recipientId) || app._recipientActor() || null;
    const t = computeContractTotals(c);

    const ok = await WhDialog.confirm({
      title: `Исполнить контракт — ${c.title}`,
      content: `<p>Отметить контракт <b>«${esc(c.title)}»</b> как исполненный и выдать обещанную награду (${esc(fmtOc(t.rewardTotal))} ОЦ)?</p>
        <p style="font-size:.88em;opacity:.85;">${recip ? `Личные предметы → <b>${esc(recip.name)}</b>.` : ""} ${ship ? `Грузы / узлы → <b>${esc(ship.name)}</b>.` : ""}</p>`
    });
    if (!ok) return;

    const fresh = loadTradeContracts({ includeHidden: true }).find(x => x.id === c.id);
    if (fresh?.status === "completed") {
      return globalThis.ui?.notifications?.warn?.("Этот контракт уже исполнен.");
    }
    if (!fresh || revision(fresh) !== snapshot || revision(c) !== snapshot) {
      app._loadFromWorld();
      app.render();
      return globalThis.ui?.notifications?.warn?.("Контракт изменён или удалён. Проверьте получателя и награду.");
    }
    const targetC = fresh;
    const res = await executeContractFulfill({ contract: targetC, ship, recip, requester: globalThis.game?.user });
    if (!res.ok) {
      globalThis.ui?.notifications?.warn?.(res.error || "Не удалось исполнить контракт.");
      return;
    }

    c.status = "completed";
    c.milestones = res.doneMilestones;
    await app._persistContract(c, { status: "completed", milestones: res.doneMilestones, completedAt: Date.now() });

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
    globalThis.ui?.notifications?.info?.(`Контракт «${c.title}» исполнен.${res.recipCreatedCount && recip ? ` Выдано предметов (${res.recipCreatedCount}) → «${recip.name}».` : ""}`);
    app.render();
  } finally {
    app._busyFulfill = false;
  }
}
