// module/apps/protectorate/snapshot.mjs
// Чистый расчёт снимка экономики, миров, флота и Фактора Прибыли Протектората.

import { RESOURCE_TYPES, TITHE_RATES, improvementFlow } from "../../constants/star-system.mjs";
import { COLONY_TIERS, orderBandFor, SUPPLY_STATES, SHIP_UPKEEP, SHIPYARD_RE } from "../../constants/protectorate.mjs";
import {
  RES_KEYS, RAW_KEYS, CORE_ECON_KEYS, CRIT_DEFICIT_KEYS,
  clamp, hasExtractium, normalizeProtectorateState, collectEdictModifiers
} from "./state.mjs";
import { computeSupplyNetwork } from "./supply.mjs";

export function defaultTierForBody(body, isCapital = false) {
  if (isCapital) return "capital";
  const wc = body?.worldClass || "";
  if (["hive", "forge", "civilised", "fortress", "cardinal"].includes(wc)) return "province";
  if (body?.bodyType === "station") return "outpost";
  if (body?.hasPop || wc) return "colony";
  return "outpost";
}

export function computeProtectorateSnapshot({
  systems = [], ships = [], capitalRef = "", state = null,
  otherCosts = {}, contracts = [], routes = []
} = {}) {
  const st = normalizeProtectorateState(state);
  const mods = collectEdictModifiers(st);
  const [capSysId, capBodyId] = String(capitalRef || "").split(".");

  const supply = computeSupplyNetwork({
    systemIds: systems.map(s => s.id),
    routes,
    capitalSysId: capSysId,
    crises: st.crises
  });

  const income  = Object.fromEntries(RES_KEYS.map(k => [k, 0]));
  const expense = Object.fromEntries(RES_KEYS.map(k => [k, 0]));
  const breakdown = {
    extractiums: {}, improvements: {}, population: {}, popUpkeep: 0,
    tithe: {}, fleetUpkeep: {}, contractsIn: {}, contractsOut: {}, other: {}, obligations: {}
  };
  const addInc = (k, v, bucket) => {
    const n = Math.round(Number(v) || 0);
    if (n <= 0 || !(k in income)) return;
    income[k] += n;
    if (bucket) bucket[k] = (bucket[k] || 0) + n;
  };
  const addExp = (k, v, bucket) => {
    const n = Math.round(Number(v) || 0);
    if (n <= 0 || !(k in expense)) return;
    expense[k] += n;
    if (bucket) bucket[k] = (bucket[k] || 0) + n;
  };

  const protShips = ships.filter(sh => sh.rel === "player");
  const shipsBySys = new Map();
  for (const sh of protShips) {
    if (!sh.sysId) continue;
    if (!shipsBySys.has(sh.sysId)) shipsBySys.set(sh.sysId, []);
    shipsBySys.get(sh.sysId).push(sh);
  }

  const crisesBySys = new Map();
  const crisesByBody = new Map();
  for (const cr of st.crises) {
    if (cr.sysId) { if (!crisesBySys.has(cr.sysId)) crisesBySys.set(cr.sysId, []); crisesBySys.get(cr.sysId).push(cr); }
    if (cr.bodyId) { if (!crisesByBody.has(cr.bodyId)) crisesByBody.set(cr.bodyId, []); crisesByBody.get(cr.bodyId).push(cr); }
  }

  let totalWorlds = 0, activeWorlds = 0, prosperousWorlds = 0, troubledWorlds = 0;
  let orderSum = 0, defenseTotal = 0, tierPfSum = 0;
  const sysOut = [];

  for (const sys of systems) {
    const sup = supply.bySystem[sys.id] || { ...SUPPLY_STATES.isolated, hops: Infinity, connected: false };
    const sysCrises = crisesBySys.get(sys.id) || [];
    const sysShips = shipsBySys.get(sys.id) || [];
    const fleetDef = sysShips.length * 12;
    const bodiesOut = [];

    for (const b of (sys.bodies || [])) {
      const isCapital = (capSysId === sys.id && capBodyId === b.id);
      const res = b.resources || {};
      const extr = b.extractiums || [];
      const imps = b.improvements || [];
      const anyExtr = RAW_KEYS.some(k => hasExtractium(extr, k) && (Number(res[k]) || 0) > 0);
      const isColony = !!(b.hasPop || b.worldClass || imps.length || anyExtr || isCapital);

      const meta = st.worlds[b.id] || {};
      const tierKey = isCapital ? "capital" : (COLONY_TIERS[meta.tier] ? meta.tier : defaultTierForBody(b, false));
      const tier = COLONY_TIERS[tierKey] || COLONY_TIERS.colony;
      const defaultOrder = clamp(tier.orderBase + mods.orderBaseMod, 10, 95);
      const order = meta.order != null ? clamp(Math.round(Number(meta.order)), 0, 100) : defaultOrder;
      const band = orderBandFor(order);

      const bodyCrises = [...sysCrises.filter(c => !c.bodyId || c.bodyId === b.id), ...(crisesByBody.get(b.id) || []).filter(c => c.sysId !== sys.id)];
      const crisisOutMul = bodyCrises.reduce((m, c) => {
        const raw = c.effect?.outputMul;
        const n = raw == null ? 1 : Number(raw);
        return m * (Number.isFinite(n) ? Math.max(0, n) : 1);
      }, 1);
      const crisisTechMul = bodyCrises.reduce((m, c) => {
        const raw = c.effect?.techMul;
        const n = raw == null ? 1 : Number(raw);
        return m * (Number.isFinite(n) ? Math.max(0, n) : 1);
      }, 1);

      const milCount = imps.filter(im => im.cat === "military").length;
      const hasShipyard = b.bodyType === "station" || imps.some(im => SHIPYARD_RE.test(im.name || ""));
      const defense = isColony ? Math.max(0, Math.round(tier.defBase + milCount * 10 + (Number(meta.garrison) || 0) * 5 + mods.defBonus + fleetDef)) : 0;

      const effMul = tier.outputMul * band.outputMul * sup.eff * crisisOutMul;
      const worldProd = {};
      if (isColony) {
        totalWorlds++;
        if (b.hasPop || imps.length || anyExtr) activeWorlds++;
        orderSum += order;
        defenseTotal += defense;
        tierPfSum += tier.pfValue;
        if (order >= 85) prosperousWorlds++;
        if (order < 35) troubledWorlds++;
      }

      for (const k of RAW_KEYS) {
        const ab = Number(res[k]) || 0;
        if (!hasExtractium(extr, k) || ab <= 0) continue;
        const exMul = sup.eff * band.outputMul * crisisOutMul;
        const out = exMul <= 0 ? 0 : Math.max(1, Math.round(ab * exMul));
        addInc(k, out, breakdown.extractiums);
        if (out > 0) worldProd[k] = (worldProd[k] || 0) + out;
        addExp("manpower", 5, breakdown.extractiums);
      }

      let mpIncome = 0;
      const baseMp = Number(res.manpower) || 0;
      if (b.hasPop && baseMp > 0) {
        const effMp = Math.max(1, Math.round(baseMp * tier.outputMul * band.outputMul));
        addInc("manpower", effMp, breakdown.population);
        worldProd.manpower = (worldProd.manpower || 0) + effMp;
        mpIncome += effMp;
      }

      for (const im of imps) {
        const { gives, spends } = improvementFlow(im);
        for (const [k, v] of Object.entries(gives)) {
          let m = effMul;
          if (RESOURCE_TYPES[k]?.cat === "product") m *= mods.prodMul;
          if (k === "provisions") m *= mods.provMul;
          if (k === "plasteel" || k === "weapons") m *= mods.milProdMul;
          if (k === "tech") m *= mods.techMul * crisisTechMul;
          if (k === "archeotech" || k === "xenotech") m *= mods.rareMul;
          const val = m <= 0 ? 0 : Math.max(1, Math.round(v * m));
          addInc(k, val, breakdown.improvements);
          if (val > 0) {
            worldProd[k] = (worldProd[k] || 0) + val;
            if (k === "manpower") mpIncome += val;
          }
        }
        for (const [k, v] of Object.entries(spends)) {
          let uMul = 1;
          if (k === "weapons") uMul *= mods.weaponsUpkeepMul;
          if (k === "ore") uMul *= mods.oreUpkeepMul;
          addExp(k, Math.ceil(v * uMul), breakdown.improvements);
        }
      }

      if (mpIncome > 0) {
        const up = Math.ceil(mpIncome / 2);
        addExp("provisions", up);
        breakdown.popUpkeep += up;
      }

      const baseRate = TITHE_RATES[b.tithe] || 0;
      const effRate = (baseRate > 0 && band.titheActive) ? baseRate * mods.titheMul : 0;
      const exSet = new Set(b.titheExempt || []);
      let titheTotal = 0;
      if (effRate > 0) {
        for (const [k, v] of Object.entries(worldProd)) {
          if (exSet.has(k) || v <= 0) continue;
          const t = Math.ceil(v * effRate);
          addExp(k, t, breakdown.tithe);
          titheTotal += t;
        }
      }

      const bodyQueues = st.queues.filter(q => q.bodyId === b.id);
      bodiesOut.push({
        id: b.id, sysId: sys.id, name: b.name, bodyType: b.bodyType, worldClass: b.worldClass || "",
        hasPop: !!b.hasPop, isCapital, isColony,
        tierKey, tier, defaultOrder, order, orderBand: band, defense, hasShipyard,
        governor: meta.governor || "", garrison: Number(meta.garrison) || 0,
        supply: sup, tithe: b.tithe || "", titheRate: effRate, titheTotal,
        titheExempt: [...exSet],
        extractiums: extr, improvements: imps, resources: res,
        crises: bodyCrises, queues: bodyQueues, worldProd
      });
    }

    sysOut.push({
      id: sys.id, name: sys.name, region: sys.region || "", starClass: sys.starClass || "",
      isCapital: capSysId === sys.id,
      supply: sup, crises: sysCrises, ships: sysShips, bodies: bodiesOut
    });
  }

  const fleetRows = [];
  for (const sh of protShips) {
    const base = SHIP_UPKEEP[sh.shipType] || SHIP_UPKEEP.frigate;
    const cost = {};
    for (const [k, v] of Object.entries(base)) {
      if (k === "label") continue;
      const val = Math.max(1, Math.round(v * mods.fleetUpkeepMul));
      cost[k] = val;
      addExp(k, val, breakdown.fleetUpkeep);
    }
    fleetRows.push({ ...sh, typeLabel: base.label, upkeep: cost });
  }

  if (mods.provisionsTax > 0) addExp("provisions", mods.provisionsTax, breakdown.obligations);
  if (mods.plasteelTax > 0) addExp("plasteel", mods.plasteelTax, breakdown.obligations);
  for (const [k, v] of Object.entries(otherCosts || {})) addExp(k, v, breakdown.other);

  for (const c of (contracts || [])) {
    for (const [k, v] of Object.entries(c.cost || {})) addExp(k, v, breakdown.contractsOut);
    for (const [k, v] of Object.entries(c.income || {})) {
      const boosted = Math.round((Number(v) || 0) * (1 + mods.contractBonus));
      addInc(k, boosted, breakdown.contractsIn);
    }
  }

  const net = {};
  const deficits = [];
  for (const k of RES_KEYS) {
    net[k] = income[k] - expense[k];
    if (net[k] < 0) deficits.push({ key: k, label: RESOURCE_TYPES[k].label, amount: -net[k], critical: CRIT_DEFICIT_KEYS.includes(k), covered: st.stockpile[k] >= -net[k] });
  }

  const connectedSystems = sysOut.filter(s => s.supply.connected).length;
  const isolatedSystems = sysOut.length - connectedSystems;
  const positiveCore = CORE_ECON_KEYS.filter(k => net[k] > 0).length;
  const critUncovered = deficits.filter(d => d.critical && !d.covered).length;
  const crisisPfMod = st.crises.reduce((s, c) => s + (Number(c.effect?.pfMod) || 0), 0);

  const pfBreakdown = {
    warrantBase: mods.warrantBasePF,
    earned: st.pf.earned,
    domainBonus: Math.floor(tierPfSum) + Math.floor(prosperousWorlds / 2) + Math.floor(connectedSystems / 2),
    economyBonus: Math.min(6, Math.floor(positiveCore / 2)),
    edictMod: mods.pfMod + crisisPfMod,
    deficitPenalty: Math.min(10, critUncovered * 2),
    tempBonus: st.pf.tempBonus,
    tempBurn: st.pf.tempBurn
  };
  const pfEffective = Math.max(1,
    pfBreakdown.warrantBase + pfBreakdown.earned + pfBreakdown.domainBonus + pfBreakdown.economyBonus
    + pfBreakdown.edictMod - pfBreakdown.deficitPenalty + pfBreakdown.tempBonus - pfBreakdown.tempBurn
  );

  const avgOrder = totalWorlds > 0 ? Math.round(orderSum / totalWorlds) : 70;
  const avgOrderBand = orderBandFor(avgOrder);

  return {
    state: st,
    mods,
    supply,
    systems: sysOut,
    fleet: fleetRows,
    income,
    expense,
    net,
    stockpile: { ...st.stockpile },
    deficits,
    breakdown,
    pf: { ...pfBreakdown, effective: pfEffective },
    stats: {
      systemCount: sysOut.length,
      connectedSystems,
      isolatedSystems,
      totalWorlds,
      activeWorlds,
      prosperousWorlds,
      troubledWorlds,
      avgOrder,
      avgOrderBand,
      defenseTotal,
      fleetCount: fleetRows.length,
      activeCrises: st.crises.length,
      activeQueues: st.queues.length
    }
  };
}
