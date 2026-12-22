import test from "node:test";
import assert from "node:assert/strict";
import { districtView, districtType, hasDistrict, linkInterior } from "../module/apps/sector/webway/commorragh/district.mjs";
import { audioSignature } from "../module/apps/sector/webway/commorragh/soundscape.mjs";
import { COMMORRAGH_ASSETS } from "../module/apps/sector/webway/diorama/commorragh-assets.mjs";
import { eventShape, leanRuin, loadCityEffects } from "../module/apps/sector/webway/diorama/commorragh-conflict.mjs";
import { territoryCell } from "../module/apps/sector/webway/diorama/commorragh-plan.mjs";
import { DIORAMA_VERT_STRIDE } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

const parent={id:"tower",name:"Высокий шпиль",stratum:"high",archetype:"kabal_spire",origin:-1};
test("Each district has connected streets, valid models and a distinct sound",()=>{
  const keys=new Set();
  for(const archetype of ["kabal_spire","obsidian_starport","grand_crucibael","flesh_tower","slave_promenade","khaines_gate"]){
    const place={...parent,archetype};
    keys.add(districtType(place));
    assert.equal(audioSignature(place),districtType(place));
    const d=districtView(place,true);
    assert.equal(d.nodes.length,7);
    assert.equal(d.links.length,9);
    const ids=new Set(d.nodes.map(p=>p.id));
    const seen=new Set(["site-0"]);
    for(const n of d.nodes)assert.ok(COMMORRAGH_ASSETS[n.archetype],n.archetype);
    for(let i=0;i<7;i++)for(const l of d.links){
      if(seen.has(l.fromId))seen.add(l.toId);
      if(seen.has(l.toId))seen.add(l.fromId);
    }
    assert.deepEqual(ids,seen);
  }
  assert.equal(keys.size,6);
  assert.equal(hasDistrict({archetype:"ilmaea_sun"}),false);
  assert.equal(audioSignature({...parent,uprising:true}),"arena");
  assert.equal(audioSignature({...parent,rift:true}),"scar");
});

test("Sites retain independent arrival points, labels and hidden scene references",()=>{
  const place={...parent,sceneId:"parentGM",arrivalX:62,arrivalY:201,damage:55,rift:true};
  const d=districtView(place,true);
  assert.equal(d.nodes[0].sceneId,place.sceneId);
  for(const i of [1,2,1])linkInterior(place,d.nodes[i],{name:"Private"+i,sceneId:"Secret"+i,arrivalX:85*i,arrivalY:87});
  assert.equal(place.interiors.length,2);
  assert.equal(districtView(place,true).nodes[2].arrivalX,170);
  assert.throws(()=>linkInterior(place,{id:"site-7"},{}));
  const view=districtView(place,false);
  assert.ok(!/parentGM|Private|Secret|sceneId|arrivalX|arrivalY/.test(JSON.stringify(view)));
  assert.equal(view.nodes.filter(n=>n.rift).length,1);
});

test("Physical damage preserves bridge anchor and event geometry is index safe",()=>{
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,7,10,9,1];
  assert.deepEqual(leanRuin(identity.slice(),{id:"A",damage:0}),identity);
  const ruined=leanRuin(identity.slice(),{id:"A",damage:75});
  assert.ok(ruined[5]<1&&ruined[4]!==0);
  assert.deepEqual(ruined.slice(12),identity.slice(12));
  for(const kind of ["fire","flag","rift","debris","siege","uprising"]){
    const mesh=eventShape(kind,"iron_thorn");
    assert.ok(mesh.indices.length>0&&mesh.vertices.every(Number.isFinite),kind);
    assert.ok(mesh.indices.every(i=>i>=0&&i<mesh.vertices.length/DIORAMA_VERT_STRIDE));
  }
});

test("Plan cells split at borders and retain a finite domain for isolated places",()=>{
  const a={x:100,y:200},b={x:128,y:200},c={x:100,y:220};
  const points=[a,b,c];
  const cell=territoryCell(a,points,55);
  assert.equal(Math.max(...cell.map(([x])=>x)),14);
  assert.equal(Math.max(...cell.map(([,y])=>y)),10);
  assert.deepEqual(territoryCell(a,[a,a],15),[[-15,-15],[15,-15],[15,15],[-15,15]]);
});
test("Opening an empty atlas requires no effect meshes",()=>{
  const r={_city:true,_nodeEntries:[],_linkEntries:[]};
  loadCityEffects(r);loadCityEffects(r);
});
