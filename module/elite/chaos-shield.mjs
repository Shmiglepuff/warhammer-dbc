// Дикий Псайкер. У щита собственные Раны и поглощение. Даже пробивший
// щит удар не доходит до персонажа и не расходует аблативные слои.
import { chaosState, chaosStamp, int, clamp, stat } from "./chaos-passives.mjs";
import { readVeilForScene } from "../constants/scene-nexus.mjs";
import { veilTotal } from "../constants/veil.mjs";
import { evalTest } from "../helpers/test.mjs";
import { applyChatMode } from "../helpers/utils.mjs";

const path = "flags.warhammer-dbc.chaosElite.";
const pending = new WeakMap();
function serialize(actor, fn) {
  const prior = pending.get(actor) || Promise.resolve();
  const task = prior.catch(()=>{}).then(fn);
  pending.set(actor,task);
  return task.finally(()=>{ if(pending.get(actor)===task) pending.delete(actor); });
}

export function chainShield(s) {
  const base = int(s.system.psyker?.rating);
  const current = int(s.system.psyker?.currentRating ?? base);
  const max = base * 3;
  const saved = s.read("shield",null);
  const value = clamp(saved?.value ?? max,max);
  const online = value>0 && (!saved?.broken || value===max);
  const wp = stat(s.actor,"wp")*(s.active("wither") ? 2 : 1);
  const shift = amount=>{
    const n=clamp(value+amount,max);
    return {value:n,broken:n===0 || (!online && n<max)};
  };
  return {base,current,wp,max,value,online,shift};
}

export async function interceptChaosShield(actor,d={}) {
  if (!actor || !int(d.rawDamage) || d.ignoreShield || d.ignoreDome || d.sanctified ||
      d.unsoakable || d.distortion || d.distortionRating>0 || !chaosState(actor).has("shield")) return null;
  return serialize(actor,async()=>{
    const s=chaosState(actor), q=chainShield(s);
    if(!s.has("shield") || !q.online)return null;
    const armor=d.ignoreArmor || d.warpSoak ? 0 : Math.max(0,q.base-int(d.penetration));
    const damage=Math.max(0,int(d.rawDamage)-armor-q.wp);
    const next=q.shift(-damage);
    if(damage)await actor.update({[path+"shield"]:chaosStamp(s.clock,next,"permanent")});
    const line="Щит Цепей · "+int(d.rawDamage)+" урона, AP "+armor+", W.b "+q.wp+
      " · Раны щита "+q.value+" → "+next.value+" / "+q.max+(next.broken ? " · отключён, избыток урона отброшен" : "");
    const Chat=globalThis.ChatMessage;
    if(Chat?.create)await Chat.create(applyChatMode({speaker:Chat.getSpeaker({actor}),content:"<p>"+line+"</p>"}));
    return {netDamage:0,blocked:true,woundsAfter:int(s.system.wounds?.value),criticalAfter:int(s.system.wounds?.critical),line,damage,...next};
  });
}

export function coronaSlots(s) {
  if(!s.has("corona"))return 0;
  const dragons=s.all.filter(i=>i.type==="talent" && /^(Dragon Monarch|Монарх Дракон)(\s*\/|$)/i.test(i.name) && !i.system?.disabled).length;
  return 1+Math.min(dragons,Math.floor(stat(s.actor,"int")/2));
}
export function coronaAP(s) {
  return Array.from({length:coronaSlots(s)},(_,i)=>clamp(s.read("vassal"+i,1),4));
}

// Один вызов на начало Хода. Защита от повторной доставки хука распространяется
// и на вассалов. Вне боя кнопки на листе позволяют отыграть отдельный Ход.
export function regenerateChaosShield(actor,lines=[],veil) {
  if(!actor)return;
  return serialize(actor,async()=>{
    const s=chaosState(actor);
    if(!s.has("shield") && !s.has("corona") && !s.has("converter"))return;
    const turn=s.clock.id ? [s.clock.id,s.clock.round,s.clock.turn].join("/") : "";
    if(turn && s.read("startTurn")===turn)return;
    const changes={};
    const save=(k,v,d)=>{changes[path+k]=chaosStamp(s.clock,v,d);};
    if(turn)save("startTurn",turn);
    if(s.has("converter") && int(s.system.energy?.value)<int(s.system.energy?.maxTotal)){
      changes["system.energy.value"]=int(s.system.energy?.value)+1;
      lines.push("Астральный Конвертер · +1 заряд");
    }
    if(s.has("shield")){
      const q=chainShield(s);
      const scene=actor.token?.parent ?? globalThis.game?.scenes?.current;
      const level=veil ?? (scene ? veilTotal(readVeilForScene(scene)) : 0);
      const next=q.shift(level<0 ? 0 : level>=3 ? q.base : q.current);
      if(next.value!==q.value){
        save("shield",next,"permanent");
        lines.push("Щит Цепей · "+q.value+" → "+next.value+" / "+q.max+(next.broken ? " · отключён" : " · активен"));
      }else if(level<0 && q.value<q.max)lines.push("Щит Цепей · отрицательное истончение Завесы, нет регенерации");
    }
    const ap=coronaAP(s).map((n,i)=>{
      const next=clamp(n+1,4);
      save("vassal"+i,next);
      return next;
    });
    if(ap.length)lines.push("Корона Полентия · ОД вассалов "+ap.join(", "));
    if(Object.keys(changes).length)await actor.update(changes);
  });
}

export function chainActions({s,key,summaryLine,action}) {
  const {has,read,system:sys,clock}=s;
  const q=chainShield(s);
  const cor=int(sys.corruption?.value),wb=stat(s.actor,"wp");
  const shift=(u,n)=>u.put("shield",q.shift(n),"permanent");
  const harm=async(u,n)=>{
    const roll=has("scars") ? await u.roll("1d100","Шрамы Цепей · Cor+10 ("+(cor+10)+")") : null;
    const test=roll!=null ? evalTest(roll,cor+10) : null;
    const lost=Math.max(0,n-(test?.success ? test.deg : 0));
    for(const k of ["s","t"])u.changes["system.charDamage."+k]=int(sys.charDamage?.[k])+lost;
    u.put("chainLoss",lost,"permanent");
  };
  if(key==="rejection")action("week","Неделя отторжения","−1 S и T, Шрамы Цепей учитываются автоматически",u=>harm(u,1));
  if(key==="heartFire") {
    if(!s.active(key))action("burn","Перегрузить Цепи","Один бросок на эPR и урон в S и T",async u=>{
      const n=await u.roll("1d5","Пламя Сердца · бонус к эPR и урон в S и T");
      await harm(u,n);u.put("heartFire",n,1);
    });
    if(s.active(key))summaryLine("Манифестация","+"+read(key)+" эPR следующей силы · урон в S и T "+read("chainLoss"));
  }
  if(key==="chains")summaryLine("Hoverer",String(wb*(s.active("alacrity")?2:1)));
  if(!has("shield") || !q.max)return;
  if(key==="shield"){
    summaryLine(q.online?"Активен":"Отключён",q.value+" / "+q.max+" Ран · AP "+q.base+" · W.b "+q.wp);
    if(!clock.id && q.value<q.max)action("regen","Начало Хода","Регенерация с учётом Завесы",u=>{u.regenerate=true;});
  }
  if(key==="residual" && q.value<q.max)action("absorb","Поглотить остаток","Развеяна поддерживаемая сила в пределах "+wb+" м",shift,{title:"эPR развеянной силы"});
  if(key==="deathEater" && q.value<q.max && (!clock.id || read("deathTurn")!==clock.round)){
    action("souls","Поглотить эхо","Разумные существа с душой в пределах "+cor+" м",async(u,n)=>{
      const tn=cor+5*(n-1);
      const r=evalTest(await u.roll("1d100","Пожиратель Смерти · предел "+tn),tn);
      if(r.success)shift(u,r.deg);
      u.put("deathTurn",clock.round);
    },{title:"Число умерших с начала предыдущего Хода"});
  }
  if(key==="overwhelm" && q.value===q.max && !s.active(key))action("drain","Разрядить щит","Автоматический Варп-Прорыв, поддержание максимум "+wb+" Ходов",u=>{
    shift(u,-q.max);u.put(key,1);
  });
  if(key==="overwhelm" && s.active(key))summaryLine("Прорыв","Следующая сила · эPR ×2, дополнительный Варп-Прорыв");
  if(key==="alacrity" && q.current && q.value>=q.current && !s.active(key))
    action("speed","Ускориться · −"+q.current,"Hoverer ×2, W вместо A на Dodge и Acrobatics до следующего Хода",u=>{shift(u,-q.current);u.put(key,1,"start");});
  if(key==="wither")action("charge","Восстановить щит · Реакция","2d10+5 урона в S и T, W.b щита ×2",async u=>{
    u.reactions=1;
    await harm(u,await u.roll("2d10+5","Иссушающий Заряд · урон в S и T"));
    shift(u,q.max);u.put(key,1,"end");
  });
}
