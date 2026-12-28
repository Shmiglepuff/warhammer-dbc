// Книга Пустоты (22.12.2026), с. 111, 116–122, 127–128.
import { modifier as aet } from "../constants/necrons/runtime.mjs";
import { flagReplacementValue } from "../helpers/utils.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { inStoreQueue, plasmaCost, storesFor, voyagePlan } from "../helpers/void-stores.mjs";

function _readVoidPsychicFlag(actor) {
  try {
    if (typeof actor?.getFlag === "function") return actor.getFlag("warhammer-dbc", "voidPsychic");
  } catch { /* ignore */ }
  return actor?.flags?.["warhammer-dbc"]?.voidPsychic;
}

export const FACE_NAMES = { prow: "Нос", side: "Борта", stern: "Корма", dorsal: "Хребет", keel: "Киль" };
export function targetDefence(actor, face = "side") {
  const s = actor?.system || {}, d = s.derived || {}, ops = s.voidStores || {};
  const arc = face === "side" ? "port" : face;
  const armour = Number(d.armourByArc?.[arc] ?? d.chars?.armour ?? 0)+aet(actor,"arc."+face);
  const facingAway = ops.shieldFace && ops.shieldFace !== face;
  const value = Number(d.chars?.voidShields) || 0;
  const derTemp = Math.max(0, Math.floor(Number(d.voidPsychic?.tempVS) || 0));
  const psyFlag = _readVoidPsychicFlag(actor);
  const hasFlagTemp = Boolean(psyFlag && typeof psyFlag === "object" && "tempVS" in psyFlag);
  const tempVS = hasFlagTemp ? Math.max(0, Math.floor(Number(psyFlag.tempVS) || 0)) : derTemp;
  const realValue = Math.max(0, value - derTemp);
  const realVS = s.voidShieldsDown || facingAway ? 0 : realValue;
  const vs = realVS + tempVS;
  return { armour: Math.max(0, Number(armour)), vs, realVS, tempVS,
    blocks: vs + (realVS && ops.reinforced ? 1 : 0),
    crit: face === "dorsal" ? 1 : 0, turret: ["dorsal", "keel"].includes(face) ? 1 : 0 };
}

// Действие выполняет владелец цели или ГМ, как и для списания HI.
// Идентификаторы уже разрешённых попаданий сохраняются после рендера чата.
export async function spendShields(ship, count, receipt = "", face = "side", { pulse = false } = {}) {
  return inStoreQueue(ship, async () => {
    const s = ship.system, ops = s.voidStores || {};
    const receipts = ops.shieldReceipts ?? [];
    if (receipt && receipts.includes(receipt)) return { repeat: true };
    const t = targetDefence(ship, pulse ? (ops.shieldFace || face) : face);
    if (!t.vs || !Number.isInteger(count) || count < 1) return { used: 0, tempUsed: 0, realUsed: 0 };
    const reinforcedBlock = t.realVS > 0 && ops.reinforced && !pulse ? 1 : 0;
    const hitsToSpend = Math.max(0, count - reinforcedBlock);
    const tempUsed = Math.min(t.tempVS, hitsToSpend);
    const realUsed = Math.min(t.realVS, Math.max(0, hitsToSpend - tempUsed));
    const used = tempUsed + realUsed;
    const patch = {};
    if (tempUsed > 0) {
      const prevPsy = _readVoidPsychicFlag(ship);
      const nextPsy = (prevPsy && typeof prevPsy === "object")
        ? { ...prevPsy, active: { ...(prevPsy.active || {}) } }
        : { active: {}, tempVS: 0, usedCombat: {}, usedEncounter: {} };
      const nextTemp = Math.max(0, t.tempVS - tempUsed);
      nextPsy.tempVS = nextTemp;
      if (nextTemp <= 0) delete nextPsy.active.psychicDeflection;
      else if (nextPsy.active.psychicDeflection) {
        nextPsy.active.psychicDeflection = {
          ...nextPsy.active.psychicDeflection,
          data: { ...(nextPsy.active.psychicDeflection.data || {}), tempVS: nextTemp, label: `Психический щит (+${nextTemp} VS)` }
        };
      }
      patch["flags.warhammer-dbc.voidPsychic"] = flagReplacementValue(ship, "warhammer-dbc", "voidPsychic", nextPsy);
    }
    if (realUsed > 0) {
      patch["system.voidStores.shieldSpent"] = (Number(ops.shieldSpent) || 0) + realUsed;
      patch["system.voidShieldsDown"] = realUsed === t.realVS;
    }
    if (!pulse && reinforcedBlock) patch["system.voidStores.reinforced"] = false;
    if (receipt) patch["system.voidStores.shieldReceipts"] = [...receipts.slice(-39), receipt];
    const chant = ops.chant && ops.combatId === globalThis.game?.combat?.id && !ops.chanted;
    if (chant && t.realVS > 0 && realUsed === t.realVS) {
      const r = await new Roll("1d10").evaluate();
      patch["system.voidStores.chanted"] = true;
      if (r.total >= 7) {
        patch["system.voidStores.shieldSpent"] -= 1;
        patch["system.voidShieldsDown"] = false;
      }
    }
    if (Object.keys(patch).length) {
      const saved = await ship.update(patch);
      if (saved === null || (!saved && ship._source)) return { cancelled: true, used: 0, tempUsed: 0, realUsed: 0 };
    }
    const down = Boolean(realUsed > 0 ? patch["system.voidShieldsDown"] : s.voidShieldsDown);
    return tempUsed > 0 ? { used, tempUsed, realUsed, down } : { used, down };
  });
}

// Вход в СХ: потраченные VS только за предыдущий ход, схлопывание
// означает половину на один СХ, при новом схлопывании — снова половину.
export function watchReset(ship, working, combatId = "") {
  const s = ship.system, ops = s.voidStores || {}, patch = {};
  const set = (key, value) => {
    if ((ops[key] ?? value) !== value) patch[`system.voidStores.${key}`] = value;
  };
  if (working) {
    if (s.voidShieldsDown) {
      patch["system.voidShieldsDown"] = false;
      patch["system.voidStores.halfShields"] = true;
    } else set("halfShields", false);
    set("shieldSpent", 0);
  }
  for (const [k,v] of Object.entries({
    speedMod: 0, shieldMod: 0, shieldFace: "", reinforced: false, chanted: false,
    power: "balanced", powerGun: "", targetFace: "", targetUuid: "", sourceArc: "",
    bsMod: 0, difficultManeuver: false, rangeGun: "", rangeBoost: 0, doubleTorpedoes: false
  })) set(k, v);
  if (ops.torpedoLock) set("torpedoLock", Math.max(0, ops.torpedoLock - 1));
  if (combatId && ops.combatId !== combatId) {
    patch["system.voidStores.combatId"] = combatId;
    for (const k of ["restartCount", "torpedoLock", "overdrive"]) set(k, 0);
    set("chant", false);
  }
  return patch;
}

export function startOfTurnCosts(ship, combatId) {
  const ops = ship.system.voidStores || {};
  const continuing = combatId && ops.combatId === combatId;
  const turn = continuing ? (Number(ops.combatTurns) || 0) + 1 : 1;
  const st = storesFor(ship);
  const fuel = (turn % 10 === 0 ? plasmaCost(st, "battle", 10) : 0)
    + (continuing && ops.overdrive ? plasmaCost(st, "overdrive", 1) : 0);
  const plan = voyagePlan(ship, { fuel });
  plan.patch["system.voidStores.combatTurns"] = turn;
  return plan;
}

export function restartLimit(actor) {
  let n = 1;
  for (const item of actor.items) {
    if (item.type !== "component" || isShipNodeDown(item.system)) continue;
    if (/улучшенн.*накопител.*щит|augmented shield capacitor/i.test(item.name)) n += 2;
    else if (/противоперегрузочн.*накопител|overload shield capacitor/i.test(item.name))
      n += /good|best/i.test(item.system.quality) ? 2 : 1;
  }
  return n;
}

export function formationStats(profiles, distance) {
  if (profiles.length < 2) throw new RangeError("Для строя нужны минимум два корабля");
  const joined = new Set([profiles[0]]);
  for (const a of joined) for (const b of profiles) if (!joined.has(b) && distance(a,b) <= 3) joined.add(b);
  return { connected: joined.size === profiles.length,
    cr: Math.min(...profiles.map(p => p.cr)), mn: Math.min(...profiles.map(p => p.mn)),
    initiative: Math.max(...profiles.map(p => Math.trunc(p.dt / 10))) };
}

export function massedFire(guns) {
  const first = guns[0];
  if (!first || !["macrobattery", "lance"].includes(first.wType)
      || guns.some(g => g.wType !== first.wType || g.distance > g.range * 2))
    throw new RangeError("В массированном огне нужны однотипные орудия в пределах дальности");
  const extra = guns.length - 1;
  return { ...first, strength: Number(first.strength) + extra, bonus: 10 * extra };
}

export function npcOrders(cr) {
  const i = Math.max(0, Math.min(4, Math.floor(cr / 10) - 2));
  return { sorties: [1,1,2,3,4][i], repairs: Math.floor(cr / 10), turns: [4,4,3,2,1][i],
    detection: [5,5,10,10,15][i], accuracy: [5,10,15,20,20][i],
    ahead: ["1","1d5","1d5+1","1d5+2","2d5"][i], maneuver: [5,5,10,10,15][i] };
}
