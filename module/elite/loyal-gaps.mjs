import { ownedLoyalRules, selectedEnemy, loyalRules } from "./loyal-rules.mjs";
import { tactics } from "./loyal-passives.mjs";
import { rollCard } from "./loyal-cycle.mjs";
import { evalTest } from "../helpers/test.mjs";

const ns="warhammer-dbc";
const root="flags."+ns+".loyalLedger.";
const book=a=>a.flags?.[ns]?.loyalLedger||{};
const warn=s=>{globalThis.ui?.notifications?.warn(s);return false;};
const info=s=>{globalThis.ui?.notifications?.info(s);return true;};
const num=v=>Number(v)||0;
const stat=(a,key)=>num(a?.system?.characteristics?.[key]?.total ?? a?.system?.characteristics?.[key]?.base);
const stages=["hatred","stronghold","price","champion","verdict"];
const current=(r,c)=>!!c?.started && r?.combat===c.id;
const stamp=c=>({combat:c?.started?c.id:null,round:c?.started?c.round:null});

export function prepareOrder(actor,rule,choice,action,targets,combat){
  const patch={},record={};
  let fate=action.fate||0;
  const prev=book(actor).used?.[rule.id];
  if(rule.id==="lastDuty"){
    const target=targets[0];
    if(!combat?.started||actor===target||!combat.turns.some(c=>c.actor?.uuid===target.uuid)||current(book(target).lastDuty,combat))return warn("Цель должна участвовать в бою и не получать приказ ранее.");
    if(target.system.wounds?.value>0&&!target.system.wounds?.critical)return warn("Нужны критические ранения.");
  }
  if(action.once&&combat?.started){
    if(current(prev,combat)&&(action.once==="combat"||prev.round===combat.round))return warn("Предел применений достигнут.");
    patch[root+"used."+rule.id]=stamp(combat);
  }
  if(rule.id==="cadence"){
    const primary=targets.map(t=>tactics(t).orders);
    if(primary.some(x=>x?.choice===choice&&x.source===actor.uuid))return warn("Нужен другой приказ.");
    if(current(prev,combat)){
      if(primary.some(x=>x?.source===actor.uuid))return warn("Повторный сдвоенный приказ требует другого отделения.");
      fate++;
    }
  }
  if(rule.id==="binary"){
    if(choice==="component") record.expires=num(globalThis.game?.time?.worldTime)+48*3600;
    else {
      const row=tactics(targets[0]).binary;
      if(row?.source!==actor.uuid||row.choice!=="component"||row.expires<=num(globalThis.game?.time?.worldTime))return warn("Требуется активный компонент А.");
    }
  }
  if(rule.id==="example"){
    record.kata=tactics(actor).kata?.choice;
    if(!record.kata||!ownedLoyalRules(actor).has("kata")||targets[0]===actor)return warn("Примите стойку и отметьте союзника.");
  }
  if(rule.id==="shepherd")record.will=stat(actor,"wp");
  if(rule.id==="relic"&&!actor.items.some(i=>i.type==="armor"&&i.system?.equipped&&/терминатор|terminator|катaфракт|cataphract/i.test(i.name)))return warn("Наденьте Терминаторскую броню.");
  if(fate){
    const value=num(actor.system.fate?.value);
    if(value<fate)return warn("Недостаточно ОС.");
    patch["system.fate.value"]=value-fate;
  }
  if(action.cognition){
    const value=num(actor.system.cognition?.value);
    if(value<action.cognition)return warn("Недостаточно Когниции.");
    patch["system.cognition.value"]=value-action.cognition;
  }
  return {patch,record};
}

export async function applyOrderCost(actor,rule,{patch}){
  if(rule.id==="lastDuty"){
    const combat=globalThis.game?.combat;
    const member=combat?.turns?.find(c=>c.actor?.uuid===actor.uuid);
    if(!member)return warn("Мистресса должна участвовать в бою.");
    const {consumeActorReaction}=await import("../automation/combat/reactions/state-sync.mjs");
    if(!(await consumeActorReaction(actor,"other",member)).ok)return warn("Нет свободной Реакции.");
  }
  if(Object.keys(patch).length)await actor.update(patch);
  if(rule.id==="relic"){
    const shield=actor.items.find(i=>i.system?.equipped && i.flags?.[ns]?.shieldOverloaded &&
      (i.type==="shield" || /storm shield|штормовой щит|силовое поле|force field/i.test(i.name)));
    if(shield)await shield.update({["flags."+ns+".shieldOverloaded"]:false});
  }
}

export function directSummary(a,def,summary){
  const b=book(a), row=(tag,text)=>summary.push({tag,text:String(text)});
  switch(def.id){
    case "secrecy":row("Обет",b.broken?"Нарушен":"Соблюдается · +2 W.b");break;
    case "anathemaPrayer":row("Катехизис Изгнания","Полудействие · бонус фокуса к Экзорцизму +"+num(b.prayerFocus));break;
    case "litany":row("Подвиги",(b.feats||0)+" / 5");break;
    case "quarry":row("Ступени",b.sleep?"Спят":"Действуют");break;
    case "cleanse":row("Очищение",(b.cleanse?.points||0)+" / 3 · убийств для Провала "+(b.cleanse?.kills||0)+" / 2");break;
    case "redeemed":row("Тяжёлые бои",b.pardoned?"Прощение получено":b.battles||0);break;
    case "coverUp":if(b.cell)row("Ячейка","Характеристики "+b.cell.mean+" · Реквизиция "+b.cell.req);break;
    case "unfallen":if(b.banner)row("Знамя","До конца раунда "+b.banner);break;
  }
  if(!summary.length)row("Действие",Object.values(def.buttons)[0]);
}

const afterFate=(actor,patch)=>{
  if(!(actor.system.fate?.value>0))return false;
  patch["system.fate.value"]=actor.system.fate.value-1;
  return true;
};

export async function directAction(actor,def,choice){
  const game=globalThis.game, combat=game?.combat;
  const b=book(actor), s=actor.system, target=selectedEnemy();
  const patch={}, write=(k,v)=>{patch[root+k]=v;};
  const inf=stat(actor,"inf"), infBase=num(s.characteristics.inf?.base);
  const number=num(choice.replace(/\D/g,""));
  const once=(key,round=false)=>{
    if(!combat?.started)return true;
    if(current(b[key],combat)&&(!round||b[key].round===combat.round))return false;
    write(key,stamp(combat));return true;
  };
  switch(def.id){
    case "anathemaPrayer":write("prayerFocus",5*number);break;
    case "secrecy":{
      const broken=choice==="break";
      if(broken){
        const {engineOf,setEngineValue}=await import("../loyalists/engine.mjs");
        const e=engineOf(actor,"Паладин Серых Рыцарей");
        if(e)await setEngineValue(actor,0,e);
        for(const key of Object.keys(b.names||{}))write("names."+key+".count",0);
      }
      write("broken",broken);break;
    }
    case "pilgrims":{
      if(!game.user.isGM)return warn("Создать Орду может ведущий.");
      const previous=game.actors.find(x=>x.type==="horde"&&x.flags?.[ns]?.pilgrimsOf===actor.uuid);
      if(previous)return previous.sheet.render(true);
      const host=await game.actors.documentClass.create({
        type:"horde",name:"Пилигримы · "+actor.name,
        flags:{[ns]:{pilgrimsOf:actor.uuid}},
        system:{magnitude:{start:15,value:15},traits:"Fanatic / Фанатик"}
      },{renderSheet:false});
      if(!host)return false;
      write("pilgrims",host.uuid);break;
    }
    case "echo":{
      if(!target?.isOwner||actor===target||!combat?.started)return warn("В бою отметьте одного доступного союзника.");
      if(!once("echo"))return warn("Круг уже передан.");
      if(!ownedLoyalRules(target).has("circle")){
        const {name,type}=loyalRules.get("circle");
        await target.createEmbeddedDocuments("Item",[{name,type,flags:{[ns]:{echoCombat:combat.id}}}]);
      }
      const marks={};
      for(const [key,row] of Object.entries(b.circles||{})){
        if(row.combat!==combat.id||!row.count)continue;
        if(!(book(target).circles?.[key]?.count>=row.count))marks[root+"circles."+key]={...row};
        write("circles."+key+".count",0);
      }
      if(Object.keys(marks).length)await target.update(marks);
      break;
    }
    case "rites":
      if(choice==="halo"){
        if(!once("halo"))return warn("Переброс уже использован.");
        await rollCard(actor,"1d100","Переброс Железного Нимба · окончательный");
      }else if(!target||target===actor||!afterFate(actor,patch))return warn("Нужны подчинённый и 1 ОС.");
      break;
    case "redeemed":
      if(choice==="battle"){
        if(!once("battle"))return warn("Этот бой уже зачтён.");
        write("battles",Math.min(3,num(b.battles)+1));
      }else{
        if(num(b.battles)<(choice==="mercy"?3:2))return warn("Недостаточно тяжёлых сражений.");
        write("pardoned",true);
      }
      break;
    case "cleanse":{
      const {kills=0,points=0}=b.cleanse||{},cor=num(s.corruption?.value);
      if(choice==="reset"){write("cleanse",{kills:0,points:0});break;}
      if(points>=3||cor<=10)return warn("Достигнут предел очищения.");
      const waited=choice==="failure"&&!kills;
      if(!waited)patch["system.corruption.value"]=cor-1;
      write("cleanse",{kills:choice==="failure"?Number(waited):kills,points:points+Number(!waited)});
      break;
    }
    case "purity":{
      const targets=new Set(Array.from(game.user.targets,t=>t.actor).filter(Boolean));
      if(!targets.size||[...targets].some(t=>t===actor||!t.isOwner||!t.system.corruption))return warn("Отметьте доступных союзников.");
      const cost=Math.max(1,Math.floor(number/2));
      for(const t of targets)await t.update({"system.corruption.value":num(t.system.corruption.value)+cost});
      return info("Порча +"+cost+" · целей "+targets.size);
    }
    case "master":
    case "statistics":{
      if(choice==="mandate"){
        if(!target||target===actor)return warn("Отметьте Наставника.");
        return info("Inf Наставника для проверки · "+Math.min(inf+15,stat(target,"inf")));
      }
      const threshold=choice==="logic"?num(s.skills?.logic?.total):60;
      const rv=await rollCard(actor,"1d100",def.label+" · предел "+threshold);
      const result=evalTest(rv,threshold);
      return info((result.success?"Успехов ":"Провалов ")+result.deg);
    }
    case "debts":
    case "tribunal":
      if(!target||target===actor)return warn("Отметьте одного персонажа.");
      return info(def.id==="debts"?"Верхний предел Inf цели · "+Math.max(inf+15,stat(target,"inf")):
        stat(target,"inf")<inf?"Inf подданного ниже":"Inf недостаточно");
    case "momentum":{
      if(!combat?.started||!once("momentum",true))return warn("Нужен активный бой, не чаще раза за раунд.");
      const {consumeActorReaction,getTypedReactions}=await import("../automation/combat/reactions/state-sync.mjs");
      const member=combat.turns.find(c=>c.actor?.uuid===actor.uuid);
      if(!member)return warn("Персонаж не участвует в бою.");
      if(!getTypedReactions(actor,member).base)patch["system.fatigue.value"]=num(s.fatigue.value)+1;
      else if(!(await consumeActorReaction(actor,"other",member)).ok)return warn("Реакция недоступна.");
      break;
    }
    case "quarry":write("sleep",choice==="sleep");break;
    case "litany":{
      const n=num(b.feats);
      if(n>=5||n>0&&!ownedLoyalRules(actor).has(stages[n-1]))return warn("Предыдущая Ступень не изучена или Подвиги завершены.");
      if(!game.user.isGM)return warn("Подвиг подтверждает ведущий.");
      write("feats",n+1);
      if(choice==="feat")patch["system.characteristics.inf.base"]=infBase+1;
      if(s.fate?.value<s.fate?.max)patch["system.fate.value"]=s.fate.value+1;
      break;
    }
    case "coverUp":{
      if(infBase<number)return warn("Недостаточно Inf.");
      patch["system.characteristics.inf.base"]=infBase-number;
      write("cell",{mean:20+number*5,req:Math.floor(number/2)});break;
    }
    case "unfallen":
      if(!combat?.started||!afterFate(actor,patch)||!once("held"))return warn("Требуется 1 ОС и активный бой.");
      if(actor.flags?.[ns]?.activePrayer?.rounds>0)patch["flags."+ns+".activePrayer.rounds"]=Math.max(2,actor.flags[ns].activePrayer.rounds);
      write("banner",combat.round+1);break;
    case "voxNet":
    case "iconSaint":{
      if(choice==="prayer"){
        const prayer=actor.flags?.[ns]?.activePrayer;
        if(!prayer?.id||!(prayer.rounds>0)||prayer.iconSaint)return warn("Нужна ещё не продлённая Молитва Святого.");
        patch["flags."+ns+".activePrayer"]={...prayer,rounds:Math.min(6,num(prayer.rounds)+1),allies:num(prayer.allies)+2,iconSaint:true};
        break;
      }
      const {choose,number:input}=await import("./xenos-dialog.mjs");
      const vox=def.id==="voxNet";
      const values=await choose(def.label,"Рассчитать",vox?input("rating","Haywire",6,0,100):
        input("turns","Раундов",1,1,6)+input("targets","Целей",1,1,999)+input("radius","Радиус, м",1,0,9999));
      if(!values)return false;
      return info(vox?(Number(values.rating)<=6?"Помехи проигнорированы":"Интенсивность выше предела сети"):
        "Раундов "+Math.min(6,Number(values.turns)+1)+" · целей "+(Number(values.targets)+2)+" · радиус "+(Number(values.radius)+2)+" м");
    }
    default:return false;
  }
  await actor.update(patch);
  return true;
}
