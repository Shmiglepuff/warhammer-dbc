import test from "node:test";
import assert from "node:assert/strict";
import { sculptGround, GroundMesh } from "../module/apps/sector/webway/diorama/workshop-ground.mjs";
import { plainTerrain, ground, SIDE, COUNT } from "../module/apps/sector/webway/workshop/terrain.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

const map=()=>({ width:80, depth:96, base:"obsidian", terrain:plainTerrain(8791) });
const cells=(SIDE-1)**2;

test("Workshop ground preserves the editor diagonal, signed heights and exact tactical extents",()=>{
  const m=map();
  m.terrain.heights[0]=-8;
  m.terrain.heights[1]=6;
  m.terrain.heights[SIDE]=3;
  m.terrain.heights[SIDE+1]=12;
  const {vertices:v,indices:t,innerCount,surveyCount}=sculptGround(m);
  assert.deepEqual([...t.slice(0,6)],[0,SIDE,1,1,SIDE,SIDE+1]);
  assert.equal(innerCount,cells*6);
  assert.equal(surveyCount,cells*6);
  for(const k of [0,3]) {
    const center=[0,1,2].map(j=>(v[t[k]*stride+j]+v[t[k+1]*stride+j]+v[t[k+2]*stride+j])/3);
    assert.ok(Math.abs(ground(m,center[0],center[2])-center[1])<1e-6);
  }
  for(let i=0;i<COUNT;i++){
    const j=i*stride;
    assert.equal(v[j+1],m.terrain.heights[i]);
    assert.ok(Math.abs(Math.hypot(v[j+3],v[j+4],v[j+5])-1)<1e-6);
  }
  const last=(COUNT-1)*stride;
  assert.equal(v[last],40);
  assert.equal(v[last+2],48);
});

test("Rifts leave an open mouth and a complete brush restoration pass, including extreme and alternating masks",()=>{
  for(const active of [()=>true,(i)=>i%2===0,(i)=>i===0,(i)=>i===332]){
    const m=map(),{paint,heights}=m.terrain;
    for(let i=0;i<COUNT;i++){
      if(active(i))paint[i]=5;
      heights[i]=(i%7===1?80:-80);
    }
    const s=sculptGround(m);
    let remaining=0;
    for(let i=0;i<s.innerCount;i+=3){
      const ids=s.indices.subarray(i,i+3);
      if(ids.every(q=>q<COUNT)){
        const anchor=ids[0]===ids[1]-SIDE?ids[0]:ids[0]-1;
        assert.notEqual(paint[anchor],5);
        remaining++;
      }
    }
    assert.equal(remaining,(cells-s.gaps)*2);
    assert.equal(s.indices.length,s.solidCount+cells*6);
    assert.ok(s.indices.every(i=>i*stride<s.vertices.length));
    assert.ok(s.vertices.every(Number.isFinite));
  }
});

test("Ground mesh keeps one allocation and follows version, map, size and undo",()=>{
  const m=map(), g=new GroundMesh();
  let uploads=0,writes=0,deleted=0;
  const r={_uploadArchMesh:()=>{uploads++;return {vao:1,vbo:2,ibo:3};},gl:{
    bindBuffer(){},bindVertexArray(){},bufferSubData(){writes++;},
    deleteVertexArray(){deleted++;},deleteBuffer(){deleted++;}
  }};
  g.update(r,m,1);g.update(r,m,1);
  assert.deepEqual([uploads,writes],[1,0]);
  m.terrain.heights[0]=-4;
  g.update(r,m,2);
  assert.equal(g.buffers.vertices[1],-4);
  m.terrain=plainTerrain();
  g.update(r,m,2);
  assert.equal(g.buffers.vertices[1],0);
  m.width=120;
  g.update(r,m,2);
  assert.equal(g.buffers.vertices[0],-60);
  assert.deepEqual([uploads,writes],[1,6]);
  assert.ok(g.count>g.inner);
  m.expansive=true;
  g.update(r,m,2);
  assert.equal(g.count,g.inner);
  m.expansive=false;
  g.update(r,m,2);
  assert.ok(g.count>g.inner);
  assert.deepEqual([uploads,writes],[1,10]);
  g.dispose(r.gl);
  assert.equal(deleted,3);
});

test("Continuous districts retain every editable cell and edge height without an exterior cliff",()=>{
  for(const [width,depth] of [[320,320],[80,500]]){
    const m={...map(),expansive:true,width,depth};
    for(let i=0;i<COUNT;i++){
      m.terrain.heights[i]=(i%61)-30;
      m.terrain.paint[i]=1+i%4;
    }
    const s=sculptGround(m);
    assert.equal(s.vertices.length,COUNT*stride);
    assert.equal(s.innerCount,cells*6);
    assert.equal(s.solidCount,s.innerCount);
    assert.equal(s.surveyCount,s.innerCount);
    const v=s.vertices;
    for(let i=0;i<COUNT;i++){
      const x=i%SIDE,z=Math.floor(i/SIDE),j=i*stride;
      assert.deepEqual([...v.subarray(j,j+3)],[(x/64-.5)*width,m.terrain.heights[i],(z/64-.5)*depth]);
      if(!x||!z||x===64||z===64){
        assert.deepEqual([...v.subarray(j+3,j+6)],[0,1,0]);
        assert.deepEqual([...v.subarray(j+6,j+11)],[+(i%4===1),+(i%4===2),+(i%4===3),1,10]);
      }
    }
  }
});

test("Even a cut in a city corner gets all four inner faces and leaves no lip outside the district",()=>{
  for(const i of [0,63,63*SIDE,63*SIDE+63,32*SIDE+11]){
    const m={...map(),expansive:true};
    m.terrain.paint[i]=5;
    const s=sculptGround(m);
    assert.equal(s.gaps,1);
    assert.equal(s.solidCount,(cells-1)*6+4*3*6);
    assert.equal(s.solidCount,s.innerCount);
    assert.equal(s.vertices.length,(COUNT+4*3)*stride);
    for(let k=COUNT*stride;k<s.vertices.length;k+=stride){
      assert.ok(Math.abs(s.vertices[k])<=m.width/2);
      assert.ok(Math.abs(s.vertices[k+2])<=m.depth/2);
    }
  }
  const m={...map(),expansive:true};
  m.terrain.paint.fill(5);
  const s=sculptGround(m);
  assert.equal(s.solidCount,4*64*3*6);
  assert.equal(s.surveyCount,cells*6);
});
