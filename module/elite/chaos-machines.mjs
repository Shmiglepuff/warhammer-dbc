import { int,clamp,stat,total,electro } from "./chaos-passives.mjs";

export function corpseCost(roll,improved=false) {
  return improved ? (roll<=5 ? 2 : 1) : roll<=3 ? 3 : roll<=6 ? 2 : 1;
}

export function machineActions({s,key,summaryLine:line,action:act,set,heal}){
  const {actor,system:sys,has,read,active,clock}=s;
  const wb=stat(actor,"wp"),pb=stat(actor,"per"),cog=int(sys.cognition?.value);
  const spend=(u,n)=>{u.changes["system.cognition.value"]=cog-n;};
  const once=k=>!clock.id || read(k,-1)!==clock.round;
  const used=(u,k)=>u.put(k,clock.round);
  const permanent="permanent";
  const ask=(title,max=100,min=1)=>({title,max,min});
  if(has("coils") && ["coils","blast","bubble","absorption","confluence","motive","march"].includes(key)){
    const {enabled,bare,charge,shield}=electro(s);
    if(!enabled){line("Катушки","Требуется Хоминис без несовместимого Machine");return;}
    const half=Math.ceil(wb/2);
    const energy=(u,n)=>{u.changes["system.energy.value"]=charge+n;};
    line("Катушки",charge+" / "+wb+" · Когниция "+cog);
    const layer=async(u,op)=>{
      const {getAblativeLayers,normalizeLayer,FLAG_ABLATIVE}=await import("../automation/combat/ablative/layers.mjs");
      const source="elite-voltagheist";
      const all=getAblativeLayers(actor),old=all.find(i=>i.source===source);
      if(!old && op!=="activate")throw new RangeError("Нет аблативных Ран Вольтагейст Щита");
      if(old && op==="activate")throw new RangeError("Щит уже действует");
      if(old && old.value===old.max && ["heal","gain"].includes(op))throw new RangeError("Щит уже заряжен");
      const max=old?.max ?? 2*wb;
      const value=clamp((old?.value ?? 0)+({activate:max,gain:1,heal:wb,reroll:-1,off:-max}[op]),max);
      const next=all.filter(i=>i.source!==source);
      if(value)next.push(normalizeLayer({...old,source,label:"Вольтагейст Щит",value,max}));
      u.changes["flags.warhammer-dbc."+FLAG_ABLATIVE]=next;
    };
    if(key==="coils"){
      act("bare",bare?"Закрыть кожу":"Открыто ≥80% кожи","Голова, торс и руки",set("bare",bare?0:1,permanent));
      if(bare)line("Эффекты","SPD +"+charge+" · Уклонение +"+charge*2+" · Инициатива +"+wb+" · Люминен +"+half+" Dmg и Pen");
      if(charge<wb)act("power","Зарядить · +1","1d5 урона в T",async u=>{
        u.changes["system.charDamage.t"]=int(sys.charDamage?.t)+await u.roll("1d5","Катушки · урон в T");energy(u,1);
      });
      if(shield && bare && charge)act("shield","Щит · 1 заряд",2*wb+" аблативных Ран",async u=>{await layer(u,"activate");energy(u,-1);});
      if(actor.flags?.["warhammer-dbc"]?.ablativeLayers?.some?.(l=>l.source==="elite-voltagheist"))act("off","Отключить","Снять аблативные Раны",u=>layer(u,"off"));
    }
    if(key==="blast" && shield && charge>=3)act("blast","Разрядить · 3 заряда","После Натиска вне вакуума и жидкости",async u=>{
      energy(u,-3);await u.roll("1d10+"+wb,"Вольтагейст · E(El), Pen 0, Blast ("+half+"), Shocking · исключить до "+wb+" союзников");
    });
    if(key==="bubble" && shield){
      act("air","Захватить воздух","15 минут дыхания",set(key,clock.time+900,permanent));
      if(read(key)>clock.time)line("Воздух",Math.ceil((read(key)-clock.time)/60)+" мин");
    }
    if(key==="absorption" && shield){
      act("gain","Оглушил / убил · +1","Только Люминен",u=>layer(u,"gain"));
      if(charge)act("heal","Восстановить · 1 заряд","+"+wb+" Ран щита",async u=>{await layer(u,"heal");energy(u,-1);});
    }
    if(key==="confluence" && shield)act("reroll","Переброс · −1 Рана щита","Активация или урон Люминен",u=>layer(u,"reroll"));
    if(key==="motive" && cog && once("motiveRound"))act("attack","Переброс · 1 Когниция","Живые цели или машины",u=>{spend(u,1);used(u,"motiveRound");});
    if(key==="march" && cog){
      act("march","SPD +"+half+" · 1 Когниция","До следующего Хода",u=>{spend(u,1);u.put(key,int(active(key))+half,"start");});
      act("dodge","Потратить 1 Когницию","Переброс Уклонения, встать или прыгнуть",u=>spend(u,1));
    }
  }
  if(has("embrace") && ["embrace","toil","production","rapid","overclock","assembly"].includes(key)){
    const max=int(total(s,"per")-10),mag=clamp(read("embrace"),max);
    const add=(u,n)=>u.put("embrace",clamp(mag+n,max),permanent);
    line("Тех-траллы","Магнитуда "+mag+" / "+max+" · ассистентов "+Math.floor(mag/5));
    if(key==="embrace" || key==="rapid" && cog>=2){
      const corpse=xeno=>async u=>{
        if(key==="rapid")spend(u,2);
        const n=corpseCost(await u.roll("1d10","Тела для тех-тралла"),has("resources")&&!xeno);
        u.put("cost",n,permanent);
      };
      act("corpse",key==="rapid"?"Поднять · 2 Когниции":"Тела людей","Определить число тел для одного тралла",corpse(false));
      if(has("resources"))act("xeno","Тела ксеносов","Без бонуса",corpse(true));
      if(read("cost"))line("Расход",read("cost")+" тел на тралла");
      if(mag<max)act("raise","Пополнить Орду","По минуте за тралла после расхода тел",add,ask("Число новых траллов",max-mag));
    }
    if(key==="assembly" && mag>=3){
      const bank=int(read(key)),gain=Math.floor(mag/3);
      line("Банк",bank+" · +"+gain+" в сутки");
      act("day","Завершить сутки","Добавить Успехи",set(key,bank+gain,permanent));
      if(bank)act("craft","Крафт","Только предметы с Банком до 60",(u,n)=>u.put(key,bank-n,permanent),ask("Успехи",Math.min(bank,60)));
    }
    if(key==="production" && pb)for(const threshold of [1,3])act("shift"+threshold,"Смена · гибель ≤"+threshold,"Погибшие становятся траллами",async(u,n)=>{
      const r=await u.dice(n+"d10","Цепи Производства · гибель при ≤"+threshold);
      add(u,r.dice.flatMap(d=>d.results).filter(v=>v.result<=threshold).length);
    },ask("Рабочих",pb));
    if(key==="overclock"){
      if(mag)act("horde","Переброс · Орда","−"+Math.floor(mag/10)+" Магнитуды",u=>add(u,-Math.floor(mag/10)));
      act("single","Переброс · тралл","Непоглощаемый урон",u=>u.roll("1d10","Разгон Траллов · R в торс"));
    }
  }
  if(key==="veil" && once("veilRound"))act("switch",active(key)?"Отключить":"Включить","Скрыться от технических сенсоров",u=>{used(u,"veilRound");u.put(key,active(key)?0:1,permanent);});
  if(key==="autonomy")act("torso",read("torso")?"Вернуть торс":"Отсоединить торс","Без торса Размер −2",set("torso",read("torso")?0:1,permanent));
  if(key==="disjoint"){
    for(const [k,max,label] of [["legs",2,"ногу"],["arms",4,"руку"]]){
      const n=clamp(read(k),max);
      if(n<max)act("off"+k,"Отсоединить "+label,"3 Раны, дистанция 1 м",set(k,n+1,permanent));
      if(n && cog)act("on"+k,"Вернуть "+label,"1 Когниция",u=>{spend(u,1);u.put(k,n-1,permanent);});
    }
  }
  if(key==="scorpio" && read("legs")===2 && !read("torso"))line("Жало","Размер −1, Parasite · Pen 8");
  if(key==="bisection" && cog>=2)act("dodge","Уклониться · 2 Когниции","Вместо Реакции, кроме площадных атак",u=>spend(u,2));
  if(key==="chrysalis"){
    const n=int(read(key));
    line("Материал",n+" Ран");
    if(once("repairRound"))act("regen","Regeneration (2)","Раунд в контакте с металлом, без перемещения, после успешного T",u=>{used(u,"repairRound");u.put(key,n+2);});
    if(n>=7)act("limb","Отрастить конечность","7 Ран",set(key,n-7));
    if(n>=20)act("body","Отрастить торс","20 Ран",u=>{u.put(key,n-20);u.put("torso",0,permanent);});
    if(n)act("reset","Прервать контакт","Сбросить накопленные Раны",set(key,0));
  }
}
