// module/automation/rules/elite/gear-grant.mjs
// Выдача найденного стартового снаряжения элитного архетипа актору с дедупликацией имплантов и отчётом в чат.

import { NS, esc, isActiveGM, postChatCard } from "../../core/utils.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";
import { classifyImplant } from "../../../constants/body-map.mjs";
import {
  ALL_GEAR_CATEGORIES,
  parseGearTokens,
  normalizeGearName,
  resolveGearFromPacks
} from "./gear-parser.mjs";

let _coldTradeCatalogP = null;
const loadColdTradeCatalog = () => (_coldTradeCatalogP ??= import("../../../constants/elites/cold-trade-catalog.mjs"));

const PAIRED_IMPLANT_KINDS = new Set(["eye", "arm", "leg"]);
const STACKABLE_ITEM_TYPES = new Set(["gear", "ammo", "drug", "tool"]);

/**
 * Foundry-хелпер: выдать актору найденное стартовое снаряжение элитного архетипа
 * и опционально опубликовать в чат экранированную сводку о выданных и ненайденных позициях.
 * Если передан `grantFlag`, помечает созданные предметы флагом `flags[NS].eliteGrant = grantFlag`.
 */
export async function grantResolvedEliteGear(actor, gearString, {
  eliteName = "",
  grantFlag = "",
  packDocsMap = null,
  postChat = true,
  packDocsFn = packDocs
} = {}) {
  if (!actor || (!actor.isOwner && !isActiveGM())) {
    return { created: [], matched: [], unmatched: parseGearTokens(gearString) };
  }

  let packsMap = packDocsMap;
  if (!packsMap && globalThis.game?.packs) {
    const entries = await Promise.all(ALL_GEAR_CATEGORIES.map(async cat => {
      const id = `${NS}.${cat}`;
      const pack = globalThis.game.packs.get(id);
      if (!pack || typeof pack.getDocuments !== "function") return [cat, []];
      const docs = await packDocsFn(id).catch(() => []);
      return [cat, docs];
    }));
    packsMap = Object.fromEntries(entries);
  }

  const resolved = resolveGearFromPacks(gearString, packsMap || {});
  const matched = [...resolved.matched];
  const unmatched = [];
  if (resolved.unmatched.length > 0) {
    const { findColdTradeArsenalItemByName } = await loadColdTradeCatalog();
    for (const tok of resolved.unmatched) {
      const branches = String(tok.name || "").split(/\s+(?:или|or)\s+/i).map(s => s.trim()).filter(Boolean);
      const probes = [...branches, ...(tok.alias ? [tok.alias] : [])];
      let fallbackDoc = null;
      for (const q of probes) {
        fallbackDoc = findColdTradeArsenalItemByName(q);
        if (fallbackDoc) break;
      }
      if (fallbackDoc) {
        matched.push({
          token: tok,
          doc: fallbackDoc,
          packKey: "cold-trade-arsenal",
          matchType: "catalog-fallback",
          qty: tok.qty || 1,
          quality: tok.quality || null
        });
      } else {
        unmatched.push(tok);
      }
    }
  }
  const toCreate = [];
  const actuallyGranted = [];
  const existingItems = Array.isArray(actor.items) ? actor.items
    : (actor.items?.contents ? actor.items.contents : (actor.items ? [...actor.items] : []));
  const implantCounts = new Map();
  for (const it of existingItems) {
    if (it?.type !== "implant" && it?.type !== "cybernetic") continue;
    const k = normalizeGearName(it.name);
    if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
  }

  for (const m of matched) {
    const base = typeof m.doc.toObject === "function" ? m.doc.toObject() : { ...m.doc };
    delete base._id;
    base.system = { ...(base.system || {}) };
    // Качество уже точно определено по победившей альтернативе в resolveGearFromPacks (без протечки через token.raw).
    if (m.quality) {
      base.system.quality = m.quality;
    }
    const isImplant = base.type === "implant" || base.type === "cybernetic";
    if (grantFlag || isImplant) {
      base.flags = {
        ...(base.flags || {}),
        [NS]: {
          ...(base.flags?.[NS] || {}),
          ...(grantFlag ? { eliteGrant: grantFlag } : {}),
          ...(isImplant ? { installed: true } : {})
        }
      };
    }
    if (isImplant) {
      const k = normalizeGearName(base.name);
      const kind = classifyImplant(base.name, base.system?.installed)?.kind || null;
      const limit = PAIRED_IMPLANT_KINDS.has(kind) ? 2 : 1;
      const have = implantCounts.get(k) || 0;
      const wantQty = Math.max(1, Number(m.qty) || 1);
      const addCount = Math.max(0, Math.min(wantQty, limit - have));
      for (let i = 0; i < addCount; i++) {
        toCreate.push(i === 0 ? base : structuredClone(base));
      }
      if (addCount > 0) {
        if (k) implantCounts.set(k, have + addCount);
        actuallyGranted.push({ name: m.doc.name, qty: addCount });
      }
      continue;
    }
    if (m.qty > 1) {
      if ("quantity" in base.system || STACKABLE_ITEM_TYPES.has(base.type)) {
        base.system.quantity = m.qty;
      } else {
        for (let i = 0; i < m.qty; i++) {
          toCreate.push(structuredClone(base));
        }
        actuallyGranted.push({ name: m.doc.name, qty: m.qty });
        continue;
      }
    }
    toCreate.push(base);
    actuallyGranted.push({ name: m.doc.name, qty: m.qty || 1 });
  }

  let created = [];
  if (toCreate.length && typeof actor.createEmbeddedDocuments === "function") {
    created = await actor.createEmbeddedDocuments("Item", toCreate);
  }

  if (postChat) {
    const titleName = eliteName || grantFlag;
    const lines = [];
    if (actuallyGranted.length) {
      lines.push(`Выдано автоматически: ${actuallyGranted.map(g => `${esc(g.name)}${g.qty > 1 ? ` ×${g.qty}` : ""}`).join(", ")}`);
    }
    if (unmatched.length) {
      lines.push(`Выдать вручную / как компаньонов: ${unmatched.map(u => esc(u.raw)).join(", ")}`);
    }
    await postChatCard({
      actor,
      title: titleName ? `Снаряжение архетипа: ${titleName}` : "Выдача стартового снаряжения",
      lines,
      cls: "wda-elite-gear-card"
    });
  }

  return { created, matched, unmatched };
}
