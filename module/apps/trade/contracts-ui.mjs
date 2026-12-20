// module/apps/trade/contracts-ui.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хелперы и действия для вкладки «Контракты обмена» (Warhammer DBC).
//  Формирование VM контрактов, расчёт суммарных ОЦ, выдача наград,
//  диалог выбора груза и публикация свитка контракта в чат Foundry.
// ════════════════════════════════════════════════════════════════════════════

import {
  TRADE_QUALITY,
  computeLotBaseValue,
  describeLotPricing
} from "../../constants/trade-barter.mjs";
import {
  formatCurrencyAmount,
  formatCurrencyChatHtml,
  formatCurrencyRatio,
  resolveCurrency,
  resolveCurrencyIcon
} from "../../constants/trade-currencies.mjs";
import { getActiveTradeCurrencies } from "../trade-currency-editor.mjs";
import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  canEditTradeContract,
  canToggleContractMilestones,
  canDeleteTradeContract
} from "./store.mjs";

export const CONTRACT_STATUS_META = Object.freeze({
  active:    { key: "active",    label: "Действует" },
  ready:     { key: "ready",     label: "Условия выполнены" },
  completed: { key: "completed", label: "Исполнен" },
  failed:    { key: "failed",    label: "Сорван / отменён" }
});

export function fmtOc(n) {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

export function computeContractTotals(contract = {}) {
  const workOc = Math.max(0, Math.round(Number(contract.workValueOc) || 0));
  const advanceOc = Math.max(0, Math.round(Number(contract.advanceOc) || 0));
  const workTotal = workOc + advanceOc;
  const rewardItems = Array.isArray(contract.rewardItems) ? contract.rewardItems : [];
  let rewardTotal = 0;
  for (const r of rewardItems) {
    rewardTotal += computeLotBaseValue(r);
  }
  const ms = Array.isArray(contract.milestones) ? contract.milestones : [];
  const msDone = ms.filter(m => m.done).length;
  return { workOc, advanceOc, workTotal, rewardTotal, msDone, msTotal: ms.length };
}

export function buildContractListVM(contracts, activeId, filterKey, user) {
  const counts = { all: contracts.length, active: 0, ready: 0, completed: 0 };
  for (const c of contracts) {
    if (c.status === "active") counts.active++;
    else if (c.status === "ready") counts.ready++;
    else if (c.status === "completed") counts.completed++;
  }

  const filterOpts = [
    { key: "all",       label: "Все",      count: counts.all,       active: filterKey === "all" },
    { key: "active",    label: "Актив.",   count: counts.active,    active: filterKey === "active" },
    { key: "ready",     label: "К выдаче", count: counts.ready,     active: filterKey === "ready" },
    { key: "completed", label: "Исполн.",  count: counts.completed, active: filterKey === "completed" }
  ];

  const filtered = contracts.filter(c => {
    if (filterKey === "all") return true;
    return c.status === filterKey;
  });

  const list = filtered.map(c => {
    const t = computeContractTotals(c);
    const meta = CONTRACT_STATUS_META[c.status] || CONTRACT_STATUS_META.active;
    const rews = Array.isArray(c.rewardItems) ? c.rewardItems : [];
    const firstRew = rews[0]?.name || "";
    const rewardPreview = rews.length > 1
      ? `${firstRew} +${rews.length - 1}`
      : (firstRew || "Награда по договору");
    return {
      id: c.id,
      title: c.title,
      counterparty: c.counterparty,
      deadline: c.deadline,
      status: c.status,
      statusLabel: meta.label,
      gmHidden: Boolean(c.gmHidden),
      active: c.id === activeId,
      msDone: t.msDone,
      msTotal: t.msTotal,
      msPct: t.msTotal ? Math.round((t.msDone / t.msTotal) * 100) : (c.status === "completed" ? 100 : 0),
      workTotal: t.workTotal,
      workTotalFmt: fmtOc(t.workTotal),
      rewardTotal: t.rewardTotal,
      rewardTotalFmt: fmtOc(t.rewardTotal),
      rewardPreview,
      canDelete: canDeleteTradeContract(c, user),
      searchText: `${c.title} ${c.counterparty || ""} ${c.taskSummary || ""} ${rewardPreview} ${meta.label}`.toLowerCase()
    };
  });

  return {
    filterOpts,
    list,
    activeCount: counts.active + counts.ready
  };
}

export function buildActiveContractVM(contract, { markets = [], ships = [], pcs = [], user = null, isGM = false, editMode = false } = {}) {
  if (!contract) return null;
  const t = computeContractTotals(contract);
  const canEdit = canEditTradeContract(contract, user);
  const canToggleMs = canToggleContractMilestones(contract, user);
  const currencies = getActiveTradeCurrencies();
  const meta = CONTRACT_STATUS_META[contract.status] || CONTRACT_STATUS_META.active;

  const rewardItems = (contract.rewardItems || []).map(r => {
    const val = computeLotBaseValue(r);
    const curQ = r.quality || "common";
    const canQual = r.kind !== "service" && r.kind !== "contract" && r.kind !== "currency";
    const isCurrency = r.kind === "currency";
    const curObj = isCurrency ? resolveCurrency(r.currencyKey, currencies) : null;
    const qualShort = canQual ? (TRADE_QUALITY[curQ]?.short || "") : "";
    return {
      ...r,
      val,
      valFmt: fmtOc(val),
      canQual,
      qualShort,
      showQualBadge: Boolean(canQual && curQ !== "common"),
      choiceLabel: r.qualityChoice?.label || "",
      choicePending: false,
      showChoiceBtn: Boolean(r.qualityChoice?.label),
      choiceBtnLabel: r.qualityChoice?.label || "",
      choiceTip: r.qualityChoice?.label ? `Выбранный вариант: ${r.qualityChoice.label} — клик для смены` : "",
      isCurrency,
      currencySymbol: curObj?.symbol || r.symbol || "¤",
      currencyIcon: isCurrency ? resolveCurrencyIcon(curObj || { key: r.currencyKey, tone: r.currencyTone }) : "",
      currencyTone: curObj?.tone || "gold",
      currencyAmountFmt: isCurrency ? formatCurrencyAmount(curObj || { symbol: r.symbol || "¤" }, r.qty) : "",
      canInspect: Boolean(r.itemUuid),
      pricingNote: describeLotPricing(r),
      isCustomPrice: Number.isFinite(Number(r.customUnitValue)) && Number(r.customUnitValue) > 0,
      qualOpts: canQual
        ? Object.values(TRADE_QUALITY).map(q => ({ key: q.key, short: q.short, selected: q.key === curQ }))
        : []
    };
  });

  const recip = pcs.find(p => p.id === contract.recipientId) || null;
  const ship = ships.find(s => s.id === contract.shipId) || null;
  const marketObj = markets.find(m => m.key === contract.marketKey) || null;
  const canFulfill = Boolean(isGM) && (contract.status === "active" || contract.status === "ready");
  const msPct = t.msTotal ? Math.round((t.msDone / t.msTotal) * 100) : (contract.status === "completed" ? 100 : 0);

  return {
    ...contract,
    isEditing: Boolean(canEdit && editMode),
    canEdit,
    canToggleMs,
    canFulfill,
    canPushToDeal: (contract.status === "active" || contract.status === "ready") && t.workTotal > 0,
    statusLabel: meta.label,
    marketName: marketObj?.short || marketObj?.name || "",
    recipientName: recip?.name || "",
    shipName: ship?.name || "",
    hasAdvance: Boolean(t.advanceOc > 0 || (contract.advanceNote && contract.advanceNote.trim())),
    hasCreditOc: t.workTotal > 0,
    hasGmNote: Boolean(contract.gmNote && contract.gmNote.trim()),
    msDone: t.msDone,
    msTotal: t.msTotal,
    msPct,
    workTotal: t.workTotal,
    workTotalFmt: fmtOc(t.workTotal),
    rewardTotal: t.rewardTotal,
    rewardTotalFmt: fmtOc(t.rewardTotal),
    rewardItems,
    statusOpts: Object.values(CONTRACT_STATUS_META).map(s => ({ ...s, selected: s.key === contract.status })),
    marketOpts: markets.map(m => ({ key: m.key, short: m.short, selected: m.key === contract.marketKey })),
    recipientOpts: pcs.map(p => ({ id: p.id, name: p.name, selected: p.id === contract.recipientId })),
    shipOpts: ships.map(s => ({ id: s.id, name: s.name, selected: s.id === contract.shipId }))
  };
}

/** Диалог выбора груза/рабов из пресетов для добавления в награду контракта. */
export async function pickCargoPresetForContract() {
  let pickedIdx = null;
  const rowsHtml = SHIP_CARGO_PRESETS.map((p, idx) => {
    const ps = p.system || {};
    const img = resolveCargoIcon({ name: p.name, img: p.img, system: ps });
    const r = Number(ps.rarity ?? 0);
    const rTxt = r > 0 ? `+${r}` : (r < 0 ? `−${Math.abs(r)}` : "0");
    const val = computeLotBaseValue({
      name: p.name, isCargo: true, lc: ps.lc || 1, qty: 1,
      rarity: r, rarityManual: true, quality: ps.quality || "common"
    });
    const hay = `${p.name} ${ps.description || ""} ${ps.cargoType || ""}`.toLowerCase();
    return `<div class="tx-hold-row" data-cp-row="${idx}" data-search="${esc(hay)}" style="cursor:pointer;">
      <img src="${esc(img)}" alt="" loading="lazy"/>
      <div class="tx-hold-info"><b>${esc(p.name)}</b><small>${ps.lc || 1} LC · R ${esc(rTxt)}</small></div>
      <b class="tx-hold-val is-want">${esc(fmtOc(val))}</b>
      <button type="button" class="cg-raw tx-add-btn is-want" data-cp-pick="${idx}">+</button>
    </div>`;
  }).join("");

  await new Promise((resolve) => {
    const dlg = new WhDialog({
      title: "Добавить груз / рабов в награду контракта",
      content: `<div class="tx-ed-form" style="display:flex;flex-direction:column;gap:6px;">
        <input type="text" data-cp-q="1" placeholder="Поиск груза или рабов…" style="width:100%;"/>
        <div class="tx-src-list" style="max-height:360px;overflow-y:auto;">${rowsHtml}</div>
      </div>`,
      buttons: { cancel: { label: "Закрыть", callback: () => resolve() } },
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        const inp = root.querySelector("[data-cp-q]");
        inp?.addEventListener("input", () => {
          const q = String(inp.value || "").trim().toLowerCase();
          for (const row of root.querySelectorAll("[data-cp-row]")) {
            row.hidden = Boolean(q) && !(row.dataset.search || "").includes(q);
          }
        });
        root.addEventListener("click", (ev) => {
          const btn = ev.target?.closest?.("[data-cp-pick]");
          if (!btn) return;
          pickedIdx = Number(btn.dataset.cpPick);
          dlg.close();
          resolve();
        });
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade", "wh-trade-ed"], width: 520 });
    dlg.render(true);
  });
  return Number.isInteger(pickedIdx) ? pickedIdx : null;
}

/** Диалог добавления денежной награды (валюты) в контракт обмена. */
export async function pickCurrencyRewardForContract() {
  const currencies = getActiveTradeCurrencies();
  if (!currencies.length) return null;
  let picked = null;
  const opts = currencies.map(c =>
    `<option value="${esc(c.key)}">${esc(c.symbol)} ${esc(c.name)} (${esc(formatCurrencyRatio(c))})</option>`
  ).join("");
  await new Promise((resolve) => {
    new WhDialog({
      title: "Добавить валюту в награду контракта",
      content: `<form class="tx-ed-form" data-ct-cur="1">
        <label><span>Валюта</span><select name="currencyKey">${opts}</select></label>
        <label><span>Сумма (единиц валюты)</span><input type="number" inputmode="numeric" name="amount" value="500" min="1" max="5000000"/></label>
        <label><span>Куда зачислить при исполнении</span>
          <select name="walletSource">
            <option value="actor">Кошелёк получателя</option>
            <option value="ship">Корабельная Казна</option>
          </select>
        </label>
      </form>`,
      buttons: {
        add: {
          label: "Добавить в награду",
          default: true,
          callback: (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const form = root?.querySelector("[data-ct-cur]");
            if (!form) return resolve();
            const key = form.querySelector("[name='currencyKey']")?.value;
            const amount = Math.max(1, Math.floor(Number(form.querySelector("[name='amount']")?.value) || 0));
            const walletSource = form.querySelector("[name='walletSource']")?.value === "ship" ? "ship" : "actor";
            const cur = resolveCurrency(key, currencies);
            if (cur && amount > 0) picked = { currency: cur, amount, walletSource };
            resolve();
          }
        },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 430 }).render(true);
  });
  return picked;
}

/** Публикует красивый свиток контракта в чат Foundry. */
export async function postContractToChat(contract, { speakerActor = null, heading = "📜 Контракт обмена" } = {}) {
  const t = computeContractTotals(contract);
  const meta = CONTRACT_STATUS_META[contract.status] || CONTRACT_STATUS_META.active;
  const msHtml = (contract.milestones || []).length
    ? `<ul style="margin:4px 0;padding-left:16px;">${contract.milestones.map(m => `<li>${m.done ? "✔" : "☐"} ${esc(m.text)}</li>`).join("")}</ul>`
    : "";
  const activeCurs = getActiveTradeCurrencies();
  const rewHtml = (contract.rewardItems || []).length
    ? `<ul style="margin:4px 0;padding-left:16px;">${contract.rewardItems.map(r => {
      if (r.kind === "currency" && r.currencyKey) {
        const cur = resolveCurrency(r.currencyKey, activeCurs);
        return `<li>${formatCurrencyChatHtml(cur, r.qty, { showName: true })} (${esc(fmtOc(computeLotBaseValue(r)))} ОЦ)</li>`;
      }
      return `<li>${esc(r.name)}${r.qualityChoice?.label ? ` <em>(${esc(r.qualityChoice.label)})</em>` : ""} ×${r.qty} (${esc(fmtOc(computeLotBaseValue(r)))} ОЦ)</li>`;
    }).join("")}</ul>`
    : "<em>— не указана —</em>";

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: speakerActor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${esc(heading)} — ${esc(contract.title)}</div>
      <div class="roll-threshold">Контрагент: <b>${esc(contract.counterparty || "—")}</b> · Статус: <b>${esc(meta.label)}</b>${contract.deadline ? ` · Срок: <b>${esc(contract.deadline)}</b>` : ""}</div>
      ${contract.taskSummary ? `<div class="roll-threshold" style="font-size:.9em;"><b>Условия:</b> ${esc(contract.taskSummary)}</div>` : ""}
      ${msHtml ? `<div class="roll-threshold" style="font-size:.86em;"><b>Этапы (${t.msDone}/${t.msTotal}):</b>${msHtml}</div>` : ""}
      <div class="roll-threshold" style="font-size:.88em;"><b>Работа / аванс:</b> ${esc(fmtOc(t.workTotal))} ОЦ · <b>Обещанная награда (${esc(fmtOc(t.rewardTotal))} ОЦ):</b>${rewHtml}</div>
    </div>`
  }, chatMode()));
}
