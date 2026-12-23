import test from "node:test";
import assert from "node:assert/strict";
import { makeMap, localView,createWorkspace, piece,record,rewind } from "../module/apps/sector/webway/workshop/model.mjs";
import { projectMaps, normalizeMap, validateMap } from "../module/apps/sector/webway/workshop/data.mjs";
import { scenesForDistrict } from "../module/apps/sector/webway/workshop/set-dressing.mjs";
import { PHASES,RIFTS,phaseFor } from "../module/apps/sector/webway/workshop/district-data.mjs";
import { animateDistrict,sampleFlight } from "../module/apps/sector/webway/workshop/motion.mjs";
import { followSection,floorAt,fieldAt,traverseField,changeDeck } from "../module/apps/sector/webway/workshop/walking.mjs";
import { reshape, startPlot, usePlot, addPoint, setPlot, editRow, changeSun, refreshPlot } from "../module/apps/sector/webway/workshop/studio.mjs";
import { acousticField } from "../module/apps/sector/webway/workshop/spatial-sound.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";

const parent={id:"corespur-black-heart",name:"Коршпур",archetype:"black_heart_citadel",stratum:"mid"};
const district=()=>normalizeMap({...scenesForDistrict(makeMap(parent,"Коршпур","metropolis",320)),gmOnly:false});
const blank=()=>createWorkspace(normalizeMap(makeMap(parent,"Площадь","empty",80)),true);
const pt=(x,z=0,y=0)=>({x,y,z});
test("A phase is a projection. Hidden dressing, private emitters and alternate profiles stay with the GM.",()=>{
  const map=district(),w=createWorkspace(map,true);
  for(const [id] of PHASES){
    changeSun(w,parent,"phase",id);changeSun(w,parent,"sunPower",.5+map.profiles.length*.1);
    const v=localView(parent,w,map),[shown]=projectMaps([map]);
    assert.deepEqual(v.nodes.filter(n=>!n.scenery).map(n=>n.id),shown.nodes.map(n=>n.id));
    assert.equal(shown.sunPower,v.workshopMap.sunPower);
    assert.ok(shown.profiles.every(p=>p.id===id));
    assert.deepEqual(projectMaps([shown]),[shown]);
    assert.ok(v.nodes.every(n=>!n.kitId?.startsWith("citizen")));
    assert.ok(shown.layers.filter(l=>l.id.startsWith("district-stage-")).every(l=>l.id.endsWith(id)));
  }
  assert.equal(phaseFor({...map,syncCity:true},{siege:true}),"assault");
  assert.equal(phaseFor({...map,syncCity:true},{uprising:true}),"alarm");
  assert.equal(phaseFor({...map,syncCity:true},{rift:true}),"breach");
  map.layers.at(3).gmOnly=true;
  const [clean]=projectMaps([map]);
  for(const key of ["routes","marks","zones"])assert.equal(clean[key].length,0);
  assert.deepEqual(validateMap(JSON.parse(JSON.stringify(map))),map);
});
test("Draw, preview, roll, commit and undo a multi-point street in one history slot",()=>{
  const w=blank(),old=JSON.stringify(w.map);
  startPlot(w,"build");w.points=[pt(-19),pt(4),pt(21,8)];
  refreshPlot(w);assert.ok(w.planPreview.nodes.length);
  assert.ok(localView(parent,w,w.map).nodes.some(n=>n.scenery));
  assert.equal(JSON.stringify(w.map),old);
  usePlot(w,"shuffle",parent);const count=w.planPreview.nodes.length;
  usePlot(w,"apply",parent);assert.equal(w.map.nodes.length,count);
  assert.ok(record(w,old,[]));assert.ok(rewind(w));assert.equal(JSON.stringify(w.map),old);
  assert.equal(w.planPreview,null);
  assert.ok(rewind(w,true));assert.equal(w.map.nodes.length,count);
});
test("A mark, a sound, a lift and a flight persist, respect locks and reject invalid paths",()=>{
  const w=blank();
  for(const [kind,mode] of [["marks","rune"],["sound","water"],["rift","lift"],["routes",""]]){
    startPlot(w,kind);setPlot(w,"mode",mode);addPoint(w,pt(1,2,1.3));addPoint(w,pt(1,5,20));usePlot(w,"apply",parent);
  }
  const m=validateMap(w.map),r=m.routes[0],z=m.zones.at(-1);
  assert.equal(z.target.y,20);assert.equal(m.marks.length,2);
  assert.throws(()=>validateMap({...m,routes:[{...r,points:[pt(1)]}]}));
  assert.throws(()=>validateMap({...m,zones:[{...z,notes:"private"}]}));
  assert.throws(()=>validateMap({...m,marks:Array(97).fill(m.marks[0])}));
  assert.throws(()=>validateMap({...m,routes:[{...r,points:[pt(1),pt(NaN)]}]}));
  editRow(w,"routes",r.id,false,parent);
  setPlot(w,"pos-1-y",25);usePlot(w,"apply",parent);
  assert.equal(w.map.routes[0].points[1].y,25);
  w.map.layers.find(l=>l.id===r.layerId).locked=true;
  assert.throws(()=>editRow(w,"routes",r.id,true,parent));assert.equal(w.map.routes.length,1);
});
test("Local flight and wind movement leave stored poses, layers and identifiers untouched",()=>{
  const map=district(),w=createWorkspace(map,false),source=JSON.stringify(map);
  const d=localView(parent,w,map);d.workshopMap.frozen=false;
  const work=[],r={_kitBatch:{},syncNodeTransform:n=>work.push(n)};
  const n=d.nodes.find(n=>n.flight===0);assert.ok(n);
  const start=n.z;assert.ok(animateDistrict(r,d,{eye:[0,1.8,30]},2));assert.notEqual(n.z,start);
  assert.ok(!animateDistrict(r,d,{eye:[0,1.8,30]},2));assert.ok(work.includes(n.id));
  assert.equal(JSON.stringify(map),source);
  const route={loop:false,points:[pt(0),pt(10)],speed:2};
  assert.equal(sampleFlight(route,0).x,0);assert.equal(sampleFlight(route,5).x,10);assert.equal(sampleFlight(route,10).x,0);
  assert.ok(!animateDistrict(r,d,{plan:true},.5));
});
test("Travel and automatic cut respect two decks at the same X and Z",()=>{
  const w=blank(),m=w.map;
  m.nodes.push(piece("road",w.layer),piece("bridge-3",w.layer,0,9,0));
  const d=localView(parent,w,m);
  assert.ok(floorAt(d,0,0,.2)<1);assert.ok(floorAt(d,0,0,10)>9);
  const c=new DioramaCamera();c.setWorkshop(true);c.jumpTo({tx:0,ty:0,tz:0,dist:19,pitch:1});
  const st={dioramaCam:c,dioramaData:d,city:{workshop:w}};
  w.reveal=true;followSection(st);assert.equal(d.workshopMap.cut?.axis,"y");
  c.jumpTo({tx:0,ty:1.9,tz:0,dist:2,pitch:0,yaw:0});
  followSection(st);assert.equal(d.workshopMap.cut,null);
  changeDeck(st,1,true);assert.ok(c.ty>10);changeDeck(st,-1,true);assert.ok(c.ty<3);
  assert.equal(m.cut,undefined);
});
test("Eight anomalies are bounded. Gates and lifts exit once per crossing.",()=>{
  for(const [kind] of RIFTS){
    const c=new DioramaCamera();c.setWorkshop(true);
    c.jumpTo({tx:0,ty:1.7,tz:-2,dist:2,pitch:0,yaw:0});
    const zone={id:"a",kind,...pt(0,0),radius:5,strength:1,target:pt(5,-3,12),heading:90};
    const field=fieldAt({zones:[zone]},c.eye),w={};
    assert.equal(field.active,zone);assert.ok(field.power>0);
    const to=["lift","gate","maze","mirror"].includes(kind);
    assert.equal(traverseField(w,c,zone,true),to);
    if(to){assert.ok(Math.abs(c.eye[1]-13.72)<.01);assert.ok(!traverseField(w,c,zone,true));}
    assert.equal(fieldAt({zones:[zone]},[6,0,8]).active,null);
  }
});
test("Sound is panned, attenuated by real walls and silent outside the radius",()=>{
  const zone={id:"a",kind:"water",...pt(3,3,1),radius:24,strength:1};
  const d={nodes:[],workshopMap:{zones:[zone]}},cam={eye:[0,1,-3],right:[1,0,0]};
  const [near]=acousticField(d,cam),[behind]=acousticField({...d,nodes:[piece("wall","a")]},cam);
  assert.ok(near.pan>0);assert.ok(behind.occluded&&behind.level<near.level*.3);
  assert.equal(acousticField(d,{...cam,eye:[0,80,0]}).length,0);
});

test("Reopen a saved street by group, preserve locked objects and links, replace the editable section",()=>{
  const w=blank();startPlot(w,"build");
  w.points=[pt(-19),pt(4),pt(21,8)];usePlot(w,"apply",parent);
  const loaded=validateMap(w.map),group=loaded.nodes[0].groupId;
  assert.equal(loaded.plans[0].id,group);
  assert.equal(projectMaps([{...loaded,gmOnly:false}])[0].plans,undefined);
  const [a,b,c]=loaded.nodes;a.locked=true;
  loaded.links=[{id:"edge",fromId:b.id,toId:c.id,type:"skybridge"}];
  const next=createWorkspace(loaded,true);reshape(next,group,parent);
  setPlot(next,"pos-1-z",14);
  assert.ok(next.planPreview.removed.size>0);
  assert.equal(localView(parent,next,next.map).nodes.filter(n=>!n.scenery).length,3);
  usePlot(next,"apply",parent);
  for(const node of [a,b,c])assert.ok(next.map.nodes.includes(node));
  assert.equal(next.map.plans[0].points[1].z,14);
  assert.doesNotThrow(()=>validateMap(next.map));
});
