import test from "node:test";
import assert from "node:assert/strict";
import {WorkshopInstances,detailScore,districtDetail} from "../module/apps/sector/webway/diorama/workshop-stage.mjs";

import { CATALOG } from "../module/apps/sector/webway/workshop/catalog.mjs";
import { readGraphicsChoice, setGraphicsChoice } from "../module/apps/sector/webway/workshop/district-life.mjs";
import { normalizeMap, validateMap } from "../module/apps/sector/webway/workshop/data.mjs";

const cam={vw:1280,vh:800,projectWorld(x,y,z,out){
  return Object.assign(out,{depth:2,x:640+x,y:400,scale:70});
}};

test("На людной площади декор и выбор мастера не вытесняются десятками одинаковых плит",()=>{
  const gl={bindVertexArray(){},bindBuffer(){},bufferData(){},bufferSubData(){},createBuffer(){return {};},
    enableVertexAttribArray(){},vertexAttribPointer(){},vertexAttribDivisor(){},deleteBuffer(){},deleteVertexArray(){}};
  const meshes=new Map(),entries=[];
  function add(kitId,x=0){
    if(!meshes.has(kitId))meshes.set(kitId,{vao:{}});
    const node={id:"object-"+entries.length,kitId,x,y:0,z:0};
    entries.push({node,staticGpu:meshes.get(kitId),modelMat:new Float32Array(16)});
    return entries.at(-1);
  }
  for(let i=0;i<38;i++)add("plaza",i*4);
  const items=["growth-3","tank-4","cage-3","barrel-2","lamp","banner-3","brazier-2"].map((id,i)=>add(id,i*45));
  const selected=add("road",420);
  let uploads=0;
  const batch=new WorkshopInstances(gl,entries,mesh=>{uploads++;return {vao:{},count:mesh.indices.length};});
  const focus=new Set([selected.node.id]);
  batch.update(focus,null,cam,true);
  assert.equal(uploads,0);
  batch.update(focus,null,cam,false);
  assert.ok(selected.detail);
  for(const entry of items)assert.ok(entry.detail,entry.node.kitId);
  const levels=[...batch.detailGroups.values()];
  assert.ok(levels.reduce((sum,g)=>sum+g.count*g.gpu.count/3,0)<=260000);
  assert.ok(batch.detailBytes<=24*1024**2);
  assert.ok(levels.length<=14);
  const before=uploads;
  batch.update(focus,null,{...cam,yaw:.03},false);
  assert.equal(uploads,before);
  batch.dispose();
  assert.equal(batch.detailBytes,0);
});

test("Мелкие предметы остаются подробными в переходной области масштаба",()=>{
  const item={kitId:"brazier",x:0,y:0,z:0};
  const camera={...cam,projectWorld(){return {x:480,y:240,depth:3,scale:60};}};
  assert.equal(detailScore(camera,item,false),0);
  assert.ok(detailScore(camera,item,true)>0);
  assert.ok(detailScore(cam,item,false)>0);
});

test("Дальность меняет порог видимости и не зависит от наведения на соседний объект",()=>{
  const gl={bindVertexArray(){},bindBuffer(){},bufferData(){},bufferSubData(){},createBuffer(){return {};},
    enableVertexAttribArray(){},vertexAttribPointer(){},vertexAttribDivisor(){},deleteBuffer(){},deleteVertexArray(){}};
  const gpu={vao:{}};
  const entries=Array.from({length:10},(_,i)=>({staticGpu:gpu,modelMat:new Float32Array(16),
    node:{id:"palace-"+i,kitId:"archon-palace",x:0,y:0,z:0}}));
  const batch=new WorkshopInstances(gl,entries,mesh=>({vao:{},count:mesh.indices.length}));
  const camera={...cam,projectWorld(){return {x:640,y:400,depth:160,scale:6};}};
  const update=(range,hovered=null,quality=2)=>{
    batch.update(new Set(),hovered,camera,false,quality,range);
    const limits=districtDetail(quality,range);
    const triangles=[...batch.detailGroups.values()].reduce((s,g)=>s+g.gpu.count/3*g.count,0);
    assert.ok(triangles<=limits.triangles && batch.detailBytes<=limits.bytes);
    assert.ok(batch.detailGroups.size<=limits.types);
    return entries.filter(e=>e.detail).map(e=>e.node.id);
  };
  assert.deepEqual(update("near"),[]);
  const far=update("far");
  assert.ok(far.length>0 && far.length<entries.length);
  assert.deepEqual(update("far","palace-9"),far);
  assert.ok(update("max").length>far.length);
  assert.deepEqual(update("near"),[]);
  assert.ok(update("far",null,0).length>0);
  assert.deepEqual(update("auto",null,0),[]);
  assert.equal(batch.detailBytes,0);
  batch.dispose();
});

test("Настройки разделены по игрокам и мирам, старое качество сохраняется, карта не изменяется",()=>{
  const storage=new Map([["dbc-district-budget","medium"]]);
  const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const saved=Object.getOwnPropertyDescriptor(globalThis,"game");
  const w={map:normalizeMap({id:"keep"})}, before=JSON.stringify(w.map);
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
      getItem:key=>storage.get(key)??null,setItem:(key,v)=>storage.set(key,v)
    }});
    Object.defineProperty(globalThis,"game",{configurable:true,value:{user:{id:"one"},world:{id:"w1"}}});
    assert.equal(readGraphicsChoice("budget"),"medium");
    setGraphicsChoice(w,"detailRange","far");
    setGraphicsChoice(w,"budget","high");
    assert.equal(readGraphicsChoice("detailRange"),"far");
    globalThis.game.user.id="two";
    assert.equal(readGraphicsChoice("detailRange"),"auto");
    assert.equal(readGraphicsChoice("budget"),"medium");
    globalThis.game.user.id="one";
    globalThis.game.world.id="w2";
    assert.equal(readGraphicsChoice("detailRange"),"auto");
    globalThis.game.world.id="w1";
    assert.equal(readGraphicsChoice("budget"),"high");
    assert.equal(readGraphicsChoice("detailRange"),"far");
    assert.equal(JSON.stringify(w.map),before);
  }finally{
    if(original)Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
    if(saved)Object.defineProperty(globalThis,"game",saved);
    else delete globalThis.game;
  }
});

test("Только стандартная подпись штандарта обновляется в сохранённых и импортированных районах",()=>{
  const name="Штандарт кабалы";
  const old={id:"test",name:"Коршпур",layers:[{id:"base"}],links:[],nodes:[
    {id:"flag",kitId:"banner",name},{id:"custom",kitId:"banner",name:"Штандарт V"},
    {id:"other",kitId:"banner-2",name}
  ]};
  assert.equal(CATALOG.find(i=>i.id==="banner").name,"Штандарт кабала");
  for(const read of [validateMap,normalizeMap]){
    assert.deepEqual(read(old).nodes.map(n=>n.name),["Штандарт кабала","Штандарт V",name]);
    assert.equal(old.nodes[0].name,name);
  }
});
