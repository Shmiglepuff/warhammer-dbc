// module/helpers/apothecarion/vault.mjs
// Генный Свод Корабельного Апотекариона: партии, списание, культивация, очистка, деградация стазиса, обмен с Трюмом.

import {
  PROGENOID_KINDS,
  PROGENOID_GENERATIONS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  PURITY_ORDER,
  GENE_SEED_ORGANS,
  PRIMARIS_GENE_ORGANS,
  GENE_ORGAN_BY_ID,
  getLineageMeta,
  getProgenoidTradeStats
} from "../../constants/ship-apothecarion.mjs";
import { evalTest } from "../test.mjs";
import { NS, makeId, normalizeApothecarionState } from "./state-nodes.mjs";

export function addVaultBatch(state, entry = {}) {
  const next = normalizeApothecarionState(state);
  const lineage = String(entry.lineage || "unknown");
  const secondaryLineage = String(entry.secondaryLineage || "");
  const kind = PROGENOID_KINDS[entry.kind] ? entry.kind : "progenoid";
  const generation = PROGENOID_GENERATIONS[entry.generation] ? entry.generation : "firstborn";
  const source = PROGENOID_SOURCES[entry.source] ? entry.source : "legionary";
  const maturity = PROGENOID_MATURITY[entry.maturity] ? entry.maturity : "16-90";
  const purity = PROGENOID_PURITY[entry.purity] ? entry.purity : "stable";
  const organId = kind === "singleOrgan" && GENE_ORGAN_BY_ID[entry.organId] ? entry.organId : "";
  const qty = Math.max(1, Math.floor(Number(entry.qty) || 1));
  const missingOrgans = Array.isArray(entry.missingOrgans) ? [...new Set(entry.missingOrgans)] : [];
  const note = String(entry.note || "").trim();

  // Сливаем идентичные партии (кроме именных заметок или повреждённых списков органов).
  const mergeable = !note && !missingOrgans.length;
  const existing = mergeable ? next.vault.find(b =>
    b.lineage === lineage
    && (b.secondaryLineage || "") === secondaryLineage
    && b.kind === kind
    && b.generation === generation
    && b.source === source
    && b.maturity === maturity
    && b.purity === purity
    && !!b.assessed === !!entry.assessed
    && (b.organId || "") === organId
    && !b.note
    && !(b.missingOrgans?.length)
  ) : null;

  if (existing) {
    existing.qty = Math.max(1, Number(existing.qty) || 1) + qty;
    return { state: next, batch: existing };
  }

  const batch = {
    id: entry.id || makeId("gs"),
    lineage,
    secondaryLineage,
    kind,
    generation,
    source,
    maturity,
    purity,
    organId,
    qty,
    missingOrgans,
    note,
    assessed: !!entry.assessed,
    ts: Date.now()
  };
  next.vault.unshift(batch);
  return { state: next, batch };
}

export function consumeVaultUnits(state, batchId, qty = 1) {
  const next = normalizeApothecarionState(state);
  const idx = next.vault.findIndex(b => b.id === batchId);
  if (idx < 0) return { state: next, consumed: null, ok: false };
  const batch = next.vault[idx];
  const take = Math.max(1, Math.floor(Number(qty) || 1));
  if ((Number(batch.qty) || 0) < take) return { state: next, consumed: null, ok: false };
  batch.qty = (Number(batch.qty) || 0) - take;
  const consumed = { ...batch, qty: take };
  if (batch.qty <= 0) next.vault.splice(idx, 1);
  return { state: next, consumed, ok: true };
}

/**
 * Культивация зрелого прогеноида в комплект из 19 (или 22) органов (стр. 485).
 */
export function cultivateProgenoid(state, batchId, { rollVal, threshold, unnatural = 0, rng = Math.random } = {}) {
  const next = normalizeApothecarionState(state);
  const batch = next.vault.find(b => b.id === batchId);
  if (!batch || batch.kind !== "progenoid") return { ok: false, error: "Нужен зрелый прогеноид.", state: next };
  const test = evalTest(rollVal, threshold, { unnatural });
  const meta = getLineageMeta(batch.lineage);
  const fullPool = batch.generation === "primaris"
    ? [...GENE_SEED_ORGANS, ...PRIMARIS_GENE_ORGANS].map(o => o.id)
    : GENE_SEED_ORGANS.map(o => o.id);
  const baseMissing = new Set([...(batch.missingOrgans || []), ...(meta.muts?.off || [])]);

  if (test.success) {
    const taken = consumeVaultUnits(next, batchId, 1);
    const added = addVaultBatch(taken.state, {
      lineage: batch.lineage,
      secondaryLineage: batch.secondaryLineage,
      kind: "organSet",
      generation: batch.generation,
      source: batch.source,
      maturity: batch.maturity,
      purity: batch.purity,
      qty: 1,
      missingOrgans: [...baseMissing],
      note: batch.note ? `Выращено: ${batch.note}` : "",
      assessed: batch.assessed
    });
    return { ok: true, success: true, test, lostOrgans: [], batch: added.batch, state: added.state };
  }

  const available = fullPool.filter(id => !baseMissing.has(id));
  const lostCount = Math.min(available.length, test.deg);
  const lostOrgans = [];
  const poolCopy = [...available];
  for (let i = 0; i < lostCount; i++) {
    const pick = Math.floor(rng() * poolCopy.length);
    lostOrgans.push(poolCopy.splice(pick, 1)[0]);
  }
  const taken = consumeVaultUnits(next, batchId, 1);
  const remainingMissing = [...new Set([...baseMissing, ...lostOrgans])];
  let finalState = taken.state;
  let survivedBatch = null;
  if (remainingMissing.length < fullPool.length) {
    const added = addVaultBatch(finalState, {
      lineage: batch.lineage,
      secondaryLineage: batch.secondaryLineage,
      kind: "progenoid",
      generation: batch.generation,
      source: batch.source,
      maturity: batch.maturity,
      purity: batch.purity,
      qty: 1,
      missingOrgans: remainingMissing,
      note: `Частичные зиготы (−${lostCount})${batch.note ? ` · ${batch.note}` : ""}`,
      assessed: batch.assessed
    });
    finalState = added.state;
    survivedBatch = added.batch;
  }
  return { ok: true, success: false, test, lostOrgans, batch: survivedBatch, state: finalState };
}

/**
 * Очистка и стабилизация партии геносемени (поднимает чистоту на 1 ступень:
 * tainted → degraded → stable → exemplar).
 */
export function cleanseVaultBatch(state, batchId, { rollVal, threshold, unnatural = 0 } = {}) {
  const next = normalizeApothecarionState(state);
  const batch = next.vault.find(b => b.id === batchId);
  if (!batch) return { ok: false, error: "Образец не найден.", state: next };
  const idx = PURITY_ORDER.indexOf(batch.purity || "stable");
  if (idx <= 0) return { ok: false, error: "Образец уже эталонной чистоты.", state: next };
  const test = evalTest(rollVal, threshold, { unnatural });
  if (test.success) {
    const newPurity = PURITY_ORDER[Math.max(0, idx - (test.critSuccess ? 2 : 1))];
    const taken = consumeVaultUnits(next, batchId, 1);
    const added = addVaultBatch(taken.state, {
      ...batch, id: undefined, qty: 1, purity: newPurity
    });
    return { ok: true, success: true, test, newPurity, state: added.state };
  }
  if (test.critFail) {
    const taken = consumeVaultUnits(next, batchId, 1);
    return { ok: true, success: false, destroyed: true, test, state: taken.state };
  }
  return { ok: true, success: false, destroyed: false, test, state: next };
}

/**
 * Деградация стазиса (при аварии/обесточивании узла >24 ч, стр. 485):
 * каждая партия спускается на 1 ступень чистоты, а уже осквернённые теряют 1 ед.
 */
export function degradeStasisVault(state) {
  const next = normalizeApothecarionState(state);
  let degraded = 0;
  let lost = 0;
  const kept = [];
  for (const b of next.vault) {
    const rawIdx = PURITY_ORDER.indexOf(b.purity || "stable");
    const idx = rawIdx >= 0 ? rawIdx : 0;
    if (idx < PURITY_ORDER.length - 1) {
      b.purity = PURITY_ORDER[idx + 1];
      degraded += Number(b.qty) || 1;
      kept.push(b);
    } else {
      const q = Number(b.qty) || 1;
      if (q > 1) { b.qty = q - 1; lost += 1; kept.push(b); }
      else { lost += 1; }
    }
  }
  next.vault = kept;
  return { state: next, degraded, lost };
}

/** Перевод партии геносемени из Генного Свода в Item типа "cargo" для Трюма корабля. */
export function buildCargoPayloadFromBatch(batch, qty = 1) {
  const take = Math.max(1, Math.min(Number(batch.qty) || 1, Math.floor(Number(qty) || 1)));
  const meta = getLineageMeta(batch.lineage);
  const secMeta = batch.secondaryLineage ? getLineageMeta(batch.secondaryLineage) : null;
  const trade = getProgenoidTradeStats(batch.source, batch.maturity, batch.generation);
  const kindMeta = PROGENOID_KINDS[batch.kind] || PROGENOID_KINDS.progenoid;
  const purMeta = PROGENOID_PURITY[batch.purity] || PROGENOID_PURITY.stable;
  const lineageName = secMeta ? `${meta.label} × ${secMeta.label}` : meta.label;
  const name = `Стазис-контейнер: ${kindMeta.short} — ${lineageName}`;
  const desc = [
    `Тип: ${kindMeta.label} (${PROGENOID_GENERATIONS[batch.generation]?.label || "Перворождённый"})`,
    `Линия: ${lineageName}`,
    `Источник: ${trade.sourceLabel} (R ${trade.rarity}) · Выдержка: ${trade.maturityLabel}`,
    `Чистота: ${purMeta.label}`,
    batch.note ? `Заметка: ${batch.note}` : ""
  ].filter(Boolean).join("\n");

  return {
    name,
    type: "cargo",
    img: "systems/warhammer-dbc/assets/item-icons/drug-elixir.svg",
    flags: {
      [NS]: {
        geneseedCargo: {
          lineage: batch.lineage,
          secondaryLineage: batch.secondaryLineage || "",
          kind: batch.kind,
          generation: batch.generation,
          source: batch.source,
          maturity: batch.maturity,
          purity: batch.purity,
          organId: batch.organId || "",
          missingOrgans: Array.isArray(batch.missingOrgans) ? [...batch.missingOrgans] : [],
          note: batch.note || "",
          assessed: !!batch.assessed
        }
      }
    },
    system: {
      cargoType: "biotech",
      quantity: take,
      lc: 1,
      price: trade.rarity * 1500,
      quality: trade.quality,
      rarity: trade.rarity,
      astartes: true,
      perishable: true,
      heretical: purMeta.tainted || !!batch.secondaryLineage,
      origin: "Генный Свод Апотекариона",
      description: desc
    }
  };
}

/** Обратный разбор груза-контейнера из Трюма в запись Генного Свода. */
export function buildBatchFromCargoItem(item) {
  const payload = item?.flags?.[NS]?.geneseedCargo;
  if (!payload) return null;
  return {
    ...payload,
    qty: Math.max(1, Math.floor(Number(item.system?.quantity) || 1))
  };
}
