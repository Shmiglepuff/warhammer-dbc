import {test} from "node:test";
import assert from "node:assert/strict";
import {CATALOG,kitMesh} from "../module/apps/sector/webway/workshop/catalog.mjs";
import {pickWorkshop,workshopMatrix} from "../module/apps/sector/webway/workshop/viewport.mjs";
import {DIORAMA_VERT_STRIDE as stride} from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

const model=(id,fields={})=>({id,kitId:id,x:0,y:0,z:0,...fields});
const cast=(nodes,eye,dir,cut=null)=>pickWorkshop({eye,rayDir:()=>dir},{nodes,workshopMap:{cut}},0,0);

test("New spires preserve placement and suspension pieces keep a central mount at both distances",()=>{
  const towers=CATALOG.filter(p=>p.id.startsWith("sky-spire"));
  assert.ok(towers.length>=9);
  for(const p of towers)assert.deepEqual([p.width,p.height,p.depth],[11,34,11]);
  // The generator sinks each mount into the central stud of its platform.
  // An asymmetrical outer rim may offset the hub's centre vertex slightly.
  for(const id of ["grav-halo","suspension-vault","citadel-ribs"]){
    for(const x of [-.3,.3])for(const z of [-.3,.3])
      assert.equal(cast([model(id)],[x,-1,z],[0,1,0],{axis:"y",level:.001,side:1}),id);
  }
  for(const fine of [false,true]){
    for(const id of ["blade-arch","sky-sling"]){
      const {vertices:v}=kitMesh(id,fine);
      for(let j=0;j<v.length;j+=stride){
        const clearance=id==="blade-arch"?Math.abs(v[j]):Math.hypot(v[j],v[j+2]);
        assert.ok(clearance>3.5,id+" blocks the center");
      }
    }
  }
});

test("Looking through the frame selects the structure beyond it, while the nearer blade still intercepts",()=>{
  const arch=model("blade-arch"), wall=model("wall",{z:-8,scaleX:6,scaleY:4});
  for(const nodes of [[arch,wall],[wall,arch]]){
    assert.equal(cast(nodes,[0,3,20],[0,0,-1]),"wall");
    assert.equal(cast(nodes,[14,3,20],[0,0,-1]),"blade-arch");
    assert.equal(cast(nodes,[14,3,20],[0,0,-1],{axis:"z",side:1,level:-3}),"wall");
  }
  const sling=model("sky-sling",{scaleY:1.75,scaleZ:.7});
  const deck=model("plaza-grav",{y:-12});
  const plan={plan:true,rayDir:()=>[0,-1,0],intersectCameraPlane:x=>[x,1e5,0]};
  assert.equal(pickWorkshop(plan,{nodes:[sling,deck]},0,0),"plaza-grav");
  assert.equal(pickWorkshop(plan,{nodes:[deck,sling]},5.3,0),"sky-sling");
});

test("Scaled, tilted and inverted gates follow the same ray transform as the renderer",()=>{
  for(const inverted of [false,true])for(const tiltX of [0,36]){
    const gate=model("blade-arch",{x:30,y:-15,z:14,rotationY:.72,inverted,tiltX,tiltZ:tiltX*.4,
      scale:.72,scaleX:1.4,scaleY:.76,scaleZ:.58});
    const m=workshopMatrix(gate,new Float64Array(16));
    const eye=x=>[0,1,2].map(j=>m[j]*x+m[j+4]*3+m[j+8]*12+m[j+12]);
    const dir=[0,1,2].map(j=>-m[j+8]);
    assert.equal(cast([gate],eye(0),dir),"");
    assert.equal(cast([gate],eye(14),dir),"blade-arch");
  }
});
