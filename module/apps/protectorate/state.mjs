// module/apps/protectorate/state.mjs
// Базовые константы, нормализация состояния (с глубоким клонированием worlds и crises) и модификаторы Патента/Указов.

import { RESOURCE_TYPES } from "../../constants/star-system.mjs";
import { normalizeCampaignState } from "../campaign/state.mjs";
import {
  CYCLE_DAYS_DEFAULT, WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  DYNASTY_EDICTS, defaultEdicts, defaultProtectorateState, defaultDynastyState,
  DYNASTY_RENOWN, DYNASTY_CREEDS, DYNASTY_LEGACY_KINDS,
  LINEAGE_STATUSES, HEIRLOOM_CATEGORIES, HEIRLOOM_STATUSES,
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

// Embedded Item IDs are unique only within a star system. Keep old, unscoped
// records as a read-only baseline until the individual colony is next edited.
export function worldKey(sysId, bodyId) {
  return sysId ? `${sysId}:${bodyId}` : bodyId;
}
export function worldMeta(state, sysId, bodyId) {
  return state.worlds[worldKey(sysId, bodyId)] ?? state.worlds[bodyId] ?? {};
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
          postStockpile: s.postStockpile ? deepClonePlain(s.postStockpile) : null,
          appliedBuilds: Array.isArray(s.appliedBuilds) ? deepClonePlain(s.appliedBuilds) : []
        }))
    : [];

  const excludedShips = Array.isArray(raw.excludedShips)
    ? [...new Set(raw.excludedShips.map(x => String(x || "").trim()).filter(Boolean))]
    : [];

  const rawDyn = (raw.dynasty && typeof raw.dynasty === "object") ? raw.dynasty : {};
  const dynBase = defaultDynastyState();
  const legacies = Array.isArray(rawDyn.legacies)
    ? rawDyn.legacies.filter(x => x && typeof x === "object").slice(0, 60).map(x => ({
        id: String(x.id || rid()),
        kind: DYNASTY_LEGACY_KINDS[x.kind] ? x.kind : "origin",
        title: String(x.title || "Веха Наследия").trim().slice(0, 140) || "Веха Наследия",
        era: String(x.era || "").trim().slice(0, 80),
        desc: String(x.desc || "").slice(0, 2000),
        gmNote: String(x.gmNote || "").slice(0, 1200),
        active: x.active !== false,
        pfMod: clamp(Math.round(Number(x.pfMod) || 0), -10, 10),
        orderDrift: clamp(Math.round(Number(x.orderDrift) || 0), -10, 10),
        defBonus: clamp(Math.round(Number(x.defBonus) || 0), -30, 30),
        surveyBonus: clamp(Math.round(Number(x.surveyBonus) || 0), -20, 30),
        scrutiny: clamp(Math.round(Number(x.scrutiny) || 0), 0, 5),
        raidRisk: clamp(Math.round(Number(x.raidRisk) || 0), 0, 5)
      }))
    : [];
  const lineage = Array.isArray(rawDyn.lineage)
    ? rawDyn.lineage.filter(x => x && typeof x === "object").slice(0, 60).map(x => ({
        id: String(x.id || rid()),
        name: String(x.name || "Представитель Дома").trim().slice(0, 120) || "Представитель Дома",
        title: String(x.title || "").trim().slice(0, 100),
        epithet: String(x.epithet || "").trim().slice(0, 120),
        years: String(x.years || "").trim().slice(0, 80),
        status: LINEAGE_STATUSES[x.status] ? x.status : "deceased",
        img: String(x.img || "").trim().slice(0, 1024),
        note: String(x.note || "").slice(0, 1600),
        gmNote: String(x.gmNote || "").slice(0, 1200)
      }))
    : [];
  const heirlooms = Array.isArray(rawDyn.heirlooms)
    ? rawDyn.heirlooms.filter(x => x && typeof x === "object").slice(0, 60).map(x => ({
        id: String(x.id || rid()),
        name: String(x.name || "Реликвия Дома").trim().slice(0, 140) || "Реликвия Дома",
        category: HEIRLOOM_CATEGORIES[x.category] ? x.category : "relic",
        status: HEIRLOOM_STATUSES[x.status] ? x.status : "held",
        holder: String(x.holder || "").trim().slice(0, 120),
        img: String(x.img || "").trim().slice(0, 1024),
        pfMod: clamp(Math.round(Number(x.pfMod) || 0), -5, 10),
        desc: String(x.desc || "").slice(0, 2000),
        gmNote: String(x.gmNote || "").slice(0, 1200)
      }))
    : [];
  const dynasty = {
    ...dynBase,
    founded: String(rawDyn.founded || "").trim().slice(0, 120),
    homeworld: String(rawDyn.homeworld || "").trim().slice(0, 120),
    founder: String(rawDyn.founder || "").trim().slice(0, 120),
    currentHead: String(rawDyn.currentHead || "").trim().slice(0, 120),
    heir: String(rawDyn.heir || "").trim().slice(0, 120),
    flagship: String(rawDyn.flagship || "").trim().slice(0, 140),
    renown: DYNASTY_RENOWN[rawDyn.renown] ? rawDyn.renown : dynBase.renown,
    creed: DYNASTY_CREEDS[rawDyn.creed] ? rawDyn.creed : dynBase.creed,
    history: String(rawDyn.history || "").slice(0, 6000),
    gmSecrets: String(rawDyn.gmSecrets || "").slice(0, 4000),
    legacies,
    lineage,
    heirlooms
  };

  const st = {
    ...base,
    ...raw,
    enabled: raw.enabled !== false,
    trackTravelDays: raw.trackTravelDays !== false,
    excludedShips,
    warrant: {
      ...base.warrant,
      ...(raw.warrant || {}),
      privileges: Array.isArray(raw.warrant?.privileges) ? [...new Set(raw.warrant.privileges)].filter(k => WARRANT_PRIVILEGES[k]) : [...base.warrant.privileges],
      obligations: Array.isArray(raw.warrant?.obligations) ? [...new Set(raw.warrant.obligations)].filter(k => WARRANT_OBLIGATIONS[k]) : [...base.warrant.obligations]
    },
    dynasty,
    campaign: normalizeCampaignState(raw.campaign),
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
  st.travelHours = Math.max(0, Math.floor(Number(st.travelHours) || 0)) % 24;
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
    dynastyPfMod: 0,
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

  // Наследие Династии: путь/этос, активные вехи наследия и реликвии в сокровищнице/при Владыке
  const creedFx = DYNASTY_CREEDS[st.dynasty?.creed]?.fx || {};
  if (creedFx.pfMod) mods.dynastyPfMod += creedFx.pfMod;
  if (creedFx.orderDrift) mods.orderDrift += creedFx.orderDrift;
  if (creedFx.orderBaseMod) mods.orderBaseMod += creedFx.orderBaseMod;
  if (creedFx.defBonus) mods.defBonus += creedFx.defBonus;
  if (creedFx.surveyBonus) mods.surveyBonus += creedFx.surveyBonus;
  if (creedFx.scrutiny) mods.scrutiny += creedFx.scrutiny;
  if (creedFx.contractBonus) mods.contractBonus += creedFx.contractBonus;

  for (const leg of (st.dynasty?.legacies || [])) {
    if (leg.active === false) continue;
    if (leg.pfMod) mods.dynastyPfMod += leg.pfMod;
    if (leg.orderDrift) mods.orderDrift += leg.orderDrift;
    if (leg.defBonus) mods.defBonus += leg.defBonus;
    if (leg.surveyBonus) mods.surveyBonus += leg.surveyBonus;
    if (leg.scrutiny) mods.scrutiny += leg.scrutiny;
    if (leg.raidRisk) mods.raidRisk += leg.raidRisk;
  }
  for (const hr of (st.dynasty?.heirlooms || [])) {
    const hst = HEIRLOOM_STATUSES[hr.status] || HEIRLOOM_STATUSES.held;
    if (!hst.active) continue;
    if (hr.pfMod) mods.dynastyPfMod += hr.pfMod;
  }

  mods.titheMul = Math.max(0.25, mods.titheMul);
  mods.fleetUpkeepMul = Math.max(0.4, mods.fleetUpkeepMul);
  mods.repairDiscount = Math.min(0.6, mods.repairDiscount);
  mods.contractBonus = Math.min(0.5, mods.contractBonus);
  return mods;
}
