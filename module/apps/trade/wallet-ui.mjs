// module/apps/trade/wallet-ui.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кошелёк персонажа, Корабельная Казна, Переводы, Бытовые траты и Меняла.
//  Используется листами персонажа/корабля и окном «Биржа и Обмен 3.0».
// ════════════════════════════════════════════════════════════════════════════

import {
  RETAIL_POCKET_PRESETS,
  readActorWallet,
  resolveCurrency,
  resolveCurrencyIcon,
  resolveArchivedCurrencyMeta,
  formatCurrencyAmount,
  formatCurrencyChatHtml,
  formatCurrencyRatio,
  formatOcDecimal,
  currencyRateForMarket,
  ocToCurrencyUnits,
  preferredMarketCurrency,
  computeExchangeConversion
} from "../../constants/trade-currencies.mjs";
import { getActiveTradeCurrencies } from "../trade-currency-editor.mjs";
import { transferActorWallet, notifyTradeRefresh, isPlayerWalletLocked } from "./store.mjs";
import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";

function fmtOc(n) {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

/** Может ли пользователь вручную править баланс кошелька (± Валюта / ± Казна). */
export function canAdjustActorWallet(actor, user = globalThis.game?.user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  if (!actor.isOwner) return false;
  return !isPlayerWalletLocked();
}

/** Строит VM Кошелька персонажа или Корабельной Казны для шаблонов листов. */
export function buildActorWalletVM(actor, currencies = getActiveTradeCurrencies()) {
  const wallet = readActorWallet(actor, currencies);
  const activeKeys = new Set();
  const entries = [];
  let totalOc = 0;

  for (const c of currencies) {
    activeKeys.add(c.key);
    const amount = Math.max(0, Math.floor(Number(wallet[c.key]) || 0));
    if (amount <= 0) continue;
    const oc = Math.round(amount * (Number(c.ocPerUnit) || 0.1) * 10) / 10;
    totalOc = Math.round((totalOc + oc) * 10) / 10;
    entries.push({
      key: c.key,
      name: c.name,
      short: c.short,
      symbol: c.symbol,
      icon: resolveCurrencyIcon(c),
      tone: c.tone || "amber",
      tier: c.tier || "retail",
      archived: false,
      amount,
      amountFmt: formatCurrencyAmount(c, amount),
      oc,
      ocFmt: formatOcDecimal(oc),
      ratio: formatCurrencyRatio(c),
      tooltip: `${c.name}: ${formatCurrencyAmount(c, amount)} (≈ ${formatOcDecimal(oc)} ОЦ · ${formatCurrencyRatio(c)})`
    });
  }

  // Архивные / скрытые ГМом валюты, у которых на актёре ещё лежит ненулевой остаток
  const rawWallet = actor?.system?.wallet;
  if (rawWallet && typeof rawWallet === "object") {
    for (const [k, rawVal] of Object.entries(rawWallet)) {
      if (activeKeys.has(k)) continue;
      const amount = Math.max(0, Math.floor(Number(rawVal) || 0));
      if (amount <= 0) continue;
      const meta = resolveArchivedCurrencyMeta(k);
      if (!meta) continue;
      const oc = Math.round(amount * (Number(meta.ocPerUnit) || 0.1) * 10) / 10;
      totalOc = Math.round((totalOc + oc) * 10) / 10;
      entries.push({
        key: k,
        name: meta.name,
        short: meta.short,
        symbol: meta.symbol,
        icon: resolveCurrencyIcon(meta),
        tone: meta.tone || "steel",
        tier: meta.tier || "retail",
        archived: true,
        amount,
        amountFmt: formatCurrencyAmount(meta, amount),
        oc,
        ocFmt: formatOcDecimal(oc),
        ratio: formatCurrencyRatio(meta),
        tooltip: `${meta.name} (архивная валюта — скрыта или удалена из мира): ${formatCurrencyAmount(meta, amount)} (≈ ${formatOcDecimal(oc)} ОЦ)`
      });
    }
  }

  const canTransact = Boolean(actor?.isOwner || globalThis.game?.user?.isGM);
  return {
    entries,
    hasMoney: entries.length > 0,
    totalOc,
    totalOcFmt: formatOcDecimal(totalOc),
    canEdit: canAdjustActorWallet(actor),
    canTransact,
    isShip: actor?.type === "ship"
  };
}

/** Атомарно изменяет баланс валюты актёра (безопасно, без отрицательных значений). */
export async function adjustActorWallet(actor, currencyKey, delta, { manual = false, requireSufficient = false } = {}) {
  if (!actor || !currencyKey) return false;
  const allowed = manual
    ? canAdjustActorWallet(actor)
    : Boolean(actor.isOwner || globalThis.game?.user?.isGM);
  if (!allowed) {
    globalThis.ui?.notifications?.warn?.(
      manual && isPlayerWalletLocked()
        ? "Ведущий заблокировал ручное изменение баланса кошельков."
        : "Нет прав на изменение кошелька этого актёра."
    );
    return false;
  }
  const cur = Math.max(0, Math.floor(Number(actor.system?.wallet?.[currencyKey]) || 0));
  const d = Number(delta) || 0;
  if (requireSufficient && d < 0 && cur < Math.abs(d)) return false;
  const next = Math.max(0, Math.floor(cur + d));
  if (next === cur) return true;
  await actor.update({ [`system.wallet.${currencyKey}`]: next });
  notifyTradeRefresh();
  return true;
}

/** Диалог добавления / списания / установки баланса валют на актёре. */
export async function openWalletAdjustDialog(actor, { preselectKey = "" } = {}) {
  if (!actor) return false;
  if (!canAdjustActorWallet(actor)) {
    globalThis.ui?.notifications?.warn?.(
      actor.isOwner && isPlayerWalletLocked()
        ? "Ведущий заблокировал ручное редактирование баланса кошельков (переводы и бытовые траты доступны)."
        : "Нет прав на изменение кошелька."
    );
    return false;
  }
  await ensureStyle("trade");
  const currencies = getActiveTradeCurrencies();
  const wallet = readActorWallet(actor, currencies);
  const allRowsCurrencies = [...currencies];
  const activeKeys = new Set(currencies.map(c => c.key));
  const rawWallet = actor.system?.wallet;
  if (rawWallet && typeof rawWallet === "object") {
    for (const [k, rawVal] of Object.entries(rawWallet)) {
      if (activeKeys.has(k)) continue;
      const amt = Math.max(0, Math.floor(Number(rawVal) || 0));
      if (amt <= 0) continue;
      const meta = resolveArchivedCurrencyMeta(k);
      if (meta) {
        allRowsCurrencies.push(meta);
        wallet[k] = amt;
      }
    }
  }
  const titleLabel = actor.type === "ship" ? `Корабельная Казна — ${actor.name}` : `Кошелёк — ${actor.name}`;
  const defaultKey = preselectKey || allRowsCurrencies[0]?.key || "thrones";

  const rows = allRowsCurrencies.map(c => {
    const val = wallet[c.key] || 0;
    const archTag = c.archived ? " · Архив" : "";
    return `<div class="tx-wal-ed-row ${c.key === defaultKey ? "is-hi" : ""}">
      <div class="tx-wal-ed-info">
        <img class="tx-cur-ico" src="${esc(resolveCurrencyIcon(c))}" alt="${esc(c.short || c.symbol)}" decoding="async"/>
        <div><b>${esc(c.name)}</b><small>${esc(formatCurrencyRatio(c))}${archTag}</small></div>
      </div>
      <input type="number" inputmode="numeric" class="tx-wal-inp" data-wal-key="${esc(c.key)}" value="${val}" min="0" max="5000000"/>
      <div class="tx-wal-steps">
        <button type="button" class="cg-raw tx-qbtn" data-wal-step="${esc(c.key)}" data-delta="-10">−10</button>
        <button type="button" class="cg-raw tx-qbtn" data-wal-step="${esc(c.key)}" data-delta="10">+10</button>
        <button type="button" class="cg-raw tx-qbtn" data-wal-step="${esc(c.key)}" data-delta="100">+100</button>
      </div>
    </div>`;
  }).join("");

  let saved = false;
  await new Promise((resolve) => {
    new WhDialog({
      title: titleLabel,
      content: `<div class="tx-ed-form">
        <div class="tx-wal-ed-list">${rows}</div>
        <label><span>Примечание в чат (если заполнено — отправит запись об изменении)</span>
          <input type="text" name="note" placeholder="Напр.: жалованье, доля добычи, взятка…"/>
        </label>
      </div>`,
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        root.addEventListener("click", (ev) => {
          const btn = ev.target?.closest?.("[data-wal-step]");
          if (!btn) return;
          const key = btn.dataset.walStep;
          const delta = Number(btn.dataset.delta) || 0;
          const inp = root.querySelector(`[data-wal-key="${CSS.escape(key)}"]`);
          if (!inp) return;
          inp.value = String(Math.max(0, (Math.floor(Number(inp.value) || 0)) + delta));
        });
      },
      buttons: {
        save: {
          label: "Сохранить",
          default: true,
          callback: async (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            if (!root) return resolve();
            const patch = {};
            const diffHtml = [];
            for (const c of allRowsCurrencies) {
              const inp = root.querySelector(`[data-wal-key="${CSS.escape(c.key)}"]`);
              if (!inp) continue;
              const nextVal = Math.max(0, Math.min(5000000, Math.floor(Number(inp.value) || 0)));
              const prevVal = wallet[c.key] || 0;
              if (nextVal !== prevVal) {
                patch[`system.wallet.${c.key}`] = nextVal;
                const d = nextVal - prevVal;
                diffHtml.push(`${d > 0 ? "+" : "−"}${formatCurrencyChatHtml(c, Math.abs(d))}`);
              }
            }
            if (Object.keys(patch).length) {
              await actor.update(patch);
              notifyTradeRefresh();
              saved = true;
              const note = String(root.querySelector("[name='note']")?.value || "").trim();
              if (note) {
                await ChatMessage.create(applyChatMode({
                  speaker: ChatMessage.getSpeaker({ actor }),
                  content: `<div class="wh-roll-result">
                    <div class="roll-header">${esc(actor.name)} — Движение средств</div>
                    <div class="roll-threshold">${diffHtml.join(" · ")}</div>
                    <div class="roll-threshold" style="font-size:.88em;">${esc(note)}</div>
                  </div>`
                }, chatMode()));
              }
            }
            resolve();
          }
        },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 520 }).render(true);
  });
  return saved;
}

/** Диалог перевода валюты другому персонажу партии или в Корабельную Казну (работает и для игроков через GM-релей). */
export async function openWalletTransferDialog(fromActor) {
  if (!fromActor) return false;
  if (!fromActor.isOwner && !globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Нет прав на перевод средств с этого актёра.");
    return false;
  }
  await ensureStyle("trade");
  const currencies = getActiveTradeCurrencies();
  const wallet = readActorWallet(fromActor, currencies);
  const held = currencies.filter(c => (wallet[c.key] || 0) > 0);
  if (!held.length) {
    globalThis.ui?.notifications?.warn?.("Кошелёк пуст — нечего переводить.");
    return false;
  }

  const allActors = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.id !== fromActor.id && (a.type === "character" || a.type === "ship"))
    .filter(a => globalThis.game?.user?.isGM || a.isOwner || a.hasPlayerOwner || a.system?.shipRelation === "player");
  allActors.sort((a, b) => {
    if (a.type !== b.type) return a.type === "ship" ? -1 : 1;
    return a.name.localeCompare(b.name, "ru");
  });
  if (!allActors.length) {
    globalThis.ui?.notifications?.warn?.("Нет доступных получателей (персонажей партии или корабля).");
    return false;
  }

  const curOpts = held.map(c =>
    `<option value="${esc(c.key)}">${esc(c.symbol)} ${esc(c.name)} (есть: ${esc(formatCurrencyAmount(c, wallet[c.key]))})</option>`
  ).join("");
  const targetOpts = allActors.map(a =>
    `<option value="${esc(a.id)}">${a.type === "ship" ? "🚀 Казна: " : "👤 "}${esc(a.name)}</option>`
  ).join("");

  let okResult = false;
  await new Promise((resolve) => {
    new WhDialog({
      title: `Перевод средств — ${fromActor.name}`,
      content: `<form class="tx-ed-form" data-tx-xfer="1">
        <label><span>Кому передать</span><select name="toActorId">${targetOpts}</select></label>
        <label><span>Валюта</span><select name="currencyKey">${curOpts}</select></label>
        <label><span>Сумма</span><input type="number" inputmode="numeric" name="amount" value="${Math.min(10, wallet[held[0].key])}" min="1" max="${wallet[held[0].key]}"/></label>
        <label><span>Комментарий (опц.)</span><input type="text" name="note" placeholder="Доля, долг, на расходы…"/></label>
      </form>`,
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        const sel = root?.querySelector("[name='currencyKey']");
        const amt = root?.querySelector("[name='amount']");
        sel?.addEventListener("change", () => {
          const max = wallet[sel.value] || 1;
          if (amt) {
            amt.max = String(max);
            if (Number(amt.value) > max) amt.value = String(max);
          }
        });
      },
      buttons: {
        send: {
          label: "Передать",
          default: true,
          callback: async (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const toActorId = root?.querySelector("[name='toActorId']")?.value || "";
            const currencyKey = root?.querySelector("[name='currencyKey']")?.value || "";
            const amount = Math.max(0, Math.floor(Number(root?.querySelector("[name='amount']")?.value) || 0));
            const note = String(root?.querySelector("[name='note']")?.value || "").trim();
            if (!toActorId || !currencyKey || amount <= 0) return resolve();
            const toActor = globalThis.game?.actors?.get?.(toActorId);
            const cur = resolveCurrency(currencyKey, currencies);
            if (toActor && (toActor.isOwner || globalThis.game?.user?.isGM)) {
              const curFrom = Math.max(0, Math.floor(Number(fromActor.system?.wallet?.[currencyKey]) || 0));
              if (curFrom >= amount) {
                const curTo = Math.max(0, Math.floor(Number(toActor.system?.wallet?.[currencyKey]) || 0));
                await fromActor.update({ [`system.wallet.${currencyKey}`]: curFrom - amount });
                await toActor.update({ [`system.wallet.${currencyKey}`]: curTo + amount });
                notifyTradeRefresh();
                okResult = true;
                await ChatMessage.create(applyChatMode({
                  speaker: ChatMessage.getSpeaker({ actor: fromActor }),
                  content: `<div class="wh-roll-result">
                    <div class="roll-header">⇄ Передача валюты</div>
                    <div class="roll-threshold"><b>${esc(fromActor.name)}</b> → <b>${esc(toActor?.name || "Получатель")}</b>: ${formatCurrencyChatHtml(cur, amount)}</div>
                    ${note ? `<div class="roll-threshold" style="font-size:.86em;">${esc(note)}</div>` : ""}
                  </div>`
                }, chatMode()));
              } else {
                globalThis.ui?.notifications?.warn?.("Недостаточно средств для перевода.");
              }
            } else {
              const curFrom = Math.max(0, Math.floor(Number(fromActor.system?.wallet?.[currencyKey]) || 0));
              if (curFrom < amount) {
                globalThis.ui?.notifications?.warn?.("Недостаточно средств для перевода.");
              } else {
                const res = await transferActorWallet({ fromActorId: fromActor.id, toActorId, currencyKey, amount, note, postChat: true });
                const ok = Boolean(res && (typeof res === "object" ? res.ok : res));
                if (ok) {
                  okResult = true;
                  globalThis.ui?.notifications?.info?.(res?.fallback
                    ? "Запрос на перевод валюты отправлен ГМу."
                    : "Перевод валюты выполнен.");
                } else {
                  globalThis.ui?.notifications?.warn?.(res?.error || "Не удалось выполнить перевод (проверьте наличие ГМа в сети).");
                }
              }
            }
            resolve();
          }
        },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 440 }).render(true);
  });
  return okResult;
}

/** Быстрая карманная трата / покупка мелочёвки (Лхо, амасек, батончик, взятка) прямо из Кошелька. */
export async function openPocketSpendDialog(actor, { market = null } = {}) {
  if (!actor) return false;
  if (!actor.isOwner && !globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Нет прав на списание из этого кошелька.");
    return false;
  }
  await ensureStyle("trade");
  const currencies = getActiveTradeCurrencies();
  const wallet = readActorWallet(actor, currencies);
  const held = currencies.filter(c => (wallet[c.key] || 0) > 0 && (!market || !currencyRateForMarket(c, market, currencies).blocked));
  if (!held.length) {
    globalThis.ui?.notifications?.warn?.("В кошельке нет подходящей валюты для карманной траты.");
    return false;
  }

  const pref = market ? preferredMarketCurrency(market, held, { preferTier: "retail" }) : held[0];
  let activeCurKey = pref?.key || held[0].key;
  let spent = false;

  const renderRows = (cur) => RETAIL_POCKET_PRESETS.map(p => {
    const cost = ocToCurrencyUnits(cur, p.oc, market, { roundMode: "ceil", currencies });
    const canPay = (wallet[cur.key] || 0) >= cost && cost > 0;
    return `<div class="tx-hold-row ${canPay ? "" : "is-dis"}">
      <div class="tx-hold-info"><b>${esc(p.name)}</b><small>${esc(p.note)} · ${p.oc} ОЦ</small></div>
      <b class="tx-hold-val is-want">${esc(formatCurrencyAmount(cur, cost))}</b>
      <button type="button" class="cg-raw tx-add-btn is-want" data-pkt-buy="${esc(p.key)}" ${canPay ? "" : "disabled"} data-tooltip="Оплатить сразу из кошелька">−</button>
    </div>`;
  }).join("");

  const curOpts = held.map(c =>
    `<option value="${esc(c.key)}" ${c.key === activeCurKey ? "selected" : ""}>${esc(c.symbol)} ${esc(c.short)} — есть ${esc(formatCurrencyAmount(c, wallet[c.key]))}</option>`
  ).join("");

  await new Promise((resolve) => {
    const dlg = new WhDialog({
      title: `Быт и мелочёвка — ${actor.name}`,
      content: `<div class="tx-ed-form">
        <label><span>Чем платить</span><select data-pkt-cur="1">${curOpts}</select></label>
        <div class="tx-src-list" data-pkt-list="1" style="max-height:280px;overflow-y:auto;">${renderRows(resolveCurrency(activeCurKey, currencies))}</div>
        <div class="tx-quick-add">
          <input type="text" class="tx-grow" data-pkt-custom-name="1" placeholder="Своя трата (выпивка, чаевые, батончик)…"/>
          <input type="number" inputmode="numeric" class="tx-num tx-oc-inp" data-pkt-custom-amt="1" value="10" min="1" max="5000000"/>
          <button type="button" class="cg-raw tx-btn-add is-offer" data-pkt-custom-go="1">Оплатить</button>
        </div>
      </div>`,
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        const sel = root.querySelector("[data-pkt-cur]");
        const listEl = root.querySelector("[data-pkt-list]");
        sel?.addEventListener("change", () => {
          activeCurKey = sel.value;
          if (listEl) listEl.innerHTML = renderRows(resolveCurrency(activeCurKey, currencies));
        });
        root.addEventListener("click", async (ev) => {
          const buyBtn = ev.target?.closest?.("[data-pkt-buy]");
          if (buyBtn) {
            const p = RETAIL_POCKET_PRESETS.find(x => x.key === buyBtn.dataset.pktBuy);
            const cur = resolveCurrency(activeCurKey, currencies);
            if (!p || !cur) return;
            const cost = ocToCurrencyUnits(cur, p.oc, market, { roundMode: "ceil", currencies });
            if ((wallet[cur.key] || 0) < cost) return;
            await adjustActorWallet(actor, cur.key, -cost);
            spent = true;
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${formatCurrencyChatHtml(cur, 0, { iconOnly: true })} Бытовая покупка — ${esc(actor.name)}</div>
                <div class="roll-threshold">${esc(p.name)} · оплачено ${formatCurrencyChatHtml(cur, cost)}</div>
              </div>`
            }, chatMode()));
            globalThis.ui?.notifications?.info?.(`Оплачено: ${p.name} (${formatCurrencyAmount(cur, cost)}).`);
            dlg.close();
            resolve();
            return;
          }
          if (ev.target?.closest?.("[data-pkt-custom-go]")) {
            const nm = String(root.querySelector("[data-pkt-custom-name]")?.value || "").trim() || "Бытовая трата";
            const amt = Math.max(1, Math.floor(Number(root.querySelector("[data-pkt-custom-amt]")?.value) || 0));
            const cur = resolveCurrency(activeCurKey, currencies);
            if ((wallet[cur.key] || 0) < amt) {
              return globalThis.ui?.notifications?.warn?.("Недостаточно средств в выбранной валюте.");
            }
            await adjustActorWallet(actor, cur.key, -amt);
            spent = true;
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${formatCurrencyChatHtml(cur, 0, { iconOnly: true })} Бытовая трата — ${esc(actor.name)}</div>
                <div class="roll-threshold">${esc(nm)} · оплачено ${formatCurrencyChatHtml(cur, amt)}</div>
              </div>`
            }, chatMode()));
            dlg.close();
            resolve();
          }
        });
      },
      buttons: { cancel: { label: "Закрыть", callback: () => resolve() } },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade", "wh-trade-ed"], width: 520 });
    dlg.render(true);
  });
  return spent;
}

/** Меняла площадки: конвертация одной валюты в другую по курсам текущей площадки с комиссией. */
export async function openMoneyChangerDialog({ actor = null, ship = null, market = null, currencies = getActiveTradeCurrencies() } = {}) {
  const holders = [actor, ship].filter(a => a && (a.isOwner || globalThis.game?.user?.isGM));
  if (!holders.length) {
    globalThis.ui?.notifications?.warn?.("Нет прав на кошелёк переговорщика или казну корабля.");
    return false;
  }
  await ensureStyle("trade");
  const accepted = currencies.filter(c => !market || !currencyRateForMarket(c, market, currencies).blocked);
  if (accepted.length < 2) {
    globalThis.ui?.notifications?.warn?.("На этой площадке принимается меньше 2 валют — обмен невозможен.");
    return false;
  }

  let changed = false;
  const holderOpts = holders.map(a =>
    `<option value="${esc(a.id)}">${a.type === "ship" ? "🚀 Казна: " : "👤 Кошелёк: "}${esc(a.name)}</option>`
  ).join("");
  const curOpts = accepted.map(c => `<option value="${esc(c.key)}">${esc(c.symbol)} ${esc(c.name)} (${esc(formatCurrencyRatio(c))})</option>`).join("");

  await new Promise((resolve) => {
    new WhDialog({
      title: `Меняла — ${market?.short || "Площадка"}`,
      content: `<form class="tx-ed-form" data-tx-exch="1">
        <label><span>Чьи средства менять</span><select name="holderId">${holderOpts}</select></label>
        <div class="tx-ed-grid" style="grid-template-columns:1fr 1fr;">
          <label><span>Отдаём валюту</span><select name="fromKey">${curOpts}</select></label>
          <label><span>Получаем валюту</span><select name="toKey">${curOpts}</select></label>
        </div>
        <label><span>Сколько отдать (<b data-ex-avail="1">0</b> доступно)</span>
          <input type="number" inputmode="numeric" name="amount" value="100" min="1" max="5000000"/>
        </label>
        <div class="tx-exch-preview" data-ex-prev="1">—</div>
      </form>`,
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        const form = root.querySelector("[data-tx-exch]");
        const selHolder = form.querySelector("[name='holderId']");
        const selFrom = form.querySelector("[name='fromKey']");
        const selTo = form.querySelector("[name='toKey']");
        const inpAmt = form.querySelector("[name='amount']");
        const availEl = form.querySelector("[data-ex-avail]");
        const prevEl = form.querySelector("[data-ex-prev]");
        if (accepted.length >= 2) selTo.value = accepted[1].key;

        const updatePreview = () => {
          const holder = holders.find(h => h.id === selHolder.value) || holders[0];
          const w = readActorWallet(holder, currencies);
          const avail = w[selFrom.value] || 0;
          if (availEl) availEl.textContent = String(avail);
          const amt = Math.max(0, Math.floor(Number(inpAmt.value) || 0));
          const res = computeExchangeConversion({
            fromCurrency: selFrom.value, toCurrency: selTo.value, amount: amt, market, currencies
          });
          const fromC = resolveCurrency(selFrom.value, currencies);
          const toC = resolveCurrency(selTo.value, currencies);
          if (!res.allowed) {
            prevEl.textContent = res.reason || "Обмен недоступен.";
          } else if (amt > avail) {
            prevEl.textContent = `Недостаточно средств (есть ${formatCurrencyAmount(fromC, avail)}). При наличии получили бы: ${formatCurrencyAmount(toC, res.outUnits)} (комиссия ${res.feePct}%).`;
          } else {
            prevEl.innerHTML = `К выдаче: <b>${esc(formatCurrencyAmount(toC, res.outUnits))}</b> · комиссия менялы <b>${res.feePct}%</b> (≈ ${esc(fmtOc(res.effectiveOc))} ОЦ)`;
          }
        };
        form.addEventListener("input", updatePreview);
        form.addEventListener("change", updatePreview);
        updatePreview();
      },
      buttons: {
        ok: {
          label: "Обменять",
          default: true,
          callback: async (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const form = root?.querySelector("[data-tx-exch]");
            if (!form) return resolve();
            const holder = holders.find(h => h.id === form.querySelector("[name='holderId']")?.value) || holders[0];
            const fromKey = form.querySelector("[name='fromKey']")?.value;
            const toKey = form.querySelector("[name='toKey']")?.value;
            const amt = Math.max(0, Math.floor(Number(form.querySelector("[name='amount']")?.value) || 0));
            const w = readActorWallet(holder, currencies);
            if ((w[fromKey] || 0) < amt) {
              globalThis.ui?.notifications?.warn?.("Недостаточно средств для обмена.");
              return resolve();
            }
            const res = computeExchangeConversion({ fromCurrency: fromKey, toCurrency: toKey, amount: amt, market, currencies });
            if (!res.allowed) {
              globalThis.ui?.notifications?.warn?.(res.reason || "Обмен невозможен.");
              return resolve();
            }
            const fromC = resolveCurrency(fromKey, currencies);
            const toC = resolveCurrency(toKey, currencies);
            await holder.update({
              [`system.wallet.${fromKey}`]: (w[fromKey] || 0) - amt,
              [`system.wallet.${toKey}`]: (w[toKey] || 0) + res.outUnits
            });
            notifyTradeRefresh();
            changed = true;
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor: holder }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">⚖ Обмен валюты — ${esc(market?.short || "Меняла")}</div>
                <div class="roll-threshold"><b>${esc(holder.name)}</b>: ${formatCurrencyChatHtml(fromC, amt)} → ${formatCurrencyChatHtml(toC, res.outUnits)} (комиссия ${res.feePct}%)</div>
              </div>`
            }, chatMode()));
            resolve();
          }
        },
        cancel: { label: "Закрыть", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 490 }).render(true);
  });
  return changed;
}
