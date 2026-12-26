import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { horizonLandmarks } from "../module/apps/sector/webway/diorama/commorragh-horizon.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";
import { renderSkyPass } from "../module/apps/sector/webway/webway-diorama-webgl-passes.mjs";

test("Distant arches and spindles stay outside the district and reuse two instanced meshes",()=>{
  const models=horizonLandmarks();
  assert.equal(models.length,2);
  assert.deepEqual(models,horizonLandmarks());
  for(const {mesh,placements:p} of models){
    const {vertices:v,indices}=mesh;
    assert.ok(v.every(Number.isFinite));
    assert.equal(v.length%stride,0);
    assert.ok(indices.length&&indices.length%3===0&&indices.every(i=>i<v.length/stride));
    assert.ok(p.length&&p.length%9===0&&p.every(Number.isFinite));
    let extent=0,radius=0;
    for(let i=0;i<v.length;i+=stride){
      extent=Math.max(extent,Math.hypot(v[i],v[i+2]));
      radius=Math.max(radius,Math.hypot(v[i],v[i+1],v[i+2]));
    }
    for(let i=0;i<p.length;i+=9){
      const size=Math.max(...p.slice(i+3,i+6));
      assert.ok(Math.hypot(p[i],p[i+2])-extent*size>160*Math.SQRT2);
      assert.ok(radius*size<=p[i+8]+.001);
    }
  }
});

test("Abyss haze follows the camera and keeps the editor plan independent of sky traffic",()=>{
  const gl=new Proxy({uniform4f(key,...v){if(key==="abyss")this.veil=v;}},{get:(target,k)=>target[k]??(()=>{})});
  const r={progs:{sky:{u:{uAbyss:"abyss"}}},_city:true,_lighting:{count:1},
    _weather:{air:[.2,.3,.4,.6]},_stage:{backdrop(){return true;}},data:{}};
  const cam={ty:-32};
  const map={base:"void",sky:"city",expansive:true,width:320,hasTraffic:true};
  const draw=()=>renderSkyPass(r,gl,cam,{map,cssW:1192,cssH:831});
  assert.equal(draw().cached,true);
  assert.deepEqual(gl.veil,[1,.6,1,.625]);
  for(const [sky,kind] of [["mist",2],["blood",3]]){
    map.sky=sky;
    assert.equal(draw().cached,true);
    assert.equal(gl.veil[0],kind);
  }
  map.sky="void";
  assert.equal(draw().skyMode,1);
  map.sky="city";
  map.hasTraffic=false;cam.ty=17;
  draw();assert.deepEqual(gl.veil,[1,.6,0,0]);
  cam.plan=true;
  assert.equal(draw().skyMode,1);
  cam.plan=false;map.expansive=false;
  draw();assert.equal(gl.veil[0],0);
});

test("A slow camera frame finishes a timed flight without accelerating free orbit",()=>{
  const cam=new DioramaCamera();
  cam.flyTo({...cam.pose(),tx:8},.76);
  cam.step(.016,1100);
  assert.ok(cam.fly);
  cam.step(.016,1480);
  assert.ok(cam.tx>=4&&cam.tx<5);
  cam.step(.016,1900);
  assert.equal(cam.fly,null);
  assert.equal(cam.tx,8);
  const yaw=cam.yaw;
  cam.autoRotate=true;
  cam.step(4,5900);
  assert.ok(Math.abs(cam.yaw-yaw)<.005);
  cam.flyTo({...cam.pose(),tx:15},.6);
  cam.step(.016,10000);
  assert.ok(cam.tx<9);
});
