import { suppressed } from "./hit.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateDice } from "../automation/core/utils.mjs";
const NS = "warhammer-dbc";
const key = "flags.warhammer-dbc.necron.";
export function combatKey() {
  const c = globalThis.game?.combat;
  return c?.started ? String(c.id) + ":" + c.round : "";
}
export function necronData(actor) { return actor.getFlag?.(NS,"necron") || actor.flags?.[NS]?.necron || {}; }

// Один путь для кнопки на листе и автоматического начала хода, с. 12, 249.
export async function reconstruct(actor, opts = {}) {
  const f = necronData(actor);
  const c = actor.system.characteristics?.t || {};
  const w = actor.system.wounds;
  const npc = !!actor.flags?.[NS]?.bestiary || f.npc === true;
  const amp=!!f.ampoule || actor.items?.some?.(i=>i.flags?.[NS]?.synthesis===2 && Number(i.system.quantity)>0 && i.flags?.[NS]?.auto);
  const stored=amp && !f.ampoule ? actor.items.find(i=>i.flags?.[NS]?.synthesis===2 && i.system.quantity>0 && i.flags?.[NS]?.auto) : null;
  const turn = combatKey();
  const fail = note => ({triggered:false,success:false,healed:0,updates:{},note,rolls:[]});
  if (Number(w.value)>0) return fail("Реанимация доступна только в стазисе при 0 ран.");
  if (Number(w.critical)>=9 || f.destroyed || f.phaseAnchor || f.evacuated || f.phasePending) return fail("Возврат заблокирован. Проверьте эвакуацию и окончательную гибель.");
  if (turn && f.lastReanimation === turn) return fail("Попытка в этом раунде уже была.");
  const legion = f.activeProtocol?.id === "eternal_legion";
  const repeat = Number(f.reanimFails || 0);
  const mod = (amp ? (npc?20:25) : 0) + (legion ? 10 : 0) - (f.haywire>=11 ? 10 : 0) + (f.forcedReanimation ? 20 : 0) + Number(f.reanimationMod || 0)
    - (suppressed(actor,"void") ? 30 : 0);
  const penalty = Math.max(0,repeat - Number(legion && f.activeProtocol.dir === "dir2"));
  const threshold = npc ? 4 + penalty - Math.trunc(mod / 10) : Number(c.total || 0) + 10 + mod - penalty*10;
  const dice = await evaluateDice(npc ? "1d10" : "1d100", opts);
  const t = npc ? {success:dice.total >= threshold,deg:0} : evalTest(dice.total, threshold, testOpts(actor,"t"));
  const rolls = [dice.roll].filter(Boolean);
  const updates = { [key+"reanimFails"]:repeat+1, [key+"forcedReanimation"]:false, [key+"lastReanimation"]:turn,
    [key+"phasePending"]:!t.success && !npc };
  if (amp) {
    updates[key+"ampoule"]=false;
    if(stored) {
      const status=["stunned","pinned","blinded","prone","burning"].find(k=>actor.system.conditions?.[k]);
      if(status) updates["system.conditions."+status]=false;
    }
    if(t.success && t.deg>=3 && w.critical>0) updates["system.wounds.critical"]=w.critical-1;
  }
  let healed = 0;
  if (t.success) {
    const amount = await evaluateDice(npc ? "1d10+4" : "1d5",opts);
    if (amount.roll) rolls.push(amount.roll);
    healed = Math.min(Number(w.max)||Infinity,amount.total + (npc ? 0 : (Number(c.bonus)||Math.floor(Number(c.total)/10)) + t.deg));
    updates["system.wounds.value"] = healed;
    updates[key+"halfTurn"] = turn;
  }
  if (!opts.dryRun) {
    await actor.update(updates);
    if (stored) await stored.update({"system.quantity":stored.system.quantity-1});
    const combatant = opts.combatant || actor.combatant;
    if (combatant && healed && turn) {
      const {getTurnBudget,setTurnBudget} = await import("../combat/auto-combat/budget.mjs");
      await setTurnBudget(combatant,{ap:Math.min(1,getTurnBudget(combatant).ap)});
    }
  }
  const note = t.success ? "Реанимация +" + healed + " ран. Доступно одно полудействие." : npc ? "НИП остаётся в стазисе." : "Провал. Разрешите аварийное фазирование.";
  return {triggered:true, success:t.success, threshold, npc, roll:dice.total,rollObj:dice.roll,rolls,healed,prevWounds:0,nextWounds:healed,
    prevCritical:w.critical||0,nextCritical:w.critical||0,critHealed:0,updates,note};
}
