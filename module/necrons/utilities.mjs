import { NS,effectsOf,modifier } from "../constants/necrons/runtime.mjs";
import { findPower } from "../constants/necrons/power-plans.mjs";
import { computeMaxNodalCharges } from "../constants/necrons/core.mjs";
import { reserve } from "./matrix-events.mjs";
import { tokenOf,add,remove,release,num,flags,distance,story,has } from "./effects.mjs";
const f="flags."+NS+".";
const check=(ok,message)=>{if(!ok)throw Error(message);};
export const pocketItems=a=>a.items.filter(i=>["gear","ammo","weapon","tool","drug","armor","shield","forcefield","weaponMod"].includes(i.type));
export const mass=i=>Math.max(0,num(i.system.weight))*Math.max(1,num(i.system.quantity));
export function pocketState(a) {
  const box=flags(a).cryptek?.pocket;
  const items=pocketItems(a).filter(i=>flags(i).stowed);
  return {max:num(box?.max),slots:num(box?.slots),used:items.reduce((sum,i)=>sum+mass(i),0),count:items.length,items};
}
export async function storeItem(a,id) {
  const item=pocketItems(a).find(x=>x.id===id);
  check(a.isOwner&&item,"Выберите предмет.");
  const pocket=pocketState(a),stowed=!!flags(item).stowed;
  if(!stowed){
    check(!item.system.equipped&&!item.system.installed,"Сначала снимите предмет.");
    check(pocket.slots>pocket.count&&pocket.used+mass(item)<=pocket.max,"Не хватает ячеек или превышен лимит массы.");
  }
  await item.setFlag(NS,"stowed",!stowed);
  return story(a,"Тессеракт-склад",[item.name,stowed?"Извлечено":"Помещено в карман",mass(item)+" кг"]);
}
export const availableGlyphs=a=>a.items.filter(i=>i.type==="techPower"&&findPower(i)&&findPower(i).id!=="general_22"&&findPower(i).tag!=="axiom"&&findPower(i).cr<=5);
export function beforeUtility(a,p,c,choices,selected) {
  if(p.id==="general_22") {
    const glyph=availableGlyphs(a).find(i=>i.id===choices.glyph);
    check(glyph&&findPower(glyph).cr<=(c>=5?5:4),"В Кодексе выберите изученную силу для глифа.");
    check(!glyph.system.sustained,"В глиф нельзя поместить уже активную силу.");
    check(effectsOf(a).filter(e=>e.glyph).length<(has(a,/Архитектор Глифов|Glyph Architect/i)?2:1),"Достигнут лимит глифов.");
  }
  if(p.id==="geomancy_1"&&choices.raiseWall)check(game.user.isGM&&selected?.center,"Ведущий должен выбрать точку стены на сцене.");
  if(p.id==="geomancy_23"){
    const dest=canvas.tokens?.get(choices.destination)||selected;
    const d=distance(a,dest);
    check(dest?.visible&&d!=null&&d<=80&&d>0,"Для врат нужна видимая метка назначения в пределах 80 м.");
  }
}
function endPoint(t){return {x:t.center.x,y:t.center.y,z:num(t.document.elevation)};}
function marker(p){return {center:{x:p.x,y:p.y},document:{elevation:p.z}};}
export async function useUtility(a,item,ctx,s,log){
  const {p,c,choices,center}=ctx;
  if(p.id==="general_8"){
    await a.update({[f+"cryptek.pocket"]:{max:c*50,slots:s.slots,stasis:c>=3}});
    log.push("Склад открыт в Кодексе.");
  }
  if(p.id==="general_22"){
    const embedded=a.items.get(choices.glyph);
    if(embedded){
      const label="Глиф · "+embedded.name;
      await add(a,"glyph."+item.id,label,{},0,{glyph:embedded.id,trigger:choices.trigger||"manual",process:item.uuid});
      log.push(label);
    }
  }
  if(p.id==="geomancy_23"){
    const dest=canvas.tokens.get(choices.destination)||center;
    if(dest&&tokenOf(a)){
      await add(a,"gate",p.name,{},0,{process:item.uuid,gate:{scene:canvas.scene.id,from:endPoint(tokenOf(a)),to:endPoint(dest)}});
      log.push("Оба портала готовы. Проход доступен через Кодекс.");
    }
  }
  if(p.id==="general_23"&&center?.center){
    const delay=Math.max(5,Math.min(86400,num(choices.delay)||5));
    await add(a,"sabotageTimer",p.name,{},0,{detonate:{scene:canvas.scene.id,at:endPoint(center)},keepClock:true,seconds:num(game.time.worldTime)+delay,
      until:game.combat?.started?game.combat.round+Math.ceil(delay/5):null});
    log.push("Отложено на "+delay+" с");
  }
  if(p.id==="general_4"&&ctx.eligible[0]){
    const target=ctx.eligible[0],sys=target.system;
    if(target.isOwner)log.push("Броня "+num(sys.absorption?.armorOnly?.body??sys.armour?.front)+" · запас "+num(sys.structure?.value??sys.wounds?.value));
  }
}
export async function triggerGlyph(a,key) {
  const e=effectsOf(a).find(v=>v.key===key&&v.glyph);
  check(a.isOwner&&e,"Глиф недоступен.");
  const power=a.items.get(e.glyph),source=a.items.find(i=>i.uuid===e.process);
  check(power&&source?.system.sustained,"Источник или глиф неактивен.");
  const {castCryptekPower}=await import("./cryptek-tab.mjs");
  const fired=await castCryptekPower(a,power.id);
  if(!fired)return;
  await source.update({"system.sustained":false});await release(source);
}
export async function levitate(a,t) {
  const carrier=effectsOf(t).find(e=>e.origin===a.uuid&&e.mods?.lift);
  const to=canvas.tokens?.get(flags(a).cryptek?.destination),from=tokenOf(t);
  const dist=distance(from,to);
  check(carrier&&from?.document?.isOwner&&!modifier(t,"immobile"),"Выберите цель действующего грузового луча.");
  check(!modifier(t,"liftUsed")&&to?.visible&&dist!=null&&dist>0&&dist<=6,"За раунд доступно одно перемещение к метке в пределах 6 м.");
  await from.document.update({x:Math.round(to.center.x-from.w/2),y:Math.round(to.center.y-from.h/2),elevation:to.document.elevation});
  await add(t,"liftUsed","Грузовой луч · перенос",{liftUsed:1},1);
  await story(a,"Грузовой луч",[t.name+" · "+dist.toFixed(1)+" м"]);
}
export async function traverse(a,t) {
  const gate=effectsOf(a).find(e=>e.gate)?.gate,token=tokenOf(t);
  check(gate&&token?.document?.isOwner&&gate.scene===canvas.scene?.id,"Врата недоступны на текущей сцене.");
  check(!modifier(t,"warpLock")&&!flags(t).necron?.phaseAnchor,"Перемещение заблокировано.");
  const origin=tokenOf(a);
  check(a===t||origin?.document?.disposition===token.document.disposition,"Перемещать можно только союзников.");
  check(t.type!=="vehicle"||num(t.system.sizeTotal??t.system.size)<=2,"Техника слишком велика для врат.");
  const from=distance(token,marker(gate.from)),to=distance(token,marker(gate.to));
  check(from!=null&&to!=null&&Math.min(from,to)<=2,"Подойдите к порталу на расстояние касания.");
  const dest=from<=to?gate.to:gate.from;
  await token.document.update({x:Math.round(dest.x-token.w/2),y:Math.round(dest.y-token.h/2),elevation:dest.z});
  await story(a,"Врата переброски",[t.name+" · проход завершён"]);
}
export async function recall(a,t){
  const beacon=effectsOf(t).find(v=>v.mods?.beacon&&v.origin===a.uuid);
  const target=tokenOf(t),source=tokenOf(a);
  check(beacon&&t.isOwner&&target?.document?.isOwner&&source&&a!==t,"На выбранной цели нет доступного маяка.");
  check(num(t.system.sizeTotal??t.system.size)<=1&&!flags(t).necron?.phaseAnchor&&!modifier(t,"warpLock")&&!num(t.system.voidShields?.count),"Размер или поле не допускает перенос.");
  const spent=num(flags(a).cryptek?.nodalSpent);
  check(computeMaxNodalCharges(a)-reserve(a)-spent>=2,"Нужно 2 свободных заряда.");
  await a.update({[f+"cryptek.nodalSpent"]:spent+2});
  try{await target.document.update({x:source.document.x,y:source.document.y,elevation:source.document.elevation});}
  catch(err){await a.update({[f+"cryptek.nodalSpent"]:spent});throw err;}
  await remove(t,e=>e.key===beacon.key);
  await story(a,"Фазовый маяк",[t.name+" · заряды −2"]);
}
export async function detonate(a,e){
  if(e.detonate?.scene!==globalThis.canvas?.scene?.id)return;
  const point=marker(e.detonate.at);
  const names=Array.from(canvas.tokens.placeables).filter(t=>t.actor&&distance(point,t)!=null&&distance(point,t)<=10&&t.visible).map(t=>t.name);
  await story(a,"Отложенная диверсия",["Wrecker 6 · Blast 10",...names]);
}
