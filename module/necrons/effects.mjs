import { NS, effectsOf, modifier, timing, isDue, mergeRows } from "../constants/necrons/runtime.mjs";
import { evalTest,testOpts } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { batchUpdateActors } from "../helpers/batch-update.mjs";
export const num = n=>Number(n)||0;
export const dice = async formula=> (await new Roll(String(formula)).evaluate()).total;
export const flags = a=>a?.flags?.[NS]||{};
export const has = (a,re)=>!!a?.items?.some(i=>re.test(i.name));
export const isMachine = a=>a.type==="vehicle" || a.system.race==="necron" || has(a,/Машина|Machine|Автоматон|Automaton/i);
export const story = (a,label,rows)=> ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),content:'<div class="roll-damage-meta"><b>'+esc(label)+'</b><br>'+rows.map(r=>esc(String(r))).join("<br>")+'</div>'});
export function people() {
  const all=[...Array.from(globalThis.game?.actors||[]), ...Array.from(globalThis.game?.combat?.combatants||[],c=>c.actor),
    ...Array.from(globalThis.canvas?.tokens?.placeables||[],t=>t.actor)];
  return [...new Map(all.filter(a=>a?.isOwner).map(a=>[a.uuid,a])).values()];
}
export const tokenOf=a=>a?.token?.object || globalThis.canvas?.tokens?.controlled?.find(t=>t.actor===a) || a?.getActiveTokens?.()[0];
export function distance(a,b) {
  if (a===b) return 0;
  const x=a?.center?a:tokenOf(a), y=b?.center?b:tokenOf(b);
  const grid=globalThis.canvas?.scene?.grid;
  if (!x?.center || !y?.center || !grid?.size) return null;
  const scale=grid.distance/grid.size;
  const z=num(x.document?.elevation)-num(y.document?.elevation);
  const unit=/^(ft|feet|фут)/i.test(grid.units)?0.3048:/^(km|км)/i.test(grid.units)?1000:1;
  return Math.hypot((x.center.x-y.center.x)*scale,(x.center.y-y.center.y)*scale,z)*unit;
}
export async function test(a,stat,mod=0) {
  const keys={T:"t",W:"wp",I:"int",A:"ag",P:"per",S:"s",TU:"techUse",Cmd:"command",Scrutiny:"scrutiny",Dodge:"dodge"};
  const [key,base]=stat.split("/").map(s=>keys[s]||s).map(k=>[k,num(a.system.characteristics?.[k]?.total??a.system.skills?.[k]?.total)]).sort((a,b)=>b[1]-a[1])[0];
  const threshold=base+mod;
  const roll=await dice("1d100");
  return {key,roll,threshold,...evalTest(roll,threshold,testOpts(a,key))};
}
const pending=new WeakMap();
export async function serial(actor,fn) {
  const prev=pending.get(actor)||Promise.resolve();
  const next=prev.then(fn,fn);
  pending.set(actor,next);
  try {return await next;} finally {if(pending.get(actor)===next) pending.delete(actor);}
}
export async function add(a,key,label,mods={},rounds=0,opt={}) {
  if (!a?.isOwner || !a.update) return false;
  const row={...timing(rounds),key,label,mods,...opt};
  return serial(a,async()=>{
    await a.update({"flags.warhammer-dbc.aeternumEffects":mergeRows(effectsOf(a),row)});
    return row;
  });
}
export async function remove(a,predicate) {
  if (!a?.isOwner) return;
  const areas=[];
  await serial(a,async()=>{
    const old=effectsOf(a), next=old.filter(e=>!predicate(e));
    for(const row of old)if(!next.includes(row)){
      if(row.field)areas.push(row.field);
      if(row.initiativeBoost){
        const v=globalThis.game?.combats?.get(row.combat)?.combatants?.get(row.initiativeBoost.id);
        if(v?.isOwner&&v.initiative===row.initiativeBoost.applied)await v.update({initiative:v.initiative-3});
      }
    }
    if (old.length!==next.length) await a.update({"flags.warhammer-dbc.aeternumEffects":next});
  });
  if(areas.length){const {stripField,fieldKey}=await import("./fields.mjs");for(const z of areas)await stripField(fieldKey(z));}
}
export async function release(item) {
  if (!item?.uuid) return;
  const list = people();
  const retireUpdates = [];
  const defeatedByCombat = new Map();
  for (const a of list) if (flags(a).summon === item.uuid && !flags(a).retired) {
    retireUpdates.push({ actor: a, patch: { "flags.warhammer-dbc.retired": true } });
    if (a.combatant?.isOwner && !a.combatant.defeated) {
      const c = a.combatant.parent;
      if (c && typeof c.updateEmbeddedDocuments === "function") {
        if (!defeatedByCombat.has(c)) defeatedByCombat.set(c, []);
        defeatedByCombat.get(c).push({ _id: a.combatant.id, defeated: true });
      } else {
        await a.combatant.update({ defeated: true });
      }
    }
  }
  if (retireUpdates.length) await batchUpdateActors(retireUpdates);
  for (const [c, updates] of defeatedByCombat.entries()) {
    await c.updateEmbeddedDocuments("Combatant", updates);
  }
  for (const a of list) if (effectsOf(a).some(e => e.process === item.uuid))
    await remove(a, e => e.process === item.uuid);
}
export async function restore(a,amount,clear=[],crit=0) {
  const k=a.type==="vehicle"?"structure":"wounds";
  const w=a.system[k]; if (!w) return 0;
  const value=num(w.value);
  const plus=Math.max(0,Math.min(num(w.max)-value,amount));
  const patch={};
  if (plus) patch["system."+k+".value"]=value+plus;
  const ck=k==="structure"?"crit":"critical";
  if (crit && w[ck]>0) patch["system."+k+"."+ck]=Math.max(0,w[ck]-crit);
  for (const id of clear) {
    const cond=a.system.conditions;
    if (cond?.[id]) patch["system.conditions."+id]=false;
    for(const suf of ["Rounds","Level"]) if (cond?.[id+suf]) patch["system.conditions."+id+suf]=0;
  }
  if(Object.keys(patch).length) await a.update(patch);
  if(clear.length) await remove(a,e=>e.status?.some(k=>clear.includes(k)));
  return plus;
}
export async function charge(a,amount) {
  const old=num(flags(a).cryptek?.nodalSpent);
  const next=Math.max(0,old-amount);
  if (next!==old) await a.update({"flags.warhammer-dbc.cryptek.nodalSpent":next});
  return old-next;
}
export async function harm(a,from,label,formula,pen,props={}) {
  const rawDamage=await dice(formula);
  const {applyDamageToActor}=await import("../combat/damage.mjs");
  const result=await applyDamageToActor(a,{rawDamage,penetration:pen,damageType:"energy",hitLocation:"Торс",
    attackerName:from?.name||label,attackerTokenUuid:from?tokenOf(from)?.document?.uuid:null,attackerUuid:from?.uuid,weaponName:label,...props});
  return {rawDamage,net:result?.netDamage,blocked:result?.blocked,overloaded:result?.overloaded};
}
export function arm(a) {
  return a.items?.find(i=>i.type==="weapon" && i.system.equipped) || a.items?.find(i=>i.type==="weapon");
}
export async function jam(a,on=true) {
  const w=arm(a);
  if (w) await w.update({"flags.warhammer-dbc.seized":on});
  return w?.name;
}
export async function afterScene(a) {
  const t=await test(a,"I"), gain=t.success?0:await dice("1d5");
  if(gain) await a.update({"flags.warhammer-dbc.necron.destroyer":Math.min(100,num(flags(a).necron?.destroyer)+gain)});
  await story(a,"Инжектор · проверка I",[t.roll+" / "+t.threshold,"Помрачение +"+gain]);
}
export async function expire(combat,ending=false,actors=people()) {
  const now=globalThis.game?.time?.worldTime||0;
  for (const a of actors) {
    const due=effectsOf(a).filter(e=>isDue(e,combat,ending,now));
    if (!due.length) continue;
    await remove(a,e=>isDue(e,combat,ending,now));
    for(const row of due) {
      if(row.detonate&&!ending)await (await import("./utilities.mjs")).detonate(a,row);
      if(row.close && row.process) {
        const item=await fromUuid(row.process);
        if(item?.isOwner && item.system.sustained) await item.update({"system.sustained":false});
      }
      if(row.after==="injector") await afterScene(a);
    }
  }
}
export async function tickEffects(c,previous,active) {
  const stamp=c.id+"."+c.round+"."+c.turn;
  for(const [a,end] of [[previous,true],[active,false]]) {
    if(!a?.isOwner) continue;
    if(!end && effectsOf(a).some(e=>e.infect))await (await import("./passives.mjs")).spread(a);
    if(end && flags(a).realm?.seals>=4)await (await import("./realm.mjs")).chains(a);
    if(!end && modifier(a,"apotheosis")) {
      if(a.type==="vehicle")await restore(a,await dice("2d5"));
      else if(a.system.wounds?.value<=0&&(a.system.race==="necron"||flags(a).controller||has(a,/Каноптек|Canoptek/i))&&!flags(a).necron?.destroyed){
        await restore(a,Math.ceil(a.system.wounds.max/2)-a.system.wounds.value,["prone","unconscious"],num(a.system.wounds.critical));
        if(a.combatant?.isOwner&&a.combatant.defeated)await a.combatant.update({defeated:false});
      }
    }
    for(const e of [...effectsOf(a)]) {
      if (end && e.save && e.lastEnd!==stamp) {
        if (e.third && (c.round-e.round+1)%3!==0 && !a.hasPlayerOwner && num(a.system.threat)<8) continue;
        const r=await test(a,e.save[0],e.save[1]);
        if(r.success) await remove(a,row=>row.key===e.key);
        else await serial(a,()=>a.update({"flags.warhammer-dbc.aeternumEffects":effectsOf(a).map(v=>v.key===e.key?{...v,lastEnd:stamp}:v)}));
        await story(a,e.label,[r.roll+" / "+r.threshold,r.success?"Эффект снят":"Действие продолжается"]);
      } else if(!end && e.tick && e.lastStart!==stamp) {
        await serial(a,()=>a.update({"flags.warhammer-dbc.aeternumEffects":effectsOf(a).map(v=>v.key===e.key?{...v,lastStart:stamp}:v)}));
        if (e.tick.daemonOnly && !["daemon","demonPrince"].includes(a.type)&&!has(a,/Daemonic|Демоническ/i))continue;
        if(e.point&&await (await import("./fields.mjs")).atStart(a,e))continue;
        if (!e.point && e.tick.inner && distance(a,canvas.tokens?.get(e.tick.center))>e.tick.inner)continue;
        if(e.tick.heal) await restore(a,await dice(e.tick.heal));
        if(e.tick.dmg) await harm(a,null,e.label,...e.tick.dmg);
        if(e.point?.id==="noctilith_25"&&e.tick.daemonOnly&&a.system.wounds&&a.system.wounds.value*2<a.system.wounds.max){
          await add(a,"banished","Изгнание · Абсолютный Нексус",{immobile:1,noReactions:1});
          if(a.combatant?.isOwner)await a.combatant.update({defeated:true});
        }
        if(e.tick.fatigue && a.system.fatigue) await a.update({"system.fatigue.value":num(a.system.fatigue.value)+e.tick.fatigue});
      }
    }
  }
}
const GM=()=>game.user?.isGM && (!game.users?.activeGM || game.users.activeGM.id===game.user.id);
export function installEffects({rememberRound,forgetCombat,finishReplay,installFields}) {
  let queue=Promise.resolve();
  const run=fn=>{queue=queue.then(fn).catch(e=>console.error("Liber Aeternum",e));};
  installFields(GM,run);
  const syncOwner=v=>{
    if(!GM()||!v.actor||!v.parent?.combatants)return;
    const c=v.parent;
    if(!flags(v.actor).controller&&!c.combatants.some(x=>flags(x.actor).controller===v.actor.uuid))return;
    run(async()=>{
      const updates=[];
      for(const row of c.combatants){
        const owner=flags(row.actor).controller;
        if(!owner||flags(row.actor).retired)continue;
        const leader=c.combatants.find(x=>x.actor?.uuid===owner&&!flags(x.actor).controller);
        if(leader?.initiative!=null&&row.initiative!==leader.initiative)updates.push({_id:row.id,initiative:leader.initiative});
      }
      if(updates.length)await c.updateEmbeddedDocuments("Combatant",updates,{aeternumInitiative:true});
    });
  };
  Hooks.on("createCombatant",syncOwner);
  Hooks.on("updateCombatant",(v,d,options)=>{if(!options?.aeternumInitiative&&"initiative" in d)syncOwner(v);});
  Hooks.on("updateItem",(item,d,options)=>{
    if(options?.aeternumUndo)return;
    if (item.type==="techPower" && d.system?.sustained===false && GM()) run(async()=>{
      if(flags(item).excess)await item.unsetFlag(NS,"excess");
      await release(item);
    });
  });
  Hooks.on("deleteItem",(item,options)=>{if(!options?.aeternumUndo&&item.type==="techPower" && GM())run(()=>release(item));});
  Hooks.on("updateCombat",(c,d,options)=>{
    if(options?.aeternumUndo)return;
    if(!GM() || !c.started || !("turn" in d || "round" in d)) return;
    const prev=c.combatants.get(c.previous?.combatantId)?.actor, active=c.combatant?.actor;
    run(async()=>{
      rememberRound(c);
      if(prev)await finishReplay(prev,c);
      await expire(c);
      await tickEffects(c,prev,active);
    });
  });
  Hooks.on("deleteCombat",c=>{
    run(()=>forgetCombat(c));
    if(!GM())return;
    const actors=[...new Set([...people().filter(a=>effectsOf(a).some(e=>e.combat===c.id)),...Array.from(c.combatants||[],v=>v.actor).filter(a=>a?.isOwner)])];
    run(async()=>{
      await expire(c,true,actors);
      for(const a of actors)if(flags(a).realm)await (await import("./realm.mjs")).endScene(a);
    });
  });
  Hooks.on("updateWorldTime",()=>{if(GM())run(async()=>{
    await expire(null);
    const {recover}=await import("./matrix-events.mjs");
    for(const a of people())if(flags(a).cryptek?.nodalSpent)await recover(a,game.time.worldTime);
  });});
}
export {modifier};
