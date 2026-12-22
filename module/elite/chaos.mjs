// События без однозначного сигнала от Foundry (исход Избегания, музыка, оценка
// жертвы) подтверждает владелец. Стоимость и все изменения актора пишутся вместе.
import { chaosRule, chaosState, chaosStamp, readStamp, int, clamp, stat, thirstBoost } from "./chaos-passives.mjs";
import { chainActions, regenerateChaosShield } from "./chaos-shield.mjs";
import { ritualActions } from "./chaos-rituals.mjs";
import { machineActions } from "./chaos-machines.mjs";
import { rubricActions } from "./chaos-golems.mjs";
import { gapActions } from "./chaos-gaps.mjs";
import { chatMode } from "../helpers/utils.mjs";

const ns="flags.warhammer-dbc.";
const prefix=ns+"chaosElite.";
const locks=new WeakSet();
const warn=msg=>globalThis.ui?.notifications?.warn?.(msg);
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
async function askNumber(label,{title,min=1,max=100}) {
  const prompt=globalThis.foundry?.applications?.api?.DialogV2;
  if (!prompt) return null;
  const n=await prompt.prompt({
    window:{title:label},position:{width:380},rejectClose:false,
    content:'<label>'+esc(title)+'<input autofocus type="number" name="value" required step="1" value="'+min+'" min="'+min+'" max="'+max+'"></label>',
    ok:{label:"Применить",callback:(_e,b)=>b.form.querySelector("[name=value]").valueAsNumber}
  });
  return Number.isInteger(n) && n>=min && n<=max ? n : null;
}

function prepare(actor,item,edit) {
  const key=chaosRule(item);
  const actions=[],summary=[];
  const result={actions,summary};
  if (!key) return result;
  const s=chaosState(actor);
  if (!s.has(key)) return result;
  const {active,read,has,clock,fields,cor,half,momentum:m,cap,system:sys,vampire:v}=s;
  const summaryLine=(tag,text)=>summary.push({tag,text});
  const action=(code,label,hint,fn,ask)=>{ if(edit) actions.push({key:"chaos:"+code,label,hint,fn,ask}); };
  const set=(k,n,duration)=>(u)=>u.put(k,n,duration);
  const fate=int(sys.fate?.value),max=int(sys.fate?.max);
  const canRestore=fate<max;
  const fatigue=int(sys.fatigue?.value);
  const wounds=int(sys.wounds?.value);
  const heal=(u,n)=>{ if (wounds<int(sys.wounds?.max)) u.changes["system.wounds.value"]=clamp(wounds+n,sys.wounds.max); };
  const standing=clock.id ? "до конца боя" : "до смены сцены или начала боя";
  const tools={s,key,summaryLine,action,set,heal};
  chainActions(tools);
  ritualActions(tools);
  machineActions(tools);
  rubricActions(tools);
  gapActions(tools);
  const paidToggle=(rule,text)=>{
    if (active(rule)) {
      summaryLine("Активно",text);
      action("off","Завершить","Снять эффект без возврата ОБ",set(rule,0));
    } else action("on","Включить · 1 ОБ",text+" "+standing,u=>{u.spend();u.put(rule,1);});
  };
  if (key==="momentum") {
    summaryLine("Момент",m+" / "+cap+" · +"+(5*m)+" к WS, S и A");
    if (m<cap) action("gain","Попал / избежал · +1","Один раз за атаку, даже при нескольких попаданиях",set(key,m+1));
    if (m) {
      action("lost","Промах / ранен · −1","Не меняйте Момент, если цель избежала попадания",set(key,m-1));
      action("spend","Потратить 1","После броска добавьте 3 Успеха, замените обычный провал на 1 Успех или отмените допустимый эффект",set(key,m-1));
      action("reset","Конец боя","Обнулить Момент и запись прошлого Хода",u=>{u.put(key,0);u.put("momentLast",0);});
    }
  }
  if (key==="performance" && has("momentum")) {
    const delta=m-int(read("momentLast"));
    const a=sys.absorption || {};
    const bare=["head","body","leftArm","rightArm","leftLeg","rightLeg"].filter(z=>int(a.noShield?.[z] ?? sys.armor?.[z])<=int(a.natural?.[z])).length;
    const mod=10*delta+5*bare;
    summaryLine("Ход",delta>0 ? "F +"+mod+" · Момент +"+delta+", открыто зон "+bare : "Момент не вырос");
    action("finish","Запомнить конец Хода","На следующем Ходу будет сравнение с "+m,set("momentLast",m));
  }
  if (key==="plate" && half) paidToggle(key,"+"+half+" AP на всех участках");
  if (key==="flame" && half) paidToggle(key,"+"+half+" Dmg и Pen в ближнем бою, без Primitive");
  if (key==="destructor" && has("structural")) paidToggle(key,"+"+Math.ceil(stat(actor,"int")/2)+" Pen для Структурного Анализа");
  if (key==="assault") {
    const hits=int(read(key));
    summaryLine("Серия",hits+" атак · ещё +"+3*hits+" по той же цели");
    action("same","Та же цель","Записать завершённую атаку",set(key,hits+1));
    if(hits) action("reset","Новая цель","Сбросить серию до первой атаки",set(key,0));
  }
  if (key==="agony") {
    summaryLine("Боль","+"+s.agony+" на тесты до конца следующего Хода");
    action("hurt","Урон вне автоматики","Только если урон внесён вручную · −1 Усталость и +10 на тесты (макс. +30)",u=>{
      const pain=Array.isArray(fields.pain)?fields.pain.filter(t=>readStamp(clock,t)):[];
      u.changes[prefix+"pain"]=[...pain,chaosStamp(clock,1,"end")].slice(-3);
      if(fatigue)u.changes["system.fatigue.value"]=fatigue-1;
    });
  }
  if (key==="wail") {
    const n=int(read("wailUsed")),maxUses=has("cacophony") ? cor : 1;
    summaryLine("Вопль",n+" / "+maxUses+(active(key) ? " · +"+read(key)+" Dmg и Pen" : ""));
    if (n<maxUses) {
      const use=u=>{u.spend();u.put("wailUsed",n+1);};
      action("sonic","Динамики · 1 ОБ","Звуковое оружие до начала следующего Хода",(u,r)=>{use(u);u.put(key,r,"start");},{title:"Бонус R.b по решению ведущего"});
      action("wave","Волна · 1 ОБ","Радиус "+(cor/2)+" м, W−20. Выберите эффект до активации",use);
    }
  }
  if (key==="sing" && (canRestore || fatigue)) action("sing","Успех допроса","Восстановить себе 1 ОБ и снять Усталость",u=>{
    if(canRestore)u.restore();
    if(fatigue)u.changes["system.fatigue.value"]=0;
  });
  if (key==="prayer" && clock.id && canRestore) action("pray","Ересь +0 пройдена","После успешной молитвы восстановить 1 ОБ",u=>u.restore());
  if (key==="ancient" && has("banner") && canRestore) action("return","W+0 пройден","Вернуть ОБ после использования стяга",u=>u.restore());
  if (key==="blood" && wounds>1 && s.all.some(i=>i.type==="weapon" && i.system?.equipped && i.system.weaponClass==="melee" && /^r(ending)?$/i.test(i.system.damageType))) {
    action("cut","Окровавить · −1 Рана","Нанести себе 1 непоглощаемого R Dmg",u=>{u.changes["system.wounds.value"]=wounds-1;});
  }
  if (key==="skulls") {
    if (!active(key)) action("head","Достойный противник убит","После Реакции либо обезглавливания · +2 Dmg "+standing,set(key,1));
    else summaryLine("Череп","+2 Dmg "+standing);
  }
  if (key==="miasma") {
    const left=read("cloud");
    if (left) {
      summaryLine("Радиус 7 м","Ходы · "+left+" · не действует на посвящённых Нурглу");
      action("cloud","Урон за Ход","1d10 C Toxic (0) · игнорирует негерметичную броню",async u=>{
        u.put("cloud",left-1);await u.roll("1d10","Миазмы · C, Toxic (0), 7 м");
      });
    } else if (!read("miasma")) action("miasma","Выпустить · 1 ОБ","1d5+1 Ходов, один раз за бой",async u=>{
      u.spend();u.put(key,1);u.put("cloud",await u.roll("1d5+1","Миазмы · Ходы"));
    });
  }
  if (key==="rend" || key==="vulture" || key==="rift") {
    const pool=has("vulture") ? clamp(read("vulture",half),half) : 0;
    if (has("vulture")) summaryLine("Резерв",pool+" / "+half+" · только на Разрыватель Завесы");
    if (key==="vulture" && pool<half) action("feed","Поглотить душу · +1","Орган разумной жертвы, не более 10 минут после смерти",set("vulture",pool+1,"permanent"));
    if (key==="rend" && active("rend")) {
      action("leave","Вернуться","Свободное действие",set("rend",0));
    } else if (has("rend") && !active("rend") && (key==="rend" || (key==="rift" && half))) {
      const detonate=key==="rift";
      const move=fromReserve=>async u=>{
        if(fromReserve)u.put("vulture",pool-1,"permanent");else u.spend();
        if(!detonate){u.put("rend",1);return;}
        const r=await u.dice(half+"d10","Разлом · E, Pen 10, радиус "+cor+" м, кроме Daemonic");
        const values=r.dice.flatMap(d=>d.results.map(x=>x.result));
        for(const [i,name] of ["Демонетки","Чумоносы","Кровопускатели","Ужасы"].entries()){
          if(values.filter(x=>x===i+6).length>=2)await u.roll("1d5","Разлом · "+name);
        }
      };
      const label=detonate ? "Взорвать" : "Войти";
      const hint=detonate ? half+"d10 E, Pen 10 · "+cor+" м" : "Полудействие, Unnatural Senses ("+int(sys.characteristics?.per?.total)+")";
      if(pool)action("reserve",label+" · резерв",hint,move(true));
      action("fate",label+" · 1 ОБ",hint,move(false));
    }
    if(has("flash") && key==="rend")summaryLine("Вспышка","P+0 в радиусе "+cor+" м при входе и выходе");
  }
  if(key==="mind"){
    const maxLinked=int(sys.psyker?.rating);
    const count=int(s.active(key)?.ally)+int(s.active(key)?.kin);
    summaryLine("Связь",count+" / "+maxLinked+" · "+stat(actor,"wp")*(has("space")?2:1)+" м · WS +"+s.ws);
    if(count<maxLinked)for(const [field,label] of [["ally","Союзник +2"],["kin","Кенетаи +5"]]){
      action(field,label,"Учитывайте только связанных в радиусе",set(key,{...s.active(key),[field]:int(s.active(key)?.[field])+1}));
    }
    if(count)action("reset","Сбросить","Пересчитать связанных в радиусе",set(key,0));
  }
  if(key==="music"){
    const powered=s.all.some(i=>i.type==="armor" && i.system?.equipped && ["power","terminator"].includes(i.system.armorType));
    const degree=Number(s.music?.degree)||0;
    if(degree)summaryLine("Музыка",degree+" Усп. · +"+s.musicPower+" к A, рукопашным и метательным атакам");
    for(const [i,label] of ["Запись","Вокс","Вживую"].entries()){
      action("music"+i,label,"Указать Успехи исполнения до поправки на силовую броню",(u,n)=>{
        const mode=i+1;
        u.put(key,{mode,degree:powered ? Math.ceil(n/2) : n},mode===1?"battle":1);
      },{title:"Успехи исполнения"+(powered ? " · в силовой броне делятся пополам ↑" : "")});
    }
    if(degree)action("quiet","Тишина","Снять музыку",set(key,0));
  }
  if(key==="magnet"){
    const ib=stat(actor,"int"),points=int(read(key))*3;
    summaryLine("Коконы",points+" / "+ib+" баллов · +"+int(read(key))+" AP");
    if(points+3<=ib)action("cocoon","Кокон · 3 балла","После активации Ferric Commandment",u=>{u.put(key,int(read(key))+1);u.put("magnetPoints",ib);});
    if(points)action("reset","Распустить","Снять все коконы",set(key,0));
  }
  if(key==="carapace"){
    if(!active(key))action("swarm","Поглотить Рой","Natural Armour "+cor+", +10 к S и T, аблативные Раны Роя",(u,n)=>{
      u.put(key,1,"permanent");u.layer=n;
    },{title:"Текущие Раны поглощаемого Роя",max:10000});
    else action("release","Развеять латы","Снять усиление и остаток аблативных Ран",u=>{u.put(key,0,"permanent");u.layer=0;});
  }
  if(key==="corpse" || (key==="fever" && has("corpse"))){
    const food=int(read("corpse"));
    const extra=2*Math.min(stat(actor,"wp"),s.all.filter(x=>chaosRule(x)==="glutton").length);
    const maxFood=cor+2+extra;
    summaryLine("Мертвечина",food+" / "+maxFood+" · Unnatural T +"+Math.min(food,cor+2));
    if(key==="corpse"){
      const eat=boost=>async u=>{
        heal(u,await u.roll("1d5+"+stat(actor,"t"),"Пожиратель Мертвечины · восстановление Ран"));
        if(boost)u.put(key,clamp(food+await u.roll("1d5","Прирост Unnatural T"),maxFood),"permanent");
      };
      action("eat","Пир · 7 мин","Восстановить 1d5 + T.b Ран",eat(false));
      if(food<maxFood)action("decay","Заражённая пища","Мёртв более 7 дней либо погиб от яда, болезни, радиации или трупного яда",eat(true));
    } else if(food){
      action("agility","−1 на скорость","Unnatural A (+2) на 1 Раунд",u=>{u.put("corpse",food-1,"permanent");u.put(key,int(read(key))+1,1);});
      action("reaction","−1 на Реакцию","Дополнительная Реакция на 1 Раунд",set("corpse",food-1,"permanent"));
      if(food>=2)action("free","−2 на действие","Безоружная атака или полудвижение",set("corpse",food-2,"permanent"));
    }
  }
  if(key==="poison" && cor){
    for(const w of s.all.filter(i=>i.type==="weapon" && i.system?.weaponClass==="melee" && i.system.equipped)){
      if (w.id===read(key)) summaryLine("Яд",w.name+" · Toxic (2), Corrosive (2)");
      else action("coat-"+w.id,"Покрыть · "+w.name,"Полное действие · на "+cor+" Раундов",set(key,w.id,cor));
    }
  }
  if(key==="ambush")action("scatter","Рассеивание","Телепортационный удар",u=>u.roll("1d5","Засада Телепорта · дистанция, м"));
  if((key==="necro" && !clock.id) || key==="warpPlate"){
    const time=Math.max(key==="necro"?5:1,20-stat(actor,"t"));
    summaryLine("Регенерация","1 Рана за "+time+" мин");
    if(wounds<int(sys.wounds?.max))action("repair","Регенерация","Отметить прошедшее время",(u,n)=>heal(u,Math.floor(n/time)),{title:"Минуты вне боя",min:time,max:100000});
  }
  if (key==="thirst" || key==="p56s1") {
    const current=int(v.saved.counters?.thirst);
    const total=[6,9,12,15,18,24][v.stage];
    const path=ns+"eliteEngines.Вампир.";
    const update=(u,n)=>{
      // Сохранить стадию, переключатели и счётчики при чтении старого ключа vampire.
      const saved={...v.saved,counters:{...v.saved.counters,thirst:clamp(n,total)}};
      u.changes[path.slice(0,-1)]=saved;
      return saved;
    };
    if(key==="thirst"){
      summaryLine("Жажда",current+" / "+total+" · стадия "+v.stage);
      if(current<total) {
        const bite=(count,blade=false)=>async u=>{
          u.reactions=count;
          const extra=count*(v.stage>=3 ? 2 : 1);
          const gain=(v.stage>=1 ? 2 : 1)+extra;
          update(u,current+gain);
          await u.roll((gain+1)+"d10","Урон в W · Обескровливание +"+gain+" · Жажда +"+Math.min(gain,total-current)
            +(v.stage>=1 && !blade ? " · W+10 против Ступора (Кхорн автоматически)" : ""));
        };
        action("bite","Выпить кровь","После пробития брони · урон в W и Обескровливание отмечаются у цели отдельно",bite(0));
        if(v.stage>=2)action("bite1","Укус · 1 Реакция","Потратить Реакцию для усиления укуса",bite(1));
        if(v.stage>=4)action("bite2","Укус · 2 Реакции","Потратить две Реакции для усиления укуса",bite(2));
        if(v.stage>=5 || (v.active && v.stage>=4))action("blade","Выпить без Ступора",v.stage>=5 ? "Клинковое оружие или когти в форме" : "Когти в форме",bite(0,true));
      }
    }
    if(v.stage && key===(has("p56s1")?"p56s1":"thirst")){
      const round=clock.id+":"+clock.round;
      const spent=v.saved.thirstSpent?.round===round ? v.saved.thirstSpent : {};
      const duration=12*(v.stage>=4 ? cor : v.stage===3 ? Math.ceil(cor/4) : 1);
      const top=[0,2,2,3,3,4][v.stage];
      for(const [k,label] of [["s","S"],["t","T"],["ag","A"]]){
        const count=thirstBoost(s,k);
        const field="boost"+k;
        const list=Array.isArray(fields[field])?fields[field].filter(b=>readStamp(clock,b)):[];
        if(count)action("drop"+k,"Снять "+label+" ("+count+")","Уменьшить усиление на один",u=>{u.changes[prefix+field]=list.slice(1);});
        if(current && count<top && duration && (!clock.id || int(spent.total)<v.stage+2)) {
          action("boost"+k,label+" +1 · 1 Жажда","Unnatural на "+duration+" Раундов",u=>{
            const saved=update(u,current-1);
            if(clock.id)saved.thirstSpent={...spent,round,total:int(spent.total)+1};
            u.changes[prefix+field]=[...list,chaosStamp(clock,1,duration)];
          });
        }
      }
    }
  }
  if(key==="p56s3" || (key==="thirst" && !has("p56s3") && v.stage>=3)) {
    if(v.active && v.stage>=3){
      for(const [field,label] of [["s","S"],["t","T"],["ag","A"]]){
        if(field===read("vampStat"))summaryLine("Форма","+10 к "+label+" сверх базовых +10 формы");
        else action("extra"+field,"Ещё +10 к "+label,"Выбрать одну характеристику в боевой форме",set("vampStat",field,"permanent"));
      }
    } else summaryLine("Форма","Выбор характеристики доступен в боевой форме на стадии 3+");
  }
  if(key==="p59s3" && s.cogitor.stage>=3)action("burst","Выброс пламени","После непоглощённого R, I или X Dmg · радиус 2 м",u=>u.roll("1d10+"+stat(actor,"int"),"Когитор · E, Pen 0, Warp Weapon, радиус 2 м"));
  return result;
}

export function chaosTools(actor,item,{edit=false}={}) {
  const {summary,actions}=prepare(actor,item,edit && actor?.isOwner!==false);
  return {summary,actions:actions.map(({key,label,hint})=>({key,label,hint}))};
}

export async function runChaosAction(sheet,item,actionKey) {
  const actor=sheet?.actor;
  if(!actor || !item?.id || !sheet.isEditable || actor.isOwner===false || locks.has(actor))return false;
  const resolve=()=>{
    const live=actor.items?.get?.(item.id) ?? actor.items?.find?.(i=>i.id===item.id);
    return live && sheet.isEditable && actor.isOwner!==false && prepare(actor,live,true).actions.find(a=>a.key===actionKey);
  };
  locks.add(actor);
  try{
    let action=resolve();
    if(!action)return false;
    const n=action.ask ? await askNumber(action.label,action.ask) : null;
    if(action.ask){
      if(n==null)return false;
      action=resolve();
      if(!action?.ask || n<(action.ask.min??1) || n>(action.ask.max??100))return false;
    }
    const changes={},rolls=[];
    const clock=chaosState(actor).clock;
    const update={
      changes,
      put(k,v,duration){ changes[prefix+k]=chaosStamp(clock,v,duration); },
      spend(cost=1){
        const amount=int(actor.system.fate?.value);
        if(amount<cost)throw new RangeError("Недостаточно Очков Бесчестия");
        changes["system.fate.value"]=amount-cost;
      },
      restore(){ changes["system.fate.value"]=clamp(int(actor.system.fate?.value)+1,actor.system.fate?.max); },
      async dice(formula,flavor){
        const roll=await new globalThis.Roll(formula).evaluate();
        rolls.push({roll,flavor});
        return roll;
      },
      async roll(formula,flavor){return (await this.dice(formula,flavor)).total;}
    };
    await action.fn(update,n);
    if(!resolve())return false;
    if(update.reactions && clock.id && clock.own>=0){
      const {getTypedReactions,guardAndConsumeReactionOnClick}=await import("../automation/combat/reactions/state-sync.mjs");
      const combatant=globalThis.game.combat.turns[clock.own];
      if(getTypedReactions(actor,combatant).base<update.reactions)throw new RangeError("Недостаточно свободных Реакций");
      for(let j=0;j<update.reactions;j++){
        const r=await guardAndConsumeReactionOnClick(actor,"other",{combatant});
        if(!r.allowed)return false;
      }
    }
    if(update.apply)await update.apply();
    if(update.regenerate)await regenerateChaosShield(actor);
    if(update.powers?.length)await actor.updateEmbeddedDocuments("Item",update.powers);
    if(update.layer!=null){
      const {getAblativeLayers,normalizeLayer,FLAG_ABLATIVE}=await import("../automation/combat/ablative/layers.mjs");
      const source="elite-carapace:"+item.id;
      const layers=getAblativeLayers(actor).filter(l=>l.source!==source);
      if(update.layer)layers.push(normalizeLayer({label:"Латы Короля",value:update.layer,max:update.layer,source}));
      changes[ns+FLAG_ABLATIVE]=layers;
    }
    if(Object.keys(changes).length)await actor.update(changes);
    for(const {roll,flavor} of rolls)await roll.toMessage({speaker:globalThis.ChatMessage.getSpeaker({actor}),flavor},{messageMode:chatMode()});
    return true;
  }catch(e){
    if(e instanceof RangeError){warn(e.message);return false;}
    throw e;
  }finally{locks.delete(actor);}
}
