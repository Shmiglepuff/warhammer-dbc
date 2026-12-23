import { linked, liveView, canMove, controls, measure, controllable, tokenName } from "./tactical-live.mjs";
import { metadata, neat, altitude } from "./tactical-space.mjs";

const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const button=(id,label,style="",ref="")=>'<button type="button" class="cc-btn '+style+'" data-wwact="cc-w-tactics" data-id="'+id+'" data-ref="'+esc(ref)+'">'+esc(label)+'</button>';
const row=(...body)=>'<div class="cc-row">'+body.join("")+'</div>';
const cap=s=>'<div class="cc-kicker">'+esc(s)+'</div>';
const tip=s=>'<p class="cc-tip">'+esc(s)+'</p>';
const details=(s,html)=>'<details data-cc-section="'+esc(s)+'"><summary>'+esc(s)+'</summary>'+html+'</details>';
const list=(id,title,value,entries)=>'<label>'+esc(title)+'<select data-wwact="cc-w-tactics" data-id="'+id+'">'+entries.map(([key,s])=>
  '<option value="'+esc(key)+'" '+(key===value?'selected':'')+'>'+esc(s)+'</option>').join("")+'</select></label>';
export function weapons(doc){
  return controllable(doc)&&doc?.actor?.isOwner?doc.actor.items.filter(i=>i.type==="weapon"&&i.system?.equipped):[];
}

function devicePanel(live,all){
  const device=all.find(p=>p.doc.id===live.t.device);
  if(!device)return live.t.devices?tip("Выберите ромб на карте, чтобы управлять объектом сцены."):"";
  const {type,name,doc,armed}=device;
  if(type==="gate")return cap("Ворота · "+name)+
    row(button("door",doc.ds===1?"Закрыть":"Открыть"),button("lock",doc.ds===2?"Отпереть":"Запереть"));
  if(type==="lamp"||type==="fire")return cap("Светильник · "+name)+button("light",doc.hidden?"Зажечь":"Погасить");
  if(type==="hazard"||type==="trap")return cap(name)+button("arm",armed?"Обезвредить":"Взвести");
  return cap(name)+button("breach",metadata(doc).breached?"Восстановить":"Пробить проход");
}

function units(live){
  const {t,gm,scene,selected,target,tokens,b,space}=live;
  const name=doc=>tokenName(doc,gm);
  const items=tokens.map((doc,i)=>[doc.id,(i+1)+". "+name(doc)+(doc.hidden?" · скрыт":"")+" · "+neat(doc.elevation)+" м"]);
  const ray=measure(live),w=weapons(selected);
  let html=cap("Фигуры на ярусе · "+tokens.length);
  if(tokens.length)html+=list("token","Выбор фигуры",selected?.id||"",[["","Выберите на карте"],...items]);
  if(selected){
    html+=row(button("focus","К фигуре"),gm&&selected.actor?button("combat",selected.inCombat?"Из боя":"В бой"):"");
    if(items.length>1)html+=list("target","Цель",target?.id||"",[["","Точка на карте"],...items.filter(([id])=>id!==selected.id)]);
    if(ray)html+=cap(ray.distance+" м  ·  Δ "+(ray.delta>0?"+":"")+ray.delta+" м  ·  "+ray.cover);
    if(target){
      html+=button("mark",target.object?.isTargeted?"Снять цель":"Цель в Foundry");
      if(w.length)html+=list("weapon","Оружие",t.weapon,w.map(i=>[i.id,i.name]))+
        button("attack","Быстрая атака DBC","primary");
    }
  }
  if(b&&!target){
    const p=space.world(b);
    html+=tip("X "+neat(p.x)+"   ·   Y "+neat(p.y)+"   ·   Z "+neat(p.z));
    if(canMove(live))html+=button("move","Переместить сюда","primary");
    else if(selected)html+=tip(!gm&&game.paused?"Игра на паузе.":"Перемещение недоступно.");
  }
  if(b||selected)html+=button("clear","Сбросить выбор");
  html+=tip("Нажмите на фигуру и точку назначения. Ctrl с нажатием на вторую фигуру выбирает цель. Линия и укрытия оценочные.");
  if(gm){
    const actors=game.actors.map(actor=>[actor.id,actor.name]);
    html+=details("Поставить токен",actors.length?
      list("actor","Актёр",t.actor,[["","Выберите актёра"],...actors])+
      (b&&!target&&t.actor?button("deploy","Поставить в точке"):"")+tip("Укажите место на карте и выберите актёра мира."):
      tip("В мире пока нет актёров."));
    html+=details("Область опасности",'<label>Радиус, м<input type="number" min=".25" max="60" step=".25" data-wwact="cc-w-tactics" data-id="radius" value="'+t.radius+'"></label>'+
      (b&&!target?row(button("hazard","Угроза"),button("trap","Ловушка")):tip("Укажите центр на карте."))+
      tip("Угроза предупреждает о входе. Скрытая ловушка ставит игру на паузу при первом входе игрока. Урон определяет ведущая."));
  }
  return html;
}

function contents(w,t){
  const scenes=game.scenes.filter(s=>linked(s,t)),scene=scenes.find(s=>s.id===t.scene);
  if(!scenes.length)return game.user.isGM?
    tip("Создайте сцену в редакторе района. Раскройте раздел «Боевая карта» на вкладке «Карта» и нажмите «В сцену».")+
    (w.edit?button("settings","К экспорту","primary"):""):
    tip("Ведущая ещё не активировала боевую сцену этого района.");
  let body=scenes.length>1?list("scene","Сцена Foundry",t.scene,scenes.map(s=>[s.id,s.name+" · "+s.id.slice(-4)])):"";
  if(!scene)return body+button("refresh","Обновить список");
  const live=liveView(w);
  if(!live)return body+tip("Для доступа к токенам откройте связанную сцену. Другие игроки останутся на своей сцене.")+
    button("view","Открыть для себя","primary");
  const {level,gm}=live,all=controls(live);
  const levels=scene.levels.filter(l=>gm||scene.availableLevels.has(l)).sort((a,b)=>altitude(b)-altitude(a));
  body+=list("level","Ярус Foundry",level.id,levels.map(l=>[l.id,l.name]))+
    row(button("refresh","Обновить"),gm?button("devices","Механизмы",t.devices?"lit":""):"");
  if(gm)body+=devicePanel(live,all);
  if(t.notice)body+=tip(t.notice);
  if(t.busy)body+=tip("Выполняется действие…");
  const stamp=metadata(scene);
  if(stamp.width&&stamp.width!==w.map.width||stamp.depth&&stamp.depth!==w.map.depth)
    return body+tip("Размер карты изменился. Для совпадения координат экспортируйте новую сцену.");
  body+=units(live);
  if(gm)body+=details("Данные сцены",tip(scene.name+" · "+scene.walls.size+" стен · "+scene.lights.size+" источников света · "+scene.regions.size+" областей.")+
    tip("Стены, свет и области меняются в этой сцене. После перестройки района экспортируйте его заново."));
  return body;
}

export function tacticalPanel(st){
  const w=st.city.workshop;
  return '<div class="cc-cap cc-site-cap">'+cap("Бой на сцене")+'<h3>'+esc(w.map.name)+'</h3></div>'+
    '<div class="cc-body wk-body" data-citytab="wk-tactics">'+contents(w,w.tactics)+
    button("","Выйти из боя на карте")+'</div>';
}
