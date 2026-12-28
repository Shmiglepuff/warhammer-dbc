import { ownWalls,dismissWall,starAction } from "./fields.mjs";
import { pocketState,pocketItems,availableGlyphs,storeItem,recall,traverse,triggerGlyph,levitate } from "./utilities.mjs";
import { esc } from "../helpers/html.mjs";
import { finished,recipes,project,workShift,workshop,metal,useDose } from "./forge.mjs";
import { starNames,stellar,sealAttempt,fleet,collectDomain,dioramas,feed,chains,breach,endScene } from "./realm.mjs";
import { add,remove,flags,people,story,num,test,harm,tokenOf,distance,dice } from "./effects.mjs";
import { effectsOf,NS } from "../constants/necrons/runtime.mjs";
import { NECRON_BRIDGE_ACTIONS } from "../constants/necrons/ships.mjs";
import { TABLES } from "../constants/necrons/campaign.mjs";
import { findPower,plan } from "../constants/necrons/power-plans.mjs";
import { pendingDraft,resolveDraft } from "./chronicle.mjs";
const b=(key,title)=>'<button type="button" class="ncr-btn" data-op="'+key+'">'+esc(title)+'</button>';
const block=(...s)=>'<div class="ncrg-tools">'+s.join("")+'</div>';
const cbo=(key,label,rows,pick="")=>'<label>'+esc(label)+' <select data-la="'+key+'">'+rows.map(([k,t])=>'<option value="'+esc(String(k))+'"'+(String(k)===String(pick)?" selected":"")+'>'+esc(String(t))+'</option>').join("")+'</select></label>';
const sel=(k,l,rows,n=0)=>cbo(k,l,rows.map((t,i)=>[i,t]),n);
const check=(k,l,v=false)=>'<label><input type="checkbox" data-la="'+k+'" '+(v?"checked":"")+'>'+esc(l)+'</label>';
const count=(k,l,max=100,v=0)=>'<label>'+l+' <input type="number" data-la="'+k+'" min="0" max="'+max+'" value="'+num(v)+'"></label>';
const actors=()=>people().filter(a=>!["ship","starSystem"].includes(a.type)).sort((a,b)=>a.name.localeCompare(b.name));
const targets=()=>Array.from(game.user.targets||[]).map(t=>t.actor).filter(Boolean);
const chosen=app=>actors().find(a=>a.uuid===app.operatorId)||app.actor||canvas.tokens?.controlled?.[0]?.actor||game.user.character||null;
const doses=a=>a.items.filter(i=>i.type==="gear"&&flags(i).synthesis!=null&&i.system.quantity>0);
const names=arr=>arr.map(x=>[x.uuid,x.name]);
const selectActor=app=>block(cbo("operator","Персонаж",[["","Выберите персонажа"],...names(actors())],chosen(app)?.uuid));
const title=(t)=>'<h3>'+esc(t)+'</h3>';
const note=t=>'<p class="ncrg-lead">'+esc(String(t))+'</p>';
export function automationHTML(app,section) {
  const a=chosen(app),pick=selectActor(app);
  if(!a?.isOwner)return pick+note("Выберите своего персонажа, чтобы применять действия к листу.");
  const w=workshop(a),f=flags(a),cf=f.cryptek||{},r=f.realm||{},kind=app.forgeKind||"synth";
  const spells=a.items.filter(i=>i.type==="techPower"&&findPower(i));
  const pocket=pocketState(a);
  const body=()=>{
    if(section==="workshop")return title("Производство на листе · стр. 185–193")+
      note("Крипта "+(cf.workshopRank||1)+" · CR "+(cf.cr??f.necron?.cr??0)+" · ЖМ "+metal(a)+" · Смен "+(w.shifts||0)+" · "+w.hours+" ч · Синтез "+w.made)+
      block(cbo("kind","Раздел",Object.entries({synth:"Синтез",base:"Каноптеки",module:"Модули",implant:"Аугментики",arcana:"Аркана",grenade:"Гранаты"}),kind),
      sel("recipe","Чертёж",recipes[kind].map(v=>v.name+" · "+v.rarity),app.forgeIndex||0),sel("quality","Качество",["Poor","Common","Good","Best","Relic"],app.quality??1))+
      (kind==="base"?'<div class="ncrg-mods">'+recipes.module.map((m,i)=>check("module"+i,m.name,app.mods?.includes(i))).join("")+"</div>"+block(check("doom","Думсталкер"),check("tesla","Тесла-сфера")):"")+
      block(count("helpers","Рои",2),count("spiders","Пауки",2),...(["synth","grenade"].includes(kind)?[count("line","Поток сверх основной партии",2)]:[]),check("slow","Медленная смена"),check("defect","На 96+ принять дефект"))+
      block(cbo("product","Работа",[["","Новое изделие"],...finished(a).map(i=>[i.id,i.name+" · "+i.system.quality+" · дефектов "+(flags(i).defects?.length||0)])]),check("repair","Снять первый дефект вместо повышения качества"))+
      block(count("arms","Доп. манипуляторы",16),check("locum","Locum · месяц в личной Крипте"))+
      note("Для улучшения выберите изделие. Чертёж и следующая ступень качества определятся автоматически.")+
      block(b("preview","Проверить порог и цену"),b("shift","Провести смену"),b("day","Новые сутки"),b("operation","Новая операция"))+
      '<output data-quote></output>'+note(w.note||"По завершении Банка система спишет ЖМ и создаст предмет или персонажа с комплектом.")+
      w.jobs.map(j=>note(j.name+" · "+j.progress+" / "+j.goal+" · "+j.defects.length+" дефектов")).join("");
    if(section==="court")return title("Ресурсы домена")+block(sel("domain","Ранг",TABLES.domain.map(r=>r[0]),r.domain),b("tribute","Получить доход за арку"),b("arc","Следующая арка"))+note("Живой металл "+metal(a)+" · Ноктилит "+num(r.noctilith));
    if(section==="gallery")return title("Награды на лист и эффекты для отмеченных союзников")+
      block(sel("rank","Ранг",TABLES.gallery.map(row=>row[0]),r.rank))+
      TABLES.diorama.map(([label],i)=>block(count("piece"+i,label.split("(")[0],999,r.pieces?.[i]),check("display"+i,"Активна",r.display?.includes(i)))).join("")+
      block(b("collect","Записать галерею и начислить Inf"),b("release","Выпустить экспонат"))+note("Учтено диорам "+(r.completed?.length||0)+". Первая сборка даёт +2 Inf. Для выпуска отметьте экспонат на сцене.");
    if(section==="prison"||section==="shard") return title("Силы и печати · стр. 86, 210–215")+
      note("Снято печатей "+num(r.seals)+" · Питание "+num(r.matrix)+" / 2. Сила применяется и при провале фокусировки.")+
      block(sel("star","Сила",starNames),sel("scale","Масштаб",["Малый","Полный","Великий"]),b("star","Применить к целям"))+
      block(sel("resource","Питание",["Заряды","Импульсы","Раны"]),b("feed","Напитать"),b("chain","Удержание Оков"),b("breach","Разыграть прорыв"))+
      block(check("vault","Подходящая темница доступна"),b("seal","Ритуал по отмеченному Осколку"));
    if(section==="fleet")return title("Длительное действие · стр. 234–235")+
      block(cbo("ship","Корабль",names(people().filter(x=>x.type==="ship"))),sel("bridge","Приказ",NECRON_BRIDGE_ACTIONS.map(v=>v.name)),check("repair","Резонанс восстанавливает HI"),b("fleet","Выполнить"))+
      note("Для штурма и штиля отметьте вражеский корабль. В бою учитывается ограничение на действие.");
    return title("Эффекты и расходники")+
      note("Получатель · "+(targets().map(t=>t.name).join(", ")||a.name)+". Для применения отметьте цель на сцене.")+
      block(cbo("dose","Вещь",doses(a).map(i=>[i.id,i.name+" ×"+i.system.quantity])),check("cool","Охладить оружие"),b("dose","Использовать"))+
      block(b("unjam","Расклин · Техпользование"),b("end","Завершить сцену"),b("operationEnd","Новая операция"),b("refresh","Обновить"))+
      effectsOf(a).map((e,i)=>block('<strong>'+esc(e.label)+'</strong>',esc(e.permanent?"постоянно":e.until?"до раунда "+e.until:e.process?"процесс":e.seconds?"до "+e.seconds+" с":"до конца сцены"),
        e.ray?b("ray"+i,"Удержать луч"):"",e.order?b("order","Приказ"):"",b("stop"+i,"Снять"))).join("")+
      (pocket.slots?title("Карманный тессеракт-склад")+note(pocket.used+" / "+pocket.max+" кг · "+pocket.count+" / "+pocket.slots+" ячеек")+
      block(cbo("cargo","Предмет",pocketItems(a).map(i=>[i.id,(flags(i).stowed?"Внутри · ":"При себе · ")+i.name])),b("store","Убрать или извлечь")):"")+
      (effectsOf(a).some(e=>e.field?.id==="plasmancy_25")?block(b("eruption","Протуберанец"),b("collapse","Коллапс микрозвезды")):"")+
      (spells.some(x=>findPower(x).id==="general_9"&&x.system.sustained)?block(b("lift","Грузовой луч · 6 м")):"")+
      (effectsOf(a).some(e=>e.gate)?block(b("traverse","Пройти через врата")):"")+
      (spells.some(x=>findPower(x).id==="general_12")?block(b("recall","Притянуть отмеченную цель · 2 ◈")):"")+
      effectsOf(a).filter(e=>e.glyph).map(e=>block(b("glyph:"+e.key,"Запустить · "+e.label))).join("")+
      title("Параметры техночар")+
      block(cbo("glyph","Глиф",[["","Нет"],...availableGlyphs(a).map(i=>[i.id,i.name])],cf.glyph),count("delay","Диверсия, сек.",86400,cf.delay||5))+
      (game.user.isGM?block(check("raiseWall","Возвести стену на метке цели",cf.raiseWall),...ownWalls(a).map(w=>b("wall:"+w.id,"Снять стену AP "+flags(w).armor))):"")+
      (game.user.isGM?(canvas?.scene?.getFlag?.(NS,"anomalies")||[]).map(v=>note(v.name+" · "+v.radius+" м · "+Math.round(v.x)+", "+Math.round(v.y))).join(""):"")+
      (spells.some(x=>findPower(x).id==="technomancy_14")?block(cbo("relayActor","Точка применения",[["","Криптек"],...names(actors().filter(t=>flags(t).controller===a.uuid&&!flags(t).retired))],cf.relayActor)):"")+
      block(cbo("destination","Метка назначения",[["","Не задана"],...Array.from(canvas.tokens?.placeables||[]).filter(t=>t.visible).map(t=>[t.id,t.name])],cf.destination),
        cbo("skill","Прошивка",Object.keys(a.system.skills||{}).map(k=>[k,k]),cf.skill),cbo("characteristic","Эссенция",Object.keys(a.system.characteristics||{}).filter(k=>k!=="inf").map(k=>[k,k]),cf.characteristic))+
      block(count("psiDegrees","Успехи пси",30,cf.psiDegrees),count("originalRoll","Исходный d100",100,cf.originalRoll),count("originalThreshold","Порог",200,cf.originalThreshold),check("willing","Согласный перенос",cf.willing),b("set","Сохранить параметры"))+
      spells.map(v=>{const p=findPower(v),s=plan(p.id,cf.cr||1,5,1);
        return (s.channels||s.passive)?note(p.name+" · "+(s.channels||["Аксиома"]).join(" / ")):"";}).join("")+
      (game.user.isGM&&pendingDraft()?block(b("rewind","Вернуть черновой раунд"),b("commitRound","Закрепить исход")):"");
  };
  return pick+body();
}
export function wireAuto(app) {
  const root=app.element.querySelector("[data-auto-panel]");
  if(!root)return;
  const get=k=>root.querySelector('[data-la="'+k+'"]');
  const val=k=>get(k)?.value;
  const n=k=>Math.min(Number(get(k)?.max||999),Math.max(0,Math.floor(num(val(k)))));
  const on=k=>!!get(k)?.checked;
  const change=(k,cb)=>get(k)?.addEventListener("change",()=>{cb();app.render();});
  change("operator",()=>{app.operatorId=val("operator");});
  change("kind",()=>{app.forgeKind=val("kind");app.forgeIndex=0;app.mods=[];});
  const confirm=label=>foundry.applications.api.DialogV2.confirm({window:{title:label},content:"Подтвердите действие для выбранного персонажа.",rejectClose:false});
  const act=async k=>{
    const a=chosen(app);
    if(!a?.isOwner||val("operator")!==a.uuid)throw Error("Выберите доступный лист.");
    const t=targets()[0]||a;
    const set=(key,patch)=>a.update({["flags.warhammer-dbc."+key]:patch});
    if(k==="preview"||k==="shift"){
      const options={product:val("product"),repair:on("repair"),arms:n("arms"),locum:on("locum"),kind:val("kind"),index:n("recipe"),quality:n("quality"),helpers:n("helpers"),spiders:n("spiders"),line:n("line"),
        slow:on("slow"),defect:on("defect"),doom:on("doom"),tesla:on("tesla"),modules:recipes.module.map((_,i)=>i).filter(i=>on("module"+i))};
      const p=project(a,options);
      Object.assign(app,{forgeIndex:options.index,quality:options.quality,mods:options.modules});
      if(k==="preview") {
        root.querySelector("[data-quote]").textContent="Порог "+p.threshold+" · "+p.hours+" ч · ЖМ "+p.lm+" · Банк "+p.progress+" / "+p.goal+" · ОК "+p.used+" / "+p.cap;
        return;
      }
      await workShift(a,options);
    } else if(k==="dose")await useDose(a,a.items.get(val("dose")),t,on("cool"));
    else if(k==="day" && await confirm("Новые сутки"))await set("forge",{shifts:0,last:"",hours:0});
    else if((k==="operation" || k==="operationEnd") && await confirm("Новая операция")) {
      await remove(a,e=>e.operation);
      await set("realm",{apocalypse:false});
      await set("forge",{made:0,gathered:0,ceiling:0});
    }
    else if(k==="end" && await confirm("Завершить сцену"))await endScene(a);
    else if(k==="arc" && await confirm("Следующая арка"))await set("realm",{tithe:false});
    else if(k==="tribute")await collectDomain(a,n("domain"));
    else if(k==="collect")await dioramas(a,TABLES.diorama.map((_,i)=>n("piece"+i)),TABLES.diorama.map((_,i)=>i).filter(i=>on("display"+i)),n("rank"),targets());
    else if(k==="release")await exhibit(a,t);
    else if(k==="fleet")await fleet(a,people().find(x=>x.uuid===val("ship")),n("bridge"),t,on("repair"));
    else if(k==="star")await stellar(a,n("star"),n("scale"));
    else if(k==="feed")await feed(a,t,n("resource"));
    else if(k==="chain")await chains(a);
    else if(k==="seal" && on("vault"))await sealAttempt(a,t);
    else if(k==="breach" && game.user.isGM)await breach(a);
    else if(k==="recall")await recall(a,t);
    else if(k==="store")await storeItem(a,val("cargo"));
    else if(k==="lift")await levitate(a,t);
    else if(k==="eruption"||k==="collapse")await starAction(a,t,k==="collapse");
    else if(k==="traverse")await traverse(a,t);
    else if(k.startsWith("glyph:"))await triggerGlyph(a,k.slice(6));
    else if(k.startsWith("wall:")&&game.user.isGM&&await confirm("Снять созданную стену"))await dismissWall(a,k.slice(5));
    else if(k==="set")await set("cryptek",{glyph:val("glyph")||"",delay:n("delay"),raiseWall:on("raiseWall"),relayActor:val("relayActor")||"",destination:val("destination"),skill:val("skill"),characteristic:val("characteristic"),psiDegrees:n("psiDegrees"),
      originalRoll:n("originalRoll"),originalThreshold:n("originalThreshold"),willing:on("willing")});
    else if(k==="unjam"){
      const w=a.items.find(x=>flags(x).seized);
      if(!w)throw Error("Нет заклинившего оружия.");
      const r=await test(a,"TU");
      if(r.success)await w.unsetFlag(NS,"seized");
      await story(a,w.name,[r.roll+" / "+r.threshold,r.success?"Оружие исправно":"Провал"]);
    } else if(k.startsWith("stop")){
      const effect=effectsOf(a)[Number(k.slice(4))];
      if(effect && await confirm("Снять "+effect.label)) {
        const source=effect.process?await fromUuid(effect.process):null;
        if(source?.isOwner)await source.update({"system.sustained":false});
        await remove(a,e=>e.key===effect.key);
      }
    } else if(k.startsWith("ray")){
      const e=effectsOf(a)[Number(k.slice(3))];
      if(e?.ray)await harm(a,null,e.label,...e.ray);
    } else if(k==="order" && effectsOf(a).some(e=>e.order))await add(a,"directive","Приказ Спящего Агента",{control:1},await dice("1d5"));
    else if(["rewind","commitRound"].includes(k)&&game.user.isGM&&await confirm(k==="rewind"?"Отменить изменения участников чернового раунда":"Закрепить исход раунда"))await resolveDraft(k==="commitRound");
    await app.render();
  };
  for(const el of root.querySelectorAll("[data-op]"))el.addEventListener("click",async()=>{
    if(app.opBusy)return;
    app.opBusy=el.disabled=true;
    try{await act(el.dataset.op);}
    catch(e){ui.notifications.warn(e.message);}
    finally{app.opBusy=el.disabled=false;}
  });
}
async function exhibit(a,t) {
  if(!t?.isOwner||t===a)throw Error("Отметьте экспонат, к которому есть доступ.");
  const r=await dice("1d10");
  const shock=r<=(num(t.system.threat)>=5?2:1);
  if(!shock)return story(a,"Выпуск · "+t.name,[r+" · без шока"]);
  const n=await dice("1d10");
  if(n===1)await add(t,"shock","Шок стазиса",{all:-10},1);
  if(n===6)await add(t,"shock","Второе дыхание",{attack:10});
  if(n===3)for (const x of people())if(tokenOf(x)&&distance(t,x)<=4&&!(await test(x,"P",-10)).success)await add(x,"flash","Вспышка",{},await dice("1d10"),{status:["blinded"]});
  await story(a,t.name,TABLES.shock[n-1]);
}
