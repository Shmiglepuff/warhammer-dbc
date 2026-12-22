import test from "node:test";
import assert from "node:assert/strict";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import { kitInFrame } from "../module/apps/sector/webway/diorama/workshop-stage.mjs";
import { ground } from "../module/apps/sector/webway/workshop/terrain.mjs";
import { cityEntrance, edgeGesture, flyEntrance, travel, zoomPoint } from "../module/apps/sector/webway/workshop/navigation.mjs";
import { makeMap, piece } from "../module/apps/sector/webway/workshop/model.mjs";
import { normalizeMap, validateMap, projectMaps } from "../module/apps/sector/webway/workshop/data.mjs";

test("A deliberate wheel gesture is scoped to the current destination",()=>{
  const u={};
  assert.equal(edgeGesture(u,"tower",500,0),false);
  assert.equal(edgeGesture(u,"tower",120,110),false);
  assert.equal(edgeGesture(u,"door",100,170),false);
  assert.equal(edgeGesture(u,"door",100,230),false);
  assert.equal(edgeGesture(u,"door",120,1500),false);
  assert.equal(edgeGesture(u,"door",120,1700),false);
  assert.equal(edgeGesture(u,"door",120,1770),true);
  assert.equal(edgeGesture(u,"door",120,1850),false);
});

test("The public landing map only exists for its intended readers. Poses are validated and sanitized.",()=>{
  const m=makeMap({archetype:"obsidian_starport",name:"Порт"},"","metropolis",320);
  assert.ok(m.nodes.find(n=>n.name==="Верхняя пристань"));
  m.knownTo=["crew"];m.entryView.memo="private";
  assert.equal(cityEntrance({districtMaps:projectMaps([m])}),undefined);
  const districtMaps=projectMaps([m],{userId:"crew"});
  assert.equal(cityEntrance({districtMaps}).expansive,true);
  assert.equal(districtMaps[0].entryView.memo,undefined);
  assert.equal(districtMaps[0].entryView.dist,88);
  assert.throws(()=>validateMap({...m,entryView:{...m.entryView,dist:Number.NaN}}));
  assert.deepEqual(normalizeMap(m),validateMap(JSON.parse(JSON.stringify(m))));
});

test("A zoom follows the target along the ray. Reversing the wheel releases the anchor.",()=>{
  const cam=new DioramaCamera();
  cam.jumpTo({tx:0,ty:0,tz:0,yaw:0,pitch:0,dist:60});
  const p={x:7,y:3,z:0},initial=cam.projectWorld(7,3,0);
  cam.impulseZoom(-120,0,p);
  for(let i=0;i<30;i++)cam.step(.025);
  const after=cam.projectWorld(7,3,0);
  assert.ok(Math.hypot(initial.x-after.x,initial.y-after.y)<.01);
  const x=cam.tx;
  cam.impulseZoom(100);
  cam.step(.05);assert.equal(x,cam.tx);
  cam.setWorkshop(true);cam.jumpTo({tx:0,ty:3,tz:0,yaw:0,pitch:.1,dist:5});
  const arch=piece("gate","layer1");
  const hit=zoomPoint(cam,{nodes:[arch],workshopMap:{width:80,depth:80}},cam.vw/2,cam.vh/2);
  assert.equal(hit.object,arch);
});

test("Street view follows changes of elevation while the editor keeps underground access",()=>{
  const cam=new DioramaCamera();cam.setWorkshop(true);
  const m=makeMap({},"","metropolis",320);
  const w={held:new Set(["KeyW"])},st={city:{workshop:w},dioramaCam:cam,dioramaData:{workshopMap:m}};
  flyEntrance(st,{street:true,immediate:true});
  assert.ok(Math.abs(cam.eye[2]-47)<.01);
  for(let i=0;i<135;i++)travel(st,.05);
  assert.ok(cam.tz<0);
  assert.ok(cam.eye[1]>8);
  assert.ok(cam.eye[1]>ground(m,cam.eye[0],cam.eye[2])+1.5);
  w.edit=true;cam.jumpTo({tx:0,ty:-4,tz:0,yaw:0,pitch:0,dist:3});
  travel(st,.05);assert.equal(cam.ty,-4);
});

test("Visibility covers scaled bridges at the edge of both 3D and plan views",()=>{
  const cam=new DioramaCamera();cam.setWorkshop(true);
  cam.jumpTo({tx:0,ty:1,tz:0,yaw:0,pitch:.22,dist:20});
  const lamp=piece("lamp","layer1",0,0,0),bridge=piece("bridge","layer1",24,0,0);
  bridge.scaleX=8;
  for(const plan of [true,false]){
    cam.setPlan(plan);
    assert.ok(kitInFrame(cam,lamp));assert.ok(kitInFrame(cam,bridge));
    assert.equal(kitInFrame(cam,{...lamp,x:75}),false);
  }
  assert.equal(kitInFrame(cam,{...lamp,z:40}),false);
});
