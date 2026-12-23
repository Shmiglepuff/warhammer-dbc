import { test } from "node:test";
import assert from "node:assert/strict";
import { WebwayDioramaWebGL } from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import { solarTint } from "../module/apps/sector/webway/diorama/commorragh-ilmaea.mjs";

function context(parallel=true) {
  const programs = new Set(), tints = [];
  const ext = { COMPLETION_STATUS_KHR: 0x91b1 };
  const gl = new Proxy({
    linked:false, uniforms:0,
    getExtension: name => parallel && name==="KHR_parallel_shader_compile" ? ext : null,
    getProgramParameter: (p,key) => key!==ext.COMPLETION_STATUS_KHR || gl.linked,
    getUniformLocation(p,key) { gl.uniforms++; return key; },
    createProgram() { const p = {}; programs.add(p); return p; },
    deleteProgram: p => programs.delete(p),
    uniform3fv(key,tint) { if(key==="uTint") tints.push(tint); },
    isContextLost: () => false,
  }, { get(obj,key) {
    if (key in obj) return obj[key];
    if (/^[A-Z]/.test(key)) return key;
    return key.startsWith("create") ? () => ({}) : () => {};
  } });
  const canvas = { getContext:()=>gl, addEventListener(){}, removeEventListener(){} };
  return {gl,canvas,programs,tints};
}

test("A hub with an Ilmaea sun can render successive frames without city lighting", () => {
  const {gl,canvas,programs,tints}=context();
  const scene=new WebwayDioramaWebGL(canvas,{city:false,parallel:true});
  scene.finishSetup();
  assert.ok(programs.size>0);
  assert.equal(scene.ok,false);
  assert.equal(gl.uniforms,0);
  gl.linked=true;
  scene.finishSetup();
  assert.equal(scene.ok,true);
  assert.ok(!scene.progs.visibility);
  const id="ilmaea-violet";
  scene.loadDiorama({id:"hub",nodes:[{id,archetype:"ilmaea_sun",x:0,y:0,z:0}],links:[]});
  const cam=new DioramaCamera();
  cam.jumpTo();
  scene.render(cam,{timeSec:1});
  scene.render(cam,{timeSec:2});
  assert.deepEqual(tints,[solarTint(id),solarTint(id)]);
  scene.dispose();
  assert.equal(programs.size,0);
});

test("Leaving during compilation retires pending programs and does not revive the view", async () => {
  const {canvas,programs,gl}=context();
  const scene=new WebwayDioramaWebGL(canvas,{city:true,parallel:true});
  assert.ok(programs.size>0);
  scene.dispose();
  assert.ok(programs.size>0);
  gl.linked=true;
  scene.finishSetup();
  assert.equal(scene.ok,false);
  await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(programs.size,0);
  assert.equal(gl.uniforms,0);
});

test("Without parallel shader support both the city and a synchronous export still initialize", () => {
  for (const parallel of [true,false]) {
    const {canvas,programs}=context(false);
    const scene=new WebwayDioramaWebGL(canvas,{parallel});
    if (parallel) scene.finishSetup();
    assert.equal(scene.ok,true);
    assert.ok(scene.progs.visibility);
    scene.dispose();
    assert.equal(programs.size,0);
  }
});
