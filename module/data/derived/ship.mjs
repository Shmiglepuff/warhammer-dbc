import {modifier as aet} from "../../constants/necrons/runtime.mjs";
// module/data/derived/ship.mjs
import { PROFILE_CREW, componentPower, distributePower, runningOnFumes, shipArmourByArc, shipHeadway, starvedNode } from "./void-profile.mjs";
import { shipQualityMods, clampQuality } from "../../constants/ship-quality.mjs";
import { parseWeaponCapacity, SHIP_WEAPON_ARCS, WC_ORDER, isShipNodeDown } from "../../constants/ship.mjs";
import { SHIP_PROPERTIES } from "../../constants/ship-properties.mjs";
import { resolveHullShipType } from "../../constants/ship-hull-types.mjs";
import { crossedThresholds, DAEMON_SHIP_DP, SHIP_DEFILEMENT_THRESHOLDS } from "../../constants/ship-corruption.mjs";
import { resolveShipCrewTalents } from "../../constants/void-crew-talents.mjs";
import { resolveActor } from "../../helpers/actor-resolve.mjs";

function _readShipFlag(actor, key) {
  try {
    if (typeof actor?.getFlag === "function") return actor.getFlag("warhammer-dbc", key);
  } catch { /* ignore */ }
  return actor?.flags?.["warhammer-dbc"]?.[key];
}

function _resolveOfficerEntries(actor, system) {
  const roster = Array.isArray(system?.officers) ? system.officers : [];
  const out = [];
  for (const o of roster) {
    if (!o) continue;
    const off = o.actor || ((o.uuid || o.actorId) ? resolveActor({ uuid: o.uuid, id: o.actorId }) : null);
    if (!off) continue;
    const role = String(o.title || o.post || o.role || "Офицер");
    out.push({ role, post: role, actor: off });
  }
  return out;
}

function _readBridgeRuntimeState(actor) {
  const raw = _readShipFlag(actor, "bridgeEffects");
  const list = (raw && typeof raw === "object" && !Array.isArray(raw)) ? Object.values(raw).filter(e => e && typeof e === "object") : [];
  const out = {
    list,
    ownBsMod: 0, enemyHitMod: 0, mnBonus: 0, dtBonus: 0,
    aimerBonus: 0, lockOnWeaponId: "", putBacksBonus: 0, putBacksScope: "",
    vulnerabilityActive: false, repelBoardersBonus: 0,
    cmLossReduce: 0, cpLossReduce: 0, ignoreWarpRoll: "", noFireThisTurn: false
  };
  for (const eff of list) {
    const d = eff.data || {};
    if (d.ownBsMod) out.ownBsMod += Number(d.ownBsMod) || 0;
    if (d.enemyHitMod) out.enemyHitMod += Number(d.enemyHitMod) || 0;
    if (eff.key === "aidSpirit" && d.bonus) {
      if (d.stat === "dt") out.dtBonus += Number(d.bonus) || 0;
      else out.mnBonus += Number(d.bonus) || 0;
    }
    if (eff.key === "lockOn" && d.aimerBonus) {
      out.aimerBonus += Number(d.aimerBonus) || 0;
      if (d.weaponId) out.lockOnWeaponId = String(d.weaponId);
    }
    if (eff.key === "putBacks" && d.bonus) {
      out.putBacksBonus += Number(d.bonus) || 0;
      out.putBacksScope = String(d.scope || "weapon");
    }
    if (eff.key === "vulnerability") out.vulnerabilityActive = true;
    if (eff.key === "repelBoarders" && d.boardingBonus) out.repelBoardersBonus += Number(d.boardingBonus) || 0;
    if (eff.key === "holdFast" && d.cmLossReduce) out.cmLossReduce += Number(d.cmLossReduce) || 0;
    if (eff.key === "triage" && d.cpLossReduce) out.cpLossReduce += Number(d.cpLossReduce) || 0;
    if (eff.key === "warpGuidance" && d.ignoreWarpRoll) out.ignoreWarpRoll = String(d.ignoreWarpRoll);
    if (d.noFireThisTurn) out.noFireThisTurn = true;
  }
  return out;
}

function _readVoidPsychicRuntimeState(actor) {
  const raw = _readShipFlag(actor, "voidPsychic");
  const src = (raw && typeof raw === "object") ? raw : {};
  const active = (src.active && typeof src.active === "object") ? src.active : {};
  const list = Object.values(active).filter(e => e && typeof e === "object");
  const tempVS = Math.max(0, Number(src.tempVS) || 0);
  const incomingHitPenalty = Number(active.premonition?.data?.incomingHitPenalty) || 0;
  const nextShotBsBonus = Number(active.takingTheShot?.data?.nextShotBsBonus) || 0;
  const maneuverBonusDos = Number(active.diviningTheWay?.data?.maneuverBonusDos) || 0;
  const longActionBonus = Number(active.theTiesThatBind?.data?.longActionBonus) || 0;
  const maskPenalty = Number(active.maskOfTheVoid?.data?.enemyBsPenalty) || 0;
  const tenebroMaze = Boolean(active.darkLabyrinth || active.dimensionalLabyrinth);
  return {
    list, active, tempVS, incomingHitPenalty, nextShotBsBonus,
    maneuverBonusDos, longActionBonus, maskPenalty, tenebroMaze,
    boardingDefBonus: tenebroMaze ? 20 : 0
  };
}

const LOC_REQ_ARC_MAP = Object.freeze({
  "н": "prow",
  "нп": "dorsal",
  "лб": "port",
  "пб": "star",
  "к": "keel",
  "prow": "prow",
  "dorsal": "dorsal",
  "port": "port",
  "star": "star",
  "keel": "keel"
});

function _classifyPropScope(aspects, propRe) {
  const m = String(aspects || "").match(propRe);
  const scope = String(m?.[1] || "").toLowerCase();
  if (/лэнс|lance/.test(scope)) return "lance";
  if (/плазм|plasma/.test(scope)) return "plasma";
  if (/макро|macro/.test(scope)) return "macrobattery";
  if (/авгур|augur/.test(scope)) return "augur";
  return "all";
}

function _parseLocationRequirements(aspects) {
  const m = String(aspects || "").match(/Location\s+Requirements\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
  if (!m) return [];
  const out = [];
  for (const raw of m[1].split(/[,;/\s]+/)) {
    const k = LOC_REQ_ARC_MAP[raw.trim().toLowerCase()];
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

function _parseDeadlyRammingFormula(aspects, rating) {
  const m = String(aspects || "").match(/Deadly\s+Ramming\s*(?:\(\d+\))?\s*[:;(]\s*([0-9]+d[0-9]+(?:\s*[+\-]\s*\d+)?|\+?\d+)/i);
  if (m) return m[1].replace(/\s+/g, "").replace(/^\+/, "");
  const r = Number(rating) || 0;
  return r > 0 ? String(r) : "1d5";
}

function _readSlowReloadMap(actor) {
  let raw;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "slowReload")
      : actor?.flags?.["warhammer-dbc"]?.slowReload;
  } catch {
    raw = actor?.flags?.["warhammer-dbc"]?.slowReload;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, turns] of Object.entries(raw)) {
    const n = Math.floor(Number(turns) || 0);
    if (id && n > 0) out[id] = n;
  }
  return out;
}

/**
 * Производные данные корабля: бюджеты Энергии/Пространства/Очков и эфф.
 * характеристики. Узлы — это вложенные Предметы типа "component"; корпус —
 * узел с kind="hull" (задаёт SPC/P.Gen/HI/характеристики/поворот/WC).
 */
export function prepareShipData(actor, system = actor.system) {
  const items = [...(actor?.items || [])];
  const comps = items.filter(i => i.type === "component" && !i.system?.stored);
  let powerUsed = 0, powerExtra = 0, spaceUsed = 0, spSpent = 0;
  let moraleMaxBonus = 0, crewMaxBonus = 0, shipAimer = 0;
  let lcBonus = 0, pcBonus = 0;
  let cmLossMod = 0, cpLossMod = 0, boardingDef = 0, repairHiBonus = 0;
  let dpReduce = 0, dpFloor = 0, dpExtra = 0, silentRun = 0, augurVs = 0;
  let suppliesBase = 0, suppliesOverride = 0, suppliesAdd = 0;
  let isDreadnought = false, orbitalStrikeBonus = 0;
  const devastating = { lance: 0, plasma: 0, macrobattery: 0, all: 0 };
  const effectiveDistance = { lance: 0, plasma: 0, macrobattery: 0, augur: 0, all: 0 };
  const deadlyRammingFormulas = [];
  let flickeringShield = false, turboBatteries = false, crBonus = 0, repairTechBonus = 0;
  let driveRobustRating = 0, hasSkartixCoil = false;
  const mods = { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0, hullIntegrity: 0 };
  let hullItem = null;
  const stores = system.voidStores || {};
  const onFumes = runningOnFumes(stores, comps);
  const extraArmour = {}, unpoweredIds = [];
  let thrust = 0, hullThrust = 0, harvest = 0, fuelReserve = 0, deepGunRoom = 0;
  let efficientDrive = false, fuelHungry = false, activeShield = false, bonusShields = 0, augurRange = 0;
  let torpedoAimer = 0, singleTargetAimer = 0;
  let builtInPower = 0, crewRatingOverride = 0, macroAimer = 0, fatigueDays = 30;

  const applyAuto = (props, isWeapon, isHull = false, comp = null) => {
    const aspects = String(comp?.system?.aspects || "");
    const kind = String(comp?.system?.kind || "");
    for (const p of (Array.isArray(props) ? props : [])) {
      const a = SHIP_PROPERTIES[p.key]?.auto;
      const r = Number(p.rating) || 0;
      const scope = p.scope || "";
      if (p.key === "thrust") {
        if (isHull) hullThrust += r;
        else thrust += r;
      }
      if (p.key === "inbuild" && isHull) builtInPower += Number(p.power) || 0;
      if (p.key === "advancedShields") bonusShields += r;
      if (p.key === "harvest") harvest += /крупных/i.test(scope) && /Лёгкие крейсеры/.test(comp?.system?.hulls) ? 3 : r;
      if (p.key === "fuelReserve") fuelReserve += r;
      if (p.key === "deepGunRoom") deepGunRoom += r;
      if (p.key === "fuelHungry") fuelHungry = true;
      if (p.key === "efficientDrive") efficientDrive = true;
      if (p.key === "proficiency") crBonus += r;
      if (p.key === "armored" && scope) {
        const arcs = /нос/i.test(scope) ? ["prow"] : /борт/i.test(scope) ? ["port", "star"] :
          /корм/i.test(scope) ? ["stern"] : /хребет/i.test(scope) ? ["dorsal"] : /кил/i.test(scope) ? ["keel"] : [];
        if (arcs.length) {
          for (const arc of arcs) extraArmour[arc] = (extraArmour[arc] || 0) + r;
          continue;
        }
      }
      if (scope && ["enduringSpirit", "temperedFlesh", "flakScreen"].includes(p.key)) continue;
      if (a) {
        if (a.charKey && mods[a.charKey] !== undefined) mods[a.charKey] += (a.per || 0) * r;
        if (a.powerGenPer) powerExtra      += a.powerGenPer * r;
        if (a.hiPer)       mods.hullIntegrity += a.hiPer * r;
        if (a.moralePer)   moraleMaxBonus  += a.moralePer * r;
        if (a.crewPer)     crewMaxBonus    += a.crewPer * r;
        if (a.aimer && !isWeapon) {
          if (/торпед/i.test(scope)) torpedoAimer += r;
          else if (/одной цели/i.test(scope)) singleTargetAimer += r;
          else shipAimer += r;
        }
        if (a.cmLossPer)      cmLossMod     += a.cmLossPer * r;
        if (a.cpLossPer)      cpLossMod     += a.cpLossPer * r;
        if (a.boardingDefPer) boardingDef   += a.boardingDefPer * r;
        if (a.boardingDefFlat) boardingDef  += a.boardingDefFlat;
        if (a.dreadnought)    isDreadnought  = true;
        if (a.orbitalStrikePer) orbitalStrikeBonus += a.orbitalStrikePer * r;
        if (a.repairHiPer)    repairHiBonus += a.repairHiPer * r;
        if (a.dpReducePer)    dpReduce      += a.dpReducePer * r;
        if (a.dpFloor)        dpFloor        = Math.max(dpFloor, Number(p.rating2) || 0);
        if (a.dpExtraPer)     dpExtra       += a.dpExtraPer * r;
        if (a.silentRunPer)   silentRun     += a.silentRunPer * r;
        if (a.augurVsPer)     augurVs       += a.augurVsPer * (Number(p.rating2) || 0);
        if (a.suppliesMonths && r !== 0) {
          // Travel Supplies (+X) на доп. узлах (и старые записи <6 мес.) добавляются к базе,
          // а корпус (напр. Армагеддон 3, Оберон 12) или хранилища (12) задают базовый/перекрывающий максимум.
          if (p.additive || r < 0 || (!isHull && r < 6)) suppliesAdd += r;
          else if (isHull) suppliesBase = Math.max(suppliesBase, r);
          else suppliesOverride = Math.max(suppliesOverride, r);
        }
      }
      if (p.key === "devastating" && !isWeapon) {
        const sc = _classifyPropScope(aspects, /Devastating\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
        devastating[sc] = (devastating[sc] || 0) + (r || 1);
      }
      if (["effectiveDistance", "longRange"].includes(p.key) && !isWeapon && r) {
        const sc = _classifyPropScope(aspects, /(?:Long\s+Range|Effective\s+Distance)\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
        if (/бортовые/i.test(scope)) effectiveDistance.broadside = (effectiveDistance.broadside || 0) + r;
        else if (/лэнс/i.test(scope) && /макробатар/i.test(scope)) {
          effectiveDistance.lance += r;
          effectiveDistance.macrobattery += r;
        } else effectiveDistance[sc] = (effectiveDistance[sc] || 0) + r;
      }
      if (p.key === "deadlyRamming") {
        deadlyRammingFormulas.push(_parseDeadlyRammingFormula(aspects, r));
      }
      if (p.key === "flickeringShield" && kind === "voidShield") {
        flickeringShield = true;
      }
      if (p.key === "robustDesign" && kind !== "drive" && r > 0 && /плазменн|plasma\s*drive/i.test(aspects)) {
        driveRobustRating = driveRobustRating > 0 ? Math.min(driveRobustRating, r) : r;
      }
    }
  };

  const drives = comps.filter(c => c.system?.kind === "drive");
  const driveAlive = !drives.length || drives.some(c => !isShipNodeDown(c.system));
  const hullItems = comps.filter(i => i.system?.kind === "hull");
  hullItem = hullItems.find(i => !isShipNodeDown(i.system))
    || hullItems[0]
    || null;

  for (const it of comps) {
    const s = it.system;
    s.voidPowerLost = starvedNode(s, onFumes);
    if (s.voidPowerLost) unpoweredIds.push(it.id);
    const qm = shipQualityMods(s);
    s.qualityMods = qm;
    if (s.kind === "hull") {
      if (it !== hullItem) continue;
      spSpent += (Number(s.sp) || 0) + qm.sp;
      lcBonus += Number(s.lcBonus) || 0;
      pcBonus += Number(s.pcBonus) || 0;
      applyAuto(s.shipProps, false, true, it);
      continue;
    }
    spSpent += (Number(s.sp) || 0) + qm.sp;
    const dmg = isShipNodeDown(s);
    const p = s.voidBuiltIn ? (Number(s.power) || 0) : componentPower(s, clampQuality(s.power, qm.power), hullItem?.system.shipProps);
    const minimal = onFumes && ["drive", "bridge", "lifeSustainer", "augur"].includes(s.kind);
    if (!dmg) {
      lcBonus += Math.round((Number(s.lcBonus) || 0) * (qm.lcMult || 1));
      pcBonus += Math.max(0, Math.round((Number(s.pcBonus) || 0) * (qm.pcMult || 1)) + (qm.pc || 0));
      if (s.kind === "voidShield") activeShield = true;
      if (s.kind === "augur") augurRange = Math.max(augurRange, clampQuality(s.augurRange, qm.rng));
      if (p > 0) powerUsed += p; else powerExtra += -p;
    }
    if (!s.external) spaceUsed += clampQuality(s.space, qm.space);
    if (!dmg) {
      if (s.modChar && mods[s.modChar] !== undefined) {
        const delta = (Number(s.modValue) || 0) + (s.kind === "augur" ? qm.dt : 0);
        mods[s.modChar] += minimal ? Math.min(0, delta) : delta;
      }
      if (s.voidId?.startsWith("supplemental-scartix-engine-coil") && !driveAlive) continue;
      const props = qm.props || s.shipProps;
      const active = minimal ? (props || []).filter(p => Number(p.rating) < 0 || ["fragileEngine", "fuelHungry", "explosive"].includes(p.key)) : props;
      applyAuto(active, s.kind === "weapon", false, it);
      if (minimal) continue;
      if (qm.fatigueDays) fatigueDays = qm.fatigueDays;
      if (qm.crewRating) crewRatingOverride = qm.crewRating;
      if (qm.macroRange) effectiveDistance.macrobattery += qm.macroRange;
      if (qm.macroAimer) macroAimer += qm.macroAimer;
      const cname = String(it.name || "");
      const caspects = String(s.aspects || "");
      if (!s.voidId && (/катушка\s+скартикс/i.test(cname) || /\+25%\s*SPD/i.test(caspects))) hasSkartixCoil = true;
      if (/турбобатаре/i.test(cname)) turboBatteries = true;
      if (!s.voidId && /цепное\s+звено\s+когитаторов/i.test(cname)) crBonus += 5;
      if (s.kind === "bridge" && /боевой\s+мостик/i.test(cname)) repairTechBonus += 10;
    }
  }

  const hb = hullItem?.system.hull  || {};
  // В профилях из XVI главы часть расхода приходится на уникальные узлы.
  powerUsed += Math.max(0, Number(hb.profilePowerUsed) || 0);
  spaceUsed += Math.max(0, Number(hb.profileSpaceUsed) || 0);
  const hc = hullItem?.system.chars || {};

  const baseHullSpeed = Number(hc.speed) || 0;
  if (hasSkartixCoil && driveAlive && baseHullSpeed > 0) {
    mods.speed += Math.ceil(baseHullSpeed * 0.25);
  }
  if (activeShield) mods.voidShields += bonusShields;
  const powerGen = onFumes ? 0 : (Number(hb.powerGen) || 0) + powerExtra;
  // Без документов In-build (прежняя версия листа) резервируем энергию корпуса.
  // Новые корабли получают полноценные узлы с индивидуальным состоянием.
  const installed = hullItem?.system.voidId && comps.some(i => i.system.voidBuiltIn === hullItem.system.voidId);
  powerUsed = onFumes ? 0 : powerUsed + (installed ? 0 : builtInPower);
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
  const pcWeakSpirit = Math.min(Math.max(0, pcAboard - pcBonus), pcBase);

  const supMax    = Math.max(1, Math.max(suppliesBase || 6, suppliesOverride) + suppliesAdd);
  const supCustom = Boolean(suppliesBase || suppliesOverride || suppliesAdd);
  const rawSup    = system.supplies?.value;
  const blankSup  = rawSup === undefined || rawSup === null || (typeof rawSup === "string" && !rawSup.trim());
  const parsedSup = blankSup ? supMax : Number(rawSup);
  const supNow    = Math.max(0, Math.min(Number.isFinite(parsedSup) ? parsedSup : supMax, supMax));

  const wcMax  = parseWeaponCapacity(hb.weaponCapacity || "");
  const wcUsed = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  const wcLocationWarnings = [];
  let wcUnassigned = 0;
  for (const it of comps) {
    if (it.system.kind !== "weapon") continue;
    const a = it.system.weapon?.arc;
    const allowedArcs = _parseLocationRequirements(it.system.aspects);
    if (a && allowedArcs.length && !allowedArcs.includes(a)) {
      wcLocationWarnings.push({
        id: it.id,
        name: it.name || "",
        arc: a,
        arcLabel: SHIP_WEAPON_ARCS[a] || a,
        allowed: allowedArcs,
        allowedLabels: allowedArcs.map(k => SHIP_WEAPON_ARCS[k] || k)
      });
    }
    if (it.system.weapon?.wType === "bay") continue;
    if (wcUsed[a] !== undefined) wcUsed[a]++; else wcUnassigned++;
  }
  const wcPositions = WC_ORDER
    .map(k => ({ key: k, label: SHIP_WEAPON_ARCS[k], used: wcUsed[k], max: wcMax[k], over: wcUsed[k] > wcMax[k] }))
    .filter(p => p.max > 0 || p.used > 0);
  const wcOver = wcPositions.some(p => p.over) || (wcUnassigned > 0);
  const slowReloadMap = _readSlowReloadMap(actor);
  const slowReloadIds = Object.keys(slowReloadMap);

  const dp        = Number(system.defilement) || 0;
  const crossed   = crossedThresholds(dp);
  const isDaemon  = dp >= DAEMON_SHIP_DP;
  const weakSpiritDp = system.crewIsChaos ? 0 : crossed.length;
  moraleMaxBonus -= weakSpiritDp * 5;
  const nextThr   = SHIP_DEFILEMENT_THRESHOLDS.find(t => dp < t.dp);

  const crewTalents = resolveShipCrewTalents(_resolveOfficerEntries(actor, system));
  const bridgeEffects = _readBridgeRuntimeState(actor);
  const voidPsychic = _readVoidPsychicRuntimeState(actor);
  const warpCombatActive = Boolean(_readShipFlag(actor, "warpCombat"));

  // Пассивные бонусы корабельных талантов офицеров экипажа и активных приказов/психотехник.
  mods.manoeuvrability += crewTalents.mnBonus;
  mods.detection += crewTalents.dtBonus;
  mods.speed += crewTalents.spdBonus;
  mods.armour += crewTalents.armourBonus;
  mods.voidShields += crewTalents.vsBonus;
  crBonus += crewTalents.crBonus;
  repairTechBonus += crewTalents.repairBonus;
  const hullBoardingDef = boardingDef;
  boardingDef += crewTalents.boardingBonus + bridgeEffects.repelBoardersBonus + voidPsychic.boardingDefBonus;
  cmLossMod -= crewTalents.moraleLossReduce;
  cpLossMod -= crewTalents.cpLossReduce;

  const hiMax    = (Number(hb.hullIntegrity) || 0) + mods.hullIntegrity;
  const cpNow    = Number(system.crew?.population) || 0;
  const cmNow    = Number(system.crew?.morale) || 0;
  const crippled = hiMax > 0 && (((Number(system.hullIntegrity?.value) || 0) <= 0) || cpNow <= 20);
  // По таблицам CREW_MORALE_TABLE и CREW_POP_TABLE (constants/ship.mjs):
  // С. 125. Пороги потерь CP и CM действуют совместно.
  // Command: CM ≤ 80 → −5, CM ≤ 50 → −15, CM ≤ 10 → −30 (снимается талантом Disciplinary Officer); плюс CP ≤ 40 → −5.
  const bsPenalty       = cmNow <= 40 ? -10 : (cmNow <= 60 ? -5 : 0);
  const cmCmdPenalty    = crewTalents.flags?.ignoreCmCommandPenalty ? 0 : (cmNow <= 10 ? -30 : (cmNow <= 50 ? -15 : (cmNow <= 80 ? -5 : 0)));
  const cmdPenalty      = cmCmdPenalty + (cpNow <= 40 ? -5 : 0);
  const cpManPen        = (hiMax > 0 && cpNow <= 50) ? -10 : 0;
  const cmManPen = hiMax > 0 ? (cmNow <= 10 ? -20 : cmNow <= 40 ? -10 : 0) : 0;
  const moraleCollapse = hiMax > 0 && cmNow <= 10;
  const mode = distributePower(stores, powerGen, powerUsed, cv("voidShields"), onFumes);
  const normalSpeed = Math.max(0, aet(actor,"speed")+cv("speed") + mode.speed);
  const effSpeed = onFumes ? 1 : Math.floor(normalSpeed / (crippled ? 2 : 1) / (moraleCollapse ? 2 : 1));
  const effMan = aet(actor,"manoeuvre")+cv("manoeuvrability") + (crippled ? -10 : 0) + cpManPen + cmManPen + mode.mn + bridgeEffects.mnBonus;
  const effDet = aet(actor,"detect")+cv("detection") + (crippled ? -10 : 0) + (moraleCollapse ? -10 : 0) + bridgeEffects.dtBonus + (warpCombatActive ? -10 : 0);
  const { headway, headwayLoaded } = shipHeadway({ hull: hb, baseSpeed: baseHullSpeed,
    speed: effSpeed, thrust, hullThrust, cargo: lcUsed, capacity: lcMax, onFumes });
  const shieldCapacity = stores.halfShields ? Math.ceil(mode.vs / 2) : mode.vs;
  const shieldBaseLive = system.voidShieldsDown ? 0 : Math.max(0, shieldCapacity - Math.max(0, Number(stores.shieldSpent) || 0));
  const shieldLive = shieldBaseLive + voidPsychic.tempVS;
  const effectiveShipType = resolveHullShipType(hullItem, system.shipType);

  if (augurRange > 0) effectiveDistance.augur += augurRange - 20;
  system.derived = {
    hasHull:  !!hullItem,
    headway, headwayLoaded, people: Number(hb.people) || Number(stores.people)
      || PROFILE_CREW.get(actor.flags?.["warhammer-dbc"]?.voidId)?.[1] || 0, onFumes, unpoweredIds,
    fatigueDays, crewRatingOverride, harvest, fuelReserve, fuelHungry, efficientDrive, deepGunRoom, builtInPower,
    augurRange: augurRange ? Math.max(0, 20 + effectiveDistance.augur) : 0,
    armourByArc: shipArmourByArc(system, effectiveShipType, cv("armour"), extraArmour),
    hullName: hullItem?.name || "",
    shipType: effectiveShipType,
    power: { generated: powerGen, used: powerUsed, free: powerGen - powerUsed },
    space: { max: spaceMax, used: spaceUsed, free: spaceMax - spaceUsed },
    sp:    { budget: spBudget, spent: spSpent, free: spBudget - spSpent },
    chars: {
      speed: effSpeed, headway, manoeuvrability: effMan, detection: effDet,
      voidShields: shieldLive,
      armour: cv("armour"), turretRating: cv("turretRating")
    },
    dt: effDet,
    penalties: { bs: bsPenalty + aet(actor,"guns"), command: cmdPenalty, speedTest: 0, crippled, everyOtherTurn: cpNow <= 20 && hiMax > 0 && Number(system.hullIntegrity?.value) <= 0, strengthHalved: crippled },
    voidShieldsBase: mode.vs,
    voidShieldsDown: !!system.voidShieldsDown,
    hullIntegrityMax: hiMax,
    crippled,
    overBudget: (powerGen - powerUsed < 0) || (spaceMax - spaceUsed < 0) || (spBudget - spSpent < 0),
    turnArc:        hb.turnArc || "—",
    weaponCapacity: hb.weaponCapacity || "—",
    wc: { positions: wcPositions, over: wcOver, unassigned: wcUnassigned, locationWarnings: wcLocationWarnings },
    combat: {
      isDreadnought,
      orbitalStrikeBonus,
      devastating,
      effectiveDistance,
      deadlyRammingFormulas,
      flickeringShield,
      turboBatteries, macroAimer, torpedoAimer, singleTargetAimer,
      crBonus,
      repairTechBonus,
      driveRobustRating,
      slowReloadMap,
      slowReloadIds
    },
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
      cmLoss: cmLossMod + pcWeakSpirit,
      cpLoss: cpLossMod, hullBoardingDef, boardingDef, repairHiBonus, silentRun, augurVs
    },
    dpMods: { reduce: dpReduce, floor: dpFloor, extra: dpExtra },
    crewTalents,
    bridgeEffects,
    voidPsychic,
    warpCombat: {
      active: warpCombatActive,
      dtPenalty: warpCombatActive ? -10 : 0,
      noOrdnance: warpCombatActive,
      noBoarding: warpCombatActive
    },
    defilement: {
      value: dp, crossed: crossed.length, levels: crossed.map(t => t.name),
      weakSpirit: weakSpiritDp, isDaemon, nextDp: nextThr?.dp || null
    }
  };
}
