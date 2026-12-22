import { int,clamp,stat,total,executionLimit,seals,sealCost } from "./chaos-passives.mjs";
import { coronaAP } from "./chaos-shield.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";

const permanent="permanent";
const shapeNames={armor:"Natural Armour",flyer:"Flyer",s:"S",t:"T",ag:"A",ws:"WS",bs:"BS",int:"I",wp:"W",per:"P",fel:"F"};
const shape=points=>({points,left:points,...Object.fromEntries(Object.keys(shapeNames).map(k=>[k,0]))});
export function ritualActions({s,key,summaryLine:line,action:act,set,heal}){
  const {actor,system:sys,has,read,active,clock,cor}=s;
  const ib=stat(actor,"int"),wb=stat(actor,"wp"),pb=stat(actor,"per");
  const once=k=>!clock.id || read(k,-1)!==clock.round;
  const used=(u,k)=>u.put(k,clock.round);
  const spend=(n=1)=>u=>u.spend(n);
  const ask=(title,max=100,min=1)=>({title,max,min});
  if(has("trophy") && ["trophy","judgment","triumph","prey","final","execution","leap","mist"].includes(key)){
    const engine="Мастер Казней";
    const saved=["warhammer-dbc","warhammer-dbc-automation"].map(ns=>actor.flags?.[ns]?.eliteEngines)
      .map(e=>e?.[engine] ?? e?.["master-of-executions"]).find(Boolean)||{};
    const pool=clamp(saved.counters?.trophies,pb);
    const change=(u,n)=>{u.changes["flags.warhammer-dbc.eliteEngines."+engine]={
      ...saved,counters:{...saved.counters,trophies:clamp(pool+n,pb)}
    };};
    line("Трофеи",pool+" / "+pb);
    if(key==="trophy"){
      if(pool<pb)act("claim","Забрать трофей","Убийство достойной цели подтверждает ведущий",
        (u,n)=>change(u,has("triumph")?executionLimit(n):1),has("triumph")?ask("Inf цели",999,0):null);
      if(pool)act("spend","Трофей вместо ОБ","Выслеживание, преследование или бой с достойной целью",u=>change(u,-1));
    }
    if(key==="judgment" && pool<pb)act("restore","Исполнить приговор","С согласия ведущего",change,ask("Восстановить Трофеев",pb-pool));
    if(key==="prey"){
      if(active(key))act("clear","Снять метку","Добыча погибла",set(key,0,permanent));
      if(pool)act("mark","Отметить · 1 Трофей","Видит добычу до "+total(s,"per")+" м, Преимущество на Казнь",u=>{change(u,-1);u.put(key,1,permanent);});
    }
    if((key==="mist" || (key==="leap" && pool)) && has("mist") && once("mistRound")
      && !s.all.some(i=>i.type==="armor" && i.system?.equipped && /terminator|exosuit/.test(i.system.armorType))){
      act("mist",key==="mist"?"Телепорт · "+pb+" м":"Натиск · 1 Трофей","Свобода от захвата и пут, не удаляться от добычи",u=>{
        used(u,"mistRound"); if(key==="leap")change(u,-1);
        for(const k of ["grappled","bound"])if(sys.conditions?.[k])u.changes["system.conditions."+k]=false;
      });
    }
    if((key==="execution" || key==="final") && has("execution")){
      const seq=active(key);
      if(!seq && once("executionRound") && (key!=="final" || pool)){
        act("start",key==="final"?"Начать · 1 Трофей":"Начать Казнь","Двуручное оружие в двуручном хвате",(u,n)=>{
          if(key==="final")change(u,-1);
          used(u,"executionRound");u.put(key,{index:1,max:executionLimit(n)+1,inf:n},"start");
        },ask("Inf достойной цели",999,0));
      }else if(seq){
        line("Атака",seq.index+" / "+seq.max+(key==="final"?" · Extreme "+(10-seq.index)+" · Proven "+(4+seq.index):""));
        if(seq.index<seq.max)act("next","Цель жива · ещё атака","То же оружие и база, Обычная Атака",set(key,{...seq,index:seq.index+1},"start"));
        act("kill","Убил · получить Трофеи","Завершить Казнь, начислить Трофеи один раз",u=>{
          change(u,has("triumph") ? executionLimit(seq.inf) : 1);
          if(key==="final")u.put("executionFear",1,1);
          u.put("prey",0,permanent);u.put(key,0);
        });
        act("end","Завершить","Без Трофеев",set(key,0));
      }
    }
  }
  if(key==="dominion")act("seal","Создать печать · 1 ОБ","Требуются железо, сталь и Сломленный демон",spend());
  if(key==="forgeOne")act("forge","Собрать · 1 ОБ","Известный паттерн R3 и ниже за сутки",spend());
  if(key==="runDown"){
    if(!read(key) && once("runRound"))act("start","Усилить машину · 1 ОБ","+30 ко всем характеристикам и 1 ОБ до следующего Хода",u=>{u.spend();used(u,"runRound");u.put(key,1);});
    if(read(key))act("end","Расплата","В начале следующего Хода",async u=>{
      for(const [f,t] of [["3d10","Потеря Структуры"],["1d5","Раунды Беспомощности"],["1d5","Потеря W демона"]])await u.roll(f,t);
      u.put(key,0);
    });
  }
  if(key==="mold"){
    act("donors","Бонус доноров","1d5 за каждого, до шести",(u,n)=>u.roll(n+"d5","Лепка Плоти · дополнительные Успехи"),ask("Число доноров",6));
    act("fail","Осложнение","R Критический Эффект в торс",(u,n)=>u.roll("1d10-2+"+n,"Лепка Плоти · R Критический Эффект в торс"),ask("Провалы"));
  }
  const flesh=has("eidolon") ? clamp(read("eidolon"),2*cor) : 0;
  if(key==="eidolon"){
    line("Плоть",flesh+" / "+2*cor);
    if(flesh<2*cor)act("gain","Поглотить","После Medicae+0",(u,n)=>u.put(key,clamp(flesh+n,2*cor),permanent),ask("T.b жертвы"));
    if(flesh){
      const lost=int(sys.wounds?.max)-int(sys.wounds?.value);
      if(lost>0)act("heal","Восстановить Раны","1 Плоть за Рану",(u,n)=>{heal(u,n);u.put(key,flesh-n,permanent);},ask("Число Ран",Math.min(flesh,lost)));
      act("reroll","Переброс / усиление","Безумно Податливый",set(key,flesh-1,permanent));
    }
  }
  if(key==="narcissus" && has("malleable")){
    line("Постоянные Успехи",String(int(read(key))));
    act("record","Завершить ритуал","Записать новый постоянный минимум и распределить заново",(u,n)=>{
      u.put(key,n,permanent);u.put("malleable",shape(n),permanent);
    },ask("Успехи ритуала",100,Math.max(1,int(read(key)))));
  }
  if(key==="malleable"){
    const state=active(key);
    const min=int(active("narcissus"));
    const duration=min ? permanent : "battle";
    if(!state){
      const start=pay=>(u,n)=>{if(pay)u.spend();else u.put("eidolon",flesh-1,permanent);u.put(key,shape(n));};
      act("shape","Измениться · 1 ОБ","Полудействие, Medicae−10",start(true),ask("Успехи"));
      if(flesh)act("flesh","Измениться · 1 Плоть","Вместо ОБ",start(false),ask("Успехи"));
    }else{
      line("Лепка",state.left+" / "+state.points+" свободно");
      if(state.left)for(const [k,name] of Object.entries(shapeNames))
        act("add"+k,"+1 "+name,"1 Успех за рейтинг",set(key,{...state,left:state.left-1,[k]:int(state[k])+1},duration));
      act("reset","Перераспределить","Полное действие и Medicae−10",set(key,shape(state.points),duration));
      if(state.points>min)act("loss","Провал W+0","Перераспределите оставшиеся Успехи",(u,n)=>{
        const points=Math.max(min,int(state.points-n));u.put(key,points?shape(points):0,duration);
      },ask("Провалы"));
    }
  }
  if(key==="apollyon")act("repeat","Повторить ритуал · 1 ОБ","8 часов в день, Успехи суммируются",spend());
  if(key==="form")act("mutation","Медитация · 1 ОБ","9 часов, после For.Lore(Warp)−10 на 5+ Успехов можно выбрать мутацию",spend());
  if(key==="staff"){
    const occult=(sys.groupSkills?.scholasticLore || []).find(r=>/^(occult|оккультизм)$/i.test(r.spec || r.name));
    const rank=int(SKILL_RANKS[occult?.rank]?.bonus);
    if(active(key))line("Посох","+"+read(key)+" к следующей манифестации");
    else if(once("staffRound")){
      for(const item of s.all.filter(i=>i.type==="weapon" && i.system?.equipped && /посох|staff/i.test(i.name))){
        const bonus=rank+({good:5,best:10}[item.system.quality] || 0);
        if(bonus)act("focus"+item.id,item.name+" · +"+bonus,"Психосиловой посох в двуручном хвате, минимум полудействие",u=>{
          u.put(key,bonus,"start");used(u,"staffRound");
        });
      }
    }
  }
  if(key==="magus"){
    act("exclude","Исключить союзников · 1 ОБ","Только свой Феномен в поле зрения",spend());
    act("transfer","Перенести Прорыв · 3 ОБ","Цель в поле зрения до 9 м",spend(3));
  }
  if(key==="innerEye"){
    const deg=int(active(key));
    if(!deg)act("fix","Зафиксировать · 1 ОБ","После успешного Пси-Чутья",(u,n)=>{u.spend();u.put(key,n);},ask("Успехи"));
    else{
      line("Пси-Чутьё",deg+" Усп. при прежних модификаторах");
      act("adjust","Учесть разницу","Без бонусов от ОБ",(u,n)=>u.put("eyeResult",Math.max(1,deg+Math.trunc(n/10))),ask("Разница модификаторов",200,-200));
      if(read("eyeResult"))line("С поправкой",read("eyeResult")+" Усп.");
      act("end","Завершить","Сбросить Успехи",u=>{u.put(key,0);u.put("eyeResult",0);});
    }
  }
  if(key==="unlimited"){
    const deg=int(active(key));
    if(!deg)act("triple","Утроить · 1 ОБ","Против встречного теста или капюшона",(u,n)=>{u.spend();u.put(key,n*3);u.put("powerResult",0);},ask("Успехи"));
    else{
      line("Контрмеры",deg+" Усп.");
      act("divide","Итог","Добавьте Провалы противника после деления",(u,n)=>{u.put("powerResult",Math.ceil((deg-n)/3)+1);u.put(key,0);},ask("Снято Успехов",deg,0));
    }
    if(read("powerResult"))line("Осталось",read("powerResult")-1+" Усп. плюс Провалы противника");
  }
  if(key==="mirror" && once("mirrorRound")){
    const powers=s.all.filter(i=>i.type==="psychicPower" && (i.system?.effects?.targetScope || "self")==="self" && (i.system?.isSustained || i.flags?.["warhammer-dbc"]?.mirrorSoul));
    if(powers.length)act("swap","Обменяться силами","Только поддерживаемые на себе психосилы",u=>{
      u.powers=powers.map(i=>({_id:i.id,"system.isSustained":!i.system.isSustained,"flags.warhammer-dbc.mirrorSoul":!!i.system.isSustained}));
      used(u,"mirrorRound");
    });
  }
  if(key==="savant"){
    act("xp","Лимит второй силы","Цена приобретённой психосилы ÷2 вниз",(u,n)=>u.put(key,Math.floor(n/2),permanent),ask("Стоимость в опыте",100000));
    if(active(key))line("Бесплатно","Вторая сила до "+read(key)+" опыта");
  }
  if(key==="harvest"){
    const n=clamp(read(key),20);
    line("Контейнер",n+" / 20 Усп.");
    if(n<20)act("progress","Изготовление","Комбинированный Tech-Use−20 и Medicae−20",(u,m)=>u.put(key,clamp(n+m,20),permanent),ask("Успехи"));
    else act("extract","Извлечь мозг","Medicae−30 · 4+ Провала уничтожают мозг",set(key,0,permanent));
  }
  if(has("corona") && ["corona","channel","awakening","dragon"].includes(key)){
    const slots=coronaAP(s);
    line("Вассалы",slots.map((n,i)=>"№"+(i+1)+" · "+n+"/4 ОД").join(", "));
    if(key==="corona" && !clock.id)act("turn","Начало Хода","+1 ОД каждому активному вассалу",u=>{u.regenerate=true;});
    for(const [i,n] of slots.entries()){
      const field="vassal"+i,label="№"+(i+1)+" · ";
      if(key==="corona"){
        for(const [cost,name] of [[1,"Свободное"],[2,"½ / Реакция"],[4,"Полное"]])if(n>=cost)
          act("cast"+i+"-"+cost,label+name,"Потратить "+cost+" ОД вассала",set(field,n-cost));
        if(once("switchRound"))act("switch"+i,label+"Заменить","Новый вассал с 1 ОД",u=>{used(u,"switchRound");u.put(field,1);});
      }
      if(key==="channel")act("sustain"+i,label+"Поддержание","Половина ОД вниз",(u,m)=>u.put(field,n-Math.floor(m/2)),ask("Обычная стоимость",Math.min(4,n*2+1)));
      if(key==="awakening" && once("awakeRound"))act("wake"+i,label+"Пробудить","Встречный W+0 против W+0, при провале вассал перехватывает контроль",u=>{used(u,"awakeRound");u.put(field,4);});
    }
  }
  if(has("seal") && ["seal","subjugator","insorcism","levy","fleeting","blackHand"].includes(key)){
    const list=seals(s), peak=Math.max(0,...list.map(i=>i.inf));
    line("Печати",list.length+" · T −"+list.reduce((v,i)=>v+sealCost(i.inf),0));
    if(key==="subjugator")line("Пси-Чутьё",peak>=71?"автоматически":(peak>=51?1:peak>=31?2:3)+" Усп.");
    if(key==="seal")act("bind","Запечатать Имя","После ритуала в пределах W м",(u,inf)=>u.put("seal",[...list,{inf}],permanent),ask("Inf демона, 0 если нет",999,0));
    for(const [i,d] of list.entries()){
      const label="№"+(i+1)+" · Inf "+d.inf;
      if(key==="seal")act("release"+i,"Снять "+label,"Часовой ритуал, восстановить T",set("seal",list.filter((_,x)=>x!==i),permanent));
      if(!has("insorcism") || key==="seal" || key==="subjugator")continue;
      const wait=(wb+Math.floor(d.inf/10))*3600;
      const change=(u,v)=>u.put("seal",list.map((entry,j)=>j===i?v:entry),permanent);
      if(d.until>clock.time){line(label,"Изгнан · ещё "+Math.ceil((d.until-clock.time)/3600)+" ч");continue;}
      if(d.summoned){
        if(key==="insorcism")act("dismiss"+i,"Изгнан "+label,"Запрет призыва на "+wait/3600+" ч",u=>change(u,{inf:d.inf,until:clock.time+wait}));
        continue;
      }
      if(key==="levy" && d.inf<31)continue;
      const damage=d.inf>=31?sealCost(d.inf):0;
      const hint={levy:"Свита до "+sealCost(d.inf)+" демонов",fleeting:"В оружии или машине "+wb+" Ходов",blackHand:"Одержимость до разрыва контакта",insorcism:"В пределах "+wb+" м до "+wb+" суток"}[key];
      act("invoke"+i,label,hint+" · R в голову "+damage,u=>{
        const hp=int(sys.wounds?.value);
        if(damage){
          u.changes["system.wounds.value"]=int(hp-damage);
          if(damage>hp)u.changes["system.wounds.critical"]=int(sys.wounds?.critical)+damage-hp;
        }
        change(u,key==="fleeting"?{inf:d.inf,until:clock.time+5*wb+wait}:{inf:d.inf,summoned:true});
      });
    }
  }
  if(key==="eight"){
    const n=int(read(key));
    line("Просрочка",n+" нед. · −"+n*10+" на тесты архетипа");
    act("late","Неделя без жертвы","Ещё −10",set(key,n+1,permanent));
    if(n)act("done","Жертва найдена","Снять штраф",set(key,0,permanent));
  }
  if(key==="hypno" || (key==="call" && has("hypno"))){
    const n=int(read("hypno"));
    line("Гипноз",n+" Усп. · W с поправкой "+(total(s,"wp")-10*int(active("eight")))+" до развития навыка");
    if(key==="hypno"){
      act("record","Сеанс","8 часов, после встречного теста",(u,n)=>u.put(key,n,permanent),ask("Оставшиеся Успехи",100,0));
      if(n)act("order","Команда / ответ","1 Успех",set(key,n-1,permanent));
    }
    if(n>=3)act("edit",key==="call"?"Подмена сообщений":"Изменить память","3 Успеха",set("hypno",n-3,permanent));
  }
  if(key==="proxy")act("proxy","Личность · 1 ОБ","4 часа работы с добровольцем",spend());
  if(key==="paper" && sys.fate?.value)act("pay","Потратить ОБ","Масштаб определяет ведущий",(u,n)=>u.spend(n),ask("Расход ОБ",sys.fate.value));
  if(key==="teacher")line("Курс",10*ib+" учеников за час · до "+2*ib+" курсов на NPC в месяц");
  if(has("agitator") && ["agitator","masses","justice","tide","martyrs","hail","zeal"].includes(key)){
    const mob=read("agitator"),mag=mob?.until>clock.time ? int(mob.value) : 0;
    if(mob && mob.until<=clock.time)line("Орда","Прошло 4 часа, командование завершено");
    const cap=int(mob?.max);
    const boost=has("masses")?Math.min(mag,Math.ceil(total(s,"fel")/2)):0;
    const change=(u,n)=>u.put("agitator",{...mob,value:clamp(mag+n,cap)},permanent);
    if(mag)line("Магнитуда",mag+" / "+cap+" · в присутствии "+(mag+boost));
    if(key==="agitator"){
      act("rally","Собрать Орду","После успешной речи, 4 часа",(u,n)=>u.put(key,{value:10*n,max:10*n,until:clock.time+14400},permanent),ask("Успехи речи"));
      if(mag)act("loss","Урон Орде","Списать Магнитуду",(u,n)=>change(u,-n),ask("Полученный урон",mag));
    }
    if(mag && key==="justice")act("recover","Восстановить","После Charm+0, Орда пропускает Ход",async(u,n)=>change(u,await u.roll("2d10+"+n,"Правосудие Толпы · Магнитуда")),ask("Успехи"));
    if(mag && key==="zeal")act("frenzy","Ярость · 1 ОБ","Урон списывается в конце Хода",u=>{u.spend();u.put(key,1);});
    if(mag && key==="hail")act("throw","Град","Одна метательная атака",(u,n)=>u.roll(n+"d10","Град · +"+n*10+" на попадание, добавочный урон"),ask("Пожертвовано атак",3));
    if(mag && key==="tide"){
      act("command","Команда","При концентрации на цели Размером 2+",(u,n)=>u.put(key,mag+boost+10*(n-4),1),ask("Успехи Команды",100,4));
      if(active(key)){
        line("Атлетика","+"+read(key));
        act("lift","Усилие","Урон Орде от давки",async(u,n)=>{
          change(u,-await u.roll("1d5+"+Math.ceil(n/2),"Сдвиг "+500*n+" кг, переворот "+1000*n+" кг, урон S.b+"+n+" · урон Орде"));
          u.put(key,0);
        },ask("Успехи Атлетики"));
      }
    }
  }
}
