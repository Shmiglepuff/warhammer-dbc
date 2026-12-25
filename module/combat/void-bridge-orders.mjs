// module/combat/void-bridge-orders.mjs
// ════════════════════════════════════════════════════════════════════════
//  Хранилище и жизненный цикл всех 50 приказов мостика корабля
//  (11 манёвров + 39 длительных действий, Книга Пустоты v.2).
//  Хранит активные состояния в `flags.warhammer-dbc.bridgeEffects`,
//  обеспечивает автоматическое тиканье таймеров Срочного ремонта,
//  тушение пожаров, бонусы морали/прицеливания/уклонения и истечение по ходу.
//  Строго L3 (combat): импортирует только constants/ и helpers/.
// ════════════════════════════════════════════════════════════════════════

import { SHIP_MANEUVERS, SHIP_LONG_ACTIONS } from "../constants/ship-combat.mjs";
import { shipMoraleMaximum, isShipNodeDown } from "../constants/ship.mjs";
import {
  appendShipDamageLog,
  isStatusDamagedFlag,
  normalizeCompartmentStatus
} from "../helpers/ship-damage.mjs";

const FLAG_NS = "warhammer-dbc";
const FLAG_KEY = "bridgeEffects";

const ALL_ORDERS = [...SHIP_MANEUVERS, ...SHIP_LONG_ACTIONS];
const ORDER_BY_KEY = new Map(ALL_ORDERS.map(o => [o.key, o]));

/** Полный список всех ключей приказов мостика, поддерживаемых runtime-персистенцией. */
export const BRIDGE_ORDER_PERSIST_KEYS = Object.freeze(ALL_ORDERS.map(o => o.key));

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _readMap(actor) {
  let raw = null;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag(FLAG_NS, FLAG_KEY)
      : actor?.flags?.[FLAG_NS]?.[FLAG_KEY];
  } catch {
    raw = actor?.flags?.[FLAG_NS]?.[FLAG_KEY];
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v === "object") out[k] = { ...v, data: { ...(v.data || {}) } };
  }
  return out;
}

async function _writeMap(actor, map) {
  if (!actor) return;
  if (typeof actor.setFlag === "function") {
    await actor.setFlag(FLAG_NS, FLAG_KEY, map);
  } else if (typeof actor.update === "function") {
    await actor.update({ [`flags.${FLAG_NS}.${FLAG_KEY}`]: map });
  } else {
    actor.flags ??= {};
    actor.flags[FLAG_NS] ??= {};
    actor.flags[FLAG_NS][FLAG_KEY] = map;
  }
}

async function _rollSum(count, sides, { forcedRoll = null, rng = Math.random } = {}) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const s = Math.max(2, Math.floor(Number(sides) || 5));
  if (forcedRoll != null && Number.isFinite(Number(forcedRoll))) {
    return Math.max(1, Math.floor(Number(forcedRoll)));
  }
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await (new globalThis.Roll(`${n}d${s}`)).evaluate();
      return Math.max(1, Number(r.total) || n);
    } catch { /* fall through */ }
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += Math.floor((typeof rng === "function" ? rng() : Math.random()) * s) + 1;
  }
  return sum;
}

/** Получить массив всех активных эффектов приказов мостика корабля. */
export function getActiveBridgeEffects(actor) {
  return Object.values(_readMap(actor));
}

/** Найти первый активный эффект мостика по ключу приказа (или по id записи). */
export function getBridgeEffect(actor, keyOrId) {
  if (!actor || !keyOrId) return null;
  const map = _readMap(actor);
  if (map[keyOrId]) return map[keyOrId];
  return Object.values(map).find(e => e.key === keyOrId) || null;
}

/** Потребить (удалить и вернуть) активный эффект приказа мостика. */
export async function consumeBridgeEffect(actor, keyOrId) {
  if (!actor || !keyOrId) return null;
  const map = _readMap(actor);
  let targetId = map[keyOrId] ? keyOrId : "";
  if (!targetId) {
    const found = Object.entries(map).find(([, v]) => v?.key === keyOrId);
    if (found) targetId = found[0];
  }
  if (!targetId) return null;
  const removed = map[targetId];
  delete map[targetId];
  await _writeMap(actor, map);
  return removed;
}

/**
 * Сохранить механический эффект выполненного приказа мостика (любого из 50)
 * в `flags.warhammer-dbc.bridgeEffects` и применить немедленные последствия
 * (тушение пожара, подъём морали Дезинформацией, запуск таймера Срочного ремонта и др.).
 */
export async function persistBridgeOrderEffect(actor, key, result = {}, opts = {}) {
  if (!actor || !key) return { persisted: false, reason: "invalid-args" };
  const def = ORDER_BY_KEY.get(key) || { key, name: key };
  const success = result?.success !== false;
  const deg = Math.max(1, Math.floor(Number(result?.deg) || 1));
  const choice = String(opts.choice || "");
  const target = opts.target || null;
  const targetUuid = String(target?.uuid || opts.targetUuid || "");
  const crewFlags = actor.system?.derived?.crewTalents?.flags || {};
  const crewTalents = actor.system?.derived?.crewTalents || {};
  const map = _readMap(actor);

  // Провал не создаёт положительных баффов, кроме аварийного прыжка со смещением.
  if (!success && key !== "emergencyJump") {
    return { persisted: false, key, success: false, deg };
  }

  let entryId = key;
  let expiresOn = "endOfTurn";
  let turnsLeft = 1;
  let data = {};
  let sideEffect = null;

  switch (key) {
    case "evasive": {
      const pen = -10 * deg;
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = { enemyHitMod: pen, ownBsMod: pen, label: `Уклонение ${pen} врагу / ${pen} себе` };
      break;
    }
    case "newHeading": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { ownBsMod: -20, doubleTurn: true, label: "Новый курс (BS −20)" };
      break;
    }
    case "lockOn": {
      const bonus = 5 + 5 * Math.floor((deg - 1) / 2);
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = {
        aimerBonus: bonus,
        weaponId: choice,
        targetUuid,
        label: `Захват цели (+${bonus} Aimer)`
      };
      break;
    }
    case "vulnerability": {
      expiresOn = "nextTurn";
      turnsLeft = 2; // действует до конца следующего СХ (или потребляется при попадании)
      data = {
        bonusDmgFormula: "1d5",
        critMod: 1,
        targetUuid,
        consumableOnHit: true,
        label: "Уязвимость (+1d5 урона, +1 крит)"
      };
      break;
    }
    case "putBacks": {
      const bonus = 5 + 5 * Math.floor((deg - 1) / 3);
      const scope = choice === "repair" || choice === "firefighting" ? choice : "weapon";
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = {
        bonus,
        scope,
        weaponId: scope === "weapon" ? choice : "",
        label: `Навались! (+${bonus})`
      };
      break;
    }
    case "holdFast": {
      const reduce = Math.max(1, deg);
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      let restored = 0;
      const retro = Math.max(0, Number(opts.retroactiveCmLoss) || 0);
      if (retro > 0 && typeof actor.update === "function") {
        restored = Math.min(retro, reduce);
        const curCm = Number(actor.system?.crew?.morale) || 0;
        const maxCm = shipMoraleMaximum(actor.system);
        await actor.update({ "system.crew.morale": Math.min(maxCm, curCm + restored) });
      }
      data = { cmLossReduce: reduce, restoredCm: restored, label: `Держитесь! (−${reduce} потерь CM)` };
      sideEffect = { restoredCm: restored };
      break;
    }
    case "triage": {
      const reduce = Math.max(1, deg);
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      let restored = 0;
      const retro = Math.max(0, Number(opts.retroactiveCpLoss) || 0);
      if (retro > 0 && typeof actor.update === "function") {
        restored = Math.min(retro, reduce);
        const curCp = Number(actor.system?.crew?.population) || 0;
        const maxCp = Number(actor.system?.derived?.cpMax) || 100;
        await actor.update({ "system.crew.population": Math.min(maxCp, curCp + restored) });
      }
      data = { cpLossReduce: reduce, restoredCp: restored, label: `Сортировка (−${reduce} потерь CP)` };
      sideEffect = { restoredCp: restored };
      break;
    }
    case "aidSpirit": {
      const stat = choice === "dt" ? "dt" : "mn";
      const bonus = 5 + 5 * Math.floor((deg - 1) / 2);
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { stat, bonus, label: `Дух Машины (+${bonus} ${stat.toUpperCase()})` };
      break;
    }
    case "disinfo": {
      const boost = await _rollSum(deg, 5, opts);
      const curCm = Number(actor.system?.crew?.morale) || 0;
      const maxCm = shipMoraleMaximum(actor.system);
      const nextCm = Math.min(maxCm, curCm + boost);
      if (typeof actor.update === "function") {
        await actor.update({ "system.crew.morale": nextCm });
      }
      expiresOn = "combatEnd";
      turnsLeft = 999;
      data = { moraleBoost: boost, appliedDelta: nextCm - curCm, deg, label: `Дезинформация (+${boost} CM)` };
      sideEffect = { moraleBoost: boost, nextMorale: nextCm };
      break;
    }
    case "jamComms": {
      const rangeVU = 10 + Math.max(0, deg - 1);
      const targetsCount = crewFlags.signalSlayerMultiJam ? deg : 1;
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = {
        rangeVU,
        targetsCount,
        targetUuid,
        voxJammed: true,
        label: `Вокс заглушен (${rangeVU} ПЕ, целей: ${targetsCount})`
      };
      break;
    }
    case "repelBoarders": {
      const bonus = 10 * deg;
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = { boardingBonus: bonus, maintained: true, label: `Отражение абордажа (+${bonus})` };
      break;
    }
    case "hitAndRun": {
      const talentBonus = Number(crewTalents.hitAndRunBonus) || 0;
      expiresOn = "consumed";
      turnsLeft = 99;
      data = {
        pending: true,
        dos: deg,
        talentBonus,
        critsRollCount: 2,
        chooseCrits: 1,
        hullDamage: deg,
        targetUuid,
        contagionReady: Boolean(crewFlags.contagion),
        viciousSigilsReady: Boolean(crewFlags.viciousSigils),
        label: `Ударил-отступил (${deg} HI, 2 крита→1)`
      };
      break;
    }
    case "emergencyRep": {
      const comps = _itemsArray(actor).filter(i => i?.type === "component" && i.system?.kind !== "hull");
      const targetComp = (choice ? comps.find(c => c.id === choice) : null)
        || comps.find(c => {
          const st = normalizeCompartmentStatus(c.system);
          return st === "damaged" || st === "unpowered" || st === "depressurized";
        });
      const rawD5 = await _rollSum(1, 5, opts);
      const turns = Math.max(1, rawD5 - Math.max(0, deg - 1));
      entryId = targetComp ? `emergencyRep:${targetComp.id}` : "emergencyRep";
      expiresOn = "timer";
      turnsLeft = turns;
      data = {
        componentId: targetComp?.id || "",
        componentName: targetComp?.name || "Узел",
        turnsRemaining: turns,
        totalTurns: turns,
        rawRoll: rawD5,
        label: `Ремонт «${targetComp?.name || "узел"}» (${turns} СХ)`
      };
      sideEffect = { componentId: targetComp?.id || "", turnsRemaining: turns };
      break;
    }
    case "firefighting": {
      const comps = _itemsArray(actor).filter(i => i?.type === "component" && i.system?.kind !== "hull");
      const burning = (choice ? comps.find(c => c.id === choice && normalizeCompartmentStatus(c.system) === "fire") : null)
        || comps.find(c => normalizeCompartmentStatus(c.system) === "fire");
      let nextStatus = "intact";
      if (burning) {
        const fault = burning.getFlag?.(FLAG_NS, "underlyingFault") || null;
        nextStatus = fault || "intact";
        if (typeof burning.update === "function") {
          await burning.update({
            "system.status": nextStatus,
            "system.damaged": isStatusDamagedFlag(nextStatus),
            "flags.warhammer-dbc.underlyingFault": null
          });
        }
        await appendShipDamageLog(actor, {
          ts: Date.now(),
          compId: burning.id,
          compName: burning.name,
          status: nextStatus,
          critRoll: null,
          note: `Тушение пожара (${deg} СУ) → ${nextStatus === "intact" ? "Исправен" : "Повреждён"}`
        });
        const ft = typeof actor.getFlag === "function" ? actor.getFlag(FLAG_NS, "fireTurns") : actor.flags?.[FLAG_NS]?.fireTurns;
        if (ft && typeof ft === "object" && burning.id in ft) {
          const nextFt = { ...ft };
          delete nextFt[burning.id];
          if (typeof actor.setFlag === "function") await actor.setFlag(FLAG_NS, "fireTurns", nextFt);
          else if (typeof actor.update === "function") await actor.update({ "flags.warhammer-dbc.fireTurns": nextFt });
        }
      }
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = {
        extinguishedId: burning?.id || "",
        extinguishedName: burning?.name || "",
        nextStatus,
        label: burning ? `Пожар потушен: ${burning.name}` : "Пожарные расчёты готовы"
      };
      sideEffect = { extinguishedId: burning?.id || "", extinguishedName: burning?.name || "", nextStatus };
      break;
    }
    case "fireOnMove": {
      const bsMod = Math.min(-5, -20 + 5 * Math.floor(deg / 2));
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { ownBsMod: bsMod, label: `Огонь на ходу (BS ${bsMod})` };
      break;
    }
    case "focusedEfforts": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = {
        extraLongAction: true,
        officerId: choice,
        label: "Все силы на пост (+1 ДД офицеру)"
      };
      break;
    }
    case "warpGuidance": {
      const mode = choice === "both" && crewFlags.vectorizationMaster
        ? "both"
        : (choice === "maneuver" ? "maneuver" : "fire");
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = {
        ignoreWarpRoll: mode,
        rideTheWavesPb: crewFlags.rideTheWaves ? (Number(crewFlags.rideTheWavesPb) || 0) : 0,
        label: `Варп-наведение (${mode === "both" ? "огонь + манёвр" : mode === "maneuver" ? "манёвр" : "огонь"})`
      };
      break;
    }
    case "activeAugury": {
      const rangeVU = 20 + 5 * deg;
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = { augurRangeVU: rangeVU, revealsSilent: true, label: `Активная авгурия (${rangeVU} ПЕ)` };
      break;
    }
    case "focusedAugury": {
      const tier = Math.min(4, deg + (crewFlags.knowTheEnemyExtraDos ? 1 : 0));
      expiresOn = "combatEnd";
      turnsLeft = 999;
      data = { revealTier: tier, targetUuid, label: `Направленная авгурия (ур. ${tier})` };
      break;
    }
    case "prepSquadron": {
      expiresOn = "combatEnd";
      turnsLeft = 999;
      data = { preparedCount: deg, ready: true, label: `Эскадрильи готовы (${deg})` };
      break;
    }
    case "launchFighters":
    case "launchPatrol":
    case "launchBombers":
    case "launchAssault":
    case "launchTorpedoBombers": {
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = { sortieActive: true, launchKind: key, dos: deg, targetUuid, label: `${def.name} (${deg} СУ)` };
      break;
    }
    case "strafe": {
      const lateralVU = 1 + Math.floor(deg / 2);
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { lateralVU, label: `Боковой сдвиг (${lateralVU} ПЕ)` };
      break;
    }
    case "torpControl": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { redirected: true, maxTurnDeg: 90, extraRangeVU: 5, label: "Торпеды: поворот ≤90° +5 ПЕ" };
      break;
    }
    case "emergencyJump": {
      expiresOn = "nextTurn";
      turnsLeft = 1;
      data = {
        jumpingOut: success,
        pendingAfterEnemyAttack: success,
        scatterOnFail: !success,
        dos: deg,
        label: success ? "Экстренный прыжок (уход после залпа врага)" : "Прыжок сорван (смещение 1d10 ПЕ)"
      };
      break;
    }
    case "course": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { turnEarlierVU: deg, label: `Смена курса (−${deg} ПЕ до поворота)` };
      break;
    }
    case "speed": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { speedDeltaVU: deg, label: `Смена скорости (±${deg} ПЕ)` };
      break;
    }
    case "courseSpeed": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { turnEarlierVU: deg, speedDeltaVU: deg, label: `Курс и скорость (±${deg} ПЕ)` };
      break;
    }
    case "disengage": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { disengaging: true, noFireThisTurn: true, dos: deg, label: "Отрыв (без стрельбы в этот СХ)" };
      break;
    }
    case "hail": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { voxNegotiation: true, targetUuid, label: "Вокс-связь открыта" };
      break;
    }
    case "default": {
      expiresOn = "endOfTurn";
      turnsLeft = 1;
      data = { standardMove: true, label: "Штатный ход" };
      break;
    }
    default: {
      // Все 16 приказов, которые уже пишут в voidStores (flankSpeed, overdrive, swing, и др.),
      // также фиксируют компактную телеметрию для единого отображения на листе корабля.
      expiresOn = ["overdrive", "chant", "silent"].includes(key) ? "combatEnd" : "endOfTurn";
      turnsLeft = expiresOn === "combatEnd" ? 999 : 1;
      data = { choice, targetUuid, dos: deg, label: `${def.name} (${deg} СУ)` };
      break;
    }
  }

  const record = {
    id: entryId,
    key,
    name: def.name || key,
    deg,
    success,
    expiresOn,
    turnsLeft,
    createdAt: Date.now(),
    data
  };
  map[entryId] = record;
  await _writeMap(actor, map);
  return { persisted: true, id: entryId, effect: record, sideEffect };
}

/**
 * Тик эффектов мостика в начале Стратегического Хода корабля:
 *  - Списывает истекшие эффекты (`endOfTurn` / `nextTurn`);
 *  - Уменьшает таймеры `emergencyRep` и автоматически чинит узел при 0 СХ.
 */
export async function tickBridgeEffectsAtTurnStart(actor, { resetCombat = false } = {}) {
  if (!actor || actor.type !== "ship") return { expired: [], repaired: [], active: [] };
  const map = _readMap(actor);
  const keys = Object.keys(map);
  if (!keys.length) return { expired: [], repaired: [], active: [] };

  const expired = [];
  const repaired = [];
  const nextMap = {};
  const comps = _itemsArray(actor).filter(i => i?.type === "component");

  for (const [id, eff] of Object.entries(map)) {
    if (!eff || typeof eff !== "object") continue;
    if (eff.expiresOn === "timer" && eff.key === "emergencyRep") {
      const rem = Math.max(0, (Number(eff.data?.turnsRemaining ?? eff.turnsLeft) || 1) - 1);
      if (rem <= 0) {
        const compId = eff.data?.componentId;
        const comp = compId ? comps.find(c => c.id === compId) : null;
        if (comp && normalizeCompartmentStatus(comp.system) !== "destroyed") {
          if (typeof comp.update === "function") {
            await comp.update({
              "system.status": "intact",
              "system.damaged": false,
              "flags.warhammer-dbc.underlyingFault": null
            });
          }
          await appendShipDamageLog(actor, {
            ts: Date.now(),
            compId: comp.id,
            compName: comp.name,
            status: "intact",
            critRoll: null,
            note: "Срочный ремонт завершён — узел восстановлен"
          });
          repaired.push({ id: comp.id, name: comp.name });
        }
        expired.push(eff);
      } else {
        nextMap[id] = {
          ...eff,
          turnsLeft: rem,
          data: {
            ...(eff.data || {}),
            turnsRemaining: rem,
            label: `Ремонт «${eff.data?.componentName || "узел"}» (${rem} СХ)`
          }
        };
      }
      continue;
    }

    if (eff.expiresOn === "combatEnd") {
      if (resetCombat) expired.push(eff);
      else nextMap[id] = eff;
      continue;
    }

    if (eff.expiresOn === "consumed") {
      nextMap[id] = eff;
      continue;
    }

    const rem = (Number(eff.turnsLeft) || 1) - 1;
    if (rem <= 0) {
      expired.push(eff);
    } else {
      nextMap[id] = { ...eff, turnsLeft: rem };
    }
  }

  await _writeMap(actor, nextMap);
  return { expired, repaired, active: Object.values(nextMap) };
}

/**
 * Сводка боевых модификаторов от активных эффектов мостика корабля (чистое чтение).
 */
export function summarizeBridgeEffectModifiers(actor) {
  const list = getActiveBridgeEffects(actor);
  const out = {
    ownBsMod: 0,
    enemyHitMod: 0,
    mnBonus: 0,
    dtBonus: 0,
    aimerBonus: 0,
    lockOnWeaponId: "",
    lockOnTargetUuid: "",
    putBacksBonus: 0,
    putBacksScope: "",
    vulnerabilityActive: false,
    vulnerabilityTargetUuid: "",
    repelBoardersBonus: 0,
    cmLossReduce: 0,
    cpLossReduce: 0,
    ignoreWarpRoll: "",
    noFireThisTurn: false,
    activeList: list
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
      if (d.targetUuid) out.lockOnTargetUuid = String(d.targetUuid);
    }
    if (eff.key === "putBacks" && d.bonus) {
      out.putBacksBonus += Number(d.bonus) || 0;
      out.putBacksScope = String(d.scope || "weapon");
    }
    if (eff.key === "vulnerability") {
      out.vulnerabilityActive = true;
      out.vulnerabilityTargetUuid = String(d.targetUuid || "");
    }
    if (eff.key === "repelBoarders" && d.boardingBonus) {
      out.repelBoardersBonus += Number(d.boardingBonus) || 0;
    }
    if (eff.key === "holdFast" && d.cmLossReduce) {
      out.cmLossReduce += Number(d.cmLossReduce) || 0;
    }
    if (eff.key === "triage" && d.cpLossReduce) {
      out.cpLossReduce += Number(d.cpLossReduce) || 0;
    }
    if (eff.key === "warpGuidance" && d.ignoreWarpRoll) {
      out.ignoreWarpRoll = String(d.ignoreWarpRoll);
    }
    if (d.noFireThisTurn) out.noFireThisTurn = true;
  }
  return out;
}
