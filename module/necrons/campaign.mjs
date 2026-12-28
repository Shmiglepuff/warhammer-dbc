import { esc } from "../helpers/html.mjs";
import { TABLES as T } from "../constants/necrons/campaign.mjs";
import { CANOPTEK_FORGE_CHASSIS as bases, CANOPTEK_FORGE_MODULES as modules, QUANTUM_CONSUMABLES as reagents,
  CRYPTEK_WORKSHOP_RANKS as ranks, SZERAS_COUNTERMEASURES as research } from "../constants/necrons/arcana.mjs";
import { NECRON_FLEET_DYNASTY_UPGRADES as upgrades, NECRON_BRIDGE_ACTIONS as bridge,
  NECRON_SHIP_COMPONENTS as parts } from "../constants/necrons/ships.mjs";
import { SMALL_CRAFT } from "../constants/small-craft.mjs";
import { CTAN_GENERAL_POWERS as powers, CTAN_ASPECTS as aspects } from "../constants/necrons/bestiary.mjs";
import { isShard, shardFor, timeSlot, shardState, advanceSeal } from "./shard.mjs";

const ns="warhammer-dbc";
const sections = [
  ["operations","fa-bolt","Эффекты и расходники"],
  ["workshop","fa-gears","Кузня и синтез"],
  ["court","fa-landmark","Домен и двор"],
  ["gallery","fa-cubes","Галерея и диорамы"],
  ["prison","fa-lock","Темница и силы К’Тан"],
  ["fleet","fa-shuttle-space","Флот и мостик"],
  ["tomb","fa-dungeon","Мир-гробница"],
  ["shard","fa-meteor","Осколки и ритуал"]
];
export const campaignSections = () => sections.filter(([key]) => game.user.isGM || !["tomb","shard"].includes(key));
const book = () => game.user.getFlag(ns,"aeternum") || {};
const clamp = (v,max=99) => Math.max(0,Math.min(max,Math.trunc(Number(v)||0)));
const join = cells => cells.map(v=>esc(String(v))).join(" · ");
const card = ([title,...values]) => '<div class="ncrg-card"><h4>'+esc(String(title))+'</h4><p>'+join(values)+'</p></div>';
const deck = (title,rows,open=false) => '<details class="ncrg-deck"'+(open?" open":"")+'><summary>'+esc(title)+' · '+rows.length+'</summary>'+rows.map(card).join("")+'</details>';
const b = (label,id) => '<button type="button" class="ncr-btn" data-camp="'+id+'">'+esc(label)+'</button>';
const pick = (key,names,val=0) => '<select aria-label="'+key+'" name="'+key+'">'+names.map((t,i)=>'<option value="'+i+'"'+(i===val?" selected":"")+'>'+esc(t)+'</option>').join("")+'</select>';
const field = (label,key,value,max=100,min=0) => '<label>'+esc(label)+' <input type="number" min="'+min+'" max="'+max+'" name="'+key+'" value="'+Number(value)+'"></label>';
const box = (label,key) => '<label><input type="checkbox" name="'+key+'">'+esc(label)+'</label>';
const line = (...bits) => '<div class="ncrg-tools">'+bits.join("")+'</div>';
const names = a=>a.map(v=>v.name);
const rows = a=>a.map(v=>[v.name,v.desc]);
const cost = v=>v.rarity+" · Банк "+v.bank+" · ЖМ "+v.lm;
const known = () => Array.from(game.actors || []).filter(a=>isShard(a));
const selected = () => globalThis.canvas?.tokens?.controlled?.[0]?.actor || null;
const available = () => [...new Set([selected(),...known()])].filter(isShard);
const getShard = id=>available().find(a=>a.uuid===id) || available()[0];
const gmCheck = () => { if (!game.user.isGM) throw Error("Действие доступно ведущему."); };

export function planForge({cr,role=0,base,mods,master=false,used=0,heavy=false}) {
  const grant = [0,2,3,4,4][role] || 0;
  const cap = role===4 ? 8 : role===3 ? 6 : cr ? Math.min(6,cr+1+Number(master)) : grant ? 4 : 0;
  const slots = mods.length;
  const valid = base.cr<=Math.max(cr,grant) && slots<=base.slots && base.ok+used<=cap && !(heavy && base.ok>=3);
  const sum = k => mods.reduce((s,v)=>s+Number(v[k]),Number(base[k]));
  return {cap,valid,slots,bank:sum("bank"),lm:sum("lm")};
}
export function generateWorld(dice) {
  const labels=["Облик","Тайна","Кризис","Третья сторона","Главная программа","Аномалия"];
  return labels.map((label,i)=>{
    const roll = dice[i];
    const row=(i<4 ? T.world : i===4 ? T.program : T.anomaly)[roll-1];
    return [label+" · "+roll,...(i<4?[row[i+1]]:row.slice(1))];
  });
}
function workshop(s) {
  return '<h2>Крипта-мастерская · 185–195</h2><p>Планирование операции. Запишите готовые изделия после тестов крафта. Банк и металл указаны для списания на листе.</p>'+
    line(field("CR","cr",s.cr??2,6),pick("role",["Криптек","Надзиратель I","Надзиратель II","Архитектор","Архитектор с талантом III"],s.role),box("Повелитель Каноптеков","master"))+
    pick("base",bases.map(v=>v.name+" · CR "+v.cr+" · "+v.ok+" ОК · "+v.slots+" сл."))+
    '<div class="ncrg-mods">'+modules.map((m,i)=>box(m.name,"mod"+i)).join("")+'</div>'+
    line(b("Рассчитать","estimate"),b("Добавить в отряд","build"))+
    '<p data-estimate></p>'+line(pick("synth",names(reagents)),b("Синтезировать","synth"))+
    '<p>Занято ОК '+(s.used||0)+' · Синтезировано '+(s.made||0)+' из '+((s.cr??2)+2)+'</p>'+
    (s.squad||[]).map(card).join("")+b("Завершить операцию","clear")+
    deck("Ранги крипты",ranks.map(r=>[r.name,"CR "+r.minCR,r.toolBonus,r.slots,r.unlocks]))+
    deck("Шасси",bases.map(v=>[v.name,cost(v),"CR "+v.cr,v.ok+" ОК",v.slots+" сл."]))+
    deck("Модули",modules.map(m=>[m.name,cost(m),m.desc]))+deck("Квантовый синтез",reagents.map(m=>[m.name,cost(m),m.desc]))+
    deck("Доктрины Сераса",rows(research))+deck("Банки и навыки",T.craft)+deck("Переработка",T.salvage);
}
function shardPage(id) {
  const a=getShard(id);
  if (!a) return "<h2>Осколки К’Тан · 254–258</h2><p>Создайте Осколок в Кузнице бестиария или выберите его токен.</p>";
  const st=shardFor(a), w=a.system.wounds;
  return "<h2>Осколки К’Тан · 254–258</h2>"+
    '<select name="shard">'+available().map(v=>'<option value="'+esc(v.uuid)+'"'+(a===v?" selected":"")+'>'+esc(v.name)+'</option>').join("")+'</select>'+
    '<p>Тир '+st.tier+' · Фаза '+st.phase+' · Раны '+w.value+'/'+w.max+' · Печати '+st.success+'/'+st.goal+' · '+(st.sealed?"Запечатан":st.detonated?"Сверхновая":st.collapse?"Отсчёт до позиции "+(st.collapse.turn+1)+" раунда "+(st.collapse.round+1):st.open?"Ритуал открыт":"Ритуал закрыт")+'</p>'+
    '<p>Сферы на орбите 10–20 м. Введите урон после AP 8. Уничтожение сферы наносит 2d10 ран богу. Последняя даёт паузу регенерации на два раунда.</p>'+
    line(field("Урон","damage",1,500),...(st.spheres||[]).map((hp,i)=>hp?b("Сфера "+(i+1)+" · "+hp+"/22","orb"+i):"Уничтожена"))+
    line(box("Подходящая темница или лабиринт","vault"),box("Поражение Варпом / Force / Контуром","warp"))+
    '<p>Оператор в 25 м. Полное действие, один раз в раунд. Введите итоговый навык Техпользование или Запретные знания с бонусами. Суммарная помощь уроном снижает W до −30. На нуле ран дополнительно −20. Не более трёх успехов в раунд.</p>'+
    line(field("Навык","skill",50,200),field("Ран за раунд","loss",0,500),b("Встречный тест","ritual"),b("Бонусный успех","bonus"),b("Обновить","refresh"))+
    line(b("Анти-К’Танов контур","pause"),b("Новый бой","resetBoss"));
}
export function campaignHTML(k,id) {
  const s=book(), clock=clamp(s.clock,10), stage=[1,4,6,9,10].findIndex(x=>clock<=x);
  if (!campaignSections().some(r=>r[0]===k)) return "";
  const result=s.last?.key===k ? card(s.last.row) : "";
  const intro='<p class="ncrg-lead">Записи Кодекса сохраняются для вашего пользователя в этом мире.</p>';
  switch(k) {
    case "workshop": return intro+workshop(s);
    case "court": return '<h2>Домен и двор · 198–203</h2>'+intro+
      line(pick("domain",T.domain.map(r=>r[0]),s.domain),b("Сохранить ранг","domain"))+card(T.domain[s.domain||0])+
      line(b("Кризис · d10","crisis"),b("Традиция · d10","custom"))+result+
      deck("Ранги домена",T.domain)+deck("Должности",T.court,true)+deck("Свита",T.guard)+deck("Кризисы",T.crisis)+deck("Традиции",T.custom)+deck("Пределы командования",T.limits);
    case "gallery": return '<h2>Призматическая галерея · 204–208</h2>'+intro+
      line(pick("gallery",T.gallery.map(r=>r[0]),s.gallery),b("Сохранить коллекцию","gallery"))+card(T.gallery[s.gallery||0])+
      '<p>Три зачётных экспоната завершают диораму. Первая сборка даёт +2 Inf. Всего заслужено +'+2*(s.completed||[]).length+' Inf для записи на листе.</p>'+
      T.diorama.map(([title],i)=>line(field(title,"pieces"+i,s.pieces?.[i]||0,999),box("Активна","display"+i).replace("<input",s.display?.includes(i)?"<input checked":"<input"))).join("")+
      line(box("Угроза 5+","danger"),box("Откалиброван","calibrated"),b("Спешный выпуск","shock"))+result+
      deck("Диорамы",T.diorama)+deck("Боевые экспонаты",T.exhibit)+deck("Шок стазиса",T.shock)+deck("Правила галереи",T.museum);
    case "prison": return '<h2>Тессерактовая темница · 210–215</h2>'+intro+
      line(pick("prison",T.prison.map(r=>r[0]),s.prison),field("Печати","seals",s.seals||0,7),b("Сохранить","prison"),b("Прорыв · d10","breach"))+
      card(T.prison[s.prison||0])+result+'<p>При 4–5 печатях, с Калибровкой до 6, проверьте Удержание Оков в конце хода. Провал вызывает прорыв.</p>'+
      deck("Ранги",T.prison)+deck("Общие силы",powers.map((p,i)=>[p.name,...T.power[i].slice(2)]))+
      deck("Аспекты и именные силы",aspects.map((p,i)=>[p.name,p.spark,T.aspects[i][2]]))+
      deck("Реликвии-сифоны",T.siphon)+deck("Прорывы реальности",T.breach)+deck("Цены запретной сделки",T.bargains)+
      deck("Скованный Аватар",T.avatar)+deck("Кормления и ограничения",T.jailer);
    case "fleet":return '<h2>Флот и мостик · 227–236</h2>'+
      line(pick("bridge",names(bridge)),field("Итоговый навык","skill",50,200),b("Бросок · d100","bridge"))+result+
      deck("Действия мостика",rows(bridge),true)+deck("Доработки династий",rows(upgrades))+
      deck("Малые суда",SMALL_CRAFT.filter(i=>i.system.book==="necrons").map(i=>[i.name,i.system.description]))+
      deck("Узлы",parts.map(i=>[i.name,i.rarity,"SP "+i.sp,i.desc]));
    case "tomb":return '<h2>Мир-гробница · 239–247</h2>'+intro+
      line(b("Создать мир · 6d10","generate"),b("Сцена · d20","event"),b("Зал · d8","room"))+
      '<h3>Часы пробуждения · '+clock+' / 10</h3><progress max="10" value="'+clock+'"></progress>'+
      line(b("−1","back"),b("+1","next"),b("Сброс","reset"))+card(T.clock[stage])+
      '<p>Громкий бой, взрыв, провал взлома, тревога датчиков или открытая телепортация двигают часы. Снижение не усыпляет замеченных солдат.</p>'+
      result+(s.world||[]).map(card).join("")+deck("Классы миров",T.planet)+deck("Конструктор",T.world)+deck("Главные программы",T.program)+
      deck("Аномалии",T.anomaly)+deck("Залы",T.room)+deck("Сцены",T.event)+deck("Аура Нексуса",T.nexus);
    case "shard": return shardPage(id)+deck("Правила Осколков",T.shard)+deck("Запечатывание и исходы",T.seal);
  }
  return "";
}
const roll = async formula => (await new Roll(formula).evaluate()).total;
const confirm = title => foundry.applications.api.DialogV2.confirm({window:{title},content:"Подтвердите действие. Предыдущий прогресс будет заменён.",rejectClose:false});
const warn = msg=>ui.notifications.warn(msg);
async function bossAction(actor,key,num,checked) {
  gmCheck();
  if (!isShard(actor)) return;
  let st=shardFor(actor);
  const w=actor.system.wounds, time=timeSlot();
  if (key==="resetBoss") {
    if (await confirm("Новый бой и восстановление ран Осколка")) await actor.update({"flags.warhammer-dbc.-=shard":null,"system.wounds.value":w.max},{aeternumRestart:true});
    return;
  }
  if (key==="refresh" || st.sealed || st.detonated) return;
  if (key.startsWith("orb")) {
    const i=Number(key.slice(3)), spheres=[...(st.spheres||[])];
    if (!spheres[i]) return;
    spheres[i]=Math.max(0,spheres[i]-num("damage",500));
    if (spheres[i]) return actor.setFlag(ns,"shard",{...st,spheres});
    const loss=await roll("2d10");
    const hp=Math.max(0,w.value-loss);
    st=shardState(hp,w.max,{...st,spheres});
    if (spheres.every(v=>!v)) Object.assign(st,{pauseId:time.id,pauseEnd:time.round+2});
    if (checked("vault")) st=advanceSeal(st,1);
    await actor.update({"system.wounds.value":hp,"flags.warhammer-dbc.shard":st});
    ui.notifications.info("Сфера уничтожена. Потеряно ран "+loss+".");
    return;
  }
  if (key==="pause") {
    if (st.spheres && st.spheres.every(v=>!v)) st.blocked=true;
    else Object.assign(st,{pauseId:time.id,pauseEnd:time.round+1});
  } else {
    if (!checked("vault") || !st.open) return warn("Проверьте фазу и наличие подходящей темницы.");
    if (key==="bonus") st=advanceSeal(st,1);
    else if (key==="ritual") {
      if (st.operated) return warn("Оператор уже действовал в этом раунде.");
      const skill=num("skill",200), penalty=Math.min(30,10*(Math.floor(num("loss",500)/15)+Number(checked("warp"))));
      const will=Number(actor.system.characteristics.wp.total)-penalty-(st.collapse?20:0);
      const x=await roll("1d100"),y=await roll("1d100");
      const diff=Math.floor((skill-x)/10)-Math.floor((will-y)/10);
      const gain=x<=skill && (y>will || diff>0) ? (diff>=3?2:1) : diff<=-2?-1:0;
      st=advanceSeal(st,gain,true);
      await ChatMessage.create({content:"Запечатывание • оператор "+x+"/"+skill+" • Осколок "+y+"/"+will+" • "+st.success+"/"+st.goal+(gain<0?" • отдача 2d10+6 E оператору":"")});
    }
  }
  return actor.setFlag(ns,"shard",st);
}
export function wireCampaign(app) {
  const root=app.element.querySelector(".ncrg-body");
  if (!root?.querySelector("[data-camp]")) return;
  const input=k=>root.querySelector('[name="'+k+'"]');
  const num=(k,max)=>clamp(input(k)?.value,max);
  const checked=k=>!!input(k)?.checked;
  input("shard")?.addEventListener("change",()=>{app.shardId=input("shard").value;app.render();});
  const run=async key=>{
    const s=book(), section=app.section;
    const save=patch=>game.user.setFlag(ns,"aeternum",{...s,...patch});
    const result=row=>save({last:{key:section,row}});
    if (section==="shard") {
      const actor=available().find(a=>a.uuid===input("shard")?.value);
      if (!actor) return warn("Выберите Осколок заново.");
      await bossAction(actor,key,num,checked);
    } else if (section==="workshop") {
      const cr=num("cr",6), role=num("role",4), base=bases[num("base")];
      const mods=modules.filter((_,i)=>checked("mod"+i));
      const p=planForge({cr,role,base,mods,master:checked("master"),heavy:s.heavy,used:s.used});
      const line=base.ok+" ОК из "+p.cap+" · Слоты "+p.slots+"/"+base.slots+" · Банк "+p.bank+" · ЖМ "+p.lm;
      if (key==="estimate") {
        root.querySelector("[data-estimate]").textContent=line+(p.valid?" · Доступно":" · Проверьте CR, слоты, лимит ОК и тяжёлые шасси.");
        return;
      }
      if (key==="build") {
        if (!p.valid) return warn("Проверьте CR, слоты, лимит ОК и тяжёлые шасси.");
        await save({cr,role,used:(s.used||0)+base.ok,heavy:!!s.heavy||base.ok===3,squad:[...(s.squad||[]),[base.name,line,...names(mods)]]});
      } else if (key==="synth") {
        if (cr<2 || (s.made||0)>=cr+2) return warn("Необходим CR 2+ и свободный лимит CR + 2.");
        const v=reagents[num("synth")];
        await save({cr,role,made:(s.made||0)+1,squad:[...(s.squad||[]),[v.name,cost(v),v.desc]]});
      } else if (key==="clear" && await confirm("Завершить операцию")) await save({used:0,heavy:false,made:0,squad:[]});
    } else if (key==="gallery") {
      const gallery=num(key,3), pieces=T.diorama.map((_,i)=>num("pieces"+i,999));
      const display=pieces.map((_,i)=>i).filter(i=>checked("display"+i));
      if (display.length>gallery || display.some(i=>pieces[i]<3)) return warn("Для активной диорамы нужны 3 экспоната и свободное место.");
      const completed=[...new Set([...(s.completed||[]),...pieces.map((_,i)=>i).filter(i=>pieces[i]>=3)])];
      await save({gallery,pieces,display,completed});
    } else if (key==="domain") await save({domain:num(key,3)});
    else if (key==="prison") await save({prison:num(key,3),seals:num("seals",7)});
    else if (key==="bridge") {
      const action=bridge[num("bridge")],r=await roll("1d100"), skill=num("skill",200);
      await result([action.name,r+" / "+skill,r<=skill?"Успех":"Провал",action.desc]);
    } else if (key==="generate") {
      gmCheck();
      if (s.world && !await confirm("Заменить мир и обнулить часы")) return;
      const dice=await Promise.all(Array.from({length:6},()=>roll("1d10")));
      await save({world:generateWorld(dice),clock:0,last:null,topography:false});
    } else if (["next","back","reset"].includes(key)) {
      gmCheck();
      await save({clock:key==="reset"?0:clamp((s.clock||0)+(key==="next"?1:-1),10)});
    } else if (["crisis","custom","room","event","shock","breach"].includes(key)) {
      if (key==="shock") {
        const d=await roll("1d10");
        if ((checked("calibrated") && s.gallery>=1) || d>(checked("danger")?2:1)) {
          await result(["Выпуск без шока","d10 = "+d]);
          return app.render();
        }
      }
      const dice=await roll("1d"+T[key].length);
      await result(T[key][dice-1]);
    }
    await app.render();
  };
  root.querySelectorAll("[data-camp]").forEach(el=>el.addEventListener("click",async()=>{
    if (app.campBusy) return;
    app.campBusy=true;
    try { await run(el.dataset.camp); }
    catch (e) { console.error("Liber Aeternum",e);warn("Не удалось сохранить действие Кодекса."); }
    finally { app.campBusy=false; }
  }));
}
