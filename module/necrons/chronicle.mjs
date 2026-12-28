import { NS,effectsOf } from "../constants/necrons/runtime.mjs";
import { tokenOf,num,flags,add,remove,story } from "./effects.mjs";
const clone=v=>v==null?null:structuredClone(v);
const snapshots=new Map();
let draft=null,replaying=false;
const skeys=["wounds","conditions","fatigue","injuries","limbs","lostLimbs","criticalEffects","structure","hullIntegrity","armorDamage","corruption","insanity"];
const phase=["phasePending","destroyed","evacuated","lastReanimation","reanimFails","rebuildDays","forcedReanimation"];
const more=["degradation","eternity","eternitySpent","haywire","activeProtocol","livingMetal"];
const f="flags."+NS+".";
const read=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,clone(obj?.[k])]));
function snapshot(a,c,full,v) {
  const token=v?.token||tokenOf(a)?.document;
  const system=read(a._source?.system||a.system,full?[...skeys,"fate","psyker","voidShields"]:skeys);
  const items=full?Array.from(a.items||[],i=>({id:i.id,values:read(i._source?.system,["sustained","isSustained","manifestedEPR","magazineCur","quantity","overloaded","currentRating","jammed","charges"])})):[];
  return {combat:c.id,round:c.round,actor:a.uuid,system,items,phase:read(flags(a).necron,full?[...phase,...more]:phase),
    effects:clone(effectsOf(a)),extra:read(flags(a),full?["necronScars","cryptek","shard","realm","regenSuppressed"]:["necronScars","regenSuppressed"]),
    token:token?.uuid,pos:token?{x:token.x,y:token.y,elevation:token.elevation,rotation:token.rotation}:null,
    cid:v?.id,defeated:!!v?.defeated,initiative:v?.initiative,budget:clone(flags(v).turnBudget),
    disposition:token?.disposition,statuses:Array.from(a.statuses||[])};
}
export function remember(a,c=game.combat) {
  if(!a?.isOwner||!c?.started||replaying)return;
  snapshots.set(a.uuid,snapshot(a,c,false,c.combatants.find(v=>v.actor?.uuid===a.uuid)));
}
export function rememberRound(c){
  if(replaying||!c?.started)return;
  for(const v of c.combatants)if(v.actor?.isOwner){
    const prev=snapshots.get(v.actor.uuid);
    if(prev?.combat!==c.id||prev.round!==c.round)remember(v.actor,c);
  }
}
export function hasRecord(a){const prev=snapshots.get(a?.uuid);return !!prev&&prev.combat===game.combat?.id;}
export function pendingDraft(){return draft?.combat===globalThis.game?.combat?.id?draft:null;}
export function forgetCombat(c){
  for(const [k,e]of snapshots)if(e.combat===c.id)snapshots.delete(k);
  if(draft?.combat===c.id)draft=null;
}
export function beginDraft(a) {
  const c=game.combat;
  if(!game.user.isGM||!c?.started||draft)throw Error("Нужен запущенный бой без другого черновика.");
  const actors=new Map();
  for(const v of c.combatants)if(v.actor?.isOwner)actors.set(v.actor.uuid,snapshot(v.actor,c,true,v));
  draft={combat:c.id,round:c.round,turn:c.turn,actors,caster:a.uuid,disposition:tokenOf(a)?.document?.disposition};
}
function writeBack(update,old,prior,prefix) {
  for(const [k,v]of Object.entries(old)){
    if(v!=null)update[prefix+k]=clone(v);
    else if(prior?.[k]!=null)update[prefix+"-="+k]=null;
  }
}
async function recover(a,b,full) {
  const patch={};
  for(const [k,val] of Object.entries(b.system))if(val!=null)patch["system."+k]=val;
  writeBack(patch,b.phase,flags(a).necron,f+"necron.");
  writeBack(patch,b.extra,flags(a),f);
  const kept=effectsOf(a).filter(e=>e.key.startsWith("use.") || e.operation);
  patch[f+"aeternumEffects"]=[...b.effects.filter(e=>!kept.some(k=>k.key===e.key)),...kept];
  await a.update(patch);
  for(const id of ["dead","unconscious","prone","stunned","blinded","deafened","burning","bleeding","paralyzed"]) {
    if(!CONFIG.statusEffects?.some(s=>s.id===id))continue;
    const restore=b.statuses.includes(id);
    if(a.statuses.has(id)!==restore)await a.toggleStatusEffect(id,{active:restore});
  }
  if(full) {
    const changes=[];
    for(const entry of b.items){
      const item=a.items.get(entry.id);
      if(!item)continue;
      const diff={_id:item.id};
      for(const [k,v]of Object.entries(entry.values))if(v!=null&&item._source.system[k]!==v)diff["system."+k]=v;
      if(Object.keys(diff).length>1)changes.push(diff);
    }
    if(changes.length)await a.updateEmbeddedDocuments("Item",changes);
  }
  const tok=b.token?await fromUuid(b.token):null;
  if(tok?.isOwner&&b.pos)await tok.update(b.pos,{animate:false,aeternumUndo:true});
  const v=game.combat?.combatants?.get(b.cid);
  if(v?.isOwner){
    const up={defeated:b.defeated};
    if(full){up.initiative=b.initiative;up[f+"turnBudget"]=b.budget;}
    await v.update(up);
  }
}
export async function rewind(a,full=false) {
  const records=full?draft?.actors:snapshots;
  const b=records?.get(a.uuid);
  if(!b||b.combat!==game.combat?.id){if(full)return;throw Error("Нет записи в текущем бою.");}
  await recover(a,b,full);records.delete(a.uuid);
}
export async function resolveDraft(commit) {
  if(!game.user.isGM||!pendingDraft()||replaying)throw Error("Нет доступного чернового раунда.");
  const c=game.combat,old=draft;
  if(commit){draft=null;return story(null,"Линия времени",["Исход раунда закреплён."]);}
  const rows=await Promise.all([...draft.actors.values()].map(async b=>({b,a:await fromUuid(b.actor)})));
  if(rows.some(x=>!x.a?.isOwner))throw Error("Участник удалён или недоступен. Черновик сохранён.");
  replaying=true;
  try {
    for(const {a,b}of rows)await recover(a,b,true);
    const allies=rows.filter(({a,b})=>a.uuid===old.caster || (old.disposition!=null&&b.disposition===old.disposition));
    for(const {a,b}of allies){
      const v=c.combatants.get(b.cid);
      if(v&&b.initiative!=null)await v.update({initiative:num(b.initiative)+20});
      await add(a,"timeReplay","Память о черновом раунде",{all:15},0,{replay:c.id,combat:c.id,round:old.round});
    }
    await c.update({round:old.round,turn:0},{aeternumUndo:true});
    draft=null;
    await story(null,"Повтор раунда",["Участников восстановлено "+rows.length,"Союзников с +20 к инициативе и +15 в первом ходу "+allies.length]);
  } finally {replaying=false;}
}
export async function finishReplay(a,c) {
  if(!a?.isOwner||!effectsOf(a).some(e=>e.replay===c.id))return;
  await remove(a,e=>e.replay===c.id);
}
