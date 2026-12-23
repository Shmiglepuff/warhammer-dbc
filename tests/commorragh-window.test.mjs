import test from "node:test";
import assert from "node:assert/strict";
import { makeMap, piece, createWorkspace } from "../module/apps/sector/webway/workshop/model.mjs";
import { portalTarget, portalWindow } from "../module/apps/sector/webway/workshop/window.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";

function arrange(){
  const map=makeMap({},"Площадь"),target=makeMap({},"Закрытый узел");
  const door=piece("portal","layer1");
  const spire=piece("kabal-tower","layer1",3,0,-8);
  const hidden=piece("factory","layer1",0,0,9);
  hidden.gmOnly=true;
  const inactive=piece("lamp","layer3",4,0,2);
  target.layers[3].when="alarm";
  spire.notes="Приватные заметки";
  spire.sceneId="SecretScene123";
  target.nodes.push(spire,hidden,inactive);
  door.targetMapId=target.id;
  map.nodes.push(door);
  const w=createWorkspace(map,false);
  w.selected=[door.id];
  const parent={districtMaps:[map,target]};
  return {map,target,w,door,spire,hidden,preview:()=>portalTarget(parent,w,map,map.nodes)};
}

test("Only a visible destination and arrival can be projected through an arch",t=>{
  const old=globalThis.game;
  t.after(()=>{globalThis.game=old;});
  globalThis.game={user:{id:"crew",isGM:false}};
  const {w,target,door,spire,hidden,preview}=arrange();
  assert.equal(preview(),null);
  target.knownTo=["crew"];
  const first=preview();
  assert.equal(first.silhouettes.length,1);
  assert.doesNotMatch(JSON.stringify(first),/Приватные|Закрытый|SecretScene/);
  spire.x=14;
  assert.notEqual(first.silhouettes[0].u,preview().silhouettes[0].u);
  door.targetNodeId=hidden.id;
  assert.equal(preview(),null);
  globalThis.game.user.isGM=true;
  assert.equal(preview().silhouettes.length,2);
  w.preview=true;
  assert.equal(preview(),null);
  target.gmOnly=false;
  assert.equal(preview(),null);
  door.targetNodeId=spire.id;
  assert.equal(preview().silhouettes.length,1);
  target.phase="alarm";
  assert.equal(preview().silhouettes.length,2);
  door.kitId="gate-2";
  assert.equal(preview(),null);
});

test("An aperture is clipped and cached. Walls, map exports and plan view disable the preview",t=>{
  const old=globalThis.document;
  t.after(()=>{globalThis.document=old;});
  let created=0,drawn=0,clipped=0;
  const gradient=()=>({addColorStop(){}});
  const context={
    createLinearGradient:gradient,createRadialGradient:gradient,
    arc(){},beginPath(){},closePath(){},lineTo(){},moveTo(){},save(){},restore(){},fill(){},fillRect(){},stroke(){},
    clip(){clipped++;},drawImage(){drawn++;}
  };
  globalThis.document={createElement(){created++;return {getContext:()=>context};}};
  const {map,target,w,preview,door}=arrange();
  target.gmOnly=false;
  const data={portal:preview(),nodes:map.nodes};
  const cam=new DioramaCamera();
  cam.jumpTo({tx:0,ty:3.87,tz:0,pitch:0,yaw:0,dist:17});
  const draw=()=>portalWindow(context,cam,data,{workshop:w});
  assert.equal(draw(),true);
  assert.equal(draw(),true);
  assert.deepEqual([created,drawn,clipped],[1,2,2]);
  data.nodes.push(piece("kabal-tower","layer1",0,0,9));
  assert.equal(draw(),false);
  data.nodes.pop();
  door.kitId="gate";
  assert.equal(draw(),true);
  w.exporting=true;
  assert.equal(draw(),false);
  w.exporting=false;
  cam.setPlan(true);
  assert.equal(draw(),false);
});
