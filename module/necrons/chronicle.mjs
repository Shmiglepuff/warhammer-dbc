import { NS,effectsOf } from "../constants/necrons/runtime.mjs";
import { tokenOf,num,flags,add,remove,story } from "./effects.mjs";
import {activeGM,prepareVault,draftRef,storeDraft,readDraft,dropDraft} from "./draft-store.mjs";
const clone=v=>v==null?null:structuredClone(v);
const snapshots=new Map();
const busy=new Set();
const skeys=["wounds","conditions","fatigue","injuries","limbs","lostLimbs","criticalEffects","structure","hullIntegrity","armorDamage","corruption","insanity"];
const phase=["phasePending","destroyed","evacuated","lastReanimation","reanimFails","rebuildDays","forcedReanimation"];
const more=["degradation","eternity","eternitySpent","haywire","activeProtocol","livingMetal"];
const f="flags."+NS+".";
const read=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,clone(obj?.[k])]));
function participant(v) {
  const token=v.token;
  return {actor:v.actor.uuid,token:token?.uuid,
    pos:token?{x:token.x,y:token.y,elevation:token.elevation,rotation:token.rotation}:null,
    cid:v.id,defeated:!!v.defeated,initiative:v.initiative,budget:clone(flags(v).turnBudget),
    disposition:token?.disposition};
}
function snapshot(a,c,full) {
  const system=read(a._source?.system||a.system,full?[...skeys,"fate","psyker","voidShields"]:skeys);
  const items=full?Array.from(a.items||[],i=>({id:i.id,source:i.toObject?.(),values:read(i._source?.system,["sustained","isSustained","manifestedEPR","magazineCur","quantity","overloaded","currentRating","jammed","charges"])})):[];
  return {combat:c.id,round:c.round,actor:a.uuid,system,items,phase:read(flags(a).necron,full?[...phase,...more]:phase),
    effects:clone(effectsOf(a)),extra:read(flags(a),full?["necronScars","cryptek","shard","realm","regenSuppressed"]:["necronScars","regenSuppressed"]),
    statuses:Array.from(a.statuses||[])};
}
const key=(a,c)=>c?.id+"/"+a?.uuid;
export function remember(a,c=game.combat) {
  if(!a?.isOwner||!c?.started||busy.has(c.id))return;
  const members=Array.from(c.combatants).filter(v=>v.actor?.uuid===a.uuid).map(participant);
  snapshots.set(key(a,c),{...snapshot(a,c,false),members});
}
export function rememberRound(c){
  if(!c?.started||busy.has(c.id))return;
  for(const v of c.combatants)if(v.actor?.isOwner&&snapshots.get(key(v.actor,c))?.round!==c.round)remember(v.actor,c);
}
export function hasRecord(a){return snapshots.has(key(a,game.combat));}
export function pendingDraft(){return globalThis.game?.user?.isGM?draftRef(game.combat):null;}
export async function forgetCombat(c){
  for(const [k,e]of snapshots)if(e.combat===c.id)snapshots.delete(k);
  const ref=draftRef(c);
  if(!ref||!activeGM()||busy.has(c.id))return;
  const {entry}=await readDraft(c,ref);
  await entry.delete();
}
export async function prepareDraft(){
  const c=game.combat;
  if(!activeGM()||!c?.started||draftRef(c)||busy.has(c.id)||!c.combatants.some(v=>v.actor?.isOwner))
    throw Error("Активному ведущему нужен начатый бой с участниками без другого черновика.");
  await prepareVault();
  return {id:c.id,round:c.round};
}
export function captureDraft(a,c){
  const actors=new Map(), participants=[];
  for(const v of c.combatants)if(v.actor?.isOwner) {
    if(!actors.has(v.actor.uuid))actors.set(v.actor.uuid,snapshot(v.actor,c,true));
    participants.push(participant(v));
  }
  return {version:1,combat:c.id,round:c.round,turn:c.turn,actors:[...actors.values()],participants,
    caster:a.uuid,disposition:tokenOf(a)?.document?.disposition??participants.find(v=>v.actor===a.uuid)?.disposition};
}
export async function beginDraft(a,expected){
  const c=game.combat;
  if(!activeGM()||!c?.started||draftRef(c)||busy.has(c.id)||
    (expected && (expected.id!==c.id||expected.round!==c.round)))throw Error("Бой или черновик изменился.");
  busy.add(c.id);
  try {
    const record=captureDraft(a,c);
    if(!record.actors.length)throw Error("В бою нет доступных участников.");
    await storeDraft(c,record);
  } finally {busy.delete(c.id);}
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
}
function validateParticipants(c,members) {
  return members.map(b=>{
    const v=c.combatants.get(b.cid);
    if(!v?.isOwner||v.actor?.uuid!==b.actor||!v.actor?.isOwner||
      (b.token && (!v.token?.isOwner||v.token.uuid!==b.token)))
      throw Error("Участник удалён или заменён. Запись сохранена.");
    return {v,b};
  });
}
async function recoverParticipants(rows,full) {
  for(const {v,b} of rows){
    if(b.pos)await v.token.update(b.pos,{animate:false,aeternumUndo:true});
    const up={defeated:b.defeated};
    if(full){up.initiative=b.initiative;up[f+"turnBudget"]=b.budget;}
    await v.update(up,{aeternumInitiative:true,aeternumUndo:true});
  }
}
export async function rewind(a) {
  const c=game.combat,k=key(a,c),b=snapshots.get(k);
  if(!b)throw Error("Нет записи в текущем бою.");
  const members=validateParticipants(c,b.members);
  await recover(a,b,false);
  await recoverParticipants(members,false);
  snapshots.delete(k);
}
function inventoryChanges(a,b) {
  const restore=b.items.filter(i=>!a.items.get(i.id)).map(i=>i.source);
  const old=new Set(b.items.map(i=>i.id));
  const remove=Array.from(a.items).filter(i=>!old.has(i.id)).map(i=>i.id);
  if(restore.some(i=>!i?._id))throw Error("Нельзя восстановить предмет. Черновик сохранён.");
  return {restore,remove};
}
export async function resolveDraft(commit) {
  const c=game.combat,ref=pendingDraft();
  if(!activeGM()||!ref||busy.has(c.id))throw Error("Нет доступного чернового раунда.");
  busy.add(c.id);
  try {
    const {record:old,entry}=await readDraft(c,ref);
    if(commit){
      await dropDraft(c,ref,entry);
      return story(null,"Линия времени",["Исход раунда закреплён."]);
    }
    const members=validateParticipants(c,old.participants);
    const actors=new Map(members.map(({v})=>[v.actor.uuid,v.actor]));
    const rows=old.actors.map(b=>{
      const a=actors.get(b.actor);
      if(!a)throw Error("Актёр недоступен. Черновик сохранён.");
      return {a,b,...inventoryChanges(a,b)};
    });
    const restore=rows.reduce((n,x)=>n+x.restore.length,0),remove=rows.reduce((n,x)=>n+x.remove.length,0);
    if((restore||remove) && !await foundry.applications.api.DialogV2.confirm({
      window:{title:"Вернуть состав инвентаря?"},rejectClose:false,
      content:"<p>Восстановить утраченных предметов — "+restore+". Удалить предметов, появившихся в черновике, — "+remove+". При отказе весь откат будет отменён.</p>"
    }))return;
    if(game.combat?.id!==c.id || draftRef(c)!==ref||!activeGM())throw Error("Бой или черновик изменился.");
    validateParticipants(c,old.participants);
    for(const row of rows){
      const diff=inventoryChanges(row.a,row.b);
      if(JSON.stringify(diff)!==JSON.stringify({restore:row.restore,remove:row.remove}))throw Error("Инвентарь изменился. Повторите откат.");
    }
    for(const {a,b,restore,remove}of rows){
      if(restore.length)await a.createEmbeddedDocuments("Item",restore,{keepId:true,keepEmbeddedIds:true,aeternumUndo:true});
      if(remove.length)await a.deleteEmbeddedDocuments("Item",remove,{aeternumUndo:true});
      await recover(a,b,true);
    }
    await recoverParticipants(members,true);
    const allies=new Set();
    for(const {v,b}of members){
      if(b.actor!==old.caster&&(old.disposition==null||b.disposition!==old.disposition))continue;
      if(b.initiative!=null)await v.update({initiative:num(b.initiative)+20},{aeternumInitiative:true,aeternumUndo:true});
      allies.add(b.actor);
    }
    for(const id of allies)await add(actors.get(id),"timeReplay","Память о черновом раунде",{all:15},0,{replay:c.id,combat:c.id,round:old.round});
    await c.update({round:old.round,turn:0},{aeternumUndo:true});
    await dropDraft(c,ref,entry);
    await story(null,"Повтор раунда",["Участников восстановлено "+members.length,"Союзников с +20 к инициативе и +15 в первом ходу "+allies.size]);
  } finally {busy.delete(c.id);}
}
export async function finishReplay(a,c) {
  if(!a?.isOwner||!effectsOf(a).some(e=>e.replay===c.id))return;
  await remove(a,e=>e.replay===c.id);
}
