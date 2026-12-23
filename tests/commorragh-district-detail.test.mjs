import test from "node:test";
import assert from "node:assert/strict";
import {WorkshopInstances,detailScore} from "../module/apps/sector/webway/diorama/workshop-stage.mjs";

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
