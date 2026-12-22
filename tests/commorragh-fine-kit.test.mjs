import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG, kitMesh } from "../module/apps/sector/webway/workshop/catalog.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

test("Near kits preserve authored snap boxes and have finite unit normals, valid triangles and bounded LRU storage", () => {
  let total=0, biggest=0, same=[];
  const id=CATALOG[0].id, first=kitMesh(id,true);
  assert.equal(kitMesh(id,true),first);
  assert.equal(kitMesh("absent",true),null);
  for (const {id,width,height,depth} of CATALOG) {
    const base=kitMesh(id), mesh=kitMesh(id,true);
    assert.notEqual(mesh,base);
    const {vertices:v,indices:t}=mesh;
    if (t.length<=base.indices.length) same.push(id);
    assert.ok(t.length>0 && t.length%3===0 && v.length%stride===0,id);
    const lo=[Infinity,Infinity,Infinity], hi=lo.map(x=>-x);
    for(let i=0;i<v.length;i+=stride){
      for(let j=0;j<3;j++){
        lo[j]=Math.min(lo[j],v[i+j]);
        hi[j]=Math.max(hi[j],v[i+j]);
      }
      if(Math.abs(Math.hypot(v[i+3],v[i+4],v[i+5])-1)>.0001)assert.fail(id);
    }
    const expected=[-width/2,0,-depth/2,width/2,height,depth/2];
    assert.ok([...lo,...hi].every((x,i)=>Math.abs(x-expected[i])<.00001),id);
    assert.ok(v.every(Number.isFinite)&&t.every(i=>i<v.length/stride),id);
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*stride,b=t[i+1]*stride,c=t[i+2]*stride;
      const x=v[b]-v[a], y=v[b+1]-v[a+1], z=v[b+2]-v[a+2];
      const u=v[c]-v[a], r=v[c+1]-v[a+1], s=v[c+2]-v[a+2];
      if(Math.hypot(y*s-z*r,z*u-x*s,x*r-y*u)<1e-10)assert.fail(id+" degenerate triangle "+i/3);
    }
    const bytes=v.byteLength+t.byteLength;
    total+=bytes;biggest=Math.max(biggest,bytes);
    assert.ok(bytes<10*1024**2,id+" exceeds single mesh budget");
  }
  assert.ok(total>28*1024**2);
  assert.notEqual(kitMesh(id,true),first);
  assert.deepEqual(kitMesh(id,true).vertices,first.vertices);
  assert.ok(same.length<25,same.join(", "));
});