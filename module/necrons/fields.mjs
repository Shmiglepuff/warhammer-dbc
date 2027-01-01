import { NS,effectsOf } from "../constants/necrons/runtime.mjs";
import { findPower,plan } from "../constants/necrons/power-plans.mjs";
import { add,remove,flags,num,tokenOf,distance,people,harm,test,story } from "./effects.mjs";
import { knows } from "./passives.mjs";
export const fieldIds=new Set(["general_15","technomancy_25","chronomancy_8","plasmancy_5","plasmancy_18","plasmancy_25","psychomancy_15",
  "geomancy_8","geomancy_9","geomancy_12","geomancy_20","noctilith_1","noctilith_3","noctilith_4","noctilith_5","noctilith_6","noctilith_16","noctilith_20","noctilith_25"]);
const mobile=new Set(["technomancy_25","plasmancy_25","noctilith_1","noctilith_3","noctilith_25","geomancy_8"]);
const daemon=t=>["daemon","demonPrince"].includes(t.type)||t.items?.some(i=>/Daemonic|Демоническ/i.test(i.name));
export function describeZone(id,c,i,alt,base,t,ally){
  const mods={...base.mods},tick=base.tick?{...base.tick}:null;
  if(id==="noctilith_4"&&daemon(t))return {mods:{...mods,warpOff:1},tick:{dmg:["1d10",0,{}]}};
  if(id==="noctilith_4"&&!ally&&t.system.race!=="necron")Object.assign(mods,{wp:-15,fel:-15});
  if(id==="noctilith_5")Object.assign(mods,{noPush:1,breakSustain:ally?0:1});
  if(id==="noctilith_6"&&daemon(t))return {mods,tick:{dmg:["3d10+"+i,0,{ignoreArmor:true}],instability:30}};
  if(id==="noctilith_25"&&!daemon(t)&&t.system.race!=="necron")return {mods,tick:{apathy:true}};
  if(id==="geomancy_12")return {mods,tick:{...tick,pull:5}};
  if(id==="plasmancy_18"&&t.system.race==="necron")return {mods:ally?{energy:1,reload:1}:{},tick:null};
  if(id==="plasmancy_18"&&!ally)mods.hot=1;
  if(id==="technomancy_25")mods.fusion=i;
  if(id==="plasmancy_25")Object.assign(mods,{infiniteEnergy:1,solarWall:1});
  if(id==="noctilith_1"&&alt)return {mods:{fearSave:15,antiPsyTest:15,corruptionSave:15},tick:null};
  return {mods,tick};
}
export function geometry(a,ctx,s,deg,item) {
  if(!s.area||!fieldIds.has(ctx.p.id)||!game.user.isGM||ctx.choices.manualArea)return null;
  const anchor=ctx.center||tokenOf(a);
  if(!anchor?.center||!canvas.scene)return null;
  return {id:ctx.p.id,c:ctx.c,i:num(a.system.characteristics?.int?.bonus),alt:ctx.alt,deg,scene:canvas.scene.id,center:anchor.id,
    follow:mobile.has(ctx.p.id),x:anchor.center.x,y:anchor.center.y,z:anchor.document.elevation,r:s.area,owner:a.uuid,item:item.uuid};
}
export const fieldKey=z=>"area."+z.id+"."+z.owner;
function anchor(z){
  return (z.follow?canvas.tokens?.get(z.center):null)||{center:{x:z.x,y:z.y},document:{elevation:z.z}};
}
function isAlly(a,t){return t.actor===a||tokenOf(a)?.document?.disposition===t.document.disposition;}
export function inZone(z,t){
  const d=distance(anchor(z),t);
  return d!=null&&d<=z.r;
}
const _sceneFieldCache = { sceneId: "", hasFields: true, dirty: true };
export function invalidateFieldCache() { _sceneFieldCache.dirty = true; }

export async function registerField(a,z,item) {
  if(!z)return;
  _sceneFieldCache.dirty = true;
  await add(a,"field."+z.id,item.name,{},0,{field:z,origin:a.uuid,process:item.system.sustained?item.uuid:null});
}
export async function stripField(key){
  _sceneFieldCache.dirty = true;
  for(const a of people())if(effectsOf(a).some(x=>x.zone===key))await remove(a,x=>x.zone===key);
}
export async function refreshFields(changed=null) {
  const sceneId = globalThis.canvas?.scene?.id || "";
  if (!sceneId) return;
  if (!_sceneFieldCache.dirty && _sceneFieldCache.sceneId === sceneId && !_sceneFieldCache.hasFields) return;
  const tokens=Array.from(globalThis.canvas?.tokens?.placeables||[]);
  const sources=[...new Set([...tokens.map(t=>t.actor).filter(a=>a?.isOwner),...Array.from(game.actors||[]).filter(a=>effectsOf(a).some(x=>x.field?.scene===sceneId))])];
  let activeFieldCount = 0;
  for(const a of sources)for(const e of effectsOf(a)) {
    const z=e.field;
    if(!z||z.scene!==sceneId||a.uuid!==z.owner)continue;
    const item=a.items?.find(i=>i.uuid===z.item),p=findPower(item);
    if(!p||p.id!==z.id||!fieldIds.has(z.id))continue;
    activeFieldCount++;
    const s=plan(z.id,z.c,z.i,z.deg,z.alt);
    const key=fieldKey(z);
    for(const tok of tokens){
      const t=tok.actor;
      if(!t?.isOwner || changed && changed!==tok.id && changed!==z.center && a!==canvas.tokens.get(changed)?.actor)continue;
      const prev=effectsOf(t).find(v=>v.zone===key);
      const ally=isAlly(a,tok);
      const ok=inZone(z,tok)&&!(s.enemy&&ally||s.friend&&!ally||s.organic&&(t.system.race==="necron"||daemon(t)||t.type==="vehicle"));
      if(!!prev===ok)continue;
      if(prev)await remove(t,x=>x.zone===key);
      if(z.id==="plasmancy_5"&&changed && s.tick?.dmg)await harm(t,a,p.name,...s.tick.dmg);
      if(!ok)continue;
      const {mods,tick}=describeZone(z.id,z.c,z.i,z.alt,s,t,ally);
      if(mods.breakSustain||s.dispel){
        const updates=t.items.filter(i=>i.type==="psychicPower"&&i.system.isSustained&&(mods.breakSustain||num(i.system.manifestedEPR)<=s.dispel)).map(i=>({_id:i.id,"system.isSustained":false}));
        if(updates.length)await t.updateEmbeddedDocuments("Item",updates);
      }
      await add(t,key,p.name,mods,0,{zone:key,origin:a.uuid,process:e.process,tick,point:z,zoneNoctilith:z.id.startsWith("noctilith_")?z.c:0,harmful:!ally});
    }
  }
  _sceneFieldCache.sceneId = sceneId;
  _sceneFieldCache.hasFields = activeFieldCount > 0;
  _sceneFieldCache.dirty = false;
}
export async function starAction(a,t,collapse=false){
  const origin=effectsOf(a).find(e=>e.field?.id==="plasmancy_25");
  const z=origin?.field,source=origin?.process?await fromUuid(origin.process):null;
  if(!a.isOwner||!z||z.scene!==canvas.scene.id||!source?.system.sustained)throw Error("Для действия нужна активная микрозвезда.");
  if(!collapse&&effectsOf(a).some(v=>v.key==="eruption"))throw Error("Протуберанец уже использован в этом раунде.");
  const center=anchor(z);
  const ts=collapse?[...new Set(canvas.tokens.placeables.filter(v=>v.actor&&inZone({...z,r:12},v)).map(v=>v.actor))]:[t];
  if(!collapse&&(t===a||!tokenOf(t)||!inZone(z,tokenOf(t))))throw Error("Отметьте цель внутри ауры.");
  if(ts.some(x=>!x?.isOwner))throw Error("Разрешить урон по этим целям должен ведущий.");
  const title=collapse?"Коллапс микрозвезды":"Протуберанец";
  if(collapse){
    if(!center?.center||!await foundry.applications.api.DialogV2.confirm({window:{title},content:"Вы завершите процесс и нанесёте урон всем в 12 м. Целей в области "+ts.length+".",rejectClose:false}))return;
    await source.update({"system.sustained":false});
    await remove(a,e=>e.key===origin.key);
  }else await add(a,"eruption","Протуберанец использован",{},1);
  const report=[];
  for(const target of ts){
    const res=await harm(target,a,title,collapse?"8d10+"+(4*z.c):"4d10+"+z.i,collapse?20:14,
      {melta:true,...(collapse?{wreckerRating:8,blastRating:12}:{})});
    report.push(target.name+" · "+res.rawDamage+" до поглощения");
  }
  await story(a,title,report);
}
export async function atStart(a,e) {
  const z=e.point;
  if(!z||z.scene!==canvas?.scene?.id)return false;
  const tok=tokenOf(a),point=anchor(z);
  if(!tok||!inZone(z,tok))return true;
  if(e.tick.pull && !knows(a,"geomancy_17") && !(await test(a,"S",-25)).success) {
    const dist=distance(tok,point);
    if(dist>0){
      const ratio=Math.min(1,e.tick.pull/dist);
      await tok.document.update({x:Math.round(tok.document.x+(point.center.x-tok.center.x)*ratio),y:Math.round(tok.document.y+(point.center.y-tok.center.y)*ratio)},{animate:false});
    }
  }
  if(e.tick.apathy && !(await test(a,"W",-30)).success)await add(a,"apathy",e.label,{half:1},1);
  if(e.tick.instability && !(await test(a,"W",-e.tick.instability)).success)await add(a,"unstable","Нестабильность · тест провален",{},1);
  if(e.tick.inner&&distance(tok,point)>e.tick.inner)return true;
  return false;
}
export function installFields(isGM,run){
  Hooks.on("updateActor",(_a,d)=>{
    if(d?.flags?.[NS]?.aeternumEffects!==undefined) _sceneFieldCache.dirty = true;
  });
  Hooks.on("updateToken",(t,d,options)=>{
    if(options?.aeternumUndo)return;
    if(!isGM()||t.parent!==canvas.scene||!["x","y","elevation","disposition"].some(k=>k in d))return;
    if(!_sceneFieldCache.dirty && _sceneFieldCache.sceneId===canvas.scene?.id && !_sceneFieldCache.hasFields) return;
    run(()=>refreshFields(t.id));
  });
  Hooks.on("createToken",t=>{
    if(!isGM()||t.parent!==canvas.scene) return;
    if(effectsOf(t.actor).some(e=>e.field)) _sceneFieldCache.dirty = true;
    if(!_sceneFieldCache.dirty && _sceneFieldCache.sceneId===canvas.scene?.id && !_sceneFieldCache.hasFields) return;
    run(()=>refreshFields(t.id));
  });
  Hooks.on("canvasReady",()=>{
    _sceneFieldCache.dirty = true;
    if(isGM())run(()=>refreshFields());
  });
  Hooks.on("deleteToken",t=>{
    if(!isGM()||t.parent!==canvas.scene||!t.actor?.isOwner)return;
    const a=t.actor;
    if(!effectsOf(a).some(e=>e.zone||e.field)) return;
    _sceneFieldCache.dirty = true;
    run(async()=>{
      if(a.getActiveTokens().some(tok=>tok.id!==t.id))return;
      if(effectsOf(a).some(e=>e.zone||e.field))await remove(a,e=>e.point?.scene===t.parent.id||e.field?.scene===t.parent.id);
    });
  });
}
export async function placeWall(a,z,mode=0) {
  const tok=tokenOf(a),scene=globalThis.canvas?.scene;
  if(!tok||!scene?.isOwner||!z?.center)throw Error("Нужны токен и права на сцену.");
  const length=Math.round(5*scene.grid.size/(scene.grid.distance||1));
  const {x,y}=z.center,half=length/2;
  const x1=tok.center.x-x,y1=tok.center.y-y,rad=Math.atan2(y1,x1)+Math.PI/2;
  const coords=[x-half*Math.cos(rad),y-half*Math.sin(rad),x+half*Math.cos(rad),y+half*Math.sin(rad)].map(Math.round);
  const [wall]=await scene.createEmbeddedDocuments("Wall",[{c:coords,flags:{[NS]:{summoner:a.uuid,armor:mode?14:12,created:true}}}]);
  return wall.id;
}
export const ownWalls=a=>Array.from(globalThis.canvas?.scene?.walls||[]).filter(w=>flags(w).created&&flags(w).summoner===a.uuid);
export async function dismissWall(a,id) {
  const wall=ownWalls(a).find(w=>w.id===id);
  if(!wall?.isOwner||!a.isOwner)throw Error("Недоступная стена.");
  await wall.delete();
}
