import { add,remove,charge,restore,dice,story,distance,tokenOf,harm,test,num,flags } from "./effects.mjs";
import { effectsOf } from "../constants/necrons/runtime.mjs";
const names={
  "technomancy_9": "Аксиома Усталости Сплава",
  "technomancy_14": "Ноосферный Поводок",
  "technomancy_17": "Пожирание Металла",
  "chronomancy_5": "Эхо Промаха",
  "plasmancy_4": "Перегрузка Контура",
  "plasmancy_8": "Фокусирующая Призма",
  "psychomancy_23": "Вирусный Кошмар",
  "geomancy_17": "Аксиома Невесомой Фазы",
  "noctilith_15": "Отдача Завесы"
};
export const knows=(a,id)=>!!a?.items?.some(x=>x.type==="techPower" && (flags(x).cryptekPower===id || x.name.split(" / ")[0]===names[id]));
const resolve=id=>id?globalThis.fromUuidSync?.(id):null;
export function threat(a) {
  return num(a?.system?.threat||flags(a).bestiary?.threat||flags(a).necron?.threat||flags(a).threat);
}
function round() {
  const c=globalThis.game?.combat;
  return c?.started?c.id+"."+c.round:"t"+Math.floor(num(game?.time?.worldTime)/5);
}
export async function reward(a,id,max=1,heal=false) {
  if(!a?.isOwner)return;
  const stamp=round(), key="reward."+id;
  const count=effectsOf(a).find(e=>e.key===key && e.stamp===stamp)?.count||0;
  if(count>=max)return;
  await add(a,key,names[id],{},1,{stamp,count:count+1});
  const refunded=await charge(a,1);
  const hp=heal&&!count?await restore(a,await dice("1d5")):0;
  await story(a,names[id],["Заряд +"+refunded,heal?"Раны +"+hp:"",String(count+1)+" / "+max]);
}
export function controller(a) {
  return flags(a).retired?null:resolve(flags(a).controller);
}
export function corrodedHit(a,t,d) {
  const caster=controller(a)||a;
  if(!knows(caster,"technomancy_9")||d.unsoakable || !(effectsOf(t).some(e=>e.key==="technomancy_7"||e.key==="sabotage")||
    t.system?.conditions?.corroded||Object.values(flags(t).necronScars||{}).some(e=>e.loss>0)))return d;
  return {...d,penetration:num(d.penetration)+3,rawDamage:num(d.rawDamage)+Math.floor(num(caster.system.characteristics?.int?.bonus)/2),
    ...(d.basePenetration!=null?{basePenetration:num(d.basePenetration)+3}:{})};
}
export async function canoptekHit(a,t,armor) {
  const master=controller(a);
  if(master && knows(master,"technomancy_17") && (t.type==="vehicle"||armor>0&&threat(t)>=2))await reward(master,"technomancy_17",3,true);
}
export async function echo(caster,t,enemy) {
  if(!knows(caster,"chronomancy_5"))return;
  await reward(caster,"chronomancy_5",2);
  if(t?.isOwner && enemy?.uuid)await add(t,"echo",names.chronomancy_5,{},0,{against:enemy.uuid});
}
export async function shieldEcho(a,enemy) {
  if(threat(enemy)<2)return;
  const origin=effectsOf(a).filter(e=>e.mods?.shield).sort((a,b)=>b.mods.shield-a.mods.shield)[0]?.origin;
  if(origin)await echo(resolve(origin),a,enemy);
}
export async function backlash(a,t,c) {
  if(!t?.isOwner || !knows(a,"noctilith_15"))return;
  const {getPhenomenon}=await import("../constants/psyker-tables.mjs");
  const val=await dice("1d100+25");
  const desc=getPhenomenon(val,t.system.psyker?.rating||1);
  await harm(t,a,names.noctilith_15,"2d10+"+c,0,{ignoreArmor:true});
  await story(t,names.noctilith_15,["Феномен "+val,desc?.label||desc?.name||desc?.title||"",desc?.effect||desc?.text||desc?.description||""]);
  await reward(a,"noctilith_15");
}
export async function failedPsy(a) {
  const seen=new Set();
  for(const e of effectsOf(a)) {
    if(!e.zoneNoctilith||!e.origin||seen.has(e.origin))continue;
    const caster=resolve(e.origin),d=distance(a,caster);
    if(caster && caster!==a && d!=null&&d<=40 && tokenOf(caster)?.document?.disposition!==tokenOf(a)?.document?.disposition){
      seen.add(e.origin);await backlash(caster,a,e.zoneNoctilith);
    }
  }
}
export async function spread(a) {
  const tok=tokenOf(a);
  const source=effectsOf(a).find(e=>e.infect && !e.generation);
  if(!source || !tok||effectsOf(a).some(e=>e.key==="carrier"&&e.stamp===round()))return;
  const list=Array.from(canvas.tokens?.placeables||[]).filter(v=>v.actor?.isOwner&&v.actor!==a&&v.document.disposition===tok.document.disposition&&
    distance(v,tok)!=null&&distance(v,tok)<=8&&!effectsOf(v.actor).some(e=>e.key===source.key)).sort((x,y)=>distance(x,tok)-distance(y,tok));
  if(!list.length)return;
  await add(a,"carrier",names.psychomancy_23,{},1,{stamp:round()});
  const neighbors=[...new Set(list.map(t=>t.actor))].slice(0,2);
  for(const t of neighbors){
    const [key,mod]=source.infect;
    const save=await test(t,key,mod+10);
    if(!save.success)await add(t,source.key,source.label,source.mods,0,{...source,generation:1,infect:null});
    await story(t,names.psychomancy_23,[key+" "+save.roll+" / "+save.threshold,save.success?"Сопротивление":source.label]);
  }
}
export async function freeStep(a,item) {
  if(!knows(a,"geomancy_17") || effectsOf(a).some(e=>e.key==="freeStep"))return false;
  const {findPower}=await import("../constants/necrons/power-plans.mjs");
  return findPower(item)?.id==="geomancy_13";
}
export async function consumeEcho(a,targets) {
  const e=effectsOf(a).find(x=>x.key==="echo");
  if(!e||targets.length!==1||e.against!==(targets[0].actor||targets[0].document?.actor)?.uuid)return false;
  await remove(a,x=>x.key==="echo");
  return true;
}
