import test from "node:test";
import assert from "node:assert/strict";
import { COUNT,plainTerrain,ground,hitLand,onLand,stroke,startStroke,readTerrain } from "../module/apps/sector/webway/workshop/terrain.mjs";
import { normalizeMap,validateMap,projectMaps } from "../module/apps/sector/webway/workshop/data.mjs";
import { makeMap,createWorkspace,rewind,localView } from "../module/apps/sector/webway/workshop/model.mjs";
import { down,move,up,cancelWorkshopDrag,stamp } from "../module/apps/sector/webway/workshop/session.mjs";
import { battlePlan } from "../module/apps/sector/webway/workshop/battlemap.mjs";
import { footings } from "../module/apps/sector/webway/diorama/workshop-foundations.mjs";

const center=32*65+32;
const empty=()=>normalizeMap({id:"land",name:"Террасы",width:64,depth:64,gmOnly:false});
const flat=()=>({...empty(),terrain:plainTerrain()});
function dab(w,tool,x=0,z=0){
  const pt={x,z};w.brush=tool;
  return stroke(w,startStroke(w,pt),pt);
}
test("Рельеф проверяется до импорта. Скрытые карты и посторонние поля не публикуются",()=>{
  const m=flat();
  m.terrain.heights[center]=2.4;m.terrain.paint[center]=5;
  assert.deepEqual(validateMap(m).terrain,m.terrain);
  assert.deepEqual(battlePlan(m).map.terrain,m.terrain);
  const old=normalizeMap({id:"old"});
  assert.ok(!("terrain" in old));validateMap(old);
  const x={...m,terrain:{...m.terrain,notes:"личное"}};
  assert.throws(()=>validateMap(x));
  assert.deepEqual(projectMaps([x])[0].terrain,m.terrain);
  assert.deepEqual(projectMaps([{...m,gmOnly:true}]),[]);
  const p=projectMaps([m])[0];p.terrain.heights[center]=-1;
  assert.equal(m.terrain.heights[center],2.4);
  for(const field of [{paint:[]},{heights:Array(COUNT+2).fill(0)},{seed:1.5},{paint:Array(COUNT).fill(6)},{heights:Array(COUNT).fill(-81)},{heights:Array(COUNT).fill(NaN)}]){
    const terrain={...m.terrain,...field};
    assert.throws(()=>validateMap({...m,terrain}));
    assert.equal(readTerrain(terrain),null);
  }
});
test("Разбиение высот повторяет диагональ каждого треугольника, учитывает верхний склон при пересечении луча",()=>{
  const m=flat(), h=m.terrain.heights;
  h[center+1]=8;h[center+65]=4;
  assert.equal(ground(m,.25,.25),3);assert.equal(ground(m,.75,.75),3);
  assert.equal(ground(m,.5,.5),6);
  assert.equal(ground(m,32,32),0);assert.equal(ground(m,60,1),0);
  const camera={eye:[-2,6,0],rayDir:()=>[1,-1,0]};
  const p=hitLand(camera,m,0,0);
  assert.ok(Math.abs(p.x-4/9)<1e-6);
  assert.equal(p.z,0);
  assert.equal(hitLand({...camera,rayDir:()=>[0,1,0]},m,0,0),null);
});
test("Шаг, сглаживание, установка отметки, ограничения, материал и разрыв работают независимо",()=>{
  const w=createWorkspace(flat(),true);
  Object.assign(w,{radius:4,power:4,feather:.5});
  const p={x:0,z:0},d=startStroke(w,p);
  stroke(w,d,p);stroke(w,d,p);
  assert.equal(ground(w.map,0,0),4);
  assert.equal(ground(w.map,3,0),2);
  assert.equal(ground(w.map,4,0),0);
  stroke(w,d,{x:20,z:0});assert.equal(ground(w.map,9,0),4);
  dab(w,"lower");assert.equal(ground(w.map,0,0),0);
  w.level=-80;dab(w,"flatten");dab(w,"lower");
  assert.equal(ground(w.map,0,0),-80);
  w.brushShape="square";w.feather=0;w.level=12;dab(w,"flatten");
  assert.equal(ground(w.map,4,4),12);
  dab(w,"smooth");assert.ok(ground(w.map,4,4)<12);
  w.coating=4;dab(w,"paint");assert.equal(w.map.terrain.paint[center],4);
  dab(w,"cut");assert.equal(onLand(w.map,0,0),false);
  dab(w,"restore");assert.equal(onLand(w.map,0,0),true);
  assert.equal(ground(w.map,0,0),12);
  validateMap(w.map);
});
test("Проведение кистью меняет высоту объектов с сохранением смещения и одной записью истории. Esc возвращает снимок",()=>{
  const map=empty(),w=createWorkspace(map,true);
  Object.assign(w,{tool:"terrain",tab:"land",asset:"lamp",plane:1,power:5,warned:true});
  stamp(w,{x:0,z:0});stamp(w,{x:1,z:0});map.nodes[1].locked=true;
  const st={city:{workshop:w},host:{querySelector:()=>null},dioramaCam:{plan:true,intersectCameraPlane:(x,z)=>[x,0,z]}};
  const redraw=()=>st.dioramaData=localView({},w,w.map);redraw();
  const ev={button:0,clientX:0,clientY:0};
  const original=JSON.stringify(map);
  down(st,ev,{},0,0);move(st,ev,{style:{}},1,0);cancelWorkshopDrag(st);redraw();
  assert.equal(JSON.stringify(w.map),original);assert.equal(w.undo.length,0);
  down(st,ev,{},0,0);move(st,ev,{style:{}},1,0);
  const d=st.drag;st.drag=null;
  up(st,ev,d,{left:0,top:0},redraw);
  assert.equal(w.map.nodes[0].y,6);assert.equal(w.map.nodes[1].y,1);
  assert.equal(w.undo.length,1);rewind(w);assert.equal(JSON.stringify(w.map),original);
  rewind(w,true);assert.equal(w.map.nodes[0].y,6);
  w.selected=[];stamp(w,{x:0,z:0});assert.equal(w.map.nodes.at(-1).y,6);
  w.grounded=false;stamp(w,{x:0,z:0});assert.equal(w.map.nodes.at(-1).y,1);
});
test("Лестницы акрополя соединяют оба яруса. Фундаменты создаются только над склоном",()=>{
  const m=makeMap({},"Крепость","fortress",80);
  const stairs=m.nodes.filter(n=>n.kitId==="stairs").sort((a,b)=>a.z-b.z);
  assert.equal(stairs.length,2);
  for(const n of stairs){
    const high=ground(m,0,n.z<0?-12:0),low=ground(m,0,n.z<0?0:12);
    assert.ok(high>low);
    assert.ok(Math.abs(n.y-low)<.1);
    assert.ok(Math.abs(n.y+3*n.scaleY-high)<.1);
  }
  const geo=footings(m,m.nodes);
  assert.ok(geo.indices.length>0&&geo.vertices.every(Number.isFinite));
  assert.equal(footings(m,[]).indices.length,0);
  const slab=makeMap({},"Крепость","fortress",80,"test","flat");
  assert.equal(slab.terrain,undefined);
  assert.equal(footings(slab,slab.nodes).indices.length,0);
});
