import { CANOPTEK_FORGE_CHASSIS as chassis, CANOPTEK_FORGE_MODULES as modules, QUANTUM_CONSUMABLES as reagents } from "../constants/necrons/arcana.mjs";
import { NECRON_ALL_AUGMENTS as implants } from "../constants/necrons/augments.mjs";
import { NECRON_CONCLAVE_ARCANA as gear, NECRON_GRENADES as grenades } from "../constants/necrons/arsenal.mjs";
import { computeCryptekCR } from "../constants/necrons/core.mjs";
import { NS,effectsOf } from "../constants/necrons/runtime.mjs";
import { evalTest } from "../helpers/test.mjs";
import { num,add,remove,restore,story,has,flags,charge,test,dice,jam,people,isMachine,serial } from "./effects.mjs";
const field="flags.warhammer-dbc.";
const fkey=field+"forge";
export const metal=a=>Math.max(0,num(flags(a).necron?.livingMetal??flags(a).cryptek?.livingMetal));
export const balance=n=>({[field+"necron.livingMetal"]:n,[field+"cryptek.livingMetal"]:n});
const rarity=v=>num(String(v.rarity).match(/R(\d)/)?.[1]);
const profileIds=["scarab_swarm","plasmacyte","macrocytes","cryptothrall","wraith","tomb_crawler","acanthrite","spyder","reanimator","tomb_stalker"];
export const recipes={synth:reagents,base:chassis,module:modules,implant:implants,arcana:gear,grenade:grenades};
const quality=[[10,0.25],[0,1],[-20,4],[-30,14],[-70,18]];
const qname=["poor","common","good","best","relic"];
function requireRule(value,msg) {if (!value) throw Error(msg);}
export function workshop(a) {
  const f=flags(a).forge||{};
  return {jobs:f.jobs||[],used:num(f.used),hours:num(f.hours),made:num(f.made),gathered:num(f.gathered),...f};
}
const group=(a,g,r)=>Math.max(0,...(a.system.groupSkills?.[g]||[]).filter(s=>r.test(s.specialty||s.name||"")).map(s=>num(s.total)));
export const finished=a=>Array.from(a.items||[]).filter(i=>flags(i).forgeKey&&num(i.system.quantity??1)===1);
export function project(a,o) {
  const product=o.product&&finished(a).find(i=>i.id===o.product);
  requireRule(!o.product||product,"Нужен готовый предмет из кузни в единственном экземпляре.");
  const parts=product?flags(product).forgeKey.split("-"):[];
  const kind=parts[0]||o.kind,index=product?num(parts[1]):o.index;
  const fix=!!(product&&o.repair);
  if(fix)requireRule(flags(product).defects?.length,"Дефектов нет.");
  const trained=has(a,/Prototyping|Прототипирование/i),own=!product||flags(product).artisan===a.uuid;
  const st=workshop(a),f=flags(a).cryptek||{},cr=computeCryptekCR(a);
  const rank=Math.min(4,Math.max(1,num(f.workshopRank)));
  const base=recipes[kind]?.[index];requireRule(base,"Выберите чертёж.");
  const tier=num(base.tier);
  const follows=rx=>rx.test(a.system.archetype||"")||has(a,rx);
  const role=follows(/Архитектор Роя|Swarm Architect/i)?3:follows(/Надзиратель Каноптеков|Canoptek Overseer/i)?1:0;
  const grant=role===3?4:role===1?(num(a.system.characteristics?.inf?.total)>=40 && (["veteran","expert","master"].includes(a.system.skills?.techUse?.rank) || num(a.system.skills?.techUse?.rank)>=3) || num(a.system.experience?.total)>=6000?3:2):0;
  const expert=has(a,/Повелитель Каноптеков|Canoptek Master/i);
  const cap=role===3?(has(a,/Бесконечн.*Ро|Endless Swarm/i)?8:6):Math.max(grant?4:0,cr?Math.min(6,cr+1+Number(expert)):0);
  const under=people().filter(x=>flags(x).controller===a.uuid && !flags(x).retired && flags(x).controlCost>0);
  const used=under.reduce((s,x)=>s+num(flags(x).controlCost),0);
  const upgrades=kind==="base"?[...new Set(o.modules||[])].sort((a,b)=>a-b):[];
  const materials=[base,...upgrades.map(i=>modules[i])];
  requireRule(materials.every(Boolean) && upgrades.length<=(base.slots||0),"Слишком много модулей.");
  const r=Math.max(...materials.map(rarity)),q=product?num(parts[2])+Number(!fix):num(o.quality??1);
  requireRule(!product||fix||q<=3,"Реликвия требует отдельного проекта.");
  const alt=grant && ["base","module"].includes(kind);
  requireRule(quality[q] && (alt||cr>=2) && Math.max(cr,alt?grant:0)>=num(base.cr),"Недостаточный CR или допуск.");
  requireRule(alt || cr>=rank+1,"Ранг мастерской превышает доступный CR.");
  requireRule((rank>1||r<=2||alt) && (q!==4||rank===4),"Нужен более высокий ранг мастерской.");
  if(kind==="base"){
    requireRule(cap>=used+base.ok,"Недостаточно очков контроля.");
    requireRule(base.ok<3||!under.some(x=>flags(x).controlCost>=3),"Можно иметь только одно тяжёлое шасси.");
    requireRule((index<7 || rank>=3) && (index!==9 || rank===4),"Старшим шасси нужна крипта III или IV.");
  }
  if(kind==="implant") requireRule(tier!==3||rank>=2,"Шедеврам нужна крипта II.");
  if(kind==="synth" && index===1) requireRule(cr>=3,"Для Спящего Агента нужен CR 3.");
  const batch=!product&&["synth","grenade"].includes(kind)?Math.min(3,1+Math.max(0,num(o.line))):1;
  if(!product&&kind==="synth") requireRule(st.made+batch<=cr+2,"Превышен лимит синтеза на операцию.");
  const bank=kind==="grenade"?[0,8,15,30,90,250][r]:materials.reduce((s,v)=>s+num(v.bank),0);
  const price=(kind==="grenade"?[0,1,2,4,8,12][r]:materials.reduce((s,v)=>s+num(v.lm),0))*batch;
  requireRule(price>0 && bank>0,"В чертеже отсутствует цена.");
  const lm=fix?2:Math.ceil(price/(product?2:1));
  const multiplier=trained&&[2,3].includes(q)?quality[q][1]/2:quality[q][1];
  const goal=fix?15:Math.ceil(bank*multiplier*(rank>=3?.75:1)/(product?2:1));
  const ca=group(a,"scholasticLore",/Криптек|Cryptek/i)||group(a,"forbiddenLore",/Криптек|Cryptek|Necron|Некрон/i);
  const trade=group(a,"trade",kind==="synth"?/хим|chym|chem|некродерм|necroderm/i:kind==="grenade"?/техномат|technomat|некродерм|necroderm/i:/инжен|engineer|некродерм|necroderm/i);
  const lore=alt && !cr?group(a,"commonLore",/Некрон|necron/i):ca;
  const skill=a.system.skills||{};
  const linked=kind==="arcana"?[num(skill.techUse?.total),ca+10,(group(a,"forbiddenLore",/Archeotech|археотех|К.?Тан|C.?tan/i)||-10)+10]:
    [trade,num(skill.techUse?.total)+(trade?10:0),...(kind==="synth"?(index===1?[num(skill.medicae?.total)?num(skill.medicae.total)+10:0]:[]):[lore+(trade?20:10)])];
  requireRule(Math.min(...linked)>0&& (kind==="synth"||lore>0),"Проверьте Ремесло, Техпользование и требуемые знания на листе.");
  const forgeKey=[kind,index,q,batch,...upgrades].join("-");
  const key=product?[fix?"repair":"improve",product.id,forgeKey].join("."):forgeKey;
  if(product)requireRule(!st.jobs.some(j=>j.product===product.id&&j.key!==key),"Закончите первую работу над предметом.");
  const job=st.jobs.find(j=>j.key===key);
  const machine=isMachine(a), slow=o.slow && has(a,/Slow Shift|медленн.*смен/i);
  const workaholic=has(a,/Workaholic|Трудоголик|Бессмертное Терпение/i);
  const tool=Math.min(30,rank*10)*(rank>=3 && has(a,/^Fabricator|^Фабрикатор/i)?2:1)+(rank===4?cr*3:0);
  const spiders=Math.min(2,num(o.spiders)),helpers=Math.min(2-spiders,num(o.helpers));
  const penalty=product&&!fix&&!(trained&&own)?20:0;
  const mod=-penalty+[0,-10,-20,-30,-50,-70][r]+quality[q][0]+tool+helpers*10+spiders*15+(slow?30:0)-(st.last===key&&!workaholic?30:0);
  const threshold=Math.min(...linked)+mod;
  const arms=has(a,/Hecatoncheires|Гекатонхейр/i)?Math.max(0,Math.floor(num(o.arms))):0;
  const hours=Math.max(2,((machine?6:8)-arms*0.5+(slow?(has(a,/Бессмертное Терпение/i)?2:4):0))/(rank===4?2:1));
  return {key,forgeKey,product,fix,base,kind,index,goal,lm,q,batch,threshold,hours,rank,mod,upgrades,spiders,helpers,
    tests:o.locum&&has(a,/Locum|Локум/i)?2:1,
    rollTwice:!!(slow||trained&&(product&&own||st.known?.includes(kind+"-"+index))||((spiders+helpers)>0&&has(a,/Journeyman|Подмастерье/i))),progress:job?.progress||0,cap,used};
}
export function shiftResult(p,rv,safety=false,defect=0) {
  const t=evalTest(rv,p.threshold);
  const loss=rv>=96 && !safety && !defect?Math.min(15,5+Math.floor((rv-96)*2.5)):0;
  const gain=t.success?t.deg+2*p.spiders:-loss;
  const progress=Math.max(0,Math.min(p.goal,p.progress+gain));
  return {progress,gain:progress-p.progress,done:progress>=p.goal};
}
export async function makeMinion(a,index,upgrades=[],options={}) {
  const {NECRON_BESTIARY_FORGE}=await import("../constants/necrons/bestiary.mjs");
  const id=index===9 && options.doom?"doomstalker":profileIds[index];
  const p=NECRON_BESTIARY_FORGE.find(i=>i.id==="necron:"+id);
  if (!p) throw Error("Нет профиля шасси.");
  const items=p.kit.map(z=>structuredClone(z.inline));
  for (const i of upgrades) {
    const m=modules[i];
    if (i===6) {
      items.push({name:m.name,type:"weapon",system:{book:"necrons",range:40,weaponClass:"basic",damage:"2d10+6",damageType:"energy",
        penetration:options.tesla?4:6,rof_single:1,rof_semi:3,weaponProps:options.tesla?[{key:"arc",rating:8,rating2:1,rating2Text:"1d10+8"},{key:"shocking"}]:[{key:"gauss",rating:2}]}});
    } else items.push({type:"gear",name:m.name,system:{book:"necrons",description:m.desc,effect:m.desc,quantity:1}});
  }
  const mods={};
  if(upgrades.includes(3)) Object.assign(mods,{armor:2,warpSoak:3});
  if(upgrades.includes(4)) mods.shield=40;
  const data={name:chassis[index].name+" · "+a.name,type:p.type||"character",system:structuredClone(p.system),items,
    ownership:{...a.ownership,default:0,[game.user.id]:3},flags:{[NS]:{setupDone:true,bestiary:{id:p.id,forge:true,version:2},controller:a.uuid,
      defects:options.defects||[],controlCost:options.summon?0:chassis[index].ok,modules:upgrades,summon:options.summon||"",
      aeternumEffects:[{key:"modules",label:"Модули Кузни",permanent:true,mods}]}}};
  return Actor.create(data);
}
async function issue(a,p,o,defects) {
  if(p.product){
    const defectsOld=flags(p.product).defects||[];
    return p.product.update({"system.quality":qname[p.q],[field+"forgeKey"]:p.forgeKey,
      [field+"defects"]:[...(p.fix?defectsOld.slice(1):defectsOld),...defects],[field+"unstable"]:false});
  }
  if(p.kind==="base") return makeMinion(a,p.index,p.upgrades,{...o,defects});
  const pack={implant:"implants",arcana:"gear",grenade:"weapons"}[p.kind];
  let doc;
  if (pack) {
    const lib=game.packs.get(NS+"."+pack);
    const entry=(await lib.getIndex()).find(i=>i.name===p.base.name);
    if(!entry) throw Error("Обновите справочник "+pack);
    doc=(await lib.getDocument(entry._id)).toObject();delete doc._id;delete doc.folder;
  } else doc={name:p.base.name,type:"gear",system:{book:"necrons",source:"Liber Aeternum",description:p.base.desc,effect:p.base.desc,availability:rarity(p.base)}};
  doc.system.quality=qname[p.q];
  if(doc.type==="gear") doc.system.quantity=p.batch;
  doc.flags={...doc.flags,[NS]:{...doc.flags?.[NS],forgeKey:p.forgeKey,artisan:a.uuid,defects,...(p.kind==="synth"?{synthesis:p.index,auto:p.index===2}:{})}};
  const docs=await a.createEmbeddedDocuments("Item",Array.from({length:doc.type==="gear"?1:p.batch},()=>structuredClone(doc)));
  requireRule(docs?.length,"Выдача не удалась.");
  return docs;
}

export function workShift(a,o) {
  requireRule(a?.isOwner,"Нужен собственный персонаж.");
  return serial(a,async()=>{
    const p=project(a,o),st=workshop(a);
    const prev=st.jobs.find(j=>j.key===p.key),retry=prev?.ready && prev.progress>=p.goal;
    requireRule(retry||num(st.shifts)<(p.rank===4?6:3)&&st.hours+p.hours<=24,"Суточный предел смен исчерпан.");
    requireRule(metal(a)>=p.lm,"Не хватает живого металла.");
    if(p.kind==="base") requireRule(game.user.can("ACTOR_CREATE"),"Ведущий должен провести сборку конструкта.");
    const rolls=[],defects=[...(prev?.defects||[])],safety=has(a,/Safety Precautions|Техника безопасности/i);
    let progress=p.progress;
    for(let i=retry?p.tests:0;i<p.tests;i++){
      const attempt=[await dice("1d100")];
      if(p.rollTwice)attempt.push(await dice("1d100"));
      rolls.push(attempt.join(" / "));
      const rv=Math.min(...attempt);
      const defect=!safety&&rv>=96&&o.defect?await dice("1d4"):0;
      if(defect)defects.push(defect);
      progress=shiftResult({...p,progress},rv,safety,defect).progress;
      if(progress>=p.goal)break;
    }
    const done=progress>=p.goal,rows={done,progress,gain:progress-p.progress};
    const job={ready:done,key:p.key,name:p.base.name,goal:p.goal,progress,defects,product:p.product?.id||null};
    const jobs=st.jobs.filter(j=>j.key!==p.key);
    const cost=done?p.lm:0;
    const note=(p.fix?"Ремонт · ":p.product?"Улучшение · ":"")+p.base.name+" · "+(retry?"повтор выдачи":rolls.join(" / "))+" при пороге "+p.threshold+" · Банк "+progress+"/"+p.goal+(done?(p.product?" · готово":" · изготовлено "+p.batch)+" · ЖМ −"+cost:"")+(defects.length?" · дефекты "+defects.join(", "):"");
    const next={...st,last:p.key,shifts:num(st.shifts)+Number(!retry),hours:st.hours+(retry?0:p.hours),jobs:done?jobs:[...jobs,job],made:st.made+(done&&!p.product&&p.kind==="synth"?p.batch:0),note};
    const old=metal(a);
    await a.update({[fkey]:next,...(cost?balance(old-cost):{})});
    let created;
    if(done) try{
      created=await issue(a,p,o,defects);
      requireRule(created,"Не удалось выдать изделие.");
    } catch (e) {
      // The completed bank is kept, so that a permissions error cannot consume material.
      await a.update({[fkey]:{...next,jobs:[...jobs,job],made:st.made,note:"Выдача не удалась. Банк и ЖМ сохранены."},...balance(old)});
      throw e;
    }
    if(!done&&p.product&&!p.fix&&!flags(p.product).unstable)await p.product.setFlag(NS,"unstable",true);
    if(done&&!p.product&&has(a,/Prototyping|Прототипирование/i))
      await a.update({[fkey+".known"]:[...new Set([...(st.known||[]),p.kind+"-"+p.index])]});
    await story(a,retry?"Выдача":"Смена · "+p.hours+" ч",[note]);
    return {...rows,created,note};
  });
}
export async function salvage(a,extra=0) {
  const st=workshop(a);
  const ceiling=st.ceiling||await dice("2d5");
  const gain=Math.max(0,Math.min(ceiling-st.gathered,await dice("1d5")+extra));
  requireRule(gain,"Исчерпан лимит полевой добычи.");
  await a.update({[fkey]:{...st,ceiling,gathered:st.gathered+gain},...balance(metal(a)+gain)});
  return gain;
}
const using=new WeakSet();
export async function useDose(a,item,target=a,mode=false) {
  requireRule(a?.isOwner && target?.isOwner && item?.parent===a && !using.has(item),"Нужны права на цель и собственный расходник.");
  const key=flags(item).synthesis,qty=num(item.system.quantity);
  requireRule(reagents[key]&&qty>0,"Расходник закончился.");
  using.add(item);
  try {
    let line=target.name;
    switch(key) {
      case 0:{
        requireRule(target.system.race==="necron","Цель должна быть Некроном.");
        const rounds=await dice("1d5");
        await add(target,"plasmacyte",item.name,{attack:10,damage:2,felling:2},rounds);
        await add(target,"plasmacyteAfter","Инжектор · проверка после сцены",{},0,{after:"injector"});
        line+=" · "+rounds+" р.";
        break;
      }
      case 1:{
        requireRule(!isMachine(target),"Требуется органик.");
        const current=people().filter(x=>effectsOf(x).some(e=>e.spy===a.uuid));
        requireRule(current.length<(computeCryptekCR(a)>=5?2:1),"Лимит Спящих Агентов.");
        const check=await test(a,"TU",-10),res=await test(target,"T/W");
        if(check.success && (!res.success || res.deg<check.deg)) {
          const order=num(target.system.characteristics?.wp?.total)<=45 && !has(target,/Fearless|Бесстраш|Псайкер|Psyker|Астартес|Инквизитор/i) && !num(target.system.psyker?.rating) && !target.hasPlayerOwner && num(target.system.threat)<8;
          await add(target,"sleeper",item.name,{},0,{permanent:true,spy:a.uuid,order});
          line+=order?" · приказ доступен":" · только наблюдение";
        } else line+=" · внедрение провалено";
        break;
      }
      case 2:{
        requireRule(isMachine(target) && !flags(target).necron?.ampoule,"Ампула уже действует или цель несовместима.");
        const status=["stunned","pinned","blinded","prone","burning"].find(k=>target.system.conditions?.[k]);
        await target.update({[field+"necron.ampoule"]:true});
        if(status) await restore(target,0,[status]);
        line+=" · следующий подъём +25 / +2";
        break;
      }
      case 3:{
        if(mode) {requireRule(await jam(target,false),"Нет оружия.");line+=" · охлаждение";}
        else {requireRule(flags(target).cryptek?.nodalSpent>0,"Заряды уже полны.");line+=" · заряды +"+await charge(target,await dice("1d5+2"));}
        break;
      }
      case 4:line+=" · ЖМ +"+await salvage(a);break;
      case 5:await remove(target,e=>e.key==="dysphoria" || e.psychicFear);await add(target,"stabiliser",item.name,{calm:1});break;
    }
    if(qty===1) await item.delete(); else await item.update({"system.quantity":qty-1});
    await story(a,reagents[key].name,[line]);
    return line;
  } finally {using.delete(item);}
}
