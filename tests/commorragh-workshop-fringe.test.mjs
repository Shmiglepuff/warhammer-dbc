import test from "node:test";
import assert from "node:assert/strict";
import { buildWorkshopCity, buildWorkshopFringe, WorkshopFringe } from "../module/apps/sector/webway/diorama/workshop-fringe.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

test("Доки и цепи остаются снаружи площадки и ниже её кромки при разных пропорциях района",()=>{
  for (const [width,depth,seed] of [[80,80,0],[12,500,91],[500,12,51],[84,42,16],[50,66,423]]) {
    const mesh=buildWorkshopFringe({width,depth,terrain:{seed}});
    const {vertices:v,indices:t}=mesh;
    assert.ok(t.length>0&&t.length/3<=60000);
    assert.ok(v.every(Number.isFinite));
    assert.ok(t.every(i=>i<v.length/stride));
    for(let i=0;i<v.length;i+=stride) {
      if(v[i+1]>=0 || (Math.abs(v[i])<width/2 && Math.abs(v[i+2])<depth/2))assert.fail("Шпиль на рабочей площадке");
    }
    for (let i=0;i<t.length;i+=3) {
      const a=t[i]*stride,b=t[i+1]*stride,c=t[i+2]*stride;
      const x=v[b]-v[a], y=v[b+1]-v[a+1], z=v[b+2]-v[a+2];
      const u=v[c]-v[a], r=v[c+1]-v[a+1], s=v[c+2]-v[a+2];
      if(Math.hypot(y*s-z*r,z*u-x*s,x*r-y*u)<1e-10)assert.fail("Вырожденная грань");
    }
  }
});

test("План не показывает соседний город, правка кромки двигает только привязанные к ней пролёты",()=>{
  const counts={draw:0,write:0,upload:0,dispose:0};
  const gl={drawElements(){counts.draw++}, bindVertexArray(){},bindBuffer(){}, uniform1i(){}, uniformMatrix4fv(){},
    bufferSubData(){counts.write++}, deleteVertexArray(){counts.dispose++},deleteBuffer(){}};
  const r={gl,progs:{arch:{u:{}}}, _uploadArchMesh(){counts.upload++;return {count:1}}};
  const f=new WorkshopFringe(r), map={width:80,depth:80}, cam={};
  f.draw(r,{plan:true},{},map);
  f.draw(r,cam,{},{...map,base:"void"});
  f.draw(r,cam,{},{...map,terrain:{fringe:false}});
  assert.equal(counts.upload,0);
  f.draw(r,cam,{},map);
  const a=f.mesh.groups[0], height=f.mesh.vertices[a.start+1];
  map.terrain={seed:0,heights:new Array(65*65).fill(0)};
  map.terrain.heights[32*65+32]=5;
  f.draw(r,cam,{},map);
  assert.equal(counts.write,0);
  map.terrain.heights[a.index]=7;
  f.draw(r,cam,{},map);
  assert.ok(Math.abs(f.mesh.vertices[a.start+1]-height-7)<1e-5);
  assert.ok(counts.write>0&&counts.write<f.mesh.groups.length);
  assert.equal(counts.upload,1);
  assert.equal(counts.draw,3);
  map.terrain.seed++;
  f.draw(r,cam,{},map);
  assert.equal(counts.dispose,1);
  f.dispose(gl);
  assert.equal(counts.dispose,2);
});

test("Сплошной город сшивает все 256 граничных точек с ландшафтом без обрыва и пропусков",()=>{
  for (const [width,depth] of [[320,320],[80,80],[500,12],[12,500]]) {
    const heights=Array.from({length:65*65},(_,i)=>Math.sin(i*.25)*3);
    const paint=heights.map((_,i)=>i%5);
    const mesh=buildWorkshopCity({width,depth,base:"iron",terrain:{heights,paint,seed:483}});
    const {vertices:v,indices:t,anchors,source}=mesh;
    assert.equal(new Set(anchors).size,256);
    assert.ok(t.length>0&&t.length/3<=60000);
    assert.ok(v.every(Number.isFinite));
    assert.ok(t.every(i=>i<v.length/stride));
    for(let i=0;i<256;i++){
      const n=anchors[i], x=(n%65/64-.5)*width, z=(Math.floor(n/65)/64-.5)*depth;
      const start=i*stride;
      assert.ok(Math.abs(v[start]-x)<1e-4);
      assert.ok(Math.abs(v[start+1]-heights[n]+.004)<1e-5);
      assert.ok(Math.abs(v[start+2]-z)<1e-4);
      assert.deepEqual(Array.from(v.subarray(start+3,start+6)),[0,1,0]);
      assert.equal(v[start+10],10);
      const m=paint[n]||2;
      for(let j=0;j<3;j++)assert.equal(v[start+6+j],Number(m===j+2));
    }
    for(let i=source.length*stride;i<v.length;i+=stride){
      if(Math.abs(v[i])<width/2 && Math.abs(v[i+2])<depth/2)assert.fail("Постройка окружения в рабочей зоне");
    }
  }
});

test("Продолжение рельефа работает и со скрытыми зданиями, кисть меняет высоту без перестройки города",()=>{
  const counts={draw:0,write:0,upload:0,dispose:0};
  const gl={drawElements(){counts.draw++}, bindVertexArray(){},bindBuffer(){}, uniform1i(){}, uniformMatrix4fv(){},
    bufferSubData(){counts.write++}, deleteVertexArray(){counts.dispose++},deleteBuffer(){}};
  const r={gl,progs:{arch:{u:{}}}, _uploadArchMesh(m){counts.upload++;return {count:m.indices.length}}};
  const f=new WorkshopFringe(r), map={width:320,depth:320,base:"obsidian",expansive:true,
    terrain:{heights:new Array(65*65).fill(0),paint:new Array(65*65).fill(0),fringe:false}};
  f.draw(r,{}, {},map);
  assert.equal(counts.draw,1);
  assert.equal(f.mesh.ranges.length,0);
  map.terrain.heights[4160]=5;
  map.terrain.paint[4160]=3;
  f.draw(r,{}, {},map);
  assert.ok(Math.abs(f.mesh.vertices[1]-4.996)<1e-5);
  assert.equal(f.mesh.vertices[7],1);
  assert.equal(counts.write,1);
  assert.equal(counts.upload,1);
  map.terrain.fringe=true;
  f.draw(r,{yaw:Math.PI,pitch:.2},{},map);
  assert.equal(counts.upload,2);
  assert.equal(counts.dispose,1);
  assert.ok(f.mesh.ranges.length>0);
  assert.ok(counts.draw<18);
  f.dispose(gl);
});
