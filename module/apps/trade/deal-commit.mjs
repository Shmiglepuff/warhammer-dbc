// module/apps/trade/deal-commit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Атомарное проведение сделок Биржи и исполнение Контрактов обмена.
//  Вынесено из trade-exchange.mjs для чистой модульности, юнит-тестирования,
//  защиты от частичного списания (когда игрок не владеет кораблём) и работы
//  как локально, так и через GM-релей (`commitDeal` / `fulfillContract`).
// ════════════════════════════════════════════════════════════════════════════

import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import {
  applyQualityChoiceSelection,
  resolveQualityChoiceSpec,
  stampQualityOriginFlags
} from "../../constants/quality.mjs";
import {
  formatCurrencyAmount,
  formatCurrencyChatHtml,
  resolveCurrency
} from "../../constants/trade-currencies.mjs";
import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import { esc } from "../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";

function _fmtOc(n) {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

function _canEditActor(actor, user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  if (actor.isOwner) return true;
  return hasOwnerPerm(actor, user);
}

/**
 * Определяет, какие актёры реально затрагиваются сделкой, и достаточно ли у
 * текущего пользователя прав провести её локально (без частичного списания!).
 */
export function assessDealCommitAccess({
  dealRecord,
  ship = null,
  pc = null,
  recip = null,
  user = globalThis.game?.user,
  takeChange = false,
  changeTargetIsShip = false
} = {}) {
  const offerLots = Array.isArray(dealRecord?.offerLots) ? dealRecord.offerLots : [];
  const wantLots = Array.isArray(dealRecord?.wantLots) ? dealRecord.wantLots : [];

  const needsShipOffer = offerLots.some(l => Boolean(l?.shipItemId) || (l?.kind === "currency" && l?.walletSource === "ship"));
  const needsPcOffer = offerLots.some(l => Boolean(l?.actorItemId) || (l?.kind === "currency" && l?.walletSource !== "ship"));
  const needsShipWant = wantLots.some(l => (
    Boolean(l?.isCargo)
    || Boolean(l?.isShipComponent)
    || (l?.kind === "service" && ["supplies_month", "repair_light", "repair_heavy", "crew_pack"].includes(l.serviceKey))
    || (l?.kind === "currency" && Boolean(ship) && ((l?.currencyTier === "bullion" && Math.floor(Number(l.qty) || 0) >= 10) || !recip))
  )) || Boolean(takeChange && changeTargetIsShip);
  const needsRecipWant = wantLots.some(l => (
    (Boolean(l?.itemUuid) && !l?.isCargo && !l?.isShipComponent)
    || (l?.kind === "currency" && !(Boolean(ship) && ((l?.currencyTier === "bullion" && Math.floor(Number(l.qty) || 0) >= 10) || !recip)))
  )) || Boolean(takeChange && !changeTargetIsShip);

  const needsShip = needsShipOffer || needsShipWant;
  const needsPc = needsPcOffer;
  const needsRecip = needsRecipWant;

  const canEditShip = _canEditActor(ship, user);
  const canEditPc = _canEditActor(pc, user);
  const canEditRecip = _canEditActor(recip, user);

  const missingDirect = [];
  if (needsShip && (!ship || !canEditShip)) missingDirect.push(ship ? `корабль «${ship.name}»` : "корабль");
  if (needsPc && (!pc || !canEditPc)) missingDirect.push(pc ? `переговорщик «${pc.name}»` : "переговорщик");
  if (needsRecip && (!recip || !canEditRecip)) missingDirect.push(recip ? `получатель «${recip.name}»` : "получатель");

  const hasAnyPartyPerm = Boolean(
    user?.isGM
    || canEditShip
    || canEditPc
    || canEditRecip
    || (ship && ship.system?.shipRelation === "player")
  );

  return {
    needsShip,
    needsPc,
    needsRecip,
    canEditShip,
    canEditPc,
    canEditRecip,
    missingDirect,
    canCommitDirectly: missingDirect.length === 0,
    needsGmRelay: !user?.isGM && missingDirect.length > 0,
    hasAnyPartyPerm
  };
}

/**
 * Проверяет остатки кошельков и наличие отдаваемых предметов ДО любых мутаций,
 * чтобы не допустить частичного списания при ошибке.
 */
export function precheckDealResources({ dealRecord, ship = null, pc = null, activeCurrencies = [] } = {}) {
  const offerLots = Array.isArray(dealRecord?.offerLots) ? dealRecord.offerLots : [];
  const pcSpend = {};
  const shipSpend = {};
  const shipItemNeed = {};
  const pcItemNeed = {};

  for (const lot of offerLots) {
    if (!lot) continue;
    if (lot.kind === "currency" && lot.currencyKey) {
      const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
      if (lot.walletSource === "ship") shipSpend[lot.currencyKey] = (shipSpend[lot.currencyKey] || 0) + q;
      else pcSpend[lot.currencyKey] = (pcSpend[lot.currencyKey] || 0) + q;
    } else if (lot.shipItemId) {
      const q = Math.max(1, Math.floor(Number(lot.qty) || 1));
      shipItemNeed[lot.shipItemId] = (shipItemNeed[lot.shipItemId] || 0) + q;
    } else if (lot.actorItemId) {
      const q = Math.max(1, Math.floor(Number(lot.qty) || 1));
      pcItemNeed[lot.actorItemId] = (pcItemNeed[lot.actorItemId] || 0) + q;
    }
  }

  for (const [k, need] of Object.entries(pcSpend)) {
    const have = Math.max(0, Math.floor(Number(pc?.system?.wallet?.[k]) || 0));
    if (!pc || have < need) {
      const cur = resolveCurrency(k, activeCurrencies);
      return { ok: false, error: `Недостаточно средств у «${pc?.name || "переговорщика"}»: требуется ${formatCurrencyAmount(cur, need)}, доступно ${formatCurrencyAmount(cur, have)}.` };
    }
  }
  for (const [k, need] of Object.entries(shipSpend)) {
    const have = Math.max(0, Math.floor(Number(ship?.system?.wallet?.[k]) || 0));
    if (!ship || have < need) {
      const cur = resolveCurrency(k, activeCurrencies);
      return { ok: false, error: `Недостаточно средств в казне «${ship?.name || "корабля"}»: требуется ${formatCurrencyAmount(cur, need)}, доступно ${formatCurrencyAmount(cur, have)}.` };
    }
  }
  for (const [itemId, need] of Object.entries(shipItemNeed)) {
    const it = ship?.items?.get?.(itemId);
    const rawQ = it?.system?.quantity;
    const have = (rawQ !== undefined && rawQ !== null && rawQ !== "" && Number.isFinite(Number(rawQ)))
      ? Math.max(0, Math.floor(Number(rawQ)))
      : (it ? 1 : 0);
    if (!it || have < need) {
      return { ok: false, error: `В трюме корабля больше нет нужного количества груза (${it?.name || itemId}).` };
    }
  }
  for (const [itemId, need] of Object.entries(pcItemNeed)) {
    const it = pc?.items?.get?.(itemId);
    if (!it) {
      return { ok: false, error: `У «${pc?.name || "переговорщика"}» больше нет отдаваемого предмета.` };
    }
    const rawQ = it.system?.quantity;
    const curQ = (rawQ !== undefined && rawQ !== null && rawQ !== "" && Number.isFinite(Number(rawQ)))
      ? Math.max(0, Math.floor(Number(rawQ)))
      : 1;
    if (curQ < need) {
      return { ok: false, error: `У «${pc?.name || "переговорщика"}» недостаточно «${it.name}» (${curQ} < ${need}).` };
    }
  }
  return { ok: true, error: "" };
}

function _formatDealLotChatLi(item, activeCurrencies) {
  if (item.kind === "currency" && item.currencyKey) {
    const cur = resolveCurrency(item.currencyKey, activeCurrencies);
    return `<li>${formatCurrencyChatHtml(cur, item.qty, { showName: true })} (${esc(_fmtOc(item.effectiveValue))} ОЦ)</li>`;
  }
  const choice = item.qualityChoice?.label ? ` <em>(${esc(item.qualityChoice.label)})</em>` : "";
  return `<li>${esc(item.name)}${choice} ×${item.qty} (${esc(_fmtOc(item.effectiveValue))} ОЦ)</li>`;
}

/**
 * Атомарно проводит бартерную/денежную сделку между актёрами (списывает грузы,
 * предметы, валюту; выдаёт покупки, услуги, валюту и сдачу; публикует карточку чата).
 */
// Undo only writes made by this exchange. Keep the original embedded IDs and
// leave unrelated inventory, effects and wallet entries alone.
class TradeWrites {
  undo = [];

  async debit(actor, changes, ids) {
    if (changes.length) {
      const before = changes.map(({ _id }) => ({ _id, "system.quantity": actor.items.get(_id).system.quantity }));
      this.undo.push(() => actor.updateEmbeddedDocuments("Item", before));
      const rows = await actor.updateEmbeddedDocuments("Item", changes);
      if (Array.isArray(rows) && rows.length !== changes.length) throw Error("Списание отменено.");
    }
    if (ids.length) {
      const before = ids.map(id => actor.items.get(id).toObject());
      this.undo.push(async () => {
        const lost = before.filter(x => !actor.items.has(x._id));
        if (lost.length) await actor.createEmbeddedDocuments("Item", lost, { keepId: true, renderSheet: false });
      });
      await actor.deleteEmbeddedDocuments("Item", ids);
      if (ids.some(id => actor.items.has(id))) throw Error("Списание отменено.");
    }
  }

  async deliver(actor, items) {
    if (!items.length) return;
    if (!actor) throw Error("Нет получателя товара.");
    const docs = await actor.createEmbeddedDocuments("Item", items);
    if (!Array.isArray(docs)) throw Error("Выдача не подтверждена.");
    if (docs.length) this.undo.push(() => actor.deleteEmbeddedDocuments("Item", docs.map(d => d.id)));
    if (docs.length !== items.length) throw Error("Выдача части заказа отменена.");
  }

  async write(actor, patch) {
    const before = {};
    for (const k of Object.keys(patch)) before[k] = k.split(".").reduce((o, key) => o?.[key], actor) ?? 0;
    const updated = await actor.update(patch);
    // При отмене через preUpdate Foundry может вернуть undefined, как и для пустого diff.
    if (!updated && Object.entries(patch).some(([path, value]) =>
      path.split(".").reduce((o, key) => o?.[key], actor) !== value)) throw Error("Запись отменена.");
    this.undo.push(() => actor.update(before));
  }

  async rollback(error) {
    const failures = [];
    for (const undo of this.undo.reverse()) {
      try { await undo(); } catch (e) { failures.push(e); }
    }
    if (failures.length) throw new AggregateError([error, ...failures], "Обмен прерван. Проверьте незавершённый возврат.");
    throw error;
  }
}

async function resolveGoods(lots, resolveUuid) {
  const sources = new Map();
  for (const { itemUuid } of lots ?? []) {
    if (!itemUuid || sources.has(itemUuid)) continue;
    const doc = await Promise.resolve().then(() => resolveUuid(itemUuid)).catch(() => null);
    if (!doc) return null;
    sources.set(itemUuid, doc);
  }
  return sources;
}

export async function executeDealCommit({
  dealRecord,
  computedDeal,
  ship = null,
  pc = null,
  recip = null,
  activeCurrencies = [],
  takeChange = false,
  changeCur = null,
  changeUnits = 0,
  changeTargetIsShip = false,
  requester = globalThis.game?.user,
  resolveUuid = (u) => globalThis.fromUuid?.(u),
  postChat = true
} = {}) {
  if (!dealRecord || !computedDeal) {
    return { ok: false, error: "Сделка не найдена." };
  }
  const access = assessDealCommitAccess({
    dealRecord, ship, pc, recip, user: requester, takeChange, changeTargetIsShip
  });
  if (!access.canCommitDirectly) {
    return {
      ok: false,
      needsRelay: access.needsGmRelay,
      error: `Нет прав на изменение: ${access.missingDirect.join(", ")}.`
    };
  }

  const sources = await resolveGoods(dealRecord.wantLots, resolveUuid);
  if (!sources) return { ok: false, error: "Товар больше недоступен. Обновите сделку." };
  const check = precheckDealResources({ dealRecord, ship, pc, activeCurrencies });
  if (!check.ok) return check;

  const pcWalletDelta = {};
  const shipWalletDelta = {};
  const recipWalletDelta = {};

  for (const lot of (dealRecord.offerLots || [])) {
    if (lot.kind !== "currency" || !lot.currencyKey) continue;
    const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
    if (lot.walletSource === "ship") shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) - q;
    else pcWalletDelta[lot.currencyKey] = (pcWalletDelta[lot.currencyKey] || 0) - q;
  }

  const writes = new TradeWrites();
  const shipCreate = [];
  const recipCreate = [];
  try {
    // 1) Списание грузов корабля (агрегируем дублирующиеся shipItemId перед мутацией)
    if (access.canEditShip && ship) {
      const shipTakeById = new Map();
      for (const lot of (dealRecord.offerLots || [])) {
        if (!lot.shipItemId) continue;
        shipTakeById.set(lot.shipItemId, (shipTakeById.get(lot.shipItemId) || 0) + Math.max(1, Math.floor(Number(lot.qty) || 1)));
      }
      const toDelete = [];
      const toUpdate = [];
      for (const [itemId, take] of shipTakeById.entries()) {
        const it = ship.items.get(itemId);
        if (!it) continue;
        const rawQ = it.system?.quantity;
        const cur = (rawQ !== undefined && rawQ !== null && rawQ !== "" && Number.isFinite(Number(rawQ)))
          ? Math.max(0, Math.floor(Number(rawQ)))
          : 1;
        if (take >= cur) toDelete.push(it.id);
        else toUpdate.push({ _id: it.id, "system.quantity": cur - take });
      }
      await writes.debit(ship, toUpdate, toDelete);
    }

    // 2) Списание личных предметов переговорщика (агрегируем дублирующиеся actorItemId)
    if (access.canEditPc && pc) {
      const pcTakeById = new Map();
      for (const lot of (dealRecord.offerLots || [])) {
        if (!lot.actorItemId) continue;
        pcTakeById.set(lot.actorItemId, (pcTakeById.get(lot.actorItemId) || 0) + Math.max(1, Math.floor(Number(lot.qty) || 1)));
      }
      const pcDel = [];
      const pcUpd = [];
      for (const [itemId, take] of pcTakeById.entries()) {
        const it = pc.items.get(itemId);
        if (!it) continue;
        const rawQ = it.system?.quantity;
        const cur = (rawQ !== undefined && rawQ !== null && rawQ !== "" && Number.isFinite(Number(rawQ)))
          ? Math.max(0, Math.floor(Number(rawQ)))
          : 1;
        if (cur > take) pcUpd.push({ _id: it.id, "system.quantity": cur - take });
        else pcDel.push(it.id);
      }
      await writes.debit(pc, pcUpd, pcDel);
    }

    // 3) Выдача покупок, грузов, валюты и корабельных услуг


    const shipUpd = {};
    let addSupplies = 0, addHi = 0, addCp = 0;

    for (const lot of (dealRecord.wantLots || [])) {
      if (lot.kind === "currency" && lot.currencyKey) {
        const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
        if (lot.currencyTier === "bullion" && access.canEditShip && (!access.canEditRecip || q >= 10)) {
          shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) + q;
        } else if (access.canEditRecip) {
          recipWalletDelta[lot.currencyKey] = (recipWalletDelta[lot.currencyKey] || 0) + q;
        } else if (access.canEditShip) {
          shipWalletDelta[lot.currencyKey] = (shipWalletDelta[lot.currencyKey] || 0) + q;
        }
      } else if (lot.isCargo && lot.presetIdx != null && SHIP_CARGO_PRESETS[lot.presetIdx]) {
        const preset = SHIP_CARGO_PRESETS[lot.presetIdx];
        const sysClone = globalThis.foundry?.utils?.deepClone
          ? globalThis.foundry.utils.deepClone(preset.system)
          : structuredClone(preset.system);
        shipCreate.push({
          name: preset.name, type: "cargo", img: preset.img,
          system: { ...sysClone, quantity: Math.max(1, Number(lot.qty) || 1), origin: `Обмен · ${computedDeal.market.short}` }
        });
      } else if (lot.itemUuid) {
        const srcDoc = sources.get(lot.itemUuid);
        if (srcDoc) {
          const baseObj = typeof srcDoc.toObject === "function" ? srcDoc.toObject() : structuredClone(srcDoc);
          delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
          stampQualityOriginFlags(srcDoc, baseObj);
          if (baseObj.system && "quality" in baseObj.system && lot.quality) baseObj.system.quality = lot.quality;
          if (lot.qualityChoice) {
            const qSpec = resolveQualityChoiceSpec(srcDoc, lot.quality || baseObj.system?.quality);
            if (qSpec) applyQualityChoiceSelection(baseObj, qSpec, lot.qualityChoice.keys);
            else applyQualityChoiceSelection(baseObj, lot.qualityChoice);
          }
          const q = Math.max(1, Number(lot.qty) || 1);
          const clone = (o) => globalThis.foundry?.utils?.deepClone ? globalThis.foundry.utils.deepClone(o) : structuredClone(o);
          if (srcDoc.type === "component") {
            baseObj.system = { ...(baseObj.system || {}), stored: true };
            if (baseObj.system.weapon && typeof baseObj.system.weapon === "object") {
              baseObj.system.weapon = { ...baseObj.system.weapon, arc: "" };
            }
            for (let i = 0; i < Math.min(999, Math.floor(q)); i++) shipCreate.push(clone(baseObj));
          } else if (srcDoc.type === "cargo") {
            baseObj.system = { ...(baseObj.system || {}), quantity: q, origin: `Обмен · ${computedDeal.market.short}` };
            shipCreate.push(baseObj);
          } else if (baseObj.system && "quantity" in baseObj.system) {
            baseObj.system.quantity = q;
            recipCreate.push(baseObj);
          } else {
            for (let i = 0; i < Math.min(999, Math.floor(q)); i++) recipCreate.push(clone(baseObj));
          }
        }
      } else if (lot.kind === "service") {
        const q = Math.max(1, Number(lot.qty) || 1);
        if (lot.serviceKey === "supplies_month") addSupplies += q;
        if (lot.serviceKey === "repair_light" || lot.serviceKey === "repair_heavy") addHi += q;
        if (lot.serviceKey === "crew_pack") addCp += q * 5;
      }
    }

    await writes.deliver(ship, shipCreate);
    await writes.deliver(recip, recipCreate);

    if (access.canEditShip && ship) {
      if (addSupplies > 0) {
        const maxSup = Number(ship.system?.derived?.supplies?.max) || 6;
        shipUpd["system.supplies.value"] = Math.min(maxSup, (Number(ship.system?.supplies?.value) || 0) + addSupplies);
      }
      if (addHi > 0) {
        const maxHi = Number(ship.system?.derived?.hullIntegrityMax) || Number(ship.system?.hullIntegrity?.max) || 60;
        shipUpd["system.hullIntegrity.value"] = Math.min(maxHi, (Number(ship.system?.hullIntegrity?.value) || 0) + addHi);
      }
      if (addCp > 0) {
        const maxCp = Number(ship.system?.derived?.cpMax) || 100;
        shipUpd["system.crew.population"] = Math.min(maxCp, (Number(ship.system?.crew?.population) || 0) + addCp);
      }
      if (Object.keys(shipUpd).length) await writes.write(ship, shipUpd);
    }

    // 4) Сдача валютой площадки
    if (takeChange && changeCur && changeUnits > 0) {
      if (changeTargetIsShip && access.canEditShip) {
        shipWalletDelta[changeCur.key] = (shipWalletDelta[changeCur.key] || 0) + changeUnits;
      } else if (access.canEditRecip) {
        recipWalletDelta[changeCur.key] = (recipWalletDelta[changeCur.key] || 0) + changeUnits;
      } else if (access.canEditShip) {
        shipWalletDelta[changeCur.key] = (shipWalletDelta[changeCur.key] || 0) + changeUnits;
      }
    }

    // 5) Атомарное применение дельт кошельков (учитывая случай pc === recip)
    if (pc && recip && pc.id === recip.id) {
      for (const [k, v] of Object.entries(recipWalletDelta)) {
        pcWalletDelta[k] = (pcWalletDelta[k] || 0) + v;
      }
      for (const k of Object.keys(recipWalletDelta)) delete recipWalletDelta[k];
    }
    const applyWalletMap = async (targetActor, deltaMap, canEdit) => {
      if (!targetActor || !canEdit || !Object.keys(deltaMap).length) return;
      const upd = {};
      for (const [k, delta] of Object.entries(deltaMap)) {
        if (!delta) continue;
        const cur = Math.max(0, Math.floor(Number(targetActor.system?.wallet?.[k]) || 0));
        upd[`system.wallet.${k}`] = Math.max(0, cur + delta);
      }
      if (Object.keys(upd).length) await writes.write(targetActor, upd);
    };
    await applyWalletMap(pc, pcWalletDelta, access.canEditPc);
    await applyWalletMap(recip, recipWalletDelta, access.canEditRecip);
    await applyWalletMap(ship, shipWalletDelta, access.canEditShip);
  } catch (error) {
    return writes.rollback(error);
  }

  // 6) Карточка в чат с фирменными SVG-эмблемами валют
  if (postChat && globalThis.ChatMessage?.create) {
    const changeNoteHtml = (takeChange && changeCur && changeUnits > 0)
      ? `<br/><b>Сдача:</b> ${formatCurrencyChatHtml(changeCur, changeUnits)}`
      : "";
    const offSummary = computedDeal.offerItems.map(i => _formatDealLotChatLi(i, activeCurrencies)).join("") || "<li>—</li>";
    const wantSummary = computedDeal.wantItems.map(i => _formatDealLotChatLi(i, activeCurrencies)).join("") || "<li>—</li>";
    try { await globalThis.ChatMessage.create(applyChatMode({
      speaker: globalThis.ChatMessage.getSpeaker({ actor: ship || pc }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">📦 Сделка закрыта — ${esc(computedDeal.market.short)} (${esc(ship?.name || pc?.name || "Группа")})</div>
        <div class="roll-threshold"><b>Списано (${esc(_fmtOc(computedDeal.offerEffective))} ОЦ):</b><ul style="margin:3px 0;padding-left:16px;">${offSummary}</ul>
        <b>Получено (${esc(_fmtOc(computedDeal.wantEffective))} ОЦ${recipCreate.length && recip ? ` → ${esc(recip.name)}` : ""}):</b><ul style="margin:3px 0;padding-left:16px;">${wantSummary}</ul>${changeNoteHtml}</div>
      </div>`
    }, chatMode())); } catch (error) {
      console.warn("Обмен выполнен, сообщение не опубликовано.", error);
      globalThis.ui?.notifications?.warn?.("Обмен выполнен. Не удалось опубликовать сообщение.");
    }
  }

  return {
    ok: true,
    error: "",
    recipCreatedCount: recipCreate.length,
    shipCreatedCount: shipCreate.length,
    summary: `${computedDeal.offerItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"} ⇄ ${computedDeal.wantItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"}`
  };
}

/**
 * Атомарно исполняет Контракт обмена (строго ГМ-only) и выдаёт обещанные предметы/грузы/валюту.
 */
export async function executeContractFulfill({
  contract,
  ship = null,
  recip = null,
  requester = globalThis.game?.user,
  resolveUuid = (u) => globalThis.fromUuid?.(u)
} = {}) {
  if (!requester?.isGM) {
    return { ok: false, error: "Исполнять контракты и выдавать награду может только Ведущий." };
  }
  if (!contract) return { ok: false, error: "Контракт не найден." };
  if (contract.status === "completed") {
    return { ok: false, error: "Контракт уже был исполнен ранее." };
  }

  const sources = await resolveGoods(contract.rewardItems, resolveUuid);
  if (!sources) return { ok: false, error: "Награда недоступна. Обновите контракт." };
  const canEditShip = Boolean(ship);
  const canEditRecip = Boolean(recip);
  const shipCreate = [];
  const recipCreate = [];
  const shipWalletAdd = {};
  const recipWalletAdd = {};
  const clone = (o) => globalThis.foundry?.utils?.deepClone ? globalThis.foundry.utils.deepClone(o) : structuredClone(o);

  let unroutableCurrency = false;
  for (const lot of (contract.rewardItems || [])) {
    if (lot.kind === "currency" && lot.currencyKey) {
      const q = Math.max(1, Math.floor(Number(lot.qty) || 0));
      if (lot.walletSource === "ship" && canEditShip) {
        shipWalletAdd[lot.currencyKey] = (shipWalletAdd[lot.currencyKey] || 0) + q;
      } else if (canEditRecip) {
        recipWalletAdd[lot.currencyKey] = (recipWalletAdd[lot.currencyKey] || 0) + q;
      } else if (canEditShip) {
        shipWalletAdd[lot.currencyKey] = (shipWalletAdd[lot.currencyKey] || 0) + q;
      } else {
        unroutableCurrency = true;
      }
    } else if (lot.isCargo && lot.presetIdx != null && SHIP_CARGO_PRESETS[lot.presetIdx]) {
      const preset = SHIP_CARGO_PRESETS[lot.presetIdx];
      shipCreate.push({
        name: preset.name, type: "cargo", img: preset.img,
        system: { ...clone(preset.system), quantity: Math.max(1, Number(lot.qty) || 1), origin: `Контракт · ${contract.counterparty || contract.title}` }
      });
    } else if (lot.itemUuid) {
      const srcDoc = sources.get(lot.itemUuid);
      if (srcDoc) {
        const baseObj = typeof srcDoc.toObject === "function" ? srcDoc.toObject() : clone(srcDoc);
        delete baseObj._id; delete baseObj.folder; delete baseObj.sort;
        stampQualityOriginFlags(srcDoc, baseObj);
        if (baseObj.system && "quality" in baseObj.system && lot.quality) baseObj.system.quality = lot.quality;
        if (lot.qualityChoice) {
          const qSpec = resolveQualityChoiceSpec(srcDoc, lot.quality || baseObj.system?.quality);
          if (qSpec) applyQualityChoiceSelection(baseObj, qSpec, lot.qualityChoice.keys);
          else applyQualityChoiceSelection(baseObj, lot.qualityChoice);
        }
        const q = Math.max(1, Number(lot.qty) || 1);
        if (srcDoc.type === "component") {
          baseObj.system = { ...(baseObj.system || {}), stored: true };
          if (baseObj.system.weapon && typeof baseObj.system.weapon === "object") {
            baseObj.system.weapon = { ...baseObj.system.weapon, arc: "" };
          }
          for (let i = 0; i < Math.min(999, Math.floor(q)); i++) shipCreate.push(clone(baseObj));
        } else if (srcDoc.type === "cargo") {
          baseObj.system = { ...(baseObj.system || {}), quantity: q, origin: `Контракт · ${contract.counterparty || contract.title}` };
          shipCreate.push(baseObj);
        } else if (baseObj.system && "quantity" in baseObj.system) {
          baseObj.system.quantity = q;
          recipCreate.push(baseObj);
        } else {
          for (let i = 0; i < Math.min(999, Math.floor(q)); i++) recipCreate.push(clone(baseObj));
        }
      }
    }
  }

  if (unroutableCurrency) {
    return { ok: false, error: "Для выдачи валютной награды контракта выберите получателя или корабль с правами редактирования." };
  }
  if ((shipCreate.length || Object.keys(shipWalletAdd).length) && (!ship || !canEditShip)) {
    return { ok: false, error: "Для выдачи корабельных наград контракта нужен корабль с правами редактирования." };
  }
  if ((recipCreate.length || Object.keys(recipWalletAdd).length) && (!recip || !canEditRecip)) {
    return { ok: false, error: "Для выдачи личных наград контракта нужен получатель с правами редактирования." };
  }

  const writes = new TradeWrites();
  try {
    await writes.deliver(ship, shipCreate);
    await writes.deliver(recip, recipCreate);
    if (canEditShip && Object.keys(shipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(shipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(ship.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await writes.write(ship, wUpd);
    }
    if (canEditRecip && Object.keys(recipWalletAdd).length) {
      const wUpd = {};
      for (const [k, delta] of Object.entries(recipWalletAdd)) {
        const cur = Math.max(0, Math.floor(Number(recip.system?.wallet?.[k]) || 0));
        wUpd[`system.wallet.${k}`] = cur + delta;
      }
      await writes.write(recip, wUpd);
    }
  } catch (error) {
    return writes.rollback(error);
  }

  const doneMilestones = (contract.milestones || []).map(m => ({ ...m, done: true }));
  return {
    ok: true,
    error: "",
    recipCreatedCount: recipCreate.length,
    shipCreatedCount: shipCreate.length,
    doneMilestones
  };
}
