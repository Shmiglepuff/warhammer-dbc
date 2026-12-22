import test from "node:test";
import assert from "node:assert/strict";
import { StreetLights } from "../module/apps/sector/webway/diorama/workshop-lights.mjs";

const map={width:320,depth:160};
const frame=(a,nodes,time=0)=>{
  a.begin(map,time);
  for(const n of nodes)a.add(n);
  a.finish();
};

test("Every street has its own lights, independent of how many were placed earlier",()=>{
  const a=new StreetLights();
  const nodes=Array.from({length:15},(_,i)=>({x:i*20-140,y:2,z:5,kitId:i===14?"portal-2":"lamp"}));
  frame(a,nodes);
  assert.equal(a.sources.length,60);
  for(const n of nodes){
    const cell=(Math.floor(n.z/map.depth*64+32)*64+Math.floor(n.x/map.width*64+32))*16;
    assert.equal(a.pixels[cell],n.x);
    assert.equal(a.pixels[cell+2],n.z);
    assert.equal(a.pixels[cell+3]<0,n.kitId.startsWith("portal"));
  }
  const before=a.pixels.slice();
  frame(a,nodes.reverse(),1);
  // The fragment shader sums the slots. Opposite placement order can swap
  // two slots in an overlap, without changing either light.
  const entries=(p,i)=>[0,4,8,12].map(k=>p.subarray(i+k,i+k+4).join(",")).sort();
  for(let i=0;i<before.length;i+=16)assert.deepEqual(entries(a.pixels,i),entries(before,i));
});

test("Light atlas uses the strongest four nearby sources, updates on movement, deletion and resize, and avoids redundant uploads",()=>{
  const a=new StreetLights();
  const list=[9,8,7,6,5,4,3].map(x=>({x,y:5,z:1,kitId:"brazier",scale:1,scaleY:2}));
  const index=(32*64+32)*16;
  frame(a,list);
  const group=[0,4,8,12].map(i=>a.pixels[index+i]).sort();
  assert.deepEqual(group,[3,4,5,6]);
  assert.ok(Math.abs(a.pixels[index+1]-7.64)<1e-5);
  let allocations=0,uploads=0,deletes=0;
  const gl={createTexture(){allocations++;return {};},texSubImage2D(){uploads++;},deleteTexture(){deletes++;},
    activeTexture(){},bindTexture(){},texStorage2D(){},texParameteri(){},uniform1i(){},uniform3f(){}};
  a.bind(gl,{});
  frame(a,list,1);
  a.bind(gl,{});
  assert.deepEqual([allocations,uploads],[1,1]);
  list[0].x=0;
  frame(a,list);
  a.bind(gl,{});
  a.begin({width:200,depth:120},2);
  for(const n of list)a.add(n);
  a.finish();
  a.bind(gl,{});
  assert.deepEqual([allocations,uploads],[1,3]);
  frame(a,[{x:0,y:0,z:0,kitId:"wall"}]);
  a.bind(gl,{});
  assert.ok(a.pixels.every(v=>v===0));
  a.dispose(gl);
  assert.deepEqual([uploads,deletes],[4,1]);
});
