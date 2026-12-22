// module/sheets/character/creation/gear-exchange.mjs
// Чистый исполнитель обмена 1 предмета на листе актора на до 3 модификаций ≤ R2 (DoomBC Core, стр. 23).

import {
  GEAR_MOD_EXCHANGE_COUNT,
  GEAR_MOD_EXCHANGE_MAX_RARITY,
  GEAR_MOD_EXCHANGE_PACKS,
  creationGearDocAllowed,
  effectiveGearRarity,
  isExchangeableActorItem
} from "./gear-rules.mjs";
import { gearNameRu } from "../../../constants/gear-localization.mjs";
import { stampQualityOriginFlags } from "../../../constants/quality.mjs";
import { esc } from "../../../helpers/html.mjs";
import { inOwnerTurn } from "../../../helpers/document-turn.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";

const NS = "warhammer-dbc";
const _canEdit = (actor) => !!(actor && (globalThis.game?.user?.isGM || actor.isOwner));

export function buildActorGearCtx(actor) {
  const sys = actor?.system || {};
  const raceKey = String(sys.race || "");
  return {
    raceKey,
    subKey: String(sys.subrace || ""),
    archKey: String(sys.archetypeKey || actor?.getFlag?.(NS, "archetypeKey") || ""),
    align: String(sys.alignment || ""),
    isAstartes: raceKey === "astartes",
    legion: String(sys.geneSeed?.legion || ""),
    cultLegion: String(sys.geneSeed?.cultureLegion || sys.geneSeed?.legion || ""),
    chapter: String(sys.geneSeed?.chapter || ""),
    ynnariPast: String(sys.ynnariPast || ""),
    harlequinPast: String(sys.harlequinPast || ""),
    harlequinMasque: String(sys.harlequinMasque || ""),
    arch: { name: String(sys.archetype || ""), isPsyker: !!sys.isPsyker, isTechpriest: !!sys.isTechpriest },
    aeldariOrigin: {
      worldId: String(sys.world || ""),
      bandId: String(sys.band || ""),
      districtId: String(sys.drukhariDistrict || ""),
      factionId: String(sys.drukhariFaction || ""),
      harlequinMasque: String(sys.harlequinMasque || "")
    },
    talents: (actor?.items || []).filter(i => i.type === "talent").map(i => i.name),
    actorItems: [...(actor?.items || [])]
  };
}

/**
 * Чистый исполнитель обмена 1 предмета на до 3 модификаций ≤ R2 (DoomBC, стр. 23).
 * Принимает `mods`: массив `{ ref: "pack|id", targetId?: string, doc?: object }`.
 */
export async function executeActorGearModExchange(actor, request = {}) {
  if (!_canEdit(actor)) return { ok: false, error: "Недостаточно прав для изменения персонажа." };
  return inOwnerTurn(actor, "gearExchange", () => exchange(actor, request));
}

async function exchange(actor, { itemId, mods = [], gmBypassFaction = false } = {}) {
  if (!_canEdit(actor)) return { ok: false, error: "Недостаточно прав для изменения персонажа." };
  const traded = actor.items?.get ? actor.items.get(itemId) : (actor.items || []).find(i => i.id === itemId);
  if (!traded || !isExchangeableActorItem(traded)) {
    return { ok: false, error: "Выбранный предмет нельзя обменять на модификации." };
  }
  if (!Array.isArray(mods) || !mods.length || mods.length > GEAR_MOD_EXCHANGE_COUNT) {
    return { ok: false, error: `Выберите от 1 до ${GEAR_MOD_EXCHANGE_COUNT} модификаций.` };
  }

  const isGM = Boolean(globalThis.game?.user?.isGM);
  const bypass = Boolean(gmBypassFaction && isGM);
  const ctx = buildActorGearCtx(actor);

  const packsToLoad = [...new Set(
    mods
      .filter(m => !m?.doc)
      .map(m => String(m?.ref || "").split("|")[0])
      .filter(p => GEAR_MOD_EXCHANGE_PACKS.includes(p))
  )];
  const docsByPack = new Map(await Promise.all(packsToLoad.map(async pid => [pid, await packDocs(`warhammer-dbc.${pid}`)])));

  const toCreate = [];
  const summaryRows = [];
  const remainingHostMap = new Map(
    [...(actor.items || [])]
      .filter(i => i.id !== traded.id || (["gear", "tool", "drug"].includes(traded.type) && Number(traded.system?.quantity) > 1))
      .map(i => [i.id, i])
  );

  for (const entry of mods) {
    const [packId, docId] = String(entry?.ref || "").split("|");
    if (!entry?.doc && (!GEAR_MOD_EXCHANGE_PACKS.includes(packId) || !docId)) {
      return { ok: false, error: "Одна из выбранных модификаций не найдена в разрешённых компендиумах." };
    }
    const doc = entry?.doc || (docsByPack.get(packId) || []).find(d => (d.id || d._id) === docId);
    if (!doc) return { ok: false, error: "Не удалось загрузить одну из выбранных модификаций — обмен отменён." };
    const eff = effectiveGearRarity(doc, ctx);
    if (!bypass) {
      const reqKind = doc.type === "weaponMod" ? "weaponMod" : packId === "armour-systems" ? "system" : "armorMod";
      const ok = creationGearDocAllowed(doc, { kind: reqKind, rarity: GEAR_MOD_EXCHANGE_MAX_RARITY, allowEldarModsForDrukhari: true }, ctx);
      if (!ok || eff.rarity > GEAR_MOD_EXCHANGE_MAX_RARITY) {
        return { ok: false, error: `Модификация «${gearNameRu(doc.name)}» превышает лимит R${GEAR_MOD_EXCHANGE_MAX_RARITY} или недоступна фракции.` };
      }
    } else if (eff.rarity > GEAR_MOD_EXCHANGE_MAX_RARITY) {
      return { ok: false, error: `Модификация «${gearNameRu(doc.name)}» превышает лимит R${GEAR_MOD_EXCHANGE_MAX_RARITY}.` };
    }

    const d = typeof doc.toObject === "function"
      ? doc.toObject()
      : (globalThis.foundry?.utils?.deepClone ? globalThis.foundry.utils.deepClone(doc) : structuredClone(doc));
    delete d._id; delete d.folder; delete d.sort;
    stampQualityOriginFlags(doc, d);
    const host = entry?.targetId ? remainingHostMap.get(entry.targetId) : null;
    const isPowerSys = packId === "armour-systems" || d.system?.category === "powerSystem";
    const hostOk = host && (
      (d.type === "weaponMod" && host.type === "weapon")
      || (isPowerSys && host.type === "armor" && (["power", "aspect", "drukhari"].includes(host.system?.armorType) || /power\s+armou?r|силов[а-яё]*\s+брон|mk\s*x/i.test(String(host.name || ""))))
      || (!isPowerSys && d.type === "armorMod" && ["armor", "implant", "cybernetic"].includes(host.type))
    );
    d.system = {
      ...(d.system || {}),
      installedOn: hostOk ? host.id : ""
    };
    d.flags = {
      ...(d.flags || {}),
      [NS]: {
        ...((d.flags || {})[NS] || {}),
        exchangedFrom: traded.name
      }
    };
    toCreate.push(d);
    summaryRows.push({
      name: gearNameRu(doc.name),
      rarity: eff.rarity,
      hostName: hostOk ? gearNameRu(host.name) : ""
    });
  }

  if (!toCreate.length) return { ok: false, error: "Не удалось загрузить выбранные модификации." };

  const tradedName = gearNameRu(traded.name);
  const stackable = ["gear", "tool", "drug"].includes(traded.type);
  const curQty = Number(traded.system?.quantity);
  const partial = stackable && Number.isFinite(curQty) && curQty > 1;
  const slot = actor.getFlag(NS, "stowage")?.[traded.id];
  const remove = [traded], detach = [];
  if (!partial) {
    for (const it of actor.items) {
      if (!["weaponMod", "armorMod"].includes(it.type) || it.system?.installedOn !== traded.id) continue;
      if (it.getFlag(NS, "builtIn")) remove.push(it);
      else detach.push({ _id: it.id, "system.installedOn": "" });
    }
  }
  const snapshots = remove.map(it => it.toObject());
  // До подтверждённой выдачи никакие исходные предметы не изменяются.
  const created = await actor.createEmbeddedDocuments("Item", toCreate);
  try {
    if (created.length !== toCreate.length) throw Error("Выдача модификаций отменена.");
    if (partial) {
      await traded.update({ "system.quantity": curQty - 1 });
      if (traded.system.quantity !== curQty - 1) throw Error("Списание из стопки отменено.");
    } else {
      if (slot != null) await actor.update({ [`flags.${NS}.stowage.-=${traded.id}`]: null });
      if (detach.length) await actor.updateEmbeddedDocuments("Item", detach);
      if (detach.some(x => actor.items.get(x._id)?.system.installedOn)) throw Error("Не удалось снять модификации.");
      await actor.deleteEmbeddedDocuments("Item", remove.map(it => it.id));
      if (remove.some(it => actor.items.has(it.id))) throw Error("Списание предмета отменено.");
    }
  } catch (error) {
    const missing = snapshots.filter(it => !actor.items.has(it._id));
    if (missing.length) await actor.createEmbeddedDocuments("Item", missing, { keepId: true });
    if (partial && traded.system.quantity === curQty - 1) await traded.update({ "system.quantity": curQty });
    if (detach.length) await actor.updateEmbeddedDocuments("Item", detach.map(x => ({ ...x, "system.installedOn": traded.id })));
    if (!partial && slot != null) await actor.update({ [`flags.${NS}.stowage.${traded.id}`]: slot });
    if (created.length) await actor.deleteEmbeddedDocuments("Item", created.map(it => it.id));
    throw error;
  }

  if (globalThis.ChatMessage?.create) {
    const modItemsHtml = summaryRows.map(m =>
      `<li><b>${esc(m.name)}</b> <small>(R ${m.rarity})</small>${m.hostName ? ` → <em>${esc(m.hostName)}</em>` : ""}</li>`
    ).join("");
    await globalThis.ChatMessage.create({
      content: `<div class="wh-roll-result"><div class="roll-header">⇄ Обмен снаряжения на модификации — ${esc(actor.name)}</div>
        <div style="margin:4px 0;font-size:.92em;">Обменяно: <b>${esc(tradedName)}</b></div>
        <ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${modItemsHtml}</ul>
        <div style="font-size:.8em;opacity:.72;">Корбук DoomBC, стр. 23 · до ${GEAR_MOD_EXCHANGE_COUNT} модификаций редкостью ≤ R${GEAR_MOD_EXCHANGE_MAX_RARITY}.</div></div>`,
      speaker: { alias: actor.name }
    });
  }

  return { ok: true, removedName: tradedName, createdCount: created.length, createdNames: summaryRows.map(m => m.name) };
}
