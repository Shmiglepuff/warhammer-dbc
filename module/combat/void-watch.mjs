// Книга Пустоты (22.12.2026), с. 111, 116–122, 127–128.
import { isShipNodeDown } from "../constants/ship.mjs";
import { inStoreQueue, plasmaCost, storesFor, voyagePlan } from "../helpers/void-stores.mjs";

export const FACE_NAMES = { prow: "Нос", side: "Борта", stern: "Корма", dorsal: "Хребет", keel: "Киль" };
export function targetDefence(actor, face = "side") {
  const s = actor?.system || {}, d = s.derived || {}, ops = s.voidStores || {};
  const arc = face === "side" ? "port" : face;
  const armour = d.armourByArc?.[arc] ?? d.chars?.armour ?? 0;
  const facingAway = ops.shieldFace && ops.shieldFace !== face;
  const value = Number(d.chars?.voidShields) || 0;
  const vs = s.voidShieldsDown || facingAway ? 0 : Math.max(0, value);
  return { armour: Math.max(0, Number(armour)), vs, blocks: vs + (vs && ops.reinforced ? 1 : 0),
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
    if (!t.vs || !Number.isInteger(count) || count < 1) return { used: 0 };
    const used = Math.min(t.vs, Math.max(0, count - (ops.reinforced && !pulse ? 1 : 0)));
    const patch = {
      "system.voidStores.shieldSpent": (Number(ops.shieldSpent) || 0) + used,
      "system.voidShieldsDown": used === t.vs
    };
    if (!pulse) patch["system.voidStores.reinforced"] = false;
    if (receipt) patch["system.voidStores.shieldReceipts"] = [...receipts.slice(-39), receipt];
    const chant = ops.chant && ops.combatId === globalThis.game?.combat?.id && !ops.chanted;
    if (chant && used === t.vs) {
      const r = await new Roll("1d10").evaluate();
      patch["system.voidStores.chanted"] = true;
      if (r.total >= 7) {
        patch["system.voidStores.shieldSpent"] -= 1;
        patch["system.voidShieldsDown"] = false;
      }
    }
    await ship.update(patch);
    return { used, down: patch["system.voidShieldsDown"] };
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
