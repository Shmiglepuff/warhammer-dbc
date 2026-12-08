// ════════════════════════════════════════════════════════════════════════
//  ДВИЖОК ПРОТЕКТОРАТА ВОЛЬНОГО ТОРГОВЦА («Книга Власти»)
//  Чистая расчётная логика (логистика, экономика, Фактор Прибыли,
//  стратегический цикл, кризисы, снабжение и ремонт флота) + обвязка
//  для Foundry VTT с кэшированием снимка экономики.
// ════════════════════════════════════════════════════════════════════════

import { RESOURCE_TYPES, TITHE_RATES, improvementFlow, colonizeUpdate } from "../constants/star-system.mjs";
import {
  CYCLE_DAYS_DEFAULT, WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  COLONY_TIERS, nextColonyTier, orderBandFor, SUPPLY_STATES, DYNASTY_EDICTS, defaultEdicts,
  buildSpecForCategory, EXTRACTIUM_BUILD, COLONIZE_COST, PACIFY_COST,
  ACQ_RARITY_MOD, ACQ_SCALE_MOD, ACQ_QUALITY_MOD, ACQ_STOCKPILE_UNIT,
  SHIP_UPKEEP, SHIP_MAX_SUPPLIES, SHIP_RESUPPLY_PROV_PER_MONTH,
  SHIP_REPAIR_PLASTEEL_PER_HI, SHIP_REPAIR_TECH_PER_5HI, SHIPYARD_RE,
  pickProtectorateEvent, defaultProtectorateState
} from "../constants/protectorate.mjs";
import { evalTest } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { mergeRoutesAndShips } from "./sector/atlas-store.mjs";

const NS = "warhammer-dbc";
const RES_KEYS = Object.keys(RESOURCE_TYPES);
const RAW_KEYS = RES_KEYS.filter(k => RESOURCE_TYPES[k].cat === "raw");
const CORE_ECON_KEYS = ["plasteel", "provisions", "weapons", "tech", "promethium", "ore"];
const CRIT_DEFICIT_KEYS = ["provisions", "manpower", "plasteel", "promethium"];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rid = () => globalThis.foundry?.utils?.randomID?.() || ("p" + Math.random().toString(36).slice(2, 10));
/** Нормализация extractiums: поддерживает массив ключей (схема Foundry) и объект {key:true}. */
export function hasExtractium(extr, key) {
  if (Array.isArray(extr)) return extr.includes(key);
  return !!(extr && extr[key]);
}
export function extractiumList(extr) {
  if (Array.isArray(extr)) return [...new Set(extr)];
  if (extr && typeof extr === "object") return Object.keys(extr).filter(k => extr[k]);
  return [];
}

// ════════════════════════════════════════════════════════════════════════
//  1. Нормализация состояния и сбор модификаторов Патента/Указов
// ════════════════════════════════════════════════════════════════════════

export function normalizeProtectorateState(raw = null) {
  const base = defaultProtectorateState();
  if (!raw || typeof raw !== "object") return base;
  const st = {
    ...base,
    ...raw,
    warrant: {
      ...base.warrant,
      ...(raw.warrant || {}),
      privileges: Array.isArray(raw.warrant?.privileges) ? [...new Set(raw.warrant.privileges)].filter(k => WARRANT_PRIVILEGES[k]) : base.warrant.privileges,
      obligations: Array.isArray(raw.warrant?.obligations) ? [...new Set(raw.warrant.obligations)].filter(k => WARRANT_OBLIGATIONS[k]) : base.warrant.obligations
    },
    pf: { ...base.pf, ...(raw.pf || {}) },
    edicts: { ...defaultEdicts(), ...(raw.edicts || {}) },
    stockpile: { ...base.stockpile, ...(raw.stockpile || {}) },
    worlds: { ...(raw.worlds || {}) },
    queues: Array.isArray(raw.queues) ? raw.queues.map(q => ({ ...q, ...(q?.cost ? { cost: { ...q.cost } } : {}) })) : [],
    crises: Array.isArray(raw.crises) ? raw.crises.map(c => ({ ...c })) : [],
    history: Array.isArray(raw.history) ? raw.history.slice(0, 24) : []
  };
  for (const k of RES_KEYS) st.stockpile[k] = Math.max(0, Math.round(Number(st.stockpile[k]) || 0));
  st.cycle = Math.max(1, Math.round(Number(st.cycle) || 1));
  st.daysInCycle = Math.max(0, Math.round(Number(st.daysInCycle) || 0));
  st.cycleDays = Math.max(30, Math.round(Number(st.cycleDays) || CYCLE_DAYS_DEFAULT));
  st.pf.earned = Math.round(Number(st.pf.earned) || 0);
  st.pf.tempBurn = Math.max(0, Math.round(Number(st.pf.tempBurn) || 0));
  st.pf.tempBonus = Math.round(Number(st.pf.tempBonus) || 0);
  return st;
}

export function collectEdictModifiers(state) {
  const st = normalizeProtectorateState(state);
  const age = WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial;
  const origin = WARRANT_ORIGINS[st.warrant.origin] || WARRANT_ORIGINS.sectorLord;

  const mods = {
    warrantBasePF: age.pf + origin.pf,
    edictSlots: age.edictSlots,
    admMod: age.admMod,
    titheMul: 1 + (origin.titheMod || 0),
    prodMul: 1,
    provMul: 1,
    milProdMul: 1,
    techMul: 1 + (origin.techBonus || 0),
    rareMul: 1,
    fleetUpkeepMul: 1,
    weaponsUpkeepMul: 1,
    oreUpkeepMul: 1,
    orderDrift: 0,
    orderBaseMod: origin.orderMod || 0,
    defBonus: origin.defBonus || 0,
    pfMod: 0,
    scrutiny: origin.scrutiny || 0,
    raidRisk: 0,
    surveyBonus: 0,
    repairDiscount: 0,
    contractBonus: 0,
    xenoSafe: false,
    provisionsTax: 0,
    plasteelTax: 0
  };

  for (const pk of st.warrant.privileges) {
    const p = WARRANT_PRIVILEGES[pk];
    if (!p) continue;
    if (p.pf) mods.warrantBasePF += p.pf;
    if (p.titheMod) mods.titheMul += p.titheMod;
    if (p.techBonus) mods.techMul += p.techBonus;
    if (p.fleetUpkeepMod) mods.fleetUpkeepMul += p.fleetUpkeepMod;
    if (p.defBonus) mods.defBonus += p.defBonus;
    if (p.orderMod) mods.orderBaseMod += p.orderMod;
    if (p.repairDiscount) mods.repairDiscount += p.repairDiscount;
    if (p.xenoSafe) mods.xenoSafe = true;
    if (pk === "frontierMonopoly") mods.contractBonus += 0.10;
  }

  for (const ok of st.warrant.obligations) {
    const o = WARRANT_OBLIGATIONS[ok];
    if (!o) continue;
    if (o.pf) mods.warrantBasePF += o.pf;
    if (o.provisionsTax) mods.provisionsTax += o.provisionsTax;
    if (o.plasteelTax) mods.plasteelTax += o.plasteelTax;
    if (o.scrutiny) mods.scrutiny += o.scrutiny;
    if (o.raidRisk) mods.raidRisk += o.raidRisk;
    if (o.surveyBonus) mods.surveyBonus += o.surveyBonus;
  }

  for (const [axisKey, axis] of Object.entries(DYNASTY_EDICTS)) {
    const optKey = st.edicts[axisKey];
    const opt = axis.options[optKey];
    if (!opt?.fx) continue;
    const fx = opt.fx;
    if (fx.titheMul != null) mods.titheMul *= fx.titheMul;
    if (fx.prodMul != null) mods.prodMul *= fx.prodMul;
    if (fx.provMul != null) mods.provMul *= fx.provMul;
    if (fx.milProdMul != null) mods.milProdMul *= fx.milProdMul;
    if (fx.techMul != null) mods.techMul *= fx.techMul;
    if (fx.rareMul != null) mods.rareMul *= fx.rareMul;
    if (fx.fleetUpkeepMul != null) mods.fleetUpkeepMul *= fx.fleetUpkeepMul;
    if (fx.weaponsUpkeepMul != null) mods.weaponsUpkeepMul *= fx.weaponsUpkeepMul;
    if (fx.oreUpkeepMul != null) mods.oreUpkeepMul *= fx.oreUpkeepMul;
    if (fx.orderDrift) mods.orderDrift += fx.orderDrift;
    if (fx.defBonus) mods.defBonus += fx.defBonus;
    if (fx.pfMod) mods.pfMod += fx.pfMod;
    if (fx.scrutiny) mods.scrutiny += fx.scrutiny;
    if (fx.surveyBonus) mods.surveyBonus += fx.surveyBonus;
  }

  mods.titheMul = Math.max(0.25, mods.titheMul);
  mods.fleetUpkeepMul = Math.max(0.4, mods.fleetUpkeepMul);
  mods.repairDiscount = Math.min(0.6, mods.repairDiscount);
  return mods;
}

// ════════════════════════════════════════════════════════════════════════
//  2. Логистическая сеть и Линии снабжения (BFS от Столицы)
// ════════════════════════════════════════════════════════════════════════

export function computeSupplyNetwork({ systemIds = [], routes = [], capitalSysId = "", crises = [] } = {}) {
  const protSet = new Set(systemIds);
  const blockadedSys = new Set(crises.filter(c => c.effect?.blockaded && c.sysId).map(c => c.sysId));
  const supplyPenaltySys = new Map();
  for (const c of crises) {
    if (c.effect?.supplyPenalty && c.sysId) {
      supplyPenaltySys.set(c.sysId, Math.max(supplyPenaltySys.get(c.sysId) || 0, Number(c.effect.supplyPenalty) || 0));
    }
  }

  const bySystem = {};
  const corridorRouteIds = new Set();

  // Если столица не задана — берём первую систему протектората как временный узел.
  const hub = (capitalSysId && protSet.has(capitalSysId)) ? capitalSysId : (systemIds[0] || "");
  if (!hub) return { hub: "", bySystem, corridorRouteIds };

  // Смежность по всем известным маршрутам (кроме uncharted и заблокированных).
  const adj = new Map();
  const addEdge = (a, b, r) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, route: r, cost: r.kind === "stable" ? 1 : r.kind === "unstable" ? 2 : 3 });
  };
  for (const r of routes) {
    if (!r || r.kind === "uncharted" || r.blocked) continue;
    addEdge(r.a, r.b, r);
    addEdge(r.b, r.a, r);
  }

  // Дейкстра от столицы: минимизируем риск маршрута, чтобы предпочесть стабильные тракты.
  const dist = new Map([[hub, { cost: 0, hops: 0, worst: "stable", prev: null, routeId: null }]]);
  const q = [hub];
  while (q.length) {
    q.sort((a, b) => dist.get(a).cost - dist.get(b).cost);
    const u = q.shift();
    if (blockadedSys.has(u)) continue; // блокада (включая столицу) обрывает транзит через систему
    const du = dist.get(u);
    for (const e of (adj.get(u) || [])) {
      const nc = du.cost + e.cost;
      const worst = (du.worst === "perilous" || e.route.kind === "perilous") ? "perilous"
        : (du.worst === "unstable" || e.route.kind === "unstable") ? "unstable" : "stable";
      const cur = dist.get(e.to);
      if (!cur || nc < cur.cost) {
        dist.set(e.to, { cost: nc, hops: du.hops + 1, worst, prev: u, routeId: e.route.id || `${u}-${e.to}` });
        q.push(e.to);
      }
    }
  }

  for (const sid of systemIds) {
    const pen = supplyPenaltySys.get(sid) || 0;
    if (blockadedSys.has(sid)) {
      bySystem[sid] = { ...SUPPLY_STATES.blockade, hops: Infinity, connected: false, eff: SUPPLY_STATES.blockade.eff };
      continue;
    }
    if (sid === hub) {
      const eff = Math.max(0.4, SUPPLY_STATES.capital.eff - pen);
      bySystem[sid] = { ...SUPPLY_STATES.capital, hops: 0, connected: true, eff };
      continue;
    }
    const d = dist.get(sid);
    if (!d) {
      bySystem[sid] = { ...SUPPLY_STATES.isolated, hops: Infinity, connected: false, eff: Math.max(0.35, SUPPLY_STATES.isolated.eff - pen) };
      continue;
    }
    const baseSt = d.worst === "stable" ? SUPPLY_STATES.secure : SUPPLY_STATES.strained;
    const eff = Math.max(0.4, baseSt.eff - pen);
    bySystem[sid] = { ...baseSt, hops: d.hops, connected: true, eff };
    // Трассируем маршрут назад до столицы, чтобы подсветить линии снабжения на карте.
    let cur = sid;
    while (cur && cur !== hub) {
      const step = dist.get(cur);
      if (!step) break;
      if (step.routeId) corridorRouteIds.add(step.routeId);
      cur = step.prev;
    }
  }

  return { hub, bySystem, corridorRouteIds };
}

// ════════════════════════════════════════════════════════════════════════
//  3. Полный расчёт экономики, миров, флота и Фактора Прибыли
// ════════════════════════════════════════════════════════════════════════

export function defaultTierForBody(body, isCapital = false) {
  if (isCapital) return "capital";
  const wc = body?.worldClass || "";
  if (["hive", "forge", "civilised", "fortress", "cardinal"].includes(wc)) return "province";
  if (body?.bodyType === "station") return "outpost";
  if (body?.hasPop || wc) return "colony";
  return "outpost";
}

/**
 * Чистый расчёт снимка Протектората.
 * @param {object} args
 *  systems: [{ id, name, region, starClass, bodies:[{ id, name, bodyType, worldClass, hasPop, tithe, titheExempt, resources, extractiums, improvements }] }]
 *  ships:   [{ id, name, shipType, rel, sysId, supplies, hullValue, hullMax }]
 *  capitalRef: "sysId.bodyId" | ""
 *  state: protectorateState (raw or normalized)
 *  otherCosts: { [resKey]: number }
 *  contracts: [{ id, name, cost, income, gain }]
 *  routes: [{ id, a, b, kind, blocked }]
 */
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

  // Корабли протектората (игрок или союзники с флагом в системе)
  const protShips = ships.filter(sh => sh.rel === "player");
  const shipsBySys = new Map();
  for (const sh of protShips) {
    if (!sh.sysId) continue;
    if (!shipsBySys.has(sh.sysId)) shipsBySys.set(sh.sysId, []);
    shipsBySys.get(sh.sysId).push(sh);
  }

  // Активные кризисы по системе/телу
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

      // Эффективный множитель выпуска колонии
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

      // Экстракциумы (сырьё)
      for (const k of RAW_KEYS) {
        const ab = Number(res[k]) || 0;
        if (!hasExtractium(extr, k) || ab <= 0) continue;
        const exMul = sup.eff * band.outputMul * crisisOutMul;
        const out = exMul <= 0 ? 0 : Math.max(1, Math.round(ab * exMul));
        addInc(k, out, breakdown.extractiums);
        if (out > 0) worldProd[k] = (worldProd[k] || 0) + out;
        addExp("manpower", 5, breakdown.extractiums);
      }

      // Население (рабочая сила + содержание провизией)
      let mpIncome = 0;
      const baseMp = Number(res.manpower) || 0;
      if (b.hasPop && baseMp > 0) {
        const effMp = Math.max(1, Math.round(baseMp * tier.outputMul * band.outputMul));
        addInc("manpower", effMp, breakdown.population);
        worldProd.manpower = (worldProd.manpower || 0) + effMp;
        mpIncome += effMp;
      }

      // Улучшения (нетто-поток с учётом множителей мира и указов)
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

      // Провизия на содержание населения
      if (mpIncome > 0) {
        const up = Math.ceil(mpIncome / 2);
        addExp("provisions", up);
        breakdown.popUpkeep += up;
      }

      // Имперская Десятина (если мир не в состоянии мятежа)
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
        tierKey, tier, order, orderBand: band, defense, hasShipyard,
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

  // Содержание Флота Династии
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

  // Обязательства Патента
  if (mods.provisionsTax > 0) addExp("provisions", mods.provisionsTax, breakdown.obligations);
  if (mods.plasteelTax > 0) addExp("plasteel", mods.plasteelTax, breakdown.obligations);

  // Прочие ручные траты
  for (const [k, v] of Object.entries(otherCosts || {})) addExp(k, v, breakdown.other);

  // Торговые контракты
  for (const c of (contracts || [])) {
    for (const [k, v] of Object.entries(c.cost || {})) addExp(k, v, breakdown.contractsOut);
    for (const [k, v] of Object.entries(c.income || {})) {
      const boosted = Math.round((Number(v) || 0) * (1 + mods.contractBonus));
      addInc(k, boosted, breakdown.contractsIn);
    }
  }

  // Итоговый баланс и дефициты
  const net = {};
  const deficits = [];
  for (const k of RES_KEYS) {
    net[k] = income[k] - expense[k];
    if (net[k] < 0) deficits.push({ key: k, label: RESOURCE_TYPES[k].label, amount: -net[k], critical: CRIT_DEFICIT_KEYS.includes(k), covered: st.stockpile[k] >= -net[k] });
  }

  // ── Фактор Прибыли (ФП) ───────────────────────────────────────────────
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

// ════════════════════════════════════════════════════════════════════════
//  4. Тест Приобретения (Profit Factor Acquisition Test)
// ════════════════════════════════════════════════════════════════════════

export function computeAcquisitionTarget(effectivePF, opts = {}) {
  const rarityKey = String(opts.rarity ?? "0");
  const rarityObj = ACQ_RARITY_MOD[rarityKey] || ACQ_RARITY_MOD["0"];
  const scaleObj  = ACQ_SCALE_MOD[opts.scale || "single"] || ACQ_SCALE_MOD.single;
  const qualObj   = ACQ_QUALITY_MOD[opts.quality || "common"] || ACQ_QUALITY_MOD.common;
  const burnPf    = clamp(Math.round(Number(opts.burnPf) || 0), 0, 5);
  const stockSteps = clamp(Math.round(Number(opts.stockpileSteps) || 0), 0, 2); // 0..2 (+0/+10/+20)
  const extraMod  = Math.round(Number(opts.extraMod) || 0);

  const mods = [
    { label: `ФП Династии`, val: Math.round(Number(effectivePF) || 0) },
    { label: `Редкость (${rarityObj.label})`, val: rarityObj.mod },
    { label: `Масштаб (${scaleObj.label})`, val: scaleObj.mod },
    { label: `Качество (${qualObj.label})`, val: qualObj.mod }
  ];
  if (burnPf > 0) mods.push({ label: `Временное сжигание −${burnPf} ФП`, val: burnPf * 10 });
  if (stockSteps > 0) mods.push({ label: `Ресурсы складов (−${stockSteps * ACQ_STOCKPILE_UNIT})`, val: stockSteps * 10 });
  if (extraMod !== 0) mods.push({ label: `Доп. модификатор`, val: extraMod });

  const target = mods.reduce((s, m) => s + m.val, 0);
  return {
    target,
    burnPf,
    stockpileCost: stockSteps * ACQ_STOCKPILE_UNIT,
    mods
  };
}

// ════════════════════════════════════════════════════════════════════════
//  5. Стратегический Цикл Протектората (чистый переход состояния)
// ════════════════════════════════════════════════════════════════════════

export function resolveCycleTransition(snapshot, rawState, opts = {}) {
  const st = normalizeProtectorateState(rawState);
  const next = normalizeProtectorateState(st);
  const mods = snapshot.mods || collectEdictModifiers(st);

  // 1. Обновление Складов по нетто-балансу и фиксация непокрытых дефицитов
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

  // 2. Продвижение очередей строительства
  const completedBuilds = [];
  const remainingQueues = [];
  for (const q of next.queues) {
    const left = (Number(q.cyclesLeft) || 1) - 1;
    if (left <= 0) completedBuilds.push({ ...q, cyclesLeft: 0 });
    else remainingQueues.push({ ...q, cyclesLeft: left });
  }
  next.queues = remainingQueues;

  // Применяем завершённые повышения уровня колонии сразу к next.worlds
  for (const b of completedBuilds) {
    if (b.kind === "tier" && b.bodyId && b.payload?.tier) {
      next.worlds[b.bodyId] = { ...(next.worlds[b.bodyId] || {}), tier: b.payload.tier };
    }
  }

  // 3. Дрейф Порядка на каждом мире Протектората
  const hasFamine   = uncoveredDeficits.some(d => d.key === "provisions");
  const hasMpShort  = uncoveredDeficits.some(d => d.key === "manpower");
  const hasIndShort = uncoveredDeficits.some(d => d.key === "plasteel" || d.key === "weapons");
  const deficitOrderPen = (hasFamine ? -10 : 0) + (hasMpShort ? -6 : 0) + (hasIndShort ? -4 : 0);

  const allWorlds = snapshot.systems.flatMap(s => s.bodies.filter(b => b.isColony));
  for (const w of allWorlds) {
    const crisisDrift = w.crises.reduce((s, c) => s + (Number(c.effect?.orderDrift) || 0), 0);
    let drift = mods.orderDrift + deficitOrderPen + crisisDrift;
    // Естественное стремление к базовому Порядку уровня колонии, если нет дефицита и кризисов
    const targetOrder = clamp(w.tier.orderBase + mods.orderBaseMod, 15, 95);
    if (deficitOrderPen === 0 && crisisDrift === 0 && w.order < targetOrder) drift += 3;
    const newOrder = clamp(w.order + drift, 0, 100);
    next.worlds[w.id] = { ...(next.worlds[w.id] || {}), tier: next.worlds[w.id]?.tier || w.tierKey, order: newOrder };
  }

  // 4. Восстановление временно сожжённого ФП и сброс одноразового бонуса
  if (next.pf.tempBurn > 0) next.pf.tempBurn = Math.max(0, next.pf.tempBurn - Math.max(1, Math.ceil(next.pf.tempBurn / 2)));
  next.pf.tempBonus = 0;

  // 5. Стратегическое событие цикла (1d100 + поправка надзора/угроз)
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
        const cur = next.worlds[w.id]?.order ?? w.order;
        next.worlds[w.id] = { ...(next.worlds[w.id] || {}), order: clamp(cur + event.immediate.orderDelta, 0, 100) };
      }
    }
  } else if (event.crisis && snapshot.systems.length > 0) {
    // Выбираем целевую систему/мир (приоритет не-столичным при наличии нескольких)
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

  // 6. Инкремент счётчика циклов и запись в Летопись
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

// ════════════════════════════════════════════════════════════════════════
//  6. Орбитальное снабжение и ремонт кораблей (чистые расчёты)
// ════════════════════════════════════════════════════════════════════════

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

// ════════════════════════════════════════════════════════════════════════
//  7. Runtime-обвязка Foundry VTT + кэширование снимка
// ════════════════════════════════════════════════════════════════════════

let _cacheSig = "";
let _cacheSnap = null;

export function invalidateProtectorateCache() {
  _cacheSig = "";
  _cacheSnap = null;
}

export function registerProtectorateSettings() {
  if (typeof game === "undefined" || !game.settings) return;
  if (game.settings.settings?.has?.(`${NS}.protectorateState`)) return;
  game.settings.register(NS, "protectorateState", {
    scope: "world", config: false, type: Object, default: defaultProtectorateState(),
    onChange: () => {
      invalidateProtectorateCache();
      import("./sector-drawer.mjs")
        .then(m => m.refreshSectorDrawer?.())
        .catch(err => console.warn("warhammer-dbc | protectorate refresh:", err));
    }
  });
}

export function getProtectorateState() {
  try {
    return normalizeProtectorateState(game.settings.get(NS, "protectorateState"));
  } catch (e) {
    return defaultProtectorateState();
  }
}

export async function saveProtectorateState(next) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Изменять состояние Протектората может только Мастер.");
    return null;
  }
  const norm = normalizeProtectorateState(next);
  invalidateProtectorateCache();
  await game.settings.set(NS, "protectorateState", norm);
  return norm;
}

/** Извлечь входные данные для computeProtectorateSnapshot из живого мира Foundry. */
export function extractLiveInputs(atlasData = null) {
  const rawAtlas = atlasData || (() => {
    try { return game.settings.get(NS, "sectorAtlas") || {}; } catch (e) { return {}; }
  })();
  const A = mergeRoutesAndShips(rawAtlas);
  const capitalRef = game.settings.get(NS, "protectorateCapital") || "";
  const otherCosts = game.settings.get(NS, "protectorateOtherCosts") || {};
  const contracts  = game.settings.get(NS, "protectorateContracts") || [];
  const state      = getProtectorateState();

  const isGM = !!game.user?.isGM;
  const systems = game.actors
    .filter(a => a.type === "starSystem" && a.system?.inProtectorate && (isGM || a.visible !== false))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(a => {
      const starItem = a.items.find(i => i.type === "celestialBody" && i.system.bodyType === "star");
      const bodies = a.items
        .filter(i => {
          if (i.type !== "celestialBody" || i.system.bodyType === "star") return false;
          if (isGM) return true;
          const s = i.system;
          const hasPop = !!(s.population?.size || (Number(s.resources?.manpower) || 0) > 0);
          const visibleImps = (s.improvements || []).filter(im => !im.hidden && (!im.secret || !!s.revealed));
          const isCapital = capitalRef === `${a.id}.${i.id}`;
          if (s.scouted === false && !hasPop && !visibleImps.length && !isCapital) return false;
          return true;
        })
        .map(b => {
          const s = b.system;
          const hasPop = !!(s.population?.size || (Number(s.resources?.manpower) || 0) > 0);
          const imps = isGM ? (s.improvements || []) : (s.improvements || []).filter(im => !im.hidden && (!im.secret || !!s.revealed));
          return {
            id: b.id, name: b.name, bodyType: s.bodyType, worldClass: s.worldClass || "",
            hasPop, tithe: s.tithe || "", titheExempt: s.titheExempt || [],
            resources: s.resources || {}, extractiums: s.extractiums || {},
            improvements: imps
          };
        });
      return { id: a.id, name: a.name, region: a.system.region || "", starClass: starItem?.system?.starClass || "", bodies };
    });

  const fleetMap = A?.ships || A?.fleet || {};
  const ships = game.actors
    .filter(a => a.type === "ship")
    .map(a => {
      const pos = fleetMap[a.id] || {};
      const s = a.system || {};
      return {
        id: a.id, name: a.name,
        shipType: s.shipType || "frigate",
        rel: s.shipRelation || "neutral",
        sysId: pos.sys || "", bodyId: pos.body || "",
        supplies: Number(s.supplies?.value) || 0,
        suppliesMax: Number(s.derived?.supplies?.max) || Number(s.supplies?.max) || SHIP_MAX_SUPPLIES,
        hullValue: Number(s.hullIntegrity?.value) || 0,
        hullMax: Number(s.derived?.hullIntegrityMax) || Number(s.hullIntegrity?.max) || 0
      };
    });

  return { systems, ships, capitalRef, state, otherCosts, contracts, routes: A?.routes || [] };
}

/**
 * Быстрый снимок Протектората с лёгкой мемоизацией (пересчёт только при смене
 * систем/кораблей/настроек, экономит десятки миллисекунд на кликах/вкладках).
 */
export function getLiveProtectorate(atlasData = null) {
  const inputs = extractLiveInputs(atlasData);
  const sig = JSON.stringify([
    !!game.user?.isGM,
    inputs.capitalRef,
    inputs.state.cycle,
    inputs.state.daysInCycle,
    inputs.state.sandboxMode,
    inputs.state.pf,
    inputs.state.warrant,
    inputs.state.edicts,
    inputs.state.stockpile,
    inputs.state.queues,
    inputs.state.crises,
    inputs.state.worlds,
    inputs.otherCosts,
    inputs.contracts,
    inputs.routes,
    inputs.systems.map(s => [
      s.id, s.name, s.region, s.starClass,
      s.bodies.map(b => [
        b.id, b.name, b.bodyType, b.worldClass, b.hasPop,
        b.tithe, b.titheExempt, b.resources,
        extractiumList(b.extractiums), b.improvements
      ])
    ]),
    inputs.ships.map(s => [s.id, s.name, s.shipType, s.rel, s.sysId, s.bodyId, s.supplies, s.suppliesMax, s.hullValue, s.hullMax])
  ]);
  if (sig === _cacheSig && _cacheSnap) return _cacheSnap;
  _cacheSnap = computeProtectorateSnapshot(inputs);
  _cacheSig = sig;
  return _cacheSnap;
}

/** Добавить дни варп-перелётов к таймеру текущего Стратегического цикла. */
export async function addDaysToCycle(days) {
  const n = Math.max(0, Math.round(Number(days) || 0));
  if (!n || !game.user?.isGM) return;
  const st = getProtectorateState();
  st.daysInCycle += n;
  await saveProtectorateState(st);
  if (st.daysInCycle >= st.cycleDays) {
    ui.notifications?.info(`Протекторат: прошло ${st.daysInCycle} сут. — Стратегический цикл #${st.cycle} готов к завершению!`);
  }
}

/** Синхронизировать ФП Протектората на листы персонажей Вольных Торговцев. */
export async function syncProfitFactorToActors(effectivePF) {
  if (!game.user?.isGM) return 0;
  const pf = Math.max(1, Math.round(Number(effectivePF) || 1));
  const rts = game.actors.filter(a => a.type === "character" && a.system?.isRogueTrader);
  let count = 0;
  for (const a of rts) {
    if (Number(a.system.profitFactor) !== pf) {
      await a.update({ "system.profitFactor": pf });
      count++;
    }
  }
  return count;
}

/** Выполнить Стратегический цикл: применить постройки, обновить склады/порядок/кризисы и вывести летопись в чат. */
export async function executeProtectorateCycle({ advanceWorldTime = false, syncPF = true } = {}) {
  if (!game.user?.isGM) return null;
  const snap = getLiveProtectorate();
  const res = resolveCycleTransition(snap, snap.state);

  // Применяем завершённые постройки к телам звёздных систем
  for (const b of res.completedBuilds) {
    const sysA = game.actors.get(b.sysId);
    const body = sysA?.items.get(b.bodyId);
    if (!body) continue;
    if (b.kind === "improvement" && b.payload?.imp) {
      const list = foundry.utils.deepClone(body.system.improvements || []);
      list.push(b.payload.imp);
      await body.update({ "system.improvements": list });
    } else if (b.kind === "extractium" && b.payload?.resKey) {
      const cur = extractiumList(body.system.extractiums);
      if (!cur.includes(b.payload.resKey)) cur.push(b.payload.resKey);
      await body.update({ "system.extractiums": cur });
    }
  }

  await saveProtectorateState(res.nextState);
  const newSnap = getLiveProtectorate();
  if (syncPF) await syncProfitFactorToActors(newSnap.pf.effective);
  if (advanceWorldTime && game.time?.advance) {
    await game.time.advance(res.nextState.cycleDays * 86400);
  }

  // Публикуем Имперскую Летопись цикла в чат
  const dyn = game.settings.get(NS, "playerDynasty") || "Династия Вольного Торговца";
  const completedHtml = res.completedBuilds.length
    ? `<div><b>Завершено строительство:</b> ${res.completedBuilds.map(b => esc(b.label)).join(", ")}</div>` : "";
  const deficitHtml = res.deficits.length
    ? `<div class="bad"><b>Непокрытый дефицит:</b> ${res.deficits.map(d => `${esc(d.label)} (−${d.shortfall})`).join(", ")}</div>`
    : `<div style="color:#9ab38a"><b>Снабжение:</b> все расходы покрыты без дефицита.</div>`;
  const crisisHtml = res.crisisCreated
    ? `<div class="bad"><b>Новый кризис (${esc(res.crisisCreated.sysName)}):</b> ${esc(res.crisisCreated.title)} — <em>${esc(res.crisisCreated.desc)}</em></div>`
    : `<div><b>Событие цикла (d100 = ${res.summary.eventRoll}):</b> ${esc(res.event.title)} — <em>${esc(res.event.desc)}</em></div>`;

  await ChatMessage.create({
    speaker: { alias: `Протекторат · ${dyn}` },
    content: `<div class="wh-chat-card sx-jump-card">
      <div class="wh-cc-head"><i class="fa-solid fa-crown"></i> Летопись цикла #${res.summary.cycle} · ${esc(dyn)}</div>
      <div class="sx-jleg">
        <div><b>Фактор Прибыли:</b> ${newSnap.pf.effective} · <b>Средний Порядок:</b> ${newSnap.stats.avgOrder}% · <b>Оборона:</b> ${newSnap.stats.defenseTotal}</div>
        ${deficitHtml}${completedHtml}${crisisHtml}
      </div>
    </div>`
  });

  return { ...res, newSnap };
}

/** Выполнить Тест Фактора Прибыли (Приобретение). */
export async function performAcquisitionRoll(opts = {}) {
  const snap = getLiveProtectorate();
  const isGM = !!game.user?.isGM;
  const safeOpts = isGM ? opts : { ...opts, burnPf: 0, stockpileSteps: 0 };
  const calc = computeAcquisitionTarget(snap.pf.effective, safeOpts);
  const stockKey = safeOpts.stockpileKey || "plasteel";

  if (calc.stockpileCost > 0 && (snap.state.stockpile[stockKey] || 0) < calc.stockpileCost) {
    ui.notifications?.warn(`На складе недостаточно ресурса «${RESOURCE_TYPES[stockKey]?.label || stockKey}» (нужно ${calc.stockpileCost}).`);
    return null;
  }

  const roll = await new Roll("1d100").evaluate();
  const res = evalTest(roll.total, calc.target);

  // Списываем временное сжигание ФП и/или ресурсы складов (только ГМ)
  if ((calc.burnPf > 0 || calc.stockpileCost > 0) && isGM) {
    const st = getProtectorateState();
    if (calc.burnPf > 0) st.pf.tempBurn += calc.burnPf;
    if (calc.stockpileCost > 0) st.stockpile[stockKey] = Math.max(0, (st.stockpile[stockKey] || 0) - calc.stockpileCost);
    await saveProtectorateState(st);
  }

  const dyn = game.settings.get(NS, "playerDynasty") || "Династия";
  const itemLabel = opts.itemName ? esc(opts.itemName) : "Приобретение";
  const verdict = res.success
    ? `<b style="color:#9ab38a">УСПЕХ (${res.deg} ст.${res.critSuccess ? " · КРИТ!" : ""})</b>`
    : `<b class="bad">ПРОВАЛ (${res.deg} ст.${res.critFail ? " · КРИТ!" : ""})</b>`;
  const modsHtml = calc.mods.map(m => `<li>${esc(m.label)}: <b>${m.val >= 0 ? "+" : ""}${m.val}</b></li>`).join("");

  await ChatMessage.create({
    speaker: { alias: `Тест ФП · ${dyn}` },
    rolls: [roll],
    content: `<div class="wh-chat-card sx-jump-card">
      <div class="wh-cc-head"><i class="fa-solid fa-coins"></i> Приобретение: ${itemLabel}</div>
      <div class="sx-jleg">
        <div>Бросок <b>${roll.total}</b> против порога <b>${calc.target}</b> → ${verdict}</div>
        <ul>${modsHtml}</ul>
        ${calc.burnPf > 0 ? `<div><em>Временно сожжено −${calc.burnPf} ФП (восстанавливается по циклам).</em></div>` : ""}
      </div>
    </div>`
  });

  return { roll, res, calc };
}

/** Поставить постройку улучшения или экстракциума в очередь (или построить мгновенно в режиме песочницы). */
export async function enqueueBuild(sysActor, bodyItem, { kind, label, cat = "", payload = {} }, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Строительство и списание ресурсов складов Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  const spec = kind === "extractium" ? EXTRACTIUM_BUILD : buildSpecForCategory(cat);

  if (!useInstant) {
    if (kind === "improvement") {
      const snap = getLiveProtectorate();
      const w = snap.systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
      const maxImps = w?.tier?.maxImps;
      if (Number.isFinite(maxImps)) {
        const existingImps = (bodyItem.system?.improvements || []).length;
        const queuedImps = st.queues.filter(q => q.bodyId === bodyItem.id && q.kind === "improvement").length;
        if (existingImps + queuedImps >= maxImps) {
          ui.notifications?.warn(`${bodyItem.name}: достигнут лимит улучшений уровня «${w.tier.label}» (${existingImps + queuedImps}/${maxImps}). Повысьте статус мира или включите «Песочницу».`);
          return false;
        }
      }
    }
    if (!canAffordStockpile(st.stockpile, spec.cost)) {
      const need = Object.entries(spec.cost).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Недостаточно ресурсов на складе (${need}). Включите «Песочницу» или накопите склады.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, spec.cost);
    st.queues.push({
      id: rid(), sysId: sysActor.id, bodyId: bodyItem.id, kind, label, cat, payload,
      cost: { ...(spec.cost || {}) },
      cyclesLeft: spec.cycles, cyclesTotal: spec.cycles
    });
    await saveProtectorateState(st);
    ui.notifications?.info(`В очередь строительства: «${label}» (${spec.cycles} ц.).`);
    return true;
  }

  // Мгновенная постройка (песочница ГМа)
  if (kind === "improvement" && payload.imp) {
    const list = foundry.utils.deepClone(bodyItem.system.improvements || []);
    list.push(payload.imp);
    await bodyItem.update({ "system.improvements": list });
  } else if (kind === "extractium" && payload.resKey) {
    const cur = extractiumList(bodyItem.system.extractiums);
    if (!cur.includes(payload.resKey)) cur.push(payload.resKey);
    await bodyItem.update({ "system.extractiums": cur });
  }
  invalidateProtectorateCache();
  return true;
}

/** Повысить уровень развития колонии (Аванпост → Колония → Провинция → Оплот). */
export async function upgradeColonyTier(sysActor, bodyItem, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Повышение уровня колонии выполняет Мастер.");
    return false;
  }
  const snap = getLiveProtectorate();
  const w = snap.systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
  if (!w) return false;
  const nextKey = nextColonyTier(w.tierKey);
  if (!nextKey) { ui.notifications?.info("Мир уже достиг максимального уровня развития."); return false; }
  const nextTier = COLONY_TIERS[nextKey];
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;

  if (!useInstant) {
    if (!canAffordStockpile(st.stockpile, nextTier.upgradeCost)) {
      const need = Object.entries(nextTier.upgradeCost || {}).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для статуса «${nextTier.label}» нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, nextTier.upgradeCost);
    st.queues.push({
      id: rid(), sysId: sysActor.id, bodyId: bodyItem.id, kind: "tier",
      label: `Повышение: ${bodyItem.name} → ${nextTier.label}`, cat: "infra",
      payload: { tier: nextKey }, cost: { ...(nextTier.upgradeCost || {}) }, cyclesLeft: 2, cyclesTotal: 2
    });
    await saveProtectorateState(st);
    ui.notifications?.info(`${bodyItem.name}: запущено повышение до «${nextTier.label}» (2 ц.).`);
    return true;
  }

  st.worlds[bodyItem.id] = { ...(st.worlds[bodyItem.id] || {}), tier: nextKey };
  await saveProtectorateState(st);
  ui.notifications?.info(`${bodyItem.name} повышен до «${nextTier.label}».`);
  return true;
}

/** Усмирение / стабилизация порядка на мире (+15 Порядка). */
export async function pacifyWorld(bodyId, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Усмирение миров Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  if (!useInstant) {
    if (!canAffordStockpile(st.stockpile, PACIFY_COST)) {
      const need = Object.entries(PACIFY_COST).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для усмирения нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, PACIFY_COST);
  }
  const cur = st.worlds[bodyId]?.order ?? 60;
  st.worlds[bodyId] = { ...(st.worlds[bodyId] || {}), order: clamp(cur + 15, 0, 100) };
  await saveProtectorateState(st);
  ui.notifications?.info(`Порядок на мире повышен до ${st.worlds[bodyId].order}%.`);
  return true;
}

/** Колонизировать незаселённое тело из Протектората (тратя ресурсы складов или в песочнице). */
export async function colonizeBodyFromProtectorate(sysActor, bodyItem, { worldClass = "frontier", instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Колонизацию миров из Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  if (!useInstant) {
    if (!canAffordStockpile(st.stockpile, COLONIZE_COST)) {
      const need = Object.entries(COLONIZE_COST).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для колонизации нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, COLONIZE_COST);
  }
  const dyn = game.settings.get(NS, "playerDynasty") || "";
  const patch = colonizeUpdate(bodyItem.system, { faction: "rogueTrader", worldClass, dynasty: dyn });
  await bodyItem.update(patch);
  st.worlds[bodyItem.id] = { ...(st.worlds[bodyItem.id] || {}), tier: "outpost", order: 65 };
  await saveProtectorateState(st);
  ui.notifications?.info(`Основан аванпост на ${bodyItem.name}!`);
  return true;
}

/** Разрешить активный кризис Протектората выбранным способом. */
export async function resolveProtectorateCrisis(crisisId, optionKey, atlasData = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Разрешение кризисов Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const idx = st.crises.findIndex(c => c.id === crisisId);
  if (idx < 0) return false;
  const cr = st.crises[idx];
  const opt = (cr.options || []).find(o => o.key === optionKey);
  if (!opt) return false;

  if (opt.requiresShip && !st.sandboxMode) {
    const rawAtlas = atlasData || game.settings.get(NS, "sectorAtlas") || {};
    const shipsMap = mergeRoutesAndShips(rawAtlas).ships || {};
    const hasShip = game.actors.some(a => a.type === "ship" && a.system?.shipRelation === "player" && shipsMap[a.id]?.sys === cr.sysId);
    if (!hasShip) {
      ui.notifications?.warn(`Для этого действия в системе «${cr.sysName}» должен находиться корабль Династии.`);
      return false;
    }
  }
  if (!st.sandboxMode && !canAffordStockpile(st.stockpile, opt.cost)) {
    const need = Object.entries(opt.cost || {}).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
    ui.notifications?.warn(`Недостаточно ресурсов на складах (${need}).`);
    return false;
  }

  if (!st.sandboxMode) st.stockpile = deductStockpile(st.stockpile, opt.cost);
  if (opt.reward?.stockpile) {
    for (const [k, v] of Object.entries(opt.reward.stockpile)) {
      if (k in st.stockpile) st.stockpile[k] = Math.max(0, st.stockpile[k] + v);
    }
  }
  if (opt.reward?.pfEarned) st.pf.earned += opt.reward.pfEarned;
  if (opt.reward?.pfTempBonus) st.pf.tempBonus += opt.reward.pfTempBonus;
  if (opt.reward?.orderDelta && cr.bodyId) {
    const cur = st.worlds[cr.bodyId]?.order ?? 65;
    st.worlds[cr.bodyId] = { ...(st.worlds[cr.bodyId] || {}), order: clamp(cur + opt.reward.orderDelta, 0, 100) };
  }

  st.crises.splice(idx, 1);
  st.history = [{
    cycle: st.cycle, at: Date.now(),
    eventTitle: `Кризис решён: ${cr.title}`, eventKind: "resolved",
    crisisTarget: cr.sysName, note: opt.note || opt.label
  }, ...st.history].slice(0, 24);
  await saveProtectorateState(st);
  ui.notifications?.info(`Кризис «${cr.title}» улажен: ${opt.note || opt.label}`);
  return true;
}

/** Пополнить припасы корабля в системе Протектората из складов. */
export async function resupplyShipAtProtectorate(shipActor, sysActor, wantMonths = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Снабжение корабля со складов Протектората выполняет Мастер.");
    return false;
  }
  if (!shipActor || !sysActor?.system?.inProtectorate) return false;
  const st = getProtectorateState();
  const useSandbox = !!game.user.isGM && !!st.sandboxMode;
  const maxSupplies = Number(shipActor.system?.derived?.supplies?.max) || Number(shipActor.system?.supplies?.max) || SHIP_MAX_SUPPLIES;
  const calc = computeShipResupplyCost(shipActor.system?.supplies?.value, wantMonths, maxSupplies);
  if (calc.months <= 0) { ui.notifications?.info(`${shipActor.name}: припасы уже полны (${maxSupplies} мес.).`); return false; }
  if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
    ui.notifications?.warn(`На складах недостаточно Провизии (нужно ${calc.cost.provisions}).`);
    return false;
  }
  if (!useSandbox) {
    st.stockpile = deductStockpile(st.stockpile, calc.cost);
    const saved = await saveProtectorateState(st);
    if (!saved) return false;
  }
  const nextVal = (Number(shipActor.system?.supplies?.value) || 0) + calc.months;
  await shipActor.update({ "system.supplies.value": nextVal });
  ui.notifications?.info(`${shipActor.name}: пополнено +${calc.months} мес. припасов (теперь ${nextVal} мес.).`);
  return true;
}

/** Доковый ремонт корпуса корабля в системе Протектората из складов. */
export async function repairShipAtProtectorate(shipActor, sysActor, wantPoints = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Ремонт корабля со складов Протектората выполняет Мастер.");
    return false;
  }
  if (!shipActor || !sysActor?.system?.inProtectorate) return false;
  const snap = getLiveProtectorate();
  const sysView = snap.systems.find(s => s.id === sysActor.id);
  const hasShipyard = !!sysView?.bodies.some(b => b.hasShipyard);
  const hullMax = Number(shipActor.system?.derived?.hullIntegrityMax) || Number(shipActor.system?.hullIntegrity?.max) || 0;
  const calc = computeShipRepairCost(
    shipActor.system?.hullIntegrity?.value,
    hullMax,
    wantPoints,
    { hasShipyard, repairDiscount: snap.mods.repairDiscount }
  );
  if (calc.points <= 0) { ui.notifications?.info(`${shipActor.name}: корпус не требует ремонта.`); return false; }
  const st = getProtectorateState();
  const useSandbox = !!game.user.isGM && !!st.sandboxMode;
  if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
    const need = Object.entries(calc.cost).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
    ui.notifications?.warn(`На складах недостаточно материалов для ремонта (${need}).`);
    return false;
  }
  if (!useSandbox) {
    st.stockpile = deductStockpile(st.stockpile, calc.cost);
    const saved = await saveProtectorateState(st);
    if (!saved) return false;
  }
  const nextVal = Math.min(hullMax, (Number(shipActor.system?.hullIntegrity?.value) || 0) + calc.points);
  await shipActor.update({ "system.hullIntegrity.value": nextVal });
  ui.notifications?.info(`${shipActor.name}: восстановлено +${calc.points} прочности корпуса${hasShipyard ? " (скидка верфи)" : ""}.`);
  return true;
}
