import { lowerDeck } from "./gravity.mjs";
import { studioControls } from "./studio-panel.mjs";
import { tacticalPanel, tacticalEnabled } from "./tactics.mjs";
import { PHASES } from "./district-data.mjs";
import { blocks } from "./blueprints.mjs";
import { pieces,assets,pieceOf,templates,round,isLocked } from "./model.mjs";
import { COMMORRAGH_LINK_TYPES } from "../webway-diorama-data.mjs";
import { CATALOG } from "./catalog.mjs";
import { soundLevel } from "../commorragh/soundscape.mjs";

const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const ico=i=>i?'<i class="fa-solid fa-'+i+'"></i>':"";
const btn=(a,t,i="",id="",cls="",hint="",off=false)=>'<button type="button" class="cc-btn '+cls+'" data-wwact="'+(a.startsWith("!")?a.slice(1):"cc-w-"+a)+'" data-id="'+e(id)+'" title="'+e(hint||t)+'" aria-label="'+e(hint||t)+'" '+(off?"disabled":"")+'>'+ico(i)+(t?'<span>'+e(t)+'</span>':"")+'</button>';
const action=(a,i,hint,id="",on=false,off=false)=>btn(a,"",i,id,on?"lit":"",hint,off);
const row=(...body)=>'<div class="cc-row">'+body.join("")+'</div>';
const cap=s=>'<div class="cc-kicker">'+e(s)+'</div>';
const tip=s=>'<p class="cc-tip">'+e(s)+'</p>';
const key=(k,cmd)=>' data-wf="'+k+'" '+(cmd?'data-wwact="cc-w-'+cmd+'"':"");
const field=(k,name,v="",cmd="",attr="")=>'<label>'+e(name)+'<input '+key(k,cmd)+' value="'+e(v)+'" '+attr+'></label>';
const num=(k,name,v,min=-1000,max=1000,step=.1,cmd="field")=>field(k,name,v,cmd,'type="number" step="'+step+'" min="'+min+'" max="'+max+'"');
const box=(k,name,v,cmd="field")=>'<label class="cc-check"><input type="checkbox" '+key(k,cmd)+(v?' checked':'')+'>'+e(name)+'</label>';
const area=(k,name,v)=>'<label>'+e(name)+'<textarea '+key(k,"field")+' rows="3" maxlength="4000">'+e(v)+'</textarea></label>';
const select=(k,name,v,opts,cmd="field",hidden=false)=>'<label'+(hidden?" hidden":"")+'>'+e(name)+'<select '+key(k,cmd)+'>'+opts.map(([id,n])=>'<option value="'+e(id)+'" '+(String(id)===String(v)?"selected":"")+'>'+e(n)+'</option>').join("")+'</select></label>';
const detail=(t,s,open=false)=>'<details data-cc-section="'+e(t)+'" '+(open?"open":"")+'><summary>'+e(t)+'</summary>'+s+'</details>';
const entries=arr=>arr.map(n=>[n.id,n.name]);
const links=Object.entries(COMMORRAGH_LINK_TYPES).map(([k,v])=>[k,v.name]);
const studio=studioControls({row,action,btn,select,field,num,box,cap,tip,detail,entries});
function rights(o){
  return box("gmOnly","Закрыть от группы",o.gmOnly)+
    (o.gmOnly?detail("Персональный доступ",game.users.filter(u=>!u.isGM).map(u=>box("grant-"+u.id,u.name,o.knownTo?.includes(u.id))).join("")||tip("В этом мире пока нет игроков.")):"");
}
export function parentOf(st){return st.city.source?.nodes?.find(n=>n.id===st.city.district);}
export function workshopTop(st){
  const w=st.city.workshop,m=st.dioramaData.workshopMap,edit=w.edit;
  const sound=soundLevel();
  const back=w.preview?"К редактору":w.trail?.length?"Назад":st.city.returnView?.direct?"К городу":"Район";
  return '<header class="cc-top wk-top ww-mapbar">'+btn(w.preview?"preview":"back",back,"arrow-left")+
    '<div class="cc-mark"><div><b>'+e(m.name)+'</b><small>'+e(m.name===parentOf(st)?.name?(w.generated?"Обзор района":m.width+" × "+m.depth+"　·　"+st.dioramaData.nodes.filter(n=>!n.scenery).length+" объектов"):parentOf(st)?.name)+'</small></div></div>'+
    (edit?action("undo","rotate-left","Отменить • Ctrl Z","",false,!w.undo.length)+action("redo","rotate-right","Повторить • Ctrl Y","",false,!w.redo.length)+
      action("grid","border-all","Сетка • G","",w.grid)+action("snap","magnet","Привязка к шагу сетки","",w.snap):"")+
    (!w.preview?(edit?action("maps","map-location-dot","Карты района"):btn("maps","Карты района","map-location-dot")):"")+
    (m.expansive?action("entry","location-crosshairs","К точке входа")+action("street","person-walking","Опуститься на улицу • C"):"")+
    (!w.preview&&!st.asPlayer?action("tactics","chess-knight","Бой на сцене Foundry","",tacticalEnabled(st)):"")+
    action("plan",st.city.plan?"cube":"map",st.city.plan?"Объём":"План сверху","",st.city.plan)+action("fit","expand","Показать всю карту • Home")+
    action("!diorama-labels","tags","Подписи", "",st.dioramaShowLabels)+
    action("!cc-audio",sound?"volume-low":"volume-xmark","Звуки города","",!!sound)+
    (sound?'<input type="range" min="1" max="100" value="'+sound+'" class="cc-volume" data-wwact="cc-volume" aria-label="Громкость города">':"")+
    (w.roam&&game.user.isGM&&!st.asPlayer?btn("edit",w.generated?"Создать и править":"Редактор","pen-nib","","primary",w.generated?"Сохранить район как закрытую карту и открыть редактор":"Править карту"):"")+
    (edit?btn("preview","Как игрок","eye")+btn("save",w.saving?"Запись…":w.dirty?"Сохранить •":"Сохранено","floppy-disk","","primary","Сохранить карту • Ctrl S",w.saving||!w.dirty):
      btn("info",st.inspCollapsed?"Объекты":"Скрыть","list"))+
    action("close","xmark","Свернуть карту")+'</header>';
}
const landforms=[["acropolis","Акрополь"],["terraces","Уступы"],["canyon","Расщелина"],["islands","Острова"],["crater","Котловина"],["ruins","Руины"]];
export function mapManager(st,gm){
  const parent=parentOf(st),maps=parent?.districtMaps||[];
  return '<div class="cc-cap cc-site-cap">'+cap("Карты района · "+maps.length)+'<h3>'+e(parent?.name)+'</h3>'+btn("list","К зданиям","arrow-left")+'</div>'+
    '<div class="cc-body" data-citytab="maps">'+(gm?
      detail("Новая карта",field("name","Название","","",'placeholder="Например, Гавань крови" maxlength="100"')+
        select("template","Начать с","sky-auto",templates,"")+
        select("supports","Опоры платформ","auto",[["auto","По планировке"],["floating","Свободный полёт"],["roots","На шпилях"]],"")+
        select("relief","Рельеф","auto",[["auto","По шаблону"],["flat","Ровная площадка"],...landforms],"",true)+
        row(num("size","Сторона",320,240,500,1,""),field("seed","Зерно","","",'placeholder="Случайное" maxlength="128"'))+
        btn("new","Создать карту","plus","","primary")+tip("Большой район занимает от 240 до 500 единиц. Новая карта видна только ведущей."),true):"")+
    (maps.length?cap("Выберите карту")+maps.map(m=>'<article class="wk-map">'+
      btn("open",m.name,m.gmOnly?"lock":"map",m.id,"list")+
      '<small>'+(m.districtEntry?"Вход из города　·　":"")+m.width+' × '+m.depth+'　·　Объекты '+m.nodes.length+'　·　Слои '+m.layers.length+'</small>'+
      (m.description?tip(m.description):"")+(gm?row(btn("open","Править","pen-nib",m.id),action("copyMap","copy","Создать копию карты",m.id),
        action("export","file-arrow-down","Сохранить в JSON с записями ведущей",m.id),action("removeMap","trash","Удалить карту",m.id)):"")+'</article>').join(""):tip(gm?"В этом районе можно начать с чистого листа или перестроить готовый комплекс.":"Ведущая ещё не открыла дополнительные карты."))+
    (gm?btn("import","Импортировать JSON","file-arrow-up"):"")+'</div>';
}

const cols=20;
const thumbs=new Map(CATALOG.map((p,i)=>[p.id,i]));
export function libraryResults(w){
  const q=(w.query||"").toLocaleLowerCase().trim().split(/\s+/);
  const list=pieces.filter(p=>(!w.category||(w.category==="★"?w.favorites.includes(p.id):p.category===w.category))&&
    q.every(s=>[p.name,p.category,p.id,...(p.tags||[])].join(" ").toLocaleLowerCase().includes(s)));
  return '<div class="wk-counter">'+list.length+' из '+pieces.length+'</div><div class="wk-cards">'+(list.map(p=>{
    const i=thumbs.get(p.id);
    const j=pieces.indexOf(p)-CATALOG.length;
    const art=i==null?'<span class="wk-thumbnail wk-panorama" style="--cx:'+20*(j%6)+'%;--cy:'+25*Math.floor(j/6)+'%"></span>':
      '<span class="wk-thumbnail" style="--cx:'+100*(i%cols)/(cols-1)+'%;--cy:'+100*Math.floor(i/cols)/Math.max(1,Math.ceil(CATALOG.length/cols)-1)+'%;--rows:'+Math.ceil(CATALOG.length/cols)+'"></span>';
    return '<div class="wk-piece '+(p.id===w.asset&&w.tool==="place"?"chosen":"")+'"><button type="button" data-wwact="cc-w-asset" data-id="'+e(p.id)+'" draggable="true" title="'+e(p.name+" · "+p.width+" × "+p.depth+" · высота "+p.height)+'">'+art+'<b>'+e(p.name)+'</b></button>'+
      action("star","star","Избранное",p.id,w.favorites.includes(p.id))+'</div>';
  }).join("")||tip("Нет совпадений."))+'</div>';
}
const bases=[["obsidian","Обсидиан"],["iron","Металл"],["sand","Песок"],["bone","Кость"],["void","Бездна"]];
const brushes=[
  ["raise","Поднять","arrow-up"],["lower","Опустить","arrow-down"],
  ["flatten","Площадка","layer-group"],["smooth","Сгладить","water"],
  ["cut","Прорезать","burst"],["restore","Заделать","fill-drip"],
  ["paint","Покрытие","paint-brush"]
];
const profiles=[
  "0,29 9,23 22,24 26,14 37,15 40,7 57,7 59,16 70,16 75,24 87,25 96,30",
  "0,29 18,29 18,24 37,24 37,18 55,18 55,13 73,13 73,7 96,7",
  "0,11 13,9 20,14 31,12 40,21 43,34 52,34 60,17 73,9 82,13 96,6",
  "0,15 12,13 19,19 24,36 31,36 35,10 48,6 59,9 64,36 72,36 76,21 94,17",
  "0,9 14,12 23,18 30,25 43,29 57,28 69,22 81,14 92,9 96,10",
  "0,18 9,21 18,10 25,16 32,14 33,23 43,25 50,16 57,21 69,9 73,15 83,16 86,24 96,27"
];

function landscapeRail(w){
  const heights=w.map.terrain?.heights||[0];
  return '<aside class="wk-library wk-terrain">'+cap("Карта высот")+
    '<div class="wk-results"><div class="wk-chart"><canvas width="260" height="180" aria-label="Высота поверхности"></canvas></div>'+
    '<div class="wk-legend"><span>'+Math.min(...heights)+'</span><i></i><span>'+Math.max(...heights)+'</span></div>'+
    cap("Основа района")+'<div class="wk-landforms">'+landforms.map(([id,label],i)=>
      '<button type="button" class="'+(w.landKind===id?"chosen":"")+'" data-wwact="cc-w-relief" data-id="'+id+'">'+
      '<svg aria-hidden="true" viewBox="0 0 96 36"><polygon points="0,36 '+profiles[i]+' 96,36" fill="currentColor" opacity=".14"/>'+
      '<polyline points="'+profiles[i]+'" stroke="currentColor" fill="none" stroke-width="1.5"/></svg>'+e(label)+'</button>').join("")+'</div>'+
    row(num("landSeed","Зерно",w.landSeed,0,2147483647,1,"option"),num("amplitude","Перепад ×",w.amplitude,.25,2.5,.25,"option"))+
    tip("Генератор заменит высоты и покрытие. Отмена одним нажатием Ctrl+Z.")+'</div>'+
    '<footer>'+btn("landscape","Создать рельеф","mountain","","primary")+'</footer></aside>';
}
export function elevationChart(host,w){
  const cv=host.querySelector(".wk-chart canvas");
  if(!cv||!w?.map)return;
  const {width:W,height:H}=cv,m=w.map,t=m.base==="void"?null:m.terrain,ctx=cv.getContext("2d");
  if(!ctx)return;
  const h=t?.heights||[0],lo=Math.min(...h),hi=Math.max(...h);
  const a=Math.min(W/m.width,H/m.depth),dx=a*m.width/64,dz=a*m.depth/64;
  const ox=(W-dx*64)*.5,oz=(H-dz*64)*.5;
  ctx.fillStyle="#0c0b10";ctx.fillRect(0,0,W,H);
  if(m.base==="void")return;
  for(let z=0;z<64;z++)for(let x=0;x<64;x++){
    const i=z*65+x;if(t?.paint[i]===5)continue;
    const altitude=h[i]??0;
    const u=(altitude-lo)/Math.max(1,hi-lo);
    const edge=(altitude-(h[i+1]??0))*.06+(altitude-(h[i+65]??0))*.09;
    const l=Math.max(.15,Math.min(1.25,1+edge));
    ctx.fillStyle="rgb("+[l*(40+u*203),l*(59+u*140),l*(67+u*66)].map(Math.round).join(",")+")";
    ctx.fillRect(ox+x*dx,oz+z*dz,dx+.5,dz+.5);
  }
  ctx.fillStyle="#110e12a6";
  for(const n of m.nodes)if(n.showLabel&&Math.abs(n.x)<m.width*.5&&Math.abs(n.z)<m.depth*.5){
    const x=W*.5+n.x*a,z=H*.5+n.z*a;
    ctx.fillRect(x-3,z-3,6,6);ctx.strokeStyle="#f1dcbe";ctx.strokeRect(x-3,z-3,6,6);
  }
}
function terrainPanel(w){
  const m=w.map, hard=["cut","restore","paint"].includes(w.brush);
  const min=Math.ceil(Math.hypot(m.width,m.depth)/128*10)/10;
  return cap("Кисть рельефа")+
    '<div class="wk-brushes">'+brushes.map(([id,label,icon])=>btn("brush",label,icon,id,w.brush===id?"lit":"")).join("")+'</div>'+
    (w.brush==="paint"?select("coating","Материал",w.coating,[[0,"Исходный"],[1,"Обсидиан"],[2,"Металл"],[3,"Песок"],[4,"Кость"]],"option"):"")+
    row(num("radius","Радиус",w.radius,min,500,.1,"option"),select("brushShape","Форма",w.brushShape,[["circle","Круг"],["square","Квадрат"]],"option"))+
    (hard?"":row(w.brush==="flatten"?num("level","Высота",w.level,-80,80,.1,"option"):w.brush==="smooth"?"":num("power","Шаг высоты",w.power,.1,80,.1,"option"),num("feather","Мягкость, %",round(w.feather*100),0,100,1,"option")))+
    tip(({raise:"Протяните кисть для подъёма. Ctrl меняет направление.",lower:"Кисть опускает землю. Ctrl создаёт подъём.",flatten:"Alt + щелчок берёт высоту с карты. Мягкость 0 даёт резкий край.",smooth:"Несколько проходов смягчат стыки между ярусами.",paint:"Нанесите материал на поверхность, не меняя высоту.",cut:"Сквозной разрыв открывает нижний город. Постройки остаются на месте.",restore:"Возвращает поверхность и её исходный материал над провалом."})[w.brush])+
    cap("Застройка")+
    box("follow","Сдвигать объекты с землёй",w.follow,"option")+
    box("grounded","Размещать по поверхности",w.grounded,"option")+
    tip("Заблокированные и невидимые слои сохраняют свои высоты. Для мостов можно отключить сдвиг.")+
    cap("Окружение")+
    select("surfaceBase","Основание",m.base,bases,"landBase")+
    (m.base==="void"?tip("Для работы кистью выберите материал основания."):"")+
    box("fringe",m.expansive?"Соседние кварталы":"Нижний город у кромки",m.terrain?.fringe!==false,"fringe")+
    detail("Сброс поверхности",tip("Высота вернётся к нулю, все провалы закроются. Можно отменить через Ctrl+Z.")+btn("resetLand","Выровнять всю карту","eraser"))+
    btn("tool","К постройкам","arrow-left","select");
}
export function library(w){
  if(w.tool==="terrain")return landscapeRail(w);
  const cats=[...new Set(pieces.map(p=>p.category))].map(s=>[s,s]);
  return '<aside class="wk-library">'+cap("Библиотека")+
    '<input type="search" class="wk-search" data-wsearch="1" placeholder="Поиск по названию и тегам" aria-label="Поиск моделей" value="'+e(w.query)+'">'+
    select("category","",w.category,[["","Все категории"],["★","★ Избранное"],...cats],"option")+
    '<div class="wk-results">'+libraryResults(w)+'</div>'+
    '<footer>'+btn("center","Поставить в центре","plus","","primary","Добавить выбранный объект у цели камеры")+'</footer></aside>';
}
const tools=[["select","arrow-pointer","Выбор · V"],["move","arrows-up-down-left-right","Перемещение · M"],["rotate","rotate","Вращение · R"],["scale","up-right-and-down-left-from-center","Масштаб · K"],["place","plus","Размещение · B"],["terrain","mountain","Рельеф · T"],["link","link","Соединить · L"],["erase","eraser","Ластик · X"],["pan","hand","Панорама · H"]];
export function workshopRail(st){
  const w=st.city.workshop;
  if(!w.edit){
    const n=st.dioramaData.nodes.find(n=>n.id===st.dioramaSelId);
    const levels=!w.tactics&&!w.cut&&st.dioramaData.nodes.some(lowerDeck)?
      '<div class="wk-tiers" role="group" aria-label="Ярусы района">'+
      [["upper","Общий вид","city"],["lower","Нижний ярус","angles-down"]].map(([id,title,icon])=>
        '<button type="button" class="cc-btn" data-wwact="cc-w-tier" data-id="'+id+'" aria-pressed="'+(!!w.lower===(id==="lower"))+'">'+ico(icon)+title+'</button>'
      ).join("")+'</div>':"";
    return levels+(n?'<section class="cc-focus">'+cap(st.dioramaData.title)+'<strong>'+e(n.name)+'</strong><span>'+e(n.subtitle||"")+'</span><div>'+btn("focus","Приблизить","crosshairs",n.id)+(n.targetMapId?btn("follow","Перейти","door-open",n.id):"")+'</div></section>':w.map.expansive?'<div class="wk-status"><span>WASD · полёт　 Shift · быстрее　 PgUp / PgDn · высота　 C · улица　 Q / E · ярусы</span><small>Home　·　весь район</small></div>':"");
  }
  const help=w.tool==="draft"?"ЛКМ · поставить точку　 Enter · применить　 Esc · выйти":w.tool==="terrain"?"ЛКМ кисть　·　ПКМ обзор　·　Alt высота":w.tool==="place"?assets.get(w.asset)?.name+"　 ·　 Q / E поворот　 ·　 Esc закончить":w.tool==="link"?(w.from?"Выберите вторую точку":"Укажите начало перехода"):
    w.tool==="erase"?"Щелчок удаляет один объект":w.tool==="pan"?"Перетащите карту":w.selected.length?"Выбрано "+w.selected.length+"　 ·　 Alt высота　 ·　 Ctrl D копия":"WASD полёт　 ·　 ЛКМ выбор　 ·　 Ctrl добавляет　 ·　 Shift сдвиг";
  return '<div class="wk-tools">'+tools.map(([id,icon,h])=>action("tool",icon,h,id,id===w.tool)).join("")+'<i></i>'+
    action("duplicate","clone","Дублировать • Ctrl D","",false,!w.selected.length)+action("delete","trash","Удалить • Del","",false,!w.selected.length)+
    action("focus","crosshairs","Навести камеру • F","",false,!w.selected.length)+'</div>'+
    '<div class="wk-status"><span>'+e(help)+'</span><small data-wpos>Y '+w.plane+'　·　Шаг '+w.map.grid+'</small></div>';
}
const axis=(n,a)=>num(a,a.toUpperCase(),n[a]);
function props(st,w,n){
  const m=w.map;
  const prefs=cap("Размещение")+box("grounded","Размещать по поверхности",w.grounded,"option")+row(num("plane",w.grounded?"Над землёй":"Высота Y",w.plane,-500,500,.25,"option"),num("grid","Сетка",m.grid,.25,10,.25))+
    select("layer","Рабочий слой",w.layer,entries(m.layers),"option");
  if(w.tool==="place"){
    const p=assets.get(w.asset);
    return cap("Кисть")+'<h3>'+e(p?.name)+'</h3>'+prefs+
      row(num("yaw","Угол, °",w.yaw,-360,360,15,"option"),num("scale","Размер",w.scale,.05,12,.1,"option"))+
      row(btn("turn","−15°","rotate-left","-15"),btn("turn","+15°","rotate-right","15"))+
      box("line","Выстроить в ряд",w.line,"option")+(w.line?num("spacing","Шаг ряда · 0 по ширине",w.spacing,0,500,.25,"option")+tip("Протяните от начала ряда до конца. Объекты развернутся вдоль линии."):"")+
      tip("Выберите модель слева и щёлкните в сцене. Можно ставить несколько копий подряд или перетащить карточку мышью. Esc завершает размещение.");
  }
  if(w.tool==="link")return cap("Переходы")+select("linkType","Тип",w.linkType,links,"option")+
    tip(w.from?"Выберите вторую точку.":"Щёлкните по двум объектам, чтобы соединить их.")+
    m.links.map(l=>'<div class="wk-entry">'+btn("edge",l.label||COMMORRAGH_LINK_TYPES[l.type]?.name,"route",l.id,l.id===w.edge?"lit":"")+
    action("cut","unlink","Разорвать",l.id)+'</div>'+(l.id===w.edge?field("linkName","Название",l.label,"field")+select("type","Тип",l.type,links)+row(box("oneway","В одну сторону",l.oneway),box("hidden","Тайный",l.hidden))+box("closed","Закрыт",l.closed):"")).join("");
  if(!n)return prefs+cap("Работа с картой")+tip("Выберите модель в библиотеке или объект на карте. Пустое место вращает камеру. Колесо меняет масштаб.")+
    tip("V выбор · M сдвиг · R вращение · K размер · X ластик · Ctrl Z отмена · Ctrl S запись.")+
    btn("fit","Показать всю карту","expand");
  const reshape=n.groupId&&m.plans?.some(p=>p.id===n.groupId)?btn("reshape","Изменить контур","bezier-curve",n.groupId,"primary"):"";
  if(w.selected.length>1)return cap("Объекты · "+w.selected.length)+reshape+row(btn("group","Связать","object-group"),btn("ungroup","Разделить","object-ungroup"))+
    row(btn("align","В линию X","","x"),btn("align","В линию Z","","z"))+
    row(btn("equal","Равный шаг X","","x"),btn("equal","Равный шаг Z","","z"))+
    row(btn("turn","−15°","rotate-left","-15"),btn("turn","+15°","rotate-right","15"))+
    row(btn("grow","× 0,9","","0.9"),btn("grow","× 1,1","","1.1"))+
    select("assign","Перенести на слой","",[["","Выберите слой"],...entries(m.layers)],"command")+
    row(btn("copy","Копировать","copy"),btn("paste","Вставить","paste"))+
    btn("conform","Поставить на землю","arrow-down")+btn("delete","Удалить выбранное","trash","","red")+tip("Зажмите Ctrl при выборе, чтобы дополнить группу. Alt и щелчок выбирают одну деталь. Заблокированные элементы сохраняют положение.");
  const others=(parentOf(st)?.districtMaps||[]).map(o=>o.id===m.id?m:o);
  const dest=others.find(o=>o.id===n.targetMapId);
  return cap(assets.get(pieceOf(n))?.name||"Объект")+reshape+
    (isLocked(m,n)?tip("Объект или слой заблокирован.")+btn("lock","Снять замок объекта","lock-open",n.id):
    field("name","Название",n.name,"field",'maxlength="100"')+
    row(axis(n,"x"),axis(n,"y"),axis(n,"z"))+btn("conform","Поставить на землю","arrow-down")+
    row(num("angle","Поворот, °",round(n.rotationY*180/Math.PI,.1),-720,720,1),num("scale","Масштаб",n.scale,.05,12,.05))+
    (n.kitId?row(num("tiltX","Наклон X, °",n.tiltX||0,-180,180,1),num("tiltZ","Крен Z, °",n.tiltZ||0,-180,180,1)):"")+
    row(...["X","Y","Z"].map((a,i)=>num("scale"+a,["Ширина","Высота","Глубина"][i],n["scale"+a]||1,.1,12,.1)))+
    row(field("tint","Оттенок",n.tint||"#ffffff","field",'type="color"'),select("layerId","Слой",n.layerId,entries(m.layers)))+
    row(box("showLabel","Подпись",n.showLabel),box("inverted","Перевернуть",n.inverted))+
    row(btn("duplicate","Копия","clone"),action("lock","lock","Заблокировать",n.id),action("delete","trash","Удалить"))+
    detail("Досье и доступ",field("subtitle","Подзаголовок",n.subtitle,"field")+area("lore","Описание",n.lore)+area("notes","Заметки ведущей",n.notes)+rights(n))+
    detail("Дверь на другую карту",select("targetMapId","Куда ведёт",n.targetMapId,[["","Нет перехода"],...entries(others)])+
      (dest?select("targetNodeId","Место прибытия",n.targetNodeId,[["","Общий вид"],...entries(dest.nodes)])+btn("follow","Перейти","door-open",n.id):""))+
    detail("Сцена Foundry",select("sceneId","Сцена",n.sceneId,[["","Нет привязки"],...entries(game.scenes.contents)])+
      row(num("arrivalX","Прибытие X",n.arrivalX||0,0,1e6,1),num("arrivalY","Прибытие Y",n.arrivalY||0,0,1e6,1))+
      row(btn("scene","Смотреть","eye"),btn("party","Копии отряда","users"))+
      select("kind","Создать площадку","spire",[["spire","Зал архонта"],["docks","Доки"],["arena","Арена"],["empty","Пустая сцена"]],"")+
      btn("newScene","Создать и привязать","plus"))+
    detail("Состояние",num("damage","Повреждение, %",n.damage||0,0,100,1)+row(box("uprising","Пожар",n.uprising),box("siege","Осада",n.siege)))+
    (n.groupId?btn("ungroup","Разделить группу","object-ungroup"):""))+detail("Рабочая плоскость",prefs);
}
function layerPanel(w){
  const m=w.map;
  return cap("Слои · "+m.layers.length)+m.layers.map(l=>
    '<div class="wk-entry">'+btn("layer",l.name,"layer-group",l.id,w.layer===l.id?"lit":"")+
    action("show",l.visible?"eye":"eye-slash","Видимость слоя",l.id)+action("seal",l.locked?"lock":"lock-open","Блокировка слоя",l.id,l.locked)+'</div>'+
    (w.layer===l.id?field("layerName","Название слоя",l.name,"field")+select("layerPhase","Показывать",l.when||"always",[["always","Всегда"],...PHASES])+box("layerGM","Только ведущей",l.gmOnly)+btn("removeLayer","Удалить пустой слой","trash",l.id):"")
  ).join("")+btn("newLayer","Новый слой","plus")+cap("Объекты рабочего слоя")+
    m.nodes.filter(n=>n.layerId===w.layer).map(n=>'<div class="wk-entry">'+btn("select",n.name,n.gmOnly?"eye-slash":"diamond",n.id,w.selected.includes(n.id)?"lit":"")+
      action("lock",n.locked?"lock":"lock-open","Блокировка объекта",n.id,n.locked)+action("focus","crosshairs","Приблизить",n.id)+'</div>').join("");
}
function builder(w){
  const n=w.map.nodes.find(n=>n.id===w.selected.at(-1)),selected=w.selected.length;
  const list=blocks();
  const dims=n?assets.get(pieceOf(n)):null;
  return cap("Сборка · "+selected)+
    (n?row(btn("lift","Поверх объекта","arrow-up"),btn("zero","К земле","arrow-down"))+
      tip("Рабочая высота "+w.plane+". Следующая деталь встанет на эту плоскость.")+
      detail("Размножить выделение",select("layout","Расположение","ring",[["ring","Кольцо"],["tower","Этажи"],["x","Ряд по X"],["z","Ряд по Z"]],"")+
      row(num("copies","Всего",6,2,80,1,""),num("pitch","Шаг или радиус",Math.ceil(dims?.width||8),.05,500,.05,""))+
      btn("repeat","Построить","cubes","","primary")+tip("Первый объект остаётся на месте. Для кольца центр находится по оси −Z на расстоянии радиуса."),true)+
      detail("Заменить модель",select("replacement","Новая модель",pieceOf(n),entries(pieces),"")+
       btn("replace","Заменить у выделенных","arrows-rotate")+tip("Позиции, размеры, названия и переходы останутся у объектов."))+
      detail("Сохранить как чертёж",field("blockName","Название",n.name,"",'maxlength="80"')+
       btn("blueprint","Сохранить в библиотеку","floppy-disk"),true):
      tip("Выделите несколько объектов рамкой с Ctrl. Для вставки готового чертежа выберите рабочий слой."))+
    cap("Чертежи · "+list.length)+select("layer","Рабочий слой",w.layer,entries(w.map.layers),"option")+
    list.map(b=>'<div class="wk-entry">'+btn("insert",b.name+" · "+b.nodes.length,"cubes",b.id)+
      action("dropBlock","trash","Удалить чертёж",b.id)+'</div>').join("")+
    tip("Чертежи хранятся в этом браузере для текущего мира. В них входят геометрия, цвета и внутренние связи. Карта вставляет чертёж в центре текущего вида.");
}
function settings(w,view){
  const m={...w.map,...view};
  return field("mapName","Название карты",m.name,"field")+row(num("width","Ширина",m.width,12,500,1),num("depth","Длина",m.depth,12,500,1))+
    box("expansive","Продолжить город за границами",m.expansive)+
    box("districtEntry","Открывать при входе из города",m.districtEntry)+
    tip("Одну карту можно назначить входом в район. Игроки увидят её после открытия доступа.")+
    row(btn("remember","Запомнить вид","camera","","","Сохранить ракурс входа"),m.entryView?action("resetView","rotate-left","Сбросить ракурс"):"")+
    select("base","Основание",m.base,[["obsidian","Обсидиан"],["iron","Металл"],["sand","Песок"],["bone","Кость"],["void","Бездна"]])+
    select("sky","Окружение",m.sky,[["city","Ночной город"],["mist","Туман"],["blood","Багровые сумерки"],["void","Пустота"]])+
    row(num("ambient","Освещение",m.ambient,.2,2,.1),num("fog","Туман",m.fog,0,1,.05))+
    box("hasTraffic","Полёты по переходам",m.hasTraffic)+rights(m)+
    detail("Боевая карта",num("cell","Единиц на клетку",2,.25,20,.25,"")+box("walls","Стены и ограды",true,"")+
      box("singleFloor","Объединить ярусы",w.singleFloor,"option")+row(btn("download","WebP","image"),btn("bake","В сцену","map"))+
      tip("Снимок сверху без подписей и сетки. Скрытые слои и закрытые объекты исключаются. Сцена Foundry получит уровни, освещение, стены и двери по моделям. Проверьте проходы вручную.")) +
    area("description","Описание для группы",m.description)+area("notes","Заметки ведущей",m.notes)+
    tip("Изменения попадут в мир после сохранения. Для проверки включите вид игрока.")+btn("export","Экспортировать JSON","file-arrow-down",m.id);
}
export function workshopInspector(st){
  if(tacticalEnabled(st))return tacticalPanel(st);
  const w=st.city.workshop,m=st.dioramaData.workshopMap,n=st.dioramaData.nodes.find(n=>n.id===st.dioramaSelId);
  if(!w.edit)return '<div class="cc-cap cc-site-cap">'+cap("Карта района")+'<h3>'+e(m.name)+'</h3></div><div class="cc-body" data-citytab="reader">'+tip(m.description)+studio.display(w)+
    (n?cap(n.name)+tip(n.lore)+(n.targetMapId?btn("follow","Перейти","door-open",n.id):""):"")+
    st.dioramaData.nodes.filter(p=>p.showLabel||p.targetMapId).map(p=>btn("focus",p.name,p.targetMapId?"door-open":"location-dot",p.id,"list")).join("")+'</div>';
  return '<div class="cc-cap wk-cap">'+cap(m.gmOnly?"Частная карта":"Общая карта")+
    '<nav>'+[["props","Объект"],["build","Сборка"],["studio","Город"],["land","Рельеф"],["layers","Слои"],["map","Карта"]].map(([k,t])=>btn("tab",t,"",k,w.tab===k?"on":"")).join("")+'</nav></div>'+
    '<div class="cc-body wk-body" data-citytab="wk-'+w.tab+'">'+(w.tab==="studio"?studio.panel(w,parentOf(st)):w.tab==="land"?terrainPanel(w):w.tab==="map"?settings(w,m):w.tab==="build"?builder(w):w.tab==="layers"?layerPanel(w):props(st,w,n))+'</div>'+
    '<footer class="wk-foot"><span>'+m.nodes.length+' / 800　·　'+m.links.length+' связей</span>'+action("paste","paste","Вставить на рабочий слой")+'</footer>';
}
