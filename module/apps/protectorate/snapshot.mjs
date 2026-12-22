// module/apps/protectorate/snapshot.mjs
// Чистый расчёт снимка экономики, миров, флота и Фактора Прибыли Протектората.

import { RESOURCE_TYPES, TITHE_RATES, improvementFlow, improvementEffects } from "../../constants/star-system.mjs";
import {
  COLONY_TIERS, orderBandFor, SUPPLY_STATES, SHIP_UPKEEP, SHIPYARD_RE,
  CONTRACT_STATUSES, computeWorldProfile
} from "../../constants/protectorate.mjs";
import {
  RES_KEYS, RAW_KEYS, CORE_ECON_KEYS, CRIT_DEFICIT_KEYS,
  worldMeta, clamp, hasExtractium, normalizeProtectorateState, collectEdictModifiers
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

  const excludedSet = new Set(Array.isArray(st.excludedShips) ? st.excludedShips : []);
  const protShips = ships.filter(sh => sh.rel === "player" && !excludedSet.has(sh.id));
  const excludedFleet = ships.filter(sh => sh.rel === "player" && excludedSet.has(sh.id)).map(sh => ({
    id: sh.id, name: sh.name, shipType: sh.shipType || "frigate",
    typeLabel: (SHIP_UPKEEP[sh.shipType] || SHIP_UPKEEP.frigate).label
  }));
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

      const meta = worldMeta(st, sys.id, b.id);
      const profile = computeWorldProfile(b, sys.features || []);
      const permanentTier = meta.tier !== "capital" && COLONY_TIERS[meta.tier] ? meta.tier : defaultTierForBody(b, false);
      const tierKey = isCapital ? "capital" : permanentTier;
      const tier = COLONY_TIERS[tierKey] || COLONY_TIERS.colony;
      const effectiveMaxImps = Math.max(2, tier.maxImps + (profile.maxImpsDelta || 0));

      let impDef = 0, impOrder = 0, impOrderDrift = 0, impPf = 0, impScrutiny = 0, impShipyard = false;
      for (const im of imps) {
        const fx = improvementEffects(im);
        if (fx.def) impDef += Number(fx.def) || 0;
        if (fx.order) {
          const ord = Number(fx.order) || 0;
          impOrder += (ord < 0 && mods.xenoSafe && im.cat === "arcane") ? Math.ceil(ord / 2) : ord;
        }
        if (fx.orderDrift) impOrderDrift += Number(fx.orderDrift) || 0;
        if (fx.pf) impPf += Number(fx.pf) || 0;
        if (fx.scrutiny) impScrutiny += Number(fx.scrutiny) || 0;
        if (fx.shipyard) impShipyard = true;
      }

      const defaultOrder = clamp(tier.orderBase + mods.orderBaseMod + profile.orderBase + impOrder, 10, 95);
      const order = meta.order != null ? clamp(Math.round(Number(meta.order)), 0, 100) : defaultOrder;
      const band = orderBandFor(order);
      const worldOrderDrift = (profile.orderDrift || 0) + impOrderDrift;

      const bodyCrises = [...sysCrises.filter(c => !c.bodyId || c.bodyId === b.id), ...(crisesByBody.get(b.id) || []).filter(c => !c.sysId)];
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

      const hasShipyard = b.bodyType === "station" || impShipyard || imps.some(im => SHIPYARD_RE.test(im.name || ""));
      const defense = isColony
        ? Math.max(0, Math.round(tier.defBase + impDef + profile.defBonus + (Number(meta.garrison) || 0) * 5 + mods.defBonus + fleetDef))
        : 0;

      const effMul = tier.outputMul * band.outputMul * sup.eff * crisisOutMul;
      const worldProd = {};
      if (isColony) {
        totalWorlds++;
        if (b.hasPop || imps.length || anyExtr) activeWorlds++;
        orderSum += order;
        defenseTotal += defense;
        tierPfSum += tier.pfValue + (profile.pfBonus || 0) + impPf;
        mods.scrutiny += (profile.scrutiny || 0) + impScrutiny;
        mods.raidRisk += (profile.raidRisk || 0);
        if (profile.repairDiscount) mods.repairDiscount = Math.min(0.6, mods.repairDiscount + profile.repairDiscount);
        if (order >= 85) prosperousWorlds++;
        if (order < 35) troubledWorlds++;
      }

      for (const k of RAW_KEYS) {
        const ab = Number(res[k]) || 0;
        if (!hasExtractium(extr, k) || ab <= 0) continue;
        const wMul = profile.mul[k] ?? 1;
        const exMul = sup.eff * band.outputMul * crisisOutMul * wMul;
        const out = exMul <= 0 ? 0 : Math.max(1, Math.round(ab * exMul));
        addInc(k, out, breakdown.extractiums);
        if (out > 0) worldProd[k] = (worldProd[k] || 0) + out;
        addExp("manpower", 5, breakdown.extractiums);
      }

      let mpIncome = 0;
      const baseMp = Number(res.manpower) || 0;
      if (b.hasPop && baseMp > 0) {
        const wMpMul = profile.mul.manpower ?? 1;
        const effMp = Math.max(1, Math.round(baseMp * tier.outputMul * band.outputMul * wMpMul));
        addInc("manpower", effMp, breakdown.population);
        worldProd.manpower = (worldProd.manpower || 0) + effMp;
        mpIncome += effMp;
      }

      for (const im of imps) {
        const { gives, spends } = improvementFlow(im);
        for (const [k, v] of Object.entries(gives)) {
          let m = effMul * (profile.mul[k] ?? 1);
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

      const usesImperialProtectorate = !st.campaign?.mode || st.campaign.mode === "rogueTrader";
      const baseRate = TITHE_RATES[b.tithe] || 0;
      const effRate = (usesImperialProtectorate && baseRate > 0 && band.titheActive) ? baseRate * mods.titheMul : 0;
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

      const bodyQueues = st.queues.filter(q => q.bodyId === b.id && (!q.sysId || q.sysId === sys.id));
      bodiesOut.push({
        id: b.id, sysId: sys.id, name: b.name, bodyType: b.bodyType, worldClass: b.worldClass || "",
        worldEnv: b.worldEnv || "",
        hasPop: !!b.hasPop, isCapital, isColony,
        permanentTier, tierKey, tier: { ...tier, maxImps: effectiveMaxImps }, effectiveMaxImps,
        profile, worldOrderDrift, impDef, impOrder,
        defaultOrder, order, orderBand: band, defense, hasShipyard,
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

  const usesImperialObligations = !st.campaign?.mode || st.campaign.mode === "rogueTrader";
  if (usesImperialObligations && mods.provisionsTax > 0) addExp("provisions", mods.provisionsTax, breakdown.obligations);
  if (usesImperialObligations && mods.plasteelTax > 0) addExp("plasteel", mods.plasteelTax, breakdown.obligations);
  for (const [k, v] of Object.entries(otherCosts || {})) addExp(k, v, breakdown.other);

  let contractPfMod = 0;
  for (const c of (contracts || [])) {
    const stDef = CONTRACT_STATUSES[c.status || "active"] || CONTRACT_STATUSES.active;
    if (!stDef.active) continue;
    for (const [k, v] of Object.entries(c.cost || {})) addExp(k, v, breakdown.contractsOut);
    for (const [k, v] of Object.entries(c.income || {})) {
      const boosted = Math.round((Number(v) || 0) * (1 + mods.contractBonus));
      addInc(k, boosted, breakdown.contractsIn);
    }
    if (c.pfDelta) contractPfMod += Math.round(Number(c.pfDelta) || 0);
    if (c.orderDelta) mods.orderDrift += Math.round(Number(c.orderDelta) || 0);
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
  const diplomacyPfMod = Number(mods.diplomacyPfMod) || 0;
  const dynastyPfMod = Number(mods.dynastyPfMod) || 0;

  const pfBreakdown = {
    warrantBase: mods.warrantBasePF,
    earned: st.pf.earned,
    domainBonus: Math.floor(tierPfSum) + Math.floor(prosperousWorlds / 2) + Math.floor(connectedSystems / 2),
    economyBonus: Math.min(6, Math.floor(positiveCore / 2)),
    edictMod: mods.pfMod + crisisPfMod,
    diplomacyMod: diplomacyPfMod,
    dynastyMod: dynastyPfMod,
    contractMod: contractPfMod,
    deficitPenalty: Math.min(10, critUncovered * 2),
    tempBonus: st.pf.tempBonus,
    tempBurn: st.pf.tempBurn
  };
  const pfEffective = Math.max(1,
    pfBreakdown.warrantBase + pfBreakdown.earned + pfBreakdown.domainBonus + pfBreakdown.economyBonus
    + pfBreakdown.edictMod + pfBreakdown.diplomacyMod + pfBreakdown.dynastyMod + pfBreakdown.contractMod
    - pfBreakdown.deficitPenalty + pfBreakdown.tempBonus - pfBreakdown.tempBurn
  );

  const avgOrder = totalWorlds > 0 ? Math.round(orderSum / totalWorlds) : 70;
  const avgOrderBand = orderBandFor(avgOrder);

  return {
    state: st,
    mods,
    supply,
    systems: sysOut,
    fleet: fleetRows,
    excludedFleet,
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
