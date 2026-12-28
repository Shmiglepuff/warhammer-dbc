import { reserve } from "./matrix-events.mjs";
import { TABLES } from "../constants/necrons/campaign.mjs";
import { computeCryptekCR,computeMaxNodalCharges } from "../constants/necrons/core.mjs";
import { NECRON_BRIDGE_ACTIONS } from "../constants/necrons/ships.mjs";
import { effectsOf,modifier } from "../constants/necrons/runtime.mjs";
import { add,remove,restore,charge,harm,has,flags,test,dice,story,distance,isMachine,num,tokenOf,people } from "./effects.mjs";
import { collect,strike,relocate } from "./power-engine.mjs";
import { isShard,shardFor,advanceSeal } from "./shard.mjs";
import { balance,metal } from "./forge.mjs";
import { evalTest } from "../helpers/test.mjs";
const f="flags.warhammer-dbc.";
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const roll=async thr=>{const r=await dice("1d100");return {r,thr,...evalTest(r,thr)};};
const state=a=>flags(a).realm||{};
const save=(a,changes,other={})=>a.update({[f+"realm"]:{...state(a),...changes},...other});
const lore=(a,re)=>Math.max(0,...Object.values(a.system.groupSkills||{}).flat().filter(x=>re.test(x?.specialty||"")).map(x=>num(x.total)));
const skill=a=>Math.max(num(a.system.skills?.techUse?.total),lore(a,/к.?тан|c.?tan/i));
const turn=()=>game.combat?.started?game.combat.id+"-"+game.combat.round:"";
const calibrated=a=>has(a,/Калибровка Тессеракта|Tesseract Calibration/i);
const limit=a=>calibrated(a)?7:6;
export function stellarPlan(k,q,i=5) {
  const full=q>0;
  const dmg=(n,b,pen,props={},extra={})=>({dmg:[n+"d10+"+b,pen,props],...extra});
  const impact={damageType:"impact"};
  const range=[60,70,45,50,[15,20,30][q],35,[12,15,18][q],30,[15,20,25][q],35,25,15,45,40,35,30,50,full?30:20,40,35,30,80,60,full?25:15][k];
  const options=[
    dmg(3+q,8+4*q,[10,14,16][q],{antiArmourRating:2+q,wreckerRating:2+q},{area:3+q}),
    dmg(2+q,full?12:8,[8,12,14][q],{ignoreCover:true},{limit:2+q}),
    dmg(2+q,8+4*q,0,{ignoreArmor:true,ignoreShield:q===2,cutShield:q===1?45:0},{half:["T",-10*(q+1)]}),
    dmg([2,4,5][q],10+q*2,full?14:10,{transdimensional:true,haywireRating:[3,5,6][q],haywireBonus:q+1}),
    dmg(2+q,8+2*q,6+q*2,{...impact,concussiveRating:2+q,antiArmourRating:q===2?2:0,wreckerRating:q===2?3:0},{area:range,around:true,knock:q===0?-10:0}),
    dmg(2+q,[8,12,14][q],full?12:8,{}, {line:[35,4],mods:q===2?null:{s:-10-5*q,t:-10-5*q},rounds:1}),
    dmg(2+q,q===2?10:i,0,{ignoreArmor:true},{half:["T",[-10,-20,-25][q]],limit:99}),
    dmg(full?4:3,full?14:10,14+2*q,{ignoreShield:true,superCut:4}),
    {area:range,around:true,mods:{t:-10-5*q,armor:-2-q,noRegen:1},rounds:2,enemy:true},
    dmg(2,0,0,{},{save:["W",full?-30:-20],mods:{control:1},rounds:full?2:1}),
    {limit:full?4:2,mods:{mark:full?-25:-15},rounds:1},
    {limit:full?6:1,mods:{disguise:full?30:20},friendly:true},
    dmg(full?4:3,full?14:10,full?14:12,{haywireRating:full?6:3,haywireBonus:full?3:2}),
    dmg(full?4:3,full?14:8,14,{antiArmourRating:3},{line:[40,1],arc:[6,2,8,4]}),
    {machine:true,size:4,save:["TU",full?-25:-15],mods:{hacked:1},rounds:full?2:1},
    dmg(full?4:3,full?14:8,10,{melta:true,flame:true},{area:full?7:4}),
    {move:q===2?40:full?5000:50,limit:i+1,friendly:true},
    {limit:99,dispel:full?99:1,half:["W",full?-20:-10]},
    dmg(full?4:3,full?10:8,0,{...impact,concussiveRating:full?3:2,antiArmourRating:full?2:0,wreckerRating:full?3:0},{area:full?6:4}),
    dmg(full?3:2,10,full?12:10,{}, {mods:{armor:full?-5:-3},permanent:true}),
    dmg(full?3:2,0,0,{...impact,concussiveRating:2},{save:["S",full?-25:-15],area:full?12:8,rounds:full?2:1,mods:{bs:-30}}),
    dmg(full?4:3,full?16:10,14,{lance:true,solarFlareRating:2},{line:[80,1]}),
    {move:q===2?80:full?20000:60,limit:i+1,friendly:true},
    {area:range,around:true,friend:true,mods:{attack:full?15:10,"skill.dodge":full?15:10},rounds:full?2:1}
  ];
  return {...options[k],range};
}
export const starNames=[...TABLES.power.map(r=>r[1].split(" / ")[0]),...TABLES.aspects.flatMap(r=>Array.from(r[2].matchAll(/(?:^| )\d\) ([^/]+) \//gu),m=>m[1]))];
function near(a,range) {
  return [...new Set([a,...Array.from(canvas.tokens?.placeables||[]).filter(t=>t.actor?.isOwner && distance(a,t)!=null && distance(a,t)<=range).map(t=>t.actor)])];
}
export async function breach(a,rv=0) {
  const n=rv||await dice("1d10"),entry=TABLES.breach[n-1],s=state(a);
  const zone=near(a,[10,20,30,8,15,10,0,12,0,6][n-1]);
  const pool=zone.filter(x=>x!==a),pick=pool.length?pool[(await dice("1d"+pool.length))-1]:null;
  const label=entry[1],key="breach"+n;
  if (n===1) {for(const t of zone)if(!(await test(t,"S",-10)).success)await add(t,key,label,{all:-10},1,{status:["prone"]});}
  if(n===2)for(const t of zone)await add(t,key,label,{bs:-10},1);
  if(n===3)for(const t of zone) {
    const nec=t.system.race==="necron";
    if(!(await test(t,nec?"I":"W",nec?0:-10)).success)await add(t,key,label,nec?{all:-20}:{},1,{status:nec?[]:["pinned"]});
  }
  if(n===4)await add(pick||a,key,label,{ward:10},1);
  if(n===5&&pick)await harm(pick,a,label,"2d10+8",8);
  if(n===6&&pick) {
    const x=tokenOf(a)?.document,y=tokenOf(pick)?.document;
    if(x&&y&&x.isOwner&&y.isOwner)await canvas.scene.updateEmbeddedDocuments("Token",[{_id:x.id,x:y.x,y:y.y},{_id:y.id,x:x.x,y:x.y}]);
  }
  if(n===7) {
    await harm(a,a,label,"2d5",0,{ignoreArmor:true});await add(a,key,label,{noRegen:1},1);await save(a,{bonus:true});
  }
  if(n===8)for(const t of zone)await add(t,key,label,{armor:-1},0,{permanent:true});
  if(n===9) {await save(a,{seals:Math.min(limit(a),num(s.seals)+1)});await add(a,key,label,{fieldCap:35},1);}
  if(n===10) {
    for(const t of pool)await harm(t,a,label,"3d10+8",10);
    await harm(a,a,label,"1d10",0,{ignoreArmor:true});await add(a,key,label,{fieldOff:1},1);
    await save(a,{seals:Math.max(0,num(s.seals)-1)});
  }
  await story(a,"Прорыв · "+n,[label,entry[2]]);
  return entry;
}
export async function chains(a) {
  const s=state(a),n=num(s.seals);
  if(n<4||n>=limit(a)||turn() && s.lastCheck===turn())return;
  const r=await roll(skill(a)+modifier(a,"chains")-([20,35,45][n-4]));
  await save(a,{lastCheck:turn(),seals:n+Number(!r.success && r.deg>=3 && n===limit(a)-1)});
  await story(a,"Удержание Оков",[r.r+" / "+r.thr,r.success?"Оковы выдержали":"Прорыв"]);
  if(!r.success) await breach(a);
  return r;
}
export async function stellar(a,k,q) {
  const st=state(a),wild=isShard(a),step=q+1;
  check(a.isOwner && k>=0 && k<24 && q>=0 && q<=2,"Недоступный профиль.");
  check(!turn() || st.lastPower!==turn(),"Сила уже применена в этом раунде.");
  if(!wild) {
    check(step<3||has(a,/Раскованный Апокалипсис|Unbound Apocalypse/i)&&!st.apocalypse,"Для Великой силы нужен Раскованный Апокалипсис.");
    check(num(st.seals)+step<limit(a),"Превышен предел печатей.");
  } else check(!shardFor(a).sealed&&!shardFor(a).collapse,"Осколок уже побеждён.");
  const s=stellarPlan(k,q,num(a.system.characteristics?.int?.bonus));
  const selected=s.around?[tokenOf(a)].filter(Boolean):undefined;
  const targets=collect(a,{id:"ctan",range:s.range+" м"},1,s,selected,!flags(a).cryptek?.manualArea).filter(t=>t!==a||s.friend||s.friendly);
  check(targets.length && targets.every(t=>t.isOwner),"Нужны цели и права на каждую из них.");
  const title=starNames[k];
  if(s.move)check(flags(a).cryptek?.destination,"Выберите точку назначения.");
  if((s.area||s.line) && !await foundry.applications.api.DialogV2.confirm({window:{title},content:"Целей в зоне · "+targets.length,rejectClose:false}))return;
  const r=wild?null:await roll(skill(a)-(q?15:0)),log=[];
  if(r)log.push(r.r+" / "+r.thr+(r.success?"":" · срыв дополнительной печати"));
  await save(a,{lastPower:turn(),apocalypse:!!st.apocalypse||q===2,bonus:false,seals:wild?0:num(st.seals)+step+Number(!r?.success)});
  let dealt=0;
  for(const t of targets) {
    if(s.save && (await test(t,...s.save)).success)continue;
    let dmg=s.dmg;
    if(k===6&&isMachine(t))dmg=[(1+q)+"d10+"+(6+2*q),8+2*q,{}];
    if(k===17){
      const ps=t.items.filter(x=>x.type==="psychicPower"&&x.system.isSustained).slice(0,s.dispel);
      if(ps.length)await t.updateEmbeddedDocuments("Item",ps.map(x=>({_id:x.id,"system.isSustained":false})));
      if(t.system.psyker?.rating)dmg=[(q?3:2)+"d10+"+t.system.psyker.rating*(q?3:2),0,{ignoreArmor:true}];
    }
    if(dmg){
      let [formula,pen,props]=dmg;
      if(st.bonus)formula+="+1d10";
      if(s.half && !(k===6&&isMachine(t)) && (await test(t,...s.half)).success)formula="ceil(("+formula+")/2)";
      const before=t.system.wounds?.value??t.system.structure?.value;
      const impact=await strike(a,t,title,{...s,dmg:[formula,pen,props]},log);
      dealt+=Math.max(0,num(before)-num(t.system.wounds?.value??t.system.structure?.value));
      if(impact && !impact.blocked && props.flame && !modifier(t,"flameProof") && t.system.conditions) await t.update({"system.conditions.burning":true});
    }
    if(s.knock && !(await test(t,"A",s.knock)).success)await t.update({"system.conditions.prone":true});
    if(s.mods)await add(t,"stellar"+k,title,s.mods,k===8&&q?await dice("1d5"):s.rounds,{permanent:!!s.permanent});
    if(s.move)await relocate(t,flags(a).cryptek.destination,s.move);
  }
  if(k===5&&!modifier(a,"noRegen"))await restore(a,q<2?await dice(q?"1d10+2":"1d5"):Math.min(Math.floor(dealt/2),await dice("2d10+6")));
  if(k===12&&dealt>=5)await restore(a,await dice(Math.min(3,Math.floor(dealt/5))+"d5"));
  if(!wild)log.push("Снято печатей · "+state(a).seals+(state(a).seals>=limit(a)?" · СРЫВ ОКОВ":""));
  await story(a,title,[...log,...targets.map(t=>t.name)]);
}
export async function fleet(a,ship,k,target,alt=false) {
  check(ship?.type==="ship" && ship.isOwner && a.isOwner,"Нужен доступ к кораблю.");
  const need=[4,5].includes(k);
  check(!need||target?.type==="ship"&&target.isOwner,"Выберите корабль противника, доступный ведущему.");
  if(need){
    check(ship!==target,"Нужен другой корабль.");
    const d=distance(ship,target);
    if(d!=null)check(d<=(k===4?6:10),"Корабль вне радиуса действия.");
  }
  const st=state(a),cr=computeCryptekCR(a),cmd=k>=6&&k<=8;
  const stamp=turn(),act=NECRON_BRIDGE_ACTIONS[k];
  const marker=cmd?"lastOrder":"lastBridge";
  check(!stamp || st[marker]!==stamp,"Длительное действие уже использовано.");
  const cost=k<6?(has(ship,/Обсерватория Криптека|Cryptek Observatory/i)?1:2):0;
  const spent=num(flags(a).cryptek?.nodalSpent);
  const reserved=reserve(a);
  const max=Math.max(3,num(a.system.characteristics?.fel?.bonus)+(has(a,/Фаэрон|Phaeron/i)?Math.ceil(num(a.system.characteristics?.int?.bonus)/2):0));
  const impulses=st.impulses??max;
  check(!cost||cr&&spent+reserved+cost<=computeMaxNodalCharges(a,cr),"Недостаточно зарядов.");
  check(!cmd||impulses>=1,"Недостаточно командных импульсов.");
  const threshold=cmd?Math.max(num(a.system.skills?.command?.total),lore(a,/тактик|tactica/i)):k===9?skill(a):
    Math.max(num(a.system.skills?.techUse?.total),lore(a,/astromancy|астромант/i))+3*cr+(has(a,/Войдмант|Voidmancer/i)?15:0);
  const t=await roll(threshold);
  await save(a,{[marker]:stamp,impulses:impulses-Number(cmd)},cost?{[f+"cryptek.nodalSpent"]:spent+cost}:{});
  const log=[t.r+" / "+threshold,t.success?"Успех":"Провал",cmd?"Импульсы "+(impulses-1):"Заряды −"+cost];
  if(t.success) {
    const mods=[{rd:-1},{phaseDrive:1},{strip:2,arcArmor:-3},{initiative:3,torpedo:-15},{boarding:10},{navigator:-30},
      {guns:10},{boarding:10,boardingCrit:1},{speed:2,torpedo:-15},{strip:2}][k];
    if(k===0&&alt) {
      const current=num(ship.system.hullIntegrity?.value),maxHP=num(ship.system.derived?.hullIntegrityMax);
      const n=Math.max(0,Math.min(maxHP-current,await dice("1d5+1")));
      if (n) await ship.update({"system.hullIntegrity.value":current+n});
      log.push("HI +"+n);
    } else {
      await add(ship,"fleet"+k,act.name,mods,1);
      if(k===3&&ship.combatant?.isOwner&&ship.combatant.initiative!=null){
        const v=ship.combatant;
        await v.update({initiative:v.initiative+3});
        await add(ship,"fleet3",act.name,mods,1,{initiativeBoost:{id:v.id,applied:v.initiative}});
      }
    }
    if(k===4)await add(target,"fleetSuppression",act.name,{guns:-20,detect:-20},1);
    if(k===5) {
      const opp=await test(target,"W");
      if(!opp.success||t.deg>opp.deg) {
        await add(target,"fleetStorm",act.name,{warpLock:1,manoeuvre:-20},await dice("1d5"));
        await target.update({"system.crew.morale":Math.max(0,num(target.system.crew?.morale)-await dice("1d5"))});
      }
    }
    if(k===9)await save(a,{advanceSeal:1});
    log.push(act.desc);
  }
  await story(a,act.name,log);
  return t;
}
export async function volley(ship,target,face="side") {
  const sources=effectsOf(ship).filter(e=>e.mods?.strip>0);
  const strip=modifier(ship,"strip");
  const loss=Math.min(0,modifier(ship,"arcArmor"));
  if(!sources.length||!ship?.isOwner)return {strip:0,loss:0};
  const key="arc."+face;
  const prev=modifier(target,key);
  if(target?.isOwner&&target.type==="ship"&&loss)
    await add(target,key,"Звёздный пробой · броня проекции",{[key]:loss},1);
  await remove(ship,e=>sources.some(x=>x.key===e.key));
  return {strip,loss:Math.min(0,loss-prev)};
}
export async function collectDomain(a,rank) {
  const b=state(a);
  check(!b.tithe,"Доход за эту арку уже получен.");
  const lm=[4,8,12,18][rank],black=[15,20,30,45][rank];
  check(lm && a.isOwner,"Проверьте ранг и владельца.");
  await save(a,{tithe:true,domain:rank,noctilith:num(b.noctilith)+black},balance(metal(a)+lm));
  await story(a,TABLES.domain[rank][0],["Живой металл +"+lm,"Ноктилит +"+black]);
}
export async function dioramas(a,pieces,display,rank,targets) {
  const s=state(a),prior=s.completed||[];
  const valid=pieces.map((v,i)=>v>=3?i:-1).filter(i=>i>=0);
  check(display.length<=rank&&display.every(i=>valid.includes(i)),"Нужны три экспоната и место для каждой диорамы.");
  const completed=[...new Set([...prior,...valid])];
  const delta=2*(completed.length-prior.length);
  const prev=s.party||[];
  const group=[...new Set([a,...targets])];
  check(group.every(t=>t.isOwner),"Применить диорамы к группе может ведущий.");
  const mods=[{"skill.deceive":10,"skill.tactica":10},{"skill.techUse":10,"skill.commerce":10},{exhibit:1},{illusion:15},{surrogate:1}];
  await save(a,{completed,pieces,display,rank,party:group.map(t=>t.uuid)},delta?{"system.characteristics.inf.base":num(a.system.characteristics.inf.base)+delta}:{});
  for (const t of people().filter(t=>group.includes(t)||prev.includes(t.uuid))) {
    await remove(t,e=>e.gallery===a.uuid);
    if(group.includes(t))for(const i of display) {
      if(i===4&&t!==a)continue;
      await add(t,"diorama"+i,TABLES.diorama[i][0],mods[i],0,{permanent:true,gallery:a.uuid});
    }
  }
  await story(a,"Галерея",["Inf +"+delta,"Активно "+display.length]);
  return delta;
}
export async function sealAttempt(a,shard) {
  check(shard?.isOwner&&isShard(shard),"Нужен выбранный Осколок.");
  const s=shardFor(shard);
  check(s.open&&!s.sealed&&!s.operated,"Ритуал ещё недоступен либо оператор уже действовал.");
  check(distance(a,shard)<=25,"Оператор дальше 25 м.");
  const binder=has(a,/Связыватель Осколков|Shard Binder/i);
  const bonus=modifier(a,"chains")+computeCryptekCR(a)*3+Number(binder)*30+Number(flags(a).necrosmithStage>=4)*20;
  const r=await roll(skill(a)+bonus);
  const penalty=Math.min(30,10*(Math.floor(num(s.netLoss)/15)+Number(!!s.warpHit)));
  const opp=await test(shard,"W",-penalty-(s.collapse?20:0));
  const diff=(r.success?r.deg:-r.deg)-(opp.success?opp.deg:-opp.deg);
  const gain=r.success&&diff>0?Math.min(2,1+Number(diff>=3)+Number(binder)):diff<=-2?-1:0;
  const next=advanceSeal(s,gain,true);
  await shard.setFlag("warhammer-dbc","shard",next);
  if(gain<0)await harm(a,shard,"Отдача Осколка","2d10+6",0,{ignoreArmor:true});
  await story(a,"Запечатывание",[r.r+" / "+r.thr,"Осколок "+opp.roll+" / "+opp.threshold,next.success+" / "+next.goal]);
}
export async function feed(a,t,k) {
  const s=state(a);
  check(t?.isOwner && distance(a,t)!=null && distance(a,t)<=15 && num(s.matrix)<2 && (!turn()||turn()!==s.lastFeed) && num(s.seals)+1<limit(a),"Питание недоступно. Проверьте дальность, печати и лимит.");
  await save(a,{matrix:num(s.matrix)+1,lastFeed:turn(),seals:num(s.seals)+1});
  if(k===0)await charge(t,await dice("2d5+4"));
  if(k===1)await save(t,{impulses:num(state(t).impulses)+2});
  if(k===2)await restore(t,await dice("2d5"));
}
export async function endScene(a) {
  const s=state(a);
  await save(a,{matrix:0,impulses:null,seals:num(s.advanceSeal),advanceSeal:0,lastPower:"",lastCheck:"",lastBridge:"",lastOrder:"",bonus:false,lastFeed:""});
  const {expire}=await import("./effects.mjs");
  const rows=effectsOf(a).filter(e=>!e.permanent&&!e.keepClock&&!e.process);
  if(rows.some(e=>e.after)) {
    const {afterScene}=await import("./effects.mjs");
    await afterScene(a);
  }
  await remove(a,e=>!e.permanent&&!e.keepClock&&!e.process);
  await expire(null,false,[a]);
}
