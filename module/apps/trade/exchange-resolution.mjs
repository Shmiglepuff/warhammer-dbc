// module/apps/trade/exchange-resolution.mjs
// Броски торга, осложнений, реквизиции и атомарное проведение сделки (трюм, инвентарь, кошельки, чат).

import {
  TRADE_COMPLICATIONS,
  resolveHaggleOutcome
} from "../../constants/trade-barter.mjs";
import {
  formatCurrencyAmount,
  ocToCurrencyUnits,
  preferredMarketCurrency
} from "../../constants/trade-currencies.mjs";
import { getActiveTradeCurrencies } from "../trade-currency-editor.mjs";
import { appendTradeHistory, commitTradeDealViaGM, loadTradeDeals } from "./store.mjs";
import { assessDealCommitAccess, executeDealCommit } from "./deal-commit.mjs";
import { fmtOc } from "./contracts-ui.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";

export async function rollHaggle(app) {
  const ctx = await app._prepareContext();
  const { deal, playerTarget, brokerTarget, negName } = ctx;
  const d = app._activeDeal();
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
  await app._persistDeal(d, { lastOutcome: d.lastOutcome, status: d.status });
  app.render();

  const toneCls = out.verdict === "accepted" ? "roll-success" : "roll-failure";
  const repTxt = out.repDelta ? ` · Отношение: <b>${out.repDelta > 0 ? `+${out.repDelta}` : out.repDelta}</b>` : "";
  const offerList = deal.offerItems.map(i => `${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)`).join(", ") || "—";
  const wantList = deal.wantItems.map(i => `${esc(i.name)} ×${i.qty} (${esc(fmtOc(i.effectiveValue))} ОЦ)`).join(", ") || "—";

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: app._negotiatorActor(d) || app._shipActor(d) }),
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

export async function rollComplication(app) {
  const r = await new Roll("1d10").evaluate();
  const row = TRADE_COMPLICATIONS[Math.max(0, Math.min(9, r.total - 1))] || TRADE_COMPLICATIONS[0];
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: app._shipActor() }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🎲 Осложнение сделки (1d10 = ${r.total})</div>
      <div class="roll-outcome"><span class="roll-failure">${esc(row.title)}</span></div>
      <div class="roll-threshold">${esc(row.text)}</div>
    </div>`,
    rolls: [r],
    sound: CONFIG.sounds.dice
  }, chatMode()));
}

export async function rollRequisition(app) {
  const ctx = await app._prepareContext();
  const { reqCalc, negName, deal } = ctx;
  if (!reqCalc.access.allowed) return ui.notifications.warn(reqCalc.access.label);
  const r = await new Roll("1d100").evaluate();
  const ev = evalTest(r.total, reqCalc.target);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: app._negotiatorActor() }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">📜 Тест Реквизиции — ${esc(deal.market.short)}</div>
      <div class="roll-threshold">${esc(negName)} · ${esc(reqCalc.rarityRow.label)} · ${esc(reqCalc.quality.short)} · ${esc(reqCalc.scale.label)} → Порог <b>${reqCalc.target}</b></div>
      <div class="roll-dice">1d100: <b>${r.total}</b></div>
      <div class="roll-outcome">${ev.success
        ? `<span class="roll-success">Реквизиция одобрена (${ev.deg} СУ)</span>`
        : `<span class="roll-failure">Отказ в реквизиции (${ev.deg} СП)${app.tradeState.reqForged ? " — риск вскрытия фальшивых хартий!" : ""}</span>`}</div>
    </div>`,
    rolls: [r],
    sound: CONFIG.sounds.dice
  }, chatMode()));
}

export async function commitDeal(app) {
  if (app._busyCommit) return;
  app._busyCommit = true;
  try {
    const d = app._activeDeal();
    const revision = value => JSON.stringify(value, (key, v) => key === "updatedAt" ? undefined : v);
    const snapshot = revision(d);
    const ship = app._shipActor(d);
    const pc = app._negotiatorActor(d);
    const recip = app._recipientActor(d);
    const user = globalThis.game?.user;
    const ctx = await app._prepareContext();
    const { deal } = ctx;
    if (!deal.offerItems.length && !deal.wantItems.length && !deal.offerBonusOc && !deal.wantBonusOc) return;

    const activeCurrencies = getActiveTradeCurrencies();
    const changeCur = deal.surplus > 0
      ? preferredMarketCurrency(deal.market, activeCurrencies, { preferTier: deal.surplus >= 60 ? "bullion" : "retail" })
      : null;
    const changeUnits = (changeCur && deal.surplus > 0)
      ? ocToCurrencyUnits(changeCur, deal.surplus, deal.market, { roundMode: "floor", currencies: activeCurrencies })
      : 0;
    const changeTargetIsShip = Boolean(changeCur?.tier === "bullion" && ship && (!recip || deal.surplus >= 100));
    const canTakeChange = Boolean(changeCur && changeUnits > 0 && (recip || ship));

    const access = assessDealCommitAccess({
      dealRecord: d, ship, pc, recip, user, takeChange: canTakeChange, changeTargetIsShip
    });
    if (!access.hasAnyPartyPerm) {
      return ui.notifications.warn("Нет прав на изменение трюма корабля или инвентаря персонажей.");
    }
    if (access.needsGmRelay && !globalThis.game?.users?.activeGM) {
      return ui.notifications.warn(`Для проведения этой сделки нужен активный ГМ в сети (затрагивает: ${access.missingDirect.join(", ")}).`);
    }

    const hasLibraryBuys = (d.wantLots || []).some(l => l.itemUuid);
    const hasInvOffers = (d.offerLots || []).some(l => l.actorItemId);

    let takeChange = false;
    let confirmed = false;
    await new Promise((resolve) => {
      new WhDialog({
        title: `Закрыть сделку — ${deal.market.short}`,
        content: `<div class="tx-ed-form">
          <p style="margin:0;">Провести обмен?${access.needsShip && ship ? ` Трюм/казна <b>${esc(ship.name)}</b> будут обновлёны.` : ""}${hasLibraryBuys && recip ? ` Купленные предметы будут выданы персонажу <b>${esc(recip.name)}</b>.` : ""}${hasInvOffers && pc ? ` Отданные личные предметы будут списаны у <b>${esc(pc.name)}</b>.` : ""}</p>
          <p style="margin:0;font-size:.88em;opacity:.85;">Отдаём: <b>${esc(fmtOc(deal.offerEffective))} ОЦ</b> · Получаем: <b>${esc(fmtOc(deal.wantEffective))} ОЦ</b>.</p>
          ${access.needsGmRelay ? `<p style="margin:0;font-size:.82em;opacity:.8;">Сделка будет атомарно проведена через активного ГМа.</p>` : ""}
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

    if (!d._draft) {
      const freshDeal = loadTradeDeals({ includeHidden: true }).find(x => x.id === d.id);
      if (!freshDeal || revision(freshDeal) !== snapshot || revision(d) !== snapshot) {
        app._loadFromWorld();
        app.render();
        return globalThis.ui?.notifications?.warn?.("Сделка изменилась или удалена. Проверьте условия.");
      }
      if (!(freshDeal.offerLots?.length) && !(freshDeal.wantLots?.length) && !freshDeal.offerBonusOc && !freshDeal.wantBonusOc) {
        app._loadFromWorld();
        app.render();
        return;
      }
    }

    const finalAccess = assessDealCommitAccess({
      dealRecord: d, ship, pc, recip, user, takeChange, changeTargetIsShip
    });
    if (finalAccess.needsGmRelay) {
      const actorPatch = {};
      if (ship?.id && d.shipId !== ship.id) { d.shipId = ship.id; actorPatch.shipId = ship.id; }
      if (pc?.id && d.negotiatorId !== pc.id) { d.negotiatorId = pc.id; actorPatch.negotiatorId = pc.id; }
      if (recip?.id && d.recipientId !== recip.id) { d.recipientId = recip.id; actorPatch.recipientId = recip.id; }
      if (d._draft) await app._persistDeal(d);
      else if (Object.keys(actorPatch).length) await app._persistDeal(d, actorPatch);
      const res = await commitTradeDealViaGM({ dealId: d.id, takeChange });
      if (!res?.ok) {
        ui.notifications.warn(res?.error || "Не удалось провести сделку через ГМа (проверьте наличие активного ГМа в сети).");
        return;
      }
      app._loadFromWorld();
      app.render();
      ui.notifications.info(res.fallback
        ? `Запрос на проведение сделки («${deal.market.short}») отправлен ГМу.`
        : `Сделка на площадке «${deal.market.short}» проведена.`);
      return;
    }

    const res = await executeDealCommit({
      dealRecord: d,
      computedDeal: deal,
      ship,
      pc,
      recip,
      activeCurrencies,
      takeChange,
      changeCur,
      changeUnits,
      changeTargetIsShip,
      requester: user
    });
    if (!res.ok) {
      ui.notifications.warn(res.error || "Не удалось провести сделку.");
      return;
    }

    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    await appendTradeHistory({
      time: stamp, kind: "deal", market: deal.market.short,
      offer: deal.offerEffective, want: deal.wantEffective,
      summary: res.summary,
      actorName: pc?.name || ""
    });

    d.offerLots = []; d.wantLots = []; d.offerBonusOc = 0; d.wantBonusOc = 0; d.lastOutcome = null; d.status = "draft"; d.playerReady = false; d.gmApproved = false;
    await app._persistDeal(d, { offerLots: [], wantLots: [], offerBonusOc: 0, wantBonusOc: 0, lastOutcome: null, status: "draft", playerReady: false, gmApproved: false });
    ui.notifications.info(`Сделка на площадке «${deal.market.short}» проведена.${res.recipCreatedCount && recip ? ` Выдано предметов (${res.recipCreatedCount}) → «${recip.name}».` : ""}`);
    app.render();
  } finally {
    app._busyCommit = false;
  }
}
