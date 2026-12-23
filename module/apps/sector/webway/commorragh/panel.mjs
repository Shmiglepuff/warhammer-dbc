import { COMMORRAGH_FACTIONS as houses, DIORAMA_ARCHETYPE_LABELS as shapes, COMMORRAGH_STRATA as levels, COMMORRAGH_LINK_TYPES as kinds, DIORAMA_GLB_PRESETS } from "../webway-diorama-data.mjs";
import { core, origins, traits, components, influenceTable, findPath, blockedLinks, projectCampaign } from "./engine.mjs";

import { hasDistrict, districtView } from "./district.mjs";
import { renderMap } from "../workshop/session.mjs";
import { mapManager, workshopTop, workshopRail, workshopInspector } from "../workshop/panel.mjs";
import { soundLevel } from "./soundscape.mjs";

export function cityState() {
  return { tab:"atlas", plan:false, builder:false, realm:"", user:"", mode:"short", transport:"foot", access:"", to:"", path:null, edge:"", seed:"Сумерки", count:12, origin:-1 };
}
export function cityView(full, st, gm) {
  const ui = st.city;
  const data = gm && !st.asPlayer ? full : projectCampaign(full,{userId:gm ? ui.user : game.user.id});
  const blocked = blockedLinks(data);
  ui.source = data;
  if(ui.district){
    const parent=data.nodes.find(n=>n.id===ui.district);
    if(hasDistrict(parent)){
      const area=renderMap(st,parent,gm&&!st.asPlayer);
      if(area)return area;
      const block=districtView(parent,gm&&!st.asPlayer);
      block.hasTraffic=data.hasTraffic;
      if(!block.nodes.some(n=>n.id===st.dioramaSelId))st.dioramaSelId=block.nodes[0].id;
      ui.path=null;
      st.dioramaEditMode=false;
      return block;
    }
    ui.district="";ui.returnView=null;ui.tab="atlas";ui.maps=false;ui.workshop=null;
    st.dioramaCam?.setWorkshop?.(false);
    st.dioramaStrata=new Set(levels.map(l=>l.id));
  }
  ui.realmNames = [...new Set(data.nodes.map(n => n.realm))];
  if (!ui.realmNames.includes(ui.realm)) ui.realm = "";
  const nodes = data.nodes.filter(n=>!ui.realm || n.realm === ui.realm);
  const ids = new Set(nodes.map(n=>n.id));
  const links = data.links.filter(l=>ids.has(l.fromId)&&ids.has(l.toId))
    .map(l=>blocked.has(l.id)?{...l,closed:true,block:true}:l);
  const view = {...data,nodes,links};
  if (!ids.has(st.dioramaSelId)) st.dioramaSelId = nodes.find(n=>n.id==="corespur-black-heart")?.id || nodes.find(n=>n.archetype!=="ilmaea_sun")?.id || nodes[0]?.id || "";
  const from = st.dioramaSelId;
  if (!ids.has(ui.to) || ui.to === from) ui.to = nodes.find(n=>n.id!==from&&n.archetype!=="ilmaea_sun")?.id || "";
  ui.path = ui.tab==="routes" && from && ui.to ? findPath(view,from,ui.to,{mode:ui.mode,transport:ui.transport,access:ui.access}) : null;
  if (st.asPlayer || !gm) ui.tab = ["events","politics"].includes(ui.tab) ? "atlas" : ui.tab;
  return view;
}
const esc = v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const tag = t=>'<div class="cc-kicker">'+esc(t)+'</div>';
const title = t=>'<h3>'+esc(t)+'</h3>';
const tip = t=>'<p class="cc-tip">'+esc(t)+'</p>';
const row = (...args)=>'<div class="cc-row">'+args.join("")+'</div>';
function button(cmd, name, icon="", id="", cls="", help="", disabled=false) {
  const pressed = cls.startsWith("cc-mode") ? ' aria-pressed="'+cls.endsWith(" on")+'"' : "";
  return '<button type="button"'+pressed+' class="cc-btn '+cls+'" data-wwact="'+esc(cmd)+'" data-id="'+esc(id)+'" aria-label="'+esc(help||name)+'" title="'+esc(help||name)+'" '+(disabled?"disabled":"")+'>'+(icon?'<i class="fa-solid fa-'+icon+'"></i>':'')+(name?'<span>'+esc(name)+'</span>':'')+'</button>';
}
const cmd=(name,...args)=>button("cc-"+name,...args);
const option=(id,v,sel)=>'<option value="'+esc(id)+'" '+(String(id)===String(sel)?"selected":"")+'>'+esc(v)+'</option>';
const sel=(k,label,list,v,live=false)=>'<label>'+esc(label)+'<select data-cc="'+k+'" '+(live?'data-wwact="cc-set"':'')+'>'+list.map(([id,n])=>option(id,n,v)).join("")+'</select></label>';
const input=(k,label,v="",extra="")=>'<label>'+esc(label)+'<input data-cc="'+k+'" value="'+esc(v)+'" '+extra+'/></label>';
const num=(k,label,v,min,max,step=1)=>input(k,label,v,'type="number" step="'+step+'" min="'+min+'" max="'+max+'"');
const box=(k,label,v)=>'<label class="cc-check"><input type="checkbox" data-cc="'+k+'" '+(v?'checked':'')+'>'+esc(label)+'</label>';
const memo=(k,label,v,max=8000)=>'<label>'+esc(label)+'<textarea data-cc="'+k+'" rows="3" maxlength="'+max+'">'+esc(v)+'</textarea></label>';
const details=(text,body,open=false)=>'<details data-cc-section="'+esc(text)+'" '+(open?'open':'')+'><summary>'+esc(text)+'</summary>'+body+'</details>';
const entries=obj=>Object.entries(obj).map(([k,v])=>[k,v.name||v]);
const xy=a=>a.map(x=>[x.id,x.name]);
const travel=[["foot","Пешком"],["air","По воздуху"],["ship","На корабле"]];
const districts=[[-1,"Собственное место"],...origins.map((t,i)=>[i,t])];
function known(record) {
  const users=game.users.filter(u=>!u.isGM);
  if (!users.length) return "";
  return details("Исключения для игроков",tip("Выбранные игроки видят этот секрет. Для перехода им нужны оба места.")+
    users.map(u=>box("grant-"+u.id,u.name,record.knownTo?.includes(u.id))).join(""));
}
const cityStatus=n=>[n.siege?"Осада "+n.conflictProgress+"%":"",n.uprising?"Восстание "+n.conflictProgress+"%":"",n.damage?"Повреждения "+n.damage+"%":""].filter(Boolean).join(" · ");

function buildingPanel(st,n,edit) {
  const d=st.dioramaData;
  const kind=/arena|crucibael|coliseum/.test(n.archetype)?"arena":/starport|hangar/.test(n.archetype)?"docks":"spire";
  return '<div class="cc-cap cc-site-cap">'+tag("Квартал")+title(d.title)+cmd("city","К городу","arrow-left")+'</div>'+
    '<div class="cc-body" data-citytab="building">'+
    cmd("w-list","Карты района","map-location-dot","","primary")+
    tag("Здание")+row(sel("focus","",xy(d.nodes),n.id,true),cmd("fly","","crosshairs","","","Приблизить здание"))+
    (edit?
      input("siteName","Название для ведущей",n.name,'maxlength="100"')+
      sel("sceneId","Тактическая сцена",[["","Нет привязки"],...xy(game.scenes.contents)],n.sceneId)+
      row(num("arrivalX","Прибытие X",n.arrivalX,0,1000000),num("arrivalY","Прибытие Y",n.arrivalY,0,1000000))+
      cmd("site","Сохранить привязку","check","","primary")+
      row(cmd("scene","Смотреть","eye"),cmd("party","Копии отряда","users"))+
      tag("Создать площадку")+
      sel("kind","Застройка",[["arena","Арена Осколков"],["docks","Невольничьи доки"],["spire","Зал архонта"],["empty","Пустая сцена"]],kind)+
      cmd("newScene","Создать и привязать","plus")+
      tip("Карта создаётся в мире Foundry. Привязка сохраняется для выбранного здания. Для игроков сцена остаётся прежней."):
      tip("Выберите здание на карте или в списке. Доступ на тактическую сцену открывает ведущая."))+
    tag("В квартале")+d.nodes.map(p=>cmd("visit",p.name,p.sceneId?"map":"diamond",p.id,p===n?"list lit":"list")).join("")+'</div>';
}

function conflictControls(d,n) {
  if(!hasDistrict(n)||["khaines_gate","dysjunction_chasm"].includes(n.archetype))return "";
  const event=d.campaign?.events?.find(e=>e.active&&e.nodeId===n.id&&["siege","uprising"].includes(e.kind));
  if(!event)return details("Осада и восстание",
    tip("Выберите претендента выше. Стороны начинают с равным влиянием. Ведущая определяет исход каждого хода.")+
    row(cmd("siege","Осада","chess-rook"),cmd("uprising","Восстание","fire")));
  const e=event;
  return '<div class="cc-front">'+tag((e.kind==="siege"?"Осада":"Восстание")+" · ход "+e.turn)+
    '<b>'+esc(houses[e.attackerId]?.name)+' · '+e.progress+'%</b><meter min="0" max="100" value="'+e.progress+'"></meter>'+
    tip(e.kind==="siege"?"С 75% осада перекрывает обычные пути. Туннели Паутины остаются доступны.":"Бои на улицах повышают риск и заметность маршрутов.")+
    row(num("attack","Сила атаки",15,0,100),num("defense","Сила защиты",10,0,100))+
    tip("Атака минус защита. При 100% побеждает претендент, при 0% побеждает гарнизон.")+
    cmd("turnConflict","Следующий ход","forward",e.id,"primary")+
    details("Завершить вручную",sel("outcome","Исход",[["truce","Перемирие"],["defender","Победа гарнизона"],["attacker","Падение обороны"]],"truce")+
    cmd("settle","Завершить","flag",e.id))+'</div>';
}
function recordDetails(e,source) {
  if(["siege","uprising"].includes(e.kind)){
    const outcome=({attacker:"Победа претендента",defender:"Победа гарнизона",truce:"Перемирие"})[e.outcome]||"";
    return (outcome?tip(outcome):"")+
      (e.turns?.length?details("Ход конфликта",e.turns.map(t=>tip("Ход "+t.turn+" · "+t.attack+" против "+t.defense+" · "+t.progress+"% "+(t.reason||""))).join("")):"")+
      (e.active?cmd("front","К конфликту","chess-rook",e.nodeId):"");
  }
  if(e.kind!=="dysjunction")return "";
  const names=new Map(source.nodes.map(n=>[n.id,n.name]));
  const choices=source.links.filter(l=>e.linkIds.includes(l.id)).map(l=>[l.id,names.get(l.fromId)+" — "+names.get(l.toId)]);
  return (e.repairs?.length?tip("Восстановлено переходов · "+e.repairs.length):"")+
    (e.active&&choices.length?details("Починить один переход",sel("fix-"+esc(e.id),"Разрыв",choices,choices[0][0])+cmd("repair","Устранить разрыв","hammer",e.id)):"");
}

export function cityRail(st) {
  if(st.city.workshop)return workshopRail(st);
  const d=st.dioramaData;
  const n=d.nodes.find(node=>node.id===st.dioramaSelId && st.dioramaStrata.has(node.stratum));
  const names=["Ильмеа","Верхний город","Порты","Нижний город","Ковены","Бездна"];
  const all=st.dioramaStrata.size===levels.length;
  const levelsIcon = ["sun", "chess-rook", "anchor", "city", "flask", "dungeon"];
  const layer=(key,name,total,lit,icon="layer-group")=>'<button type="button" class="'+(lit?"active":"")+'" data-wwact="cc-level" data-id="'+key+'" aria-pressed="'+lit+'" title="Показать ярус. Shift и нажатие меняют видимость одного яруса." '+(total?"":"disabled")+'><i aria-hidden="true" class="fa-solid fa-'+icon+'"></i><span>'+esc(name)+'</span><small>'+String(total).padStart(2,"0")+'</small></button>';
  const list=layer("all","Все ярусы",d.nodes.length,all)+levels.map(({id},i)=>layer(id,names[i],d.nodes.filter(p=>p.stratum===id).length,!all&&st.dioramaStrata.has(id),levelsIcon[i])).join("");
  const here=levels.findIndex(l=>l.id===n?.stratum);
  const title=n?.name.split(" — ")||[];
  const sub=cityStatus(n||{})||title[1]||n?.subtitle?.split(" · ")[0]||houses[n?.factionId]?.name||"";
  const dossier=n&&st.inspCollapsed&&!st.city.plan?
    '<section class="cc-focus">'+tag([names[here],n.realm].filter(Boolean).join("　/　"))+
      '<strong>'+esc(title[0])+'</strong><span>'+esc(sub)+'</span>'+
      '<div>'+(d.district?cmd("open","Здание","door-open","place"):
      (hasDistrict(n)?cmd("descend","В район","archway",n.id,"primary","Спуститься на улицы · приближайте колесом")+cmd("districtIn","Здания","city"):"")+cmd("open","Досье","feather-pointed","place")+cmd("open","Пути","route","routes"))+cmd("fly","","crosshairs","","","Приблизить место")+'</div></section>':"";
  if(d.district&&!st.inspCollapsed)return "";
  if(d.district)return '<nav class="cc-levels cc-site-list" aria-label="Здания">'+d.nodes.map((p,i)=>cmd("visit",p.name,"",p.id,n===p?"active":"")).join("")+'</nav>'+dossier;
  return '<nav class="cc-levels" aria-label="Ярусы города">'+list+'</nav>'+dossier;
}
function cityModes(st,edit) {
  const overview=st.inspCollapsed;
  const routes=!overview && st.city.tab==="routes";
  const label=edit?"Редактор":"Атлас";
  const mode=active=>active?"cc-mode on":"cc-mode";
  return '<nav class="ww-mode-tabs" aria-label="Режим Комморры">'+
    cmd(overview?"fit":"collapse","Обзор","compass","",mode(overview),overview?"Показать весь город":"Вернуться к обзору")+
    cmd("open","Пути","route","routes",mode(routes))+
    cmd(overview?"collapse":"open",label,edit?"pen-ruler":"book-atlas","atlas",mode(!overview&&!routes))+
    '</nav>';
}

function cityHelp(district) {
  return '<details class="ww-menu ww-help"><summary aria-label="Управление" title="Управление"><i class="fa-regular fa-circle-question"></i></summary><div>'+
    '<b>Управление картой</b><dl><dt>WASD</dt><dd>Полёт</dd><dt>Shift</dt><dd>Ускорение</dd>'+
    '<dt>PgUp / PgDn</dt><dd>Высота</dd><dt>ЛКМ</dt><dd>Выбор и вращение</dd><dt>ПКМ</dt><dd>Панорама</dd>'+
    '<dt>Колесо</dt><dd>Масштаб</dd><dt>Esc</dt><dd>'+(district?"К городу":"В Паутину")+'</dd></dl>'+
    (district?"":'<p>Нажмите на ярус, чтобы показать его отдельно. Удерживайте Shift, чтобы выбрать несколько ярусов.</p>')+
    '</div></details>';
}

export function cityTop(st,gm){
  if(st.city.workshop)return workshopTop(st);
  const u=st.city, edit=gm&&!st.asPlayer;
  const sound=soundLevel();
  return '<header class="cc-top ww-mapbar">'+(u.district?cmd("city","К городу","arrow-left"):button("exit-diorama","Паутина","arrow-left"))+
    '<div class="cc-mark"><svg class="ww-sigil" viewBox="0 0 42 46" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M21 1 25 20 21 44 17 20ZM2 6Q4 32 21 34Q38 32 40 6Q31 22 25 22M17 22Q9 21 2 6M8 36 21 28 34 36M11 6l3 5-3 5-3-5zM31 6l3 5-3 5-3-5z"/></svg><div><b>Комморра</b><small>'+esc(st.dioramaData.title)+'</small></div></div>'+
    (u.district?cmd("w-enter","На улицы","archway")+cmd("w-list","Карты района","map-location-dot","",u.maps?"lit":"cc-edit"):cityModes(st,edit))+
    '<div class="cc-views">'+cmd("plan",u.plan?"Объём":"План",u.plan?"cube":"map","","",u.plan?"Объёмная карта":"Вид сверху")+
    (!u.district && st.inspCollapsed ? "" : cmd("fit","","expand","","","Вся карта"))+
    button("diorama-labels","","tags","",st.dioramaShowLabels?"lit":"","Подписи мест")+
    button("diorama-territories","","layer-group","",st.dioramaShowTerritories?"lit":"","Владения фракций")+
    (u.district?"":cmd("png","","camera","","","Снимок карты для игроков"))+
    cmd("audio","",sound?"volume-low":"volume-xmark","",sound?"lit":"","Звуки города")+
    (sound?'<input type="range" min="1" max="100" value="'+sound+'" class="cc-volume" data-wwact="cc-volume" aria-label="Громкость города" title="Громкость города">':"")+
    cityHelp(u.district)+'</div>'+
    (gm?button("toggle-as-player",st.asPlayer?"К ведущей":"Как игрок","eye","",st.asPlayer?"lit":""):"")+
    (u.district?cmd("collapse",st.inspCollapsed?"Здание":"Скрыть",st.inspCollapsed?"book-open":"angles-right","","cc-edit","Панель карты"):"")+
    cmd("close","","xmark","","","Свернуть карту")+'</header>';
}
function atlasPanel(st,edit){
  const d=st.dioramaData,u=st.city;
  const group=components(d);
  return '<div class="cc-census">'+[["мест",d.nodes.length],["связей",d.links.length],["владений",u.realmNames.length]].map(([l,x])=>'<div><b>'+x+'</b>'+l+'</div>').join("")+'</div>'+
    (edit?'<div class="cc-block">'+tag("Расширить город")+
    sel("origin","Район по книге",districts,u.origin)+
    input("realm","Владение",u.realm||d.nodes.find(n=>n.id===st.dioramaSelId)?.realm||core,'maxlength="100" list="cc-realms"')+
    row(cmd("add","Место","plus","","primary"),cmd("district","Квартал","city"))+
    tip("Квартал добавляет связанные здания. Выбранные вручную места сохраняются.")+
    details("Настроить квартал",row(input("districtSeed","Зерно",u.seed),num("size","Мест",5,2,16))+
    sel("owner","Фракция",[["","По району"],...entries(houses)],""))+'</div>'+
    (u.realmNames.length ? details("Переименовать владение",
      sel("oldRealm","Владение",u.realmNames.map(r=>[r,r]),u.realm||d.nodes.find(n=>n.id===st.dioramaSelId)?.realm)+
      input("newRealm","Новое имя","","maxlength=100")+cmd("renameRealm","Переименовать","pen")):"")+
    details("Проект и генерация",input("title","Название",d.title,'maxlength="90"')+input("subtitle","Подзаголовок",d.subtitle)+
    row(box("river","Река",d.hasRiver),box("traffic","Трафик",d.hasTraffic))+
    cmd("rename","Сохранить параметры","check")+
    row(input("seed","Зерно",u.seed),num("count","Мест",u.count,6,64))+
    row(cmd("generate","Создать","wand-magic-sparkles"),cmd("blank","Очистить","file"))+
    cmd("sample","Час чёрного солнца","moon")+cmd("race","Ставка на Корлуп","flag-checkered")+
    cmd("default","Исходная Комморра DBC","chess-rook"))+
    row(cmd("import","Открыть JSON","folder-open"),cmd("save","Проект","download"))+
    cmd("publish","Обновить открытия игроков","eye")+
    tip("Проект содержит тайны ведущей. Игрокам передавайте PNG с верхней панели."):"")+
    (group.length>1?tip("Групп без открытой связи между собой — "+group.length+". Светила исключены."):"")+
    tag("Реестр мест")+
    d.nodes.map(n=>cmd("select",n.name,n.gmOnly?"lock":"diamond",n.id,n.id===st.dioramaSelId?"list lit":"list")).join("");
}
function placePanel(st,n,edit,W) {
  const u=st.city;
  if (!n) return tip("Откройте «Город», чтобы создать первое место.");
  const gate=(cityStatus(n)?tip(cityStatus(n)):"")+(hasDistrict(n)?row(cmd("descend","В район","archway",n.id,"primary"),cmd("districtIn","Здания","city")):"");
  if (!edit) return gate+title(n.name)+tag(shapes[n.archetype])+tip(n.lore||n.subtitle||"Сведений нет.")+
    tip((houses[n.factionId]?.name||"")+(n.ruler?" • "+n.ruler:""))+tip("Угроза "+n.threatLevel+" / 5 · Контроль "+n.influence+"%")+
    cmd("tab","Изучить пути","route","routes");
  const hint=traits[n.origin]?.[3];
  return gate+(hint?tip(hint):"")+
    input("name","Название",n.name,'maxlength="100"')+sel("origin","Происхождение",districts,n.origin)+
    input("realm","Владение",n.realm,'maxlength="100" list="cc-realms"')+
    sel("archetype","Архитектура",entries(shapes),n.archetype)+
    row(sel("stratum","Ярус",levels.map(i=>[i.id,i.short]),n.stratum),num("y","Высота",n.y,-52,52,.1))+
    row(box("gmOnly","Только ведущей",n.gmOnly),box("inverted","Перевернуть",n.inverted))+
    known(n)+
    details("Модель и координаты",row(num("x","X",n.x,-92,92,.1),num("z","Z",n.z,-92,92,.1))+
      row(num("scale","Масштаб",n.scale,.35,2.8,.01),num("rotationY","Поворот, рад",n.rotationY,-6.29,6.29,.01))+
      sel("glbFile","Замена модели",[["","Автоматически"],...DIORAMA_GLB_PRESETS.filter(i=>i.file).map(i=>[i.file,i.label]),...(n.glbFile&&!DIORAMA_GLB_PRESETS.some(i=>i.file===n.glbFile)?[[n.glbFile,n.glbFile]]:[])],n.glbFile||""))+
    details("История и заметки",input("ruler","Правитель",n.ruler)+num("threatLevel","Угроза",n.threatLevel,1,5)+memo("lore","Видно игрокам",n.lore)+memo("notes","Записки ведущей",n.notes))+
    details("Сцена и внешние врата",sel("sceneId","Сцена Foundry",[["","Без привязки"],...xy(game.scenes.contents)],n.sceneId)+
      row(num("arrivalX","Прибытие X",n.arrivalX,0,1000000),num("arrivalY","Прибытие Y",n.arrivalY,0,1000000))+
      tip("Координаты в пикселях сцены. Два нуля ставят отряд по центру. Выделите токены на текущей сцене для копирования.")+
      row(cmd("scene","Смотреть","eye"),cmd("party","Копии отряда","users"))+
      sel("kind","Новая боевая площадка",[["arena","Арена Осколков"],["docks","Невольничьи доки"],["spire","Зал архонта"],["empty","Пустая сцена"]],/arena|race/.test(n.archetype)?"arena":/dock|port|ship|harbour/.test(n.archetype)?"docks":"spire")+
      cmd("newScene","Создать и привязать","plus")+

      sel("webwayId","Врата Паутины",[["","Без привязки"],...xy(W.nodes)],n.webwayId)+
      sel("systemId","Звёздная система",[["","Без привязки"],...xy(game.actors.filter(a=>a.type==="starSystem").sort((a,b)=>a.name.localeCompare(b.name)))],n.systemId)+
      row(cmd("webway","К вратам","arrow-right"),cmd("system","К системе","sun")))+
    cmd("node","Сохранить место","check","","primary")+
    row(button("diorama-dup-node","Копия","clone",n.id),button("diorama-del-node","Удалить","trash",n.id,"red"));
}
function routesPanel(st,n,edit) {
  if (!n) return tip("Для маршрута нужны места.");
  const u=st.city, d=st.dioramaData;
  const others=d.nodes.filter(x=>x.id!==n.id);
  if (!others.length) return tip("Добавьте второе место или снимите фильтр владения.");
  const byId=new Map(d.nodes.map(x=>[x.id,x]));
  const e=d.links.filter(l=>l.fromId===n.id||l.toId===n.id);
  const a=e.find(v=>v.id===u.edge)||e[0];
  const end=l=>byId.get(l.fromId===n.id?l.toId:l.fromId);
  let result=sel("to","Куда",xy(others),u.to,true)+
    row(sel("mode","Путь",[["short","Короткий"],["safe","Безопасный"],["stealth","Скрытный"],["cheap","Дешёвый"]],u.mode,true),sel("transport","Движение",travel,u.transport,true))+
    input("access","Пропуска через запятую",u.access,'placeholder="Без пропусков"')+
    row(cmd("route","Проложить","route","","primary"),cmd("reverse","Обратно","right-left"));
  if(!u.path) result+=tip("Нет доступного пути. Проверьте транспорт, пропуска и направление.");
  else result+='<div class="cc-trail">'+tag("Переходов "+u.path.edges.length+" · риск "+u.path.danger+" · шум "+u.path.exposure)+
    (u.path.expense?tip("Цена "+u.path.expense+" · сборы "+u.path.fee+" · взятки "+u.path.bribe):"")+
    u.path.ids.map(id=>esc(byId.get(id)?.name)).join("　›　")+'</div>';
  if(edit) result+=row(cmd("join","Связать с целью","link"),cmd("wire",st.dioramaTool==="link"?"Завершить":"На карте","pen-nib"));
  result+=tag("Прямые переходы • "+e.length);
  if(!a) return result+tip("Прямых переходов нет.");
  result+=sel("edge","Переход",e.map(l=>[l.id,(l.closed?"× ":"")+(l.hidden?"◇ ":"")+(l.oneway?(l.fromId===n.id?"→ ":"← "):"↔ ")+end(l).name+" · "+l.label]),a.id,true);
  if(a.fee||a.bribe) result+=tip("Сбор "+a.fee+" · взятка "+a.bribe);
  const expired=a.expiresAt>0 && a.expiresAt<=game.time.worldTime;
  if(a.expiresAt) result+=tip(expired?"Срок действия истёк.":"До закрытия осталось "+Math.ceil(a.expiresAt-game.time.worldTime)+" с игрового времени.");
  if(!edit) return result+tip(a.label+" · "+(a.closed?"закрыт":"открыт")+" · "+(a.access||"без пропуска")+" · "+(travel.find(x=>x[0]===a.transport)?.[1]||"любой транспорт"))+cmd("select","К месту","location-dot",end(a).id);
  const blocked=blockedLinks(d).has(a.id);
  return result+'<div class="cc-block" data-edge="'+esc(a.id)+'">'+
    input("label","Название перехода",a.label)+
    sel("type","Конструкция",entries(kinds).filter(([k])=>k==="webway"||end(a).realm===n.realm),a.type)+
    sel("pass","Доступный транспорт",[["any","Любой"],...travel],a.transport)+
    input("permit","Требуемый пропуск",a.access)+
    row(num("danger","Опасность",a.danger,0,5),num("exposure","Заметность",a.exposure,0,5))+
    details("Плата и срок",row(num("fee","Сбор",a.fee,0,1e9),num("bribe","Взятка",a.bribe,0,1e9))+
      num("expiresAt","Закрыть в момент, с",a.expiresAt,0,Number.MAX_SAFE_INTEGER)+
      tip("Сейчас "+Math.floor(game.time.worldTime)+" с. Ноль оставляет проход бессрочным. Оплата учитывается при расчёте пути, без списания с персонажей."))+
    row(box("closed","Закрыт вручную",u.source.links.find(l=>l.id===a.id)?.closed),box("hidden","Тайный",a.hidden))+
    box("oneway","В одну сторону",a.oneway)+known(a)+
    (blocked&&!expired?tip("Действует блокировка события. Её можно снять в журнале «Разлом»."):"")+
    cmd("edge","Сохранить переход","check",a.id,"primary")+
    row(cmd("turn","Развернуть","right-left",a.id),cmd("cut","Убрать","trash",a.id,"red"))+'</div>';
}
function politics(st,n) {
  const d=st.dioramaData, list=influenceTable(d);
  return (n?title(n.name)+sel("factionId","Контролирует",entries(houses),n.factionId)+
    sel("claimantId","Претендент",[["","Нет"],...entries(houses)],n.claimantId)+
    row(num("influence","Контроль, %",n.influence,0,100),num("swing","Натиск, п.п.",10,1,100))+
    input("garrison","Гарнизон",n.garrison)+input("reason","Причина перемен","")+
    conflictControls(d,n)+
    (n.siege||n.uprising?"":row(cmd("house","Закрепить","check","","primary"),cmd("attack","Оспорить","chess-rook")))+
    tip("Натиск снижает контроль. При нуле претендент занимает место владельца. История сохраняется в журнале."):"")+
    tag("Расклад сил")+
    list.map(x=>'<div class="cc-house" style="--cc-house:'+esc(houses[x.factionId]?.color||"#b2905f")+'"><b>'+esc(houses[x.factionId]?.name||x.factionId)+'</b><small>'+'Мест '+x.held+' · спорных '+x.contested+'</small><meter min="0" max="'+Math.max(1,...list.map(h=>h.score))+'" value="'+x.score+'"></meter></div>').join("");
}
function eventsPanel(st,n) {
  const u=st.city;
  return title("Великая дисъюнкция")+
    sel("target","Область",[["","Весь город"],...u.realmNames.map(k=>[k,k])],u.realm||n?.realm||"")+
    row(input("stormSeed","Зерно",u.seed),num("breaks","Разрывы",3,1,40))+
    input("reason","Причина","")+
    row(cmd("storm","Прорыв","bolt","","red"),cmd("isolate","Отсечь","lock"))+
    tip("Прорыв рвёт связи. Отсечение закрывает границу владения. Восстановление не снимает сторонние блокировки.")+
    tag("Летопись города")+
    ([...(u.source.campaign?.events||[])].reverse().map(e=>
    '<div class="cc-event">'+tag((e.active?"Действует · ":"")+new Date(e.at).toLocaleString("ru-RU"))+'<b>'+esc(e.label||e.kind)+'</b>'+
    tip([e.reason,"Часы мира "+Math.floor(e.worldTime)+" с",game.users.get(e.author)?.name||e.author,e.linkIds.length?"Затронуто "+e.linkIds.length:""].filter(Boolean).join(" · "))+
    recordDetails(e,u.source)+
    (e.active&&["seal","dysjunction"].includes(e.kind)?row(e.kind==="dysjunction"?cmd("advance","Расширить","bolt",e.id):"",cmd("heal","Восстановить","unlock",e.id)):"")+'</div>').join("")||tip("Изменения власти и катастрофы появятся здесь."));
}
export function cityInspector(st,gm,W) {
  if (st.inspCollapsed) return "";
  const u=st.city, d=st.dioramaData, edit=gm&&!st.asPlayer, n=d.nodes.find(n=>n.id===st.dioramaSelId);
  if (u.workshop)return workshopInspector(st);
  if (u.district&&u.maps)return mapManager(st,edit);
  if (u.district&&n)return buildingPanel(st,n,edit);
  const tabs=[["atlas","Город"],["place","Место"],["routes","Пути"],...(edit?[["politics","Власть"],["events","Разлом"]]:[])];
  const body=u.tab==="routes"?routesPanel(st,n,edit):u.tab==="place"?placePanel(st,n,edit,W):u.tab==="politics"?politics(st,n):u.tab==="events"?eventsPanel(st,n):atlasPanel(st,edit);
  return '<div class="cc-cap">'+tag(edit?"Кабинет архонта":"Известные владения")+
    (edit?'<div class="cc-tools">'+cmd("builder",u.builder?"Скрыть строитель":"Строитель","compass-drafting","",u.builder?"lit":"")+
      (u.builder?"":button("undo","","rotate-left","","","Отменить",!st.undo.length)+button("redo","","rotate-right","","","Вернуть",!st.redo.length))+'</div>':"")+
    (gm&&st.asPlayer?sel("user","Показывать как",[["","Без личных открытий"],...xy(game.users.filter(u=>!u.isGM))],u.user,true):"")+
    '<datalist id="cc-realms">'+u.realmNames.map(k=>option(k,k,"")).join("")+'</datalist>'+
    sel("filter","",[["","Все владения"],...u.realmNames.map(k=>[k,k])],u.realm,true)+
    (n?row(sel("focus","",xy(d.nodes),n.id,true),cmd("fly","","crosshairs","","","Приблизить место")):"")+
    '<nav>'+tabs.map(([k,t])=>cmd("tab",t,"",k,u.tab===k?"on":"")).join("")+'</nav></div>'+
    '<div class="cc-body" data-citytab="'+esc(u.tab)+'">'+body+'</div>';
}
