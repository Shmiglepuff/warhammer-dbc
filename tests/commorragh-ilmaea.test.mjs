import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SOLAR_SIZE, SOLAR_RESOLUTION, bindSolarField, solarField, solarTint
} from "../module/apps/sector/webway/diorama/commorragh-ilmaea.mjs";
import { CityLighting } from "../module/apps/sector/webway/diorama/commorragh-lighting.mjs";
import { buildUnitSphereUv } from "../module/apps/sector/webway/diorama/diorama-shaders.mjs";
import { WorkshopStage } from "../module/apps/sector/webway/diorama/workshop-stage.mjs";
import { buildSolarCage } from "../module/apps/sector/webway/diorama/commorragh-works.mjs";
import { DIORAMA_VERT_STRIDE } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

test("Объёмное поле Ильмеа воспроизводится без случайной смены рисунка и загружается один раз",()=>{
  const data=solarField();
  assert.equal(data.length,SOLAR_SIZE**3*4);
  assert.deepEqual(data,solarField());
  assert.equal(new Set(data).size,256);
  const texture={};
  let active,uploads=0,mips=0;
  const gl={TEXTURE9:9,TEXTURE0:0,TEXTURE_3D:3,
    activeTexture(v){active=v;},createTexture(){return texture;},
    bindTexture(target,t){assert.equal(target,3);assert.equal(t,texture);},
    texImage3D(target,level,fmt,w,h,d){
      assert.deepEqual([target,level,w,h,d],[3,0,SOLAR_SIZE,SOLAR_SIZE,SOLAR_SIZE]);
      uploads++;
    },
    texParameteri(){},generateMipmap(){mips++;},
    uniform1i(_,unit){assert.equal(unit,9);}
  };
  const id=bindSolarField(gl,1,null);
  assert.equal(bindSolarField(gl,1,id),texture);
  assert.deepEqual([active,uploads,mips],[0,1,1]);
});

test("Силуэт звезды остаётся круглым при проекции радиусом 500 пикселей, клетка обходит фотосферу",()=>{
  const mesh=buildUnitSphereUv(...SOLAR_RESOLUTION);
  const count=mesh.vertices.length/8;
  assert.ok(count<65536);
  assert.ok(mesh.indices.every(n=>n<count));
  for(let i=0;i<mesh.indices.length;i+=3){
    for(let edge=0;edge<3;edge++){
      const a=mesh.indices[i+edge]*8,b=mesh.indices[i+(edge+1)%3]*8,v=mesh.vertices;
      const radius=.5*Math.hypot(v[a]+v[b],v[a+1]+v[b+1],v[a+2]+v[b+2]);
      assert.ok((1-radius)*500<.2);
    }
  }
  const cage=buildSolarCage();
  assert.ok(cage.vertices.every(Number.isFinite));
  for(let i=0;i<cage.vertices.length;i+=DIORAMA_VERT_STRIDE){
    const v=cage.vertices;
    assert.ok(Math.hypot(v[i],v[i+1]-4.5,v[i+2])>3.4);
  }
});

test("Цвет короны принадлежит той же звезде после перестановки и скрытия яруса",()=>{
  const rig=Object.assign(Object.create(CityLighting.prototype),{
    lamps:new Float32Array(24),sources:Array.from({length:3},()=>new Float32Array(4)),
    sun:new Float32Array(3),view:new Float32Array(16),clip:new Float32Array(16),proj:new Float32Array(16)
  });
  const ids=["ilmaea-violet","ilmaea-crimson","ilmaea-prime"];
  const r={_nodeEntries:ids.map((id,i)=>({node:{id,x:i,y:10,z:0,scale:i+1,stratum:id,archetype:"ilmaea_sun"}}))};
  rig.update(r,null,0);
  assert.deepEqual(rig.sunIds,ids.slice().reverse());
  for(let i=0;i<3;i++)assert.equal(rig.sunIds[i],ids[rig.sources[i][0]]);
  assert.equal(new Set(ids.map(id=>solarTint(id).join(","))).size,3);
  rig.update(r,new Set(ids.slice(0,2)),0);
  assert.equal(rig.count,2);
  assert.equal(rig.sunIds[0],ids[1]);
  assert.equal(rig.sunIds[1],ids[0]);
});

test("Диск Ильмеа рисуется поверх кэшированного неба с учётом перекрытия зданиями",()=>{
  const stage=Object.create(WorkshopStage.prototype);
  stage.background={width:740,height:592};
  const modes=[],blending=[];
  const gl={
    SRC_ALPHA:770,ONE_MINUS_SRC_ALPHA:771,ZERO:0,
    bindFramebuffer(){},viewport(){},depthMask(){},clear(){},drawArrays(){},
    enable(){},disable(){},useProgram(){},bindVertexArray(){},bindTexture(){},
    uniform1f(_,mode){modes.push(mode);},
    blendFuncSeparate(...args){blending.push(args);},
    blendFunc(...args){blending.push(args);}
  };
  let draws=0;
  const r={gl,progs:{sky:{u:{}}},_lighting:{sun:[0,1,0]},_districts:{draw(){draws++;}}};
  const frame=(time,yaw)=>stage.backdrop(r,{yaw},time,0,null,1000,800);
  assert.ok(frame(0,0));
  assert.ok(frame(1,0));
  assert.equal(draws,1);
  assert.deepEqual(modes,[-1,4,4]);
  assert.deepEqual(blending,[[770,771,0,771],[770,771]]);
  assert.ok(frame(2,.1));
  assert.equal(draws,2);
  assert.deepEqual(modes.slice(-2),[-1,4]);
});
