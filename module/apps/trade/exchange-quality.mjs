// module/apps/trade/exchange-quality.mjs
// Диалоги кастомных ОЦ, выбора вариантов качества (Quality Choice) и браузера Арсенала для Биржи.

import {
  resolveMarket,
  computeLotBaseValue,
  itemDocToTradeLot
} from "../../constants/trade-barter.mjs";
import { getActiveTradeMarkets } from "../trade-market-editor.mjs";
import { fmtOc } from "./contracts-ui.mjs";
import {
  buildQualityChoicePayload,
  renderQualityChoiceHtml,
  resolveQualityChoiceSpec,
  toggleQualityChoiceKey
} from "../../constants/quality.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { nextTradeLotId } from "./exchange-helpers.mjs";

export async function promptCustomPriceDialog(lot) {
  const curAuto = Math.round(computeLotBaseValue({ ...lot, customUnitValue: null, qty: 1 }));
  const curVal = Number.isFinite(Number(lot.customUnitValue)) && Number(lot.customUnitValue) > 0
    ? Math.round(Number(lot.customUnitValue))
    : curAuto;

  let applied = null;
  await new Promise((resolve) => {
    new WhDialog({
      title: `Кастомные ОЦ / ед.: ${lot.name}`,
      content: `<div class="tx-ed-form">
        <p style="margin:0;font-size:12px;">Авторасчёт базы за 1 ед.: <b>${esc(fmtOc(curAuto))} ОЦ</b>.</p>
        <label><span>Договорная базовая цена за 1 ед. (ОЦ)</span>
          <input type="number" inputmode="numeric" name="customUnit" value="${curVal}" min="1" max="5000000" step="1"/>
        </label>
      </div>`,
      buttons: {
        ok: {
          label: "Применить", default: true,
          callback: (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const v = Number(root?.querySelector("[name='customUnit']")?.value);
            if (Number.isFinite(v) && v > 0) applied = Math.round(v);
            resolve();
          }
        },
        reset: { label: "Сбросить на авто", callback: () => { applied = 0; resolve(); } },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 390 }).render(true);
  });
  return applied;
}

export async function resolveChoiceSpecsForLots(lots, pc = null) {
  const out = new Map();
  const list = (lots || []).filter(l => l && l.kind !== "service" && l.kind !== "contract" && l.kind !== "currency" && !l.isCargo && (l.itemUuid || l.actorItemId));
  if (!list.length) return out;
  const docCache = new Map();
  await Promise.all(list.map(async (lot) => {
    let doc = null;
    if (lot.actorItemId && pc?.items?.get) {
      doc = pc.items.get(lot.actorItemId) || null;
    } else if (lot.itemUuid) {
      if (!docCache.has(lot.itemUuid)) {
        docCache.set(lot.itemUuid, fromUuid(lot.itemUuid).catch(() => null));
      }
      doc = await docCache.get(lot.itemUuid);
    }
    if (!doc) return;
    const spec = resolveQualityChoiceSpec(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
    if (spec) out.set(lot.id, spec);
  }));
  return out;
}

export async function promptQualityChoiceDialog(doc, quality, initialKeys = null, { titlePrefix = "Выбор варианта качества" } = {}) {
  const initSpec = resolveQualityChoiceSpec(doc, quality, initialKeys);
  if (!initSpec) return null;
  let curKeys = [...initSpec.selected];
  let confirmed = false;
  const itemName = gearNameRu(doc.name) || doc.name;

  await new Promise((resolve) => {
    const dlg = new WhDialog({
      title: `${titlePrefix} — ${itemName}`,
      content: `<div class="tx-qchoice-modal" data-qchoice-modal="1">
        ${renderQualityChoiceHtml(initSpec, { compact: false, editable: true })}
      </div>`,
      buttons: {
        save: {
          label: "Применить",
          icon: "<i class='fa-solid fa-check'></i>",
          default: true,
          callback: () => { confirmed = true; resolve(); }
        },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        const box = root?.querySelector("[data-qchoice-modal]");
        if (!box) return;
        box.addEventListener("click", (ev) => {
          const opt = ev.target?.closest?.("[data-qpick-key]");
          if (!opt) return;
          const liveSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
          if (!liveSpec) return;
          curKeys = toggleQualityChoiceKey(liveSpec, curKeys, opt.dataset.qpickKey);
          const nextSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
          box.innerHTML = renderQualityChoiceHtml(nextSpec, { compact: false, editable: true });
        });
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 520 });
    dlg.render(true);
  });

  if (!confirmed) return null;
  const finalSpec = resolveQualityChoiceSpec(doc, quality, curKeys);
  return finalSpec ? { spec: finalSpec, payload: buildQualityChoicePayload(finalSpec) } : null;
}

export async function pickLotQualityChoice(app, { scope = "deal", side = "want", lotId = "" } = {}) {
  if (!lotId) return;
  if (scope === "contract") {
    const c = app._activeContract();
    if (!c) return;
    const lot = (c.rewardItems || []).find(r => r.id === lotId);
    if (!lot?.itemUuid) return;
    const doc = await fromUuid(lot.itemUuid).catch(() => null);
    if (!doc) return;
    const res = await promptQualityChoiceDialog(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
    if (!res) return;
    const nextRew = (c.rewardItems || []).map(r => {
      if (r.id !== lotId) return r;
      const copy = { ...r };
      if (res.payload) copy.qualityChoice = res.payload;
      else delete copy.qualityChoice;
      return copy;
    });
    c.rewardItems = nextRew;
    await app._persistContract(c, { rewardItems: nextRew });
    app.render();
    return;
  }

  const d = app._activeDeal();
  const key = side === "offer" ? "offerLots" : "wantLots";
  const lot = (d[key] || []).find(x => x.id === lotId);
  if (!lot) return;
  const pc = app._negotiatorActor(d);
  const doc = lot.actorItemId
    ? pc?.items?.get?.(lot.actorItemId)
    : (lot.itemUuid ? await fromUuid(lot.itemUuid).catch(() => null) : null);
  if (!doc) return;
  const res = await promptQualityChoiceDialog(doc, lot.quality || "common", lot.qualityChoice?.keys ?? null);
  if (!res) return;
  if (res.payload) lot.qualityChoice = res.payload;
  else delete lot.qualityChoice;
  await app._persistDeal(d, { [key]: d[key] });
  app.render();
}

export async function openTradeLibrary(app, side = "want", initialTab = "weapons") {
  const d = app._activeDeal();
  const activeMarkets = getActiveTradeMarkets();
  const market = resolveMarket(d.marketKey, activeMarkets);
  const { openArsenalBrowser } = await import("../../sheets/character/picker-gear.mjs");
  return openArsenalBrowser({
    actor: app._negotiatorActor(d),
    title: side === "contract"
      ? "Библиотека Арсенала → Награда контракта"
      : side === "want"
        ? `Библиотека Арсенала → Запрос (${market.short})`
        : `Библиотека Арсенала → Предложение (${market.short})`,
    initialTab,
    includeShip: true,
    tradeSide: side === "offer" ? "offer" : "want",
    market,
    markets: activeMarkets,
    pickLabel: side === "contract" ? "+ В награду" : (side === "want" ? "+ В запрос" : "+ В чашу"),
    onPick: async (doc, { quality, scale, qty, qualityChoice } = {}) => {
      const spec = resolveQualityChoiceSpec(doc, quality, qualityChoice?.keys);
      const effChoice = qualityChoice || buildQualityChoicePayload(spec);
      const lot = {
        id: nextTradeLotId(),
        img: resolveSheetItemIcon(doc),
        ...itemDocToTradeLot(doc, { qualityOverride: quality, scale, qty }),
        ...(effChoice ? { qualityChoice: effChoice } : {})
      };
      const sameChoice = (a, b) => JSON.stringify(a?.keys || []) === JSON.stringify(b?.keys || []);
      if (side === "contract") {
        const c = app._activeContract();
        if (!c) return;
        const dup = (c.rewardItems || []).find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && sameChoice(x.qualityChoice, lot.qualityChoice));
        if (dup) dup.qty = (Number(dup.qty) || 1) + (Number(lot.qty) || 1);
        else c.rewardItems = [...(c.rewardItems || []), lot];
        await app._persistContract(c, { rewardItems: c.rewardItems });
        globalThis.ui?.notifications?.info?.(`${lot.name}${effChoice?.label ? ` (${effChoice.label})` : ""} — добавлено в награду контракта.`);
        app.render();
        return;
      }
      const cur = app._activeDeal();
      const key = side === "want" ? "wantLots" : "offerLots";
      const targetArr = cur[key] || [];
      const dup = targetArr.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale && sameChoice(x.qualityChoice, lot.qualityChoice));
      if (dup) dup.qty = (Number(dup.qty) || 1) + (Number(lot.qty) || 1);
      else targetArr.push(lot);
      cur[key] = targetArr;
      cur.lastOutcome = null;
      await app._persistDeal(cur, { [key]: targetArr, lastOutcome: null });
      globalThis.ui?.notifications?.info?.(`${lot.name}${effChoice?.label ? ` (${effChoice.label})` : ""} — добавлено ${side === "want" ? "в запрос" : "в предложение"}.`);
      app.render();
    }
  });
}
