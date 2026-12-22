import test from "node:test";
import assert from "node:assert/strict";
import { generateLandscape } from "../module/apps/sector/webway/workshop/landscape.mjs";
import { ground, onLand, readTerrain } from "../module/apps/sector/webway/workshop/terrain.mjs";

const map = {width:80, depth:80, base:"obsidian", nodes:[]};
const kinds = ["acropolis","canyon","terraces","islands","crater","ruins"];

test("Relief presets are deterministic, serialisable and scaled within the editing range",()=>{
  const results=new Set();
  for(const name of kinds){
    const t=generateLandscape(map,name,"Сумерки");
    assert.deepEqual(t,generateLandscape(map,name,t.seed));
    assert.deepEqual(readTerrain(JSON.parse(JSON.stringify(t)),true),t);
    assert.ok(Math.max(...t.heights)-Math.min(...t.heights)>6);
    assert.ok(t.paint.some(c=>c===5));
    assert.ok(t.paint.filter(c=>c!==5).length>600);
    const tall=generateLandscape({...map,width:500,depth:452},name,17,2.5);
    assert.deepEqual(readTerrain(tall,true),tall);
    results.add(JSON.stringify(t.heights));
  }
  assert.equal(results.size,6);
  assert.notDeepEqual(generateLandscape(map,"islands",1),generateLandscape(map,"islands",2));
});

test("Relief cannot disclose private positions or the presence of a hidden arena",()=>{
  const secret={kitId:"arena",x:6,z:-29,scale:1.75};
  const source={...map,layers:[{id:"street"},{id:"gm",gmOnly:true},{id:"roof",visible:false}],
    nodes:[{...secret,layerId:"street",gmOnly:true},{...secret,x:-5,layerId:"gm"},{...secret,x:-16,layerId:"roof"}]};
  const snapshot=structuredClone(source);
  for(const name of ["crater","acropolis","islands"]){
    assert.deepEqual(generateLandscape(source,name,1), generateLandscape(map,name,1));
  }
  assert.deepEqual(source,snapshot);
});

test("A rotated palace gets a level foundation even above an opening",()=>{
  const raw={...map,width:120,depth:60};
  const palace={kitId:"archon-palace",x:25,z:4,rotationY:Math.PI/2,scaleX:1.3,scaleZ:.9};
  const layer=generateLandscape({...raw,nodes:[palace]},"islands",11);
  const scene={...raw,terrain:layer};
  const center=ground(scene,palace.x,palace.z);
  for(const x of [21,25,29])for(const z of [-3,4,11]){
    assert.ok(onLand(scene,x,z));
    assert.ok(Math.abs(ground(scene,x,z)-center)<.01);
  }
});

test("Processional staircases rise across three separate landings",()=>{
  const nodes=[
    {kitId:"archon-palace",x:0,z:-18,scale:1.43},
    {kitId:"plaza",x:0,z:-11.5,scaleZ:.375},
    {kitId:"stairs",x:0,z:-6,scaleX:1.98,scaleZ:1.333},
    {kitId:"road",x:0,z:0},
    {kitId:"stairs",x:0,z:5,scaleX:1.98},
    {kitId:"plaza",x:0,z:10.5,scaleZ:.625}
  ];
  const scene={...map,terrain:generateLandscape({...map,nodes},"acropolis",731)};
  assert.ok(ground(scene,0,-12)>ground(scene,0,0)+3);
  assert.ok(ground(scene,0,0)>ground(scene,0,12)+2);
  for(let z=-12;z<12;z++){
    assert.ok(ground(scene,0,z)>=ground(scene,0,z+1)-1e-5);
    assert.ok(onLand(scene,0,z));
  }
});
