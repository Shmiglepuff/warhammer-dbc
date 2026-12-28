// Liber Aeternum, с. 254–258. Изменяем состояние вместе с ранами исходным обновлением документа.
const ns = "warhammer-dbc";
const combat = () => globalThis.game?.combat?.started ? game.combat : null;
export function isShard(a) {
  return a?.system?.race === "ctan" || String(a?.flags?.[ns]?.bestiary?.id || "").startsWith("necron:ctan_");
}
export function timeSlot() {
  const c = combat();
  return c ? {id:c.id,round:c.round,turn:c.turn ?? 0} : {id:"",round:0,turn:0};
}
export function shardState(w,max,prev={},time=timeSlot()) {
  const tier = max >= 180 ? 4 : max >= 130 ? 3 : max > 42 ? 2 : 1;
  const phase = Math.max(prev.phase || 1,tier < 3 ? (tier===2 && w<=Math.floor(max*.5) ? 2 : 1)
    : w<=Math.floor(max*.25) ? 3 : w<=Math.floor(max*.60) ? 2 : 1);
  const state = {...prev,phase,tier,goal:[0,2,3,5,6][tier],success:prev.success || 0,
    open: tier >= 3 ? phase === 3 : w <= (tier===1 ? 12 : 25)};
  if (tier>=3 && phase>=2 && !prev.spheres) state.spheres = Array(tier-1).fill(22);
  if (tier>=3 && w<=0 && !prev.collapse) state.collapse = {...time};
  if (state.collapse && !state.sealed && time.id && time.id===state.collapse.id &&
     (time.round > state.collapse.round+1 || (time.round===state.collapse.round+1 && time.turn>=state.collapse.turn))) state.detonated=true;
  const stamp = state.collapse ? "nova" : time.id+":"+time.round;
  if (prev.stamp !== stamp) Object.assign(state,{stamp,gain:0,operated:false});
  return state;
}
export function shardFor(actor) {
  const w = actor.system.wounds;
  return shardState(w.value,w.max,actor.flags?.[ns]?.shard);
}
export function advanceSeal(state,successes,operator=false) {
  if (!state.open || state.detonated || state.sealed || (operator && state.operated)) return state;
  const delta = Math.min(3-(state.gain||0),operator ? 2 : 1,Math.max(-1,successes));
  const success = Math.max(0,Math.min(state.goal,state.success+delta));
  return {...state,success,operated:operator || state.operated, gain:(state.gain||0)+Math.max(0,delta),sealed:success>=state.goal};
}
export function bindShardHooks() {
  Hooks.on("preUpdateActor",(a,d,options) => {
    if (options?.aeternumRestart) return;
    const next = d.system?.wounds?.value;
    if (!isShard(a) || next == null) return;
    const prev = d.flags?.[ns]?.shard || a.flags?.[ns]?.shard || {};
    const state = shardState(next,d.system.wounds.max ?? a.system.wounds.max,prev);
    const stamp=state.stamp;
    state.netLoss=(prev.lossRound===stamp?Number(prev.netLoss||0):0)+Math.max(0,a.system.wounds.value-next);
    state.lossRound=stamp;
    if (prev.collapse && next>0) d.system.wounds.value=0;
    ((d.flags ??= {})[ns] ??= {}).shard=state;
    if (state.phase>(prev.phase||1)) ui.notifications.info("К’Тан • Фаза "+state.phase+" • Сферы и ритуал в Кодексе.");
  });
  Hooks.on("updateCombat",async (c,delta) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id || !("round" in delta || "turn" in delta)) return;
    for (const cb of c.combatants) {
      const a=cb.actor;
      if (!isShard(a)) continue;
      const state=shardFor(a);
      if (state.detonated && !a.flags?.[ns]?.shard?.detonated) {
        await a.setFlag(ns,"shard",state);
        await new Roll("6d10+20").toMessage({flavor:"Сверхновая • Blast (15) E Pen 16 Melta • укрытие или Dodge −20 уменьшает урон вдвое. Примените к целям в зоне."});
      }
      if (!state.sealed && !state.detonated && state.phase===3 && cb.id===c.combatant?.id && c.started) {
        await new Roll("2d10+6").toMessage({flavor:"Вспышка К’Тан • 15 м E Pen 8"});
      }
    }
  });
}
