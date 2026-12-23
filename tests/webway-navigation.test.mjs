import test from "node:test";
import assert from "node:assert/strict";
import { projectWebwayView, findWebwayPath } from "../module/apps/sector/webway/webway-model.mjs";
import { adjacentPlaces, groupPose, neighborhood, pickWaypoint, setMapMode } from "../module/apps/sector/webway/controller/wayfinding.mjs";
import { renderWebwayTopbar, renderRouteSteps } from "../module/apps/sector/webway/webway-inspector.mjs";
import { renderWayfinder, guideResults } from "../module/apps/sector/webway/inspector/wayfinder.mjs";

const N = (id,name,x,extra={}) => ({id,name,kind:"city",x,y:500,stability:"stable",revealed:true,...extra});
const E = (id,a,b,extra={}) => ({id,a,b,widthClass:"medium",stability:"stable",revealed:true,...extra});
const W = {
  nodes:[N("a","Ёлка <А>",200),N("b","Порт Б",600),N("c","Сад",1200),
    N("d","Закрытая башня",1400,{gmOnly:true}), N("f","Тайник",640,{deadEnd:true})],
  edges:[E("1","a","b"), E("2","a","b",{stability:"sealed"}), E("3","b","c",{stability:"breached"}),
    E("4","a","d"), E("5","b","f")],
  zones:[{id:"zone",name:"Тайная зона",gmOnly:true}]
};
const player=projectWebwayView(W,{isGM:false});

test("Обзор, маршрут и редактирование не оставляют активной кисти и не меняют карту",()=>{
  const st={tool:"erase",editMode:true,drag:{},sel:{id:"a"},pathTo:"c",pathPicking:"to",localOnly:true};
  setMapMode(st,"browse");
  assert.equal(st.tool,"select"); assert.equal(st.editMode,false); assert.equal(st.sel,null);
  assert.equal(st.pathTo,null); assert.equal(st.drag,null); assert.equal(st.localOnly,false);
  const html=renderWebwayTopbar({W,view:player,uiState:st,isGM:false});
  assert.doesNotMatch(html,/toggle-edit-mode|open-generator|export-json|toggle-as-player/);
  assert.match(html,/enter-commorragh/);
  setMapMode(st,"route","b"); assert.equal(st.pathFrom,"b");
  setMapMode(st,"edit"); assert.ok(st.editMode && !st.pathMode && !st.pathFrom);
});

test("Поиск по проекции игрока не раскрывает скрытые имена и поддерживает ё и поздние элементы",()=>{
  const page=guideResults(player,{overviewFilter:"all"});
  assert.match(page,/Ёлка &lt;А&gt;/); assert.doesNotMatch(page,/Тайник|Закрытая башня|Тайная зона/);
  assert.match(guideResults(player,{searchQuery:"елкА"}),/Ёлка/);
  const big={nodes:Array.from({length:80},(_,i)=>N(String(i),"Город "+i,i)),zones:[]};
  assert.match(guideResults(big,{}),/Город 79/);
  const info=renderWayfinder(player,{sel:{kind:"node",id:"b"}});
  assert.doesNotMatch(info,/Тайник/); assert.match(info,/Неизведанный проход/);
});

test("Прямые связи ограничивают и выбор, и подписи одним переходом, учитывают параллельные коридоры",()=>{
  const near=adjacentPlaces(player,"a"), subset=neighborhood(player,"a",near);
  assert.deepEqual([...subset._nodeMap.keys()],["a","b"]);
  assert.deepEqual(subset.edges.map(e=>e.id),["1","2"]);
  assert.equal(subset.zones.length,0);
  assert.ok(player.nodes.some(n=>n.id==="c"));
  const html=renderWayfinder(player,{sel:{kind:"node",id:"a"}});
  assert.equal(html.match(/Порт Б/g)?.length,1);assert.match(html,/Запечатано/);
  assert.equal(neighborhood(player,"d",adjacentPlaces(player,"d")),null);
});

test("Маршрут можно начать с цели, заменить точку и изменить габарит",()=>{
  const st={pathWidth:"narrow"};
  setMapMode(st,"route"); st.pathPicking="to"; pickWaypoint(st,"c");
  assert.equal(st.pathTo,"c"); assert.equal(st.pathFrom,null);
  pickWaypoint(st,"c"); assert.equal(st.pathFrom,null);
  pickWaypoint(st,"a"); assert.equal(st.frameNext,"route");
  st.pathResult=findWebwayPath(W,st.pathFrom,st.pathTo,{isGM:false});
  assert.deepEqual(st.pathResult.nodeIds,["a","b","c"]);
  const html=renderWayfinder(player,st,renderRouteSteps(player,st));
  assert.match(html,/Переходов 2 · Прорывов 1/);assert.match(html,/frame-route/);
  st.pathPicking="from"; pickWaypoint(st,"b");assert.equal(st.pathFrom,"b");assert.equal(st.pathTo,"c");
  st.pathWidth="giant";st.pathResult=findWebwayPath(W,"b","c",{minWidth:"giant",isGM:false});
  assert.match(renderWayfinder(player,st),/Путь недоступен/);
});

test("Камера вписывает группу с учётом высоты и узкого экрана",()=>{
  const points=[[-100,0,20],[300,500,-100]], cam={tanHalfY:.4,vw:1400,vh:800,minDist:140,maxDist:12000};
  const fit=groupPose(cam,points);
  assert.deepEqual([fit.tx,fit.ty,fit.tz],[100,250,-40]);
  assert.ok(groupPose({...cam,vw:480},points).dist>fit.dist);
  assert.equal(groupPose(cam,[]),null);
});
