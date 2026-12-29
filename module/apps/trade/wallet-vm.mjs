// module/apps/trade/wallet-vm.mjs
// Лёгкий ViewModel кошелька персонажа и корабельной казны (выделен из wallet-ui.mjs,
// чтобы лист персонажа не тянул диалоги торговли и редактор валют в eager boot).

import {
  readActorWallet,
  resolveCurrencyIcon,
  resolveArchivedCurrencyMeta,
  formatCurrencyAmount,
  formatCurrencyRatio,
  formatOcDecimal,
  mergeTradeCurrencies
} from "../../constants/trade-currencies.mjs";
import { isPlayerWalletLocked } from "./store.mjs";

const NS = "warhammer-dbc";

export function loadWorldCustomCurrencies() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "customTradeCurrencies");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function loadWorldHiddenCurrencies() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "hiddenTradeCurrencies");
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

export function getActiveTradeCurrencies() {
  return mergeTradeCurrencies(loadWorldCustomCurrencies(), loadWorldHiddenCurrencies());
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
