import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG,kitMesh } from "../module/apps/sector/webway/workshop/catalog.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";
import { makeMap } from "../module/apps/sector/webway/workshop/model.mjs";

test("Existing colossus IDs retain placement and silhouette across both levels of detail",()=>{
  const models=CATALOG.filter(m=>/^colossus(-|$)/.test(m.id));
  assert.deepEqual(models.map(m=>m.id),["colossus","colossus-2","colossus-3","colossus-4","colossus-5","colossus-6","colossus-7"]);
  for(const {id,width,height,depth} of models){
    assert.deepEqual([width,height,depth],[5,14,4]);
    const meshes=[kitMesh(id),kitMesh(id,true)];
    assert.ok(meshes[0].indices.length<12000*3,id);
    assert.ok(meshes[1].indices.length<32000*3,id);
    const contours=meshes.map(({vertices:v})=>{
      const profile=Array(14).fill(0);
      for(let i=0;i<v.length;i+=stride){
        const row=Math.min(13,Math.floor(v[i+1]));
        profile[row]=Math.max(profile[row],Math.abs(v[i]));
      }
      assert.ok(profile.every(x=>x>.02),id);
      // Wing tips extend beyond the plinth on the executioner.
      assert.ok(profile[0]>.75*width/2,id);
      return profile;
    });
    const error=contours[0].reduce((sum,x,i)=>sum+Math.abs(x-contours[1][i]),0)/14;
    assert.ok(error<.08,id+" outline drift "+error);
  }
});
test("The entrance to the main district still uses two different guardians at the lower stairs",()=>{
  const m=makeMap({id:"corespur-black-heart"},"Площадь","metropolis",320,"corespur-black-heart");
  const pair=m.nodes.filter(n=>n.z===20&&n.kitId?.startsWith("colossus"));
  assert.equal(pair.length,2);
  assert.notEqual(pair[0].kitId,pair[1].kitId);
  assert.equal(pair[0].x,-pair[1].x);
  assert.equal(pair[0].y,pair[1].y);
});
