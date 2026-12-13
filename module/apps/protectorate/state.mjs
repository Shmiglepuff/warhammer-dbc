// module/apps/protectorate/state.mjs
// Базовые константы, нормализация состояния (с глубоким клонированием worlds и crises) и модификаторы Патента/Указов.

import { RESOURCE_TYPES } from "../../constants/star-system.mjs";
import {
  CYCLE_DAYS_DEFAULT, WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  DYNASTY_EDICTS, defaultEdicts, defaultProtectorateState,
  clampStanding, diplomacyBandFor
} from "../../constants/protectorate.mjs";

export const NS = "warhammer-dbc";
export const MAX_CYCLE_SNAPSHOTS = 8;
export const RES_KEYS = Object.keys(RESOURCE_TYPES);
export const RAW_KEYS = RES_KEYS.filter(k => RESOURCE_TYPES[k].cat === "raw");
export const CORE_ECON_KEYS = ["plasteel", "provisions", "weapons", "tech", "promethium", "ore"];
export const CRIT_DEFICIT_KEYS = ["provisions", "manpower", "plasteel", "promethium"];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const rid = () => globalThis.foundry?.utils?.randomID?.() || ("p" + Math.random().toString(36).slice(2, 10));

export function deepClonePlain(val) {
  if (val === null || typeof val !== "object") return val;
  if (typeof structuredClone === "function") {
    try { return structuredClone(val); } catch { /* fallback to JSON */ }
  }
  return JSON.parse(JSON.stringify(val));
}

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

export function canManageProtectorate() {
  if (globalThis.game?.user?.isGM) return true;
  return !!globalThis.game?.actors?.some?.(a => a.type === "character" && a.isOwner && a.system?.isRogueTrader);
}

export function normalizeProtectorateState(raw = null) {
  const base = defaultProtectorateState();
  if (!raw || typeof raw !== "object") return base;

  const worlds = {};
  if (raw.worlds && typeof raw.worlds === "object") {
    for (const [wid, meta] of Object.entries(raw.worlds)) {
      if (meta && typeof meta === "object") worlds[wid] = deepClonePlain(meta);
    }
  }

  const queues = Array.isArray(raw.queues)
    ? raw.queues.filter(q => q && typeof q === "object").map(q => deepClonePlain(q))
    : [];

  const crises = Array.isArray(raw.crises)
    ? raw.crises.filter(c => c && typeof c === "object").map(c => deepClonePlain(c))
    : [];

  const diplomacy = Array.isArray(raw.diplomacy)
    ? raw.diplomacy.filter(d => d && typeof d === "object").slice(0, 60).map(d => ({
        id: String(d.id || rid()),
        factionId: String(d.factionId || ""),
        name: String(d.name || "Фракция").trim().slice(0, 120) || "Фракция",
        img: String(d.img || "").trim().slice(0, 1024),
        kind: String(d.kind || "dynasty"),
        standing: clampStanding(d.standing ?? 0),
        scopeLabel: String(d.scopeLabel || "Протекторат в целом").trim().slice(0, 120),
        linkedContractId: String(d.linkedContractId || ""),
        originClause: String(d.originClause || "").trim().slice(0, 400),
        obligationsSummary: String(d.obligationsSummary || "").trim().slice(0, 600),
        pfMod: clamp(Math.round(Number(d.pfMod) || 0), -10, 10),
        orderDrift: clamp(Math.round(Number(d.orderDrift) || 0), -10, 10),
        raidRisk: clamp(Math.round(Number(d.raidRisk) || 0), 0, 5),
        scrutiny: clamp(Math.round(Number(d.scrutiny) || 0), 0, 5),
        note: String(d.note || "").slice(0, 1200),
        gmNote: String(d.gmNote || "").slice(0, 1200)
      }))
    : [];

  const history = Array.isArray(raw.history)
    ? raw.history.slice(0, 24).map(h => deepClonePlain(h))
    : [];

  const cycleSnapshots = Array.isArray(raw.cycleSnapshots)
    ? raw.cycleSnapshots
        .filter(s => s && typeof s === "object" && s.prevState && typeof s.prevState === "object")
        .slice(0, MAX_CYCLE_SNAPSHOTS)
        .map(s => ({
          id: String(s.id || rid()),
          cycle: Math.max(1, Math.round(Number(s.cycle) || 1)),
          at: Number(s.at) || 0,
          prevState: deepClonePlain({ ...s.prevState, cycleSnapshots: [] }),
          appliedBuilds: Array.isArray(s.appliedBuilds) ? deepClonePlain(s.appliedBuilds) : []
        }))
    : [];

  const excludedShips = Array.isArray(raw.excludedShips)
    ? [...new Set(raw.excludedShips.map(x => String(x || "").trim()).filter(Boolean))]
    : [];

  const st = {
    ...base,
    ...raw,
    enabled: raw.enabled !== false,
    excludedShips,
    warrant: {
      ...base.warrant,
      ...(raw.warrant || {}),
      privileges: Array.isArray(raw.warrant?.privileges) ? [...new Set(raw.warrant.privileges)].filter(k => WARRANT_PRIVILEGES[k]) : [...base.warrant.privileges],
      obligations: Array.isArray(raw.warrant?.obligations) ? [...new Set(raw.warrant.obligations)].filter(k => WARRANT_OBLIGATIONS[k]) : [...base.warrant.obligations]
    },
    pf: { ...base.pf, ...(raw.pf || {}) },
    edicts: { ...defaultEdicts(), ...(raw.edicts || {}) },
    stockpile: { ...base.stockpile, ...(raw.stockpile || {}) },
    worlds,
    queues,
    crises,
    diplomacy,
    history,
    cycleSnapshots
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
    diplomacyPfMod: 0,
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

  for (const dip of (st.diplomacy || [])) {
    const bandFx = diplomacyBandFor(dip.standing)?.fx || {};
    const pfDelta = (Number(bandFx.pfMod) || 0) + (Number(dip.pfMod) || 0);
    mods.diplomacyPfMod += pfDelta;
    if (bandFx.orderDrift) mods.orderDrift += bandFx.orderDrift;
    if (dip.orderDrift) mods.orderDrift += dip.orderDrift;
    if (bandFx.raidRisk) mods.raidRisk += bandFx.raidRisk;
    if (dip.raidRisk) mods.raidRisk += dip.raidRisk;
    if (dip.scrutiny) mods.scrutiny += dip.scrutiny;
    if (bandFx.contractBonus) mods.contractBonus += bandFx.contractBonus;
  }

  mods.titheMul = Math.max(0.25, mods.titheMul);
  mods.fleetUpkeepMul = Math.max(0.4, mods.fleetUpkeepMul);
  mods.repairDiscount = Math.min(0.6, mods.repairDiscount);
  mods.contractBonus = Math.min(0.5, mods.contractBonus);
  return mods;
}
