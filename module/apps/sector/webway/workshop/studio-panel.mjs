import { ARCH_MODES,ARCH_STYLES } from "./architect.mjs";
import { PLOTS, exits, groupFor, missingPoints,plotDefaults } from "./studio.mjs";
import { PHASES,SURFACES,SOUNDS,RIFTS,phaseFor,skyFor } from "./district-data.mjs";
import { localBudget } from "./district-life.mjs";

const quality=[["auto","Автоматически"],["low","Лёгкая"],["medium","Сбалансированная"],["high","Полная"]];
const ranges=[["auto","Автоматически"],["near","Ближняя"],["far","Дальняя"],["max","Максимальная"]];
const label=(options,id)=>options.find(a=>a[0]===id)?.[1]||id;
export function studioControls({row,action,btn,select,field,num,box,cap,tip,detail,entries}){
  function display(w){
    const c=w.cut;
    return cap("Вид и производительность")+
      select("budget","Детализация на этом устройстве",w.budget,quality,"local")+
      (w.budget==="auto"?tip("По ресурсам устройства выбрана «"+label(quality,localBudget(w.budget,w.software))+"»."):"")+
      select("detailRange","Дальность детализации",w.detailRange||"auto",ranges,"local")+
      tip("На большой дальности мелкие детали видны раньше, но нагрузка выше. Выбор сохраняется для вас на этом устройстве.")+
      box("still","Остановить анимацию",w.still,"local")+
      box("reveal","Скрывать перекрытия над целью",w.reveal,"local")+
      row(select("axis","Разрез",c?.axis||"",[["","Целиком"],["y","По высоте"],["x","Вдоль Z"],["z","Вдоль X"]],"local"),
        c?num("level","Сечение, м",c.level,-1000,1000,.25,"local"):"")+
      (c?row(btn("slice","− 3 м","","-3"),btn("slice","Обратить","repeat","flip"),btn("slice","+ 3 м","","3")):"")+
      box("stats","Показывать нагрузку",w.stats,"local")+
      (!w.edit?row(btn("deck","Ярус ниже","down-long","-1"),btn("deck","Ярус выше","up-long","1"))+tip("Q и E переключают ярусы под камерой. WASD — полёт, Shift — ускорение, PgUp и PgDn — высота."):"");
  }
  function mood(w,parent) {
    const m=w.map,phase=phaseFor(m,parent),v={...m,...skyFor(m,phase)};
    return cap("Состояние района")+
      '<div class="wk-phases">'+PHASES.map(([id,text])=>btn("phase",text,"",id,id===phase?"lit":"")).join("")+'</div>'+
      (!m.layers.some(l=>l.id==="district-stage-alarm")?btn("stages","Добавить пять слоёв событий","layer-group"):"")+
      box("syncCity","Следовать событиям Комморрага",m.syncCity,"sky")+
      tip("Настройте свет. Во вкладке «Слои» укажите, в какие моменты показывать постройки. Ручной выбор приостанавливает синхронизацию с городом.")+
      select("style","Материалы района",m.style,ARCH_STYLES,"field")+
      cap("Свет Ильмаэа")+
      row(field("sunColor","Цвет",v.sunColor,"sky",'type="color"'),num("sunAngle","Азимут, °",v.sunAngle,-180,180,1,"sky"))+
      row(num("sunPower","Сила",v.sunPower,0,2,.05,"sky"),num("sunPulse","Пульсация",v.sunPulse,0,1,.05,"sky"))+
      row(num("ambient","Заполнение",v.ambient,.2,2,.05,"sky"),num("fog","Туман",v.fog,0,1,.05,"sky"))+
      select("sky","Небо",v.sky,[["city","Ночной город"],["mist","Туман"],["blood","Багровые сумерки"],["void","Пустота"]],"sky")+
      box("hasTraffic","Полёты",v.hasTraffic,"sky")+
      (m.profiles.some(v=>v.id===phase)?btn("resetSky","Вернуть исходный свет","rotate-left"):"")+
      tip("Затемнение солнца до нуля сохраняет свет жаровен. Пульсация от 0 до 1 управляет нестабильностью.");
  }
  function panel(w,parent){
    const page=w.page||"plot";
    const tabs=row(...[["plot","Постройка"],["mood","События"],["display","Срез"]].map(([id,t])=>btn("studio",t,"",id,page===id?"lit":"")));
    if(page==="mood")return tabs+mood(w,parent);
    if(page==="display")return tabs+display(w);
    const v=w.plot||plotDefaults(w),mode=v.mode,kind=v.kind,draw=w.tool==="draft",points=w.points||[];
    const n=(k,title,min,max,step=.05)=>num(k,title,v[k],min,max,step,"plotOpt");
    const line=mode==="street"||mode==="building"||mode==="utility",arch=kind==="build";
    const opts=({build:ARCH_MODES,marks:SURFACES,rift:RIFTS,sound:SOUNDS})[kind];
    const results=w.planPreview;
    const details=kind==="routes"?cap("Состав флотилии")+
      select("ship","Тип судна",v.ship,["Барка","Лодка охотника","Парусный скиф","Грузовой челнок","Гоночный катер","Ялик приставов","Перевозчик"].map((x,i)=>[i+1,x]),"plotOpt")+
      row(n("count","Судов",1,8,1),n("size","Масштаб",.25,5))+
      row(n("speed","Скорость, м/с",.5,75,.5),n("height","Подъём, м",-500,500,.5))+
      box("loop","Замкнуть маршрут",v.loop,"plotOpt")+
      tip("Укажите несколько точек над улицами. Подъём задаётся для следующей точки. Незамкнутый маршрут проходит в обе стороны. Полёт виден в режиме игрока."):
      arch?select("style","Архитектура",v.style,ARCH_STYLES,"plotOpt")+
        row(n("width",line?"Ширина, м":"Диаметр, м",3,24,.5),n("density","Плотность",0,1))+
        row(n("floors","Этажи",1,6,1),n("seed","Зерно",0,2147483647,1),action("plot","dice","Другой вариант","shuffle"))+
        tip(mode==="building"?"Поставьте не менее трёх вершин. Последняя соединится с первой.":line?"Щёлкайте вдоль пути, чтобы задать повороты.":"Поставьте точки или проведите кистью по карте."):
      row(n("radius","Радиус, м",.5,96,.5),n("strength","Сила",0,1))+
        (exits.includes(mode)?n("heading","Разворот, °",-180,180,1)+tip("Первая точка задаёт вход, вторая — выход. Задайте их высоту ниже. Действует на уличную камеру."):
        kind==="marks"?tip("Проведите кистью по поверхности. Для настила отключите привязку к рельефу и укажите высоту настила."):
        kind==="sound"?tip("Источник слышен при включённом звуке. Преграды и расстояние ослабляют сигнал."):tip("Действует на камеру на расстоянии до 4,2 м от цели."));
    const key=kind==="marks"||kind==="routes"?kind:"zones";
    const rows=arch?[]:w.map[key].filter(r=>key!=="zones"||groupFor(r)===kind);
    const summary=w.plotError||(!draw?"":missingPoints(w)?"Осталось точек · "+missingPoints(w):
      results?"Новых объектов · "+results.nodes.length+"   Изменений · "+results.changes.length:"Точек · "+points.length);
    return tabs+(w.replot&&draw?tip("Новый контур заменит группу. Закрепите вручную изменённые детали, чтобы сохранить их. Переходы и досье сохранятся."):"")+select("kind","Инструмент",kind,PLOTS,"plotOpt")+
      (opts?select("mode",arch?"Способ":kind==="marks"?"Покрытие":"Эффект",mode,opts,"plotOpt"):"")+
      (!arch&&kind!=="marks"?field("name","Название",v.name,"plotOpt",'maxlength="96"'):"")+
      details+select("layer","Рабочий слой",w.layer,entries(w.map.layers),"option")+
      row(box("grounded","Рельеф",w.grounded,"option"),num("plane",w.grounded?"Смещение Y":"Высота Y",w.plane,-500,500,.25,"option"))+
      (draw?'<div class="wk-draft">'+tip(summary)+row(btn("plot",w.replacing?"Заменить":"Применить","check","apply","primary","Применить • Enter",!!w.plotError||!!missingPoints(w)||!!(results&&!results.changes.length&&!results.nodes.length)),
        action("plot","rotate-left","Убрать точку • Backspace","undo",false,!points.length),action("plot","xmark","Сбросить эскиз","clear"))+'</div>':
        btn("studio","Начать разметку","pen-nib","plot","primary"))+
      (draw&&points.length?detail("Координаты точек · "+points.length,points.map((p,i)=>row(...["x","y","z"].map(k=>num("pos-"+i+"-"+k,k.toUpperCase()+" · "+(i+1),p[k],-1000,1000,.1,"plotOpt")),action("omit","minus","Убрать точку",String(i)))).join("")):"")+
      (!arch?detail("На карте · "+rows.length,rows.map((r,i)=>'<div class="wk-entry">'+btn("revise",r.name||label(opts||[],r.kind)||"Путь "+(i+1),"pen",key+"."+r.id)+action("discard","trash","Удалить",key+"."+r.id)+'</div>').join("")||tip("Пока пусто."),true):"");
  }
  return {panel,display};
}
