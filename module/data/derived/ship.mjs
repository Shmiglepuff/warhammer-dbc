// module/data/derived/ship.mjs
import { shipQualityMods, clampQuality } from "../../constants/ship-quality.mjs";
import { parseWeaponCapacity, SHIP_WEAPON_ARCS, WC_ORDER, isShipNodeDown } from "../../constants/ship.mjs";
import { SHIP_PROPERTIES } from "../../constants/ship-properties.mjs";
import { crossedThresholds, DAEMON_SHIP_DP, SHIP_DEFILEMENT_THRESHOLDS } from "../../constants/ship-corruption.mjs";

/**
 * Производные данные корабля: бюджеты Энергии/Пространства/Очков и эфф.
 * характеристики. Узлы — это вложенные Предметы типа "component"; корпус —
 * узел с kind="hull" (задаёт SPC/P.Gen/HI/характеристики/поворот/WC).
 */
export function prepareShipData(actor, system = actor.system) {
  const items = [...(actor?.items || [])];
  const comps = items.filter(i => i.type === "component");
  let powerUsed = 0, powerExtra = 0, spaceUsed = 0, spSpent = 0;
  let moraleMaxBonus = 0, crewMaxBonus = 0, shipAimer = 0;
  let lcBonus = 0, pcBonus = 0;
  let cmLossMod = 0, cpLossMod = 0, boardingDef = 0, repairHiBonus = 0;
  let dpReduce = 0, dpFloor = 0, dpExtra = 0, silentRun = 0, augurVs = 0;
  let suppliesBase = 0, suppliesOverride = 0, suppliesAdd = 0;
  const mods = { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0, hullIntegrity: 0 };
  let hullItem = null;

  const applyAuto = (props, isWeapon, isHull = false) => {
    for (const p of (Array.isArray(props) ? props : [])) {
      const a = SHIP_PROPERTIES[p.key]?.auto;
      if (!a) continue;
      const r = Number(p.rating) || 0;
      if (a.charKey && mods[a.charKey] !== undefined) mods[a.charKey] += (a.per || 0) * r;
      if (a.powerGenPer) powerExtra      += a.powerGenPer * r;
      if (a.hiPer)       mods.hullIntegrity += a.hiPer * r;
      if (a.moralePer)   moraleMaxBonus  += a.moralePer * r;
      if (a.crewPer)     crewMaxBonus    += a.crewPer * r;
      if (a.aimer && !isWeapon) shipAimer += r;
      if (a.cmLossPer)      cmLossMod     += a.cmLossPer * r;
      if (a.cpLossPer)      cpLossMod     += a.cpLossPer * r;
      if (a.boardingDefPer) boardingDef   += a.boardingDefPer * r;
      if (a.repairHiPer)    repairHiBonus += a.repairHiPer * r;
      if (a.dpReducePer)    dpReduce      += a.dpReducePer * r;
      if (a.dpFloor)        dpFloor        = Math.max(dpFloor, Number(p.rating2) || 0);
      if (a.dpExtraPer)     dpExtra       += a.dpExtraPer * r;
      if (a.silentRunPer)   silentRun     += a.silentRunPer * r;
      if (a.augurVsPer)     augurVs       += a.augurVsPer * (Number(p.rating2) || 0);
      if (a.suppliesMonths && r > 0) {
        // Travel Supplies (+X) на доп. узлах (и старые записи <6 мес.) добавляются к базе,
        // а корпус (напр. Армагеддон 3, Оберон 12) или хранилища (12) задают базовый/перекрывающий максимум.
        if (p.additive || (!isHull && r < 6)) suppliesAdd += r;
        else if (isHull) suppliesBase = Math.max(suppliesBase, r);
        else suppliesOverride = Math.max(suppliesOverride, r);
      }
    }
  };

  const hullItems = comps.filter(i => i.system?.kind === "hull");
  hullItem = hullItems.find(i => !isShipNodeDown(i.system))
    || hullItems[0]
    || null;

  for (const it of comps) {
    const s = it.system;
    const qm = shipQualityMods(s);
    s.qualityMods = qm;
    if (s.kind === "hull") {
      if (it !== hullItem) continue;
      spSpent += (Number(s.sp) || 0) + qm.sp;
      lcBonus += Number(s.lcBonus) || 0;
      pcBonus += Number(s.pcBonus) || 0;
      applyAuto(s.shipProps, false, true);
      continue;
    }
    spSpent += (Number(s.sp) || 0) + qm.sp;
    const dmg = isShipNodeDown(s);
    const p   = clampQuality(s.power, qm.power);
    if (!dmg) {
      lcBonus += Number(s.lcBonus) || 0;
      pcBonus += Number(s.pcBonus) || 0;
      if (p > 0) powerUsed += p; else powerExtra += -p;
    }
    if (!s.external) spaceUsed += clampQuality(s.space, qm.space);
    if (!dmg) {
      if (s.modChar && mods[s.modChar] !== undefined) mods[s.modChar] += Number(s.modValue) || 0;
      applyAuto(s.shipProps, s.kind === "weapon", false);
    }
  }

  const hb = hullItem?.system.hull  || {};
  const hc = hullItem?.system.chars || {};
  const powerGen = (Number(hb.powerGen) || 0) + powerExtra;
  const spaceMax = Number(hb.spaceMax) || 0;
  const spBudget = Number(system.spMax) || 0;
  const cv = (k) => (Number(hc[k]) || 0) + mods[k];

  const cargoItems = items.filter(i => i.type === "cargo");
  let lcUsed = 0, lcSupply = 0, cargoValue = 0, cargoUnits = 0;
  for (const c of cargoItems) {
    const vol = (Number(c.system.lc) || 0) * (Number(c.system.quantity) || 0);
    cargoUnits += Number(c.system.quantity) || 0;
    cargoValue += (Number(c.system.price) || 0) * (Number(c.system.quantity) || 0);
    if (c.system.shipSupply) lcSupply += vol; else lcUsed += vol;
  }
  const lcBase   = spaceMax;
  const lcMax    = lcBase + lcBonus;
  const pcBase   = Math.floor(spaceMax / 10);
  const pcMax    = pcBase + pcBonus;
  const pcAboard = Number(system.passengersAboard) || 0;
  const pcWeakSpirit = Math.min(pcAboard, pcBase);

  const supMax    = Math.max(suppliesBase || 6, suppliesOverride) + suppliesAdd;
  const supCustom = Boolean(suppliesBase || suppliesOverride || suppliesAdd);
  const rawSup    = system.supplies?.value;
  const blankSup  = rawSup === undefined || rawSup === null || (typeof rawSup === "string" && !rawSup.trim());
  const parsedSup = blankSup ? supMax : Number(rawSup);
  const supNow    = Math.max(0, Math.min(Number.isFinite(parsedSup) ? parsedSup : supMax, supMax));

  const wcMax  = parseWeaponCapacity(hb.weaponCapacity || "");
  const wcUsed = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  let wcUnassigned = 0;
  for (const it of comps) {
    if (it.system.kind !== "weapon") continue;
    if (it.system.weapon?.wType === "bay") continue;
    const a = it.system.weapon?.arc;
    if (wcUsed[a] !== undefined) wcUsed[a]++; else wcUnassigned++;
  }
  const wcPositions = WC_ORDER
    .map(k => ({ key: k, label: SHIP_WEAPON_ARCS[k], used: wcUsed[k], max: wcMax[k], over: wcUsed[k] > wcMax[k] }))
    .filter(p => p.max > 0 || p.used > 0);
  const wcOver = wcPositions.some(p => p.over) || (wcUnassigned > 0);

  const dp        = Number(system.defilement) || 0;
  const crossed   = crossedThresholds(dp);
  const isDaemon  = dp >= DAEMON_SHIP_DP;
  const weakSpiritDp = system.crewIsChaos ? 0 : crossed.length;
  const nextThr   = SHIP_DEFILEMENT_THRESHOLDS.find(t => dp < t.dp);

  const hiMax    = (Number(hb.hullIntegrity) || 0) + mods.hullIntegrity;
  const cpNow    = Number(system.crew?.population) || 0;
  const cmNow    = Number(system.crew?.morale) || 0;
  const crippled = hiMax > 0 && (((Number(system.hullIntegrity?.value) || 0) <= 0) || cpNow <= 20);
  // По таблицам CREW_MORALE_TABLE и CREW_POP_TABLE (constants/ship.mjs):
  // BS: CM ≤ 60 → −5, CM ≤ 40 → −10.
  // Command: CM ≤ 80 → −5, CM ≤ 50 → −15, CM ≤ 10 → −30; плюс CP ≤ 40 → −5.
  // MN: CP ≤ 50 → −10, CM ≤ 40 → −10; SPD/DT: CM ≤ 10 → −10.
  const bsPenalty  = cmNow <= 40 ? -10 : (cmNow <= 60 ? -5 : 0);
  const cmdPenalty = (cmNow <= 10 ? -30 : (cmNow <= 50 ? -15 : (cmNow <= 80 ? -5 : 0))) + (cpNow <= 40 ? -5 : 0);
  const cpManPen   = (hiMax > 0 && cpNow <= 50) ? -10 : 0;
  const cmManPen   = (hiMax > 0 && cmNow <= 40) ? -10 : 0;
  const cmSpdPen   = (hiMax > 0 && cmNow <= 10) ? -10 : 0;
  const cmDtPen    = (hiMax > 0 && cmNow <= 10) ? -10 : 0;
  const effSpeed   = Math.max(0, (crippled ? Math.floor(Math.max(0, cv("speed")) / 2) : cv("speed")) + cmSpdPen);
  const effMan     = cv("manoeuvrability") + (crippled ? -10 : 0) + cpManPen + cmManPen;
  const effDet     = cv("detection") + (crippled ? -10 : 0) + cmDtPen;

  system.derived = {
    hasHull:  !!hullItem,
    hullName: hullItem?.name || "",
    power: { generated: powerGen, used: powerUsed, free: powerGen - powerUsed },
    space: { max: spaceMax, used: spaceUsed, free: spaceMax - spaceUsed },
    sp:    { budget: spBudget, spent: spSpent, free: spBudget - spSpent },
    chars: {
      speed: effSpeed, manoeuvrability: effMan, detection: effDet,
      voidShields: system.voidShieldsDown ? 0 : cv("voidShields"),
      armour: cv("armour"), turretRating: cv("turretRating")
    },
    dt: effDet,
    penalties: { bs: bsPenalty, command: cmdPenalty, crippled, strengthHalved: crippled },
    voidShieldsBase: cv("voidShields"),
    voidShieldsDown: !!system.voidShieldsDown,
    hullIntegrityMax: hiMax,
    crippled,
    overBudget: (powerGen - powerUsed < 0) || (spaceMax - spaceUsed < 0) || (spBudget - spSpent < 0),
    turnArc:        hb.turnArc || "—",
    weaponCapacity: hb.weaponCapacity || "—",
    wc: { positions: wcPositions, over: wcOver, unassigned: wcUnassigned },
    componentCount: comps.length,
    moraleMaxBonus, crewMaxBonus, cpMax: 100 + crewMaxBonus, aimer: shipAimer,
    lc: {
      base: lcBase, bonus: lcBonus, max: lcMax, used: lcUsed, free: lcMax - lcUsed,
      supply: lcSupply, over: lcUsed > lcMax,
      pct: lcMax > 0 ? Math.min(100, Math.round((lcUsed / lcMax) * 100)) : (lcUsed > 0 ? 100 : 0),
      value: cargoValue, units: cargoUnits, entries: cargoItems.length
    },
    pc: {
      base: pcBase, bonus: pcBonus, max: pcMax, aboard: pcAboard, free: pcMax - pcAboard,
      over: pcAboard > pcMax, weakSpirit: pcWeakSpirit,
      pct: pcMax > 0 ? Math.min(100, Math.round((pcAboard / pcMax) * 100)) : (pcAboard > 0 ? 100 : 0)
    },
    supplies: {
      value: supNow, max: supMax, custom: supCustom,
      pct: supMax > 0 ? Math.min(100, Math.round((supNow / supMax) * 100)) : 0,
      low: supNow <= 1, empty: supNow <= 0
    },
    crewMods: {
      cmLoss: cmLossMod + (weakSpiritDp * 5) + pcWeakSpirit,
      cpLoss: cpLossMod, boardingDef, repairHiBonus, silentRun, augurVs
    },
    dpMods: { reduce: dpReduce, floor: dpFloor, extra: dpExtra },
    defilement: {
      value: dp, crossed: crossed.length, levels: crossed.map(t => t.name),
      weakSpirit: weakSpiritDp, isDaemon, nextDp: nextThr?.dp || null
    }
  };
}
