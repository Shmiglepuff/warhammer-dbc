// module/apps/protectorate/cycle-math.mjs
// Чистые расчёты Теста ФП, перехода Стратегического цикла, складов, снабжения и ремонта флота.

import { worldKey, worldMeta } from "./state.mjs";
import { RESOURCE_TYPES } from "../../constants/star-system.mjs";
import {
  ACQ_RARITY_MOD, ACQ_SCALE_MOD, ACQ_QUALITY_MOD, ACQ_STOCKPILE_UNIT,
  SHIP_MAX_SUPPLIES, SHIP_RESUPPLY_PROV_PER_MONTH,
  SHIP_REPAIR_PLASTEEL_PER_HI, SHIP_REPAIR_TECH_PER_5HI,
  pickProtectorateEvent
} from "../../constants/protectorate.mjs";
import {
  RES_KEYS, CRIT_DEFICIT_KEYS, clamp, rid,
  normalizeProtectorateState, collectEdictModifiers
} from "./state.mjs";

export function computeAcquisitionTarget(effectivePF, opts = {}) {
  const rarityKey = String(opts.rarity ?? "0");
  const rarityObj = ACQ_RARITY_MOD[rarityKey] || ACQ_RARITY_MOD["0"];
  const scaleObj  = ACQ_SCALE_MOD[opts.scale || "single"] || ACQ_SCALE_MOD.single;
  const qualObj   = ACQ_QUALITY_MOD[opts.quality || "common"] || ACQ_QUALITY_MOD.common;
  const burnPf    = clamp(Math.round(Number(opts.burnPf) || 0), 0, 5);
  const stockSteps = clamp(Math.round(Number(opts.stockpileSteps) || 0), 0, 2);
  const extraMod  = Math.round(Number(opts.extraMod) || 0);

  const mods = [
    { label: "ФП Династии", val: Math.round(Number(effectivePF) || 0) },
    { label: `Редкость (${rarityObj.label})`, val: rarityObj.mod },
    { label: `Масштаб (${scaleObj.label})`, val: scaleObj.mod },
    { label: `Качество (${qualObj.label})`, val: qualObj.mod }
  ];
  if (burnPf > 0) mods.push({ label: `Временное сжигание −${burnPf} ФП`, val: burnPf * 10 });
  if (stockSteps > 0) mods.push({ label: `Ресурсы складов (−${stockSteps * ACQ_STOCKPILE_UNIT})`, val: stockSteps * 10 });
  if (extraMod !== 0) mods.push({ label: "Доп. модификатор", val: extraMod });

  const target = mods.reduce((s, m) => s + m.val, 0);
  return {
    target,
    burnPf,
    stockpileCost: stockSteps * ACQ_STOCKPILE_UNIT,
    mods
  };
}

export function resolveCycleTransition(snapshot, rawState, opts = {}) {
  const st = normalizeProtectorateState(rawState);
  const next = normalizeProtectorateState(st);
  const mods = snapshot.mods || collectEdictModifiers(st);

  const uncoveredDeficits = [];
  for (const k of RES_KEYS) {
    const delta = snapshot.net[k] || 0;
    const after = (next.stockpile[k] || 0) + delta;
    if (after < 0) {
      uncoveredDeficits.push({ key: k, label: RESOURCE_TYPES[k].label, shortfall: -after, critical: CRIT_DEFICIT_KEYS.includes(k) });
      next.stockpile[k] = 0;
    } else {
      next.stockpile[k] = Math.round(after);
    }
  }

  const completedBuilds = [];
  const remainingQueues = [];
  for (const q of next.queues) {
    const left = (Number(q.cyclesLeft) || 1) - 1;
    if (left <= 0) completedBuilds.push({ ...q, cyclesLeft: 0 });
    else remainingQueues.push({ ...q, cyclesLeft: left });
  }
  next.queues = remainingQueues;

  for (const b of completedBuilds) {
    if (b.kind === "tier" && b.bodyId && b.payload?.tier) {
      next.worlds[worldKey(b.sysId, b.bodyId)] = { ...worldMeta(next, b.sysId, b.bodyId), tier: b.payload.tier };
    }
  }

  const hasFamine   = uncoveredDeficits.some(d => d.key === "provisions");
  const hasMpShort  = uncoveredDeficits.some(d => d.key === "manpower");
  const hasIndShort = uncoveredDeficits.some(d => d.key === "plasteel" || d.key === "weapons");
  const deficitOrderPen = (hasFamine ? -10 : 0) + (hasMpShort ? -6 : 0) + (hasIndShort ? -4 : 0);

  const allWorlds = snapshot.systems.flatMap(s => s.bodies.filter(b => b.isColony));
  for (const w of allWorlds) {
    const crisisDrift = w.crises.reduce((s, c) => s + (Number(c.effect?.orderDrift) || 0), 0);
    let drift = mods.orderDrift + (Number(w.worldOrderDrift) || 0) + deficitOrderPen + crisisDrift;
    const targetOrder = clamp(w.defaultOrder ?? (w.tier.orderBase + mods.orderBaseMod), 15, 95);
    if (deficitOrderPen === 0 && crisisDrift === 0 && w.order < targetOrder) drift += 3;
    const newOrder = clamp(w.order + drift, 0, 100);
    const meta = worldMeta(next, w.sysId, w.id);
    next.worlds[worldKey(w.sysId, w.id)] = {
      ...meta, tier: meta.tier && meta.tier !== "capital" ? meta.tier : (w.permanentTier || w.tierKey), order: newOrder
    };
  }

  if (next.pf.tempBurn > 0) next.pf.tempBurn = Math.max(0, next.pf.tempBurn - Math.max(1, Math.ceil(next.pf.tempBurn / 2)));
  next.pf.tempBonus = 0;

  const rawRoll = opts.eventRoll != null ? Number(opts.eventRoll) : (Math.floor(Math.random() * 100) + 1);
  const shift = opts.exactRoll ? 0 : ((mods.scrutiny + mods.raidRisk) * 3);
  const effRoll = clamp(rawRoll + shift, 1, 100);
  const event = pickProtectorateEvent(effRoll);

  let crisisCreated = null;
  if (event.immediate) {
    if (event.immediate.stockpile) {
      for (const [k, v] of Object.entries(event.immediate.stockpile)) {
        if (k in next.stockpile) next.stockpile[k] = Math.max(0, next.stockpile[k] + v);
      }
    }
    if (event.immediate.pfEarned) next.pf.earned += event.immediate.pfEarned;
    if (event.immediate.pfTempBonus) next.pf.tempBonus += event.immediate.pfTempBonus;
    if (event.immediate.orderDelta) {
      for (const w of allWorlds) {
        const meta = worldMeta(next, w.sysId, w.id);
        const cur = meta.order ?? w.order;
        next.worlds[worldKey(w.sysId, w.id)] = { ...meta, order: clamp(cur + event.immediate.orderDelta, 0, 100) };
      }
    }
  } else if (event.crisis && snapshot.systems.length > 0) {
    let tgtSys = snapshot.systems.find(s => s.id === opts.targetSysId);
    if (!tgtSys) {
      const pool = snapshot.systems.length > 1 ? snapshot.systems.filter(s => !s.isCapital) : snapshot.systems;
      tgtSys = pool[Math.floor(Math.random() * pool.length)] || snapshot.systems[0];
    }
    const tgtBody = tgtSys.bodies.find(b => b.id === opts.targetBodyId)
      || tgtSys.bodies.find(b => b.isColony) || tgtSys.bodies[0] || null;
    crisisCreated = {
      id: rid(),
      eventId: event.id,
      title: event.title,
      desc: event.desc,
      sysId: tgtSys.id,
      sysName: tgtSys.name,
      bodyId: tgtBody?.id || "",
      bodyName: tgtBody?.name || "",
      severity: event.crisis.severity,
      effect: { ...(event.crisis.effect || {}) },
      options: (event.crisis.options || []).map(o => ({ ...o, cost: { ...(o.cost || {}) }, reward: o.reward ? { ...o.reward } : {} })),
      startedCycle: next.cycle + 1
    };
    next.crises = [crisisCreated, ...next.crises].slice(0, 12);
  }

  const completedCycle = next.cycle;
  next.cycle = completedCycle + 1;
  next.daysInCycle = Math.max(0, next.daysInCycle - next.cycleDays);

  const summary = {
    cycle: completedCycle,
    at: opts.now || Date.now(),
    pf: snapshot.pf.effective,
    avgOrder: snapshot.stats.avgOrder,
    eventTitle: event.title,
    eventKind: event.kind,
    eventRoll: effRoll,
    crisisTarget: crisisCreated ? `${crisisCreated.sysName}${crisisCreated.bodyName ? ` / ${crisisCreated.bodyName}` : ""}` : "",
    completedCount: completedBuilds.length,
    completedNames: completedBuilds.map(b => b.label),
    deficits: uncoveredDeficits.map(d => `${d.label} (−${d.shortfall})`)
  };
  next.history = [summary, ...next.history].slice(0, 24);

  return { nextState: next, completedBuilds, deficits: uncoveredDeficits, event, crisisCreated, summary };
}

export function computeShipResupplyCost(currentSupplies, wantMonths = null, maxSupplies = SHIP_MAX_SUPPLIES) {
  const cur = Math.max(0, Number(currentSupplies) || 0);
  const cap = Math.max(1, Number(maxSupplies) || SHIP_MAX_SUPPLIES);
  const maxAdd = Math.max(0, cap - cur);
  const add = wantMonths == null ? maxAdd : clamp(Math.round(Number(wantMonths) || 0), 0, maxAdd);
  return {
    months: add,
    cost: add > 0 ? { provisions: add * SHIP_RESUPPLY_PROV_PER_MONTH } : {}
  };
}

export function computeShipRepairCost(hullValue, hullMax, wantPoints = null, { hasShipyard = false, repairDiscount = 0 } = {}) {
  const cur = Math.max(0, Number(hullValue) || 0);
  const max = Math.max(cur, Number(hullMax) || 0);
  const missing = Math.max(0, max - cur);
  const pts = wantPoints == null ? missing : clamp(Math.round(Number(wantPoints) || 0), 0, missing);
  if (pts <= 0) return { points: 0, cost: {} };
  const mul = Math.max(0.35, (hasShipyard ? 0.70 : 1.0) * (1 - (Number(repairDiscount) || 0)));
  const plasteel = Math.max(1, Math.ceil(pts * SHIP_REPAIR_PLASTEEL_PER_HI * mul));
  const tech = Math.max(0, Math.ceil((pts / 5) * SHIP_REPAIR_TECH_PER_5HI * mul));
  const cost = { plasteel };
  if (tech > 0) cost.tech = tech;
  return { points: pts, cost, discountPct: Math.round((1 - mul) * 100) };
}

export function canAffordStockpile(stockpile, cost = {}) {
  for (const [k, v] of Object.entries(cost || {})) {
    const need = Math.ceil(Number(v) || 0);
    if (need > 0 && (Number(stockpile?.[k]) || 0) < need) return false;
  }
  return true;
}

export function deductStockpile(stockpile, cost = {}) {
  const out = { ...(stockpile || {}) };
  for (const [k, v] of Object.entries(cost || {})) {
    const need = Math.ceil(Number(v) || 0);
    if (need > 0) out[k] = Math.max(0, (Number(out[k]) || 0) - need);
  }
  return out;
}
