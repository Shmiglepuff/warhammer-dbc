import { NS,effectsOf,modifier } from "../constants/necrons/runtime.mjs";
import { computeCryptekCR,computeMaxNodalCharges } from "../constants/necrons/core.mjs";
import { add,remove,release,story,dice,flags,num,harm,distance,tokenOf,test,serial } from "./effects.mjs";
import { reach,findPower,plan } from "../constants/necrons/power-plans.mjs";
import { knows } from "./passives.mjs";
const field="flags."+NS+".cryptek.";
export const activeProcesses=a=>Array.from(a.items||[]).filter(i=>i.type==="techPower"&&i.system.sustained&&num(i.system.process)>0);
export const reserve=a=>activeProcesses(a).reduce((n,i)=>n+num(i.system.process)+Number(!!flags(i).excess),0);
export function rechargeStep(spent,cr,elapsed,node=false) {
  const count=Math.floor(Math.max(0,elapsed)/600);
  return {spent:Math.max(0,spent-(node&&count?spent:count*cr*2)),count};
}
export async function recover(a,now) {
  const cf=flags(a).cryptek;
  if(!cf?.nodalSpent || !a.isOwner)return;
  const cr=computeCryptekCR(a);
  if(!cr)return;
  await serial(a,async()=>{
    const s=flags(a).cryptek,base=s.regenSince;
    if(base==null || base>now)return a.update({[field+"regenSince"]:now});
    const result=rechargeStep(s.nodalSpent,cr,now-base,!!s.atNode);
    if(!result.count)return;
    await a.update({[field+"nodalSpent"]:result.spent,[field+"regenSince"]:result.spent?base+result.count*600:null});
    await story(a,"Восстановление зарядов",["Возвращено "+(s.nodalSpent-result.spent)]);
  });
}
async function close(i) {
  await i.update({"system.sustained":false,["flags."+NS+".excess"]:false});
  await release(i);
}
export function eventProfile(column,roll,cr) {
  const rows={
    minor:[{drain:"1d5"},{reactions:true},{focus:true},{buffer:true},{move:"1d5"}],
    high:[{close:true,range:0.5},{damage:["1d10",0,{ignoreArmor:true}],lock:true},{radius:8,knock:true,damage:["1d10",0,{damageType:"impact"}]},
      {radius:10,damage:["2d10",0,{radRating:2}]},{radius:6,damage:["2d10+"+cr,8,{}],move:"1d10"}],
    paradox:[{drain:"2d5",damage:["1d10",0,{ignoreArmor:true}]},{radius:10,half:true,anomaly:"Эхо-петля"},
      {radius:12,damage:["3d10",8,{damageType:"impact"}],pinned:true,anomaly:"Грави-колодец 3G"},
      {radius:10,damage:["4d10",12,{}],move:"2d10",anomaly:"Фазовая трещина"},
      {radius:15,damage:["5d10",14,{}],close:true,anomaly:"Шрам физики"}]
  };
  return rows[column][Math.floor((roll-1)/2)];
}
export async function scatter(t,meters){
  const tok=tokenOf(t),scene=tok?.document?.parent,grid=scene?.grid;
  if(!tok?.document?.isOwner||!(grid?.distance>0))return false;
  const angle=(await dice("1d360"))*Math.PI/180;
  const dist=meters*grid.size/grid.distance/(/^(ft|feet|фут)/i.test(grid.units)?0.3048:/^(km|км)/i.test(grid.units)?1000:1);
  const x=Math.round(tok.document.x+dist*Math.cos(angle)),y=Math.round(tok.document.y+dist*Math.sin(angle));
  if(!scene.dimensions.rect.contains(x+tok.w/2,y+tok.h/2))return false;
  await tok.document.update({x,y});return true;
}
export async function overflow(a,entry,cr,context=null,opening=null) {
  const spec=eventProfile(entry.tierKey,entry.roll,cr),log=[];
  const excess=spec.drain?await dice(spec.drain):0;
  if(excess)await a.update({[field+"nodalSpent"]:Math.min(computeMaxNodalCharges(a),num(flags(a).cryptek?.nodalSpent)+excess)});
  if(excess)log.push("Списано дополнительно до "+excess+" зарядов");
  if(spec.focus)await add(a,"brokenFocus",entry.name,{focusOff:1},0,{permanent:true});
  if(spec.lock)await add(a,"matrixLock",entry.name,{matrixLock:1},1);
  if(spec.reactions)await add(a,"spark",entry.name,{noReactions:1},1);
  if(spec.range && context) {
    const limit=reach(context.p,cr);
    if(limit!=null) {
      const area=plan(context.p.id,cr,1,1).area;
      context.eligible=context.eligible.filter(t=>{const dist=distance(a,area?context.center:t);return dist==null||dist<=limit/2;});
      if(!context.eligible.length)log.push("Цель за пределами половинной дальности");
    }
  }
  const inRange=[...new Set([a,...Array.from(globalThis.canvas?.tokens?.placeables||[]).filter(t=>spec.radius && t.actor && distance(a,t)!=null && distance(a,t)<=spec.radius).map(t=>t.actor)])];
  for(const t of inRange) {
    if(!t.isOwner){log.push("Эффект в радиусе должен применить ведущий.");continue;}
    if(spec.close)for(const i of activeProcesses(t))if(i!==opening)await close(i);
    if(spec.half)await add(t,"rift",entry.name,{half:1},1);
    if(spec.knock){
      if(knows(t,"geomancy_17")||(await test(t,"A",-10)).success)continue;
      if(t.system.conditions)await t.update({"system.conditions.prone":true});
    }
    if(spec.pinned && !knows(t,"geomancy_17"))await add(t,"gravityWell",entry.name,{immobile:1},1,{status:["prone"]});
    if(spec.damage){
      if(spec.damage[2].radRating && !t.system.characteristics?.t)await harm(t,a,entry.name,0,0,{haywireRating:6});
      else if(t.system.wounds||t.type==="vehicle")await harm(t,a,entry.name,...spec.damage);
    }
    if(spec.move && !await scatter(t,await dice(spec.move)))log.push(t.name+" · выберите допустимую позицию на сцене");
  }
  if(spec.buffer || excess) {
    let avail=computeMaxNodalCharges(a)-num(flags(a).cryptek?.nodalSpent);
    for(const i of activeProcesses(a)){
      const cost=num(i.system.process)+Number(spec.buffer||!!flags(i).excess);
      if(avail<cost){await close(i);log.push(i.name+" · резерв исчерпан");continue;}
      if(spec.buffer)await i.setFlag(NS,"excess",true);
      avail-=cost;
    }
  }
  if(spec.anomaly && globalThis.canvas?.scene?.isOwner) {
    const s=canvas.scene,t=tokenOf(a)?.center;
    const anomalies=s.getFlag(NS,"anomalies")||[];
    await s.setFlag(NS,"anomalies",[...anomalies,{name:spec.anomaly,x:t?.x??0,y:t?.y??0,radius:spec.radius}]);
    log.push("Аномалия записана на сцене · "+spec.anomaly);
  }
  return log;
}
export async function changeMode(a,item) {
  const p=findPower(item);
  if(!p||!item?.system?.sustained||item.parent!==a||!a.isOwner)return;
  const state=flags(item).aeternumCast;
  if(!state)return ui.notifications.warn("Перезапустите старый процесс, чтобы запомнить его цели.");
  const alt=!state.alt,c=state.c;
  const s=plan(p.id,c,num(a.system.characteristics?.int?.bonus),state.deg,alt);
  if(!s.channels || s.dmg || s.recharge||s.summon||s.upgrade||s.tick)return ui.notifications.warn("Режим требует новой точки или действия.");
  const targets=(await Promise.all(state.targets.map(id=>fromUuid(id)))).filter(t=>t?.isOwner);
  if(!targets.length)return ui.notifications.warn("Цели процесса недоступны.");
  const engine=await import("./power-engine.mjs");
  const ctx={p,c,choices:flags(a).cryptek||{},eligible:targets,alt,center:canvas.tokens?.get(state.center)||tokenOf(targets[0]),switching:true};
  const notes=await engine.executePower(a,item,ctx,state.deg);
  await item.setFlag(NS,"aeternumCast",{...state,alt});
  await story(a,p.name,notes);
}
export async function calibrate(a) {
  if(!modifier(a,"focusOff"))return;
  await remove(a,e=>e.key==="brokenFocus");
  await story(a,"Калибровка",["Узел-фокус восстановлен за Полудействие"]);
}
