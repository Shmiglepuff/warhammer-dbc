import { chaosStamp,chaosState,int,stat,total,clamp } from "./chaos-passives.mjs";
import { evalTest } from "../helpers/test.mjs";
import { resolveWeaponGrips } from "../constants/combat.mjs";
import { hasChaosRule } from "./chaos-rules.mjs";

const ns="warhammer-dbc";
const path="flags."+ns+".chaosElite.";
const permanent="permanent";
export function disorderFloor(s,key){
  if(!s.has(key))return null;
  if(key==="avarice")return {name:"Перфекционизм",severity:-2};
  if(key==="dream")return {name:"Психопатия",severity:s.cogitor.stage-1};
  if(key==="vengeful")return {name:"Ненависть",severity:s.revenant.stage};
  if(key==="hunter")return {name:"Психопатия",severity:0};
  return null;
}
export function protectDisorder(item,changes){
  if(item?.type!=="mentalDisorder" || !item.parent || (changes.system?.severity??changes["system.severity"])==null)return;
  const s=chaosState(item.parent);
  const floor=Math.max(...["hunter","avarice","dream","vengeful"].map(k=>disorderFloor(s,k)).filter(d=>d?.name===item.name).map(d=>d.severity));
  if(!Number.isFinite(floor))return;
  if(changes.system?.severity<floor)changes.system.severity=floor;
  if(changes["system.severity"]<floor)changes["system.severity"]=floor;
}
const ask=(title,max=100,min=1)=>({title,max,min});
const weapons=s=>s.all.filter(i=>i.type==="weapon");
const editable=a=>a?.isOwner && typeof a.update==="function";
const editTargets=targets=>{
  if(!targets.length || !targets.every(editable))throw new RangeError("Отметьте цели, листы которых можете изменять. Для остальных нужен ведущий.");
};
function grant(u,targets,clock,key,value,duration){
  editTargets(targets);
  u.apply=async()=>{
    for(const a of targets)await a.update({[path+key]:chaosStamp(clock,value,duration)});
  };
}

export function gapActions({s,key,summaryLine:line,action:act,set,heal}){
  const {actor,system:sys,has,read,active,clock,cor}=s;
  const targets=()=>[...new Set(Array.from(globalThis.game?.user?.targets||[],t=>t.actor).filter(a=>a && a!==actor))];
  const one=()=>{
    const list=targets();
    if(list.length!==1)throw new RangeError("Отметьте одну цель.");
    editTargets(list);return list[0];
  };
  const once=k=>!clock.id || read(k,-1)!==clock.round;
  const cog=int(sys.cognition?.value);
  const spendCog=(u,n)=>{u.changes["system.cognition.value"]=cog-n;};
  const disorder=disorderFloor(s,key);
  if(key==="potence")for(const w of weapons(s)){
    const saved=w.flags?.[ns] || {};
    if(!saved.potence && (w.system.weaponClass!=="melee" || !resolveWeaponGrips(w).includes("2р")))continue;
    act("potence"+w.id,(saved.potence?"Обычный хват · ":"Одной рукой · ")+w.name,"Двуручный профиль одной рукой с Балансом −2",u=>{
      u.apply=()=>w.update(saved.potence
        ? {["flags."+ns+".-=potence"]:null}
        : {["flags."+ns+".potence"]:true,["flags."+ns+".hudGrip"]:"2р"});
    });
  }
  if(disorder){
    const item=s.all.find(i=>i.type==="mentalDisorder" && i.name===disorder.name);
    line(disorder.name,"Минимум Тяжести "+disorder.severity);
    if(!item || Number(item.system.severity)<disorder.severity)act("disorder",item?"Поднять Тяжесть":"Добавить расстройство",disorder.name,u=>{
      u.apply=async()=>{
        if(item)return item.update({"system.severity":disorder.severity});
        const {DISORDER_LIBRARY}=await import("../constants/fear-tables.mjs");
        const d=DISORDER_LIBRARY.find(d=>d.name===disorder.name);
        await actor.createEmbeddedDocuments("Item",[{type:"mentalDisorder",name:d.name,system:{severity:disorder.severity,testChar:"wp",testMod:d.testMod,description:d.desc}}]);
      };
    });
  }
  if(key==="strange" && once("strangeTurn"))act("reaction","Дополнительная Реакция","Хвост, механодендрит или бонусное Повалить, кроме Furious Assault",set("strangeTurn",clock.round));
  if(key==="seeker" && has("rune"))act("aim",active(key)?"Отмена":"Точный выстрел","После Mind Over Matter W+0, снять штраф избирательной стрельбы",set(key,active(key)?0:1,"start"));
  if(key==="militarius" && once("militariusRound"))act("knock","Повалить цель","После успешного приёма за задержанное действие в стойке Часовой",u=>{
    const victim=one();
    if(hasChaosRule(victim,"ordinator") && Number(sys.sizeTotal??sys.size??0)<=Number(victim.system.sizeTotal??victim.system.size??0))
      throw new RangeError("Ординатора может повалить только персонаж большего Размера.");
    u.put("militariusRound",clock.round);
    u.apply=()=>victim.update({"system.conditions.prone":true});
  });
  const bonus=(k,label,hint,duration="battle")=>{
    if(!active(k))act("start",label,hint,u=>{u.spend();u.put(k,1,duration);});
    else act("off","Завершить","Без возврата ОБ",set(k,0));
  };
  if(key==="distill"){
    const pool=int(read(key));
    line("Горсти пыли",String(pool));
    act("dust","Распылить · Реакция","После убийства звуковым оружием",u=>{u.reactions=1;u.put(key,pool+1,permanent);});
    if(pool)act("dose","Приготовить дозу","Расход одной горсти за дозу",set(key,pool-1,permanent));
  }
  if(key==="rust"){
    for(const i of s.all.filter(i=>["weapon","armor","gear","forcefield"].includes(i.type) && ["poor","common"].includes(i.system?.quality))){
      const poor=i.system.quality==="poor";
      act("rust"+i.id,i.name+" → "+(poor?"Good":"Poor"),poor?"Немистический предмет после 7 часов":"Мистический предмет после 7 дней",u=>{
        u.powers=[{_id:i.id,"system.quality":poor?"good":"poor"}];
      });
    }
  }
  if(key==="rotSmith"){
    const queue=Array.isArray(read(key))?read(key):[];
    for(const [kind,name] of [["knife","Нож"],["head","Голова"]]){
      act(kind,name+" · заразить","5 мин работы, затем выдержать 7 часов",set(key,[...queue,{kind,time:clock.time+25200}],permanent));
    }
    for(const [i,entry]of queue.entries()){
      const name=entry.kind==="knife"?"Чумной нож":"Чумная граната";
      if(entry.time>clock.time)line(name,"Осталось "+Math.ceil((entry.time-clock.time)/60)+" мин");
      else act("collect"+i,"Забрать · "+name,"Забрать созревший предмет",u=>{
        u.put(key,queue.filter((_,j)=>i!==j),permanent);
        u.apply=()=>actor.createEmbeddedDocuments("Item",[{type:"gear",name,system:{quantity:1,source:"Кузнец Гнили"}}]);
      });
    }
  }
  if(key==="monument")act("build","Построить · 1 ОБ","Укажите модификатор сооружения, назначенный ведущим",(u,n)=>{u.spend();u.put(key,n,permanent);},ask("Модификатор ритуалов",100,-100));
  if(key==="lay")act("bless","Благословить добровольца","Одна отмеченная цель, выбрать результат из трёх",(u,n)=>{
    const a=one(),c=int(a.system.corruption?.value);
    if(c>=n || chaosState(a).read("lastBlessing")>clock.time)throw new RangeError("Порог уже достигнут либо цель уже благословлена за месяц");
    u.apply=()=>a.update({"system.corruption.value":n,[path+"lastBlessing"]:chaosStamp(clock,clock.time+30*86400,permanent)});
    return u.roll("3d100","Возложение Рук · выбрать один из трёх результатов к100");
  },ask("Новый порог Порчи",int(sys.corruption?.value)));
  if(key==="litany"){
    if(!active(key))for(const [god,name] of [["undivided","Неделимый · Extreme"],["slaanesh","Слаанеш · Command +30"]]){
      act(god,name+" · 1 ОБ","Отметьте подчинённых в пределах Командного Присутствия",u=>{
        u.spend();u.put(key,god);
        if(god==="undivided")grant(u,targets(),clock,"orders",god);
      });
    }else line("Литания",read(key)==="slaanesh"?"Командование +30":"Extreme");
  }
  if(key==="martyr"){
    act("ritual","Обряд","For.Lore (Ересь) +0",async u=>{
      const lore=sys.groupSkills?.forbiddenLore?.find(r=>/heresy|ересь/i.test(r.spec||r.name));
      const tn=Number(lore?.total ?? total(s,"int")-20);
      const result=evalTest(await u.roll("1d100","Мученик · предел "+tn),tn);
      u.put(key,result.success?result.deg:-result.deg);
    });
    const n=read(key);
    if(n)line(n>0?"Успехи":"Провалы",Math.abs(n)+(n>0?(n>=4?" · выбирает Апостол":" · выбирает ведущий"):" · призыв сорвался"));
  }
  if(key==="duo")act("spend","На Адского Сталкера · 1 ОБ","Верхом, потратить вместо скакуна",u=>u.spend());
  if(key==="atramentar" && !active(key)){
    for(const cost of ["reaction","offhand"])act(cost,cost==="reaction"?"Страх · Реакция":"Страх · вторая рука","Страх (3) против свидетелей убийства в ближнем бою",u=>{
      if(cost==="reaction")u.reactions=1;u.put(key,1);
    });
  }
  if(key==="honour" && !active(key))act("victory","Честная победа","Вернуть ОБ, отмеченным свидетелям +10 до конца боя",u=>{
    u.restore();u.put(key,1);
    if(targets().length)grant(u,targets(),clock,"victory",1);
  });
  if(key==="belt"){
    const n=clamp(read(key),200);
    line("Лента",n+" / 200");
    if(n<200)act("load","Заправить","Пули или болты",(u,m)=>u.put(key,n+m,permanent),ask("Число патронов",200-n));
    if(n)act("fire","Расход","Учитывать все выстрелы очереди",(u,m)=>u.put(key,n-m,permanent),ask("Израсходовано",n));
  }
  if(key==="bullets"){
    for(const i of s.all.filter(i=>i.type==="ammo" && int(i.system?.quantity) && !/инферно тзинча|свящ|sanctified|warp/i.test(i.name)
      && !i.system?.weaponProps?.some?.(p=>["warpWeapon","sanctified"].includes(p.key)))){
      act("copy"+i.id,i.name+" · 1 ОБ","Только немистические боеприпасы, добавить 1 магазин",u=>{
        u.spend();u.powers=[{_id:i.id,"system.quantity":int(i.system.quantity)+1}];
      });
    }
  }
  if(key==="shred"){
    act("horde","Попадания по Орде","Один удар за полные 5 Магнитуды",(u,n)=>u.put(key,Math.floor(n/5),1),ask("Магнитуда",10000));
    if(read(key))line("Попадания",String(read(key)));
  }
  if(key==="shoulder"){
    const list=Array.isArray(read(key))?read(key):[];
    line("Наплечные",list.length+" / 2");
    for(const i of weapons(s).filter(i=>["basic","pistol","rifle"].includes(i.system.weaponClass))){
      if(list.includes(i.id))line("Установлено",i.name);
      else if(list.length<2)act("grow"+i.id,i.name+" · 1 ОБ","Отрастить наплечное оружие",u=>{u.spend();u.put(key,[...list,i.id]);});
      else for(const [slot,id] of list.entries())act("swap"+slot+i.id,"№"+(slot+1)+" → "+i.name,"Смена без оплаты",set(key,list.map(v=>v===id?i.id:v)));
    }
  }
  if(key==="dismember")act("switch",active(key)?"Вернуть стабилизацию":"Снять ограничения","Полудействие, обязательные перебросы WS и BS",set(key,active(key)?0:1));
  if(key==="maggot")act("mark","Пометить слугу","Один отмеченный союзник",u=>grant(u,[one()],clock,"maggotMaster",actor.uuid,permanent));
  if(key==="guards"){
    const list=Array.isArray(read(key))?read(key):[];
    for(let i=0;i<3;i++){
      const count=list.filter(n=>n===i).length;
      act("add"+i,"Страж №"+(i+1)+" · "+count,"После 77 минут и 200 кг плоти, занять один слот Роя",set(key,[...list,i],permanent));
      if(count)act("remove"+i,"Погиб · №"+(i+1),"Освободить слот Роя",set(key,list.filter((_,j)=>j!==list.indexOf(i)),permanent));
    }
  }
  if(key==="valor"){
    const rest=int(read(key)-clock.time);
    if(rest)line("Обет","До восстановления минимум "+Math.ceil(rest/3600)+" ч");
    act("break","Нарушен обет","Срок от последнего нарушения",set(key,clock.time+8*86400,permanent));
  }
  if(key==="ritualist")act("int",active(key)?"Обычная характеристика":"Использовать I","Для психотестов W и P",set(key,active(key)?0:1));
  if(key==="dancer"){
    act("dance","Второй тест · A","После первого теста силы, без Феноменов от дубля",async(u,n)=>{
      const tn=total(s,"ag"),r=evalTest(await u.roll("1d100","Варп-Танцор · A "+tn),tn);
      u.put(key,r.success?Math.min(n,r.deg):-r.deg,1);
    },ask("Успехи первого теста"));
    if(read(key))line("Итог",read(key)>0?read(key)+" Усп.":"Провал");
  }
  if(key==="thrust"){
    const n=int(read(key));
    if(!n)act("hit","Выпад","Успехи попадания",(u,m)=>u.put(key,m,1),ask("Успехи"));
    else act("cast","Сложить Успехи","Сила со встречным тестом",(u,m)=>{u.put("thrustTotal",m+n,1);u.put(key,0);},ask("Успехи манифестации"));
    if(read("thrustTotal"))line("Итого",read("thrustTotal")+" Усп.");
  }
  if(key==="dual"){
    const list=Array.isArray(read(key))?read(key):[];
    if(list.length<2)for(const w of weapons(s).filter(i=>i.system?.weaponClass==="melee" && !list.includes(i.id)))
      act("blade"+w.id,w.name,"Одно применение на клинок",set(key,[...list,w.id],"start"));
    if(!clock.id && list.length)act("reset","Новый Раунд","Вернуть оба применения",set(key,[]));
  }
  if(key==="focused"){
    for(const [mode,label] of [["extra","Доп. попадания"],["radius","Радиус Взрыва, м"],["range","Дальность Дыхания, м"]])
      act(mode,label,"Фокусировка Оккультного Клинка",(u,n)=>u.put(key,mode==="extra"?("Pen +"+2*n):("Dmg +"+Math.floor(n/(mode==="radius"?2:5))),1),ask(label,1000));
    if(active(key))line("Усиление",read(key));
  }
  if(key==="bullet"){
    const n=int(read(key));
    line("Пули",String(n));
    act("carve","Нанести руны","5 мин на пулю",(u,m)=>u.put(key,n+Math.floor(m/5),permanent),ask("Потрачено минут",10000,5));
    if(n)act("fire","Выстрел вне листа","Списать одну пулю",set(key,n-1,permanent));
  }
  if(key==="artillery"){
    for(const w of weapons(s).filter(i=>int(i.system?.range)>0))act("range"+w.id,w.name,"После полного прицеливания и Preternatural Awareness",(u,n)=>u.put(key,Math.ceil(n/(3*int(w.system.range)))),ask("Расстояние, м",1000000));
    if(read(key))line("Полёт",read(key)+" Раундов");
  }
  if(key==="metal"){
    const cost=has("dominus")?1:2;
    if(!active(key) && cog>=cost)act("control","Контроль · "+cost+" Когниции","Отмеченная подчинённая машина использует I вместо WS и BS",u=>{
      const a=one();
      spendCog(u,cost);u.put(key,a.uuid);grant(u,[a],clock,"avatar",total(s,"int"));
    });
    if(active(key))act("off","Отпустить","Прекратить Процесс",u=>{
      const a=one();if(a.uuid!==read(key))throw new RangeError("Отметьте активный Аватар");
      grant(u,[a],clock,"avatar",0);u.put(key,0);
    });
  }
  if(key==="visage")bonus(key,"Лик · 1 ОБ","Страх (3) только против воспринимающих ноосферу");
  if(key==="dominus")for(const n of [2,4])if(cog>=n)act("order"+n,"Команда · "+n+" Когниции",n===2?"Вместо полудействия":"Вместо полного действия",u=>spendCog(u,n));
  if(key==="concord"){
    act("link","Объединить хор","Отметьте подходящие машины и подчинённых. Себя считать автоматически",u=>{
      const allies=targets(),count=allies.length+1;
      if(allies.length)grant(u,allies,clock,"machineCommand",count);
      u.put("machineCommand",count);
    });
    if(read("machineCommand"))act("off","Распустить хор","Отметьте покидающих хор подчинённых",u=>{
      if(targets().length)grant(u,targets(),clock,"machineCommand",0);
      u.put("machineCommand",0);
    });
  }
  if(key==="converter")line("Реактор",int(sys.energy?.value)+" / "+int(sys.energy?.maxTotal)+" зарядов · +1 за Ход");
  if(key==="cortex"){
    act("triple","Ноотеургия / Анимеатеургия","Встречный тест ×3",(u,n)=>u.put(key,n*3,1),ask("Успехи"));
    if(active(key))line("После утроения",read(key)+" Усп.");
  }
  if(key==="discharge")act("drain","Разрядить цель","После траты 3 Успехов Numerica Dominion",u=>{
    const a=one(),n=int(a.system.energy?.value),hp=int(a.system.wounds?.value);
    if(!n)throw new RangeError("Катушка цели пуста");
    u.apply=()=>a.update({"system.energy.value":0,"system.wounds.value":int(hp-n),
      "system.wounds.critical":int(a.system.wounds?.critical)+int(n-hp),"system.fatigue.value":int(a.system.fatigue?.value)+Math.floor(n/2),
      [path+"paralysis"]:chaosStamp(clock,1,1)});
  });
  if(key==="venefactor")for(const [k,label] of [["act","Полудействие"],["react","Реакция"]]){
    if(once("bonus"+k))act(k,label,"Только Техночудо или Электро-Индукторы",set("bonus"+k,clock.round));
  }
  if(key==="crowd")act("restore","Вдохновить Миньонов","За каждую потраченную Реакцию и успешную Лояльность вернуть 1 ОБ",(u,n)=>{u.changes["system.fate.value"]=clamp(int(sys.fate?.value)+n,sys.fate?.max);},ask("Число преуспевших Миньонов"));
  if(key==="waltz"){
    const dance=sys.groupSkills?.trade?.find(r=>/dancer|танц/i.test(r.spec||r.name));
    for(const [name,tn] of [["Awareness",sys.skills?.awareness?.total],["Dancer",dance?.total]])if(tn!=null)
      act(name,"Напролом · "+name,"Без смещения и урона",async u=>{
        const r=evalTest(await u.roll("1d100","Вальс · "+name+" "+tn),tn);
        u.put(key,r.success?r.deg:-r.deg,1);
      });
    if(active(key))line("Итог",read(key)>0?read(key)+" Усп.":"Провал");
  }
  if(key==="clarity")act("poison","Урон яда","Выбрать больший из двух d10",u=>u.roll("2d10kh1","Гнилостное Просвещение"));
  if((key==="decaying" || key==="corrosion" && has("decaying")) && cor)act("reduce","Уменьшить урон · 1 ОБ","Вернуть лишние Раны, оставив минимум 1 урон",(u,n)=>{u.spend();heal(u,Math.min(cor,n-1));},ask("Уже нанесено непоглощённого урона",1000,2));
  if(key==="seer" || has("seer") && ["harder","brothers","feud","splitVision","battleBook","witchslayer"].includes(key)){
    const n=int(read("vision"));
    if(key==="seer" && once("seerRound"))act("see","Сосредоточиться","Common Lore (War) +10, указать результат",(u,m)=>{
      u.put("seerRound",clock.round);u.put("vision",m,"start");u.put("visionSlots",has("splitVision")?stat(actor,"per"):1,"start");
      for(const field of ["multiplied","joint","hatred"])u.put(field,0);
    },ask("Успехи"));
    if(n){
      line("Видение",n+" Усп. · "+read("visionSlots")+" эффектов");
      if(key==="harder" && !read("multiplied"))act("size","Умножить","Только цель Размером больше 1",(u,m)=>{u.put("vision",m*n,"start");u.put("multiplied",1);},ask("Размер",100,2));
      if(key==="brothers")act("joint","Усилить и приказ","В рукопашной",set("joint",1,"start"));
      if(key==="feud")act("hatred","Заклятый враг","Сохранять лучший эффект до конца боя",set("hatred",1,"start"));
      if(key==="seer")for(const [field,label] of [["Damage","Урон"],["Hit","Попадание"],["Command","Приказы"],["Contest","Встречные"]]){
        const slots=int(read("visionSlots"));
        act(field,label,"Только против выбранного противника",(u,m)=>{
          const amount=m||n,sticky=read("hatred");
          const give=f=>{if(!sticky || int(read("seer"+f))<amount)u.put("seer"+f,amount,sticky?"battle":"start");};
          give(field);
          if(read("joint"))give("Command");
          if(has("battleBook") && ["Damage","Hit"].includes(field)){
            u.put("parrySlot",1,"start");
            if(targets().length)grant(u,[one()],clock,"enemyBook",amount,"start");
          }
          u.put("vision",slots>1?n-amount:0,"start");u.put("visionSlots",int(slots-1),"start");
        },slots>1?ask("Потратить Успехов",n):null);
      }
    }
    if(key==="battleBook" && read("parrySlot"))act("parry","Парирование","Дополнительная Реакция только против цели",set("parrySlot",0));
    if(key==="witchslayer" && (read("seerHit") || read("seerDamage") || read("seerCommand")))bonus(key,"Sanctified · 1 ОБ","Одна усиленная атака","start");
  }
  if(key==="acupuncture" && has("stance")){
    const list=Array.isArray(read(key))?read(key):[];
    const names={supremacy:"Превосходство",confusion:"Замешательство",thief:"Вор",pursuit:"Преследователь",double:"Двойник"};
    for(const [k,name] of Object.entries(names)){
      if(list.includes(k))line("Стойка",name+(k==="double"?" · перевес "+Math.floor((stat(actor,"ws")+1)/2):""));
      else if(list.length<2)act(k,name,"Выбрать до двух Стоек после полудействия",set(key,[...list,k]));
    }
    if(list.length)act("reset","Сменить стойку","Снять обе",set(key,0));
    if(list.includes("confusion") && once("feintTurn"))act("feint","Свободный Финт","Один раз за Ход",set("feintTurn",clock.round));
  }
  if(key==="sands" && s.momentum)act("spare","Пощадить · 1 Момент","Вместо смертельного критического эффекта, отметьте жертву",u=>{
    const a=one();u.put("momentum",s.momentum-1);
    u.apply=()=>a.update({"system.conditions.dead":false,"system.conditions.helpless":true});
  });
  if(key==="rider")act("bond","Посвятить скакуна","Отметьте скакуна после 8 часов ритуала",u=>grant(u,[one()],clock,"steed",actor.uuid,permanent));
  if(key==="sin"){
    const n=int(read(key));
    line("Unnatural Cor","+"+n);
    if(n<10)act("devour","Поглотить грех","Cor чемпиона выше "+10*n,set(key,n+1,permanent),ask("Cor побеждённого чемпиона",100,10*n+1));
  }
  if(key==="virus"){
    const records=Array.isArray(read("patients"))?read("patients").filter(r=>r.until>clock.time):[];
    line("Пациенты",String(records.length));
    act("inject","Ввести дозу","Отметьте пациента. Используется общий запас Мейстера, старый слой заменяется.",async u=>{
      const target=one();
      const {getEngineState,serializeEngineState}=await import("../automation/apps/elite-hub/state.mjs");
      const {getAblativeLayers,normalizeLayer,FLAG_ABLATIVE}=await import("../automation/combat/ablative/layers.mjs");
      const state=getEngineState(actor,"Мейстер");
      if(!state?.counters?.injections)throw new RangeError("Нет готовых инъекций Мейстера");
      const {maxPatients,ablativeWounds,regen}=state.caps;
      const alive=records.filter(r=>r.uuid!==target.uuid);
      const expired=[];
      while(alive.length>=maxPatients && alive.length){
        const old=await globalThis.fromUuid(alive.shift().uuid);
        if(old && chaosState(old).read("injection")?.source===actor.uuid){
          editTargets([old]);expired.push(old);
        }
      }
      const until=clock.time+86400;
      alive.push({uuid:target.uuid,until});
      state.counters.injections--;
      state.counters.patients=alive.length;
      u.put("patients",alive,permanent);
      u.changes["flags."+ns+".eliteEngines.Мейстер"]=serializeEngineState(state);
      u.apply=async()=>{
        const layersKey="flags."+ns+"."+FLAG_ABLATIVE;
        const others=a=>getAblativeLayers(a).filter(l=>l.source!=="chaos-virus" && l.label!=="Вирус Жизни");
        for(const a of expired)await a.update({[layersKey]:others(a),[path+"injection"]:null});
        const layer=normalizeLayer({value:ablativeWounds,max:ablativeWounds,label:"Вирус Жизни",source:"chaos-virus"});
        const timer=chaosStamp(clock,{source:actor.uuid,regen},permanent);
        await target.update({[layersKey]:[...others(target),layer],[path+"injection"]:{...timer,expires:until}});
      };
    });
  }
  if(key==="revengeWeapon"){
    const list=weapons(s);
    const current=list.find(w=>w.id===read(key));
    if(current)line("Оружие",current.name+" · +10 на использование, +30 на обслуживание");
    else for(const w of list.filter(i=>Number(i.system.rarity??i.system.availability??0)<=1))
      act("choose"+w.id,w.name,"После смены работы, подтвердите редкость аналога ≤1",u=>{
        u.put(key,w.id,permanent);u.powers=[{_id:w.id,"system.quality":"best"}];
      });
  }
}
